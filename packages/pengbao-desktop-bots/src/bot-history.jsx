import React from 'react'
import {
  buildBotSessionMap,
  groupSessionsByBot,
  searchResultGroups
} from './bot-model.js'
import { errorMessage, resolveMessage } from './locales.js'

const EMPTY_SESSION_LIST = Object.freeze({ ids: [], byId: {} })
const EMPTY_BY_ID = Object.freeze({})
const MAX_NAME_LENGTH = 40
const MAX_ROLE_LENGTH = 24
const SEARCH_DEBOUNCE_MS = 250

function noop() {}

function hostLocaleName(locale) {
  if (typeof locale === 'string' && locale !== '') return locale
  try {
    if (locale && typeof locale.getSnapshot === 'function') {
      const snapshot = locale.getSnapshot()
      if (typeof snapshot === 'string' && snapshot !== '') return snapshot
      if (snapshot && typeof snapshot.active === 'string' && snapshot.active !== '') return snapshot.active
    }
  } catch {
    // Fall through to the navigator language.
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language !== '') {
    return navigator.language
  }
  return 'en'
}

function createTranslator(t, locale) {
  const active = hostLocaleName(locale)
  return (key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active, key, params)
  }
}

function readStoreSnapshot(store) {
  if (!store || typeof store.getSnapshot !== 'function') return null
  try {
    const snapshot = store.getSnapshot()
    return snapshot && typeof snapshot === 'object' ? snapshot : null
  } catch {
    return null
  }
}

function useStoreSnapshot(store) {
  const subscribe = React.useCallback(listener => {
    if (store && typeof store.subscribe === 'function') {
      const unsubscribe = store.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : noop
    }
    return noop
  }, [store])
  const getSnapshot = React.useCallback(() => readStoreSnapshot(store), [store])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function readSessionList(list) {
  if (!list || typeof list.getSnapshot !== 'function') return EMPTY_SESSION_LIST
  try {
    const snapshot = list.getSnapshot()
    if (snapshot && typeof snapshot === 'object') return snapshot
  } catch {
    // Treat an unreadable session list as empty.
  }
  return EMPTY_SESSION_LIST
}

function useSessionList(sessions) {
  const list = sessions && sessions.list
  const [snapshot, setSnapshot] = React.useState(() => readSessionList(list))
  React.useEffect(() => {
    setSnapshot(readSessionList(list))
    if (!list || typeof list.subscribe !== 'function') return undefined
    let active = true
    const update = () => {
      if (!active) return
      try {
        setSnapshot(readSessionList(list))
      } catch {
        // Ignore transient snapshot read failures.
      }
    }
    let unsubscribe
    try {
      unsubscribe = list.subscribe(update)
    } catch {
      unsubscribe = undefined
    }
    return () => {
      active = false
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [list])
  return snapshot
}

function sessionItemsFromSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return []
  if (Array.isArray(snapshot)) return snapshot.filter(item => item && typeof item === 'object')
  if (Array.isArray(snapshot.items)) return snapshot.items.filter(item => item && typeof item === 'object')
  const byId = snapshot.byId
  if (!byId || typeof byId !== 'object') return []
  const ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(byId)
  const items = []
  const seen = new Set()
  for (const rawId of ids) {
    if (typeof rawId !== 'string' || rawId === '' || seen.has(rawId)) continue
    const item = byId[rawId]
    if (!item || typeof item !== 'object') continue
    seen.add(rawId)
    items.push({ ...item, id: typeof item.id === 'string' && item.id !== '' ? item.id : rawId })
  }
  return items
}

function sessionTitle(item, fallbackId = '') {
  for (const key of ['title', 'displayTitle', 'name']) {
    if (typeof item?.[key] === 'string' && item[key].trim() !== '') return item[key].trim()
  }
  return typeof fallbackId === 'string' && fallbackId !== '' ? fallbackId : ''
}

function mainBotIdOf(state, bots) {
  if (state && typeof state.mainBotId === 'string' && state.mainBotId !== '') return state.mainBotId
  if (Array.isArray(state?.mainBotIds)) {
    const first = state.mainBotIds.find(id => typeof id === 'string' && id !== '')
    if (first !== undefined) return first
  }
  const main = bots.find(bot =>
    bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== ''
    && (bot.isMain === true || bot.main === true || bot.role === '主理 Bot'))
  return main ? main.id : null
}

function orderBots(bots, mainBotId) {
  const list = Array.isArray(bots) ? bots : []
  if (mainBotId === null || mainBotId === undefined) return list
  const index = list.findIndex(bot => bot.id === mainBotId)
  if (index <= 0) return list
  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)]
}

