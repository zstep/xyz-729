import React from 'react'
import { createPortal } from 'react-dom'
import { PanelModal } from './artifacts-view.jsx'
import { isModelAsset, isTaskArtifactItem, metadataOf } from './filters.js'

const PICKER_TABS = ['recent', 'task', 'mine', 'team', 'shared', 'pinned']
const PICKER_TAB_LABEL_KEYS = { recent: 'nav_recent', task: 'nav_tasks', mine: 'nav_mine', team: 'nav_org', shared: 'nav_shared', pinned: 'nav_pinned' }

function decodeBase64(value) {
  const binary = typeof atob === 'function'
    ? atob(value)
    : globalThis.Buffer ? globalThis.Buffer.from(value, 'base64').toString('binary') : ''
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function buildPickerEntries({ artifactsResponse, items, sets, pins, pinKeyForArtifact, pinKeyForItem, pinKeyForSpace }) {
  const pinKeys = new Set((Array.isArray(pins) ? pins : []).map(pin => pin.key))
  const entries = []
  const localArtifacts = (Array.isArray(artifactsResponse?.artifacts) ? artifactsResponse.artifacts : []).filter(artifact => artifact?.local_available !== false && !isModelAsset(artifact))
  const matchedRemoteIds = new Set()
  const remoteItems = (Array.isArray(items) ? items : []).filter(item => item && !isModelAsset(item))
  for (const artifact of localArtifacts) {
    const key = `artifact:${artifact.artifact_id}`
    const matched = remoteItems.find(item => {
      const metadata = metadataOf(item)
      return metadata.artifact_id === artifact.artifact_id || (artifact.remote_item_id && item.id === artifact.remote_item_id)
    })
    if (matched) matchedRemoteIds.add(matched.id)
    entries.push({
      key,
      type: 'artifact',
      artifactId: artifact.artifact_id,
      id: artifact.artifact_id,
      title: artifact.title || artifact.filename,
      subtitle: artifact.filename !== (artifact.title || artifact.filename) ? artifact.filename : '',
      owner: '我',
      location: matched || artifact.storage === 'cloud' ? 'cloud' : 'local',
      updatedAt: artifact.updated_at || '',
      lastViewedAt: artifact.last_viewed_at || '',
      task: Boolean(artifact.task_id),
      mine: true,
      team: false,
      shared: false,
      pinned: pinKeys.has(key),
      kindLabel: artifact.artifact_kind || 'file'
    })
  }
  for (const item of remoteItems) {
    if (matchedRemoteIds.has(item.id)) continue
    const metadata = metadataOf(item)
    const isSet = item.kind === 'knowledge_set' || item.resource_type === 'knowledge_set'
    if (isSet) continue
    const taskItem = isTaskArtifactItem(item)
    const isTeam = item.space_kind === 'team' || item.space_kind === 'project' || metadata.space_kind === 'team'
    const isShared = item.access === 'viewer' || item.can_manage === false
    const key = `item:${item.id}`
    entries.push({
      key,
      type: 'item',
      itemId: item.id,
      resourceId: item.resource_id || '',
      id: item.id,
      title: item.title || item.name || item.id,
      subtitle: item.source_label || metadata.filename || '',
      owner: item.owner_name || item.space_name || '',
      location: item.location || (item.storage_location === 'local' ? 'local' : 'cloud'),
      updatedAt: item.updated_at || item.created_at || '',
      lastViewedAt: item.last_viewed_at || '',
      task: taskItem,
      mine: !isTeam && !isShared,
      team: isTeam,
      shared: isShared,
      pinned: pinKeys.has(key),
      kindLabel: item.artifact_kind || item.preview_kind || item.resource_type || 'file'
    })
  }
  for (const set of Array.isArray(sets) ? sets : []) {
    if (!set || isModelAsset(set)) continue
    const spaceId = String(set.id || set.space_id || '')
    if (spaceId === '') continue
    const key = `space:${spaceId}`
    entries.push({
      key,
      type: 'set',
      id: spaceId,
      setId: spaceId,
      title: set.name || set.title || spaceId,
      subtitle: set.description || '',
      owner: set.owner_name || set.kind || '',
      location: set.kind === 'personal' ? 'personal' : set.kind === 'project' ? 'project' : 'team',
      updatedAt: set.updated_at || '',
      lastViewedAt: set.last_viewed_at || '',
      task: false,
      mine: set.kind === 'personal' || set.can_manage === true,
      team: true,
      shared: false,
      pinned: pinKeys.has(key),
      kindLabel: 'knowledge_set'
    })
  }
  return entries
}

function matchesTab(entry, tab) {
  if (tab === 'recent') return true
  if (tab === 'task') return entry.task
  if (tab === 'mine') return entry.mine
  if (tab === 'team') return entry.team
  if (tab === 'shared') return entry.shared
  if (tab === 'pinned') return entry.pinned
  return true
}

function TabIcon({ tab }) {
  const paths = {
    recent: ['M12 7v5l4 2', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
    task: ['M3 6q0-2 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    mine: ['M5 20V5h4v15z', 'M11 5v15', 'M14 6l4-1 4 14-4 1z'],
    team: ['M15 21v-2q0-5-6-5t-6 5v2', 'M9 11a4 4 0 1 1 0-8 4 4 0 1 1 0 8'],
    shared: ['M3 5h18v15H3z', 'M3 6l9 7 9-7'],
    pinned: ['M9 3h6l1 7 4 5H4l4-5z', 'M12 15v7']
  }[tab] || ['M4 5.5h16v13H4z']
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )
}

export function createLibraryPickerController() {
  const openSessions = new Map()
  const listeners = new Map()
  function notify(sessionId) {
    const current = listeners.get(sessionId)
    if (!current) return
    for (const listener of [...current]) {
      try { listener() } catch { /* Listener failures must not block the picker. */ }
    }
  }
  return {
    isOpen(sessionId) {
      return typeof sessionId === 'string' && openSessions.get(sessionId) === true
    },
    open(sessionId) {
      if (typeof sessionId !== 'string' || sessionId === '') return
      if (openSessions.get(sessionId) === true) return
      openSessions.set(sessionId, true)
      notify(sessionId)
    },
    close(sessionId) {
      if (typeof sessionId !== 'string' || openSessions.get(sessionId) !== true) return
      openSessions.delete(sessionId)
      notify(sessionId)
    },
    clear(sessionId) {
      if (typeof sessionId === 'string') openSessions.delete(sessionId)
    },
    subscribe(sessionId, listener) {
      if (typeof sessionId !== 'string' || sessionId === '' || typeof listener !== 'function') return () => {}
      let current = listeners.get(sessionId)
      if (!current) {
        current = new Set()
        listeners.set(sessionId, current)
      }
      current.add(listener)
      return () => {
        current.delete(listener)
        if (current.size === 0) listeners.delete(sessionId)
      }
    }
  }
}

export function ComposerLibraryPicker({
  sessionId,
  inputActions,
  api,
  t,
  pinStore,
  composerBridge,
  stageLocalFiles,
  insertReferences,
  picker
}) {
  const [tab, setTab] = React.useState('recent')
  const [query, setQuery] = React.useState('')
  const [selected, setSelected] = React.useState(() => new Set())
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [notice, setNotice] = React.useState('')
  const [entries, setEntries] = React.useState([])
  const [expandedSets, setExpandedSets] = React.useState({})
  const [setChildren, setSetChildren] = React.useState({})
  const instanceId = React.useId()
  const entriesRef = React.useRef(entries)
  entriesRef.current = entries
  const subscribeOpen = React.useCallback(listener => {
    if (!picker || typeof picker.subscribe !== 'function') return () => {}
    return picker.subscribe(sessionId, listener)
  }, [picker, sessionId])
  const readOpen = React.useCallback(() => Boolean(picker?.isOpen?.(sessionId)), [picker, sessionId])
  const open = React.useSyncExternalStore(subscribeOpen, readOpen, () => false)
  const close = React.useCallback(() => {
    if (picker && typeof picker.close === 'function') picker.close(sessionId)
  }, [picker, sessionId])

  React.useEffect(() => () => {
    if (picker && typeof picker.clear === 'function') picker.clear(sessionId)
  }, [picker, sessionId])

  React.useEffect(() => {
    if (notice === '') return undefined
    const timer = setTimeout(() => setNotice(''), 2600)
    return () => clearTimeout(timer)
  }, [notice])

  const attachPayloads = React.useCallback(async payloads => {
    const list = Array.isArray(payloads) ? payloads : []
    if (list.length === 0) return { delivered: true }
    const files = []
    const references = []
    for (const payload of list) {
      if (payload.type === 'artifact' && payload.artifactId) {
        if (!api || typeof api.readTaskArtifactAttachment !== 'function') throw new Error(t('picker_attach_failed'))
        const attachment = await api.readTaskArtifactAttachment(payload.artifactId)
        if (!attachment?.data_base64) throw new Error(t('picker_attach_failed'))
        const bytes = decodeBase64(attachment.data_base64)
        const FileCtor = typeof File === 'function' ? File : globalThis.File
        if (typeof FileCtor !== 'function') throw new Error(t('picker_attach_failed'))
        files.push(new FileCtor([bytes], attachment.filename || payload.title || 'artifact', { type: attachment.mime_type || 'application/octet-stream' }))
      } else if (payload.type === 'set' && payload.id) {
        const setId = String(payload.id).replace(/^set:/u, '')
        references.push({
          source: 'library',
          ref: `set:${setId}`,
          label: payload.title || setId,
          appearance: 'file',
          clipboardText: `@${payload.title || setId}`
        })
      } else if (payload.type === 'item' && payload.itemId) {
        references.push({
          source: 'library',
          ref: payload.itemId,
          label: payload.title || payload.itemId,
          appearance: 'file',
          clipboardText: `@${payload.title || payload.itemId}`
        })
      }
    }
    if (files.length > 0) {
      if (typeof stageLocalFiles !== 'function' || typeof inputActions?.addAttachments !== 'function') throw new Error(t('picker_attach_failed'))
      const ids = await stageLocalFiles(sessionId, files)
      if (!Array.isArray(ids) || ids.length === 0) throw new Error(t('picker_attach_failed'))
      const added = inputActions.addAttachments(ids)
      if (added === false) throw new Error(t('picker_attach_failed'))
    }
    if (references.length > 0) {
      if (typeof insertReferences !== 'function') throw new Error(t('picker_attach_failed'))
      const inserted = await insertReferences(sessionId, references)
      if (inserted === false) throw new Error(t('picker_attach_failed'))
    }
    return { delivered: true }
  }, [api, inputActions, insertReferences, sessionId, stageLocalFiles, t])

  React.useEffect(() => {
    if (!composerBridge || typeof composerBridge.register !== 'function') return undefined
    return composerBridge.register({
      id: `${sessionId || 'session'}:${instanceId}`,
      sessionId,
      attach: attachPayloads
    })
  }, [attachPayloads, composerBridge, instanceId, sessionId])

  const loadData = React.useCallback(async () => {
    if (!api) return
    setLoading(true)
    setError('')
    try {
      const [artifactsResponse, itemsResponse, sets, pinsSnapshot] = await Promise.all([
        typeof api.listTaskArtifacts === 'function' ? api.listTaskArtifacts({}) : Promise.resolve({ artifacts: [] }),
        typeof api.listLibraryItems === 'function' ? api.listLibraryItems({ scope: 'all', limit: 100 }) : typeof api.listItems === 'function' ? api.listItems({ limit: 100 }) : Promise.resolve({ items: [] }),
        typeof api.listLibrarySets === 'function' ? api.listLibrarySets() : typeof api.listSpaces === 'function' ? api.listSpaces() : Promise.resolve([]),
        pinStore && typeof pinStore.load === 'function' ? pinStore.load() : Promise.resolve({ pins: [] })
      ])
      setEntries(buildPickerEntries({
        artifactsResponse,
        items: itemsResponse?.items || [],
        sets,
        pins: pinsSnapshot?.pins || [],
        pinKeyForArtifact: id => `artifact:${id}`,
        pinKeyForItem: id => `item:${id}`,
        pinKeyForSpace: id => `space:${id}`
      }))
    } catch (loadError) {
      setError(loadError instanceof Error && loadError.message ? loadError.message : t('error_generic'))
    } finally {
      setLoading(false)
    }
  }, [api, pinStore, t])

  React.useEffect(() => {
    if (!open) return
    setTab('recent')
    setQuery('')
    setSelected(new Set())
    setExpandedSets({})
    setSetChildren({})
    setError('')
    setNotice('')
    void loadData()
  }, [open, loadData])

  async function toggleSet(entry) {
    if (expandedSets[entry.setId]) {
      setExpandedSets(prev => ({ ...prev, [entry.setId]: false }))
      return
    }
    setExpandedSets(prev => ({ ...prev, [entry.setId]: true }))
    if (setChildren[entry.setId] || !api || typeof api.listLibraryItems !== 'function') return
    try {
      const result = await api.listLibraryItems({ space_id: entry.setId, limit: 100 })
      setSetChildren(prev => ({ ...prev, [entry.setId]: Array.isArray(result?.items) ? result.items.filter(item => !isModelAsset(item)) : [] }))
    } catch {
      setSetChildren(prev => ({ ...prev, [entry.setId]: [] }))
    }
  }

  function toggleSelect(key) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  async function submitSelection() {
    if (selected.size === 0 || busy) return
    setBusy(true)
    setError('')
    try {
      const childEntries = Object.entries(setChildren).flatMap(([setId, children]) => (Array.isArray(children) ? children : []).map(child => ({
        key: `setitem:${setId}:${child.id}`,
        type: 'item',
        itemId: child.id,
        resourceId: child.resource_id || '',
        title: child.title || child.name || child.id
      })))
      const allEntries = [...entries, ...childEntries]
      const chosen = allEntries.filter(entry => selected.has(entry.key))
      const payloads = chosen.map(entry => entry.type === 'artifact'
        ? { type: 'artifact', artifactId: entry.artifactId, title: entry.title }
        : entry.type === 'set'
          ? { type: 'set', id: entry.setId, title: entry.title }
          : { type: 'item', itemId: entry.itemId, resourceId: entry.resourceId, title: entry.title })
      await attachPayloads(payloads)
      close()
      setNotice(t('picker_added'))
    } catch (attachError) {
      setError(attachError instanceof Error && attachError.message ? attachError.message : t('picker_attach_failed'))
    } finally {
      setBusy(false)
    }
  }

  const normalizedQuery = query.trim().toLowerCase()
  const visible = entries.filter(entry => {
    if (!matchesTab(entry, tab)) return false
    if (normalizedQuery === '') return true
    return [entry.title, entry.subtitle, entry.owner, entry.location, entry.kindLabel].join(' ').toLowerCase().includes(normalizedQuery)
  })

  const modal = open ? createPortal(
    <PanelModal title={t('picker_title')} onClose={() => { if (!busy) close() }} extraWide busy={busy} t={t}>
      <div className="pb-picker-tabs" role="tablist" aria-label={t('picker_title')}>
        {PICKER_TABS.map(key => (
          <button
            key={key}
            type="button"
            role="tab"
            className="pb-picker-tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
          >
            <TabIcon tab={key} />
            <span>{t(PICKER_TAB_LABEL_KEYS[key] || `nav_${key}`)}</span>
          </button>
        ))}
      </div>
      <div className="pb-picker-toolbar">
        <input
          className="pb-knowledge-input pb-knowledge-grow"
          type="search"
          value={query}
          placeholder={t('picker_search')}
          aria-label={t('picker_search')}
          onChange={event => setQuery(event.target.value)}
        />
      </div>
      {error ? <div className="pb-knowledge-error" role="alert">{error}</div> : null}
      {loading ? <div className="pb-knowledge-empty"><span className="pb-knowledge-spinner" aria-hidden="true" /> {t('picker_loading')}</div> : null}
      {!loading ? (
        <div className="pb-picker-list" role="listbox" aria-multiselectable="true" aria-label={t('picker_title')}>
          {visible.length === 0 ? <div className="pb-knowledge-empty">{t('picker_empty')}</div> : null}
          {visible.map(entry => {
            const chosen = selected.has(entry.key)
            const expanded = entry.type === 'set' && expandedSets[entry.setId]
            return (
              <React.Fragment key={entry.key}>
                <div className={`pb-picker-row${chosen ? ' selected' : ''}`} role="option" aria-selected={chosen}>
                  <button type="button" className="pb-picker-row-main" onClick={() => toggleSelect(entry.key)}>
                    <span className="pb-picker-check" aria-hidden="true">{chosen ? '✓' : ''}</span>
                    <span className="pb-picker-name">{entry.title}{entry.subtitle ? <small>{entry.subtitle}</small> : null}</span>
                    <span className="pb-picker-owner">{entry.owner}</span>
                    <span className="pb-picker-loc">{t(entry.location === 'local' ? 'storage_local' : entry.location === 'team' ? 'storage_team' : entry.location === 'project' ? 'storage_project' : entry.location === 'personal' ? 'storage_personal' : 'storage_cloud')}</span>
                  </button>
                  {entry.type === 'set' ? (
                    <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => { void toggleSet(entry) }}>
                      {expanded ? t('picker_collapse_set') : t('picker_expand_set')}
                    </button>
                  ) : null}
                </div>
                {expanded ? (setChildren[entry.setId] || []).map(child => {
                  const childKey = `setitem:${entry.setId}:${child.id}`
                  const childChosen = selected.has(childKey)
                  return (
                    <div key={childKey} className={`pb-picker-row pb-picker-child${childChosen ? ' selected' : ''}`} role="option" aria-selected={childChosen}>
                      <button type="button" className="pb-picker-row-main" onClick={() => toggleSelect(childKey)}>
                        <span className="pb-picker-check" aria-hidden="true">{childChosen ? '✓' : ''}</span>
                        <span className="pb-picker-name">{child.title || child.name || child.id}</span>
                        <span className="pb-picker-owner">{child.space_name || entry.title}</span>
                        <span className="pb-picker-loc">{t('storage_cloud')}</span>
                      </button>
                    </div>
                  )
                }) : null}
              </React.Fragment>
            )
          })}
        </div>
      ) : null}
      <div className="pb-knowledge-modal-actions">
        <span className="pb-knowledge-hint">{t('picker_selected', { count: selected.size })}</span>
        <button type="button" className="pb-knowledge-btn" disabled={busy} onClick={close}>{t('k178')}</button>
        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={selected.size === 0 || busy} onClick={() => { void submitSelection() }}>
          {busy ? <span className="pb-knowledge-spinner" aria-hidden="true" /> : null} {t('picker_attach')}
        </button>
      </div>
    </PanelModal>,
    document.body
  ) : null

  return (
    <>
      {notice ? (
        <span className="pb-library-trigger-wrap">
          <span className="pb-library-trigger-notice" role="status" aria-live="polite">{notice}</span>
        </span>
      ) : null}
      {modal}
    </>
  )
}

export default ComposerLibraryPicker
