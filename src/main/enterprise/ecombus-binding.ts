import {
  ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH,
  isEcombusBusinessLine,
  type EcombusBindingPhase,
  type EcombusBindingState,
  type EcombusBusinessLine,
  type EcombusShopScope
} from '../../shared/ecombus-binding'

/** Pengbao Data origin that owns the ecombus binding endpoints. */
export const ECOMMBUS_DATA_SERVER_URL = 'https://data.ecombus.net'
/** API prefix for the ecombus binding adapter. */
export const ECOMMBUS_API_PREFIX = '/api/v1/ecombus'
/**
 * Body field carrying the ecombus access token on POST /bind.
 *
 * The pengbao-data binding endpoints are landing in parallel. Every field
 * name, response alias, and status mapping lives in this module so a contract
 * difference is a one-file change; keep this constant as the single source.
 */
export const ECOMMBUS_BIND_TOKEN_FIELD = 'access_token'
/** Body/query field selecting the business line on the shared binding API. */
export const ECOMMBUS_BUSINESS_LINE_FIELD = 'business_line'

/** Human-readable connector label used in user-facing errors. */
export function ecombusBusinessLabel(businessLine: EcombusBusinessLine = 'ecombus'): string {
  return businessLine === 'utoper' ? '新业务数据' : 'ecombus'
}

/** Spacing between the label and adjacent text in the existing Chinese copy. */
export function ecombusBusinessSpacing(businessLine: EcombusBusinessLine = 'ecombus'): string {
  return businessLine === 'ecombus' ? ' ' : ''
}

function resolveBusinessLine(value: unknown): EcombusBusinessLine {
  if (value === undefined) return 'ecombus'
  if (isEcombusBusinessLine(value)) return value
  throw new EcombusBindingApiError('不支持的绑定业务线。')
}

const DEFAULT_TIMEOUT_MS = 20_000
const MAX_ERROR_TEXT = 240
const MAX_TEXT_LENGTH = 512
const MAX_SHOPS = 200

const BOUND_STATUSES = new Set(['active', 'bound', 'connected', 'authorized', 'linked'])
const EXPIRED_STATUSES = new Set(['expired', 'invalid', 'revoked', 'unauthorized', 'disabled'])
const UNBOUND_STATUSES = new Set(['unbound', 'none', 'inactive', 'disconnected', 'not_bound', 'not-bound'])

export class EcombusBindingApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'EcombusBindingApiError'
  }
}

export interface PengbaoEcombusBindingClientOptions {
  /** Origin override for tests; production uses the Pengbao Data origin. */
  baseUrl?: string
  /** Pengbao AI account token used as the upstream Bearer credential. */
  token: string
  /** Business line bound through this client; defaults to ecombus. */
  businessLine?: EcombusBusinessLine
  fetch?: typeof fetch
  timeoutMs?: number
}

