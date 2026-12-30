import type {
  KnowledgeAskResponse,
  KnowledgeCitation,
  KnowledgeDataCitation,
  KnowledgeHit,
  KnowledgeItem,
  KnowledgeItemsResponse,
  KnowledgeProject,
  KnowledgeRawContent,
  KnowledgeSearchResponse,
  KnowledgeShare,
  KnowledgeSpace,
  LibraryPinsResponse,
  LibraryPrincipalsResponse,
  ShareLink,
  ShareLinkPrincipal,
  ShareLinksResponse,
  TaskArtifactIngestPayload,
  TaskArtifactShareGrant
} from '../../shared/knowledge'

export const KNOWLEDGE_SERVER_URL = 'https://data.ecombus.net'
export const KNOWLEDGE_API_PREFIX = '/api/v1/knowledge'

const DEFAULT_TIMEOUT_MS = 30_000
const ASK_TIMEOUT_MS = 180_000
const UPLOAD_TIMEOUT_MS = 120_000
const MAX_ERROR_TEXT = 240

export class KnowledgeApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message)
    this.name = 'KnowledgeApiError'
  }
}

export interface PengbaoKnowledgeClientOptions {
  /** Origin override for tests; production uses the Pengbao platform origin. */
  baseUrl?: string
  token: string
  fetch?: typeof fetch
}

export interface CreateSpaceInput {
  name: string
  kind: string
  description?: string
  project?: string
  team_id?: string
}

export interface CreateItemInput {
  title: string
  content: string
  description?: string
  resource_type?: string
  source_url?: string
}

export interface UploadInput {
  filename: string
  contentType?: string
  title?: string
  description?: string
  bytes: Uint8Array
}

export interface SearchInput {
  query: string
  space_ids?: string[]
  project?: string
  limit?: number
  mode?: string
  rerank?: boolean
}

export interface AskInput extends SearchInput {
  model?: string
  include_data_tools?: boolean
}

export interface SaveInput {
  title: string
  content: string
  space_id?: string
  project?: string
  resource_type?: string
  source_url?: string
  metadata?: Record<string, unknown>
}

export interface TaskArtifactIngestInput extends TaskArtifactIngestPayload {
  bytes: Uint8Array
}

export interface TaskArtifactSharingInput {
  visibility: string
  shares: TaskArtifactShareGrant[]
  item_id?: string
}

export interface TaskArtifactIngestResponse {
  item?: KnowledgeItem
  artifact?: {
    artifact_id?: string
    item_id?: string
    id?: string
    space_id?: string
    viewer_url?: string
    sync_status?: string
  }
  item_id?: string
  space_id?: string
  resource_id?: string
  viewer_url?: string
  preview_url?: string
  raw_url?: string
  source_label?: string
  storage_label?: string
  sync_status?: string
}

export interface ShareInput {
  share_type: string
  target_id?: string | null
  label?: string
  password?: string | null
  expires_at?: string | null
}

export interface PluginKeyInfo {
  id: string
  name?: string
  key_prefix?: string
  status?: string
  api_key?: string
  weknora_base_url?: string
  expires_at?: string | null
  revoked_at?: string | null
}

