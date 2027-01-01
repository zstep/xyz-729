import WebSocket from 'ws'
import { sanitizeBusinessTask, sanitizeNoticesValue, sanitizeWorkDetailValue, sanitizeWorkListValue } from './bot-workteam'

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
const botUnavailable = { code: 'gateway/invocation-unavailable', message: 'DS Bot is not reachable on this host' }
const botFeed = 'dsBot/feed'

// Desktop-side allowlist for same-account phones. Endpoints are drawn from the
// DS Bot team/remote set; computer-only families and unclassified endpoints stay
// refused. Keep this explicit and fail closed: the Host's own remote policy is a
// second line of defence, not a replacement.
const BOT_ENDPOINTS = new Set([
  'abandon-work', 'answer-question', 'approval-answer', 'avatar',
  'bot-task-read', 'cancel-work', 'chat', 'computer-app-answer', 'create-bot',
  'create-room', 'delete-bot', 'delete-room', 'dismiss-blocked',
  'dismiss-question', 'dismiss-view', 'duplicate-bot', 'file-download',
  'file-text', 'folder-list', 'folder-mkdir', 'folders', 'goal-control',
  'goal-draft', 'group-relay-replies', 'group-rows', 'group-search', 'hello',
  'image', 'markdown-image', 'memory-add', 'memory-ask', 'memory-edit',
  'memory-forget', 'memory-history', 'memory-layer', 'memory-pin',
  'memory-view', 'models', 'notices', 'pengbao-work-detail', 'pengbao-works',
  'presets', 'providers', 'push-register', 'push-unregister', 'resume',
  'resume-room-pause', 'resume-work',
  'room-chat', 'room-continue', 'room-progress', 'room-todo', 'run-stats',
  'schedule-create', 'schedule-delete', 'schedule-pause', 'schedule-run',
  'schedules', 'send', 'set-main', 'stage-file', 'stage-image',
  'stage-upload-abort', 'stage-upload-chunk', 'stage-upload-finish',
  'stage-upload-start', 'state', 'stop-chat', 'stop-member-work',
  'stop-room-work', 'task-cancel', 'task-note', 'team-workspace',
  'update-bot', 'update-room', 'usage', 'usage-summary', 'view-reply'
])

// Families whose whole purpose is the desktop computer. Kept here as a second
// guard even though the allowlist already fails closed.
const BOT_COMPUTER_ONLY_PREFIXES = [
  'phone-', 'cloud-auth-', 'session-', 'job-', 'api-', 'mcp-', 'workspace-',
  'terminal-', 'engine-', 'plugins-', 'speech-', 'telemetry-', 'computer-'
]
const BOT_COMPUTER_PREFIX_EXCEPTIONS = new Set(['computer-stop', 'computer-app-answer'])

export function isMobileBotEndpointAllowed(endpoint: string): boolean {
  return botEndpointAllowed(endpoint)
}

function botEndpointAllowed(endpoint: string): boolean {
  if (!BOT_ENDPOINTS.has(endpoint)) return false
  if (BOT_COMPUTER_PREFIX_EXCEPTIONS.has(endpoint)) return true
  return !BOT_COMPUTER_ONLY_PREFIXES.some(prefix => endpoint.startsWith(prefix))
}

function botRefusal(message = 'Operation unavailable on this link'): Message {
  return { ok: false, error: { code: 'bot/refused', message, details: {} } }
}

/** Same one-shot refusals the Host enforces for remote clients; repeated so a
 * phone can never reach a desktop-only grant even if the Host policy changes. */
function isSafeIdText(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim() !== '' && value === value.trim() &&
    value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value)
}

