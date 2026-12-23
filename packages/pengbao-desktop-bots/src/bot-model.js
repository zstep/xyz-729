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