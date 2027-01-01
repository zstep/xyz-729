import { mkdtemp, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject, type HostTarget } from '../../src/main/mobile/mobile-conversation'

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
        // A live server answers heartbeats; without this the desktop treats the link as stale after 45 seconds.
        if (frame.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }))
      })
    })
  }

  get current(): Peer {
    const peer = this.peers.at(-1)
    if (!peer) throw new Error('desktop has not connected')
    return peer
  }

  /** Waits for the first desktop connection after the given number of earlier peers. */
  async next(after = 0): Promise<Peer> {
    await vi.waitFor(() => {
      if (this.peers.length <= after) throw new Error('desktop has not connected')
    }, { timeout: 5000, interval: 10 })
    return this.peers[after] as Peer
  }

  send(frame: object, peer = this.current): void {
    peer.socket.send(JSON.stringify(frame))
  }

  /** Resolves the nth frame that matches, so an earlier identical frame cannot satisfy a later step. */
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

/** Minimal Host: records dsBot/call RPCs and speaks the Remote stream mux. */
class FakeBotHost {
  page?: object
  readonly calls: Array<{ method: string; args: Record<string, unknown>; cookie?: string }> = []
  readonly opens: Array<{ streamId: string; endpoint: string; args: unknown }> = []
  readonly cancels: string[] = []
  readonly sockets = new Set<WebSocket>()
  readonly server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    request.on('end', () => {
      if ((request.url !== '/api/dsBot/call' && request.url !== '/api/session/page') || request.method !== 'POST') {
        response.writeHead(404)
        response.end()
        return
      }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>
      const args = isObject(body.payload) && isObject(body.payload.args) ? body.payload.args : {}
      this.calls.push({
        method: String(body.method), args,
        ...(typeof request.headers.cookie === 'string' ? { cookie: request.headers.cookie } : {})
      })
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify({
        type: 'server-response', rpcId: body.rpcId,
        result: { ok: true, value: request.url === '/api/session/page' ? this.page : { ok: true, value: { received: args } } }
      }))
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
        const streamId = typeof frame.streamId === 'string' ? frame.streamId : ''
        if (frame.type === 'open' && typeof frame.endpoint === 'string') {
          const args = isObject(frame.payload) ? frame.payload.args : undefined
          this.opens.push({ streamId, endpoint: frame.endpoint, args })
        } else if (frame.type === 'cancel') this.cancels.push(streamId)
      })
    })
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
  vi.useRealTimers()
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function setup(options: { acceptTimeoutMs?: number; host?: HostTarget } = {}) {
  const relay = new FakeRelay()
  await once(relay.server, 'listening')
  const address = relay.server.address()
  if (typeof address !== 'object' || !address) throw new Error('missing relay')
  const home = await mkdtemp(join(tmpdir(), 'pengbao-relay-lifecycle-'))
  const onChange = vi.fn()
  const directory = join(home, 'mobile')
  const account = new AccountRelay({
    directory, onChange,
    ...(options.acceptTimeoutMs === undefined ? {} : { acceptTimeoutMs: options.acceptTimeoutMs }),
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
  const host = options.host ?? { origin: 'http://127.0.0.1:1', cookie: 'host-cookie' }
  const hello = async (token = 'access-token', accountId = 'account-a', name = 'account') => {
    account.update({ token, accountId })
    account.setHost(host)
    const peer = await relay.next()
    expect(await relay.frame(peer, frame => frame.type === 'hello')).toMatchObject({ role: 'desktop', token })
    const frame = peer.frames.find(item => item.type === 'hello') ?? {}
    if (!isObject(frame)) throw new Error('missing hello')
    return { peer, deviceId: frame.device_id, name }
  }
  return { relay, account, onChange, directory, host, hello }
}

describe('account relay auto-allow and link lifetime', () => {
  it('automatically accepts same-account phone links and only advertises a connected phone after the server confirms', async () => {
    const { relay, account, onChange, hello } = await setup()
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })

    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    // No local confirmation dialog: the desktop accepts the same-account link immediately.
    const accept = await relay.frame(peer, frame => frame.type === 'accept')
    expect(accept.session_id).toBe(session)
    expect(account.connected).toBe(false)
    // The link stays closed until the server reports that both sides are connected.
    relay.send({ type: 'data', session_id: session, seq: 1, payload: { type: 'client-request' } })
    await expect(relay.frame(peer, frame => frame.type === 'reject' && frame.session_id === session)).resolves.toMatchObject({ session_id: session })
    expect(account.connected).toBe(false)

    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept', 2)
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    expect(onChange).toHaveBeenLastCalledWith(true)
    // A server-side disconnect, for example when the phone signs out, closes the link.
    relay.send({ type: 'disconnected', session_id: session, reason: 'closed' })
    await vi.waitFor(() => expect(account.connected).toBe(false))
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('keeps an accepted link through server probes and ignores notices about unknown sessions', async () => {
    const { relay, account, hello } = await setup()
    const { peer, deviceId } = await hello()
    expect(peer.frames.find(frame => frame.type === 'hello')?.name).toMatch(/^Pengbao AI · .+ · [a-f0-9]{6}$/u)
    expect(String(peer.frames.find(frame => frame.type === 'hello')?.name).length).toBeLessThanOrEqual(80)
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    // A late answer for a request this desktop never saw, and probes relayed from the phone's heartbeat.
    relay.send({ type: 'error', code: 'expired' })
    relay.send({ type: 'error', code: 'busy', session_id: randomUUID() })
    for (let round = 0; round < 3; round++) relay.send({ type: 'probe', session_id: session })
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(account.connected).toBe(true)
    expect(peer.socket.readyState).toBe(WebSocket.OPEN)
    expect(peer.frames.filter(frame => frame.type === 'disconnect' || frame.type === 'reject')).toHaveLength(0)
    expect(peer.frames.filter(frame => frame.type === 'hello')).toHaveLength(1)
  })

  it('ends an accepted link when the desktop Host stops or changes, before a new Host exists', async () => {
    const { relay, account, hello, host } = await setup()
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    // The Host is restarting: no phone may keep talking to the previous Host's cookie.
    account.setHost(undefined)
    await vi.waitFor(() => expect(account.connected).toBe(false))
    // The relay socket goes with the Host; the server then tells each phone its desktop went offline.
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED))
    account.setHost(host)
    const next = await relay.next(1)
    const again = randomUUID()
    relay.send({ type: 'ready', device_id: deviceId }, next)
    relay.send({ type: 'connect', session_id: again }, next)
    expect(await relay.frame(next, frame => frame.type === 'accept')).toMatchObject({ session_id: again })
    // A link id from the previous Host generation is never reopened: its frames are ignored.
    relay.send({ type: 'data', session_id: session, seq: 1, payload: {} }, next)
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(account.connected).toBe(false)
    expect(next.frames.filter(frame => frame.type === 'disconnect' && frame.session_id === again)).toHaveLength(0)
  })

  it('backs off instead of competing when another process takes over this device id', async () => {
    const { relay, account, host } = await setup()
    account.update({ token: 'first', accountId: 'account-a' })
    account.setHost(host)
    const first = await relay.next()
    relay.send({ type: 'replaced' })
    await vi.waitFor(() => expect(first.socket.readyState).toBe(WebSocket.CLOSED))
    await new Promise(resolve => setTimeout(resolve, 2500))
    // The other registration is left alone for a minute before this desktop tries again.
    expect(relay.peers).toHaveLength(1)
  })

  it('binds every session to its own counters and drops a link that replays or skips frames', async () => {
    const { relay, account, hello } = await setup()
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const first = randomUUID()
    relay.send({ type: 'connect', session_id: first })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: first })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    const data = (seq: number) => relay.send({ type: 'data', session_id: first, seq, payload: { type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } } })
    data(1)
    await vi.waitFor(() => expect(account.connected).toBe(false), { timeout: 3000 }).catch(() => {})
    // Host is unreachable on purpose, so the first event stream fails; either way the link ends.
    await expect(relay.frame(peer, frame => frame.type === 'disconnect')).resolves.toBeDefined()
    await vi.waitFor(() => expect(account.connected).toBe(false))
    expect(account.connected).toBe(false)

    const second = randomUUID()
    relay.send({ type: 'connect', session_id: second })
    await relay.frame(peer, frame => frame.type === 'accept' && frame.session_id === second)
    relay.send({ type: 'connected', session_id: second })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    relay.send({ type: 'data', session_id: second, seq: 2, payload: {} })
    await expect(relay.frame(peer, frame => frame.type === 'disconnect' && frame.session_id === second)).resolves.toMatchObject({ session_id: second })
    expect(account.connected).toBe(false)
  })

  it('keeps a phone connection per session across several desktops of the same account', async () => {
    const { relay, account, hello } = await setup()
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const sessions = Array.from({ length: 8 }, () => randomUUID())
    for (const session of sessions) {
      relay.send({ type: 'connect', session_id: session })
      await relay.frame(peer, frame => frame.type === 'accept' && frame.session_id === session)
    }
    // The ninth simultaneous phone link is refused without disturbing the user.
    const extra = randomUUID()
    relay.send({ type: 'connect', session_id: extra })
    expect((await relay.frame(peer, frame => frame.type === 'reject' && frame.session_id === extra)).session_id).toBe(extra)
    expect(peer.frames.filter(frame => frame.type === 'accept')).toHaveLength(8)
  })

  it('times out a link the server never completes', async () => {
    const { relay, account, hello } = await setup({ acceptTimeoutMs: 150 })
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    expect(await relay.frame(peer, frame => frame.type === 'accept')).toMatchObject({ session_id: session })
    await expect(relay.frame(peer, frame => frame.type === 'reject' && frame.session_id === session)).resolves.toMatchObject({ session_id: session })
    expect(account.connected).toBe(false)
  })
})

