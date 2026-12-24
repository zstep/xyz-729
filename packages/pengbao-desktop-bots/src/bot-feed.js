// `message` is never coalesced: the feed carries schedule reminder delivery
// markers on it, and a following `live` event must not replace it before it is
// delivered (the store has its own refresh debounce).
const MERGED_EVENTS = new Set(['revision', 'live', 'send-confirmed'])
const MERGE_WINDOW_MS = 300
const SSE_RETRY_MS = 30_000

function parseFrame(raw) {
  if (!raw) return null
  let event = 'message'
  let id
  const dataLines = []
  let hasField = false
  for (const line of raw.split(/\r?\n/)) {
    if (line === '' || line.startsWith(':')) continue
    const colon = line.indexOf(':')
    const field = colon === -1 ? line : line.slice(0, colon)
    let value = colon === -1 ? '' : line.slice(colon + 1)
    if (value.startsWith(' ')) value = value.slice(1)
    if (field === 'event') {
      event = value === '' ? 'message' : value
      hasField = true
    } else if (field === 'data') {
      dataLines.push(value)
      hasField = true
    } else if (field === 'id') {
      if (value !== '') id = value
      hasField = true
    }
  }
  if (!hasField) return null
  return {
    ...(id !== undefined ? { id } : {}),
    event,
    data: dataLines.join('\n')
  }
}

export function parseSseFrames(buffer) {
  const text = typeof buffer === 'string' ? buffer : String(buffer ?? '')
  const frames = []
  let rest = text
  const delimiter = /\r?\n\r?\n/
  while (true) {
    const match = delimiter.exec(rest)
    if (!match) break
    const raw = rest.slice(0, match.index)
    rest = rest.slice(match.index + match[0].length)
    const frame = parseFrame(raw)
    if (frame) frames.push(frame)
  }
  return { frames, rest }
}

