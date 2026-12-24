// PengBao addition (2026-12): collaboration panel and decision cards for the
// Bot home page (delegated work and "needs you" inbox items).

import React from 'react'
import { AuditDialog } from './audit-dialog.jsx'
import {
  buildInboxSections,
  decisionCardOf,
  summarizeWorks,
  workStateOf
} from './collab-model.js'
import { errorMessage, resolveMessage } from './locales.js'

const STATE_LABEL_KEYS = {
  planned: 'collab.planned',
  running: 'collab.running',
  needs_you: 'collab.needsYou',
  waiting_external: 'collab.waiting',
  done: 'collab.done',
  cancelled: 'collab.cancelled'
}

const EMPTY_LIST = Object.freeze([])
const EMPTY_SNAPSHOT = Object.freeze({})
const EMPTY_INBOX = Object.freeze({})

function translatorOf(t) {
  if (typeof t === 'function') return t
  return (key, params) => resolveMessage('zh', key, params)
}

function subscribeStore(store, listener) {
  if (!store || typeof store.subscribe !== 'function') return () => {}
  try {
    const unsubscribe = store.subscribe(listener)
    return typeof unsubscribe === 'function' ? unsubscribe : () => {}
  } catch {
    return () => {}
  }
}

function readSnapshot(store) {
  try {
    const snapshot = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null
    return snapshot && typeof snapshot === 'object' ? snapshot : EMPTY_SNAPSHOT
  } catch {
    return EMPTY_SNAPSHOT
  }
}