function isMainBot(bot, mainBotId) {
  if (!bot || typeof bot !== 'object') return false
  if (mainBotId !== null && mainBotId !== undefined && bot.id === mainBotId) return true
  return bot.isMain === true || bot.main === true || bot.role === '主理 Bot'
}

function resolveNowMs(now) {
  if (typeof now === 'function') {
    try {
      const value = now()
      if (typeof value === 'number' && Number.isFinite(value)) return value
    } catch {
      // Fall through to Date.now().
    }
  }
  if (now instanceof Date && Number.isFinite(now.getTime())) return now.getTime()
  if (typeof now === 'number' && Number.isFinite(now)) return now
  return Date.now()
}

function formatRelative(timestamp, nowMs, locale) {
  const value = Number(timestamp)
  if (!Number.isFinite(value)) return ''
  const diffSeconds = Math.round((value - nowMs) / 1000)
  const abs = Math.abs(diffSeconds)
  try {
    const formatter = new Intl.RelativeTimeFormat(locale || undefined, { numeric: 'auto' })
    if (abs < 45) return formatter.format(0, 'second')
    if (abs < 3600) return formatter.format(Math.round(diffSeconds / 60), 'minute')
    if (abs < 86400) return formatter.format(Math.round(diffSeconds / 3600), 'hour')
    if (abs < 86400 * 30) return formatter.format(Math.round(diffSeconds / 86400), 'day')
    if (abs < 86400 * 365) return formatter.format(Math.round(diffSeconds / (86400 * 30)), 'month')
    return formatter.format(Math.round(diffSeconds / (86400 * 365)), 'year')
  } catch {
    return new Date(value).toISOString()
  }
}

function bucketLabel(tr, bucket) {
  if (bucket === 'today') return tr('sidebar.today')
  if (bucket === 'yesterday') return tr('sidebar.yesterday')
  if (bucket === 'week') return tr('sidebar.week')
  if (bucket === 'earlier') return tr('sidebar.earlier')
  return ''
}

function defaultNameFromTitle(displayTitle) {
  const text = typeof displayTitle === 'string' ? displayTitle.trim() : ''
  return Array.from(text).slice(0, MAX_NAME_LENGTH).join('')
}

function charLength(value) {
  return Array.from(value).length
}

async function refreshStore(store) {
  if (!store) return
  const tasks = []
  if (typeof store.refreshBots === 'function') {
    try {
      tasks.push(Promise.resolve(store.refreshBots()))
    } catch (error) {
      tasks.push(Promise.reject(error))
    }
  }
  if (typeof store.refreshDesktop === 'function') {
    try {
      tasks.push(Promise.resolve(store.refreshDesktop()))
    } catch (error) {
      tasks.push(Promise.reject(error))
    }
  }
  if (tasks.length > 0) await Promise.allSettled(tasks)
}

/**
 * Conversation history with content search, Bot grouping for search hits and
 * row actions to open, create a Bot from, or merge into an existing Bot.
 */
