// PengBao addition (2026-12): pure model for scheduled task views and the
// sleep/offline explanation shown in the schedules panel.
import { resolveMessage } from './locales.js'

export const SCHEDULE_SLEEP_HINT_KEY = 'schedule.sleepHint'

const MAX_EVERY_MINUTES = 7 * 24 * 60
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/u
const STATES = Object.freeze(['scheduled', 'overdue', 'paused', 'finished', 'unknown'])
const STATE_SET = new Set(STATES)
const TONES = Object.freeze({
  scheduled: 'ok',
  overdue: 'warn',
  paused: 'muted',
  finished: 'muted',
  unknown: 'muted'
})

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function numericValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim())
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function defaultTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (typeof zone === 'string' && zone.trim() !== '') return zone.trim()
  } catch {
    // Fall through to UTC.
  }
  return 'UTC'
}

function normalizeWeekdays(value) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(',')
      : []
  const days = []
  for (const entry of raw) {
    const day = Number(typeof entry === 'string' ? entry.trim() : entry)
    if (Number.isInteger(day) && day >= 1 && day <= 7 && !days.includes(day)) days.push(day)
  }
  days.sort((left, right) => left - right)
  return days
}

function stateOf(task) {
  const explicit = firstString(task.state)
  if (STATE_SET.has(explicit)) return explicit
  if (task.overdue === true) return 'overdue'
  const status = firstString(task.status).toLowerCase()
  if (status === 'paused' || status === 'stopped') return 'paused'
  if (status === 'finished' || status === 'done' || status === 'completed' || status === 'cancelled' || status === 'canceled') {
    return 'finished'
  }
  if (status === 'overdue' || status === 'due') return 'overdue'
  if (status === 'active' || status === 'scheduled' || status === 'pending' || status === 'queued') return 'scheduled'
  return 'unknown'
}

function normalizeTask(task, index) {
  if (!isObject(task)) return null
  const id = firstString(task.id) || `#${index + 1}`
  const normalized = {
    id,
    sessionId: firstString(task.sessionId),
    ownerName: firstString(task.ownerName, task.botName, task.roomName, task.owner),
    title: firstString(task.title, task.name, id),
    prompt: typeof task.prompt === 'string' ? task.prompt : '',
    kind: firstString(task.kind),
    status: firstString(task.status),
    state: stateOf(task),
    scheduledAt: firstString(task.scheduledAt, task.at, task.nextRunAt),
    updatedAt: typeof task.updatedAt === 'string'
      ? task.updatedAt
      : typeof task.updatedAt === 'number' && Number.isFinite(task.updatedAt)
        ? task.updatedAt
        : ''
  }
  const botId = firstString(task.botId)
  if (botId !== '') normalized.botId = botId
  const roomId = firstString(task.roomId)
  if (roomId !== '') normalized.roomId = roomId
  const time = firstString(task.time)
  if (time !== '') normalized.time = time
  const timeZone = firstString(task.timeZone, task.time_zone)
  if (timeZone !== '') normalized.timeZone = timeZone
  const weekdays = normalizeWeekdays(task.weekdays)
  if (weekdays.length > 0) normalized.weekdays = weekdays
  let everySeconds = numericValue(task.everySeconds ?? task.every_seconds)
  const minutes = numericValue(task.minutes)
  if ((everySeconds === undefined || everySeconds <= 0) && minutes !== undefined && minutes > 0) {
    everySeconds = minutes * 60
  }
  if (everySeconds !== undefined && everySeconds > 0) normalized.everySeconds = everySeconds
  return normalized
}

/**
 * Normalize a `schedules` endpoint response into the panel view shape. Never
 * throws on malformed input; missing states are derived from `status` and the
 * overdue flag; script task payloads are never exposed to the renderer.
 */
export function schedulesViewOf(value) {
  const source = isObject(value) ? value : {}
  const tasks = []
  for (const [index, task] of (Array.isArray(source.tasks) ? source.tasks : []).entries()) {
    const normalized = normalizeTask(task, index)
    if (normalized !== null) tasks.push(normalized)
  }
  const available = source.available === true
  return {
    available,
    canPause: available && source.canPause !== false,
    restartRequired: source.restartRequired === true,
    canEnable: source.canEnable === true,
    reason: typeof source.reason === 'string' ? source.reason : '',
    pending: source.pending === true,
    error: typeof source.error === 'string' ? source.error : '',
    tasks
  }
}

/**
 * Select the schedules that belong to one Bot or one room. Tasks without a
 * matching owner are omitted.
 */
export function schedulesForOwner(tasks, { botId, roomId } = {}) {
  const list = Array.isArray(tasks)
    ? tasks
    : isObject(tasks) && Array.isArray(tasks.tasks)
      ? tasks.tasks
      : []
  const ownerBotId = firstString(botId)
  const ownerRoomId = firstString(roomId)
  if (ownerBotId === '' && ownerRoomId === '') return []
  return list.filter(task => {
    if (!isObject(task)) return false
    if (ownerBotId !== '' && firstString(task.botId) === ownerBotId) return true
    if (ownerRoomId !== '' && firstString(task.roomId) === ownerRoomId) return true
    return false
  })
}

