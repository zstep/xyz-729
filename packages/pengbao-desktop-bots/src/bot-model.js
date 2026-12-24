import { buildRoomSessionMap } from './group-model.js'

const HISTORY_BUCKETS = ['today', 'yesterday', 'week', 'earlier']

function stringId(value) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

function mappingBotId(value) {
  if (typeof value === 'string') return value === '' ? undefined : value
  if (value !== null && typeof value === 'object' && typeof value.botId === 'string' && value.botId !== '') {
    return value.botId
  }
  return undefined
}

function botSessionIds(bot) {
  const ids = []
  const current = stringId(bot?.sessionId)
  if (current !== undefined) ids.push(current)
  if (Array.isArray(bot?.parts)) {
    for (const part of bot.parts) {
      if (typeof part === 'string' && part !== '') ids.push(part)
      else if (part !== null && typeof part === 'object') {
        const partId = stringId(part.sessionId)
        if (partId !== undefined) ids.push(partId)
      }
    }
  }
  return ids
}

export function buildBotSessionMap({ bots = [], mappings = {} } = {}) {
  const map = new Map()
  if (mappings instanceof Map) {
    for (const [sessionId, value] of mappings) {
      const id = stringId(sessionId)
      const botId = mappingBotId(value)
      if (id !== undefined && botId !== undefined) map.set(id, botId)
    }
  } else if (mappings !== null && typeof mappings === 'object') {
    for (const [sessionId, value] of Object.entries(mappings)) {
      const id = stringId(sessionId)
      const botId = mappingBotId(value)
      if (id !== undefined && botId !== undefined) map.set(id, botId)
    }
  }
  for (const bot of Array.isArray(bots) ? bots : []) {
    const botId = stringId(bot?.id)
    if (botId === undefined) continue
    for (const sessionId of botSessionIds(bot)) map.set(sessionId, botId)
  }
  return {
    map,
    botOf(sessionId) {
      return typeof sessionId === 'string' ? map.get(sessionId) : undefined
    },
    isBotSession(sessionId) {
      return typeof sessionId === 'string' && map.has(sessionId)
    }
  }
}

/**
 * Resolve a Bot's display status.
 *
 * Canonical return shape (confirmed with the coordinator):
 * `{ status: 'approval' | 'running' | 'idle', tool?, said? }`.
 * Task 10/11 read `.status` for badges/status dots; when `.status === 'running'`
 * use `.tool` or `.said` for the `工作中 · <tool/said>` detail text.
 */
export function botStatusOf(botId, work, approvals) {
  if (Array.isArray(approvals) && approvals.some(item => item !== null && typeof item === 'object' && item.botId === botId)) {
    return { status: 'approval' }
  }
  const active = work !== null && typeof work === 'object' && work.bots !== null && typeof work.bots === 'object'
    ? work.bots[botId]
    : undefined
  if (active !== undefined && active !== null) {
    const detail = { status: 'running' }
    if (typeof active.tool === 'string' && active.tool !== '') detail.tool = active.tool
    if (typeof active.said === 'string' && active.said !== '') detail.said = active.said
    return detail
  }
  return { status: 'idle' }
}

function createBotLookup(botSessionMap) {
  if (botSessionMap !== null && typeof botSessionMap === 'object' && typeof botSessionMap.botOf === 'function') {
    return sessionId => botSessionMap.botOf(sessionId)
  }
  if (botSessionMap instanceof Map) return sessionId => botSessionMap.get(sessionId)
  if (botSessionMap !== null && typeof botSessionMap === 'object') {
    return sessionId => mappingBotId(botSessionMap[sessionId])
  }
  return () => undefined
}

function orderedBots(bots, mainBotId) {
  const list = (Array.isArray(bots) ? bots : []).filter(bot => bot !== null && typeof bot === 'object' && stringId(bot.id) !== undefined)
  const mainId = stringId(mainBotId)
  let index = mainId === undefined ? -1 : list.findIndex(bot => bot.id === mainId)
  if (index < 0) {
    index = list.findIndex(bot => bot.isMain === true || bot.main === true || bot.role === '主理 Bot')
  }
  if (index <= 0) return list
  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)]
}

function resolveNow(now) {
  if (typeof now === 'function') {
    const value = now()
    return typeof value === 'number' && Number.isFinite(value) ? value : Date.now()
  }
  if (now instanceof Date) return now.getTime()
  if (typeof now === 'number' && Number.isFinite(now)) return now
  return Date.now()
}

