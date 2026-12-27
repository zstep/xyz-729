import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import WebSocket from 'ws'

type Message = Record<string, unknown>
export interface HostTarget { origin: string, cookie: string }

export function isObject(value: unknown): value is Message {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,160}$/u.test(value)
}

const denied = { code: 'METHOD_NOT_ALLOWED', message: 'Operation unavailable on this link' }
const failed = { code: 'HOST_ERROR', message: 'Desktop request failed' }

function marker(id: string): string {
  return 'chat-' + createHash('sha256').update(id).digest('hex')
}

// Never expose the local home, working directory, or credential fields in a snapshot.
function publicValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(publicValue)
  if (!isObject(value)) return value
  // Keep log sequence continuity but never export system prompts, tool results,
  // workspace context or the skill inventory injected alongside a user turn.
  if (typeof value.type === 'string' && typeof value.seq === 'number' && 'data' in value) {
    const source = isObject(value.data) ? value.data.source : undefined
    if (!(value.type === 'user/message' && isObject(source) && source.kind === 'user') &&
      !['assistant/message', 'turn/start', 'turn/end', 'step/start', 'step/end', 'session/title'].includes(value.type)) {
      return { type: 'mobile/omitted', seq: value.seq, time: value.time, data: {} }
    }
  }
  if (typeof value.asOfSeq === 'number' && isObject(value.values)) {
    const { title, modelSelection, sessionStats, turnOutline, tokenUsage } = value.values
    return { asOfSeq: value.asOfSeq, values: publicValue({ title, modelSelection, sessionStats, turnOutline, tokenUsage }) }
  }
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/^(?:workingDirectory|cwd|home|authorization|cookie|token|apiKey|accessToken|refreshToken|credentials|headers|baseURL)$/iu.test(key))
    .map(([key, item]) => [key, publicValue(item)]))
}

/** Each approved mobile socket owns one authenticated Host mux and bounded RPCs. */
export class MobileConversation {
  private readonly abort = new AbortController()
  private readonly streams = new Map<string, string>()
  private readonly active = new Set<string>()
  private socket?: WebSocket
  private ready = false

  constructor(
    private readonly host: HostTarget,
    private readonly directory: string,
    private readonly send: (frame: object) => void,
    private readonly disconnect: () => void
  ) {}

  close(): void {
    this.abort.abort()
    this.streams.clear()
    this.socket?.terminate()
  }

  receive(frame: Message): void {
    if (this.abort.signal.aborted) return
    if (frame.type === 'client-request') {
      const rpcId = frame.rpcId
      if (!identifier(rpcId) || this.active.has(rpcId) || this.active.size >= 16) return this.disconnect()
      this.active.add(rpcId)
      void this.call(frame).catch(() => ({ ok: false, error: failed })).then(result => {
        this.active.delete(rpcId)
        if (!this.abort.signal.aborted) this.send({ type: 'server-response', rpcId, result })
      })
      return
    }
    const id = frame.streamId
    if (!identifier(id)) return this.disconnect()
    if (frame.type === 'cancel') {
      if (this.streams.delete(id) && this.socket?.readyState === WebSocket.OPEN) {
        this.socket.send(JSON.stringify({ type: 'cancel', streamId: id }))
      }
      return
    }
    if (frame.type !== 'open' || this.streams.has(id) || this.streams.size >= 32) return this.disconnect()
    if (frame.endpoint === '$events' && !this.socket) {
      this.streams.set(id, '$events')
      this.openEvents(id)
      return
    }
    if (this.ready && frame.endpoint === 'session/follow') {
      this.streams.set(id, frame.endpoint)
      void this.follow(id, frame).catch(this.disconnect)
    } else this.send({ type: 'error', streamId: id, error: denied })
  }

  private async owns(id: unknown): Promise<boolean> {
    if (!identifier(id)) return false
    try { return (await readFile(join(this.directory, marker(id)), 'utf8')) === id }
    catch { return false } // Unknown or unreadable provenance always fails closed.
  }

