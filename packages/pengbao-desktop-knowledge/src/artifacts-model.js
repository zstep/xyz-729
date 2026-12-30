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

function classifySource(item) {
  const metadata = metadataOf(item)
  const raw = String(item.source || metadata.source || '').toLowerCase()
  const type = String(item.resource_type || '').toLowerCase()
  if (raw.includes('web') || raw === 'web_artifact' || type === 'webpage' || type === 'html') return 'web_artifact'
  if (raw === 'task_artifact' || raw === 'artifact' || isTaskArtifactItem(item)) return 'task_artifact'
  if (raw === 'upload' || raw === 'uploaded') return 'upload'
  if (raw === 'note' || type === 'note') return 'note'
  if (raw === 'analysis' || type === 'analysis') return 'analysis'
  if (raw === 'dashboard' || type.startsWith('dashboard')) return 'dashboard'
  return 'platform'
}

function sourceKeyLabel(source) {
  switch (source) {
    case 'web_artifact': return 'source_web_artifact'
    case 'task_artifact': return 'source_task_artifact'
    case 'upload': return 'source_upload'
    case 'note': return 'source_note'
    case 'analysis': return 'source_analysis'
    case 'dashboard': return 'source_dashboard'
    case 'knowledge_set': return 'source_knowledge_set'
    default: return 'source_platform'
  }
}

function locationLabelKey(location) {
  switch (location) {
    case 'local': return 'storage_local'
    case 'team': return 'storage_team'
    case 'project': return 'storage_project'
    case 'personal': return 'storage_personal'
    case 'device': return 'storage_local'
    case 'mobile': return 'storage_mobile'
    default: return 'storage_cloud'
  }
}

/**
 * Build unified rows for V3 library tabs: local device artifacts, cloud items
 * (including web references and shared items) and knowledge sets, with model
 * assets removed and source/location metadata normalized for display.
 */
