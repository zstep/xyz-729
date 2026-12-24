// PengBao addition (2026-12): pure task board and goal model. Projects group
// tasks, shared to-dos, goals and collaboration works into the six-state view
// used by the group board and the home task overview. No store or DOM access.

import { TASK_STATES, normalizeWorkRef, workStateOf } from './collab-model.js'

const GROUP_TASK_STATES = {
  active: 'running',
  review: 'needs_you',
  blocked: 'needs_you',
  done: 'done',
  cancelled: 'cancelled'
}

const OPEN_GROUP_TASK_STATUSES = new Set(['active', 'review', 'blocked'])
const TERMINAL_GROUP_TASK_STATUSES = new Set(['done', 'cancelled'])

const GOAL_STATUSES = new Set(['drafting', 'active', 'paused', 'complete', 'stopped'])
const GOAL_TERMINAL_STATUSES = new Set(['complete', 'stopped'])
const GOAL_STATES = {
  drafting: 'planned',
  active: 'running',
  paused: 'needs_you',
  complete: 'done',
  stopped: 'cancelled'
}
const STAGE_STATUSES = new Set(['pending', 'active', 'done', 'failed', 'skipped'])

// Mirrors collab-model's active work statuses for rows that predate the
// `state: 'active' | 'terminal'` field added with the pengbao-works endpoint.
const ACTIVE_WORK_STATUSES = new Set([
  'idle',
  'queued',
  'running',
  'waiting',
  'paused',
  'needs_verification',
  'stopping'
])
const TERMINAL_WORK_STATUSES = new Set(['done', 'failed', 'stopped'])

