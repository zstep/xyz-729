import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { isMap, isSeq, parseDocument } from 'yaml'

export const DEFAULT_MARKET_VERSION = 'latest'
export const LEGACY_MARKET_VERSION = '1.66.47'
export const MARKET_PACKAGE = 'dshmarket'
export const MARKET_SPEC = `${MARKET_PACKAGE}@${DEFAULT_MARKET_VERSION}`
export const DEFAULT_MARKET_PROFILE = 'desktop'
const SUPPORTED_VERSION_SPECS = new Set([DEFAULT_MARKET_VERSION, LEGACY_MARKET_VERSION])
const STATE_FILE = 'desktop-default-market.json'
const MARKET_ID = 'plugin-market'
const LEGACY_PROFILE = 'web'

async function optional(path) {
  try { return await readFile(path, 'utf8') } catch (error) {
    if (error?.code === 'ENOENT') return undefined
    throw error
  }
}

async function save(directory, value) {
  await mkdir(directory, { recursive: true })
  const target = join(directory, STATE_FILE)
  const temporary = `${target}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
    await rename(temporary, target)
  } finally { await rm(temporary, { force: true }) }
}

export async function readDefaultMarketIntent(directory) {
  const source = await optional(join(directory, STATE_FILE))
  if (source === undefined) return undefined
  const state = JSON.parse(source)
  if (state?.version !== 1 || !['pending', 'completed', 'adopted', 'skipped'].includes(state.status) ||
    !SUPPORTED_VERSION_SPECS.has(state.versionSpec)) throw new Error('Unsupported default market intent; preserving it for recovery')
  return state
}

function marketConfigState(text) {
  const document = parseDocument(text ?? '[]\n', { logLevel: 'silent' })
  if (document.errors.length || !isSeq(document.contents)) throw new Error('Default market requires a valid Profile patch list')
  let state = 'none'
  const visit = list => {
    for (const item of list) {
      if (!isMap(item)) continue
      if (item.get('id') === MARKET_ID && item.has('config')) {
        const config = item.get('config')
        const indexes = isMap(config) ? config.get('indexes') : undefined
        state = isSeq(indexes) && indexes.items.length === 0 ? 'empty' : 'custom'
      }
      const inserted = item.get('insert')
      if (isSeq(inserted)) visit(inserted.items)
    }
  }
  visit(document.contents.items)
  return state
}

function profileDirectory(home, profile) {
  return join(home, 'profiles', profile)
}

function legacyProfileDirectory(home, profile) {
  return profile === LEGACY_PROFILE ? undefined : profileDirectory(home, LEGACY_PROFILE)
}

async function readMarketDisabled(directory) {
  try {
    const state = JSON.parse(await optional(join(directory, '.dsh-market', 'state.json')) ?? '{}')
    return Array.isArray(state.disabled) && state.disabled.includes(MARKET_PACKAGE)
  } catch { /* An unreadable market state must not force a default install. */ }
  return false
}

async function marketDisabled(directory, home, legacyDirectory) {
  if (await readMarketDisabled(directory)) return true
  if (legacyDirectory !== undefined && await readMarketDisabled(legacyDirectory)) return true
  try {
    const host = JSON.parse(await optional(join(home, 'desktop-host-plugins.json')) ?? '{}')
    if (Array.isArray(host.disabled) && host.disabled.includes(MARKET_PACKAGE)) return true
  } catch { /* Leave the default pending instead of treating the file as consent. */ }
  return false
}

async function declaredManifest(directory) {
  const source = await optional(join(directory, 'package.json'))
  return source === undefined ? {} : JSON.parse(source)
}

async function legacyIntent(home, profile) {
  const directory = legacyProfileDirectory(home, profile)
  if (directory === undefined) return undefined
  return await readDefaultMarketIntent(directory)
}

/**
 * Resolve the compatibility directory/state for callers that only have the
 * active Home and profile. Legacy Desktop builds wrote the once-only market
 * intent into profiles/web; preserve terminal tombstones and retry a pending
 * intent in the active profile instead of silently re-seeding it.
 */
async function intentForProvisioning(home, profile) {
  const directory = profileDirectory(home, profile)
  const saved = await readDefaultMarketIntent(directory)
  if (saved !== undefined) return { directory, state: saved }
  const legacy = await legacyIntent(home, profile)
  if (legacy === undefined) return { directory, state: undefined }
  await save(directory, legacy)
  return { directory, state: legacy }
}

export async function prepareDefaultMarketIntent(home, options = {}) {
  const profile = options.profile ?? DEFAULT_MARKET_PROFILE
  const directory = profileDirectory(home, profile)
  const previous = await readDefaultMarketIntent(directory)
  if (previous) return previous
  const legacyDirectory = legacyProfileDirectory(home, profile)
  const legacy = await legacyIntent(home, profile)
  // Preserve a prior user decision (completed/adopted/skipped including
  // user-removed, disabled and explicit empty indexes) as a durable tombstone.
  if (legacy !== undefined && legacy.status !== 'pending' && options.removed !== true) {
    await save(directory, legacy)
    return legacy
  }
  const manifest = await declaredManifest(directory)
  const patchState = marketConfigState(await optional(join(directory, 'cordis.patch.yml')))
  const homeState = marketConfigState(await optional(join(home, 'cordis.patch.yml')))
  let legacyState = 'none'
  if (legacyDirectory !== undefined) {
    try {
      legacyState = marketConfigState(await optional(join(legacyDirectory, 'cordis.patch.yml')))
    } catch { /* A malformed legacy profile patch must not block the active profile. */ }
  }
  const disabled = await marketDisabled(directory, home, legacyDirectory)
  const installed = manifest.dependencies?.[MARKET_PACKAGE] !== undefined || manifest.dsh?.profile?.bundles?.includes(MARKET_PACKAGE)
  const status = options.removed || disabled ? 'skipped'
    : installed ? 'adopted'
      : patchState === 'empty' || homeState === 'empty' || legacyState === 'empty' ? 'skipped'
        : 'pending'
  const reason = status === 'pending'
    ? (legacy?.reason ?? (options.fresh ? 'fresh-profile' : 'default-migration'))
    : status === 'skipped'
      ? (options.removed ? 'user-removed' : disabled ? 'disabled' : 'user-configured-indexes')
      : undefined
  const state = { version: 1, status, versionSpec: DEFAULT_MARKET_VERSION,
    ...(reason === undefined ? {} : { reason }) }
  await save(directory, state)
  return state
}

export async function markDefaultMarketInstalled(directory, application = 'restart-required') {
  const previous = await readDefaultMarketIntent(directory)
  const state = { version: 1, status: 'completed', versionSpec: DEFAULT_MARKET_VERSION, application,
    ...(previous?.reason === undefined ? {} : { reason: previous.reason }) }
  await save(directory, state)
  return state
}

export async function markDefaultMarketAdopted(directory) {
  const previous = await readDefaultMarketIntent(directory)
  const state = { version: 1, status: 'adopted', versionSpec: DEFAULT_MARKET_VERSION,
    ...(previous?.reason === undefined ? {} : { reason: previous.reason }) }
  await save(directory, state)
  return state
}

/** Keep a retryable pending intent with diagnostics for the next launch. */
export async function markDefaultMarketFailed(directory, failure = {}) {
  const previous = await readDefaultMarketIntent(directory)
  if (previous === undefined) return undefined
  const message = typeof failure.message === 'string' && failure.message
    ? failure.message.slice(0, 800)
    : 'plugin market installation failed'
  const state = {
    ...previous,
    version: 1,
    status: 'pending',
    versionSpec: DEFAULT_MARKET_VERSION,
    reason: previous.status === 'pending' && previous.reason !== undefined ? previous.reason : 'default-migration',
    lastFailure: {
      at: new Date().toISOString(),
      application: typeof failure.application === 'string' ? failure.application : 'failed',
      ...(typeof failure.code === 'string' && failure.code !== '' ? { code: failure.code } : {}),
      message
    }
  }
  await save(directory, state)
  return state
}

export async function markDefaultMarketRemoved(directory) {
  const state = { version: 1, status: 'skipped', versionSpec: DEFAULT_MARKET_VERSION, reason: 'user-removed' }
  await save(directory, state)
  return state
}

/**
 * Consume the once-only pending intent through ordinary Plugin Manager
 * verification. Runs in a background lifecycle effect, never awaited by
 * startup, and does not depend on the optional experimental pluginMarket
 * service. Failures remain pending with lastFailure for the next launch or a
 * manual retry from the plugin market entry.
 */
export async function provisionDefaultMarket({
  home,
  pluginManager,
  signal,
  report = () => {},
  profile = DEFAULT_MARKET_PROFILE
}) {
  const { directory, state } = await intentForProvisioning(home, profile)
  if (state?.status !== 'pending' || signal?.aborted) return state
  const legacyDirectory = legacyProfileDirectory(home, profile)
  try {
    if (await marketDisabled(directory, home, legacyDirectory)) {
      const skipped = { version: 1, status: 'skipped', versionSpec: DEFAULT_MARKET_VERSION, reason: 'disabled' }
      await save(directory, skipped)
      return skipped
    }
    if (signal?.aborted) return state
    if (typeof pluginManager?.listBundles !== 'function' || typeof pluginManager?.installBundle !== 'function') {
      throw new Error('Plugin Manager is unavailable for the default plugin market installation')
    }
    const bundles = await pluginManager.listBundles()
    const installed = Array.isArray(bundles)
      ? bundles.find(item => item?.name === MARKET_PACKAGE && item.installed === true)
      : undefined
    if (installed !== undefined) return await markDefaultMarketAdopted(directory)
    if (signal?.aborted) return state
    const result = await pluginManager.installBundle(MARKET_SPEC, {
      expectedName: MARKET_PACKAGE,
      enabled: true
    })
    if (signal?.aborted) return state
    const succeeded = result !== null && typeof result === 'object' &&
      (result.application === 'applied' || result.application === 'restart-required') &&
      (result.bundle === undefined || result.bundle === MARKET_PACKAGE) &&
      (result.version === undefined || (typeof result.version === 'string' && result.version !== ''))
    if (succeeded) return await markDefaultMarketInstalled(directory, result.application)
    const message = result?.error?.diagnostic || result?.error?.message || result?.error?.code ||
      `Plugin Manager returned ${String(result?.application ?? 'no result')} for ${MARKET_PACKAGE}`
    const failed = await markDefaultMarketFailed(directory, {
      application: result?.application,
      code: result?.error?.code,
      message
    })
    report(new Error(`Default plugin market install failed: ${message}`))
    return failed ?? state
  } catch (error) {
    if (signal?.aborted) return state
    const failed = await markDefaultMarketFailed(directory, {
      message: error instanceof Error ? error.message : String(error)
    }).catch(() => state)
    report(error)
    return failed ?? state
  }
}
