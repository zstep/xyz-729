import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject, type HostTarget } from '../../src/main/mobile/mobile-conversation'

function object(value: unknown): Record<string, unknown> {
  if (!isObject(value)) throw new Error('Missing object')
  return value
}

interface Peer {
  socket: WebSocket
  frames: Record<string, unknown>[]
}

/** Stands in for the website relay: it only speaks the published device frames. */
class FakeRelay {
  readonly peers: Peer[] = []
  readonly server = new WebSocketServer({ host: '127.0.0.1', port: 0 })

  constructor() {
    this.server.on('connection', socket => {
      const peer = { socket, frames: [] as Record<string, unknown>[] }
      this.peers.push(peer)
      socket.on('message', data => {
        const frame = JSON.parse(data.toString()) as Record<string, unknown>
        peer.frames.push(frame)
        if (frame.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }))
      })
    })
  }

  get current(): Peer {
    const peer = this.peers.at(-1)
    if (!peer) throw new Error('desktop has not connected')
    return peer
  }

  async next(after = 0): Promise<Peer> {
    await vi.waitFor(() => {
      if (this.peers.length <= after) throw new Error('desktop has not connected')
    }, { timeout: 5000, interval: 10 })
    return this.peers[after] as Peer
  }

  send(frame: object, peer = this.current): void {
    peer.socket.send(JSON.stringify(frame))
  }

  async frame(peer: Peer, predicate: (frame: Record<string, unknown>) => boolean, nth = 1): Promise<Record<string, unknown>> {
    const matches = () => peer.frames.filter(predicate)
    await vi.waitFor(() => {
      if (matches().length < nth) throw new Error('frame pending: ' + JSON.stringify(peer.frames))
    }, { timeout: 5000, interval: 10 })
    return matches()[nth - 1] ?? {}
  }

  async stop(): Promise<void> {
    for (const peer of this.peers) peer.socket.terminate()
    await new Promise<void>(resolve => this.server.close(() => resolve()))
  }
}

/** Minimal Host: records RPCs and speaks the Remote stream mux. */
class FakeHost {
  readonly calls: Array<{ method: string; rpcId: unknown; args: Record<string, unknown>; cookie?: string }> = []
  readonly opens: Array<{ streamId: string; endpoint: string; args: unknown }> = []
  readonly cancels: string[] = []
  readonly sockets = new Set<WebSocket>()
  sessionList: Record<string, unknown>[] = []
  createdSessionId = 'created-session'
  catalog: unknown = {
    default: { provider: 'deepseek-official', model: 'deepseek-v4-pro' },
    routableProviders: ['deepseek-official'],
    groups: [],
    failures: []
  }
  selectModelResult: unknown = {
    ok: true,
    value: {
      selected: { provider: 'deepseek-official', model: 'deepseek-v4-pro', reasoningEffort: 'high' },
      defaultSave: { saved: true }
    }
  }
  approvalResult: unknown = { ok: true, value: { accepted: true } }
  approvalGate?: Promise<void>
  readonly server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    request.on('end', () => {
      void this.handle(request, response, Buffer.concat(chunks).toString('utf8'))
    })
  })
  private readonly wss = new WebSocketServer({ noServer: true })
  origin = ''

  constructor() {
    this.server.on('upgrade', (request, socket, head) => {
      const path = new URL(request.url ?? '', 'http://localhost').pathname
      if (path !== '/api/remote.mux') {
        socket.destroy()
        return
      }
      this.wss.handleUpgrade(request, socket, head, peer => this.wss.emit('connection', peer, request))
    })
    this.wss.on('connection', peer => {
      this.sockets.add(peer)
      peer.on('close', () => this.sockets.delete(peer))
      peer.on('message', data => {
        const frame = JSON.parse(data.toString()) as Record<string, unknown>
        if (frame.type === 'open' && typeof frame.endpoint === 'string') {
          const args = isObject(frame.payload) ? frame.payload.args : undefined
          this.opens.push({ streamId: String(frame.streamId), endpoint: frame.endpoint, args })
        } else if (frame.type === 'cancel') {
          this.cancels.push(String(frame.streamId))
        }
      })
    })
  }

  private async handle(request: import('node:http').IncomingMessage,
    response: import('node:http').ServerResponse, text: string): Promise<void> {
    const path = new URL(request.url ?? '', 'http://localhost').pathname
    if (request.method !== 'POST' || !path.startsWith('/api/')) {
      response.writeHead(404)
      response.end()
      return
    }
    const method = path.slice('/api/'.length)
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      response.writeHead(400)
      response.end()
      return
    }
    if (!isObject(body)) {
      response.writeHead(400)
      response.end()
      return
    }
    const args = isObject(body.payload) && isObject(body.payload.args) ? body.payload.args : {}
    this.calls.push({
      method, rpcId: body.rpcId, args,
      ...(typeof request.headers.cookie === 'string' ? { cookie: request.headers.cookie } : {})
    })
    let result: unknown
    switch (method) {
      case 'session/list':
        result = { ok: true, value: { items: this.sessionList } }
        break
      case 'session/create':
        result = { ok: true, value: { sessionId: this.createdSessionId } }
        break
      case 'models/catalog':
        result = { ok: true, value: this.catalog }
        break
      case 'session/selectModel':
        result = this.selectModelResult
        break
      case '$events/result':
        if (this.approvalGate !== undefined) await this.approvalGate
        result = this.approvalResult
        break
      default:
        result = { ok: true, value: null }
    }
    if (response.destroyed) return
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ type: 'server-response', rpcId: body.rpcId, result }))
  }

  async start(): Promise<HostTarget> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = this.server.address()
    if (typeof address !== 'object' || !address) throw new Error('missing host address')
    this.origin = `http://127.0.0.1:${address.port}`
    return { origin: this.origin, cookie: 'host-cookie' }
  }

  send(frame: object): void {
    for (const peer of this.sockets) peer.send(JSON.stringify(frame))
  }

  async stop(): Promise<void> {
    for (const peer of this.sockets) peer.terminate()
    this.wss.close()
    await new Promise<void>(resolve => this.server.close(() => resolve()))
  }
}