function parseData(raw) {
  if (typeof raw !== 'string') return raw
  if (raw.trim() === '') return ''
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export function createBotFeed({
  fetchImpl = globalThis.fetch,
  url = '/api/bot/feed',
  onEvent,
  onStatus,
  refresh,
  pollMs = 2000,
  hiddenPollMs = 15_000,
  helloTimeoutMs = 5000,
  reconnectMs = 1000
} = {}) {
  let state = 'idle'
  let stopped = true
  let mode = 'sse'
  let connection = 0
  let controller = null
  let helloTimer = null
  let reconnectTimer = null
  let pollTimer = null
  let retryTimer = null
  let mergeTimer = null
  let pendingEvent = null
  let lastPollAt = 0
  let handlers = { onEvent, onStatus, refresh }

  const emitStatus = next => {
    if (state === next) return
    state = next
    try {
      handlers.onStatus?.(next)
    } catch {
      // Status observers must not break the feed.
    }
  }

  const invoke = (fn, ...args) => {
    if (typeof fn !== 'function') return
    try {
      const result = fn(...args)
      if (result !== null && typeof result === 'object' && typeof result.then === 'function') {
        result.catch(() => {})
      }
    } catch {
      // Observer failures are ignored by the feed.
    }
  }

  const clearHello = () => {
    if (helloTimer !== null) {
      clearTimeout(helloTimer)
      helloTimer = null
    }
  }
  const clearReconnect = () => {
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
  }
  const clearMerge = () => {
    if (mergeTimer !== null) {
      clearTimeout(mergeTimer)
      mergeTimer = null
    }
    pendingEvent = null
  }
  const clearPolling = () => {
    if (pollTimer !== null) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    if (retryTimer !== null) {
      clearInterval(retryTimer)
      retryTimer = null
    }
  }
  const abortController = () => {
    if (controller !== null) {
      try {
        controller.abort()
      } catch {
        // Already aborted.
      }
      controller = null
    }
  }

  const deliver = frame => {
    const event = frame.event || 'message'
    const data = parseData(frame.data)
    if (MERGED_EVENTS.has(event)) {
      pendingEvent = { event, data }
      if (mergeTimer === null) {
        mergeTimer = setTimeout(() => {
          mergeTimer = null
          const pending = pendingEvent
          pendingEvent = null
          if (stopped || pending === null) return
          invoke(handlers.onEvent, pending.event, pending.data)
        }, MERGE_WINDOW_MS)
      }
      return
    }
    invoke(handlers.onEvent, event, data)
  }

  const pollTick = () => {
    if (stopped || mode !== 'polling') return
    const nowMs = Date.now()
    // A hidden window still polls at a lower frequency: the store only learns
    // about new pending items and finished runs by refreshing, and desktop
    // notifications are raised only while hidden.
    if (globalThis.document?.hidden === true && nowMs - lastPollAt < hiddenPollMs) return
    lastPollAt = nowMs
    invoke(handlers.refresh)
  }

  const retryTick = () => {
    if (stopped || mode !== 'polling') return
    connect()
  }

  const enterPolling = () => {
    if (stopped) return
    if (mode !== 'polling') {
      mode = 'polling'
      lastPollAt = Date.now()
      emitStatus('polling')
    }
    if (pollTimer === null) pollTimer = setInterval(pollTick, pollMs)
    if (retryTimer === null) retryTimer = setInterval(retryTick, SSE_RETRY_MS)
  }

  const markStreaming = () => {
    clearHello()
    if (mode === 'polling') clearPolling()
    mode = 'sse'
    emitStatus('streaming')
  }

  const scheduleReconnect = () => {
    if (stopped) return
    clearHello()
    connection += 1
    emitStatus('connecting')
    clearReconnect()
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (stopped) return
      connect()
    }, reconnectMs)
  }

  function connect() {
    if (stopped) return
    const id = ++connection
    clearHello()
    clearReconnect()
    abortController()
    const ac = new AbortController()
    controller = ac
    let helloSeen = false
    let streamOpened = false
    helloTimer = setTimeout(() => {
      helloTimer = null
      if (stopped || id !== connection || helloSeen) return
      connection += 1
      try {
        ac.abort()
      } catch {
        // Already aborted.
      }
      if (controller === ac) controller = null
      enterPolling()
    }, helloTimeoutMs)
    const run = async () => {
      try {
        const response = await fetchImpl(url, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'text/event-stream' },
          signal: ac.signal
        })
        if (stopped || id !== connection) return
        if (!response || response.ok === false || !response.body || typeof response.body.getReader !== 'function') {
          throw new Error('Bot feed stream is unavailable.')
        }
        streamOpened = true
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (true) {
          const { done, value } = await reader.read()
          if (stopped || id !== connection) {
            try {
              await reader.cancel()
            } catch {
              // Already closed.
            }
            return
          }
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const parsed = parseSseFrames(buffer)
          buffer = parsed.rest
          for (const frame of parsed.frames) {
            if (stopped || id !== connection) return
            if (frame.event === 'hello') {
              if (helloSeen) continue
              helloSeen = true
              markStreaming()
              invoke(handlers.onEvent, 'hello', parseData(frame.data))
              continue
            }
            deliver(frame)
          }
        }
        if (stopped || id !== connection) return
        if (mode === 'polling' && !helloSeen) return
        if (!helloSeen) {
          enterPolling()
          return
        }
        scheduleReconnect()
      } catch {
        if (stopped || id !== connection) return
        if (ac.signal.aborted && mode === 'polling') return
        clearHello()
        if (mode === 'polling' && !helloSeen) return
        if (streamOpened || helloSeen) scheduleReconnect()
        else enterPolling()
      }
    }
    run().catch(() => {})
  }

  function start() {
    if (!stopped) return
    stopped = false
    mode = 'sse'
    clearHello()
    clearReconnect()
    clearPolling()
    clearMerge()
    emitStatus('connecting')
    connect()
  }

  function stop() {
    stopped = true
    connection += 1
    clearHello()
    clearReconnect()
    clearPolling()
    clearMerge()
    abortController()
    mode = 'sse'
    state = 'stopped'
  }

  return {
    start,
    stop,
    status() {
      return state
    },
    setHandlers(next = {}) {
      handlers = { ...handlers, ...next }
    }
  }
}