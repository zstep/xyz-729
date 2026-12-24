const fs = require('node:fs')
const path = require('node:path')
const { writeRuntimeManifest } = require('./runtime-manifest.cjs')
const { runtimeRequirements } = require('./runtime-requirements.cjs')
const { writeAppUpdateConfig } = require('./app-update-config.cjs')
const { Arch } = require('builder-util')
const verifyPackagedPptRuntime = require('../verify/verify-packaged-ppt-runtime.cjs')
const { afterPack: verifyOfficeRuntime } = require('../verify/verify-office-runtime.cjs')
const { verifyAsarUnpack } = require('../verify/verify-asar-unpack.cjs')
const { verifyPackagedHarness } = require('../verify/verify-packaged-harness.cjs')
const { verifyPackagedBotRuntime, verifyPackagedBotUi } = require('../verify/verify-packaged-bot-runtime.cjs')

/**
 * Version electron-builder writes into app.asar/package.json: the project
 * manifest version, overridden by `build.extraMetadata.version` when a config
 * sets it (release builds). `appInfo.version` is normalized by semver and
 * drops `+pengbao.N` build metadata, so dev/download builds must not use it.
 */
function packagedReleaseVersion(context) {
  const projectDir = context.packager?.projectDir
  if (typeof projectDir === 'string' && projectDir !== '') {
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(projectDir, 'package.json'), 'utf8'))
      const override = context.packager?.config?.extraMetadata?.version
      if (typeof override === 'string' && override !== '') return override
      if (typeof manifest.version === 'string' && manifest.version !== '') return manifest.version
    } catch {
      // Fall back to the builder metadata when the project manifest is unreadable.
    }
  }
  return context.packager?.appInfo?.version
}

/** electron-builder afterPack: package-content gates run before signing. */
module.exports = async function afterPack(context) {
  const product = context.packager.appInfo.productFilename
  const resourcesDir = context.electronPlatformName === 'darwin' || context.electronPlatformName === 'mas'
    ? path.join(context.appOutDir, `${product}.app`, 'Contents', 'Resources')
    : path.join(context.appOutDir, 'resources')
  const target = { platform: context.electronPlatformName, arch: Arch[context.arch], stage: 'assembled' }
  if (target.platform === 'win32') {
    const { packOfficeWasm } = require('./pack-office-wasm.cjs')
    await packOfficeWasm(context.packager.projectDir, resourcesDir)
  }
  // Signed native files may change later. This embedded descriptor records assembly only.
  writeRuntimeManifest(resourcesDir, runtimeRequirements(context.packager.projectDir, target.platform, target.arch, packagedReleaseVersion(context)), target)
  verifyAsarUnpack(resourcesDir)
  await verifyPackagedHarness(context)
  await verifyPackagedPptRuntime(context)
  await verifyOfficeRuntime(context)
  verifyPackagedBotRuntime(
    resourcesDir,
    JSON.parse(fs.readFileSync(path.join(context.packager.projectDir, 'pengbao-bot.lock.json'), 'utf8'))
  )
  verifyPackagedBotUi(
    resourcesDir,
    JSON.parse(fs.readFileSync(path.join(context.packager.projectDir, 'pengbao-bot-ui.lock.json'), 'utf8'))
  )
  writeAppUpdateConfig(context, resourcesDir)
}
module.exports.packagedReleaseVersion = packagedReleaseVersion
