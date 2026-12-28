/** Shared contracts for the Pengbao knowledge library (资料库). */

export type KnowledgeSpaceKind = 'personal' | 'project' | 'team'
export type KnowledgeVisibility = 'private' | 'shared' | 'public'
export type KnowledgeItemStatus = 'pending' | 'indexing' | 'indexed' | 'failed' | 'deleted'
export type KnowledgeSort = 'updated' | 'created' | 'title' | 'recent'
export type KnowledgeSearchMode = 'hybrid' | 'semantic' | 'keyword'

export interface KnowledgeShareSummary {
  active?: number
  by_type?: Record<string, number>
  has_link?: boolean
  link_public?: boolean
  link_protected?: boolean
}

export interface KnowledgeSpace {
  id: string
  name: string
  description: string
  kind: KnowledgeSpaceKind | string
  owner_id?: string
  project_id?: string | null
  project_name?: string
  project_slug?: string
  team_id?: string | null
  weknora_kb_id?: string | null
  status?: string
  access?: string
  can_manage?: boolean
  visibility?: KnowledgeVisibility | string
  share_summary?: KnowledgeShareSummary
  item_count?: number
  indexed_count?: number
  capabilities?: {
    view?: boolean
    manage?: boolean
    ingest?: boolean
    share?: boolean
  }
  created_at?: string
  updated_at?: string
}

export interface KnowledgeShare {
  id: string
  space_id?: string
  share_type: string
  target_id?: string | null
  label?: string
  has_password?: boolean
  expires_at?: string | null
  enabled?: boolean
  created_by?: string | null
  created_at?: string
  revoked_at?: string | null
  share_path?: string | null
  share_url?: string | null
  share_token?: string | null
}

export interface KnowledgeItem {
  id: string
  item_id?: string
  space_id: string
  space_name?: string
  space_kind?: string
  project_id?: string | null
  project_name?: string
  project_slug?: string
  resource_type: string
  resource_id?: string | null
  source_ref?: string
  title: string
  description?: string
  source_url?: string
  viewer_url?: string
  version?: string | null
  status: KnowledgeItemStatus | string
  error?: string | null
  weknora_kb_id?: string | null
  weknora_knowledge_id?: string | null
  indexed_at?: string | null
  metadata?: Record<string, unknown>
  citation_type?: string
  access?: string | null
  can_manage?: boolean
  last_viewed_at?: string | null
  created_at?: string
  updated_at?: string
  content?: string
  chunks?: Record<string, unknown>[]
  resource?: {
    id: string
    resource_type: string
    project_id: string
  }
}

export interface KnowledgeItemSummary {
  total: number
  indexed: number
  indexing: number
  failed: number
  deleted: number
}

export interface KnowledgeItemsResponse {
  items: KnowledgeItem[]
  total: number
  summary?: KnowledgeItemSummary
  sort?: string
  limit?: number | null
  offset?: number
  has_more?: boolean
}

export interface KnowledgeHit {
  chunk_id?: string
  knowledge_id?: string
  item_id?: string
  resource_type?: string
  resource_id?: string | null
  citation_type?: string
  title?: string
  space_id?: string
  space_name?: string
  snippet?: string
  score?: number | null
  match_type?: unknown
  source_locators?: unknown[]
  source_url?: string
  viewer_url?: string
  updated_at?: string
}

export interface KnowledgeCitation {
  id?: string
  item_id?: string
  index?: number
  citation_type?: string
  resource_type?: string
  resource_id?: string | null
  title?: string
  description?: string
  space_id?: string
  space_name?: string
  project_id?: string | null
  viewer_url?: string
  source_url?: string
  version?: string | null
  updated_at?: string
  chunk_id?: string
  score?: number | null
  snippet?: string
}

export interface KnowledgeDataCitation {
  index: number
  citation_type?: string
  tool?: string
  project?: string | null
  arguments?: Record<string, unknown>
  summary?: Record<string, unknown>
}

export interface KnowledgeSearchResponse {
  query?: string
  mode?: string
  rerank?: boolean
  hits?: KnowledgeHit[]
  results?: KnowledgeHit[]
  citations?: KnowledgeCitation[]
  total?: number
}

export interface KnowledgeAskResponse {
  question?: string
  answer?: string
  answer_source?: string
  model?: string
  model_source?: string
  project_id?: string | null
  hits?: KnowledgeHit[]
  results?: KnowledgeHit[]
  citations?: KnowledgeCitation[]
  document_citations?: KnowledgeCitation[]
  data_citations?: KnowledgeDataCitation[]
  tool_calls?: Array<{ tool?: string; arguments?: Record<string, unknown>; ok?: boolean; error?: string | null }>
  total?: number
  elapsed_ms?: number
}

export interface KnowledgeProject {
  id: string
  name: string
  slug: string
  role?: string
}

export interface KnowledgeRawContent {
  item_id: string
  contentType: string
  kind: 'text' | 'json' | 'binary'
  text?: string
  base64?: string
  size: number
}

export interface KnowledgeRequestPayloads {
  'spaces.list': { kind?: string, project?: string, q?: string, include_archived?: boolean }
  'spaces.create': { name: string, kind: string, description?: string, project?: string, team_id?: string }
  'spaces.update': { spaceId: string, name?: string, description?: string }
  'spaces.shares.list': { spaceId: string }
  'spaces.shares.create': {
    spaceId: string
    share_type: string
    target_id?: string
    label?: string
    password?: string
    expires_at?: string
  }
  'spaces.shares.revoke': { spaceId: string, shareId: string }
  'items.list': {
    space_id?: string
    resource_type?: string
    status?: string
    project?: string
    q?: string
    sort?: KnowledgeSort
    limit?: number
    offset?: number
  }
  'items.get': { itemId: string }
  'items.raw': { itemId: string }
  'items.create': {
    spaceId: string
    title: string
    content: string
    description?: string
    resource_type?: string
    source_url?: string
  }
  'items.upload': {
    spaceId: string
    filename: string
    contentType?: string
    title?: string
    description?: string
    dataBase64: string
  }
  'items.delete': { itemId: string }
  'items.reindex': { itemId: string }
  search: {
    query: string
    space_ids?: string[]
    project?: string
    limit?: number
    mode?: KnowledgeSearchMode
    rerank?: boolean
  }
  ask: {
    query: string
    space_ids?: string[]
    project?: string
    limit?: number
    mode?: KnowledgeSearchMode
    rerank?: boolean
    model?: string
    include_data_tools?: boolean
  }
  save: {
    title: string
    content: string
    space_id?: string
    project?: string
    resource_type?: string
    source_url?: string
    metadata?: Record<string, unknown>
  }
  'projects.list': Record<string, never>
}

export type KnowledgeAction = keyof KnowledgeRequestPayloads

export const KNOWLEDGE_ACTIONS: readonly KnowledgeAction[] = [
  'spaces.list',
  'spaces.create',
  'spaces.update',
  'spaces.shares.list',
  'spaces.shares.create',
  'spaces.shares.revoke',
  'items.list',
  'items.get',
  'items.raw',
  'items.create',
  'items.upload',
  'items.delete',
  'items.reindex',
  'search',
  'ask',
  'save',
  'projects.list'
]

export type KnowledgeIpcResult<T = unknown> =
  | { ok: true, result: T }
  | { ok: false, error: string, status?: number }
