import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  BOT_CATALOG_CACHE_MAX_AGE_MS,
  BOT_MARKET_TIMEOUT_MS,
  MAX_BOT_CATALOG_BYTES,
  MAX_BOT_CATALOG_ENTRIES,
  MAX_BOT_PACKAGE_BYTES,
  PACKAGE_ID_PATTERN,
  SEMVER_PATTERN,
  SHA256_PATTERN,
  normalizeBotCatalogUrl
} from './constants.mjs'

export {
  BOT_CATALOG_CACHE_MAX_AGE_MS as CACHE_MAX_AGE_MS,
  BOT_MARKET_TIMEOUT_MS as FETCH_TIMEOUT_MS,
  MAX_BOT_CATALOG_BYTES,
  MAX_BOT_CATALOG_ENTRIES,
  MAX_BOT_PACKAGE_BYTES
} from './constants.mjs'

const SOURCE_TYPES = Object.freeze(['enterprise', 'team'])
const SUMMARY_FIELDS = Object.freeze(['skills', 'connectors', 'tasks', 'workdirInit'])

export class CatalogError extends Error {
  constructor(message, status = 502) {
    super(message)
    this.name = 'CatalogError'
    this.status = status
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isText = value => typeof value === 'string' && value.trim() !== ''
const fail = message => { throw new CatalogError(message, 502) }

function validateCategory(category, categories) {
  if (!isObject(category) || !isText(category.id) || categories.has(category.id)) {
    fail('Invalid bot catalog category.')
  }
  const name = category.name
  if (!isObject(name) || !isText(name.zh) || !isText(name.en)) fail('Invalid bot catalog category.')
  categories.add(category.id)
}

function validateSummary(summary) {
  if (!isObject(summary)) fail('Invalid bot catalog entry.')
  for (const field of SUMMARY_FIELDS) {
    if (!Number.isSafeInteger(summary[field]) || summary[field] < 0) fail('Invalid bot catalog entry.')
  }
}

function validateEntry(entry) {
  if (!isObject(entry) || !isText(entry.id) || !PACKAGE_ID_PATTERN.test(entry.packageId ?? '')) {
    fail('Invalid bot catalog entry.')
  }
  if (!SOURCE_TYPES.includes(entry.sourceType)) fail('Invalid bot catalog entry.')
  if (entry.sourceType === 'team' && !isText(entry.teamId)) fail('Invalid bot catalog entry.')
  if (!isText(entry.owner) || typeof entry.title !== 'string' || entry.title.trim() === ''
    || entry.title.length > 80 || typeof entry.descriptionZh !== 'string'
    || entry.descriptionZh.trim() === '' || entry.descriptionZh.length > 2000) {
    fail('Invalid bot catalog entry.')
  }
  if (entry.descriptionEn !== undefined
    && (typeof entry.descriptionEn !== 'string' || entry.descriptionEn.length > 2000)) {
    fail('Invalid bot catalog entry.')
  }
  if (typeof entry.version !== 'string' || !SEMVER_PATTERN.test(entry.version)
    || typeof entry.category !== 'string' || typeof entry.license !== 'string') {
    fail('Invalid bot catalog entry.')
  }
  const distribution = entry.distribution
  if (!isObject(distribution) || !SHA256_PATTERN.test(distribution.sha256 ?? '')
    || !Number.isSafeInteger(distribution.bytes) || distribution.bytes < 1
    || distribution.bytes > MAX_BOT_PACKAGE_BYTES) {
    fail('Invalid bot catalog entry.')
  }
  if (entry.minDesktopVersion !== undefined
    && (typeof entry.minDesktopVersion !== 'string' || !SEMVER_PATTERN.test(entry.minDesktopVersion))) {
    fail('Invalid bot catalog entry.')
  }
  validateSummary(entry.summary)
  if (entry.mine !== undefined && typeof entry.mine !== 'boolean') fail('Invalid bot catalog entry.')
}

export function validateBotCatalog(value) {
  if (!isObject(value) || value.schemaVersion !== 1 || value.kind !== 'bot-catalog') {
    fail('Unsupported bot catalog.')
  }
  if (value.source !== undefined && value.source !== 'pengbao') fail('Unsupported bot catalog.')
  if (!Array.isArray(value.categories)) fail('Invalid bot catalog.')
  const categories = new Set()
  for (const category of value.categories) validateCategory(category, categories)
  if (!Array.isArray(value.bots) || value.bots.length > MAX_BOT_CATALOG_ENTRIES) {
    fail('Invalid bot catalog.')
  }
  for (const entry of value.bots) validateEntry(entry)
  const normalized = structuredClone(value)
  normalized.source = 'pengbao'
  return normalized
}

function withForce(url) {
  try {
    const parsed = new URL(url)
    parsed.searchParams.set('force', '1')
    return parsed.href
  } catch {
    return `${url}${url.includes('?') ? '&' : '?'}force=1`
  }
}

async function readBoundedBody(response, max) {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) {
    await response.body?.cancel().catch(() => { /* Already closed. */ })
    throw new CatalogError('Bot catalog is too large.', 502)
  }
  const reader = response.body?.getReader()
  if (!reader) {
    const bytes = new Uint8Array(await response.arrayBuffer())
    if (bytes.byteLength > max) throw new CatalogError('Bot catalog is too large.', 502)
    return bytes
  }
  const chunks = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > max) {
        await reader.cancel().catch(() => { /* Already closed. */ })
        throw new CatalogError('Bot catalog is too large.', 502)
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(length)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return bytes
}

export function createBotCatalogReader({
  url = 'disabled://bot-market',
  fetch: fetchCatalog = globalThis.fetch,
  cachePath,
  cacheKey,
  now = () => Date.now(),
  onWarning
} = {}) {
  const catalogUrl = normalizeBotCatalogUrl(url) || 'disabled://bot-market'
  const snapshotKey = cacheKey ?? catalogUrl
  let cached
  let fetchedAt = 0
  const pending = new Map()
  const warn = (stage, error) => onWarning?.(new Error(`Bot catalog ${stage}: ${error instanceof Error ? error.message : String(error)}`))

  const readSnapshot = async () => {
    if (!cachePath) return undefined
    let handle
    try {
      handle = await open(cachePath, 'r')
      if ((await handle.stat()).size > MAX_BOT_CATALOG_BYTES + 4096) fail('Bot catalog cache is too large.')
      const bytes = Buffer.alloc(MAX_BOT_CATALOG_BYTES + 4097)
      let bytesRead = 0
      while (bytesRead < bytes.length) {
        const chunk = await handle.read(bytes, bytesRead, bytes.length - bytesRead, bytesRead)
        if (chunk.bytesRead === 0) break
        bytesRead += chunk.bytesRead
      }
      const snapshot = JSON.parse(bytes.subarray(0, bytesRead).toString('utf8'))
      if (!isObject(snapshot) || snapshot.schemaVersion !== 1 || snapshot.key !== snapshotKey
        || !Number.isFinite(snapshot.savedAt) || snapshot.savedAt < 0) {
        fail('Invalid bot catalog cache.')
      }
      return validateBotCatalog(snapshot.catalog)
    } catch (error) {
      if (error?.code !== 'ENOENT') warn('cache read failed', error)
      return undefined
    } finally {
      if (handle) await handle.close().catch(error => warn('cache close failed', error))
    }
  }

  const writeSnapshot = async () => {
    if (!cachePath) return
    const temporary = `${cachePath}.${randomUUID()}.tmp`
    try {
      await mkdir(dirname(cachePath), { recursive: true })
      await writeFile(
        temporary,
        JSON.stringify({ schemaVersion: 1, key: snapshotKey, savedAt: fetchedAt, catalog: cached }),
        { flag: 'wx', mode: 0o600 }
      )
      await rename(temporary, cachePath)
    } catch (error) {
      warn('cache write failed', error)
    } finally {
      await unlink(temporary).catch(error => { if (error?.code !== 'ENOENT') warn('cache cleanup failed', error) })
    }
  }

  const fetchFresh = async (force) => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(new Error('Bot catalog request timed out.')), BOT_MARKET_TIMEOUT_MS)
    try {
      const response = await fetchCatalog(force ? withForce(catalogUrl) : catalogUrl, {
        headers: { accept: 'application/json' },
        signal: controller.signal
      })
      if (!response.ok) {
        if (response.status === 401) {
          await response.body?.cancel().catch(() => { /* Already closed. */ })
          throw new CatalogError('Bot catalog returned HTTP 401.', 401)
        }
        throw new CatalogError(`Bot catalog returned HTTP ${response.status}.`, 502)
      }
      const bytes = await readBoundedBody(response, MAX_BOT_CATALOG_BYTES)
      let value
      try {
        value = JSON.parse(new TextDecoder().decode(bytes))
      } catch {
        fail('Bot catalog returned invalid JSON.')
      }
      cached = validateBotCatalog(value)
      fetchedAt = now()
      await writeSnapshot()
      return { catalog: structuredClone(cached), stale: false }
    } finally {
      clearTimeout(timeout)
    }
  }

  const read = async ({ force = false, cachedOnly = false } = {}) => {
    if (cachedOnly) {
      const snapshot = cached ?? await readSnapshot()
      return { catalog: snapshot ? structuredClone(snapshot) : null, stale: Boolean(snapshot) }
    }
    if (!force && cached && now() - fetchedAt < BOT_CATALOG_CACHE_MAX_AGE_MS) {
      return { catalog: structuredClone(cached), stale: false }
    }
    // Forced refreshes never join a plain in-flight read: they must reach the
    // upstream instead of reusing a response the server may have cached.
    const key = force ? 'force' : 'normal'
    if (!pending.has(key)) {
      const operation = fetchFresh(force).catch(async error => {
        warn('fetch failed', error)
        const fallback = cached ?? await readSnapshot()
        if (fallback) return { catalog: structuredClone(fallback), stale: true }
        if (error instanceof CatalogError) throw error
        throw new CatalogError('Could not read the Bot catalog.', 502)
      }).finally(() => { pending.delete(key) })
      pending.set(key, operation)
    }
    return pending.get(key)
  }

  return { read }
}
