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
  writeRuntimeManifest(resourcesDir, runtimeRequirements(context.packager.projectDir, target.platform, target.arch, context.packager.appInfo.version), target)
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