function botGuardRefusal(endpoint: string, payload: Message): string | undefined {
  if (endpoint === 'approval-answer') {
    if (payload.choice === 'always') return 'Always allow is available on the computer'
    if (!Object.keys(payload).every(key => key === 'id' || key === 'choice')) {
      return 'This approval request is not supported on this link'
    }
    if (!isSafeIdText(payload.id, 200)) return 'This approval request is not valid'
    if (payload.choice !== 'allow' && payload.choice !== 'reject') return 'Choose allow or reject'
    return undefined
  }
  if (endpoint === 'pengbao-works') {
    if (!Object.keys(payload).every(key => ['limit', 'activeOnly', 'roomId', 'botId'].includes(key))) {
      return 'This work query is not supported on this link'
    }
    if (payload.limit !== undefined && (typeof payload.limit !== 'number' || !Number.isInteger(payload.limit) ||
      payload.limit < 1 || payload.limit > 200)) return 'This work query is not valid'
    if (payload.activeOnly !== undefined && typeof payload.activeOnly !== 'boolean') return 'This work query is not valid'
    if (payload.roomId !== undefined && !isSafeIdText(payload.roomId, 160)) return 'This work query is not valid'
    if (payload.botId !== undefined && !isSafeIdText(payload.botId, 160)) return 'This work query is not valid'
    return undefined
  }
  if (endpoint === 'pengbao-work-detail') {
    const keys = Object.keys(payload)
    if (keys.length !== 1 || keys[0] !== 'id' || !isSafeIdText(payload.id, 160)) {
      return 'A work id is required'
    }
    return undefined
  }
  if (endpoint === 'computer-app-answer' && payload.answer === 'full') {
    return 'Full access is available on the computer'
  }
  if (endpoint === 'image' && payload.parent !== undefined && payload.parent !== null &&
    String(payload.parent).trim() !== '') {
    return 'Session logs are read on the computer'
  }
  return undefined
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

// DS Bot payloads legitimately carry fields such as `tokens` / `tokenUsage` and
// connector capability descriptors like `auth: { token: true }`; keep those and
// strip only credential values and host-local path fields.
const BOT_CREDENTIAL_KEYS = /^(?:authorization|cookie|token|apiKey|accessToken|refreshToken|credentials|headers|baseURL|password|privateKey|identityKey|identityFile)$/iu
const BOT_LOCAL_PATH_KEYS = /^(?:home|cwd|workingDirectory|workDir|workdir)$/u

function botValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(botValue)
  if (!isObject(value)) return value
  const entries: [string, unknown][] = []
  for (const [key, item] of Object.entries(value)) {
    if (BOT_LOCAL_PATH_KEYS.test(key)) continue
    if (BOT_CREDENTIAL_KEYS.test(key) && typeof item !== 'boolean') continue
    if (key === 'businessTask' || key === 'business_task') {
      const task = sanitizeBusinessTask(item, { endpointAllowed: botEndpointAllowed })
      if (task !== undefined) entries.push(['businessTask', task])
      continue
    }
    entries.push([key, botValue(item)])
  }
  return Object.fromEntries(entries)
}

function sanitizeBotResult(endpoint: string, value: Message): unknown {
  const clean = botValue(value)
  if (!isObject(clean)) return clean
  if (clean.ok !== true) return clean
  if (endpoint === 'pengbao-works') {
    const works = sanitizeWorkListValue(clean.value, { endpointAllowed: botEndpointAllowed })
    return { ...clean, value: works ?? { works: [], calls: [], waits: [] } }
  }
  if (endpoint === 'pengbao-work-detail') {
    const detail = sanitizeWorkDetailValue(clean.value, { endpointAllowed: botEndpointAllowed })
    return { ...clean, value: detail ?? {} }
  }
  if (endpoint === 'notices') {
    const notices = sanitizeNoticesValue(clean.value, { endpointAllowed: botEndpointAllowed })
    return { ...clean, value: notices ?? { boot: '', seq: 0, reset: false, notices: [] } }
  }
  return clean
}

/** Each same-account mobile socket owns one authenticated Host mux and bounded RPCs. */
export class MobileConversation {
  private readonly abort = new AbortController()
  private readonly streams = new Map<string, string>()
  private readonly pendingOpens = new Map<string, string>()
  private readonly active = new Set<string>()
  private readonly answeringApprovals = new Set<string>()
  private socket?: WebSocket
  private eventsId?: string
  private ready = false

  constructor(
    private readonly host: HostTarget,
    private readonly send: (frame: object) => void,
    private readonly disconnect: () => void
  ) {}

