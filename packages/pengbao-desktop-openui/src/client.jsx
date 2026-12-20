import React, { useEffect, useMemo, useState } from 'react'
import { Renderer } from '@openuidev/react-lang'
import { openuiChatLibrary } from '@openuidev/react-ui'

/* global __OPENUI_STYLES__, __OPENUI_THEME_CSS__ */

const LOCALE_NS = 'pengbao-desktop-openui'
const MESSAGES = {
  zh: {
    rendering: '正在渲染界面…',
    renderFailed: '界面渲染失败',
    parseFailed: '无法解析 OpenUI 内容',
    source: '查看源代码',
    title: '交互界面',
  },
  en: {
    rendering: 'Rendering interface…',
    renderFailed: 'Failed to render interface',
    parseFailed: 'Could not parse OpenUI content',
    source: 'View source',
    title: 'Interactive UI',
  },
}

function isDarkTheme(useTheme) {
  if (typeof useTheme === 'function') {
    try {
      const value = useTheme(s => (s && s.active ? s.active.colorScheme : undefined))
      if (value === 'dark') return true
      if (value === 'light') return false
    } catch (_error) {
      // Fall through to system preference.
    }
  }
  try {
    return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
  } catch (_error) {
    return false
  }
}

function useOpenUITheme(useTheme) {
  const dark = isDarkTheme(useTheme)
  useEffect(() => {
    document.documentElement.setAttribute('data-openui-theme', dark ? 'dark' : 'light')
  }, [dark])
  return dark ? 'dark' : 'light'
}

const MOJIBAKE_MARKERS = 'ÃÂâæçèéåäã'

function repairMojibake(value) {
  if (typeof value !== 'string' || !value) return value
  if (![...value].some(ch => ch.charCodeAt(0) > 127)) return value
  if (![...value].some(ch => MOJIBAKE_MARKERS.includes(ch))) return value
  try {
    const bytes = new Uint8Array([...value].map(ch => ch.charCodeAt(0)))
    if ([...bytes].some(byte => byte > 255)) return value
    const repaired = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return repaired && repaired !== value ? repaired : value
  } catch (_error) {
    return value
  }
}

function parseArgsRaw(raw) {
  if (!raw) return null
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!value || typeof value !== 'object') return null
    const code = repairMojibake(typeof value.openui_lang_code === 'string' ? value.openui_lang_code : '')
    if (!code.trim()) return null
    const rawTitle = typeof value.title === 'string' && value.title.trim() ? value.title.trim() : ''
    return { code, title: repairMojibake(rawTitle) }
  } catch (_error) {
    return null
  }
}

function openuiCall(event) {
  if (!event || event.type !== 'tool/call') return null
  const data = event.data || {}
  if (data.name !== 'render_openui') return null
  const callId = data.callId
  if (!callId) return null
  const parsed = parseArgsRaw(data.arguments)
  if (!parsed) return null
  return { id: `call:${callId}`, ...parsed }
}

const openuiDefinition = {
  kind: 'openui-card',
  target: 'chat',
  match(event) {
    const value = openuiCall(event)
    return value ? { id: value.id, role: 'start' } : null
  },
  start(_context, match) {
    return openuiCall(match.event)
  },
  update(context) {
    return context.state
  },
  buildViewNode(context) {
    if (!context.start || !context.state) return null
    const location = context.start.location
    // Completed cards belong beside the answer, after the folded process.
    const turn = location.kind === 'turn' || location.kind === 'step' ? location.turn : undefined
    const closing = turn?.data.get('turn-tail')?.closing
    const anchorSeq = closing ? closing.finalNode.seq + 0.025 : turn?.end ? turn.end.seq - 0.25 : context.start.event.seq
    return { key: context.key, id: context.id, kind: 'openui-card', target: 'chat', anchorSeq, location, visibility: 'visible', data: context.state }
  },
}

function promptFromAction(event) {
  if (!event) return ''
  if (event.type === 'open_url') return ''
  const params = event.params && typeof event.params === 'object' ? event.params : undefined
  let prompt = event.humanFriendlyMessage || (params && params.message) || ''
  const formState = event.formState && typeof event.formState === 'object' ? event.formState : undefined
  if (formState && Object.keys(formState).length > 0) {
    const formDataStr = Object.entries(formState)
      .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
      .join('\n')
    prompt = prompt
      ? `${prompt}\n\nForm data:\n${formDataStr}`
      : `Form submission${event.formName ? ` (${event.formName})` : ''}:\n${formDataStr}`
  }
  if (!prompt && event.type) {
    prompt = `User action: ${event.type}${params ? `\n${JSON.stringify(params)}` : ''}`
  }
  return prompt
}

function openExternalLink(url) {
  try {
    const parsed = new URL(String(url || ''), window.location.href)
    if (!/^(https?|mailto|tel):$/.test(parsed.protocol)) return
    window.open(parsed.href, '_blank', 'noopener,noreferrer')
  } catch (_error) {
    // Ignore malformed or disallowed links.
  }
}

class OpenUIErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    if (window.console) console.error('OpenUI render error:', error)
  }

  render() {
    if (this.state.error) return this.props.fallback(this.state.error)
    return this.props.children
  }
}

function Placeholder({ text }) {
  return <div className="dsh-openui-card dsh-openui-placeholder">{text}</div>
}

function OpenUIContent({ code, sendPrompt, t }) {
  const [errors, setErrors] = useState([])
  const [sending, setSending] = useState(false)

  const handleAction = async (event) => {
    if (!event || typeof event !== 'object') return
    if (event.type === 'open_url') {
      openExternalLink(event.params && event.params.url ? event.params.url : '')
      return
    }
    const prompt = promptFromAction(event)
    if (!prompt || sending) return
    setSending(true)
    try {
      await sendPrompt(prompt)
    } catch (error) {
      if (window.console) console.error('OpenUI action failed:', error)
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={sending ? 'dsh-openui-body dsh-openui-sending' : 'dsh-openui-body'}>
      <OpenUIErrorBoundary
        fallback={(error) => (
          <div className="dsh-openui-error" role="alert">
            <strong>{t('renderFailed')}</strong>
            <span>{error && error.message ? error.message : String(error)}</span>
            <details>
              <summary>{t('source')}</summary>
              <pre>{code}</pre>
            </details>
          </div>
        )}
      >
        <Renderer
          response={code}
          library={openuiChatLibrary}
          isStreaming={false}
          onAction={handleAction}
          onError={(nextErrors) => setErrors(Array.isArray(nextErrors) ? nextErrors : [])}
        />
      </OpenUIErrorBoundary>
      {errors.length > 0 ? (
        <div className="dsh-openui-error" role="status">
          <strong>{t('parseFailed')}</strong>
          <span>{errors.map((error) => error.message || String(error)).join('; ')}</span>
          <details>
            <summary>{t('source')}</summary>
            <pre>{code}</pre>
          </details>
        </div>
      ) : null}
    </div>
  )
}

function OpenUICard(props) {
  const { node, sendPrompt, useTheme } = props
  const t = typeof props.t === 'function' ? props.t : (key) => MESSAGES.en[key] || key
  const theme = useOpenUITheme(useTheme)
  const data = node && node.data ? node.data : null
  if (!data || !data.code) return <Placeholder text={t('parseFailed')} />
  return (
    <div className="dsh-openui-card" data-openui-theme={theme} data-tool="render_openui">
      {data.title ? (
        <div className="dsh-openui-header">
          <span className="dsh-openui-title">{data.title}</span>
        </div>
      ) : null}
      <OpenUIContent code={data.code} sendPrompt={sendPrompt} t={t} />
    </div>
  )
}

const STYLE_ID = 'dsh-openui-styles'

export const inject = ['locale', 'slots', 'sessions', 'theme', 'uiConversation']

export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(LOCALE_NS, MESSAGES), 'desktop-openui: dictionaries')

  ctx.effect(() => {
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = `
${__OPENUI_STYLES__}
${__OPENUI_THEME_CSS__}
.dsh-openui-card {
  position: relative;
  width: 100%;
  margin: 4px 0;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1, rgba(125, 125, 125, 0.22));
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
  overflow: hidden;
}
.dsh-openui-placeholder {
  color: var(--dsw-alias-label-secondary, rgba(125, 125, 125, 0.9));
  font-size: 13px;
  padding: 10px 12px;
}
.dsh-openui-header {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary, rgba(125, 125, 125, 0.9));
}
.dsh-openui-body { width: 100%; }
.dsh-openui-sending { opacity: 0.7; pointer-events: none; }
.dsh-openui-error {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(220, 38, 38, 0.3);
  background: rgba(220, 38, 38, 0.08);
  color: #dc2626;
  font-size: 13px;
  line-height: 1.5;
}
.dsh-openui-error strong { display: block; margin-bottom: 4px; }
.dsh-openui-error details { margin-top: 8px; }
.dsh-openui-error pre {
  margin: 6px 0 0;
  padding: 8px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.06);
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 12px;
  max-height: 240px;
  overflow: auto;
}
`
    if (!document.getElementById(STYLE_ID)) document.head.appendChild(style)
    return () => {
      if (style.parentNode) style.parentNode.removeChild(style)
    }
  }, 'desktop-openui: styles')

  const sendPrompt = (sessionId) => async (text) => {
    const sessions = ctx.get('sessions')
    const session = sessions && typeof sessions.binding === 'function'
      ? sessions.binding(sessionId)?.session
      : undefined
    if (!session) throw new Error('session unavailable')
    const result = await session.prompt([{ type: 'text', text }], 'queue')
    if (result && result.ok === false) {
      const message = result.error && result.error.message ? result.error.message : 'prompt rejected'
      throw new Error(message)
    }
  }

  ctx.uiConversation.events.register(openuiDefinition)
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'openui-card',
    locale: LOCALE_NS,
    inject: sessionId => ({
      sendPrompt: sendPrompt(sessionId),
    }),
  }, OpenUICard))
}