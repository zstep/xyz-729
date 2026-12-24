// PengBao addition (2026-12): read-only audit timeline dialog for delegated
// work, built from the `pengbao-work-detail` payload.

import React from 'react'
import { auditEventLabelKey, buildAuditTimeline } from './audit-model.js'
import { workStateOf } from './collab-model.js'
import { errorMessage, resolveMessage } from './locales.js'

const STATE_LABEL_KEYS = {
  planned: 'collab.planned',
  running: 'collab.running',
  needs_you: 'collab.needsYou',
  waiting_external: 'collab.waiting',
  done: 'collab.done',
  cancelled: 'collab.cancelled'
}

function translatorOf(t) {
  if (typeof t === 'function') return t
  return (key, params) => resolveMessage('zh', key, params)
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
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

function listOf(state, key) {
  const source = isObject(state) ? state : {}
  const direct = source[key]
  if (Array.isArray(direct)) return direct
  if (isObject(direct)) {
    if (Array.isArray(direct.value)) return direct.value
    if (Array.isArray(direct.value?.[key])) return direct.value[key]
    if (Array.isArray(direct.items)) return direct.items
  }
  if (isObject(source.bots) && isObject(source.bots.value) && Array.isArray(source.bots.value[key])) {
    return source.bots.value[key]
  }
  return []
}

function workRefLabel(work) {
  const raw = firstText(work?.ref, work?.workRef)
  const trimmed = raw.replace(/^#+/, '').trim()
  return trimmed !== '' ? `#${trimmed}` : ''
}

function ownerNameOf(work, botList) {
  const botId = firstText(work?.botId, work?.ownerBotId)
  if (botId !== '') {
    const match = botList.find(bot => isObject(bot) && bot.id === botId)
    const resolved = firstText(match?.name)
    if (resolved !== '') return resolved
  }
  return firstText(work?.botName, work?.ownerName, botId)
}

function formatStamp(at) {
  const date = new Date(Number(at))
  if (!Number.isFinite(date.getTime())) return { date: '', time: '', iso: '' }
  const pad = value => String(value).padStart(2, '0')
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
    iso: date.toISOString()
  }
}

export function AuditDialog({ workId, runtime, state, t: tProp, onClose, now }) {
  const t = translatorOf(tProp)
  void now
  const [status, setStatus] = React.useState('loading')
  const [detail, setDetail] = React.useState(null)
  const [error, setError] = React.useState(null)
  const [attempt, setAttempt] = React.useState(0)

  const close = React.useCallback(() => {
    if (typeof onClose === 'function') onClose()
  }, [onClose])

  React.useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setError(null)
    setDetail(null)
    if (typeof workId !== 'string' || workId.trim() === '') {
      setError({ code: 'bot/invalid' })
      setStatus('error')
      return undefined
    }
    const load = async () => {
      try {
        if (!runtime || typeof runtime.workDetail !== 'function') {
          throw Object.assign(new Error('runtime unavailable'), { code: 'bot/error' })
        }
        const value = await runtime.workDetail(workId)
        if (cancelled) return
        setDetail(isObject(value) ? value : {})
        setStatus('ready')
      } catch (failure) {
        if (cancelled) return
        setError(failure)
        setStatus('error')
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [workId, runtime, attempt])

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

  const botsList = listOf(state, 'bots')
  const roomsList = listOf(state, 'rooms')

  const timeline = React.useMemo(() => {
    if (status !== 'ready' || !detail) return { work: null, events: [] }
    return buildAuditTimeline(detail, { bots: botsList, rooms: roomsList })
  }, [status, detail, botsList, roomsList])

  const work = timeline.work
  const events = timeline.events

  let titleText = t('audit.title')
  if (work !== null) {
    const refLabel = workRefLabel(work)
    const ownerName = ownerNameOf(work, botsList)
    const stateKey = STATE_LABEL_KEYS[workStateOf(work)]
    const parts = [refLabel, textOf(work.title), ownerName, stateKey ? t(stateKey) : ''].filter(part => part !== '')
    if (parts.length > 0) titleText = parts.join(' · ')
  }

  const metaRows = []
  if (work !== null) {
    const roomId = firstText(work.roomId)
    const room = roomId === '' ? undefined : roomsList.find(entry => isObject(entry) && entry.id === roomId)
    const roomName = firstText(room?.name)
    metaRows.push(
      { key: 'workRef', labelKey: 'audit.meta.workRef', value: firstText(work.workRef, work.ref) },
      { key: 'id', labelKey: 'audit.meta.id', value: firstText(work.workId, work.id) },
      { key: 'room', labelKey: 'audit.meta.room', value: roomId === '' ? '' : (roomName !== '' ? `${roomName} · ${roomId}` : roomId) },
      { key: 'resultRef', labelKey: 'audit.meta.resultRef', value: firstText(work.resultRef) },
      { key: 'source', labelKey: 'audit.meta.source', value: firstText(work.kind, work.source) }
    )
  }

  return (
    <div
      className="dshBotsModalBackdrop"
      data-dsh-bots="audit"
      data-dialog="audit"
      role="presentation"
    >
      <div
        className="dshBotsModal dshBotsAuditDialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-audit-title"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-audit-title" className="dshBotsModalTitle" data-audit-title>{titleText}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="close-audit"
            onClick={close}
          >
            {t('common.close')}
          </button>
        </div>
        {status === 'loading' ? (
          <p className="dshBotsHint" data-audit-loading>{t('common.loading')}</p>
        ) : null}
        {status === 'error' ? (
          <div className="dshBotsAuditError" data-audit-error>
            <p className="dshBotsError" role="alert">{errorMessage(t, error)}</p>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-audit-retry
              onClick={() => setAttempt(value => value + 1)}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : null}
        {status === 'ready' ? (
          <>
            <div className="dshBotsModalBody">
              {events.length === 0 ? (
                <p className="dshBotsHint" data-audit-empty>{t('audit.empty')}</p>
              ) : (
                <ol className="dshBotsAuditList" data-audit-list>
                  {events.map((event, index) => {
                    const stamp = formatStamp(event.at)
                    const display = firstText(stamp.date, stamp.time) === ''
                      ? ''
                      : `${stamp.date} ${stamp.time}`
                    const bodyText = event.textKey
                      ? t(event.textKey, event.textParams)
                      : event.text
                    return (
                      <li
                        key={`${event.kind}:${event.at}:${event.id}:${index}`}
                        className="dshBotsAuditEvent"
                        data-audit-event={event.kind}
                        data-audit-at={String(event.at)}
                      >
                        <div className="dshBotsAuditEventHead">
                          <time className="dshBotsAuditTime" data-audit-time dateTime={stamp.iso || undefined}>
                            {display}
                          </time>
                          <span className="dshBotsAuditActor" data-audit-actor>{event.actor.name}</span>
                        </div>
                        <div className="dshBotsAuditBody">
                          <span className="dshBotsAuditLabel">{t(auditEventLabelKey(event.kind))}</span>
                          {bodyText !== '' ? (
                            <span className="dshBotsAuditText" data-audit-text>{bodyText}</span>
                          ) : null}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
            {metaRows.length > 0 ? (
              <div className="dshBotsAuditMeta" data-audit-meta>
                {metaRows.map(row => (
                  <div key={row.key} className="dshBotsAuditMetaRow" data-audit-meta-row={row.key}>
                    <span className="dshBotsAuditMetaLabel">{t(row.labelKey)}</span>
                    <span className="dshBotsAuditMetaValue" data-audit-meta-value={row.key}>
                      {row.value !== '' ? row.value : '—'}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  )
}