import { ECOMMBUS_DATA_SERVER_URL } from './ecombus-binding'
import type {
  EcombusActionFieldValue,
  EcombusActionRisk,
  EcombusActionSummary,
  EcombusCancelledAction,
  EcombusConfirmedAction,
  EcombusPendingAction,
  EcombusPendingActionStatus
} from '../../shared/ecombus-actions'

/** API prefix for the ecombus Action Gateway user confirmation endpoints. */
export const ECOMMBUS_ACTIONS_API_PREFIX = '/api/v1/ecombus/actions'
/** Pending action identifiers are server-minted base64url/underscore tokens. */
export const ECOMMBUS_PENDING_ID_RE = /^[A-Za-z0-9_-]{8,64}$/
/** Default confirmation credential lifetime used when the server omits expires_at. */
export const ECOMMBUS_DEFAULT_CONFIRMATION_TTL_MS = 240_000
const MAX_CONFIRMATION_TTL_MS = 600_000
const MAX_TOKEN_LENGTH = 4_096
const MAX_TEXT_LENGTH = 512
const MAX_ERROR_TEXT = 240
const MAX_FIELDS = 60
const MAX_ARRAY_ITEMS = 20
const DEFAULT_TIMEOUT_MS = 20_000

const SENSITIVE_KEY_RE = /(token|password|passwd|secret|key|cookie|authorization|credential)/i

const PENDING_STATUSES = new Set<EcombusPendingActionStatus>(['pending', 'consuming', 'consumed', 'expired', 'cancelled'])
const ALLOWED_RISKS = new Set<EcombusActionRisk>(['low', 'medium', 'high'])

const FRIENDLY_ERRORS: Record<string, string> = {
  unauthorized: '鹏宝账号登录已失效，请重新登录后再试。',
  forbidden: '当前账号无权执行该操作。',
  pending_forbidden: '该待确认操作不属于当前账号。',
  pending_not_found: '未找到该待确认操作，可能已被清理。',
  pending_expired: '该操作已过期，请让 AI 重新预检。',
  pending_cancelled: '该操作已取消。',
  pending_consumed: '该操作已提交执行，无需重复确认。',
  pending_in_progress: '该操作正在执行中，请稍候。',
  action_not_enabled: '该操作已被停用，无法确认。',
  action_not_confirmable: '该操作无需确认。',
  action_forbidden: '当前账号无权执行该操作。',
  ecombus_binding_required: '尚未绑定 ecombus 账号，请先在「连接器」中绑定。',
  ecombus_binding_invalid: 'ecombus 授权已失效，请重新连接后再试。',
  forbidden_shop: '目标店铺不在当前账号的授权店铺范围内。',
  action_forbidden_shop: '目标店铺不在当前账号的授权店铺范围内。',
  invalid_state: '目标对象当前状态不允许该操作。',
  approval_required: '该操作需要管理员二次审批。',
  confirmation_required: '需要用户在桌面端确认。',
  confirmation_expired: '确认已过期，请重新确认。',
  ecombus_timeout: 'ecombus 服务响应超时，操作结果可能未确定，请稍后在对话中确认执行结果。',
  ecombus_unavailable: 'ecombus 服务暂时不可用，请稍后重试。',
  ecombus_rate_limited: '操作过于频繁，请稍后重试。',
  invalid_arguments: '操作参数不正确。'
}

export class EcombusActionsApiError extends Error {
  constructor(message: string, readonly code?: string, readonly status?: number) {
    super(message)
    this.name = 'EcombusActionsApiError'
  }
}