export function buildUnifiedRows({ artifactsResponse, items, sets = [], filterKey = '', query = '', sourceFilter = 'all', sort = 'updated' } = {}) {
  const libraryItems = filterLibraryItems(items)
  const localArtifacts = (Array.isArray(artifactsResponse?.artifacts) ? artifactsResponse.artifacts : [])
    .filter(artifact => !isModelAsset(artifact))
  const rows = []
  const matchedRemoteIds = new Set()

  for (const artifact of localArtifacts) {
    const kind = classifyArtifactKind(artifact)
    if (kind === null) continue
    const matched = libraryItems.find(item => !matchedRemoteIds.has(item.id) && matchesRemoteLocal(artifact, item))
    if (matched) matchedRemoteIds.add(matched.id)
    const title = artifact.title || artifact.filename
    const source = 'task_artifact'
    const matchedSource = matched ? classifySource(matched) : 'task_artifact'
    const location = matched ? 'cloud' : (artifact.storage === 'cloud' ? 'cloud' : 'local')
    rows.push({
      key: `artifact:${artifact.artifact_id}`,
      type: 'artifact',
      artifact,
      item: matched || null,
      remoteItem: matched || null,
      pinKey: `artifact:${artifact.artifact_id}`,
      title,
      filename: artifact.filename,
      description: artifact.description || '',
      taskId: artifact.task_id,
      taskTitle: artifact.task_title || matched?.metadata?.task_title || '未命名任务',
      kind,
      source: matched && matchedSource !== 'task_artifact' ? matchedSource : source,
      sourceLabelKey: matched && matchedSource !== 'task_artifact' ? sourceKeyLabel(matchedSource) : 'source_task_artifact',
      location,
      locationLabelKey: locationLabelKey(location),
      localAvailable: artifact.local_available !== false,
      hasLocalOriginal: artifact.local_available !== false,
      ownerName: matched?.owner_name || '',
      updatedAt: artifact.updated_at || matched?.updated_at || '',
      lastViewedAt: artifact.last_viewed_at || matched?.last_viewed_at || '',
      syncState: artifact.sync_state,
      syncError: artifact.sync_error,
      canManage: matched ? matched.can_manage !== false : true,
      resourceId: artifact.remote_resource_id || matched?.resource_id || '',
      visibility: artifact.visibility,
      shares: artifact.shares
    })
  }

  for (const item of libraryItems) {
    if (matchedRemoteIds.has(item.id)) continue
    const kind = classifyItemKind(item)
    if (kind === null) continue
    const metadata = metadataOf(item)
    if (item.kind === 'knowledge_set' || item.resource_type === 'knowledge_set') {
      const rawId = String(item.space_id || item.id || '').replace(/^set:/u, '')
      if (rawId === '') continue
      rows.push({
        key: `space:${rawId}`,
        type: 'set',
        artifact: null,
        item,
        remoteItem: item,
        pinKey: `space:${rawId}`,
        title: item.title || item.name || rawId,
        filename: item.title || rawId,
        description: item.description || '',
        taskId: '',
        taskTitle: '',
        kind: 'set',
        source: 'knowledge_set',
        sourceLabelKey: 'source_knowledge_set',
        sourceLabel: item.source_label || '',
        location: item.location || (item.space_kind === 'personal' ? 'personal' : 'team'),
        locationLabelKey: locationLabelKey(item.location || (item.space_kind === 'personal' ? 'personal' : 'team')),
        hasLocalOriginal: false,
        ownerName: item.owner_name || '',
        updatedAt: item.updated_at || '',
        lastViewedAt: item.last_viewed_at || '',
        syncState: 'cloud',
        canManage: item.can_manage !== false,
        resourceId: rawId,
        visibility: metadata.visibility || 'private',
        shares: [],
        setId: rawId,
        space: item
      })
      continue
    }
    const source = classifySource(item)
    const isTeam = item.space_kind === 'team' || item.space_kind === 'project' || metadata.space_kind === 'team'
    const isShared = item.access === 'viewer' || (item.can_manage === false && !isTeam)
    const location = item.location === 'local' || item.storage_location === 'local'
      ? 'local'
      : item.location
        ? item.location
        : isTeam ? (item.space_kind === 'project' ? 'project' : 'team') : 'cloud'
    const title = item.title || item.name || metadata.filename || item.id
    const filename = typeof metadata.filename === 'string' && metadata.filename !== '' ? metadata.filename : title
    rows.push({
      key: `item:${item.id}`,
      type: 'item',
      artifact: null,
      item,
      remoteItem: item,
      pinKey: `item:${item.id}`,
      title,
      filename,
      description: item.description || '',
      taskId: metadata.task_id || metadata.session_id || '',
      taskTitle: metadata.task_title || '',
      kind,
      source,
      sourceLabelKey: sourceKeyLabel(source),
      sourceLabel: item.source_label || '',
      location,
      locationLabelKey: locationLabelKey(location),
      locationLabel: item.location_label || item.storage_label || '',
      hasLocalOriginal: false,
      ownerName: item.owner_name || item.space_name || '',
      updatedAt: item.updated_at || item.created_at || '',
      lastViewedAt: item.last_viewed_at || '',
      syncState: 'cloud',
      canManage: item.can_manage !== false,
      resourceId: item.resource_id || '',
      visibility: metadata.visibility || ((item.space_kind === 'team' || item.space_kind === 'project') ? 'shared' : 'private'),
      shares: Array.isArray(metadata.shares) ? metadata.shares : [],
      teamVisible: isTeam,
      sharedVisible: isShared,
      canDownload: item.can_download !== false
    })
  }

  const existingSetIds = new Set(rows.filter(row => row.type === 'set' && row.setId).map(row => row.setId))
  for (const set of Array.isArray(sets) ? sets : []) {
    if (!set || isModelAsset(set)) continue
    const id = String(set.id || set.space_id || set.set_id || '').replace(/^set:/u, '')
    if (id === '' || existingSetIds.has(id)) continue
    existingSetIds.add(id)
    const visibility = set.visibility || (set.kind === 'personal' ? 'private' : 'shared')
    const location = set.kind === 'personal' || visibility === 'private' ? 'personal' : set.kind === 'project' ? 'project' : 'team'
    rows.push({
      key: `space:${id}`,
      type: 'set',
      artifact: null,
      item: set,
      remoteItem: null,
      pinKey: `space:${id}`,
      title: set.name || set.title || id,
      filename: set.name || id,
      description: set.description || '',
      taskId: '',
      taskTitle: '',
      kind: 'set',
      source: 'knowledge_set',
      sourceLabelKey: 'source_knowledge_set',
      location,
      locationLabelKey: locationLabelKey(location),
      hasLocalOriginal: false,
      ownerName: set.owner_name || '',
      updatedAt: set.updated_at || '',
      lastViewedAt: '',
      syncState: 'cloud',
      canManage: set.can_manage !== false,
      resourceId: id,
      visibility,
      shares: set.share_summary || [],
      itemCount: typeof set.item_count === 'number' ? set.item_count : 0,
      setId: id,
      space: set
    })
  }

  const needle = typeof query === 'string' ? query.trim().toLowerCase() : ''
  const filtered = rows.filter(row => {
    if (kindMatchesFilter(row.kind, filterKey) === false) return false
    if (sourceFilter && sourceFilter !== 'all') {
      if (sourceFilter === 'web' && row.source !== 'web_artifact') return false
      if (sourceFilter === 'task' && row.source !== 'task_artifact') return false
      if (sourceFilter === 'device' && row.location !== 'local') return false
      if (sourceFilter === 'cloud' && row.location === 'local') return false
    }
    if (needle === '') return true
    return [row.title, row.filename, row.description, row.taskTitle, row.ownerName, row.sourceLabel, row.locationLabel]
      .some(value => typeof value === 'string' && value.toLowerCase().includes(needle))
  })
  filtered.sort((left, right) => {
    if (sort === 'recent') {
      return (timeValue(right.lastViewedAt) || timeValue(right.updatedAt)) - (timeValue(left.lastViewedAt) || timeValue(left.updatedAt))
    }
    return timeValue(right.updatedAt) - timeValue(left.updatedAt)
  })
  return filtered
}

function kindMatchesFilter(kind, filterKey) {
  if (!filterKey) return true
  if (filterKey === 'set') return kind === 'set'
  if (kind === 'set') return filterKey === 'set'
  return matchesTypeFilter(kind, filterKey)
}
