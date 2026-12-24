import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

const MAX_TITLE_LENGTH = 120
const MAX_EVERY_MINUTES = 7 * 24 * 60
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/u

const TEMPLATE_STATE_KEYS = Object.freeze({
  off: 'settings.templateTaskOff',
  active: 'settings.templateTaskActive',
  paused: 'settings.templateTaskPaused',
  missing: 'settings.templateTaskMissing',
  unsupported: 'settings.taskUnsupportedCron'
})

const SCHEDULE_STATE_KEYS = Object.freeze({
  scheduled: 'settings.taskStateScheduled',
  overdue: 'settings.taskStateOverdue',
  paused: 'settings.taskStatePaused',
  finished: 'settings.taskStateFinished'
})

const JOB_STATUS_KEYS = Object.freeze({
  running: 'settings.jobStatusRunning',
  completed: 'settings.jobStatusCompleted',
  killed: 'settings.jobStatusKilled',
  failed: 'settings.jobStatusFailed'
})

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textOf(value) {
  return typeof value === 'string' ? value : ''
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function charLength(value) {
  return Array.from(typeof value === 'string' ? value : '').length
}

function localeTagOf(locale) {
  if (typeof locale === 'string' && locale.trim() !== '') return locale.trim()
  if (!isObject(locale)) return ''
  try {
    if (typeof locale.getSnapshot === 'function') {
      const snapshot = locale.getSnapshot()
      if (typeof snapshot === 'string' && snapshot.trim() !== '') return snapshot.trim()
      if (isObject(snapshot) && typeof snapshot.active === 'string' && snapshot.active.trim() !== '') return snapshot.active.trim()
    }
  } catch {
    // Fall through to the other locale shapes.
  }
  if (typeof locale.active === 'string' && locale.active.trim() !== '') return locale.active.trim()
  if (typeof locale.language === 'string' && locale.language.trim() !== '') return locale.language.trim()
  return ''
}

function probeLocaleFromT(t) {
  if (typeof t !== 'function') return ''
  try {
    const probe = t('settings.title')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === 'settings.title') return ''
    if (probe === resolveMessage('zh', 'settings.title')) return 'zh'
    if (probe === resolveMessage('en', 'settings.title')) return 'en'
    return /[\u3400-\u9fff]/u.test(probe) ? 'zh' : 'en'
  } catch {
    return ''
  }
}

function useTranslator(t, locale) {
  const active = localeTagOf(locale) || probeLocaleFromT(t)
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active || probeLocaleFromT(t) || 'en', key, params)
  }, [t, active])
}

function resolvedTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof zone === 'string' ? zone.trim() : ''
  } catch {
    return ''
  }
}

function emptyForm() {
  return {
    title: '',
    prompt: '',
    kind: 'daily',
    at: '',
    time: '',
    weekdays: [1],
    minutes: '30',
    timeZone: resolvedTimeZone()
  }
}

function triggerText(trigger) {
  if (typeof trigger === 'string') return trigger.trim()
  if (!isObject(trigger)) return ''
  return Object.entries(trigger).map(([key, value]) => {
    if (typeof value === 'string' || typeof value === 'number') return `${key}: ${value}`
    if (isObject(value)) {
      const parts = Object.entries(value).map(([innerKey, innerValue]) => (
        Array.isArray(innerValue) ? `${innerKey}=${innerValue.join(',')}` : `${innerKey}=${innerValue}`
      ))
      return `${key}: ${parts.join(' ')}`
    }
    return key
  }).join(' ')
}

function formatLocalTime(value, localeTag) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.trim()
  try {
    return new Intl.DateTimeFormat(localeTag || undefined, {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(date)
  } catch {
    try {
      return date.toLocaleString()
    } catch {
      return value.trim()
    }
  }
}

function nowTimestampOf(now) {
  try {
    const value = typeof now === 'function' ? now() : now
    if (value !== null && typeof value === 'object' && typeof value.getTime === 'function') {
      const timestamp = value.getTime()
      if (Number.isFinite(timestamp)) return timestamp
    }
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') {
      const timestamp = new Date(value).getTime()
      if (Number.isFinite(timestamp)) return timestamp
    }
  } catch {
    // Fall through to the current clock.
  }
  return Date.now()
}

