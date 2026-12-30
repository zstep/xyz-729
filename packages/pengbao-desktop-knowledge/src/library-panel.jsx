import React from 'react'
import { readFileAsBase64 } from './api.js'
import { formatScore, splitCitationMarkers } from './tool-results.js'
import { buildUnifiedRows } from './artifacts-model.js'
import { filterLibraryHits, ITEM_TYPE_FILTERS, isModelAsset, metadataOf } from './filters.js'
import {
  ArtifactIcon,
  ArtifactPreviewModal,
  ItemPreviewSection,
  LibraryRows,
  PanelModal,
  Spinner,
  UploadConfirmModal,
  kindLabelOf
} from './artifacts-view.jsx'
import { PrincipalEditor, ShareLinksModal } from './share-links-view.jsx'

const EMPTY_ARTIFACTS = {
  tasks: [],
  artifacts: [],
  summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
  sync_available: false
}

const PRIMARY_TABS = ['recent', 'task', 'mine', 'team', 'shared', 'pinned']
const EMPTY_PINS = { pins: [], collapsed: false }
const TAB_LABEL_KEYS = {
  recent: 'nav_recent',
  task: 'nav_tasks',
  mine: 'nav_mine',
  team: 'nav_org',
  shared: 'nav_shared',
  pinned: 'nav_pinned'
}

