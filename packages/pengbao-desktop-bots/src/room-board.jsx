// PengBao addition (2026-12): in-group task board, shared to-dos and goal
// panel. Reads the pure board projection from task-board-model.js and talks
// to the task/todo/goal endpoints through the injected Bot runtime.
import React from 'react'
import { normalizeWorkRef, workStateOf } from './collab-model.js'
import { roomTitle } from './group-model.js'
import { errorMessage, resolveMessage } from './locales.js'
import { blockedReasonOf, buildRoomBoard, goalSummary, taskStateOfGroupTask } from './task-board-model.js'

const TASK_STATE_KEYS = {
  planned: 'collab.planned',
  running: 'collab.running',
  needs_you: 'collab.needsYou',
  waiting_external: 'collab.waiting',
  done: 'collab.done',
  cancelled: 'collab.cancelled'
}

const BLOCKED_REASON_KEYS = {
  model_failed: 'board.blocked.model_failed',
  stopped: 'board.blocked.stopped',
  restarted: 'board.blocked.restarted'
}

const GOAL_STATUS_KEYS = {
  drafting: 'board.goal.status.drafting',
  active: 'board.goal.status.active',
  paused: 'board.goal.status.paused',
  complete: 'board.goal.status.complete',
  stopped: 'board.goal.status.stopped'
}

const GOAL_STATUSES = new Set(['drafting', 'active', 'paused', 'complete', 'stopped'])

const STAGE_STATUS_KEYS = {
  pending: 'board.stage.pending',
  active: 'board.stage.active',
  done: 'board.stage.done',
  failed: 'board.stage.failed',
  skipped: 'board.stage.skipped'
}

const STAGE_TASK_STATUS_KEYS = {
  pending: 'board.stageTask.pending',
  working: 'board.stageTask.working',
  reported: 'board.stageTask.reported',
  done: 'board.stageTask.done',
  failed: 'board.stageTask.failed',
  skipped: 'board.stageTask.skipped'
}

const EVENT_KEYS = {
  draft: 'board.goal.event.draft',
  start: 'board.goal.event.start',
  pass: 'board.goal.event.pass',
  rework: 'board.goal.event.rework',
  revise: 'board.goal.event.revise',
  pause: 'board.goal.event.pause',
  resume: 'board.goal.event.resume',
  complete: 'board.goal.event.complete',
  stop: 'board.goal.event.stop'
}

const PAST_TASK_STATUSES = new Set(['done', 'cancelled'])

const TABS = [
  { id: 'tasks', labelKey: 'board.tabTasks' },
  { id: 'goal', labelKey: 'board.tabGoal' }
]

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : ''
}

function botNameOf(bots, botId) {
  if (typeof botId !== 'string' || botId === '') return ''
  if (Array.isArray(bots)) {
    const bot = bots.find(candidate => isObject(candidate) && candidate.id === botId)
    return bot !== undefined ? nonEmptyString(bot.name) : ''
  }
  if (bots instanceof Map) {
    const value = bots.get(botId)
    if (isObject(value)) return nonEmptyString(value.name)
    return nonEmptyString(value)
  }
  if (isObject(bots)) {
    const value = bots[botId]
    if (isObject(value)) return nonEmptyString(value.name)
    return nonEmptyString(value)
  }
  return ''
}

function botListOf(bots) {
  return Array.isArray(bots) ? bots.filter(isObject) : []
}

function taskStatusOf(task) {
  return isObject(task) && typeof task.status === 'string' ? task.status.trim().toLowerCase() : ''
}

function ownerNameOf(task, bots, t) {
  const given = nonEmptyString(task?.botName)
  const fromBots = botNameOf(bots, task?.botId)
  const id = nonEmptyString(task?.botId)
  return given || fromBots || id || t('group.unknownMember')
}

function stateLabel(t, state) {
  const key = TASK_STATE_KEYS[state]
  return key !== undefined ? t(key) : t(TASK_STATE_KEYS.waiting_external)
}

function stageStatusLabel(t, status) {
  const key = STAGE_STATUS_KEYS[status]
  return key !== undefined ? t(key) : status
}

function stageTaskStatusLabel(t, status) {
  const key = STAGE_TASK_STATUS_KEYS[status]
  return key !== undefined ? t(key) : status
}

function eventLabel(t, event) {
  const key = EVENT_KEYS[event?.kind]
  if (key !== undefined) return t(key)
  const text = nonEmptyString(event?.text)
  return text || nonEmptyString(event?.kind)
}

