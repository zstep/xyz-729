import { createKnoxMailApi } from './api.js'
import { dictionaries, KNOX_MAIL_LOCALE_NS, knoxMailMessage, localeTag } from './locales.js'
import { KnoxMailSettingsSection } from './panel.jsx'
import { KNOX_MAIL_CSS, KNOX_MAIL_STYLE_ID } from './styles.js'

export const inject = ['slots', 'locale']

function mountStyle() {
  if (typeof document === 'undefined') return () => {}
  const existing = document.getElementById(KNOX_MAIL_STYLE_ID)
  if (existing !== null && existing !== undefined) return () => {}
  const style = document.createElement('style')
  style.id = KNOX_MAIL_STYLE_ID
  style.textContent = KNOX_MAIL_CSS
  document.head.appendChild(style)
  return () => {
    try { style.remove() } catch { /* Already detached. */ }
  }
}

export function apply(ctx) {
  ctx.effect(() => mountStyle(), 'knox-mail: styles')
  ctx.effect(() => ctx.locale.register(KNOX_MAIL_LOCALE_NS, dictionaries), 'knox-mail: locale')
  const api = createKnoxMailApi()
  const locale = ctx.locale
  const bound = typeof locale?.bind === 'function' ? locale.bind(KNOX_MAIL_LOCALE_NS) : undefined
  const t = (key, params) => {
    if (typeof bound === 'function') {
      try {
        const value = bound(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall back to the bundled dictionaries.
      }
    }
    return knoxMailMessage(localeTag(locale), key, params)
  }

  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'pengbao-knox-mail',
    order: 22,
    locale: KNOX_MAIL_LOCALE_NS,
    label: () => t('sectionTitle'),
    inject: () => ({ api, t })
  }, KnoxMailSettingsSection))
}
