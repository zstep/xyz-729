// PengBao addition (2026-12): desktop notice prefs, classification, targets and
// the deduplicating system-notification controller for the Bot feed.

export const NOTICE_PREFS_KEY = 'pengbao.bot.notify'

const UPDATE_NOTICE_KINDS = new Set(['group', 'done', 'message'])

const DEFAULT_PREFS = Object.freeze({ enabled: true, includeUpdates: true })
const BODY_MAX_CHARS = 180

function normalizePrefs(raw) {
  const source = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_PREFS.enabled,
    includeUpdates: typeof source.includeUpdates === 'boolean' ? source.includeUpdates : DEFAULT_PREFS.includeUpdates
  }
}

export function readNoticePrefs(storage) {
  if (storage === null || storage === undefined || typeof storage.getItem !== 'function') {
    return { ...DEFAULT_PREFS }
  }
  try {
    const raw = storage.getItem(NOTICE_PREFS_KEY)
    if (typeof raw !== 'string' || raw.trim() === '') return { ...DEFAULT_PREFS }
    return normalizePrefs(JSON.parse(raw))
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

export function writeNoticePrefs(storage, prefs) {
  if (storage === null || storage === undefined || typeof storage.setItem !== 'function') return false
  try {
    storage.setItem(NOTICE_PREFS_KEY, JSON.stringify(normalizePrefs(prefs)))
    return true
  } catch {
    return false
  }
}

export function noticeKindOf(notice) {
  const kind = notice !== null && typeof notice === 'object' ? notice.kind : undefined
  if (UPDATE_NOTICE_KINDS.has(kind)) return 'update'
  return 'urgent'
}

function entryOf(state, key, id) {
  if (state === null || typeof state !== 'object') return undefined
  const container = state[key]
  if (Array.isArray(container)) {
    return container.find(item => item !== null && typeof item === 'object' && item.id === id)
  }
  if (container !== null && typeof container === 'object' && Object.prototype.hasOwnProperty.call(container, id)) {
    return container[id]
  }
  return undefined
}

export function noticeTarget(notice, state = {}) {
  if (notice === null || typeof notice !== 'object') return null
  const roomId = typeof notice.roomId === 'string' && notice.roomId !== '' ? notice.roomId : ''
  if (roomId !== '' && entryOf(state, 'rooms', roomId) !== undefined) {
    return { kind: 'room', roomId }
  }
  const botId = typeof notice.botId === 'string' && notice.botId !== '' ? notice.botId : ''
  if (botId !== '' && entryOf(state, 'bots', botId) !== undefined) {
    return { kind: 'bot', botId }
  }
  return null
}

function bootOf(event, data) {
  const sources = []
  if (data !== null && typeof data === 'object') {
    sources.push(data, data.value, data.data)
  }
  if (event !== null && typeof event === 'object') {
    sources.push(event, event.value, event.data)
  }
  for (const source of sources) {
    if (source === null || typeof source !== 'object') continue
    if (typeof source.boot === 'string' && source.boot !== '') return source.boot
    if (typeof source.boot === 'number' && Number.isFinite(source.boot)) return String(source.boot)
  }
  return undefined
}

function eventNameOf(event) {
  if (typeof event === 'string') return event
  if (event !== null && typeof event === 'object') {
    if (typeof event.event === 'string') return event.event
    if (typeof event.type === 'string') return event.type
  }
  return ''
}

function titleOf(notice, state, t) {
  const roomTitle = typeof notice.title === 'string' ? notice.title.trim() : ''
  const botName = typeof notice.name === 'string' ? notice.name.trim() : ''
  let name = ''
  if (roomTitle !== '' && botName !== '' && roomTitle !== botName) name = `${roomTitle} · ${botName}`
  else name = roomTitle || botName
  if (name === '') {
    const target = noticeTarget(notice, state)
    const entry = target === null
      ? undefined
      : entryOf(state, target.kind === 'room' ? 'rooms' : 'bots', target.kind === 'room' ? target.roomId : target.botId)
    if (entry !== undefined && typeof entry.name === 'string' && entry.name.trim() !== '') {
      name = entry.name.trim()
    }
  }
  if (name !== '') return name
  const noticeKind = typeof notice.kind === 'string' && notice.kind !== '' ? notice.kind : 'alert'
  const key = `notify.title.${noticeKind}`
  if (typeof t === 'function') {
    try {
      const translated = t(key)
      if (typeof translated === 'string' && translated.trim() !== '') return translated
    } catch {
      // Fall through to a readable key.
    }
  }
  return key
}

function bodyOf(notice) {
  const text = typeof notice.text === 'string' ? notice.text : ''
  return text.length > BODY_MAX_CHARS ? text.slice(0, BODY_MAX_CHARS) : text
}

export function createNoticeController({
  notify,
  prefsStorage,
  t,
  getState,
  onOpenTarget,
  now = () => Date.now(),
  visibility = () => (typeof document !== 'undefined' && document.visibilityState === 'hidden')
} = {}) {
  void now
  let boot
  let lastSeq = 0
  const seen = new Set()

  function stateSnapshot() {
    try {
      const state = typeof getState === 'function' ? getState() : {}
      return state !== null && typeof state === 'object' ? state : {}
    } catch {
      return {}
    }
  }

  function isHidden() {
    try {
      const value = typeof visibility === 'function' ? visibility() : false
      if (typeof value === 'string') return value === 'hidden'
      return value === true
    } catch {
      return false
    }
  }

  function handle(event, data) {
    let payload = data
    if (payload === undefined && event !== null && typeof event === 'object') payload = event.data
    const name = eventNameOf(event)

    if (name === 'hello') {
      const nextBoot = bootOf(event, payload)
      if (nextBoot !== undefined && nextBoot !== boot) {
        boot = nextBoot
        seen.clear()
        lastSeq = 0
      }
      return false
    }
    if (name !== 'notice') return false
    if (payload === null || typeof payload !== 'object') return false

    const seq = payload.seq
    if (typeof seq !== 'number' || !Number.isInteger(seq) || seq <= 0) return false
    if (seen.has(seq)) return false
    seen.add(seq)
    if (seq > lastSeq) lastSeq = seq

    const prefs = readNoticePrefs(prefsStorage)
    if (prefs.enabled === false) return false

    const kind = noticeKindOf(payload)
    if (kind === 'update') {
      if (prefs.includeUpdates === false) return false
      if (!isHidden()) return false
      if (payload.botId === undefined && payload.roomId === undefined) return false
    }

    const state = stateSnapshot()
    const title = titleOf(payload, state, t)
    const body = bodyOf(payload)
    const onClick = () => {
      try {
        if (typeof onOpenTarget === 'function') onOpenTarget(noticeTarget(payload, stateSnapshot()))
      } catch {
        // Opening a target from a notification must never throw.
      }
    }
    if (typeof notify !== 'function') return false
    try {
      notify({ title, body, tag: `pengbao-bot-notice-${seq}`, onClick })
      return true
    } catch {
      return false
    }
  }

  return { handle }
}