export interface PengbaoKnowledgeClient {
  updateToken(token: string): void
  listSpaces(params?: { kind?: string, project?: string, q?: string, include_archived?: boolean }): Promise<KnowledgeSpace[]>
  createSpace(payload: CreateSpaceInput): Promise<KnowledgeSpace>
  updateSpace(spaceId: string, payload: { name?: string, description?: string }): Promise<KnowledgeSpace>
  listShares(spaceId: string): Promise<KnowledgeShare[]>
  createShare(spaceId: string, payload: ShareInput): Promise<KnowledgeShare>
  revokeShare(spaceId: string, shareId: string): Promise<void>
  listItems(params?: {
    space_id?: string
    resource_type?: string
    status?: string
    project?: string
    q?: string
    sort?: string
    scope?: string
    source?: string
    storage?: string
    location?: string
    task_id?: string
    limit?: number
    offset?: number
  }): Promise<KnowledgeItemsResponse>
  getItem(itemId: string): Promise<KnowledgeItem>
  getRaw(itemId: string): Promise<KnowledgeRawContent>
  createItem(spaceId: string, payload: CreateItemInput): Promise<KnowledgeItem>
  uploadFile(spaceId: string, payload: UploadInput): Promise<KnowledgeItem>
  deleteItem(itemId: string): Promise<void>
  reindexItem(itemId: string): Promise<KnowledgeItem>
  search(payload: SearchInput): Promise<KnowledgeSearchResponse>
  ask(payload: AskInput): Promise<KnowledgeAskResponse>
  save(payload: SaveInput): Promise<KnowledgeItem>
  ingestTaskArtifact(payload: TaskArtifactIngestInput): Promise<TaskArtifactIngestResponse>
  updateTaskArtifactSharing(artifactId: string, payload: TaskArtifactSharingInput): Promise<TaskArtifactIngestResponse>
  listLibraryItems(params?: Record<string, unknown>): Promise<KnowledgeItemsResponse & { has_more?: boolean, scope?: string, legacy?: boolean }>
  listLibraryPins(): Promise<LibraryPinsResponse>
  addLibraryPin(payload: { item_id: string, resource_id?: string, sort_order?: number }): Promise<Record<string, unknown>>
  updateLibraryPin(itemId: string, payload: { sort_order: number }): Promise<Record<string, unknown>>
  removeLibraryPin(itemId: string): Promise<void>
  recordLibraryView(payload: { item_id?: string, resource_id?: string }): Promise<void>
  listLibrarySets(): Promise<KnowledgeSpace[]>
  createLibrarySet(payload: { name: string, description?: string, visibility?: string, principals?: ShareLinkPrincipal[] }): Promise<KnowledgeSpace>
  updateLibrarySet(setId: string, payload: Record<string, unknown>): Promise<KnowledgeSpace>
  addLibrarySetReferences(setId: string, itemIds: string[], options?: { wholeSet?: boolean }): Promise<Record<string, unknown>>
  searchLibraryPrincipals(params?: { q?: string, type?: string, limit?: number, offset?: number }): Promise<LibraryPrincipalsResponse>
  listShareLinks(params?: Record<string, unknown>): Promise<ShareLinksResponse>
  createShareLink(payload: Record<string, unknown>): Promise<ShareLink>
  getShareLink(linkId: string): Promise<ShareLink & { events?: Array<Record<string, unknown>> }>
  updateShareLink(linkId: string, patch: Record<string, unknown>): Promise<ShareLink>
  revokeShareLink(linkId: string): Promise<Record<string, unknown>>
  retryShareLink(linkId: string): Promise<Record<string, unknown>>
  listProjects(): Promise<KnowledgeProject[]>
  listPluginKeys(): Promise<PluginKeyInfo[]>
  createPluginKey(name: string): Promise<PluginKeyInfo>
  revokePluginKey(keyId: string): Promise<void>
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function safeDetail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._~+/=-]+|pbk_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/gi, '[redacted]')
    .trim()
  if (text === '') return undefined
  return text.length > MAX_ERROR_TEXT ? `${text.slice(0, MAX_ERROR_TEXT)}...` : text
}

export function knowledgeErrorMessage(status: number, bodyText: string): string {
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
      case 401: return '鹏宝账号登录已失效，请重新登录后再试。'
      case 403: return '没有权限执行此操作，或该知识空间仅对所有者开放。'
      case 404: return '内容不存在，或已被删除。'
      case 409: return '操作冲突，请刷新后重试。'
      case 413: return '文件过大，超出上传限制（单个文件最大 20 MiB）。'
      case 422: return '请求参数不正确，请检查后重试。'
      case 429: return '操作过于频繁，请稍后重试。'
      case 502:
      case 503: return '知识库服务暂时不可用，请稍后重试。'
      default: return `知识库请求失败（HTTP ${status}）。`
    }
  })()
  if (detail === undefined || detail === '') return fallback
  if (status === 401 || status === 403 || status === 404 || status === 413) return detail
  return detail === fallback ? detail : `${fallback}（${detail}）`
}

