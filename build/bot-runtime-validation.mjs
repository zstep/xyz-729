import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const COMMIT_PATTERN = /^[0-9a-f]{40}$/u
const SHA256_PATTERN = /^[0-9a-f]{64}$/u
const HOST_ONLY_VIOLATION_CODE = 'BOT_HOST_ONLY_VIOLATION'

/** Runtime dependencies the vendored host must expose at the top of its generation. */
export const REQUIRED_GENERATION_DEPENDENCIES = Object.freeze([
  '@dagrejs/dagre',
  'jpeg-js',
  'jsonrepair',
  'ws',
  'semver',
  'playwright-core'
])

/** Contract shared by the vendored DS-Bot UI client plugin (`pengbao-bot-ui`). */
export const BOT_UI_PLUGIN_NAME = 'pengbao-desktop-bot-ui'
export const BOT_UI_LOCK_PLUGIN_NAME = 'pengbao-bot-ui'
export const BOT_UI_ARTIFACT = 'pengbao-bot-ui-client.js'
export const BOT_UI_MANIFEST = 'manifest.json'
export const BOT_UI_NOTICES = Object.freeze(['LICENSE', 'NOTICE'])
export const BOT_UI_MAX_BYTES = 3.5 * 1024 * 1024
export const BOT_UI_ALLOWED_EXTERNALS = Object.freeze([
  'react',
  'react-dom',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-ui-primitives/client'
])

/**
 * Markers that prove the bundle took over DSH's settings shell, conversation
 * slots or notifications. Keep this list identical to the pengbao-ui bundle
 * contract test so vendoring and CI enforce the same boundary.
 */
export const BOT_UI_FORBIDDEN_MARKERS = Object.freeze([
  'installSettingsShell',
  'SETTINGS_SHELL_CSS',
  'DSH_SHELL_CSS',
  'CONVERSATION_CSS',
  'DSH_CONVERSATION_CSS',
  'conversation.composer',
  'conversation.input',
  'conversation.chat',
  'settings.trigger',
  'settings.launcher',
  'sidebar.brand.mark',
  'sidebar.brand.name',
  'sidebar.footer.action',
  'NotificationWatcher',
  'notification-watcher',
  'settings-entry',
  'BotPanel',
  'DeepSeekSignIn',
  'SettingsDialog'
])

