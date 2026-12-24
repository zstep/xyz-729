// PengBao addition (2026-12): pure collaboration model (task states, Bot
// collaboration status, inbox decision cards and work summaries).

import { normalizeQuestionOptions } from './bot-model.js'

export const TASK_STATES = ['planned', 'running', 'needs_you', 'waiting_external', 'done', 'cancelled']

const WORK_STATE_OF_STATUS = {
  idle: 'planned',
  queued: 'planned',
  running: 'running',
  stopping: 'running',
  waiting: 'waiting_external',
  paused: 'needs_you',
  needs_verification: 'needs_you',
  failed: 'needs_you',
  done: 'done',
  stopped: 'cancelled'
}

const ACTIVE_WORK_STATUSES = new Set([
  'idle',
  'queued',
  'running',
  'waiting',
  'paused',
  'needs_verification',
  'stopping'
])

const INBOX_GROUPS = ['decide', 'fix', 'suggest']

const GROUP_OF_KIND = {
  approval: 'decide',
  question: 'decide',
  view: 'decide',
  secret: 'decide',
  connector: 'decide',
  mail: 'decide',
  computer: 'decide',
  handoff: 'decide',
  goal: 'decide',
  blocked: 'fix',
  model: 'fix',
  'room-paused': 'fix',
  learning: 'suggest'
}

const DECISION_CARD_KINDS = {
  approval: 'approval',
  question: 'question',
  view: 'view',
  blocked: 'blocked',
  'room-paused': 'room-paused'
}

const SUMMARY_LIMIT = 20

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function idOf(value) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