describe('account relay credential lifetime', () => {
  it('closes every link and the socket when the account signs out, and ignores late server frames', async () => {
    const { relay, account, onChange, hello } = await setup()
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    account.stop()
    await vi.waitFor(() => expect(account.connected).toBe(false))
    expect(onChange).toHaveBeenLastCalledWith(false)
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED))
    account.setHost({ origin: 'http://127.0.0.1:1', cookie: 'host-cookie' })
    await new Promise(resolve => setTimeout(resolve, 150))
    expect(relay.peers).toHaveLength(1)
  })

  it('disconnects existing phone links and rejects old sessions when a different account takes over', async () => {
    const { relay, account, onChange, hello } = await setup()
    const { peer, deviceId } = await hello('token-a', 'account-a')
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))

    // Same-account token rotation keeps the live link and re-authenticates in place.
    account.update({ token: 'token-a2', accountId: 'account-a' })
    expect(await relay.frame(peer, frame => frame.type === 'auth')).toEqual({ type: 'auth', token: 'token-a2' })
    expect(account.connected).toBe(true)

    // Another account must never inherit the previous account's phone link.
    account.update({ token: 'token-b', accountId: 'account-b' })
    await vi.waitFor(() => expect(account.connected).toBe(false))
    expect(onChange).toHaveBeenLastCalledWith(false)
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED))
    const next = await relay.next(1)
    expect(await relay.frame(next, frame => frame.type === 'hello')).toMatchObject({ token: 'token-b' })
    relay.send({ type: 'ready', device_id: deviceId }, next)
    // A frame for the previous account's phone session cannot reopen it.
    relay.send({ type: 'data', session_id: session, seq: 1, payload: { type: 'client-request', rpcId: 'old', method: 'session/list', payload: { args: {} } } }, next)
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(account.connected).toBe(false)
    expect(next.frames.filter(frame => frame.type === 'accept' || frame.type === 'disconnect')).toHaveLength(0)
    // A phone connection for the current account is accepted without confirmation.
    const fresh = randomUUID()
    relay.send({ type: 'connect', session_id: fresh }, next)
    expect(await relay.frame(next, frame => frame.type === 'accept')).toMatchObject({ session_id: fresh })
    relay.send({ type: 'connected', session_id: fresh }, next)
    await vi.waitFor(() => expect(account.connected).toBe(true))
  })

  it('re-authenticates in place after a token refresh and reconnects after a network drop', async () => {
    const { relay, account, host } = await setup()
    account.update({ token: 'first', accountId: 'account-a' })
    account.setHost(host)
    const first = await relay.next()
    const hello = await relay.frame(first, frame => frame.type === 'hello')
    relay.send({ type: 'ready', device_id: hello.device_id })
    await new Promise(resolve => setTimeout(resolve, 150))
    account.update({ token: 'second', accountId: 'account-a', expiresAt: Math.floor(Date.now() / 1000) + 3600 })
    const auth = await relay.frame(first, frame => frame.type === 'auth')
    expect(auth).toEqual({ type: 'auth', token: 'second' })
    expect(first.socket.readyState).toBe(WebSocket.OPEN)
    // The server may confirm the new token; it must not be treated as a link frame.
    relay.send({ type: 'authenticated' })

    first.socket.terminate()
    const reconnected = await vi.waitFor(() => {
      const peer = relay.peers.at(-1)
      if (peer === undefined || peer === first || !peer.frames.some(frame => frame.type === 'hello')) throw new Error('reconnect pending')
      return peer
    }, { timeout: 5000, interval: 20 })
    expect(reconnected.frames[0]).toMatchObject({ type: 'hello', token: 'second', device_id: hello.device_id })
    expect((hello.device_id as string)).toMatch(/^[a-f0-9-]{36}$/u)
    expect(relay.peers.filter(peer => peer !== first)).toHaveLength(1)
  })

  it('goes offline at token expiry, drops the credential, and resumes with a renewed token', async () => {
    const { relay, account, host } = await setup()
    account.update({ token: 'short', accountId: 'account-a', expiresAt: Math.floor(Date.now() / 1000) + 1 })
    account.setHost(host)
    const peer = await relay.next()
    await relay.frame(peer, frame => frame.type === 'hello')
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED), { timeout: 4000 })
    await new Promise(resolve => setTimeout(resolve, 2500))
    expect(relay.peers).toHaveLength(1)
    account.update({ token: 'renewed', accountId: 'account-a' })
    const resumed = await relay.next(1)
    expect(await relay.frame(resumed, frame => frame.type === 'hello')).toMatchObject({ token: 'renewed' })
  })

  it('stays silent until a live Host exists and keeps one stable device id per account directory', async () => {
    const { relay, account, hello, directory, host } = await setup()
    account.update({ token: 'first', accountId: 'account-a' })
    await new Promise(resolve => setTimeout(resolve, 150))
    expect(relay.peers).toHaveLength(0)
    const { deviceId } = await hello()
    expect(String(deviceId)).toMatch(/^[a-f0-9-]{36}$/u)
    const second = new AccountRelay({
      directory, onChange: () => {},
      connect: () => new WebSocket(`ws://127.0.0.1:${(relay.server.address() as { port: number }).port}`)
    })
    cleanups.push(() => second.stop())
    second.update({ token: 'same-account', accountId: 'account-a' })
    second.setHost(host)
    const peer = await relay.next(1)
    expect(await relay.frame(peer, frame => frame.type === 'hello')).toMatchObject({ device_id: deviceId })
    account.setHost(undefined)
    await vi.waitFor(() => expect(relay.peers[0]?.socket.readyState).toBe(WebSocket.CLOSED))
    expect(account.connected).toBe(false)
  })
})

