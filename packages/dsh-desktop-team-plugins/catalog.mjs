import { mkdir, open, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { randomUUID } from 'node:crypto'

const MAX_CATALOG_BYTES = 2 * 1024 * 1024
const FETCH_TIMEOUT_MS = 30_000
const CACHE_MAX_AGE_MS = 15 * 60 * 1000
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,79}$/
const SLUG = /^[a-z0-9][a-z0-9._-]{0,99}$/

export class CatalogError extends Error {
  constructor(message, status = 502) { super(message); this.status = status }
}

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const text = value => typeof value === 'string' && value.trim() !== ''
const fail = message => { throw new CatalogError(message) }

export function validatePluginCatalog(value) {
  if (!object(value) || value.schemaVersion !== 2 || value.kind !== 'catalog' || value.source !== 'pengbao') fail('Unsupported team plugin catalog.')
  if (!Array.isArray(value.categories) || !Array.isArray(value.plugins)) fail('Invalid team plugin catalog.')
  const categories = new Map()
  for (const category of value.categories) {
    if (!object(category) || !text(category.id) || !object(category.name) || !text(category.name.zh) || categories.has(category.id)) fail('Invalid team plugin catalog category.')
    categories.set(category.id, category.name.zh)
  }
  const ids = new Set()
  for (const entry of value.plugins) {
    const distribution = entry?.distribution
    if (!object(entry) || !text(entry.id) || ids.has(entry.id) || entry.source !== 'pengbao'
      || !SLUG.test(entry.repository || '') || entry.id !== `pengbao/${entry.repository}`
      || !text(entry.owner) || !text(entry.name) || !PACKAGE_NAME.test(entry.packageName || '')
      || !categories.has(entry.category) || !object(entry.description) || !text(entry.description.zh) || !text(entry.description.en)
      || !text(entry.version) || !text(entry.license) || !object(distribution) || distribution.type !== 'pengbao'
      || distribution.name !== entry.packageName || distribution.version !== entry.version
      || typeof distribution.url !== 'string' || !distribution.url.startsWith(`download/${entry.repository}/`)
      || !/^[a-f0-9]{64}$/.test(distribution.sha256 || '')
      || !Number.isSafeInteger(distribution.bytes) || distribution.bytes <= 0 || distribution.bytes > 8 * 1024 * 1024) {
      fail('Invalid team plugin catalog entry.')
    }
    ids.add(entry.id)
  }
  return structuredClone(value)
}

export function createPluginCatalogReader({ fetch: fetchCatalog = globalThis.fetch, url = 'disabled://team-plugins', now = Date.now, cachePath, cacheKey, onWarning } = {}) {
  const snapshotKey = cacheKey ?? url
  let cached
  let fetchedAt = 0
  let pending
  const warn = (stage, error) => onWarning?.(new Error(`Team plugin catalog ${stage}: ${error instanceof Error ? error.message : String(error)}`))

  const readSnapshot = async () => {
    if (!cachePath) return undefined
    let handle
    try {
      handle = await open(cachePath, 'r')
      if ((await handle.stat()).size > MAX_CATALOG_BYTES + 4096) fail('Team plugin catalog cache is too large.')
      const bytes = Buffer.alloc(MAX_CATALOG_BYTES + 4097)
      let bytesRead = 0
      while (bytesRead < bytes.length) {
        const chunk = await handle.read(bytes, bytesRead, bytes.length - bytesRead, bytesRead)
        if (chunk.bytesRead === 0) break
        bytesRead += chunk.bytesRead
      }
      const snapshot = JSON.parse(bytes.subarray(0, bytesRead).toString('utf8'))
      if (!object(snapshot) || snapshot.schemaVersion !== 1 || snapshot.url !== snapshotKey
        || !Number.isFinite(snapshot.fetchedAt) || snapshot.fetchedAt < 0) fail('Invalid team plugin catalog cache.')
      return validatePluginCatalog(snapshot.catalog)
    } catch (error) {
      if (error?.code !== 'ENOENT') warn('cache read failed', error)
      return undefined
    } finally { if (handle) await handle.close().catch(error => warn('cache close failed', error)) }
  }

  const writeSnapshot = async () => {
    if (!cachePath) return
    const temporary = `${cachePath}.${randomUUID()}.tmp`
    try {
      await mkdir(dirname(cachePath), { recursive: true })
      await writeFile(temporary, JSON.stringify({ schemaVersion: 1, url: snapshotKey, fetchedAt, catalog: cached }), { flag: 'wx', mode: 0o600 })
      await rename(temporary, cachePath)
    } catch (error) {
      warn('cache write failed', error)
    } finally { await unlink(temporary).catch(error => { if (error?.code !== 'ENOENT') warn('cache cleanup failed', error) }) }
  }

  const fetchFresh = async () => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(new Error('Team plugin catalog request timed out.')), FETCH_TIMEOUT_MS)
    try {
      const response = await fetchCatalog(url, { headers: { accept: 'application/json' }, signal: controller.signal })
      if (!response.ok) throw new CatalogError(`Team plugin catalog returned HTTP ${response.status}.`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.byteLength > MAX_CATALOG_BYTES) throw new CatalogError('Team plugin catalog is too large.')
      let value
      try { value = JSON.parse(new TextDecoder().decode(bytes)) } catch { fail('Team plugin catalog returned invalid JSON.') }
      cached = validatePluginCatalog(value)
      fetchedAt = now()
      await writeSnapshot()
      return { catalog: structuredClone(cached), stale: false }
    } finally { clearTimeout(timeout) }
  }

  return async function readCatalog({ force = false, cachedOnly = false } = {}) {
    if (cachedOnly) {
      const snapshot = cached || await readSnapshot()
      const catalog = cached || snapshot
      return { catalog: catalog ? structuredClone(catalog) : null, stale: Boolean(catalog) }
    }
    if (!force && cached && now() - fetchedAt < CACHE_MAX_AGE_MS) return { catalog: structuredClone(cached), stale: false }
    if (!pending) pending = fetchFresh().catch(async error => {
      warn('fetch failed', error)
      const fallback = cached || await readSnapshot()
      if (fallback) return { catalog: structuredClone(fallback), stale: true }
      throw error
    }).finally(() => { pending = undefined })
    return pending
  }
}
