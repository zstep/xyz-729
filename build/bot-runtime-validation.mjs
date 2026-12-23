import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const HOST_ONLY_VIOLATION_CODE = 'BOT_HOST_ONLY_VIOLATION'

/** Runtime dependencies the vendored host must expose at the top of its generation. */
const REQUIRED_GENERATION_DEPENDENCIES = [
  '@dagrejs/dagre',
  'jpeg-js',
  'jsonrepair',
  'ws',
  'semver'
]

function hostOnlyViolation(message) {
  const error = new Error(message)
  error.code = HOST_ONLY_VIOLATION_CODE
  return error
}

function readJsonFile(path, label) {
  let raw
  try {
    raw = readFileSync(path, 'utf8')
  } catch (error) {
    throw new Error(`Missing or unreadable ${label}: ${path}`, { cause: error })
  }
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${path}`, { cause: error })
  }
}

/**
 * Validate that a vendored `ds-bot` package is host-only and can be loaded as
 * a DSH bundle.
 *
 * The desktop runtime must never ship or load the browser half of ds-bot: a
 * leftover `dsh.client`, `exports["./client"]` or `client.js` makes Harness
 * load the multi-megabyte client bundle and inject its global CSS.
 *
 * @param {string} packageDir directory containing the `ds-bot` package.json.
 * @returns {{ pluginName: string, version: string, bundlePatch: string }}
 */
export function validateHostOnlyBotPackage(packageDir) {
  const manifest = readJsonFile(join(packageDir, 'package.json'), 'bot package manifest')
  if (manifest?.name !== 'ds-bot') {
    throw new Error(`Expected bot package name "ds-bot", got ${JSON.stringify(manifest?.name)}`)
  }
  if (typeof manifest.version !== 'string' || !VERSION_PATTERN.test(manifest.version)) {
    throw new Error(`Invalid bot package version: ${JSON.stringify(manifest?.version)}`)
  }
  const bundlePatch = manifest.dsh?.bundle?.patch
  if (typeof bundlePatch !== 'string' || bundlePatch.trim() === '') {
    throw new Error('Bot package must declare a non-empty dsh.bundle.patch')
  }
  if (manifest.dsh?.client !== undefined) {
    throw hostOnlyViolation('Bot package declares dsh.client; the desktop host-only runtime must not load the client surface')
  }
  if (manifest.exports?.['./client'] !== undefined) {
    throw hostOnlyViolation('Bot package exports "./client"; the desktop host-only runtime must not load the client surface')
  }
  if (existsSync(join(packageDir, 'client.js'))) {
    throw hostOnlyViolation('Bot package contains client.js; the desktop host-only runtime must not load the client surface')
  }
  return { pluginName: manifest.name, version: manifest.version, bundlePatch }
}

/**
 * Assert that a prepared bot generation is complete, matches its manifest and
 * carries the host-only ds-bot package plus every runtime dependency the host
 * imports at the top level.
 *
 * @param {string} generationDir directory containing `manifest.json` and `node_modules`.
 * @returns {{ pluginName: string, version: string, digest: string }}
 */
export function assertBotGenerationDirectory(generationDir) {
  const manifest = readJsonFile(join(generationDir, 'manifest.json'), 'bot generation manifest')
  if (manifest?.pluginName !== 'ds-bot') {
    throw new Error(`Expected bot generation pluginName "ds-bot", got ${JSON.stringify(manifest?.pluginName)}`)
  }
  for (const field of ['version', 'ref', 'tarballSha256', 'lockfileSha256', 'digest']) {
    if (typeof manifest[field] !== 'string' || manifest[field].trim() === '') {
      throw new Error(`Bot generation manifest is missing ${field}`)
    }
  }
  const validated = validateHostOnlyBotPackage(join(generationDir, 'node_modules', 'ds-bot'))
  if (validated.version !== manifest.version) {
    throw new Error(
      `Bot generation manifest version ${manifest.version} does not match ds-bot package version ${validated.version}`
    )
  }
  for (const dependency of REQUIRED_GENERATION_DEPENDENCIES) {
    const dependencyManifest = join(generationDir, 'node_modules', ...dependency.split('/'), 'package.json')
    if (!existsSync(dependencyManifest)) {
      throw new Error(`Bot generation is missing runtime dependency ${dependency}: ${dependencyManifest}`)
    }
  }
  return {
    pluginName: manifest.pluginName,
    version: manifest.version,
    digest: manifest.digest
  }
}