  close(): void {
    this.abort.abort()
    this.streams.clear()
    this.pendingOpens.clear()
    this.answeringApprovals.clear()
    this.eventsId = undefined
    this.ready = false
    const socket = this.socket
    this.socket = undefined
    socket?.terminate()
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
      if (this.streams.delete(id)) {
        if (this.eventsId === id) { this.eventsId = undefined; this.ready = false }
        if (this.pendingOpens.delete(id)) return
        if (this.socket?.readyState === WebSocket.OPEN) {
          this.socket.send(JSON.stringify({ type: 'cancel', streamId: id }))
        }
      }
      return
    }
    if (frame.type !== 'open' || this.streams.has(id) || this.streams.size >= 32) return this.disconnect()
    if (frame.endpoint === '$events') {
      if (this.eventsId !== undefined) return this.send({ type: 'error', streamId: id, error: denied })
      const args = isObject(frame.payload) && isObject(frame.payload.args) ? frame.payload.args : {}
      if (Object.keys(args).length !== 0) return this.send({ type: 'error', streamId: id, error: denied })
      this.streams.set(id, '$events')
      this.eventsId = id
      this.openOnMux(id, '$events', {})
      return
    }
    if (frame.endpoint === 'session/follow') {
      if (!this.ready) return this.send({ type: 'error', streamId: id, error: denied })
      this.streams.set(id, frame.endpoint)
      void this.follow(id, frame).catch(this.disconnect)
      return
    }
    if (frame.endpoint === botFeed) {
      const args = isObject(frame.payload) && Object.keys(frame.payload).length === 1 && isObject(frame.payload.args)
        ? frame.payload.args
        : undefined
      if (args === undefined || Object.keys(args).length !== 0) {
        return this.send({ type: 'error', streamId: id, error: denied })
      }
      this.streams.set(id, botFeed)
      this.openOnMux(id, botFeed, {})
      return
    }
    this.send({ type: 'error', streamId: id, error: denied })
  }

  private allowed(method: string, args: Message): boolean {
    if (method === 'dsBot/call') {
      if (!Object.keys(args).every(key => key === 'endpoint' || key === 'payload')) return false
      if (!identifier(args.endpoint)) return false
      return !Object.hasOwn(args, 'payload') || args.payload === undefined || isObject(args.payload)
    }
    if (method === 'session/list' || method === 'models/catalog') return true
    const request = args.request
    if (!isObject(request) || Object.keys(args).length !== 1) return false
    if (method === 'session/create') return Object.keys(request).length === 0
    if (method === 'session/page' || method === 'session/follow') {
      const address = request.address
      return isObject(address) && address.kind === 'session' && identifier(address.sessionId) &&
        Object.keys(address).length === 2 &&
        Object.keys(request).every(key => ['address', 'assistantStream', 'throughSeq', 'beforeSeq', 'maxMessages', 'turnWindow'].includes(key))
    }
    if (method === 'session/projections' || method === 'session/cancel') {
      return Object.keys(request).length === 1 && identifier(request.sessionId)
    }
    return method === 'session/prompt' && identifier(request.requestId) && identifier(request.sessionId) &&
      Object.keys(request).every(key => ['requestId', 'sessionId', 'mode', 'content', 'clientTimeZone'].includes(key)) &&
      Array.isArray(request.content) && request.content.length > 0 &&
      request.content.every(part => isObject(part) && Object.keys(part).length === 2 &&
        part.type === 'text' && typeof part.text === 'string')
  }

  private async call(frame: Message): Promise<Message> {
    const { method, rpcId, payload } = frame
    const args = isObject(payload) ? payload.args : undefined
    if (typeof method !== 'string' || !isObject(args) || !this.allowed(method, args)) return { ok: false, error: denied }
    const botCall = method === 'dsBot/call'
    let approvalKey: string | undefined
    if (botCall) {
      const endpoint = args.endpoint as string
      if (!botEndpointAllowed(endpoint)) return { ok: true, value: botRefusal() }
      const botPayload = isObject(args.payload) ? args.payload : {}
      const refusal = botGuardRefusal(endpoint, botPayload)
      if (refusal !== undefined) return { ok: true, value: botRefusal(refusal) }
      if (endpoint === 'approval-answer') {
        const id = String(botPayload.id ?? '')
        if (this.answeringApprovals.has(id)) {
          return { ok: true, value: { ok: false, error: { code: 'bot/stale', message: 'This approval is no longer open', details: {} } } }
        }
        this.answeringApprovals.add(id)
        approvalKey = id
      }
    }
    try {
      const input = method === 'session/list' ? { _request: {} } : method === 'models/catalog' ? {} : args
      const response = await fetch(new URL('/api/' + method, this.host.origin), {
        method: 'POST', redirect: 'error',
        headers: { 'content-type': 'application/json', cookie: this.host.cookie },
        body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args: input } }),
        signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(30_000)])
      })
      if (!response.ok) {
        await response.body?.cancel()
        // A Host without the ds-bot remote methods answers 404; report it in the
        // same shape the Remote carrier uses so the phone treats DS Bot as missing.
        if (botCall && response.status === 404) return { ok: false, error: botUnavailable }
        return { ok: false, error: failed }
      }
      const body: unknown = await response.json()
      if (!isObject(body) || body.type !== 'server-response' || body.rpcId !== rpcId || !isObject(body.result)) {
        return { ok: false, error: failed }
      }
      if (body.result.ok !== true) {
        if (botCall && isObject(body.result.error) && body.result.error.code === botUnavailable.code) {
          return { ok: false, error: botUnavailable }
        }
        return { ok: false, error: failed }
      }
      const value = body.result.value
      if (botCall) {
        if (!isObject(value) || typeof value.ok !== 'boolean') return { ok: false, error: failed }
        return { ok: true, value: sanitizeBotResult(args.endpoint as string, value) }
      }
      if (method === 'session/create') {
        if (!isObject(value) || !identifier(value.sessionId)) return { ok: false, error: failed }
      }
      if (method === 'session/list') {
        if (!isObject(value) || !Array.isArray(value.items)) return { ok: false, error: failed }
        // The desktop's own conversations are visible to phones on the same
        // account, except subagent internals. Host enforces account ownership.
        const items = value.items.filter(row => isObject(row) && identifier(row.sessionId) && row.origin !== 'subagent')
        return { ok: true, value: publicValue({ ...value, items }) }
      }
      return { ok: true, value: publicValue(value) }
    } finally {
      if (approvalKey !== undefined) this.answeringApprovals.delete(approvalKey)
    }
  }

  private openOnMux(id: string, endpoint: string, args: Message): void {
    if (!this.socket) {
      const url = new URL('/api/remote.mux', this.host.origin)
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
      const socket = new WebSocket(url, { headers: { cookie: this.host.cookie }, handshakeTimeout: 10_000 })
      this.socket = socket
      socket.on('error', () => socket.terminate())
      socket.on('close', () => { if (!this.abort.signal.aborted) this.disconnect() })
      socket.on('open', () => {
        if (this.socket !== socket) return
        for (const [streamId, text] of this.pendingOpens) {
          if (socket.readyState !== WebSocket.OPEN) break
          socket.send(text)
          this.pendingOpens.delete(streamId)
        }
      })
      socket.on('message', data => { this.receiveMux(data) })
    }
    if (!this.streams.has(id)) return
    const text = JSON.stringify({ type: 'open', streamId: id, endpoint, payload: { args } })
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(text)
    else this.pendingOpens.set(id, text)
  }

  private receiveMux(data: WebSocket.RawData): void {
    try {
      const frame: unknown = JSON.parse(data.toString())
      if (!isObject(frame) || !identifier(frame.streamId) || !this.streams.has(frame.streamId)) return
      if (frame.streamId === this.eventsId) {
        if (frame.type !== 'item') return this.disconnect()
        const value = frame.value
        if (isObject(value) && value.type === 'ready') {
          this.ready = true
          this.send({ type: 'item', streamId: frame.streamId, value: { type: 'ready', clientId: value.clientId, host: {} } })
        }
        return
      }
      const endpoint = this.streams.get(frame.streamId)
      if (frame.type === 'error' || frame.type === 'end') this.streams.delete(frame.streamId)
      if (frame.type === 'error') this.send({ type: 'error', streamId: frame.streamId, error: failed })
      else {
        this.send({
          type: frame.type, streamId: frame.streamId,
          value: endpoint === botFeed ? botValue(frame.value) : publicValue(frame.value)
        })
      }
    } catch {
      this.disconnect()
    }
  }

  private async follow(id: string, frame: Message): Promise<void> {
    const args = isObject(frame.payload) ? frame.payload.args : undefined
    const allowed = isObject(args) && this.allowed('session/follow', args)
    if (!this.streams.has(id)) return
    if (!allowed) {
      this.streams.delete(id)
      this.send({ type: 'error', streamId: id, error: denied })
      return
    }
    this.openOnMux(id, 'session/follow', args)
  }
}
