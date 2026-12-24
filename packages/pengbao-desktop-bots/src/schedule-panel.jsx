// PengBao addition (2026-12): shared scheduled tasks panel for Bot settings
// and group info, explaining sleep/offline behavior.
import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'
import {
  SCHEDULE_SLEEP_HINT_KEY,
  formatScheduleSummary,
  scheduleStateLabelKey,
  scheduleStateTone,
  schedulesForOwner,
  schedulesViewOf,
  whenInputToPayload
} from './schedule-model.js'

const MAX_TITLE_LENGTH = 120

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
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

function emptyForm(timeZone) {
  return {
    title: '',
    prompt: '',
    kind: 'daily',
    at: '',
    time: '',
    weekdays: [1],
    minutes: '30',
    timeZone: firstString(timeZone) || resolvedTimeZone() || 'UTC'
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

function scheduleNextOf(task, nowMs) {
  const raw = firstString(task?.scheduledAt)
  if (raw === '') return null
  const state = firstString(task?.state) || 'scheduled'
  if (state === 'finished') return null
  if (state === 'paused') return { raw, mode: 'paused', due: false }
  if (state === 'overdue') return { raw, mode: 'due', due: true }
  const timestamp = new Date(raw).getTime()
  if (!Number.isFinite(timestamp)) return { raw, mode: 'scheduled', due: false }
  return timestamp <= nowMs
    ? { raw, mode: 'due', due: true }
    : { raw, mode: 'scheduled', due: false }
}

function toneClass(tone) {
  if (tone === 'warn') return 'dshBotsScheduleToneWarn'
  if (tone === 'danger') return 'dshBotsScheduleToneDanger'
  if (tone === 'muted') return 'dshBotsScheduleToneMuted'
  return 'dshBotsScheduleToneOk'
}

/**
 * Scheduled tasks panel. `target` is `{ kind: 'bot', botId, name }` or
 * `{ kind: 'room', roomId, name }`. Loading, pausing, deleting and creating all
 * update the view from the endpoint's returned view and notify `onChanged`.
 */
export function BotSchedulesSection({
  target,
  runtime,
  t: tProp,
  locale,
  now,
  onChanged,
  timeZone,
  legacyNote = false,
  fallbackSessionId = ''
}) {
  const tr = useTranslator(tProp, locale)
  const localeTag = localeTagOf(locale) || probeLocaleFromT(tProp)
  const fallbackSession = firstString(fallbackSessionId)
  const targetKind = isObject(target) && target.kind === 'room' ? 'room' : 'bot'
  const targetId = isObject(target) ? firstString(targetKind === 'room' ? target.roomId : target.botId) : ''
  const targetName = isObject(target) ? firstString(target.name) : ''
  const targetKey = `${targetKind}:${targetId}`
  const nowMs = nowTimestampOf(now)
  const busyRef = React.useRef('')
  const mountedRef = React.useRef(false)

  const [status, setStatus] = React.useState('loading')
  const [view, setView] = React.useState(null)
  const [loadError, setLoadError] = React.useState(null)
  const [busy, setBusy] = React.useState('')
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [confirmId, setConfirmId] = React.useState('')
  const [form, setForm] = React.useState(() => emptyForm(timeZone))
  const [formError, setFormError] = React.useState('')

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadSchedules = React.useCallback(async () => {
    if (targetId === '' || !runtime || typeof runtime.schedules !== 'function') {
      setView(schedulesViewOf({ available: false, reason: 'unsupported', tasks: [] }))
      setStatus('ready')
      setLoadError(null)
      return
    }
    try {
      const result = await runtime.schedules()
      if (!mountedRef.current) return
      setView(schedulesViewOf(result))
      setStatus('ready')
      setLoadError(null)
    } catch (failure) {
      if (!mountedRef.current) return
      setLoadError(failure ?? new Error('schedules failed'))
      setStatus('error')
    }
  }, [runtime, targetId])

  React.useEffect(() => {
    busyRef.current = ''
    setBusy('')
    setError('')
    setNotice('')
    setConfirmId('')
    setFormError('')
    setForm(emptyForm(timeZone))
    setView(null)
    setLoadError(null)
    setStatus('loading')
    void loadSchedules()
  }, [targetKey, loadSchedules, timeZone])

  async function safeOnChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // Refresh failures do not undo the completed mutation.
    }
  }

  function applyView(result) {
    if (isObject(result) && (Array.isArray(result.tasks) || 'available' in result)) {
      setView(schedulesViewOf(result))
      setStatus('ready')
      setLoadError(null)
      return true
    }
    return false
  }

  async function runWrite(token, operation, { reload = false } = {}) {
    if (busyRef.current !== '') return
    busyRef.current = token
    setBusy(token)
    setError('')
    setNotice('')
    try {
      const result = await operation()
      if (!applyView(result) && (reload || result === undefined || result === null)) {
        await loadSchedules()
      }
      await safeOnChanged()
    } catch (failure) {
      if (mountedRef.current) setError(errorMessage(tr, failure))
    } finally {
      busyRef.current = ''
      if (mountedRef.current) setBusy('')
    }
  }

  function sessionIdOf(task) {
    return firstString(task?.sessionId, fallbackSession)
  }

  async function handleEnable() {
    if (!runtime || typeof runtime.scheduleEnable !== 'function') return
    if (busyRef.current !== '') return
    busyRef.current = 'schedule-enable'
    setBusy('schedule-enable')
    setError('')
    setNotice('')
    try {
      await runtime.scheduleEnable()
      await loadSchedules()
      await safeOnChanged()
    } catch (failure) {
      if (mountedRef.current) setError(errorMessage(tr, failure))
    } finally {
      busyRef.current = ''
      if (mountedRef.current) setBusy('')
    }
  }

  function handlePause(task) {
    if (!runtime || typeof runtime.schedulePause !== 'function') return
    const id = firstString(task?.id)
    if (id === '') return
    const active = task.state === 'paused'
    void runWrite(`schedule-pause:${id}`, () => runtime.schedulePause({
      id,
      sessionId: sessionIdOf(task),
      active
    }))
  }

  function handleDelete(task) {
    if (!runtime || typeof runtime.scheduleDelete !== 'function') return
    const id = firstString(task?.id)
    if (id === '') return
    void runWrite(`schedule-delete:${id}`, async () => {
      const result = await runtime.scheduleDelete({ id, sessionId: sessionIdOf(task) })
      if (mountedRef.current) setConfirmId('')
      return result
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

  async function handleCreate() {
    if (busyRef.current !== '' || targetId === '' || !runtime || typeof runtime.scheduleCreate !== 'function') return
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
    const when = whenInputToPayload({
      kind: form.kind,
      time: form.time,
      timeZone: form.timeZone,
      weekdays: form.weekdays,
      minutes: form.minutes,
      at: form.at
    })
    if (when.error) {
      setFormError(tr(`schedule.error.${when.error}`))
      return
    }
    busyRef.current = 'schedule-create'
    setBusy('schedule-create')
    try {
      const result = await runtime.scheduleCreate({
        target: targetId,
        title,
        prompt,
        when
      })
      applyView(result)
      if (mountedRef.current) setForm(emptyForm(timeZone))
      await loadSchedules()
      if (mountedRef.current) setNotice(tr('settings.taskCreated'))
      await safeOnChanged()
    } catch (failure) {
      if (mountedRef.current) {
        if (isObject(failure)
          && failure.code === 'bot/invalid'
          && typeof failure.message === 'string'
          && failure.message.trim() !== '') {
          setFormError(failure.message.trim())
        } else {
          setFormError(errorMessage(tr, failure))
        }
      }
    } finally {
      busyRef.current = ''
      if (mountedRef.current) setBusy('')
    }
  }

  const currentView = view
  const ownerFilter = targetKind === 'room' ? { roomId: targetId } : { botId: targetId }
  const rows = currentView !== null && currentView.available === true
    ? schedulesForOwner(currentView.tasks, ownerFilter)
    : []
  const canPause = currentView !== null && currentView.canPause === true
  const disabled = busy !== ''

  function renderRow(task, index) {
    const id = firstString(task.id) || `#${index + 1}`
    const state = firstString(task.state) || 'unknown'
    const tone = scheduleStateTone(state)
    const next = scheduleNextOf(task, nowMs)
    const nextLabel = next === null
      ? ''
      : next.due
        ? tr('settings.nextWakeDue')
        : next.mode === 'paused'
          ? tr('settings.taskStatePaused')
          : tr('settings.nextRunAt', { time: formatLocalTime(next.raw, localeTag) })
    const summary = formatScheduleSummary(task, { t: tr, locale: localeTag })
    const paused = state === 'paused'
    const finished = state === 'finished'
    return (
      <li
        key={`${id}-${index}`}
        className="dshBotsListItem dshBotsTaskRow dshBotsScheduleRow"
        data-schedule-id={id}
        data-schedule-state={state}
      >
        <div className="dshBotsTaskHead">
          <span className="dshBotsTaskTitle">{task.title}</span>
          <span
            className={`dshBotsBadge dshBotsScheduleBadge ${toneClass(tone)}`}
            data-schedule-state-badge
            data-schedule-tone={tone}
          >
            {tr(scheduleStateLabelKey(state))}
          </span>
          {summary !== '' ? (
            <span className="dshBotsCardMeta dshBotsScheduleSummary" data-schedule-summary>
              {summary}
            </span>
          ) : null}
          {next !== null ? (
            <span
              className="dshBotsCardMeta"
              data-schedule-next={next.mode}
              data-schedule-next-at={next.raw}
            >
              {nextLabel}
            </span>
          ) : null}
          {targetName !== '' && task.ownerName !== undefined && task.ownerName !== '' ? (
            <span className="dshBotsCardMeta dshBotsScheduleOwner" data-schedule-owner>
              {task.ownerName}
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
              onClick={() => handlePause(task)}
            >
              {tr('schedule.pause')}
            </button>
          ) : null}
          {canPause && paused ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-schedule-resume
              disabled={disabled}
              onClick={() => handlePause(task)}
            >
              {tr('schedule.resume')}
            </button>
          ) : null}
          {confirmId === id ? (
            <React.Fragment>
              <span className="dshBotsHint" data-schedule-delete-confirm-text>
                {tr('settings.taskDeleteConfirm')}
              </span>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                data-schedule-delete-confirm
                disabled={disabled}
                onClick={() => handleDelete(task)}
              >
                {tr('settings.taskDelete')}
              </button>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-schedule-delete-cancel
                disabled={disabled}
                onClick={() => setConfirmId('')}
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
                setConfirmId(id)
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
    const showClock = form.kind === 'daily' || form.kind === 'weekly'
    return (
      <div className="dshBotsTaskForm" data-schedule-form data-task-form>
        <div className="dshBotsTaskGroupTitle">{tr('settings.tasksNew')}</div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-schedule-title">{tr('settings.taskTitle')}</label>
          <input
            id="dsh-bots-schedule-title"
            data-schedule-field="title"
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
          <label htmlFor="dsh-bots-schedule-prompt">{tr('settings.taskPrompt')}</label>
          <textarea
            id="dsh-bots-schedule-prompt"
            data-schedule-field="prompt"
            data-task-field="prompt"
            value={form.prompt}
            placeholder={tr('settings.taskPrompt')}
            disabled={disabled}
            onChange={event => updateForm('prompt', event.target.value)}
          />
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-schedule-kind">{tr('settings.taskWhen')}</label>
          <select
            id="dsh-bots-schedule-kind"
            data-schedule-field="kind"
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
              <label htmlFor="dsh-bots-schedule-time">{tr('settings.taskTime')}</label>
              <input
                id="dsh-bots-schedule-time"
                data-schedule-field="time"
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
                        data-schedule-weekday={day}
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
              <label htmlFor="dsh-bots-schedule-timezone">{tr('settings.taskTimeZone')}</label>
              <input
                id="dsh-bots-schedule-timezone"
                data-schedule-field="timeZone"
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
            <label htmlFor="dsh-bots-schedule-minutes">{tr('settings.taskMinutes')}</label>
            <input
              id="dsh-bots-schedule-minutes"
              data-schedule-field="minutes"
              data-task-field="minutes"
              type="number"
              min={1}
              max={10080}
              step={1}
              value={form.minutes}
              disabled={disabled}
              onChange={event => updateForm('minutes', event.target.value)}
            />
          </div>
        ) : null}
        {form.kind === 'at' ? (
          <div className="dshBotsField">
            <label htmlFor="dsh-bots-schedule-at">{tr('settings.taskWhenAt')}</label>
            <input
              id="dsh-bots-schedule-at"
              data-schedule-field="at"
              data-task-field="at"
              type="datetime-local"
              value={form.at}
              disabled={disabled}
              onChange={event => updateForm('at', event.target.value)}
            />
          </div>
        ) : null}
        {formError !== '' ? (
          <p
            className="dshBotsError"
            role="alert"
            data-schedule-form-error
            data-task-form-error
          >
            {formError}
          </p>
        ) : null}
        <div className="dshBotsRow">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-schedule-submit
            data-task-submit
            disabled={disabled}
            onClick={() => { void handleCreate() }}
          >
            {tr('settings.taskCreate')}
          </button>
        </div>
      </div>
    )
  }

  function renderUnavailable(unavailableView) {
    const reason = isObject(unavailableView) ? unavailableView.reason : ''
    const reasonText = reason === 'disabled'
      ? tr('settings.taskEnableSchedules')
      : reason === 'error'
        ? (unavailableView.error || tr('settings.taskUnavailable'))
        : reason !== '' && reason !== 'unsupported'
          ? reason
          : tr('settings.taskUnavailable')
    const showGeneric = reasonText !== tr('settings.taskUnavailable')
    return (
      <div
        className="dshBotsTaskUnavailable"
        data-schedules-unavailable
        data-schedules-reason={reason !== '' ? reason : undefined}
        data-schedules-pending={unavailableView?.pending === true ? 'true' : undefined}
      >
        {unavailableView?.pending === true ? (
          <p className="dshBotsHint" data-schedules-pending>{tr('settings.taskPending')}</p>
        ) : null}
        <p className="dshBotsHint" data-schedules-unavailable-reason>{reasonText}</p>
        {showGeneric ? <p className="dshBotsHint">{tr('settings.taskUnavailable')}</p> : null}
        {reason === 'disabled' || unavailableView?.canEnable === true ? (
          <p className="dshBotsHint" data-schedules-enable-hint>{tr('settings.taskEnableSchedules')}</p>
        ) : null}
        {unavailableView?.restartRequired === true ? (
          <p className="dshBotsHint" data-schedules-restart-required>{tr('settings.taskRestartRequired')}</p>
        ) : null}
        {typeof unavailableView?.error === 'string' && unavailableView.error.trim() !== '' && reason !== 'error' ? (
          <p className="dshBotsError" role="alert" data-schedules-error-detail>
            {unavailableView.error.trim()}
          </p>
        ) : null}
        {unavailableView?.canEnable === true ? (
          <div className="dshBotsRow">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-schedule-enable
              disabled={disabled}
              onClick={() => { void handleEnable() }}
            >
              {tr('settings.taskEnable')}
            </button>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="dshBotsTaskGroup dshBotsSchedules" data-schedules data-schedules-for={targetKey}>
      <div className="dshBotsTaskGroupTitle">{tr('schedule.title')}</div>
      <p className="dshBotsHint dshBotsScheduleSleepHint" data-schedules-sleep-hint>
        {tr(SCHEDULE_SLEEP_HINT_KEY)}
      </p>
      {legacyNote ? (
        <p className="dshBotsHint" data-schedules-runtime-note>{tr('settings.tasksDesktopOnly')}</p>
      ) : null}
      {error !== '' ? (
        <p className="dshBotsError" role="alert" data-schedules-error>{error}</p>
      ) : null}
      {notice !== '' ? (
        <p className="dshBotsHint" role="status" data-schedules-notice>{notice}</p>
      ) : null}
      {status === 'loading' && currentView === null ? (
        <p className="dshBotsHint" data-schedules-loading>{tr('common.loading')}</p>
      ) : status === 'error' && currentView === null ? (
        <div className="dshBotsRow">
          <p className="dshBotsError" role="alert" data-schedules-error>{errorMessage(tr, loadError)}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-schedules-retry
            onClick={() => { void loadSchedules() }}
          >
            {tr('common.retry')}
          </button>
        </div>
      ) : currentView === null || currentView.available !== true ? (
        renderUnavailable(currentView)
      ) : (
        <React.Fragment>
          {rows.length > 0 ? (
            <ul className="dshBotsList">{rows.map(renderRow)}</ul>
          ) : (
            <p className="dshBotsHint" data-schedules-empty>{tr('settings.taskNoSchedules')}</p>
          )}
          {renderCreateForm()}
        </React.Fragment>
      )}
    </div>
  )
}