function timeBucket(timestamp, boundaries) {
  if (timestamp >= boundaries.today) return 'today'
  if (timestamp >= boundaries.yesterday) return 'yesterday'
  if (timestamp >= boundaries.week) return 'week'
  return 'earlier'
}

function createBotGroups(bots, mainBotId) {
  const order = []
  const byId = new Map()
  for (const bot of orderedBots(bots, mainBotId)) {
    if (byId.has(bot.id)) continue
    const group = { bot, items: [] }
    byId.set(bot.id, group)
    order.push(group)
  }
  return { order, byId }
}

export function groupSessionsByBot({ items, botSessionMap, bots, rooms = [], now, t, mainBotId } = {}) {
  void t
  const lookup = createBotLookup(botSessionMap)
  const roomMap = buildRoomSessionMap({ rooms }).map
  const { order, byId } = createBotGroups(bots, mainBotId)
  const nowMs = resolveNow(now)
  const current = new Date(nowMs)
  const year = current.getFullYear()
  const month = current.getMonth()
  const date = current.getDate()
  const boundaries = {
    today: new Date(year, month, date).getTime(),
    yesterday: new Date(year, month, date - 1).getTime(),
    week: new Date(year, month, date - 6).getTime()
  }
  const buckets = {
    today: [],
    yesterday: [],
    week: [],
    earlier: []
  }
  const sorted = []
  for (const item of Array.isArray(items) ? items : []) {
    if (item === null || typeof item !== 'object' || item.blank === true) continue
    if (roomMap.has(item.id) || roomMap.has(item.sessionId)) continue
    sorted.push(item)
  }
  sorted.sort((left, right) => {
    const a = Number(left.updatedAt)
    const b = Number(right.updatedAt)
    return (Number.isFinite(b) ? b : 0) - (Number.isFinite(a) ? a : 0)
  })
  for (const item of sorted) {
    const botId = lookup(item.id)
    const group = botId === undefined ? undefined : byId.get(botId)
    if (group !== undefined) {
      group.items.push(item)
      continue
    }
    const timestamp = Number(item.updatedAt)
    buckets[timeBucket(Number.isFinite(timestamp) ? timestamp : 0, boundaries)].push(item)
  }
  return {
    botGroups: order.filter(group => group.items.length > 0),
    roomGroups: [],
    history: HISTORY_BUCKETS
      .map(bucket => ({ bucket, items: buckets[bucket] }))
      .filter(group => group.items.length > 0)
  }
}

export function searchResultGroups({ items, sessionsById, botSessionMap, bots, rooms = [], mainBotId } = {}) {
  void sessionsById
  const lookup = createBotLookup(botSessionMap)
  const roomMap = buildRoomSessionMap({ rooms }).map
  const { order, byId } = createBotGroups(bots, mainBotId)
  const historyItems = []
  for (const item of Array.isArray(items) ? items : []) {
    if (item === null || typeof item !== 'object') continue
    const sessionId = stringId(item.sessionId) ?? stringId(item.id)
    if (roomMap.has(sessionId) || roomMap.has(item.id)) continue
    const output = sessionId !== undefined && item.id === undefined ? { ...item, id: sessionId } : { ...item }
    const botId = sessionId === undefined ? undefined : lookup(sessionId)
    const group = botId === undefined ? undefined : byId.get(botId)
    if (group !== undefined) group.items.push(output)
    else historyItems.push(output)
  }
  return {
    botGroups: order.filter(group => group.items.length > 0),
    roomGroups: [],
    history: historyItems.length > 0 ? [{ items: historyItems }] : []
  }
}

export async function openBotConversation({ bot, ui, sessions } = {}) {
  const sessionId = stringId(bot?.sessionId)
  if (sessionId === undefined) return undefined
  if (typeof sessions?.refresh === 'function') await sessions.refresh()
  if (typeof ui?.openSession !== 'function') return undefined
  return ui.openSession(sessionId, 'explicit-session')
}
const RECOMMENDED_SUFFIX = /(?:\s*\(recommended\)|\s*[（(]推荐[）)])\s*$/iu

