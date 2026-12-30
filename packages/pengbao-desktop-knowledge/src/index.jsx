import React from 'react'
import { createKnowledgeApi } from './api.js'
import { createKnowledgeNavigation } from './view-store.js'
import { KNOWLEDGE_LOCALE_NS, dictionaries, knowledgeMessage, localeTag } from './locales.js'
import { KnowledgePanel } from './library-panel.jsx'
import { KnowledgeToolView } from './knowledge-tool-view.jsx'
import { KNOWLEDGE_CSS, KNOWLEDGE_STYLE_ID } from './styles.js'
import { KNOWLEDGE_TOOL_NAMES } from './tool-results.js'
import { createLibraryPinStore } from './pin-store.js'
import { createComposerBridge } from './composer-bridge.js'
import { SidebarPinnedGroup } from './sidebar-pins.jsx'
import { ComposerLibraryPicker, createLibraryPickerController } from './composer-picker.jsx'

export const inject = ['slots', 'locale', 'layout', 'sessions', 'uiConversation', 'commandUi']

function KnowledgePanelIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14z" />
      <path d="M10 4h4v16h-4z" />
    </svg>
  )
}

function LibraryCommandIcon({ size = 16, className }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H10v16H5.5A1.5 1.5 0 0 1 4 18.5z" />
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14z" />
      <path d="M10 4h4v16h-4z" />
    </svg>
  )
}

function knowledgeBridgeAvailable() {
  try {
    const bridge = globalThis.window?.dshDesktop?.knowledge
    return Boolean(bridge && typeof bridge.request === 'function')
  } catch {
    return false
  }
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

function getService(ctx, name) {
  try {
    if (typeof ctx?.get === 'function') {
      const value = ctx.get(name)
      if (value !== undefined && value !== null) return value
    }
  } catch {
    // Fall through to direct access.
  }
  try {
    return ctx?.[name]
  } catch {
    return undefined
  }
}

function messageOf(error, fallback) {
  if (error instanceof Error && error.message.trim() !== '') return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message.trim() !== '') return error.message
  return fallback
}

export function apply(ctx) {
  ctx.effect(() => mountStyle(), 'knowledge: styles')
  ctx.effect(() => ctx.locale.register(KNOWLEDGE_LOCALE_NS, dictionaries), 'knowledge: locale')
  const api = createKnowledgeApi()
  const pinStore = createLibraryPinStore(api)
  const composerBridge = createComposerBridge()
  const picker = createLibraryPickerController()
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

  const openSession = sessionId => {
    try {
      const ui = getService(ctx, 'uiWorkspace')
      if (ui && typeof ui.openSession === 'function') return ui.openSession(sessionId, 'explicit-session')
    } catch {
      // Navigation is best-effort.
    }
    return undefined
  }

  const stageLocalFiles = async (sessionId, files) => {
    const conversation = getService(ctx, 'conversation')
    if (!conversation || typeof conversation.createDrafts !== 'function') throw new Error(t('picker_attach_failed'))
    const drafts = conversation.createDrafts(sessionId, files, false)
    return Array.isArray(drafts) ? drafts.map(draft => draft.id) : []
  }

  const insertReferences = async (sessionId, references) => {
    const sessions = getService(ctx, 'sessions')
    const conversation = getService(ctx, 'conversation')
    if (!sessions || typeof sessions.using !== 'function' || !conversation?.input?.for) throw new Error(t('picker_attach_failed'))
    return await sessions.using(sessionId, { source: 'knowledge-picker' }, async reference => {
      const input = conversation.input.for(reference.binding.ctx)
      if (typeof input.addReferences !== 'function') return false
      if (typeof input.canInsertReferences === 'function' && !input.canInsertReferences()) return false
      return input.addReferences(references)
    })
  }

  const inputTriggers = getService(ctx, 'inputTriggers')
  if (inputTriggers && typeof inputTriggers.registerSource === 'function') {
    ctx.effect(() => inputTriggers.registerSource({
      trigger: '@',
      name: 'library',
      order: 60,
      showGroupTitle: true,
      candidates: async () => [],
      onPick: () => undefined,
      openReference: (_session, reference) => {
        try {
          if (typeof reference?.ref === 'string' && reference.ref.startsWith('set:')) navigation.openItems(reference.ref.slice(4))
          else if (typeof reference?.ref === 'string' && reference.ref !== '') navigation.openItem(reference.ref)
          return true
        } catch {
          return false
        }
      },
      codec: {
        clipboardText: ref => typeof ref === 'string' && ref.startsWith('set:') ? `@library/set/${ref.slice(4)}` : `@library/${ref}`,
        serialize: async ref => {
          if (typeof ref === 'string' && ref.startsWith('set:')) {
            const setId = ref.slice(4)
            let title = ''
            try {
              const sets = typeof api.listLibrarySets === 'function' ? await api.listLibrarySets() : []
              const match = (Array.isArray(sets) ? sets : []).find(entry => entry.id === setId || entry.space_id === setId)
              if (match) title = match.name || match.title || ''
            } catch {
              title = ''
            }
            if (title === '') throw new Error(t('reference_unavailable'))
            return `[资料库知识集 pengbao_set:${setId}] ${title}`
          }
          let item
          try {
            item = await api.getItem(ref)
          } catch {
            item = undefined
          }
          if (!item) throw new Error(t('reference_unavailable'))
          return `[资料库引用 pengbao_item:${item.item_id || item.id}] ${item.title || item.name || item.id}`
        }
      }
    }), 'knowledge: library reference source')
  }

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: 'knowledge',
    locale: KNOWLEDGE_LOCALE_NS,
    inject: () => ({ api, navigation, t, pinStore, composerBridge, openSession })
  }, KnowledgePanel))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: 'knowledge',
    order: 5,
    label: () => t('panel_label')
  }, KnowledgePanelIcon))

  ctx.slots.inject('sidebar.pinned', () => ctx.slots.register({
    name: 'sidebar.pinned',
    locale: KNOWLEDGE_LOCALE_NS,
    inject: () => ({ pinStore, navigation, composerBridge, t })
  }, SidebarPinnedGroup))

  const sessionAvailable = session => {
    const sessionId = session?.sessionId
    if (typeof sessionId !== 'string' || sessionId === '') return false
    if (!knowledgeBridgeAvailable()) return false
    const sessions = getService(ctx, 'sessions')
    if (!sessions) return false
    try {
      if (typeof sessions.subagentAddress === 'function' && sessions.subagentAddress(sessionId) !== undefined) return false
      if (typeof sessions.binding === 'function' && sessions.binding(sessionId) === undefined) return false
      return true
    } catch {
      return false
    }
  }

  const commandUi = getService(ctx, 'commandUi')
  if (commandUi && typeof commandUi.register === 'function') {
    ctx.effect(() => commandUi.register({
      name: 'library',
      label: () => t('picker_open_short'),
      description: () => t('picker_command_description'),
      icon: LibraryCommandIcon,
      available: sessionAvailable,
      ui: { kind: 'action', run: session => { picker.open(session?.sessionId) } }
    }), 'knowledge: library command')
  }

  ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
    name: 'conversation.input.overlay',
    id: 'pengbao-library-picker',
    order: 3,
    locale: KNOWLEDGE_LOCALE_NS,
    inject: () => ({ api, t, pinStore, composerBridge, stageLocalFiles, insertReferences, picker })
  }, ComposerLibraryPicker))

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