export interface PengbaoEcombusActionsClientOptions {
  /** Origin override for tests; production uses the Pengbao Data origin. */
  baseUrl?: string
  /** Pengbao AI account token used as the upstream Bearer credential. */
  token: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export interface PengbaoEcombusActionsClient {
  updateToken(token: string): void
  getPending(pendingActionId: string): Promise<EcombusPendingAction>
  confirmPending(pendingActionId: string): Promise<{ result: EcombusConfirmedAction, confirmationToken: string }>
  cancelPending(pendingActionId: string): Promise<EcombusCancelledAction>
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function cleanText(value: unknown, limit = MAX_TEXT_LENGTH): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  if (text === '') return undefined
  return text.length > limit ? text.slice(0, limit) : text
}

function firstText(...values: unknown[]): string | undefined {
  for (const value of values) {
    const text = cleanText(value)
    if (text !== undefined) return text
  }
  return undefined
}

function safeDetail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._~+/=-]+|pbk_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/gi, '[redacted]')
    .replace(/(?<![A-Za-z0-9])[A-Za-z0-9._~+/-]{32,}(?![A-Za-z0-9])/g, '[redacted]')
    .trim()
  if (text === '') return undefined
  return text.length > MAX_ERROR_TEXT ? `${text.slice(0, MAX_ERROR_TEXT)}...` : text
}

/**
 * Map one upstream failure to a stable code and a user-facing message without
 * echoing credentials. pengbao-data failures carry `{"detail": "<code>"}` or
 * `{"detail": {"code": ..., "message": ...}}`.
 */
export function ecombusActionsError(status: number, bodyText: string): { code?: string, message: string } {
  let code: string | undefined
  let detail: string | undefined
  try {
    const record = recordOf(JSON.parse(bodyText) as unknown)
    if (record !== undefined) {
      const rawDetail = record.detail
      if (typeof rawDetail === 'string') {
        code = cleanText(rawDetail, 96)
      } else {
        const detailRecord = recordOf(rawDetail)
        if (detailRecord !== undefined) {
          code = cleanText(detailRecord.code, 96)
          detail = safeDetail(detailRecord.message)
        }
      }
      if (detail === undefined) detail = safeDetail(record.message) ?? safeDetail(record.error)
    }
  } catch {
    detail = safeDetail(bodyText)
  }
  const friendly = code === undefined ? undefined : FRIENDLY_ERRORS[code]
  if (friendly !== undefined) return { ...(code === undefined ? {} : { code }), message: friendly }
  if (detail !== undefined) return { ...(code === undefined ? {} : { code }), message: detail }
  if (code !== undefined) return { code, message: FRIENDLY_ERRORS[code] ?? `ecombus 操作确认失败（${code}）。` }
  switch (status) {
    case 401: return { message: FRIENDLY_ERRORS.unauthorized ?? '鹏宝账号登录已失效，请重新登录后再试。' }
    case 403: return { message: '当前账号无权执行该操作。' }
    case 404: return { message: '未找到该待确认操作，可能已被清理。' }
    case 409: return { message: '操作状态已变更，请刷新后重试。' }
    case 410: return { message: '该操作已过期或已取消。' }
    case 429: return { message: '操作过于频繁，请稍后重试。' }
    case 502:
    case 503:
    case 504: return { message: 'ecombus 服务暂时不可用，请稍后重试。' }
    default: return { message: `ecombus 操作确认请求失败（HTTP ${status}）。` }
  }
}

function normalizeRisk(value: unknown): EcombusActionRisk {
  return typeof value === 'string' && ALLOWED_RISKS.has(value as EcombusActionRisk)
    ? value as EcombusActionRisk
    : 'medium'
}

function normalizeStatus(value: unknown, defaultStatus: EcombusPendingActionStatus): EcombusPendingActionStatus {
  if (value === 'pending_confirmation') return 'pending'
  return typeof value === 'string' && PENDING_STATUSES.has(value as EcombusPendingActionStatus)
    ? value as EcombusPendingActionStatus
    : defaultStatus
}

