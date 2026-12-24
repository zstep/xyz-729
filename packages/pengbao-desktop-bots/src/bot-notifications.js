import { notificationEventsOf } from './bot-model.js'
import { resolveMessage } from './locales.js'
import { readNoticePrefs } from './notice-model.js'

const DEDUPE_WINDOW_MS = 10 * 60 * 1000
const SCHEDULE_HINT_TTL_MS = 10 * 60 * 1000
const MAX_DEDUPE_ENTRIES = 500

function readLocaleString(value) {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (value === null || typeof value !== 'object') return ''
  try {
    if (typeof value.getSnapshot === 'function') {
      const snapshot = value.getSnapshot()
      const fromSnapshot = readLocaleString(snapshot)
      if (fromSnapshot !== '') return fromSnapshot
    }
  } catch {
    // Fall through to the other locale shapes.
  }
  if (typeof value.active === 'string' && value.active.trim() !== '') return value.active.trim()
  return ''
}

function scheduleTargetOf(event, data) {
  if (data === null || typeof data !== 'object') return null
  if (event === 'message') {
    const item = data.item
    const itemSource = item?.source
    const sourceKind = itemSource !== null && typeof itemSource === 'object' ? itemSource.kind : itemSource
    const dataSource = data.source
    const dataSourceKind = dataSource !== null && typeof dataSource === 'object' ? dataSource.kind : dataSource
    const isSchedule = sourceKind === 'schedule'
      || dataSourceKind === 'schedule'
      || item?.role === 'schedule'
      || (typeof item?.text === 'string' && item.text.startsWith('[Scheduled reminder]'))
    if (!isSchedule) return null
    return {
      botId: typeof data.botId === 'string' && data.botId !== '' ? data.botId : undefined,
      sessionId: typeof data.sessionId === 'string' && data.sessionId !== '' ? data.sessionId : undefined
    }
  }
  if (event === 'notice' || event === 'live') {
    const notices = Array.isArray(data) ? data : Array.isArray(data.notices) ? data.notices : [data]
    for (const notice of notices) {
      if (notice === null || typeof notice !== 'object') continue
      const source = notice.source
      const sourceKind = source !== null && typeof source === 'object' ? source.kind : source
      if (sourceKind !== 'schedule' && notice.kind !== 'schedule' && notice.type !== 'schedule') continue
      return {
        botId: typeof notice.botId === 'string' && notice.botId !== ''
          ? notice.botId
          : typeof notice.bot === 'string' && notice.bot !== '' ? notice.bot : undefined,
        sessionId: typeof notice.sessionId === 'string' && notice.sessionId !== '' ? notice.sessionId : undefined
      }
    }
  }
  return null
}

/**
 * Desktop notifier for Bots.
 *
 * While the window is hidden (`document.hidden === true`) it raises one system
 * notification per new pending item or finished run, tagging each notification
 * with the event key so the OS can coalesce repeats and the notifier dedupes the
 * same key for ten minutes. When the window is visible it only updates that
 * dedupe state; the home/sidebar badges already show the counts.
 */