function textOf(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function firstText(...values) {
  for (const value of values) {
    const text = textOf(value)
    if (text !== '') return text
  }
  return ''
}

function stampOf(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function statusOf(work) {
  const raw = typeof work === 'string'
    ? work
    : isObject(work)
      ? work.status
      : undefined
  return typeof raw === 'string' ? raw.trim().toLowerCase() : ''
}

export function mainBotOf(bots = [], mainBotId) {
  const list = Array.isArray(bots) ? bots.filter(isObject) : []
  if (typeof mainBotId === 'string' && mainBotId !== '') {
    const match = list.find(bot => bot.id === mainBotId)
    if (match !== undefined) return match
  }
  return list.find(bot => bot.main === true)
}

export function normalizeWorkRef(ref) {
  if (typeof ref !== 'string') return undefined
  const trimmed = ref.trim()
  if (trimmed === '') return undefined
  const normalized = trimmed.replace(/^#+/, '').trim().toUpperCase()
  return normalized === '' ? undefined : normalized
}

export function workStateOf(work) {
  if (work === null || work === undefined) return 'waiting_external'
  return WORK_STATE_OF_STATUS[statusOf(work)] ?? 'waiting_external'
}

function workIsActive(work) {
  if (!isObject(work)) return false
  if (work.state === 'active') return true
  if (work.state === 'terminal') return false
  if (typeof work.state === 'string' && work.state !== '') return false
  return ACTIVE_WORK_STATUSES.has(statusOf(work))
}

function nameTableOf(bots) {
  const table = new Map()
  const add = (id, name) => {
    const botId = idOf(id)
    const botName = textOf(name)
    if (botId !== undefined && botName !== '') table.set(botId, botName)
  }
  if (Array.isArray(bots)) {
    for (const bot of bots) {
      if (isObject(bot)) add(bot.id, bot.name)
    }
  } else if (bots instanceof Map) {
    for (const [id, value] of bots) {
      if (typeof value === 'string') add(id, value)
      else if (isObject(value)) add(id, value.name)
    }
  } else if (isObject(bots)) {
    for (const [id, value] of Object.entries(bots)) {
      if (typeof value === 'string') add(id, value)
      else if (isObject(value)) add(id, value.name)
    }
  }
  return table
}

function stateNameMap(list) {
  const map = new Map()
  const add = entry => {
    if (!isObject(entry)) return
    const id = idOf(entry.id)
    const name = textOf(entry.name)
    if (id !== undefined && name !== '') map.set(id, name)
  }
  if (Array.isArray(list)) {
    for (const entry of list) add(entry)
  } else if (isObject(list)) {
    for (const entry of Object.values(list)) add(entry)
  }
  return map
}

function inboxItemsOf(inbox, depth = 0) {
  if (Array.isArray(inbox)) return inbox.filter(isObject)
  if (!isObject(inbox) || depth > 2) return []
  if (Array.isArray(inbox.items)) return inbox.items.filter(isObject)
  if (isObject(inbox.groups)) {
    const collected = []
    for (const [group, list] of Object.entries(inbox.groups)) {
      if (!Array.isArray(list)) continue
      for (const item of list) {
        if (!isObject(item)) continue
        collected.push(item.group === undefined ? { ...item, group } : item)
      }
    }
    if (collected.length > 0) return collected
  }
  if (inbox.inbox !== undefined) return inboxItemsOf(inbox.inbox, depth + 1)
  if (isObject(inbox.live)) return inboxItemsOf(inbox.live.inbox, depth + 1)
  return []
}

function groupOf(item) {
  if (isObject(item) && INBOX_GROUPS.includes(item.group)) return item.group
  const kind = isObject(item) && typeof item.kind === 'string' ? item.kind : ''
  return GROUP_OF_KIND[kind] ?? 'fix'
}

function refOf(item) {
  if (!isObject(item)) return undefined
  if (typeof item.ref === 'string' && item.ref !== '') return item.ref
  if (typeof item.ref === 'number' && Number.isFinite(item.ref)) return String(item.ref)
  return undefined
}

function matchesRef(entry, ref) {
  if (ref === undefined) return false
  return entry.id === ref || String(entry.id ?? '') === ref
}

function cardFromCollection(collection, sessionId, ref) {
  if (Array.isArray(collection)) {
    const entries = collection.filter(isObject)
    const scoped = entries.find(entry =>
      (sessionId === undefined || entry.sessionId === undefined || entry.sessionId === sessionId)
      && matchesRef(entry, ref)
    )
    return scoped ?? entries.find(entry => matchesRef(entry, ref)) ?? null
  }
  if (!isObject(collection)) return null
  if (sessionId !== undefined) {
    const entry = collection[sessionId]
    if (isObject(entry) && (ref === undefined || matchesRef(entry, ref))) return entry
  }
  if (ref === undefined) return null
  for (const entry of Object.values(collection)) {
    if (isObject(entry) && matchesRef(entry, ref)) return entry
  }
  return null
}

function resolveCard(item, state) {
  if (isObject(item) && isObject(item.card)) return item.card
  const kind = isObject(item) && typeof item.kind === 'string' ? item.kind : ''
  const ref = refOf(item)
  const source = isObject(state) ? state : {}
  if (kind === 'approval') {
    if (ref === undefined) return null
    const approvals = Array.isArray(source.work?.approvals) ? source.work.approvals : []
    return approvals.find(entry => isObject(entry) && matchesRef(entry, ref)) ?? null
  }
  if (kind === 'question') return cardFromCollection(source.questions, idOf(item?.sessionId), ref)
  if (kind === 'view') return cardFromCollection(source.views, idOf(item?.sessionId), ref)
  return null
}

function translateOr(t, key, fallback) {
  if (typeof t !== 'function') return fallback
  try {
    const value = t(key)
    if (typeof value === 'string' && value !== '' && value !== key) return value
  } catch {
    // Fall back to the built-in Chinese label.
  }
  return fallback
}

function atOf(...sources) {
  for (const source of sources) {
    if (!isObject(source)) continue
    const value = source.at
    if (value === undefined || value === null || value === '') continue
    const number = Number(value)
    if (Number.isFinite(number)) return number
  }
  return undefined
}

export function botCollabStatus(botId, { work = {}, approvals = [], inbox = [], works = [], bots = [] } = {}) {
  const botNames = nameTableOf(bots)

  const approval = (Array.isArray(approvals) ? approvals : [])
    .filter(isObject)
    .find(entry => entry.botId === botId)
  if (approval !== undefined) {
    return { state: 'approval', detail: firstText(approval.tool, approval.reason) }
  }

  const needItem = inboxItemsOf(inbox).find(item => {
    const group = groupOf(item)
    return (group === 'decide' || group === 'fix') && item.botId === botId
  })
  if (needItem !== undefined) {
    return { state: 'needs_you', detail: textOf(needItem.text) }
  }

  const workItems = Array.isArray(works)
    ? works
    : Array.isArray(works?.items)
      ? works.items
      : []
  const runningWork = workItems.find(item =>
    isObject(item)
    && item.botId === botId
    && workIsActive(item)
    && workStateOf(item) === 'running'
  )
  if (runningWork !== undefined) {
    const live = isObject(work) && isObject(work.bots) ? work.bots[botId] : undefined
    const rawDetail = isObject(live) ? (live.tool ?? live.said ?? '') : ''
    const detail = typeof rawDetail === 'string' ? rawDetail : ''
    const workRef = normalizeWorkRef(runningWork.ref ?? runningWork.workRef)
    return {
      state: 'running',
      detail,
      ...(workRef === undefined ? {} : { workRef })
    }
  }

  const waiting = isObject(work) && isObject(work.waiting) ? work.waiting[botId] : undefined
  if (isObject(waiting)) {
    const waits = Array.isArray(waiting.waits) ? waiting.waits : []
    const isWaiting = (Array.isArray(waiting.bots) && waiting.bots.length > 0)
      || (Array.isArray(waiting.rooms) && waiting.rooms.length > 0)
      || (Array.isArray(waiting.for) && waiting.for.length > 0)
      || waits.length > 0
    if (isWaiting) {
      const waitingFor = []
      const push = value => {
        const name = textOf(value)
        if (name !== '' && !waitingFor.includes(name)) waitingFor.push(name)
      }
      for (const wait of waits) {
        if (!isObject(wait)) continue
        const name = textOf(wait.name)
        if (name !== '') {
          push(name)
          continue
        }
        const targetId = idOf(wait.to) ?? idOf(wait.room)
        if (targetId !== undefined) push(botNames.get(targetId) ?? targetId)
      }
      for (const value of Array.isArray(waiting.for) ? waiting.for : []) {
        const targetId = idOf(value) ?? (isObject(value) ? idOf(value.botId) : undefined)
        if (targetId !== undefined) push(botNames.get(targetId) ?? targetId)
      }
      return { state: 'waiting', detail: '', waitingFor }
    }
  }

  return { state: 'idle', detail: '' }
}

export function buildInboxSections(inbox, state = {}) {
  const sections = { decide: [], fix: [], suggest: [] }
  const source = isObject(state) ? state : {}
  const botNames = stateNameMap(source.bots)
  const roomNames = stateNameMap(source.rooms)
  for (const item of inboxItemsOf(inbox)) {
    const group = groupOf(item)
    const botId = idOf(item.botId)
    const roomId = idOf(item.roomId)
    const botName = botId === undefined ? undefined : botNames.get(botId)
    const roomName = roomId === undefined ? undefined : roomNames.get(roomId)
    const card = resolveCard(item, source)
    sections[group].push({
      ...item,
      ...(botName === undefined ? {} : { botName }),
      ...(roomName === undefined ? {} : { roomName }),
      card
    })
  }
  return sections
}

export function decisionCardOf(item, state = {}, t) {
  const source = isObject(item) ? item : {}
  const card = resolveCard(source, state)
  const cardKind = typeof source.kind === 'string' ? source.kind : ''
  const kind = DECISION_CARD_KINDS[cardKind] ?? 'other'
  const stateValue = isObject(state) ? state : {}
  const bots = stateNameMap(stateValue.bots)
  const rooms = stateNameMap(stateValue.rooms)
  const ref = refOf(source) ?? (typeof card?.id === 'string' ? card.id : '')
  const id = idOf(source.id) ?? `${kind}:${ref}`
  const sessionId = idOf(source.sessionId) ?? idOf(card?.sessionId)
  const botId = idOf(source.botId) ?? idOf(card?.botId)
  const roomId = idOf(source.roomId) ?? idOf(card?.roomId)
  const botName = textOf(source.botName) || (botId === undefined ? '' : (bots.get(botId) ?? ''))
  const roomName = textOf(source.roomName) || (roomId === undefined ? '' : (rooms.get(roomId) ?? ''))
  const at = atOf(source, card)
  const base = {
    id,
    ref,
    kind,
    ...(sessionId === undefined ? {} : { sessionId }),
    ...(botId === undefined ? {} : { botId }),
    ...(roomId === undefined ? {} : { roomId }),
    ...(at === undefined ? {} : { at })
  }

  if (kind === 'approval') {
    const tool = firstText(card?.tool, source.tool)
    const detailText = isObject(card?.detail) ? card.detail.text : undefined
    const background = firstText(source.note, card?.note, detailText, source.text, card?.text)
    const alwaysAllowable = source.alwaysAllowable !== undefined
      ? source.alwaysAllowable !== false
      : card?.alwaysAllowable !== false
    return {
      ...base,
      title: tool,
      background,
      question: '',
      tool,
      options: [
        { id: 'allow', label: translateOr(t, 'approval.allow', '允许一次'), recommended: true, value: 'allow' },
        {
          id: 'always',
          label: translateOr(t, 'approval.always', '总是允许'),
          recommended: alwaysAllowable,
          value: 'always',
          ...(alwaysAllowable ? {} : { disabled: true })
        },
        { id: 'reject', label: translateOr(t, 'approval.reject', '拒绝'), recommended: false, value: 'reject' }
      ]
    }
  }

  if (kind === 'question') {
    const rawOptions = Array.isArray(card?.options) ? card.options : []
    const options = []
    rawOptions.forEach((raw, index) => {
      // Reuse the question option normalizer so host data without a
      // `recommended` flag still marks "(Recommended)" / "（推荐）" labels, and
      // keep the host's raw label for answer validation.
      const parsed = normalizeQuestionOptions([raw])[0]
      const option = parsed !== undefined
        ? parsed
        : {
            label: isObject(raw) && typeof raw.label === 'string' ? raw.label : typeof raw === 'string' ? raw : '',
            description: isObject(raw) && typeof raw.description === 'string' ? raw.description : undefined,
            recommended: isObject(raw) && raw.recommended === true,
            rawLabel: undefined
          }
      const label = typeof option.label === 'string' ? option.label : ''
      const rawLabel = typeof option.rawLabel === 'string' && option.rawLabel !== '' ? option.rawLabel : undefined
      options.push({
        id: `opt-${index}`,
        label,
        ...(rawLabel === undefined ? {} : { rawLabel }),
        description: option.description,
        recommended: option.recommended === true,
        value: { selected: [rawLabel ?? label] }
      })
    })
    const question = typeof card?.question === 'string'
      ? card.question
      : (typeof source.text === 'string' ? source.text : '')
    return {
      ...base,
      title: botName || translateOr(t, 'decision.needsYou', '需要你决定'),
      background: typeof card?.detail === 'string' ? card.detail : '',
      question,
      options,
      multiSelect: card?.multiSelect === true,
      allowCustom: card?.allowCustom === true
    }
  }

  if (kind === 'view') {
    const cardTitle = typeof card?.title === 'string' ? card.title.trim() : ''
    return {
      ...base,
      title: cardTitle || translateOr(t, 'decision.viewTitle', '查看'),
      background: '',
      question: cardTitle,
      options: []
    }
  }

  if (kind === 'blocked') {
    return {
      ...base,
      title: botName || '',
      background: typeof source.text === 'string' ? source.text : '',
      question: '',
      options: [{ id: 'dismiss', label: translateOr(t, 'decision.ack', '知道了'), recommended: true, value: 'dismiss' }]
    }
  }

  if (kind === 'room-paused') {
    const text = typeof source.text === 'string' ? source.text : ''
    return {
      ...base,
      title: roomName || text || '',
      background: text,
      question: '',
      options: [{ id: 'resume', label: translateOr(t, 'decision.continue', '继续'), recommended: true, value: 'resume' }]
    }
  }

  const text = typeof source.text === 'string' ? source.text : ''
  return {
    ...base,
    title: botName || roomName || text || '',
    background: text,
    question: '',
    options: []
  }
}

export function summarizeWorks(works = [], { botId, roomId } = {}) {
  const list = Array.isArray(works)
    ? works
    : Array.isArray(works?.items)
      ? works.items
      : []
  const entries = []
  const indexById = new Map()
  for (const raw of list) {
    if (!isObject(raw)) continue
    if (typeof botId === 'string' && botId !== '' && raw.botId !== botId) continue
    if (typeof roomId === 'string' && roomId !== '' && raw.roomId !== roomId) continue
    const id = idOf(raw.id) ?? idOf(raw.workId)
    const ref = normalizeWorkRef(raw.ref ?? raw.workRef)
    const work = { ...raw, ...(ref === undefined ? {} : { ref }) }
    if (id === undefined) {
      entries.push(work)
      continue
    }
    const existing = indexById.get(id)
    if (existing === undefined) {
      indexById.set(id, entries.length)
      entries.push(work)
      continue
    }
    if (stampOf(work.updatedAt) >= stampOf(entries[existing].updatedAt)) entries[existing] = work
  }

  const active = []
  const recent = []
  for (const work of entries) {
    if (workIsActive(work)) active.push(work)
    else recent.push(work)
  }
  active.sort((left, right) => stampOf(right.updatedAt) - stampOf(left.updatedAt))
  recent.sort((left, right) => stampOf(right.finishedAt ?? right.updatedAt) - stampOf(left.finishedAt ?? left.updatedAt))
  return {
    active: active.slice(0, SUMMARY_LIMIT),
    recent: recent.slice(0, SUMMARY_LIMIT)
  }
}