import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'
import { semverLt } from './bot-create.jsx'

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function hostLocale() {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language.trim() !== '') {
    return navigator.language.trim()
  }
  const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
  if (browserWindow && browserWindow.navigator && typeof browserWindow.navigator.language === 'string' && browserWindow.navigator.language.trim() !== '') {
    return browserWindow.navigator.language.trim()
  }
  return 'en'
}

function readLocale(locale) {
  if (typeof locale === 'string' && locale.trim() !== '') return locale.trim()
  if (!isObject(locale)) return ''
  try {
    if (typeof locale.getSnapshot === 'function') {
      const snapshot = locale.getSnapshot()
      if (typeof snapshot === 'string' && snapshot.trim() !== '') return snapshot.trim()
      if (isObject(snapshot) && typeof snapshot.active === 'string' && snapshot.active.trim() !== '') return snapshot.active.trim()
    }
  } catch {
    // Fall through to the other locale shapes.
  }
  if (typeof locale.active === 'string' && locale.active.trim() !== '') return locale.active.trim()
  if (typeof locale.language === 'string' && locale.language.trim() !== '') return locale.language.trim()
  return ''
}

function probeLocale(t) {
  if (typeof t !== 'function') return ''
  try {
    const probe = t('market.tabAll')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === resolveMessage('zh', 'market.tabAll')) return 'zh-CN'
    if (probe === resolveMessage('en', 'market.tabAll')) return 'en'
    return /[\u3400-\u9fff]/u.test(probe) ? 'zh-CN' : 'en'
  } catch {
    return ''
  }
}

function useLocaleTag(locale, t) {
  const subscribe = React.useCallback(listener => {
    if (locale && typeof locale.subscribe === 'function') {
      const unsubscribe = locale.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [locale])
  const getSnapshot = React.useCallback(() => readLocale(locale), [locale])
  const active = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return active || probeLocale(t) || hostLocale()
}

function useTranslator(localeTag, t) {
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(localeTag, key, params)
  }, [t, localeTag])
}

function isZh(tag) {
  return /^zh/i.test(String(tag ?? ''))
}

function entryTitle(entry) {
  return firstString(entry?.title, entry?.name, entry?.packageId, entry?.id)
}

function entryDescription(entry, tag) {
  if (!isObject(entry)) return ''
  return isZh(tag)
    ? firstString(entry.descriptionZh, entry.descriptionEn, entry.description)
    : firstString(entry.descriptionEn, entry.descriptionZh, entry.description)
}