export function createBotNotifier(options = {}) {
  const opts = options !== null && typeof options === 'object' ? options : {}
  const windowRef = opts.windowRef ?? opts.window ?? globalThis.window
  const docRef = opts.docRef ?? opts.document ?? globalThis.document
  const now = typeof opts.now === 'function' ? opts.now : Date.now
  const customNotify = typeof opts.notify === 'function'
  const notify = customNotify
    ? opts.notify
    : (title, notificationOptions) => new windowRef.Notification(title, notificationOptions)
  const onOpen = typeof opts.onOpen === 'function' ? opts.onOpen : undefined
  // When the 3E-1 notice feed is wired, it owns urgent/update notices while the
  // SSE stream is active. This notifier then keeps schedule hints, polling
  // fallback (no SSE) and completion notices.
  const feedNotices = opts.feedNotices === true
  const seen = new Map()
  const active = new Set()
  const scheduleHints = new Map()
  let schedulesOverride
  let disposed = false

  function readNow() {
    try {
      const value = now()
      return typeof value === 'number' && Number.isFinite(value) ? value : Date.now()
    } catch {
      return Date.now()
    }
  }

  function pruneSeen(nowMs) {
    for (const [key, at] of seen) {
      if (nowMs - at >= DEDUPE_WINDOW_MS) seen.delete(key)
    }
    while (seen.size > MAX_DEDUPE_ENTRIES) {
      const oldest = seen.keys().next().value
      if (oldest === undefined) break
      seen.delete(oldest)
    }
  }

  function pruneScheduleHints(nowMs) {
    for (const [key, entry] of scheduleHints) {
      if (nowMs - entry.at >= SCHEDULE_HINT_TTL_MS) scheduleHints.delete(key)
    }
  }

  function hintMatchesEvent(entry, event) {
    if (event.botId !== '' && (entry.botId === event.botId || entry.sessionId === event.botId)) return true
    if (event.sessionId !== undefined && (entry.sessionId === event.sessionId || entry.botId === event.sessionId)) return true
    return false
  }

  function isHintRunning(entry, runningBotIds, botsList) {
    if (entry.botId !== undefined && runningBotIds.has(entry.botId)) return true
    if (entry.sessionId === undefined) return false
    if (runningBotIds.has(entry.sessionId)) return true
    for (const bot of botsList) {
      if (bot === null || typeof bot !== 'object') continue
      const primary = typeof bot.sessionId === 'string' ? bot.sessionId : undefined
      const parts = Array.isArray(bot.parts) ? bot.parts : []
      const ownsSession = primary === entry.sessionId || parts.some(part => part === entry.sessionId || part?.sessionId === entry.sessionId)
      if (ownsSession && typeof bot.id === 'string' && runningBotIds.has(bot.id)) return true
    }
    return false
  }

  function activeScheduleHints() {
    const hints = []
    for (const entry of scheduleHints.values()) {
      hints.push({
        ...(entry.botId === undefined ? {} : { botId: entry.botId }),
        ...(entry.sessionId === undefined ? {} : { sessionId: entry.sessionId })
      })
    }
    return hints
  }

  function readLocale() {
    let configured = ''
    try {
      configured = readLocaleString(typeof opts.locale === 'function' ? opts.locale() : opts.locale)
    } catch {
      configured = ''
    }
    if (configured !== '') return configured
    try {
      const lang = docRef?.documentElement?.lang
      if (typeof lang === 'string' && lang.trim() !== '') return lang.trim()
    } catch {
      // Fall through to the navigator language.
    }
    try {
      const nav = windowRef?.navigator?.language ?? globalThis.navigator?.language
      if (typeof nav === 'string' && nav.trim() !== '') return nav.trim()
    } catch {
      // Fall through to the default locale.
    }
    return 'en'
  }

  function translateMessage(key, params) {
    if (typeof key !== 'string' || key === '') return ''
    if (typeof opts.t === 'function') {
      try {
        const value = opts.t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(readLocale(), key, params)
  }

  function canNotify() {
    if (customNotify) return true
    if (typeof windowRef?.Notification !== 'function') return false
    const permission = windowRef.Notification.permission
    if (typeof permission === 'string' && permission !== '' && permission !== 'granted') return false
    return true
  }

  function resolveBots(nextSnapshot, nextState, explicitBots) {
    if (Array.isArray(explicitBots)) return explicitBots
    if (typeof explicitBots === 'function') {
      try {
        const value = explicitBots()
        if (Array.isArray(value)) return value
      } catch {
        // Fall through to the snapshots.
      }
    }
    if (Array.isArray(nextSnapshot?.bots?.value?.bots)) return nextSnapshot.bots.value.bots
    if (Array.isArray(nextState?.bots)) return nextState.bots
    if (Array.isArray(opts.bots)) return opts.bots
    if (typeof opts.bots === 'function') {
      try {
        const value = opts.bots()
        if (Array.isArray(value)) return value
      } catch {
        // Fall through to an empty list.
      }
    }
    return []
  }

  function resolveSchedules() {
    const source = schedulesOverride !== undefined ? schedulesOverride : opts.schedules
    if (typeof source === 'function') {
      try {
        return source()
      } catch {
        return undefined
      }
    }
    return source
  }

  function wireClick(instance, event, botsList) {
    if (instance === null || typeof instance !== 'object') return
    let sessionId = typeof event.sessionId === 'string' && event.sessionId !== '' ? event.sessionId : undefined
    if (sessionId === undefined) {
      for (const bot of botsList) {
        if (bot === null || typeof bot !== 'object' || bot.id !== event.botId) continue
        if (typeof bot.sessionId === 'string' && bot.sessionId !== '') sessionId = bot.sessionId
        break
      }
    }
    const handleOpen = () => {
      if (onOpen === undefined) return
      try {
        onOpen({ botId: event.botId, sessionId })
      } catch {
        // Opening the conversation must never break the click handler.
      }
    }
    try {
      instance.onclick = handleOpen
    } catch {
      // Some Notification implementations expose a read-only instance.
    }
    active.add(instance)
  }

  function noteFeedEvent(event, data) {
    if (disposed) return false
    const target = scheduleTargetOf(event, data)
    if (target === null) return false
    const key = target.botId ?? target.sessionId
    if (key === undefined) return false
    scheduleHints.set(key, { ...target, at: readNow(), sawRunning: false })
    return true
  }

  function resolvePrefsStorage() {
    if (opts.prefsStorage !== undefined) return opts.prefsStorage
    try {
      return globalThis.localStorage
    } catch {
      return undefined
    }
  }

  function notifySnapshot(prev, next, notifyOptions = {}) {
    if (disposed) return { added: [], completed: [] }
    const nowMs = readNow()
    pruneSeen(nowMs)
    pruneScheduleHints(nowMs)
    const prefs = readNoticePrefs(resolvePrefsStorage())
    const nextState = next !== null && typeof next === 'object' && next.bots && typeof next.bots === 'object' && !Array.isArray(next.bots)
      ? next.bots.value ?? null
      : next
    const botsList = resolveBots(next, nextState && typeof nextState === 'object' ? nextState : null, notifyOptions?.bots)
    const events = notificationEventsOf(prev, next, {
      bots: botsList,
      schedules: resolveSchedules(),
      scheduleDeliveries: activeScheduleHints()
    })

    // Consume schedule hints once they are accounted for: a completion, a new
    // pending item for the same Bot (a scheduled run that ended in a question
    // or approval), or a run observed while working that is no longer running
    // (a completion missed by the snapshot stream).
    const runningWork = nextState !== null && typeof nextState === 'object' && nextState.work && typeof nextState.work === 'object'
      ? nextState.work.bots
      : undefined
    const runningBotIds = new Set(
      runningWork !== null && typeof runningWork === 'object' && !Array.isArray(runningWork)
        ? Object.keys(runningWork)
        : []
    )
    const allEvents = [...events.added, ...events.completed]
    for (const [key, entry] of scheduleHints) {
      if (allEvents.some(event => hintMatchesEvent(entry, event))) {
        scheduleHints.delete(key)
        continue
      }
      if (isHintRunning(entry, runningBotIds, botsList)) {
        entry.sawRunning = true
        continue
      }
      if (entry.sawRunning === true) scheduleHints.delete(key)
    }

    // The user's desktop-notification switch applies to every source; when it
    // is off, skip without recording `seen` so re-enabling does not swallow
    // events that arrived in the meantime.
    if (prefs.enabled === false) return events
    const feedStatus = notifyOptions?.feedStatus
      ?? (next !== null && typeof next === 'object' ? next.feedStatus : undefined)
    const feedNoticesActive = feedNotices && feedStatus === 'streaming'
    const eventsToNotify = feedNoticesActive ? events.completed : allEvents

    const hidden = docRef?.hidden === true
    for (const event of eventsToNotify) {
      const previousAt = seen.get(event.key)
      if (previousAt !== undefined && nowMs - previousAt < DEDUPE_WINDOW_MS) continue
      seen.set(event.key, nowMs)
      if (!hidden || !canNotify()) continue
      try {
        const title = translateMessage(event.titleKey, event.params)
        const body = event.bodyKey ? translateMessage(event.bodyKey, event.params) : ''
        const instance = notify(title, { body, tag: event.key })
        wireClick(instance, event, botsList)
      } catch {
        // Notification failures (or a hostile desktop bridge) never break the store.
      }
    }
    return events
  }

  function setSchedules(value) {
    schedulesOverride = value
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const instance of [...active]) {
      try {
        instance.onclick = null
      } catch {
        // Ignore instances that do not allow clearing onclick.
      }
      try {
        if (typeof instance.close === 'function') instance.close()
      } catch {
        // Closing is best-effort.
      }
    }
    active.clear()
    seen.clear()
    scheduleHints.clear()
  }

  return {
    notifySnapshot,
    noteFeedEvent,
    setSchedules,
    dispose
  }
}
