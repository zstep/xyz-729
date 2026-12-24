// PengBao addition (2026-12): pure group-chat model helpers (room session ids,
// ordering, titles, status, @mentions and per-room composer drafts).

export const ROOM_MIN_MEMBERS = 2
export const ROOM_MAX_MEMBERS = 12
export const ROOM_MODES = ['admin', 'everyone']

const TERMINAL_DELEGATION_STATUSES = new Set(['done', 'failed', 'stopped', 'cancelled', 'canceled'])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

export function roomSessionIds(room) {
  const ids = []
  const seen = new Set()
  const add = value => {
    const id = nonEmptyString(value)
    if (id === undefined || seen.has(id)) return
    seen.add(id)
    ids.push(id)
  }
  if (!isObject(room)) return ids
  add(room.id)
  add(room.sessionId)
  for (const list of [room.ownParts, room.parts]) {
    if (!Array.isArray(list)) continue
    for (const part of list) {
      if (isObject(part)) add(part.sessionId)
      else add(part)
    }
  }
  if (isObject(room.memberSessions)) {
    for (const value of Object.values(room.memberSessions)) {
      if (isObject(value)) add(value.sessionId)
      else add(value)
    }
  }
  return ids
}

export function buildRoomSessionMap({ rooms = [] } = {}) {
  const map = new Map()
  for (const room of Array.isArray(rooms) ? rooms : []) {
    if (!isObject(room)) continue
    const roomId = nonEmptyString(room.id)
    if (roomId === undefined) continue
    for (const sessionId of roomSessionIds(room)) {
      if (!map.has(sessionId)) map.set(sessionId, roomId)
    }
  }
  return {
    map,
    roomOf(sessionId) {
      return typeof sessionId === 'string' ? map.get(sessionId) : undefined
    },
    isRoomSession(sessionId) {
      return typeof sessionId === 'string' && map.has(sessionId)
    }
  }
}

function roomTime(room) {
  const raw = room.lastAt ?? room.createdAt ?? 0
  const number = Number(raw)
  return Number.isFinite(number) ? number : 0
}

export function orderRooms(rooms = []) {
  const list = (Array.isArray(rooms) ? rooms : []).filter(isObject)
  return [...list].sort((left, right) => {
    const pinned = Number(right.pinned === true) - Number(left.pinned === true)
    if (pinned !== 0) return pinned
    const time = roomTime(right) - roomTime(left)
    if (time !== 0) return time
    const leftName = typeof left.name === 'string' ? left.name : ''
    const rightName = typeof right.name === 'string' ? right.name : ''
    return leftName.localeCompare(rightName)
  })
}

export function roomTitle(room, botNameOf = () => undefined) {
  if (!isObject(room)) return ''
  const name = typeof room.name === 'string' ? room.name.trim() : ''
  if (name !== '') return name
  const members = Array.isArray(room.members) ? room.members : []
  const nameOf = typeof botNameOf === 'function' ? botNameOf : () => undefined
  const names = []
  for (const memberId of members) {
    if (names.length >= 3) break
    let value
    try {
      value = nameOf(memberId)
    } catch {
      value = undefined
    }
    if (isObject(value)) value = value.name
    const memberName = typeof value === 'string' ? value.trim() : ''
    if (memberName !== '') names.push(memberName)
  }
  return names.join('、')
}

function waitEntryTargetsRoom(entry, roomId) {
  if (!isObject(entry)) return false
  if (entry.room === roomId) return true
  if (Array.isArray(entry.rooms) && entry.rooms.includes(roomId)) return true
  if (Array.isArray(entry.waits) && entry.waits.some(wait => isObject(wait) && wait.room === roomId)) {
    return true
  }
  return false
}

function roomWaiting(waiting, roomId) {
  if (Array.isArray(waiting)) return waiting.some(entry => waitEntryTargetsRoom(entry, roomId))
  if (!isObject(waiting)) return false
  return Object.values(waiting).some(entry => waitEntryTargetsRoom(entry, roomId))
}

