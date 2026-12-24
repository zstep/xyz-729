import React from 'react'
import {
  botStatusOf,
  buildBotSessionMap,
  groupSessionsByBot,
  needsYouItems,
  openBotConversation,
  searchResultGroups
} from './bot-model.js'
import { NeedsYouSheet, hostQuestionAnswer } from './bot-cards.jsx'
import { createBotRuntime } from './bot-runtime.js'
import { orderRooms, roomStatusOf, roomTitle } from './group-model.js'
import { resolveMessage } from './locales.js'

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

const EMPTY_ITEMS = Object.freeze([])

function noop() {}

function emptyMenuOpenState() {
  return [false, noop]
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

function mainBotIdOf(state, bots) {
  if (state && typeof state.mainBotId === 'string' && state.mainBotId !== '') return state.mainBotId
  if (Array.isArray(state?.mainBotIds)) {
    const first = state.mainBotIds.find(id => typeof id === 'string' && id !== '')
    if (first !== undefined) return first
  }
  const main = bots.find(bot =>
    bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== ''
    && (bot.isMain === true || bot.main === true || bot.role === '主理 Bot'))
  return main ? main.id : undefined
}

function botInitial(name) {
  const text = typeof name === 'string' ? name.trim() : ''
  if (text === '') return '?'
  const first = Array.from(text)[0]
  return /^[a-z]$/i.test(first) ? first.toUpperCase() : first
}

function statusLabel(tr, status) {
  if (status?.status === 'approval') return tr('status.approval')
  if (status?.status === 'running') {
    const detail = typeof status.tool === 'string' && status.tool !== ''
      ? status.tool
      : typeof status.said === 'string' && status.said !== ''
        ? status.said
        : ''
    return detail === ''
      ? tr('status.running')
      : tr('status.runningDetail', { detail })
  }
  return tr('status.idle')
}

function statusDotClass(status) {
  if (status === 'approval') return 'dshBotsSidebarStatus dshBotsSidebarStatusApproval'
  if (status === 'running') return 'dshBotsSidebarStatus dshBotsSidebarStatusRunning'
  return 'dshBotsSidebarStatus dshBotsSidebarStatusIdle'
}

function bucketLabel(tr, bucket) {
  if (bucket === 'today') return tr('sidebar.today')
  if (bucket === 'yesterday') return tr('sidebar.yesterday')
  if (bucket === 'week') return tr('sidebar.week')
  if (bucket === 'earlier') return tr('sidebar.earlier')
  return ''
}

const ROOM_STATUS_KEYS = {
  approval: 'roomStatus.approval',
  needs_you: 'roomStatus.needs_you',
  running: 'roomStatus.running',
  waiting: 'roomStatus.waiting',
  idle: 'roomStatus.idle'
}

function roomStatusKey(status) {
  return ROOM_STATUS_KEYS[status] ?? ROOM_STATUS_KEYS.idle
}

function formatRoomTime(value, active) {
  if (value === undefined || value === null || value === '') return ''
  const date = new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(/^zh/i.test(String(active ?? '')) ? 'zh-CN' : 'en', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return ''
  }
}

function sessionById(sessions) {
  try {
    const list = sessions?.list
    const snapshot = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null
    if (snapshot && typeof snapshot === 'object' && snapshot.byId && typeof snapshot.byId === 'object') {
      return snapshot.byId
    }
  } catch {
    // Treat an unreadable session list as empty.
  }
  return {}
}

function isNonEmptyNode(value) {
  if (value === null || value === undefined || value === false || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

function itemKey(item, index) {
  if (item && typeof item.id === 'string' && item.id !== '') return item.id
  if (item && typeof item.sessionId === 'string' && item.sessionId !== '') return item.sessionId
  return `item-${index}`
}

function renderItems(items, active) {
  return (Array.isArray(items) ? items : []).map((item, index) => (
    <React.Fragment key={itemKey(item, index)}>
      {item && typeof item.render === 'function' ? item.render(active) : null}
    </React.Fragment>
  ))
}

/**
 * Sidebar collection occupant: temporary chat entry, Bot groups, history
 * buckets, workspace projects and search results.
 *
 * Owner props come from `sidebar.workspaces.collection`; `store`, `sessions`,
 * `ui` and `t` are injected by `index.jsx`. `usePanelInfo` is a global standard
 * prop from the Harness.
 */
export function BotWorkspacesCollection({
  mode = 'flat',
  query = '',
  archivedOnly,
  searchPending,
  projects,
  items = EMPTY_ITEMS,
  store,
  sessions,
  ui,
  runtime,
  t,
  locale,
  usePanelInfo,
  now,
  onOpenSettings,
  onOpenRoom
}) {
  void query
  void archivedOnly
  const tr = React.useMemo(() => createTranslator(t, locale), [t, locale])
  const active = usePanelInfo ? usePanelInfo(info => info.activePanelId === null) : true
  const snapshot = useStoreSnapshot(store)
  const [needsYouOpen, setNeedsYouOpen] = React.useState(false)
  const effectiveRuntime = React.useMemo(() => runtime ?? createBotRuntime(), [runtime])

  const searching = mode === 'search'
  const derived = React.useMemo(() => {
    const state = snapshot?.bots?.value ?? null
    const bots = Array.isArray(state?.bots)
      ? state.bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
      : []
    const work = state && state.work && typeof state.work === 'object' ? state.work : {}
    const approvals = Array.isArray(work.approvals)
      ? work.approvals.filter(item => item && typeof item === 'object')
      : []
    const mainBotId = mainBotIdOf(state, bots)
    const rooms = Array.isArray(state?.rooms)
      ? state.rooms.filter(room => room && typeof room === 'object' && typeof room.id === 'string' && room.id !== '')
      : []
    const inbox = state?.live?.inbox ?? state?.inbox ?? null
    let botSessionMap
    if (store && typeof store.botSessionMap === 'function') {
      try {
        botSessionMap = store.botSessionMap()
      } catch {
        botSessionMap = undefined
      }
    }
    if (!botSessionMap) {
      botSessionMap = buildBotSessionMap({
        bots,
        mappings: snapshot?.desktop?.sessions && typeof snapshot.desktop.sessions === 'object'
          ? snapshot.desktop.sessions
          : {}
      })
    }
    const grouped = searching
      ? searchResultGroups({
        items,
        sessionsById: sessionById(sessions),
        botSessionMap,
        bots,
        rooms,
        mainBotId
      })
      : groupSessionsByBot({
        items,
        botSessionMap,
        bots,
        rooms,
        mainBotId,
        ...(now === undefined ? {} : { now })
      })
    const needsYou = needsYouItems({
      approvals,
      questions: state?.questions && typeof state.questions === 'object' ? state.questions : {},
      views: state?.views && typeof state.views === 'object' ? state.views : {},
      inbox,
      bots
    })
    return {
      work,
      approvals,
      bots,
      rooms: orderRooms(rooms),
      inbox,
      needsYou,
      mainBotId,
      botGroups: Array.isArray(grouped?.botGroups) ? grouped.botGroups : [],
      history: Array.isArray(grouped?.history) ? grouped.history : []
    }
  }, [snapshot, store, mode, items, sessions, now, searching])
  const { work, approvals, bots, rooms, inbox, needsYou, mainBotId, botGroups, history } = derived

  React.useEffect(() => {
    if (needsYouOpen && needsYou.length === 0) setNeedsYouOpen(false)
  }, [needsYouOpen, needsYou.length])

  const refreshBots = React.useCallback(async () => {
    if (store && typeof store.refreshBots === 'function') await store.refreshBots()
  }, [store])
  const handleAnswerApproval = React.useCallback(async args => {
    if (store && typeof store.answerApproval === 'function') return store.answerApproval(args)
    const result = await effectiveRuntime.answerApproval?.(args)
    await refreshBots()
    return result
  }, [store, effectiveRuntime, refreshBots])
  const handleAnswerQuestion = React.useCallback(async ({ sessionId, questionId, answer }) => {
    const adapted = hostQuestionAnswer(answer, questionId)
    const empty = adapted === null || typeof adapted !== 'object'
      || ((Array.isArray(adapted.selected) ? adapted.selected.length : 0) === 0
        && !(typeof adapted.custom === 'string' && adapted.custom.trim() !== ''))
    let result
    if (empty && typeof effectiveRuntime?.dismissQuestion === 'function') {
      result = await effectiveRuntime.dismissQuestion(sessionId)
    } else {
      result = await effectiveRuntime?.answerQuestion?.({ sessionId, questionId, answer: adapted })
    }
    await refreshBots()
    return result
  }, [effectiveRuntime, refreshBots])
  const handleAnswerView = React.useCallback(async ({ sessionId, viewId, action, values }) => {
    const result = await effectiveRuntime.viewReply?.({ sessionId, viewId, action, values: values ?? {} })
    await refreshBots()
    return result
  }, [effectiveRuntime, refreshBots])
  const handleDismiss = React.useCallback(async ({ kind, sessionId }) => {
    const result = kind === 'question'
      ? await effectiveRuntime.dismissQuestion?.(sessionId)
      : await effectiveRuntime.dismissView?.(sessionId)
    await refreshBots()
    return result
  }, [effectiveRuntime, refreshBots])
  const projectsContent = typeof projects === 'function' ? projects(active) : null
  const showProjects = isNonEmptyNode(projectsContent)
  const pending = searching && searchPending === true
  const noResults = botGroups.length === 0 && history.length === 0 && (searching || rooms.length === 0)
  const searchEmpty = searching && !pending && noResults
  const showEmpty = !pending && !showProjects && !searching && noResults

  const handleTempChat = () => {
    if (ui && typeof ui.startSession === 'function') ui.startSession()
  }

  const handleOpenBot = React.useCallback(bot => {
    void Promise.resolve(openBotConversation({ bot, ui, sessions })).catch(() => {})
  }, [ui, sessions])

  const handleOpenNeedsYouBot = React.useCallback(botId => {
    setNeedsYouOpen(false)
    const bot = bots.find(candidate => candidate.id === botId)
    if (bot) handleOpenBot(bot)
  }, [bots, handleOpenBot])

  const handleOpenRoom = React.useCallback(roomId => {
    if (typeof roomId !== 'string' || roomId === '') return
    if (typeof onOpenRoom === 'function') onOpenRoom(roomId)
  }, [onOpenRoom])

  const botNameOf = React.useCallback(botId => {
    const bot = bots.find(candidate => candidate.id === botId)
    return bot ? bot.name : undefined
  }, [bots])

  let body
  if (pending) {
    body = (
      <div className="dshBotsSidebarLoading" data-bots-loading="search">
        {tr('common.loading')}
      </div>
    )
  } else {
    body = (
      <React.Fragment>
        {botGroups.map(group => {
          const bot = group?.bot
          if (!bot || typeof bot !== 'object') return null
          const botId = typeof bot.id === 'string' ? bot.id : ''
          const pendingForBot = needsYou.some(item => item.botId === botId)
          const status = pendingForBot ? { status: 'approval' } : botStatusOf(bot.id, work, approvals)
          const statusKind = status?.status === 'approval' || status?.status === 'running' ? status.status : 'idle'
          const label = statusLabel(tr, status)
          return (
            <div className="dshBotsSidebarGroup" data-bot-group={botId} key={botId}>
              <button
                type="button"
                className="dshBotsSidebarBotHead"
                data-bot-group-title={botId}
                onClick={() => handleOpenBot(bot)}
              >
                <span className="dshBotsAvatar dshBotsAvatarFallback dshBotsSidebarBotAvatar" aria-hidden="true">
                  {botInitial(bot.name)}
                </span>
                <span
                  className="dshBotsSidebarBotName"
                  title={typeof bot.name === 'string' ? bot.name : ''}
                >
                  {typeof bot.name === 'string' ? bot.name : ''}
                </span>
                <span
                  className={statusDotClass(statusKind)}
                  data-bot-status={statusKind}
                  role="img"
                  aria-label={label}
                  title={label}
                />
              </button>
              <div className="dshBotsSidebarItems">
                {renderItems(group.items, active)}
              </div>
            </div>
          )
        })}
        {!searching && rooms.length > 0 ? (
          <div className="dshBotsSidebarSection" data-bot-group="rooms" key="rooms">
            <div className="dshBotsSidebarSectionTitle">{tr('sidebar.rooms')}</div>
            {rooms.map(room => {
              const status = roomStatusOf(room.id, work, approvals, inbox)
              const title = roomTitle(room, botNameOf) || room.id
              const preview = typeof room.preview === 'string' ? room.preview.trim() : ''
              const lastAt = formatRoomTime(room.lastAt, hostLocaleName(locale))
              const adminId = typeof room.admin === 'string' ? room.admin : ''
              const isMainAdmin = adminId !== '' && adminId === mainBotId
              return (
                <button
                  type="button"
                  className="dshBotsRoomRow"
                  data-room-row={room.id}
                  data-room-status={status}
                  key={room.id}
                  onClick={() => handleOpenRoom(room.id)}
                >
                  <span className="dshBotsAvatar dshBotsAvatarFallback dshBotsRoomAvatar" aria-hidden="true">
                    {botInitial(title)}
                  </span>
                  <span className="dshBotsRoomMain">
                    <span className="dshBotsRoomLine">
                      <span className="dshBotsRoomName">{title}</span>
                      {isMainAdmin ? (
                        <span className="dshBotsBadge dshBotsBadgeMain dshBotsRoomBadge" data-room-badge="main">
                          {tr('group.mainBadge')}
                        </span>
                      ) : adminId !== '' ? (
                        <span className="dshBotsBadge dshBotsRoomBadge" data-room-badge="admin">
                          {tr('group.adminBadge')}
                        </span>
                      ) : null}
                      <span
                        className={`dshBotsBadge dshBotsRoomStatusBadge dshBotsRoomStatus_${status}`}
                        data-room-status={status}
                      >
                        {tr(roomStatusKey(status))}
                      </span>
                    </span>
                    {preview !== '' ? <span className="dshBotsRoomPreview">{preview}</span> : null}
                    {lastAt !== '' ? <span className="dshBotsRoomTime">{lastAt}</span> : null}
                  </span>
                </button>
              )
            })}
          </div>
        ) : null}
        {history.length > 0 ? (
          <div className="dshBotsSidebarSection" data-bot-history>
            <div className="dshBotsSidebarSectionTitle">{tr('sidebar.history')}</div>
            {history.map((group, index) => {
              const bucket = typeof group?.bucket === 'string' ? group.bucket : undefined
              const label = bucket === undefined ? '' : bucketLabel(tr, bucket)
              return (
                <div
                  className="dshBotsSidebarBucket"
                  data-history-bucket={bucket}
                  key={bucket ?? `history-${index}`}
                >
                  {label !== '' ? <div className="dshBotsSidebarBucketTitle">{label}</div> : null}
                  {renderItems(group?.items, active)}
                </div>
              )
            })}
          </div>
        ) : null}
        {searchEmpty ? (
          <div className="dshBotsSidebarEmpty" data-bots-search-empty>
            {tr('sidebar.searchEmpty')}
          </div>
        ) : null}
        {showEmpty ? (
          <div className="dshBotsSidebarEmpty" data-bots-empty>
            {tr('sidebar.empty')}
          </div>
        ) : null}
      </React.Fragment>
    )
  }

  return (
    <div className="dshBotsSidebar" data-dsh-bots="sidebar">
      <div className="dshBotsSidebarTemp">
        <button
          type="button"
          className="dshBotsSidebarTempBtn"
          data-bots-temp-chat
          onClick={handleTempChat}
        >
          <span className="dshBotsSidebarTempIcon" aria-hidden="true">+</span>
          <span>{tr('sidebar.tempChat')}</span>
        </button>
      </div>
      {needsYou.length > 0 ? (
        <div className="dshBotsSidebarNeedsYou">
          <button
            type="button"
            className="dshBotsSidebarNeedsYouBtn"
            data-needs-you-count={needsYou.length}
            aria-label={tr('needsYou.title')}
            onClick={() => setNeedsYouOpen(true)}
          >
            <span>{tr('needsYou.title')}</span>
            <span className="dshBotsBadge dshBotsBadgeApproval">{tr('needsYou.count', { count: needsYou.length })}</span>
          </button>
        </div>
      ) : null}
      {body}
      {showProjects ? (
        <div className="dshBotsSidebarSection" data-bot-workspaces>
          <div className="dshBotsSidebarSectionTitle">{tr('sidebar.workspaces')}</div>
          {projectsContent}
        </div>
      ) : null}
      {needsYouOpen ? (
        <NeedsYouSheet
          items={needsYou}
          bots={bots}
          onAnswerApproval={handleAnswerApproval}
          onAnswerQuestion={handleAnswerQuestion}
          onAnswerView={handleAnswerView}
          onDismiss={handleDismiss}
          onOpenBot={handleOpenNeedsYouBot}
          onOpenSettings={onOpenSettings}
          onClose={() => setNeedsYouOpen(false)}
          t={tr}
          locale={locale}
        />
      ) : null}
    </div>
  )
}

function createDesktopRefresher(store) {
  let inFlight = false
  return function ensureDesktop() {
    if (!store || typeof store.refreshDesktop !== 'function') return
    if (inFlight) return
    const snapshot = readStoreSnapshot(store)
    const status = snapshot?.desktop?.status
    if (status === 'ready' || status === 'loading') return
    inFlight = true
    let result
    try {
      result = store.refreshDesktop()
    } catch {
      inFlight = false
      return
    }
    Promise.resolve(result)
      .catch(() => {})
      .finally(() => {
        inFlight = false
      })
  }
}

function useMenuDismiss(useMenuOpenState) {
  const reader = typeof useMenuOpenState === 'function' ? useMenuOpenState : emptyMenuOpenState
  const state = reader()
  if (Array.isArray(state) && typeof state[1] === 'function') return state[1]
  if (state && typeof state === 'object' && typeof state.setMenuOpen === 'function') return state.setMenuOpen
  return noop
}

function useSessionUnassigned({ sessionId, isUnassigned, store }) {
  const snapshot = useStoreSnapshot(store)
  if (typeof isUnassigned === 'boolean') return isUnassigned
  if (typeof sessionId !== 'string' || sessionId.trim() === '') return false
  try {
    if (store && typeof store.botSessionMap === 'function') {
      const mapping = store.botSessionMap()
      if (mapping && typeof mapping.isBotSession === 'function') return !mapping.isBotSession(sessionId)
      if (mapping && typeof mapping.botOf === 'function') return mapping.botOf(sessionId) === undefined
    }
    if (snapshot !== null) {
      const bots = Array.isArray(snapshot.bots?.value?.bots) ? snapshot.bots.value.bots : []
      const mappings = snapshot.desktop?.sessions && typeof snapshot.desktop.sessions === 'object'
        ? snapshot.desktop.sessions
        : {}
      return !buildBotSessionMap({ bots, mappings }).isBotSession(sessionId)
    }
  } catch {
    // Treat mapping lookup failures as unassigned so the menu stays usable.
  }
  return true
}

/**
 * Menu item factories for `sidebar.workspaces.session.menu.item`.
 *
 * Returns the two registrations (`bot-create-from-session` order 700 and
 * `bot-link-session` order 710); each component only renders for sessions that
 * are not assigned to a Bot.
 */
export function createBotSessionMenuItems({ store, onAction } = {}) {
  const ensureDesktop = createDesktopRefresher(store)

  function CreateFromSessionItem(props) {
    const { sessionId, displayTitle, useMenuOpenState, t, locale } = props
    const tr = createTranslator(t, locale)
    const setMenuOpen = useMenuDismiss(useMenuOpenState)
    React.useEffect(() => {
      ensureDesktop()
    }, [])
    const unassigned = useSessionUnassigned({ sessionId, isUnassigned: props.isUnassigned, store })
    if (!unassigned) return null
    return (
      <button
        type="button"
        role="menuitem"
        className="dshBotsMenuItem"
        data-bot-menu-item="create-from-session"
        onClick={() => {
          setMenuOpen(false)
          if (typeof onAction === 'function') onAction('create-from-session', { sessionId, displayTitle })
        }}
      >
        {tr('sidebar.createFromSession')}
      </button>
    )
  }

  function LinkSessionItem(props) {
    const { sessionId, displayTitle, useMenuOpenState, t, locale } = props
    const tr = createTranslator(t, locale)
    const setMenuOpen = useMenuDismiss(useMenuOpenState)
    React.useEffect(() => {
      ensureDesktop()
    }, [])
    const unassigned = useSessionUnassigned({ sessionId, isUnassigned: props.isUnassigned, store })
    if (!unassigned) return null
    return (
      <button
        type="button"
        role="menuitem"
        className="dshBotsMenuItem"
        data-bot-menu-item="link-session"
        onClick={() => {
          setMenuOpen(false)
          if (typeof onAction === 'function') onAction('link-session', { sessionId, displayTitle })
        }}
      >
        {tr('sidebar.linkToBot')}
      </button>
    )
  }

  return [
    { id: 'bot-create-from-session', order: 700, component: CreateFromSessionItem },
    { id: 'bot-link-session', order: 710, component: LinkSessionItem }
  ]
}

export function BotSessionMenuItems({ store, action } = {}) {
  return createBotSessionMenuItems({ store, onAction: action })
}

/**
 * Shared channel between session-menu actions (sidebar tree) and the Bot shell
 * (main tree). Task 12 binds dialogs to the pending action.
 */
export function createBotMenuActionStore() {
  let pending = null
  const listeners = new Set()
  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Subscriber failures must not break the menu action flow.
      }
    }
  }
  return {
    getSnapshot() {
      return pending
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return noop
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispatch(action, detail) {
      if (typeof action !== 'string' || action === '') return
      pending = { kind: action, ...(detail && typeof detail === 'object' ? detail : {}) }
      notify()
    },
    clear() {
      if (pending === null) return
      pending = null
      notify()
    }
  }
}