const BOT_UI_REQUIRE = /\brequire\(\s*["']([^"']+)["']\s*\)/gu
const BOT_UI_WRAPPER = /window\.__ModuleLoader__\.load\(\s*\{/u
const BOT_UI_MODULE_ID = /id\s*:\s*['"]pengbao-desktop-bot-ui['"]/u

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
 * Recompute the generation digest from the immutable manifest fields. The
 * generation assembler uses the same canonical object and key order.
 *
 * @param {{ pluginName: string, version: string, ref: string, tarballSha256: string, lockfileSha256: string }} manifest
 * @returns {string} lowercase hex SHA-256 of the canonical manifest body.
 */
export function computeBotGenerationDigest(manifest) {
  return createHash('sha256').update(JSON.stringify({
    pluginName: manifest.pluginName,
    version: manifest.version,
    ref: manifest.ref,
    tarballSha256: manifest.tarballSha256,
    lockfileSha256: manifest.lockfileSha256
  })).digest('hex')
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
  if (typeof manifest.version !== 'string' || !VERSION_PATTERN.test(manifest.version)) {
    throw new Error(`Bot generation manifest version is invalid: ${JSON.stringify(manifest.version)}`)
  }
  if (typeof manifest.ref !== 'string' || !COMMIT_PATTERN.test(manifest.ref)) {
    throw new Error(`Bot generation manifest ref must be a 40-character lowercase hex commit: ${JSON.stringify(manifest.ref)}`)
  }
  if (typeof manifest.tarballSha256 !== 'string' || !SHA256_PATTERN.test(manifest.tarballSha256)) {
    throw new Error(`Bot generation manifest tarballSha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(manifest.tarballSha256)}`)
  }
  if (typeof manifest.lockfileSha256 !== 'string' || !SHA256_PATTERN.test(manifest.lockfileSha256)) {
    throw new Error(`Bot generation manifest lockfileSha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(manifest.lockfileSha256)}`)
  }
  if (typeof manifest.digest !== 'string' || !SHA256_PATTERN.test(manifest.digest)) {
    throw new Error(`Bot generation manifest digest must be a 64-character lowercase hex sha256: ${JSON.stringify(manifest.digest)}`)
  }
  const validated = validateHostOnlyBotPackage(join(generationDir, 'node_modules', 'ds-bot'))
  if (validated.version !== manifest.version) {
    throw new Error(
      `Bot generation manifest version ${manifest.version} does not match ds-bot package version ${validated.version}`
    )
  }
  const recomputed = computeBotGenerationDigest(manifest)
  if (recomputed !== manifest.digest) {
    throw new Error(
      `Bot generation manifest digest mismatch: manifest declares ${manifest.digest}, computed ${recomputed}`
    )
  }
  for (const dependency of REQUIRED_GENERATION_DEPENDENCIES) {
    const dependencyManifest = join(generationDir, 'node_modules', ...dependency.split('/'), 'package.json')
    if (!existsSync(dependencyManifest)) {
      throw new Error(
        `Bot generation is missing runtime dependency ${dependency}: ${dependencyManifest}. `
        + 'Re-run `npm run bot:prepare` to rebuild the generation (offline environments need the pinned pengbao-bot tarball pre-seeded).'
      )
    }
  }
  return {
    pluginName: manifest.pluginName,
    version: manifest.version,
    digest: manifest.digest
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * Validate the manifest emitted by `pengbao-ui/build.mjs` for the vendored UI
 * bundle. `sourceRef` is informational: the build records the dirty/HEAD
 * revision of the source checkout, which is not the commit that commits dist.
 *
 * @param {unknown} manifest parsed `manifest.json`.
 * @param {string} [label]
 */
export function validateBotUiManifest(manifest, label = 'bot UI manifest') {
  if (manifest === null || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error(`Invalid ${label}: expected an object`)
  }
  if (manifest.schema !== 1) {
    throw new Error(`Unsupported ${label} schema: ${JSON.stringify(manifest.schema)}`)
  }
  if (manifest.pluginName !== BOT_UI_PLUGIN_NAME) {
    throw new Error(`Expected ${label} pluginName ${JSON.stringify(BOT_UI_PLUGIN_NAME)}, got ${JSON.stringify(manifest.pluginName)}`)
  }
  if (typeof manifest.version !== 'string' || !VERSION_PATTERN.test(manifest.version)) {
    throw new Error(`Invalid ${label} version: ${JSON.stringify(manifest.version)}`)
  }
  if (!Number.isSafeInteger(manifest.bytes) || manifest.bytes <= 0) {
    throw new Error(`Invalid ${label} bytes: ${JSON.stringify(manifest.bytes)}`)
  }
  if (typeof manifest.sha256 !== 'string' || !SHA256_PATTERN.test(manifest.sha256)) {
    throw new Error(`Invalid ${label} sha256: ${JSON.stringify(manifest.sha256)}`)
  }
  if (typeof manifest.sourceRef !== 'string' || !/^[0-9a-f]{40}(?:-dirty)?$/u.test(manifest.sourceRef)) {
    throw new Error(`Invalid ${label} sourceRef: ${JSON.stringify(manifest.sourceRef)}`)
  }
  if (!Array.isArray(manifest.externals) || manifest.externals.some(entry => typeof entry !== 'string')) {
    throw new Error(`${label} externals must be an array of module ids`)
  }
  for (const external of manifest.externals) {
    if (!BOT_UI_ALLOWED_EXTERNALS.includes(external)) {
      throw new Error(`${label} declares disallowed external ${JSON.stringify(external)}`)
    }
  }
  return manifest
}

/**
 * Validate the single-file UI bundle wrapper, external imports, forbidden
 * markers, size budget and digests.
 *
 * @param {string | Buffer} source bundle contents.
 * @param {{ expectedBytes?: number, expectedSha256?: string, label?: string }} [options]
 * @returns {{ bytes: number, sha256: string, externals: string[] }}
 */
export function validateBotUiClientSource(source, { expectedBytes, expectedSha256, label = 'bot UI client bundle' } = {}) {
  if (typeof source !== 'string' && !Buffer.isBuffer(source)) {
    throw new Error(`${label} must be a string or Buffer`)
  }
  const buffer = Buffer.isBuffer(source) ? source : Buffer.from(source, 'utf8')
  const bytes = buffer.byteLength
  const sha256 = createHash('sha256').update(buffer).digest('hex')
  if (expectedBytes !== undefined && bytes !== expectedBytes) {
    throw new Error(`${label} byte size mismatch: expected ${expectedBytes}, got ${bytes}`)
  }
  if (expectedSha256 !== undefined && sha256 !== expectedSha256) {
    throw new Error(`${label} sha256 mismatch: expected ${expectedSha256}, got ${sha256}`)
  }
  if (bytes > BOT_UI_MAX_BYTES) {
    throw new Error(`${label} is ${bytes} bytes, exceeding the ${BOT_UI_MAX_BYTES}-byte budget`)
  }
  const text = buffer.toString('utf8')
  if (!BOT_UI_WRAPPER.test(text)) {
    throw new Error(`${label} is not wrapped in window.__ModuleLoader__.load({...})`)
  }
  if (!BOT_UI_MODULE_ID.test(text)) {
    throw new Error(`${label} does not register module id ${JSON.stringify(BOT_UI_PLUGIN_NAME)}`)
  }
  for (const marker of BOT_UI_FORBIDDEN_MARKERS) {
    if (text.includes(marker)) {
      throw new Error(`${label} contains forbidden marker ${JSON.stringify(marker)}; the UI plugin must not take over DSH's settings shell, conversation slots or notifications`)
    }
  }
  const externals = [...new Set([...text.matchAll(BOT_UI_REQUIRE)].map(match => match[1]))].sort()
  for (const external of externals) {
    if (!BOT_UI_ALLOWED_EXTERNALS.includes(external)) {
      throw new Error(`${label} requires disallowed module ${JSON.stringify(external)}`)
    }
  }
  return { bytes, sha256, externals }
}

function validateUiExternalDeclarations(manifest, required, label = 'bot UI manifest') {
  for (const external of required) {
    if (!manifest.externals.includes(external)) {
      throw new Error(`${label} does not declare required external ${JSON.stringify(external)}`)
    }
  }
}

/**
 * Validate the 9-field UI lock and, when given the host lock, the cross-lock
 * alignment. The UI commit may move ahead of the host commit (W1 adds
 * `pengbao-ui/dist` on top of the vendored host revision); such a lock records
 * the matching host revision in `hostRef` and the vendor script proved it is an
 * ancestor. Versions always match exactly.
 *
 * @param {unknown} lock parsed `pengbao-bot-ui.lock.json`.
 * @param {{ hostLock?: unknown }} [options]
 */
export function validateBotUiLock(lock, { hostLock } = {}) {
  if (lock === null || typeof lock !== 'object' || Array.isArray(lock)) {
    throw new Error('Bot UI lock is missing or invalid')
  }
  if (lock.pluginName !== BOT_UI_LOCK_PLUGIN_NAME) {
    throw new Error(`Expected bot UI lock pluginName ${JSON.stringify(BOT_UI_LOCK_PLUGIN_NAME)}, got ${JSON.stringify(lock.pluginName)}`)
  }
  if (typeof lock.version !== 'string' || !VERSION_PATTERN.test(lock.version)) {
    throw new Error(`Bot UI lock version is invalid: ${JSON.stringify(lock.version)}`)
  }
  if (typeof lock.ref !== 'string' || !COMMIT_PATTERN.test(lock.ref)) {
    throw new Error(`Bot UI lock ref must be a 40-character lowercase hex commit: ${JSON.stringify(lock.ref)}`)
  }
  if (lock.hostRef !== undefined && (typeof lock.hostRef !== 'string' || !COMMIT_PATTERN.test(lock.hostRef))) {
    throw new Error(`Bot UI lock hostRef must be a 40-character lowercase hex commit: ${JSON.stringify(lock.hostRef)}`)
  }
  if (!isNonEmptyString(lock.tarball) || isAbsolute(lock.tarball) || lock.tarball.split(/[\\/]/u).includes('..')) {
    throw new Error(`Bot UI lock tarball must be a repository-relative path: ${JSON.stringify(lock.tarball)}`)
  }
  if (typeof lock.sha256 !== 'string' || !SHA256_PATTERN.test(lock.sha256)) {
    throw new Error(`Bot UI lock sha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(lock.sha256)}`)
  }
  if (lock.artifact !== BOT_UI_ARTIFACT) {
    throw new Error(`Bot UI lock artifact must be ${JSON.stringify(BOT_UI_ARTIFACT)}, got ${JSON.stringify(lock.artifact)}`)
  }
  if (typeof lock.artifactSha256 !== 'string' || !SHA256_PATTERN.test(lock.artifactSha256)) {
    throw new Error(`Bot UI lock artifactSha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(lock.artifactSha256)}`)
  }
  if (lock.manifest !== BOT_UI_MANIFEST) {
    throw new Error(`Bot UI lock manifest must be ${JSON.stringify(BOT_UI_MANIFEST)}, got ${JSON.stringify(lock.manifest)}`)
  }
  if (hostLock !== undefined) {
    if (hostLock === null || typeof hostLock !== 'object' || Array.isArray(hostLock)) {
      throw new Error('Host bot lock is missing or invalid')
    }
    if (typeof hostLock.version !== 'string' || !VERSION_PATTERN.test(hostLock.version)) {
      throw new Error(`Host bot lock version is invalid: ${JSON.stringify(hostLock.version)}`)
    }
    if (lock.version !== hostLock.version) {
      throw new Error(`Bot UI lock version ${lock.version} does not match host bot lock version ${hostLock.version}`)
    }
    if (lock.ref !== hostLock.ref && lock.hostRef !== hostLock.ref) {
      throw new Error(
        `Bot UI lock ref ${lock.ref} does not match host bot ref ${hostLock.ref} and does not record it as hostRef`
      )
    }
  }
  return lock
}

function readJsonFileIfExists(path, label) {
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
 * Assert that an unpacked UI directory carries the manifest, artifact,
 * license/notice and matches its manifest (and optional lock expectations).
 *
 * @param {string} uiDir directory containing `manifest.json` and the client bundle.
 * @param {{ version?: string, artifact?: string, artifactSha256?: string }} [expected]
 * @returns {{ pluginName: string, version: string, bytes: number, artifactSha256: string }}
 */
export function assertBotUiDirectory(uiDir, expected) {
  if (!isNonEmptyString(uiDir)) throw new Error('A bot UI directory is required')
  const manifestPath = join(uiDir, BOT_UI_MANIFEST)
  const manifest = validateBotUiManifest(readJsonFileIfExists(manifestPath, 'bot UI manifest'), 'bot UI manifest')
  if (expected !== undefined) {
    if (expected === null || typeof expected !== 'object') {
      throw new Error('Expected bot UI lock is missing or invalid')
    }
    if (expected.version !== undefined && expected.version !== manifest.version) {
      throw new Error(`Bot UI manifest version ${manifest.version} does not match lock version ${expected.version}`)
    }
    if (expected.artifact !== undefined && expected.artifact !== BOT_UI_ARTIFACT) {
      throw new Error(`Bot UI lock artifact must be ${JSON.stringify(BOT_UI_ARTIFACT)}, got ${JSON.stringify(expected.artifact)}`)
    }
    if (expected.artifactSha256 !== undefined && expected.artifactSha256 !== manifest.sha256) {
      throw new Error(`Bot UI manifest sha256 ${manifest.sha256} does not match lock artifactSha256 ${expected.artifactSha256}`)
    }
  }
  const artifactPath = join(uiDir, BOT_UI_ARTIFACT)
  let artifact
  try {
    artifact = readFileSync(artifactPath)
  } catch (error) {
    throw new Error(`Missing bot UI artifact: ${artifactPath}`, { cause: error })
  }
  const validated = validateBotUiClientSource(artifact, {
    expectedBytes: manifest.bytes,
    expectedSha256: manifest.sha256,
    label: BOT_UI_ARTIFACT
  })
  validateUiExternalDeclarations(manifest, validated.externals)
  for (const notice of BOT_UI_NOTICES) {
    const noticePath = join(uiDir, notice)
    if (!existsSync(noticePath) || !statSync(noticePath).isFile() || readFileSync(noticePath).byteLength === 0) {
      throw new Error(`Bot UI directory is missing ${notice}: ${noticePath}`)
    }
  }
  return {
    pluginName: manifest.pluginName,
    version: manifest.version,
    bytes: validated.bytes,
    artifactSha256: validated.sha256
  }
}