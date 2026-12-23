import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CatalogError, createBotCatalogReader, validateBotCatalog } from '../packages/pengbao-desktop-bots/catalog.mjs'
import { BotMarketError, createBotMarketClient } from '../packages/pengbao-desktop-bots/market-client.mjs'
import { createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const MARKET_BASE = 'http://127.0.0.1:4000/desktop-bots/'
// The Phase 1A catalog lives at the market base path, without a /catalog suffix.
const CATALOG_URL = 'http://127.0.0.1:4000/desktop-bots'
const MARKET_TOKEN = 't'.repeat(40)
const isCatalogTarget = target => target === CATALOG_URL || target.startsWith(`${CATALOG_URL}?`)

function botEntry(overrides = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    packageId: 'demo-bot',
    sourceType: 'enterprise',
    teamId: '',
    teamName: '',
    owner: 'Alice',
    title: '演示 Bot',
    descriptionZh: '中文简介',
    descriptionEn: 'English description',
    avatarUrl: null,
    category: 'general',
    license: 'Internal',
    version: '1.0.0',
    distribution: {
      url: '11111111-1111-4111-8111-111111111111/download/1.0.0',
      sha256: 'a'.repeat(64),
      bytes: 1024
    },
    minDesktopVersion: '0.0.0',
    summary: { skills: 1, connectors: 0, tasks: 0, workdirInit: 0 },
    mine: false,
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    ...overrides
  }
}

function catalog(overrides = {}) {
  return {
    schemaVersion: 1,
    kind: 'bot-catalog',
    source: 'pengbao',
    categories: [
      { id: 'general', name: { zh: '通用', en: 'General' } },
      { id: 'other', name: { zh: '其他', en: 'Other' } }
    ],
    bots: [botEntry()],
    ...overrides
  }
}