function scheduleNextOf(task, nowMs) {
  const raw = typeof task?.scheduledAt === 'string' ? task.scheduledAt.trim() : ''
  if (raw === '') return null
  const state = firstString(task?.state) || 'scheduled'
  if (state === 'finished') return null
  if (state === 'paused') return { raw, mode: 'paused', due: false }
  const timestamp = new Date(raw).getTime()
  if (!Number.isFinite(timestamp)) return { raw, mode: 'scheduled', due: false }
  return timestamp <= nowMs
    ? { raw, mode: 'due', due: true }
    : { raw, mode: 'scheduled', due: false }
}

function normalizeTemplateView(result) {
  if (!isObject(result)) return { available: false, tasks: [] }
  return {
    ...result,
    available: result.available === true,
    tasks: Array.isArray(result.tasks) ? result.tasks.filter(isObject) : []
  }
}

function normalizeSchedulesView(result) {
  if (!isObject(result)) return { available: false, tasks: [] }
  return {
    ...result,
    available: result.available === true,
    tasks: Array.isArray(result.tasks) ? result.tasks.filter(isObject) : []
  }
}

function normalizeJobsView(result) {
  if (!isObject(result)) return { available: false, jobs: [] }
  return {
    available: result.available === true,
    jobs: Array.isArray(result.jobs) ? result.jobs.filter(isObject) : []
  }
}

/**
 * Convert the schedule form into the `when` payload accepted by
 * `schedule-create`. Returns `null` when any field is missing or invalid
 * (including one-time triggers in the past).
 */
export function taskWhenFromForm(form) {
  if (!isObject(form)) return null
  const kind = textOf(form.kind)
  if (kind === 'at') {
    const at = textOf(form.at).trim()
    if (at === '') return null
    const date = new Date(at)
    const timestamp = date.getTime()
    if (!Number.isFinite(timestamp) || timestamp <= Date.now()) return null
    return { kind: 'at', at: date.toISOString() }
  }
  if (kind === 'every') {
    const raw = typeof form.minutes === 'string' ? form.minutes.trim() : form.minutes
    if (raw === '' || raw === null || raw === undefined) return null
    const minutes = Number(raw)
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > MAX_EVERY_MINUTES) return null
    return { kind: 'every', minutes }
  }
  if (kind === 'daily' || kind === 'weekly') {
    const time = textOf(form.time).trim()
    if (!TIME_RE.test(time)) return null
    const timeZone = firstString(form.timeZone)
    if (timeZone === '') return null
    if (kind === 'daily') return { kind: 'daily', time, timeZone }
    const rawDays = Array.isArray(form.weekdays)
      ? form.weekdays
      : typeof form.weekdays === 'string'
        ? form.weekdays.split(',')
        : []
    const weekdays = [...new Set(rawDays
      .map(day => Number(day))
      .filter(day => Number.isInteger(day) && day >= 1 && day <= 7))]
    weekdays.sort((left, right) => left - right)
    if (weekdays.length === 0) return null
    return { kind: 'weekly', time, weekdays, timeZone }
  }
  return null
}

/**
 * Select the schedules that belong to this Bot, either by Bot id or by the
 * Bot's session id.
 */
export function botSchedulesOf(view, bot) {
  const tasks = Array.isArray(view)
    ? view.filter(isObject)
    : isObject(view) && Array.isArray(view.tasks)
      ? view.tasks.filter(isObject)
      : []
  const botId = isObject(bot) ? firstString(bot.id) : ''
  const sessionId = isObject(bot) ? firstString(bot.sessionId) : ''
  return tasks.filter(task => (
    (botId !== '' && firstString(task.botId) === botId)
    || (sessionId !== '' && firstString(task.sessionId) === sessionId)
  ))
}

function stateLabel(tr, table, value, fallbackKey) {
  const key = table[value] ?? fallbackKey
  return tr(key)
}

/**
 * Bot tasks section for the settings dialog: template example tasks (enable,
 * disable, delete), scheduled tasks (list, pause, resume, delete, create) and
 * background jobs (list, output, stop).
 */
