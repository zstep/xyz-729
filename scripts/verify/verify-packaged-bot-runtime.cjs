const fs = require('node:fs')
const path = require('node:path')

/** Runtime dependencies the vendored host imports at the top of its generation. */
const REQUIRED_GENERATION_DEPENDENCIES = [
  '@dagrejs/dagre',
  'jpeg-js',
  'jsonrepair',
  'ws',
  'semver'
]

function readJson(file, label) {
  let raw
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch (cause) {
    throw new Error(`Missing or unreadable ${label}: ${file}`, { cause })
  }
  try {
    return JSON.parse(raw)
  } catch (cause) {
    throw new Error(`Invalid JSON in ${label}: ${file}`, { cause })
  }
}

/**
 * Gate the packaged host-only bot generation against the vendored lock.
 *
 * @param {string} resourcesDir electron-builder Resources directory.
 * @param {{ pluginName: string, version: string, ref: string }} lock parsed `pengbao-bot.lock.json`.
 */
function verifyPackagedBotRuntime(resourcesDir, lock) {
  if (typeof resourcesDir !== 'string' || resourcesDir === '') {
    throw new Error('A resources directory is required to verify the packaged bot runtime')
  }
  if (lock === null || typeof lock !== 'object') {
    throw new Error('The bot runtime lock is missing or invalid')
  }
  const generationDir = path.join(resourcesDir, 'pengbao-bot', 'generation')
  const manifestPath = path.join(generationDir, 'manifest.json')
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Packaged bot generation manifest does not exist: ${manifestPath}`)
  }
  const manifest = readJson(manifestPath, 'packaged bot generation manifest')
  if (typeof lock.version !== 'string' || lock.version.trim() === '') {
    throw new Error('The bot runtime lock version is missing or invalid')
  }
  if (typeof lock.ref !== 'string' || lock.ref.trim() === '') {
    throw new Error('The bot runtime lock ref is missing or invalid')
  }
  if (manifest?.pluginName !== 'ds-bot' || lock.pluginName !== 'ds-bot') {
    throw new Error(`Packaged bot generation pluginName mismatch: manifest=${JSON.stringify(manifest?.pluginName)} lock=${JSON.stringify(lock.pluginName)}`)
  }
  if (manifest.version !== lock.version) {
    throw new Error(`Packaged bot generation version mismatch: manifest=${JSON.stringify(manifest.version)} lock=${JSON.stringify(lock.version)}`)
  }
  if (manifest.ref !== lock.ref) {
    throw new Error(`Packaged bot generation ref mismatch: manifest=${JSON.stringify(manifest.ref)} lock=${JSON.stringify(lock.ref)}`)
  }
  const packageDir = path.join(generationDir, 'node_modules', 'ds-bot')
  const packageManifestPath = path.join(packageDir, 'package.json')
  if (!fs.existsSync(packageManifestPath)) {
    throw new Error(`Packaged ds-bot package manifest does not exist: ${packageManifestPath}`)
  }
  const pkg = readJson(packageManifestPath, 'packaged ds-bot package manifest')
  if (pkg?.name !== 'ds-bot' || pkg.version !== lock.version) {
    throw new Error(`Packaged ds-bot package version mismatch: package=${JSON.stringify(pkg?.version)} lock=${JSON.stringify(lock.version)}`)
  }
  if (pkg.dsh?.client !== undefined) {
    throw new Error('Packaged ds-bot package declares dsh.client; the host-only runtime must not ship the client surface')
  }
  if (pkg.exports?.['./client'] !== undefined) {
    throw new Error('Packaged ds-bot package exports "./client"; the host-only runtime must not ship the client surface')
  }
  if (fs.existsSync(path.join(packageDir, 'client.js'))) {
    throw new Error('Packaged ds-bot package contains client.js; the host-only runtime must not ship the client surface')
  }
  if (typeof pkg.dsh?.bundle?.patch !== 'string' || pkg.dsh.bundle.patch.trim() === '') {
    throw new Error('Packaged ds-bot package must declare a non-empty dsh.bundle.patch')
  }
  for (const notice of ['LICENSE', 'NOTICE']) {
    if (!fs.existsSync(path.join(packageDir, notice))) {
      throw new Error(`Packaged ds-bot package is missing ${notice}`)
    }
  }
  for (const dependency of REQUIRED_GENERATION_DEPENDENCIES) {
    const dependencyManifest = path.join(generationDir, 'node_modules', ...dependency.split('/'), 'package.json')
    if (!fs.existsSync(dependencyManifest)) {
      throw new Error(`Packaged bot generation is missing runtime dependency ${dependency}: ${dependencyManifest}`)
    }
  }
}

module.exports = { verifyPackagedBotRuntime }
