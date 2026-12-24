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
      bindings: {},
      templates: []
    },
    feedStatus: readFeedStatus(feed)
  }
}

export function createBotsStore({ runtime, feed, api, notifier } = {}) {
  let snapshot = initialSnapshot(feed)
  const listeners = new Set()
  let started = false
  let debounceTimer = null
  let botsSeq = 0
  let catalogSeq = 0
  let desktopSeq = 0
  let notifying = false
  const feedEventListeners = new Set()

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
      api.bindings(),
      api.templates()
    ])
    if (seq !== desktopSeq) return
    const [bindingsResult, templatesResult] = results
    const failures = results.filter(result => result.status === 'rejected')
    update(prev => {
      const next = { ...prev.desktop, status: failures.length > 0 ? 'error' : 'ready' }
      delete next.error
      if (failures.length > 0) next.error = errorText(failures[0].reason)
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

  function emitFeedEvent(event, data) {
    for (const listener of [...feedEventListeners]) {
      try {
        listener(event, data)
      } catch {
        // Feed event subscribers must not break the store.
      }
    }
  }

  function onFeedEvent(listener) {
    if (typeof listener !== 'function') return () => {}
    feedEventListeners.add(listener)
    return () => {
      feedEventListeners.delete(listener)
    }
  }

  function handleFeedEvent(event, data) {
    emitFeedEvent(event, data)
    // `hello` only carries the connection boot; subscribers use it to reset
    // notice dedupe without triggering a refresh.
    if (event === 'hello') return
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
    feedEventListeners.clear()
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
    bindBot,
    unbindBot,
    onFeedEvent,
    handleFeedEvent,
    setFeedStatus
  }
}