function caught(fn) {
  try {
    fn()
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to throw.')
}

function localRequest(path, method = 'GET') {
  return new Request(`http://127.0.0.1/api/desktop-bots/${path}`, { method })
}

async function hostWith(config = {}, fetchImpl, deps = {}) {
  const root = await mkdtemp(join(tmpdir(), 'bots-market-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    catalogUrl: CATALOG_URL,
    marketBaseUrl: MARKET_BASE,
    marketToken: MARKET_TOKEN,
    ...config
  }, { ...(fetchImpl ? { fetch: fetchImpl } : {}), ...deps })
  return { root, host }
}

describe('bot catalog', () => {
  it('validates_catalog_entries', () => {
    const valid = validateBotCatalog(catalog())
    expect(valid.schemaVersion).toBe(1)
    expect(valid.kind).toBe('bot-catalog')
    expect(valid.source).toBe('pengbao')
    expect(valid.categories).toEqual([
      { id: 'general', name: { zh: '通用', en: 'General' } },
      { id: 'other', name: { zh: '其他', en: 'Other' } }
    ])
    expect(valid.bots).toHaveLength(1)
    expect(valid.bots[0].packageId).toBe('demo-bot')

    // `source` may be omitted and is normalized to pengbao.
    const omitted = catalog()
    delete omitted.source
    expect(validateBotCatalog(omitted).source).toBe('pengbao')

    // An empty bot list is valid; a team entry with a teamId is valid.
    expect(validateBotCatalog(catalog({ bots: [] })).bots).toEqual([])
    const team = validateBotCatalog(catalog({ bots: [botEntry({ sourceType: 'team', teamId: 'team-1' })] }))
    expect(team.bots[0].teamId).toBe('team-1')

    const base = botEntry()
    const bad = [
      catalog({ schemaVersion: 2 }),
      catalog({ kind: 'catalog' }),
      catalog({ source: 'other' }),
      catalog({ bots: Array.from({ length: 501 }, (_, index) => botEntry({ id: `bot-${index}` })) }),
      catalog({ bots: [botEntry({ sourceType: 'public' })] }),
      catalog({ bots: [botEntry({ distribution: { ...base.distribution, sha256: 'a'.repeat(10) } })] }),
      catalog({ bots: [botEntry({ distribution: { ...base.distribution, bytes: 9 * 1024 * 1024 } })] }),
      catalog({ bots: [botEntry({ distribution: { ...base.distribution, bytes: 0 } })] }),
      catalog({ bots: [botEntry({ version: 'v1' })] }),
      catalog({ bots: [botEntry({ minDesktopVersion: 'nope' })] }),
      catalog({ bots: [botEntry({ sourceType: 'team', teamId: '' })] }),
      catalog({ bots: [botEntry({ packageId: 'Demo_Bot' })] }),
      catalog({ bots: [botEntry({ title: '' })] }),
      catalog({ bots: [botEntry({ title: 'x'.repeat(81) })] }),
      catalog({ bots: [botEntry({ descriptionZh: 'x'.repeat(2001) })] }),
      catalog({ bots: [botEntry({ summary: { skills: -1, connectors: 0, tasks: 0, workdirInit: 0 } })] }),
      catalog({ bots: [botEntry({ summary: { skills: 1.5, connectors: 0, tasks: 0, workdirInit: 0 } })] }),
      catalog({ bots: [botEntry({ mine: 'yes' })] }),
      catalog({ categories: [{ id: 'general', name: 'General' }] }),
      catalog({ categories: [{ id: 'general', name: { zh: '通用' } }] }),
      catalog({ categories: [{ id: 'general', name: { en: 'General' } }] }),
      catalog({ categories: [{ id: 'general', name: { zh: '通用', en: '' } }] })
    ]
    for (const value of bad) {
      const error = caught(() => validateBotCatalog(value))
      expect(error).toBeInstanceOf(CatalogError)
      expect(error.status).toBe(502)
    }
  })

  it('catalog_cache_and_stale_fallback', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-catalog-'))
    roots.push(root)
    const cachePath = join(root, 'bot-catalog-cache.json')
    let fail = false
    let clock = 1_000_000
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      calls.push({ url: String(url), accept: new Headers(init?.headers).get('accept') })
      if (fail) return Response.json({ detail: 'upstream unavailable' }, { status: 502 })
      return Response.json(catalog())
    })
    const reader = createBotCatalogReader({
      url: CATALOG_URL,
      fetch,
      cachePath,
      cacheKey: 'pengbao-bot-market',
      now: () => clock
    })

    const first = await reader.read({})
    expect(first.stale).toBe(false)
    expect(first.catalog.bots[0].packageId).toBe('demo-bot')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toEqual({ url: CATALOG_URL, accept: 'application/json' })
    const saved = JSON.parse(await readFile(cachePath, 'utf8'))
    expect(saved).toMatchObject({ schemaVersion: 1, key: 'pengbao-bot-market', savedAt: 1_000_000 })
    expect(saved.catalog.bots[0].id).toBe(botEntry().id)
    expect((await stat(cachePath)).mode & 0o777).toBe(0o600)

    // Within the 15 minute TTL memory serves the request without refetching.
    const warm = await reader.read({})
    expect(warm.stale).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)

    // Forced refresh after TTL falls back to the stale snapshot when upstream fails.
    clock += 16 * 60 * 1000
    fail = true
    const stale = await reader.read({ force: true })
    expect(stale.stale).toBe(true)
    expect(stale.catalog.bots[0].id).toBe(botEntry().id)
    expect(calls).toHaveLength(2)
    expect(calls[1].url).toBe(`${CATALOG_URL}?force=1`)

    // cachedOnly serves the snapshot from disk without calling upstream.
    const offlineFetch = vi.fn(() => { throw new Error('network disabled') })
    const offline = createBotCatalogReader({ url: CATALOG_URL, fetch: offlineFetch, cachePath, cacheKey: 'pengbao-bot-market' })
    const only = await offline.read({ cachedOnly: true })
    expect(only.stale).toBe(true)
    expect(only.catalog.bots[0].packageId).toBe('demo-bot')
    expect(offlineFetch).not.toHaveBeenCalled()

    // A fresh process (empty memory) falls back to the on-disk snapshot on fetch failure.
    const restartedFetch = vi.fn(async () => Response.json({ detail: 'down' }, { status: 502 }))
    const restarted = createBotCatalogReader({ url: CATALOG_URL, fetch: restartedFetch, cachePath, cacheKey: 'pengbao-bot-market' })
    const restartedRead = await restarted.read({ force: true })
    expect(restartedRead.stale).toBe(true)
    expect(restartedRead.catalog.bots[0].id).toBe(botEntry().id)
    expect(restartedFetch).toHaveBeenCalledTimes(1)

    // No cache and a failing upstream raises CatalogError(502).
    const broken = createBotCatalogReader({
      url: CATALOG_URL,
      fetch: vi.fn(async () => Response.json({ detail: 'down' }, { status: 502 })),
      cachePath: join(root, 'missing-cache.json'),
      cacheKey: 'pengbao-bot-market'
    })
    const missing = await broken.read({ force: true }).catch(error => error)
    expect(missing).toBeInstanceOf(CatalogError)
    expect(missing.status).toBe(502)

    // 401 from the loopback gateway is preserved so the host can show relogin copy.
    const unauthorized = createBotCatalogReader({
      url: CATALOG_URL,
      fetch: vi.fn(async () => Response.json({ error: { message: 'unauthorized' } }, { status: 401 })),
      cachePath: join(root, 'unauthorized-cache.json'),
      cacheKey: 'pengbao-bot-market'
    })
    const denied = await unauthorized.read({ force: true }).catch(error => error)
    expect(denied).toBeInstanceOf(CatalogError)
    expect(denied.status).toBe(401)
  })

  it('catalog_force_on_base_path_writes_cache_and_normalizes_legacy_catalog_suffix', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-catalog-'))
    roots.push(root)
    const cachePath = join(root, 'bot-catalog-cache.json')
    const calls = []
    const fetch = vi.fn(async url => {
      calls.push(String(url))
      return Response.json(catalog())
    })
    // Legacy overlays passed `${baseUrl}/catalog`; it must still hit the base path.
    const reader = createBotCatalogReader({
      url: `${CATALOG_URL}/catalog`,
      fetch,
      cachePath,
      cacheKey: 'pengbao-bot-market'
    })
    const result = await reader.read({ force: true })
    expect(result.stale).toBe(false)
    expect(calls).toEqual([`${CATALOG_URL}?force=1`])
    const saved = JSON.parse(await readFile(cachePath, 'utf8'))
    expect(saved.schemaVersion).toBe(1)
    expect(saved.key).toBe('pengbao-bot-market')
    expect(saved.catalog.bots[0].id).toBe(botEntry().id)
    expect((await stat(cachePath)).mode & 0o777).toBe(0o600)
  })

  it('catalog_force_refresh_does_not_join_a_plain_pending_read', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-catalog-'))
    roots.push(root)
    let releaseNormal
    const normalGate = new Promise(resolve => { releaseNormal = resolve })
    const calls = []
    const fetch = vi.fn(async url => {
      calls.push(String(url))
      if (calls.length === 1) await normalGate
      return Response.json(catalog())
    })
    const reader = createBotCatalogReader({
      url: CATALOG_URL,
      fetch,
      cachePath: join(root, 'bot-catalog-cache.json'),
      cacheKey: 'pengbao-bot-market'
    })
    const normal = reader.read({})
    const forced = reader.read({ force: true })
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(calls).toEqual([CATALOG_URL, `${CATALOG_URL}?force=1`])
    releaseNormal()
    const [plainResult, forcedResult] = await Promise.all([normal, forced])
    expect(plainResult.stale).toBe(false)
    expect(forcedResult.stale).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('catalog_rejects_oversized_responses_before_buffering', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-catalog-'))
    roots.push(root)
    const streamed = createBotCatalogReader({
      url: CATALOG_URL,
      fetch: vi.fn(async () => new Response(new Uint8Array(2 * 1024 * 1024 + 1), {
        headers: { 'content-type': 'application/json' }
      })),
      cachePath: join(root, 'streamed-cache.json')
    })
    const streamedError = await streamed.read({ force: true }).catch(error => error)
    expect(streamedError).toBeInstanceOf(CatalogError)
    expect(streamedError.status).toBe(502)

    const declaredFetch = vi.fn(async () => new Response('{}', {
      headers: { 'content-type': 'application/json', 'content-length': String(2 * 1024 * 1024 + 1) }
    }))
    const declared = createBotCatalogReader({
      url: CATALOG_URL,
      fetch: declaredFetch,
      cachePath: join(root, 'declared-cache.json')
    })
    const declaredError = await declared.read({ force: true }).catch(error => error)
    expect(declaredError).toBeInstanceOf(CatalogError)
    expect(declaredError.status).toBe(502)
    expect(declaredFetch).toHaveBeenCalledTimes(1)
  })
})

