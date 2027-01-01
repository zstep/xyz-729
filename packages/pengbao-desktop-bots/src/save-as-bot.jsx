// Normal-conversation "save as Bot" entry. Only the text the user explicitly
// selected inside the conversation is offered for review, optional redaction
// and one-time handoff to the Bot create studio; no session records, files or
// credentials are read or forwarded.
import React from 'react'
import {
  MAX_CREATE_SEED_SELECTION_TEXT,
  redactSensitiveText
} from './create-seed.js'

const DEFAULT_COPY = {
  'saveAsBot.action': '保存为 Bot',
  'saveAsBot.title': '从选中内容创建 Bot',
  'saveAsBot.hint': '只使用你刚才选中的文本。可先编辑或脱敏；取消不会保存任何内容，也不会复制整段会话。',
  'saveAsBot.fieldLabel': '选中的规则草稿',
  'saveAsBot.redact': '脱敏',
  'saveAsBot.cancel': '取消',
  'saveAsBot.confirm': '用选中内容创建',
  'saveAsBot.tooLong': '选中内容超过 {max} 字，请精简后再创建。',
  'saveAsBot.empty': '选中内容为空，请重新选择。',
  'saveAsBot.openFailed': '无法打开创建工作室，请切换到 Bot 模式后点击「+」重试。',
  'saveAsBot.count': '{count} / {max} 字'
}

function textOf(translate, key, params) {
  let value
  try { value = translate?.(key, params) } catch { value = undefined }
  if (typeof value !== 'string' || value === '' || value === key) value = DEFAULT_COPY[key] ?? key
  if (params) {
    for (const [name, replacement] of Object.entries(params)) {
      value = value.replaceAll(`{${name}}`, String(replacement))
    }
  }
  return value
}

function lengthOf(value) {
  return [...String(value ?? '')].length
}

function closestElement(node) {
  if (!node) return null
  const element = node.nodeType === 1 ? node : node.parentElement
  return element && typeof element.closest === 'function' ? element : null
}

function selectionAllowed(selection, doc) {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  const anchorEl = closestElement(selection.anchorNode)
  const focusEl = closestElement(selection.focusNode)
  if (!anchorEl || !focusEl) return null
  const blocked = '[contenteditable="true"], input, textarea, select, [data-composer-card], [data-composer-input], [data-pb-save-bot-dialog], [data-pb-save-bot-action]'
  if (anchorEl.closest(blocked) || focusEl.closest(blocked)) return null
  const container = '[data-conversation-content], [data-chat-flow], [data-conversation-region]'
  const anchorHost = anchorEl.closest(container)
  const focusHost = focusEl.closest(container)
  if (!anchorHost || !focusHost) return null
  const range = selection.getRangeAt(0)
  const common = closestElement(range.commonAncestorContainer)
  if (!common || !common.closest(container)) return null
  const text = selection.toString().replace(/\u00a0/gu, ' ').trim()
  if (text === '') return null
  let rect = null
  try {
    rect = range.getBoundingClientRect()
  } catch {
    rect = null
  }
  if (!rect || (rect.width <= 0 && rect.height <= 0)) {
    try {
      const rects = range.getClientRects()
      rect = rects && rects.length > 0 ? rects[rects.length - 1] : null
    } catch {
      rect = null
    }
  }
  if (!rect) return null
  const messageEl = anchorEl.closest('[data-chat-node-key], [data-chat-flow-key], [data-chat-turn]')
  const messageId = messageEl?.getAttribute?.('data-chat-node-key')
    ?? messageEl?.getAttribute?.('data-chat-flow-key')
    ?? undefined
  const sessionId = doc.querySelector('[data-conversation-session]')?.getAttribute?.('data-conversation-session') ?? undefined
  return {
    text,
    rect,
    viewport: {
      width: doc.defaultView?.innerWidth ?? 1280,
      height: doc.defaultView?.innerHeight ?? 800
    },
    ...(typeof messageId === 'string' && messageId !== '' ? { messageId: messageId.slice(0, 200) } : {}),
    ...(typeof sessionId === 'string' && sessionId !== '' ? { sessionId: sessionId.slice(0, 256) } : {})
  }
}

