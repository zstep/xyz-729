import React from 'react'
import { normalizeQuestionOptions } from './bot-model.js'
import { errorMessage, resolveMessage } from './locales.js'

function activeLocaleOf(locale) {
  try {
    if (typeof locale === 'string' && locale !== '') return locale
    if (locale && typeof locale.getSnapshot === 'function') {
      const snapshot = locale.getSnapshot()
      if (typeof snapshot === 'string' && snapshot !== '') return snapshot
      if (snapshot && typeof snapshot === 'object' && typeof snapshot.active === 'string' && snapshot.active !== '') {
        return snapshot.active
      }
    }
  } catch {
    // Fall through to the default locale.
  }
  return 'en'
}

function useTranslator(locale, t) {
  const subscribe = React.useCallback(listener => {
    if (locale && typeof locale.subscribe === 'function') {
      const unsubscribe = locale.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [locale])
  const getSnapshot = React.useCallback(() => activeLocaleOf(locale), [locale])
  const active = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active, key, params)
  }, [t, active])
}

function displayError(tr, failure) {
  if (typeof failure === 'string' && failure.trim() !== '') return failure
  return errorMessage(tr, failure)
}

/**
 * Adapt the decision-card answer assembled by QuestionCard into the shape the
 * host's `answer-question` endpoint validates (`questionReply` reads
 * `{ selected, custom }` from a single-question card). Multi-question payloads
 * fall back to the first answer entry keyed by the card id.
 */
export function hostQuestionAnswer(answer, questionId) {
  if (answer === null || typeof answer !== 'object') return answer
  if (!Array.isArray(answer.answers)) return answer
  const list = answer.answers.filter(item => item !== null && typeof item === 'object')
  const picked = list.find(item => item.id === questionId) ?? list[0]
  if (picked === undefined) return { selected: [] }
  const selected = Array.isArray(picked.selected)
    ? picked.selected.filter(label => typeof label === 'string')
    : []
  const custom = typeof picked.custom === 'string' ? picked.custom.trim() : ''
  return { selected, ...(custom === '' ? {} : { custom }) }
}

function questionsOfItem(item) {
  if (Array.isArray(item?.questions) && item.questions.length > 0) {
    return item.questions.map((raw, index) => ({
      id: typeof raw?.id === 'string' && raw.id !== '' ? raw.id : `${typeof item.id === 'string' ? item.id : 'question'}-${index + 1}`,
      header: typeof raw?.header === 'string' ? raw.header.trim() : '',
      question: typeof raw?.question === 'string' ? raw.question : '',
      options: normalizeQuestionOptions(raw?.options),
      multiSelect: raw?.multiSelect === true
    }))
  }
  return [{
    id: typeof item?.questionId === 'string' && item.questionId !== ''
      ? item.questionId
      : typeof item?.id === 'string' && item.id !== ''
        ? item.id
        : 'question',
    header: typeof item?.header === 'string' ? item.header.trim() : '',
    question: typeof item?.question === 'string' && item.question !== ''
      ? item.question
      : typeof item?.title === 'string'
        ? item.title
        : '',
    options: normalizeQuestionOptions(item?.options),
    multiSelect: item?.multiSelect === true
  }]
}

