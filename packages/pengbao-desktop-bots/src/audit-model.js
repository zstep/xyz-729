// PengBao addition (2026-12): pure audit timeline model (who / when / did what)
// built from the read-only `pengbao-work-detail` payload.

export const AUDIT_EVENT_KINDS = [
  'delegated',
  'queued',
  'started',
  'waiting',
  'settled',
  'failed',
  'stopped',
  'note',
  'answered'
]

const KIND_ORDER = {
  queued: 0,
  delegated: 1,
  started: 2,
  waiting: 3,
  answered: 4,
  note: 5,
  settled: 6,
  failed: 7,
  stopped: 8
}

const UNKNOWN_KIND_ORDER = 9

export function auditEventLabelKey(kind) {
  return `audit.kind.${kind}`
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function idOf(value) {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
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

function lowerOf(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function stampOf(...values) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
      const numeric = Number(value)
      if (Number.isFinite(numeric)) return numeric
      const parsed = Date.parse(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return undefined
}

function errorTextOf(error) {
  if (typeof error === 'string') return error.trim()
  if (isObject(error)) return firstText(error.message, error.text)
  return ''
}

function addName(table, id, name) {
  const key = idOf(id)
  const label = textOf(name)
  if (key !== undefined && label !== '') table.set(key, label)
}

function nameTableOf(source, idKeys) {
  const table = new Map()
  if (Array.isArray(source)) {
    for (const entry of source) {
      if (!isObject(entry)) continue
      const id = firstId(entry, idKeys)
      addName(table, id, entry.name ?? entry.title)
    }
  } else if (source instanceof Map) {
    for (const [id, value] of source) {
      if (typeof value === 'string') addName(table, id, value)
      else if (isObject(value)) addName(table, id, value.name ?? value.title)
    }
  } else if (isObject(source)) {
    if (Array.isArray(source.bots)) return nameTableOf(source.bots, idKeys)
    if (Array.isArray(source.rooms)) return nameTableOf(source.rooms, idKeys)
    for (const [id, value] of Object.entries(source)) {
      if (typeof value === 'string') addName(table, id, value)
      else if (isObject(value)) addName(table, id, value.name ?? value.title)
    }
  }
  return table
}

function firstId(entry, keys) {
  for (const key of keys) {
    const id = idOf(entry?.[key])
    if (id !== undefined) return id
  }
  return undefined
}

function botActor(botId, botNames, providedName) {
  const id = idOf(botId)
  if (id === undefined) return { kind: 'system', name: 'unknown' }
  const name = firstText(providedName) || botNames.get(id) || id
  return { kind: 'bot', botId: id, name }
}

function actorFromBy(by, botNames, providedName) {
  const key = textOf(by)
  if (key === '') return undefined
  if (key === 'user' || key === 'human') return { kind: 'user', name: firstText(providedName) || 'user' }
  if (key === 'system') return { kind: 'system', name: firstText(providedName) || 'system' }
  return botActor(key, botNames, providedName)
}

function inboxActorOf(row, botNames) {
  if (isObject(row.actor)) {
    const raw = row.actor
    const kind = textOf(raw.kind)
    if (kind === 'bot') return botActor(raw.botId ?? raw.id, botNames, raw.name)
    if (kind === 'user') return { kind: 'user', name: firstText(raw.name) || 'user' }
    if (kind === 'system') return { kind: 'system', name: firstText(raw.name) || 'system' }
  }
  if (isObject(row.by)) {
    const fromObj = inboxActorOf({ by: undefined, actor: row.by, fromBotId: row.by.botId }, botNames)
    return fromObj
  }
  if (typeof row.by === 'string' && row.by.trim() !== '') {
    return actorFromBy(row.by, botNames, row.byName ?? row.name)
  }
  const fromBotId = firstId(row, ['fromBotId', 'senderBotId', 'botId', 'ownerBotId'])
  if (fromBotId !== undefined) {
    return botActor(fromBotId, botNames, row.fromName ?? row.botName)
  }
  return { kind: 'system', name: 'unknown' }
}

function inboxRowsOf(inbox) {
  if (Array.isArray(inbox)) return inbox.filter(isObject)
  if (isObject(inbox) && Array.isArray(inbox.items)) return inbox.items.filter(isObject)
  return []
}

function waitIdOf(wait) {
  const explicit = firstId(wait, ['waitId', 'id'])
  if (explicit !== undefined) return explicit
  const parts = [
    idOf(wait.workId),
    idOf(wait.kind),
    idOf(wait.targetId),
    idOf(wait.targetWorkId)
  ].filter(part => part !== undefined)
  return parts.length > 0 ? parts.join(':') : ''
}

function callIdOf(call) {
  const explicit = firstId(call, ['callId', 'id'])
  if (explicit !== undefined) return explicit
  const parts = [
    idOf(call.parentWorkId),
    idOf(call.childWorkId),
    idOf(call.callerBotId ?? call.callerId),
    idOf(call.calleeBotId ?? call.calleeId)
  ].filter(part => part !== undefined)
  return parts.length > 0 ? parts.join(':') : ''
}

export function buildAuditTimeline(detail, { bots = {}, rooms = {} } = {}) {
  const source = isObject(detail) ? detail : {}
  const work = isObject(source.work) ? source.work : null
  const events = new Map()

  const botNames = nameTableOf(bots, ['id', 'botId'])
  void rooms

  function add(kind, at, id, actor, text) {
    if (at === undefined) return
    const eventId = typeof id === 'string' ? id : String(id ?? '')
    const key = `${kind}|${at}|${eventId}`
    if (events.has(key)) return
    events.set(key, {
      id: eventId,
      at,
      kind,
      actor: isObject(actor) ? actor : { kind: 'system', name: 'unknown' },
      text: typeof text === 'string' ? text : ''
    })
  }

  if (work !== null) {
    const workId = firstId(work, ['workId', 'id']) ?? 'work'
    const owner = botActor(work.botId ?? work.ownerBotId, botNames, work.botName)
    const title = textOf(work.title)

    const createdAt = stampOf(work.createdAt)
    if (createdAt !== undefined) {
      const createdKind = textOf(work.kind) === 'room_work' ? 'delegated' : 'queued'
      add(createdKind, createdAt, `work:${workId}:created`, owner, title)
    }

    const startedAt = stampOf(work.startedAt)
    if (startedAt !== undefined) {
      add('started', startedAt, `work:${workId}:started`, owner, '')
    }

    const finishedAt = stampOf(work.finishedAt)
    if (finishedAt !== undefined) {
      const status = lowerOf(work.status)
      const outcomeKind = status === 'failed' ? 'failed' : status === 'stopped' ? 'stopped' : 'settled'
      const detailText = outcomeKind === 'failed'
        ? errorTextOf(work.error)
        : firstText(work.summary, work.resultSummary)
      add(outcomeKind, finishedAt, `work:${workId}:finished`, owner, detailText)
    }
  }

  for (const wait of Array.isArray(source.waits) ? source.waits : []) {
    if (!isObject(wait)) continue
    const waitId = waitIdOf(wait)
    const owner = botActor(
      firstId(wait, ['botId', 'ownerBotId', 'waiterBotId', 'fromBotId']) ?? work?.botId ?? work?.ownerBotId,
      botNames,
      wait.botName ?? wait.ownerName
    )
    const targetId = idOf(wait.targetId)
    const targetWorkId = idOf(wait.targetWorkId)
    const targetLabel = targetId !== undefined
      ? (botNames.get(targetId) ?? targetId)
      : targetWorkId !== undefined
        ? `#${targetWorkId}`
        : ''

    const createdAt = stampOf(wait.createdAt)
    if (createdAt !== undefined) {
      add('waiting', createdAt, `wait:${waitId}:created`, owner, targetLabel)
    }

    const resolvedAt = stampOf(wait.resolvedAt)
    if (resolvedAt !== undefined) {
      const resolvedActor = actorFromBy(
        typeof wait.resolvedBy === 'string' ? wait.resolvedBy : wait.by,
        botNames,
        wait.resolvedByName ?? wait.byName
      ) ?? owner
      add('answered', resolvedAt, `wait:${waitId}:answered`, resolvedActor, '')
    }
  }

  for (const call of Array.isArray(source.calls) ? source.calls : []) {
    if (!isObject(call)) continue
    const callId = callIdOf(call)
    const callerId = firstId(call, ['callerBotId', 'callerId', 'fromBotId'])
    const calleeId = firstId(call, ['calleeBotId', 'calleeId', 'toBotId'])
    const caller = botActor(callerId, botNames, call.callerName)
    const callee = botActor(calleeId, botNames, call.calleeName)

    const createdAt = stampOf(call.createdAt)
    if (createdAt !== undefined) {
      add('delegated', createdAt, `call:${callId}:created`, caller, `${caller.name} 委派给 ${callee.name}`)
    }

    const settledAt = stampOf(call.settledAt)
    if (settledAt !== undefined) {
      const status = lowerOf(call.status ?? call.state)
      const outcomeKind = status === 'failed'
        ? 'failed'
        : status === 'stopped' || status === 'cancelled'
          ? 'stopped'
          : 'settled'
      const detailText = outcomeKind === 'failed'
        ? errorTextOf(call.error)
        : firstText(call.resultSummary, call.summary)
      add(outcomeKind, settledAt, `call:${callId}:settled`, callee, detailText)
    }

    const deliveredAt = stampOf(call.deliveredAt)
    if (deliveredAt !== undefined) {
      add('settled', deliveredAt, `call:${callId}:delivered`, caller, '回投')
    }
  }

  for (const row of inboxRowsOf(source.inbox)) {
    const at = stampOf(row.createdAt, row.at)
    if (at === undefined) continue
    const rawKind = textOf(row.kind)
    const kind = rawKind === 'result'
      ? 'settled'
      : rawKind === 'request'
        ? 'delegated'
        : rawKind === 'note'
          ? 'note'
          : rawKind !== '' ? rawKind : 'note'
    const rowId = firstId(row, ['id', 'seq', 'inboxId', 'key']) ?? ''
    const actor = inboxActorOf(row, botNames)
    add(kind, at, `inbox:${rowId}`, actor, firstText(row.summary, row.text))
  }

  const timeline = [...events.values()].sort((left, right) => {
    if (left.at !== right.at) return left.at - right.at
    const leftOrder = KIND_ORDER[left.kind] ?? UNKNOWN_KIND_ORDER
    const rightOrder = KIND_ORDER[right.kind] ?? UNKNOWN_KIND_ORDER
    if (leftOrder !== rightOrder) return leftOrder - rightOrder
    if (left.id < right.id) return -1
    if (left.id > right.id) return 1
    return 0
  })

  return { work, events: timeline }
}