export function SaveAsBotSelectionLayer({ service, translate }) {
  const subscribeMode = React.useCallback(listener => {
    try {
      const off = service?.subscribe?.(listener)
      return typeof off === 'function' ? off : () => {}
    } catch {
      return () => {}
    }
  }, [service])
  const getMode = React.useCallback(() => {
    try {
      return service?.getMode?.() ?? 'session'
    } catch {
      return 'session'
    }
  }, [service])
  const mode = React.useSyncExternalStore(subscribeMode, getMode, getMode)
  const [action, setAction] = React.useState(null)
  const [dialog, setDialog] = React.useState(null)
  const [error, setError] = React.useState('')
  const textareaRef = React.useRef(null)
  const actionRef = React.useRef(null)
  const dialogRef = React.useRef(null)

  const closeDialog = React.useCallback(() => {
    setDialog(null)
    setError('')
  }, [])

  React.useEffect(() => {
    if (mode !== 'session') {
      setAction(null)
      setDialog(null)
      setError('')
    }
  }, [mode])

  React.useEffect(() => {
    if (typeof document === 'undefined') return undefined
    let timer = null
    const refresh = () => {
      timer = null
      if (dialogRef.current !== null) return
      const selection = typeof window !== 'undefined' && typeof window.getSelection === 'function'
        ? window.getSelection()
        : null
      const captured = selectionAllowed(selection, document)
      if (!captured) {
        setAction(null)
        return
      }
      setAction(captured)
    }
    const schedule = () => {
      if (timer !== null) return
      timer = setTimeout(refresh, 0)
    }
    const hide = () => {
      if (dialogRef.current === null) setAction(null)
    }
    document.addEventListener('selectionchange', schedule)
    document.addEventListener('mouseup', schedule, true)
    document.addEventListener('keyup', schedule, true)
    document.addEventListener('scroll', hide, true)
    const view = typeof window !== 'undefined' ? window : undefined
    view?.addEventListener?.('resize', hide)
    return () => {
      if (timer !== null) clearTimeout(timer)
      document.removeEventListener('selectionchange', schedule)
      document.removeEventListener('mouseup', schedule, true)
      document.removeEventListener('keyup', schedule, true)
      document.removeEventListener('scroll', hide, true)
      view?.removeEventListener?.('resize', hide)
    }
  }, [])

  React.useEffect(() => {
    if (dialogRef.current === null) return undefined
    const onKey = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDialog()
      }
    }
    document.addEventListener('keydown', onKey)
    const textarea = textareaRef.current
    if (textarea && typeof textarea.focus === 'function') textarea.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [dialog, closeDialog])

  if (mode !== 'session') return null

  const openDialog = () => {
    if (!action) return
    const captured = action
    setAction(null)
    try {
      if (typeof window !== 'undefined') window.getSelection?.()?.removeAllRanges?.()
    } catch { /* Selection may be unavailable. */ }
    setError('')
    setDialog({ text: captured.text, messageId: captured.messageId, sessionId: captured.sessionId })
  }

  const confirm = () => {
    if (!dialog) return
    const text = dialog.text.trim()
    if (text === '') {
      setError(textOf(translate, 'saveAsBot.empty'))
      return
    }
    if (lengthOf(text) > MAX_CREATE_SEED_SELECTION_TEXT) {
      setError(textOf(translate, 'saveAsBot.tooLong', { max: MAX_CREATE_SEED_SELECTION_TEXT }))
      return
    }
    const seed = {
      selections: [{
        id: 'sel-1',
        text,
        ...(dialog.messageId ? { messageId: dialog.messageId } : {})
      }],
      ...(dialog.sessionId ? { sessionId: dialog.sessionId } : {})
    }
    let opened = false
    try {
      opened = service?.openCreateStudio?.(seed) === true
    } catch {
      opened = false
    }
    if (!opened) {
      setError(textOf(translate, 'saveAsBot.openFailed'))
      return
    }
    setDialog(null)
    setError('')
  }

  const actionStyle = action
    ? {
        position: 'fixed',
        left: Math.max(8, Math.min(action.rect.left, action.viewport.width - 128)),
        top: Math.max(8, Math.min(action.rect.bottom + 6, action.viewport.height - 42)),
        zIndex: 80
      }
    : undefined

  return (
    <React.Fragment>
      {action && !dialog ? (
        <button
          ref={actionRef}
          type="button"
          className="dshBotsSave-action"
          data-pb-save-as-bot=""
          style={actionStyle}
          onMouseDown={event => event.preventDefault()}
          onClick={openDialog}
        >
          {textOf(translate, 'saveAsBot.action')}
        </button>
      ) : null}
      {dialog ? (
        <div
          className="dshBotsSave-backdrop"
          data-pb-save-bot-backdrop=""
          onMouseDown={event => { if (event.target === event.currentTarget) closeDialog() }}
        >
          <div
            ref={dialogRef}
            className="dshBotsSave-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={textOf(translate, 'saveAsBot.title')}
            data-pb-save-bot-dialog=""
          >
            <div className="dshBotsSave-head">
              <strong>{textOf(translate, 'saveAsBot.title')}</strong>
            </div>
            <p className="dshBotsSave-hint">{textOf(translate, 'saveAsBot.hint')}</p>
            <label className="dshBotsSave-field">
              <span className="dshBotsSave-label">{textOf(translate, 'saveAsBot.fieldLabel')}</span>
              <textarea
                ref={textareaRef}
                className="dshBotsSave-text"
                data-pb-save-bot-text=""
                aria-label={textOf(translate, 'saveAsBot.fieldLabel')}
                rows={8}
                value={dialog.text}
                onChange={event => {
                  setError('')
                  setDialog(current => current === null ? current : { ...current, text: event.target.value })
                }}
              />
            </label>
            <div className="dshBotsSave-meta" aria-live="polite" data-pb-save-bot-count="">
              {textOf(translate, 'saveAsBot.count', {
                count: lengthOf(dialog.text.trim()),
                max: MAX_CREATE_SEED_SELECTION_TEXT
              })}
            </div>
            {error !== '' ? <div className="dshBotsSave-error" role="alert" data-pb-save-bot-error="">{error}</div> : null}
            <div className="dshBotsSave-actions">
              <button
                type="button"
                className="dshBotsSave-soft"
                data-pb-save-bot-redact=""
                onClick={() => {
                  setError('')
                  setDialog(current => current === null ? current : { ...current, text: redactSensitiveText(current.text) })
                }}
              >
                {textOf(translate, 'saveAsBot.redact')}
              </button>
              <span className="dshBotsSave-spacer" />
              <button
                type="button"
                className="dshBotsSave-soft"
                data-pb-save-bot-cancel=""
                onClick={closeDialog}
              >
                {textOf(translate, 'saveAsBot.cancel')}
              </button>
              <button
                type="button"
                className="dshBotsSave-primary"
                data-pb-save-bot-confirm=""
                onClick={confirm}
              >
                {textOf(translate, 'saveAsBot.confirm')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </React.Fragment>
  )
}

export default SaveAsBotSelectionLayer