export function scheduleStateLabelKey(state) {
  const normalized = STATE_SET.has(state) ? state : 'unknown'
  return `schedule.state.${normalized}`
}

export function scheduleStateTone(state) {
  return TONES[state] ?? 'muted'
}

/**
 * Validate the create form and convert it to the `schedule-create` `when`
 * payload. Returns `{ error }` with a field code when invalid.
 */
export function whenInputToPayload(input) {
  const source = isObject(input) ? input : {}
  const kind = firstString(source.kind)
  const timeZone = firstString(source.timeZone) || defaultTimeZone()

  if (kind === 'daily' || kind === 'weekly') {
    const time = firstString(source.time)
    if (!TIME_RE.test(time)) return { error: 'time' }
    if (kind === 'daily') return { kind: 'daily', time, timeZone }
    const weekdays = normalizeWeekdays(source.weekdays)
    if (weekdays.length === 0) return { error: 'weekdays' }
    return { kind: 'weekly', time, weekdays, timeZone }
  }

  if (kind === 'every') {
    const minutes = numericValue(source.minutes)
    if (minutes === undefined || !Number.isInteger(minutes) || minutes < 1 || minutes > MAX_EVERY_MINUTES) {
      return { error: 'minutes' }
    }
    return { kind: 'every', minutes }
  }

  if (kind === 'at') {
    const raw = firstString(source.at)
    if (raw === '') return { error: 'at' }
    const date = new Date(raw)
    const timestamp = date.getTime()
    const nowMs = numericValue(source.now)
    if (!Number.isFinite(timestamp) || timestamp <= (nowMs ?? Date.now())) return { error: 'at' }
    return { kind: 'at', at: date.toISOString() }
  }

  return { error: 'time' }
}

function formatInZone(value, timeZone) {
  const raw = firstString(value)
  if (raw === '') return ''
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  try {
    const options = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      ...(timeZone !== '' ? { timeZone } : {})
    }
    const parts = new Intl.DateTimeFormat('en-US', options).formatToParts(date)
    const map = {}
    for (const part of parts) map[part.type] = part.value
    const hour = map.hour === '24' ? '00' : map.hour
    if (!map.year || !map.month || !map.day || hour === undefined || map.minute === undefined) return raw
    return `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}`
  } catch {
    if (timeZone !== '') return formatInZone(raw, '')
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

// DSH stores clock tasks with seconds (`09:00:00`); summaries show HH:MM.
function clockText(value) {
  const text = firstString(value)
  const match = /^(\d{1,2}):(\d{2})/u.exec(text)
  if (!match) return text
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

/**
 * Localized summary of a schedule's frequency, rendered with the task's own
 * time zone (for example `每天 09:00`, `每周一三五 09:00`, `每 30 分钟`,
 * `2026-12-25 10:00`, or the English equivalents). `options.t` is the caller's
 * translator and `options.locale` selects weekday labels/joining.
 */
export function formatScheduleSummary(task, options = {}) {
  if (!isObject(task)) return ''
  const locale = firstString(options?.locale) || 'zh'
  const zh = /^zh/iu.test(locale)
  const tr = typeof options?.t === 'function'
    ? (key, params) => {
        try {
          const value = options.t(key, params)
          if (typeof value === 'string' && value !== '' && value !== key) return value
        } catch {
          // Fall through to the bundled dictionaries.
        }
        return resolveMessage(locale, key, params)
      }
    : (key, params) => resolveMessage(locale, key, params)
  const kind = firstString(task.kind)
  const timeZone = firstString(task.timeZone, task.time_zone)
  const scheduled = firstString(task.scheduledAt, task.at)
  const timeText = clockText(firstString(task.time))
  const scheduledClock = scheduled !== '' ? clockText(formatInZone(scheduled, timeZone).slice(11)) : ''

  if (kind === 'daily') {
    const time = timeText || scheduledClock
    return time !== '' ? tr('schedule.summary.daily', { time }) : tr('schedule.summary.dailyNoTime')
  }
  if (kind === 'weekly') {
    const time = timeText || scheduledClock
    const days = normalizeWeekdays(task.weekdays)
      .map(day => tr(`schedule.weekday.${day}`))
      .join(zh ? '' : ', ')
    if (days !== '') return time !== '' ? tr('schedule.summary.weekly', { days, time }) : tr('schedule.summary.weeklyNoTime', { days })
    return time !== '' ? tr('schedule.summary.weeklyNoDays', { time }) : tr('schedule.summary.weeklyNoDaysNoTime')
  }
  if (kind === 'every') {
    const seconds = numericValue(task.everySeconds)
    if (seconds !== undefined && seconds > 0) {
      if (seconds % 60 === 0) return tr('schedule.summary.everyMinutes', { n: seconds / 60 })
      return tr('schedule.summary.everySeconds', { n: seconds })
    }
    const minutes = numericValue(task.minutes)
    if (minutes !== undefined && minutes > 0) return tr('schedule.summary.everyMinutes', { n: minutes })
    return tr('schedule.summary.interval')
  }
  if (kind === 'at') {
    return formatInZone(scheduled, timeZone)
  }
  return formatInZone(scheduled, timeZone)
}