export interface PengbaoEcombusBindingClient {
  readonly businessLine: EcombusBusinessLine
  updateToken(token: string): void
  getBinding(): Promise<EcombusBindingState>
  bind(accessToken: string): Promise<EcombusBindingState>
  refreshBinding(): Promise<EcombusBindingState>
  unbind(): Promise<EcombusBindingState>
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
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

/** Map one upstream failure to a clear message without echoing credentials. */
export function ecombusBindingErrorMessage(
  status: number,
  bodyText: string,
  businessLine: EcombusBusinessLine = 'ecombus'
): string {
  const name = ecombusBusinessLabel(businessLine)
  const sp = ecombusBusinessSpacing(businessLine)
  let detail: string | undefined
  try {
    const parsed: unknown = JSON.parse(bodyText)
    const record = recordOf(parsed)
    if (record !== undefined) {
      const rawDetail = record.detail
      if (typeof rawDetail === 'string') detail = safeDetail(rawDetail)
      else {
        const detailRecord = recordOf(rawDetail)
        if (detailRecord !== undefined) {
          detail = safeDetail(detailRecord.message) ?? safeDetail(detailRecord.code)
        }
      }
      if (detail === undefined) detail = safeDetail(record.message) ?? safeDetail(record.error)
    }
  } catch {
    detail = undefined
  }
  const fallback = (() => {
    switch (status) {
      case 400: return `${name}${sp}绑定请求参数不正确，请检查后重试。`
      case 401: return '鹏宝账号登录已失效，请重新登录后再试。'
      case 403: return `没有权限操作${sp}${name}${sp}绑定，或当前账号未开通数据权限。`
      case 404: return `未找到${sp}${name}${sp}绑定。`
      case 409: return `${name}${sp}绑定状态已变更，请刷新后重试。`
      case 422: return `${name}${sp}访问令牌无效，或绑定参数不正确。`
      case 429: return '操作过于频繁，请稍后重试。'
      case 502:
      case 503: return `${name}${sp}绑定服务暂时不可用，请稍后重试。`
      default: return `${name}${sp}绑定请求失败（HTTP ${status}）。`
    }
  })()
  if (detail === undefined || detail === '') return fallback
  if (status === 401 || status === 403 || status === 404 || status === 409 || status === 422) return detail
  return detail === fallback ? detail : `${fallback}（${detail}）`
}

function cleanText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  if (text === '') return undefined
  return text.length > MAX_TEXT_LENGTH ? text.slice(0, MAX_TEXT_LENGTH) : text
}

function firstText(...values: unknown[]): string | undefined {
  for (const value of values) {
    const text = cleanText(value)
    if (text !== undefined) return text
  }
  return undefined
}

function firstField(record: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    if (Object.hasOwn(record, key) && record[key] !== undefined && record[key] !== null) return record[key]
  }
  return undefined
}

/**
 * The binding object the adapter reads. The endpoint is being implemented in
 * parallel, so unwrap the common envelope shapes (`{ data }`, `{ binding }`,
 * `{ result }`) while keeping the real binding fields first.
 */
function bindingRecord(payload: unknown): Record<string, unknown> | undefined {
  const direct = recordOf(payload)
  if (direct === undefined) return undefined
  if (hasBindingFields(direct)) return direct
  for (const key of ['binding', 'data', 'result']) {
    const nested = recordOf(direct[key])
    if (nested !== undefined) return hasBindingFields(nested) ? nested : nested
  }
  return direct
}

const BINDING_FIELDS = new Set([
  'bound', 'status', 'state', 'valid', 'ecombus_user_id', 'ecombusUserId', 'user_id', 'userId',
  'ecombus_username', 'ecombusUsername', 'username', 'name', 'user',
  'org_id', 'orgId', 'organization_id', 'organizationId', 'org', 'organization',
  'shop_scope', 'shopScope', 'shops', 'shop_ids', 'shopIds', 'authorized_shops', 'authorizedShops',
  'store_scope', 'storeScope', 'stores', 'scope', 'bound_at', 'boundAt',
  'verified_at', 'verifiedAt', 'updated_at', 'updatedAt',
  'last_synced_at', 'lastSyncedAt', 'synced_at', 'syncedAt', 'access_token', 'accessToken'
])

function hasBindingFields(record: Record<string, unknown>): boolean {
  return Object.keys(record).some(key => BINDING_FIELDS.has(key))
}

function shopEntry(value: unknown): EcombusShopScope | undefined {
  const text = cleanText(value)
  if (text !== undefined) return { id: text }
  const record = recordOf(value)
  if (record === undefined) return undefined
  const id = firstText(
    firstField(record, ['id', 'shop_id', 'shopId', 'store_id', 'storeId', 'org_id', 'orgId', 'code']),
    record.name,
    record.title
  )
  if (id === undefined) return undefined
  const name = firstField(record, ['name', 'title', 'shop_name', 'shopName', 'store_name', 'storeName'])
  const label = cleanText(name)
  return label === undefined || label === id ? { id } : { id, name: label }
}

