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

export function groupSessionsByBot({ items, botSessionMap, bots, now, t, mainBotId } = {}) {
  void t
  const lookup = createBotLookup(botSessionMap)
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
    history: HISTORY_BUCKETS
      .map(bucket => ({ bucket, items: buckets[bucket] }))
      .filter(group => group.items.length > 0)
  }
}

export function searchResultGroups({ items, sessionsById, botSessionMap, bots, mainBotId } = {}) {
  void sessionsById
  const lookup = createBotLookup(botSessionMap)
  const { order, byId } = createBotGroups(bots, mainBotId)
  const historyItems = []
  for (const item of Array.isArray(items) ? items : []) {
    if (item === null || typeof item !== 'object') continue
    const sessionId = stringId(item.sessionId) ?? stringId(item.id)
    const output = sessionId !== undefined && item.id === undefined ? { ...item, id: sessionId } : { ...item }
    const botId = sessionId === undefined ? undefined : lookup(sessionId)
    const group = botId === undefined ? undefined : byId.get(botId)
    if (group !== undefined) group.items.push(output)
    else historyItems.push(output)
  }
  return {
    botGroups: order.filter(group => group.items.length > 0),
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
    options.push({ label, ...(description === undefined ? {} : { description }), recommended })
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

function actionsFromView(view) {
  const actions = []
  walkView(view, node => {
    const type = typeof node.type === 'string' ? node.type.trim().toLowerCase() : ''
    if (!VIEW_ACTION_TYPES.has(type) || typeof node.id !== 'string' || node.id === '') return
    const candidates = [node.label, node.confirmLabel, node.submitLabel, node.text]
    const label = candidates.find(value => typeof value === 'string' && value.trim() !== '')
    actions.push({
      id: node.id,
      label: label === undefined ? type : label.trim(),
      primary: actions.length === 0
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
      actions.push({ id: item.trim(), label: item.trim(), primary: actions.length === 0 })
      continue
    }
    if (item === null || typeof item !== 'object') continue
    const id = stringId(item.id)
    if (id === undefined) continue
    const label = typeof item.label === 'string' && item.label.trim() !== '' ? item.label.trim() : id
    actions.push({ id, label, primary: item.primary === true })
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
    const body = typeof entry.detail === 'string' && entry.detail.trim() !== ''
      ? entry.detail.trim()
      : typeof entry.body === 'string' && entry.body.trim() !== ''
        ? entry.body.trim()
        : undefined
    items.push({
      kind: 'question',
      id,
      botId: botIdFor(sessionId, entry.botId),
      sessionId,
      title,
      ...(body === undefined ? {} : { body }),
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
