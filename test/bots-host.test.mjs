import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function setup(config = {}) {
  const root = await mkdtemp(join(tmpdir(), 'bots-host-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    marketBaseUrl: 'http://127.0.0.1:4000/desktop-bots/',
    marketToken: 't'.repeat(40),
    ...config
  })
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
})