  private async allowed(method: string, args: Message): Promise<boolean> {
    if (method === 'session/list' || method === 'models/catalog') return true
    const request = args.request
    if (!isObject(request) || Object.keys(args).length !== 1) return false
    if (method === 'session/create') return Object.keys(request).length === 0
    if (method === 'session/page' || method === 'session/follow') {
      const address = request.address
      return isObject(address) && address.kind === 'session' && Object.keys(address).length === 2 &&
        Object.keys(request).every(key => ['address', 'assistantStream', 'throughSeq', 'beforeSeq', 'maxMessages', 'turnWindow'].includes(key)) &&
        await this.owns(address.sessionId)
    }
    if (method === 'session/projections' || method === 'session/cancel') {
      return Object.keys(request).length === 1 && await this.owns(request.sessionId)
    }
    return method === 'session/prompt' && identifier(request.requestId) &&
      Object.keys(request).every(key => ['requestId', 'sessionId', 'mode', 'content', 'clientTimeZone'].includes(key)) &&
      Array.isArray(request.content) && request.content.length > 0 &&
      request.content.every(part => isObject(part) && Object.keys(part).length === 2 &&
        part.type === 'text' && typeof part.text === 'string') && await this.owns(request.sessionId)
  }

  private async call(frame: Message): Promise<Message> {
    const { method, rpcId, payload } = frame
    const args = isObject(payload) ? payload.args : undefined
    if (typeof method !== 'string' || !isObject(args) || !await this.allowed(method, args)) return { ok: false, error: denied }
    const input = method === 'session/list' ? { _request: {} } : method === 'models/catalog' ? {} : args
    const response = await fetch(new URL('/api/' + method, this.host.origin), {
      method: 'POST', redirect: 'error',
      headers: { 'content-type': 'application/json', cookie: this.host.cookie },
      body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args: input } }),
      signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(30_000)])
    })
    if (!response.ok) {
      await response.body?.cancel()
      return { ok: false, error: failed }
    }
    const body: unknown = await response.json()
    if (!isObject(body) || body.type !== 'server-response' || body.rpcId !== rpcId ||
      !isObject(body.result) || body.result.ok !== true) return { ok: false, error: failed }
    const value = body.result.value
    if (method === 'session/create') {
      if (!isObject(value) || !identifier(value.sessionId)) return { ok: false, error: failed }
      // Only Host-assigned ids are eligible. Never adopt a client-supplied session.
      await writeFile(join(this.directory, marker(value.sessionId)), value.sessionId, { flag: 'wx', mode: 0o600 })
    }
    if (method === 'session/list') {
      if (!isObject(value) || !Array.isArray(value.items)) return { ok: false, error: failed }
      const names = new Set(await readdir(this.directory))
      const items = value.items.filter(row => isObject(row) && identifier(row.sessionId) && names.has(marker(row.sessionId)))
      return { ok: true, value: { items: publicValue(items) } }
    }
    return { ok: true, value: publicValue(value) }
  }

  private openEvents(id: string): void {
    const url = new URL('/api/remote.mux', this.host.origin)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const socket = new WebSocket(url, { headers: { cookie: this.host.cookie }, handshakeTimeout: 10_000 })
    this.socket = socket
    socket.on('error', () => socket.terminate())
    socket.on('close', () => { if (!this.abort.signal.aborted) this.disconnect() })
    socket.on('open', () => socket.send(JSON.stringify({
      type: 'open', streamId: id, endpoint: '$events', payload: { args: {} }
    })))
    socket.on('message', data => {
      try {
        const frame: unknown = JSON.parse(data.toString())
        if (!isObject(frame) || !identifier(frame.streamId) || !this.streams.has(frame.streamId)) return
        if (frame.streamId === id) {
          if (frame.type !== 'item') return this.disconnect()
          const value = frame.value
          if (isObject(value) && value.type === 'ready') {
            this.ready = true
            this.send({ type: 'item', streamId: id, value: { type: 'ready', clientId: value.clientId, host: {} } })
          }
          return
        }
        if (frame.type === 'error' || frame.type === 'end') this.streams.delete(frame.streamId)
        if (frame.type === 'error') this.send({ type: 'error', streamId: frame.streamId, error: failed })
        else this.send({ type: frame.type, streamId: frame.streamId, value: publicValue(frame.value) })
      } catch {
        this.disconnect()
      }
    })
  }

  private async follow(id: string, frame: Message): Promise<void> {
    const args = isObject(frame.payload) ? frame.payload.args : undefined
    const allowed = isObject(args) && await this.allowed('session/follow', args)
    if (!this.streams.has(id)) return
    if (!allowed) {
      this.streams.delete(id)
      this.send({ type: 'error', streamId: id, error: denied })
      return
    }
    this.socket?.send(JSON.stringify({ type: 'open', streamId: id, endpoint: 'session/follow', payload: { args } }))
  }
}
