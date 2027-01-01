import { randomUUID } from 'node:crypto'
import path from 'node:path'
import WebSocket from 'ws'
import { sanitizeBusinessTask, sanitizeNoticesValue, sanitizeWorkDetailValue, sanitizeWorkListValue } from './bot-workteam'
import {
  MAX_MOBILE_ATTACHMENT_BYTES,
  MAX_MOBILE_FILE_BYTES,
  MAX_MOBILE_WINDOW_BYTES,
  decodeMobileBytes,
  isAbsoluteMobilePath,
  mobilePathDenied,
  mobileTooLargeError,
  parseAttachmentRequest,
  parseWorkspaceFileRequest,
  pathWithinRoot,
  readHostRpcResponse,
  reportedPathAllowed,
  validateMobileFilePath
} from './mobile-file-access'

type Message = Record<string, unknown>
export interface HostTarget {
  origin: string
  cookie: string
  /**
   * DSH_HOME advertised to the phone as `host.home`, so the phone derives
   * `<DSH_HOME>/attachments/v1/files/...` paths for remote file cards.
   */
  home?: string
}

export function isObject(value: unknown): value is Message {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function identifier(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,160}$/u.test(value)
}

function eventIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
}

function modelField(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 &&
    value.trim() === value && !/[\u0000-\u001f\u007f-\u009f]/u.test(value)
}

const MODEL_REQUEST_KEYS = new Set(['sessionId', 'provider', 'model', 'reasoningEffort'])
const APPROVAL_OUTCOME_VALUES = new Set(['allowed-once', 'rejected'])
const DISPLAY_LOCALE_KEY = /^[A-Za-z][A-Za-z0-9_-]{0,31}$/u

function approvalOutcome(value: unknown): value is { kind: 'result', value: string } {
  if (!isObject(value) || Object.keys(value).length !== 2 ||
    !Object.hasOwn(value, 'kind') || !Object.hasOwn(value, 'value')) return false
  return value.kind === 'result' && typeof value.value === 'string' && APPROVAL_OUTCOME_VALUES.has(value.value)
}

function approvalDisplayReason(value: unknown): Record<string, string> | undefined {
  if (!isObject(value)) return undefined
  const entries: [string, string][] = []
  for (const [key, item] of Object.entries(value)) {
    if (!DISPLAY_LOCALE_KEY.test(key) || typeof item !== 'string') continue
    entries.push([key, item])
  }
  return entries.length === 0 ? undefined : Object.fromEntries(entries)
}

// Keep only the presentation fields of an approval request. Tool arguments,
// local paths, live Agent handles and credentials never cross this relay.
function approvalRequest(value: unknown): Message | undefined {
  if (!isObject(value) || typeof value.toolName !== 'string' || value.toolName.length === 0) return undefined
  const request: Message = { toolName: value.toolName }
  if (typeof value.callId === 'string' && value.callId.length > 0) request.callId = value.callId
  if (typeof value.reason === 'string' && value.reason.length > 0) request.reason = value.reason
  const displayReason = approvalDisplayReason(value.displayReason)
  if (displayReason !== undefined) request.displayReason = displayReason
  return request
}

const denied = { code: 'METHOD_NOT_ALLOWED', message: 'Operation unavailable on this link' }
const tooLarge = { code: 'FRAME_TOO_LARGE', message: 'Desktop response exceeds the mobile frame limit' }
const failed = { code: 'HOST_ERROR', message: 'Desktop request failed' }
const botUnavailable = { code: 'gateway/invocation-unavailable', message: 'DS Bot is not reachable on this host' }
const botFeed = 'dsBot/feed'

function absolutePath(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= 4096 &&
    !/[\u0000-\u001f\u007f-\u009f]/u.test(value) && path.isAbsolute(value) ? value : undefined
}

function projectionRoot(value: unknown): string | undefined {
  if (!isObject(value) || !isObject(value.values)) return undefined
  const direct = absolutePath(value.values.workingDirectory)
  if (direct !== undefined) return direct
  const host = value.values.workingDirectoryHost
  return isObject(host) ? absolutePath(host.cwd) : undefined
}

