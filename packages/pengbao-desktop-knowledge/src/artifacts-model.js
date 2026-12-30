import {
  classifyArtifactKind,
  classifyItemKind,
  filterLibraryItems,
  isModelAsset,
  isTaskArtifactItem,
  matchesTypeFilter,
  metadataOf
} from './filters.js'

function timeValue(value) {
  if (typeof value !== 'string') return 0
  const parsed = Date.parse(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function textMatches(query, ...values) {
  const needle = typeof query === 'string' ? query.trim().toLowerCase() : ''
  if (needle === '') return true
  return values.some(value => typeof value === 'string' && value.toLowerCase().includes(needle))
}

function remoteArtifactTaskId(item) {
  const metadata = metadataOf(item)
  if (typeof metadata.task_id === 'string' && metadata.task_id.trim() !== '') return metadata.task_id.trim()
  if (typeof metadata.session_id === 'string' && metadata.session_id.trim() !== '') return metadata.session_id.trim()
  if (typeof item.source_ref === 'string' && /^(?:task_artifact|artifact):/iu.test(item.source_ref)) return item.source_ref
  const metadataTitle = typeof metadata.task_title === 'string' && metadata.task_title.trim() !== '' ? metadata.task_title.trim() : ''
  return metadataTitle ? `title:${metadataTitle}` : `item:${item.id}`
}

function remoteArtifactTaskTitle(item) {
  const metadata = metadataOf(item)
  if (typeof metadata.task_title === 'string' && metadata.task_title.trim() !== '') return metadata.task_title.trim()
  if (typeof metadata.title === 'string' && metadata.title.trim() !== '') return metadata.title.trim()
  return '其他任务'
}

function sourceKeyForItem(item) {
  const metadata = metadataOf(item)
  const source = typeof metadata.source === 'string' ? metadata.source.toLowerCase() : ''
  if (isTaskArtifactItem(item)) return 'source_artifact'
  if (source === 'upload' || source === 'uploaded' || source === 'manual' || source === 'file_upload') return 'source_upload'
  if (item.resource_type === 'image' || item.resource_type === 'analysis' || item.resource_type === 'webpage') return 'source_generated'
  return 'source_platform'
}

function matchesRemoteLocal(local, item) {
  const metadata = metadataOf(item)
  if (local.remote_item_id && (item.id === local.remote_item_id || item.item_id === local.remote_item_id)) return true
  if (typeof metadata.artifact_id === 'string' && metadata.artifact_id === local.artifact_id) return true
  if (typeof metadata.artifact_id === 'string' && metadata.artifact_id !== '' && metadata.artifact_id !== local.artifact_id) return false
  const taskId = remoteArtifactTaskId(item)
  if (taskId !== local.task_id) return false
  const metadataTitle = typeof metadata.filename === 'string' && metadata.filename !== '' ? metadata.filename : item.title
  return metadataTitle === local.filename || metadataTitle === local.title
}

/**
 * Merge locally discovered task artifacts with platform library items for the
 * table views. Model assets are removed from both sources.
 */
export function buildLibraryModel({ artifactsResponse, items, filterKey = '', query = '' } = {}) {
  const summary = artifactsResponse?.summary || { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 }
  const localArtifacts = (Array.isArray(artifactsResponse?.artifacts) ? artifactsResponse.artifacts : [])
    .filter(artifact => !isModelAsset(artifact))
  const libraryItems = filterLibraryItems(items)
  const remoteArtifactItems = libraryItems.filter(isTaskArtifactItem)
  const nonTaskItems = libraryItems.filter(item => !isTaskArtifactItem(item))

  const matchedRemoteIds = new Set()
  const taskRows = []
  for (const artifact of localArtifacts) {
    const kind = classifyArtifactKind(artifact)
    if (kind === null) continue
    const matched = remoteArtifactItems.find(item => !matchedRemoteIds.has(item.id) && matchesRemoteLocal(artifact, item))
    if (matched) matchedRemoteIds.add(matched.id)
    const taskTitle = matched ? remoteArtifactTaskTitle(matched) : artifact.task_title
    const source = 'artifact'
    const updatedAt = artifact.updated_at || matched?.updated_at || ''
    if (!matchesTypeFilter(kind, filterKey)) continue
    if (!textMatches(query, artifact.filename, artifact.title, artifact.description, taskTitle, artifact.task_title)) continue
    taskRows.push({
      key: `local:${artifact.artifact_id}`,
      artifact,
      remoteItem: matched || null,
      kind,
      title: artifact.title || artifact.filename,
      filename: artifact.filename,
      description: artifact.description || '',
      taskId: artifact.task_id,
      taskTitle: taskTitle || artifact.task_title || '未命名任务',
      source,
      storage: matched ? 'cloud' : (artifact.storage === 'cloud' ? 'cloud' : 'local'),
      syncState: matched ? (artifact.sync_state === 'synced' ? 'synced' : artifact.sync_state) : artifact.sync_state,
      syncError: artifact.sync_error,
      updatedAt,
      visibility: artifact.visibility,
      shares: artifact.shares,
      localAvailable: artifact.local_available !== false
    })
  }
  for (const item of remoteArtifactItems) {
    if (matchedRemoteIds.has(item.id)) continue
    const kind = classifyItemKind(item)
    if (kind === null) continue
    const taskId = remoteArtifactTaskId(item)
    const taskTitle = remoteArtifactTaskTitle(item)
    const metadata = metadataOf(item)
    const filename = typeof metadata.filename === 'string' && metadata.filename !== '' ? metadata.filename : item.title
    if (!matchesTypeFilter(kind, filterKey)) continue
    if (!textMatches(query, filename, item.title, item.description, taskTitle)) continue
    taskRows.push({
      key: `remote:${item.id}`,
      artifact: null,
      remoteItem: item,
      kind,
      title: item.title || filename,
      filename,
      description: item.description || '',
      taskId,
      taskTitle,
      source: 'artifact',
      storage: 'cloud',
      syncState: 'synced',
      syncError: undefined,
      updatedAt: item.updated_at || item.created_at || '',
      visibility: typeof metadata.visibility === 'string' ? metadata.visibility : 'private',
      shares: Array.isArray(metadata.shares) ? metadata.shares : [],
      localAvailable: false
    })
  }
  taskRows.sort((a, b) => timeValue(b.updatedAt) - timeValue(a.updatedAt))
  const groupMap = new Map()
  for (const row of taskRows) {
    const existing = groupMap.get(row.taskId)
    if (existing === undefined) {
      groupMap.set(row.taskId, {
        task_id: row.taskId,
        task_title: row.taskTitle,
        updated_at: row.updatedAt,
        rows: [row]
      })
    } else {
      existing.rows.push(row)
      if (timeValue(row.updatedAt) > timeValue(existing.updated_at)) existing.updated_at = row.updatedAt
    }
  }
  const taskGroups = [...groupMap.values()].sort((a, b) => timeValue(b.updated_at) - timeValue(a.updated_at))

  const otherRows = []
  for (const item of nonTaskItems) {
    if (isModelAsset(item)) continue
    const kind = classifyItemKind(item)
    if (kind === null) continue
    if (!matchesTypeFilter(kind, filterKey)) continue
    if (!textMatches(query, item.title, item.description, item.space_name)) continue
    otherRows.push({
      key: `item:${item.id}`,
      item,
      kind,
      source: sourceKeyForItem(item),
      storage: 'cloud',
      updatedAt: item.updated_at || item.created_at || ''
    })
  }
  otherRows.sort((a, b) => timeValue(b.updatedAt) - timeValue(a.updatedAt))

  return { taskGroups, otherRows, summary, artifactsResponse }
}

/** Build display rows for non-grouped library views (mine, team, space). */
export function buildLibraryRows(items) {
  const rows = []
  for (const item of filterLibraryItems(items)) {
    if (isModelAsset(item)) continue
    const kind = classifyItemKind(item)
    if (kind === null) continue
    rows.push({
      key: `item:${item.id}`,
      item,
      kind,
      source: sourceKeyForItem(item),
      storage: 'cloud',
      updatedAt: item.updated_at || item.created_at || ''
    })
  }
  rows.sort((a, b) => timeValue(b.updatedAt) - timeValue(a.updatedAt))
  return rows
}