export function BotTasksSection({
  bot,
  runtime,
  manifestTasks = [],
  t: tProp,
  locale,
  now,
  onChanged
}) {
  const tr = useTranslator(tProp, locale)
  const localeTag = localeTagOf(locale) || probeLocaleFromT(tProp)
  const nowMs = nowTimestampOf(now)
  const botId = isObject(bot) ? firstString(bot.id) : ''
  const botSessionId = isObject(bot) ? firstString(bot.sessionId) : ''
  const busyRef = React.useRef('')

  const [templateState, setTemplateState] = React.useState({ status: 'loading', value: null, error: null })
  const [schedulesState, setSchedulesState] = React.useState({ status: 'loading', value: null, error: null })
  const [jobsState, setJobsState] = React.useState({ status: 'loading', value: null, error: null })
  const [busy, setBusy] = React.useState('')
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [confirmSchedule, setConfirmSchedule] = React.useState('')
  const [confirmJob, setConfirmJob] = React.useState('')
  const [form, setForm] = React.useState(emptyForm)
  const [formError, setFormError] = React.useState('')
  const [outputs, setOutputs] = React.useState({})

  function startBusy(token) {
    busyRef.current = token
    setBusy(token)
  }

  function finishBusy() {
    busyRef.current = ''
    setBusy('')
  }

  const loadTemplate = React.useCallback(async () => {
    if (botId === '' || !runtime || typeof runtime.templateTasks !== 'function') {
      setTemplateState({ status: 'ready', value: null, error: null })
      return
    }
    setTemplateState(previous => (
      previous.value === null
        ? { status: 'loading', value: null, error: null }
        : { ...previous, status: 'ready' }
    ))
    try {
      const result = await runtime.templateTasks(botId)
      setTemplateState({ status: 'ready', value: normalizeTemplateView(result), error: null })
    } catch (failure) {
      setTemplateState({ status: 'ready', value: null, error: failure ?? null })
    }
  }, [botId, runtime])

  const loadSchedules = React.useCallback(async () => {
    if (!runtime || typeof runtime.schedules !== 'function') {
      setSchedulesState({
        status: 'ready',
        value: { available: false, tasks: [], reason: 'unsupported' },
        error: null
      })
      return
    }
    setSchedulesState(previous => (
      previous.value === null
        ? { status: 'loading', value: null, error: null }
        : { ...previous, status: 'ready' }
    ))
    try {
      const result = await runtime.schedules()
      setSchedulesState({ status: 'ready', value: normalizeSchedulesView(result), error: null })
    } catch (failure) {
      setSchedulesState({ status: 'error', value: null, error: failure ?? null })
    }
  }, [runtime])

  const loadJobs = React.useCallback(async () => {
    if (botSessionId === '' || !runtime || typeof runtime.jobList !== 'function') {
      setJobsState({ status: 'ready', value: { available: false, jobs: [] }, error: null })
      return
    }
    setJobsState(previous => (
      previous.value === null
        ? { status: 'loading', value: null, error: null }
        : { ...previous, status: 'ready' }
    ))
    try {
      const result = await runtime.jobList(botSessionId)
      setJobsState({ status: 'ready', value: normalizeJobsView(result), error: null })
    } catch (failure) {
      setJobsState(previous => (
        previous.value === null
          ? { status: 'error', value: null, error: failure ?? null }
          : previous
      ))
    }
  }, [botSessionId, runtime])

  React.useEffect(() => {
    busyRef.current = ''
    setBusy('')
    setError('')
    setNotice('')
    setConfirmSchedule('')
    setConfirmJob('')
    setForm(emptyForm())
    setFormError('')
    setOutputs({})
    setTemplateState({ status: 'loading', value: null, error: null })
    setSchedulesState({ status: 'loading', value: null, error: null })
    setJobsState({ status: 'loading', value: null, error: null })
    void loadTemplate()
    void loadSchedules()
    void loadJobs()
  }, [botId, botSessionId, loadTemplate, loadSchedules, loadJobs])

  const jobView = jobsState.status === 'ready' ? jobsState.value : null
  const jobs = jobView !== null && jobView.available === true ? jobView.jobs : []
  const hasRunningJob = jobs.some(job => firstString(job.status) === 'running')

  React.useEffect(() => {
    if (!hasRunningJob || botSessionId === '' || !runtime || typeof runtime.jobList !== 'function') {
      return undefined
    }
    const timer = setInterval(() => {
      void loadJobs()
    }, 5000)
    return () => {
      clearInterval(timer)
    }
  }, [hasRunningJob, botSessionId, runtime, loadJobs])

  async function safeOnChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // Refresh failures do not undo the completed mutation.
    }
  }

  async function runWrite(token, operation) {
    if (busyRef.current !== '') return false
    startBusy(token)
    setError('')
    setNotice('')
    try {
      await operation()
      return true
    } catch (failure) {
      setError(errorMessage(tr, failure))
      return false
    } finally {
      finishBusy()
    }
  }

  async function reloadSchedulesAndTemplates() {
    await Promise.all([loadSchedules(), loadTemplate()])
  }

  async function handleTemplateOperation(token, operation) {
    if (botId === '') return
    await runWrite(token, async () => {
      await operation()
      await reloadSchedulesAndTemplates()
      await safeOnChanged()
    })
  }

  function enableTemplateTask(key) {
    if (key === '' || !runtime || typeof runtime.templateTaskEnable !== 'function') return
    void handleTemplateOperation(`template-enable:${key}`, () => runtime.templateTaskEnable(botId, key))
  }

  function disableTemplateTask(key) {
    if (key === '' || !runtime || typeof runtime.templateTaskDisable !== 'function') return
    void handleTemplateOperation(`template-disable:${key}`, () => runtime.templateTaskDisable(botId, key))
  }

  function deleteTemplateTask(key) {
    if (key === '' || !runtime || typeof runtime.templateTaskDelete !== 'function') return
    void handleTemplateOperation(`template-delete:${key}`, () => runtime.templateTaskDelete(botId, key))
  }

  async function handleScheduleEnable() {
    if (!runtime || typeof runtime.scheduleEnable !== 'function') return
    await runWrite('schedule-enable', async () => {
      await runtime.scheduleEnable()
      await reloadSchedulesAndTemplates()
      await safeOnChanged()
    })
  }

  function scheduleSessionIdOf(task) {
    return firstString(task?.sessionId) || botSessionId
  }

  async function handleSchedulePause(task) {
    if (!runtime || typeof runtime.schedulePause !== 'function') return
    const id = firstString(task?.id)
    if (id === '') return
    const active = firstString(task?.state) === 'paused'
    const sessionId = scheduleSessionIdOf(task)
    await runWrite(`schedule-pause:${id}`, async () => {
      await runtime.schedulePause({ id, sessionId, active })
      await reloadSchedulesAndTemplates()
      await safeOnChanged()
    })
  }

  async function handleScheduleDelete(task) {
    if (!runtime || typeof runtime.scheduleDelete !== 'function') return
    const id = firstString(task?.id)
    if (id === '') return
    const sessionId = scheduleSessionIdOf(task)
    await runWrite(`schedule-delete:${id}`, async () => {
      await runtime.scheduleDelete({ id, sessionId })
      setConfirmSchedule('')
      await reloadSchedulesAndTemplates()
      await safeOnChanged()
    })
  }

  function updateForm(field, value) {
    setForm(previous => ({ ...previous, [field]: value }))
    setFormError('')
  }

  function toggleWeekday(day) {
    setFormError('')
    setForm(previous => {
      const current = Array.isArray(previous.weekdays) ? previous.weekdays : []
      const next = current.includes(day)
        ? current.filter(value => value !== day)
        : [...current, day].sort((left, right) => left - right)
      return { ...previous, weekdays: next }
    })
  }

  async function handleCreateSchedule() {
    if (busyRef.current !== '' || botId === '' || !runtime || typeof runtime.scheduleCreate !== 'function') return
    const title = form.title.trim()
    const prompt = form.prompt.trim()
    setFormError('')
    setError('')
    setNotice('')
    if (title === '' || charLength(title) > MAX_TITLE_LENGTH) {
      setFormError(tr('settings.taskTitleInvalid'))
      return
    }
    if (prompt === '') {
      setFormError(tr('settings.taskPromptInvalid'))
      return
    }
    const when = taskWhenFromForm(form)
    if (when === null) {
      setFormError(tr('settings.taskWhenInvalid'))
      return
    }
    await runWrite('schedule-create', async () => {
      await runtime.scheduleCreate({ target: botId, title, prompt, when })
      setForm(emptyForm())
      await reloadSchedulesAndTemplates()
      await safeOnChanged()
      setNotice(tr('settings.taskCreated'))
    })
  }

  async function handleViewJobOutput(job) {
    const id = firstString(job?.id)
    if (id === '' || botSessionId === '' || !runtime || typeof runtime.jobRead !== 'function') return
    setOutputs(previous => ({ ...previous, [id]: { status: 'loading', text: '', error: null } }))
    try {
      const result = await runtime.jobRead(botSessionId, id)
      let text = ''
      if (isObject(result) && typeof result.text === 'string') {
        text = result.text
      } else if (isObject(result) && Array.isArray(result.chunks)) {
        text = result.chunks.map(chunk => textOf(chunk?.text)).join('')
      }
      setOutputs(previous => ({ ...previous, [id]: { status: 'ready', text, error: null } }))
    } catch (failure) {
      setOutputs(previous => ({ ...previous, [id]: { status: 'error', text: '', error: failure ?? null } }))
    }
  }

  async function handleKillJob(id) {
    if (id === '' || botSessionId === '' || !runtime || typeof runtime.jobKill !== 'function') return
    await runWrite(`job-kill:${id}`, async () => {
      await runtime.jobKill(botSessionId, id)
      setConfirmJob('')
      await loadJobs()
      await safeOnChanged()
    })
  }

  function renderManifestFallback(tasks) {
    return (
      <React.Fragment>
        <p className="dshBotsHint" data-template-tasks-fallback>{tr('settings.templateTasksFallback')}</p>
        <ul className="dshBotsList">
          {tasks.map((task, index) => {
            const title = firstString(task.title, task.name, task.key) || `#${index + 1}`
            const key = firstString(task.key) || title
            const trigger = triggerText(task.trigger)
            return (
              <li
                key={`${key}-${index}`}
                className="dshBotsListItem dshBotsTaskRow"
                data-settings-task={key}
                data-template-task={key}
              >
                <div className="dshBotsTaskHead">
                  <span className="dshBotsTaskTitle">{title}</span>
                  {trigger !== '' ? <span className="dshBotsCardMeta">{trigger}</span> : null}
                  <span className="dshBotsBadge" data-settings-task-default-off>
                    {tr('settings.tasksDefaultOff')}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      </React.Fragment>
    )
  }

  function renderTemplateRow(task, index) {
    const key = firstString(task.key) || `#${index + 1}`
    const title = firstString(task.title, task.name, task.key) || key
    const state = firstString(task.state) || 'off'
    const trigger = triggerText(task.trigger)
    const disabled = busy !== ''
    return (
      <li
        key={`${key}-${index}`}
        className="dshBotsListItem dshBotsTaskRow"
        data-template-task={key}
        data-template-task-state={state}
      >
        <div className="dshBotsTaskHead">
          <span className="dshBotsTaskTitle">{title}</span>
          <span className="dshBotsBadge" data-template-task-state-badge>
            {stateLabel(tr, TEMPLATE_STATE_KEYS, state, 'settings.templateTaskOff')}
          </span>
          {trigger !== '' ? <span className="dshBotsCardMeta">{trigger}</span> : null}
        </div>
        <div className="dshBotsTaskActions">
          {state === 'off' || state === 'paused' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-template-task-enable
              disabled={disabled}
              onClick={() => enableTemplateTask(key)}
            >
              {tr('settings.templateTaskEnable')}
            </button>
          ) : null}
          {state === 'missing' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-template-task-enable
              disabled={disabled}
              onClick={() => enableTemplateTask(key)}
            >
              {tr('settings.taskRestart')}
            </button>
          ) : null}
          {state === 'unsupported' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-template-task-enable
              disabled
            >
              {tr('settings.templateTaskEnable')}
            </button>
          ) : null}
          {state === 'active' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-template-task-disable
              disabled={disabled}
              onClick={() => disableTemplateTask(key)}
            >
              {tr('settings.templateTaskDisable')}
            </button>
          ) : null}
          {state === 'active' || state === 'paused' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
              data-template-task-delete
              disabled={disabled}
              onClick={() => deleteTemplateTask(key)}
            >
              {tr('settings.templateTaskDelete')}
            </button>
          ) : null}
        </div>
      </li>
    )
  }

  function renderTemplateTasks() {
    const view = templateState.value
    return (
      <div className="dshBotsTaskGroup" data-template-tasks>
        <div className="dshBotsTaskGroupTitle">{tr('settings.templateTasksSection')}</div>
        {templateState.status === 'loading' ? (
          <p className="dshBotsHint">{tr('common.loading')}</p>
        ) : view !== null ? (
          view.tasks.length > 0 ? (
            <ul className="dshBotsList">{view.tasks.map(renderTemplateRow)}</ul>
          ) : (
            <p className="dshBotsHint" data-template-tasks-empty>{tr('settings.tasksEmpty')}</p>
          )
        ) : manifestTasks.length > 0 ? (
          renderManifestFallback(manifestTasks)
        ) : (
          <p className="dshBotsHint" data-template-tasks-empty>{tr('settings.tasksEmpty')}</p>
        )}
      </div>
    )
  }

  function renderScheduleRow(task, index) {
    const id = firstString(task.id) || `#${index + 1}`
    const title = firstString(task.title, task.name, id)
    const state = firstString(task.state) || 'scheduled'
    const next = scheduleNextOf(task, nowMs)
    const scheduledAt = next === null ? '' : formatLocalTime(next.raw, localeTag)
    const canPause = schedulesState.value?.canPause !== false
    const paused = state === 'paused'
    const finished = state === 'finished'
    const disabled = busy !== ''
    return (
      <li
        key={`${id}-${index}`}
        className="dshBotsListItem dshBotsTaskRow"
        data-schedule-id={id}
        data-schedule-state={state}
      >
        <div className="dshBotsTaskHead">
          <span className="dshBotsTaskTitle">{title}</span>
          <span className="dshBotsBadge">
            {stateLabel(tr, SCHEDULE_STATE_KEYS, state, 'settings.taskStateScheduled')}
          </span>
          {next !== null ? (
            <span
              className="dshBotsCardMeta"
              data-schedule-next={next.mode}
              data-schedule-next-at={next.raw}
            >
              {next.due
                ? tr('settings.nextWakeDue')
                : next.mode === 'paused'
                  ? tr('settings.taskStatePaused')
                  : tr('settings.nextRunAt', { time: scheduledAt })}
            </span>
          ) : null}
        </div>
        <div className="dshBotsTaskActions">
          {canPause && !finished && !paused ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-schedule-pause
              disabled={disabled}
              onClick={() => { void handleSchedulePause(task) }}
            >
              {tr('settings.taskPause')}
            </button>
          ) : null}
          {canPause && paused ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-schedule-resume
              disabled={disabled}
              onClick={() => { void handleSchedulePause(task) }}
            >
              {tr('settings.taskResume')}
            </button>
          ) : null}
          {confirmSchedule === id ? (
            <React.Fragment>
              <span className="dshBotsHint" data-schedule-delete-confirm-text>
                {tr('settings.taskDeleteConfirm')}
              </span>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                data-schedule-delete-confirm
                disabled={disabled}
                onClick={() => { void handleScheduleDelete(task) }}
              >
                {tr('settings.taskDelete')}
              </button>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-schedule-delete-cancel
                disabled={disabled}
                onClick={() => setConfirmSchedule('')}
              >
                {tr('common.cancel')}
              </button>
            </React.Fragment>
          ) : (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
              data-schedule-delete
              disabled={disabled}
              onClick={() => {
                setConfirmSchedule(id)
                setError('')
                setNotice('')
              }}
            >
              {tr('settings.taskDelete')}
            </button>
          )}
        </div>
      </li>
    )
  }

  function renderCreateForm() {
    const disabled = busy !== ''
    const showClock = form.kind === 'daily' || form.kind === 'weekly'
    return (
      <div className="dshBotsTaskForm" data-task-form>
        <div className="dshBotsTaskGroupTitle">{tr('settings.tasksNew')}</div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-task-title">{tr('settings.taskTitle')}</label>
          <input
            id="dsh-bots-task-title"
            data-task-field="title"
            type="text"
            value={form.title}
            maxLength={MAX_TITLE_LENGTH}
            placeholder={tr('settings.taskTitle')}
            disabled={disabled}
            onChange={event => updateForm('title', event.target.value)}
          />
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-task-prompt">{tr('settings.taskPrompt')}</label>
          <textarea
            id="dsh-bots-task-prompt"
            data-task-field="prompt"
            value={form.prompt}
            placeholder={tr('settings.taskPrompt')}
            disabled={disabled}
            onChange={event => updateForm('prompt', event.target.value)}
          />
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-task-kind">{tr('settings.taskWhen')}</label>
          <select
            id="dsh-bots-task-kind"
            data-task-field="kind"
            value={form.kind}
            disabled={disabled}
            onChange={event => updateForm('kind', event.target.value)}
          >
            <option value="daily">{tr('settings.taskWhenDaily')}</option>
            <option value="weekly">{tr('settings.taskWhenWeekly')}</option>
            <option value="every">{tr('settings.taskWhenEvery')}</option>
            <option value="at">{tr('settings.taskWhenAt')}</option>
          </select>
        </div>
        {showClock ? (
          <React.Fragment>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-task-time">{tr('settings.taskTime')}</label>
              <input
                id="dsh-bots-task-time"
                data-task-field="time"
                type="time"
                value={form.time}
                disabled={disabled}
                onChange={event => updateForm('time', event.target.value)}
              />
            </div>
            {form.kind === 'weekly' ? (
              <div className="dshBotsField">
                <span>{tr('settings.taskWeekdays')}</span>
                <div className="dshBotsTaskWeekdays">
                  {[1, 2, 3, 4, 5, 6, 7].map(day => (
                    <label key={day} className="dshBotsTaskWeekday">
                      <input
                        type="checkbox"
                        data-task-weekday={day}
                        checked={form.weekdays.includes(day)}
                        disabled={disabled}
                        onChange={() => toggleWeekday(day)}
                      />
                      <span>{day}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-task-timezone">{tr('settings.taskTimeZone')}</label>
              <input
                id="dsh-bots-task-timezone"
                data-task-field="timeZone"
                type="text"
                value={form.timeZone}
                disabled={disabled}
                onChange={event => updateForm('timeZone', event.target.value)}
              />
            </div>
          </React.Fragment>
        ) : null}
        {form.kind === 'every' ? (
          <div className="dshBotsField">
            <label htmlFor="dsh-bots-task-minutes">{tr('settings.taskMinutes')}</label>
            <input
              id="dsh-bots-task-minutes"
              data-task-field="minutes"
              type="number"
              min={1}
              max={MAX_EVERY_MINUTES}
              step={1}
              value={form.minutes}
              disabled={disabled}
              onChange={event => updateForm('minutes', event.target.value)}
            />
          </div>
        ) : null}
        {form.kind === 'at' ? (
          <div className="dshBotsField">
            <label htmlFor="dsh-bots-task-at">{tr('settings.taskWhenAt')}</label>
            <input
              id="dsh-bots-task-at"
              data-task-field="at"
              type="datetime-local"
              value={form.at}
              disabled={disabled}
              onChange={event => updateForm('at', event.target.value)}
            />
          </div>
        ) : null}
        {formError !== '' ? (
          <p className="dshBotsError" role="alert" data-task-form-error>{formError}</p>
        ) : null}
        <div className="dshBotsRow">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-task-submit
            disabled={disabled}
            onClick={() => { void handleCreateSchedule() }}
          >
            {tr('settings.taskCreate')}
          </button>
        </div>
      </div>
    )
  }

  function renderSchedules() {
    const view = schedulesState.value
    return (
      <div className="dshBotsTaskGroup" data-schedules>
        <div className="dshBotsTaskGroupTitle">{tr('settings.schedulesSection')}</div>
        <p className="dshBotsHint" data-schedules-runtime-note>{tr('settings.tasksDesktopOnly')}</p>
        {schedulesState.status === 'loading' ? (
          <p className="dshBotsHint">{tr('common.loading')}</p>
        ) : schedulesState.status === 'error' ? (
          <div className="dshBotsRow">
            <p className="dshBotsError" role="alert" data-schedules-error>
              {errorMessage(tr, schedulesState.error)}
            </p>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-schedules-retry
              onClick={() => { void loadSchedules() }}
            >
              {tr('common.retry')}
            </button>
          </div>
        ) : view === null || view.available !== true ? (
          <div
            className="dshBotsTaskUnavailable"
            data-schedules-unavailable
            data-schedules-reason={isObject(view) && typeof view.reason === 'string' ? view.reason : undefined}
            data-schedules-pending={isObject(view) && view.pending === true ? 'true' : undefined}
          >
            <p className="dshBotsHint" data-schedules-unavailable-reason>
              {tr('settings.taskUnavailable')}
            </p>
            {isObject(view) && view.pending === true ? (
              <p className="dshBotsHint" data-schedules-pending>{tr('settings.taskPending')}</p>
            ) : null}
            {isObject(view) && (view.reason === 'disabled' || view.canEnable === true) ? (
              <p className="dshBotsHint" data-schedules-enable-hint>
                {tr('settings.taskEnableSchedules')}
              </p>
            ) : null}
            {isObject(view) && view.restartRequired === true ? (
              <p className="dshBotsHint" data-schedules-restart-required>
                {tr('settings.taskRestartRequired')}
              </p>
            ) : null}
            {isObject(view) && typeof view.error === 'string' && view.error.trim() !== '' ? (
              <p className="dshBotsError" role="alert" data-schedules-error-detail>
                {view.error.trim()}
              </p>
            ) : null}
            {isObject(view) && view.canEnable === true ? (
              <div className="dshBotsRow">
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                  data-schedule-enable
                  disabled={busy !== ''}
                  onClick={() => { void handleScheduleEnable() }}
                >
                  {tr('settings.taskEnable')}
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <React.Fragment>
            {(() => {
              const rows = botSchedulesOf(view, bot)
              return rows.length > 0 ? (
                <ul className="dshBotsList">{rows.map(renderScheduleRow)}</ul>
              ) : (
                <p className="dshBotsHint" data-schedules-empty>{tr('settings.taskNoSchedules')}</p>
              )
            })()}
            {renderCreateForm()}
          </React.Fragment>
        )}
      </div>
    )
  }

  function renderJobRow(job, index) {
    const id = firstString(job.id) || `#${index + 1}`
    const label = firstString(job.label, job.kind, id)
    const status = firstString(job.status) || 'running'
    const detail = firstString(job.detail)
    const progress = firstString(job.progress)
    const output = outputs[id]
    const disabled = busy !== ''
    return (
      <li
        key={`${id}-${index}`}
        className="dshBotsListItem dshBotsTaskRow"
        data-job-id={id}
        data-job-status={status}
      >
        <div className="dshBotsTaskHead">
          <span className="dshBotsTaskTitle">{label}</span>
          <span className="dshBotsBadge">{stateLabel(tr, JOB_STATUS_KEYS, status, 'settings.jobStatusRunning')}</span>
          {detail !== '' ? <span className="dshBotsCardMeta" data-job-detail>{detail}</span> : null}
          {progress !== '' ? <span className="dshBotsCardMeta" data-job-progress>{progress}</span> : null}
        </div>
        <div className="dshBotsTaskActions">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-job-view-output
            disabled={disabled}
            onClick={() => { void handleViewJobOutput(job) }}
          >
            {tr('settings.jobViewOutput')}
          </button>
          {status === 'running' ? (
            confirmJob === id ? (
              <React.Fragment>
                <span className="dshBotsHint" data-job-stop-confirm-text>
                  {tr('settings.jobStopConfirm')}
                </span>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-job-stop-confirm
                  disabled={disabled}
                  onClick={() => { void handleKillJob(id) }}
                >
                  {tr('settings.jobStop')}
                </button>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-job-stop-cancel
                  disabled={disabled}
                  onClick={() => setConfirmJob('')}
                >
                  {tr('common.cancel')}
                </button>
              </React.Fragment>
            ) : (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                data-job-stop
                disabled={disabled}
                onClick={() => {
                  setConfirmJob(id)
                  setError('')
                  setNotice('')
                }}
              >
                {tr('settings.jobStop')}
              </button>
            )
          ) : null}
        </div>
        {output !== undefined ? (
          output.status === 'loading' ? (
            <p className="dshBotsHint">{tr('common.loading')}</p>
          ) : output.status === 'error' ? (
            <p className="dshBotsError" role="alert" data-job-output-error={id}>
              {errorMessage(tr, output.error)}
            </p>
          ) : (
            <pre
              className="dshBotsJobOutput"
              data-job-output={id}
              aria-label={tr('settings.jobOutputLabel')}
            >
              {output.text}
            </pre>
          )
        ) : null}
      </li>
    )
  }

  function renderJobs() {
    const view = jobsState.value
    return (
      <div className="dshBotsTaskGroup" data-jobs>
        <div className="dshBotsTaskGroupTitle">{tr('settings.jobsSection')}</div>
        {jobsState.status === 'loading' ? (
          <p className="dshBotsHint">{tr('common.loading')}</p>
        ) : jobsState.status === 'error' ? (
          <div className="dshBotsRow">
            <p className="dshBotsError" role="alert" data-jobs-error>
              {errorMessage(tr, jobsState.error)}
            </p>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-jobs-retry
              onClick={() => { void loadJobs() }}
            >
              {tr('common.retry')}
            </button>
          </div>
        ) : view === null || view.available !== true || view.jobs.length === 0 ? (
          <p className="dshBotsHint" data-jobs-empty>{tr('settings.jobsEmpty')}</p>
        ) : (
          <ul className="dshBotsList">{view.jobs.map(renderJobRow)}</ul>
        )}
      </div>
    )
  }

  return (
    <div className="dshBotsTaskSection" data-task-section>
      {error !== '' ? (
        <p className="dshBotsError" role="alert" data-task-error>{error}</p>
      ) : null}
      {notice !== '' ? (
        <p className="dshBotsHint" role="status" data-task-notice>{notice}</p>
      ) : null}
      {renderTemplateTasks()}
      {renderSchedules()}
      {renderJobs()}
    </div>
  )
}