describe('dsBot tunnel on the account relay', () => {
  it('forwards dsBot calls and feed frames with cancel, end and error cleanup', async () => {
    const botHost = new FakeBotHost()
    const target = await botHost.start()
    cleanups.push(() => botHost.stop())
    const { relay, account, hello } = await setup({ host: target })
    const { peer, deviceId } = await hello()
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))

    let seq = 0
    const data = (payload: object) => relay.send({ type: 'data', session_id: session, seq: ++seq, payload })
    const replies = () => peer.frames.filter(frame => frame.type === 'data').map(frame => frame.payload as Record<string, unknown>)

    const rpcId = randomUUID()
    data({ type: 'client-request', method: 'dsBot/call', rpcId, payload: { args: { endpoint: 'hello', payload: { client: { name: 'phone' } } } } })
    await vi.waitFor(() => expect(replies().find(row => row.rpcId === rpcId)).toBeDefined())
    expect(botHost.calls).toHaveLength(1)
    expect(botHost.calls[0]).toMatchObject({
      method: 'dsBot/call', cookie: 'host-cookie',
      args: { endpoint: 'hello', payload: { client: { name: 'phone' } } }
    })
    expect(replies().find(row => row.rpcId === rpcId)).toMatchObject({
      type: 'server-response', result: { ok: true, value: { ok: true, value: { received: { endpoint: 'hello' } } } }
    })

    // Feed opens on the Host mux and forwards items, end, errors and cancel.
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'feed', payload: { args: {} } })
    await vi.waitFor(() => expect(botHost.opens).toEqual([{ streamId: 'feed', endpoint: 'dsBot/feed', args: {} }]))
    botHost.send({ type: 'item', streamId: 'feed', value: { event: 'hello', data: { revision: 1 } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'feed')).toMatchObject({
      type: 'item', value: { event: 'hello', data: { revision: 1 } }
    }))
    botHost.send({ type: 'item', streamId: 'feed', value: { event: 'message', data: { item: { text: 'hi' }, tokens: 12 } } })
    await vi.waitFor(() => expect(replies().filter(row => row.streamId === 'feed')).toHaveLength(2))
    expect(replies().filter(row => row.streamId === 'feed')[1]).toMatchObject({
      type: 'item', value: { event: 'message', data: { item: { text: 'hi' }, tokens: 12 } }
    })
    botHost.send({ type: 'end', streamId: 'feed' })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'feed' && row.type === 'end')).toBeDefined())
    const afterEnd = replies().length
    botHost.send({ type: 'item', streamId: 'feed', value: { event: 'late', data: {} } })
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(replies()).toHaveLength(afterEnd)
    expect(account.connected).toBe(true)

    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'broken', payload: { args: {} } })
    await vi.waitFor(() => expect(botHost.opens.some(open => open.streamId === 'broken')).toBe(true))
    botHost.send({ type: 'error', streamId: 'broken', error: { code: 'gateway/failed', message: 'internal detail', details: {} } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'broken')).toEqual({
      type: 'error', streamId: 'broken', error: { code: 'HOST_ERROR', message: 'Desktop request failed' }
    }))
    expect(JSON.stringify(replies())).not.toContain('internal detail')
    expect(account.connected).toBe(true)

    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'cancelled', payload: { args: {} } })
    await vi.waitFor(() => expect(botHost.opens.some(open => open.streamId === 'cancelled')).toBe(true))
    data({ type: 'cancel', streamId: 'cancelled' })
    await vi.waitFor(() => expect(botHost.cancels).toContain('cancelled'))

    // Invalid feed arguments are rejected without touching the Host mux.
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'bad-args', payload: { args: { extra: true } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'bad-args')).toMatchObject({
      type: 'error', error: { code: 'METHOD_NOT_ALLOWED' }
    }))
    expect(botHost.opens.some(open => open.streamId === 'bad-args')).toBe(false)

    // Disallowed endpoints and unsafe approvals are refused before reaching the Host.
    for (const [args, code] of [
      [{ endpoint: 'phone-remove' }, 'bot/refused'],
      [{ endpoint: 'api-create' }, 'bot/refused'],
      [{ endpoint: 'approval-answer', payload: { id: 'a', choice: 'always' } }, 'bot/refused'],
      [{ endpoint: 'computer-app-answer', payload: { id: 'a', answer: 'full' } }, 'bot/refused'],
      [{ endpoint: 'image', payload: { botId: 'b', parent: 'p' } }, 'bot/refused'],
      [{ endpoint: 'hello', payload: 'not-an-object' }, 'METHOD_NOT_ALLOWED']
    ] as const) {
      const callId = randomUUID()
      data({ type: 'client-request', method: 'dsBot/call', rpcId: callId, payload: { args } })
      await vi.waitFor(() => expect(replies().find(row => row.rpcId === callId)).toBeDefined())
      const result = (replies().find(row => row.rpcId === callId) as { result: Record<string, unknown> }).result
      if (code === 'bot/refused') expect(result).toMatchObject({ ok: true, value: { ok: false, error: { code } } })
      else expect(result).toMatchObject({ ok: false, error: { code } })
    }
    expect(botHost.calls).toHaveLength(1)
  })

  it('closes Bot feed streams on Host change, account switch and sign-out', async () => {
    const botHost = new FakeBotHost()
    const target = await botHost.start()
    cleanups.push(() => botHost.stop())
    const { relay, account, hello } = await setup({ host: target })
    const { deviceId } = await hello('token-a', 'account-a')
    relay.send({ type: 'ready', device_id: deviceId })

    const connectSession = async (streamId: string): Promise<{ session: string; send: (payload: object) => void }> => {
      const session = randomUUID()
      relay.send({ type: 'connect', session_id: session })
      await relay.frame(relay.current, frame => frame.type === 'accept' && frame.session_id === session)
      relay.send({ type: 'connected', session_id: session })
      await vi.waitFor(() => expect(account.connected).toBe(true))
      let seq = 0
      const send = (payload: object) => relay.send({ type: 'data', session_id: session, seq: ++seq, payload })
      send({ type: 'open', endpoint: 'dsBot/feed', streamId, payload: { args: {} } })
      await vi.waitFor(() => expect(botHost.opens.some(open => open.streamId === streamId)).toBe(true))
      return { session, send }
    }

    await connectSession('feed-a')
    expect(botHost.sockets.size).toBe(1)
    // Restarting the Host drops the phone mux and its Bot feed.
    account.setHost(undefined)
    await vi.waitFor(() => expect(botHost.sockets.size).toBe(0))
    await vi.waitFor(() => expect(account.connected).toBe(false))

    account.setHost(target)
    const next = await relay.next(1)
    relay.send({ type: 'ready', device_id: deviceId }, next)
    await connectSession('feed-b')
    await vi.waitFor(() => expect(botHost.sockets.size).toBe(1))

    // A different account takes over: the previous phone's Bot feed and session are gone.
    const oldSession = randomUUID()
    account.update({ token: 'token-b', accountId: 'account-b' })
    await vi.waitFor(() => expect(botHost.sockets.size).toBe(0))
    await vi.waitFor(() => expect(account.connected).toBe(false))
    const third = await relay.next(2)
    relay.send({ type: 'ready', device_id: deviceId }, third)
    relay.send({ type: 'data', session_id: oldSession, seq: 1, payload: {
      type: 'client-request', method: 'dsBot/call', rpcId: randomUUID(), payload: { args: { endpoint: 'hello' } }
    } }, third)
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(botHost.calls).toHaveLength(0)
    expect(third.frames.some(frame => frame.type === 'accept')).toBe(false)

    // The new account can open a Bot feed, and signing out closes it.
    const fresh = randomUUID()
    relay.send({ type: 'connect', session_id: fresh }, third)
    await relay.frame(third, frame => frame.type === 'accept' && frame.session_id === fresh)
    relay.send({ type: 'connected', session_id: fresh }, third)
    await vi.waitFor(() => expect(account.connected).toBe(true))
    relay.send({ type: 'data', session_id: fresh, seq: 1, payload: {
      type: 'open', endpoint: 'dsBot/feed', streamId: 'feed-c', payload: { args: {} }
    } }, third)
    await vi.waitFor(() => expect(botHost.opens.some(open => open.streamId === 'feed-c')).toBe(true))
    await vi.waitFor(() => expect(botHost.sockets.size).toBe(1))
    account.stop()
    await vi.waitFor(() => expect(botHost.sockets.size).toBe(0))
    await vi.waitFor(() => expect(account.connected).toBe(false))
  })
})