function formatClock(value) {
  const stamp = Number(value)
  if (!Number.isFinite(stamp) || stamp <= 0) return ''
  const date = new Date(stamp)
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

function boardErrorText(t, error) {
  if (error !== null && typeof error === 'object') {
    const message = typeof error.message === 'string' ? error.message.trim() : ''
    const code = typeof error.code === 'string' ? error.code : ''
    if (message !== '' && message !== code) return message
  }
  return errorMessage(t, error)
}

function roomFromResult(result, roomId) {
  if (!isObject(result) || roomId === '') return null
  const candidates = []
  if (Array.isArray(result.rooms)) candidates.push(...result.rooms)
  if (isObject(result.room)) candidates.push(result.room)
  if (isObject(result.state) && Array.isArray(result.state.rooms)) candidates.push(...result.state.rooms)
  for (const candidate of candidates) {
    if (isObject(candidate) && candidate.id === roomId) return candidate
  }
  return null
}

function initialGoalOf(board, room) {
  if (isObject(board) && Object.prototype.hasOwnProperty.call(board, 'goal')) {
    return isObject(board.goal) ? board.goal : null
  }
  return goalSummary(room)
}

function nextGoalOf(result, roomId, current, action) {
  const viewRoom = roomFromResult(result, roomId)
  if (viewRoom !== null && Object.prototype.hasOwnProperty.call(viewRoom, 'goal')) {
    return goalSummary(viewRoom)
  }
  if (isObject(result) && Object.prototype.hasOwnProperty.call(result, 'goal')) {
    return goalSummary(result)
  }
  if (action === 'clear') return null
  if (action === 'pause') return { ...current, status: 'paused' }
  if (action === 'resume') return { ...current, status: 'active' }
  if (action === 'stop') return { ...current, status: 'stopped' }
  return current
}

function draftedGoalOf(result, roomId, text) {
  const viewRoom = roomFromResult(result, roomId)
  if (viewRoom !== null) {
    const goal = goalSummary(viewRoom)
    if (goal !== null) return goal
  }
  if (isObject(result) && isObject(result.goal)) {
    const goal = goalSummary(result)
    if (goal !== null) return goal
  }
  return {
    id: '',
    title: text.split('\n')[0],
    brief: text,
    objective: '',
    acceptance: '',
    constraints: [],
    status: 'drafting',
    current: 0,
    stages: [],
    events: [],
    updatedAt: Date.now()
  }
}

function useMountedRef() {
  const mountedRef = React.useRef(true)
  React.useEffect(() => () => {
    mountedRef.current = false
  }, [])
  return mountedRef
}

function useEscapeClose(onClose) {
  React.useEffect(() => {
    if (typeof onClose !== 'function') return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    if (!doc || typeof doc.addEventListener !== 'function') return undefined
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc')) {
        if (typeof event.preventDefault === 'function') {
          try {
            event.preventDefault()
          } catch {
            // Ignore synthetic events.
          }
        }
        onClose()
      }
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => {
      doc.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])
}

export function RoomTodosPanel({ room, t, runtime, onChanged, busy }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const roomId = nonEmptyString(room?.id)
  const mountedRef = useMountedRef()
  const todosOf = React.useCallback(source => (
    Array.isArray(source?.todos) ? source.todos.filter(isObject) : []
  ), [])
  const [todos, setTodos] = React.useState(() => todosOf(room))
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState(null)

  React.useEffect(() => {
    setTodos(todosOf(room))
  }, [room, todosOf])

  const locked = busy === true || pending

  async function notifyChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // The mutation succeeded; refreshing the parent is best-effort.
    }
  }

  async function mutate(payload, fallback) {
    if (locked || roomId === '') return
    if (!runtime || typeof runtime.roomTodo !== 'function') {
      setError(new Error(tr('error.failed')))
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = await runtime.roomTodo(payload)
      if (!mountedRef.current) return
      const next = Array.isArray(result?.todos) ? result.todos.filter(isObject) : fallback()
      setTodos(next)
      await notifyChanged()
    } catch (failure) {
      if (mountedRef.current) setError(failure)
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  function toggle(todo) {
    const id = nonEmptyString(todo.id)
    const nextDone = todo.done !== true
    void mutate(
      { roomId, id, done: nextDone },
      () => todos.map(item => (item.id === todo.id ? { ...item, done: nextDone } : item))
    )
  }

  function remove(todo) {
    const id = nonEmptyString(todo.id)
    void mutate(
      { roomId, action: 'remove', id },
      () => todos.filter(item => item.id !== todo.id)
    )
  }

  function clearDone() {
    void mutate(
      { roomId, action: 'clear' },
      () => todos.filter(item => item.done !== true)
    )
  }

  const doneCount = todos.filter(item => item.done === true).length

  return (
    <section className="dshBotsBoardTodos" data-room-todos>
      <div className="dshBotsBoardSectionHead">
        <h4 className="dshBotsBoardSectionTitle">{tr('board.todos.title')}</h4>
        {doneCount > 0 ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="todo-clear"
            disabled={locked}
            onClick={clearDone}
          >
            {tr('board.todos.clearDone')}
          </button>
        ) : null}
      </div>
      <p className="dshBotsHint">{tr('board.todos.note')}</p>
      {error !== null ? (
        <p className="dshBotsError" role="alert" data-board-error>{boardErrorText(tr, error)}</p>
      ) : null}
      {todos.length === 0 ? (
        <p className="dshBotsEmpty" data-todos-empty>{tr('board.todos.empty')}</p>
      ) : (
        <ul className="dshBotsBoardTodoList">
          {todos.map((todo, index) => {
            const id = nonEmptyString(todo.id)
            const done = todo.done === true
            const text = nonEmptyString(todo.text) || nonEmptyString(todo.title)
            return (
              <li
                key={id || `todo-${index}`}
                className="dshBotsBoardTodo"
                data-todo-id={id}
                data-todo-done={done ? 'true' : 'false'}
              >
                <label className="dshBotsBoardTodoLabel">
                  <input
                    type="checkbox"
                    checked={done}
                    disabled={locked}
                    onChange={() => toggle(todo)}
                  />
                  <span className="dshBotsBoardTodoText">{text}</span>
                </label>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-action="todo-remove"
                  disabled={locked}
                  onClick={() => remove(todo)}
                >
                  {tr('board.todos.remove')}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export function RoomTasksPanel({ room, board, bots, t, runtime, onChanged, busy }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const base = React.useMemo(() => (isObject(room) ? room : {}), [room])
  const roomId = nonEmptyString(base.id)
  const mountedRef = useMountedRef()
  const builtBoard = React.useMemo(
    () => (isObject(board) ? board : buildRoomBoard({ room: base, works: [], bots })),
    [board, base, bots]
  )
  const boardTasks = Array.isArray(builtBoard.tasks) ? builtBoard.tasks : []
  const [tasks, setTasks] = React.useState(boardTasks)
  const [error, setError] = React.useState(null)
  const [pending, setPending] = React.useState(false)
  const [noteTaskId, setNoteTaskId] = React.useState('')
  const [noteText, setNoteText] = React.useState('')
  const [confirmCancelId, setConfirmCancelId] = React.useState('')

  React.useEffect(() => {
    setTasks(boardTasks)
  }, [builtBoard]) // eslint-disable-line react-hooks/exhaustive-deps

  const locked = busy === true || pending

  async function notifyChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // The mutation succeeded; refreshing the parent is best-effort.
    }
  }

  function tasksOfRoomView(viewRoom) {
    return buildRoomBoard({
      room: viewRoom,
      works: Array.isArray(builtBoard.works) ? builtBoard.works : [],
      bots
    }).tasks
  }

  async function submitNote(task) {
    const id = nonEmptyString(task.id)
    const text = noteText.trim()
    if (text === '' || id === '' || locked || roomId === '') return
    if (!runtime || typeof runtime.taskNote !== 'function') {
      setError(new Error(tr('error.failed')))
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = await runtime.taskNote({ roomId, id, text })
      if (!mountedRef.current) return
      const viewRoom = roomFromResult(result, roomId)
      if (viewRoom !== null) {
        setTasks(tasksOfRoomView(viewRoom))
      } else {
        setTasks(prev => prev.map(item => (
          item.id === id
            ? { ...item, notes: [...(Array.isArray(item.notes) ? item.notes : []), { at: Date.now(), by: 'user', text }] }
            : item
        )))
      }
      setNoteTaskId('')
      setNoteText('')
      await notifyChanged()
    } catch (failure) {
      if (mountedRef.current) setError(failure)
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  async function cancelTask(task) {
    const id = nonEmptyString(task.id)
    if (id === '' || locked || roomId === '') return
    if (!runtime || typeof runtime.taskCancel !== 'function') {
      setError(new Error(tr('error.failed')))
      setConfirmCancelId('')
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = await runtime.taskCancel({ roomId, id })
      if (!mountedRef.current) return
      const viewRoom = roomFromResult(result, roomId)
      if (viewRoom !== null) {
        setTasks(tasksOfRoomView(viewRoom))
      } else {
        setTasks(prev => prev.map(item => (
          item.id === id ? { ...item, status: 'cancelled', blocked: null } : item
        )))
      }
      setConfirmCancelId('')
      await notifyChanged()
    } catch (failure) {
      if (mountedRef.current) {
        setConfirmCancelId('')
        setError(failure)
      }
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  const openTasks = tasks.filter(task => !PAST_TASK_STATUSES.has(taskStatusOf(task)))
  const pastTasks = tasks.filter(task => PAST_TASK_STATUSES.has(taskStatusOf(task)))
  const works = Array.isArray(builtBoard.works) ? builtBoard.works.filter(isObject) : []

  function renderTask(task) {
    const id = nonEmptyString(task.id)
    const status = taskStatusOf(task)
    const isOpen = !PAST_TASK_STATUSES.has(status)
    const state = taskStateOfGroupTask(task)
    const blockedCode = blockedReasonOf(task)
    const blockedKey = BLOCKED_REASON_KEYS[blockedCode]
    const notes = Array.isArray(task.notes) ? task.notes.filter(isObject).slice(-3) : []
    const progress = nonEmptyString(task.progress)
    const result = nonEmptyString(task.result)
    const reason = nonEmptyString(task.reason)
    const noteOpen = isOpen && noteTaskId === id
    const confirmCancel = isOpen && confirmCancelId === id
    return (
      <li
        key={id || `task-${task.startedAt ?? 0}`}
        className="dshBotsBoardTask"
        data-task-id={id}
        data-task-state={state}
      >
        <div className="dshBotsBoardTaskHead">
          <span className="dshBotsBoardTaskId">{`#${id}`}</span>
          <span className="dshBotsBoardTaskOwner">{ownerNameOf(task, bots, tr)}</span>
          <span
            className={`dshBotsBadge dshBotsBoardState dshBotsCollabState dshBotsCollabState-${state}`}
            data-task-state-badge={state}
          >
            {stateLabel(tr, state)}
          </span>
        </div>
        {nonEmptyString(task.goal) !== '' ? (
          <p className="dshBotsBoardTaskGoal">{task.goal}</p>
        ) : null}
        {progress !== '' ? (
          <p className="dshBotsBoardTaskProgress" data-task-progress>{tr('board.progress', { text: progress })}</p>
        ) : null}
        {blockedKey !== undefined ? (
          <p className="dshBotsBoardTaskBlocked" data-blocked-reason={blockedCode}>{tr(blockedKey)}</p>
        ) : null}
        {result !== '' ? (
          <p className="dshBotsBoardTaskResult" data-task-result>{tr('board.result', { text: result })}</p>
        ) : null}
        {reason !== '' ? (
          <p className="dshBotsBoardTaskReason" data-task-reason>{tr('board.reason', { text: reason })}</p>
        ) : null}
        {notes.length > 0 ? (
          <ul className="dshBotsBoardNotes" data-task-notes>
            {notes.map((note, index) => (
              <li
                key={`${note.at ?? index}-${index}`}
                className="dshBotsBoardNote"
                data-task-note
              >
                <span>{nonEmptyString(note.text)}</span>
                {nonEmptyString(note.by) !== '' ? (
                  <span className="dshBotsBoardNoteBy">{` · ${note.by}`}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {isOpen ? (
          <div className="dshBotsBoardTaskActions">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="task-note-open"
              disabled={locked}
              onClick={() => {
                setConfirmCancelId('')
                setNoteTaskId(noteOpen ? '' : id)
                setNoteText('')
              }}
            >
              {tr('board.noteOpen')}
            </button>
            {noteOpen ? (
              <div className="dshBotsBoardNoteForm">
                <input
                  type="text"
                  data-field="task-note"
                  value={noteText}
                  placeholder={tr('board.notePlaceholder')}
                  aria-label={tr('board.notePlaceholder')}
                  disabled={locked}
                  onChange={event => setNoteText(event.target.value)}
                />
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
                  data-action="task-note-submit"
                  disabled={locked || noteText.trim() === ''}
                  onClick={() => { void submitNote(task) }}
                >
                  {tr('board.noteSubmit')}
                </button>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-action="task-note-close"
                  disabled={locked}
                  onClick={() => { setNoteTaskId(''); setNoteText('') }}
                >
                  {tr('common.cancel')}
                </button>
              </div>
            ) : null}
            {confirmCancel ? (
              <span className="dshBotsBoardConfirm">
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-action="task-cancel-confirm"
                  disabled={locked}
                  onClick={() => { void cancelTask(task) }}
                >
                  {tr('board.cancelConfirm')}
                </button>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-action="task-cancel-dismiss"
                  disabled={locked}
                  onClick={() => setConfirmCancelId('')}
                >
                  {tr('board.cancelDismiss')}
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-action="task-cancel"
                disabled={locked}
                onClick={() => {
                  setNoteTaskId('')
                  setConfirmCancelId(id)
                }}
              >
                {tr('board.cancelTask')}
              </button>
            )}
          </div>
        ) : null}
      </li>
    )
  }

  return (
    <div className="dshBotsBoardTasks" data-room-tasks>
      <RoomTodosPanel
        room={base}
        t={tr}
        runtime={runtime}
        onChanged={onChanged}
        busy={locked}
      />
      {error !== null ? (
        <p className="dshBotsError" role="alert" data-board-error>{boardErrorText(tr, error)}</p>
      ) : null}
      {tasks.length === 0 ? (
        <p className="dshBotsEmpty" data-tasks-empty>{tr('board.tasksEmpty')}</p>
      ) : (
        <React.Fragment>
          {openTasks.length > 0 ? (
            <section className="dshBotsBoardSection">
              <h4 className="dshBotsBoardSectionTitle" data-board-section="open">{tr('board.open')}</h4>
              <ul className="dshBotsBoardTaskList">{openTasks.map(renderTask)}</ul>
            </section>
          ) : null}
          {pastTasks.length > 0 ? (
            <section className="dshBotsBoardSection">
              <h4 className="dshBotsBoardSectionTitle" data-board-section="past">{tr('board.past')}</h4>
              <ul className="dshBotsBoardTaskList">{pastTasks.map(renderTask)}</ul>
            </section>
          ) : null}
        </React.Fragment>
      )}
      {works.length > 0 ? (
        <section className="dshBotsBoardSection" data-board-works>
          <h4 className="dshBotsBoardSectionTitle">{tr('board.works')}</h4>
          <ul className="dshBotsBoardWorkList">
            {works.map((work, index) => {
              const workId = nonEmptyString(work.id) || `work-${index}`
              const ref = normalizeWorkRef(work.workRef ?? work.ref) ?? nonEmptyString(work.id)
              const state = workStateOf(work)
              const owner = nonEmptyString(work.botName)
                || botNameOf(bots, work.botId)
                || nonEmptyString(work.botId)
                || tr('group.unknownMember')
              const title = nonEmptyString(work.title) || nonEmptyString(work.summary) || nonEmptyString(work.kind)
              return (
                <li
                  key={workId}
                  className="dshBotsBoardWorkRow"
                  data-work-row={workId}
                  data-work-ref={ref}
                  data-work-state={state}
                >
                  <span className="dshBotsBoardTaskId">{ref !== '' ? `#${ref}` : ''}</span>
                  <span className="dshBotsBoardTaskOwner">{owner}</span>
                  <span className="dshBotsBoardWorkTitle">{title}</span>
                  <span className={`dshBotsBadge dshBotsBoardState dshBotsCollabState dshBotsCollabState-${state}`}>
                    {stateLabel(tr, state)}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export function RoomGoalPanel({ room, board, t, runtime, onChanged, busy, bots, mainBotIds }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const base = React.useMemo(() => (isObject(room) ? room : {}), [room])
  const roomId = nonEmptyString(base.id)
  const botList = botListOf(bots)
  const mountedRef = useMountedRef()
  const builtBoard = React.useMemo(
    () => (isObject(board) ? board : buildRoomBoard({ room: base, works: [], bots })),
    [board, base, bots]
  )
  const initialGoal = React.useMemo(() => initialGoalOf(builtBoard, base), [builtBoard, base])
  const [goal, setGoal] = React.useState(initialGoal)
  const [error, setError] = React.useState(null)
  const [pending, setPending] = React.useState(false)
  const [draftText, setDraftText] = React.useState('')
  const [stopWork, setStopWork] = React.useState(false)
  const [confirmStop, setConfirmStop] = React.useState(false)

  React.useEffect(() => {
    setGoal(initialGoal)
  }, [initialGoal])

  const locked = busy === true || pending
  const rawStatus = goal !== null && isObject(goal) && typeof goal.status === 'string'
    ? goal.status.trim().toLowerCase()
    : ''
  const goalStatus = goal === null ? null : (GOAL_STATUSES.has(rawStatus) ? rawStatus : 'drafting')

  async function notifyChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // The mutation succeeded; refreshing the parent is best-effort.
    }
  }

  async function handleDraft() {
    const text = draftText.trim()
    if (text === '' || locked || roomId === '') return
    if (!runtime || typeof runtime.goalDraft !== 'function') {
      setError(new Error(tr('error.failed')))
      return
    }
    setError(null)
    setPending(true)
    try {
      const result = await runtime.goalDraft({ roomId, text })
      if (!mountedRef.current) return
      setGoal(draftedGoalOf(result, roomId, text))
      setDraftText('')
      await notifyChanged()
    } catch (failure) {
      if (mountedRef.current) setError(failure)
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  async function runControl(action, options = {}) {
    if (locked || goal === null) return
    const goalId = nonEmptyString(goal.id)
    if (goalId === '' || roomId === '') {
      setError(new Error(tr('error.failed')))
      return
    }
    if (!runtime || typeof runtime.goalControl !== 'function') {
      setError(new Error(tr('error.failed')))
      return
    }
    setError(null)
    setPending(true)
    try {
      const payload = {
        roomId,
        goalId,
        action,
        ...(options.stopWork === true ? { stopWork: true } : {})
      }
      const result = await runtime.goalControl(payload)
      if (!mountedRef.current) return
      setGoal(nextGoalOf(result, roomId, goal, action))
      setConfirmStop(false)
      await notifyChanged()
    } catch (failure) {
      if (mountedRef.current) setError(failure)
    } finally {
      if (mountedRef.current) setPending(false)
    }
  }

  const memberIds = new Set((Array.isArray(base.members) ? base.members : []).filter(id => typeof id === 'string' && id !== ''))
  const adminId = nonEmptyString(base.admin)
  const adminPresent = adminId !== '' && (
    memberIds.size === 0
      ? botList.some(bot => bot.id === adminId)
      : memberIds.has(adminId)
  )
  const mainIdSet = new Set(Array.isArray(mainBotIds) ? mainBotIds.filter(id => typeof id === 'string' && id !== '') : [])
  const mainPresent = botList.some(bot => (
    (mainIdSet.has(bot.id) || bot.main === true || bot.isMain === true || bot.role === '主理 Bot')
    && (memberIds.size === 0 || memberIds.has(bot.id))
  ))
  // Only drafting (goal-draft) and resume need an admin Bot; pause, stop and
  // clear are allowed for the user without one.
  const needsOperator = goalStatus === null || goalStatus === 'drafting' || goalStatus === 'paused'
  const showOperatorHint = needsOperator && !adminPresent && !mainPresent

  const statusBadge = goalStatus !== null
    ? (
      <span
        className="dshBotsBadge dshBotsBoardState dshBotsBoardGoalStatus"
        data-goal-status={goalStatus}
      >
        {tr(GOAL_STATUS_KEYS[goalStatus] ?? GOAL_STATUS_KEYS.drafting)}
      </span>
    )
    : null

  let body
  if (goal === null) {
    body = (
      <div className="dshBotsBoardGoalNone" data-goal-empty>
        <p className="dshBotsHint">{tr('board.goal.none')}</p>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-goal-brief">{tr('board.goal.briefLabel')}</label>
          <textarea
            id="dsh-bots-goal-brief"
            data-field="goal-brief"
            rows={3}
            value={draftText}
            placeholder={tr('board.goal.placeholder')}
            disabled={locked}
            onChange={event => setDraftText(event.target.value)}
          />
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
            data-action="goal-draft"
            disabled={locked || draftText.trim() === ''}
            onClick={() => { void handleDraft() }}
          >
            {tr('board.goal.draft')}
          </button>
        </div>
      </div>
    )
  } else {
    const events = Array.isArray(goal.events) ? goal.events.filter(isObject).slice(-10) : []
    const stages = Array.isArray(goal.stages) ? goal.stages.filter(isObject) : []
    const constraints = Array.isArray(goal.constraints)
      ? goal.constraints.filter(item => typeof item === 'string' && item.trim() !== '')
      : []
    const title = nonEmptyString(goal.title) || nonEmptyString(goal.brief)
    const brief = nonEmptyString(goal.brief)
    const objective = nonEmptyString(goal.objective)
    const acceptance = nonEmptyString(goal.acceptance)
    const controllable = goalStatus === 'active' || goalStatus === 'paused'
    const clearable = goalStatus === 'drafting' || goalStatus === 'complete' || goalStatus === 'stopped'

    body = (
      <div className="dshBotsBoardGoalBody" data-goal-content>
        <div className="dshBotsBoardGoalHead">
          <h4 className="dshBotsBoardGoalTitle" data-goal-title>{title}</h4>
          {statusBadge}
        </div>
        {goalStatus === 'drafting' ? (
          <React.Fragment>
            {brief !== '' ? <p className="dshBotsBoardGoalBrief" data-goal-brief>{brief}</p> : null}
            <p className="dshBotsHint" data-goal-drafting-hint>{tr('board.goal.drafting')}</p>
          </React.Fragment>
        ) : null}
        {objective !== '' ? (
          <div className="dshBotsBoardGoalSection" data-goal-objective>
            <h5 className="dshBotsBoardGoalLabel">{tr('board.goal.objective')}</h5>
            <p className="dshBotsBoardGoalText">{objective}</p>
          </div>
        ) : null}
        {acceptance !== '' ? (
          <div className="dshBotsBoardGoalSection" data-goal-acceptance>
            <h5 className="dshBotsBoardGoalLabel">{tr('board.goal.acceptance')}</h5>
            <p className="dshBotsBoardGoalText">{acceptance}</p>
          </div>
        ) : null}
        {constraints.length > 0 ? (
          <div className="dshBotsBoardGoalSection" data-goal-constraints>
            <h5 className="dshBotsBoardGoalLabel">{tr('board.goal.constraints')}</h5>
            <ul className="dshBotsBoardGoalRules">
              {constraints.map((rule, index) => <li key={index}>{rule}</li>)}
            </ul>
          </div>
        ) : null}
        {stages.length > 0 ? (
          <div className="dshBotsBoardGoalSection" data-goal-stages>
            <h5 className="dshBotsBoardGoalLabel">{tr('board.goal.stages')}</h5>
            <ol className="dshBotsBoardStages">
              {stages.map((stage, stageIndex) => {
                const stageId = nonEmptyString(stage.id) || `stage-${stageIndex + 1}`
                const stageStatus = nonEmptyString(stage.status) || 'pending'
                const stageTasks = Array.isArray(stage.tasks) ? stage.tasks.filter(isObject) : []
                const stageAcceptance = nonEmptyString(stage.acceptance)
                return (
                  <li
                    key={stageId}
                    className="dshBotsBoardStage"
                    data-stage-id={stageId}
                    data-stage-status={stageStatus}
                  >
                    <div className="dshBotsBoardStageHead">
                      <span className="dshBotsBoardStageIndex">{stageIndex + 1}</span>
                      <span className="dshBotsBoardStageTitle">{stage.title}</span>
                      <span className="dshBotsBadge dshBotsBoardStageStatus">{stageStatusLabel(tr, stageStatus)}</span>
                    </div>
                    {stageAcceptance !== '' ? (
                      <p className="dshBotsBoardStageAcceptance" data-stage-acceptance>
                        {tr('board.goal.stageDoneWhen', { text: stageAcceptance })}
                      </p>
                    ) : null}
                    {stageTasks.length > 0 ? (
                      <ul className="dshBotsBoardStageTasks">
                        {stageTasks.map((task, taskIndex) => {
                          const taskStatus = nonEmptyString(task.status) || 'pending'
                          const taskResult = nonEmptyString(task.result) || nonEmptyString(task.note)
                          const botName = nonEmptyString(task.botName)
                            || botNameOf(bots, task.botId)
                            || nonEmptyString(task.botId)
                            || tr('group.unknownMember')
                          return (
                            <li
                              key={nonEmptyString(task.id) || `task-${taskIndex}`}
                              className="dshBotsBoardStageTask"
                              data-stage-task
                              data-stage-task-status={taskStatus}
                            >
                              <span data-stage-task-bot>{botName}</span>
                              <span>{' · '}</span>
                              <span data-stage-task-text>{task.task}</span>
                              <span>{' · '}</span>
                              <span data-stage-task-status-text>{stageTaskStatusLabel(tr, taskStatus)}</span>
                              {taskResult !== '' ? (
                                <React.Fragment>
                                  <span>{' · '}</span>
                                  <span data-stage-task-result>{taskResult}</span>
                                </React.Fragment>
                              ) : null}
                            </li>
                          )
                        })}
                      </ul>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          </div>
        ) : null}
        {events.length > 0 ? (
          <div className="dshBotsBoardGoalSection" data-goal-timeline>
            <h5 className="dshBotsBoardGoalLabel">{tr('board.goal.events')}</h5>
            <ul className="dshBotsBoardEvents">
              {events.map((event, index) => {
                const label = eventLabel(tr, event)
                const eventText = nonEmptyString(event.text)
                const at = formatClock(event.at)
                return (
                  <li
                    key={`${event.at ?? index}-${index}`}
                    className="dshBotsBoardEvent"
                    data-goal-event={event.kind}
                  >
                    <span>{label}</span>
                    {eventText !== '' && eventText !== label ? (
                      <span className="dshBotsBoardEventText" data-goal-event-text>{` · ${eventText}`}</span>
                    ) : null}
                    {nonEmptyString(event.by) !== '' ? (
                      <span className="dshBotsBoardEventBy">{` · ${event.by}`}</span>
                    ) : null}
                    {at !== '' ? (
                      <time
                        className="dshBotsBoardEventTime"
                        dateTime={new Date(Number(event.at)).toISOString()}
                        data-goal-event-time
                      >
                        {` · ${at}`}
                      </time>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
        {controllable || clearable ? (
          <div className="dshBotsBoardGoalActions">
            {goalStatus === 'active' ? (
              <React.Fragment>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-action="goal-pause"
                  disabled={locked}
                  onClick={() => { void runControl('pause', { stopWork: stopWork === true }) }}
                >
                  {tr('board.goal.pause')}
                </button>
                <label className="dshBotsBoardCheck">
                  <input
                    type="checkbox"
                    data-field="goal-stop-work"
                    checked={stopWork}
                    disabled={locked}
                    onChange={event => setStopWork(event.target.checked)}
                  />
                  <span>{tr('board.goal.stopWork')}</span>
                </label>
              </React.Fragment>
            ) : null}
            {goalStatus === 'paused' ? (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-action="goal-resume"
                disabled={locked}
                onClick={() => { void runControl('resume') }}
              >
                {tr('board.goal.resume')}
              </button>
            ) : null}
            {controllable ? (
              confirmStop ? (
                <React.Fragment>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                    data-action="goal-stop-confirm"
                    disabled={locked}
                    onClick={() => { void runControl('stop') }}
                  >
                    {tr('board.goal.stopConfirm')}
                  </button>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall"
                    data-action="goal-stop-dismiss"
                    disabled={locked}
                    onClick={() => setConfirmStop(false)}
                  >
                    {tr('board.goal.stopDismiss')}
                  </button>
                </React.Fragment>
              ) : (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-action="goal-stop"
                  disabled={locked}
                  onClick={() => setConfirmStop(true)}
                >
                  {tr('board.goal.stop')}
                </button>
              )
            ) : null}
            {clearable ? (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-action="goal-clear"
                disabled={locked}
                onClick={() => { void runControl('clear') }}
              >
                {tr('board.goal.clear')}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="dshBotsBoardGoal" data-room-goal>
      {showOperatorHint ? (
        <p className="dshBotsHint dshBotsBoardGoalHint" data-goal-operator-hint>
          {tr('board.goal.noAdmin')}
        </p>
      ) : null}
      {error !== null ? (
        <p className="dshBotsError" role="alert" data-board-error>{boardErrorText(tr, error)}</p>
      ) : null}
      {body}
    </div>
  )
}

export function RoomBoardDialog({ room, bots, works, state, runtime, t, onClose, onChanged }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const [tab, setTab] = React.useState('tasks')
  useEscapeClose(onClose)
  const base = React.useMemo(() => (isObject(room) ? room : {}), [room])
  const botList = botListOf(bots)
  const worksList = React.useMemo(() => {
    if (Array.isArray(works)) return works
    if (Array.isArray(works?.items)) return works.items
    return []
  }, [works])
  const inbox = isObject(state) ? (state.inbox ?? state.live?.inbox ?? null) : null
  const mainBotIds = React.useMemo(() => {
    if (!isObject(state)) return []
    const ids = []
    if (Array.isArray(state.mainBotIds)) {
      for (const id of state.mainBotIds) {
        if (typeof id === 'string' && id !== '' && !ids.includes(id)) ids.push(id)
      }
    }
    if (typeof state.mainBotId === 'string' && state.mainBotId !== '' && !ids.includes(state.mainBotId)) {
      ids.push(state.mainBotId)
    }
    return ids
  }, [state])
  const board = React.useMemo(
    () => buildRoomBoard({ room: base, works: worksList, inbox, bots }),
    [base, worksList, inbox, bots]
  )
  const title = roomTitle(base, id => botNameOf(botList, id) || undefined) || nonEmptyString(base.id)

  return (
    <div
      className="dshBotsModalBackdrop"
      data-dsh-bots="room-board"
      data-dialog="room-board"
      role="presentation"
    >
      <div
        className="dshBotsModal dshBotsModalRoomBoard"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-room-board-title"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-room-board-title" className="dshBotsModalTitle" data-room-board-title>
            {tr('board.dialogTitle')}
          </h3>
          {title !== '' ? (
            <span className="dshBotsGroupMeta" data-room-board-name>{title}</span>
          ) : null}
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="close-room-board"
            onClick={onClose}
          >
            {tr('common.close')}
          </button>
        </div>
        <div className="dshBotsBoardTabs" role="tablist" aria-label={tr('board.tabsLabel')}>
          {TABS.map(item => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                className={`dshBotsBoardTab${active ? ' dshBotsBoardTabActive' : ''}`}
                data-board-tab={item.id}
                aria-selected={active}
                aria-controls="dsh-bots-room-board-panel"
                onClick={() => setTab(item.id)}
              >
                {tr(item.labelKey)}
              </button>
            )
          })}
        </div>
        <div id="dsh-bots-room-board-panel" className="dshBotsBoardPanel" role="tabpanel" data-board-panel={tab}>
          {tab === 'goal' ? (
            <RoomGoalPanel
              room={base}
              board={board}
              bots={bots}
              mainBotIds={mainBotIds}
              t={tr}
              runtime={runtime}
              onChanged={onChanged}
            />
          ) : (
            <RoomTasksPanel
              room={base}
              board={board}
              bots={bots}
              t={tr}
              runtime={runtime}
              onChanged={onChanged}
            />
          )}
        </div>
      </div>
    </div>
  )
}