export function normalizeQuestionOptions(rawOptions) {
  const list = Array.isArray(rawOptions) ? rawOptions : []
  const options = []
  for (const item of list) {
    const rawLabel = typeof item === 'string'
      ? item
      : item !== null && typeof item === 'object' && typeof item.label === 'string'
        ? item.label
        : ''
    let label = rawLabel.trim()
    if (label === '') continue
    let recommended = item !== null && typeof item === 'object' && item.recommended === true
    if (RECOMMENDED_SUFFIX.test(label)) {
      recommended = true
      label = label.replace(RECOMMENDED_SUFFIX, '').trim()
    }
    if (label === '') continue
    const description = item !== null && typeof item === 'object' && typeof item.description === 'string' && item.description.trim() !== ''
      ? item.description.trim()
      : undefined
    // Keep the host's original label when display normalization changed it
    // (e.g. stripped a "(Recommended)" suffix): the host validates answers
    // against the raw labels. Re-normalizing an already normalized option
    // keeps its existing `rawLabel`.
    const originalLabel = item !== null && typeof item === 'object' && typeof item.rawLabel === 'string' && item.rawLabel !== ''
      ? item.rawLabel
      : rawLabel
    const hostLabel = originalLabel === label ? undefined : originalLabel
    options.push({
      label,
      ...(hostLabel === undefined ? {} : { rawLabel: hostLabel }),
      ...(description === undefined ? {} : { description }),
      recommended
    })
  }
  return options
    .map((option, index) => ({ option, index }))
    .sort((left, right) => (Number(right.option.recommended) - Number(left.option.recommended)) || (left.index - right.index))
    .map(entry => entry.option)
}

export function questionCardsOf(entry) {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return { questions: [] }
  if (Array.isArray(entry.questions) && entry.questions.length > 0) {
    const questions = []
    entry.questions.forEach((raw, index) => {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return
      const id = stringId(raw.id) ?? stringId(entry.id) ?? `question-${index + 1}`
      const multiSelect = raw.multiSelect !== undefined ? raw.multiSelect === true : entry.multiSelect === true
      questions.push({
        id,
        header: typeof raw.header === 'string' ? raw.header.trim() : (typeof entry.header === 'string' ? entry.header.trim() : ''),
        question: typeof raw.question === 'string' ? raw.question : (typeof raw.title === 'string' ? raw.title : ''),
        options: normalizeQuestionOptions(raw.options ?? entry.options),
        multiSelect
      })
    })
    return { questions }
  }
  const id = stringId(entry.id)
  const hasContent = id !== undefined
    || typeof entry.question === 'string'
    || typeof entry.title === 'string'
    || Array.isArray(entry.options)
  if (!hasContent) return { questions: [] }
  return {
    questions: [{
      id: id ?? 'question',
      header: typeof entry.header === 'string' ? entry.header.trim() : '',
      question: typeof entry.question === 'string' ? entry.question : (typeof entry.title === 'string' ? entry.title : ''),
      options: normalizeQuestionOptions(entry.options),
      multiSelect: entry.multiSelect === true
    }]
  }
}

function cardEntriesOf(value, fallbackKey) {
  if (Array.isArray(value)) {
    return value.map((entry, index) => {
      const key = entry !== null && typeof entry === 'object'
        ? stringId(entry.sessionId) ?? stringId(entry.botId) ?? `${fallbackKey}-${index}`
        : `${fallbackKey}-${index}`
      return [key, entry]
    })
  }
  if (value !== null && typeof value === 'object') return Object.entries(value)
  return []
}

function inboxRawItems(inbox) {
  if (inbox === null || typeof inbox !== 'object' || Array.isArray(inbox)) {
    return Array.isArray(inbox) ? inbox : []
  }
  const collected = []
  if (inbox.groups !== null && typeof inbox.groups === 'object' && !Array.isArray(inbox.groups)) {
    for (const list of Object.values(inbox.groups)) {
      if (Array.isArray(list)) collected.push(...list)
    }
  }
  if (Array.isArray(inbox.items)) collected.push(...inbox.items)
  return collected
}

const VIEW_ACTION_TYPES = new Set(['options', 'confirm', 'form', 'submit'])

function walkView(node, onNode) {
  if (node === null || node === undefined || typeof node !== 'object') return
  if (Array.isArray(node)) {
    for (const item of node) walkView(item, onNode)
    return
  }
  onNode(node)
  for (const key of ['children', 'items', 'tabs']) {
    if (Array.isArray(node[key])) {
      for (const child of node[key]) walkView(child, onNode)
    }
  }
}

function firstViewText(node, keys) {
  for (const key of keys) {
    if (typeof node?.[key] === 'string' && node[key].trim() !== '') return node[key].trim()
  }
  return ''
}

function viewOptionLabels(node) {
  const list = Array.isArray(node?.options) ? node.options : []
  const labels = []
  for (const option of list) {
    if (typeof option === 'string' && option.trim() !== '') {
      labels.push(option.trim())
      continue
    }
    if (option !== null && typeof option === 'object') {
      const label = typeof option.label === 'string' && option.label.trim() !== ''
        ? option.label.trim()
        : typeof option.value === 'string' && option.value.trim() !== '' ? option.value.trim() : ''
      if (label !== '') labels.push(label)
    }
  }
  return labels
}

