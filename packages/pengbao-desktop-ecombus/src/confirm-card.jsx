import React from 'react'
import {
  effectiveStatus,
  fieldEntries,
  formatCountdown,
  mergePendingAction,
  previewActionFromEvent,
  remainingMs
} from './pending-actions.js'

const CARD_KIND = 'ecombus-confirm-card'

const STATUS_LABEL_KEYS = {
  pending: 'statusPending',
  executing: 'statusExecuting',
  consumed: 'statusConsumed',
  expired: 'confirmStatusExpired',
  cancelled: 'statusCancelled',
  awaiting_approval: 'statusAwaitingApproval',
  unavailable: 'statusUnavailable'
}

const RISK_LABEL_KEYS = {
  low: 'riskLow',
  medium: 'riskMedium',
  high: 'riskHigh'
}

const TARGET_KEYS = ['order', 'outbound', 'serving', 'refund', 'settlement', 'action']

function messageOf(error, fallback) {
  if (error instanceof Error && typeof error.message === 'string' && error.message.trim() !== '') return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message.trim() !== '') return error.message
  return fallback
}

function fieldLabel(t, key) {
  const labelKey = `field_${key}`
  const value = t(labelKey)
  return typeof value === 'string' && value !== '' && value !== labelKey ? value : key
}

function fieldText(t, value) {
  if (Array.isArray(value)) {
    return value.map(item => (item === null || item === undefined ? '—' : String(item))).join('、')
  }
  if (typeof value === 'boolean') return value ? t('yes') : t('no')
  if (value === null || value === undefined) return ''
  return String(value)
}

function targetLabel(t, targetType) {
  if (typeof targetType !== 'string' || targetType === '') return ''
  if (TARGET_KEYS.indexOf(targetType) !== -1) return t(`target_${targetType}`)
  return targetType
}

