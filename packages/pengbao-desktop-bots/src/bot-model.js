// Notification event diffing kept from the legacy Bot model after removing the
// self-built home/list UI. Only notification events are consumed by bot-notifications.

function stringId(value) {
  return typeof value === 'string' && value !== '' ? value : undefined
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

function notificationSessionOwners(bots = []) {
  const owners = new Map()
  for (const bot of Array.isArray(bots) ? bots : []) {
    const botId = stringId(bot?.id)
    if (botId === undefined) continue
    for (const sessionId of botSessionIds(bot)) owners.set(sessionId, botId)
  }
  return {
    map: owners,
    botOf(sessionId) {
      return typeof sessionId === 'string' ? owners.get(sessionId) : undefined
    }
  }
}

const RECOMMENDED_SUFFIX = /(?:\s*\(recommended\)|\s*[（(]推荐[）)])\s*$/iu

function normalizeQuestionOptions(rawOptions) {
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

function questionCardsOf(entry) {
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
  const sessionMap = notificationSessionOwners(botList)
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