function actionsFromView(view) {
  const actions = []
  walkView(view, node => {
    const type = typeof node.type === 'string' ? node.type.trim().toLowerCase() : ''
    if (!VIEW_ACTION_TYPES.has(type) || typeof node.id !== 'string' || node.id === '') return
    if (type === 'confirm') {
      // `validateViewAnswer` requires `values.confirmed` for confirm nodes; the
      // card renders both the confirm and the cancel answer for this node.
      actions.push({
        id: node.id,
        label: firstViewText(node, ['confirmLabel', 'label', 'submitLabel', 'text']),
        cancelLabel: firstViewText(node, ['cancelLabel']),
        primary: true,
        type: 'confirm'
      })
      return
    }
    if (type === 'form') {
      // Fields need typed values this card cannot collect yet; cancellation is
      // the one valid answer it can send without them.
      actions.push({
        id: node.id,
        label: firstViewText(node, ['cancelLabel']),
        primary: false,
        type: 'form',
        canceled: true
      })
      return
    }
    if (type === 'options') {
      const options = viewOptionLabels(node)
      if (options.length === 0) return
      actions.push({
        id: node.id,
        label: firstViewText(node, ['label', 'submitLabel', 'text']),
        primary: true,
        type: 'options',
        multi: node.multi === true,
        options
      })
      return
    }
    const label = firstViewText(node, ['label', 'confirmLabel', 'submitLabel', 'text'])
    actions.push({
      id: node.id,
      label: label === '' ? type : label,
      primary: actions.length === 0,
      type: 'submit'
    })
  })
  return actions
}

function bodyFromView(view) {
  const parts = []
  walkView(view, node => {
    for (const key of ['text', 'caption']) {
      if (typeof node[key] === 'string' && node[key].trim() !== '') {
        parts.push(node[key].trim())
        return
      }
    }
  })
  return parts.join('\n')
}

function normalizeViewActions(raw) {
  if (!Array.isArray(raw)) return []
  const actions = []
  for (const item of raw) {
    if (typeof item === 'string' && item.trim() !== '') {
      actions.push({ id: item.trim(), label: item.trim(), primary: actions.length === 0, type: 'submit' })
      continue
    }
    if (item === null || typeof item !== 'object') continue
    const id = stringId(item.id)
    if (id === undefined) continue
    const label = typeof item.label === 'string' && item.label.trim() !== '' ? item.label.trim() : id
    const type = typeof item.type === 'string' && item.type.trim() !== '' ? item.type.trim().toLowerCase() : 'submit'
    const action = { id, label, primary: item.primary === true, type }
    if (type === 'confirm') {
      action.confirmed = typeof item.confirmed === 'boolean' ? item.confirmed : true
      if (typeof item.cancelLabel === 'string' && item.cancelLabel.trim() !== '') action.cancelLabel = item.cancelLabel.trim()
    }
    if (type === 'form' && item.canceled === true) action.canceled = true
    if (type === 'options') {
      action.multi = item.multi === true
      action.options = viewOptionLabels(item)
    }
    actions.push(action)
  }
  return actions
}

