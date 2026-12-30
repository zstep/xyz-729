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
  source_label?: string
  location?: string
  location_label?: string
  storage_label?: string
  preview_kind?: string
  preview_path?: string
  preview_url?: string
  raw_url?: string
  embed_url?: string
  artifact_kind?: string
  artifact_name?: string
  task_id?: string
  task_title?: string
  kind?: string
  origin_session?: Record<string, unknown> | null
  local_only?: boolean
  upload_state?: string
  pinned?: boolean
  pin_order?: number
  can_download?: boolean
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
  pages?: number
}


/** Task/artifact sync contracts shared by the desktop main process and library UI. */

export type TaskArtifactSyncState = 'local' | 'pending' | 'syncing' | 'synced' | 'outdated' | 'failed' | 'unsupported'
export type TaskArtifactStorage = 'local' | 'cloud'
export type TaskArtifactVisibility = 'private' | 'shared' | 'public'
export type TaskArtifactKind = 'html' | 'image' | 'pdf' | 'report' | 'document' | 'file'
export type TaskArtifactShareType = 'user' | 'team' | 'organization' | 'link'

export interface TaskArtifactShareGrant {
  share_type: TaskArtifactShareType | string
  target_id: string
  label?: string
  share_url?: string
}

export interface TaskArtifact {
  artifact_id: string
  task_id: string
  session_id?: string
  task_title: string
  filename: string
  title: string
  description?: string
  resource_type: string
  artifact_kind: TaskArtifactKind | string
  mime_type: string
  size: number
  sha256?: string
  created_at: string
  updated_at: string
  source: 'artifact'
  storage: TaskArtifactStorage
  sync_state: TaskArtifactSyncState | string
  sync_error?: string
  attempts?: number
  next_retry_at?: string | null
  remote_item_id?: string
  remote_space_id?: string
  remote_viewer_url?: string
  visibility: TaskArtifactVisibility | string
  shares: TaskArtifactShareGrant[]
  sharing_dirty?: boolean
  event_seq?: number
  local_available: boolean
  uploaded_at?: string
  uploaded_fingerprint?: string
  remote_resource_id?: string
  last_viewed_at?: string | null
  pages?: number
  sync_hint?: string
}

export interface TaskArtifactGroup {
  task_id: string
  task_title: string
  updated_at: string
  running?: boolean
  artifacts: TaskArtifact[]
}

export interface TaskArtifactSummary {
  total: number
  synced: number
  pending: number
  failed: number
  unsupported: number
  missing: number
}

export interface TaskArtifactsResponse {
  tasks: TaskArtifactGroup[]
  artifacts: TaskArtifact[]
  summary: TaskArtifactSummary
  sync_available: boolean
  source_error?: string
}

export interface TaskArtifactPreview {
  artifact_id: string
  filename: string
  contentType: string
  kind: 'text' | 'html' | 'image' | 'pdf' | 'binary'
  text?: string
  base64?: string
  size: number
  pages?: number
}

export interface TaskArtifactAttachment {
  artifact_id: string
  filename: string
  mime_type: string
  size: number
  data_base64: string
}

export interface LibraryPin {
  key: string
  kind: 'artifact' | 'item' | 'space'
  target_id: string
  resource_id?: string
  title: string
  subtitle?: string
  local: boolean
  pinned_at: string
  order: number
}

export interface LibraryPinsResponse {
  pins: LibraryPin[]
  collapsed: boolean
}

export interface ShareLinkPrincipal {
  type: 'user' | 'team' | 'group' | 'organization' | 'project_members' | string
  id: string
  label?: string
  name?: string
}

export interface ShareLink {
  id?: string
  link_id?: string
  url?: string
  url_masked?: string
  url_available?: boolean
  token_available?: boolean
  resource_id?: string
  resource_type?: string
  item_id?: string
  resource_name?: string
  resource_source?: string
  resource_source_label?: string
  owner_id?: string
  owner_name?: string
  visibility?: 'public' | 'internal' | string
  kind?: string
  scope_type?: string
  principals?: ShareLinkPrincipal[]
  role?: 'view' | 'edit' | 'manage' | string
  allow_download?: boolean
  has_password?: boolean
  expires_at?: string | null
  enabled?: boolean
  state?: 'active' | 'disabled' | 'expired' | 'revoked' | string
  revoked_at?: string | null
  source?: string
  source_link_id?: string
  sync_state?: string
  revoke_error?: string | null
  revoke_attempts?: number
  created_at?: string
  updated_at?: string
  access_count?: number
  last_accessed_at?: string | null
  can_manage?: boolean
  can_edit?: boolean
  can_revoke?: boolean
  legacy_route?: string
  events?: Array<Record<string, unknown>>
  rejected?: boolean
  retry_after_seconds?: number
}