function shopCandidates(raw: unknown): unknown[] {
  if (raw === undefined || raw === null) return []
  if (Array.isArray(raw)) return raw
  const record = recordOf(raw)
  if (record === undefined) return [raw]
  const nested = firstField(record, ['items', 'shops', 'stores', 'list', 'ids', 'names', 'shop_ids', 'shopIds'])
  if (Array.isArray(nested)) return nested
  if (nested !== undefined) return [nested]
  return Object.entries(record).map(([id, value]) => {
    if (typeof value === 'string' && cleanText(value) !== undefined && value !== id) {
      return { id: cleanText(id), name: cleanText(value) }
    }
    if (value === true || value === false) return { id: cleanText(id) }
    return shopEntry({ id, ...(recordOf(value) ?? {}) })
  })
}

function normalizeShops(raw: unknown, rawIds: unknown): EcombusShopScope[] {
  const byId = new Map<string, EcombusShopScope>()
  for (const source of [rawIds, raw]) {
    for (const item of shopCandidates(source)) {
      const shop = shopEntry(item)
      if (shop === undefined) continue
      const existing = byId.get(shop.id)
      if (existing === undefined) {
        if (byId.size >= MAX_SHOPS) continue
        byId.set(shop.id, shop)
      } else if (existing.name === undefined && shop.name !== undefined) {
        byId.set(shop.id, shop)
      }
      if (byId.size >= MAX_SHOPS) break
    }
  }
  return [...byId.values()]
}

function classify(
  rawStatus: string | undefined,
  boundFlag: unknown,
  validFlag: unknown,
  hasIdentity: boolean
): { bound: boolean, phase: EcombusBindingPhase, status: string } {
  const status = (rawStatus ?? '').toLowerCase()
  if (EXPIRED_STATUSES.has(status)) return { bound: false, phase: 'expired', status: rawStatus ?? 'expired' }
  if (UNBOUND_STATUSES.has(status)) return { bound: false, phase: 'unbound', status: rawStatus ?? 'unbound' }
  if (validFlag === false) return { bound: false, phase: 'expired', status: rawStatus ?? 'expired' }
  if (typeof boundFlag === 'boolean') {
    if (boundFlag) return { bound: true, phase: 'bound', status: rawStatus ?? 'bound' }
    return { bound: false, phase: 'unbound', status: rawStatus ?? 'unbound' }
  }
  if (BOUND_STATUSES.has(status)) return { bound: true, phase: 'bound', status: rawStatus ?? 'active' }
  if (hasIdentity) return { bound: true, phase: 'bound', status: rawStatus ?? 'active' }
  return { bound: false, phase: 'unbound', status: rawStatus ?? 'unbound' }
}

