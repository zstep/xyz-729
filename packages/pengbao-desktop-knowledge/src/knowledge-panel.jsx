import React from 'react'
import { readFileAsBase64 } from './api.js'
import { formatScore, splitCitationMarkers } from './tool-results.js'
import { buildLibraryModel, buildLibraryRows } from './artifacts-model.js'
import {
  classifyItemKind,
  filterLibraryHits,
  filterLibraryItems,
  ITEM_TYPE_FILTERS,
  platformResourceFilter
} from './filters.js'
import {
  ArtifactPreviewModal,
  ArtifactShareModal,
  ConnectorsView,
  ItemPreviewSection,
  LibraryItemRows,
  TaskArtifactGroups
} from './artifacts-view.jsx'

const RESOURCE_TYPE_KEYS = {
  note: 'type_note',
  document: 'type_document',
  analysis: 'type_analysis',
  webpage: 'type_webpage',
  'dashboard.web': 'type_dashboard_web',
  'dashboard.native': 'type_dashboard_native',
  'dashboard.superset': 'type_dashboard_superset',
  semantic_model: 'type_semantic_model'
}

const EMPTY_ARTIFACTS = {
  tasks: [],
  artifacts: [],
  summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
  sync_available: false
}

function typeFilterLabel(key, t) {
  switch (key) {
    case 'image': return t('type_image')
    case 'webpage': return t('type_webpage')
    case 'pdf': return t('type_pdf')
    case 'report': return t('type_report')
    case 'document': return t('type_document')
    case 'note': return t('type_note')
    case 'analysis': return t('type_analysis')
    case 'dashboard': return t('type_dashboard')
    default: return key || t('k93')
  }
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

function kindLabel(kind, t) {
  if (kind === 'personal') return t('k2')
  if (kind === 'project') return t('k3')
  if (kind === 'team') return t('k4')
  return kind || (t('k5'))
}

function kindGlyph(kind, t) {
  if (kind === 'personal') return t('glyph_personal')
  if (kind === 'project') return t('glyph_project')
  if (kind === 'team') return t('glyph_team')
  return t('glyph_space')
}

function statusLabel(status, t) {
  if (status === 'indexed') return t('k6')
  if (status === 'indexing') return t('k7')
  if (status === 'pending') return t('k8')
  if (status === 'failed') return t('k9')
  if (status === 'deleted') return t('k10')
  return status || (t('k11'))
}

function statusTone(status) {
  if (status === 'indexed') return 'success'
  if (status === 'failed') return 'danger'
  if (status === 'indexing' || status === 'pending') return 'warn'
  return ''
}

function visibilityLabel(value, t) {
  if (value === 'private') return t('k12')
  if (value === 'shared') return t('k13')
  if (value === 'public') return t('k14')
  return value || ''
}

function shareTypeLabel(value, t) {
  if (value === 'user') return t('k15')
  if (value === 'organization') return t('k16')
  if (value === 'project_members') return t('k17')
  if (value === 'team') return t('k18')
  if (value === 'link') return t('k19')
  return value
}

function typeLabel(type, t) {
  const key = RESOURCE_TYPE_KEYS[type]
  if (key) return t(key)
  return type || t('k20')
}

function canManageSpace(space) {
  return !!space && space.can_manage === true
}

function canManageItem(item) {
  return !!item && item.can_manage === true
}

function errorText(error, t) {
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return t('error_generic')
}

function Icon({ name, size = 14 }) {
  const paths = {
    library: ['M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5z', 'M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14z', 'M10 4h4v16h-4z'],
    search: ['M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z', 'M15.5 15.5 21 21'],
    ask: ['M4 5.5h16v10H9l-5 4z'],
    clock: ['M12 7v5l3 2', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
    folder: ['M3 6.5h6l2 2h10v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z'],
    plus: ['M12 5v14', 'M5 12h14'],
    upload: ['M12 16V4', 'M7 9l5-5 5 5', 'M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3'],
    refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
    share: ['M15 6a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M7 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M19 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M13.5 7.5 7.5 11M10.5 13 15 16.5'],
    link: ['M10 13a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.3', 'M14 11a4 4 0 0 0-5.7 0L6 13.3a4 4 0 0 0 5.7 5.7L13 17.7'],
    close: ['m6 6 12 12', 'M6 18 18 6'],
    chevron: ['m9 6 6 6-6 6'],
    doc: ['M6 3h8l4 4v14H6z', 'M14 3v4h4'],
    delete: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v5M14 11v5'],
    reindex: ['M4 12a8 8 0 0 1 13.7-5.6L20 8', 'M20 4v4h-4', 'M20 12a8 8 0 0 1-13.7 5.6L4 16', 'M4 20v-4h4'],
    external: ['M14 4h6v6', 'M20 4 11 13', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5']
  }
  const d = paths[name] || paths.library
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )
}

function Spinner() {
  return <span className="pb-knowledge-spinner" aria-hidden="true" />
}

function Modal({ title, onClose, wide, busy = false, children, t }) {
  const dialogRef = React.useRef(null)
  React.useEffect(() => {
    const node = dialogRef.current
    if (!node) return
    const focusable = node.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')
    if (focusable && typeof focusable.focus === 'function') focusable.focus()
    else node.focus?.()
  }, [])
  React.useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        if (!busy) onClose?.()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const fields = [...dialogRef.current.querySelectorAll('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')]
      if (fields.length === 0) return
      const first = fields[0]
      const last = fields[fields.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  return (
    <div
      className="pb-knowledge-modal-backdrop"
      role="presentation"
      onClick={event => { if (!busy && event.target === event.currentTarget) onClose?.() }}
    >
      <div ref={dialogRef} tabIndex={-1} className={`pb-knowledge-modal${wide ? ' pb-knowledge-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="pb-knowledge-modal-head">
          <h3 className="pb-knowledge-modal-title">{title}</h3>
          <button type="button" className="pb-knowledge-modal-close" aria-label={t('k21')} disabled={busy} onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function ErrorBanner({ message, onRetry, t }) {
  if (!message) return null
  return (
    <div className="pb-knowledge-error" role="alert">
      {message}
      {onRetry ? (
        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginLeft: 8 }} onClick={onRetry}>
          {t('k22')}
        </button>
      ) : null}
    </div>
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
        title={target && target.title ? target.title : segment.raw}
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

function DocumentCitationList({ citations, t, onOpenItem }) {
  if (!Array.isArray(citations) || citations.length === 0) return <p className="pb-knowledge-hint">{t('k23')}</p>
  return (
    <ul className="pb-knowledge-citation-list">
      {citations.map((citation, index) => {
        const number = typeof citation.index === 'number' ? citation.index : index + 1
        const itemId = citation.item_id || citation.id || ''
        return (
          <li key={`${itemId}:${number}`} className="pb-knowledge-citation">
            <div className="pb-knowledge-citation-head">
              <span className="pb-knowledge-badge pb-knowledge-badge-accent">[doc:{number}]</span>
              <button
                type="button"
                className="pb-knowledge-citation-title"
                onClick={() => { if (itemId) onOpenItem?.(itemId) }}
                disabled={!itemId}
              >
                {citation.title || (t('k24'))}
              </button>
              {citation.citation_type === 'semantic_model' ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('k25')}</span> : null}
              {citation.space_name ? <span className="pb-knowledge-hint">{citation.space_name}</span> : null}
              {citation.score !== undefined && citation.score !== null ? <span className="pb-knowledge-hint">{t('k26')} {formatScore(citation.score)}</span> : null}
              {citation.viewer_url ? (
                <a className="pb-knowledge-link" href={citation.viewer_url} target="_blank" rel="noopener noreferrer">
                  {t('k27')}
                </a>
              ) : null}
            </div>
            {citation.snippet ? <p className="pb-knowledge-snippet">{citation.snippet}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

function DataCitationList({ citations, t }) {
  if (!Array.isArray(citations) || citations.length === 0) {
    return <p className="pb-knowledge-hint">{t('k28')}</p>
  }
  return (
    <ul className="pb-knowledge-citation-list">
      {citations.map((citation, index) => {
        const number = typeof citation.index === 'number' ? citation.index : index + 1
        return (
          <li key={`${citation.tool || 'data'}:${number}`} className="pb-knowledge-citation">
            <div className="pb-knowledge-citation-head">
              <span className="pb-knowledge-badge pb-knowledge-badge-warn">[data:{number}]</span>
              <span style={{ fontWeight: 600, fontSize: 13 }}>{citation.tool || (t('k29'))}</span>
              {citation.project ? <span className="pb-knowledge-hint">{t('k30')} {citation.project}</span> : null}
            </div>
            {citation.summary && Object.keys(citation.summary).length > 0 ? (
              <pre className="pb-knowledge-pre">{JSON.stringify(citation.summary, null, 2)}</pre>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

export function KnowledgePanel({ api, navigation, t }) {
    const [spaces, setSpaces] = React.useState([])
  const [projects, setProjects] = React.useState([])
  const [spacesLoading, setSpacesLoading] = React.useState(false)
  const [spacesError, setSpacesError] = React.useState('')
  const [view, setView] = React.useState({ type: 'recent' })
  const [tab, setTab] = React.useState('items')
  const [items, setItems] = React.useState([])
  const [itemsTotal, setItemsTotal] = React.useState(0)
  const [itemsSummary, setItemsSummary] = React.useState(null)
  const [itemsHasMore, setItemsHasMore] = React.useState(false)
  const [itemsLoading, setItemsLoading] = React.useState(false)
  const [itemsError, setItemsError] = React.useState('')
  const [itemsQuery, setItemsQuery] = React.useState('')
  const [itemType, setItemType] = React.useState('')
  const [sort, setSort] = React.useState('recent')
  const [notice, setNotice] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [detail, setDetail] = React.useState({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })
  const [shareState, setShareState] = React.useState({ open: false, space: null, shares: [], loading: false, error: '', created: null, busy: false })
  const [searchQuery, setSearchQuery] = React.useState('')
  const [searchSpaceId, setSearchSpaceId] = React.useState('')
  const [searchMode, setSearchMode] = React.useState('hybrid')
  const [searchLoading, setSearchLoading] = React.useState(false)
  const [searchError, setSearchError] = React.useState('')
  const [searchResult, setSearchResult] = React.useState(null)
  const [askQuery, setAskQuery] = React.useState('')
  const [askSpaceId, setAskSpaceId] = React.useState('')
  const [askMode, setAskMode] = React.useState('hybrid')
  const [askIncludeData, setAskIncludeData] = React.useState(true)
  const [askLoading, setAskLoading] = React.useState(false)
  const [askError, setAskError] = React.useState('')
  const [askResult, setAskResult] = React.useState(null)
  const [highlightData, setHighlightData] = React.useState(null)
  const [saveAnswer, setSaveAnswer] = React.useState({ open: false, title: '', spaceId: '', busy: false, error: '' })
  const [newSpace, setNewSpace] = React.useState({ open: false, name: '', kind: 'team', description: '', project: '', teamId: '', busy: false, error: '' })
  const [newDoc, setNewDoc] = React.useState({ open: false, spaceId: '', title: '', description: '', content: '', resourceType: 'note', sourceUrl: '', busy: false, error: '' })
  const [uploadState, setUploadState] = React.useState({ open: false, spaceId: '', file: null, title: '', description: '', busy: false, error: '' })
  const [artifactData, setArtifactData] = React.useState(EMPTY_ARTIFACTS)
  const [artifactsLoading, setArtifactsLoading] = React.useState(false)
  const [artifactsError, setArtifactsError] = React.useState('')
  const [artifactPreview, setArtifactPreview] = React.useState({ open: false, row: null })
  const [artifactShare, setArtifactShare] = React.useState({ open: false, row: null })
  const [syncBusy, setSyncBusy] = React.useState('')
  const artifactsSupported = Boolean(api && typeof api.listTaskArtifacts === 'function')

  const personalSpace = React.useMemo(() => spaces.find(space => space.kind === 'personal') || null, [spaces])
  const writableSpaces = React.useMemo(() => spaces.filter(space => canManageSpace(space)), [spaces])
  const selectedSpace = React.useMemo(() => {
    if (view.type === 'space') return spaces.find(space => space.id === view.spaceId) || null
    if (view.type === 'mine') return personalSpace
    return null
  }, [spaces, view, personalSpace])

  const refreshSpaces = React.useCallback(async (preferId) => {
    if (!api) return
    setSpacesLoading(true)
    setSpacesError('')
    try {
      const list = await api.listSpaces()
      setSpaces(Array.isArray(list) ? list : [])
      setNewSpace(prev => ({ ...prev, project: prev.project || '' }))
      if (preferId) setView({ type: 'space', spaceId: preferId })
    } catch (error) {
      setSpacesError(errorText(error, t))
    } finally {
      setSpacesLoading(false)
    }
  }, [api])

  const refreshProjects = React.useCallback(async () => {
    if (!api) return
    try {
      const list = await api.listProjects()
      setProjects(Array.isArray(list) ? list : [])
    } catch {
      setProjects([])
    }
  }, [api])

  const loadItems = React.useCallback(async (options = {}) => {
    if (!api) return
    const currentView = options.view || view
    const offset = options.append ? items.length : 0
    setItemsLoading(true)
    setItemsError('')
    try {
      const params = {
        sort: options.sort || sort,
        limit: currentView.type === 'org' ? 100 : 50,
        offset,
        ...(itemsQuery.trim() === '' ? {} : { q: itemsQuery.trim() }),
        ...(platformResourceFilter(itemType) === '' ? {} : { resource_type: platformResourceFilter(itemType) })
      }
      if (currentView.type === 'mine') {
        const personal = personalSpace || (spaces.find(space => space.kind === 'personal') || null)
        if (personal) params.space_id = personal.id
      } else if (currentView.type === 'space' && currentView.spaceId) {
        params.space_id = currentView.spaceId
      }
      const result = await api.listItems(params)
      let nextItems = Array.isArray(result?.items) ? result.items : []
      if (currentView.type === 'org') {
        nextItems = nextItems.filter(item => item.space_kind === 'team' || item.space_kind === 'project')
      }
      nextItems = filterLibraryItems(nextItems)
      setItems(prev => options.append ? [...prev, ...nextItems] : nextItems)
      setItemsTotal(currentView.type === 'org' ? nextItems.length : (typeof result?.total === 'number' ? result.total : nextItems.length))
      setItemsSummary(result?.summary || null)
      setItemsHasMore(result?.has_more === true && currentView.type !== 'org')
    } catch (error) {
      setItemsError(errorText(error, t))
    } finally {
      setItemsLoading(false)
    }
  }, [api, view, sort, itemsQuery, itemType, personalSpace, spaces, items.length])

  const loadArtifacts = React.useCallback(async (options = {}) => {
    if (!artifactsSupported) return
    if (options.silent !== true) setArtifactsLoading(true)
    setArtifactsError('')
    try {
      const result = await api.listTaskArtifacts(options.refresh === true ? { refresh: true } : {})
      setArtifactData(result && typeof result === 'object' ? { ...EMPTY_ARTIFACTS, ...result } : EMPTY_ARTIFACTS)
    } catch (error) {
      setArtifactsError(errorText(error, t))
    } finally {
      if (options.silent !== true) setArtifactsLoading(false)
    }
  }, [api, artifactsSupported])

  React.useEffect(() => {
    void refreshSpaces()
    void refreshProjects()
  }, [refreshSpaces, refreshProjects])

  React.useEffect(() => {
    if (!artifactsSupported) return undefined
    void loadArtifacts({ refresh: true })
    const timer = setInterval(() => { void loadArtifacts({ silent: true }) }, 15_000)
    return () => clearInterval(timer)
  }, [artifactsSupported, loadArtifacts])

  React.useEffect(() => {
    if (tab !== 'items') return undefined
    const timer = setTimeout(() => { void loadItems() }, 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, tab, sort, itemType, itemsQuery, refreshSpaces, personalSpace?.id])

  const fetchDetailRaw = React.useCallback(async item => {
    if (!api || !item?.id || typeof api.getRaw !== 'function') return
    setDetail(prev => prev.item?.id === item.id ? ({ ...prev, rawLoading: true, rawError: '', raw: null }) : prev)
    try {
      const raw = await api.getRaw(item.id)
      setDetail(prev => prev.item?.id === item.id ? ({ ...prev, raw, rawLoading: false }) : prev)
    } catch (error) {
      setDetail(prev => prev.item?.id === item.id ? ({ ...prev, rawLoading: false, rawError: errorText(error, t) }) : prev)
    }
  }, [api, t])

  const openDetail = React.useCallback(async itemId => {
    if (!api || !itemId) return
    setDetail({ open: true, item: null, loading: true, error: '', raw: null, rawLoading: false, rawError: '' })
    try {
      const item = await api.getItem(itemId)
      setDetail(prev => ({ ...prev, item: item || null, loading: false, error: item ? '' : (t('k31')) }))
      if (item) {
        const kind = classifyItemKind(item)
        const viewer = item.viewer_url || (item.metadata && (item.metadata.embed_url || item.metadata.viewer_url))
        if (['image', 'webpage', 'pdf', 'report', 'analysis'].includes(kind) || Boolean(viewer)) {
          void fetchDetailRaw(item)
        }
      }
    } catch (error) {
      setDetail(prev => ({ ...prev, loading: false, error: errorText(error, t) }))
    }
  }, [api, t, fetchDetailRaw])

  React.useEffect(() => {
    if (!navigation || typeof navigation.subscribe !== 'function') return undefined
    const handle = () => {
      const snapshot = navigation.getSnapshot()
      if (!snapshot || snapshot.requestId === 0) return
      if (snapshot.kind === 'item' && snapshot.itemId) {
        setTab('items')
        void openDetail(snapshot.itemId)
      } else if (snapshot.kind === 'search') {
        setTab('search')
        setSearchQuery(snapshot.query || '')
        if ((snapshot.query || '').trim() !== '') {
          void runSearch(snapshot.query, '')
        }
      } else if (snapshot.kind === 'items') {
        setTab('items')
        if (snapshot.spaceId) setView({ type: 'space', spaceId: snapshot.spaceId })
        else setView({ type: 'recent' })
      }
    }
    const off = navigation.subscribe(handle)
    const current = navigation.getSnapshot()
    if (current && current.requestId > 0) handle()
    return typeof off === 'function' ? off : undefined
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation])

  async function runSearch(queryOverride, spaceOverride) {
    if (!api) return
    const queryText = (queryOverride ?? searchQuery).trim()
    if (queryText === '') {
      setSearchError(t('k32'))
      return
    }
    const spaceId = spaceOverride ?? searchSpaceId
    setSearchLoading(true)
    setSearchError('')
    try {
      const result = await api.search({
        query: queryText,
        ...(spaceId ? { space_ids: [spaceId] } : {}),
        limit: 10,
        mode: searchMode,
        rerank: true
      })
      setSearchResult(result ? {
        ...result,
        ...(Array.isArray(result.hits) ? { hits: filterLibraryHits(result.hits) } : {}),
        ...(Array.isArray(result.results) ? { results: filterLibraryHits(result.results) } : {})
      } : null)
    } catch (error) {
      setSearchError(errorText(error, t))
      setSearchResult(null)
    } finally {
      setSearchLoading(false)
    }
  }

  async function runAsk() {
    if (!api) return
    const queryText = askQuery.trim()
    if (queryText === '') {
      setAskError(t('k33'))
      return
    }
    setAskLoading(true)
    setAskError('')
    setHighlightData(null)
    try {
      const result = await api.ask({
        query: queryText,
        ...(askSpaceId ? { space_ids: [askSpaceId] } : {}),
        limit: 8,
        mode: askMode,
        rerank: true,
        include_data_tools: askIncludeData
      })
      setAskResult(result || null)
    } catch (error) {
      setAskError(errorText(error, t))
      setAskResult(null)
    } finally {
      setAskLoading(false)
    }
  }

  function flash(message) {
    setNotice(message)
    setTimeout(() => {
      setNotice(current => current === message ? '' : current)
    }, 4000)
  }

  async function handleReindex(item) {
    if (!api || !item?.id) return
    setBusy(`reindex:${item.id}`)
    setItemsError('')
    try {
      const updated = await api.reindexItem(item.id)
      setItems(prev => prev.map(entry => entry.id === item.id ? { ...entry, ...(updated || {}) } : entry))
      if (detail.open && detail.item?.id === item.id) setDetail(prev => ({ ...prev, item: { ...prev.item, ...(updated || {}) } }))
      flash(t('k34'))
    } catch (error) {
      setItemsError(errorText(error, t))
    } finally {
      setBusy('')
    }
  }

  async function handleDelete(item) {
    if (!api || !item?.id) return
    const confirmed = typeof window.confirm === 'function'
      ? window.confirm(t('delete_confirm', { title: item.title || item.id }))
      : true
    if (!confirmed) return
    setBusy(`delete:${item.id}`)
    setItemsError('')
    try {
      await api.deleteItem(item.id)
      setItems(prev => prev.filter(entry => entry.id !== item.id))
      setItemsTotal(total => Math.max(0, total - 1))
      if (detail.open && detail.item?.id === item.id) setDetail({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })
      flash(t('k35'))
      void refreshSpaces()
    } catch (error) {
      setItemsError(errorText(error, t))
    } finally {
      setBusy('')
    }
  }

  async function loadRaw() {
    if (!api || !detail.item?.id) return
    setDetail(prev => ({ ...prev, rawLoading: true, rawError: '', raw: null }))
    try {
      const raw = await api.getRaw(detail.item.id)
      setDetail(prev => ({ ...prev, raw, rawLoading: false }))
    } catch (error) {
      setDetail(prev => ({ ...prev, rawLoading: false, rawError: errorText(error, t) }))
    }
  }

  function openShare(space) {
    if (!space || !space.id) return
    setShareState({ open: true, space, shares: [], loading: true, error: '', created: null, busy: false })
    if (typeof api?.listShares !== 'function') return
    api.listShares(space.id).then(shares => {
      setShareState(prev => prev.space?.id === space.id ? { ...prev, shares: Array.isArray(shares) ? shares : [], loading: false } : prev)
    }, error => {
      setShareState(prev => prev.space?.id === space.id ? { ...prev, loading: false, error: errorText(error, t) } : prev)
    })
  }

  function openNewDoc(defaultSpaceId) {
    const target = writableSpaces.find(space => space.id === defaultSpaceId)
      || writableSpaces.find(space => space.id === selectedSpace?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    setNewDoc({
      open: true,
      spaceId: target?.id || '',
      title: '',
      description: '',
      content: '',
      resourceType: 'note',
      sourceUrl: '',
      busy: false,
      error: target ? '' : (t('k36'))
    })
  }

  function openUpload(defaultSpaceId) {
    const target = writableSpaces.find(space => space.id === defaultSpaceId)
      || writableSpaces.find(space => space.id === selectedSpace?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    setUploadState({
      open: true,
      spaceId: target?.id || '',
      file: null,
      title: '',
      description: '',
      busy: false,
      error: target ? '' : (t('k37'))
    })
  }

  function openNewSpace() {
    setNewSpace({ open: true, name: '', kind: 'team', description: '', project: '', teamId: '', busy: false, error: '' })
    void refreshProjects()
  }

  async function submitNewSpace(event) {
    event.preventDefault()
    if (!api || newSpace.busy) return
    const name = newSpace.name.trim()
    if (name === '') return setNewSpace(prev => ({ ...prev, error: t('k38') }))
    if (newSpace.kind === 'project' && newSpace.project.trim() === '') return setNewSpace(prev => ({ ...prev, error: t('k39') }))
    if (newSpace.kind === 'team' && newSpace.teamId.trim() === '') return setNewSpace(prev => ({ ...prev, error: t('k40') }))
    setNewSpace(prev => ({ ...prev, busy: true, error: '' }))
    try {
      const created = await api.createSpace({
        name,
        kind: newSpace.kind,
        description: newSpace.description.trim(),
        ...(newSpace.kind === 'project' ? { project: newSpace.project.trim() } : {}),
        ...(newSpace.kind === 'team' ? { team_id: newSpace.teamId.trim() } : {})
      })
      setNewSpace(prev => ({ ...prev, busy: false, open: false }))
      await refreshSpaces(created?.id)
      setTab('items')
      setView({ type: 'space', spaceId: created?.id || '' })
      flash(t('k41'))
    } catch (error) {
      setNewSpace(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function submitNewDoc(event) {
    event.preventDefault()
    if (!api || newDoc.busy) return
    const title = newDoc.title.trim()
    const content = newDoc.content.trim()
    if (!newDoc.spaceId) return setNewDoc(prev => ({ ...prev, error: t('k42') }))
    if (title === '') return setNewDoc(prev => ({ ...prev, error: t('k43') }))
    if (content === '') return setNewDoc(prev => ({ ...prev, error: t('k44') }))
    setNewDoc(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.createItem(newDoc.spaceId, {
        title,
        content,
        description: newDoc.description.trim(),
        resource_type: newDoc.resourceType,
        source_url: newDoc.sourceUrl.trim()
      })
      setNewDoc(prev => ({ ...prev, busy: false, open: false }))
      if (view.type === 'space' && view.spaceId !== newDoc.spaceId) setView({ type: 'space', spaceId: newDoc.spaceId })
      await refreshSpaces()
      await loadItems()
      flash(t('k45'))
    } catch (error) {
      setNewDoc(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function submitUpload(event) {
    event.preventDefault()
    if (!api || uploadState.busy) return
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
      if (view.type === 'space' && view.spaceId !== uploadState.spaceId) setView({ type: 'space', spaceId: uploadState.spaceId })
      await refreshSpaces()
      await loadItems()
      flash(t('k49'))
    } catch (error) {
      setUploadState(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function submitShare(event) {
    event.preventDefault()
    if (!api || !shareState.space || shareState.busy) return
    const form = event.currentTarget
    const data = new FormData(form)
    const shareType = String(data.get('share_type') || 'user')
    const targetId = String(data.get('target_id') || '').trim()
    const label = String(data.get('label') || '').trim()
    const password = String(data.get('password') || '')
    const expiresRaw = String(data.get('expires_at') || '').trim()
    if ((shareType === 'user' || shareType === 'organization' || shareType === 'team') && targetId === '') {
      return setShareState(prev => ({ ...prev, error: t('k50') }))
    }
    setShareState(prev => ({ ...prev, busy: true, error: '', created: null }))
    try {
      const created = await api.createShare(shareState.space.id, {
        share_type: shareType,
        ...(targetId === '' ? {} : { target_id: targetId }),
        label,
        ...(shareType === 'link' && password.trim() !== '' ? { password: password.trim() } : {}),
        ...(expiresRaw === '' ? {} : { expires_at: new Date(expiresRaw).toISOString() })
      })
      const shares = await api.listShares(shareState.space.id)
      setShareState(prev => ({ ...prev, busy: false, shares: Array.isArray(shares) ? shares : prev.shares, created: created || null }))
      void refreshSpaces()
    } catch (error) {
      setShareState(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  async function revokeShare(shareId) {
    if (!api || !shareState.space || !shareId) return
    setShareState(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.revokeShare(shareState.space.id, shareId)
      const shares = await api.listShares(shareState.space.id)
      setShareState(prev => ({ ...prev, busy: false, shares: Array.isArray(shares) ? shares : [] }))
      void refreshSpaces()
    } catch (error) {
      setShareState(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function openSaveAnswer() {
    if (!askResult?.answer) return
    const target = writableSpaces.find(space => space.id === selectedSpace?.id)
      || writableSpaces.find(space => space.kind === 'personal')
      || writableSpaces[0]
    const title = (askResult.question || askQuery || (t('k51'))).trim().slice(0, 80)
    setSaveAnswer({ open: true, title, spaceId: target?.id || '', busy: false, error: target ? '' : (t('k52')) })
  }

  async function submitSaveAnswer(event) {
    event.preventDefault()
    if (!api || saveAnswer.busy || !askResult?.answer) return
    if (saveAnswer.title.trim() === '') return setSaveAnswer(prev => ({ ...prev, error: t('k53') }))
    setSaveAnswer(prev => ({ ...prev, busy: true, error: '' }))
    try {
      await api.save({
        title: saveAnswer.title.trim(),
        content: askResult.answer,
        ...(saveAnswer.spaceId ? { space_id: saveAnswer.spaceId } : {}),
        resource_type: 'analysis',
        metadata: {
          question: askResult.question || askQuery,
          document_citations: askResult.document_citations || askResult.citations || [],
          data_citations: askResult.data_citations || []
        }
      })
      setSaveAnswer(prev => ({ ...prev, busy: false, open: false }))
      flash(t('k54'))
      await refreshSpaces()
      if (tab === 'items') await loadItems()
    } catch (error) {
      setSaveAnswer(prev => ({ ...prev, busy: false, error: errorText(error, t) }))
    }
  }

  function openView(nextView) {
    setView(nextView)
    setTab('items')
    if (nextView.type === 'recent') setSort('recent')
    else setSort('updated')
  }

  function openCitationDoc(itemId, viewerUrl) {
    if (itemId) openDetail(itemId)
    else if (viewerUrl && typeof window.open === 'function') window.open(viewerUrl, '_blank', 'noopener,noreferrer')
  }

  function openArtifactRow(row) {
    if (!row) return
    if (row.artifact && row.localAvailable) {
      setArtifactPreview({ open: true, row })
      return
    }
    if (row.remoteItem) {
      void openDetail(row.remoteItem.id)
      return
    }
    if (row.artifact) setArtifactPreview({ open: true, row })
  }

  function openRemoteDetailFromPreview(itemId) {
    setArtifactPreview({ open: false, row: null })
    void openDetail(itemId)
  }

  async function handleRetrySync(row) {
    const artifactId = row?.artifact?.artifact_id
    if (!artifactId || !api || typeof api.syncTaskArtifacts !== 'function') return
    setSyncBusy(artifactId)
    setArtifactsError('')
    try {
      const result = await api.syncTaskArtifacts(artifactId)
      if (result && Array.isArray(result.artifacts)) {
        setArtifactData({ ...EMPTY_ARTIFACTS, ...result })
        const updated = result.artifacts.find(entry => entry.artifact_id === artifactId)
        if (updated) {
          setArtifactPreview(prev => prev.open && prev.row?.artifact?.artifact_id === artifactId
            ? { ...prev, row: { ...prev.row, artifact: updated, syncState: updated.sync_state, storage: updated.storage, syncError: updated.sync_error } }
            : prev)
        }
      } else {
        await loadArtifacts({ silent: true })
      }
    } catch (error) {
      setArtifactsError(errorText(error, t))
      if (detail.open) setDetail(prev => ({ ...prev, rawError: errorText(error, t) }))
    } finally {
      setSyncBusy('')
    }
  }

  function handleShareSaved(result) {
    if (result && Array.isArray(result.artifacts)) {
      setArtifactData({ ...EMPTY_ARTIFACTS, ...result })
    } else {
      void loadArtifacts({ silent: true })
    }
    flash(t('share_saved'))
  }

  function refreshAll() {
    void refreshSpaces()
    void refreshProjects()
    void loadItems()
    if (artifactsSupported) void loadArtifacts({ refresh: true })
  }

  const libraryModel = React.useMemo(() => buildLibraryModel({
    artifactsResponse: artifactData,
    items,
    filterKey: itemType,
    query: itemsQuery
  }), [artifactData, items, itemType, itemsQuery])
  const generalRows = React.useMemo(() => buildLibraryRows(items), [items])

  const totalSpaceItems = spaces.reduce((sum, space) => sum + (typeof space.item_count === 'number' ? space.item_count : 0), 0)
  const visibleSpaceIds = new Set(spaces.map(space => space.id))

  return (
    <section className="pb-knowledge-page" data-plugin-panel data-pengbao-knowledge-panel>
      <header className="pb-knowledge-header">
        <div>
          <h1 className="pb-knowledge-header-title">{t('k55')}</h1>
          <p className="pb-knowledge-header-sub">
            {t('k56')}
          </p>
        </div>
        <div className="pb-knowledge-header-actions">
          <span className="pb-knowledge-summary-grid">
            <span className="pb-knowledge-badge">{t('spaces_count', { count: spaces.length })}</span>
            <span className="pb-knowledge-badge">{t('items_count', { count: totalSpaceItems })}</span>
          </span>
          <button type="button" className="pb-knowledge-btn" disabled={spacesLoading} onClick={refreshAll}>
            <Icon name="refresh" /> {t('k57')}
          </button>
          <button type="button" className="pb-knowledge-btn" onClick={() => openNewDoc()}>
            <Icon name="doc" /> {t('k58')}
          </button>
          <button type="button" className="pb-knowledge-btn" onClick={() => openUpload()}>
            <Icon name="upload" /> {t('k59')}
          </button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" onClick={openNewSpace}>
            <Icon name="plus" /> {t('k60')}
          </button>
        </div>
      </header>

      {notice ? <div className="pb-knowledge-notice" style={{ margin: '0 24px 10px' }} role="status">{notice}</div> : null}
      {spacesError ? <div style={{ margin: '0 24px 10px' }}><ErrorBanner message={spacesError} onRetry={() => { void refreshSpaces() }} t={t} /></div> : null}

      <div className="pb-knowledge-layout">
        <aside className="pb-knowledge-rail" aria-label={t('k61')}>
          <div className="pb-knowledge-rail-head">
            <span>{t('k62')}</span>
            <span>{spaces.length}</span>
          </div>
          <button type="button" className="pb-knowledge-rail-item" aria-current={view.type === 'recent'} onClick={() => openView({ type: 'recent' })}>
            <span className="pb-knowledge-rail-glyph"><Icon name="clock" /></span>
            <span className="pb-knowledge-rail-main"><span className="pb-knowledge-rail-name">{t('nav_recent')}</span><span className="pb-knowledge-rail-meta">{t('nav_recent_meta')}</span></span>
          </button>
          <button type="button" className="pb-knowledge-rail-item" aria-current={view.type === 'tasks'} onClick={() => openView({ type: 'tasks' })}>
            <span className="pb-knowledge-rail-glyph"><Icon name="folder" /></span>
            <span className="pb-knowledge-rail-main"><span className="pb-knowledge-rail-name">{t('nav_tasks')}</span><span className="pb-knowledge-rail-meta">{t('nav_tasks_meta')}</span></span>
            {artifactsSupported && artifactData.summary.total > 0 ? <span className="pb-knowledge-rail-count">{artifactData.summary.total}</span> : null}
          </button>
          <button type="button" className="pb-knowledge-rail-item" aria-current={view.type === 'mine'} onClick={() => openView({ type: 'mine' })}>
            <span className="pb-knowledge-rail-glyph">{t('glyph_personal')}</span>
            <span className="pb-knowledge-rail-main"><span className="pb-knowledge-rail-name">{t('nav_mine')}</span><span className="pb-knowledge-rail-meta">{personalSpace ? personalSpace.name : (t('k68'))}</span></span>
          </button>
          <button type="button" className="pb-knowledge-rail-item" aria-current={view.type === 'org'} onClick={() => openView({ type: 'org' })}>
            <span className="pb-knowledge-rail-glyph">{t('glyph_team')}</span>
            <span className="pb-knowledge-rail-main"><span className="pb-knowledge-rail-name">{t('nav_org')}</span><span className="pb-knowledge-rail-meta">{t('nav_org_meta')}</span></span>
          </button>
          <button type="button" className="pb-knowledge-rail-item" aria-current={view.type === 'connect'} onClick={() => openView({ type: 'connect' })}>
            <span className="pb-knowledge-rail-glyph"><Icon name="link" /></span>
            <span className="pb-knowledge-rail-main"><span className="pb-knowledge-rail-name">{t('nav_connect')}</span><span className="pb-knowledge-rail-meta">{t('nav_connect_meta')}</span></span>
          </button>

          <div className="pb-knowledge-rail-section">{t('k71')}</div>
          {spacesLoading && spaces.length === 0 ? <p className="pb-knowledge-hint" style={{ padding: '4px 8px' }}><Spinner /> {t('k72')}</p> : null}
          {!spacesLoading && spaces.length === 0 && !spacesError ? <p className="pb-knowledge-hint" style={{ padding: '4px 8px' }}>{t('k73')}</p> : null}
          {spaces.map(space => (
            <button
              key={space.id}
              type="button"
              className="pb-knowledge-rail-item"
              aria-current={view.type === 'space' && view.spaceId === space.id}
              onClick={() => openView({ type: 'space', spaceId: space.id })}
              title={space.description || space.name}
            >
              <span className="pb-knowledge-rail-glyph">{kindGlyph(space.kind, t)}</span>
              <span className="pb-knowledge-rail-main">
                <span className="pb-knowledge-rail-name">{space.name}</span>
                <span className="pb-knowledge-rail-meta">
                  {kindLabel(space.kind, t)} · {visibilityLabel(space.visibility, t)}
                  {space.access === 'viewer' ? (t('k74')) : ''}
                </span>
              </span>
              <span className="pb-knowledge-rail-count">{space.indexed_count ?? 0}/{space.item_count ?? 0}</span>
            </button>
          ))}
        </aside>

        <main className="pb-knowledge-main">
          <div className="pb-knowledge-tabs" role="tablist" aria-label={t('k75')}>
            <button type="button" role="tab" className="pb-knowledge-tab" aria-selected={tab === 'items'} onClick={() => setTab('items')}>{t('k76')}</button>
            <button type="button" role="tab" className="pb-knowledge-tab" aria-selected={tab === 'search'} onClick={() => setTab('search')}>{t('k77')}</button>
            <button type="button" role="tab" className="pb-knowledge-tab" aria-selected={tab === 'ask'} onClick={() => setTab('ask')}>{t('k78')}</button>
          </div>

          {tab === 'items' ? (
            view.type === 'connect' ? <ConnectorsView t={t} /> : (
            <>
              {view.type === 'space' && selectedSpace ? (
                <div className="pb-knowledge-space-head">
                  <div className="pb-knowledge-space-title-row">
                    <h2 className="pb-knowledge-space-title">{selectedSpace.name}</h2>
                    <span className="pb-knowledge-badge">{kindLabel(selectedSpace.kind, t)}</span>
                    <span className="pb-knowledge-badge">{visibilityLabel(selectedSpace.visibility, t)}</span>
                    {selectedSpace.access === 'viewer' ? <span className="pb-knowledge-badge">{t('k79')}</span> : null}
                    {selectedSpace.project_slug ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('k80')} · {selectedSpace.project_slug}</span> : null}
                  </div>
                  <p className="pb-knowledge-space-desc">{selectedSpace.description || (t('k81'))}</p>
                  <div className="pb-knowledge-space-actions">
                    {canManageSpace(selectedSpace) ? (
                      <>
                        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openNewDoc(selectedSpace.id)}><Icon name="doc" /> {t('k82')}</button>
                        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openUpload(selectedSpace.id)}><Icon name="upload" /> {t('k83')}</button>
                        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => openShare(selectedSpace)}><Icon name="share" /> {t('k84')}</button>
                      </>
                    ) : <span className="pb-knowledge-hint">{t('k85')}</span>}
                  </div>
                </div>
              ) : (
                <div className="pb-knowledge-space-head">
                  <div className="pb-knowledge-space-title-row">
                    <h2 className="pb-knowledge-space-title">
                      {view.type === 'recent' ? t('nav_recent') : view.type === 'tasks' ? t('nav_tasks') : view.type === 'mine' ? (t('k87')) : view.type === 'org' ? (t('k88')) : (t('k89'))}
                    </h2>
                    <span className="pb-knowledge-badge">{itemsTotal} {t('k90')}</span>
                    {itemsSummary ? (
                      <span className="pb-knowledge-hint">
                        {t('items_summary', { indexed: itemsSummary.indexed ?? 0, indexing: itemsSummary.indexing ?? 0, failed: itemsSummary.failed ?? 0 })}
                      </span>
                    ) : null}
                  </div>
                </div>
              )}

              <div className="pb-knowledge-toolbar">
                <input
                  className="pb-knowledge-input pb-knowledge-grow"
                  type="search"
                  value={itemsQuery}
                  placeholder={t('search_placeholder')}
                  onChange={event => setItemsQuery(event.target.value)}
                />
                <select className="pb-knowledge-select" value={itemType} aria-label={t('k92')} onChange={event => setItemType(event.target.value)}>
                  {ITEM_TYPE_FILTERS.map(type => <option key={type || 'all'} value={type}>{typeFilterLabel(type, t)}</option>)}
                </select>
                <select className="pb-knowledge-select" value={sort} aria-label={t('k94')} onChange={event => setSort(event.target.value)}>
                  <option value="recent">{t('k95')}</option>
                  <option value="updated">{t('k96')}</option>
                  <option value="created">{t('k97')}</option>
                  <option value="title">{t('k98')}</option>
                </select>
                <button type="button" className="pb-knowledge-btn" disabled={itemsLoading} onClick={() => { void loadItems(); if (artifactsSupported) void loadArtifacts({ refresh: true }) }}>
                  <Icon name="refresh" /> {t('k99')}
                </button>
              </div>

              {artifactsSupported && (artifactData.summary.total > 0 || artifactData.source_error || artifactsLoading) ? (
                <div className="pb-knowledge-sync-bar" role="status" aria-live="polite">
                  {artifactData.summary.total > 0 ? (
                    <span className="pb-knowledge-hint">{t('artifact_sync_summary', { synced: artifactData.summary.synced ?? 0, pending: artifactData.summary.pending ?? 0, failed: artifactData.summary.failed ?? 0 })}</span>
                  ) : null}
                  {artifactData.source_error ? <span className="pb-knowledge-hint">{artifactData.source_error}</span> : null}
                  {artifactsLoading ? <span className="pb-knowledge-loading"><Spinner /> {t('artifacts_loading')}</span> : null}
                </div>
              ) : null}

              {itemsError ? <ErrorBanner message={itemsError} onRetry={() => { void loadItems() }} t={t} /> : null}
              {artifactsError ? <ErrorBanner message={artifactsError} onRetry={() => { void loadArtifacts({ refresh: true }) }} t={t} /> : null}

              {view.type === 'recent' || view.type === 'tasks' ? (
                <>
                  {(view.type === 'tasks' || artifactsSupported || libraryModel.taskGroups.length > 0) ? (
                    <section className="pb-knowledge-section" data-knowledge-tasks>
                      <div className="pb-knowledge-section-head">
                        <h3 className="pb-knowledge-section-heading">{view.type === 'tasks' ? t('task_from_title') : t('task_recent_title')}</h3>
                        {artifactsSupported && artifactData.summary.total > 0 ? (
                          <span className="pb-knowledge-hint">{t('artifact_sync_summary', { synced: artifactData.summary.synced ?? 0, pending: artifactData.summary.pending ?? 0, failed: artifactData.summary.failed ?? 0 })}</span>
                        ) : null}
                      </div>
                      {artifactsLoading && libraryModel.taskGroups.length === 0 ? <div className="pb-knowledge-empty"><Spinner /> {t('artifacts_loading')}</div> : null}
                      {!artifactsLoading && libraryModel.taskGroups.length === 0 ? (
                        <div className="pb-knowledge-empty" data-knowledge-tasks-empty>
                          <div>{t('task_empty')}</div>
                          <p className="pb-knowledge-hint">{t('task_empty_hint')}</p>
                        </div>
                      ) : null}
                      {libraryModel.taskGroups.length > 0 ? (
                        <TaskArtifactGroups
                          groups={libraryModel.taskGroups}
                          t={t}
                          formatTime={formatTime}
                          onOpenRow={openArtifactRow}
                          onOpenDetail={openRemoteDetailFromPreview}
                          onShare={row => setArtifactShare({ open: true, row })}
                          onRetrySync={handleRetrySync}
                          busyId={syncBusy}
                        />
                      ) : null}
                    </section>
                  ) : null}
                  {view.type === 'recent' ? (
                    <section className="pb-knowledge-section" data-knowledge-recent>
                      <div className="pb-knowledge-section-head">
                        <h3 className="pb-knowledge-section-heading">{t('recent_items_title')}</h3>
                      </div>
                      {itemsLoading && items.length === 0 ? <div className="pb-knowledge-empty"><Spinner /> {t('k100')}</div> : null}
                      {!itemsLoading && !itemsError && libraryModel.otherRows.length === 0 ? (
                        <div className="pb-knowledge-empty">
                          <div>{itemType || itemsQuery.trim() !== '' ? t('empty_filter') : (libraryModel.taskGroups.length === 0 ? t('library_empty_title') : t('k101'))}</div>
                          {itemType || itemsQuery.trim() !== '' ? (
                            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginTop: 8 }} onClick={() => { setItemType(''); setItemsQuery('') }}>{t('clear_filter')}</button>
                          ) : <p className="pb-knowledge-hint">{t('library_empty_hint')}</p>}
                        </div>
                      ) : null}
                      {libraryModel.otherRows.length > 0 ? (
                        <LibraryItemRows
                          rows={libraryModel.otherRows}
                          t={t}
                          formatTime={formatTime}
                          onOpen={item => { void openDetail(item.id) }}
                          onReindex={item => { void handleReindex(item) }}
                          onDelete={item => { void handleDelete(item) }}
                          busy={busy}
                          typeLabel={typeLabel}
                          statusLabel={statusLabel}
                          statusTone={statusTone}
                          canManageItem={canManageItem}
                        />
                      ) : null}
                      {itemsHasMore ? (
                        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
                          <button type="button" className="pb-knowledge-btn" disabled={itemsLoading} onClick={() => { void loadItems({ append: true }) }}>{itemsLoading ? <Spinner /> : null} {t('k111')}</button>
                        </div>
                      ) : null}
                    </section>
                  ) : null}
                </>
              ) : (
                <>
                  {itemsLoading && items.length === 0 ? <div className="pb-knowledge-empty"><Spinner /> {t('k100')}</div> : null}
                  {!itemsLoading && itemsError && /没有权限|forbidden|401|403/iu.test(itemsError) ? (
                    <div className="pb-knowledge-empty" data-knowledge-no-permission>
                      <div>{t('no_permission_title')}</div>
                      <p className="pb-knowledge-hint">{t('no_permission_hint')}</p>
                    </div>
                  ) : null}
                  {!itemsLoading && !itemsError && generalRows.length === 0 ? (
                    <div className="pb-knowledge-empty">
                      <div>{itemType || itemsQuery.trim() !== '' ? t('empty_filter') : t('library_empty_title')}</div>
                      {itemType || itemsQuery.trim() !== '' ? (
                        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginTop: 8 }} onClick={() => { setItemType(''); setItemsQuery('') }}>{t('clear_filter')}</button>
                      ) : <p className="pb-knowledge-hint">{t('library_empty_hint')}</p>}
                    </div>
                  ) : null}
                  {generalRows.length > 0 ? (
                    <LibraryItemRows
                      rows={generalRows}
                      t={t}
                      formatTime={formatTime}
                      onOpen={item => { void openDetail(item.id) }}
                      onReindex={item => { void handleReindex(item) }}
                      onDelete={item => { void handleDelete(item) }}
                      busy={busy}
                      typeLabel={typeLabel}
                      statusLabel={statusLabel}
                      statusTone={statusTone}
                      canManageItem={canManageItem}
                    />
                  ) : null}
                  {itemsHasMore ? (
                    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 4 }}>
                      <button type="button" className="pb-knowledge-btn" disabled={itemsLoading} onClick={() => { void loadItems({ append: true }) }}>{itemsLoading ? <Spinner /> : null} {t('k111')}</button>
                    </div>
                  ) : null}
                </>
              )}
            </>
            )
          ) : null}

          {tab === 'search' ? (
            <>
              <div className="pb-knowledge-space-head">
                <h2 className="pb-knowledge-space-title">{t('k112')}</h2>
                <div className="pb-knowledge-toolbar">
                  <input
                    className="pb-knowledge-input pb-knowledge-grow"
                    type="search"
                    value={searchQuery}
                    placeholder={t('k113')}
                    onChange={event => setSearchQuery(event.target.value)}
                    onKeyDown={event => { if (event.key === 'Enter') void runSearch() }}
                  />
                  <select className="pb-knowledge-select" value={searchSpaceId} aria-label={t('k114')} onChange={event => setSearchSpaceId(event.target.value)}>
                    <option value="">{t('k115')}</option>
                    {spaces.filter(space => visibleSpaceIds.has(space.id)).map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
                  </select>
                  <select className="pb-knowledge-select" value={searchMode} aria-label={t('k116')} onChange={event => setSearchMode(event.target.value)}>
                    <option value="hybrid">{t('k117')}</option>
                    <option value="semantic">{t('k118')}</option>
                    <option value="keyword">{t('k119')}</option>
                  </select>
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={searchLoading} onClick={() => { void runSearch() }}>
                    {searchLoading ? <Spinner /> : <Icon name="search" />} {t('k120')}
                  </button>
                </div>
              </div>
              {searchError ? <ErrorBanner message={searchError} t={t} /> : null}
              {searchLoading ? <div className="pb-knowledge-empty"><Spinner /> {t('k121')}</div> : null}
              {!searchLoading && searchResult ? (
                <div className="pb-knowledge-list">
                  <p className="pb-knowledge-hint">{t('search_count', { count: searchResult.total ?? (searchResult.hits || []).length })}</p>
                  {(searchResult.hits || searchResult.results || []).length === 0 ? <div className="pb-knowledge-empty">{t('k122')}</div> : null}
                  {(searchResult.hits || searchResult.results || []).map((hit, index) => (
                    <article key={`${hit.chunk_id || hit.knowledge_id || index}`} className="pb-knowledge-item">
                      <div className="pb-knowledge-item-main">
                        <div className="pb-knowledge-item-title-row">
                          <button type="button" className="pb-knowledge-item-title" onClick={() => { openCitationDoc(hit.item_id, hit.viewer_url) }}>{hit.title || hit.space_name || (t('k123'))}</button>
                          {hit.citation_type === 'semantic_model' ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('k124')}</span> : null}
                          {hit.score !== undefined && hit.score !== null ? <span className="pb-knowledge-badge">{t('k125')} {formatScore(hit.score)}</span> : null}
                          {hit.space_name ? <span className="pb-knowledge-hint">{hit.space_name}</span> : null}
                        </div>
                        {hit.snippet ? <p className="pb-knowledge-snippet">{hit.snippet}</p> : null}
                        <div className="pb-knowledge-item-meta">
                          {hit.viewer_url ? <a className="pb-knowledge-link" href={hit.viewer_url} target="_blank" rel="noopener noreferrer">{t('k126')}</a> : null}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : null}
            </>
          ) : null}

          {tab === 'ask' ? (
            <>
              <div className="pb-knowledge-space-head">
                <h2 className="pb-knowledge-space-title">{t('k127')}</h2>
                <div className="pb-knowledge-toolbar">
                  <textarea
                    className="pb-knowledge-textarea pb-knowledge-grow"
                    style={{ minHeight: 68 }}
                    rows={2}
                    value={askQuery}
                    placeholder={t('k128')}
                    onChange={event => setAskQuery(event.target.value)}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'stretch' }}>
                    <select className="pb-knowledge-select" value={askSpaceId} aria-label={t('k129')} onChange={event => setAskSpaceId(event.target.value)}>
                      <option value="">{t('k130')}</option>
                      {spaces.map(space => <option key={space.id} value={space.id}>{space.name}</option>)}
                    </select>
                    <select className="pb-knowledge-select" value={askMode} aria-label={t('k131')} onChange={event => setAskMode(event.target.value)}>
                      <option value="hybrid">{t('k132')}</option>
                      <option value="semantic">{t('k133')}</option>
                      <option value="keyword">{t('k134')}</option>
                    </select>
                    <label className="pb-knowledge-hint" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <input type="checkbox" checked={askIncludeData} onChange={event => setAskIncludeData(event.target.checked)} />
                      {t('k135')}
                    </label>
                  </div>
                  <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={askLoading} onClick={() => { void runAsk() }}>
                    {askLoading ? <Spinner /> : <Icon name="ask" />} {t('k136')}
                  </button>
                </div>
              </div>
              {askError ? <ErrorBanner message={askError} t={t} /> : null}
              {askLoading ? <div className="pb-knowledge-empty"><Spinner /> {t('k137')}</div> : null}
              {!askLoading && askResult ? (
                <div className="pb-knowledge-answer">
                  <div className="pb-knowledge-answer-text">
                    <MarkerText
                      text={askResult.answer || (t('k138'))}
                      documentCitations={askResult.document_citations || askResult.citations || []}
                      dataCitations={askResult.data_citations || []}
                      onDoc={(index, citation) => {
                        if (citation && (citation.item_id || citation.id)) void openDetail(citation.item_id || citation.id)
                        else if (citation?.viewer_url) window.open(citation.viewer_url, '_blank', 'noopener,noreferrer')
                      }}
                      onData={index => setHighlightData(index)}
                    />
                  </div>
                  <div className="pb-knowledge-summary-grid">
                    {askResult.answer_source ? <span className="pb-knowledge-badge">{askResult.answer_source === 'llm' ? (t('k139')) : askResult.answer_source === 'retrieval_only' ? (t('k140')) : askResult.answer_source}</span> : null}
                    {askResult.model ? <span>{t('k141')} {askResult.model}</span> : null}
                    {typeof askResult.elapsed_ms === 'number' ? <span>{t('k142')} {askResult.elapsed_ms} ms</span> : null}
                    <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={openSaveAnswer}>{t('k143')}</button>
                  </div>
                  <section>
                    <h3 className="pb-knowledge-section-title">{t('k144')}</h3>
                    <DocumentCitationList citations={askResult.document_citations || askResult.citations || []} t={t} onOpenItem={openDetail} />
                  </section>
                  <section>
                    <h3 className="pb-knowledge-section-title">{t('k145')}{highlightData !== null ? <span className="pb-knowledge-badge" style={{ marginLeft: 8 }}>[data:{highlightData}]</span> : null}</h3>
                    <DataCitationList citations={askResult.data_citations || []} t={t} />
                  </section>
                  {Array.isArray(askResult.tool_calls) && askResult.tool_calls.length > 0 ? (
                    <details>
                      <summary className="pb-knowledge-section-title">{t('tool_calls', { count: askResult.tool_calls.length })}</summary>
                      <pre className="pb-knowledge-pre">{JSON.stringify(askResult.tool_calls, null, 2)}</pre>
                    </details>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </main>
      </div>

      {detail.open ? (
        <Modal
          title={detail.item?.title || (t('k146'))}
          onClose={() => setDetail({ open: false, item: null, loading: false, error: '', raw: null, rawLoading: false, rawError: '' })}
          wide
          t={t}
        >
          {detail.loading ? <div className="pb-knowledge-empty"><Spinner /> {t('k147')}</div> : null}
          {detail.error ? <ErrorBanner message={detail.error} t={t} /> : null}
          {detail.item ? (
            <div className="pb-knowledge-detail">
              <div className="pb-knowledge-summary-grid">
                <span className="pb-knowledge-badge pb-knowledge-badge-accent">{typeLabel(detail.item.resource_type, t)}</span>
                <span className="pb-knowledge-badge">{statusLabel(detail.item.status, t)}</span>
                {detail.item.space_name ? <span className="pb-knowledge-badge">{detail.item.space_name}</span> : null}
                {!canManageItem(detail.item) ? <span className="pb-knowledge-badge">{t('k148')}</span> : null}
              </div>
              <p className="pb-knowledge-space-desc">{detail.item.description || (t('k149'))}</p>
              <dl className="pb-knowledge-detail-grid">
                <div><dt>{t('k150')}</dt><dd>{detail.item.id}</dd></div>
                <div><dt>{t('k151')}</dt><dd>{detail.item.resource_type || '—'}</dd></div>
                <div><dt>{t('k152')}</dt><dd>{detail.item.resource_id || '—'}</dd></div>
                <div><dt>{t('k153')}</dt><dd>{detail.item.weknora_knowledge_id || '—'}</dd></div>
                <div><dt>{t('k154')}</dt><dd>{detail.item.version || '—'}</dd></div>
                <div><dt>{t('k155')}</dt><dd>{formatTime(detail.item.updated_at, t)}</dd></div>
                <div><dt>{t('k156')}</dt><dd>{formatTime(detail.item.last_viewed_at, t)}</dd></div>
              </dl>
              {detail.item.error ? <div className="pb-knowledge-tool-error">{detail.item.error}</div> : null}
              <section>
                <h4 className="pb-knowledge-section-title">{t('k157')}</h4>
                <ItemPreviewSection item={detail.item} raw={detail.raw} rawLoading={detail.rawLoading} rawError={detail.rawError} t={t} />
              </section>
              {detail.raw ? (
                <section>
                  <h4 className="pb-knowledge-section-title">{t('k159')} · {detail.raw.contentType} · {detail.raw.size} bytes</h4>
                  {detail.raw.kind === 'text' || detail.raw.kind === 'json' ? <pre className="pb-knowledge-pre">{detail.raw.text}</pre> : null}
                  {detail.raw.kind === 'binary' && /^image\//iu.test(detail.raw.contentType || '') ? (
                    <img alt="" style={{ maxWidth: '100%', borderRadius: 10 }} src={`data:${detail.raw.contentType};base64,${detail.raw.base64 || ''}`} />
                  ) : null}
                  {detail.raw.kind === 'binary' && detail.raw.base64 ? (
                    <a className="pb-knowledge-link" download={`knowledge-${detail.item.id}`} href={`data:${detail.raw.contentType || 'application/octet-stream'};base64,${detail.raw.base64}`}>{t('k160')}</a>
                  ) : null}
                </section>
              ) : null}
              <div className="pb-knowledge-modal-actions">
                {detail.item.viewer_url ? <a className="pb-knowledge-btn" href={detail.item.viewer_url} target="_blank" rel="noopener noreferrer"><Icon name="external" /> {t('k161')}</a> : null}
                <button type="button" className="pb-knowledge-btn" disabled={detail.rawLoading} onClick={() => { void loadRaw() }}>{detail.rawLoading ? <Spinner /> : null} {t('k162')}</button>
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
        </Modal>
      ) : null}

      {newSpace.open ? (
        <Modal title={t('k166')} onClose={() => setNewSpace(prev => ({ ...prev, open: false }))} busy={newSpace.busy} t={t}>
          <form className="pb-knowledge-form" onSubmit={submitNewSpace}>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-space-name">{t('k167')}</label>
              <input id="pbk-new-space-name" className="pb-knowledge-input" required maxLength={255} value={newSpace.name} onChange={event => setNewSpace(prev => ({ ...prev, name: event.target.value }))} />
            </div>
            <div className="pb-knowledge-field-row">
              <div className="pb-knowledge-field">
                <label htmlFor="pbk-new-space-kind">{t('k168')}</label>
                <select id="pbk-new-space-kind" className="pb-knowledge-select" value={newSpace.kind} onChange={event => setNewSpace(prev => ({ ...prev, kind: event.target.value }))}>
                  <option value="team">{t('k169')}</option>
                  <option value="project">{t('k170')}</option>
                </select>
              </div>
              {newSpace.kind === 'project' ? (
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-new-space-project">{t('k171')}</label>
                  {projects.length > 0 ? (
                    <select id="pbk-new-space-project" className="pb-knowledge-select" value={newSpace.project} onChange={event => setNewSpace(prev => ({ ...prev, project: event.target.value }))}>
                      <option value="">{t('k172')}</option>
                      {projects.map(project => <option key={project.id} value={project.slug || project.id}>{project.name}（{project.slug || project.id}）</option>)}
                    </select>
                  ) : (
                    <input id="pbk-new-space-project" className="pb-knowledge-input" placeholder={t('k173')} value={newSpace.project} onChange={event => setNewSpace(prev => ({ ...prev, project: event.target.value }))} />
                  )}
                </div>
              ) : (
                <div className="pb-knowledge-field">
                  <label htmlFor="pbk-new-space-team">{t('k174')}</label>
                  <input id="pbk-new-space-team" className="pb-knowledge-input" maxLength={191} placeholder={t('k175')} value={newSpace.teamId} onChange={event => setNewSpace(prev => ({ ...prev, teamId: event.target.value }))} />
                </div>
              )}
            </div>
            <div className="pb-knowledge-field">
              <label htmlFor="pbk-new-space-desc">{t('k176')}</label>
              <textarea id="pbk-new-space-desc" className="pb-knowledge-textarea" maxLength={10000} value={newSpace.description} onChange={event => setNewSpace(prev => ({ ...prev, description: event.target.value }))} />
            </div>
            <p className="pb-knowledge-hint">{t('k177')}</p>
            {newSpace.error ? <ErrorBanner message={newSpace.error} t={t} /> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setNewSpace(prev => ({ ...prev, open: false }))}>{t('k178')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={newSpace.busy}>{newSpace.busy ? <Spinner /> : null} {t('k179')}</button>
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
            {newDoc.error ? <ErrorBanner message={newDoc.error} t={t} /> : null}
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
              <input
                id="pbk-upload-file"
                className="pb-knowledge-input"
                type="file"
                onChange={event => {
                  const file = event.target.files && event.target.files[0] ? event.target.files[0] : null
                  setUploadState(prev => ({ ...prev, file, title: prev.title || (file ? file.name : ''), error: '' }))
                }}
              />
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
            {uploadState.error ? <ErrorBanner message={uploadState.error} t={t} /> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setUploadState(prev => ({ ...prev, open: false }))}>{t('k200')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={uploadState.busy}>{uploadState.busy ? <Spinner /> : null} {t('k201')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {shareState.open ? (
        <Modal title={t('share_title', { name: shareState.space?.name || '' })} onClose={() => setShareState(prev => ({ ...prev, open: false }))} wide busy={shareState.busy} t={t}>
          {shareState.error ? <ErrorBanner message={shareState.error} t={t} /> : null}
          <div className="pb-knowledge-field">
            <h4 className="pb-knowledge-section-title">{t('k202')}</h4>
            <form className="pb-knowledge-form" onSubmit={submitShare}>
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
                <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={shareState.busy}>{shareState.busy ? <Spinner /> : null} {t('k214')}</button>
              </div>
            </form>
            {shareState.created?.share_url ? (
              <div className="pb-knowledge-notice" role="status">
                {t('k215')}{' '}
                <a className="pb-knowledge-link" href={shareState.created.share_url} target="_blank" rel="noopener noreferrer">{shareState.created.share_url}</a>
              </div>
            ) : null}
          </div>
          <div className="pb-knowledge-field">
            <h4 className="pb-knowledge-section-title">{t('current_grants', { count: shareState.shares.length })}</h4>
            {shareState.loading ? <p className="pb-knowledge-hint"><Spinner /> {t('k216')}</p> : null}
            {!shareState.loading && shareState.shares.length === 0 ? <p className="pb-knowledge-hint">{t('k217')}</p> : null}
            <ul className="pb-knowledge-citation-list">
              {shareState.shares.map(share => (
                <li key={share.id} className="pb-knowledge-citation">
                  <div className="pb-knowledge-citation-head">
                    <span className="pb-knowledge-badge pb-knowledge-badge-accent">{shareTypeLabel(share.share_type, t)}</span>
                    <span style={{ fontSize: 13 }}>{share.target_id || share.label || '—'}</span>
                    {share.has_password ? <span className="pb-knowledge-badge">{t('k218')}</span> : null}
                    {share.expires_at ? <span className="pb-knowledge-hint">{t('k219')} {formatTime(share.expires_at, t)}</span> : null}
                    {share.revoked_at ? <span className="pb-knowledge-badge pb-knowledge-badge-danger">{t('k220')}</span> : (
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" disabled={shareState.busy} onClick={() => { void revokeShare(share.id) }}>{t('k221')}</button>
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
            <p className="pb-knowledge-hint">{t('k226')}</p>
            {saveAnswer.error ? <ErrorBanner message={saveAnswer.error} t={t} /> : null}
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" onClick={() => setSaveAnswer(prev => ({ ...prev, open: false }))}>{t('k227')}</button>
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={saveAnswer.busy}>{saveAnswer.busy ? <Spinner /> : null} {t('k228')}</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {artifactPreview.open && artifactPreview.row ? (
        <ArtifactPreviewModal
          api={api}
          row={artifactPreview.row}
          t={t}
          onClose={() => setArtifactPreview({ open: false, row: null })}
          onOpenDetail={openRemoteDetailFromPreview}
          onRetrySync={handleRetrySync}
        />
      ) : null}

      {artifactShare.open && artifactShare.row ? (
        <ArtifactShareModal
          api={api}
          row={artifactShare.row}
          t={t}
          onClose={() => setArtifactShare({ open: false, row: null })}
          onSaved={handleShareSaved}
        />
      ) : null}
    </section>
  )
}