export function QuestionCard({ item, onAnswerQuestion, onDismiss, t, locale }) {
  const tr = useTranslator(locale, t)
  const questions = React.useMemo(() => questionsOfItem(item), [item])
  const [selected, setSelected] = React.useState({})
  const [custom, setCustom] = React.useState({})
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')

  function selectOption(question, label) {
    setSelected(prev => {
      const current = Array.isArray(prev[question.id]) ? prev[question.id] : []
      if (question.multiSelect) {
        const next = current.includes(label) ? current.filter(value => value !== label) : [...current, label]
        return { ...prev, [question.id]: next }
      }
      return { ...prev, [question.id]: [label] }
    })
  }

  function answersOf(skip) {
    return questions.map(question => {
      const picked = Array.isArray(selected[question.id]) ? selected[question.id] : []
      // The host validates `selected` against the raw option labels; options
      // whose display label dropped a "(Recommended)" suffix keep that raw
      // label in `rawLabel`.
      const ordered = question.options
        .filter(option => picked.includes(option.label))
        .map(option => option.rawLabel ?? option.label)
      const answer = {
        id: question.id,
        selected: skip ? [] : ordered
      }
      if (!skip) {
        const text = typeof custom[question.id] === 'string' ? custom[question.id].trim() : ''
        if (text !== '') answer.custom = text
      }
      return answer
    })
  }

  function isComplete() {
    return questions.every(question => {
      const picked = Array.isArray(selected[question.id]) ? selected[question.id] : []
      const text = typeof custom[question.id] === 'string' ? custom[question.id].trim() : ''
      return picked.length > 0 || text !== ''
    })
  }

  async function submit(skip) {
    if (busy) return
    if (!skip && !isComplete()) {
      setError(tr('needsYou.questionRequired'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await onAnswerQuestion?.({
        sessionId: item.sessionId,
        questionId: item.id,
        answer: { answers: answersOf(skip) }
      })
    } catch (failure) {
      setError(displayError(tr, failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dshBotsQuestionCard" data-question-card={item.id}>
      <div className="dshBotsRow">
        <span className="dshBotsCardTitle">{tr('needsYou.title')}</span>
        <span className="dshBotsSpacer" />
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          disabled={busy}
          onClick={() => onDismiss?.({ kind: 'question', sessionId: item.sessionId })}
        >
          {tr('needsYou.questionDismiss')}
        </button>
      </div>
      {typeof item.body === 'string' && item.body !== '' ? (
        <p className="dshBotsCardDesc" data-question-body>{item.body}</p>
      ) : null}
      {questions.map(question => {
        const picked = Array.isArray(selected[question.id]) ? selected[question.id] : []
        return (
          <div key={question.id} className="dshBotsQuestionBlock" data-question-id={question.id}>
            {question.header !== '' ? <span className="dshBotsBadge">{question.header}</span> : null}
            <p className="dshBotsQuestionTitle">{question.question}</p>
            {question.options.length === 0 ? (
              <p className="dshBotsHint">{tr('needsYou.questionNoOptions')}</p>
            ) : question.multiSelect ? (
              <div
                className="dshBotsQuestionOptions"
                role="group"
                aria-label={question.question || tr('needsYou.title')}
              >
                {question.options.map(option => {
                  const checked = picked.includes(option.label)
                  return (
                    <label
                      key={option.label}
                      className={`dshBotsQuestionOption${checked ? ' dshBotsQuestionOptionSelected' : ''}`}
                      data-question-option={option.label}
                      data-recommended={option.recommended ? 'true' : 'false'}
                      data-selected={checked ? 'true' : 'false'}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => selectOption(question, option.label)}
                      />
                      {option.recommended ? (
                        <span className="dshBotsBadge dshBotsBadgeRecommended">{tr('needsYou.questionRecommended')}</span>
                      ) : null}
                      <span className="dshBotsQuestionOptionLabel">{option.label}</span>
                      {option.description !== undefined ? (
                        <span className="dshBotsQuestionOptionDesc">{option.description}</span>
                      ) : null}
                    </label>
                  )
                })}
              </div>
            ) : (
              <div
                className="dshBotsQuestionOptions"
                role="radiogroup"
                aria-label={question.question || tr('needsYou.title')}
              >
                {question.options.map(option => {
                  const active = picked.includes(option.label)
                  return (
                    <button
                      key={option.label}
                      type="button"
                      className={`dshBotsQuestionOption dshBotsQuestionOptionBtn${active ? ' dshBotsQuestionOptionSelected' : ''}`}
                      data-question-option={option.label}
                      data-recommended={option.recommended ? 'true' : 'false'}
                      data-selected={active ? 'true' : 'false'}
                      aria-pressed={active}
                      onClick={() => selectOption(question, option.label)}
                    >
                      {option.recommended ? (
                        <span className="dshBotsBadge dshBotsBadgeRecommended">{tr('needsYou.questionRecommended')}</span>
                      ) : null}
                      <span className="dshBotsQuestionOptionLabel">{option.label}</span>
                      {option.description !== undefined ? (
                        <span className="dshBotsQuestionOptionDesc">{option.description}</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )}
            <label className="dshBotsQuestionCustom">
              <span>{tr('needsYou.questionCustom')}</span>
              <input
                type="text"
                className="dshBotsQuestionInput"
                value={custom[question.id] ?? ''}
                placeholder={tr('needsYou.questionCustomPlaceholder')}
                onChange={event => {
                  const value = event.target.value
                  setCustom(prev => ({ ...prev, [question.id]: value }))
                }}
              />
            </label>
          </div>
        )
      })}
      <div className="dshBotsCardActions">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
          disabled={busy}
          onClick={() => { void submit(false) }}
        >
          {tr('needsYou.questionSubmit')}
        </button>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          disabled={busy}
          onClick={() => { void submit(true) }}
        >
          {tr('needsYou.questionSkip')}
        </button>
      </div>
      {error !== '' ? <p className="dshBotsError" role="alert">{error}</p> : null}
    </div>
  )
}

const VIEW_SUPPORTED_ACTION_TYPES = new Set(['submit', 'confirm', 'form', 'options'])

function viewOptionLabel(option) {
  if (typeof option === 'string') return option
  if (option !== null && typeof option === 'object' && typeof option.label === 'string') return option.label
  return ''
}

export function ViewCard({ item, onAnswerView, onDismiss, t, locale }) {
  const tr = useTranslator(locale, t)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [optionSelected, setOptionSelected] = React.useState({})
  const actions = Array.isArray(item.actions) ? item.actions : []

  async function handleAction(action, values = {}) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onAnswerView?.({
        sessionId: item.sessionId,
        viewId: item.id,
        action: action.id,
        values
      })
    } catch (failure) {
      setError(displayError(tr, failure))
    } finally {
      setBusy(false)
    }
  }

  function toggleOption(action, label) {
    setOptionSelected(prev => {
      const current = Array.isArray(prev[action.id]) ? prev[action.id] : []
      if (action.multi === true) {
        return { ...prev, [action.id]: current.includes(label) ? current.filter(value => value !== label) : [...current, label] }
      }
      return { ...prev, [action.id]: [label] }
    })
  }

  function renderAction(action, index) {
    const type = typeof action.type === 'string' && action.type !== '' ? action.type : 'submit'
    const key = `${action.id}-${type}-${index}`
    if (!VIEW_SUPPORTED_ACTION_TYPES.has(type)) {
      return (
        <p key={key} className="dshBotsHint" data-view-unsupported={action.id}>
          {tr('needsYou.viewReplyInChat')}
        </p>
      )
    }
    if (type === 'confirm') {
      const confirmLabel = typeof action.label === 'string' && action.label !== '' ? action.label : tr('needsYou.viewConfirm')
      const cancelLabel = typeof action.cancelLabel === 'string' && action.cancelLabel !== '' ? action.cancelLabel : tr('needsYou.viewCancel')
      return (
        <div key={key} className="dshBotsCardActions" data-view-action={action.id} data-view-action-type="confirm">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
            data-view-confirm="true"
            disabled={busy}
            onClick={() => { void handleAction(action, { confirmed: true }) }}
          >
            {confirmLabel}
          </button>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-view-confirm="false"
            disabled={busy}
            onClick={() => { void handleAction(action, { confirmed: false }) }}
          >
            {cancelLabel}
          </button>
        </div>
      )
    }
    if (type === 'form') {
      const cancelLabel = typeof action.label === 'string' && action.label !== '' ? action.label : tr('needsYou.viewCancel')
      return (
        <div key={key} className="dshBotsViewActionGroup" data-view-action={action.id} data-view-action-type="form">
          <p className="dshBotsHint" data-view-form-hint>{tr('needsYou.viewFormHint')}</p>
          <div className="dshBotsCardActions">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-view-cancel="true"
              disabled={busy}
              onClick={() => { void handleAction(action, { canceled: true }) }}
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      )
    }
    if (type === 'options') {
      const options = (Array.isArray(action.options) ? action.options : []).map(viewOptionLabel).filter(label => label !== '')
      if (options.length === 0) {
        return (
          <p key={key} className="dshBotsHint" data-view-unsupported={action.id}>
            {tr('needsYou.viewReplyInChat')}
          </p>
        )
      }
      const picked = Array.isArray(optionSelected[action.id]) ? optionSelected[action.id] : []
      return (
        <div key={key} className="dshBotsViewActionGroup" data-view-action={action.id} data-view-action-type="options">
          <div
            className="dshBotsQuestionOptions"
            role={action.multi === true ? 'group' : 'radiogroup'}
            aria-label={typeof action.label === 'string' && action.label !== '' ? action.label : tr('needsYou.title')}
          >
            {options.map(option => {
              const active = picked.includes(option)
              return (
                <button
                  key={option}
                  type="button"
                  className={`dshBotsQuestionOption dshBotsQuestionOptionBtn${active ? ' dshBotsQuestionOptionSelected' : ''}`}
                  data-view-option={option}
                  data-selected={active ? 'true' : 'false'}
                  aria-pressed={active}
                  disabled={busy}
                  onClick={() => toggleOption(action, option)}
                >
                  {option}
                </button>
              )
            })}
          </div>
          <div className="dshBotsCardActions">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
              data-view-action-submit={action.id}
              disabled={busy || picked.length === 0}
              onClick={() => { void handleAction(action, { selected: picked }) }}
            >
              {typeof action.label === 'string' && action.label !== '' ? action.label : tr('needsYou.viewSubmit')}
            </button>
          </div>
        </div>
      )
    }
    return (
      <div key={key} className="dshBotsCardActions" data-view-action={action.id} data-view-action-type="submit">
        <button
          type="button"
          className={`dshBotsBtn dshBotsBtnSmall${action.primary ? ' dshBotsBtnPrimary' : ''}`}
          disabled={busy}
          onClick={() => { void handleAction(action, {}) }}
        >
          {typeof action.label === 'string' && action.label !== '' ? action.label : tr('needsYou.viewSubmit')}
        </button>
      </div>
    )
  }

  return (
    <div className="dshBotsViewCard" data-view-id={item.id}>
      <div className="dshBotsRow">
        <span className="dshBotsCardTitle">{item.title || tr('needsYou.title')}</span>
        <span className="dshBotsSpacer" />
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          disabled={busy}
          onClick={() => onDismiss?.({ kind: 'view', sessionId: item.sessionId })}
        >
          {tr('needsYou.viewDismiss')}
        </button>
      </div>
      {typeof item.body === 'string' && item.body !== '' ? (
        <p className="dshBotsCardDesc dshBotsViewBody">{item.body}</p>
      ) : null}
      {actions.length > 0 ? (
        <div className="dshBotsViewActions">
          {actions.map((action, index) => renderAction(action, index))}
        </div>
      ) : null}
      {error !== '' ? <p className="dshBotsError" role="alert">{error}</p> : null}
    </div>
  )
}

export function ApprovalCard({ item, onAnswerApproval, t, locale }) {
  const tr = useTranslator(locale, t)
  const [pending, setPending] = React.useState(null)
  const [error, setError] = React.useState('')

  async function handleAnswer(choice) {
    if (pending !== null) return
    setPending(choice)
    setError('')
    try {
      await onAnswerApproval?.({ id: item.id, choice })
    } catch (failure) {
      const message = failure !== null && typeof failure === 'object' && failure.code === 'bot/refused'
        ? tr('needsYou.approvalRefusedAlways')
        : displayError(tr, failure)
      setError(message)
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="dshBotsApprovalCard" data-approval-id={item.id}>
      <div className="dshBotsRow">
        {item.tool ? <span className="dshBotsBadge">{tr('approval.toolLabel', { tool: item.tool })}</span> : null}
        {item.reason ? <span className="dshBotsCardMeta">{tr('approval.reasonLabel', { reason: item.reason })}</span> : null}
      </div>
      <div className="dshBotsCardActions">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
          disabled={pending !== null}
          onClick={() => { void handleAnswer('allow') }}
        >
          {tr('needsYou.approvalAllow')}
        </button>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          disabled={pending !== null}
          onClick={() => { void handleAnswer('always') }}
        >
          {tr('needsYou.approvalAlways')}
        </button>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
          disabled={pending !== null}
          onClick={() => { void handleAnswer('reject') }}
        >
          {tr('needsYou.approvalReject')}
        </button>
      </div>
      {error !== '' ? <p className="dshBotsError" role="alert">{error}</p> : null}
    </div>
  )
}

export function RequestCard({ item, onOpenBot, onOpenSettings, t, locale }) {
  const tr = useTranslator(locale, t)
  const isSecret = item.kind === 'secret'
  const badge = isSecret ? tr('needsYou.secretBadge') : tr('needsYou.connectorBadge')
  const opensSettings = typeof onOpenSettings === 'function'
  const goLabel = opensSettings
    ? (isSecret ? tr('needsYou.secretGoToSettings') : tr('needsYou.connectorGoToSettings'))
    : tr('needsYou.openBot')
  return (
    <div className="dshBotsRequestCard" data-needs-you-request={item.kind}>
      <div className="dshBotsRow">
        <span className="dshBotsBadge">{badge}</span>
        <span className="dshBotsCardTitle">{item.title}</span>
      </div>
      <div className="dshBotsCardActions">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
          data-needs-you-request-action={opensSettings ? 'settings' : 'open'}
          onClick={() => {
            if (opensSettings) onOpenSettings(item.botId)
            else onOpenBot?.(item.botId)
          }}
        >
          {goLabel}
        </button>
      </div>
    </div>
  )
}

function cardForItem(item, props) {
  const { onAnswerApproval, onAnswerQuestion, onAnswerView, onDismiss, onOpenBot, onOpenSettings, t, locale } = props
  if (item.kind === 'approval') {
    return <ApprovalCard item={item} onAnswerApproval={onAnswerApproval} t={t} locale={locale} />
  }
  if (item.kind === 'question') {
    return <QuestionCard item={item} onAnswerQuestion={onAnswerQuestion} onDismiss={onDismiss} t={t} locale={locale} />
  }
  if (item.kind === 'view') {
    return <ViewCard item={item} onAnswerView={onAnswerView} onDismiss={onDismiss} t={t} locale={locale} />
  }
  return <RequestCard item={item} onOpenBot={onOpenBot} onOpenSettings={onOpenSettings} t={t} locale={locale} />
}

export function NeedsYouSheet({
  items,
  bots,
  onAnswerApproval,
  onAnswerQuestion,
  onAnswerView,
  onDismiss,
  onOpenBot,
  onOpenSettings,
  onClose,
  t,
  locale
}) {
  const tr = useTranslator(locale, t)
  const list = Array.isArray(items)
    ? items.filter(item => item !== null && typeof item === 'object' && typeof item.id === 'string' && item.id !== '')
    : []
  const botList = Array.isArray(bots) ? bots : []
  const groups = []
  const byBot = new Map()
  for (const item of list) {
    const botId = typeof item.botId === 'string' ? item.botId : ''
    let group = byBot.get(botId)
    if (group === undefined) {
      const bot = botList.find(candidate => candidate && candidate.id === botId)
      const name = bot && typeof bot.name === 'string' && bot.name.trim() !== ''
        ? bot.name.trim()
        : tr('needsYou.unknownBot')
      group = { botId, name, items: [] }
      byBot.set(botId, group)
      groups.push(group)
    }
    group.items.push(item)
  }
  const cardProps = { onAnswerApproval, onAnswerQuestion, onAnswerView, onDismiss, onOpenBot, onOpenSettings, t, locale }

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="needs-you" role="presentation">
      <div className="dshBotsModal" role="dialog" aria-modal="true" aria-labelledby="dsh-bots-needs-you-title">
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-needs-you-title" className="dshBotsModalTitle">{tr('needsYou.title')}</h3>
          <button type="button" className="dshBotsBtn dshBotsBtnSmall" onClick={() => onClose?.()}>
            {tr('needsYou.close')}
          </button>
        </div>
        <div className="dshBotsModalBody" data-needs-you-items={list.length}>
          {list.length === 0 ? <p className="dshBotsHint">{tr('needsYou.empty')}</p> : null}
          {groups.map(group => (
            <div
              key={group.botId !== '' ? group.botId : 'unknown'}
              className="dshBotsGroup"
              data-needs-you-bot={group.botId !== '' ? group.botId : 'unknown'}
            >
              <div className="dshBotsGroupTitle">{group.name}</div>
              <ul className="dshBotsList">
                {group.items.map(item => (
                  <li
                    key={`${item.kind}:${item.id}`}
                    className="dshBotsGroup dshBotsNeedsYouItem"
                    data-needs-you-item={item.kind}
                    data-needs-you-id={item.id}
                  >
                    {cardForItem(item, cardProps)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
