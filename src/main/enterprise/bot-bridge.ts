import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { PENGBAO_PRODUCT } from './config'

const MAX_LEASES = 8
const DEFAULT_MAX_BODY_BYTES = 1_048_576
const DEFAULT_TIMEOUT_MS = 90_000
const APPROVAL_TTL_MS = 3_600_000
const MAX_LEDGER_ENTRIES = 200
const DEFAULT_DATA_BASE_URL = 'https://data.ecombus.net'
const DEFAULT_OPENWEBUI_BASE_URL = PENGBAO_PRODUCT.serverUrl
const LOOPBACK_HOST = /^(127\.0\.0\.1|\[::1\]):\d{1,5}$/u
const PAGE_ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/u
const APPROVAL_ID = /^[A-Za-z0-9_-]{1,128}$/u
const REPORT_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/u
const CONTROL = /[\u0000-\u001f\u007f]/u

export type BotBridgeTeam = { id: string, name?: string }

export interface BotBridgeIdentity {
  id: string
  name: string
  teams: BotBridgeTeam[]
  isAdmin: boolean
}

export interface BotBridgeLease {
  contractVersion: 1
  baseUrl: string
  capabilityToken: string
  revoke(): void
}

export interface BotBridgeOptions {
  getJwt: () => string | undefined
  getIdentity: () => BotBridgeIdentity | undefined
  fetch?: typeof fetch
  dataBaseUrl?: string
  openWebuiBaseUrl?: string
  onNotify?: (payload: Record<string, unknown>) => void | Promise<void>
  onApprovalRequest?: (approval: Record<string, unknown>) => void | Promise<void>
  now?: () => number
  approvalTtlMs?: number
  maxBodyBytes?: number
  timeoutMs?: number
  allowedAuthority?: string | (() => string)
}

export interface BotBridgeService {
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>
  createLease(accountId?: string): BotBridgeLease
  stop(): Promise<void>
}

type AbortReason = 'timeout' | 'revoked' | 'downstream'

class BotBridgeFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'BotBridgeFailure'
  }
}

interface WebpageSnapshot {
  url: string
  visibility: string
  permissionHash: string
  versionId: string
  revision: number | undefined
  teamId: string | undefined
}

interface PageUpdateAuthorization {
  approvalId: string
  taskId: string
  runId: string
  pageId: string
  ownerId: string
  teamIds: string[]
  isAdmin: boolean
  proposal: {
    title?: string
    summary?: string
    asOf?: string | null
    thresholdPp?: number | null
  }
  target: WebpageSnapshot
  createdAt: number
  expiresAt: number
  status: 'pending' | 'applying' | 'applied' | 'expired' | 'failed' | 'revoked'
  contentHash: string | null
  attempts: number
  receipt: Record<string, unknown> | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function cleanText(value: unknown, max = 512): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.replace(/[\u0000-\u001f\u007f]+/gu, ' ').replace(/\s+/gu, ' ').trim()
  if (text === '') return undefined
  return text.length > max ? `${text.slice(0, max)}...` : text
}

function sha256Hex(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex')
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

function fixedBaseUrl(raw: string, label: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error(`Invalid ${label} URL`)
  }
  const hostname = parsed.hostname.toLowerCase()
  const loopback = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
  const secure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopback)
  if (!secure || parsed.hostname === '' || parsed.username !== '' || parsed.password !== '' || parsed.search !== '' || parsed.hash !== '') {
    throw new Error(`Invalid ${label} URL`)
  }
  return parsed.toString().replace(/\/+$/u, '')
}

function normalizedIdentity(raw: BotBridgeIdentity | undefined): BotBridgeIdentity | undefined {
  if (!isRecord(raw)) return undefined
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (id === '') return undefined
  const teams = Array.isArray(raw.teams)
    ? raw.teams
      .filter(team => isRecord(team) && typeof team.id === 'string' && team.id.trim() !== '')
      .slice(0, 200)
      .map(team => ({ id: team.id.trim(), ...(typeof team.name === 'string' ? { name: team.name } : {}) }))
    : []
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : id,
    teams,
    isAdmin: raw.isAdmin === true
  }
}

function teamIdsOf(identity: BotBridgeIdentity): string[] {
  return [...new Set(identity.teams.map(team => team.id))].sort()
}

function sameStringSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  return left.every((value, index) => value === right[index])
}

function normalizeThreshold(value: unknown, fallback = 2): number {
  const raw = value === undefined || value === null ? fallback : value
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0.1 || raw > 100) {
    throw new BotBridgeFailure(400, 'invalid-arguments', '退款巡检阈值无效')
  }
  return raw
}

function ordersOf(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value
  if (!isRecord(value)) return undefined
  const candidate = value.orders ?? value.count ?? value.value
  return typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0 ? candidate : undefined
}

function readGrantList(page: Record<string, unknown>): Record<string, unknown>[] {
  const direct = page.access_grants
  if (Array.isArray(direct)) return direct.filter(isRecord)
  if (isRecord(page.resource) && isRecord(page.resource.permissions) && Array.isArray(page.resource.permissions.access_grants)) {
    return (page.resource.permissions.access_grants as unknown[]).filter(isRecord)
  }
  return []
}

function readPublicLink(page: Record<string, unknown>): Record<string, unknown> {
  if (isRecord(page.public)) return page.public
  if (isRecord(page.resource) && isRecord(page.resource.permissions) && isRecord(page.resource.permissions.public_link)) {
    return page.resource.permissions.public_link
  }
  return {}
}

function webpagePermissionHash(page: Record<string, unknown>, url: string): { permissionHash: string, visibility: string } {
  const grants = readGrantList(page)
    .map(item => ({
      principal_type: String(item.principal_type ?? item.type ?? ''),
      principal_id: String(item.principal_id ?? item.id ?? ''),
      permission: String(item.permission ?? '')
    }))
    .sort((left, right) => (
      left.principal_type.localeCompare(right.principal_type)
      || left.principal_id.localeCompare(right.principal_id)
      || left.permission.localeCompare(right.permission)
    ))
  const publicLink = readPublicLink(page)
  const visibility = typeof page.visibility === 'string' && page.visibility !== '' ? page.visibility : 'private'
  const snapshot = {
    url,
    visibility,
    public: {
      enabled: Boolean(publicLink.enabled),
      active: Boolean(publicLink.active),
      expires_at: publicLink.expires_at ?? null,
      has_password: Boolean(publicLink.has_password)
    },
    access_grants_hash: sha256Hex(JSON.stringify(grants)),
    access_grants_count: grants.length
  }
  return { permissionHash: sha256Hex(JSON.stringify(snapshot)), visibility }
}