export function unboundEcombusBinding(): EcombusBindingState {
  return { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
}

/**
 * Normalize any accepted pengbao-data binding payload into the desktop view.
 * All field aliases are centralized here so the parallel backend work only
 * needs this adapter updated once its final payload shape lands.
 */
export function normalizeEcombusBinding(payload: unknown): EcombusBindingState {
  if (payload === undefined || payload === null) return unboundEcombusBinding()
  const record = bindingRecord(payload)
  if (record === undefined) return unboundEcombusBinding()
  const boundFlag = typeof record.bound === 'boolean' ? record.bound : undefined
  const validFlag = typeof record.valid === 'boolean' ? record.valid : undefined
  const rawStatus = firstText(firstField(record, ['status', 'state']))
  const userRecord = recordOf(record.user)
  const orgRecord = recordOf(record.org) ?? recordOf(record.organization)
  const scopeRecord = recordOf(record.scope)
  const ecombusUserId = firstText(
    firstField(record, ['ecombus_user_id', 'ecombusUserId', 'user_id', 'userId']),
    userRecord === undefined ? undefined : firstField(userRecord, ['id', 'user_id', 'userId']),
    userRecord === undefined ? undefined : userRecord.ecombus_user_id
  )
  const ecombusUsername = firstText(
    firstField(record, ['ecombus_username', 'ecombusUsername', 'username', 'name']),
    userRecord === undefined ? undefined : firstField(userRecord, ['username', 'name', 'display_name', 'displayName', 'nickname'])
  )
  const orgId = firstText(
    firstField(record, ['org_id', 'orgId', 'organization_id', 'organizationId']),
    orgRecord === undefined ? undefined : firstField(orgRecord, ['id', 'org_id', 'orgId'])
  )
  const orgName = firstText(
    firstField(record, ['org_name', 'orgName', 'organization_name', 'organizationName', 'org_title']),
    orgRecord === undefined ? undefined : firstField(orgRecord, ['name', 'title'])
  )
  const rawShops = firstField(record, [
    'shop_scope', 'shopScope', 'shops', 'authorized_shops', 'authorizedShops',
    'store_scope', 'storeScope', 'stores'
  ]) ?? (scopeRecord === undefined ? undefined : firstField(scopeRecord, ['shops', 'stores', 'shop_scope', 'shopScope']))
  const rawShopIds = firstField(record, ['shop_ids', 'shopIds'])
  const shops = normalizeShops(rawShops, rawShopIds)
  const hasIdentity = ecombusUserId !== undefined || ecombusUsername !== undefined || orgId !== undefined || shops.length > 0
  const { bound, phase, status } = classify(rawStatus, boundFlag, validFlag, hasIdentity)
  const updatedAt = firstText(firstField(record, [
    'updated_at', 'updatedAt', 'bound_at', 'boundAt', 'verified_at', 'verifiedAt', 'created_at', 'createdAt'
  ]))
  const lastSyncedAt = firstText(firstField(record, [
    'last_synced_at', 'lastSyncedAt', 'synced_at', 'syncedAt', 'verified_at', 'verifiedAt',
    'refreshed_at', 'refreshedAt'
  ]))
  const provider = firstText(firstField(record, ['provider']))
  const responseBusinessLine = firstText(firstField(record, ['business_line', 'businessLine']))
  return {
    bound,
    phase,
    status,
    ...(ecombusUserId === undefined ? {} : { ecombusUserId }),
    ...(ecombusUsername === undefined ? {} : { ecombusUsername }),
    ...(orgId === undefined ? {} : { orgId }),
    ...(orgName === undefined ? {} : { orgName }),
    shops,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(lastSyncedAt === undefined ? {} : { lastSyncedAt }),
    ...(provider === undefined ? {} : { provider }),
    ...(responseBusinessLine === undefined ? {} : { businessLine: responseBusinessLine })
  }
}

function validateAccessToken(value: unknown, businessLine: EcombusBusinessLine): string {
  const name = ecombusBusinessLabel(businessLine)
  const sp = ecombusBusinessSpacing(businessLine)
  if (typeof value !== 'string') throw new EcombusBindingApiError(`请填写${sp}${name}${sp}访问令牌。`)
  const trimmed = value.trim()
  if (trimmed === '') throw new EcombusBindingApiError(`请填写${sp}${name}${sp}访问令牌。`)
  if (trimmed.length > ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH) throw new EcombusBindingApiError(`${name}${sp}访问令牌过长。`)
  if (/[\s\u0000-\u001f\u007f]/u.test(trimmed)) throw new EcombusBindingApiError(`${name}${sp}访问令牌格式不正确。`)
  return trimmed
}

export function createPengbaoEcombusBindingClient(options: PengbaoEcombusBindingClientOptions): PengbaoEcombusBindingClient {
  const businessLine = resolveBusinessLine(options.businessLine)
  const origin = (options.baseUrl ?? ECOMMBUS_DATA_SERVER_URL).replace(/\/+$/u, '')
  const upstreamFetch = options.fetch ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let token = options.token

  /** Ecombus keeps the default (query-free) URLs; utoper always selects its line. */
  function pathFor(path: string): string {
    if (businessLine === 'ecombus') return path
    const separator = path.includes('?') ? '&' : '?'
    return `${path}${separator}${ECOMMBUS_BUSINESS_LINE_FIELD}=${encodeURIComponent(businessLine)}`
  }

  function currentToken(): string {
    if (typeof token !== 'string' || token.trim() === '' || /[\r\n]/u.test(token)) {
      throw new EcombusBindingApiError('鹏宝账号登录已失效，请重新登录后再试。', 401)
    }
    return token
  }

  async function requestRaw(
    path: string,
    init: { method?: string, body?: unknown, allowNotFound?: boolean } = {}
  ): Promise<Response | undefined> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${currentToken()}`,
      Accept: 'application/json'
    }
    let body: string | undefined
    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(init.body)
    }
    let response: Response
    try {
      response = await upstreamFetch(`${origin}${ECOMMBUS_API_PREFIX}${path}`, {
        method: init.method ?? 'GET',
        headers,
        ...(body === undefined ? {} : { body }),
        redirect: 'error',
        credentials: 'omit',
        signal: AbortSignal.timeout(timeoutMs)
      })
    } catch (error) {
      if (error instanceof EcombusBindingApiError) throw error
      const name = error instanceof Error ? error.name : ''
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new EcombusBindingApiError('ecombus 绑定请求超时，请稍后重试。')
      }
      throw new EcombusBindingApiError('无法连接鹏宝数智服务，请检查网络后重试。')
    }
    if (response.status === 404 && init.allowNotFound === true) return undefined
    if (!response.ok) {
      let text = ''
      try { text = await response.text() } catch { /* Keep the status-only message. */ }
      throw new EcombusBindingApiError(ecombusBindingErrorMessage(response.status, text, businessLine), response.status)
    }
    return response
  }

  async function readPayload(response: Response | undefined): Promise<unknown> {
    if (response === undefined) return undefined
    const text = await response.text()
    if (text.trim() === '') return undefined
    try {
      return JSON.parse(text) as unknown
    } catch {
      throw new EcombusBindingApiError('ecombus 绑定服务返回了无法解析的数据。', response.status)
    }
  }

  async function stateFrom(payload: unknown, response: Response | undefined): Promise<EcombusBindingState> {
    if (payload === undefined || payload === null) return getBinding()
    const record = bindingRecord(payload)
    if (record === undefined || !hasBindingFields(record)) return getBinding()
    const normalized = normalizeEcombusBinding(payload)
    // Bind/refresh endpoints may return only `{ ok: true }`-style envelopes or
    // a partial record; re-read the canonical binding state when the payload
    // did not settle a bound or expired state.
    if (normalized.bound || normalized.phase === 'expired') return normalized
    if (response?.status === 204) return getBinding()
    return normalized
  }

  async function getBinding(): Promise<EcombusBindingState> {
    const response = await requestRaw(pathFor('/binding'), { method: 'GET', allowNotFound: true })
    if (response === undefined) return unboundEcombusBinding()
    return normalizeEcombusBinding(await readPayload(response))
  }

  return {
    businessLine,
    updateToken(next: string) { token = next },
    getBinding,
    async bind(accessToken: string) {
      const checked = validateAccessToken(accessToken, businessLine)
      const response = await requestRaw('/bind', {
        method: 'POST',
        body: {
          [ECOMMBUS_BIND_TOKEN_FIELD]: checked,
          [ECOMMBUS_BUSINESS_LINE_FIELD]: businessLine
        }
      })
      return stateFrom(await readPayload(response), response)
    },
    async refreshBinding() {
      const response = await requestRaw(pathFor('/binding/refresh'), {
        method: 'POST',
        body: businessLine === 'ecombus' ? {} : { [ECOMMBUS_BUSINESS_LINE_FIELD]: businessLine }
      })
      return stateFrom(await readPayload(response), response)
    },
    async unbind() {
      const response = await requestRaw(pathFor('/binding'), { method: 'DELETE' })
      const payload = await readPayload(response)
      if (payload === undefined || payload === null) return unboundEcombusBinding()
      return normalizeEcombusBinding(payload)
    }
  }
}