function finiteAt(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

export function needsYouItems({ approvals = [], questions = {}, views = {}, inbox = null, bots = [] } = {}) {
  const items = []
  const botMap = buildBotSessionMap({ bots: Array.isArray(bots) ? bots : [] })
  const botIdFor = (sessionId, explicit) => stringId(explicit) ?? (typeof sessionId === 'string' ? botMap.botOf(sessionId) : undefined) ?? ''

  for (const approval of Array.isArray(approvals) ? approvals : []) {
    if (approval === null || typeof approval !== 'object') continue
    const id = stringId(approval.id)
    if (id === undefined) continue
    const tool = typeof approval.tool === 'string' && approval.tool.trim() !== '' ? approval.tool.trim() : undefined
    const reason = typeof approval.reason === 'string' && approval.reason.trim() !== '' ? approval.reason.trim() : undefined
    items.push({
      kind: 'approval',
      id,
      botId: botIdFor(undefined, approval.botId),
      title: reason ?? tool ?? id,
      ...(tool === undefined ? {} : { tool }),
      ...(reason === undefined ? {} : { reason }),
      at: finiteAt(approval.at)
    })
  }

  for (const [sessionId, entry] of cardEntriesOf(questions, 'question')) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const id = stringId(entry.id)
    if (id === undefined) continue
    const cards = questionCardsOf(entry).questions
    const first = cards[0]
    const title = first?.question || (typeof entry.question === 'string' ? entry.question : '') || (typeof entry.title === 'string' ? entry.title : '')
    const rawFirst = Array.isArray(entry.questions) && entry.questions.length > 0 && entry.questions[0] !== null && typeof entry.questions[0] === 'object'
      ? entry.questions[0]
      : undefined
    const body = [
      entry.detail,
      entry.body,
      rawFirst?.detail,
      rawFirst?.body
    ].find(value => typeof value === 'string' && value.trim() !== '')
    const bodyText = body === undefined ? undefined : body.trim()
    items.push({
      kind: 'question',
      id,
      botId: botIdFor(sessionId, entry.botId),
      sessionId,
      title,
      ...(bodyText === undefined ? {} : { body: bodyText }),
      ...(first !== undefined && first.options.length > 0 ? { options: first.options } : {}),
      questions: cards,
      at: finiteAt(entry.askedAt ?? entry.at)
    })
  }

  for (const [sessionId, entry] of cardEntriesOf(views, 'view')) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const id = stringId(entry.id)
    if (id === undefined) continue
    const derivedBody = typeof entry.body === 'string' && entry.body.trim() !== ''
      ? entry.body.trim()
      : bodyFromView(entry.view)
    const title = typeof entry.title === 'string' && entry.title.trim() !== ''
      ? entry.title.trim()
      : (typeof entry.title === 'string' ? entry.title : '')
    const actions = Array.isArray(entry.actions) ? normalizeViewActions(entry.actions) : actionsFromView(entry.view)
    items.push({
      kind: 'view',
      id,
      botId: botIdFor(sessionId, entry.botId),
      sessionId,
      title,
      ...(derivedBody === '' ? {} : { body: derivedBody }),
      actions,
      at: finiteAt(entry.askedAt ?? entry.at)
    })
  }

  const seenInbox = new Set()
  const inboxItems = inboxRawItems(inbox)
  inboxItems.forEach((raw, index) => {
    if (raw === null || typeof raw !== 'object') return
    const kind = raw.kind === 'connector' || raw.kind === 'secret' ? raw.kind : undefined
    if (kind === undefined) return
    const ref = stringId(raw.ref)
    const id = stringId(raw.id) ?? `${kind}:${ref ?? raw.botId ?? index}`
    const dedupeKey = `${kind}:${ref ?? id}`
    if (seenInbox.has(dedupeKey)) return
    seenInbox.add(dedupeKey)
    const sessionId = stringId(raw.sessionId)
    const title = [raw.text, raw.name, raw.connectorId, ref]
      .find(value => typeof value === 'string' && value.trim() !== '')
    items.push({
      kind,
      id,
      botId: botIdFor(sessionId, raw.botId),
      ...(sessionId === undefined ? {} : { sessionId }),
      title: typeof title === 'string' ? title.trim() : '',
      at: finiteAt(raw.at)
    })
  })

  return items
}

export function needsYouCount(input) {
  return needsYouItems(input ?? {}).length
}

const COVERED_INBOX_KINDS = new Set(['approval', 'question', 'view', 'connector', 'secret'])
const INACTIVE_SCHEDULE_STATES = new Set([
  'paused',
  'finished',
  'deleted',
  'disabled',
  'cancelled',
  'canceled',
  'completed',
  'expired',
  'done'
])
const NOTIFY_TEXT_MAX = 160

function notifyText(value, fallback = '') {
  if (typeof value !== 'string') return fallback
  const text = value.trim()
  if (text === '') return fallback
  return text.length > NOTIFY_TEXT_MAX ? `${text.slice(0, NOTIFY_TEXT_MAX - 1)}…` : text
}

/**
 * Accept either a bare state value or a store snapshot (`{ bots: { value } }`).
 */
function notificationStateOf(input) {
  if (input === null || input === undefined || typeof input !== 'object') return null
  const holder = input.bots
  if (
    holder !== null
    && typeof holder === 'object'
    && !Array.isArray(holder)
    && ('value' in holder || 'status' in holder)
  ) {
    return holder.value !== null && typeof holder.value === 'object' ? holder.value : null
  }
  return input
}

function notificationInboxOf(state) {
  if (state === null || typeof state !== 'object') return null
  if (state.inbox !== undefined && state.inbox !== null) return state.inbox
  return state.live?.inbox ?? null
}