function fieldValue(value: unknown): EcombusActionFieldValue | undefined {
  if (typeof value === 'string') {
    const text = cleanText(value)
    return text === undefined ? undefined : text
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean' || value === null) return value
  if (Array.isArray(value)) {
    const items: Array<string | number | boolean | null> = []
    for (const item of value.slice(0, MAX_ARRAY_ITEMS)) {
      if (typeof item === 'string') {
        const text = cleanText(item, 200)
        if (text !== undefined) items.push(text)
      } else if (typeof item === 'number' && Number.isFinite(item)) items.push(item)
      else if (typeof item === 'boolean' || item === null) items.push(item)
    }
    return items.length === 0 ? undefined : items
  }
  return undefined
}

function sanitizeFields(raw: unknown): Record<string, EcombusActionFieldValue> {
  const record = recordOf(raw)
  if (record === undefined) return {}
  const result: Record<string, EcombusActionFieldValue> = {}
  let count = 0
  for (const [rawKey, rawValue] of Object.entries(record)) {
    if (count >= MAX_FIELDS) break
    const key = cleanText(rawKey, 64)
    if (key === undefined || SENSITIVE_KEY_RE.test(key)) continue
    const value = fieldValue(rawValue)
    if (value === undefined || value === null || value === '') continue
    result[key] = value
    count += 1
  }
  return result
}

function normalizeSummary(
  raw: unknown,
  fallback: {
    action: string
    title: string
    risk: EcombusActionRisk
    requiresConfirmation: boolean
    requiresApproval: boolean
  }
): EcombusActionSummary {
  const record = recordOf(raw) ?? {}
  const action = cleanText(record.action) ?? fallback.action
  const title = cleanText(record.title) ?? fallback.title
  const description = cleanText(record.description)
  const risk = normalizeRisk(record.risk ?? fallback.risk)
  const readOnly = record.read_only === true || record.readOnly === true
  const targetType = firstText(record.target_type, record.targetType)
  const targetRef = firstText(record.target_ref, record.targetRef)
  const shopId = firstText(record.shop_id, record.shopId)
  const status = firstText(record.status)
  const rawRequiresConfirmation = record.requires_confirmation ?? record.requiresConfirmation
  const rawRequiresApproval = record.requires_approval ?? record.requiresApproval
  return {
    action,
    title,
    ...(description === undefined ? {} : { description }),
    risk,
    readOnly,
    ...(targetType === undefined ? {} : { targetType }),
    ...(targetRef === undefined ? {} : { targetRef }),
    ...(shopId === undefined ? {} : { shopId }),
    ...(status === undefined ? {} : { status }),
    verified: sanitizeFields(record.verified),
    params: sanitizeFields(record.params),
    requiresConfirmation: typeof rawRequiresConfirmation === 'boolean' ? rawRequiresConfirmation : fallback.requiresConfirmation,
    requiresApproval: typeof rawRequiresApproval === 'boolean' ? rawRequiresApproval : fallback.requiresApproval
  }
}

/**
 * Normalize a preview/pending payload into the renderer contract. Accepts the
 * snake_case MCP/HTTP payload as well as the camelCase fields produced by Main.
 */
export function normalizeEcombusPendingAction(payload: unknown, defaultStatus: EcombusPendingActionStatus = 'pending'): EcombusPendingAction | undefined {
  const record = recordOf(payload)
  if (record === undefined) return undefined
  const pendingActionId = firstText(record.pending_action_id, record.pendingActionId)
  if (pendingActionId === undefined || !ECOMMBUS_PENDING_ID_RE.test(pendingActionId)) return undefined
  const action = cleanText(record.action)
  if (action === undefined) return undefined
  const summaryRecord = recordOf(record.summary)
  if (summaryRecord === undefined && record.status !== 'pending_confirmation') {
    // Every pending/confirm payload from pengbao-data carries a summary.
    return undefined
  }
  const risk = normalizeRisk(record.risk ?? summaryRecord?.risk)
  const title = firstText(record.title, summaryRecord?.title) ?? action
  const rawRequiresConfirmation = record.requires_confirmation ?? record.requiresConfirmation
  const rawRequiresApproval = record.requires_approval ?? record.requiresApproval
  const meta = {
    action,
    title,
    risk,
    requiresConfirmation: rawRequiresConfirmation === true,
    requiresApproval: rawRequiresApproval === true
  }
  const summary = normalizeSummary(record.summary, meta)
  const requiresConfirmation = typeof rawRequiresConfirmation === 'boolean'
    ? rawRequiresConfirmation
    : summary.requiresConfirmation
  const requiresApproval = typeof rawRequiresApproval === 'boolean'
    ? rawRequiresApproval
    : summary.requiresApproval
  const targetType = firstText(record.target_type, record.targetType, summary.targetType)
  const targetRef = firstText(record.target_ref, record.targetRef, summary.targetRef)
  const expiresAt = firstText(record.expires_at, record.expiresAt)
  const createdAt = firstText(record.created_at, record.createdAt)
  const approved = record.approved === true
  return {
    pendingActionId,
    action,
    title,
    status: normalizeStatus(record.status, defaultStatus),
    risk,
    ...(targetType === undefined ? {} : { targetType }),
    ...(targetRef === undefined ? {} : { targetRef }),
    summary,
    requiresConfirmation,
    requiresApproval,
    approved,
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(createdAt === undefined ? {} : { createdAt })
  }
}

function validatePendingId(value: unknown): string {
  if (typeof value !== 'string' || !ECOMMBUS_PENDING_ID_RE.test(value)) {
    throw new EcombusActionsApiError('待确认操作编号格式不正确。')
  }
  return value
}

function confirmationTokenOf(value: unknown): string {
  if (typeof value !== 'string') throw new EcombusActionsApiError('服务端未返回确认凭据。', undefined, 502)
  const token = value.trim()
  if (token === '' || token.length > MAX_TOKEN_LENGTH || /[\s\u0000-\u001f\u007f]/u.test(token)) {
    throw new EcombusActionsApiError('服务端返回的确认凭据格式不正确。', undefined, 502)
  }
  return token
}

export function createPengbaoEcombusActionsClient(options: PengbaoEcombusActionsClientOptions): PengbaoEcombusActionsClient {
  const origin = (options.baseUrl ?? ECOMMBUS_DATA_SERVER_URL).replace(/\/+$/u, '')
  const upstreamFetch = options.fetch ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let token = options.token

  function currentToken(): string {
    if (typeof token !== 'string' || token.trim() === '' || /[\r\n]/u.test(token)) {
      throw new EcombusActionsApiError('鹏宝账号登录已失效，请重新登录后再试。', 'unauthorized', 401)
    }
    return token
  }

  async function request(path: string, method: 'GET' | 'POST'): Promise<unknown> {
    let response: Response
    try {
      response = await upstreamFetch(`${origin}${ECOMMBUS_ACTIONS_API_PREFIX}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${currentToken()}`,
          Accept: 'application/json'
        },
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout(timeoutMs)
      })
    } catch (error) {
      if (error instanceof EcombusActionsApiError) throw error
      const name = error instanceof Error ? error.name : ''
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new EcombusActionsApiError('ecombus 操作确认请求超时，请稍后重试。')
      }
      throw new EcombusActionsApiError('无法连接鹏宝数智服务，请检查网络后重试。')
    }
    let text = ''
    try { text = await response.text() } catch { /* Keep the status-only message. */ }
    if (!response.ok) {
      const mapped = ecombusActionsError(response.status, text)
      throw new EcombusActionsApiError(mapped.message, mapped.code, response.status)
    }
    if (text.trim() === '') throw new EcombusActionsApiError('ecombus 服务返回了空响应。', undefined, response.status)
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new EcombusActionsApiError('ecombus 服务返回了无法解析的数据。', undefined, response.status)
    }
  }

  return {
    updateToken(next) {
      token = next
    },
    async getPending(pendingActionId) {
      const id = validatePendingId(pendingActionId)
      const payload = await request(`/pending/${id}`, 'GET')
      const normalized = normalizeEcombusPendingAction(payload, 'pending')
      if (normalized === undefined || normalized.pendingActionId !== id) {
        throw new EcombusActionsApiError('ecombus 服务返回了无法识别的待确认操作。', undefined, 502)
      }
      return normalized
    },
    async confirmPending(pendingActionId) {
      const id = validatePendingId(pendingActionId)
      const payload = await request(`/pending/${id}/confirm`, 'POST')
      const normalized = normalizeEcombusPendingAction(payload, 'pending')
      if (normalized === undefined || normalized.pendingActionId !== id) {
        throw new EcombusActionsApiError('ecombus 服务返回了无法识别的确认结果。', undefined, 502)
      }
      const record = recordOf(payload) ?? {}
      const confirmationToken = confirmationTokenOf(record.confirmation_token ?? record.confirmationToken)
      const result: EcombusConfirmedAction = {
        pendingActionId: normalized.pendingActionId,
        action: normalized.action,
        title: normalized.title,
        risk: normalized.risk,
        summary: normalized.summary,
        ...(normalized.expiresAt === undefined ? {} : { expiresAt: normalized.expiresAt }),
        requiresApproval: normalized.requiresApproval,
        approved: normalized.approved
      }
      return { result, confirmationToken }
    },
    async cancelPending(pendingActionId) {
      const id = validatePendingId(pendingActionId)
      const payload = await request(`/pending/${id}/cancel`, 'POST')
      const record = recordOf(payload)
      const returnedId = firstText(record?.pending_action_id, record?.pendingActionId)
      if (record?.status !== 'cancelled' || (returnedId !== undefined && returnedId !== id)) {
        throw new EcombusActionsApiError('ecombus 服务返回了无法识别的取消结果。', undefined, 502)
      }
      return { pendingActionId: id, status: 'cancelled' }
    }
  }
}