function textOf(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function nameOf(list, id, fallback = '') {
  const match = (Array.isArray(list) ? list : []).find(item => item && typeof item === 'object' && item.id === id)
  const name = textOf(match?.name)
  if (name !== '') return name
  return fallback
}

function formatRelativeTime(value, now, t) {
  const stamp = Number(value)
  if (!Number.isFinite(stamp) || stamp <= 0) return ''
  const current = Number.isFinite(Number(now)) ? Number(now) : Date.now()
  const diff = Math.max(0, current - stamp)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return t('collab.timeJustNow')
  if (diff < hour) return t('collab.timeMinutes', { count: Math.floor(diff / minute) })
  if (diff < day) return t('collab.timeHours', { count: Math.floor(diff / hour) })
  return t('collab.timeDays', { count: Math.floor(diff / day) })
}

const OPTION_LABEL_KEYS = {
  allow: 'approval.allow',
  always: 'approval.always',
  reject: 'approval.reject',
  dismiss: 'decision.ack',
  resume: 'decision.continue'
}

function optionLabel(option) {
  if (option && typeof option.label === 'string' && option.label !== '') return option.label
  if (option && typeof option.id === 'string') return option.id
  return ''
}

function optionDisplayLabel(option, t) {
  const key = option && typeof option.id === 'string' ? OPTION_LABEL_KEYS[option.id] : undefined
  if (key !== undefined) {
    try {
      const value = t(key)
      if (typeof value === 'string' && value !== '' && value !== key) return value
    } catch {
      // Fall back to the card-provided label.
    }
  }
  return optionLabel(option)
}

function questionOptionValue(option) {
  const selected = option?.value?.selected
  if (Array.isArray(selected) && typeof selected[0] === 'string') return selected[0]
  if (typeof option?.label === 'string') return option.label
  return ''
}

function worksErrorTextOf(works, t) {
  const bucket = works && typeof works === 'object' ? works : {}
  const code = typeof bucket.errorCode === 'string' && bucket.errorCode !== '' ? bucket.errorCode : undefined
  const statusNumber = Number(bucket.errorStatus)
  const message = typeof bucket.error === 'string' ? bucket.error : ''
  if (code !== undefined || (bucket.errorStatus !== undefined && bucket.errorStatus !== null) || message !== '') {
    return errorMessage(t, {
      code,
      status: Number.isFinite(statusNumber) && statusNumber >= 0 ? statusNumber : 0,
      message,
      serverError: message !== '' ? message : undefined
    })
  }
  return t('error.failed')
}

function outcomeLabel(rawStatus, state, t) {
  if (rawStatus === 'failed') return t('collab.failed')
  if (rawStatus === 'stopped') return t('collab.stopped')
  if (rawStatus === 'done') return t('collab.done')
  return state === 'cancelled' ? t('collab.cancelled') : t('collab.done')
}

export function DecisionCard({
  card,
  onAnswer,
  onDismissBlocked,
  onResumeRoom,
  onOpenSession,
  t: tProp,
  busy
}) {
  const t = translatorOf(tProp)
  const [selected, setSelected] = React.useState([])
  const [custom, setCustom] = React.useState('')
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState('')
  const cardId = card && typeof card === 'object' ? card.id : undefined

  React.useEffect(() => {
    setSelected([])
    setCustom('')
    setError('')
  }, [cardId])

  if (!card || typeof card !== 'object') return null

  const disabled = busy === true || pending
  const multi = card.multiSelect === true
  const allowCustom = card.allowCustom === true
  const options = Array.isArray(card.options) ? card.options : []
  const isMultiQuestion = card.kind === 'question' && multi
  const customText = typeof custom === 'string' ? custom.trim() : ''
  const hasPicked = selected.length > 0
  const canSubmit = !disabled && (hasPicked || (allowCustom && customText !== ''))

  async function perform(run, option) {
    if (disabled) return
    setPending(true)
    setError('')
    try {
      await run()
    } catch (failure) {
      if (card.kind === 'approval' && option && option.value === 'always' && failure && failure.code === 'bot/refused') {
        setError(t('approval.alwaysRefused'))
      } else {
        setError(errorMessage(t, failure))
      }
    } finally {
      setPending(false)
    }
  }

  function handleOption(option) {
    if (disabled || option?.disabled === true) return
    if (card.kind === 'blocked') {
      void perform(() => onDismissBlocked?.(card), option)
      return
    }
    if (card.kind === 'room-paused') {
      void perform(() => onResumeRoom?.(card.roomId), option)
      return
    }
    if (isMultiQuestion) {
      const value = questionOptionValue(option)
      if (value === '') return
      setSelected(prev => (prev.includes(value) ? prev.filter(item => item !== value) : [...prev, value]))
      return
    }
    if (card.kind === 'question' && allowCustom && customText !== '') {
      const baseValue = option && option.value !== null && typeof option.value === 'object'
        ? option.value
        : { selected: questionOptionValue(option) !== '' ? [questionOptionValue(option)] : [] }
      const submitted = { ...(option && typeof option === 'object' ? option : {}), value: { ...baseValue, custom: customText } }
      void perform(async () => {
        await onAnswer?.(card, submitted)
        setCustom('')
      }, submitted)
      return
    }
    void perform(() => onAnswer?.(card, option), option)
  }

  function submitSelection() {
    if (!canSubmit) return
    const picked = options
      .map(option => ({ label: questionOptionValue(option) }))
      .filter(entry => entry.label !== '' && selected.includes(entry.label))
      .map(entry => entry.label)
    const answer = { selected: picked }
    if (allowCustom && customText !== '') answer.custom = customText
    const option = { id: 'submit', label: t('decision.submit'), value: answer }
    void perform(async () => {
      await onAnswer?.(card, option)
      setSelected([])
      setCustom('')
    }, option)
  }

  return (
    <div className="dshBotsDecisionCard" data-decision-card={card.id} data-decision-kind={card.kind}>
      {textOf(card.title) !== '' ? (
        <div className="dshBotsDecisionHead">
          <span className="dshBotsCardTitle">{card.title}</span>
        </div>
      ) : null}
      {typeof card.background === 'string' && card.background !== '' ? (
        <div className="dshBotsDecisionBackground" data-decision-background>
          <span className="dshBotsDecisionLabel">{t('decision.background')}</span>
          <p className="dshBotsDecisionText">{card.background}</p>
        </div>
      ) : null}
      {typeof card.question === 'string' && card.question !== '' ? (
        <div className="dshBotsDecisionQuestion" data-decision-question>
          <span className="dshBotsDecisionLabel">{t('decision.question')}</span>
          <p className="dshBotsDecisionText">{card.question}</p>
        </div>
      ) : null}
      {options.length > 0 ? (
        <div
          className="dshBotsDecisionOptions"
          role={isMultiQuestion ? 'group' : undefined}
          aria-label={t('decision.options')}
        >
          {options.map((option, index) => {
            const label = optionDisplayLabel(option, t)
            const checked = isMultiQuestion && selected.includes(questionOptionValue(option))
            return (
              <button
                key={option && option.id !== undefined ? option.id : `${index}-${label}`}
                type="button"
                className={`dshBotsOptBtn${option?.recommended === true ? ' dshBotsOptBtnRecommended' : ''}${checked ? ' dshBotsOptBtnSelected' : ''}`}
                data-decision-option={option?.id ?? label}
                data-recommended={option?.recommended === true ? 'true' : 'false'}
                data-selected={checked ? 'true' : 'false'}
                aria-pressed={isMultiQuestion ? checked : undefined}
                disabled={disabled || option?.disabled === true}
                onClick={() => handleOption(option)}
              >
                {option?.recommended === true ? (
                  <span className="dshBotsBadge dshBotsBadgeRecommended">{t('decision.recommended')}</span>
                ) : null}
                <span className="dshBotsOptBtnLabel">{label}</span>
                {typeof option?.description === 'string' && option.description !== '' ? (
                  <span className="dshBotsOptBtnDesc">{option.description}</span>
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
      {card.kind === 'question' && allowCustom ? (
        <label className="dshBotsDecisionCustom">
          <span>{t('decision.customLabel')}</span>
          <input
            type="text"
            className="dshBotsDecisionInput"
            data-decision-custom
            value={custom}
            placeholder={t('decision.customPlaceholder')}
            disabled={disabled}
            onChange={event => setCustom(event.target.value)}
          />
        </label>
      ) : null}
      {card.kind === 'question' && (multi || allowCustom) ? (
        <div className="dshBotsDecisionActions">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-decision-submit
            disabled={!canSubmit}
            onClick={submitSelection}
          >
            {t('decision.submit')}
          </button>
        </div>
      ) : null}
      {card.kind === 'view' ? (
        <div className="dshBotsDecisionActions">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-decision-open
            disabled={disabled}
            onClick={() => { void perform(() => onOpenSession?.(card.sessionId)) }}
          >
            {t('decision.openConversation')}
          </button>
        </div>
      ) : null}
      {error !== '' ? <p className="dshBotsError" role="alert" data-decision-error>{error}</p> : null}
    </div>
  )
}

function WorkItem({
  work,
  active,
  bots,
  rooms,
  now,
  t,
  pendingKey,
  onWorkAction,
  onAudit,
  onOpenBot,
  onOpenRoom
}) {
  const state = workStateOf(work)
  const rawStatus = typeof work.status === 'string' ? work.status.trim().toLowerCase() : ''
  const workId = typeof work.id === 'string' && work.id !== '' ? work.id : typeof work.workId === 'string' ? work.workId : ''
  const ref = typeof work.ref === 'string' && work.ref !== '' ? work.ref : typeof work.workRef === 'string' ? work.workRef : ''
  const botId = typeof work.botId === 'string' ? work.botId : ''
  const roomId = typeof work.roomId === 'string' ? work.roomId : ''
  const botName = nameOf(bots, botId, botId !== '' ? botId : t('approval.unknownBot'))
  const roomName = roomId !== '' ? nameOf(rooms, roomId) : ''
  const title = textOf(work.title)
  const time = formatRelativeTime(work.updatedAt ?? work.finishedAt ?? work.createdAt, now, t)
  const summary = textOf(work.summary)
  const error = typeof work.error === 'string' ? work.error.trim() : textOf(work.error?.message)
  const terminalLabel = outcomeLabel(rawStatus, state, t)
  const canCancel = state === 'running' || state === 'waiting_external'
  const canResume = state === 'needs_you' && rawStatus === 'paused'
  const canAbandon = rawStatus === 'waiting'
  const busy = pendingKey !== ''
  const refLabel = ref !== '' ? `#${ref}` : ''

  return (
    <li
      className="dshBotsCollabWork"
      data-work-id={workId}
      data-work-state={state}
      data-work-status={rawStatus}
      data-work-active={active ? 'true' : 'false'}
    >
      <div className="dshBotsCollabWorkMain">
        <div className="dshBotsCollabWorkHead">
          {refLabel !== '' ? <span className="dshBotsCollabWorkRef">{refLabel}</span> : null}
          {refLabel !== '' ? <span className="dshBotsCollabSep">{' · '}</span> : null}
          {botId !== '' && typeof onOpenBot === 'function' ? (
            <button
              type="button"
              className="dshBotsCollabLink"
              onClick={() => onOpenBot(botId)}
            >
              {botName}
            </button>
          ) : (
            <span className="dshBotsCollabBotName">{botName}</span>
          )}
          {title !== '' ? <span className="dshBotsCollabSep">{' · '}</span> : null}
          {title !== '' ? <span className="dshBotsCollabWorkTitle">{title}</span> : null}
          {roomName !== '' ? <span className="dshBotsCollabSep">{' · '}</span> : null}
          {roomName !== '' ? (
            typeof onOpenRoom === 'function' && roomId !== '' ? (
              <button
                type="button"
                className="dshBotsCollabLink"
                onClick={() => onOpenRoom(roomId)}
              >
                {roomName}
              </button>
            ) : (
              <span className="dshBotsCollabRoomName">{roomName}</span>
            )
          ) : null}
        </div>
        <div className="dshBotsCollabWorkMeta">
          <span className={`dshBotsBadge dshBotsCollabState dshBotsCollabState-${state}`} data-work-state-badge={state}>
            {t(STATE_LABEL_KEYS[state])}
          </span>
          {!active ? (
            <span className="dshBotsBadge dshBotsCollabOutcome" data-work-outcome={rawStatus}>
              {terminalLabel}
            </span>
          ) : null}
          {time !== '' ? <span className="dshBotsCollabTime" data-work-time>{time}</span> : null}
        </div>
        {!active && (error !== '' || summary !== '') ? (
          <p className="dshBotsCollabWorkSummary" data-work-summary>{error !== '' ? error : summary}</p>
        ) : null}
      </div>
      <div className="dshBotsCollabWorkActions">
        {active && canResume ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-work-action="resume"
            disabled={busy}
            onClick={() => onWorkAction?.(work, 'resume')}
          >
            {t('collab.resume')}
          </button>
        ) : null}
        {active && canCancel ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-work-action="cancel"
            disabled={busy}
            onClick={() => onWorkAction?.(work, 'cancel')}
          >
            {t('collab.cancel')}
          </button>
        ) : null}
        {active && canAbandon ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-work-action="abandon"
            disabled={busy}
            onClick={() => onWorkAction?.(work, 'abandon')}
          >
            {t('collab.abandon')}
          </button>
        ) : null}
        {workId !== '' && typeof onAudit === 'function' ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="audit"
            onClick={() => onAudit(workId)}
          >
            {t('audit.open')}
          </button>
        ) : null}
      </div>
    </li>
  )
}

export function CollabPanel({
  store,
  runtime,
  bots,
  rooms,
  approvals,
  t: tProp,
  onOpenBot,
  onOpenRoom,
  onOpenSession,
  now
}) {
  const t = translatorOf(tProp)
  const subscribe = React.useCallback(listener => subscribeStore(store, listener), [store])
  const getSnapshot = React.useCallback(() => readSnapshot(store), [store])
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [actionError, setActionError] = React.useState('')
  const [pendingKey, setPendingKey] = React.useState('')
  const [auditWorkId, setAuditWorkId] = React.useState('')

  const state = snapshot.bots && typeof snapshot.bots === 'object' ? snapshot.bots.value : null
  const baseState = state && typeof state === 'object' ? state : EMPTY_SNAPSHOT
  const botsList = Array.isArray(bots) ? bots : Array.isArray(baseState.bots) ? baseState.bots : EMPTY_LIST
  const roomsList = Array.isArray(rooms) ? rooms : Array.isArray(baseState.rooms) ? baseState.rooms : EMPTY_LIST
  const approvalList = Array.isArray(approvals)
    ? approvals
    : Array.isArray(baseState.work?.approvals)
      ? baseState.work.approvals
      : EMPTY_LIST
  const mergedState = React.useMemo(() => ({
    ...baseState,
    bots: botsList,
    rooms: roomsList,
    work: {
      ...(baseState.work && typeof baseState.work === 'object' ? baseState.work : {}),
      approvals: approvalList
    }
  }), [baseState, botsList, roomsList, approvalList])
  const inboxSource = baseState.inbox ?? baseState.live?.inbox ?? EMPTY_INBOX
  const sections = React.useMemo(() => buildInboxSections(inboxSource, mergedState), [inboxSource, mergedState])
  const decisionItems = React.useMemo(() => [...sections.decide, ...sections.fix], [sections])
  const suggestItems = sections.suggest
  const hasInbox = decisionItems.length > 0 || suggestItems.length > 0

  const workItems = React.useMemo(() => {
    const works = snapshot.works
    if (!works || typeof works !== 'object') return EMPTY_LIST
    return Array.isArray(works.items) ? works.items : EMPTY_LIST
  }, [snapshot.works])
  const summary = React.useMemo(() => summarizeWorks(workItems, {}), [workItems])
  const worksBucket = snapshot.works && typeof snapshot.works === 'object' ? snapshot.works : null
  const worksStatus = typeof worksBucket?.status === 'string' ? worksBucket.status : 'idle'
  const worksError = worksStatus === 'error' ? worksErrorTextOf(worksBucket, t) : ''
  const retryWorks = React.useCallback(() => {
    if (store && typeof store.refreshWorks === 'function') return store.refreshWorks()
    return undefined
  }, [store])

  const refreshAfter = React.useCallback(async () => {
    await Promise.allSettled([
      store && typeof store.refreshBots === 'function' ? store.refreshBots() : undefined,
      store && typeof store.refreshWorks === 'function' ? store.refreshWorks() : undefined
    ])
  }, [store])

  const callAction = React.useCallback(async (method, args) => {
    if (store && typeof store[method] === 'function') return store[method](args)
    if (!runtime || typeof runtime[method] !== 'function') {
      throw Object.assign(new Error('runtime unavailable'), { code: 'bot/error' })
    }
    const result = await runtime[method](args)
    await refreshAfter()
    return result
  }, [store, runtime, refreshAfter])

  const handleAnswer = React.useCallback(async (card, option) => {
    if (!card || typeof card !== 'object') return
    const targetId = card.ref !== undefined && card.ref !== '' ? card.ref : card.id
    if (card.kind === 'question') {
      const answer = option && option.value !== null && typeof option.value === 'object'
        ? option.value
        : { selected: typeof option?.label === 'string' && option.label !== '' ? [option.label] : [] }
      await callAction('answerQuestion', { sessionId: card.sessionId, questionId: targetId, answer })
      return
    }
    if (card.kind === 'approval') {
      const choice = typeof option?.value === 'string' ? option.value : typeof option?.id === 'string' ? option.id : ''
      await callAction('answerApproval', { id: targetId, choice })
    }
  }, [callAction])

  const handleDismissBlocked = React.useCallback(async card => {
    await callAction('dismissBlocked', [{ botId: card?.botId, at: card?.at }])
  }, [callAction])

  const handleResumeRoom = React.useCallback(async roomId => {
    if (typeof roomId !== 'string' || roomId === '') return
    await callAction('resumeRoomPause', roomId)
  }, [callAction])

  const handleOpenSession = React.useCallback(sessionId => {
    if (typeof onOpenSession === 'function') {
      onOpenSession(sessionId)
      return
    }
    if (typeof sessionId !== 'string' || sessionId === '') return
    if (typeof onOpenBot !== 'function') return
    const bot = botsList.find(candidate => candidate && candidate.sessionId === sessionId)
    onOpenBot(bot ?? { sessionId })
  }, [onOpenSession, onOpenBot, botsList])

  const handleOpenBot = React.useCallback(botId => {
    if (typeof onOpenBot === 'function') onOpenBot(botId)
  }, [onOpenBot])

  const handleOpenRoom = React.useCallback(roomId => {
    if (typeof onOpenRoom === 'function') onOpenRoom(roomId)
  }, [onOpenRoom])

  const handleOpenAudit = React.useCallback(id => {
    const workId = typeof id === 'string' ? id.trim() : ''
    if (workId === '') return
    setAuditWorkId(workId)
  }, [])

  const handleCloseAudit = React.useCallback(() => {
    setAuditWorkId('')
  }, [])

  const handleWorkAction = React.useCallback(async (work, action) => {
    const id = typeof work?.id === 'string' && work.id !== ''
      ? work.id
      : typeof work?.workId === 'string' ? work.workId : ''
    if (id === '' || pendingKey !== '') return
    setPendingKey(`${id}:${action}`)
    setActionError('')
    try {
      if (action === 'cancel') await callAction('cancelWork', { id })
      else if (action === 'resume') await callAction('resumeWork', { id })
      else if (action === 'abandon') await callAction('abandonWork', { id })
    } catch (failure) {
      setActionError(errorMessage(t, failure))
    } finally {
      setPendingKey('')
    }
  }, [callAction, pendingKey, t])

  const renderCard = (item, readOnly) => (
    <DecisionCard
      key={item.id ?? `${item.kind ?? 'item'}:${item.ref ?? ''}`}
      card={decisionCardOf(item, mergedState, t)}
      onAnswer={handleAnswer}
      onDismissBlocked={handleDismissBlocked}
      onResumeRoom={handleResumeRoom}
      onOpenSession={handleOpenSession}
      t={t}
      busy={readOnly ? true : undefined}
    />
  )

  return (
    <>
    <section className="dshBotsSection dshBotsCollab" data-dsh-bots="collab">
      <div className="dshBotsSectionHead">
        <h3 className="dshBotsSectionTitle">{t('collab.title')}</h3>
      </div>
      {actionError !== '' ? (
        <p className="dshBotsError" role="alert" data-collab-error>{actionError}</p>
      ) : null}
      {hasInbox ? (
        <div className="dshBotsCollabInbox" data-collab-inbox>
          <div className="dshBotsCollabSubHead">
            <h4 className="dshBotsCollabSubTitle">{t('inbox.title')}</h4>
            <span className="dshBotsBadge dshBotsBadgeApproval" data-inbox-count={sections.decide.length}>
              {`${t('inbox.decide')} ${sections.decide.length}`}
            </span>
          </div>
          {decisionItems.map(item => (
            <div
              key={item.id ?? `${item.kind ?? 'item'}:${item.ref ?? ''}`}
              className="dshBotsNeedsYouItem dshBotsCollabInboxItem"
              data-inbox-item={item.id ?? ''}
              data-inbox-group={item.group ?? ''}
            >
              {item.group === 'fix' ? (
                <span className="dshBotsBadge" data-inbox-group-badge>{t('inbox.fix')}</span>
              ) : null}
              {renderCard(item, false)}
            </div>
          ))}
          {suggestItems.length > 0 ? (
            <div className="dshBotsCollabSuggest" data-collab-suggest>
              <span className="dshBotsBadge" data-inbox-group-badge>{t('inbox.suggest')}</span>
              {suggestItems.map(item => (
                <div
                  key={item.id ?? `${item.kind ?? 'item'}:${item.ref ?? ''}`}
                  className="dshBotsNeedsYouItem dshBotsCollabInboxItem"
                  data-inbox-item={item.id ?? ''}
                  data-inbox-group="suggest"
                >
                  {renderCard(item, true)}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="dshBotsCollabWorks" data-collab-works>
        {worksStatus === 'error' ? (
          <div className="dshBotsCollabWorksError" data-collab-works-error>
            <p className="dshBotsError" role="alert">{worksError}</p>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-collab-retry
              onClick={() => { void Promise.resolve(retryWorks()).catch(() => {}) }}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : null}
        {summary.active.length === 0 && summary.recent.length === 0 ? (
          worksStatus === 'error' ? null : <p className="dshBotsHint" data-collab-empty>{t('collab.empty')}</p>
        ) : (
          <>
            {summary.active.length > 0 ? (
              <ul className="dshBotsCollabList" data-collab-active>
                {summary.active.map(work => (
                  <WorkItem
                    key={work.id ?? work.workId ?? work.ref}
                    work={work}
                    active
                    bots={botsList}
                    rooms={roomsList}
                    now={now}
                    t={t}
                    pendingKey={pendingKey}
                    onWorkAction={handleWorkAction}
                    onAudit={handleOpenAudit}
                    onOpenBot={handleOpenBot}
                    onOpenRoom={handleOpenRoom}
                  />
                ))}
              </ul>
            ) : null}
            {summary.recent.length > 0 ? (
              <div className="dshBotsCollabRecent" data-collab-recent>
                <h4 className="dshBotsCollabSubTitle">{t('collab.recent')}</h4>
                <ul className="dshBotsCollabList">
                  {summary.recent.map(work => (
                    <WorkItem
                      key={work.id ?? work.workId ?? work.ref}
                      work={work}
                      active={false}
                      bots={botsList}
                      rooms={roomsList}
                      now={now}
                      t={t}
                      pendingKey={pendingKey}
                      onWorkAction={handleWorkAction}
                      onAudit={handleOpenAudit}
                      onOpenBot={handleOpenBot}
                      onOpenRoom={handleOpenRoom}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
    {auditWorkId !== '' ? (
      <AuditDialog
        workId={auditWorkId}
        runtime={runtime}
        state={mergedState}
        t={t}
        onClose={handleCloseAudit}
        now={now}
      />
    ) : null}
    </>
  )
}
