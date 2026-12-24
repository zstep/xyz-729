// Bot session ids are hidden from the DSH session list while the Bot list is
// rendered by the UI plugin. The shell owns the filter registration because
// DSH's uiWorkspace.registerSessionFilter is single-instance and the
// workbenches plugin already occupies it (see phase4 spike F1).

function nonEmptyString(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function addPartIds(ids, list) {
  if (!Array.isArray(list)) return
  for (const part of list) {
    if (typeof part === 'string') {
      const id = nonEmptyString(part)
      if (id !== undefined) ids.add(id)
    } else if (part !== null && typeof part === 'object') {
      const id = nonEmptyString(part.sessionId) ?? nonEmptyString(part.id)
      if (id !== undefined) ids.add(id)
    }
  }
}

function addEntryIds(ids, entry) {
  if (entry === null || typeof entry !== 'object') return
  const sessionId = nonEmptyString(entry.sessionId)
  if (sessionId !== undefined) ids.add(sessionId)
  addPartIds(ids, entry.parts)
}

/**
 * Extract every session id owned by a Bot or room from an `/api/bot state`
 * payload. Mirrors what the UI plugin publishes from `roster`
 * (`bots[].sessionId/parts`, `rooms[].sessionId/parts`).
 */
export function collectBotSessionIdsFromState(state) {
  const ids = new Set()
  if (state === null || typeof state !== 'object') return ids
  const bots = Array.isArray(state.bots) ? state.bots : Array.isArray(state.value?.bots) ? state.value.bots : []
  const rooms = Array.isArray(state.rooms) ? state.rooms : Array.isArray(state.value?.rooms) ? state.value.rooms : []
  for (const bot of bots) addEntryIds(ids, bot)
  for (const room of rooms) addEntryIds(ids, room)
  return ids
}

export function normalizeBotSessionIds(input) {
  const ids = new Set()
  if (input === null || input === undefined) return ids
  const values = typeof input === 'string'
    ? [input]
    : typeof input[Symbol.iterator] === 'function'
      ? input
      : []
  for (const value of values) {
    const id = nonEmptyString(value)
    if (id !== undefined) ids.add(id)
  }
  return ids
}

function sameSet(left, right) {
  if (left === right) return true
  if (left.size !== right.size) return false
  for (const value of left) {
    if (!right.has(value)) return false
  }
  return true
}

/**
 * Shared id store for the shell. `subscribe` feeds both the mode service and
 * the uiWorkspace/workbenches filter refresh.
 */
export function createBotSessionScope() {
  let ids = new Set()
  let uiPublished = false
  let inFlight = null
  const listeners = new Set()

  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Filter subscribers must not prevent later subscribers from running.
      }
    }
  }

  const has = id => typeof id === 'string' && ids.has(id)
  const isVisible = id => !has(id)
  const subscribe = listener => {
    if (typeof listener !== 'function') return () => {}
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  const setIds = (next, { source = 'ui' } = {}) => {
    if (source !== 'ui' && uiPublished) return false
    if (source === 'ui') uiPublished = true
    const normalized = next instanceof Set ? new Set(next) : normalizeBotSessionIds(next)
    if (sameSet(ids, normalized)) return false
    ids = normalized
    notify()
    return true
  }
  const refreshFromState = runtime => {
    if (uiPublished) return Promise.resolve(false)
    if (!runtime || typeof runtime.state !== 'function') return Promise.resolve(false)
    if (inFlight !== null) return inFlight
    inFlight = Promise.resolve()
      .then(() => runtime.state())
      .then(state => {
        inFlight = null
        if (uiPublished) return false
        return setIds(collectBotSessionIdsFromState(state), { source: 'fallback' })
      })
      .catch(() => {
        inFlight = null
        return false
      })
    return inFlight
  }
  const dispose = () => {
    listeners.clear()
    inFlight = null
  }

  return {
    getIds: () => ids,
    getSnapshot: () => ids,
    has,
    isVisible,
    isUiPublished: () => uiPublished,
    subscribe,
    setIds,
    refreshFromState,
    dispose
  }
}

function publishWorkbenchesFilterRefresh(workbenches, override) {
  if (typeof override === 'function') {
    try {
      override()
      return
    } catch {
      // Fall through to the service hooks.
    }
  }
  if (!workbenches) return
  for (const method of ['refreshSessionVisibility', 'refreshSessionFilter', 'publish']) {
    if (typeof workbenches[method] === 'function') {
      try {
        workbenches[method]()
        return
      } catch {
        // Try the next refresh hook.
      }
    }
  }
}

/**
 * Attach the Bot session filter. Prefers the workbenches service's composed
 * filter (F1) and falls back to uiWorkspace.registerSessionFilter when the
 * workbenches service is absent. A second registration never throws: some
 * hosts may already own the single DSH filter slot.
 */
export function attachBotSessionFilter(scope, { workbenches = null, uiWorkspace = null, refreshSessionFilter } = {}) {
  const filter = sessionId => !scope.has(sessionId)
  let disposed = false
  let disposeFilter = null
  let disposeRefresh = null

  const cleanup = () => {
    if (disposed) return
    disposed = true
    if (typeof disposeRefresh === 'function') {
      try {
        disposeRefresh()
      } catch {
        // Ignore cleanup failures.
      }
    }
    if (typeof disposeFilter === 'function') {
      try {
        disposeFilter()
      } catch {
        // Ignore cleanup failures.
      }
    }
  }

  if (workbenches && typeof workbenches.addSessionFilter === 'function') {
    try {
      const off = workbenches.addSessionFilter(filter)
      disposeFilter = typeof off === 'function' ? off : null
      disposeRefresh = scope.subscribe(() => publishWorkbenchesFilterRefresh(workbenches, refreshSessionFilter))
      return { mode: 'workbenches', filter, dispose: cleanup }
    } catch {
      // Fall through to setExternalSessionFilter / uiWorkspace.
    }
  }
  if (workbenches && typeof workbenches.setExternalSessionFilter === 'function') {
    try {
      const off = workbenches.setExternalSessionFilter(filter)
      disposeFilter = typeof off === 'function' ? off : null
      disposeRefresh = scope.subscribe(() => publishWorkbenchesFilterRefresh(workbenches, refreshSessionFilter))
      return { mode: 'workbenches', filter, dispose: cleanup }
    } catch {
      // Fall through to uiWorkspace.
    }
  }
  if (uiWorkspace && typeof uiWorkspace.registerSessionFilter === 'function') {
    try {
      const off = uiWorkspace.registerSessionFilter(filter, listener => scope.subscribe(listener))
      disposeFilter = typeof off === 'function' ? off : null
      return { mode: 'uiWorkspace', filter, dispose: cleanup }
    } catch {
      // A filter already registered on this uiWorkspace is not fatal; the
      // shell keeps working without hiding Bot sessions.
      return { mode: 'unavailable', filter, dispose: cleanup }
    }
  }
  return { mode: 'none', filter, dispose: cleanup }
}