function attachmentDigestAt(root: string, target: string): string | undefined {
  const relative = path.relative(path.resolve(root), path.resolve(target))
  if (relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return undefined
  const segments = relative.split(path.sep).filter(Boolean)
  if (segments.length !== 3) return undefined
  const [prefix, digest, name] = segments
  if (prefix === undefined || digest === undefined || name === undefined || digest.length < 2) return undefined
  return digest.startsWith(prefix) ? digest : undefined
}

function hostFailure(result: Message): Message {
  const error = isObject(result.error) ? result.error : undefined
  if (error === undefined || typeof error.code !== 'string' || error.code.length === 0 || error.code.length > 100) {
    return { ok: false, error: failed }
  }
  return {
    ok: false,
    error: {
      code: error.code,
      ...(typeof error.message === 'string' ? { message: error.message.slice(0, 2000) } : {}),
      ...(isObject(error.details) ? { details: error.details } : {})
    }
  }
}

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

// Host history pages are contiguous and end at the requested cut. Keep the
// newest complete message groups, including source events, so the phone can
// request the omitted prefix with beforeSeq and the same cursor.
function smallerPage(page: unknown, excess: number): Message | undefined {
  if (!isObject(page) || !Array.isArray(page.records) || typeof page.hasMore !== 'boolean' ||
    !Number.isSafeInteger(page.cursor)) return
  const records: unknown[] = page.records
  const first = records[0]
  if (!isObject(first) || !isObject(first.event) || typeof first.event.seq !== 'number') return
  const base = first.event.seq
  if (!Number.isSafeInteger(base) || base < 0) return
  // Changing hasMore from false to true also saves one byte.
  let saved = page.hasMore ? 0 : 1
  let minStart = 0
  while (minStart < records.length && (saved < excess || minStart === 0)) {
    saved += Buffer.byteLength(JSON.stringify(records[minStart])) + 1 // record and separating comma
    minStart++
  }
  // Walk backwards like Host pagination. A later message may reference a
  // source before another otherwise valid boundary.
  let cut: number | undefined
  for (let index = records.length - 1; index >= minStart; index--) {
    const record = records[index]
    if (!isObject(record) || record.type !== 'event' || !isObject(record.event)) return
    const event = record.event
    if (event.seq !== base + index) return
    if (event.surfaceOp !== 'append' || (event.type !== 'user/message' && event.type !== 'assistant/message')) continue
    let start = index
    if (Array.isArray(event.sourceEventSeqs)) {
      for (const seq of event.sourceEventSeqs) {
        if (!Number.isSafeInteger(seq)) return
        start = Math.min(start, seq - base)
      }
    }
    if (start < minStart) break
    cut = Math.min(cut ?? index, start)
  }
  if (cut !== undefined) return { ...page, records: records.slice(cut), hasMore: true }
}

/** Each same-account mobile socket owns one authenticated Host mux and bounded RPCs. */
export class MobileConversation {
  private readonly abort = new AbortController()
  private readonly streams = new Map<string, string>()
  private readonly pendingOpens = new Map<string, string>()
  private readonly active = new Set<string>()
  private socket?: WebSocket
  private eventsId?: string
  private ready = false
  private eventClientId?: string
  /** Approval ids ever forwarded on this link, so late Host cancels still clear the phone card. */
  private readonly forwardedApprovals = new Set<string>()
  /** Forwarded approvals awaiting a decision from this link. */
  private readonly pendingApprovals = new Set<string>()
  /** Approvals whose decision is currently on the wire; duplicate taps are refused. */
  private readonly answeringApprovals = new Set<string>()
  /** Top-level sessions the phone can see (session list / create / lifecycle emits). */
  private readonly visibleSessions = new Set<string>()
  /** Subagent sessions: never forwarded approvals and never valid model-switch targets. */
  private readonly subagentSessions = new Set<string>()
  /** Whether the link has observed any session directory; before that Host remains the guard. */
  private sessionDirectoryKnown = false
  /** Workspace root (Session cwd) learned from list items, follow snapshots and projections. */
  private readonly sessionRoots = new Map<string, string>()
  /** Session addressed by each open `session/follow` stream. */
  private readonly followSessions = new Map<string, string>()
  /** Attachment ids observed in each Session's delivered history. */
  private readonly observedAttachments = new Map<string, Set<string>>()
  /** Once history was delivered, attachments must belong to the addressed Session. */
  private sessionHistoryObserved = false

  constructor(
    private readonly host: HostTarget,
    // Returns the excess UTF-8 bytes if the envelope did not fit, zero otherwise.
    private readonly trySend: (frame: object) => number,
    private readonly disconnect: () => void
  ) {}

  private send(frame: Message, history = false): void {
    const excess = this.trySend(frame)
    if (!excess) return
    const result = isObject(frame.result) ? frame.result : undefined
    if (history) {
      const page = smallerPage(result ? result.value : frame.value, excess)
      if (page && !this.trySend(result
        ? { ...frame, result: { ...result, value: page } }
        : { ...frame, value: page })) return
    }
    if (frame.type === 'server-response') {
      this.trySend({ type: 'server-response', rpcId: frame.rpcId, result: { ok: false, error: tooLarge } })
    } else {
      // Release only this Host subscription. Late items are ignored after cancel.
      this.receive({ type: 'cancel', streamId: frame.streamId })
      this.trySend({ type: 'error', streamId: frame.streamId, error: tooLarge })
    }
  }

  close(): void {
    this.abort.abort()
    this.streams.clear()
    this.pendingOpens.clear()
    this.eventsId = undefined
    this.ready = false
    this.eventClientId = undefined
    this.forwardedApprovals.clear()
    this.pendingApprovals.clear()
    this.answeringApprovals.clear()
    this.visibleSessions.clear()
    this.subagentSessions.clear()
    this.sessionDirectoryKnown = false
    this.sessionRoots.clear()
    this.followSessions.clear()
    this.observedAttachments.clear()
    this.sessionHistoryObserved = false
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
        if (!this.abort.signal.aborted) this.send({ type: 'server-response', rpcId, result }, frame.method === 'session/page')
      })
      return
    }
    const id = frame.streamId
    if (!identifier(id)) return this.disconnect()
    if (frame.type === 'cancel') {
      if (this.streams.delete(id)) {
        this.followSessions.delete(id)
        if (this.eventsId === id) {
          this.eventsId = undefined
          this.ready = false
          this.eventClientId = undefined
          this.pendingApprovals.clear()
          this.answeringApprovals.clear()
        }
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
    if (method === '$events/result') return this.approvalResultAllowed(args)
    if (method === 'session/selectModel') return this.selectModelAllowed(args)
    if (method === 'session/attachment') return parseAttachmentRequest(args) !== undefined
    if (method === 'workspaceFiles/stat' || method === 'workspaceFiles/readBytes') {
      return parseWorkspaceFileRequest(method, args) !== undefined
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

  private approvalResultAllowed(args: Message): boolean {
    if (Object.keys(args).length !== 3 || !Object.hasOwn(args, 'clientId') ||
      !Object.hasOwn(args, 'eventId') || !Object.hasOwn(args, 'outcome')) return false
    if (typeof args.clientId !== 'string' || this.eventClientId === undefined || args.clientId !== this.eventClientId) return false
    if (!eventIdentifier(args.eventId) || !this.pendingApprovals.has(args.eventId) ||
      this.answeringApprovals.has(args.eventId)) return false
    return approvalOutcome(args.outcome)
  }

  private selectModelAllowed(args: Message): boolean {
    if (Object.keys(args).length !== 1 || !Object.hasOwn(args, 'request') || !isObject(args.request)) return false
    const request = args.request
    if (!Object.keys(request).every(key => MODEL_REQUEST_KEYS.has(key))) return false
    if (!identifier(request.sessionId) || this.subagentSessions.has(request.sessionId)) return false
    if (this.sessionDirectoryKnown && !this.visibleSessions.has(request.sessionId)) return false
    if (!modelField(request.provider) || !modelField(request.model)) return false
    return !Object.hasOwn(request, 'reasoningEffort') || modelField(request.reasoningEffort)
  }

  private trackSession(value: unknown): void {
    if (!isObject(value) || !identifier(value.sessionId)) return
    const subagent = value.origin === 'subagent' ||
      (typeof value.delegationDepth === 'number' && value.delegationDepth > 0)
    if (subagent) {
      this.subagentSessions.add(value.sessionId)
      this.visibleSessions.delete(value.sessionId)
      this.sessionRoots.delete(value.sessionId)
      this.observedAttachments.delete(value.sessionId)
      return
    }
    this.subagentSessions.delete(value.sessionId)
    this.visibleSessions.add(value.sessionId)
    const root = absolutePath(value.cwd) ?? projectionRoot(value.projections)
    if (root !== undefined) this.sessionRoots.set(value.sessionId, root)
  }

  private removeSession(value: unknown): void {
    if (!identifier(value)) return
    this.visibleSessions.delete(value)
    this.subagentSessions.delete(value)
    this.sessionRoots.delete(value)
    this.observedAttachments.delete(value)
  }

  private observeAttachments(sessionId: string, value: unknown): void {
    const stack: Array<{ value: unknown, depth: number }> = [{ value, depth: 0 }]
    const found: string[] = []
    let visited = 0
    while (stack.length > 0 && visited < 50_000) {
      const entry = stack.pop()
      if (entry === undefined) break
      visited++
      if (Array.isArray(entry.value)) {
        if (entry.depth >= 12) continue
        for (const item of entry.value) {
          if (typeof item === 'object' && item !== null) stack.push({ value: item, depth: entry.depth + 1 })
        }
        continue
      }
      if (!isObject(entry.value)) continue
      const attachmentId = entry.value.attachmentId
      if (typeof attachmentId === 'string' && /^[A-Za-z0-9:_.-]{1,200}$/u.test(attachmentId)) found.push(attachmentId)
      if (entry.depth >= 12) continue
      for (const item of Object.values(entry.value)) {
        if (typeof item === 'object' && item !== null) stack.push({ value: item, depth: entry.depth + 1 })
      }
    }
    if (found.length === 0) return
    let known = this.observedAttachments.get(sessionId)
    if (known === undefined) {
      known = new Set<string>()
      this.observedAttachments.set(sessionId, known)
    }
    for (const id of found) {
      if (known.size >= 10_000) break
      known.add(id)
    }
  }

  private sessionSawAttachment(sessionId: string, attachmentId: string): boolean {
    const known = this.observedAttachments.get(sessionId)
    if (known === undefined) return false
    if (known.has(attachmentId)) return true
    const digest = attachmentId.includes(':') ? attachmentId.slice(attachmentId.lastIndexOf(':') + 1) : attachmentId
    if (digest.length === 0) return false
    for (const id of known) {
      const observed = id.includes(':') ? id.slice(id.lastIndexOf(':') + 1) : id
      if (observed === digest) return true
    }
    return false
  }

  private async approvalResult(rpcId: unknown, args: Message): Promise<Message> {
    const eventId = args.eventId
    if (!eventIdentifier(eventId) || !this.pendingApprovals.has(eventId) || this.answeringApprovals.has(eventId)) {
      return { ok: false, error: denied }
    }
    this.answeringApprovals.add(eventId)
    try {
      const outcome = args.outcome as { kind: 'result', value: string }
      const forwardArgs = { clientId: args.clientId, eventId, outcome: { kind: 'result', value: outcome.value } }
      const response = await fetch(new URL('/api/$events/result', this.host.origin), {
        method: 'POST', redirect: 'error',
        headers: { 'content-type': 'application/json', cookie: this.host.cookie },
        body: JSON.stringify({ type: 'client-request', rpcId, method: '$events/result', payload: { args: forwardArgs } }),
        signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(30_000)])
      })
      if (!response.ok) {
        await response.body?.cancel()
        return { ok: false, error: failed }
      }
      const body: unknown = await response.json()
      if (!isObject(body) || body.type !== 'server-response' || body.rpcId !== rpcId || !isObject(body.result) ||
        typeof body.result.ok !== 'boolean') return { ok: false, error: failed }
      if (body.result.ok) this.pendingApprovals.delete(eventId)
      return body.result
    } finally {
      this.answeringApprovals.delete(eventId)
    }
  }

  private async call(frame: Message): Promise<Message> {
    const { method, rpcId, payload } = frame
    const args = isObject(payload) ? payload.args : undefined
    if (typeof method !== 'string' || !isObject(args) || !this.allowed(method, args)) return { ok: false, error: denied }
    if (method === '$events/result') return this.approvalResult(rpcId, args)
    if (method === 'session/attachment') return this.attachment(rpcId, args)
    if (method === 'workspaceFiles/stat' || method === 'workspaceFiles/readBytes') {
      return this.workspaceFile(rpcId, method, args)
    }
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
      const response = await this.hostRequest(method, rpcId, input)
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
        // Model switching relies on Host error codes (for example METHOD_NOT_ALLOWED
        // or session/not-found) so the phone can explain why the switch failed.
        if (method === 'session/selectModel' && isObject(body.result.error)) {
          return body.result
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
        this.sessionDirectoryKnown = true
        this.trackSession(value)
      }
      if (method === 'session/list') {
        if (!isObject(value) || !Array.isArray(value.items)) return { ok: false, error: failed }
        this.sessionDirectoryKnown = true
        for (const row of value.items) this.trackSession(row)
        // The desktop's own conversations are visible to phones on the same
        // account, except subagent internals. Host enforces account ownership.
        const items = value.items.filter(row => isObject(row) && identifier(row.sessionId) && row.origin !== 'subagent')
        return { ok: true, value: publicValue({ ...value, items }) }
      }
      if (method === 'session/projections' && isObject(value)) {
        const request = isObject(args.request) ? args.request : undefined
        const addressed = request !== undefined && identifier(request.sessionId) ? request.sessionId : undefined
        const root = projectionRoot(value)
        if (addressed !== undefined && root !== undefined) this.sessionRoots.set(addressed, root)
      }
      if (method === 'session/page' && isObject(value)) {
        const request = isObject(args.request) ? args.request : undefined
        const address = request !== undefined && isObject(request.address) ? request.address : undefined
        const sessionId = address !== undefined && address.kind === 'session' && identifier(address.sessionId)
          ? address.sessionId
          : undefined
        if (sessionId !== undefined) {
          this.sessionHistoryObserved = true
          this.observeAttachments(sessionId, value)
        }
      }
      return { ok: true, value: publicValue(value) }
    } finally {
      if (approvalKey !== undefined) this.answeringApprovals.delete(approvalKey)
    }
  }

  private hostRequest(method: string, rpcId: unknown, args: Message): Promise<Response> {
    return fetch(new URL('/api/' + method, this.host.origin), {
      method: 'POST', redirect: 'error',
      headers: { 'content-type': 'application/json', cookie: this.host.cookie },
      body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } }),
      signal: AbortSignal.any([this.abort.signal, AbortSignal.timeout(30_000)])
    })
  }

  private fileSessionAllowed(sessionId: string): boolean {
    return this.visibleSessions.has(sessionId) && !this.subagentSessions.has(sessionId)
  }

  private attachmentsRoot(): string | undefined {
    const home = absolutePath(this.host.home)
    return home === undefined ? undefined : path.join(home, 'attachments', 'v1', 'files')
  }

  private async rootsFor(sessionId: string, rawPath: string): Promise<{ sessionRoot?: string, attachmentsRoot?: string }> {
    let sessionRoot = this.sessionRoots.get(sessionId)
    const attachmentsRoot = this.attachmentsRoot()
    if (sessionRoot === undefined) {
      const relative = !isAbsoluteMobilePath(rawPath)
      const inAttachments = attachmentsRoot !== undefined && isAbsoluteMobilePath(rawPath) &&
        pathWithinRoot(attachmentsRoot, rawPath)
      if (relative || !inAttachments) sessionRoot = await this.lookupSessionRoot(sessionId)
    }
    return { ...(sessionRoot === undefined ? {} : { sessionRoot }), ...(attachmentsRoot === undefined ? {} : { attachmentsRoot }) }
  }

  private async lookupSessionRoot(sessionId: string): Promise<string | undefined> {
    const rpcId = randomUUID()
    try {
      const response = await this.hostRequest('session/projections', rpcId, { request: { sessionId } })
      const decoded = await readHostRpcResponse(response, rpcId, MAX_MOBILE_WINDOW_BYTES)
      if (!decoded.ok) return undefined
      const result = decoded.body.result
      if (!isObject(result) || result.ok !== true) return undefined
      const root = projectionRoot(result.value)
      if (root !== undefined) this.sessionRoots.set(sessionId, root)
      return root
    } catch {
      return undefined
    }
  }

  private async verifiedReportedPath(roots: string[], raw: unknown, fallback: string): Promise<string | undefined> {
    if (raw === undefined) return fallback
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 8192) return undefined
    return await reportedPathAllowed(roots, raw) ? raw : undefined
  }

  private async attachment(rpcId: unknown, args: Message): Promise<Message> {
    const parsed = parseAttachmentRequest(args)
    if (parsed === undefined) return { ok: false, error: denied }
    if (!this.fileSessionAllowed(parsed.sessionId)) return { ok: false, error: denied }
    if (this.sessionHistoryObserved && !this.sessionSawAttachment(parsed.sessionId, parsed.attachmentId)) {
      return { ok: false, error: mobilePathDenied('Attachment is not part of this session') }
    }
    if (parsed.declaredBytes !== undefined && parsed.declaredBytes > MAX_MOBILE_ATTACHMENT_BYTES) {
      return { ok: false, error: mobileTooLargeError(MAX_MOBILE_ATTACHMENT_BYTES) }
    }
    const response = await this.hostRequest('session/attachment', rpcId, { request: parsed.request })
    const decoded = await readHostRpcResponse(response, rpcId, MAX_MOBILE_ATTACHMENT_BYTES)
    if (!decoded.ok) return { ok: false, error: decoded.error }
    const result = decoded.body.result
    if (!isObject(result)) return { ok: false, error: failed }
    if (result.ok !== true) return hostFailure(result)
    const value = result.value
    if (!isObject(value) || !isObject(value.attachment)) return { ok: false, error: failed }
    const data = decodeMobileBytes(value.data, MAX_MOBILE_ATTACHMENT_BYTES)
    if (!data.ok) return { ok: false, error: data.error }
    return { ok: true, value: { attachment: value.attachment, data: data.data } }
  }

  private async workspaceFile(
    rpcId: unknown,
    method: 'workspaceFiles/stat' | 'workspaceFiles/readBytes',
    args: Message
  ): Promise<Message> {
    const parsed = parseWorkspaceFileRequest(method, args)
    if (parsed === undefined) return { ok: false, error: denied }
    if (!this.fileSessionAllowed(parsed.sessionId)) return { ok: false, error: denied }
    const roots = await this.rootsFor(parsed.sessionId, parsed.path)
    const checked = validateMobileFilePath(parsed.path, roots)
    if (!checked.ok) return { ok: false, error: checked.error }
    if (roots.attachmentsRoot !== undefined && pathWithinRoot(roots.attachmentsRoot, checked.path)) {
      const digest = attachmentDigestAt(roots.attachmentsRoot, checked.path)
      if (this.sessionHistoryObserved && (digest === undefined || !this.sessionSawAttachment(parsed.sessionId, digest))) {
        return { ok: false, error: mobilePathDenied('Attachment is not part of this session') }
      }
    }
    if (method === 'workspaceFiles/stat') {
      const response = await this.hostRequest(method, rpcId, {
        workspaceFileScopeId: parsed.sessionId,
        path: checked.path
      })
      const decoded = await readHostRpcResponse(response, rpcId, MAX_MOBILE_WINDOW_BYTES)
      if (!decoded.ok) return { ok: false, error: decoded.error }
      const result = decoded.body.result
      if (!isObject(result)) return { ok: false, error: failed }
      if (result.ok !== true) return hostFailure(result)
      const value = result.value
      if (!isObject(value)) return { ok: false, error: failed }
      const absolutePath = await this.verifiedReportedPath(checked.roots, value.absolutePath, checked.path)
      if (absolutePath === undefined) return { ok: false, error: mobilePathDenied() }
      if (value.bytes !== undefined && (typeof value.bytes !== 'number' || !Number.isSafeInteger(value.bytes) || value.bytes < 0)) {
        return { ok: false, error: failed }
      }
      if (typeof value.bytes === 'number' && value.bytes > MAX_MOBILE_FILE_BYTES) {
        return { ok: false, error: mobileTooLargeError(MAX_MOBILE_FILE_BYTES) }
      }
      return {
        ok: true,
        value: {
          absolutePath,
          version: typeof value.version === 'string' ? value.version : '',
          ...(typeof value.bytes === 'number' ? { bytes: value.bytes } : {})
        }
      }
    }
    const offset = parsed.offset
    if (offset > MAX_MOBILE_FILE_BYTES) return { ok: false, error: mobileTooLargeError(MAX_MOBILE_FILE_BYTES) }
    const length = Math.min(parsed.length, MAX_MOBILE_WINDOW_BYTES, MAX_MOBILE_FILE_BYTES - offset)
    if (length <= 0) return { ok: false, error: mobileTooLargeError(MAX_MOBILE_FILE_BYTES) }
    const response = await this.hostRequest(method, rpcId, {
      workspaceFileScopeId: parsed.sessionId,
      path: checked.path,
      options: { range: { offset, length } }
    })
    const decoded = await readHostRpcResponse(response, rpcId, MAX_MOBILE_WINDOW_BYTES)
    if (!decoded.ok) return { ok: false, error: decoded.error }
    const result = decoded.body.result
    if (!isObject(result)) return { ok: false, error: failed }
    if (result.ok !== true) return hostFailure(result)
    const value = result.value
    if (!isObject(value)) return { ok: false, error: failed }
    const absolutePath = await this.verifiedReportedPath(checked.roots, value.absolutePath, checked.path)
    if (absolutePath === undefined) return { ok: false, error: mobilePathDenied() }
    const data = decodeMobileBytes(value.data, MAX_MOBILE_WINDOW_BYTES)
    if (!data.ok) return { ok: false, error: data.error }
    if (value.bytes !== undefined && (typeof value.bytes !== 'number' || !Number.isSafeInteger(value.bytes) || value.bytes < 0)) {
      return { ok: false, error: failed }
    }
    if (typeof value.bytes === 'number' && value.bytes > MAX_MOBILE_FILE_BYTES) {
      return { ok: false, error: mobileTooLargeError(MAX_MOBILE_FILE_BYTES) }
    }
    if (offset + data.bytes > MAX_MOBILE_FILE_BYTES) {
      return { ok: false, error: mobileTooLargeError(MAX_MOBILE_FILE_BYTES) }
    }
    if (value.offset !== undefined && (typeof value.offset !== 'number' || !Number.isSafeInteger(value.offset) || value.offset < 0)) {
      return { ok: false, error: failed }
    }
    const responseOffset = typeof value.offset === 'number' ? value.offset : offset
    if (responseOffset !== offset) return { ok: false, error: failed }
    return {
      ok: true,
      value: {
        offset: responseOffset,
        data: data.data,
        eof: value.eof === true,
        absolutePath,
        version: typeof value.version === 'string' ? value.version : '',
        ...(typeof value.bytes === 'number' ? { bytes: value.bytes } : {})
      }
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

  private forwardApproval(streamId: string, value: Message): void {
    const eventId = value.eventId
    const agentId = value.agentId
    if (!eventIdentifier(eventId) || !identifier(agentId) || this.subagentSessions.has(agentId)) return
    const request = approvalRequest(value.request)
    if (request === undefined) return
    this.forwardedApprovals.add(eventId)
    this.pendingApprovals.add(eventId)
    this.send({
      type: 'item', streamId,
      value: { type: 'waterfall', event: 'approval/request', eventId, agentId, request }
    })
  }

  private forwardCancel(streamId: string, value: Message): void {
    const eventId = value.eventId
    if (!eventIdentifier(eventId) || !this.forwardedApprovals.has(eventId)) return
    this.pendingApprovals.delete(eventId)
    this.send({ type: 'item', streamId, value: { type: 'cancel', eventId } })
  }

  private forwardSessionEmit(streamId: string, value: Message): void {
    const event = value.event
    const args = value.args
    if (typeof event !== 'string' || !Array.isArray(args)) return
    if (event === 'api-session/added') {
      const summary = args[0]
      if (!isObject(summary) || !identifier(summary.sessionId)) return
      this.trackSession(summary)
      this.send({ type: 'item', streamId, value: { type: 'emit', event, args: [publicValue(summary)] } })
      return
    }
    if (event === 'api-session/removed') {
      const sessionId = args[0]
      if (!identifier(sessionId)) return
      this.removeSession(sessionId)
      this.send({ type: 'item', streamId, value: { type: 'emit', event, args: [sessionId] } })
      return
    }
    if (event === 'api-session/status') {
      const sessionId = args[0]
      const running = args[1]
      if (!identifier(sessionId) || typeof running !== 'boolean') return
      this.send({ type: 'item', streamId, value: { type: 'emit', event, args: [sessionId, running] } })
    }
  }

  private receiveMux(data: WebSocket.RawData): void {
    try {
      const frame: unknown = JSON.parse(data.toString())
      if (!isObject(frame) || !identifier(frame.streamId) || !this.streams.has(frame.streamId)) return
      if (frame.streamId === this.eventsId) {
        if (frame.type !== 'item') return this.disconnect()
        const value = frame.value
        if (!isObject(value)) return
        if (value.type === 'ready') {
          this.ready = true
          this.eventClientId = typeof value.clientId === 'string' && value.clientId.length > 0 ? value.clientId : undefined
          // A replayed generation re-delivers pending approvals; old answers
          // cannot be settled against the new generation.
          this.pendingApprovals.clear()
          this.answeringApprovals.clear()
          const home = absolutePath(this.host.home)
          this.send({
            type: 'item', streamId: frame.streamId,
            value: { type: 'ready', clientId: value.clientId, host: home === undefined ? {} : { home } }
          })
          return
        }
        if (!this.ready) return
        if (value.type === 'waterfall' && value.event === 'approval/request') {
          this.forwardApproval(frame.streamId, value)
          return
        }
        if (value.type === 'cancel') {
          this.forwardCancel(frame.streamId, value)
          return
        }
        if (value.type === 'emit') {
          this.forwardSessionEmit(frame.streamId, value)
        }
        return
      }
      const endpoint = this.streams.get(frame.streamId)
      if (frame.type === 'error' || frame.type === 'end') {
        this.streams.delete(frame.streamId)
        this.followSessions.delete(frame.streamId)
      }
      if (endpoint === 'session/follow' && frame.type === 'item') {
        this.trackFollowFrame(frame.streamId, frame.value)
        const followSession = this.followSessions.get(frame.streamId)
        if (followSession !== undefined && isObject(frame.value) &&
          (frame.value.type === 'snapshot' || frame.value.type === 'event')) {
          this.sessionHistoryObserved = true
          this.observeAttachments(followSession, frame.value)
        }
      }
      if (frame.type === 'error') this.send({ type: 'error', streamId: frame.streamId, error: failed })
      else {
        this.send({
          type: frame.type, streamId: frame.streamId,
          value: endpoint === botFeed ? botValue(frame.value) : publicValue(frame.value)
        }, endpoint === 'session/follow' && frame.type === 'item' && isObject(frame.value) && frame.value.type === 'snapshot')
      }
    } catch {
      this.disconnect()
    }
  }

  private trackFollowFrame(streamId: string, value: unknown): void {
    const sessionId = this.followSessions.get(streamId)
    if (sessionId === undefined || !isObject(value) || value.type !== 'snapshot') return
    const header = isObject(value.header) ? value.header : undefined
    if (header !== undefined && header.origin === 'subagent') {
      this.subagentSessions.add(sessionId)
      this.visibleSessions.delete(sessionId)
      this.sessionRoots.delete(sessionId)
      return
    }
    this.subagentSessions.delete(sessionId)
    this.visibleSessions.add(sessionId)
    const root = absolutePath(header?.cwd) ?? projectionRoot(value.projections)
    if (root !== undefined) this.sessionRoots.set(sessionId, root)
  }

  private async follow(id: string, frame: Message): Promise<void> {
    const args = isObject(frame.payload) ? frame.payload.args : undefined
    if (!this.streams.has(id)) return
    if (!isObject(args) || !this.allowed('session/follow', args)) {
      this.streams.delete(id)
      this.send({ type: 'error', streamId: id, error: denied })
      return
    }
    const request = isObject(args.request) ? args.request : undefined
    const address = request !== undefined && isObject(request.address) ? request.address : undefined
    if (address !== undefined && address.kind === 'session' && identifier(address.sessionId)) {
      this.followSessions.set(id, address.sessionId)
    }
    this.openOnMux(id, 'session/follow', args)
  }
}