function formatTime(value, t) {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  try {
    return date.toLocaleString(t('k1'), { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  } catch {
    return value
  }
}

function errorText(error, t) {
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return t('error_generic')
}

function kindLabel(kind, t) {
  if (kind === 'personal') return t('k2')
  if (kind === 'project') return t('k3')
  if (kind === 'team') return t('k4')
  return kind || t('k5')
}

function visibilityLabel(value, t) {
  if (value === 'private') return t('k12')
  if (value === 'shared') return t('k13')
  if (value === 'public') return t('k14')
  if (value === 'selected') return t('visibility_shared')
  if (value === 'team') return t('share_visibility_internal')
  return value || ''
}

function shareTypeLabel(value, t) {
  if (value === 'user') return t('k15')
  if (value === 'organization' || value === 'team') return t('k16')
  if (value === 'project_members') return t('k17')
  if (value === 'link') return t('k19')
  return value
}

function typeLabel(type, t) {
  const map = {
    note: 'type_note',
    document: 'type_document',
    analysis: 'type_analysis',
    webpage: 'type_webpage',
    'dashboard.web': 'type_dashboard_web',
    'dashboard.native': 'type_dashboard_native',
    'dashboard.superset': 'type_dashboard_superset'
  }
  return map[type] ? t(map[type]) : (type || t('k20'))
}

function typeFilterLabel(key, t) {
  if (key === 'set') return t('source_knowledge_set')
  if (key === 'dashboard') return t('type_dashboard')
  const map = { image: 'type_image', webpage: 'type_webpage', pdf: 'type_pdf', report: 'type_report', document: 'type_document', note: 'type_note', analysis: 'type_analysis' }
  return map[key] ? t(map[key]) : (key || t('k93'))
}

function statusLabel(status, t) {
  if (status === 'indexed') return t('k6')
  if (status === 'indexing') return t('k7')
  if (status === 'pending') return t('k8')
  if (status === 'failed') return t('k9')
  if (status === 'deleted') return t('k10')
  if (status === 'reference_only') return t('status_reference_only')
  return status || t('k11')
}

function statusTone(status) {
  if (status === 'indexed') return 'success'
  if (status === 'failed') return 'danger'
  if (status === 'indexing' || status === 'pending') return 'warn'
  return ''
}

function canManageSpace(space) {
  return !!space && space.can_manage === true
}

function canManageItem(item) {
  return !!item && item.can_manage !== false
}

function useStoreSnapshot(store, fallback) {
  const subscribe = React.useCallback(listener => {
    try { return store?.subscribe ? store.subscribe(listener) : () => {} } catch { return () => {} }
  }, [store])
  const getSnapshot = React.useCallback(() => {
    try { return store?.getSnapshot ? store.getSnapshot() : fallback } catch { return fallback }
  }, [store, fallback])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function Modal({ title, onClose, wide = false, busy = false, children, t }) {
  return (
    <PanelModal title={title} onClose={onClose} extraWide={wide} busy={busy} t={t}>
      {children}
    </PanelModal>
  )
}

function MarkerText({ text, documentCitations, dataCitations, onDoc, onData }) {
  const segments = splitCitationMarkers(text)
  if (segments.length === 0) return <>{text}</>
  return segments.map((segment, index) => {
    if (segment.type === 'text') return <React.Fragment key={index}>{segment.text}</React.Fragment>
    const list = segment.type === 'doc' ? documentCitations : dataCitations
    const target = Array.isArray(list) ? list.find((entry, position) => (entry?.index ?? position + 1) === segment.index) : undefined
    return (
      <button
        key={index}
        type="button"
        className="pb-knowledge-marker"
        data-kind={segment.type}
        title={target?.title || segment.raw}
        onClick={event => {
          event.stopPropagation()
          if (segment.type === 'doc') onDoc?.(segment.index, target)
          else onData?.(segment.index, target)
        }}
      >
        {segment.raw}
      </button>
    )
  })
}

function TabIcon({ tab }) {
  const paths = {
    recent: ['M12 7v5l4 2', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
    task: ['M3 6q0-2 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    mine: ['M5 20V5h4v15z', 'M11 5v15', 'M14 6l4-1 4 14-4 1z'],
    team: ['M15 21v-2q0-5-6-5t-6 5v2', 'M9 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8', 'M16 4q6 3 0 7', 'M18 14q4 1 4 6'],
    shared: ['M3 5h18v15H3z', 'M3 6l9 7 9-7'],
    pinned: ['M9 3h6l1 7 4 5H4l4-5z', 'M12 15v7']
  }[tab] || ['M4 5.5h16v13H4z']
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )
}

export function KnowledgePanel({ api, navigation, t, pinStore, composerBridge, openSession }) {
  const pinSnapshot = useStoreSnapshot(pinStore, EMPTY_PINS)
  const pinKeys = React.useMemo(() => new Set((pinSnapshot.pins || []).map(pin => pin.key)), [pinSnapshot.pins])
  const pinList = Array.isArray(pinSnapshot.pins) ? pinSnapshot.pins : []

  const [activeTab, setActiveTab] = React.useState('recent')
  const [selectedSet, setSelectedSet] = React.useState(null)
  const [mode, setMode] = React.useState('library')
  const [spaces, setSpaces] = React.useState([])
  const [sets, setSets] = React.useState([])
  const [projects, setProjects] = React.useState([])
  const [spacesLoading, setSpacesLoading] = React.useState(false)
  const [spacesError, setSpacesError] = React.useState('')
  const [spacesLoaded, setSpacesLoaded] = React.useState(false)
  const [items, setItems] = React.useState([])
  const [itemsLegacy, setItemsLegacy] = React.useState(false)
  const [itemsLoading, setItemsLoading] = React.useState(false)
  const [itemsError, setItemsError] = React.useState('')
  const [itemsLoaded, setItemsLoaded] = React.useState(false)
  const [artifactData, setArtifactData] = React.useState(EMPTY_ARTIFACTS)
  const [artifactsLoading, setArtifactsLoading] = React.useState(false)
  const [artifactsError, setArtifactsError] = React.useState('')
  const [artifactsLoaded, setArtifactsLoaded] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const [typeFilter, setTypeFilter] = React.useState('')
  const [sourceFilter, setSourceFilter] = React.useState('all')
  const [sort, setSort] = React.useState('updated')
  const [notice, setNotice] = React.useState('')
  const [busy, setBusy] = React.useState('')

  const [detail, setDetail] = React.useState({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })
  const [artifactPreview, setArtifactPreview] = React.useState({ open: false, row: null })
  const [uploadConfirm, setUploadConfirm] = React.useState({ open: false, row: null, mode: 'upload' })
  const [shareModal, setShareModal] = React.useState({ open: false, mode: 'resource', target: null })
  const [infoModal, setInfoModal] = React.useState({ open: false, row: null })
  const [newSet, setNewSet] = React.useState({ open: false, name: '', description: '', visibility: 'private', principals: [], busy: false, error: '' })
  const [newDoc, setNewDoc] = React.useState({ open: false, spaceId: '', title: '', description: '', content: '', resourceType: 'note', sourceUrl: '', busy: false, error: '' })
  const [uploadState, setUploadState] = React.useState({ open: false, spaceId: '', file: null, title: '', description: '', busy: false, error: '' })
  const [shareSpace, setShareSpace] = React.useState({ open: false, space: null, shares: [], loading: false, error: '', created: null, busy: false })
  const [searchState, setSearchState] = React.useState({ query: '', spaceId: '', mode: 'hybrid', loading: false, error: '', result: null })
  const [askState, setAskState] = React.useState({ query: '', spaceId: '', mode: 'hybrid', includeData: true, loading: false, error: '', result: null, highlightData: null })
  const [saveAnswer, setSaveAnswer] = React.useState({ open: false, title: '', spaceId: '', busy: false, error: '' })
  const [pendingArtifactId, setPendingArtifactId] = React.useState('')

  const personalSpace = React.useMemo(() => spaces.find(space => space.kind === 'personal') || null, [spaces])
  const writableSpaces = React.useMemo(() => spaces.filter(space => canManageSpace(space)), [spaces])
  const knowledgeSets = React.useMemo(() => {
    const list = sets.length > 0 ? sets : spaces.filter(space => space.kind === 'team' || space.kind === 'project' || space.kind === 'knowledge_set')
    const seen = new Set()
    const out = []
    for (const space of list) {
      if (!space || !space.id || seen.has(space.id) || isModelAsset(space)) continue
      seen.add(space.id)
      out.push(space)
    }
    return out
  }, [sets, spaces])

  const flash = React.useCallback(message => {
    setNotice(message)
    setTimeout(() => setNotice(current => current === message ? '' : current), 3500)
  }, [])

  const loadArtifacts = React.useCallback(async (options = {}) => {
    if (!api || typeof api.listTaskArtifacts !== 'function') return
    if (options.silent !== true) setArtifactsLoading(true)
    setArtifactsError('')
    try {
      const result = await api.listTaskArtifacts(options.refresh === true ? { refresh: true } : {})
      const normalized = result && typeof result === 'object' ? { ...EMPTY_ARTIFACTS, ...result } : EMPTY_ARTIFACTS
      setArtifactData(normalized)
      return normalized
    } catch (error) {
      setArtifactsError(errorText(error, t))
    } finally {
      setArtifactsLoaded(true)
      if (options.silent !== true) setArtifactsLoading(false)
    }
  }, [api])

  const refreshSpaces = React.useCallback(async () => {
    if (!api) return
    setSpacesLoading(true)
    setSpacesError('')
    try {
      const spaceList = typeof api.listSpaces === 'function' ? await api.listSpaces() : []
      setSpaces(Array.isArray(spaceList) ? spaceList : [])
      if (typeof api.listLibrarySets === 'function') {
        try {
          const setList = await api.listLibrarySets()
          setSets(Array.isArray(setList) ? setList.map(entry => {
            const rawId = String(entry?.id || entry?.space_id || '').replace(/^set:/u, '')
            return { ...entry, id: rawId || entry?.id, space_id: rawId || entry?.space_id }
          }) : [])
        } catch {
          setSets([])
        }
      } else {
        setSets([])
      }
    } catch (error) {
      setSpacesError(errorText(error, t))
    } finally {
      setSpacesLoaded(true)
      setSpacesLoading(false)
    }
  }, [api])

  const refreshProjects = React.useCallback(async () => {
    if (!api || typeof api.listProjects !== 'function') return
    try {
      const list = await api.listProjects()
      setProjects(Array.isArray(list) ? list : [])
    } catch {
      setProjects([])
    }
  }, [api])

  const loadTabItems = React.useCallback(async (tab = activeTab, setTarget = selectedSet) => {
    if (!api) return
    setItemsLoading(true)
    setItemsError('')
    try {
      const scopeMap = { recent: 'recent', task: 'task', mine: 'mine', team: 'team', shared: 'shared', pinned: 'all' }
      const scope = scopeMap[tab] || 'all'
      const params = { limit: 200, sort: tab === 'recent' ? 'recent' : 'updated' }
      if (tab === 'team' && setTarget?.id) params.space_id = setTarget.id
      let result
      if (typeof api.listLibraryItems === 'function') {
        result = await api.listLibraryItems(tab === 'pinned' ? { ...params, scope: 'all' } : { ...params, scope })
        setItemsLegacy(result?.legacy === true)
      } else if (typeof api.listItems === 'function') {
        result = await api.listItems({ limit: 200, ...(tab === 'team' && setTarget?.id ? { space_id: setTarget.id } : {}) })
        setItemsLegacy(true)
      } else {
        result = { items: [], total: 0 }
        setItemsLegacy(true)
      }
      setItems(Array.isArray(result?.items) ? result.items : [])
    } catch (error) {
      setItemsError(errorText(error, t))
      setItems([])
    } finally {
      setItemsLoaded(true)
      setItemsLoading(false)
    }
  }, [api, activeTab, selectedSet])

  const validatePins = React.useCallback(async (artifactSnapshot) => {
    if (!pinStore || typeof pinStore.supported !== 'function' || !pinStore.supported() || !api) return
    try {
      const artifactSnapshotCurrent = artifactSnapshot || artifactData
      const allArtifacts = Array.isArray(artifactSnapshotCurrent?.artifacts) ? artifactSnapshotCurrent.artifacts : []
      let allItems = []
      if (typeof api.listLibraryItems === 'function') {
        const result = await api.listLibraryItems({ scope: 'all', limit: 200 })
        allItems = Array.isArray(result?.items) ? result.items : []
      } else if (typeof api.listItems === 'function') {
        const result = await api.listItems({ limit: 200 })
        allItems = Array.isArray(result?.items) ? result.items : []
      }
      const valid = []
      for (const artifact of allArtifacts) {
        if (artifact?.local_available !== false || artifact?.remote_item_id) valid.push(`artifact:${artifact.artifact_id}`)
      }
      for (const item of allItems) {
        if (item?.id) valid.push(`item:${item.id}`)
      }
      for (const space of knowledgeSets) {
        if (space?.id) valid.push(`space:${space.id}`)
      }
      await pinStore.prune(valid)
    } catch {
      // Pin validation is best-effort; the next refresh retries.
    }
  }, [api, artifactData, knowledgeSets, pinStore])

  React.useEffect(() => {
    if (!api) return
    let cancelled = false
    void (async () => {
      await Promise.all([refreshSpaces(), refreshProjects(), loadArtifacts({ refresh: true })])
      if (cancelled) return
      if (pinStore && typeof pinStore.load === 'function') await pinStore.load()
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api])

  React.useEffect(() => {
    if (!api) return
    void loadTabItems(activeTab, selectedSet)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, selectedSet?.id, api])

  React.useEffect(() => {
    if (!artifactsLoaded || !spacesLoaded || !itemsLoaded) return
    void validatePins()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifactsLoaded, spacesLoaded, itemsLoaded])

  React.useEffect(() => {
    if (!api || typeof api.listTaskArtifacts !== 'function') return undefined
    const timer = setInterval(() => { void loadArtifacts({ silent: true }) }, 20_000)
    return () => clearInterval(timer)
  }, [api, loadArtifacts])

  const fetchDetailRaw = React.useCallback(async item => {
    if (!api || !item?.id || typeof api.getRaw !== 'function') return
    setDetail(prev => prev.item?.id === item.id ? ({ ...prev, rawLoading: true, rawError: '', raw: null }) : prev)
    try {
      const raw = await api.getRaw(item.id)
      setDetail(prev => prev.item?.id === item.id ? ({ ...prev, raw, rawLoading: false }) : prev)
    } catch (error) {
      setDetail(prev => prev.item?.id === item.id ? ({ ...prev, rawLoading: false, rawError: errorText(error, t) }) : prev)
    }
  }, [api])

  const openDetail = React.useCallback(async itemId => {
    if (!api || !itemId) return
    setDetail({ open: true, item: null, loading: true, error: '', raw: null, rawLoading: false, rawError: '' })
    try {
      const item = await api.getItem(itemId)
      setDetail(prev => ({ ...prev, item: item || null, loading: false, error: item ? '' : t('k31') }))
      if (item) {
        if (typeof api.recordLibraryView === 'function') void api.recordLibraryView({ item_id: item.item_id || item.id, ...(item.resource_id ? { resource_id: item.resource_id } : {}) })
        const kind = item.preview_kind || kindOfItem(item)
        const viewer = item.viewer_url || item.metadata?.embed_url || item.metadata?.viewer_url
        if (['image', 'webpage', 'pdf', 'report', 'analysis', 'html'].includes(kind) || Boolean(viewer)) void fetchDetailRaw(item)
      }
    } catch (error) {
      const message = errorText(error, t)
      setDetail(prev => ({ ...prev, loading: false, error: message }))
      const status = error && typeof error === 'object' && typeof error.status === 'number' ? error.status : undefined
      if ((status === 403 || status === 404 || /没有权限|forbidden|not found|不存在|已撤销/u.test(message)) && pinStore && typeof pinStore.unpin === 'function' && pinKeys.has(`item:${itemId}`)) {
        void pinStore.unpin(`item:${itemId}`)
      }
    }
  }, [api, fetchDetailRaw, t, pinStore, pinKeys])

  React.useEffect(() => {
    if (!pendingArtifactId || !artifactsLoaded) return
    const rows = buildUnifiedRows({ artifactsResponse: artifactData, items: [], sets: [], query: '', filterKey: '', sourceFilter: 'all' })
    const row = rows.find(entry => entry.type === 'artifact' && entry.artifact?.artifact_id === pendingArtifactId)
    if (row) {
      setArtifactPreview({ open: true, row })
      setPendingArtifactId('')
    } else if (!artifactsLoading) {
      setPendingArtifactId('')
    }
  }, [artifactData, artifactsLoaded, artifactsLoading, pendingArtifactId])

  React.useEffect(() => {
    if (!navigation || typeof navigation.subscribe !== 'function') return undefined
    const handle = () => {
      const snapshot = navigation.getSnapshot()
      if (!snapshot || snapshot.requestId === 0) return
      if (snapshot.kind === 'item' && snapshot.itemId) {
        setMode('library')
        void openDetail(snapshot.itemId)
      } else if (snapshot.kind === 'artifact' && snapshot.artifactId) {
        setMode('library')
        setPendingArtifactId(snapshot.artifactId)
      } else if (snapshot.kind === 'search') {
        setMode('search')
        setSearchState(prev => ({ ...prev, query: snapshot.query || '' }))
        if ((snapshot.query || '').trim() !== '') void runSearch(snapshot.query, '')
      } else if (snapshot.kind === 'pinned') {
        setMode('library')
        setActiveTab('pinned')
      } else if (snapshot.kind === 'items') {
        setMode('library')
        if (snapshot.tab === 'pinned') setActiveTab('pinned')
        else if (snapshot.spaceId) {
          const space = spaces.find(entry => entry.id === snapshot.spaceId) || knowledgeSets.find(entry => entry.id === snapshot.spaceId) || { id: snapshot.spaceId, name: snapshot.spaceId }
          setSelectedSet(space)
          setActiveTab('team')
        } else setActiveTab('recent')
      }
    }
    const off = navigation.subscribe(handle)
    const current = navigation.getSnapshot()
    if (current && current.requestId > 0) handle()
    return typeof off === 'function' ? off : undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation, openDetail, spaces, knowledgeSets])

  const rows = React.useMemo(() => buildUnifiedRows({
    artifactsResponse: artifactData,
    items,
    sets: activeTab === 'team' || activeTab === 'pinned' ? knowledgeSets : [],
    filterKey: typeFilter,
    query,
    sourceFilter,
    sort: activeTab === 'recent' ? 'recent' : 'updated'
  }), [artifactData, items, knowledgeSets, activeTab, typeFilter, query, sourceFilter])

  const visibleRows = React.useMemo(() => {
    let out = rows
    if (activeTab === 'task') {
      out = rows.filter(row => row.source === 'task_artifact')
    } else if (activeTab === 'mine') {
      out = itemsLegacy
        ? rows.filter(row => row.type === 'artifact' || !row.teamVisible && !row.sharedVisible)
        : rows.filter(row => row.type === 'artifact' || row.type === 'item')
    } else if (activeTab === 'team') {
      if (selectedSet) {
        out = rows.filter(row => row.type === 'item' || row.type === 'artifact' || row.type === 'set')
      } else {
        out = itemsLegacy
          ? rows.filter(row => row.type === 'set' || row.teamVisible)
          : rows.filter(row => row.type === 'set' || row.type === 'item' || row.type === 'artifact')
      }
    } else if (activeTab === 'shared') {
      out = rows.filter(row => row.type === 'item' && (itemsLegacy ? row.sharedVisible : true))
    } else if (activeTab === 'pinned') {
      out = rows.filter(row => rowPinned(row))
    }
    if (activeTab === 'pinned') {
      const ordered = []
      for (const pin of pinList) {
        const found = out.find(row => pinKeysForRow(row).includes(pin.key))
        if (found && !ordered.includes(found)) ordered.push(found)
      }
      for (const row of out) if (!ordered.includes(row)) ordered.push(row)
      out = ordered
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, activeTab, selectedSet, itemsLegacy, pinList, pinKeys])

  function pinKeysForRow(row) {
    if (!row) return []
    const keys = [row.pinKey]
    if (row.item?.id) keys.push(`item:${row.item.id}`)
    if (row.artifact?.artifact_id) keys.push(`artifact:${row.artifact.artifact_id}`)
    if (row.setId) keys.push(`space:${row.setId}`)
    return keys.filter(Boolean)
  }

  function rowPinned(row) {
    return pinKeysForRow(row).some(key => pinKeys.has(key))
  }

  async function togglePin(row) {
    if (!pinStore || typeof pinStore.supported !== 'function' || !pinStore.supported()) {
      flash(t('pin_unavailable'))
      return
    }
    const existing = pinKeysForRow(row).find(key => pinKeys.has(key))
    if (existing) {
      await pinStore.unpin(existing)
      flash(t('pin_removed'))
      return
    }
    const target = row.type === 'artifact'
      ? { key: `artifact:${row.artifact.artifact_id}`, kind: 'artifact', target_id: row.artifact.artifact_id, title: row.title, subtitle: row.locationLabelKey ? t(row.locationLabelKey) : '', local: true }
      : row.type === 'set'
        ? { key: `space:${row.setId}`, kind: 'space', target_id: row.setId, title: row.title, subtitle: t('source_knowledge_set'), local: false }
        : { key: `item:${row.item.id}`, kind: 'item', target_id: row.item.id, resource_id: row.resourceId || undefined, title: row.title, subtitle: row.sourceLabel || (row.sourceLabelKey ? t(row.sourceLabelKey) : ''), local: false }
    await pinStore.pin(target)
    flash(t('pin_added_sidebar'))
  }

  function attachRow(row) {
    if (!composerBridge || typeof composerBridge.attach !== 'function') {
      flash(t('picker_attach_failed'))
      return
    }
    const payload = row.type === 'artifact'
      ? { type: 'artifact', artifactId: row.artifact.artifact_id, title: row.title }
      : row.type === 'set'
        ? { type: 'set', id: row.setId, title: row.title }
        : { type: 'item', itemId: row.item.id, resourceId: row.resourceId, title: row.title }
    void composerBridge.attach([payload]).then(result => {
      flash(result?.queued ? t('pin_queued') : t('pin_added'))
    }).catch(error => flash(errorText(error, t)))
  }

  function openRow(row) {
    if (row.type === 'set') {
      setSelectedSet(row.space || row.item)
      setActiveTab('team')
      return
    }
    if (row.type === 'artifact') {
      if (row.artifact.local_available !== false) {
        setArtifactPreview({ open: true, row })
      } else if (row.remoteItem) {
        void openDetail(row.remoteItem.id)
      } else {
        setArtifactPreview({ open: true, row })
      }
      return
    }
    void openDetail(row.item.id)
  }

  function openUploadConfirm(rowOrArtifact, modeValue) {
    const row = rowOrArtifact?.type === 'artifact' ? rowOrArtifact : { type: 'artifact', artifact: rowOrArtifact, title: rowOrArtifact.filename }
    if (modeValue === 'share' && row.artifact?.remote_item_id) {
      openShareTarget({
        resourceType: row.remoteItem?.resource_type || row.artifact.resource_type || 'document',
        resourceId: row.artifact.remote_resource_id || row.remoteItem?.resource_id || row.artifact.remote_item_id,
        itemId: row.remoteItem?.id || row.artifact.remote_item_id,
        title: row.title || row.artifact.filename,
        artifactId: row.artifact.artifact_id
      })
      return
    }
    setUploadConfirm({ open: true, row, mode: modeValue })
  }

  async function confirmUpload() {
    const row = uploadConfirm.row
    const artifact = row?.artifact
    if (!artifact || !api || typeof api.uploadTaskArtifact !== 'function') throw new Error(t('upload_unsupported'))
    setBusy(`upload:${artifact.artifact_id}`)
    try {
      const result = await api.uploadTaskArtifact(artifact.artifact_id)
      if (result && Array.isArray(result.artifacts)) {
        setArtifactData({ ...EMPTY_ARTIFACTS, ...result })
      } else {
        await loadArtifacts({ silent: true })
      }
      const updated = (result?.artifacts || artifactData.artifacts || []).find(entry => entry.artifact_id === artifact.artifact_id) || { ...artifact }
      setUploadConfirm({ open: false, row: null, mode: 'upload' })
      if (uploadConfirm.mode === 'share') {
        openShareTarget({
          resourceType: artifact.resource_type || 'document',
          resourceId: updated.remote_resource_id || updated.remote_item_id || '',
          itemId: updated.remote_item_id || '',
          title: artifact.filename || artifact.title,
          artifactId: artifact.artifact_id
        })
      } else {
        flash(uploadConfirm.mode === 'update' ? t('upload_update_success') : t('upload_success'))
      }
      void validatePins()
    } catch (error) {
      throw error
    } finally {
      setBusy('')
    }
  }

  function openShareTarget(target) {
    if (!target?.resourceId) {
      flash(t('share_missing_resource'))
      return
    }
    setShareModal({ open: true, mode: 'resource', target })
  }

  function openShareForRow(row) {
    if (row.type === 'artifact') {
      const artifact = row.artifact
      if (!artifact.remote_item_id && !row.remoteItem) {
        openUploadConfirm(row, 'share')
        return
      }
      openShareTarget({
        resourceType: row.remoteItem?.resource_type || artifact.resource_type || 'document',
        resourceId: artifact.remote_resource_id || row.remoteItem?.resource_id || artifact.remote_item_id,
        itemId: row.remoteItem?.id || artifact.remote_item_id,
        title: row.title || artifact.filename,
        artifactId: artifact.artifact_id
      })
      return
    }
    if (row.type === 'set') {
      openShareTarget({ resourceType: 'knowledge_set', resourceId: row.setId, title: row.title })
      return
    }
    if (row.type === 'item') {
      const item = row.item
      openShareTarget({
        resourceType: item.resource_type || 'document',
        resourceId: item.resource_id || (String(item.kind) === 'knowledge_set' ? (item.space_id || item.id) : item.id),
        itemId: item.id,
        title: item.title || item.name || item.id,
        spaceId: item.kind === 'knowledge_set' ? (item.space_id || item.id) : undefined
      })
    }
  }

  async function openExternalUrl(url) {
    if (typeof url !== 'string' || url === '') return
    try { window.open(url, '_blank', 'noopener,noreferrer') } catch { /* best-effort */ }
  }

  async function handleReindex(item) {
    if (!api || typeof api.reindexItem !== 'function' || !item?.id) return
    setBusy(`reindex:${item.id}`)
    try {
      await api.reindexItem(item.id)
      flash(t('k34'))
    } catch (error) {
      flash(errorText(error, t))
    } finally {
      setBusy('')
    }
  }

  async function handleDelete(item) {
    if (!api || typeof api.deleteItem !== 'function' || !item?.id) return
    const confirmed = typeof window.confirm === 'function' ? window.confirm(t('delete_confirm', { title: item.title || item.id })) : true
    if (!confirmed) return
    setBusy(`delete:${item.id}`)
    try {
      await api.deleteItem(item.id)
      setItems(prev => prev.filter(entry => entry.id !== item.id))
      if (detail.open && detail.item?.id === item.id) setDetail({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })
      flash(t('k35'))
    } catch (error) {
      flash(errorText(error, t))
    } finally {
      setBusy('')
    }
  }

  function menuActionsForRow(row) {
    const pinned = rowPinned(row)
    const actions = [
      { id: 'open', label: t('row_open'), icon: 'external', onClick: () => openRow(row) },
      { id: 'pin', label: pinned ? t('pin_unpin') : t('pin_add_sidebar'), icon: 'pin', onClick: () => { void togglePin(row) } },
      { id: 'attach', label: t('row_add_conversation'), icon: 'chat', onClick: () => attachRow(row) }
    ]
    if (row.type === 'artifact') {
      const artifact = row.artifact
      if (['local', 'failed'].includes(artifact.sync_state)) {
        actions.push({ id: 'upload', label: artifact.sync_state === 'failed' ? t('upload_retry') : t('upload_title'), icon: 'upload', onClick: () => openUploadConfirm(row, 'upload') })
      } else if (artifact.sync_state === 'outdated') {
        actions.push({ id: 'update', label: t('upload_update_title'), icon: 'upload', onClick: () => openUploadConfirm(row, 'update') })
      }
      actions.push({ id: 'share', label: t('artifact_share'), icon: 'share', onClick: () => openShareForRow(row) })
      actions.push({ id: 'system', label: t('preview_open_external'), icon: 'external', onClick: () => { void api?.openTaskArtifact?.(artifact.artifact_id).catch(error => flash(errorText(error, t))) } })
      actions.push({ id: 'reveal', label: t('row_reveal'), icon: 'folder', onClick: () => { void api?.revealTaskArtifact?.(artifact.artifact_id).catch(error => flash(errorText(error, t))) } })
      if (artifact.task_id && typeof openSession === 'function') {
        actions.push({ id: 'taskchat', label: t('row_task_chat'), icon: 'recent', onClick: () => openSession(artifact.task_id) })
      }
      actions.push({ id: 'info', label: t('row_info'), icon: 'info', onClick: () => setInfoModal({ open: true, row }) })
      return actions
    }
    if (row.type === 'set') {
      actions.push({ id: 'share', label: t('share_links_title'), icon: 'share', onClick: () => openShareForRow(row) })
      if (row.space && canManageSpace(row.space)) actions.push({ id: 'members', label: t('share_members'), icon: 'team', onClick: () => openSpaceShare(row.space) })
      actions.push({ id: 'info', label: t('row_info'), icon: 'info', onClick: () => setInfoModal({ open: true, row }) })
      return actions
    }
    const item = row.item
    actions.push({ id: 'share', label: t('share_links_title'), icon: 'share', onClick: () => openShareForRow(row) })
    const viewer = item.viewer_url || item.preview_url || item.metadata?.viewer_url || item.metadata?.embed_url
    if (viewer) actions.push({ id: 'platform', label: t('preview_open_platform'), icon: 'external', onClick: () => { void openExternalUrl(viewer) } })
    if (canManageItem(item)) {
      if (typeof api?.reindexItem === 'function') actions.push({ id: 'reindex', label: t('k163'), icon: 'refresh', onClick: () => { void handleReindex(item) } })
      if (typeof api?.deleteItem === 'function') actions.push({ id: 'delete', label: t('k164'), icon: 'delete', danger: true, onClick: () => { void handleDelete(item) } })
    }
    actions.push({ id: 'info', label: t('row_info'), icon: 'info', onClick: () => setInfoModal({ open: true, row }) })
    return actions
  }

  function openNewSet() {
    setNewSet({ open: true, name: '', description: '', visibility: 'private', principals: [], busy: false, error: '' })
  }

  async function submitNewSet(event) {
    event.preventDefault()
    if (!api || typeof api.createLibrarySet !== 'function') {
      setNewSet(prev => ({ ...prev, error: t('set_unsupported') }))
      return
    }
    const name = newSet.name.trim()
    if (name === '') {
      setNewSet(prev => ({ ...prev, error: t('set_name_required') }))
      return
    }
    if (newSet.visibility === 'selected' && newSet.principals.length === 0) {
      setNewSet(prev => ({ ...prev, error: t('share_principals_required') }))
      return
    }
    setNewSet(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.createLibrarySet({
        name,
        description: newSet.description.trim(),
        visibility: newSet.visibility,
        principals: newSet.visibility === 'selected' ? newSet.principals : []
      })
      setNewSet(prev => ({ ...prev, busy: false, open: false }))
      await refreshSpaces()
      setActiveTab('team')
      flash(t('set_created'))
    } catch (error) {
      setNewSet(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function openNewDoc(defaultSpaceId) {
    const target = writableSpaces.find(space => space.id === defaultSpaceId)
      || writableSpaces.find(space => space.id === selectedSet?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    setNewDoc({ open: true, spaceId: target?.id || '', title: '', description: '', content: '', resourceType: 'note', sourceUrl: '', busy: false, error: target ? '' : t('k36') })
  }

  async function submitNewDoc(event) {
    event.preventDefault()
    if (!api || typeof api.createItem !== 'function' || newDoc.busy) return
    if (!newDoc.spaceId) return setNewDoc(prev => ({ ...prev, error: t('k42') }))
    if (newDoc.title.trim() === '') return setNewDoc(prev => ({ ...prev, error: t('k43') }))
    if (newDoc.content.trim() === '') return setNewDoc(prev => ({ ...prev, error: t('k44') }))
    setNewDoc(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.createItem(newDoc.spaceId, {
        title: newDoc.title.trim(),
        content: newDoc.content.trim(),
        description: newDoc.description.trim(),
        resource_type: newDoc.resourceType,
        source_url: newDoc.sourceUrl.trim()
      })
      setNewDoc(prev => ({ ...prev, busy: false, open: false }))
      await refreshSpaces()
      await loadTabItems()
      flash(t('k45'))
    } catch (error) {
      setNewDoc(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function openUpload(defaultSpaceId) {
    const target = writableSpaces.find(space => space.id === defaultSpaceId)
      || writableSpaces.find(space => space.id === selectedSet?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    setUploadState({ open: true, spaceId: target?.id || '', file: null, title: '', description: '', busy: false, error: target ? '' : t('k37') })
  }

  async function submitUpload(event) {
    event.preventDefault()
    if (!api || typeof api.uploadFile !== 'function' || uploadState.busy) return
    if (!uploadState.spaceId) return setUploadState(prev => ({ ...prev, error: t('k46') }))
    if (!uploadState.file) return setUploadState(prev => ({ ...prev, error: t('k47') }))
    if (uploadState.file.size > 20 * 1024 * 1024) return setUploadState(prev => ({ ...prev, error: t('k48') }))
    setUploadState(prev => ({ ...prev, busy: true, error: '' }))
    try {
      const dataBase64 = await readFileAsBase64(uploadState.file)
      await api.uploadFile(uploadState.spaceId, {
        filename: uploadState.file.name,
        contentType: uploadState.file.type || undefined,
        title: uploadState.title.trim() || uploadState.file.name,
        description: uploadState.description.trim(),
        dataBase64
      })
      setUploadState(prev => ({ ...prev, busy: false, open: false }))
      await refreshSpaces()
      await loadTabItems()
      flash(t('k49'))
    } catch (error) {
      setUploadState(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function openSpaceShare(space) {
    if (!space?.id || !api) return
    setShareSpace({ open: true, space, shares: [], loading: true, error: '', created: null, busy: false })
    api.listShares(space.id).then(shares => {
      setShareSpace(prev => prev.space?.id === space.id ? ({ ...prev, shares: Array.isArray(shares) ? shares : [], loading: false }) : prev)
    }, error => {
      setShareSpace(prev => prev.space?.id === space.id ? ({ ...prev, loading: false, error: errorText(error, t) }) : prev)
    })
  }

  async function submitSpaceShare(event) {
    event.preventDefault()
    if (!api || !shareSpace.space || shareSpace.busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const shareType = String(data.get('share_type') || 'user')
    const targetId = String(data.get('target_id') || '').trim()
    const label = String(data.get('label') || '').trim()
    const password = String(data.get('password') || '')
    const expiresRaw = String(data.get('expires_at') || '').trim()
    if ((shareType === 'user' || shareType === 'organization' || shareType === 'team') && targetId === '') {
      setShareSpace(prev => ({ ...prev, error: t('k50') }))
      return
    }
    setShareSpace(prev => ({ ...prev, busy: true, error: '', created: null }))
    try {
      const created = await api.createShare(shareSpace.space.id, {
        share_type: shareType,
        ...(targetId === '' ? {} : { target_id: targetId }),
        label,
        ...(shareType === 'link' && password.trim() !== '' ? { password: password.trim() } : {}),
        ...(expiresRaw === '' ? {} : { expires_at: new Date(expiresRaw).toISOString() })
      })
      const shares = await api.listShares(shareSpace.space.id)
      setShareSpace(prev => ({ ...prev, busy: false, shares: Array.isArray(shares) ? shares : prev.shares, created: created || null }))
      void refreshSpaces()
    } catch (error) {
      setShareSpace(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function revokeSpaceShare(shareId) {
    if (!api || !shareSpace.space || !shareId) return
    setShareSpace(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.revokeShare(shareSpace.space.id, shareId)
      const shares = await api.listShares(shareSpace.space.id)
      setShareSpace(prev => ({ ...prev, busy: false, shares: Array.isArray(shares) ? shares : [] }))
      void refreshSpaces()
    } catch (error) {
      setShareSpace(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function runSearch(queryOverride, spaceOverride) {
    if (!api || typeof api.search !== 'function') return
    const queryText = (queryOverride ?? searchState.query).trim()
    if (queryText === '') {
      setSearchState(prev => ({ ...prev, error: t('k32') }))
      return
    }
    const spaceId = spaceOverride ?? searchState.spaceId
    setSearchState(prev => ({ ...prev, loading: true, error: '' }))
    try {
      const result = await api.search({
        query: queryText,
        ...(spaceId ? { space_ids: [spaceId] } : {}),
        limit: 10,
        mode: searchState.mode,
        rerank: true
      })
      setSearchState(prev => ({
        ...prev,
        result: result ? {
          ...result,
          ...(Array.isArray(result.hits) ? { hits: filterLibraryHits(result.hits) } : {}),
          ...(Array.isArray(result.results) ? { results: filterLibraryHits(result.results) } : {})
        } : null,
        loading: false
      }))
    } catch (error) {
      setSearchState(prev => ({ ...prev, loading: false, error: errorText(error, t), result: null }))
    }
  }

  async function runAsk() {
    if (!api || typeof api.ask !== 'function') return
    const queryText = askState.query.trim()
    if (queryText === '') {
      setAskState(prev => ({ ...prev, error: t('k33') }))
      return
    }
    setAskState(prev => ({ ...prev, loading: true, error: '', highlightData: null }))
    try {
      const result = await api.ask({
        query: queryText,
        ...(askState.spaceId ? { space_ids: [askState.spaceId] } : {}),
        limit: 8,
        mode: askState.mode,
        rerank: true,
        include_data_tools: askState.includeData
      })
      setAskState(prev => ({ ...prev, result: result || null, loading: false }))
    } catch (error) {
      setAskState(prev => ({ ...prev, error: errorText(error, t), result: null, loading: false }))
    }
  }

  function openSaveAnswer() {
    if (!askState.result?.answer) return
    const target = writableSpaces.find(space => space.id === selectedSet?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    const title = (askState.result.question || askState.query || t('k51')).trim().slice(0, 80)
    setSaveAnswer({ open: true, title, spaceId: target?.id || '', busy: false, error: target ? '' : t('k52') })
  }

  async function submitSaveAnswer(event) {
    event.preventDefault()
    if (!api || !api.save || saveAnswer.busy || !askState.result?.answer) return
    if (saveAnswer.title.trim() === '') return setSaveAnswer(prev => ({ ...prev, error: t('k53') }))
    setSaveAnswer(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.save({
        title: saveAnswer.title.trim(),
        content: askState.result.answer,
        ...(saveAnswer.spaceId ? { space_id: saveAnswer.spaceId } : {}),
        resource_type: 'analysis',
        metadata: {
          question: askState.result.question || askState.query,
          document_citations: askState.result.document_citations || askState.result.citations || [],
          data_citations: askState.result.data_citations || []
        }
      })
      setSaveAnswer(prev => ({ ...prev, busy: false, open: false }))
      flash(t('k54'))
      await loadTabItems()
    } catch (error) {
      setSaveAnswer(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function refreshAll() {
    void refreshSpaces()
    void refreshProjects()
    void loadTabItems()
    void loadArtifacts({ refresh: true })
    void validatePins()
  }

  const groupedTaskRows = React.useMemo(() => {
    if (activeTab !== 'task') return []
    const groups = new Map()
    for (const row of visibleRows) {
      const id = row.taskId || `task:${row.taskTitle || row.title}`
      const existing = groups.get(id)
      if (!existing) groups.set(id, { taskId: id, taskTitle: row.taskTitle || t('task_empty_title'), updatedAt: row.updatedAt, rows: [row] })
      else {
        existing.rows.push(row)
        if (Date.parse(row.updatedAt) > Date.parse(existing.updatedAt || '')) existing.updatedAt = row.updatedAt
      }
    }
    return [...groups.values()].sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
  }, [activeTab, visibleRows])

  const detailKind = detail.item ? (detail.item.preview_kind || kindOfItem(detail.item)) : ''
  const rowForPreview = artifactPreview.row

  return (
    <section className="pb-knowledge-page pb-library-page" data-plugin-panel data-pengbao-knowledge-panel>
      <header className="pb-knowledge-header pb-library-header">
        <div className="pb-library-head-text">
          <h1 className="pb-knowledge-header-title">{t('k55')}</h1>
          <p className="pb-knowledge-header-sub">{t('header_sub_short')}</p>
        </div>
        <div className="pb-knowledge-header-actions">
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => setShareModal({ open: true, mode: 'all', target: null })}>
            <ArtifactIcon name="share" size={13} /> {t('share_all_title')}
          </button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={spacesLoading} onClick={refreshAll}>
            <ArtifactIcon name="refresh" size={13} /> {t('k57')}
          </button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openNewDoc()}>
            <ArtifactIcon name="document" size={13} /> {t('k58')}
          </button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openUpload()}>
            <ArtifactIcon name="upload" size={13} /> {t('k59')}
          </button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-primary" onClick={openNewSet}>
            <ArtifactIcon name="plus" size={13} /> {t('new_knowledge_set')}
          </button>
        </div>
      </header>

      {notice ? <div className="pb-knowledge-notice pb-library-notice" role="status">{notice}</div> : null}
      {spacesError ? <div className="pb-library-notice"><div className="pb-knowledge-error" role="alert">{spacesError}</div></div> : null}

      <div className="pb-library-body">
        <div className="pb-library-tabs-row">
          <div className="pb-library-primary-tabs" role="tablist" aria-label={t('k61')}>
            {PRIMARY_TABS.map(tabKey => (
              <button
                key={tabKey}
                type="button"
                role="tab"
                className="pb-library-tab"
                aria-selected={mode === 'library' && activeTab === tabKey && (tabKey !== 'team' || !selectedSet)}
                data-library-tab={tabKey}
                onClick={() => {
                  setMode('library')
                  setSelectedSet(null)
                  setActiveTab(tabKey)
                }}
              >
                <TabIcon tab={tabKey} />
                <span>{t(TAB_LABEL_KEYS[tabKey])}</span>
                {tabKey === 'pinned' && pinList.length > 0 ? <span className="pb-library-tab-count">{pinList.length}</span> : null}
              </button>
            ))}
          </div>
          <div className="pb-library-mode-tabs" role="tablist" aria-label={t('k75')}>
            <button type="button" role="tab" className="pb-knowledge-tab" aria-selected={mode === 'search'} onClick={() => setMode('search')}>{t('k77')}</button>
            <button type="button" role="tab" className="pb-knowledge-tab" aria-selected={mode === 'ask'} onClick={() => setMode('ask')}>{t('k78')}</button>
          </div>
        </div>

        {mode === 'search' ? (
          <div className="pb-library-mode-body">
            <div className="pb-knowledge-space-head">
              <h2 className="pb-knowledge-space-title">{t('k112')}</h2>
              <div className="pb-knowledge-toolbar">
                <input
                  className="pb-knowledge-input pb-knowledge-grow"
                  type="search"
                  value={searchState.query}
                  placeholder={t('k113')}
                  onChange={event => setSearchState(prev => ({ ...prev, query: event.target.value }))}
                  onKeyDown={event => { if (event.key === 'Enter') void runSearch() }}
                />
                <select className="pb-knowledge-select" value={searchState.spaceId} aria-label={t('k114')} onChange={event => setSearchState(prev => ({ ...prev, spaceId: event.target.value }))}>
                  <option value="">{t('k115')}</option>
                  {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
                </select>
                <select className="pb-knowledge-select" value={searchState.mode} aria-label={t('k116')} onChange={event => setSearchState(prev => ({ ...prev, mode: event.target.value }))}>
                  <option value="hybrid">{t('k117')}</option>
                  <option value="semantic">{t('k118')}</option>
                  <option value="keyword">{t('k119')}</option>
                </select>
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={searchState.loading} onClick={() => { void runSearch() }}>
                  {searchState.loading ? <Spinner /> : null} {t('k120')}
                </button>
              </div>
            </div>
            {searchState.error ? <div className="pb-knowledge-error" role="alert">{searchState.error}</div> : null}
            {searchState.loading ? <div className="pb-knowledge-empty"><Spinner /> {t('k121')}</div> : null}
            {!searchState.loading && searchState.result ? (
              <div className="pb-knowledge-list">
                <p className="pb-knowledge-hint">{t('search_count', { count: searchState.result.total ?? (searchState.result.hits || []).length })}</p>
                {(searchState.result.hits || searchState.result.results || []).length === 0 ? <div className="pb-knowledge-empty">{t('k122')}</div> : null}
                {(searchState.result.hits || searchState.result.results || []).map((hit, index) => (
                  <article key={`${hit.chunk_id || hit.knowledge_id || index}`} className="pb-knowledge-item">
                    <div className="pb-knowledge-item-main">
                      <div className="pb-knowledge-item-title-row">
                        <button type="button" className="pb-knowledge-item-title" onClick={() => { if (hit.item_id) void openDetail(hit.item_id); else if (hit.viewer_url) void openExternalUrl(hit.viewer_url) }}>{hit.title || hit.space_name || t('k123')}</button>
                        {hit.score !== undefined && hit.score !== null ? <span className="pb-knowledge-badge">{t('k125')} {formatScore(hit.score)}</span> : null}
                        {hit.space_name ? <span className="pb-knowledge-hint">{hit.space_name}</span> : null}
                      </div>
                      {hit.snippet ? <p className="pb-knowledge-snippet">{hit.snippet}</p> : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === 'ask' ? (
          <div className="pb-library-mode-body">
            <div className="pb-knowledge-space-head">
              <h2 className="pb-knowledge-space-title">{t('k127')}</h2>
              <div className="pb-knowledge-toolbar">
                <textarea className="pb-knowledge-textarea pb-knowledge-grow" style={{ minHeight: 68 }} rows={2} value={askState.query} placeholder={t('k128')} onChange={event => setAskState(prev => ({ ...prev, query: event.target.value }))} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <select className="pb-knowledge-select" value={askState.spaceId} aria-label={t('k129')} onChange={event => setAskState(prev => ({ ...prev, spaceId: event.target.value }))}>
                    <option value="">{t('k130')}</option>
                    {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
                  </select>
                  <select className="pb-knowledge-select" value={askState.mode} aria-label={t('k131')} onChange={event => setAskState(prev => ({ ...prev, mode: event.target.value }))}>
                    <option value="hybrid">{t('k132')}</option>
                    <option value="semantic">{t('k133')}</option>
                    <option value="keyword">{t('k134')}</option>
                  </select>
                  <label className="pb-knowledge-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <input type="checkbox" checked={askState.includeData} onChange={event => setAskState(prev => ({ ...prev, includeData: event.target.checked }))} />
                    {t('k135')}
                  </label>
                </div>
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={askState.loading} onClick={() => { void runAsk() }}>
                  {askState.loading ? <Spinner /> : null} {t('k136')}
                </button>
              </div>
            </div>
            {askState.error ? <div className="pb-knowledge-error" role="alert">{askState.error}</div> : null}
            {askState.loading ? <div className="pb-knowledge-empty"><Spinner /> {t('k137')}</div> : null}
            {!askState.loading && askState.result ? (
              <div className="pb-knowledge-answer">
                <div className="pb-knowledge-answer-text">
                  <MarkerText
                    text={askState.result.answer || t('k138')}
                    documentCitations={askState.result.document_citations || askState.result.citations || []}
                    dataCitations={askState.result.data_citations || []}
                    onDoc={(index, citation) => {
                      if (citation && (citation.item_id || citation.id)) void openDetail(citation.item_id || citation.id)
                      else if (citation?.viewer_url) void openExternalUrl(citation.viewer_url)
                    }}
                    onData={index => setAskState(prev => ({ ...prev, highlightData: index }))}
                  />
                </div>
                <div className="pb-knowledge-summary-grid">
                  {askState.result.answer_source ? <span className="pb-knowledge-badge">{askState.result.answer_source === 'llm' ? t('k139') : askState.result.answer_source === 'retrieval_only' ? t('k140') : askState.result.answer_source}</span> : null}
                  {askState.result.model ? <span>{t('k141')} {askState.result.model}</span> : null}
                  {typeof askState.result.elapsed_ms === 'number' ? <span>{t('k142')} {askState.result.elapsed_ms} ms</span> : null}
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={openSaveAnswer}>{t('k143')}</button>
                </div>
                <section>
                  <h3 className="pb-knowledge-section-title">{t('k144')}</h3>
                  {Array.isArray(askState.result.document_citations || askState.result.citations) && (askState.result.document_citations || askState.result.citations).length > 0 ? (
                    <ul className="pb-knowledge-citation-list">
                      {(askState.result.document_citations || askState.result.citations).map((citation, index) => (
                        <li key={`${citation.item_id || citation.id || index}`} className="pb-knowledge-citation">
                          <div className="pb-knowledge-citation-head">
                            <span className="pb-knowledge-badge pb-knowledge-badge-accent">[doc:{citation.index ?? index + 1}]</span>
                            <button type="button" className="pb-knowledge-citation-title" onClick={() => { if (citation.item_id || citation.id) void openDetail(citation.item_id || citation.id) }}>{citation.title || t('k24')}</button>
                            {citation.space_name ? <span className="pb-knowledge-hint">{citation.space_name}</span> : null}
                          </div>
                          {citation.snippet ? <p className="pb-knowledge-snippet">{citation.snippet}</p> : null}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="pb-knowledge-hint">{t('k23')}</p>}
                </section>
                <section>
                  <h3 className="pb-knowledge-section-title">{t('k145')}{askState.highlightData !== null ? <span className="pb-knowledge-badge" style={{ marginLeft: 8 }}>[data:{askState.highlightData}]</span> : null}</h3>
                  {Array.isArray(askState.result.data_citations) && askState.result.data_citations.length > 0 ? (
                    <ul className="pb-knowledge-citation-list">
                      {askState.result.data_citations.map((citation, index) => (
                        <li key={index} className="pb-knowledge-citation">
                          <div className="pb-knowledge-citation-head">
                            <span className="pb-knowledge-badge pb-knowledge-badge-warn">[data:{citation.index ?? index + 1}]</span>
                            <span style={{ fontWeight: 600 }}>{citation.tool || t('k29')}</span>
                            {citation.project ? <span className="pb-knowledge-hint">{t('k30')} {citation.project}</span> : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="pb-knowledge-hint">{t('k28')}</p>}
                </section>
              </div>
            ) : null}
          </div>
        ) : null}

        {mode === 'library' ? (
          <div className="pb-library-content">
            {selectedSet && activeTab === 'team' ? (
              <div className="pb-knowledge-space-head pb-set-head">
                <div className="pb-knowledge-space-title-row">
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => { setSelectedSet(null); void loadTabItems('team', null) }}>
                    <ArtifactIcon name="back" size={13} /> {t('back')}
                  </button>
                  <h2 className="pb-knowledge-space-title">{selectedSet.name}</h2>
                  <span className="pb-knowledge-badge">{t('source_knowledge_set')}</span>
                  <span className="pb-knowledge-badge">{visibilityLabel(selectedSet.visibility, t) || t('k12')}</span>
                  {selectedSet.access === 'viewer' ? <span className="pb-knowledge-badge">{t('k79')}</span> : null}
                </div>
                <p className="pb-knowledge-space-desc">{selectedSet.description || t('k81')}</p>
                <div className="pb-knowledge-space-actions">
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => { void togglePin({ type: 'set', setId: selectedSet.id, pinKey: `space:${selectedSet.id}`, title: selectedSet.name, space: selectedSet }) }}>
                    <ArtifactIcon name="pin" size={12} /> {pinKeys.has(`space:${selectedSet.id}`) ? t('pin_unpin') : t('pin_add_sidebar')}
                  </button>
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => attachRow({ type: 'set', setId: selectedSet.id, title: selectedSet.name, item: selectedSet })}>
                    <ArtifactIcon name="chat" size={12} /> {t('ref_entire_set')}
                  </button>
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openShareTarget({ resourceType: 'knowledge_set', resourceId: selectedSet.id, title: selectedSet.name })}>
                    <ArtifactIcon name="share" size={12} /> {t('share_links_title')}
                  </button>
                  {canManageSpace(selectedSet) ? (
                    <>
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openNewDoc(selectedSet.id)}><ArtifactIcon name="document" size={12} /> {t('k82')}</button>
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openUpload(selectedSet.id)}><ArtifactIcon name="upload" size={12} /> {t('k83')}</button>
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openSpaceShare(selectedSet)}><ArtifactIcon name="team" size={12} /> {t('share_members')}</button>
                    </>
                  ) : <span className="pb-knowledge-hint">{t('k85')}</span>}
                </div>
              </div>
            ) : activeTab === 'team' ? (
              <div className="pb-library-team-head">
                <h2 className="pb-knowledge-space-title">{t('nav_org')}</h2>
                <p className="pb-knowledge-hint">{t('team_subtitle')}</p>
              </div>
            ) : null}

            <div className="pb-knowledge-toolbar pb-library-toolbar">
              <input
                className="pb-knowledge-input pb-knowledge-grow"
                type="search"
                value={query}
                placeholder={t('search_placeholder')}
                aria-label={t('search_placeholder')}
                onChange={event => setQuery(event.target.value)}
              />
              <select className="pb-knowledge-select" value={typeFilter} aria-label={t('k92')} onChange={event => setTypeFilter(event.target.value)}>
                <option value="">{t('k93')}</option>
                {[...ITEM_TYPE_FILTERS.filter(Boolean), 'set'].map(type => <option key={type} value={type}>{typeFilterLabel(type, t)}</option>)}
              </select>
              <select className="pb-knowledge-select" value={sourceFilter} aria-label={t('source_filter')} onChange={event => setSourceFilter(event.target.value)}>
                <option value="all">{t('source_all')}</option>
                <option value="web">{t('source_web_artifact')}</option>
                <option value="task">{t('source_task_artifact')}</option>
                <option value="device">{t('filter_device_only')}</option>
                <option value="cloud">{t('filter_cloud')}</option>
              </select>
              <select className="pb-knowledge-select" value={sort} aria-label={t('k94')} onChange={event => setSort(event.target.value)}>
                <option value="updated">{t('k96')}</option>
                <option value="recent">{t('k95')}</option>
              </select>
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={itemsLoading} onClick={() => { void loadTabItems(); void loadArtifacts({ refresh: true }) }}>
                <ArtifactIcon name="refresh" size={13} /> {t('k99')}
              </button>
            </div>

            {artifactsError ? <div className="pb-knowledge-error" role="alert">{artifactsError}</div> : null}
            {itemsError ? (
              <div className="pb-knowledge-error" role="alert">
                {itemsError}
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginLeft: 8 }} onClick={() => { void loadTabItems() }}>{t('k22')}</button>
              </div>
            ) : null}

            {(itemsLoading || artifactsLoading) && visibleRows.length === 0 ? (
              <div className="pb-knowledge-empty"><Spinner /> {t('library_loading')}</div>
            ) : null}

            {!itemsLoading && !artifactsLoading && itemsError && /没有权限|forbidden|401|403/iu.test(itemsError) && visibleRows.length === 0 ? (
              <div className="pb-knowledge-empty" data-knowledge-no-permission>
                <div>{t('no_permission_title')}</div>
                <p className="pb-knowledge-hint">{t('no_permission_hint')}</p>
              </div>
            ) : null}

            {!itemsLoading && !artifactsLoading && visibleRows.length === 0 && !itemsError ? (
              <div className="pb-knowledge-empty" data-library-empty>
                <div>{activeTab === 'pinned' ? t('pinned_empty_title') : activeTab === 'shared' ? t('shared_empty_title') : activeTab === 'task' ? t('task_empty') : (query || typeFilter || sourceFilter !== 'all') ? t('empty_filter') : t('library_empty_title')}</div>
                <p className="pb-knowledge-hint">{activeTab === 'pinned' ? t('pinned_empty_hint') : activeTab === 'shared' ? t('shared_empty_hint') : activeTab === 'task' ? t('task_empty_hint') : (query || typeFilter || sourceFilter !== 'all') ? t('empty_filter_hint') : t('library_empty_hint')}</p>
                {query || typeFilter || sourceFilter !== 'all' ? (
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginTop: 8 }} onClick={() => { setQuery(''); setTypeFilter(''); setSourceFilter('all') }}>{t('clear_filter')}</button>
                ) : null}
              </div>
            ) : null}

            {visibleRows.length > 0 && activeTab === 'task' ? (
              <div className="pb-knowledge-task-groups">
                {groupedTaskRows.map(group => (
                  <section key={group.taskId} className="pb-knowledge-task-group pb-task-group" data-task-id={group.taskId}>
                    <header className="pb-knowledge-task-head">
                      <span className="pb-knowledge-task-glyph" aria-hidden="true"><ArtifactIcon name="folder" size={16} /></span>
                      <div className="pb-knowledge-task-head-text">
                        <h3 className="pb-knowledge-task-title">{group.taskTitle}</h3>
                        <div className="pb-knowledge-task-meta">
                          <span>{t('task_count', { count: group.rows.length })}</span>
                          <span>{t('task_updated', { time: formatTime(group.updatedAt, t) })}</span>
                        </div>
                      </div>
                    </header>
                    <LibraryRows
                      rows={group.rows}
                      t={t}
                      formatTime={formatTime}
                      pinnedKeys={new Set(pinList.map(pin => pin.key))}
                      getMenuActions={menuActionsForRow}
                      onOpenRow={openRow}
                      onTogglePin={row => { void togglePin(row) }}
                    />
                  </section>
                ))}
              </div>
            ) : null}

            {visibleRows.length > 0 && activeTab !== 'task' ? (
              <LibraryRows
                rows={visibleRows}
                t={t}
                formatTime={formatTime}
                pinnedKeys={new Set(pinList.map(pin => pin.key))}
                getMenuActions={menuActionsForRow}
                onOpenRow={openRow}
                onTogglePin={row => { void togglePin(row) }}
              />
            ) : null}

            {activeTab === 'pinned' && visibleRows.length > 0 ? (
              <p className="pb-knowledge-hint pb-library-foot">{t('pinned_footnote')}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {detail.open ? (
        <PanelModal
          title={detail.item?.title || t('k146')}
          onClose={() => setDetail({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })}
          extraWide
          t={t}
        >
          {detail.loading ? <div className="pb-knowledge-empty"><Spinner /> {t('k147')}</div> : null}
          {detail.error ? <div className="pb-knowledge-error" role="alert">{detail.error}</div> : null}
          {detail.item ? (
            <div className="pb-knowledge-detail">
              <div className="pb-knowledge-summary-grid">
                <span className="pb-knowledge-badge pb-knowledge-badge-accent">{typeLabel(detail.item.resource_type, t)}</span>
                <span className="pb-knowledge-badge">{statusLabel(detail.item.status, t)}</span>
                {detail.item.space_name ? <span className="pb-knowledge-badge">{detail.item.space_name}</span> : null}
                {!canManageItem(detail.item) ? <span className="pb-knowledge-badge">{t('k148')}</span> : null}
                <button
                  type="button"
                  className={`pb-knowledge-btn pb-knowledge-btn-small pb-top-pin${pinKeys.has(`item:${detail.item.id}`) ? ' marked' : ''}`}
                  onClick={() => {
                    const row = { type: 'item', pinKey: `item:${detail.item.id}`, item: detail.item, title: detail.item.title || detail.item.id, resourceId: detail.item.resource_id || '', sourceLabelKey: '' }
                    void togglePin(row)
                  }}
                >
                  <ArtifactIcon name="pin" size={13} /> {pinKeys.has(`item:${detail.item.id}`) ? t('pin_unpin') : t('pin_add_sidebar')}
                </button>
              </div>
              <p className="pb-knowledge-space-desc">{detail.item.description || t('k149')}</p>
              <dl className="pb-knowledge-detail-grid">
                <div><dt>{t('k150')}</dt><dd>{detail.item.item_id || detail.item.id}</dd></div>
                <div><dt>{t('k151')}</dt><dd>{detail.item.resource_type || '—'}</dd></div>
                <div><dt>{t('col_source')}</dt><dd>{detail.item.source_label || detail.item.source || '—'}</dd></div>
                <div><dt>{t('col_storage')}</dt><dd>{detail.item.location_label || detail.item.storage_label || t('storage_cloud')}</dd></div>
                <div><dt>{t('k154')}</dt><dd>{detail.item.version || '—'}</dd></div>
                <div><dt>{t('col_updated')}</dt><dd>{formatTime(detail.item.updated_at, t)}</dd></div>
              </dl>
              {detail.item.error ? <div className="pb-knowledge-tool-error">{detail.item.error}</div> : null}
              <section>
                <h4 className="pb-knowledge-section-title">{t('k157')}</h4>
                <ItemPreviewSection item={detail.item} raw={detail.raw} rawLoading={detail.rawLoading} rawError={detail.rawError} t={t} />
              </section>
              {detail.raw && detail.raw.kind === 'binary' && detail.raw.base64 ? (
                <a className="pb-knowledge-link" download={`knowledge-${detail.item.id}`} href={`data:${detail.raw.contentType || 'application/octet-stream'};base64,${detail.raw.base64}`}>{t('k160')}</a>
              ) : null}
              <div className="pb-knowledge-modal-actions">
                {detail.item.viewer_url || detail.item.preview_url ? (
                  <a className="pb-knowledge-btn" href={detail.item.viewer_url || detail.item.preview_url} target="_blank" rel="noopener noreferrer"><ArtifactIcon name="external" size={13} /> {t('preview_open_platform')}</a>
                ) : null}
                <button type="button" className="pb-knowledge-btn" onClick={() => openShareForRow({ type: 'item', item: detail.item, resourceId: detail.item.resource_id || '', title: detail.item.title })}>
                  <ArtifactIcon name="share" size={13} /> {t('share_links_title')}
                </button>
                <button type="button" className="pb-knowledge-btn" disabled={detail.rawLoading} onClick={() => { void fetchDetailRaw(detail.item) }}>
                  {detail.rawLoading ? <Spinner /> : null} {t('k162')}
                </button>
                {canManageItem(detail.item) ? (
                  <>
                    <button type="button" className="pb-knowledge-btn" disabled={busy === `reindex:${detail.item.id}`} onClick={() => { void handleReindex(detail.item) }}>{t('k163')}</button>
                    <button type="button" className="pb-knowledge-btn pb-knowledge-btn-danger" disabled={busy === `delete:${detail.item.id}`} onClick={() => { void handleDelete(detail.item) }}>{t('k164')}</button>
                  </>
                ) : null}
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" onClick={() => setDetail({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })}>{t('k165')}</button>
              </div>
            </div>
          ) : null}
        </PanelModal>
      ) : null}

      {newSet.open ? (
        <Modal title={t('new_knowledge_set')} onClose={() => setNewSet(prev => ({ ...prev, open: false }))} busy={newSet.busy} t={t}>
          <form className="pb-knowledge-form" onSubmit={submitNewSet}>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-set-name">{t('k167')}</label>
              <input id="pbk-new-set-name" className="pb-knowledge-input" required maxLength={255} value={newSet.name} onChange={event => setNewSet(prev => ({ ...prev, name: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-set-desc">{t('k176')}</label>
              <textarea id="pbk-new-set-desc" className="pb-knowledge-textarea" maxLength={10000} value={newSet.description} onChange={event => setNewSet(prev => ({ ...prev, description: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-set-visibility">{t('visibility_label')}</label>
              <select id="pbk-new-set-visibility" className="pb-knowledge-select" value={newSet.visibility} onChange={event => setNewSet(prev => ({ ...prev, visibility: event.target.value }))}>
                <option value="private">{t('k12')}</option>
                <option value="selected">{t('visibility_shared')}</option>
                <option value="team">{t('share_scope_organization')}</option>
              </select>
            </div>
            {newSet.visibility === 'selected' ? (
              <div className="pb-knowledge-field">
                <span className="pb-knowledge-field-label">{t('share_principals')}</span>
                <PrincipalEditor api={api} principals={newSet.principals} onChange={principals => setNewSet(prev => ({ ...prev, principals }))} t={t} />
              </div>
            ) : null}
            <p className="pb-knowledge-hint">{t('new_set_hint')}</p>
            {newSet.error ? <div className="pb-knowledge-error" role="alert">{newSet.error}</div> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setNewSet(prev => ({ ...prev, open: false }))}>{t('k178')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={newSet.busy}>{newSet.busy ? <Spinner /> : null} {t('k179')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {newDoc.open ? (
        <Modal title={t('k180')} onClose={() => setNewDoc(prev => ({ ...prev, open: false }))} wide busy={newDoc.busy} t={t}>
          <form className="pb-knowledge-form" onSubmit={submitNewDoc}>
            <div className="pb-knowledge-field-row">
              <div className="pb-knowledge-field">
                <label htmlFor="pbk-new-doc-space">{t('k181')}</label>
                <select id="pbk-new-doc-space" className="pb-knowledge-select" value={newDoc.spaceId} onChange={event => setNewDoc(prev => ({ ...prev, spaceId: event.target.value }))}>
                  <option value="">{t('k182')}</option>
                  {writableSpaces.map(space => <option key={space.id} value={space.id}>{space.name}（{kindLabel(space.kind, t)}）</option>)}
                </select>
              </div>
              <div className="pb-knowledge-field">
                <label htmlFor="pbk-new-doc-type">{t('k183')}</label>
                <select id="pbk-new-doc-type" className="pb-knowledge-select" value={newDoc.resourceType} onChange={event => setNewDoc(prev => ({ ...prev, resourceType: event.target.value }))}>
                  <option value="note">{t('k184')}</option>
                  <option value="document">{t('k185')}</option>
                  <option value="analysis">{t('k186')}</option>
                </select>
              </div>
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-doc-title">{t('k187')}</label>
              <input id="pbk-new-doc-title" className="pb-knowledge-input" required maxLength={255} value={newDoc.title} onChange={event => setNewDoc(prev => ({ ...prev, title: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-doc-desc">{t('k188')}</label>
              <input id="pbk-new-doc-desc" className="pb-knowledge-input" maxLength={10000} value={newDoc.description} onChange={event => setNewDoc(prev => ({ ...prev, description: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-doc-content">{t('k189')}</label>
              <textarea id="pbk-new-doc-content" className="pb-knowledge-textarea" rows={10} required maxLength={200000} value={newDoc.content} onChange={event => setNewDoc(prev => ({ ...prev, content: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-doc-source">{t('k190')}</label>
              <input id="pbk-new-doc-source" className="pb-knowledge-input" maxLength={1024} value={newDoc.sourceUrl} onChange={event => setNewDoc(prev => ({ ...prev, sourceUrl: event.target.value }))} />
            </div>
            {newDoc.error ? <div className="pb-knowledge-error" role="alert">{newDoc.error}</div> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setNewDoc(prev => ({ ...prev, open: false }))}>{t('k191')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={newDoc.busy}>{newDoc.busy ? <Spinner /> : null} {t('k192')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {uploadState.open ? (
        <Modal title={t('k193')} onClose={() => setUploadState(prev => ({ ...prev, open: false }))} busy={uploadState.busy} t={t}>
          <form className="pb-knowledge-form" onSubmit={submitUpload}>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-upload-space">{t('k194')}</label>
              <select id="pbk-upload-space" className="pb-knowledge-select" value={uploadState.spaceId} onChange={event => setUploadState(prev => ({ ...prev, spaceId: event.target.value }))}>
                <option value="">{t('k195')}</option>
                {writableSpaces.map(space => <option key={space.id} value={space.id}>{space.name}（{kindLabel(space.kind, t)}）</option>)}
              </select>
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-upload-file">{t('k196')}</label>
              <input id="pbk-upload-file" className="pb-knowledge-input" type="file" onChange={event => {
                const file = event.target.files && event.target.files[0] ? event.target.files[0] : null
                setUploadState(prev => ({ ...prev, file, title: prev.title || (file ? file.name : ''), error: '' }))
              }} />
              {uploadState.file ? <span className="pb-knowledge-hint">{uploadState.file.name} · {(uploadState.file.size / 1024).toFixed(1)} KiB</span> : null}
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-upload-title">{t('k197')}</label>
              <input id="pbk-upload-title" className="pb-knowledge-input" maxLength={255} value={uploadState.title} onChange={event => setUploadState(prev => ({ ...prev, title: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-upload-desc">{t('k198')}</label>
              <input id="pbk-upload-desc" className="pb-knowledge-input" maxLength={10000} value={uploadState.description} onChange={event => setUploadState(prev => ({ ...prev, description: event.target.value }))} />
            </div>
            <p className="pb-knowledge-hint">{t('k199')}</p>
            {uploadState.error ? <div className="pb-knowledge-error" role="alert">{uploadState.error}</div> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setUploadState(prev => ({ ...prev, open: false }))}>{t('k200')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={uploadState.busy}>{uploadState.busy ? <Spinner /> : null} {t('k201')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {shareSpace.open ? (
        <Modal title={t('share_title', { name: shareSpace.space?.name || '' })} onClose={() => setShareSpace(prev => ({ ...prev, open: false }))} wide busy={shareSpace.busy} t={t}>
          {shareSpace.error ? <div className="pb-knowledge-error" role="alert">{shareSpace.error}</div> : null}
          <div className="pb-knowledge-field">
            <h4 className="pb-knowledge-section-title">{t('k202')}</h4>
            <form className="pb-knowledge-form" onSubmit={submitSpaceShare}>
              <div className="pb-knowledge-field-row">
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-share-type">{t('k203')}</label>
                  <select id="pbk-share-type" name="share_type" className="pb-knowledge-select" defaultValue="user">
                    <option value="user">{t('k204')}</option>
                    <option value="organization">{t('k205')}</option>
                    <option value="team">{t('k206')}</option>
                    <option value="project_members">{t('k207')}</option>
                    <option value="link">{t('k208')}</option>
                  </select>
                </div>
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-share-target">{t('k209')}</label>
                  <input id="pbk-share-target" name="target_id" className="pb-knowledge-input" placeholder={t('k210')} maxLength={191} />
                </div>
              </div>
              <div className="pb-knowledge-field-row">
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-share-label">{t('k211')}</label>
                  <input id="pbk-share-label" name="label" className="pb-knowledge-input" maxLength={255} />
                </div>
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-share-password">{t('k212')}</label>
                  <input id="pbk-share-password" name="password" type="password" className="pb-knowledge-input" autoComplete="new-password" maxLength={256} />
                </div>
              </div>
              <div className="pb-knowledge-field">
                <label htmlFor="pbk-share-expiry">{t('k213')}</label>
                <input id="pbk-share-expiry" name="expires_at" type="datetime-local" className="pb-knowledge-input" />
              </div>
              <div className="pb-knowledge-modal-actions">
                <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={shareSpace.busy}>{shareSpace.busy ? <Spinner /> : null} {t('k214')}</button>
              </div>
            </form>
            {shareSpace.created?.share_url ? (
              <div className="pb-knowledge-notice" role="status">{t('k215')} <a className="pb-knowledge-link" href={shareSpace.created.share_url} target="_blank" rel="noopener noreferrer">{shareSpace.created.share_url}</a></div>
            ) : null}
          </div>
          <div className="pb-knowledge-field">
            <h4 className="pb-knowledge-section-title">{t('current_grants', { count: shareSpace.shares.length })}</h4>
            {shareSpace.loading ? <p className="pb-knowledge-hint"><Spinner /> {t('k216')}</p> : null}
            {!shareSpace.loading && shareSpace.shares.length === 0 ? <p className="pb-knowledge-hint">{t('k217')}</p> : null}
            <ul className="pb-knowledge-citation-list">
              {shareSpace.shares.map(share => (
                <li key={share.id} className="pb-knowledge-citation">
                  <div className="pb-knowledge-citation-head">
                    <span className="pb-knowledge-badge pb-knowledge-badge-accent">{shareTypeLabel(share.share_type, t)}</span>
                    <span>{share.target_id || share.label || '—'}</span>
                    {share.has_password ? <span className="pb-knowledge-badge">{t('k218')}</span> : null}
                    {share.expires_at ? <span className="pb-knowledge-hint">{t('k219')} {formatTime(share.expires_at, t)}</span> : null}
                    {share.revoked_at ? <span className="pb-knowledge-badge pb-knowledge-badge-danger">{t('k220')}</span> : (
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" disabled={shareSpace.busy} onClick={() => { void revokeSpaceShare(share.id) }}>{t('k221')}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Modal>
      ) : null}

      {saveAnswer.open ? (
        <Modal title={t('k222')} onClose={() => setSaveAnswer(prev => ({ ...prev, open: false }))} busy={saveAnswer.busy} t={t}>
          <form className="pb-knowledge-form" onSubmit={submitSaveAnswer}>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-save-title">{t('k223')}</label>
              <input id="pbk-save-title" className="pb-knowledge-input" required maxLength={255} value={saveAnswer.title} onChange={event => setSaveAnswer(prev => ({ ...prev, title: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-save-space">{t('k224')}</label>
              <select id="pbk-save-space" className="pb-knowledge-select" value={saveAnswer.spaceId} onChange={event => setSaveAnswer(prev => ({ ...prev, spaceId: event.target.value }))}>
                <option value="">{t('k225')}</option>
                {writableSpaces.map(space => <option key={space.id} value={space.id}>{space.name}（{kindLabel(space.kind, t)}）</option>)}
              </select>
            </div>
            {saveAnswer.error ? <div className="pb-knowledge-error" role="alert">{saveAnswer.error}</div> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setSaveAnswer(prev => ({ ...prev, open: false }))}>{t('k227')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={saveAnswer.busy}>{saveAnswer.busy ? <Spinner /> : null} {t('k228')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {artifactPreview.open && rowForPreview ? (
        <ArtifactPreviewModal
          api={api}
          row={rowForPreview}
          t={t}
          onClose={() => setArtifactPreview({ open: false, row: null })}
          onOpenDetail={itemId => { setArtifactPreview({ open: false, row: null }); void openDetail(itemId) }}
          onRetrySync={row => { openUploadConfirm(row, row.artifact?.sync_state === 'outdated' ? 'update' : 'upload') }}
          pinned={rowPinned(rowForPreview)}
          onTogglePin={() => { void togglePin(rowForPreview) }}
          onUpload={row => openUploadConfirm(row, row.artifact?.sync_state === 'outdated' ? 'update' : 'upload')}
          onShare={row => openShareForRow(row)}
        />
      ) : null}

      {uploadConfirm.open && uploadConfirm.row ? (
        <UploadConfirmModal
          artifact={uploadConfirm.row.artifact}
          mode={uploadConfirm.mode}
          t={t}
          onClose={() => { if (busy === '') setUploadConfirm({ open: false, row: null, mode: 'upload' }) }}
          onConfirm={confirmUpload}
        />
      ) : null}

      {shareModal.open ? (
        <ShareLinksModal
          api={api}
          t={t}
          mode={shareModal.mode}
          target={shareModal.target}
          onClose={() => setShareModal({ open: false, mode: 'resource', target: null })}
          onChanged={() => { void loadTabItems(); void loadArtifacts({ silent: true }) }}
        />
      ) : null}

      {infoModal.open && infoModal.row ? (
        <Modal title={t('row_info')} onClose={() => setInfoModal({ open: false, row: null })} t={t}>
          <div className="pb-knowledge-form">
            <strong>{infoModal.row.title}</strong>
            <dl className="pb-knowledge-detail-grid">
              <div><dt>{t('col_source')}</dt><dd>{infoModal.row.sourceLabel || (infoModal.row.sourceLabelKey ? t(infoModal.row.sourceLabelKey) : t('source_platform'))}</dd></div>
              <div><dt>{t('col_storage')}</dt><dd>{infoModal.row.locationLabel || (infoModal.row.locationLabelKey ? t(infoModal.row.locationLabelKey) : t('storage_cloud'))}</dd></div>
              <div><dt>{t('col_updated')}</dt><dd>{formatTime(infoModal.row.updatedAt, t)}</dd></div>
              <div><dt>{t('visibility_label')}</dt><dd>{visibilityLabel(infoModal.row.visibility, t) || t('k12')}</dd></div>
              {infoModal.row.ownerName ? <div><dt>{t('share_owner')}</dt><dd>{infoModal.row.ownerName}</dd></div> : null}
              {infoModal.row.filename ? <div><dt>{t('col_name')}</dt><dd>{infoModal.row.filename}</dd></div> : null}
            </dl>
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => { const row = infoModal.row; setInfoModal({ open: false, row: null }); openShareForRow(row) }}><ArtifactIcon name="share" size={13} /> {t('share_links_title')}</button>
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" onClick={() => setInfoModal({ open: false, row: null })}>{t('k165')}</button>
            </div>
          </div>
        </Modal>
      ) : null}
    </section>
  )
}

function kindOfItem(item) {
  if (!item) return 'other'
  const type = item.resource_type
  if (type === 'image') return 'image'
  if (type === 'webpage') return 'webpage'
  if (type === 'note') return 'note'
  if (type === 'analysis') return 'analysis'
  if (String(type || '').startsWith('dashboard')) return 'dashboard'
  return 'document'
}

export default KnowledgePanel