/**
 * In-memory Main-process store for user confirmation credentials. The token
 * never crosses the preload bridge or enters the conversation/model context.
 */
export class EcombusActionConfirmationStore {
  private readonly entries = new Map<string, { token: string, expiresAt: number }>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  remember(pendingActionId: string, token: string, expiresAt?: string | number): void {
    if (!ECOMMBUS_PENDING_ID_RE.test(pendingActionId)) return
    const cleanToken = confirmationTokenOf(token)
    const now = this.now()
    let expiry: number | undefined
    if (typeof expiresAt === 'number' && Number.isFinite(expiresAt)) expiry = expiresAt
    else if (typeof expiresAt === 'string') {
      const parsed = Date.parse(expiresAt)
      if (Number.isFinite(parsed)) expiry = parsed
    }
    if (expiry === undefined) expiry = now + ECOMMBUS_DEFAULT_CONFIRMATION_TTL_MS
    this.prune()
    this.entries.set(pendingActionId, { token: cleanToken, expiresAt: Math.min(expiry, now + MAX_CONFIRMATION_TTL_MS) })
    while (this.entries.size > 64) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
  }

  tokenFor(pendingActionId: string): string | undefined {
    this.prune()
    return this.entries.get(pendingActionId)?.token
  }

  clear(): void {
    this.entries.clear()
  }

  get size(): number {
    this.prune()
    return this.entries.size
  }

  private prune(): void {
    const now = this.now()
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key)
    }
  }
}

function isExecuteActionTool(toolName: string): boolean {
  return toolName === 'execute_action' || toolName === 'mcp__pengbao_data__execute_action'
}

/**
 * Build the rewritten arguments for one MCP execute_action call. The model's
 * own confirmation_token is always stripped; only the credential obtained from
 * the user-facing confirm API can reach the server.
 */
export function injectEcombusConfirmationArguments(
  store: EcombusActionConfirmationStore,
  toolName: string,
  args: Record<string, unknown>
): Record<string, unknown> | undefined {
  if (!isExecuteActionTool(toolName)) return undefined
  const hasModelToken = Object.hasOwn(args, 'confirmation_token')
  const { confirmation_token: _modelToken, ...rest } = args
  const pendingId = typeof rest.pending_action_id === 'string' ? rest.pending_action_id : undefined
  const hostToken = pendingId === undefined ? undefined : store.tokenFor(pendingId)
  if (hostToken !== undefined) return { ...rest, confirmation_token: hostToken }
  return hasModelToken ? rest : undefined
}