describe('bot market routes', () => {
  it('host_routes_forward_with_market_token', async () => {
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      const target = String(url)
      calls.push({
        url: target,
        method: init?.method ?? 'GET',
        auth: new Headers(init?.headers).get('authorization'),
        redirect: init?.redirect
      })
      if (isCatalogTarget(target)) return Response.json(catalog())
      if (target.endsWith('/audience')) {
        return Response.json({
          teams: [{ id: 'team-1', name: 'Team' }],
          user: { id: 'u1', name: 'Alice', role: 'user' },
          capabilities: { botScopes: ['team'] }
        })
      }
      if (target.includes('/manage?')) return Response.json({ bots: [{ id: 'bot-1' }] })
      if (target.endsWith('/abc/versions')) return Response.json({ versions: [{ version: '1.0.0', latest: true }] })
      return Response.json({ detail: 'not found' }, { status: 404 })
    })
    const { root, host } = await hostWith({}, fetch)

    const catalogResponse = await host.handlers.catalog(localRequest('catalog?force=1'))
    expect(catalogResponse.status).toBe(200)
    expect(catalogResponse.headers.get('cache-control')).toBe('no-store')
    expect(await catalogResponse.json()).toEqual({
      catalog: expect.objectContaining({ kind: 'bot-catalog', bots: [expect.objectContaining({ packageId: 'demo-bot' })] }),
      stale: false
    })
    expect(calls[0]).toEqual({
      url: `${CATALOG_URL}?force=1`,
      method: 'GET',
      auth: `Bearer ${MARKET_TOKEN}`,
      redirect: 'error'
    })
    // Force on the base path writes the per-account cache snapshot.
    const savedCache = JSON.parse(await readFile(join(root, 'bot-catalog-cache.json'), 'utf8'))
    expect(savedCache).toMatchObject({ schemaVersion: 1, key: 'pengbao-bot-market' })
    expect(savedCache.catalog.bots[0].packageId).toBe('demo-bot')
    expect((await stat(join(root, 'bot-catalog-cache.json'))).mode & 0o777).toBe(0o600)

    // cache=1 reads only the local snapshot and does not hit the market again.
    const cached = await host.handlers.catalog(localRequest('catalog?cache=1'))
    expect(cached.status).toBe(200)
    expect((await cached.json()).catalog.bots[0].packageId).toBe('demo-bot')
    expect(fetch).toHaveBeenCalledTimes(1)

    // Invalid catalog query parameters are rejected with 400 and no upstream call.
    for (const query of ['catalog?force=0', 'catalog?force=1&force=1', 'catalog?cache=1&force=1', 'catalog?cache=yes', 'catalog?other=1']) {
      const bad = await host.handlers.catalog(localRequest(query))
      expect(bad.status).toBe(400)
      expect(bad.headers.get('cache-control')).toBe('no-store')
      expect(typeof (await bad.json()).error).toBe('string')
    }
    expect(fetch).toHaveBeenCalledTimes(1)

    const audience = await host.handlers.audience(localRequest('audience'))
    expect(audience.status).toBe(200)
    expect((await audience.json()).user).toEqual({ id: 'u1', name: 'Alice', role: 'user' })
    expect(calls[1]).toMatchObject({ url: `${MARKET_BASE}audience`, method: 'GET', auth: `Bearer ${MARKET_TOKEN}` })

    const managed = await host.handlers.manage(localRequest('manage?scope=all'))
    expect(managed.status).toBe(200)
    expect(await managed.json()).toEqual({ bots: [{ id: 'bot-1' }] })
    expect(calls[2]).toMatchObject({ url: `${MARKET_BASE}manage?scope=all`, method: 'GET', auth: `Bearer ${MARKET_TOKEN}` })

    const defaultScope = await host.handlers.manage(localRequest('manage'))
    expect(defaultScope.status).toBe(200)
    expect(calls[3].url).toBe(`${MARKET_BASE}manage?scope=mine`)

    const badScope = await host.handlers.manage(localRequest('manage?scope=team'))
    expect(badScope.status).toBe(400)
    expect(badScope.headers.get('cache-control')).toBe('no-store')
    expect(fetch).toHaveBeenCalledTimes(4)

    const versions = await host.handlers.versions(localRequest('versions?id=abc'))
    expect(versions.status).toBe(200)
    expect(await versions.json()).toEqual({ versions: [{ version: '1.0.0', latest: true }] })
    expect(calls[4]).toMatchObject({ url: `${MARKET_BASE}abc/versions`, method: 'GET', auth: `Bearer ${MARKET_TOKEN}` })
    expect(calls[4].url).not.toContain('versions/1.0.0')

    for (const path of ['versions', 'versions?id=', 'versions?id=../bad']) {
      const bad = await host.handlers.versions(localRequest(path))
      expect(bad.status).toBe(400)
      expect(bad.headers.get('cache-control')).toBe('no-store')
    }

    // Loopback 401 stays 401 and maps to the relogin message.
    const unauthorizedHost = await hostWith({}, async () => Response.json({ error: { message: 'unauthorized' } }, { status: 401 }))
    const unauthorized = await unauthorizedHost.host.handlers.catalog(localRequest('catalog?force=1'))
    expect(unauthorized.status).toBe(401)
    expect(unauthorized.headers.get('cache-control')).toBe('no-store')
    expect(await unauthorized.json()).toEqual({ error: '请重新登录鹏宝账号后再试。' })

    // Legacy `/catalog` catalogUrl and catalogUrl-less configs both hit the base path.
    for (const catalogConfig of [{ catalogUrl: `${CATALOG_URL}/catalog` }, { catalogUrl: undefined }]) {
      const legacyCalls = []
      const legacyFetch = vi.fn(async url => {
        legacyCalls.push(String(url))
        return Response.json(catalog())
      })
      const legacy = await hostWith(catalogConfig, legacyFetch)
      const legacyResponse = await legacy.host.handlers.catalog(localRequest('catalog?force=1'))
      expect(legacyResponse.status).toBe(200)
      expect(legacyCalls).toEqual([`${CATALOG_URL}?force=1`])
    }
  })

  it('host_icon_returns_bytes_and_errors_map', async () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      const target = String(url)
      calls.push({ url: target, method: init?.method ?? 'GET', auth: new Headers(init?.headers).get('authorization') })
      if (target.endsWith('/icon/1.0.0')) return new Response(png, { headers: { 'content-type': 'image/png' } })
      if (target.endsWith('/icon/3.0.0')) return new Response(png, { headers: { 'content-type': 'text/html' } })
      if (target.endsWith('/icon/4.0.0')) {
        return new Response(Buffer.alloc(1024 * 1024 + 1, 1), { headers: { 'content-type': 'image/png' } })
      }
      if (target.endsWith('/publish') || target.includes('/versions')) {
        return Response.json({ detail: '版本已存在' }, { status: 409 })
      }
      if (target.endsWith('/icon/2.0.0')) return Response.json({ detail: 'avatar 缺失' }, { status: 404 })
      return Response.json({ detail: 'Not Found' }, { status: 404 })
    })
    const { host } = await hostWith({}, fetch)

    const response = await host.handlers.icon(localRequest('icon?id=abc&version=1.0.0'))
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/png')
    expect(response.headers.get('cache-control')).toBe('private, max-age=3600')
    expect(Buffer.from(await response.arrayBuffer()).equals(png)).toBe(true)
    expect(calls[0]).toMatchObject({ url: `${MARKET_BASE}abc/icon/1.0.0`, method: 'GET', auth: `Bearer ${MARKET_TOKEN}` })

    for (const path of ['icon?id=abc', 'icon?version=1.0.0', 'icon?id=abc&version=v1', 'icon?id=../bad&version=1.0.0']) {
      const bad = await host.handlers.icon(localRequest(path))
      expect(bad.status).toBe(400)
      expect(bad.headers.get('cache-control')).toBe('no-store')
      expect(typeof (await bad.json()).error).toBe('string')
    }

    // Upstream `{"detail": ...}` errors keep their status and expose the detail text.
    const missingIcon = await host.handlers.icon(localRequest('icon?id=abc&version=2.0.0'))
    expect(missingIcon.status).toBe(404)
    expect(missingIcon.headers.get('cache-control')).toBe('no-store')
    expect(await missingIcon.json()).toEqual({ error: 'avatar 缺失' })

    // Non-whitelisted content types and oversized icons are rejected.
    const badType = await host.handlers.icon(localRequest('icon?id=abc&version=3.0.0'))
    expect(badType.status).toBe(502)
    expect(badType.headers.get('cache-control')).toBe('no-store')
    expect(typeof (await badType.json()).error).toBe('string')
    const hugeIcon = await host.handlers.icon(localRequest('icon?id=abc&version=4.0.0'))
    expect(hugeIcon.status).toBe(502)
    expect(hugeIcon.headers.get('cache-control')).toBe('no-store')
    expect(typeof (await hugeIcon.json()).error).toBe('string')

    const conflict = await host.handlers.versions(localRequest('versions?id=abc'))
    expect(conflict.status).toBe(409)
    expect(conflict.headers.get('cache-control')).toBe('no-store')
    expect(await conflict.json()).toEqual({ error: '版本已存在' })

    const client = createBotMarketClient({ marketBaseUrl: MARKET_BASE, marketToken: MARKET_TOKEN, fetchImpl: fetch })
    await expect(client.publish({
      package: 'eA==', sha256: 'a'.repeat(64), packageId: 'demo-bot', version: '1.0.0',
      scope: 'enterprise', title: 'Demo', descriptionZh: '简介'
    })).rejects.toMatchObject({ status: 409, message: '版本已存在' })
    await expect(client.deleteVersion('abc', '1.0.0')).rejects.toMatchObject({ status: 409, message: '版本已存在' })

    // Without market configuration the catalog reports 503 instead of an empty list.
    const unconfigured = await hostWith({
      catalogUrl: undefined,
      marketBaseUrl: undefined,
      marketToken: undefined
    })
    const unavailable = await unconfigured.host.handlers.catalog(localRequest('catalog'))
    expect(unavailable.status).toBe(503)
    expect(unavailable.headers.get('cache-control')).toBe('no-store')
    expect(typeof (await unavailable.json()).error).toBe('string')
    const unavailableAudience = await unconfigured.host.handlers.audience(localRequest('audience'))
    expect(unavailableAudience.status).toBe(503)
  })

  it('market_client_methods_and_error_mapping', async () => {
    const calls = []
    let reply = () => Response.json({ ok: true })
    const fetchImpl = vi.fn(async (url, init) => {
      const headers = new Headers(init?.headers)
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        auth: headers.get('authorization'),
        contentType: headers.get('content-type'),
        body: typeof init?.body === 'string' ? init.body : undefined,
        redirect: init?.redirect,
        credentials: init?.credentials
      })
      return reply(String(url), init)
    })
    const client = createBotMarketClient({ marketBaseUrl: 'http://127.0.0.1:4000/desktop-bots', marketToken: MARKET_TOKEN, fetchImpl })
    expect(client.configured).toBe(true)

    reply = () => new Response(Buffer.from('tgz-bytes'), { headers: { 'content-type': 'application/gzip' } })
    const downloaded = await client.download('bot/1', '1.0.0+build')
    expect(Buffer.isBuffer(downloaded)).toBe(true)
    expect(downloaded.toString()).toBe('tgz-bytes')
    expect(calls.at(-1)).toMatchObject({
      url: `${MARKET_BASE}bot%2F1/download/1.0.0%2Bbuild`,
      method: 'GET',
      auth: `Bearer ${MARKET_TOKEN}`,
      redirect: 'error',
      credentials: 'omit'
    })

    reply = () => Response.json({ ok: true })
    await client.withdraw('abc')
    expect(calls.at(-1)).toMatchObject({ url: `${MARKET_BASE}abc/withdraw`, method: 'POST', contentType: 'application/json', body: '{}' })
    await client.withdraw('abc', '不再维护')
    expect(JSON.parse(calls.at(-1).body)).toEqual({ reason: '不再维护' })
    await client.setStatus('abc', 'delisted', '违规')
    expect(calls.at(-1)).toMatchObject({ url: `${MARKET_BASE}abc/status`, method: 'POST' })
    expect(JSON.parse(calls.at(-1).body)).toEqual({ status: 'delisted', reason: '违规' })
    await client.setStatus('abc', 'active')
    expect(JSON.parse(calls.at(-1).body)).toEqual({ status: 'active' })
    await client.deleteVersion('abc', '1.0.0+build')
    expect(calls.at(-1)).toMatchObject({
      url: `${MARKET_BASE}abc/versions/1.0.0%2Bbuild`,
      method: 'DELETE',
      auth: `Bearer ${MARKET_TOKEN}`
    })

    // Auth is only attached to URLs under marketBaseUrl (after URL normalization).
    reply = () => Response.json({ bots: [] })
    await client.fetchCatalog({ url: 'https://other.example/desktop-bots/catalog' })
    expect(calls.at(-1)).toMatchObject({ url: 'https://other.example/desktop-bots', auth: null })
    await client.fetchCatalog({ url: 'http://127.0.0.1:4000/desktop-bots/../admin' })
    expect(calls.at(-1)).toMatchObject({ url: 'http://127.0.0.1:4000/admin', auth: null })
    await client.fetchCatalog('http://127.0.0.1:4000/desktop-bots/../secret', {})
    expect(calls.at(-1)).toMatchObject({ url: 'http://127.0.0.1:4000/desktop-bots/../secret', auth: null })
    const catalogResponse = await client.fetchCatalog({ force: true })
    expect(catalogResponse.status).toBe(200)
    expect(calls.at(-1)).toMatchObject({ url: `${CATALOG_URL}?force=1`, auth: `Bearer ${MARKET_TOKEN}` })
    const legacyCatalogResponse = await client.fetchCatalog({ url: `${CATALOG_URL}/catalog`, force: true })
    expect(legacyCatalogResponse.status).toBe(200)
    expect(calls.at(-1)).toMatchObject({ url: `${CATALOG_URL}?force=1`, auth: `Bearer ${MARKET_TOKEN}` })

    // Upstream statuses: 503 and 401 pass through, other 5xx collapse to 502.
    for (const [upstreamStatus, expectedStatus] of [[401, 401], [503, 503], [500, 502], [502, 502], [422, 422]]) {
      reply = () => Response.json({ detail: `status ${upstreamStatus}` }, { status: upstreamStatus })
      const error = await client.audience().catch(value => value)
      expect(error).toBeInstanceOf(BotMarketError)
      expect(error.status).toBe(expectedStatus)
      expect(error.message).toBe(`status ${upstreamStatus}`)
    }

    // FastAPI validation errors carry an array detail; surface a readable message.
    reply = () => Response.json({
      detail: [
        { loc: ['body', 'title'], msg: 'String should have at most 80 characters' },
        { msg: 'Field required' }
      ]
    }, { status: 422 })
    const validationError = await client.audience().catch(error => error)
    expect(validationError).toBeInstanceOf(BotMarketError)
    expect(validationError.status).toBe(422)
    expect(validationError.message).toBe('String should have at most 80 characters; Field required')
    reply = () => Response.json({ detail: [{}] }, { status: 422 })
    const unknownValidation = await client.audience().catch(error => error)
    expect(unknownValidation.status).toBe(422)
    expect(unknownValidation.message).toBe('The Bot market rejected the request (HTTP 422).')

    // Network failures and redirects are rejected without throwing raw fetch errors.
    const offline = createBotMarketClient({ marketBaseUrl: MARKET_BASE, marketToken: MARKET_TOKEN, fetchImpl: async () => { throw new TypeError('redirect error') } })
    await expect(offline.audience()).rejects.toMatchObject({ status: 502 })

    const disabled = createBotMarketClient({ marketBaseUrl: '', marketToken: '' })
    expect(disabled.configured).toBe(false)
    await expect(disabled.audience()).rejects.toMatchObject({ status: 503 })
  })

  it('market_client_times_out_market_calls', async () => {
    const calls = []
    const signals = []
    // A fetch that neither resolves nor listens to AbortSignal must still time out.
    const hangingFetch = vi.fn((url, init) => {
      calls.push(String(url))
      signals.push(init.signal)
      return new Promise(() => {})
    })
    const client = createBotMarketClient({
      marketBaseUrl: MARKET_BASE,
      marketToken: MARKET_TOKEN,
      fetchImpl: hangingFetch,
      timeoutMs: 20
    })
    const operations = [
      () => client.audience(),
      () => client.icon('abc', '1.0.0'),
      () => client.download('abc', '1.0.0'),
      () => client.fetchCatalog({ force: true })
    ]
    for (const operation of operations) {
      const error = await operation().catch(value => value)
      expect(error).toBeInstanceOf(BotMarketError)
      expect(error.status).toBe(502)
      expect(error.message).toMatch(/timed out/i)
    }
    expect(hangingFetch).toHaveBeenCalledTimes(operations.length)
    expect(calls.every(url => url.startsWith(CATALOG_URL))).toBe(true)
    expect(signals.every(signal => signal.aborted)).toBe(true)
  })
})