const cleanups: Array<() => Promise<void> | void> = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function setup() {
  const host = new FakeHost()
  const target = await host.start()
  cleanups.push(() => host.stop())
  const relay = new FakeRelay()
  await once(relay.server, 'listening')
  const address = relay.server.address()
  if (typeof address !== 'object' || !address) throw new Error('missing relay')
  const home = await mkdtemp(join(tmpdir(), 'pengbao-mobile-approval-'))
  const account = new AccountRelay({
    directory: join(home, 'mobile'), onChange: () => {},
    connect: url => {
      expect(url.href).toBe('wss://pengbao.ecombus.net/api/v1/desktop/relay')
      return new WebSocket(`ws://127.0.0.1:${address.port}`)
    }
  })
  cleanups.push(async () => {
    account.stop()
    await relay.stop()
    await rm(home, { recursive: true, force: true })
  })
  account.update({ token: 'access-token', accountId: 'account-a' })
  account.setHost(target)
  const peer = await relay.next()
  const hello = await relay.frame(peer, frame => frame.type === 'hello')
  relay.send({ type: 'ready', device_id: hello.device_id })
  const session = randomUUID()
  relay.send({ type: 'connect', session_id: session })
  await relay.frame(peer, frame => frame.type === 'accept' && frame.session_id === session)
  relay.send({ type: 'connected', session_id: session })
  await vi.waitFor(() => expect(account.connected).toBe(true))
  let seq = 0
  const data = (payload: object) => relay.send({ type: 'data', session_id: session, seq: ++seq, payload })
  const replies = () => peer.frames.filter(frame => frame.type === 'data')
    .map(frame => object(frame.payload))
  const request = async (method: string, args: object, rpcId = randomUUID()) => {
    data({ type: 'client-request', method, rpcId, payload: { args } })
    await vi.waitFor(() => expect(replies().find(row => row.rpcId === rpcId)).toBeDefined(), { timeout: 5000 })
    return object(replies().find(row => row.rpcId === rpcId))
  }
  const result = async (method: string, args: object) => object(object(await request(method, args)).result)
  const items = (streamId: string) => replies()
    .filter(row => row.streamId === streamId && row.type === 'item')
    .map(row => object(row.value))
  const openEvents = async (streamId = 'events', clientId = 'client-1') => {
    data({ type: 'open', endpoint: '$events', streamId, payload: { args: {} } })
    await vi.waitFor(() => expect(host.opens.some(open => open.streamId === streamId)).toBe(true))
    host.send({ type: 'item', streamId, value: { type: 'ready', clientId, host: { home: '/secret/home' } } })
    await vi.waitFor(() => expect(items(streamId).some(value => value.type === 'ready')).toBe(true))
  }
  const approve = (eventId: string, agentId = 's-main', request: object = {
    toolName: 'bash', callId: 'call-1', reason: 'run command'
  }) => host.send({
    type: 'item', streamId: 'events',
    value: { type: 'waterfall', event: 'approval/request', eventId, agentId, request }
  })
  return { host, relay, account, peer, session, data, replies, request, result, items, openEvents, approve }
}