function requestEntriesOf(value) {
  const entries = []
  if (Array.isArray(value)) {
    for (const request of value) entries.push([undefined, request])
    return entries
  }
  if (value !== null && typeof value === 'object') {
    for (const [botId, list] of Object.entries(value)) {
      if (Array.isArray(list)) {
        for (const request of list) entries.push([botId, request])
      } else if (list !== null && typeof list === 'object') {
        entries.push([botId, list])
      }
    }
  }
  return entries
}

function isPendingRequest(request) {
  return request !== null
    && typeof request === 'object'
    && (request.status === 'pending' || request.answerPending === true)
}

function pendingRequestIdsOf(value) {
  const ids = new Set()
  for (const [, request] of requestEntriesOf(value)) {
    if (!isPendingRequest(request)) continue
    const id = stringId(request.id)
    if (id !== undefined) ids.add(id)
  }
  return ids
}

function cardIdsOf(value) {
  const ids = new Set()
  for (const [, entry] of cardEntriesOf(value, 'card')) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const id = stringId(entry.id)
    if (id !== undefined) ids.add(id)
  }
  return ids
}

function inboxIdOf(raw) {
  if (raw === null || typeof raw !== 'object') return undefined
  const id = stringId(raw.id)
  if (id !== undefined) return id
  const kind = stringId(raw.kind)
  const ref = stringId(raw.ref)
  if (kind !== undefined && ref !== undefined) return `${kind}:${ref}`
  return undefined
}

function inboxIdsOf(inbox) {
  const ids = new Set()
  for (const raw of inboxRawItems(inbox)) {
    const id = inboxIdOf(raw)
    if (id !== undefined) ids.add(id)
  }
  return ids
}

function scheduleTaskList(schedules) {
  if (Array.isArray(schedules)) return schedules
  if (schedules !== null && typeof schedules === 'object' && Array.isArray(schedules.tasks)) return schedules.tasks
  return []
}

function isActiveScheduleTask(task) {
  if (task === null || typeof task !== 'object') return false
  if (task.enabled === false || task.active === false) return false
  const state = typeof task.state === 'string' ? task.state.trim().toLowerCase() : undefined
  if (state !== undefined && INACTIVE_SCHEDULE_STATES.has(state)) return false
  const status = typeof task.status === 'string' ? task.status.trim().toLowerCase() : undefined
  if (status !== undefined && INACTIVE_SCHEDULE_STATES.has(status)) return false
  return true
}

function activeScheduleBotIdsOf(schedules, sessionMap) {
  const ids = new Set()
  for (const task of scheduleTaskList(schedules)) {
    if (!isActiveScheduleTask(task)) continue
    const sessionId = stringId(task.sessionId)
    const botId = stringId(task.botId)
      ?? stringId(task.target)
      ?? (sessionId === undefined ? undefined : sessionMap.botOf(sessionId))
    if (botId !== undefined) ids.add(botId)
  }
  return ids
}

function scheduleDeliveryRefsOf(nextState, scheduleDeliveries) {
  const botIds = new Set()
  const sessionIds = new Set()
  const add = (botId, sessionId) => {
    const resolvedBotId = stringId(botId)
    const resolvedSessionId = stringId(sessionId)
    if (resolvedBotId !== undefined) botIds.add(resolvedBotId)
    if (resolvedSessionId !== undefined) sessionIds.add(resolvedSessionId)
  }
  const explicit = scheduleDeliveries instanceof Set
    ? [...scheduleDeliveries]
    : Array.isArray(scheduleDeliveries)
      ? scheduleDeliveries
      : []
  for (const entry of explicit) {
    if (typeof entry === 'string') {
      add(entry, entry)
      continue
    }
    if (entry !== null && typeof entry === 'object') {
      add(entry.botId ?? entry.bot ?? entry.target, entry.sessionId)
    }
  }
  const noticeLists = [nextState?.live?.notices, nextState?.notices, nextState?.work?.notices]
  for (const notices of noticeLists) {
    if (!Array.isArray(notices)) continue
    for (const notice of notices) {
      if (notice === null || typeof notice !== 'object') continue
      const source = notice.source
      const sourceKind = source !== null && typeof source === 'object'
        ? stringId(source.kind)
        : stringId(source)
      if (sourceKind !== 'schedule' && notice.kind !== 'schedule' && notice.type !== 'schedule') continue
      add(notice.botId ?? notice.bot ?? notice.target, notice.sessionId)
    }
  }
  return { botIds, sessionIds }
}

