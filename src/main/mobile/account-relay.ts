import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { hostname } from 'node:os'
import { join } from 'node:path'
import WebSocket from 'ws'
import { PENGBAO_PRODUCT } from '../enterprise/config'
import { MobileConversation, isObject, type HostTarget } from './mobile-conversation'

const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/iu
const MAX_FRAME = 1024 * 1024
const MAX_LINKS = 8

interface Credential {
  token: string
  expiresAt?: number
  /** Opaque account identity derived by main; changes only when the account does. */
  accountId?: string
}

interface RelayOptions {
  directory: string
  onChange: (connected: boolean) => void
  connect?: (url: URL) => WebSocket
  /** Seconds-scale acceptance window before a pending phone link is refused. */
  acceptTimeoutMs?: number
}

interface Link {
  abort: AbortController
  timer: NodeJS.Timeout
  chat?: MobileConversation
  incoming: number
  outgoing: number
}

async function deviceId(directory: string): Promise<string> {
  const file = join(directory, 'device-id')
  try {
    const id = await readFile(file, 'utf8')
    if (UUID.test(id)) return id
    throw new Error('Invalid device registration')
  } catch (error) {
    if (!isObject(error) || error.code !== 'ENOENT') throw error
    await mkdir(directory, { recursive: true, mode: 0o700 })
    const id = randomUUID()
    await writeFile(file, id, { flag: 'wx', mode: 0o600 })
    return id
  }
}

/** A readable label for the account's own device list; never a serial number or a local path. */
function deviceName(id: string): string {
  let computer = hostname().normalize('NFKC').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim()
  // Some networks hand out an address instead of a name; keep local network details out of the account's device list.
  if (/^[\d.]+$/u.test(computer) || computer.includes(':')) computer = ''
  const system = process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : 'Linux'
  const prefix = 'Pengbao AI · '
  const suffix = ' · ' + id.slice(0, 6)
  const label = (computer || system).slice(0, Math.max(0, 80 - prefix.length - suffix.length))
  return prefix + label + suffix
}

/** One outbound connection per verified account and live Host generation. */
export class AccountRelay {
  private credential?: Credential
  private target?: HostTarget
  private connection?: WebSocket
  private retry?: NodeJS.Timeout
  private heartbeat?: NodeJS.Timeout
  private expiry?: NodeJS.Timeout
  private delay = 1000
  private ready = false
  private links = new Map<string, Link>()
  private generation = 0

  constructor(private readonly options: RelayOptions) {}

  get connected(): boolean {
    return [...this.links.values()].some(link => link.chat !== undefined)
  }

  update(credential: Credential): void {
    const previous = this.credential
    const accountId = credential.accountId ?? previous?.accountId
    const accountChanged = previous?.accountId !== undefined && accountId !== undefined &&
      previous.accountId !== accountId
    this.credential = {
      token: credential.token,
      ...(credential.expiresAt === undefined ? {} : { expiresAt: credential.expiresAt }),
      ...(accountId === undefined ? {} : { accountId })
    }
    this.scheduleExpiry()
    if (!this.credential) return
    if (accountChanged) {
      // A different account now owns this relay: no phone link from the previous
      // account may survive, and the device must register with the new token.
      this.delay = 1000
      this.restart()
      return
    }
    if (this.ready) this.send({ type: 'auth', token: credential.token })
    else this.restart()
  }

  private scheduleExpiry(): void {
    clearTimeout(this.expiry)
    this.expiry = undefined
    const expiresAt = this.credential?.expiresAt
    if (expiresAt === undefined) return
    const expire = () => {
      const remaining = expiresAt * 1000 - Date.now()
      if (remaining <= 0) {
        this.credential = undefined
        this.reset()
      } else this.expiry = setTimeout(expire, Math.min(remaining, 2_147_483_647))
    }
    expire()
  }

  setHost(target?: HostTarget): void {
    this.target = target
    this.restart()
  }

  stop(): void {
    this.credential = undefined
    this.target = undefined
    clearTimeout(this.expiry)
    this.reset()
  }

  private reset(): void {
    this.generation++
    this.ready = false
    clearTimeout(this.retry)
    clearInterval(this.heartbeat)
    const socket = this.connection
    this.connection = undefined
    socket?.terminate()
    for (const id of this.links.keys()) this.remove(id)
  }

  private restart(): void {
    this.reset()
    if (!this.credential || !this.target) return
    const generation = this.generation
    void deviceId(this.options.directory).then(id => {
      if (generation !== this.generation) return
      this.open(id)
    }).catch(() => {
      if (generation !== this.generation) return
      console.warn('[mobile] device registration unavailable')
      this.reconnect()
    })
  }

  private reconnect(): void {
    this.reset()
    this.retry = setTimeout(() => this.restart(), this.delay)
    this.delay = Math.min(this.delay * 2, 60_000)
  }