describe('mobile conversation approvals over the account relay', () => {
  it('forwards cleaned approval waterfalls, matching cancels and session lifecycle emits', async () => {
    const ctx = await setup()
    const { host, result, items, openEvents } = ctx
    host.sessionList = [
      { sessionId: 's-main', updatedAt: 1, projections: { values: { modelSelection: {} } } },
      { sessionId: 's-sub', origin: 'subagent', parentSessionId: 's-main' }
    ]
    await openEvents()
    const ready = items('events')[0]
    expect(ready).toEqual({ type: 'ready', clientId: 'client-1', host: {} })
    expect(JSON.stringify(ready)).not.toContain('/secret')

    const listed = await result('session/list', {})
    expect(listed).toMatchObject({ ok: true })
    expect((object(listed.value).items as unknown[]).map(row => object(row).sessionId)).toEqual(['s-main'])

    host.send({
      type: 'item', streamId: 'events',
      value: {
        type: 'waterfall', event: 'approval/request', eventId: 'ev-1', agentId: 's-main',
        request: {
          toolName: 'bash', callId: 'call-1', reason: 'escalate sandbox',
          displayReason: { zh: '允许本次操作', en: 'Allow this operation', extra: { nested: true } },
          agent: { id: 'internal' }, signal: { aborted: false }, command: 'rm -rf /tmp/x',
          cwd: '/Users/example/private', authorization: 'Bearer secret', arguments: '{"secret":true}'
        }
      }
    })
    await vi.waitFor(() => expect(items('events').some(value => value.event === 'approval/request')).toBe(true))
    const forwarded = items('events').find(value => value.type === 'waterfall')
    expect(forwarded).toEqual({
      type: 'waterfall', event: 'approval/request', eventId: 'ev-1', agentId: 's-main',
      request: {
        toolName: 'bash', callId: 'call-1', reason: 'escalate sandbox',
        displayReason: { zh: '允许本次操作', en: 'Allow this operation' }
      }
    })
    const wire = JSON.stringify(ctx.replies())
    for (const sensitive of ['rm -rf', '/Users/example', 'Bearer secret', '"agent"', 'arguments', 'secret']) {
      expect(wire).not.toContain(sensitive)
    }

    // Subagent approvals never reach the phone, even when the session was
    // learned from a lifecycle emit instead of session/list.
    host.send({
      type: 'item', streamId: 'events',
      value: { type: 'emit', event: 'api-session/added', args: [{ sessionId: 's-sub2', origin: 'subagent' }] }
    })
    await vi.waitFor(() => expect(items('events').filter(value => value.type === 'emit')).toHaveLength(1))
    ctx.approve('ev-sub', 's-sub')
    ctx.approve('ev-sub2', 's-sub2')
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(items('events').some(value => value.eventId === 'ev-sub' || value.eventId === 'ev-sub2')).toBe(false)

    // Unknown cancels are filtered; a cancelling event reaches the phone so it
    // removes its card.
    host.send({ type: 'item', streamId: 'events', value: { type: 'cancel', eventId: 'never-forwarded' } })
    host.send({ type: 'item', streamId: 'events', value: { type: 'cancel', eventId: 'ev-1' } })
    await vi.waitFor(() => expect(items('events').some(value =>
      value.type === 'cancel' && value.eventId === 'ev-1')).toBe(true))
    expect(items('events').filter(value => value.type === 'cancel')).toEqual([
      { type: 'cancel', eventId: 'ev-1' }
    ])
    expect(items('events').some(value => value.eventId === 'never-forwarded')).toBe(false)

    // Session lifecycle emits refresh the phone list with cleaned summaries.
    host.send({
      type: 'item', streamId: 'events',
      value: {
        type: 'emit', event: 'api-session/added',
        args: [{ sessionId: 's-new', updatedAt: 2, cwd: '/Users/example/secret', credentials: { token: 'x' } }, 'extra']
      }
    })
    host.send({ type: 'item', streamId: 'events', value: { type: 'emit', event: 'api-session/removed', args: ['s-new', 'extra'] } })
    host.send({ type: 'item', streamId: 'events', value: { type: 'emit', event: 'api-session/status', args: ['s-new', true, 'extra'] } })
    host.send({ type: 'item', streamId: 'events', value: { type: 'emit', event: 'llm/adapters-updated', args: [] } })
    host.send({ type: 'item', streamId: 'events', value: { type: 'waterfall', event: 'user-questions/request', eventId: 'q-1', agentId: 's-main', request: {} } })
    await vi.waitFor(() => expect(items('events').filter(value => value.type === 'emit')).toHaveLength(4))
    const emits = items('events').filter(value => value.type === 'emit')
    expect(emits.slice(1)).toEqual([
      { type: 'emit', event: 'api-session/added', args: [{ sessionId: 's-new', updatedAt: 2 }] },
      { type: 'emit', event: 'api-session/removed', args: ['s-new'] },
      { type: 'emit', event: 'api-session/status', args: ['s-new', true] }
    ])
    expect(JSON.stringify(emits)).not.toContain('/Users/example')
    expect(JSON.stringify(ctx.replies())).not.toContain('user-questions')

    // A fresh session created by the phone is visible for model selection.
    host.createdSessionId = 's-created'
    expect(await result('session/create', { request: {} })).toMatchObject({ ok: true, value: { sessionId: 's-created' } })
  })
})