export interface LibraryPrincipal {
  type: 'user' | 'team' | 'group' | 'organization' | 'project_members' | string
  id: string
  label?: string
  subtitle?: string
  pengbao_user_id?: string
}

export interface LibraryPrincipalsResponse {
  items: LibraryPrincipal[]
  total?: number
  limit?: number
  offset?: number
  has_more?: boolean
}

export interface ShareLinksResponse {
  links: ShareLink[]
  total?: number
  summary?: Record<string, number>
  facets?: Record<string, unknown>
  has_more?: boolean
}

export interface TaskArtifactIngestPayload {
  artifact_id: string
  task_id: string
  task_title: string
  filename: string
  title: string
  description?: string
  resource_type: string
  artifact_kind: string
  mime_type: string
  source: 'artifact'
  visibility: TaskArtifactVisibility
  shares: TaskArtifactShareGrant[]
  sha256: string
  size: number
  created_at: string
  updated_at: string
  event_seq?: number
  metadata?: Record<string, unknown>
  upload_confirmed?: boolean
  local_archive_only?: boolean
  source_session?: string
  version?: string | number
  update_reason?: string
  client?: string
  storage_location?: string
  artifact_name?: string
  session_id?: string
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
  'artifacts.list': { refresh?: boolean }
  'artifacts.read': { artifactId: string }
  'artifacts.open': { artifactId: string }
  'artifacts.sync': { artifactId?: string }
  'artifacts.share': {
    artifactId: string
    visibility: TaskArtifactVisibility
    shares?: TaskArtifactShareGrant[]
  }
  'artifacts.upload': { artifactId: string, visibility?: TaskArtifactVisibility, shares?: TaskArtifactShareGrant[] }
  'artifacts.attachment': { artifactId: string }
  'artifacts.reveal': { artifactId: string }
  'pins.list': Record<string, never>
  'pins.set': { pin: LibraryPin }
  'pins.remove': { key: string }
  'pins.moveTop': { key: string }
  'pins.setCollapsed': { collapsed: boolean }
  'pins.prune': { validKeys: string[] }
  'library.items': {
    scope?: string
    q?: string
    resource_type?: string
    source?: string
    location?: string
    sort?: string
    limit?: number
    offset?: number
    task_id?: string
    space_id?: string
  }
  'library.sets': Record<string, never>
  'library.set.create': { name: string, description?: string, visibility?: string, principals?: ShareLinkPrincipal[] }
  'library.set.update': { setId: string, name?: string, description?: string, visibility?: string, principals?: ShareLinkPrincipal[] }
  'library.set.references': { setId: string, itemIds: string[], wholeSet?: boolean }
  'library.principals': { q?: string, type?: string, limit?: number, offset?: number }
  'library.view.record': { item_id?: string, resource_id?: string }
  'shareLinks.list': {
    q?: string
    visibility?: string
    state?: string
    source?: string
    resource_id?: string
    item_id?: string
    link_id?: string
    mine_only?: boolean
    sort?: string
    order?: string
    limit?: number
    offset?: number
  }
  'shareLinks.create': Record<string, unknown>
  'shareLinks.get': { linkId: string }
  'shareLinks.update': { linkId: string, patch: Record<string, unknown> }
  'shareLinks.revoke': { linkId: string }
  'shareLinks.retry': { linkId: string }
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
  'projects.list',
  'artifacts.list',
  'artifacts.read',
  'artifacts.open',
  'artifacts.sync',
  'artifacts.share',
  'artifacts.upload',
  'artifacts.attachment',
  'artifacts.reveal',
  'pins.list',
  'pins.set',
  'pins.remove',
  'pins.moveTop',
  'pins.setCollapsed',
  'pins.prune',
  'library.items',
  'library.sets',
  'library.set.create',
  'library.set.update',
  'library.set.references',
  'library.principals',
  'library.view.record',
  'shareLinks.list',
  'shareLinks.create',
  'shareLinks.get',
  'shareLinks.update',
  'shareLinks.revoke',
  'shareLinks.retry'
]

export type KnowledgeIpcResult<T = unknown> =
  | { ok: true, result: T }
  | { ok: false, error: string, status?: number }