const OVERVIEW_LIMIT = 50

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function idOf(value) {
  if (typeof value === 'string' && value !== '') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function textOf(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function textStatus(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function stampOf(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function optionalStamp(value) {
  if (value === undefined || value === null || value === '') return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

function emptyCounts() {
  const counts = {}
  for (const state of TASK_STATES) counts[state] = 0
  return counts
}

function firstText(...values) {
  for (const value of values) {
    const text = textOf(value)
    if (text !== '') return text
  }
  return ''
}

export function taskStateOfGroupTask(task) {
  const raw = typeof task === 'string'
    ? task
    : isObject(task)
      ? task.status
      : undefined
  return GROUP_TASK_STATES[textStatus(raw)] ?? 'waiting_external'
}

export function blockedReasonOf(task) {
  if (!isObject(task)) return ''
  const blocked = task.blocked
  if (blocked === undefined || blocked === null || blocked === false) return ''
  if (!isObject(blocked)) return 'model_failed'
  if (blocked.cause === 'stopped') return 'stopped'
  if (blocked.cause === 'restarted') return 'restarted'
  return 'model_failed'
}

function normalizeStageTask(task, index) {
  const id = textOf(task.id) || `task-${index + 1}`
  const botId = typeof task.botId === 'string' ? task.botId : ''
  const text = typeof task.task === 'string' ? task.task : ''
  const status = textStatus(task.status) || 'pending'
  // The host writes its progress / failure text to `note`; `result` is kept for
  // older data and hand-built goals.
  const result = firstText(task.note, task.result)
  return {
    id,
    botId,
    task: text,
    status,
    ...(result === '' ? {} : { result })
  }
}

function normalizeStage(stage, index) {
  const id = textOf(stage.id) || `stage-${index + 1}`
  const rawStatus = textStatus(stage.status)
  // The host stores a passed stage as `passed`; the view contract uses `done`.
  const status = STAGE_STATUSES.has(rawStatus)
    ? rawStatus
    : rawStatus === 'passed' ? 'done' : 'pending'
  const tasks = Array.isArray(stage.tasks)
    ? stage.tasks.filter(isObject).map(normalizeStageTask)
    : []
  return {
    id,
    title: textOf(stage.title),
    acceptance: textOf(stage.acceptance),
    status,
    tasks
  }
}

function normalizeEvent(event) {
  if (!isObject(event)) return null
  const out = {
    kind: typeof event.kind === 'string' ? event.kind : '',
    by: typeof event.by === 'string' ? event.by : ''
  }
  const at = optionalStamp(event.at)
  if (at !== undefined) out.at = at
  if (typeof event.text === 'string' && event.text !== '') out.text = event.text
  return out
}

const GOAL_FIELDS = ['id', 'title', 'brief', 'objective', 'acceptance', 'constraints', 'stages', 'current', 'events']

function normalizeGoal(goal) {
  if (!isObject(goal) || Object.keys(goal).length === 0) return null
  const rawStatus = textStatus(goal.status)
  const validStatus = GOAL_STATUSES.has(rawStatus)
  const hasFields = GOAL_FIELDS.some(key => goal[key] !== undefined && goal[key] !== null)
  if (!validStatus && !hasFields) return null
  const status = validStatus ? rawStatus : 'drafting'
  const current = optionalStamp(goal.current)
  const stages = Array.isArray(goal.stages)
    ? goal.stages.filter(isObject).map(normalizeStage)
    : []
  const events = Array.isArray(goal.events)
    ? goal.events.map(normalizeEvent).filter(event => event !== null)
    : []
  return {
    id: typeof goal.id === 'string' ? goal.id : '',
    title: textOf(goal.title),
    brief: typeof goal.brief === 'string' ? goal.brief : '',
    objective: typeof goal.objective === 'string' ? goal.objective : '',
    acceptance: typeof goal.acceptance === 'string' ? goal.acceptance : '',
    constraints: Array.isArray(goal.constraints)
      ? goal.constraints.filter(item => typeof item === 'string')
      : [],
    status,
    current: current === undefined ? 0 : current,
    stages,
    events,
    updatedAt: stampOf(goal.updatedAt)
  }
}

export function goalSummary(room) {
  if (!isObject(room)) return null
  return normalizeGoal(room.goal)
}

function goalStateOf(goal) {
  if (goal === null || goal === undefined) return null
  return GOAL_STATES[goal.status] ?? null
}

function botNameTable(bots) {
  const table = new Map()
  const add = (id, value) => {
    const key = idOf(id)
    const name = typeof value === 'string'
      ? value
      : isObject(value) ? value.name : undefined
    const clean = textOf(name)
    if (key !== undefined && clean !== '') table.set(key, clean)
  }
  if (Array.isArray(bots)) {
    for (const bot of bots) {
      if (isObject(bot)) add(bot.id, bot.name)
    }
  } else if (bots instanceof Map) {
    for (const [id, value] of bots) add(id, value)
  } else if (isObject(bots)) {
    for (const [id, value] of Object.entries(bots)) add(id, value)
  }
  return table
}

function nameOf(names, botId) {
  if (typeof botId !== 'string' || botId === '') return ''
  return names.get(botId) ?? botId
}

function taskEntriesOf(tasks) {
  if (Array.isArray(tasks)) {
    return tasks.map((task, index) => [String(index), task])
  }
  if (isObject(tasks)) return Object.entries(tasks)
  return []
}

function workListOf(works) {
  if (Array.isArray(works)) return works
  if (Array.isArray(works?.items)) return works.items
  return []
}

function isActiveWork(work) {
  if (!isObject(work)) return false
  if (work.state === 'active') return true
  if (work.state === 'terminal') return false
  const status = textStatus(work.status)
  if (ACTIVE_WORK_STATUSES.has(status)) return true
  // Unknown / missing status (e.g. legacy rows) stays open rather than
  // disappearing into the finished list.
  return !TERMINAL_WORK_STATUSES.has(status)
}

export function buildRoomBoard({ room, works = [], inbox = null, bots = [] } = {}) {
  const source = isObject(room) ? room : {}
  const names = botNameTable(bots)
  const roomId = idOf(source.id)

  const tasks = []
  const entries = taskEntriesOf(source.tasks)
  for (const [key, raw] of entries) {
    if (!isObject(raw)) continue
    const taskId = idOf(raw.id) ?? key
    const botId = typeof raw.botId === 'string' ? raw.botId : ''
    tasks.push({
      id: taskId,
      botId,
      botName: nameOf(names, botId),
      goal: typeof raw.goal === 'string' ? raw.goal : '',
      status: typeof raw.status === 'string' ? raw.status : '',
      state: taskStateOfGroupTask(raw),
      progress: typeof raw.progress === 'string' ? raw.progress : '',
      result: typeof raw.result === 'string' ? raw.result : '',
      reason: typeof raw.reason === 'string' ? raw.reason : '',
      blocked: isObject(raw.blocked) ? { ...raw.blocked } : null,
      notes: Array.isArray(raw.notes)
        ? raw.notes.filter(isObject).map(note => ({ ...note }))
        : [],
      startedAt: stampOf(raw.startedAt),
      updatedAt: stampOf(raw.updatedAt)
    })
  }
  tasks.sort((left, right) => left.startedAt - right.startedAt)

  const openTasks = []
  const pastTasks = []
  for (const task of tasks) {
    if (TERMINAL_GROUP_TASK_STATUSES.has(textStatus(task.status))) pastTasks.push(task)
    else openTasks.push(task)
  }

  const todos = Array.isArray(source.todos) ? source.todos.filter(isObject) : []
  const goal = normalizeGoal(source.goal)
  const goalState = goalStateOf(goal)

  const boardWorks = roomId === undefined
    ? []
    : workListOf(works).filter(work => isObject(work) && work.roomId === roomId)

  const past = Array.isArray(source.pastGoals)
    ? source.pastGoals.map(normalizeGoal).filter(entry => entry !== null)
    : []

  const summary = emptyCounts()
  for (const task of tasks) summary[task.state] += 1
  if (goalState !== null) summary[goalState] += 1
  for (const todo of todos) summary[todo.done === true ? 'done' : 'planned'] += 1
  for (const work of boardWorks) {
    if (!isActiveWork(work)) continue
    summary[workStateOf(work)] += 1
  }

  return {
    tasks,
    openTasks,
    pastTasks,
    todos,
    summary,
    goal,
    goalState,
    works: boardWorks,
    past
  }
}

function uniqueWorksById(list) {
  const out = []
  const indexById = new Map()
  for (const raw of list) {
    if (!isObject(raw) || Object.keys(raw).length === 0) continue
    const id = idOf(raw.id) ?? idOf(raw.workId)
    if (id === undefined) {
      out.push(raw)
      continue
    }
    const existing = indexById.get(id)
    if (existing === undefined) {
      indexById.set(id, out.length)
      out.push(raw)
      continue
    }
    if (stampOf(raw.updatedAt) >= stampOf(out[existing].updatedAt)) out[existing] = raw
  }
  return out
}

function pickCandidate(current, incoming) {
  const currentIsWork = current.item.source === 'work'
  const incomingIsWork = incoming.item.source === 'work'
  if (currentIsWork !== incomingIsWork) return incomingIsWork ? incoming : current
  return stampOf(incoming.item.updatedAt) >= stampOf(current.item.updatedAt)
    ? incoming
    : current
}

export function buildTaskOverview({ rooms = [], works = [], bots = [], inbox = null } = {}) {
  const roomList = Array.isArray(rooms) ? rooms.filter(isObject) : []
  const names = botNameTable(bots)
  const roomNames = new Map()
  for (const room of roomList) {
    const id = idOf(room.id)
    const name = textOf(room.name)
    if (id !== undefined && name !== '') roomNames.set(id, name)
  }

  const candidates = []
  const add = (item, open, keys = []) => {
    candidates.push({ item, open, keys: keys.filter(key => typeof key === 'string' && key !== '') })
  }
  const workKeysOf = (ref, workId) => [
    ...(ref === undefined ? [] : [`ref:${ref}`]),
    ...(workId === undefined ? [] : [`work:${workId}`])
  ]

  for (const room of roomList) {
    const roomId = idOf(room.id)
    const roomName = textOf(room.name) || undefined
    const roomFields = {
      ...(roomId === undefined ? {} : { roomId }),
      ...(roomName === undefined ? {} : { roomName })
    }

    const goal = normalizeGoal(room.goal)
    if (goal !== null) {
      const adminId = idOf(room.admin)
      add({
        key: `goal:${roomId ?? ''}:${goal.id || 'current'}`,
        state: goalStateOf(goal),
        title: firstText(goal.title, goal.objective, goal.brief),
        ...(adminId === undefined ? {} : { ownerBotId: adminId, ownerName: nameOf(names, adminId) }),
        ...roomFields,
        source: 'goal',
        updatedAt: goal.updatedAt || stampOf(room.updatedAt)
      }, !GOAL_TERMINAL_STATUSES.has(goal.status))
    }

    for (const [key, raw] of taskEntriesOf(room.tasks)) {
      if (!isObject(raw)) continue
      const taskId = idOf(raw.id) ?? key
      const botId = idOf(raw.botId)
      const ref = normalizeWorkRef(raw.workRef ?? raw.ref)
      // The host does not write workRef on room tasks yet; only tasks that
      // carry an explicit workRef / workId are linked back to their work.
      const linkedWorkId = idOf(raw.workId)
      const status = textStatus(raw.status)
      add({
        key: `task:${roomId ?? ''}:${taskId}`,
        state: taskStateOfGroupTask(raw),
        title: firstText(raw.goal, raw.title, raw.text),
        ...(botId === undefined ? {} : { ownerBotId: botId, ownerName: nameOf(names, botId) }),
        ...roomFields,
        ...(ref === undefined ? {} : { workRef: ref }),
        source: 'task',
        updatedAt: stampOf(raw.updatedAt ?? raw.startedAt)
      }, !TERMINAL_GROUP_TASK_STATUSES.has(status), workKeysOf(ref, linkedWorkId))
    }

    if (Array.isArray(room.todos)) {
      room.todos.forEach((raw, index) => {
        if (!isObject(raw) || raw.done === true) return
        const todoId = idOf(raw.id) ?? String(index)
        add({
          key: `todo:${roomId ?? ''}:${todoId}`,
          state: 'planned',
          title: firstText(raw.text, raw.title),
          ...roomFields,
          source: 'todo',
          updatedAt: stampOf(raw.updatedAt ?? raw.createdAt)
        }, true)
      })
    }
  }

  const worksById = uniqueWorksById(workListOf(works))
  worksById.forEach((raw, index) => {
    const workId = idOf(raw.id) ?? idOf(raw.workId)
    const ref = normalizeWorkRef(raw.workRef ?? raw.ref)
    const botId = idOf(raw.botId)
    const workRoomId = idOf(raw.roomId)
    const workRoomName = textOf(raw.roomName)
      || (workRoomId === undefined ? '' : (roomNames.get(workRoomId) ?? ''))
    add({
      key: `work:${workId ?? ref ?? `i${index}`}`,
      state: workStateOf(raw),
      title: firstText(raw.title, raw.summary, raw.kind),
      ...(botId === undefined ? {} : {
        ownerBotId: botId,
        ownerName: textOf(raw.botName) || nameOf(names, botId)
      }),
      ...(workRoomId === undefined ? {} : { roomId: workRoomId }),
      ...(workRoomName === '' ? {} : { roomName: workRoomName }),
      ...(ref === undefined ? {} : { workRef: ref }),
      source: 'work',
      updatedAt: stampOf(raw.updatedAt ?? raw.finishedAt ?? raw.createdAt)
    }, isActiveWork(raw), workKeysOf(ref, idOf(raw.id) ?? idOf(raw.workId)))
  })

  // Only explicit links (workRef / workId) identify the same piece of work
  // across sources: keep one row, preferring the work projection over group
  // tasks and the newest row otherwise. Tasks without a link stay separate rows.
  const kept = []
  const indexByKey = new Map()
  for (const candidate of candidates) {
    let existing = -1
    for (const key of candidate.keys) {
      const index = indexByKey.get(key)
      if (index !== undefined) {
        existing = index
        break
      }
    }
    if (existing === -1) {
      const index = kept.length
      kept.push(candidate)
      for (const key of candidate.keys) {
        if (!indexByKey.has(key)) indexByKey.set(key, index)
      }
      continue
    }
    const chosen = pickCandidate(kept[existing], candidate)
    kept[existing] = chosen
    for (const key of candidate.keys) {
      if (!indexByKey.has(key)) indexByKey.set(key, existing)
    }
  }

  const open = []
  const recent = []
  for (const candidate of kept) {
    if (candidate.open) open.push(candidate.item)
    else recent.push(candidate.item)
  }
  open.sort((left, right) => right.updatedAt - left.updatedAt)
  recent.sort((left, right) => right.updatedAt - left.updatedAt)
  return {
    open: open.slice(0, OVERVIEW_LIMIT),
    recent: recent.slice(0, OVERVIEW_LIMIT)
  }
}

export function overviewCounts(overview) {
  const counts = emptyCounts()
  if (!isObject(overview)) return counts
  for (const list of [overview.open, overview.recent]) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (!isObject(item)) continue
      if (Object.prototype.hasOwnProperty.call(counts, item.state)) counts[item.state] += 1
    }
  }
  return counts
}

// Six-state counts split by origin: `tasks` (goals, group tasks and to-dos)
// and `works` (delegated work). The two stay separate because room tasks do
// not always carry a workRef to link them to a work yet.
export function overviewSourceCounts(overview) {
  const counts = { tasks: emptyCounts(), works: emptyCounts() }
  if (!isObject(overview)) return counts
  for (const list of [overview.open, overview.recent]) {
    if (!Array.isArray(list)) continue
    for (const item of list) {
      if (!isObject(item)) continue
      const bucket = item.source === 'work' ? counts.works : counts.tasks
      if (Object.prototype.hasOwnProperty.call(bucket, item.state)) bucket[item.state] += 1
    }
  }
  return counts
}