  private open(id: string): void {
    const url = new URL('/api/v1/desktop/relay', PENGBAO_PRODUCT.serverUrl)
    url.protocol = 'wss:'
    const socket = this.options.connect?.(url) ?? new WebSocket(url, {
      handshakeTimeout: 10_000, maxPayload: MAX_FRAME, perMessageDeflate: false
    })
    this.connection = socket
    let lastPong = Date.now()
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { if (this.connection === socket) this.reconnect() })
    socket.on('open', () => {
      if (this.connection !== socket || !this.credential) return
      this.send({ type: 'hello', role: 'desktop', device_id: id,
        name: deviceName(id), token: this.credential.token })
      this.heartbeat = setInterval(() => {
        if (!this.ready || Date.now() - lastPong >= 45_000) this.reconnect()
        else this.send({ type: 'ping' })
      }, 15_000)
    })
    socket.on('message', (data, binary) => {
      if (socket !== this.connection) return
      try {
        const frame: unknown = binary ? null : JSON.parse(data.toString())
        if (!isObject(frame) || !this.credential ||
          (this.credential.expiresAt ?? Infinity) * 1000 <= Date.now()) return this.reconnect()
        if (frame.type === 'replaced') {
          // Another process registered this device id. Do not fight it: back off for a minute.
          this.delay = 60_000
          return this.reconnect()
        }
        if (!this.ready) {
          if (frame.type !== 'ready' || frame.device_id !== id) return this.reconnect()
          this.ready = true
          this.delay = 1000
        } else if (frame.type === 'pong') lastPong = Date.now()
        else if (frame.type !== 'authenticated') this.receive(frame)
      } catch {
        this.reconnect()
      }
    })
  }

  private send(frame: object): void {
    const text = JSON.stringify(frame)
    if (Buffer.byteLength(text) > MAX_FRAME) return this.reconnect()
    this.write(text)
  }

  private write(text: string): void {
    const socket = this.connection
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > MAX_FRAME * 2) return this.reconnect()
    socket.send(text, error => { if (error && this.connection === socket) this.reconnect() })
  }

  private remove(id: string, notify = false): void {
    const link = this.links.get(id)
    if (!link) return
    this.links.delete(id)
    clearTimeout(link.timer)
    link.abort.abort()
    link.chat?.close()
    if (notify) this.send({ type: link.chat ? 'disconnect' : 'reject', session_id: id })
    if (link.chat) this.options.onChange(this.connected)
  }

  private receive(frame: Record<string, unknown>): void {
    const id = frame.session_id
    // Session-scoped outcomes end only that link. A frame about an unknown or
    // malformed session never tears down the other phones on this socket.
    if (frame.type === 'disconnected' || frame.type === 'error') {
      if (typeof id === 'string' && UUID.test(id)) this.remove(id)
      return
    }
    if (typeof id !== 'string' || !UUID.test(id) || !this.target) return this.reconnect()
    if (!this.credential || (this.credential.expiresAt ?? Infinity) * 1000 <= Date.now()) return this.reconnect()
    const link = this.links.get(id)
    // The server checks that a live phone still exists while it relays heartbeats.
    if (frame.type === 'probe') return
    if (frame.type === 'connect' && !link) {
      if (this.links.size >= MAX_LINKS) return this.send({ type: 'reject', session_id: id })
      const pending: Link = {
        abort: new AbortController(), incoming: 0, outgoing: 0,
        timer: setTimeout(() => this.remove(id, true), this.options.acceptTimeoutMs ?? 60_000)
      }
      this.links.set(id, pending)
      // Same-account phones are allowed while this desktop is signed in and
      // running; the relay authenticates both tokens and only routes one account.
      this.send({ type: 'accept', session_id: id })
      return
    }
    if (!link) return
    if (frame.type === 'connected' && !link.chat) {
      clearTimeout(link.timer)
      link.chat = new MobileConversation(this.target, payload => {
        if (this.links.get(id) !== link) return 0
        // Measure exactly what the relay reads. Retrying a shorter page or a
        // scoped error must use the same sequence number as the rejected frame.
        const seq = link.outgoing + 1
        const text = JSON.stringify({ type: 'data', session_id: id, seq, payload })
        const excess = Buffer.byteLength(text) - MAX_FRAME
        if (excess > 0) return excess
        link.outgoing = seq
        this.write(text)
        return 0
      }, () => { if (this.links.get(id) === link) this.remove(id, true) })
      this.options.onChange(true)
      return
    }
    if (frame.type !== 'data' || !link.chat || frame.seq !== ++link.incoming || !isObject(frame.payload)) {
      return this.remove(id, true)
    }
    link.chat.receive(frame.payload)
  }
}