/**
 * Diff two Bot state values (or store snapshots) into notification events.
 *
 * `added` lists pending items that appeared in `next` but not in `prev`:
 * approvals, question cards, plan-review views, pending connector/secret
 * requests and any remaining inbox items (deduped by id and excluding kinds
 * reported by those explicit sources).
 *
 * `completed` lists Bots that were working in `prev` and are no longer working
 * in `next` without a new pending item for that Bot. When a schedule delivery
 * (`scheduleDeliveries` or `next.live.notices`) or an active schedule task
 * (from `schedules`, `next.schedules` or `next.live.schedules`) names the Bot,
 * the completion is reported as `schedule` instead of `completed`.
 */
export function notificationEventsOf(prev, next, options = {}) {
  const { bots, schedules, scheduleDeliveries } = options ?? {}
  const nextState = notificationStateOf(next)
  if (nextState === null) return { added: [], completed: [] }
  const prevState = notificationStateOf(prev) ?? {}

  const botList = Array.isArray(bots) ? bots : (Array.isArray(nextState.bots) ? nextState.bots : [])
  const botById = new Map()
  for (const bot of botList) {
    if (bot === null || typeof bot !== 'object') continue
    const id = stringId(bot.id)
    if (id !== undefined) botById.set(id, bot)
  }
  const sessionMap = buildBotSessionMap({ bots: botList })
  const botNameOf = id => {
    const bot = botById.get(id)
    const name = bot !== null && typeof bot === 'object' && typeof bot.name === 'string' ? bot.name.trim() : ''
    return name !== '' ? name : (id || '')
  }
  const resolution = (sessionId, explicitBotId) =>
    stringId(explicitBotId)
    ?? (sessionId !== undefined ? sessionMap.botOf(sessionId) : undefined)
    ?? ''

  const prevApprovals = Array.isArray(prevState.work?.approvals) ? prevState.work.approvals : []
  const prevApprovalIds = new Set()
  for (const approval of prevApprovals) {
    if (approval === null || typeof approval !== 'object') continue
    const id = stringId(approval.id)
    if (id !== undefined) prevApprovalIds.add(id)
  }
  const prevQuestionIds = cardIdsOf(prevState.questions)
  const prevViewIds = cardIdsOf(prevState.views)
  const prevConnectorIds = pendingRequestIdsOf(prevState.connectorRequests)
  const prevSecretIds = pendingRequestIdsOf(prevState.secretRequests)
  const prevInboxIds = inboxIdsOf(notificationInboxOf(prevState))

  const added = []
  const emittedKeys = new Set()
  const pushAdded = event => {
    if (event.key === '' || emittedKeys.has(event.key)) return
    emittedKeys.add(event.key)
    added.push(event)
  }

  const nextApprovals = Array.isArray(nextState.work?.approvals) ? nextState.work.approvals : []
  for (const approval of nextApprovals) {
    if (approval === null || typeof approval !== 'object') continue
    const id = stringId(approval.id)
    if (id === undefined || prevApprovalIds.has(id)) continue
    const sessionId = stringId(approval.sessionId)
    const botId = resolution(sessionId, approval.botId)
    const tool = notifyText(approval.tool)
    const reason = notifyText(approval.reason)
    pushAdded({
      key: `approval:${id}`,
      kind: 'approval',
      botId,
      ...(sessionId === undefined ? {} : { sessionId }),
      titleKey: 'notify.approvalTitle',
      bodyKey: 'notify.approvalBody',
      params: { bot: botNameOf(botId), tool: tool !== '' ? tool : (reason !== '' ? reason : id) }
    })
  }

  const questionsAreList = Array.isArray(nextState.questions)
  for (const [key, entry] of cardEntriesOf(nextState.questions, 'question')) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const id = stringId(entry.id)
    if (id === undefined || prevQuestionIds.has(id)) continue
    const sessionId = stringId(entry.sessionId) ?? (questionsAreList ? undefined : stringId(key))
    const botId = resolution(sessionId, entry.botId)
    const cards = questionCardsOf(entry).questions
    const question = notifyText(cards[0]?.question || entry.question || entry.title, id)
    pushAdded({
      key: `question:${id}`,
      kind: 'question',
      botId,
      ...(sessionId === undefined ? {} : { sessionId }),
      titleKey: 'notify.questionTitle',
      bodyKey: 'notify.questionBody',
      params: { bot: botNameOf(botId), question }
    })
  }

  const viewsAreList = Array.isArray(nextState.views)
  for (const [key, entry] of cardEntriesOf(nextState.views, 'view')) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
    const id = stringId(entry.id)
    if (id === undefined || prevViewIds.has(id)) continue
    const sessionId = stringId(entry.sessionId) ?? (viewsAreList ? undefined : stringId(key))
    const botId = resolution(sessionId, entry.botId)
    const name = notifyText(entry.title, id)
    pushAdded({
      key: `view:${id}`,
      kind: 'view',
      botId,
      ...(sessionId === undefined ? {} : { sessionId }),
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody',
      params: { bot: botNameOf(botId), name }
    })
  }

  const pushRequestEvents = (value, kind, prevIds) => {
    for (const [mapBotId, request] of requestEntriesOf(value)) {
      if (!isPendingRequest(request)) continue
      const id = stringId(request.id)
      if (id === undefined || prevIds.has(id)) continue
      const sessionId = stringId(request.sessionId)
      const botId = stringId(mapBotId)
        ?? stringId(request.botId)
        ?? (sessionId === undefined ? undefined : sessionMap.botOf(sessionId))
        ?? ''
      const name = notifyText(
        request.name || request.connectorId || request.title,
        id
      )
      pushAdded({
        key: `${kind}:${id}`,
        kind,
        botId,
        ...(sessionId === undefined ? {} : { sessionId }),
        titleKey: 'notify.requestTitle',
        bodyKey: 'notify.requestBody',
        params: { bot: botNameOf(botId), name }
      })
    }
  }
  pushRequestEvents(nextState.connectorRequests, 'connector', prevConnectorIds)
  pushRequestEvents(nextState.secretRequests, 'secret', prevSecretIds)

  const seenInbox = new Set()
  for (const raw of inboxRawItems(notificationInboxOf(nextState))) {
    const id = inboxIdOf(raw)
    if (id === undefined || prevInboxIds.has(id) || seenInbox.has(id)) continue
    seenInbox.add(id)
    const kind = stringId(raw.kind)
    if (kind === undefined || COVERED_INBOX_KINDS.has(kind)) continue
    const sessionId = stringId(raw.sessionId)
    const botId = resolution(sessionId, raw.botId)
    const name = notifyText(raw.text || raw.name || raw.connectorId || kind, id)
    pushAdded({
      key: id,
      kind,
      botId,
      ...(sessionId === undefined ? {} : { sessionId }),
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody',
      params: { bot: botNameOf(botId), name }
    })
  }

  const completed = []
  const prevWorkBots = prevState.work?.bots
  const nextWorkBots = nextState.work?.bots
  const prevRunning = prevWorkBots !== null && typeof prevWorkBots === 'object' && !Array.isArray(prevWorkBots)
    ? prevWorkBots
    : {}
  const nextRunning = nextWorkBots !== null && typeof nextWorkBots === 'object' && !Array.isArray(nextWorkBots)
    ? nextWorkBots
    : {}
  const scheduleSource = schedules !== undefined
    ? schedules
    : (nextState.schedules ?? nextState.live?.schedules ?? prevState.schedules ?? prevState.live?.schedules)
  const activeScheduleBotIds = activeScheduleBotIdsOf(scheduleSource, sessionMap)
  const scheduleRefs = scheduleDeliveryRefsOf(nextState, scheduleDeliveries)
  const matchesSchedule = (botId, bot) => {
    if (scheduleRefs.botIds.has(botId) || activeScheduleBotIds.has(botId)) return true
    if (scheduleRefs.sessionIds.size === 0) return false
    return botSessionIds(bot).some(sessionId => scheduleRefs.sessionIds.has(sessionId))
  }
  const addedBotIds = new Set(added.map(event => event.botId).filter(id => id !== ''))
  for (const [botId, active] of Object.entries(prevRunning)) {
    if (stringId(botId) === undefined) continue
    if (active === undefined || active === null) continue
    if (nextRunning[botId] !== undefined && nextRunning[botId] !== null) continue
    if (addedBotIds.has(botId)) continue
    const bot = botById.get(botId)
    const sessionId = stringId(bot?.sessionId)
    const scheduled = matchesSchedule(botId, bot)
    const kind = scheduled ? 'schedule' : 'completed'
    const key = `${kind}:${botId}`
    if (emittedKeys.has(key)) continue
    emittedKeys.add(key)
    completed.push({
      key,
      kind,
      botId,
      ...(sessionId === undefined ? {} : { sessionId }),
      titleKey: scheduled ? 'notify.scheduleTitle' : 'notify.completedTitle',
      bodyKey: scheduled ? 'notify.scheduleBody' : 'notify.completedBody',
      params: { bot: botNameOf(botId) }
    })
  }

  return { added, completed }
}
