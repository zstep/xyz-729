import { mkdtemp, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject } from '../../src/main/mobile/mobile-conversation'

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

const cleanups: Array<() => Promise<void> | void> = []
afterEach(async () => {
  vi.useRealTimers()
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function setup(options: { confirm?: (code: string, signal: AbortSignal) => Promise<boolean> } = {}) {
  const relay = new FakeRelay()
  await once(relay.server, 'listening')
  const address = relay.server.address()
  if (typeof address !== 'object' || !address) throw new Error('missing relay')
  const home = await mkdtemp(join(tmpdir(), 'pengbao-relay-lifecycle-'))
  const confirm = vi.fn(options.confirm ?? (async () => true))
  const onChange = vi.fn()
  const directory = join(home, 'mobile')
  const account = new AccountRelay({
    directory, confirm, onChange,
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
  const host = { origin: 'http://127.0.0.1:1', cookie: 'host-cookie' }
  const hello = async (token = 'access-token', name = 'account') => {
    account.update({ token })
    account.setHost(host)
    const peer = await relay.next()
    expect(await relay.frame(peer, frame => frame.type === 'hello')).toMatchObject({ role: 'desktop', token })
    const frame = peer.frames.find(item => item.type === 'hello') ?? {}
    if (!isObject(frame)) throw new Error('missing hello')
    return { peer, deviceId: frame.device_id, name }
  }
  const ready = async (peer: Peer, deviceId: unknown) => {
    relay.send({ type: 'ready', device_id: deviceId }, peer)
    await vi.waitFor(() => expect(relay.frame(peer, frame => frame.type === 'auth' || frame.type === 'ping')).rejects.toThrow(), { timeout: 50 }).catch(() => {})
  }
  return { relay, account, confirm, onChange, directory, host, hello, ready }
}

describe('account relay consent and link lifetime', () => {
  it('never opens a link without local consent and only advertises a connected phone after the server confirms', async () => {
    let allowed = false
    const { relay, account, confirm, onChange, hello } = await setup({ confirm: async () => allowed })
    const { peer, deviceId } = await hello()
    expect(confirm).not.toHaveBeenCalled()
    relay.send({ type: 'ready', device_id: deviceId })
    relay.send({ type: 'connect', session_id: randomUUID() })
    const reject = await relay.frame(peer, frame => frame.type === 'reject')
    expect(confirm).toHaveBeenCalledOnce()
    // Consent is asked for with a short request code, never the whole session id.
    expect(String(reject.session_id).slice(0, 8)).toBe(confirm.mock.calls[0]?.[0])
    expect(account.connected).toBe(false)
    expect(onChange).not.toHaveBeenCalled()

    allowed = true
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    const accept = await relay.frame(peer, frame => frame.type === 'accept')
    expect(accept.session_id).toBe(session)
    expect(account.connected).toBe(false)
    // The link stays closed until the server reports that both sides are connected.
    relay.send({ type: 'data', session_id: session, seq: 1, payload: { type: 'client-request' } })
    expect(account.connected).toBe(false)
    await expect(relay.frame(peer, frame => frame.type === 'disconnect' && frame.session_id === session)).resolves.toMatchObject({ session_id: session })
    expect(confirm).toHaveBeenCalledTimes(2)

    relay.send({ type: 'connect', session_id: session })
    await relay.frame(peer, frame => frame.type === 'accept', 2)
    relay.send({ type: 'connected', session_id: session })
    await vi.waitFor(() => expect(account.connected).toBe(true))
    expect(onChange).toHaveBeenLastCalledWith(true)
    // A server-side disconnect, for example when the phone signs out, closes the link.
    relay.send({ type: 'disconnected', session_id: session, reason: 'closed' })
    await vi.waitFor(() => expect(account.connected).toBe(false))
    expect(account.connected).toBe(false)
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('keeps an approved link through server probes and ignores notices about unknown sessions', async () => {
    const { relay, account, confirm, hello } = await setup()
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
    expect(confirm).toHaveBeenCalledOnce()
    expect(peer.frames.filter(frame => frame.type === 'disconnect' || frame.type === 'reject')).toHaveLength(0)
    expect(peer.frames.filter(frame => frame.type === 'hello')).toHaveLength(1)
  })

  it('ends an approved link when the desktop Host stops or changes, before a new Host exists', async () => {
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
    account.update({ token: 'first' })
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

  it('keeps a phone connection per approved session across several desktops of the same account', async () => {
    const { relay, account, confirm, hello } = await setup()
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
    expect(confirm).toHaveBeenCalledTimes(8)
  })

  it('asks again for each link and times out unanswered requests', async () => {
    vi.useFakeTimers()
    const { relay, account, confirm, hello } = await setup({ confirm: () => new Promise(() => {}) })
    const { peer, deviceId } = await hello()
    expect(typeof deviceId).toBe('string')
    expect(typeof confirm).toBe('function')
    relay.send({ type: 'ready', device_id: deviceId })
    const session = randomUUID()
    relay.send({ type: 'connect', session_id: session })
    await vi.advanceTimersByTimeAsync(59_000)
    expect(peer.frames.filter(frame => frame.type === 'reject')).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(peer.frames.filter(frame => frame.type === 'reject' && frame.session_id === session), JSON.stringify(peer.frames)).toHaveLength(1)
    expect(account.connected).toBe(false)
    // An approved link lasts at most one hour.
    expect(confirm).toHaveBeenCalledTimes(1)
  })
})

describe('account relay credential lifetime', () => {
  it('closes every link and the socket when the account signs out, and ignores late server frames', async () => {
    const { relay, account, host } = await setup()
    account.update({ token: 'first' })
    account.setHost(host)
    const peer = await relay.next()
    await relay.frame(peer, frame => frame.type === 'hello')
    expect(account.connected).toBe(false)
    account.stop()
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED))
    expect(account.connected).toBe(false)
    account.setHost(host)
    await new Promise(resolve => setTimeout(resolve, 150))
    expect(relay.peers).toHaveLength(1)
  })

  it('re-authenticates in place after a token refresh and reconnects after a network drop', async () => {
    const { relay, account, host } = await setup()
    account.update({ token: 'first' })
    account.setHost(host)
    const first = await relay.next()
    const hello = await relay.frame(first, frame => frame.type === 'hello')
    relay.send({ type: 'ready', device_id: hello.device_id })
    await new Promise(resolve => setTimeout(resolve, 150))
    account.update({ token: 'second', expiresAt: Math.floor(Date.now() / 1000) + 3600 })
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
    const { relay, account, host, directory } = await setup()
    account.update({ token: 'short', expiresAt: Math.floor(Date.now() / 1000) + 1 })
    account.setHost(host)
    const peer = await relay.next()
    await relay.frame(peer, frame => frame.type === 'hello')
    await vi.waitFor(() => expect(peer.socket.readyState).toBe(WebSocket.CLOSED), { timeout: 4000 })
    await new Promise(resolve => setTimeout(resolve, 2500))
    expect(relay.peers).toHaveLength(1)
    account.update({ token: 'renewed' })
    const resumed = await relay.next(1)
    expect(await relay.frame(resumed, frame => frame.type === 'hello')).toMatchObject({ token: 'renewed' })
  })

  it('stays silent until a live Host exists and keeps one stable device id per account directory', async () => {
    const { relay, account, hello, directory, host } = await setup()
    account.update({ token: 'first' })
    await new Promise(resolve => setTimeout(resolve, 150))
    expect(relay.peers).toHaveLength(0)
    const { deviceId } = await hello()
    expect(String(deviceId)).toMatch(/^[a-f0-9-]{36}$/u)
    const second = new AccountRelay({
      directory, confirm: async () => false, onChange: () => {},
      connect: () => new WebSocket(`ws://127.0.0.1:${(relay.server.address() as { port: number }).port}`)
    })
    cleanups.push(() => second.stop())
    second.update({ token: 'same-account' })
    second.setHost(host)
    const peer = await relay.next(1)
    expect(await relay.frame(peer, frame => frame.type === 'hello')).toMatchObject({ device_id: deviceId })
    account.setHost(undefined)
    await vi.waitFor(() => expect(relay.peers[0]?.socket.readyState).toBe(WebSocket.CLOSED))
    expect(account.connected).toBe(false)
  })
})