describe('account relay frame budget', () => {
  const address = { kind: 'session', sessionId: 'test' }
  const limit = 1024 * 1024
  const message = (seq: number, text: string, sourceEventSeqs?: number[]) => ({
    type: 'event', event: { type: 'assistant/message', seq, surfaceOp: 'append', data: { text }, ...(sourceEventSeqs ? { sourceEventSeqs } : {}) }
  })

  async function open() {
    const host = new FakeBotHost()
    const target = await host.start()
    cleanups.push(() => host.stop())
    const { relay, account, hello } = await setup({ host: target })
    const { peer, deviceId } = await hello()
    const session = randomUUID()
    relay.send({ type: 'ready', device_id: deviceId })
    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept')
    relay.send({ type: 'connected', session_id: session })
    let seq = 0
    const data = (payload: object) => relay.send({ type: 'data', session_id: session, seq: ++seq, payload })
    const reply = async (n: number) => {
      const frames = () => peer.frames.filter(f => f.type === 'data')
      await vi.waitFor(() => expect(frames().length).toBeGreaterThanOrEqual(n), { timeout: 3000 })
      const frame = frames()[n - 1]
      expect(frame?.seq).toBe(n)
      expect(Buffer.byteLength(JSON.stringify(frame))).toBeLessThanOrEqual(limit)
      return frame?.payload
    }
    data({ type: 'open', streamId: 'events', endpoint: '$events', payload: { args: {} } })
    await vi.waitFor(() => expect(host.opens.length).toBe(1))
    host.send({ type: 'item', streamId: 'events', value: { type: 'ready', clientId: 'test' } })
    await reply(1)
    data({ type: 'open', streamId: 'chat', endpoint: 'session/follow', payload: { args: { request: { address } } } })
    data({ type: 'open', streamId: 'feed', endpoint: 'dsBot/feed', payload: { args: {} } })
    await vi.waitFor(() => expect(host.opens.length).toBe(3))
    return { host, relay, account, session, data, reply }
  }

  it('keeps the newest complete message groups and exposes older history with the original cursor', async () => {
    const { host, data, reply } = await open()
    const records = [message(0, '字'.repeat(200_000)), message(1, '字'.repeat(200_000)),
      { type: 'event', event: { type: 'turn/start', data: {}, seq: 2 } }, message(3, 'latest', [2])]
    const snapshot = { type: 'snapshot', cursor: 3, hasMore: false, records, assistantStream: { revision: 1 } }
    host.send({ type: 'item', streamId: 'chat', value: snapshot })
    const expected = { ...snapshot, records: records.slice(1), hasMore: true }
    expect(await reply(2)).toEqual({ type: 'item', streamId: 'chat', value: expected })
    const page = async (rpcId: string, beforeSeq: number, n: number) => {
      host.page = { records: records.slice(0, beforeSeq), cursor: 3, hasMore: false }
      data({ type: 'client-request', method: 'session/page', rpcId,
        payload: { args: { request: { address, throughSeq: 3, beforeSeq } } } })
      return reply(n)
    }
    expect(await page('older', 1, 3)).toMatchObject({ rpcId: 'older', result: { ok: true, value: host.page } })
    expect(await page('large', 2, 4)).toMatchObject({
      rpcId: 'large', result: { ok: true, value: { cursor: 3, hasMore: true, records: records.slice(1, 2) } }
    })
    host.send({ type: 'item', streamId: 'chat', value: { type: 'event', event: message(4, 'live').event } })
    expect(await reply(5)).toMatchObject({ streamId: 'chat', value: { event: { seq: 4 } } })
    expect(host.cancels).toEqual([])
  })

  it('accepts exactly 1 MiB and isolates oversized live items and RPCs without consuming extra sequence numbers', async () => {
    const { host, account, session, relay, data, reply } = await open()
    const item = (text: string) => ({ type: 'item', streamId: 'chat', value: { text } })
    const bytes = Buffer.byteLength(JSON.stringify({ type: 'data', session_id: session, seq: 2, payload: item('') }))
    const text = '界'.repeat(Math.floor((limit - bytes) / 3)) + 'x'.repeat((limit - bytes) % 3)
    host.send(item(text))
    expect(await reply(2)).toEqual(item(text))
    host.send(item(text + '!'))
    const error = { code: 'FRAME_TOO_LARGE' }
    expect(await reply(3)).toMatchObject({ type: 'error', streamId: 'chat', error })
    await vi.waitFor(() => expect(host.cancels).toEqual(['chat']))
    host.send(item('late'))
    host.page = { records: [message(0, text)], cursor: 0, hasMore: false }
    data({ type: 'client-request', method: 'session/page', rpcId: 'huge', payload: { args: { request: { address } } } })
    expect(await reply(4)).toMatchObject({ type: 'server-response', rpcId: 'huge', result: { ok: false, error } })
    host.send({ type: 'item', streamId: 'feed', value: { revision: 2 } })
    expect(await reply(5)).toMatchObject({ streamId: 'feed', value: { revision: 2 } })
    expect(account.connected).toBe(true)
    expect(relay.peers).toHaveLength(1)
  })

  it('refuses an indivisible snapshot instead of separating a message from its source events', async () => {
    const { host, reply } = await open()
    const records = [message(0, 'x'.repeat(limit)), message(1, 'middle'), message(2, 'latest', [0])]
    host.send({ type: 'item', streamId: 'chat', value: { type: 'snapshot', records, hasMore: false, cursor: 2 } })
    expect(await reply(2)).toMatchObject({ type: 'error', streamId: 'chat', error: { code: 'FRAME_TOO_LARGE' } })
    await vi.waitFor(() => expect(host.cancels).toEqual(['chat']))
  })
})
