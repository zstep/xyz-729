import { createEcombusActionsApi } from './actions-api.js'
import { createEcombusBindingApi, createUtoperBindingApi } from './api.js'
import { createEcombusConfirmCardDefinition, EcombusConfirmCard } from './confirm-card.jsx'
import { dictionaries, ECOMMBUS_LOCALE_NS, ecombusMessage } from './locales.js'
import { EcombusConnectorPanel } from './panel.jsx'
import { ECOMMBUS_CSS, ECOMMBUS_STYLE_ID } from './styles.js'

export const inject = ['slots', 'locale', 'uiConversation', 'sessions']

function mountStyle() {
  if (typeof document === 'undefined') return () => {}
  const existing = document.getElementById(ECOMMBUS_STYLE_ID)
  if (existing) return () => {}
  const style = document.createElement('style')
  style.id = ECOMMBUS_STYLE_ID
  style.textContent = ECOMMBUS_CSS
  document.head.appendChild(style)
  return () => {
    try { style.remove() } catch { /* Already detached. */ }
  }
}

function localeTag(locale) {
  try {
    const snapshot = typeof locale?.getSnapshot === 'function' ? locale.getSnapshot() : locale
    if (typeof snapshot === 'string') return snapshot
    if (snapshot && typeof snapshot === 'object' && typeof snapshot.active === 'string') return snapshot.active
  } catch {
    // Fall back to the document language.
  }
  try {
    return typeof document !== 'undefined' ? document.documentElement.lang || '' : ''
  } catch {
    return ''
  }
}

export function apply(ctx) {
  ctx.effect(() => mountStyle(), 'ecombus: styles')
  ctx.effect(() => ctx.locale.register(ECOMMBUS_LOCALE_NS, dictionaries), 'ecombus: locale')
  const ecombusApi = createEcombusBindingApi()
  const utoperApi = createUtoperBindingApi()
  const locale = ctx.locale
  const bound = typeof locale?.bind === 'function' ? locale.bind(ECOMMBUS_LOCALE_NS) : undefined
  const baseT = (key, params) => {
    if (typeof bound === 'function') {
      try {
        const value = bound(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall back to the bundled dictionaries.
      }
    }
    return ecombusMessage(localeTag(locale), key, params)
  }
  const t = (key, params) => baseT(key, params)
  const utoperT = (key, params) => baseT(`utoper.${key}`, params)
  ctx.slots.inject('connectors.connector', () => {
    const offEcombus = ctx.slots.register({
      name: 'connectors.connector',
      key: 'ecombus',
      locale: ECOMMBUS_LOCALE_NS,
      inject: () => ({ api: ecombusApi, t, provider: 'ecombus' })
    }, EcombusConnectorPanel)
    const offUtoper = ctx.slots.register({
      name: 'connectors.connector',
      key: 'utoper',
      locale: ECOMMBUS_LOCALE_NS,
      inject: () => ({ api: utoperApi, t: utoperT, provider: 'utoper' })
    }, EcombusConnectorPanel)
    return () => {
      if (typeof offEcombus === 'function') offEcombus()
      if (typeof offUtoper === 'function') offUtoper()
    }
  })

  const actionsApi = createEcombusActionsApi()
  const sendPrompt = sessionId => async text => {
    const sessions = typeof ctx.get === 'function' ? ctx.get('sessions') : ctx.sessions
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

  ctx.uiConversation.events.register(createEcombusConfirmCardDefinition())
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'ecombus-confirm-card',
    locale: ECOMMBUS_LOCALE_NS,
    inject: sessionId => ({ api: actionsApi, sendPrompt: sendPrompt(sessionId), t })
  }, EcombusConfirmCard))
}