function FieldSection({ title, fields, t }) {
  const entries = fieldEntries(fields)
  if (entries.length === 0) return null
  return (
    <div className="pb-ecombus-confirm-section">
      <p className="pb-ecombus-confirm-section-title">{title}</p>
      <dl className="pb-ecombus-confirm-details">
        {entries.map(entry => (
          <div key={entry.key}>
            <dt>{fieldLabel(t, entry.key)}</dt>
            <dd>{fieldText(t, entry.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/**
 * Conversation card for one ecombus preview_action pending confirmation.
 * The card only displays display-safe fields; confirm calls the desktop Main
 * bridge (which keeps the one-time confirmation credential in Main) and then
 * asks the AI to execute the action with the host-attached credential.
 */
export function EcombusConfirmCard(props) {
  const t = typeof props.t === 'function' ? props.t : key => key
  const data = props.node && props.node.data ? props.node.data : null
  const pendingId = data && typeof data.pendingActionId === 'string' ? data.pendingActionId : ''
  const [pending, setPending] = React.useState(data)
  const [status, setStatus] = React.useState(() => (
    data ? effectiveStatus('pending', data.expiresAt, Date.now()) : 'unavailable'
  ))
  const [busy, setBusy] = React.useState('')
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [notifyFailed, setNotifyFailed] = React.useState(false)
  const [executionUncertain, setExecutionUncertain] = React.useState(false)
  const [tick, setTick] = React.useState(() => Date.now())
  const aliveRef = React.useRef(true)

  React.useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const api = props.api
  const hasApi = !!(api && typeof api.getPending === 'function' &&
    typeof api.confirmPending === 'function' && typeof api.cancelPending === 'function')

  React.useEffect(() => {
    if (hasApi) return
    setError(t('supportMissing'))
  }, [hasApi, t])

  // Countdown while the action is still confirmable.
  React.useEffect(() => {
    if (status !== 'pending') return undefined
    const timer = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [status])

  React.useEffect(() => {
    if (status !== 'pending') return
    if (effectiveStatus('pending', pending && pending.expiresAt, tick) === 'expired') setStatus('expired')
  }, [status, pending, tick])

  // Reconcile the persisted pending state when the conversation is reopened.
  React.useEffect(() => {
    if (!pendingId || !hasApi) return undefined
    let active = true
    api.getPending(pendingId).then(result => {
      if (!active || !result) return
      setPending(previous => mergePendingAction(previous, result))
      const next = effectiveStatus(result.status, result.expiresAt, Date.now())
      if (next === 'consumed') { setStatus('consumed'); setNotice(t('submittedNotice')); setExecutionUncertain(false) }
      else if (next === 'cancelled') { setStatus('cancelled'); setExecutionUncertain(false) }
      else if (next === 'expired') { setStatus('expired'); setExecutionUncertain(false) }
      else if (next === 'consuming') setStatus('executing')
      else {
        setStatus(previous => (
          previous === 'pending' || previous === 'expired'
            ? effectiveStatus('pending', result.expiresAt, Date.now())
            : previous
        ))
      }
    }).catch(cause => {
      if (!active) return
      const code = cause && cause.code
      if (code === 'pending_expired') setStatus('expired')
      else if (code === 'pending_cancelled') setStatus('cancelled')
      else if (code === 'pending_consumed') { setStatus('consumed'); setNotice(t('submittedNotice')) }
      else if (code === 'pending_in_progress') setStatus('executing')
      else if (code === 'pending_forbidden' || code === 'pending_not_found') {
        setStatus('unavailable')
        setError(messageOf(cause, t('statusLoadFailed')))
      }
      // Transient failures leave the card interactive; clicking will retry.
    })
    return () => { active = false }
  }, [pendingId, hasApi, api, t])

  // After confirmation, watch the server record until execution consumes it.
  // Once execution becomes uncertain the card returns to a confirmable state
  // but keeps a light watch for a late execution to avoid a stale card.
  React.useEffect(() => {
    if ((status !== 'executing' && !(status === 'pending' && executionUncertain)) || !pendingId || !hasApi) return undefined
    let active = true
    let attempts = 0
    const timer = setInterval(() => {
      attempts += 1
      api.getPending(pendingId).then(result => {
        if (!active || !result) return
        setPending(previous => mergePendingAction(previous, result))
        const next = effectiveStatus(result.status, result.expiresAt, Date.now())
        if (next === 'consumed') { setStatus('consumed'); setNotice(t('submittedNotice')); setExecutionUncertain(false) }
        else if (next === 'cancelled') { setStatus('cancelled'); setExecutionUncertain(false) }
        else if (next === 'expired') { setStatus('expired'); setExecutionUncertain(false) }
        else if (next === 'consuming') { setStatus('executing'); setExecutionUncertain(false) }
        else if (next === 'pending' && status === 'executing' && attempts >= 8) {
          setStatus('pending')
          setExecutionUncertain(true)
          setNotice(t('executionUncertain'))
        }
      }).catch(() => {
        // Keep polling within the attempt budget; transient errors are expected.
      })
    }, 2000)
    return () => { active = false; clearInterval(timer) }
  }, [status, executionUncertain, pendingId, hasApi, api, t])

  function applyActionError(cause, fallback) {
    const code = cause && cause.code
    if (code === 'pending_expired') setStatus('expired')
    else if (code === 'pending_cancelled') setStatus('cancelled')
    else if (code === 'pending_consumed') { setStatus('consumed'); setNotice(t('submittedNotice')) }
    else if (code === 'pending_in_progress') setStatus('executing')
    else if (code === 'pending_forbidden' || code === 'pending_not_found') setStatus('unavailable')
    setError(messageOf(cause, fallback))
  }

  async function notifyAgent(result) {
    if (typeof props.sendPrompt !== 'function') {
      setNotifyFailed(true)
      setError(t('notifyFailed'))
      return
    }
    const title = result && result.title ? result.title : (pending && pending.title) || pendingId
    try {
      await props.sendPrompt(t('confirmPrompt', { id: pendingId, title }))
      if (!aliveRef.current) return
      setNotifyFailed(false)
      setError('')
    } catch (cause) {
      if (!aliveRef.current) return
      setNotifyFailed(true)
      setError(t('notifyFailed'))
    }
  }

  async function confirm() {
    if (busy !== '' || status !== 'pending') return
    if (effectiveStatus('pending', pending && pending.expiresAt, Date.now()) === 'expired') {
      setStatus('expired')
      return
    }
    if (!hasApi) {
      setError(t('supportMissing'))
      return
    }
    setBusy('confirm')
    setError('')
    setNotice('')
    setNotifyFailed(false)
    setExecutionUncertain(false)
    let result
    try {
      result = await api.confirmPending(pendingId)
    } catch (cause) {
      if (!aliveRef.current) return
      applyActionError(cause, t('confirmFailedFallback'))
      setBusy('')
      return
    }
    if (!aliveRef.current) return
    setBusy('')
    if (result) setPending(previous => mergePendingAction(previous, result))
    if (result && result.requiresApproval === true && result.approved !== true) {
      setStatus('awaiting_approval')
      setNotice(t('awaitingApprovalNotice'))
      return
    }
    setStatus('executing')
    setExecutionUncertain(false)
    setNotice(t('confirmedNotice'))
    await notifyAgent(result)
  }

  async function cancel() {
    if (busy !== '' || status !== 'pending') return
    if (!hasApi) {
      setError(t('supportMissing'))
      return
    }
    setBusy('cancel')
    setError('')
    setNotice('')
    setExecutionUncertain(false)
    try {
      await api.cancelPending(pendingId)
      if (!aliveRef.current) return
      setStatus('cancelled')
      setExecutionUncertain(false)
      setNotice(t('cancelledNotice'))
    } catch (cause) {
      if (!aliveRef.current) return
      applyActionError(cause, t('cancelFailedFallback'))
    } finally {
      if (aliveRef.current) setBusy('')
    }
  }

  const summary = pending && pending.summary ? pending.summary : {}
  const risk = (pending && pending.risk) || 'medium'
  const expiredNow = status === 'pending' && effectiveStatus('pending', pending && pending.expiresAt, tick) === 'expired'
  const viewStatus = expiredNow ? 'expired' : status
  const riskKey = RISK_LABEL_KEYS[risk] || RISK_LABEL_KEYS.medium
  const statusKey = STATUS_LABEL_KEYS[viewStatus] || STATUS_LABEL_KEYS.unavailable
  const targetType = (pending && pending.targetType) || summary.targetType || ''
  const targetRef = (pending && pending.targetRef) || summary.targetRef || ''
  const targetName = targetLabel(t, targetType)
  const remaining = remainingMs(pending && pending.expiresAt, tick)
  const showActions = viewStatus === 'pending'
  const showRetryNotify = viewStatus === 'executing' && notifyFailed

  return (
    <div
      className="pb-ecombus-confirm-card"
      role="group"
      aria-label={t('confirmCardTitle')}
      data-ecombus-confirm-card={pendingId}
      data-ecombus-confirm-status={viewStatus}
    >
      <div className="pb-ecombus-confirm-head">
        <div className="pb-ecombus-confirm-head-main">
          <span className="pb-ecombus-confirm-kicker">{t('confirmCardTitle')}</span>
          <h4 className="pb-ecombus-confirm-title">{(pending && pending.title) || pendingId}</h4>
        </div>
        <div className="pb-ecombus-confirm-badges">
          <span className={`pb-ecombus-badge pb-ecombus-risk-${risk}`}>{t(riskKey)}</span>
          <span
            className={`pb-ecombus-badge pb-ecombus-confirm-status pb-ecombus-confirm-status-${viewStatus}`}
            aria-live="polite"
          >
            {t(statusKey)}
          </span>
        </div>
      </div>

      {summary.description ? <p className="pb-ecombus-hint">{summary.description}</p> : null}

      {targetName || targetRef ? (
        <p className="pb-ecombus-confirm-target">
          {t('target')}：{[targetName, targetRef].filter(Boolean).join(' ')}
          {pending && pending.action ? `（${pending.action}）` : ''}
        </p>
      ) : null}

      <FieldSection title={t('targetInfo')} fields={summary.verified} t={t} />
      <FieldSection title={t('paramsInfo')} fields={summary.params} t={t} />

      {viewStatus === 'pending' && remaining !== undefined ? (
        <p className="pb-ecombus-confirm-countdown">{t('expiresIn', { time: formatCountdown(remaining) })}</p>
      ) : null}
      {viewStatus === 'expired' ? <p className="pb-ecombus-hint">{t('confirmExpiredHint')}</p> : null}

      {error !== '' ? <div className="pb-ecombus-error" role="alert">{error}</div> : null}
      {notice !== '' ? <p className="pb-ecombus-notice" aria-live="polite">{notice}</p> : null}

      {showActions ? (
        <div className="pb-ecombus-actions">
          <button
            type="button"
            className="pb-ecombus-btn pb-ecombus-btn-primary"
            disabled={busy !== '' || !hasApi}
            onClick={() => { void confirm() }}
          >
            {busy === 'confirm' ? t('confirming') : t('confirmAction')}
          </button>
          <button
            type="button"
            className="pb-ecombus-btn"
            disabled={busy !== '' || !hasApi}
            onClick={() => { void cancel() }}
          >
            {busy === 'cancel' ? t('cancelling') : t('cancel')}
          </button>
        </div>
      ) : null}

      {showRetryNotify ? (
        <div className="pb-ecombus-actions">
          <button
            type="button"
            className="pb-ecombus-btn"
            onClick={() => { void notifyAgent(pending) }}
          >
            {t('notifyRetry')}
          </button>
        </div>
      ) : null}
    </div>
  )
}

/**
 * Conversation Definition that turns a preview_action pending result into a
 * card anchored after the assistant's answer, matching the OpenUI card layout.
 */
export function createEcombusConfirmCardDefinition() {
  return {
    kind: CARD_KIND,
    target: 'chat',
    match(event) {
      const value = previewActionFromEvent(event)
      return value ? { id: value.id, role: 'start' } : null
    },
    start(_context, match) {
      const value = previewActionFromEvent(match.event)
      return value ? value.pending : null
    },
    update(context, match) {
      const value = previewActionFromEvent(match.event)
      return value ? value.pending : context.state
    },
    buildViewNode(context) {
      if (!context.start || !context.state) return null
      const location = context.start.location
      const turn = location && (location.kind === 'turn' || location.kind === 'step') ? location.turn : undefined
      const closing = turn && turn.data && typeof turn.data.get === 'function' ? turn.data.get('turn-tail')?.closing : undefined
      const startSeq = context.start.event && typeof context.start.event.seq === 'number' ? context.start.event.seq : 0
      const anchorSeq = closing && closing.finalNode && typeof closing.finalNode.seq === 'number'
        ? closing.finalNode.seq + 0.025
        : turn && turn.end && typeof turn.end.seq === 'number'
          ? turn.end.seq - 0.25
          : startSeq
      return {
        key: context.key,
        id: context.id,
        kind: CARD_KIND,
        target: 'chat',
        anchorSeq,
        location,
        visibility: 'visible',
        data: context.state
      }
    }
  }
}