function summaryCount(entry, field) {
  const value = Number(entry?.summary?.[field])
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function sourceLabel(entry, tr) {
  const teamName = firstString(entry?.teamName, entry?.team)
  if (entry?.sourceType === 'team') {
    return teamName !== ''
      ? tr('market.sourceTeamWithName', { team: teamName })
      : tr('market.sourceTeam')
  }
  return tr('market.sourceEnterprise')
}

function categoryIdOf(category) {
  if (typeof category === 'string') return category
  if (isObject(category) && typeof category.id === 'string') return category.id
  return ''
}

function categoryLabel(category, zh) {
  if (typeof category === 'string') return category
  if (!isObject(category)) return ''
  if (typeof category.name === 'string' && category.name.trim() !== '') return category.name.trim()
  if (isObject(category.name)) {
    const name = zh
      ? firstString(category.name.zh, category.name.en)
      : firstString(category.name.en, category.name.zh)
    if (name !== '') return name
  }
  return firstString(category.label, category.id)
}

function categoryTextOf(id, categories, zh) {
  const match = categories.find(category => categoryIdOf(category) === id)
  return match ? (categoryLabel(match, zh) || id) : id
}

function formatTime(value, tag) {
  if (value === undefined || value === null || value === '') return ''
  const date = value instanceof Date ? value : new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(isZh(tag) ? 'zh-CN' : 'en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

function bindingsList(bindings) {
  if (Array.isArray(bindings)) return bindings.filter(isObject)
  if (isObject(bindings)) return Object.values(bindings).filter(isObject)
  return []
}

function hasUpdateFor(entry, bindings) {
  const packageId = firstString(entry?.packageId)
  if (packageId === '') return false
  const version = firstString(entry?.version)
  if (version === '') return false
  return bindings.some(binding => {
    if (firstString(binding.packageId) !== packageId) return false
    const boundVersion = firstString(binding.version)
    return boundVersion === '' || semverLt(boundVersion, version)
  })
}

function hasCreatedFor(entry, bindings) {
  const packageId = firstString(entry?.packageId)
  const entryId = firstString(entry?.id)
  return bindings.some(binding => {
    if (packageId !== '' && firstString(binding.packageId) === packageId) return true
    if (entryId !== '' && firstString(binding.entryId) === entryId) return true
    return false
  })
}

function firstArray(...candidates) {
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      const filtered = candidate.filter(isObject)
      if (filtered.length > 0) return filtered
    }
  }
  return []
}

function detailListsOf(entry, manifest) {
  const source = isObject(entry) ? entry : {}
  const detail = isObject(source.detail) ? source.detail : {}
  const entryManifest = isObject(source.manifest)
    ? source.manifest
    : isObject(detail.manifest)
      ? detail.manifest
      : null
  const preview = isObject(manifest) ? manifest : null
  return {
    skills: firstArray(source.skills, detail.skills, entryManifest?.skills, preview?.skills),
    connectors: firstArray(source.connectors, detail.connectors, entryManifest?.connectors, preview?.connectors),
    tasks: firstArray(source.tasks, source.exampleTasks, detail.tasks, entryManifest?.tasks, preview?.tasks),
    workdirInit: firstArray(source.workdirInit, detail.workdirInit, entryManifest?.workdirInit, preview?.workdirInit)
  }
}

function detailNeedsManifest(entry) {
  if (!isObject(entry)) return false
  const lists = detailListsOf(entry, null)
  return (lists.skills.length === 0 && summaryCount(entry, 'skills') > 0)
    || (lists.connectors.length === 0 && summaryCount(entry, 'connectors') > 0)
    || (lists.tasks.length === 0 && summaryCount(entry, 'tasks') > 0)
    || (lists.workdirInit.length === 0 && summaryCount(entry, 'workdirInit') > 0)
}

function entryKeyOf(entry) {
  if (!isObject(entry)) return ''
  const id = firstString(entry.id, entry.packageId)
  if (id === '') return ''
  return `${id}@${firstString(entry.version)}`
}

function iconUrlFor(entry, api) {
  const id = firstString(entry?.id, entry?.packageId)
  const version = firstString(entry?.version)
  if (typeof api?.iconUrl === 'function' && id !== '' && version !== '') {
    try {
      const url = api.iconUrl(id, version)
      if (typeof url === 'string' && url.trim() !== '') return url.trim()
    } catch {
      // Fall through to the avatar fallback.
    }
  }
  // The market catalog avatarUrl is relative to the market base, so it cannot
  // be used as an app-origin <img src>; only data/http fallbacks are safe.
  const avatar = firstString(entry?.avatarUrl)
  if (avatar.startsWith('data:') || /^https?:\/\//i.test(avatar)) return avatar
  return ''
}

function catalogErrorText(tr, catalog) {
  const error = catalog?.error
  if (isObject(error)) return errorMessage(tr, error)
  const statusNumber = Number(catalog?.errorStatus ?? catalog?.statusCode)
  const hasStatus = (catalog?.errorStatus !== undefined && catalog?.errorStatus !== null)
    || (catalog?.statusCode !== undefined && catalog?.statusCode !== null)
  const code = typeof catalog?.errorCode === 'string' && catalog.errorCode.trim() !== ''
    ? catalog.errorCode.trim()
    : undefined
  const text = typeof error === 'string' ? error.trim() : ''
  if (text !== '' || hasStatus || code !== undefined) {
    return errorMessage(tr, {
      code,
      status: Number.isFinite(statusNumber) && statusNumber >= 0 ? statusNumber : 0,
      message: text,
      serverError: text !== '' ? text : undefined
    })
  }
  return tr('market.loadFailed')
}

function catalogHasError(catalog) {
  if (typeof catalog?.status === 'string' && catalog.status === 'error') return true
  const error = catalog?.error
  if (isObject(error)) return true
  if (typeof error === 'string' && error.trim() !== '') return true
  return false
}

function MarketIcon({ src }) {
  const [failed, setFailed] = React.useState(false)
  React.useEffect(() => {
    setFailed(false)
  }, [src])
  if (typeof src !== 'string' || src === '' || failed) return null
  return (
    <span className="dshBotsAvatar" aria-hidden="true">
      <img src={src} alt="" onError={() => setFailed(true)} />
    </span>
  )
}

function managedEntriesOf(result) {
  if (Array.isArray(result)) return result.filter(isObject)
  if (isObject(result)) {
    if (Array.isArray(result.bots)) return result.bots.filter(isObject)
    if (Array.isArray(result.entries)) return result.entries.filter(isObject)
    if (Array.isArray(result.items)) return result.items.filter(isObject)
  }
  return []
}

function versionsListOf(result) {
  const list = Array.isArray(result) ? result : isObject(result) && Array.isArray(result.versions) ? result.versions : []
  return list.filter(isObject)
}

function statusKey(status) {
  if (status === 'active') return 'market.statusActive'
  if (status === 'withdrawn') return 'market.statusWithdrawn'
  if (status === 'delisted') return 'market.statusDelisted'
  return ''
}

function statusLabel(tr, status) {
  const key = statusKey(status)
  return key !== '' ? tr(key) : status
}

function confirmDialog(message) {
  const candidates = []
  if (typeof globalThis !== 'undefined' && typeof globalThis.confirm === 'function') {
    candidates.push(globalThis.confirm)
  }
  if (typeof window !== 'undefined' && typeof window.confirm === 'function' && window.confirm !== globalThis.confirm) {
    candidates.push(window.confirm)
  }
  for (const confirm of candidates) {
    try {
      return confirm(message) !== false
    } catch {
      return false
    }
  }
  // Without a confirm dialog, destructive actions fail closed.
  return false
}

function invokeAsyncAction(action) {
  try {
    const result = action()
    if (result !== null && typeof result === 'object' && typeof result.catch === 'function') {
      result.catch(() => {})
    }
  } catch {
    // Interaction errors are reported by the operation itself.
  }
}

function useStoreSnapshot(store) {
  const subscribe = React.useCallback(listener => {
    if (store && typeof store.subscribe === 'function') {
      const unsubscribe = store.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [store])
  const getSnapshot = React.useCallback(() => {
    if (store && typeof store.getSnapshot === 'function') {
      try {
        const snapshot = store.getSnapshot()
        return snapshot && typeof snapshot === 'object' ? snapshot : null
      } catch {
        return null
      }
    }
    return null
  }, [store])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * Bot market page: catalog, details, template-based creation, publishing,
 * my publications and admin management.
 */
export function BotMarketPage({
  store,
  api,
  sessions,
  ui,
  t: tProp,
  locale,
  onOpenCreate,
  onOpenPublish,
  onBackHome,
  refreshCatalog,
  onTabChange,
  onDismissNotice,
  notice,
  publishRevision = 0
}) {
  void sessions
  void ui
  const snapshot = useStoreSnapshot(store)
  const localeTag = useLocaleTag(locale, tProp)
  const tr = useTranslator(localeTag, tProp)
  const zh = isZh(localeTag)

  const [audience, setAudience] = React.useState(null)
  const [activeTab, setActiveTab] = React.useState('all')
  const [search, setSearch] = React.useState('')
  const [categoryId, setCategoryId] = React.useState('all')
  const [detailEntry, setDetailEntry] = React.useState(null)
  const [detailManifest, setDetailManifest] = React.useState({ key: '', status: 'idle', manifest: null })
  const [manageScope, setManageScope] = React.useState(null)
  const [manage, setManage] = React.useState({ status: 'idle', entries: [], error: null })
  const [actionError, setActionError] = React.useState(null)
  const [busyKey, setBusyKey] = React.useState('')
  const [expandedId, setExpandedId] = React.useState(null)
  const [versionsById, setVersionsById] = React.useState({})

  const manageSeq = React.useRef(0)
  const versionsSeq = React.useRef({})
  const publishRevisionRef = React.useRef(publishRevision)
  const detailCacheRef = React.useRef(new Map())
  const detailDialogRef = React.useRef(null)
  const detailKey = detailEntry !== null ? entryKeyOf(detailEntry) : ''

  React.useEffect(() => {
    let alive = true
    if (!api || typeof api.audience !== 'function') return () => { alive = false }
    Promise.resolve()
      .then(() => api.audience())
      .then(result => {
        if (!alive) return
        setAudience(isObject(result) ? result : null)
      }, () => {
        if (!alive) return
        setAudience(null)
      })
    return () => { alive = false }
  }, [api])

  React.useEffect(() => () => {
    manageSeq.current += 1
  }, [])

  React.useEffect(() => {
    if (!isObject(detailEntry) || detailKey === '') return undefined
    const entry = detailEntry
    if (!detailNeedsManifest(entry)) {
      setDetailManifest({ key: detailKey, status: 'ready', manifest: null })
      return undefined
    }
    const cached = detailCacheRef.current.get(detailKey)
    if (isObject(cached)) {
      setDetailManifest({ key: detailKey, status: 'ready', manifest: cached })
      return undefined
    }
    if (!api || typeof api.download !== 'function') {
      setDetailManifest({ key: detailKey, status: 'error', manifest: null })
      return undefined
    }
    let cancelled = false
    setDetailManifest({ key: detailKey, status: 'loading', manifest: null })
    Promise.resolve()
      .then(() => api.download({ id: entry.id, version: entry.version }))
      .then(download => {
        if (cancelled) return
        const manifest = isObject(download?.manifest) ? download.manifest : null
        if (manifest === null) {
          setDetailManifest({ key: detailKey, status: 'error', manifest: null })
          return
        }
        detailCacheRef.current.set(detailKey, manifest)
        setDetailManifest({ key: detailKey, status: 'ready', manifest })
      }, () => {
        if (!cancelled) setDetailManifest({ key: detailKey, status: 'error', manifest: null })
      })
    return () => {
      cancelled = true
    }
  }, [detailKey, api])

  React.useEffect(() => {
    if (detailEntry === null) return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    const win = typeof window !== 'undefined' ? window : undefined
    const previous = doc && doc.activeElement ? doc.activeElement : null
    const dialog = detailDialogRef.current
    if (dialog && typeof dialog.focus === 'function') {
      try {
        dialog.focus()
      } catch {
        // Focus management is best-effort.
      }
    }
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc')) {
        if (typeof event.preventDefault === 'function') {
          try {
            event.preventDefault()
          } catch {
            // Ignore non-cancelable synthetic events.
          }
        }
        setDetailEntry(null)
      }
    }
    if (doc && typeof doc.addEventListener === 'function') doc.addEventListener('keydown', onKeyDown)
    if (win && win !== doc && typeof win.addEventListener === 'function') win.addEventListener('keydown', onKeyDown)
    return () => {
      if (doc && typeof doc.removeEventListener === 'function') doc.removeEventListener('keydown', onKeyDown)
      if (win && win !== doc && typeof win.removeEventListener === 'function') win.removeEventListener('keydown', onKeyDown)
      if (previous && typeof previous.focus === 'function') {
        try {
          previous.focus()
        } catch {
          // Ignore detached previous focus targets.
        }
      }
    }
  }, [detailEntry])

  const refreshFromStore = React.useCallback(() => {
    if (store && typeof store.refreshCatalog === 'function') return store.refreshCatalog({ force: true })
    if (typeof refreshCatalog === 'function') return refreshCatalog({ force: true })
    return undefined
  }, [store, refreshCatalog])

  const retryCatalog = React.useCallback(() => {
    if (typeof refreshCatalog === 'function') return refreshCatalog({ force: true })
    if (store && typeof store.refreshCatalog === 'function') return store.refreshCatalog({ force: true })
    return undefined
  }, [store, refreshCatalog])

  const loadManage = React.useCallback(async scope => {
    const seq = ++manageSeq.current
    setManage({ status: 'loading', entries: [], error: null })
    try {
      const result = await api.manage(scope)
      if (seq !== manageSeq.current) return
      setManage({ status: 'ready', entries: managedEntriesOf(result), error: null })
    } catch (error) {
      if (seq !== manageSeq.current) return
      setManage({ status: 'error', entries: [], error })
    }
  }, [api])

  const loadVersions = React.useCallback(async id => {
    const seq = (versionsSeq.current[id] ?? 0) + 1
    versionsSeq.current[id] = seq
    setVersionsById(prev => ({
      ...prev,
      [id]: { status: 'loading', versions: Array.isArray(prev[id]?.versions) ? prev[id].versions : [], error: null }
    }))
    try {
      const result = await api.versions(id)
      if (versionsSeq.current[id] !== seq) return
      setVersionsById(prev => ({
        ...prev,
        [id]: { status: 'ready', versions: versionsListOf(result), error: null }
      }))
    } catch (error) {
      if (versionsSeq.current[id] !== seq) return
      setVersionsById(prev => ({ ...prev, [id]: { status: 'error', versions: [], error } }))
    }
  }, [api])

  React.useEffect(() => {
    if (publishRevision === publishRevisionRef.current) return
    publishRevisionRef.current = publishRevision
    // A publish can add a version and move the latest pointer, so drop the
    // cached version lists and re-fetch the open manage view.
    versionsSeq.current = {}
    setVersionsById({})
    const scope = activeTab === 'admin' ? 'all' : activeTab === 'mine' ? 'mine' : null
    if (scope !== null) void loadManage(scope)
    if (typeof expandedId === 'string' && expandedId !== '') void loadVersions(expandedId)
  }, [publishRevision, activeTab, expandedId, loadManage, loadVersions])

  const reloadAfterWrite = React.useCallback(async scope => {
    let refreshPromise
    try {
      refreshPromise = Promise.resolve(refreshFromStore())
    } catch {
      refreshPromise = Promise.resolve()
    }
    await Promise.allSettled([loadManage(scope), refreshPromise])
  }, [loadManage, refreshFromStore])

  const selectTab = React.useCallback(next => {
    setActiveTab(next)
    setActionError(null)
    if (typeof onTabChange === 'function') onTabChange(next)
    if (next === 'mine') {
      setManageScope('mine')
      void loadManage('mine')
    } else if (next === 'admin') {
      setManageScope('all')
      void loadManage('all')
    }
  }, [loadManage, onTabChange])

  async function toggleVersions(entry) {
    const id = firstString(entry?.id, entry?.packageId)
    if (id === '') return
    if (expandedId === id) {
      setExpandedId(null)
      return
    }
    setExpandedId(id)
    await loadVersions(id)
  }

  async function handleWithdraw(entry) {
    const id = firstString(entry?.id)
    if (id === '' || !api || typeof api.withdraw !== 'function') return
    if (!confirmDialog(tr('market.withdrawConfirm', { title: entryTitle(entry) }))) return
    setActionError(null)
    setBusyKey(`withdraw:${id}`)
    try {
      await api.withdraw({ id, reason: undefined })
      await reloadAfterWrite(manageScope ?? 'mine')
    } catch (error) {
      setActionError(error)
    } finally {
      setBusyKey('')
    }
  }

  async function handleDeleteVersion(entryId, version) {
    if (entryId === '' || version === '' || !api || typeof api.deleteVersion !== 'function') return
    if (!confirmDialog(tr('market.deleteVersionConfirm', { version }))) return
    setActionError(null)
    setBusyKey(`delete-version:${entryId}:${version}`)
    try {
      await api.deleteVersion({ id: entryId, version })
      // Deleting the latest version promotes the next highest SemVer on the
      // server, so re-fetch the version list instead of filtering locally.
      await loadVersions(entryId)
      await reloadAfterWrite(manageScope ?? 'mine')
    } catch (error) {
      setActionError(error)
    } finally {
      setBusyKey('')
    }
  }

  async function handleStatus(entry, status) {
    const id = firstString(entry?.id)
    if (id === '' || !api || typeof api.setStatus !== 'function') return
    const confirmKey = status === 'delisted' ? 'market.delistConfirm' : 'market.restoreConfirm'
    if (!confirmDialog(tr(confirmKey, { title: entryTitle(entry) }))) return
    setActionError(null)
    setBusyKey(`status:${id}`)
    try {
      await api.setStatus({ id, status, reason: undefined })
      await reloadAfterWrite('all')
    } catch (error) {
      setActionError(error)
    } finally {
      setBusyKey('')
    }
  }

  function handleHeaderRefresh() {
    const onCatalogTab = activeTab === 'all' || activeTab === 'enterprise' || activeTab === 'team'
    invokeAsyncAction(() => {
      let refreshPromise
      try {
        refreshPromise = Promise.resolve(refreshFromStore())
      } catch {
        refreshPromise = Promise.resolve()
      }
      if (!onCatalogTab && manageScope !== null) {
        return Promise.allSettled([refreshPromise, loadManage(manageScope)])
      }
      return refreshPromise
    })
  }

  const catalog = isObject(snapshot?.catalog) ? snapshot.catalog : {}
  const catalogStatus = typeof catalog.status === 'string' ? catalog.status : 'idle'
  const catalogError = catalogHasError(catalog)
  const catalogErrorLabel = catalogError ? catalogErrorText(tr, catalog) : ''
  const entries = Array.isArray(catalog.entries) ? catalog.entries.filter(isObject) : []
  const categories = Array.isArray(catalog.categories) ? catalog.categories : []
  const bindings = bindingsList(snapshot?.desktop?.bindings)
  const isAdmin = audience?.user?.role === 'admin'

  const query = search.trim().toLowerCase()
  const filteredEntries = entries.filter(entry => {
    if (activeTab === 'enterprise' && entry.sourceType !== 'enterprise') return false
    if (activeTab === 'team' && entry.sourceType !== 'team') return false
    if (categoryId !== 'all' && firstString(entry.category) !== categoryId) return false
    if (query === '') return true
    const haystack = [
      entryTitle(entry),
      entryDescription(entry, 'zh'),
      entryDescription(entry, 'en'),
      firstString(entry.owner, entry.publisher),
      firstString(entry.packageId, entry.id),
      firstString(entry.teamName, entry.team),
      firstString(entry.category)
    ].join(' ').toLowerCase()
    return haystack.includes(query)
  })

  const tabs = [
    ['all', tr('market.tabAll')],
    ['enterprise', tr('market.tabEnterprise')],
    ['team', tr('market.tabTeam')],
    ['mine', tr('market.tabMine')]
  ]
  if (isAdmin) tabs.push(['admin', tr('market.tabAdmin')])
  const catalogTab = activeTab === 'all' || activeTab === 'enterprise' || activeTab === 'team'

  function renderCatalogCard(entry) {
    const id = firstString(entry.id, entry.packageId)
    const title = entryTitle(entry)
    const description = entryDescription(entry, localeTag)
    const owner = firstString(entry.owner, entry.publisher)
    const version = firstString(entry.version)
    const updated = formatTime(entry.updatedAt ?? entry.createdAt, localeTag)
    const skills = summaryCount(entry, 'skills')
    const connectors = summaryCount(entry, 'connectors')
    const updatable = hasUpdateFor(entry, bindings)
    const created = hasCreatedFor(entry, bindings)
    const published = entry.mine === true
    const icon = iconUrlFor(entry, api)
    const meta = [
      owner !== '' ? tr('market.publisher', { owner }) : '',
      version !== '' ? tr('market.version', { version }) : '',
      updated !== '' ? tr('market.updatedAt', { time: updated }) : ''
    ].filter(Boolean).join(' · ')
    return (
      <div key={id} className="dshBotsCard" data-market-card={id}>
        <div className="dshBotsRow">
          <MarketIcon src={icon} />
          <h4 className="dshBotsCardTitle">{title}</h4>
          <span className="dshBotsBadge dshBotsBadgeSource" data-market-source={firstString(entry.sourceType)}>
            {sourceLabel(entry, tr)}
          </span>
          {created ? (
            <span className="dshBotsBadge" data-market-created>
              {tr('market.created')}
            </span>
          ) : null}
          {published ? (
            <span className="dshBotsBadge" data-market-published>
              {tr('market.published')}
            </span>
          ) : null}
          {updatable ? (
            <span className="dshBotsBadge dshBotsBadgeMain" data-market-updatable>
              {tr('market.updatable')}
            </span>
          ) : null}
        </div>
        {description !== '' ? <p className="dshBotsCardDesc">{description}</p> : null}
        {meta !== '' ? <p className="dshBotsCardMeta">{meta}</p> : null}
        <p className="dshBotsCardMeta" data-market-counts>
          {tr('market.skills', { count: skills })}{' · '}{tr('market.connectors', { count: connectors })}
        </p>
        <div className="dshBotsCardActions">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-market-detail-open={id}
            onClick={() => setDetailEntry(entry)}
          >
            {tr('market.detail')}
          </button>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-market-create={id}
            onClick={() => onOpenCreate?.('market', entry)}
          >
            {tr('market.create')}
          </button>
        </div>
      </div>
    )
  }

  function renderCatalog() {
    const hasEntries = entries.length > 0
    let body
    if (catalogStatus === 'error' || (catalogError && !hasEntries)) {
      body = (
        <div className="dshBotsEmpty" data-market-catalog-error>
          <p className="dshBotsError" role="alert">{catalogErrorLabel}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-market-retry
            onClick={() => invokeAsyncAction(retryCatalog)}
          >
            {tr('common.retry')}
          </button>
        </div>
      )
    } else if (!hasEntries) {
      body = catalogStatus === 'loading' || catalogStatus === 'idle'
        ? <div className="dshBotsLoading">{tr('common.loading')}</div>
        : <div className="dshBotsEmpty" data-market-empty>{tr('market.empty')}</div>
    } else if (filteredEntries.length === 0) {
      body = <div className="dshBotsEmpty" data-market-empty>{tr('market.emptySearch')}</div>
    } else {
      body = (
        <div className="dshBotsGrid" data-market-grid>
          {filteredEntries.map(entry => renderCatalogCard(entry))}
        </div>
      )
    }
    return (
      <React.Fragment>
        <div className="dshBotsRow" data-market-toolbar>
          <label className="dshBotsField" htmlFor="dsh-bots-market-search">
            <span className="dshBotsHint">{tr('market.search')}</span>
            <input
              id="dsh-bots-market-search"
              type="search"
              className="dshBotsHistorySearchInput"
              data-market-search
              value={search}
              placeholder={tr('market.searchPlaceholder')}
              onChange={event => setSearch(event.target.value)}
            />
          </label>
        </div>
        <div className="dshBotsChips" data-market-categories>
          <button
            type="button"
            className={`dshBotsChip${categoryId === 'all' ? ' dshBotsChipActive' : ''}`}
            data-market-category="all"
            onClick={() => setCategoryId('all')}
          >
            {tr('market.allCategories')}
          </button>
          {categories.map(category => {
            const id = categoryIdOf(category)
            if (id === '') return null
            return (
              <button
                key={id}
                type="button"
                className={`dshBotsChip${categoryId === id ? ' dshBotsChipActive' : ''}`}
                data-market-category={id}
                onClick={() => setCategoryId(id)}
              >
                {categoryLabel(category, zh)}
              </button>
            )
          })}
        </div>
        {body}
      </React.Fragment>
    )
  }

  function renderVersions(entryId, state) {
    const current = isObject(state) ? state : { status: 'idle', versions: [], error: null }
    let body
    if (current.status === 'loading' || current.status === 'idle') {
      body = <p className="dshBotsHint">{tr('common.loading')}</p>
    } else if (current.status === 'error') {
      body = (
        <div className="dshBotsRow">
          <p className="dshBotsError" role="alert">{errorMessage(tr, current.error)}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-market-versions-retry={entryId}
            onClick={() => { void loadVersions(entryId) }}
          >
            {tr('common.retry')}
          </button>
        </div>
      )
    } else if (!Array.isArray(current.versions) || current.versions.length === 0) {
      body = <p className="dshBotsHint">{tr('market.versionsEmpty')}</p>
    } else {
      body = (
        <ul className="dshBotsList">
          {current.versions.map((item, index) => {
            const version = firstString(item.version)
            if (version === '') return null
            const busy = busyKey === `delete-version:${entryId}:${version}`
            return (
              <li key={`${version}-${index}`} className="dshBotsListItem" data-market-version={version}>
                <span>{tr('market.version', { version })}</span>
                {item.latest === true ? (
                  <span className="dshBotsBadge" data-market-latest>{tr('market.latest')}</span>
                ) : null}
                <span className="dshBotsSpacer" />
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-market-delete-version={version}
                  disabled={busy}
                  onClick={() => { void handleDeleteVersion(entryId, version) }}
                >
                  {tr('market.deleteVersion')}
                </button>
              </li>
            )
          })}
        </ul>
      )
    }
    return (
      <div className="dshBotsGroup" data-market-versions={entryId}>
        <div className="dshBotsGroupTitle">{tr('market.versions')}</div>
        {body}
      </div>
    )
  }

  function renderManageRow(entry, mode) {
    const id = firstString(entry.id, entry.packageId)
    const title = entryTitle(entry)
    const status = firstString(entry.status, 'active')
    const reason = firstString(entry.statusReason, entry.reason)
    const latest = firstString(entry.latestVersion, entry.version)
    const owner = firstString(entry.owner, entry.publisher)
    const expanded = expandedId === id
    const withdrawing = busyKey === `withdraw:${id}`
    const statusBusy = busyKey === `status:${id}`
    return (
      <div
        key={id}
        className="dshBotsCard"
        data-market-manage-row={id}
        data-market-manage-mode={mode}
      >
        <div className="dshBotsRow">
          <h4 className="dshBotsCardTitle">{title}</h4>
          <span className="dshBotsBadge" data-market-status={status}>{statusLabel(tr, status)}</span>
          <span className="dshBotsBadge dshBotsBadgeSource">{sourceLabel(entry, tr)}</span>
        </div>
        {reason !== '' ? (
          <p className="dshBotsCardMeta" data-market-status-reason>{tr('market.reason', { reason })}</p>
        ) : null}
        <p className="dshBotsCardMeta">
          {[
            owner !== '' ? tr('market.publisher', { owner }) : '',
            latest !== '' ? tr('market.latestVersion', { version: latest }) : ''
          ].filter(Boolean).join(' · ')}
        </p>
        <div className="dshBotsCardActions">
          {mode === 'mine' ? (
            <React.Fragment>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-market-versions-toggle={id}
                onClick={() => { void toggleVersions(entry) }}
              >
                {tr('market.versions')}
              </button>
              {status === 'delisted' ? (
                <span className="dshBotsHint" data-market-delisted-hint>{tr('market.delistedHint')}</span>
              ) : (
                <React.Fragment>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                    data-market-publish-new={id}
                    onClick={() => onOpenPublish?.(null, { entry })}
                  >
                    {tr('market.publishNewVersion')}
                  </button>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnDanger dshBotsBtnSmall"
                    data-market-withdraw={id}
                    disabled={withdrawing}
                    onClick={() => { void handleWithdraw(entry) }}
                  >
                    {tr('market.withdraw')}
                  </button>
                </React.Fragment>
              )}
            </React.Fragment>
          ) : (
            <React.Fragment>
              {status === 'delisted' ? (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                  data-market-restore={id}
                  disabled={statusBusy}
                  onClick={() => { void handleStatus(entry, 'active') }}
                >
                  {tr('market.restore')}
                </button>
              ) : (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnDanger dshBotsBtnSmall"
                  data-market-delist={id}
                  disabled={statusBusy}
                  onClick={() => { void handleStatus(entry, 'delisted') }}
                >
                  {tr('market.delist')}
                </button>
              )}
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-market-versions-toggle={id}
                onClick={() => { void toggleVersions(entry) }}
              >
                {tr('market.versions')}
              </button>
            </React.Fragment>
          )}
        </div>
        {expanded ? renderVersions(id, versionsById[id]) : null}
      </div>
    )
  }

  function renderManage() {
    const scope = manageScope ?? (activeTab === 'admin' ? 'all' : 'mine')
    const mode = scope === 'all' ? 'admin' : 'mine'
    const rows = Array.isArray(manage.entries) ? manage.entries : []
    let body
    if (manage.status === 'loading' || manage.status === 'idle') {
      body = <div className="dshBotsLoading" data-market-manage-loading>{tr('common.loading')}</div>
    } else if (manage.status === 'error') {
      body = (
        <div className="dshBotsEmpty" data-market-manage-error>
          <p className="dshBotsError" role="alert">
            {manage.error !== null && manage.error !== undefined
              ? errorMessage(tr, manage.error)
              : tr('market.manageFailed')}
          </p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-market-manage-retry
            onClick={() => { void loadManage(scope) }}
          >
            {tr('common.retry')}
          </button>
        </div>
      )
    } else if (rows.length === 0) {
      body = (
        <div className="dshBotsEmpty" data-market-manage-empty>
          <p>{mode === 'admin' ? tr('market.adminEmpty') : tr('market.mineEmpty')}</p>
          {mode === 'mine' ? (
            <React.Fragment>
              <p className="dshBotsHint" data-market-create-hint>{tr('market.createHint')}</p>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                data-market-publish-empty
                onClick={() => onOpenPublish?.()}
              >
                {tr('market.publishBot')}
              </button>
            </React.Fragment>
          ) : null}
        </div>
      )
    } else {
      body = (
        <div className="dshBotsList" data-market-manage-list>
          {rows.map(entry => renderManageRow(entry, mode))}
        </div>
      )
    }
    return (
      <React.Fragment>
        {actionError !== null && actionError !== undefined ? (
          <p className="dshBotsError" role="alert" data-market-error>
            {errorMessage(tr, actionError)}
          </p>
        ) : null}
        {body}
      </React.Fragment>
    )
  }

  function renderDetail() {
    const entry = detailEntry
    if (!isObject(entry)) return null
    const title = entryTitle(entry)
    const description = entryDescription(entry, localeTag)
    const owner = firstString(entry.owner, entry.publisher)
    const version = firstString(entry.version)
    const updated = formatTime(entry.updatedAt ?? entry.createdAt, localeTag)
    const category = firstString(entry.category)
    const categoryText = category !== '' ? categoryTextOf(category, categories, zh) : ''
    const license = firstString(entry.license)
    const minDesktop = firstString(entry.minDesktopVersion)
    const updatable = hasUpdateFor(entry, bindings)
    const created = hasCreatedFor(entry, bindings)
    const published = entry.mine === true
    const currentKey = entryKeyOf(entry)
    const manifestMatches = detailManifest.key === currentKey
    const manifest = manifestMatches && detailManifest.status === 'ready' && isObject(detailManifest.manifest)
      ? detailManifest.manifest
      : null
    const manifestLoading = !manifest && (!manifestMatches || detailManifest.status === 'idle' || detailManifest.status === 'loading')
    const lists = detailListsOf(entry, manifest)
    const skillsCount = lists.skills.length > 0 ? lists.skills.length : summaryCount(entry, 'skills')
    const connectorsCount = lists.connectors.length > 0 ? lists.connectors.length : summaryCount(entry, 'connectors')
    const tasksCount = lists.tasks.length > 0 ? lists.tasks.length : summaryCount(entry, 'tasks')
    const workdirCount = lists.workdirInit.length > 0 ? lists.workdirInit.length : summaryCount(entry, 'workdirInit')
    const placeholder = manifestLoading ? tr('common.loading') : tr('create.detailAfterCreate')
    const infoRows = [
      owner !== '' ? tr('market.publisher', { owner }) : '',
      updated !== '' ? tr('market.updatedAt', { time: updated }) : '',
      categoryText !== '' ? tr('market.category', { category: categoryText }) : '',
      license !== '' ? tr('market.license', { license }) : '',
      minDesktop !== '' ? tr('market.minDesktopVersion', { version: minDesktop }) : ''
    ].filter(Boolean)

    let skillsBody
    if (lists.skills.length > 0) {
      skillsBody = (
        <ul className="dshBotsList">
          {lists.skills.map((skill, index) => {
            const name = firstString(skill.name, skill.title) || `#${index + 1}`
            const skillDescription = firstString(skill.description)
            return (
              <li key={`${name}-${index}`} className="dshBotsListItem" data-market-skill={name}>
                <span>{name}</span>
                {skillDescription !== '' ? <span className="dshBotsCardMeta">{skillDescription}</span> : null}
              </li>
            )
          })}
        </ul>
      )
    } else if (skillsCount === 0) {
      skillsBody = <p className="dshBotsHint">{tr('create.skillsEmpty')}</p>
    } else {
      skillsBody = <p className="dshBotsHint" data-market-detail-placeholder="skills">{placeholder}</p>
    }

    let connectorsBody
    if (lists.connectors.length > 0) {
      connectorsBody = (
        <ul className="dshBotsList">
          {lists.connectors.map((connector, index) => {
            const connectorName = firstString(connector.name, connector.id) || `#${index + 1}`
            const secrets = firstArray(connector.requiredSecrets)
            const secretNames = secrets
              .map(secret => firstString(secret.name, secret.label))
              .filter(name => name !== '')
            return (
              <li
                key={`${connectorName}-${index}`}
                className="dshBotsListItem"
                data-market-connector={firstString(connector.id, connectorName)}
              >
                <span>{connectorName}</span>
                {secretNames.length > 0 ? (
                  <span className="dshBotsCardMeta" data-market-secrets>
                    {tr('create.secretsLabel', { names: secretNames.join(', ') })}
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      )
    } else if (connectorsCount === 0) {
      connectorsBody = <p className="dshBotsHint">{tr('create.connectorsEmpty')}</p>
    } else {
      connectorsBody = <p className="dshBotsHint" data-market-detail-placeholder="connectors">{placeholder}</p>
    }

    let tasksBody
    if (lists.tasks.length > 0) {
      tasksBody = (
        <ul className="dshBotsList">
          {lists.tasks.map((task, index) => {
            const taskTitle = firstString(task.title, task.name, task.key) || `#${index + 1}`
            return (
              <li
                key={`${firstString(task.key) || taskTitle}-${index}`}
                className="dshBotsListItem"
                data-market-task={firstString(task.key) || taskTitle}
              >
                <span>{taskTitle}</span>
                <span className="dshBotsBadge" data-market-task-off>{tr('create.tasksDefaultOff')}</span>
              </li>
            )
          })}
        </ul>
      )
    } else if (tasksCount === 0) {
      tasksBody = <p className="dshBotsHint">{tr('create.tasksEmpty')}</p>
    } else {
      tasksBody = <p className="dshBotsHint" data-market-detail-placeholder="tasks">{placeholder}</p>
    }

    let workdirBody
    if (lists.workdirInit.length > 0) {
      workdirBody = (
        <ul className="dshBotsList">
          {lists.workdirInit.map((item, index) => {
            const filePath = firstString(item.path, item.name) || `#${index + 1}`
            return (
              <li key={`${filePath}-${index}`} className="dshBotsListItem" data-market-workdir-file={filePath}>
                <span>{filePath}</span>
              </li>
            )
          })}
        </ul>
      )
    } else if (workdirCount === 0) {
      workdirBody = <p className="dshBotsHint">{tr('market.workdirEmpty')}</p>
    } else {
      workdirBody = <p className="dshBotsHint" data-market-detail-placeholder="workdir">{placeholder}</p>
    }

    return (
      <div
        className="dshBotsModalBackdrop"
        role="presentation"
        data-market-detail-backdrop
        onClick={event => {
          if (event.target === event.currentTarget) setDetailEntry(null)
        }}
      >
        <div
          ref={detailDialogRef}
          tabIndex={-1}
          className="dshBotsModal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="dsh-bots-market-detail-title"
          data-market-detail
          data-bot-dialog="market-detail"
        >
          <div className="dshBotsModalHead">
            <h3 id="dsh-bots-market-detail-title" className="dshBotsModalTitle" data-market-detail-title>
              {title}
            </h3>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-market-detail-close
              onClick={() => setDetailEntry(null)}
            >
              {tr('common.close')}
            </button>
          </div>
          <div className="dshBotsModalBody">
            <div className="dshBotsRow">
              <span className="dshBotsBadge dshBotsBadgeSource" data-market-detail-source>
                {sourceLabel(entry, tr)}
              </span>
              {version !== '' ? (
                <span className="dshBotsBadge">{tr('market.version', { version })}</span>
              ) : null}
              {created ? (
                <span className="dshBotsBadge" data-market-detail-created>
                  {tr('market.created')}
                </span>
              ) : null}
              {published ? (
                <span className="dshBotsBadge" data-market-detail-published>
                  {tr('market.published')}
                </span>
              ) : null}
              {updatable ? (
                <span className="dshBotsBadge dshBotsBadgeMain" data-market-detail-updatable>
                  {tr('market.updatable')}
                </span>
              ) : null}
            </div>
            {description !== '' ? (
              <p className="dshBotsCardDesc">{description}</p>
            ) : (
              <p className="dshBotsHint">{tr('market.descriptionEmpty')}</p>
            )}
            <div className="dshBotsGroup" data-market-detail-summary>
              <div className="dshBotsGroupTitle">{tr('market.summary')}</div>
              <ul className="dshBotsList">
                <li className="dshBotsListItem" data-market-summary-skill>{tr('market.skills', { count: skillsCount })}</li>
                <li className="dshBotsListItem" data-market-summary-connector>{tr('market.connectors', { count: connectorsCount })}</li>
                <li className="dshBotsListItem" data-market-summary-task>{tr('market.tasks', { count: tasksCount })}</li>
                <li className="dshBotsListItem" data-market-summary-workdir>{tr('market.workdirInit', { count: workdirCount })}</li>
              </ul>
            </div>
            {infoRows.length > 0 ? (
              <div className="dshBotsGroup" data-market-detail-info>
                <div className="dshBotsGroupTitle">{tr('market.info')}</div>
                <ul className="dshBotsList">
                  {infoRows.map((text, index) => (
                    <li key={`${text}-${index}`} className="dshBotsListItem">{text}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="dshBotsGroup" data-market-detail-skills>
              <div className="dshBotsGroupTitle">
                {tr('create.skills')}{' · '}{tr('market.skills', { count: skillsCount })}
              </div>
              {skillsBody}
            </div>
            <div className="dshBotsGroup" data-market-detail-connectors>
              <div className="dshBotsGroupTitle">
                {tr('create.connectors')}{' · '}{tr('market.connectors', { count: connectorsCount })}
              </div>
              {connectorsBody}
            </div>
            <div className="dshBotsGroup" data-market-detail-tasks>
              <div className="dshBotsGroupTitle">
                {tr('create.tasks')}{' · '}{tr('market.tasks', { count: tasksCount })}
              </div>
              {tasksBody}
            </div>
            <div className="dshBotsGroup" data-market-detail-workdir>
              <div className="dshBotsGroupTitle">
                {tr('market.workdirFiles')}{' · '}{tr('market.workdirInit', { count: workdirCount })}
              </div>
              {workdirBody}
            </div>
          </div>
          <div className="dshBotsModalFooter">
            <button
              type="button"
              className="dshBotsBtn"
              data-market-detail-cancel
              onClick={() => setDetailEntry(null)}
            >
              {tr('common.close')}
            </button>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-market-detail-create
              onClick={() => {
                const entryToCreate = detailEntry
                setDetailEntry(null)
                onOpenCreate?.('market', entryToCreate)
              }}
            >
              {tr('market.create')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="dshBotsPage" data-dsh-bots="market">
      <header className="dshBotsHeader">
        <div>
          <h2 className="dshBotsTitle">{tr('market.title')}</h2>
          <p className="dshBotsSubtitle">{tr('market.subtitle')}</p>
        </div>
        <div className="dshBotsRow">
          {typeof onBackHome === 'function' ? (
            <button type="button" className="dshBotsBtn" data-market-back onClick={() => onBackHome()}>
              {tr('market.backHome')}
            </button>
          ) : null}
          <button
            type="button"
            className="dshBotsBtn"
            data-market-refresh
            onClick={handleHeaderRefresh}
          >
            {tr('common.refresh')}
          </button>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary"
            data-market-publish
            onClick={() => onOpenPublish?.()}
          >
            {tr('market.publishBot')}
          </button>
        </div>
      </header>
      {typeof notice === 'string' && notice !== '' ? (
        <div className="dshBotsRow" data-market-notice-row>
          <p className="dshBotsHint" role="status" data-market-notice>{notice}</p>
          {typeof onDismissNotice === 'function' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-market-notice-close
              onClick={() => onDismissNotice()}
            >
              {tr('common.close')}
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="dshBotsChips" role="tablist" aria-label={tr('market.title')} data-market-tabs>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`dshBotsChip${activeTab === id ? ' dshBotsChipActive' : ''}`}
            data-market-tab={id}
            onClick={() => selectTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {catalogTab ? renderCatalog() : renderManage()}
      {detailEntry !== null ? renderDetail() : null}
    </div>
  )
}
