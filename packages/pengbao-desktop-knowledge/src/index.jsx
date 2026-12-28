import React from 'react'
import { createKnowledgeApi } from './api.js'
import { createKnowledgeNavigation } from './view-store.js'
import { KNOWLEDGE_LOCALE_NS, dictionaries, knowledgeMessage, localeTag } from './locales.js'
import { KnowledgePanel } from './knowledge-panel.jsx'
import { KnowledgeToolView } from './knowledge-tool-view.jsx'
import { KNOWLEDGE_CSS, KNOWLEDGE_STYLE_ID } from './styles.js'
import { KNOWLEDGE_TOOL_NAMES } from './tool-results.js'

export const inject = ['slots', 'locale', 'layout']

function KnowledgePanelIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14z" />
      <path d="M10 4h4v16h-4z" />
    </svg>
  )
}

function mountStyle() {
  if (typeof document === 'undefined') return () => {}
  const existing = document.getElementById(KNOWLEDGE_STYLE_ID)
  if (existing) return () => {}
  const style = document.createElement('style')
  style.id = KNOWLEDGE_STYLE_ID
  style.textContent = KNOWLEDGE_CSS
  document.head.appendChild(style)
  return () => {
    try { style.remove() } catch { /* Already detached. */ }
  }
}

export function apply(ctx) {
  ctx.effect(() => mountStyle(), 'knowledge: styles')
  ctx.effect(() => ctx.locale.register(KNOWLEDGE_LOCALE_NS, dictionaries), 'knowledge: locale')
  const api = createKnowledgeApi()
  const navigation = createKnowledgeNavigation({
    openPanel: () => {
      try { ctx.layout?.selectPanel?.('knowledge') } catch { /* The panel is not registered yet. */ }
    }
  })
  const locale = ctx.locale
  const bound = typeof locale?.bind === 'function' ? locale.bind(KNOWLEDGE_LOCALE_NS) : undefined
  const t = (key, params) => {
    if (typeof bound === 'function') {
      try {
        const value = bound(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall back to the bundled dictionaries.
      }
    }
    return knowledgeMessage(localeTag(locale), key, params)
  }

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: 'knowledge',
    inject: () => ({ api, navigation, t })
  }, KnowledgePanel))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: 'knowledge',
    order: 5,
    label: () => t('panel_label')
  }, KnowledgePanelIcon))

  ctx.slots.inject('tool.call.toolview', function* () {
    for (const key of KNOWLEDGE_TOOL_NAMES) {
      yield ctx.slots.register({
        name: 'tool.call.toolview',
        key,
        inject: () => ({ navigation, t })
      }, KnowledgeToolView)
    }
  })
}
