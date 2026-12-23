import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeBotPackage } from '../packages/pengbao-desktop-bots/bot-package.mjs'
import { apply as applyBotsHost, createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function setup(config = {}, deps = {}) {
  const root = await mkdtemp(join(tmpdir(), 'bots-host-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    marketBaseUrl: 'http://127.0.0.1:4000/desktop-bots/',
    marketToken: 't'.repeat(40),
    ...config
  }, deps)
  return { root, host }
}

function jsonRequest(path, method, body) {
  return new Request(`http://127.0.0.1/api/desktop-bots/${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
}

function expectNoStore(response) {
  expect(response.headers.get('cache-control')).toBe('no-store')
}

describe('desktop bots route registration', () => {
  it('dispatches wrapped function handlers for sessions, onboarding and bindings', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-host-routes-'))
    roots.push(root)
    const routes = new Map()
    const ctx = {
      logger: { warn: vi.fn() },
      effect: fn => fn(),
      inject: (_deps, callback) => callback({ effect: fn => fn(), pluginManager: undefined }),
      connection: {
        fetch: {
          register: route => {
            expect(routes.has(route.path), route.path).toBe(false)
            routes.set(route.path, route)
          }
        }
      }
    }
    applyBotsHost(ctx, { root, botRoot: join(root, 'bot') })
    for (const route of routes.values()) expect(route.requestBody).toBe('buffered')

    const sessionsRoute = routes.get('/api/desktop-bots/sessions')
    expect([...sessionsRoute.methods].sort()).toEqual(['DELETE', 'GET', 'POST'])
    const empty = await sessionsRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/sessions'))
    expectNoStore(empty)
    expect(empty.status).toBe(200)
    expect(await empty.json()).toEqual({ sessions: {} })

    const assigned = await sessionsRoute.fetch(jsonRequest('sessions', 'POST', {
      sessionId: 'session-route',
      botId: 'bot-route',
      source: 'guide'
    }))
    expectNoStore(assigned)
    expect(assigned.status).toBe(200)
    expect((await assigned.json()).sessions['session-route']).toMatchObject({ botId: 'bot-route', source: 'guide' })

    const listed = await sessionsRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/sessions'))
    expect((await listed.json()).sessions['session-route']).toMatchObject({ botId: 'bot-route' })

    const removed = await sessionsRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/sessions?sessionId=session-route', {
      method: 'DELETE'
    }))
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ sessions: {} })

    const onboardingRoute = routes.get('/api/desktop-bots/onboarding')
    const initialOnboarding = await onboardingRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/onboarding'))
    expect(initialOnboarding.status).toBe(200)
    expect(await initialOnboarding.json()).toEqual({ guideSeen: false })
    const setOnboarding = await onboardingRoute.fetch(jsonRequest('onboarding', 'POST', { guideSeen: true }))
    expect(setOnboarding.status).toBe(200)
    expect(await setOnboarding.json()).toEqual({ guideSeen: true })

    const bindingsRoute = routes.get('/api/desktop-bots/bindings')
    const binding = {
      entryId: 'pengbao/demo-bot-12345678',
      packageId: 'demo-bot',
      version: '1.2.3',
      sha256: 'a'.repeat(64),
      scope: 'enterprise',
      teamId: '',
      generationId: '1.2.3-aaaaaaaaaaaa'
    }
    const bound = await bindingsRoute.fetch(jsonRequest('bindings', 'POST', { botId: 'bot-route', binding }))
    expect(bound.status).toBe(200)
    expect((await bound.json()).bindings['bot-route']).toMatchObject(binding)
    const listedBindings = await bindingsRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/bindings'))
    expect((await listedBindings.json()).bindings['bot-route']).toMatchObject(binding)

    const unbindRoute = routes.get('/api/desktop-bots/bindings/unbind')
    const unbound = await unbindRoute.fetch(jsonRequest('bindings/unbind', 'POST', { botId: 'bot-route' }))
    expect(unbound.status).toBe(200)
    expect((await unbound.json()).bindings['bot-route']).toBeUndefined()

    // String handler names still dispatch through the same helper.
    const healthRoute = routes.get('/api/desktop-bots/health')
    const health = await healthRoute.fetch(new Request('http://127.0.0.1/api/desktop-bots/health'))
    expectNoStore(health)
    expect(health.status).toBe(200)
    expect((await health.json()).ok).toBe(true)
  })
})

describe('desktop bots host handlers', () => {
  it('health reports version and market configuration', async () => {
    const previous = process.env.DSH_CLIENT_VERSION
    try {
      process.env.DSH_CLIENT_VERSION = '0.16.0'
      const { host } = await setup()
      const response = await host.handlers.health()
      expectNoStore(response)
      expect(await response.json()).toEqual({ ok: true, desktopVersion: '0.16.0', marketConfigured: true })

      delete process.env.DSH_CLIENT_VERSION
      const unconfigured = await setup({ marketBaseUrl: undefined, marketToken: undefined })
      const second = await unconfigured.host.handlers.health()
      expectNoStore(second)
      expect(await second.json()).toEqual({ ok: true, desktopVersion: null, marketConfigured: false })
    } finally {
      if (previous === undefined) delete process.env.DSH_CLIENT_VERSION
      else process.env.DSH_CLIENT_VERSION = previous
    }
  })

  it('sessions roundtrip through get, assign, prune and remove', async () => {
    const { root, host } = await setup()
    const empty = await host.handlers.sessions(jsonRequest('sessions', 'GET'))
    expectNoStore(empty)
    expect(await empty.json()).toEqual({ sessions: {} })

    const assigned = await host.handlers.assignSession(jsonRequest('sessions', 'POST', {
      sessionId: 's1',
      botId: 'b1',
      source: 'bot-link'
    }))
    expectNoStore(assigned)
    expect(assigned.status).toBe(200)
    expect((await assigned.json()).sessions.s1).toMatchObject({ botId: 'b1', source: 'bot-link' })

    const second = await host.handlers.assignSession(jsonRequest('sessions', 'POST', {
      sessionId: 's2',
      botId: 'b2',
      source: 'guide'
    }))
    expect(second.status).toBe(200)

    const listed = await host.handlers.sessions(jsonRequest('sessions', 'GET'))
    expect(Object.keys((await listed.json()).sessions).sort()).toEqual(['s1', 's2'])

    const pruned = await host.handlers.pruneSessions(jsonRequest('sessions/prune', 'POST', { keep: ['s2'] }))
    expectNoStore(pruned)
    expect(Object.keys((await pruned.json()).sessions)).toEqual(['s2'])

    const removed = await host.handlers.removeSessions(jsonRequest('sessions?sessionId=s2', 'DELETE'))
    expectNoStore(removed)
    expect(await removed.json()).toEqual({ sessions: {} })

    await host.handlers.assignSession(jsonRequest('sessions', 'POST', { sessionId: 's3', botId: 'b3', source: 'import' }))
    const byBot = await host.handlers.removeSessions(jsonRequest('sessions?botId=b3', 'DELETE'))
    expect(await byBot.json()).toEqual({ sessions: {} })
    expect(root).toBeTruthy()
  })

  it('rejects invalid payloads with 400 and no-store', async () => {
    const { host } = await setup()
    const cases = [
      host.handlers.assignSession(new Request('http://127.0.0.1/api/desktop-bots/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{'
      })),
      host.handlers.assignSession(jsonRequest('sessions', 'POST', { sessionId: '../bad', botId: 'b1', source: 'guide' })),
      host.handlers.assignSession(jsonRequest('sessions', 'POST', { sessionId: 's1', botId: 'b1', source: 'nope' })),
      host.handlers.assignSession(jsonRequest('sessions', 'POST', [])),
      host.handlers.removeSessions(jsonRequest('sessions', 'DELETE')),
      host.handlers.pruneSessions(jsonRequest('sessions/prune', 'POST', { keep: 's1' })),
      host.handlers.setOnboarding(jsonRequest('onboarding', 'POST', { guideSeen: 'yes' })),
      host.handlers.bindBot(jsonRequest('bindings', 'POST', {
        botId: 'b1',
        binding: { entryId: 'e1', packageId: 'demo-bot', version: '1.0.0', sha256: 'a'.repeat(63), scope: 'team', teamId: 't', generationId: 'g' }
      })),
      host.handlers.unbindBot(jsonRequest('bindings/unbind', 'POST', { botId: 'bad id' }))
    ]
    for (const response of await Promise.all(cases)) {
      expectNoStore(response)
      expect(response.status).toBe(400)
      const body = await response.json()
      expect(typeof body.error).toBe('string')
    }
  })

  it('onboarding roundtrips', async () => {
    const { host } = await setup()
    const initial = await host.handlers.onboarding(jsonRequest('onboarding', 'GET'))
    expectNoStore(initial)
    expect(await initial.json()).toEqual({ guideSeen: false })

    const updated = await host.handlers.setOnboarding(jsonRequest('onboarding', 'POST', { guideSeen: true }))
    expectNoStore(updated)
    expect(await updated.json()).toEqual({ guideSeen: true })

    const fetched = await host.handlers.onboarding(jsonRequest('onboarding', 'GET'))
    expect(await fetched.json()).toEqual({ guideSeen: true })
  })

  it('bindings roundtrip and unbind', async () => {
    const { host } = await setup()
    const initial = await host.handlers.bindings(jsonRequest('bindings', 'GET'))
    expectNoStore(initial)
    expect(await initial.json()).toEqual({ bindings: {} })

    const binding = {
      entryId: 'pengbao/demo-bot-12345678',
      packageId: 'demo-bot',
      version: '1.2.3',
      sha256: 'a'.repeat(64),
      scope: 'enterprise',
      teamId: '',
      generationId: '1.2.3-aaaaaaaaaaaa'
    }
    const bound = await host.handlers.bindBot(jsonRequest('bindings', 'POST', { botId: 'b1', binding }))
    expectNoStore(bound)
    expect(bound.status).toBe(200)
    expect((await bound.json()).bindings.b1).toMatchObject(binding)

    const listed = await host.handlers.bindings(jsonRequest('bindings', 'GET'))
    expect((await listed.json()).bindings.b1).toMatchObject(binding)

    const flat = await host.handlers.bindBot(jsonRequest('bindings', 'POST', { botId: 'b2', ...binding, packageId: 'other-bot' }))
    expect(flat.status).toBe(200)
    expect((await flat.json()).bindings.b2).toMatchObject({ packageId: 'other-bot' })

    const unbound = await host.handlers.unbindBot(jsonRequest('bindings/unbind', 'POST', { botId: 'b1' }))
    expectNoStore(unbound)
    expect(unbound.status).toBe(200)
    expect((await unbound.json()).bindings.b1).toBeUndefined()
  })

  it('plugins_lists_installed_bundles', async () => {
    const pluginManager = {
      listBundles: vi.fn(async () => [
        { name: 'dsh-alpha', version: '1.2.3', installed: true, enabled: true },
        { name: 'dsh-beta', version: '0.4.0', installed: true, enabled: false },
        { name: 'dsh-catalog', version: '9.9.9', installed: false, enabled: false },
        { name: 'dsh-optional', version: '0.1.0', installed: false, enabled: true }
      ])
    }
    const { host } = await setup({}, { pluginManager })
    const response = await host.handlers.plugins()
    expectNoStore(response)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      plugins: [
        { name: 'dsh-alpha', version: '1.2.3', enabled: true },
        { name: 'dsh-beta', version: '0.4.0', enabled: false }
      ]
    })
    expect(pluginManager.listBundles).toHaveBeenCalledTimes(1)

    const unconfigured = await setup()
    const empty = await unconfigured.host.handlers.plugins()
    expectNoStore(empty)
    expect(empty.status).toBe(200)
    expect(await empty.json()).toEqual({ plugins: [] })
  })
})

const MARKET_BASE = 'http://127.0.0.1:4000/desktop-bots/'
const CATALOG_URL = 'http://127.0.0.1:4000/desktop-bots'
const ENTRY_ID = 'bot-entry-1'

function botPack(version, overrides = {}) {
  const manifest = {
    schemaVersion: 1,
    id: 'demo-bot',
    version,
    name: '演示 Bot',
    description: '一个演示 Bot',
    identityPrompt: 'You are a helpful demo bot.',
    skills: [{ name: 'helper' }],
    workdirInit: [{ path: 'notes.md' }],
    ...overrides
  }
  const files = {
    'skills/helper/SKILL.md': Buffer.from(`---\nname: helper\n---\n# ${version}\n`),
    'workdir/notes.md': Buffer.from(`${version}\n`)
  }
  const packed = writeBotPackage({ manifest, files })
  return { manifest, files, ...packed }
}

function catalogEntry(pack, overrides = {}) {
  return {
    id: ENTRY_ID,
    packageId: 'demo-bot',
    sourceType: 'enterprise',
    teamId: '',
    teamName: '',
    owner: 'Alice',
    title: '演示 Bot',
    descriptionZh: '一个演示 Bot',
    descriptionEn: 'A demo bot',
    avatarUrl: null,
    category: 'general',
    license: 'Internal',
    version: pack.manifest.version,
    distribution: {
      url: `${ENTRY_ID}/download/${pack.manifest.version}`,
      sha256: pack.sha256,
      bytes: pack.bytes.byteLength
    },
    minDesktopVersion: pack.manifest.minDesktopVersion ?? '0.0.0',
    summary: { skills: 1, connectors: 0, tasks: 0, workdirInit: 1 },
    mine: false,
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
    ...overrides
  }
}

function botCatalog(entries) {
  return {
    schemaVersion: 1,
    kind: 'bot-catalog',
    source: 'pengbao',
    categories: [
      { id: 'general', name: { zh: '通用', en: 'General' } },
      { id: 'other', name: { zh: '其他', en: 'Other' } }
    ],
    bots: entries
  }
}

function marketFetch({ catalog, versions = [], packs = {} }) {
  const calls = []
  const fetch = vi.fn(async (url, init) => {
    const target = String(url)
    calls.push({
      url: target,
      method: init?.method ?? 'GET',
      auth: new Headers(init?.headers).get('authorization')
    })
    if (target === CATALOG_URL || target.startsWith(`${CATALOG_URL}?`)) return Response.json(catalog)
    if (target === `${MARKET_BASE}${ENTRY_ID}/versions`) return Response.json({ versions })
    const match = /\/download\/([^/]+)$/u.exec(target)
    if (match && target.startsWith(`${MARKET_BASE}${ENTRY_ID}/`)) {
      const pack = packs[decodeURIComponent(match[1])]
      if (!pack) return Response.json({ detail: 'Not Found' }, { status: 404 })
      return new Response(pack.bytes, { headers: { 'content-type': 'application/gzip' } })
    }
    return Response.json({ detail: 'Not Found' }, { status: 404 })
  })
  return { fetch, calls }
}

function downloadRequest(body) {
  return jsonRequest('download', 'POST', body)
}

describe('desktop bots download, templates and rollback routes', () => {
  it('download_verifies_sha_and_min_version_returns_files', async () => {
    const previous = process.env.DSH_CLIENT_VERSION
    try {
      process.env.DSH_CLIENT_VERSION = '0.16.0'
      const pack = botPack('1.0.0')
      const { fetch, calls } = marketFetch({
        catalog: botCatalog([catalogEntry(pack)]),
        packs: { '1.0.0': pack }
      })
      const { host } = await setup({}, { fetch })

      const response = await host.handlers.download(downloadRequest({ id: ENTRY_ID }))
      expectNoStore(response)
      expect(response.status).toBe(200)
      const body = await response.json()
      const generationId = `1.0.0-${pack.sha256.slice(0, 12)}`
      expect(body).toMatchObject({
        entryId: ENTRY_ID,
        generationId,
        manifest: expect.objectContaining({ id: 'demo-bot', version: '1.0.0', name: '演示 Bot' }),
        files: {
          'skills/helper/SKILL.md': pack.files['skills/helper/SKILL.md'].toString('base64'),
          'workdir/notes.md': pack.files['workdir/notes.md'].toString('base64')
        },
        source: {
          entryId: ENTRY_ID,
          packageId: 'demo-bot',
          version: '1.0.0',
          sha256: pack.sha256,
          bytes: pack.bytes.byteLength,
          scope: 'enterprise',
          teamId: ''
        }
      })
      expect(body.source.teamName).toBeUndefined()
      expect(calls.some(call => call.url === `${MARKET_BASE}${ENTRY_ID}/download/1.0.0` && call.auth === `Bearer ${'t'.repeat(40)}`)).toBe(true)

      const templates = await host.handlers.templates(jsonRequest('templates', 'GET'))
      expectNoStore(templates)
      expect(templates.status).toBe(200)
      expect((await templates.json()).templates).toEqual([{
        entryId: ENTRY_ID,
        current: generationId,
        previous: null,
        generations: [generationId],
        manifest: body.manifest
      }])

      // SHA-256 mismatch is rejected with 502 before installing a template.
      const badEntry = catalogEntry(pack, {
        distribution: { url: `${ENTRY_ID}/download/1.0.0`, sha256: 'f'.repeat(64), bytes: pack.bytes.byteLength }
      })
      const mismatchMarket = marketFetch({
        catalog: botCatalog([badEntry]),
        packs: { '1.0.0': pack }
      })
      const mismatch = await setup({}, { fetch: mismatchMarket.fetch })
      const mismatchResponse = await mismatch.host.handlers.download(downloadRequest({ id: ENTRY_ID }))
      expectNoStore(mismatchResponse)
      expect(mismatchResponse.status).toBe(502)
      expect(typeof (await mismatchResponse.json()).error).toBe('string')
      expect((await (await mismatch.host.handlers.templates(jsonRequest('templates', 'GET'))).json()).templates).toEqual([])

      // minDesktopVersion higher than DSH_CLIENT_VERSION returns 409 with the UX code.
      const tooNewPack = botPack('2.0.0', { minDesktopVersion: '9.0.0' })
      const tooNewMarket = marketFetch({
        catalog: botCatalog([catalogEntry(tooNewPack, { minDesktopVersion: '9.0.0' })]),
        packs: { '2.0.0': tooNewPack }
      })
      const tooNew = await setup({}, { fetch: tooNewMarket.fetch })
      const tooOld = await tooNew.host.handlers.download(downloadRequest({ id: ENTRY_ID }))
      expectNoStore(tooOld)
      expect(tooOld.status).toBe(409)
      expect(await tooOld.json()).toMatchObject({ code: 'bot/desktop-too-old' })
      expect(tooNewMarket.calls.some(call => call.url.includes('/download/'))).toBe(false)

      // Without DSH_CLIENT_VERSION the version gate is skipped.
      delete process.env.DSH_CLIENT_VERSION
      const skipped = await tooNew.host.handlers.download(downloadRequest({ id: ENTRY_ID }))
      expect(skipped.status).toBe(200)

      // Unknown catalog entries return 404 after a forced refresh.
      const missingMarket = marketFetch({ catalog: botCatalog([]) })
      const missing = await setup({}, { fetch: missingMarket.fetch })
      const missingResponse = await missing.host.handlers.download(downloadRequest({ id: ENTRY_ID }))
      expect(missingResponse.status).toBe(404)
      expect(typeof (await missingResponse.json()).error).toBe('string')
      expect(missingMarket.calls.some(call => call.url === `${CATALOG_URL}?force=1`)).toBe(true)

      // Invalid payloads are rejected with 400 and no upstream call.
      const badFetch = vi.fn(async () => Response.json({ detail: 'nope' }, { status: 500 }))
      const badHost = await setup({}, { fetch: badFetch })
      const badResponse = await badHost.host.handlers.download(downloadRequest({ id: '../bad' }))
      expect(badResponse.status).toBe(400)
      expect(badFetch).not.toHaveBeenCalled()
    } finally {
      if (previous === undefined) delete process.env.DSH_CLIENT_VERSION
      else process.env.DSH_CLIENT_VERSION = previous
    }
  })

  it('download_non_latest_version_uses_versions_sha', async () => {
    const pack10 = botPack('1.0.0')
    const pack11 = botPack('1.1.0')
    const entry = catalogEntry(pack11)
    const versions = [
      { version: '1.0.0', sha256: pack10.sha256, bytes: pack10.bytes.byteLength, minDesktopVersion: '0.0.0', latest: false },
      { version: '1.1.0', sha256: pack11.sha256, bytes: pack11.bytes.byteLength, minDesktopVersion: '0.0.0', latest: true }
    ]
    const { fetch, calls } = marketFetch({
      catalog: botCatalog([entry]),
      versions,
      packs: { '1.0.0': pack10, '1.1.0': pack11 }
    })
    const { host } = await setup({}, { fetch })
    const response = await host.handlers.download(downloadRequest({ id: ENTRY_ID, version: '1.0.0' }))
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.generationId).toBe(`1.0.0-${pack10.sha256.slice(0, 12)}`)
    expect(body.source).toMatchObject({ version: '1.0.0', sha256: pack10.sha256, bytes: pack10.bytes.byteLength })
    expect(calls.some(call => call.url === `${MARKET_BASE}${ENTRY_ID}/versions`)).toBe(true)
    expect(calls.some(call => call.url === `${MARKET_BASE}${ENTRY_ID}/download/1.0.0`)).toBe(true)

    const unknownVersion = await host.handlers.download(downloadRequest({ id: ENTRY_ID, version: '0.9.0' }))
    expect(unknownVersion.status).toBe(404)
  })

  it('templates_and_rollback_routes', async () => {
    const pack10 = botPack('1.0.0')
    const pack11 = botPack('1.1.0')
    const entry = catalogEntry(pack11)
    const versions = [
      { version: '1.0.0', sha256: pack10.sha256, bytes: pack10.bytes.byteLength, minDesktopVersion: '0.0.0', latest: false },
      { version: '1.1.0', sha256: pack11.sha256, bytes: pack11.bytes.byteLength, minDesktopVersion: '0.0.0', latest: true }
    ]
    const { fetch } = marketFetch({
      catalog: botCatalog([entry]),
      versions,
      packs: { '1.0.0': pack10, '1.1.0': pack11 }
    })
    const { host } = await setup({}, { fetch })
    const gen10 = `1.0.0-${pack10.sha256.slice(0, 12)}`
    const gen11 = `1.1.0-${pack11.sha256.slice(0, 12)}`

    expect((await host.handlers.download(downloadRequest({ id: ENTRY_ID, version: '1.0.0' }))).status).toBe(200)
    const latestDownload = await host.handlers.download(downloadRequest({ id: ENTRY_ID }))
    expect(latestDownload.status).toBe(200)
    const latestManifest = (await latestDownload.json()).manifest

    const binding = {
      entryId: ENTRY_ID,
      packageId: 'demo-bot',
      version: '1.1.0',
      sha256: pack11.sha256,
      scope: 'enterprise',
      teamId: '',
      generationId: gen11
    }
    const bound = await host.handlers.bindBot(jsonRequest('bindings', 'POST', { botId: 'b1', binding }))
    expect(bound.status).toBe(200)

    const templates = await host.handlers.templates(jsonRequest('templates', 'GET'))
    expectNoStore(templates)
    expect((await templates.json()).templates).toEqual([{
      entryId: ENTRY_ID,
      current: gen11,
      previous: gen10,
      generations: [gen10, gen11],
      manifest: latestManifest
    }])

    const rollback = await host.handlers.rollback(jsonRequest('rollback', 'POST', { botId: 'b1' }))
    expectNoStore(rollback)
    expect(rollback.status).toBe(200)
    const body = await rollback.json()
    expect(body).toMatchObject({
      generationId: gen10,
      manifest: expect.objectContaining({ id: 'demo-bot', version: '1.0.0' }),
      files: {
        'skills/helper/SKILL.md': pack10.files['skills/helper/SKILL.md'].toString('base64'),
        'workdir/notes.md': pack10.files['workdir/notes.md'].toString('base64')
      },
      source: {
        entryId: ENTRY_ID,
        packageId: 'demo-bot',
        version: '1.0.0',
        sha256: pack10.sha256,
        bytes: pack10.bytes.byteLength,
        scope: 'enterprise',
        teamId: ''
      }
    })

    // Rollback does not rewrite the binding; the client updates it separately.
    const bindings = await host.handlers.bindings(jsonRequest('bindings', 'GET'))
    expect((await bindings.json()).bindings.b1).toMatchObject({ version: '1.1.0', generationId: gen11 })

    const afterRollback = await host.handlers.templates(jsonRequest('templates', 'GET'))
    expect((await afterRollback.json()).templates[0]).toMatchObject({
      current: gen10,
      previous: gen11,
      manifest: { version: '1.0.0' }
    })

    const unknownBot = await host.handlers.rollback(jsonRequest('rollback', 'POST', { botId: 'missing-bot' }))
    expect(unknownBot.status).toBe(404)
    expectNoStore(unknownBot)

    const invalid = await host.handlers.rollback(jsonRequest('rollback', 'POST', { botId: '../bad' }))
    expect(invalid.status).toBe(400)

    await host.handlers.bindBot(jsonRequest('bindings', 'POST', {
      botId: 'b2',
      binding: { ...binding, entryId: 'entry-without-template' }
    }))
    const noPrevious = await host.handlers.rollback(jsonRequest('rollback', 'POST', { botId: 'b2' }))
    expect(noPrevious.status).toBe(400)
    expect(await noPrevious.json()).toMatchObject({ code: 'bot_no_previous_template' })
  })
})