describe('mobile conversation approval results over the account relay', () => {
  it('validates clientId, pending eventId, outcome and dedupes answers', async () => {
    const ctx = await setup()
    const { host, request, result, items, openEvents, approve } = ctx
    await openEvents()
    approve('ev-allow')
    await vi.waitFor(() => expect(items('events').some(value => value.eventId === 'ev-allow')).toBe(true))
    const invalidArgs: object[] = [
      { clientId: 'forged', eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once' } },
      { clientId: 'client-1', eventId: 'ev-unknown', outcome: { kind: 'result', value: 'allowed-once' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'always' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'pass' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'next' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'next' } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once', extra: true } },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: 'allowed-once' },
      { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once' }, extra: true },
      { eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once' } },
      { clientId: 'client-1', outcome: { kind: 'result', value: 'allowed-once' } }
    ]
    for (const args of invalidArgs) {
      expect(await result('$events/result', args), JSON.stringify(args)).toMatchObject({
        ok: false, error: { code: 'METHOD_NOT_ALLOWED' }
      })
    }
    expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(0)

    host.approvalResult = { ok: true, value: { accepted: true } }
    const allowedId = randomUUID()
    const allowed = await request('$events/result', {
      clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once' }
    }, allowedId)
    expect(allowed.result).toEqual({ ok: true, value: { accepted: true } })
    expect(host.calls.filter(call => call.method === '$events/result')).toEqual([{
      method: '$events/result', rpcId: allowedId, cookie: 'host-cookie',
      args: { clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'allowed-once' } }
    }])
    // A finished approval cannot be answered twice.
    expect(await result('$events/result', {
      clientId: 'client-1', eventId: 'ev-allow', outcome: { kind: 'result', value: 'rejected' }
    })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(1)
    // A late Host cancel still reaches the phone for an event it was shown once.
    host.send({ type: 'item', streamId: 'events', value: { type: 'cancel', eventId: 'ev-allow' } })
    await vi.waitFor(() => expect(items('events').some(value =>
      value.type === 'cancel' && value.eventId === 'ev-allow')).toBe(true))

    // Host refusal is returned verbatim and leaves the approval retryable.
    approve('ev-retry')
    await vi.waitFor(() => expect(items('events').some(value => value.type === 'waterfall' && value.eventId === 'ev-retry')).toBe(true))
    host.approvalResult = { ok: false, error: { code: 'bot/stale', message: 'no longer active', details: {} } }
    expect(await result('$events/result', {
      clientId: 'client-1', eventId: 'ev-retry', outcome: { kind: 'result', value: 'rejected' }
    })).toEqual({ ok: false, error: { code: 'bot/stale', message: 'no longer active', details: {} } })
    host.approvalResult = { ok: true }
    expect(await result('$events/result', {
      clientId: 'client-1', eventId: 'ev-retry', outcome: { kind: 'result', value: 'rejected' }
    })).toEqual({ ok: true })
    expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(3)

    // A cancel from the Host makes the approval non-answerable.
    approve('ev-cancelled')
    await vi.waitFor(() => expect(items('events').some(value => value.type === 'waterfall' && value.eventId === 'ev-cancelled')).toBe(true))
    host.send({ type: 'item', streamId: 'events', value: { type: 'cancel', eventId: 'ev-cancelled' } })
    await vi.waitFor(() => expect(items('events').some(value =>
      value.type === 'cancel' && value.eventId === 'ev-cancelled')).toBe(true))
    expect(await result('$events/result', {
      clientId: 'client-1', eventId: 'ev-cancelled', outcome: { kind: 'result', value: 'allowed-once' }
    })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(3)
  })

  it('rejects concurrent duplicate answers while the first one is in flight', async () => {
    const ctx = await setup()
    const { host, data, replies, items, openEvents, approve } = ctx
    await openEvents()
    approve('ev-race')
    await vi.waitFor(() => expect(items('events').some(value => value.type === 'waterfall' && value.eventId === 'ev-race')).toBe(true))
    let release!: () => void
    host.approvalGate = new Promise<void>(resolve => { release = resolve })
    host.approvalResult = { ok: true }
    const firstId = randomUUID()
    const secondId = randomUUID()
    data({ type: 'client-request', method: '$events/result', rpcId: firstId, payload: { args: {
      clientId: 'client-1', eventId: 'ev-race', outcome: { kind: 'result', value: 'allowed-once' }
    } } })
    await vi.waitFor(() => expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(1))
    data({ type: 'client-request', method: '$events/result', rpcId: secondId, payload: { args: {
      clientId: 'client-1', eventId: 'ev-race', outcome: { kind: 'result', value: 'rejected' }
    } } })
    await vi.waitFor(() => expect(replies().find(row => row.rpcId === secondId)).toBeDefined())
    expect(object(object(replies().find(row => row.rpcId === secondId)).result)).toMatchObject({
      ok: false, error: { code: 'METHOD_NOT_ALLOWED' }
    })
    expect(host.calls.filter(call => call.method === '$events/result')).toHaveLength(1)
    release()
    await vi.waitFor(() => expect(replies().find(row => row.rpcId === firstId)).toBeDefined())
    expect(object(object(replies().find(row => row.rpcId === firstId)).result)).toEqual({ ok: true })
  })
})

describe('mobile conversation model selection over the account relay', () => {
  it('validates visible top-level sessions and request fields and forwards selectModel', async () => {
    const ctx = await setup()
    const { host, request, result, openEvents } = ctx
    await openEvents()
    host.sessionList = [
      { sessionId: 's-main', updatedAt: 1, projections: { values: { modelSelection: { lastUsed: { provider: 'p', model: 'm' } } } } },
      { sessionId: 's-sub', origin: 'subagent', parentSessionId: 's-main' }
    ]
    expect(await result('session/list', {})).toMatchObject({ ok: true })
    expect(host.calls.find(call => call.method === 'session/list')).toMatchObject({
      args: { _request: {} }, cookie: 'host-cookie'
    })

    // Unknown, subagent and malformed requests never reach the Host.
    const invalid: object[] = [
      {},
      { request: 'not-an-object' },
      { request: { sessionId: 's-main', provider: 'p', model: 'm' }, extra: true },
      { request: { sessionId: 's-main', provider: 'p', model: 'm', extra: true } },
      { request: { sessionId: 's-main', provider: 'p' } },
      { request: { sessionId: 's-main', model: 'm' } },
      { request: { sessionId: 'unknown', provider: 'p', model: 'm' } },
      { request: { sessionId: 's-sub', provider: 'p', model: 'm' } },
      { request: { sessionId: 'bad id', provider: 'p', model: 'm' } },
      { request: { sessionId: 's-main', provider: '', model: 'm' } },
      { request: { sessionId: 's-main', provider: '   ', model: 'm' } },
      { request: { sessionId: 's-main', provider: ' p ', model: 'm' } },
      { request: { sessionId: 's-main', provider: 'p', model: 'bad\u0000model' } },
      { request: { sessionId: 's-main', provider: 'p', model: 'm'.repeat(201) } },
      { request: { sessionId: 's-main', provider: 'p', model: 'm', reasoningEffort: '' } },
      { request: { sessionId: 's-main', provider: 'p', model: 'm', reasoningEffort: 3 } },
      { request: { sessionId: 's-main', provider: 'p', model: 'm', reasoningEffort: 'hi\n' } }
    ]
    for (const args of invalid) {
      expect(await result('session/selectModel', args), JSON.stringify(args)).toMatchObject({
        ok: false, error: { code: 'METHOD_NOT_ALLOWED' }
      })
    }
    expect(host.calls.filter(call => call.method === 'session/selectModel')).toHaveLength(0)

    const args = {
      request: { sessionId: 's-main', provider: 'deepseek-official', model: 'deepseek-v4-pro', reasoningEffort: 'high' }
    }
    expect(await request('session/selectModel', args)).toMatchObject({
      type: 'server-response',
      result: {
        ok: true,
        value: {
          selected: { provider: 'deepseek-official', model: 'deepseek-v4-pro', reasoningEffort: 'high' },
          defaultSave: { saved: true }
        }
      }
    })
    expect(host.calls.find(call => call.method === 'session/selectModel')).toMatchObject({
      args, cookie: 'host-cookie'
    })

    // Host failures keep their code so the phone can explain them.
    host.selectModelResult = {
      ok: false, error: { code: 'session/not-found', message: 'session missing', details: { sessionId: 's-main' } }
    }
    expect(await result('session/selectModel', { request: { sessionId: 's-main', provider: 'p', model: 'm' } })).toEqual({
      ok: false, error: { code: 'session/not-found', message: 'session missing', details: { sessionId: 's-main' } }
    })

    // A newly created session is visible immediately.
    host.createdSessionId = 's-created'
    expect(await result('session/create', { request: {} })).toMatchObject({ ok: true, value: { sessionId: 's-created' } })
    host.selectModelResult = { ok: true, value: { selected: { provider: 'p', model: 'm' } } }
    expect(await result('session/selectModel', {
      request: { sessionId: 's-created', provider: 'p', model: 'm' }
    })).toMatchObject({ ok: true, value: { selected: { provider: 'p', model: 'm' } } })

    // models/catalog still forwards unchanged.
    expect(await result('models/catalog', {})).toMatchObject({ ok: true, value: host.catalog })
    expect(host.calls.at(-1)).toMatchObject({ method: 'models/catalog', args: {} })

    // DS Bot always-allow guard stays in place.
    expect(await result('dsBot/call', {
      endpoint: 'approval-answer', payload: { id: 'a', choice: 'always' }
    })).toEqual({
      ok: true,
      value: { ok: false, error: { code: 'bot/refused', message: 'Always allow is available on the computer', details: {} } }
    })
    expect(host.calls.some(call => call.method === 'dsBot/call')).toBe(false)
  })
})
