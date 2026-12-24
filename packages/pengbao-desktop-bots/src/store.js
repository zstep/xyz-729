import { botStatusOf, buildBotSessionMap } from './bot-model.js'

function errorText(error) {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  if (error !== null && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') {
    return error.message
  }
  return ''
}

function errorDetails(error) {
  const details = { errorStatus: 0 }
  if (error !== null && typeof error === 'object') {
    if (typeof error.status === 'number' && Number.isFinite(error.status) && error.status >= 0) {
      details.errorStatus = error.status
    }
    if (typeof error.code === 'string' && error.code.trim() !== '') {
      details.errorCode = error.code.trim()
    }
  }
  return details
}

function readFeedStatus(feed) {
  try {
    const status = feed?.status?.()
    return typeof status === 'string' ? status : 'idle'
  } catch {
    return 'idle'
  }
}

function initialSnapshot(feed) {
  return {
    bots: { status: 'idle', value: null },
    catalog: { status: 'idle', entries: [], categories: [], stale: false },
    desktop: {
      status: 'idle',
      sessions: {},
      onboarding: { guideSeen: false },
      bindings: {},
      templates: []
    },
    feedStatus: readFeedStatus(feed)
  }
}

export function createBotsStore({ runtime, feed, api, sessions, notifier, now = () => Date.now() } = {}) {
  void sessions
  void now
  let snapshot = initialSnapshot(feed)
  const listeners = new Set()
  let started = false
  let debounceTimer = null
  let botsSeq = 0
  let catalogSeq = 0
  let desktopSeq = 0
  let notifying = false

  function notifyChange(previous, next) {
    if (notifier === null || notifier === undefined || typeof notifier.notifySnapshot !== 'function') return
    if (notifying) return
    notifying = true
    try {
      notifier.notifySnapshot(previous, next, { bots: next?.bots?.value?.bots })
    } catch {
      // Notifications must never break the store.
    } finally {
      notifying = false
    }
  }

  function emit(next) {
    if (next === snapshot) return
    const previous = snapshot
    snapshot = next
    notifyChange(previous, next)
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Subscriber failures must not break the store.
      }
    }
  }

  function update(updater) {
    emit(typeof updater === 'function' ? updater(snapshot) : updater)
  }

  async function refreshBots() {
    const seq = ++botsSeq
    update(prev => {
      const { error: _error, errorStatus: _errorStatus, errorCode: _errorCode, statusCode: _statusCode, ...rest } = prev.bots
      return { ...prev, bots: { ...rest, status: 'loading' } }
    })
    try {
      const value = await runtime.state({ avatars: 'ref' })
      if (seq !== botsSeq) return value
      update(prev => ({ ...prev, bots: { status: 'ready', value } }))
      return value
    } catch (error) {
      if (seq !== botsSeq) return undefined
      update(prev => ({
        ...prev,
        bots: { ...prev.bots, status: 'error', error: errorText(error), ...errorDetails(error) }
      }))
      return undefined
    }
  }

  async function refreshCatalog(options = {}) {
    const seq = ++catalogSeq
    update(prev => {
      const { error: _error, errorStatus: _errorStatus, errorCode: _errorCode, statusCode: _statusCode, ...rest } = prev.catalog
      return { ...prev, catalog: { ...rest, status: 'loading' } }
    })
    try {
      const result = await api.catalog({
        force: options?.force === true,
        cache: options?.cache === true
      })
      if (seq !== catalogSeq) return result
      const catalog = result !== null && typeof result === 'object' ? result.catalog : null
      update(prev => ({
        ...prev,
        catalog: {
          status: 'ready',
          entries: Array.isArray(catalog?.bots) ? catalog.bots : [],
          categories: Array.isArray(catalog?.categories) ? catalog.categories : [],
          stale: result?.stale === true
        }
      }))
      return result
    } catch (error) {
      if (seq !== catalogSeq) return undefined
      update(prev => ({
        ...prev,
        catalog: {
          ...prev.catalog,
          status: 'error',
          error: errorText(error),
          ...errorDetails(error)
        }
      }))
      return undefined
    }
  }

  async function refreshDesktop() {
    const seq = ++desktopSeq
    update(prev => {
      const { error: _error, ...rest } = prev.desktop
      return { ...prev, desktop: { ...rest, status: 'loading' } }
    })
    const results = await Promise.allSettled([
      api.sessions(),
      api.onboarding(),
      api.bindings(),
      api.templates()
    ])
    if (seq !== desktopSeq) return
    const [sessionsResult, onboardingResult, bindingsResult, templatesResult] = results
    const failures = results.filter(result => result.status === 'rejected')
    update(prev => {
      const next = { ...prev.desktop, status: failures.length > 0 ? 'error' : 'ready' }
      delete next.error
      if (failures.length > 0) next.error = errorText(failures[0].reason)
      if (sessionsResult.status === 'fulfilled') {
        const sessionsValue = sessionsResult.value?.sessions
        if (sessionsValue !== null && typeof sessionsValue === 'object' && !Array.isArray(sessionsValue)) {
          next.sessions = sessionsValue
        }
      }
      if (onboardingResult.status === 'fulfilled') {
        const value = onboardingResult.value
        const guideSeen = typeof value?.guideSeen === 'boolean'
          ? value.guideSeen
          : typeof value === 'boolean'
            ? value
            : undefined
        if (guideSeen !== undefined) next.onboarding = { ...prev.desktop.onboarding, guideSeen }
      }
      if (bindingsResult.status === 'fulfilled') {
        const bindingsValue = bindingsResult.value?.bindings
        if (bindingsValue !== null && typeof bindingsValue === 'object' && !Array.isArray(bindingsValue)) {
          next.bindings = bindingsValue
        }
      }
      if (templatesResult.status === 'fulfilled') {
        const templatesValue = templatesResult.value?.templates ?? templatesResult.value
        if (Array.isArray(templatesValue)) next.templates = templatesValue
      }
      return { ...prev, desktop: next }
    })
  }

  async function refreshAll() {
    await Promise.allSettled([refreshBots(), refreshDesktop(), refreshCatalog()])
  }

  function updateSessions(result) {
    const sessionsValue = result?.sessions
    if (sessionsValue === null || typeof sessionsValue !== 'object' || Array.isArray(sessionsValue)) return
    update(prev => ({ ...prev, desktop: { ...prev.desktop, sessions: sessionsValue } }))
  }

  async function assignSession(args) {
    const result = await api.assignSession(args)
    updateSessions(result)
    return result
  }

  async function removeSessions(query) {
    const result = await api.removeSessions(query)
    updateSessions(result)
    return result
  }

  async function pruneMappings(keep) {
    const result = await api.pruneSessions(keep)
    updateSessions(result)
    return result
  }

  async function setGuideSeen(seen) {
    const result = await api.setGuideSeen(seen)
    const guideSeen = typeof result?.guideSeen === 'boolean' ? result.guideSeen : Boolean(seen)
    update(prev => ({
      ...prev,
      desktop: {
        ...prev.desktop,
        onboarding: { ...prev.desktop.onboarding, guideSeen }
      }
    }))
    return result
  }

  function updateBindings(result) {
    const bindingsValue = result?.bindings
    if (bindingsValue === null || typeof bindingsValue !== 'object' || Array.isArray(bindingsValue)) return
    update(prev => ({ ...prev, desktop: { ...prev.desktop, bindings: bindingsValue } }))
  }

  async function bindBot(botId, binding) {
    const result = await api.bindBot(botId, binding)
    updateBindings(result)
    return result
  }

  async function unbindBot(botId) {
    const result = await api.unbindBot(botId)
    updateBindings(result)
    return result
  }

  async function answerApproval(args) {
    const result = await runtime.answerApproval(args)
    await refreshBots()
    return result
  }

  function handleFeedEvent() {
    if (!started) return
    if (debounceTimer !== null) clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      if (!started) return
      void refreshBots()
    }, 150)
  }

  function setFeedStatus(status) {
    if (typeof status !== 'string' || status === '') return
    update(prev => (prev.feedStatus === status ? prev : { ...prev, feedStatus: status }))
  }

  async function start() {
    if (started) return
    started = true
    try {
      feed?.start?.()
    } catch {
      // The feed degrades to polling on its own; store still loads state.
    }
    update(prev => ({ ...prev, feedStatus: readFeedStatus(feed) }))
    await Promise.allSettled([refreshBots(), refreshDesktop(), refreshCatalog()])
  }

  function stop() {
    started = false
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
    try {
      feed?.stop?.()
    } catch {
      // Ignore feed shutdown failures.
    }
    update(prev => ({ ...prev, feedStatus: readFeedStatus(feed) }))
  }

  if (typeof feed?.setHandlers === 'function') {
    feed.setHandlers({
      onEvent: (event, data) => {
        if (notifier !== null && notifier !== undefined && typeof notifier.noteFeedEvent === 'function') {
          try {
            notifier.noteFeedEvent(event, data)
          } catch {
            // Feed hints are best-effort and must not break the store.
          }
        }
        handleFeedEvent(event, data)
      },
      onStatus: status => {
        setFeedStatus(status)
      },
      refresh: () => {
        void refreshBots()
      }
    })
  }

  return {
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {}
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    start,
    stop,
    refreshAll,
    refreshBots,
    refreshCatalog,
    refreshDesktop,
    assignSession,
    removeSessions,
    pruneMappings,
    setGuideSeen,
    bindBot,
    unbindBot,
    answerApproval,
    handleFeedEvent,
    setFeedStatus,
    botSessionMap() {
      const bots = snapshot.bots.value?.bots
      return buildBotSessionMap({
        bots: Array.isArray(bots) ? bots : [],
        mappings: snapshot.desktop.sessions
      })
    },
    botStatus(botId) {
      const work = snapshot.bots.value?.work ?? {}
      const approvals = Array.isArray(work.approvals) ? work.approvals : []
      return botStatusOf(botId, work, approvals)
    }
  }
}