export function HistorySection({
  store,
  sessions,
  runtime,
  api,
  ui,
  t,
  locale,
  now,
  onCreateFromSession,
  onLinkSession,
  onOpenSession
}) {
  void runtime
  void api
  const tr = React.useMemo(() => createTranslator(t, locale), [t, locale])
  const localeName = hostLocaleName(locale)
  const snapshot = useStoreSnapshot(store)
  const listSnapshot = useSessionList(sessions)
  const [query, setQuery] = React.useState('')
  const trimmedQuery = query.trim()
  const [search, setSearch] = React.useState({ status: 'idle', items: [], hasMore: false, query: '' })

  React.useEffect(() => {
    if (trimmedQuery === '') {
      setSearch(prev => (prev.status === 'idle' && prev.items.length === 0 ? prev : { status: 'idle', items: [], hasMore: false, query: '' }))
      return undefined
    }
    const controller = typeof AbortController === 'function'
      ? new AbortController()
      : { signal: undefined, abort() {} }
    setSearch({ status: 'loading', items: [], hasMore: false, query: trimmedQuery })
    let disposed = false
    const timer = setTimeout(() => {
      if (disposed) return
      let request
      try {
        if (typeof sessions?.search !== 'function') throw new Error('search unavailable')
        request = sessions.search(trimmedQuery, controller.signal)
      } catch (error) {
        request = Promise.reject(error)
      }
      Promise.resolve(request).then(result => {
        if (disposed || controller.signal?.aborted === true) return
        if (result !== null && typeof result === 'object' && result.ok === false) {
          setSearch({ status: 'error', items: [], hasMore: false, query: trimmedQuery })
          return
        }
        const value = result !== null && typeof result === 'object' && result.ok === true ? result.value : result
        const items = Array.isArray(value?.items)
          ? value.items.filter(item => item !== null && typeof item === 'object')
          : []
        setSearch({ status: 'ready', items, hasMore: value?.hasMore === true, query: trimmedQuery })
      }, () => {
        if (disposed || controller.signal?.aborted === true) return
        setSearch({ status: 'error', items: [], hasMore: false, query: trimmedQuery })
      })
    }, SEARCH_DEBOUNCE_MS)
    return () => {
      disposed = true
      clearTimeout(timer)
      controller.abort()
    }
  }, [trimmedQuery, sessions])

  const derived = React.useMemo(() => {
    const state = snapshot?.bots?.value ?? null
    const rawBots = Array.isArray(state?.bots)
      ? state.bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
      : []
    const mainBotId = mainBotIdOf(state, rawBots)
    let botSessionMap
    if (store && typeof store.botSessionMap === 'function') {
      try {
        botSessionMap = store.botSessionMap()
      } catch {
        botSessionMap = undefined
      }
    }
    if (!botSessionMap) {
      const mappings = snapshot?.desktop?.sessions && typeof snapshot.desktop.sessions === 'object'
        ? snapshot.desktop.sessions
        : {}
      botSessionMap = buildBotSessionMap({ bots: rawBots, mappings })
    }
    return { bots: rawBots, orderedBots: orderBots(rawBots, mainBotId), mainBotId, botSessionMap }
  }, [snapshot, store])

  const items = React.useMemo(() => sessionItemsFromSnapshot(listSnapshot), [listSnapshot])
  const historyBuckets = React.useMemo(() => {
    const grouped = groupSessionsByBot({
      items,
      botSessionMap: derived.botSessionMap,
      bots: derived.bots,
      mainBotId: derived.mainBotId,
      ...(now === undefined ? {} : { now })
    })
    return Array.isArray(grouped?.history) ? grouped.history : []
  }, [items, derived, now])

  const sessionsById = listSnapshot && typeof listSnapshot === 'object' && listSnapshot.byId && typeof listSnapshot.byId === 'object'
    ? listSnapshot.byId
    : EMPTY_BY_ID

  const searchItems = React.useMemo(() => (Array.isArray(search.items) ? search.items : []).map((entry, index) => {
    const sessionId = typeof entry.sessionId === 'string' && entry.sessionId !== ''
      ? entry.sessionId
      : typeof entry.id === 'string' && entry.id !== ''
        ? entry.id
        : `result-${index}`
    return {
      id: sessionId,
      sessionId,
      snippet: typeof entry.snippet === 'string' ? entry.snippet : '',
      title: sessionTitle(sessionsById[sessionId], '')
    }
  }), [search.items, sessionsById])

  const searchGrouped = React.useMemo(() => searchResultGroups({
    items: searchItems,
    sessionsById,
    botSessionMap: derived.botSessionMap,
    bots: derived.bots,
    mainBotId: derived.mainBotId
  }), [searchItems, sessionsById, derived])

  const nowMs = resolveNowMs(now)
  const searching = trimmedQuery !== ''
  const effectiveStatus = searching && search.query !== trimmedQuery ? 'loading' : search.status

  const handleOpen = sessionId => {
    if (typeof sessionId !== 'string' || sessionId === '') return
    if (typeof onOpenSession === 'function') {
      try {
        void Promise.resolve(onOpenSession(sessionId)).catch(noop)
      } catch {
        // Keep the row interactive.
      }
      return
    }
    if (!ui || typeof ui.openSession !== 'function') return
    const open = () => {
      try {
        ui.openSession(sessionId, 'explicit-session')
      } catch {
        // Keep the row interactive.
      }
    }
    if (sessions && typeof sessions.refresh === 'function') {
      Promise.resolve()
        .then(() => sessions.refresh())
        .then(open, open)
    } else {
      open()
    }
  }

  const renderRow = (item, mode, { unassigned }) => {
    const id = typeof item.id === 'string' && item.id !== ''
      ? item.id
      : typeof item.sessionId === 'string' && item.sessionId !== ''
        ? item.sessionId
        : ''
    if (id === '') return null
    const isSearch = mode === 'search'
    const title = sessionTitle(item, '') || (isSearch ? tr('history.untitled') : id)
    const updatedAt = Number(item.updatedAt)
    const hasTime = Number.isFinite(updatedAt) && !Number.isNaN(new Date(updatedAt).getTime())
    const relative = hasTime ? formatRelative(updatedAt, nowMs, localeName) : ''
    const snippet = isSearch && typeof item.snippet === 'string' ? item.snippet : ''
    return (
      <li
        key={id}
        className="dshBotsHistoryRow"
        {...(isSearch ? { 'data-bot-search-row': '' } : { 'data-bot-history-row': '' })}
        data-session-id={id}
      >
        <div className="dshBotsHistoryMain">
          <span className="dshBotsHistoryTitle" title={title}>{title}</span>
          {!isSearch && hasTime ? (
            <time className="dshBotsHistoryTime" dateTime={new Date(updatedAt).toISOString()}>{relative}</time>
          ) : null}
        </div>
        {snippet !== '' ? <p className="dshBotsHistorySnippet">{snippet}</p> : null}
        <div className="dshBotsHistoryActions">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-bot-history-action="open"
            onClick={() => handleOpen(id)}
          >
            {tr('history.open')}
          </button>
          {unassigned ? (
            <React.Fragment>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-bot-history-action="create"
                onClick={() => { if (typeof onCreateFromSession === 'function') onCreateFromSession(id, title) }}
              >
                {tr('history.createFromSession')}
              </button>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-bot-history-action="link"
                onClick={() => { if (typeof onLinkSession === 'function') onLinkSession(id, title) }}
              >
                {tr('history.linkToBot')}
              </button>
            </React.Fragment>
          ) : null}
        </div>
      </li>
    )
  }

  let body
  if (searching) {
    if (effectiveStatus === 'loading') {
      body = (
        <div className="dshBotsHistorySearch" data-bot-history-results>
          <div className="dshBotsHistoryLoading" data-bot-history-loading>{tr('common.loading')}</div>
        </div>
      )
    } else if (effectiveStatus === 'error') {
      body = (
        <div className="dshBotsHistorySearch" data-bot-history-results>
          <p className="dshBotsError" role="alert" data-bot-history-error>{tr('history.searchError')}</p>
        </div>
      )
    } else {
      const botGroups = Array.isArray(searchGrouped.botGroups) ? searchGrouped.botGroups : []
      const historyGroups = Array.isArray(searchGrouped.history) ? searchGrouped.history : []
      const empty = botGroups.length === 0 && historyGroups.length === 0
      body = (
        <div className="dshBotsHistorySearch" data-bot-history-results>
          {empty ? (
            <div className="dshBotsHistoryEmpty" data-bot-history-search-empty>{tr('history.searchEmpty')}</div>
          ) : (
            <React.Fragment>
              {botGroups.map(group => {
                const bot = group?.bot ?? {}
                const botId = typeof bot.id === 'string' ? bot.id : ''
                const botName = typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name.trim() : botId
                const groupItems = Array.isArray(group?.items) ? group.items : []
                return (
                  <div className="dshBotsHistorySearchGroup" data-search-bot-group={botId} key={`bot-${botId}`}>
                    <div className="dshBotsHistorySearchBot">{botName}</div>
                    <ul className="dshBotsHistoryList">
                      {groupItems.map(item => renderRow(item, 'search', { unassigned: false }))}
                    </ul>
                  </div>
                )
              })}
              {historyGroups.map((group, index) => {
                const groupItems = Array.isArray(group?.items) ? group.items : []
                return (
                  <div className="dshBotsHistorySearchGroup" data-search-history-group key={`history-${index}`}>
                    <div className="dshBotsHistorySearchBot">{tr('sidebar.history')}</div>
                    <ul className="dshBotsHistoryList">
                      {groupItems.map(item => renderRow(item, 'search', { unassigned: true }))}
                    </ul>
                  </div>
                )
              })}
            </React.Fragment>
          )}
          {search.hasMore ? (
            <p className="dshBotsHint" data-bot-history-more>{tr('history.searchMore', { count: searchItems.length })}</p>
          ) : null}
        </div>
      )
    }
  } else if (historyBuckets.length === 0) {
    body = (
      <div className="dshBotsHistoryBuckets" data-bot-history-list>
        <div className="dshBotsHistoryEmpty" data-bot-history-empty>{tr('history.empty')}</div>
      </div>
    )
  } else {
    body = (
      <div className="dshBotsHistoryBuckets" data-bot-history-list>
        {historyBuckets.map((group, index) => {
          const bucket = typeof group?.bucket === 'string' ? group.bucket : undefined
          const label = bucketLabel(tr, bucket)
          const groupItems = Array.isArray(group?.items) ? group.items : []
          return (
            <div className="dshBotsHistoryBucket" data-history-bucket={bucket} key={bucket ?? `history-${index}`}>
              {label !== '' ? <div className="dshBotsHistoryBucketTitle">{label}</div> : null}
              <ul className="dshBotsHistoryList">
                {groupItems.map(item => renderRow(item, 'history', { unassigned: true }))}
              </ul>
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="dshBotsHistory" data-dsh-bots="history">
      <div className="dshBotsHistorySearchRow">
        <input
          type="search"
          className="dshBotsHistorySearchInput"
          data-bot-history-search
          aria-label={tr('history.search')}
          placeholder={tr('history.searchPlaceholder')}
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
      </div>
      {body}
    </div>
  )
}

/**
 * 「用这条对话创建 Bot」 dialog: create a Bot, link the session as its current
 * conversation, then record the sidecar mapping.
 */
export function CreateBotFromSessionDialog({
  open = false,
  sessionId,
  displayTitle,
  bots,
  store,
  runtime,
  api,
  ui,
  t,
  locale,
  onClose,
  onDone
}) {
  void bots
  void ui
  const tr = React.useMemo(() => createTranslator(t, locale), [t, locale])
  const [name, setName] = React.useState(() => defaultNameFromTitle(displayTitle))
  const [role, setRole] = React.useState('')
  const [instructions, setInstructions] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  // Partial-progress checkpoints so retries resume from the failed step
  // instead of creating a duplicate Bot.
  const [created, setCreated] = React.useState(null)
  const [linkResult, setLinkResult] = React.useState(null)
  const [assignedPrimary, setAssignedPrimary] = React.useState(false)
  const [assignedOriginal, setAssignedOriginal] = React.useState(false)

  const resetProgress = React.useCallback(() => {
    setCreated(null)
    setLinkResult(null)
    setAssignedPrimary(false)
    setAssignedOriginal(false)
  }, [])

  React.useEffect(() => {
    if (!open) return
    setName(defaultNameFromTitle(displayTitle))
    setRole('')
    setInstructions('')
    setBusy(false)
    setError('')
    resetProgress()
  }, [open, sessionId, displayTitle, resetProgress])

  if (!open) return null

  const trimmedName = name.trim()
  const trimmedRole = role.trim()
  const trimmedInstructions = instructions.trim()
  const valid = charLength(trimmedName) >= 1
    && charLength(trimmedName) <= MAX_NAME_LENGTH
    && charLength(trimmedRole) <= MAX_ROLE_LENGTH
    && typeof sessionId === 'string' && sessionId !== ''

  function handleClose() {
    if (busy) return
    resetProgress()
    onClose?.()
  }

  async function handleSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault()
    if (busy || !valid) return
    setBusy(true)
    setError('')
    let bot = created
    let linked = linkResult
    let primaryDone = assignedPrimary
    let originalDone = assignedOriginal
    try {
      if (!bot) {
        const result = await runtime.createBot({
          name: trimmedName,
          role: trimmedRole,
          instructions: trimmedInstructions,
          workDir: `~/鹏宝 Bot/${trimmedName}`
        })
        bot = { id: result.id, sessionId: result.sessionId }
        setCreated(bot)
      }
      if (!linked) {
        const result = (await runtime.linkSession({ botId: bot.id, sessionId, makeCurrent: true })) ?? {}
        linked = { sessionId: result.sessionId }
        setLinkResult(linked)
      }
      const linkedSessionId = linked.sessionId
      const primarySessionId = linkedSessionId ?? bot.sessionId
      if (!primaryDone) {
        await api.assignSession({ sessionId: primarySessionId, botId: bot.id, source: 'history-create' })
        primaryDone = true
        setAssignedPrimary(true)
      }
      if (linkedSessionId !== sessionId && !originalDone) {
        await api.assignSession({ sessionId, botId: bot.id, source: 'history-create' })
        originalDone = true
        setAssignedOriginal(true)
      }
      await refreshStore(store)
      resetProgress()
      setBusy(false)
      if (typeof onDone === 'function') onDone(linkedSessionId)
    } catch (failure) {
      setBusy(false)
      setError(errorMessage(tr, failure))
    }
  }

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="history-dialog" role="presentation">
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-create-from-session-title"
        data-bot-dialog="create-from-session"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-create-from-session-title" className="dshBotsModalTitle">{tr('history.createTitle')}</h3>
          <button type="button" className="dshBotsBtn dshBotsBtnSmall" disabled={busy} onClick={handleClose}>
            {tr('history.cancel')}
          </button>
        </div>
        <form className="dshBotsModalForm" onSubmit={handleSubmit}>
          <div className="dshBotsModalBody">
            {typeof displayTitle === 'string' && displayTitle.trim() !== '' ? (
              <p className="dshBotsHint" data-bot-dialog-session-title>{displayTitle.trim()}</p>
            ) : null}
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-create-name">{tr('history.name')}</label>
              <input
                id="dsh-bots-create-name"
                data-bot-field="name"
                type="text"
                value={name}
                maxLength={MAX_NAME_LENGTH}
                required
                autoFocus
                onChange={event => setName(event.target.value)}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-create-role">{tr('history.role')}</label>
              <input
                id="dsh-bots-create-role"
                data-bot-field="role"
                type="text"
                value={role}
                maxLength={MAX_ROLE_LENGTH}
                onChange={event => setRole(event.target.value)}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-create-instructions">{tr('history.instructions')}</label>
              <textarea
                id="dsh-bots-create-instructions"
                data-bot-field="instructions"
                value={instructions}
                onChange={event => setInstructions(event.target.value)}
              />
            </div>
            {error !== '' ? (
              <p className="dshBotsError" role="alert" data-bot-dialog-error>{error}</p>
            ) : null}
          </div>
          <div className="dshBotsModalFooter">
            <button type="button" className="dshBotsBtn" disabled={busy} onClick={handleClose}>
              {tr('history.cancel')}
            </button>
            <button
              type="submit"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-bot-dialog-submit
              disabled={busy || !valid}
            >
              {busy ? tr('history.busy') : tr('history.submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * 「并入某个 Bot」 dialog: pick an existing Bot, link the session into it and
 * record the sidecar mapping.
 */
export function LinkSessionDialog({
  open = false,
  sessionId,
  displayTitle,
  bots,
  store,
  runtime,
  api,
  t,
  locale,
  onClose,
  onDone
}) {
  const tr = React.useMemo(() => createTranslator(t, locale), [t, locale])
  const storeSnapshot = useStoreSnapshot(store)
  const list = Array.isArray(bots)
    ? bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
    : []
  const mainBotId = mainBotIdOf(storeSnapshot?.bots?.value ?? null, list)
  const ordered = orderBots(list, mainBotId)
  const botIdsKey = ordered.map(bot => bot.id).join('|')
  const [selectedId, setSelectedId] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [linked, setLinked] = React.useState('')
  const [linkedBotId, setLinkedBotId] = React.useState(null)

  React.useEffect(() => {
    if (!open) return
    setBusy(false)
    setError('')
    setLinked('')
    setLinkedBotId(null)
    setSelectedId(prev => {
      if (typeof prev === 'string' && prev !== '' && ordered.some(bot => bot.id === prev)) return prev
      return ordered.length > 0 ? ordered[0].id : ''
    })
    // `botIdsKey` captures the ordered Bot identity set for selection resets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId, botIdsKey])

  if (!open) return null

  const valid = typeof sessionId === 'string' && sessionId !== '' && ordered.length > 0 && selectedId !== ''
  const confirmed = linkedBotId !== null

  function handleClose() {
    if (busy) return
    setLinked('')
    setLinkedBotId(null)
    onClose?.()
  }

  function handleConfirm() {
    if (busy || linkedBotId === null) return
    if (typeof onDone === 'function') onDone(linkedBotId)
  }

  async function handleSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault()
    if (busy || !valid || confirmed) return
    setBusy(true)
    setError('')
    setLinked('')
    setLinkedBotId(null)
    try {
      const bot = ordered.find(candidate => candidate.id === selectedId)
      await runtime.linkSession({ botId: selectedId, sessionId, makeCurrent: false })
      await api.assignSession({ sessionId, botId: selectedId, source: 'bot-link' })
      await refreshStore(store)
      setBusy(false)
      const name = bot && typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name.trim() : selectedId
      setLinked(tr('history.linked', { name }))
      setLinkedBotId(selectedId)
    } catch (failure) {
      setBusy(false)
      setError(errorMessage(tr, failure))
    }
  }

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="history-dialog" role="presentation">
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-link-session-title"
        data-bot-dialog="link-session"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-link-session-title" className="dshBotsModalTitle">{tr('history.linkTitle')}</h3>
          <button type="button" className="dshBotsBtn dshBotsBtnSmall" disabled={busy} onClick={handleClose}>
            {tr('history.cancel')}
          </button>
        </div>
        <form className="dshBotsModalForm" onSubmit={handleSubmit}>
          <div className="dshBotsModalBody">
            {typeof displayTitle === 'string' && displayTitle.trim() !== '' ? (
              <p className="dshBotsHint" data-bot-dialog-session-title>{displayTitle.trim()}</p>
            ) : null}
            {ordered.length === 0 ? (
              <p className="dshBotsHint" data-bot-link-no-bots>{tr('history.noBots')}</p>
            ) : (
              <div className="dshBotsList" role="radiogroup" aria-label={tr('history.linkTitle')}>
                {ordered.map(bot => {
                  const name = typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name.trim() : bot.id
                  return (
                    <label key={bot.id} className="dshBotsListItem dshBotsHistoryRadio" data-link-bot={bot.id}>
                      <input
                        type="radio"
                        name="dsh-bots-link-bot"
                        value={bot.id}
                        checked={selectedId === bot.id}
                        disabled={confirmed || busy}
                        onChange={() => setSelectedId(bot.id)}
                      />
                      <span className="dshBotsHistoryRadioName" title={name}>{name}</span>
                      {isMainBot(bot, mainBotId) ? (
                        <span className="dshBotsBadge dshBotsBadgeMain">{tr('home.mainBadge')}</span>
                      ) : null}
                    </label>
                  )
                })}
              </div>
            )}
            {linked !== '' ? (
              <p className="dshBotsHint" role="status" data-bot-dialog-linked>{linked}</p>
            ) : null}
            {error !== '' ? (
              <p className="dshBotsError" role="alert" data-bot-dialog-error>{error}</p>
            ) : null}
          </div>
          <div className="dshBotsModalFooter">
            <button type="button" className="dshBotsBtn" disabled={busy} onClick={handleClose}>
              {tr('history.cancel')}
            </button>
            {confirmed ? (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary"
                data-bot-dialog-confirm
                disabled={busy}
                onClick={handleConfirm}
              >
                {tr('common.confirm')}
              </button>
            ) : (
              <button
                type="submit"
                className="dshBotsBtn dshBotsBtnPrimary"
                data-bot-dialog-submit
                disabled={busy || !valid}
              >
                {busy ? tr('history.busy') : tr('history.submit')}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}