function cleanQuery(params: Record<string, unknown> | undefined): string {
  if (!params) return ''
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) search.append(key, String(item))
      }
    } else {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return query === '' ? '' : `?${query}`
}

function timeoutSignal(timeoutMs: number): AbortSignal {
  return AbortSignal.timeout(timeoutMs)
}

function bytesToBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64')
}

export function createPengbaoKnowledgeClient(options: PengbaoKnowledgeClientOptions): PengbaoKnowledgeClient {
  const origin = (options.baseUrl ?? KNOWLEDGE_SERVER_URL).replace(/\/+$/u, '')
  const upstreamFetch = options.fetch ?? fetch
  let token = options.token

  function currentToken(): string {
    if (typeof token !== 'string' || token.trim() === '' || /[\r\n]/u.test(token)) {
      throw new KnowledgeApiError('鹏宝账号登录已失效，请重新登录后再试。', 401)
    }
    return token
  }

  async function requestRaw(
    path: string,
    init: { method?: string, query?: Record<string, unknown>, body?: unknown, form?: FormData, timeoutMs?: number } = {}
  ): Promise<Response> {
    const url = `${origin}${path}${cleanQuery(init.query)}`
    const headers: Record<string, string> = {
      Authorization: `Bearer ${currentToken()}`,
      Accept: 'application/json'
    }
    let body: BodyInit | undefined
    if (init.form !== undefined) body = init.form
    else if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(init.body)
    }
    let response: Response
    try {
      response = await upstreamFetch(url, {
        method: init.method ?? 'GET',
        headers,
        ...(body === undefined ? {} : { body }),
        redirect: 'error',
        credentials: 'omit',
        signal: timeoutSignal(init.timeoutMs ?? DEFAULT_TIMEOUT_MS)
      })
    } catch (error) {
      if (error instanceof KnowledgeApiError) throw error
      const name = error instanceof Error ? error.name : ''
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new KnowledgeApiError('知识库请求超时，请稍后重试。')
      }
      throw new KnowledgeApiError('无法连接鹏宝知识库服务，请检查网络后重试。')
    }
    if (!response.ok) {
      let text = ''
      try { text = await response.text() } catch { /* Keep the status-only message. */ }
      throw new KnowledgeApiError(knowledgeErrorMessage(response.status, text), response.status)
    }
    return response
  }

  async function requestJson<T>(path: string, init: Parameters<typeof requestRaw>[1] = {}): Promise<T> {
    const response = await requestRaw(path, init)
    const text = await response.text()
    if (text.trim() === '') return undefined as T
    try {
      return JSON.parse(text) as T
    } catch {
      throw new KnowledgeApiError('知识库返回了无法解析的数据。', response.status)
    }
  }

  const spacePath = (spaceId: string) => `${KNOWLEDGE_API_PREFIX}/spaces/${encodeURIComponent(spaceId)}`
  const itemPath = (itemId: string) => `${KNOWLEDGE_API_PREFIX}/items/${encodeURIComponent(itemId)}`

  return {
    updateToken(next: string) { token = next },
    async listSpaces(params = {}) {
      const body = await requestJson<{ spaces?: KnowledgeSpace[] }>(`${KNOWLEDGE_API_PREFIX}/spaces`, { query: { ...params } })
      return Array.isArray(body?.spaces) ? body.spaces : []
    },
    async createSpace(payload) {
      return requestJson<KnowledgeSpace>(`${KNOWLEDGE_API_PREFIX}/spaces`, { method: 'POST', body: payload })
    },
    async updateSpace(spaceId, payload) {
      return requestJson<KnowledgeSpace>(spacePath(spaceId), { method: 'PATCH', body: payload })
    },
    async listShares(spaceId) {
      const body = await requestJson<{ shares?: KnowledgeShare[] }>(`${spacePath(spaceId)}/shares`)
      return Array.isArray(body?.shares) ? body.shares : []
    },
    async createShare(spaceId, payload) {
      return requestJson<KnowledgeShare>(`${spacePath(spaceId)}/shares`, { method: 'POST', body: payload })
    },
    async revokeShare(spaceId, shareId) {
      await requestRaw(`${spacePath(spaceId)}/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' })
    },
    async listItems(params = {}) {
      const body = await requestJson<KnowledgeItemsResponse>(`${KNOWLEDGE_API_PREFIX}/items`, { query: { ...params } })
      return body ?? { items: [], total: 0 }
    },
    async getItem(itemId) {
      try {
        const body = await requestJson<KnowledgeItem & { item?: KnowledgeItem }>(`/api/v1/library/items/${encodeURIComponent(itemId)}`)
        if (body && typeof body === 'object' && body.item && typeof body.item === 'object' && typeof body.item.id === 'string') return body.item
        return body as KnowledgeItem
      } catch (error) {
        if (!(error instanceof KnowledgeApiError) || error.status !== 404) throw error
        return requestJson<KnowledgeItem>(itemPath(itemId))
      }
    },
    async getRaw(itemId) {
      let response: Response
      try {
        response = await requestRaw(`/api/v1/library/items/${encodeURIComponent(itemId)}/raw`, { timeoutMs: UPLOAD_TIMEOUT_MS })
      } catch (error) {
        if (!(error instanceof KnowledgeApiError) || error.status !== 404) throw error
        response = await requestRaw(`${itemPath(itemId)}/raw`, { timeoutMs: UPLOAD_TIMEOUT_MS })
      }
      const contentType = response.headers.get('content-type') ?? 'application/octet-stream'
      const buffer = new Uint8Array(await response.arrayBuffer())
      if (/json/iu.test(contentType)) {
        const text = Buffer.from(buffer).toString('utf8')
        try {
          return { item_id: itemId, contentType, kind: 'json', text: JSON.stringify(JSON.parse(text), null, 2), size: buffer.byteLength }
        } catch {
          return { item_id: itemId, contentType, kind: 'text', text, size: buffer.byteLength }
        }
      }
      if (/^text\//iu.test(contentType) || /markdown|xml|html/iu.test(contentType)) {
        return { item_id: itemId, contentType, kind: 'text', text: Buffer.from(buffer).toString('utf8'), size: buffer.byteLength }
      }
      const pages = contentType === 'application/pdf' || /pdf/iu.test(contentType)
        ? (Buffer.from(buffer).toString('latin1').match(/\/Type\s*\/Page(?!s)\b/g)?.length || undefined)
        : undefined
      return { item_id: itemId, contentType, kind: 'binary', base64: bytesToBase64(buffer), size: buffer.byteLength, ...(pages === undefined ? {} : { pages }) }
    },
    async createItem(spaceId, payload) {
      return requestJson<KnowledgeItem>(`${spacePath(spaceId)}/items`, { method: 'POST', body: payload })
    },
    async uploadFile(spaceId, payload) {
      const form = new FormData()
      const blob = new Blob([Uint8Array.from(payload.bytes)], { type: payload.contentType ?? 'application/octet-stream' })
      form.append('file', blob, payload.filename)
      if (payload.title !== undefined && payload.title.trim() !== '') form.append('title', payload.title.trim())
      if (payload.description !== undefined && payload.description.trim() !== '') form.append('description', payload.description.trim())
      return requestJson<KnowledgeItem>(`${spacePath(spaceId)}/upload`, {
        method: 'POST',
        form,
        timeoutMs: UPLOAD_TIMEOUT_MS
      })
    },
    async deleteItem(itemId) {
      await requestRaw(itemPath(itemId), { method: 'DELETE' })
    },
    async reindexItem(itemId) {
      return requestJson<KnowledgeItem>(`${itemPath(itemId)}/reindex`, { method: 'POST', body: {} })
    },
    async search(payload) {
      return requestJson<KnowledgeSearchResponse>(`${KNOWLEDGE_API_PREFIX}/search`, { method: 'POST', body: payload })
    },
    async ask(payload) {
      return requestJson<KnowledgeAskResponse>(`${KNOWLEDGE_API_PREFIX}/ask`, { method: 'POST', body: payload, timeoutMs: ASK_TIMEOUT_MS })
    },
    async save(payload) {
      return requestJson<KnowledgeItem>(`${KNOWLEDGE_API_PREFIX}/save`, { method: 'POST', body: payload })
    },
    async ingestTaskArtifact(payload) {
      const form = new FormData()
      const blob = new Blob([Uint8Array.from(payload.bytes)], { type: payload.mime_type || 'application/octet-stream' })
      form.append('file', blob, payload.filename)
      const fields: Record<string, string | undefined> = {
        artifact_id: payload.artifact_id,
        task_id: payload.task_id,
        task_title: payload.task_title,
        filename: payload.filename,
        title: payload.title,
        description: payload.description,
        resource_type: payload.resource_type,
        artifact_kind: payload.artifact_kind,
        mime_type: payload.mime_type,
        source: payload.source,
        visibility: payload.visibility,
        shares: JSON.stringify(payload.shares ?? []),
        sha256: payload.sha256,
        size: String(payload.size),
        created_at: payload.created_at,
        updated_at: payload.updated_at,
        upload_confirmed: String(payload.upload_confirmed ?? true),
        client: payload.client ?? 'desktop',
        storage_location: payload.storage_location ?? 'cloud',
        artifact_name: payload.artifact_name ?? payload.filename,
        ...(payload.session_id === undefined ? {} : { session_id: payload.session_id }),
        ...(payload.local_archive_only === undefined ? {} : { local_archive_only: String(payload.local_archive_only) }),
        ...(payload.source_session === undefined ? {} : { source_session: payload.source_session }),
        ...(payload.version === undefined ? {} : { version: String(payload.version) }),
        ...(payload.update_reason === undefined ? {} : { update_reason: payload.update_reason }),
        ...(payload.event_seq === undefined ? {} : { event_seq: String(payload.event_seq) }),
        ...(payload.metadata === undefined ? {} : { metadata: JSON.stringify(payload.metadata) })
      }
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined && value !== '') form.append(key, value)
      }
      return requestJson<TaskArtifactIngestResponse>(`${KNOWLEDGE_API_PREFIX}/task-artifacts`, {
        method: 'POST',
        form,
        timeoutMs: UPLOAD_TIMEOUT_MS
      })
    },
    async updateTaskArtifactSharing(artifactId, payload) {
      return requestJson<TaskArtifactIngestResponse>(
        `${KNOWLEDGE_API_PREFIX}/task-artifacts/${encodeURIComponent(artifactId)}`,
        { method: 'PATCH', body: payload }
      )
    },
    async listLibraryItems(params = {}) {
      try {
        const body = await requestJson<KnowledgeItemsResponse & { has_more?: boolean, scope?: string }>('/api/v1/library/items', { query: { ...params } })
        return body ?? { items: [], total: 0 }
      } catch (error) {
        if (!(error instanceof KnowledgeApiError) || error.status !== 404) throw error
        const legacyParams: Record<string, unknown> = { ...params }
        delete legacyParams.scope
        delete legacyParams.location
        delete legacyParams.source
        delete legacyParams.storage
        const body = await requestJson<KnowledgeItemsResponse>('/api/v1/knowledge/items', { query: legacyParams })
        return { ...(body ?? { items: [], total: 0 }), legacy: true }
      }
    },
    async listLibraryPins() {
      try {
        const body = await requestJson<Record<string, unknown>>('/api/v1/library/pins')
        const raw = Array.isArray(body?.pins) ? body.pins : Array.isArray(body?.items) ? body.items : []
        const pins = raw.map((entry, index): LibraryPinsResponse['pins'][number] | null => {
          const record = recordOf(entry)
          if (record === undefined) return null
          if (typeof record.key === 'string' && typeof record.kind === 'string' && typeof record.target_id === 'string') {
            return {
              key: record.key,
              kind: record.kind as LibraryPinsResponse['pins'][number]['kind'],
              target_id: record.target_id,
              title: typeof record.title === 'string' ? record.title : record.target_id,
              local: record.local === true,
              pinned_at: typeof record.pinned_at === 'string' ? record.pinned_at : new Date(0).toISOString(),
              order: typeof record.order === 'number' ? record.order : index,
              ...(typeof record.subtitle === 'string' ? { subtitle: record.subtitle } : {}),
              ...(typeof record.resource_id === 'string' ? { resource_id: record.resource_id } : {})
            }
          }
          const rawId = typeof record.item_id === 'string' ? record.item_id : typeof record.id === 'string' ? record.id : ''
          if (rawId === '') return null
          const isSet = record.kind === 'knowledge_set' || record.resource_type === 'knowledge_set' || rawId.startsWith('set:')
          const targetId = isSet ? rawId.replace(/^set:/u, '') : rawId
          const subtitle = typeof record.location_label === 'string' && record.location_label !== ''
            ? record.location_label
            : typeof record.source_label === 'string' ? record.source_label : ''
          return {
            key: isSet ? `space:${targetId}` : `item:${targetId}`,
            kind: isSet ? 'space' : 'item',
            target_id: targetId,
            title: typeof record.title === 'string' && record.title !== '' ? record.title : typeof record.name === 'string' ? record.name : targetId,
            local: false,
            pinned_at: typeof record.updated_at === 'string' ? record.updated_at : new Date(0).toISOString(),
            order: typeof record.pin_order === 'number' ? record.pin_order : index,
            ...(subtitle === '' ? {} : { subtitle }),
            ...(typeof record.resource_id === 'string' ? { resource_id: record.resource_id } : {})
          }
        }).filter((pin): pin is LibraryPinsResponse['pins'][number] => pin !== null)
        return { pins, collapsed: body?.collapsed === true }
      } catch (error) {
        if (error instanceof KnowledgeApiError && error.status === 404) return { pins: [], collapsed: false }
        throw error
      }
    },
    async addLibraryPin(payload) {
      return requestJson<Record<string, unknown>>('/api/v1/library/pins', { method: 'POST', body: payload })
    },
    async updateLibraryPin(itemId, payload) {
      return requestJson<Record<string, unknown>>(`/api/v1/library/pins/${encodeURIComponent(itemId)}`, { method: 'PATCH', body: payload })
    },
    async removeLibraryPin(itemId) {
      await requestRaw(`/api/v1/library/pins/${encodeURIComponent(itemId)}`, { method: 'DELETE' })
    },
    async recordLibraryView(payload) {
      try {
        await requestRaw('/api/v1/library/views', { method: 'POST', body: payload })
      } catch (error) {
        if (error instanceof KnowledgeApiError && error.status === 404) return
        throw error
      }
    },
    async listLibrarySets() {
      try {
        const body = await requestJson<{ sets?: KnowledgeSpace[] }>('/api/v1/library/sets')
        if (Array.isArray(body?.sets)) return body.sets
        return []
      } catch (error) {
        if (!(error instanceof KnowledgeApiError) || error.status !== 404) throw error
        const spaces = await requestJson<{ spaces?: KnowledgeSpace[] }>(`${KNOWLEDGE_API_PREFIX}/spaces`, { query: {} })
        return (Array.isArray(spaces?.spaces) ? spaces.spaces : []).map(space => ({ ...space, kind: 'team' }))
      }
    },
    async createLibrarySet(payload) {
      return requestJson<KnowledgeSpace>('/api/v1/library/sets', { method: 'POST', body: payload })
    },
    async updateLibrarySet(setId, payload) {
      return requestJson<KnowledgeSpace>(`/api/v1/library/sets/${encodeURIComponent(setId)}`, { method: 'PATCH', body: payload })
    },
    async addLibrarySetReferences(setId, itemIds, options = {}) {
      return requestJson<Record<string, unknown>>(`/api/v1/library/sets/${encodeURIComponent(setId)}/references`, {
        method: 'POST',
        body: { item_ids: itemIds, ...(options.wholeSet === true ? { whole_set: true } : {}) }
      })
    },
    async searchLibraryPrincipals(params = {}) {
      try {
        const body = await requestJson<{ items?: unknown[], total?: number, limit?: number, offset?: number, has_more?: boolean }>('/api/v1/library/principals', { query: { ...params } })
        return {
          items: Array.isArray(body?.items) ? body.items as LibraryPrincipalsResponse['items'] : [],
          ...(typeof body?.total === 'number' ? { total: body.total } : {}),
          ...(typeof body?.limit === 'number' ? { limit: body.limit } : {}),
          ...(typeof body?.offset === 'number' ? { offset: body.offset } : {}),
          ...(body?.has_more === true ? { has_more: true } : {})
        }
      } catch (error) {
        if (error instanceof KnowledgeApiError && error.status === 404) return { items: [], total: 0 }
        throw error
      }
    },
    async listShareLinks(params = {}) {
      const body = await requestJson<ShareLinksResponse>('/api/v1/share-links', { query: { ...params } })
      if (Array.isArray(body?.links)) return body
      if (Array.isArray(body)) return { links: body as ShareLink[] }
      return { links: [], total: 0 }
    },
    async createShareLink(payload) {
      const body = await requestJson<ShareLink & { link?: ShareLink }>('/api/v1/share-links', { method: 'POST', body: payload })
      return (body?.link ?? body) as ShareLink
    },
    async getShareLink(linkId) {
      const body = await requestJson<ShareLink & { link?: ShareLink }>(`/api/v1/share-links/${encodeURIComponent(linkId)}`)
      return (body?.link ?? body) as ShareLink & { events?: Array<Record<string, unknown>> }
    },
    async updateShareLink(linkId, patch) {
      const body = await requestJson<ShareLink & { link?: ShareLink }>(`/api/v1/share-links/${encodeURIComponent(linkId)}`, { method: 'PATCH', body: patch })
      return (body?.link ?? body) as ShareLink
    },
    async revokeShareLink(linkId) {
      return requestJson<Record<string, unknown>>(`/api/v1/share-links/${encodeURIComponent(linkId)}/revoke`, { method: 'POST', body: {} })
    },
    async retryShareLink(linkId) {
      return requestJson<Record<string, unknown>>(`/api/v1/share-links/${encodeURIComponent(linkId)}/retry`, { method: 'POST', body: {} })
    },
    async listProjects() {
      const body = await requestJson<KnowledgeProject[]>('/api/v1/projects')
      return Array.isArray(body) ? body : []
    },
    async listPluginKeys() {
      const body = await requestJson<{ keys?: PluginKeyInfo[] }>(`${KNOWLEDGE_API_PREFIX}/plugin-keys`)
      return Array.isArray(body?.keys) ? body.keys : []
    },
    async createPluginKey(name) {
      return requestJson<PluginKeyInfo>(`${KNOWLEDGE_API_PREFIX}/plugin-keys`, { method: 'POST', body: { name } })
    },
    async revokePluginKey(keyId) {
      await requestRaw(`${KNOWLEDGE_API_PREFIX}/plugin-keys/${encodeURIComponent(keyId)}`, { method: 'DELETE' })
    }
  }
}

export type { KnowledgeHit, KnowledgeCitation, KnowledgeDataCitation }