function pageTeamId(page: Record<string, unknown>): string | undefined {
  for (const key of ['team_id', 'teamId', 'owner_team_id']) {
    const value = page[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return undefined
}

function webpageSnapshot(page: Record<string, unknown>): WebpageSnapshot {
  if (page.write_access !== true) {
    throw new BotBridgeFailure(403, 'target_forbidden', '当前账号没有目标网页的写权限')
  }
  const versionId = typeof page.version_id === 'string' && page.version_id.trim() !== '' ? page.version_id.trim() : ''
  if (versionId === '') throw new BotBridgeFailure(502, 'target-invalid', '目标网页缺少版本标识')
  const url = typeof page.url === 'string' && page.url !== '' ? page.url : ''
  const { permissionHash, visibility } = webpagePermissionHash(page, url)
  const revision = typeof page.revision === 'number' && Number.isFinite(page.revision) ? page.revision : undefined
  return {
    url,
    visibility,
    permissionHash,
    versionId,
    revision,
    teamId: pageTeamId(page)
  }
}

function renderSafeReportHtml(content: Record<string, unknown>): string {
  const title = typeof content.title === 'string' ? content.title.trim() : ''
  const markdown = typeof content.markdown === 'string' ? content.markdown : ''
  const escape = (text: string): string => text
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;')
  const lines = markdown.split(/\r?\n/u)
  const body: string[] = []
  let listOpen = false
  const closeList = (): void => {
    if (listOpen) {
      body.push('</ul>')
      listOpen = false
    }
  }
  for (const rawLine of lines) {
    const line = rawLine.trimEnd()
    if (line.startsWith('## ')) {
      closeList()
      body.push(`<h2>${escape(line.slice(3).trim())}</h2>`)
    } else if (line.startsWith('# ')) {
      closeList()
      body.push(`<h1>${escape(line.slice(2).trim())}</h1>`)
    } else if (/^\s*[-*]\s+/u.test(line)) {
      if (!listOpen) {
        body.push('<ul>')
        listOpen = true
      }
      body.push(`<li>${escape(line.replace(/^\s*[-*]\s+/u, ''))}</li>`)
    } else if (line.trim() === '') {
      closeList()
    } else {
      closeList()
      body.push(`<p>${escape(line)}</p>`)
    }
  }
  closeList()
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escape(title)}</title></head><body>${body.join('')}</body></html>`
}

function safeUpstreamDetail(raw: string): { code?: string, message?: string } {
  if (raw === '' || raw.length > 65_536) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (!isRecord(parsed)) return {}
  const detail = parsed.detail
  if (typeof detail === 'string') return { message: cleanText(detail, 240) }
  if (isRecord(detail)) {
    return {
      code: cleanText(detail.code, 96),
      message: cleanText(detail.message, 240) ?? cleanText(detail.detail, 240)
    }
  }
  return { message: cleanText(parsed.message, 240) }
}

export function createBotBridgeService(options: BotBridgeOptions): BotBridgeService {
  const upstreamFetch = options.fetch ?? fetch
  const dataBaseUrl = fixedBaseUrl(options.dataBaseUrl ?? DEFAULT_DATA_BASE_URL, 'Pengbao data')
  const openWebuiBaseUrl = fixedBaseUrl(options.openWebuiBaseUrl ?? DEFAULT_OPENWEBUI_BASE_URL, 'Open WebUI')
  const now = options.now ?? (() => Date.now())
  const approvalTtlMs = options.approvalTtlMs ?? APPROVAL_TTL_MS
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  if (!Number.isSafeInteger(approvalTtlMs) || approvalTtlMs <= 0) throw new Error('Invalid bot bridge approval TTL')
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) throw new Error('Invalid bot bridge body limit')
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) throw new Error('Invalid bot bridge timeout')

  type Lease = {
    credential: Buffer
    accountId: string | undefined
    active: Set<() => void>
    revoked: boolean
  }
  const leases = new Set<Lease>()
  const ledger = new Map<string, PageUpdateAuthorization>()
  let stopped = false

  function currentAuthority(): string | undefined {
    const value = typeof options.allowedAuthority === 'function' ? options.allowedAuthority() : options.allowedAuthority
    return typeof value === 'string' && value.length > 0 ? value : undefined
  }

  function revokeLease(lease: Lease): void {
    if (lease.revoked) return
    lease.revoked = true
    lease.credential.fill(0)
    leases.delete(lease)
    for (const abortOperation of lease.active) abortOperation()
  }

  function createLease(accountId?: string): BotBridgeLease {
    if (stopped) throw new Error('Bot bridge is stopped')
    if (leases.size >= MAX_LEASES) throw new Error('Too many bot bridge leases')
    const capabilityToken = randomBytes(32).toString('base64url')
    const lease: Lease = {
      credential: Buffer.from(`Bearer ${capabilityToken}`),
      accountId: typeof accountId === 'string' && accountId.trim() !== '' ? accountId.trim() : undefined,
      active: new Set(),
      revoked: false
    }
    leases.add(lease)
    const authority = currentAuthority() ?? '127.0.0.1'
    return {
      contractVersion: 1,
      baseUrl: `http://${authority}/bot-bridge`,
      capabilityToken,
      revoke: () => revokeLease(lease)
    }
  }

  function ok(res: ServerResponse, value: unknown): void {
    if (res.writableEnded || res.destroyed) return
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
    res.end(JSON.stringify({ ok: true, value }))
  }

  function fail(res: ServerResponse, status: number, code: string, message: string, details?: Record<string, unknown>): void {
    if (res.writableEnded || res.destroyed) return
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'connection': 'close', 'x-content-type-options': 'nosniff' })
    res.end(JSON.stringify({ ok: false, error: { code, message, ...(details === undefined ? {} : { details }) } }))
  }

  function readBody(req: IncomingMessage): Promise<Buffer> {
    const declared = req.headers['content-length']
    if (declared !== undefined) {
      if (!/^\d+$/u.test(declared) || Number(declared) > maxBodyBytes) {
        return Promise.reject(new BotBridgeFailure(413, 'request-too-large', '请求内容过大'))
      }
    }
    if (req.headers['content-encoding'] !== undefined) {
      return Promise.reject(new BotBridgeFailure(415, 'unsupported-encoding', '不支持的请求编码'))
    }
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = []
      let size = 0
      let settled = false
      const done = (finish: () => void) => {
        if (settled) return
        settled = true
        req.off('data', onData)
        req.off('end', onEnd)
        req.off('error', onError)
        finish()
      }
      const onData = (chunk: Buffer) => {
        size += chunk.length
        if (size > maxBodyBytes) {
          req.pause()
          done(() => reject(new BotBridgeFailure(413, 'request-too-large', '请求内容过大')))
          return
        }
        chunks.push(chunk)
      }
      const onEnd = () => done(() => resolve(Buffer.concat(chunks, size)))
      const onError = () => done(() => reject(new BotBridgeFailure(400, 'request-aborted', '请求已中断')))
      req.on('data', onData)
      req.once('end', onEnd)
      req.once('error', onError)
    })
  }

  async function upstreamJson(
    url: string,
    init: { method: 'GET' | 'POST', jwt: string, body?: unknown, timeoutMs?: number, subject: string }
  ): Promise<Record<string, unknown>> {
    let response: Response
    try {
      response = await upstreamFetch(url, {
        method: init.method,
        redirect: 'error',
        credentials: 'omit',
        headers: {
          authorization: `Bearer ${init.jwt}`,
          accept: 'application/json',
          ...(init.body === undefined ? {} : { 'content-type': 'application/json' })
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        signal: AbortSignal.timeout(init.timeoutMs ?? timeoutMs)
      })
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new BotBridgeFailure(504, 'service-timeout', `${init.subject}响应超时，请稍后重试`)
      }
      throw new BotBridgeFailure(502, 'service-unavailable', `无法连接${init.subject}，请检查网络后重试`)
    }
    let text = ''
    try {
      text = await response.text()
    } catch {
      text = ''
    }
    if (!response.ok) {
      const detail = safeUpstreamDetail(text)
      const code = detail.code
      if (response.status === 400) {
        throw new BotBridgeFailure(400, code ?? 'bad-request', detail.message ?? `${init.subject}拒绝了该请求`, code ? { upstreamCode: code } : undefined)
      }
      if (response.status === 401) throw new BotBridgeFailure(401, 'account-unauthorized', '鹏宝账号登录状态已失效，请重新登录后再试')
      if (response.status === 403) throw new BotBridgeFailure(403, 'permission-denied', detail.message ?? '当前账号无权执行该操作', code ? { upstreamCode: code } : undefined)
      if (response.status === 404) throw new BotBridgeFailure(404, 'not-found', detail.message ?? `${init.subject}中未找到目标资源`, code ? { upstreamCode: code } : undefined)
      if (response.status === 429) throw new BotBridgeFailure(429, 'quota-exceeded', detail.message ?? '额度不足或请求过于频繁，请稍后重试', code ? { upstreamCode: code } : undefined)
      if (response.status === 409 || response.status === 410 || response.status === 422) {
        const fallbackCode = response.status === 422 ? 'invalid-arguments' : response.status === 410 ? 'upstream-expired' : 'upstream-conflict'
        throw new BotBridgeFailure(response.status, code ?? fallbackCode, detail.message ?? `${init.subject}拒绝了该请求`, code ? { upstreamCode: code } : undefined)
      }
      throw new BotBridgeFailure(502, 'service-unavailable', `${init.subject}暂时不可用，请稍后重试`)
    }
    if (text === '') throw new BotBridgeFailure(502, 'invalid-response', `${init.subject}返回了空响应`)
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new BotBridgeFailure(502, 'invalid-response', `${init.subject}返回了无法解析的数据`)
    }
    if (!isRecord(parsed)) throw new BotBridgeFailure(502, 'invalid-response', `${init.subject}返回了无效数据`)
    return parsed
  }

  async function fetchWebpage(pageId: string, jwt: string): Promise<Record<string, unknown>> {
    if (!PAGE_ID.test(pageId)) throw new BotBridgeFailure(400, 'invalid-arguments', '绑定的网页 ID 无效')
    return upstreamJson(`${openWebuiBaseUrl}/api/v1/webpages/${encodeURIComponent(pageId)}`, {
      method: 'GET',
      jwt,
      subject: '网页授权服务'
    })
  }

  function pruneLedger(): void {
    const current = now()
    for (const [id, entry] of ledger) {
      if (entry.status === 'expired' || current > entry.expiresAt + 60_000) ledger.delete(id)
    }
    while (ledger.size > MAX_LEDGER_ENTRIES) {
      const oldest = ledger.keys().next().value
      if (oldest === undefined) break
      ledger.delete(oldest)
    }
  }

  async function resolveProject(jwt: string): Promise<{ project?: { slug: string, id?: string }, pending?: { ready: false, reason: string } }> {
    const tools = await upstreamJson(`${dataBaseUrl}/api/v1/bot/tools`, {
      method: 'GET',
      jwt,
      subject: '数智服务'
    })
    const context = isRecord(tools.context) ? tools.context : {}
    const projects = (Array.isArray(context.projects) ? context.projects : [])
      .filter(isRecord)
      .map(project => ({
        id: typeof project.id === 'string' ? project.id : '',
        slug: typeof project.slug === 'string' ? project.slug : '',
        name: typeof project.name === 'string' ? project.name : '',
        ecombusScoped: project.ecombus_scoped === true
      }))
      .filter(project => project.id !== '' || project.slug !== '')
    const ecombus = isRecord(context.ecombus) ? context.ecombus : undefined
    if (ecombus !== undefined && ecombus.valid !== true) {
      const reason = ecombus.bound === true ? 'ecombus_binding_invalid' : 'ecombus_binding_required'
      return { pending: { ready: false, reason } }
    }
    const tool = (Array.isArray(tools.tools) ? tools.tools : [])
      .filter(isRecord)
      .find(item => item.id === 'refund.inspect')
    if (tool !== undefined && tool.available === false) {
      const reason = typeof tool.unavailable_reason === 'string' && tool.unavailable_reason !== ''
        ? tool.unavailable_reason
        : 'permission-denied'
      return { pending: { ready: false, reason } }
    }
    if (projects.length === 0) return { pending: { ready: false, reason: 'no-project-access' } }
    const scoped = projects.filter(project => project.ecombusScoped)
    if (scoped.length === 1) return { project: scoped[0] }
    if (projects.length === 1) return { project: projects[0] }
    throw new BotBridgeFailure(409, 'project-ambiguous', '当前账号可访问多个项目，无法自动确定退款巡检项目，请在数智侧配置巡检项目')
  }

  async function dataSnapshot(input: Record<string, unknown>, jwt: string): Promise<Record<string, unknown>> {
    const definition = isRecord(input.definition) ? input.definition : undefined
    const binding = isRecord(input.binding) ? input.binding : undefined
    if (definition === undefined) throw new BotBridgeFailure(400, 'invalid-arguments', '缺少业务任务定义')
    // Only the official refund-inspection evaluator is backed by pengbao-data's
    // refund-inspections endpoint. Other evaluators (e.g. custom metric-threshold)
    // have no generic {current,previous} data contract here; reject explicitly
    // instead of returning a refund-shaped snapshot that the runtime would parse
    // as generic metric rows.
    const evaluator = typeof definition.evaluator === 'string' ? definition.evaluator.trim() : ''
    const refundDefinition = evaluator === ''
      ? definition.id === 'refund-inspection'
      : evaluator === 'refund-inspection'
    if (!refundDefinition) {
      throw new BotBridgeFailure(422, 'unsupported_evaluator', '桌面数智快照桥接仅支持退款巡检业务任务')
    }
    const thresholdPp = normalizeThreshold(
      binding?.thresholdPp,
      normalizeThreshold(isRecord(definition.thresholds) ? definition.thresholds.default : undefined)
    )
    const resolved = await resolveProject(jwt)
    if (resolved.pending !== undefined) return resolved.pending
    const project = resolved.project!
    const projectRef = project.slug !== '' ? project.slug : project.id!
    const run = await upstreamJson(`${dataBaseUrl}/api/v1/bot/refund-inspections/run`, {
      method: 'POST',
      jwt,
      body: {
        project: projectRef,
        source: { type: 'semantic_model' },
        thresholds: {
          pp_change_abs: thresholdPp,
          calibre_pp_change_abs: {
            pre_shipment: thresholdPp,
            post_shipment: thresholdPp,
            total: thresholdPp
          }
        },
        create_draft: false
      },
      timeoutMs: Math.max(timeoutMs, 60_000),
      subject: '数智服务'
    })
    const result = isRecord(run.result) ? run.result : run
    const status = typeof result.status === 'string' ? result.status : ''
    const source = isRecord(result.source) ? result.source : (isRecord(run.source) ? run.source : {})
    const asOf = typeof source.updated_at === 'string'
      ? source.updated_at
      : typeof source.data_updated_at === 'string'
        ? source.data_updated_at
        : typeof source.captured_at === 'string'
          ? source.captured_at
          : undefined
    const scope = {
      ...(typeof result.business_date === 'string' ? { date: result.business_date } : {}),
      ...(typeof result.timezone === 'string' ? { timeZone: result.timezone } : {})
    }
    if (status === 'data_delayed' || status === 'missing_day') {
      return { ready: false, reason: status, ...(asOf !== undefined ? { asOf } : {}), scope }
    }
    if (typeof source.availability === 'string' && source.availability !== 'available') {
      return { ready: false, reason: `data-${source.availability}`, ...(asOf !== undefined ? { asOf } : {}), scope }
    }
    if (asOf === undefined || !Number.isFinite(Date.parse(asOf))) {
      return { ready: false, reason: 'snapshot-timestamp-unavailable', scope }
    }
    if (result.comparison_data_present === false || (isRecord(result.comparison) && result.comparison.available === false)) {
      return { ready: false, reason: 'comparison-data-unavailable', asOf, scope }
    }
    const calibres = isRecord(result.calibres) ? result.calibres : undefined
    const before = calibres !== undefined && isRecord(calibres.pre_shipment) ? calibres.pre_shipment : undefined
    const after = calibres !== undefined && isRecord(calibres.post_shipment) ? calibres.post_shipment : undefined
    if (before === undefined || after === undefined) {
      throw new BotBridgeFailure(502, 'invalid-snapshot', '数智退款巡检结果缺少发货前/发货后分阶段数据')
    }
    // Pre-shipment uses paid orders; post-shipment uses the data-returned
    // delivered-order denominator. Keep both denominators in the legacy snapshot
    // instead of silently reusing paidOrders for the post-shipment rate.
    const paidOrders = ordersOf(before.denominator)
    const deliveredOrders = ordersOf(after.denominator)
    const beforeRefunds = ordersOf(before.numerator)
    const afterRefunds = ordersOf(after.numerator)
    const previousBefore = isRecord(before.previous) ? before.previous : undefined
    const previousAfter = isRecord(after.previous) ? after.previous : undefined
    if (paidOrders === undefined || deliveredOrders === undefined || beforeRefunds === undefined || afterRefunds === undefined ||
      previousBefore === undefined || previousAfter === undefined) {
      throw new BotBridgeFailure(502, 'invalid-snapshot', '数智退款巡检结果缺少分阶段分母或单量数据')
    }
    if (previousBefore.available === false || previousAfter.available === false) {
      return { ready: false, reason: 'comparison-data-unavailable', asOf, scope }
    }
    const lastPaid = ordersOf(previousBefore.denominator)
    const lastDelivered = ordersOf(previousAfter.denominator)
    const lastBefore = ordersOf(previousBefore.numerator)
    const lastAfter = ordersOf(previousAfter.numerator)
    if (lastPaid === undefined || lastDelivered === undefined || lastBefore === undefined || lastAfter === undefined) {
      throw new BotBridgeFailure(502, 'invalid-snapshot', '数智退款巡检结果缺少上周同日分阶段数据')
    }
    const causes = Array.isArray(result.causes)
      ? result.causes.filter(item => isRecord(item) && typeof item.text === 'string' && item.text.trim() !== '')
        .slice(0, 10)
        .map(item => ({
          ...(typeof item.stage === 'string' ? { stage: item.stage } : {}),
          text: String(item.text)
        }))
      : []
    return {
      ready: true,
      asOf,
      scope,
      rows: [{
        dimension: '全店',
        paidOrders,
        deliveredOrders,
        beforeShipmentRefunds: beforeRefunds,
        afterShipmentRefunds: afterRefunds,
        lastWeekSameDay: {
          paidOrders: lastPaid,
          deliveredOrders: lastDelivered,
          beforeShipmentRefunds: lastBefore,
          afterShipmentRefunds: lastAfter
        }
      }],
      ...(causes.length > 0 ? { causes } : {})
    }
  }

  async function dataInspect(input: Record<string, unknown>, jwt: string): Promise<Record<string, unknown>> {
    const definition = isRecord(input.definition) ? input.definition : undefined
    if (definition === undefined) throw new BotBridgeFailure(422, 'invalid_arguments', '缺少业务任务定义')
    if (input.binding !== undefined && input.binding !== null && !isRecord(input.binding)) {
      throw new BotBridgeFailure(422, 'invalid_arguments', '业务任务绑定格式无效')
    }
    if (input.dryRun !== undefined && typeof input.dryRun !== 'boolean') {
      throw new BotBridgeFailure(422, 'invalid_arguments', 'dryRun 必须是布尔值')
    }
    if (typeof definition.evaluator === 'string' && definition.evaluator !== '' && definition.evaluator !== 'refund-inspection') {
      throw new BotBridgeFailure(422, 'unsupported_evaluator', '数智桥接当前仅支持退款巡检业务任务')
    }
    const binding = isRecord(input.binding) ? input.binding : undefined
    const dryRun = input.dryRun === true
    const thresholdPp = normalizeThreshold(
      binding?.thresholdPp,
      normalizeThreshold(isRecord(definition.thresholds) ? definition.thresholds.default : undefined)
    )
    let webpageId: string | undefined
    const rawWebpage = binding?.webpageId ?? binding?.webpage_id
    if (rawWebpage !== undefined && rawWebpage !== null && rawWebpage !== '') {
      const candidate = typeof rawWebpage === 'string' ? rawWebpage.trim() : ''
      if (!PAGE_ID.test(candidate)) throw new BotBridgeFailure(422, 'invalid_arguments', '绑定的网页 ID 无效')
      webpageId = candidate
    }
    const resolved = await resolveProject(jwt)
    if (resolved.pending !== undefined) {
      const reason = resolved.pending.reason
      if (reason === 'ecombus_binding_required' || reason === 'ecombus_binding_invalid') {
        throw new BotBridgeFailure(403, reason, '当前账号尚未绑定有效的数智电商数据权限')
      }
      if (reason === 'no-project-access' || reason === 'permission-denied') {
        throw new BotBridgeFailure(403, 'permission-denied', '当前账号无权运行退款巡检')
      }
      throw new BotBridgeFailure(403, reason, '当前账号无法使用数智退款巡检')
    }
    const project = resolved.project!
    const projectRef = project.slug !== '' ? project.slug : project.id!
    const createDraft = !dryRun && webpageId !== undefined
    return upstreamJson(`${dataBaseUrl}/api/v1/bot/refund-inspections/run`, {
      method: 'POST',
      jwt,
      body: {
        project: projectRef,
        source: { type: 'semantic_model' },
        thresholds: {
          pp_change_abs: thresholdPp,
          calibre_pp_change_abs: {
            pre_shipment: thresholdPp,
            post_shipment: thresholdPp,
            total: thresholdPp
          }
        },
        create_draft: createDraft,
        report_target_resource_id: createDraft ? webpageId : null,
        evidence_limit: 20
      },
      timeoutMs: Math.max(timeoutMs, 60_000),
      subject: '数智服务'
    })
  }

  function requireReportId(raw: Record<string, unknown>, field: string, label: string): string {
    const value = raw[field]
    const id = typeof value === 'string' ? value.trim() : ''
    if (id === '' || !REPORT_ID.test(id)) throw new BotBridgeFailure(422, 'invalid_arguments', `${label}无效`)
    return id
  }

  function rejectUnknownReportFields(raw: Record<string, unknown>, allowed: readonly string[]): void {
    if (!Object.keys(raw).every(key => allowed.includes(key))) {
      throw new BotBridgeFailure(422, 'invalid_arguments', '报告审批请求包含不支持的字段')
    }
  }

  async function reportSubmit(input: Record<string, unknown>, jwt: string): Promise<Record<string, unknown>> {
    rejectUnknownReportFields(input, ['draftId', 'expiresInSeconds', 'note'])
    const draftId = requireReportId(input, 'draftId', '报告草稿 ID ')
    const payload: Record<string, unknown> = {}
    if (input.expiresInSeconds !== undefined) {
      if (typeof input.expiresInSeconds !== 'number' || !Number.isInteger(input.expiresInSeconds) ||
        input.expiresInSeconds < 60 || input.expiresInSeconds > 86_400) {
        throw new BotBridgeFailure(422, 'invalid_arguments', '审批有效期无效')
      }
      payload.expires_in_seconds = input.expiresInSeconds
    }
    if (input.note !== undefined) {
      if (typeof input.note !== 'string' || input.note.length > 1000 ||
        /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(input.note)) {
        throw new BotBridgeFailure(422, 'invalid_arguments', '审批说明无效')
      }
      const note = input.note.trim()
      if (note !== '') payload.note = note
    }
    return upstreamJson(`${dataBaseUrl}/api/v1/bot/report-drafts/${encodeURIComponent(draftId)}/submit`, {
      method: 'POST',
      jwt,
      body: payload,
      subject: '数智服务'
    })
  }

  async function reportGet(input: Record<string, unknown>, jwt: string): Promise<Record<string, unknown>> {
    rejectUnknownReportFields(input, ['approvalId'])
    const approvalId = requireReportId(input, 'approvalId', '报告审批 ID ')
    return upstreamJson(`${dataBaseUrl}/api/v1/bot/report-approvals/${encodeURIComponent(approvalId)}`, {
      method: 'GET',
      jwt,
      subject: '数智服务'
    })
  }

  async function reportCancel(input: Record<string, unknown>, jwt: string): Promise<Record<string, unknown>> {
    rejectUnknownReportFields(input, ['draftId'])
    const draftId = requireReportId(input, 'draftId', '报告草稿 ID ')
    return upstreamJson(`${dataBaseUrl}/api/v1/bot/report-drafts/${encodeURIComponent(draftId)}/cancel`, {
      method: 'POST',
      jwt,
      body: {},
      subject: '数智服务'
    })
  }

  function validateApproval(raw: Record<string, unknown>, identity: BotBridgeIdentity): {
    approvalId: string
    taskId: string
    runId: string
    pageId: string
    owner: string
    proposal: PageUpdateAuthorization['proposal']
    createdAt: number
  } {
    const approvalId = typeof raw.id === 'string' ? raw.id.trim() : ''
    const taskId = typeof raw.taskId === 'string' ? raw.taskId.trim() : ''
    const runId = typeof raw.runId === 'string' ? raw.runId.trim() : ''
    const pageId = typeof raw.pageId === 'string' ? raw.pageId.trim() : ''
    const owner = typeof raw.owner === 'string' ? raw.owner.trim() : ''
    if (!APPROVAL_ID.test(approvalId) || taskId === '' || runId === '' || !PAGE_ID.test(pageId)) {
      throw new BotBridgeFailure(400, 'invalid-arguments', '审批绑定的任务、运行或网页标识无效')
    }
    if (owner !== '' && owner !== identity.id) {
      throw new BotBridgeFailure(403, 'cross-user', '审批不属于当前账号，拒绝写入')
    }
    const proposed = isRecord(raw.proposed) ? raw.proposed : {}
    const proposal = {
      ...(typeof proposed.title === 'string' && proposed.title.trim() !== '' ? { title: proposed.title.trim().slice(0, 255) } : {}),
      ...(typeof proposed.summary === 'string' ? { summary: proposed.summary.slice(0, 2000) } : {}),
      ...(proposed.asOf === null || typeof proposed.asOf === 'string' ? { asOf: proposed.asOf } : {}),
      ...(typeof proposed.thresholdPp === 'number' || proposed.thresholdPp === null ? { thresholdPp: proposed.thresholdPp } : {})
    }
    const createdAt = typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : now()
    return { approvalId, taskId, runId, pageId, owner: identity.id, proposal, createdAt }
  }

  async function recordApproval(raw: Record<string, unknown>, identity: BotBridgeIdentity, jwt: string): Promise<Record<string, unknown>> {
    const validated = validateApproval(raw, identity)
    if (ledger.has(validated.approvalId)) {
      throw new BotBridgeFailure(409, 'approval-duplicate', '该审批已经登记，拒绝重复绑定')
    }
    if (now() > validated.createdAt + approvalTtlMs) {
      throw new BotBridgeFailure(409, 'approval-expired', '审批请求已过期，请重新运行任务')
    }
    const page = await fetchWebpage(validated.pageId, jwt)
    const target = webpageSnapshot(page)
    if (target.teamId !== undefined && target.teamId !== '' && !identity.isAdmin && !identity.teams.some(team => team.id === target.teamId)) {
      throw new BotBridgeFailure(403, 'team-forbidden', '当前账号不属于目标网页绑定的团队')
    }
    pruneLedger()
    const expiresAt = validated.createdAt + approvalTtlMs
    const authorization: PageUpdateAuthorization = {
      approvalId: validated.approvalId,
      taskId: validated.taskId,
      runId: validated.runId,
      pageId: validated.pageId,
      ownerId: identity.id,
      teamIds: teamIdsOf(identity),
      isAdmin: identity.isAdmin,
      proposal: validated.proposal,
      target,
      createdAt: validated.createdAt,
      expiresAt,
      status: 'pending',
      contentHash: null,
      attempts: 0,
      receipt: null
    }
    ledger.set(authorization.approvalId, authorization)
    if (typeof options.onApprovalRequest === 'function') {
      try {
        await options.onApprovalRequest(raw)
      } catch {
        // The approval itself is already visible through the host status; the
        // desktop notification is best-effort and must not lose the binding.
      }
    }
    return { requested: true, approvalId: authorization.approvalId, pageId: authorization.pageId, expiresAt }
  }

  async function updateApprovedPage(raw: Record<string, unknown>, identity: BotBridgeIdentity, jwt: string): Promise<Record<string, unknown>> {
    const approvalId = typeof raw.approvalId === 'string' ? raw.approvalId.trim() : ''
    const taskId = typeof raw.taskId === 'string' ? raw.taskId.trim() : ''
    const runId = typeof raw.runId === 'string' ? raw.runId.trim() : ''
    const pageId = typeof raw.pageId === 'string' ? raw.pageId.trim() : ''
    const content = isRecord(raw.content) ? raw.content : undefined
    if (!APPROVAL_ID.test(approvalId) || taskId === '' || runId === '' || !PAGE_ID.test(pageId)) {
      throw new BotBridgeFailure(400, 'invalid-arguments', '网页更新请求缺少审批绑定字段')
    }
    if (content === undefined) throw new BotBridgeFailure(400, 'invalid-arguments', '网页更新请求缺少报告内容')
    const title = typeof content.title === 'string' ? content.title.trim() : ''
    const markdown = typeof content.markdown === 'string' ? content.markdown : ''
    if (title === '' || title.length > 255 || markdown.trim() === '') {
      throw new BotBridgeFailure(400, 'invalid-arguments', '报告标题或内容无效')
    }
    const authorization = ledger.get(approvalId)
    if (authorization === undefined) {
      throw new BotBridgeFailure(403, 'approval-not-authorized', '未找到该审批的网页更新授权，拒绝写入')
    }
    if (authorization.ownerId !== identity.id) {
      throw new BotBridgeFailure(403, 'cross-user', '审批不属于当前账号，拒绝写入')
    }
    if (!sameStringSet(authorization.teamIds, teamIdsOf(identity)) || authorization.isAdmin !== identity.isAdmin) {
      throw new BotBridgeFailure(403, 'identity-changed', '当前账号的团队或角色已变化，请重新审批后再写入')
    }
    if (authorization.taskId !== taskId || authorization.runId !== runId || authorization.pageId !== pageId) {
      throw new BotBridgeFailure(409, 'approval-binding-mismatch', '更新目标与审批绑定的任务、运行或网页不一致')
    }
    if (authorization.status === 'applied') {
      throw new BotBridgeFailure(409, 'approval-already-applied', '该审批已经更新过绑定网页，拒绝重复写入')
    }
    if (authorization.status === 'applying') {
      throw new BotBridgeFailure(409, 'approval-in-progress', '该审批正在写入绑定网页，拒绝重复请求')
    }
    if (authorization.status === 'revoked') {
      throw new BotBridgeFailure(403, 'approval-revoked', '该审批授权已被撤销')
    }
    if (authorization.status === 'failed') {
      throw new BotBridgeFailure(409, 'approval-failed', '该审批写入已失败，拒绝继续使用')
    }
    if (authorization.status === 'expired' || now() > authorization.expiresAt) {
      authorization.status = 'expired'
      throw new BotBridgeFailure(409, 'approval-expired', '审批授权已过期，请重新运行并审批')
    }
    const proposal = authorization.proposal
    if (proposal.title !== undefined && title !== proposal.title) {
      throw new BotBridgeFailure(409, 'draft-mismatch', '报告标题与审批绑定的草稿不一致')
    }
    if (proposal.asOf !== undefined && (content.asOf ?? null) !== proposal.asOf) {
      throw new BotBridgeFailure(409, 'draft-mismatch', '报告数据时间与审批绑定的草稿不一致')
    }
    if (proposal.thresholdPp !== undefined && (content.thresholdPp ?? null) !== proposal.thresholdPp) {
      throw new BotBridgeFailure(409, 'draft-mismatch', '报告阈值与审批绑定的草稿不一致')
    }
    if (proposal.summary !== undefined && proposal.summary !== '' && !markdown.includes(proposal.summary)) {
      throw new BotBridgeFailure(409, 'draft-mismatch', '报告摘要与审批绑定的草稿不一致')
    }
    const contentHash = sha256Hex(stableStringify({
      title,
      markdown,
      status: content.status ?? null,
      asOf: content.asOf ?? null,
      thresholdPp: content.thresholdPp ?? null
    }))
    if (authorization.contentHash !== null && authorization.contentHash !== contentHash) {
      throw new BotBridgeFailure(409, 'draft-changed', '报告内容与已绑定的草稿不一致，拒绝写入')
    }
    let live: WebpageSnapshot
    try {
      live = webpageSnapshot(await fetchWebpage(pageId, jwt))
    } catch (error) {
      if (error instanceof BotBridgeFailure && (error.code === 'service-unavailable' || error.code === 'service-timeout')) {
        throw error
      }
      if (error instanceof BotBridgeFailure && error.code === 'target_forbidden') throw error
      if (error instanceof BotBridgeFailure && error.code === 'not-found') {
        authorization.status = 'failed'
        throw new BotBridgeFailure(404, 'target-not-found', '绑定的网页不存在或不可见，拒绝写入')
      }
      throw error
    }
    if (live.teamId !== undefined && live.teamId !== '' && !identity.isAdmin && !identity.teams.some(team => team.id === live.teamId)) {
      authorization.status = 'revoked'
      throw new BotBridgeFailure(403, 'team-forbidden', '当前账号已不属于目标网页绑定的团队')
    }
    if (live.versionId !== authorization.target.versionId) {
      authorization.status = 'failed'
      throw new BotBridgeFailure(409, 'target-version-conflict', '目标网页在审批后已被修改，拒绝覆盖')
    }
    if (live.url !== authorization.target.url || live.permissionHash !== authorization.target.permissionHash) {
      authorization.status = 'failed'
      throw new BotBridgeFailure(409, 'target-permissions-changed', '目标网页的固定链接或权限已变化，请重新审批')
    }
    authorization.contentHash = contentHash
    authorization.status = 'applying'
    authorization.attempts += 1
    const html = renderSafeReportHtml(content)
    try {
      const updated = await upstreamJson(`${openWebuiBaseUrl}/api/v1/webpages/${encodeURIComponent(pageId)}/update`, {
        method: 'POST',
        jwt,
        body: {
          expected_version_id: authorization.target.versionId,
          title,
          html,
          commit_message: `bot report approval ${approvalId}`
        },
        subject: '网页授权服务'
      })
      const newVersionId = typeof updated.version_id === 'string' ? updated.version_id : ''
      if (newVersionId === '') throw new BotBridgeFailure(502, 'invalid-response', '网页更新结果缺少新的版本标识')
      const updatedUrl = typeof updated.url === 'string' ? updated.url : authorization.target.url
      if (updatedUrl !== authorization.target.url) {
        authorization.status = 'failed'
        throw new BotBridgeFailure(409, 'target-link-changed', '网页更新后的固定链接发生变化')
      }
      const revision = typeof updated.revision === 'number' && Number.isFinite(updated.revision) ? updated.revision : undefined
      const receipt = {
        ok: true,
        pageId,
        ...(revision === undefined ? {} : { version: revision }),
        versionId: newVersionId,
        url: updatedUrl
      }
      authorization.status = 'applied'
      authorization.receipt = receipt
      return receipt
    } catch (error) {
      if (error instanceof BotBridgeFailure && (error.code === 'service-unavailable' || error.code === 'service-timeout')) {
        // Retryable transport failure: keep the single approval usable for the
        // host's explicit retry, with the same bound content and target version.
        authorization.status = 'pending'
        throw error
      }
      authorization.status = 'failed'
      if (error instanceof BotBridgeFailure) {
        if (error.code === 'version_conflict' || error.code === 'target_version_conflict') {
          throw new BotBridgeFailure(409, 'target_version_conflict', '目标网页在审批后已被修改，拒绝覆盖')
        }
        if (error.code === 'target_forbidden' || error.code === 'forbidden') {
          throw new BotBridgeFailure(403, 'target_forbidden', error.message)
        }
        if (error.code === 'target_unauthorized' || error.code === 'caller_token_required' || error.code === 'unauthorized') {
          throw new BotBridgeFailure(401, 'target_unauthorized', '网页服务拒绝了当前账号凭据，请重新登录后再试')
        }
        throw error
      }
      throw new BotBridgeFailure(502, 'page-update-failed', '网页更新失败')
    }
  }

  async function sendNotification(raw: Record<string, unknown>, identity: BotBridgeIdentity): Promise<Record<string, unknown>> {
    const kind = raw.kind === 'anomaly' || raw.kind === 'stale' ? raw.kind : undefined
    if (kind === undefined) throw new BotBridgeFailure(400, 'invalid-arguments', '通知类型无效')
    if (typeof raw.owner === 'string' && raw.owner !== identity.id) {
      throw new BotBridgeFailure(403, 'cross-user', '通知不属于当前账号')
    }
    if (typeof options.onNotify !== 'function') {
      throw new BotBridgeFailure(503, 'notify-unavailable', '桌面通知服务不可用')
    }
    const payload = {
      kind,
      title: cleanText(raw.title, 200) ?? '鹏宝工作团队',
      message: cleanText(raw.message, 1000) ?? '',
      taskId: cleanText(raw.taskId, 128) ?? '',
      runId: cleanText(raw.runId, 128) ?? '',
      owner: identity.id,
      ...(typeof raw.botId === 'string' && raw.botId !== '' ? { botId: raw.botId.slice(0, 128) } : {})
    }
    try {
      await options.onNotify(payload)
    } catch {
      throw new BotBridgeFailure(503, 'notify-unavailable', '桌面通知发送失败')
    }
    return { sent: true }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (stopped) {
      fail(res, 503, 'bridge-stopped', '桌面桥接已停止')
      return
    }
    const hostCount = req.rawHeaders.filter((_, index) => index % 2 === 0 && req.rawHeaders[index]?.toLowerCase() === 'host').length
    const fetchMode = req.headers['sec-fetch-mode']
    const authority = currentAuthority()
    const host = req.headers.host
    const hostAllowed = authority === undefined ? host !== undefined && LOOPBACK_HOST.test(host) : host === authority
    if (hostCount !== 1 || !hostAllowed || 'origin' in req.headers || 'sec-fetch-site' in req.headers ||
      (fetchMode !== undefined && fetchMode !== 'cors')) {
      fail(res, 403, 'forbidden', 'Bot bridge request is forbidden')
      return
    }
    const rawUrl = typeof req.url === 'string' ? req.url : ''
    const queryIndex = rawUrl.indexOf('?')
    const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
    const routes = new Set([
      '/bot-bridge/identity', '/bot-bridge/data-snapshot', '/bot-bridge/data-inspect',
      '/bot-bridge/report-submit', '/bot-bridge/report-get', '/bot-bridge/report-cancel',
      '/bot-bridge/page-update', '/bot-bridge/notify', '/bot-bridge/approval-request'
    ])
    if (req.method !== 'POST' || !routes.has(pathname)) {
      fail(res, 404, 'not-found', 'Unknown bot bridge endpoint')
      return
    }
    const supplied = Buffer.from(req.headers.authorization ?? '')
    const lease = [...leases].find(item => !item.revoked && supplied.length === item.credential.length && timingSafeEqual(supplied, item.credential))
    if (lease === undefined) {
      fail(res, 401, 'unauthorized', 'Bot bridge authentication required')
      return
    }
    const jwt = options.getJwt()
    if (typeof jwt !== 'string' || jwt.length === 0 || /[\r\n]/u.test(jwt)) {
      fail(res, 401, 'account-unauthorized', '鹏宝账号未登录或登录已失效')
      return
    }
    const identity = normalizedIdentity(options.getIdentity())
    if (identity === undefined) {
      fail(res, 503, 'identity-unavailable', '鹏宝账号身份不可用')
      return
    }
    if (lease.accountId !== undefined && lease.accountId !== identity.id) {
      fail(res, 403, 'cross-user', 'Bot bridge lease does not belong to the current account')
      return
    }
    const controller = new AbortController()
    let abortReason: AbortReason | undefined
    const abortOperation = () => {
      if (controller.signal.aborted) return
      abortReason = 'revoked'
      controller.abort()
    }
    lease.active.add(abortOperation)
    try {
      const bodyBuffer = await readBody(req)
      controller.signal.throwIfAborted()
      let body: unknown = {}
      if (bodyBuffer.length > 0) {
        try {
          body = JSON.parse(bodyBuffer.toString('utf8'))
        } catch {
          throw new BotBridgeFailure(400, 'invalid-json', '请求体不是合法 JSON')
        }
      }
      if (!isRecord(body)) throw new BotBridgeFailure(400, 'invalid-arguments', '请求体必须是 JSON 对象')
      let value: unknown
      if (pathname === '/bot-bridge/identity') {
        value = { identity }
      } else if (pathname === '/bot-bridge/data-snapshot') {
        value = await dataSnapshot(body, jwt)
      } else if (pathname === '/bot-bridge/data-inspect') {
        value = await dataInspect(body, jwt)
      } else if (pathname === '/bot-bridge/report-submit') {
        value = await reportSubmit(body, jwt)
      } else if (pathname === '/bot-bridge/report-get') {
        value = await reportGet(body, jwt)
      } else if (pathname === '/bot-bridge/report-cancel') {
        value = await reportCancel(body, jwt)
      } else if (pathname === '/bot-bridge/approval-request') {
        value = await recordApproval(body, identity, jwt)
      } else if (pathname === '/bot-bridge/page-update') {
        value = await updateApprovedPage(body, identity, jwt)
      } else {
        value = await sendNotification(body, identity)
      }
      if (abortReason === 'revoked') {
        fail(res, 401, 'bridge-revoked', '桌面桥接授权已撤销')
        return
      }
      ok(res, value)
    } catch (error) {
      if (error instanceof BotBridgeFailure) {
        fail(res, error.status, error.code, error.message, error.details)
        return
      }
      console.error('[pengbao-bot-bridge] request failed', error instanceof Error ? error.name : 'unknown')
      fail(res, 500, 'bridge-error', '桌面桥接处理失败')
    } finally {
      lease.active.delete(abortOperation)
    }
  }

  async function stop(): Promise<void> {
    stopped = true
    for (const lease of [...leases]) revokeLease(lease)
    for (const entry of ledger.values()) {
      if (entry.status === 'pending') entry.status = 'revoked'
    }
    ledger.clear()
  }

  return { handle, createLease, stop }
}