function roomDelegating(delegations, roomId) {
  if (!isObject(delegations)) return false
  const list = delegations[roomId]
  if (!Array.isArray(list)) return false
  return list.some(item => {
    if (!isObject(item)) return false
    if (item.state === 'terminal') return false
    if (item.finishedAt !== undefined && item.finishedAt !== null) return false
    const status = typeof item.status === 'string' ? item.status.trim().toLowerCase() : ''
    return !TERMINAL_DELEGATION_STATUSES.has(status)
  })
}

export function roomStatusOf(roomId, work = {}, approvals = [], inbox = null) {
  if (typeof roomId !== 'string' || roomId === '') return 'idle'
  if (Array.isArray(approvals) && approvals.some(item => isObject(item) && item.roomId === roomId)) {
    return 'approval'
  }
  const inboxItems = isObject(inbox) && Array.isArray(inbox.items)
    ? inbox.items
    : Array.isArray(inbox) ? inbox : []
  if (inboxItems.some(item => isObject(item) && item.roomId === roomId && (item.group === 'decide' || item.group === 'fix'))) {
    return 'needs_you'
  }
  const workValue = isObject(work) ? work : {}
  const roomWork = isObject(workValue.rooms) ? workValue.rooms[roomId] : undefined
  if (Array.isArray(roomWork) && roomWork.length > 0) return 'running'
  if (roomWaiting(workValue.waiting, roomId) || roomDelegating(workValue.delegations, roomId)) {
    return 'waiting'
  }
  return 'idle'
}

export function mentionCandidates(room, bots = [], query = '') {
  if (!isObject(room)) return []
  const members = Array.isArray(room.members)
    ? room.members.filter(id => typeof id === 'string' && id !== '')
    : []
  const admin = nonEmptyString(room.admin)
  const ordered = []
  if (admin !== undefined && members.includes(admin)) ordered.push(admin)
  for (const id of members) {
    if (!ordered.includes(id)) ordered.push(id)
  }
  const byId = new Map()
  for (const bot of Array.isArray(bots) ? bots : []) {
    if (!isObject(bot)) continue
    const id = nonEmptyString(bot.id)
    if (id === undefined || byId.has(id)) continue
    byId.set(id, bot)
  }
  const needle = typeof query === 'string' ? query.trim().toLowerCase() : ''
  const result = []
  for (const id of ordered) {
    const bot = byId.get(id)
    if (bot === undefined) continue
    const name = typeof bot.name === 'string' ? bot.name : ''
    if (needle !== '' && !name.toLowerCase().includes(needle)) continue
    result.push(bot)
  }
  return result
}

export function applyMention(text, caretOrIndex, botName) {
  const source = typeof text === 'string' ? text : ''
  const name = typeof botName === 'string' ? botName.trim() : ''
  let caret = Number(caretOrIndex)
  if (!Number.isFinite(caret) || caret < 0 || caret > source.length) caret = source.length
  caret = Math.trunc(caret)
  const before = source.slice(0, caret)
  const after = source.slice(caret)
  if (name === '') return { text: source, caret }
  const base = before.endsWith('@') ? before.slice(0, -1) : before
  const needsLeadingSpace = base.length > 0 && !/\s$/.test(base)
  const insertion = `${needsLeadingSpace ? ' ' : ''}@${name} `
  return { text: base + insertion + after, caret: base.length + insertion.length }
}

export function draftKey(roomId) {
  return `pengbao.bot.draft.room.${roomId}`
}

function resolveStorage(storage) {
  if (storage !== undefined && storage !== null) return storage
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function loadRoomDraft(storage, roomId) {
  if (typeof roomId !== 'string' || roomId === '') return ''
  const target = resolveStorage(storage)
  if (target === null || target === undefined || typeof target.getItem !== 'function') return ''
  try {
    const value = target.getItem(draftKey(roomId))
    return typeof value === 'string' ? value : ''
  } catch {
    return ''
  }
}

export function saveRoomDraft(storage, roomId, text) {
  if (typeof roomId !== 'string' || roomId === '') return false
  const target = resolveStorage(storage)
  if (target === null || target === undefined || typeof target.setItem !== 'function') return false
  try {
    const value = typeof text === 'string'
      ? text
      : text === undefined || text === null ? '' : String(text)
    target.setItem(draftKey(roomId), value)
    return true
  } catch {
    return false
  }
}
