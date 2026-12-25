import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BOT_ACTIVE_ATTR,
  BOT_SESSION_STORAGE_KEY,
  MODE_ATTR,
  MODE_STORAGE_KEY,
  NON_BOT_SESSION_STORAGE_KEY,
  createBotModeService
} from '../packages/pengbao-desktop-bots/src/bot-mode.js'
import { createImagegenBridge } from '../packages/pengbao-desktop-bots/src/imagegen-bridge.js'
import { createBotSessionScope } from '../packages/pengbao-desktop-bots/src/bot-session-scope.js'
import { ModeSwitcher } from '../packages/pengbao-desktop-bots/src/mode-switcher.jsx'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key)
  }
}

function makeConversationFake({ sessions = [], initialMain, phase = 'ready' } = {}) {
  const byId = {}
  for (const id of sessions) byId[id] = { id, retainedBy: {} }
  let main = initialMain
  let listPhase = phase
  const listeners = new Set()
  const sync = () => {
    for (const id of Object.keys(byId)) {
      byId[id] = { ...byId[id], retainedBy: main === id ? { mainView: 1 } : {} }
    }
  }
  sync()
  const notify = () => {
    for (const listener of [...listeners]) listener()
  }
  const sessionsService = {
    refresh: vi.fn(async () => {}),
    list: {
      getSnapshot: () => ({ phase: listPhase, ids: Object.keys(byId), byId }),
      subscribe: listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      }
    }
  }
  const uiWorkspace = {
    openSession: vi.fn(id => {
      if (!byId[id]) throw new Error(`sessions.retain: unknown session ${id}`)
      main = id
      sync()
      notify()
    }),
    clearMain: vi.fn(() => {
      main = undefined
      sync()
      notify()
    })
  }
  return {
    sessions: sessionsService,
    uiWorkspace,
    getMain: () => main,
    setMain: id => {
      main = byId[id] ? id : undefined
      sync()
      notify()
    },
    setListPhase: next => {
      listPhase = next
      notify()
    }
  }
}

function addImagegenTabs(dom) {
  const doc = dom.window.document
  const html = doc.documentElement
  const tabs = doc.createElement('div')
  tabs.setAttribute('data-dsh-imagegen-session-tabs', '')
  const sessionTab = doc.createElement('button')
  sessionTab.setAttribute('data-dsh-imagegen-tab', 'session')
  const imageTab = doc.createElement('button')
  imageTab.setAttribute('data-dsh-imagegen-tab', 'image')
  const activate = open => {
    if (open) html.setAttribute('data-dsh-imagegen-active', '')
    else html.removeAttribute('data-dsh-imagegen-active')
  }
  imageTab.addEventListener('click', () => {
    activate(true)
    doc.dispatchEvent(new dom.window.CustomEvent('dsh-panel-activate', { detail: 'imagegen' }))
  })
  sessionTab.addEventListener('click', () => {
    activate(false)
  })
  tabs.append(sessionTab, imageTab)
  doc.body.append(tabs)
  return { tabs, sessionTab, imageTab, activate }
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

let dom
let previousWindow
let previousDocument
let previousAct
let services
let roots

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  services = []
  roots = []
})

afterEach(async () => {
  for (const root of roots) {
    try {
      await act(async () => {
        root.unmount()
      })
    } catch {
      // Already unmounted.
    }
  }
  roots = []
  for (const service of services) {
    try {
      service.dispose()
    } catch {
      // Already disposed.
    }
  }
  services = []
  if (previousWindow !== undefined) globalThis.window = previousWindow
  if (previousDocument !== undefined) globalThis.document = previousDocument
  if (previousAct !== undefined) globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
})

function makeService({ storage = memoryStorage(), sessions, layout, uiWorkspace, imagegen, shortcuts, slots, doc = dom.window.document } = {}) {
  const bridge = imagegen ?? createImagegenBridge({
    documentRef: doc,
    windowRef: dom.window,
    MutationObserver: dom.window.MutationObserver,
    intervalMs: 50
  })
  const layoutRef = layout ?? { selectPanel: vi.fn() }
  const workspaceRef = uiWorkspace ?? { openSession: vi.fn() }
  const service = createBotModeService({}, {
    documentRef: doc,
    windowRef: dom.window,
    MutationObserver: dom.window.MutationObserver,
    storage,
    layout: layoutRef,
    uiWorkspace: workspaceRef,
    sessions,
    imagegen: bridge,
    shortcuts,
    slots
  })
  services.push(service)
  return { service, bridge, layout: layoutRef, uiWorkspace: workspaceRef }
}

describe('bot mode service', () => {
  it('treats Cordis properties without inject as absent', () => {
    const ctx = new Proxy({}, {
      get(_target, prop) {
        if (prop === 'window' || prop === 'document') throw new Error(`cannot get property '${String(prop)}' without inject`)
        return undefined
      }
    })
    const service = createBotModeService(ctx, {
      storage: memoryStorage(),
      layout: { selectPanel: vi.fn() },
      imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window })
    })
    services.push(service)
    expect(service.getMode()).toBe('session')
  })

  it('defaults to session mode, persists toggles and restores the persisted mode', async () => {
    const storage = memoryStorage()
    const layout = { selectPanel: vi.fn() }
    const service = createBotModeService({}, {
      documentRef: dom.window.document,
      windowRef: dom.window,
      storage,
      layout,
      imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window })
    })
    services.push(service)
    const html = dom.window.document.documentElement
    expect(service.getMode()).toBe('session')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(false)
    expect(html.getAttribute(MODE_ATTR)).toBe('session')

    service.enterBot()
    expect(service.getMode()).toBe('bot')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)
    expect(html.getAttribute(MODE_ATTR)).toBe('bot')
    expect(storage.getItem(MODE_STORAGE_KEY)).toBe('bot')
    service.dispose()
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(false)

    const restoredStorage = memoryStorage({ [MODE_STORAGE_KEY]: 'bot' })
    const restored = createBotModeService({}, {
      documentRef: dom.window.document,
      windowRef: dom.window,
      storage: restoredStorage,
      layout,
      imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window })
    })
    services.push(restored)
    expect(restored.getMode()).toBe('bot')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)
    expect(html.getAttribute(MODE_ATTR)).toBe('bot')
  })

  it('switches between imagegen and bot mutually exclusively and opens bot sessions', async () => {
    addImagegenTabs(dom)
    const storage = memoryStorage()
    const layout = { selectPanel: vi.fn() }
    const uiWorkspace = { openSession: vi.fn() }
    const { service, bridge } = makeService({ storage, layout, uiWorkspace })
    const doc = dom.window.document
    const html = doc.documentElement
    const activations = []
    doc.addEventListener('dsh-panel-activate', event => activations.push(event.detail))
    await flush()
    expect(bridge.getSnapshot()).toBe(true)

    expect(service.enterImagegen()).toBe(true)
    expect(layout.selectPanel).toHaveBeenCalledWith(null)
    expect(service.getMode()).toBe('imagegen')
    expect(html.hasAttribute('data-dsh-imagegen-active')).toBe(true)
    expect(html.getAttribute(MODE_ATTR)).toBe('imagegen')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(false)
    expect(storage.getItem(MODE_STORAGE_KEY)).toBe('imagegen')

    service.enterBot({ sessionId: 'bot-session-1' })
    expect(html.hasAttribute('data-dsh-imagegen-active')).toBe(false)
    expect(layout.selectPanel).toHaveBeenLastCalledWith(null)
    expect(service.getMode()).toBe('bot')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)
    expect(html.getAttribute(MODE_ATTR)).toBe('bot')
    expect(storage.getItem(MODE_STORAGE_KEY)).toBe('bot')
    expect(uiWorkspace.openSession).toHaveBeenCalledWith('bot-session-1', 'explicit-session')
    expect(activations).toContain('pengbao-bot')

    // A second enterBot with the same current session does not reopen it.
    uiWorkspace.openSession.mockClear()
    const sessions = {
      list: {
        getSnapshot: () => ({ byId: { 'bot-session-1': { retainedBy: { mainView: 1 } } } }),
        subscribe: () => () => {}
      }
    }
    const current = createBotModeService({}, {
      documentRef: doc,
      windowRef: dom.window,
      storage,
      layout,
      uiWorkspace,
      sessions,
      imagegen: createImagegenBridge({ documentRef: doc, windowRef: dom.window })
    })
    services.push(current)
    current.enterBot({ sessionId: 'bot-session-1' })
    expect(uiWorkspace.openSession).not.toHaveBeenCalled()

    await flush()
    service.enterSession()
    expect(layout.selectPanel).toHaveBeenLastCalledWith(null)
    expect(service.getMode()).toBe('session')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(false)
    expect(html.getAttribute(MODE_ATTR)).toBe('session')
    expect(storage.getItem(MODE_STORAGE_KEY)).toBe('session')
  })

  it('hides imagegen as a no-op when the plugin tabs are absent', () => {
    const layout = { selectPanel: vi.fn() }
    const { service, bridge } = makeService({ layout })
    expect(bridge.getSnapshot()).toBe(false)
    expect(service.enterImagegen()).toBe(false)
    expect(service.getMode()).toBe('session')
    expect(layout.selectPanel).not.toHaveBeenCalled()
  })

  it('follows imagegen activation changes from outside the switcher', async () => {
    const { activate } = addImagegenTabs(dom)
    const { service } = makeService()
    const html = dom.window.document.documentElement
    activate(true)
    await flush()
    expect(service.getMode()).toBe('imagegen')
    expect(html.getAttribute(MODE_ATTR)).toBe('imagegen')
    activate(false)
    await flush()
    expect(service.getMode()).toBe('session')
    expect(html.getAttribute(MODE_ATTR)).toBe('session')

    // A sibling plugin opening imagegen may only announce it via the event.
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('dsh-panel-activate', { detail: 'imagegen' }))
    expect(service.getMode()).toBe('imagegen')
    dom.window.document.dispatchEvent(new dom.window.CustomEvent('dsh-panel-activate', { detail: 'taskboard' }))
    expect(service.getMode()).toBe('session')
  })

  it('routes detail requests through registerUi and drains pending requests', () => {
    const showDetails = vi.fn()
    const closeDetails = vi.fn()
    const { service } = makeService()
    service.enterBot({ details: 'bot-1', tab: 'settings' })
    const dispose = service.registerUi({ showDetails, closeDetails })
    expect(showDetails).toHaveBeenCalledWith('bot-1', 'settings')
    service.showDetails('bot-2', 'browser')
    expect(showDetails).toHaveBeenLastCalledWith('bot-2', 'browser')
    expect(service.closeDetails()).toBe(true)
    expect(closeDetails).toHaveBeenCalledOnce()
    dispose()
    expect(service.closeDetails()).toBe(false)
  })

  it('tracks capabilities overlay state and listeners', () => {
    const { service } = makeService()
    const listener = vi.fn()
    const off = service.subscribeCapabilities(listener)
    expect(service.getCapabilitiesOpen()).toBe(false)
    expect(service.openCapabilities()).toBe(true)
    expect(service.getCapabilitiesOpen()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)
    service.openCapabilities(true)
    expect(listener).toHaveBeenCalledTimes(1)
    service.openCapabilities(false)
    expect(service.getCapabilitiesOpen()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    off()
    service.openCapabilities(true)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('retries opening a Bot session when the client session list arrives late', async () => {
    const listeners = new Set()
    let snapshot = { ids: [], byId: {} }
    const sessions = {
      refresh: vi.fn(async () => {
        await Promise.resolve()
        snapshot = { ids: ['late-session'], byId: { 'late-session': { retainedBy: {} } } }
        for (const listener of [...listeners]) listener()
      }),
      list: {
        getSnapshot: () => snapshot,
        subscribe: listener => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        }
      }
    }
    const uiWorkspace = {
      openSession: vi.fn((id) => {
        // DSH throws while the client session list does not contain the id yet.
        if (!snapshot.byId[id]) throw new Error(`sessions.retain: unknown session ${id}`)
      })
    }
    const { service } = makeService({ sessions, uiWorkspace })
    expect(service.openBotSession('late-session')).toBe(true)
    expect(uiWorkspace.openSession).toHaveBeenCalledTimes(1)
    expect(service.getMode()).toBe('bot')
    await new Promise(resolve => setTimeout(resolve, 250))
    expect(sessions.refresh).toHaveBeenCalled()
    expect(uiWorkspace.openSession.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(uiWorkspace.openSession).toHaveBeenLastCalledWith('late-session', 'explicit-session')
    const settled = uiWorkspace.openSession.mock.calls.length
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(uiWorkspace.openSession).toHaveBeenCalledTimes(settled)
  })

  it('opens the market panel and bot sessions without selecting a fake bot panel', () => {
    const layout = { selectPanel: vi.fn() }
    const uiWorkspace = { openSession: vi.fn() }
    const { service } = makeService({ layout, uiWorkspace })
    const html = dom.window.document.documentElement
    expect(service.openMarket()).toBe(true)
    expect(layout.selectPanel).toHaveBeenLastCalledWith('bot-market')
    expect(service.getMode()).toBe('bot')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)

    expect(service.openBotSession('session-x')).toBe(true)
    expect(layout.selectPanel).toHaveBeenLastCalledWith(null)
    expect(uiWorkspace.openSession).toHaveBeenCalledWith('session-x', 'explicit-session')
    expect(service.getMode()).toBe('bot')
  })

  it('records, notifies and consumes publish requests while opening the market', () => {
    const layout = { selectPanel: vi.fn() }
    const uiWorkspace = { openSession: vi.fn() }
    const { service } = makeService({ layout, uiWorkspace })
    const html = dom.window.document.documentElement
    const listener = vi.fn()
    const off = service.subscribePublishRequest(listener)

    expect(service.getPublishRequest()).toBeNull()
    expect(service.openPublish('bot-1')).toBe(true)
    expect(layout.selectPanel).toHaveBeenLastCalledWith('bot-market')
    expect(service.getMode()).toBe('bot')
    expect(html.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)
    expect(service.getPublishRequest()).toEqual({ botId: 'bot-1', token: 1 })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenLastCalledWith({ botId: 'bot-1', token: 1 })

    // A stale token must not clear a newer request.
    expect(service.consumePublishRequest(99)).toBeNull()
    expect(service.getPublishRequest()).toEqual({ botId: 'bot-1', token: 1 })
    expect(service.consumePublishRequest(1)).toEqual({ botId: 'bot-1', token: 1 })
    expect(service.getPublishRequest()).toBeNull()
    expect(service.consumePublishRequest(1)).toBeNull()

    // Clicking publish again issues a fresh token and notifies subscribers.
    service.openPublish('bot-1')
    expect(service.getPublishRequest()).toEqual({ botId: 'bot-1', token: 2 })
    expect(listener).toHaveBeenCalledTimes(2)
    expect(listener).toHaveBeenLastCalledWith({ botId: 'bot-1', token: 2 })
    expect(service.clearPublishRequest(2)).toBe(true)
    expect(service.getPublishRequest()).toBeNull()

    // Without a bot id the market opens the target picker.
    service.openPublish()
    expect(service.getPublishRequest()).toEqual({ botId: undefined, token: 3 })
    expect(listener).toHaveBeenCalledTimes(3)
    expect(service.clearPublishRequest()).toBe(true)
    expect(service.getPublishRequest()).toBeNull()

    off()
    service.openPublish('bot-2')
    expect(listener).toHaveBeenCalledTimes(3)
    expect(service.getPublishRequest()).toEqual({ botId: 'bot-2', token: 4 })
    service.dispose()
    expect(service.getPublishRequest()).toBeNull()
  })

  it('opens DSH settings through the shortcut registry and selects a section', async () => {
    const dialog = dom.window.document.createElement('div')
    dialog.setAttribute('data-shortcut-modal', 'settings')
    const navButton = dom.window.document.createElement('button')
    navButton.textContent = '模型'
    const navClick = vi.fn()
    navButton.addEventListener('click', navClick)
    dialog.append(navButton)
    dom.window.document.body.append(dialog)

    const invoke = vi.fn()
    const shortcuts = {
      catalog: { getSnapshot: () => [{ id: 'settings.open' }] },
      registry: { invoke }
    }
    const slots = {
      entries: name => (name === 'settings.section'
        ? [{ options: { id: 'models', label: () => '模型' } }]
        : [])
    }
    const { service } = makeService({ shortcuts, slots })
    expect(service.openSettings('models')).toBe(true)
    expect(invoke).toHaveBeenCalledWith('settings.open', { modal: null })
    await flush()
    expect(navClick).toHaveBeenCalledOnce()
  })

  it('falls back to clicking the sidebar settings trigger', async () => {
    const trigger = dom.window.document.createElement('button')
    trigger.setAttribute('aria-haspopup', 'dialog')
    const triggerClick = vi.fn()
    trigger.addEventListener('click', triggerClick)
    const area = dom.window.document.createElement('div')
    area.setAttribute('data-dsh-sidebar-settings', '')
    area.append(trigger)
    dom.window.document.body.append(area)
    const { service } = makeService()
    expect(service.openSettings()).toBe(true)
    expect(triggerClick).toHaveBeenCalledOnce()
  })

  it('shares bot session ids with the session scope and serves read-only access', () => {
    const scope = createBotSessionScope()
    services.push(scope)
    const service = createBotModeService({}, {
      documentRef: dom.window.document,
      windowRef: dom.window,
      imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window }),
      sessionScope: scope
    })
    services.push(service)
    service.setBotSessionIds(['s-1', ' s-2 ', ''])
    expect([...service.getBotSessionIds()].sort()).toEqual(['s-1', 's-2'])
    expect(scope.has('s-1')).toBe(true)
    expect(scope.isUiPublished()).toBe(true)
  })

  it('switches the conversation between session and bot modes and restores each memory', async () => {
    const storage = memoryStorage()
    const conv = makeConversationFake({ sessions: ['A', 'B'], initialMain: 'A' })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    await flush()
    expect(service.getMode()).toBe('session')
    expect(conv.getMain()).toBe('A')

    service.enterBot()
    expect(service.getMode()).toBe('bot')
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(conv.getMain()).toBeUndefined()
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()
    expect(storage.getItem(NON_BOT_SESSION_STORAGE_KEY)).toBe('A')
    await flush()
    expect(conv.getMain()).toBeUndefined()

    service.openBotSession('B')
    await flush()
    expect(service.getMode()).toBe('bot')
    expect(conv.getMain()).toBe('B')
    expect(conv.uiWorkspace.openSession).toHaveBeenLastCalledWith('B', 'explicit-session')
    expect(storage.getItem(BOT_SESSION_STORAGE_KEY)).toBe('B')

    service.enterSession()
    await flush()
    expect(service.getMode()).toBe('session')
    expect(conv.getMain()).toBe('A')
    expect(conv.uiWorkspace.openSession).toHaveBeenLastCalledWith('A', 'explicit-session')
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)

    service.enterBot()
    await flush()
    expect(service.getMode()).toBe('bot')
    expect(conv.getMain()).toBe('B')
    expect(conv.uiWorkspace.openSession).toHaveBeenLastCalledWith('B', 'explicit-session')
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
  })

  it('clears the main view when the target mode has no remembered conversation', async () => {
    const storage = memoryStorage()
    const conv = makeConversationFake({ sessions: ['B'] })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    await flush()
    expect(conv.getMain()).toBeUndefined()

    service.enterBot()
    expect(service.getMode()).toBe('bot')
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()

    service.openBotSession('B')
    await flush()
    expect(conv.getMain()).toBe('B')

    service.enterSession()
    await flush()
    expect(service.getMode()).toBe('session')
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(conv.getMain()).toBeUndefined()

    service.enterBot()
    await flush()
    expect(service.getMode()).toBe('bot')
    expect(conv.getMain()).toBe('B')
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
  })

  it('clears instead of restoring a deleted Bot or plain session memory', async () => {
    const missingBotStorage = memoryStorage({
      [BOT_SESSION_STORAGE_KEY]: 'deleted-bot',
      [NON_BOT_SESSION_STORAGE_KEY]: 'A'
    })
    const first = makeConversationFake({ sessions: ['A'], initialMain: 'A' })
    const firstService = makeService({
      storage: missingBotStorage,
      sessions: first.sessions,
      uiWorkspace: first.uiWorkspace
    }).service
    await flush()
    firstService.enterBot()
    await flush()
    expect(firstService.getMode()).toBe('bot')
    expect(first.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(first.getMain()).toBeUndefined()
    expect(first.uiWorkspace.openSession).not.toHaveBeenCalled()

    const missingPlainStorage = memoryStorage({
      [MODE_STORAGE_KEY]: 'bot',
      [BOT_SESSION_STORAGE_KEY]: 'B',
      [NON_BOT_SESSION_STORAGE_KEY]: 'deleted-plain'
    })
    const second = makeConversationFake({ sessions: ['B'], initialMain: 'B' })
    const secondService = makeService({
      storage: missingPlainStorage,
      sessions: second.sessions,
      uiWorkspace: second.uiWorkspace
    }).service
    await flush()
    expect(secondService.getMode()).toBe('bot')
    expect(second.getMain()).toBe('B')
    secondService.enterSession()
    await flush()
    expect(secondService.getMode()).toBe('session')
    expect(second.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(second.getMain()).toBeUndefined()
  })

  it('opens an explicit Bot session immediately and updates both memories', async () => {
    const storage = memoryStorage({ [BOT_SESSION_STORAGE_KEY]: 'old-bot' })
    const conv = makeConversationFake({ sessions: ['A', 'D', 'old-bot'], initialMain: 'A' })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    await flush()
    conv.uiWorkspace.openSession.mockClear()
    conv.uiWorkspace.clearMain.mockClear()

    service.enterBot({ sessionId: 'D' })
    await flush()
    expect(service.getMode()).toBe('bot')
    expect(conv.uiWorkspace.openSession).toHaveBeenCalledWith('D', 'explicit-session')
    expect(conv.getMain()).toBe('D')
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalledWith('old-bot', 'explicit-session')
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()
    expect(storage.getItem(BOT_SESSION_STORAGE_KEY)).toBe('D')
    expect(storage.getItem(NON_BOT_SESSION_STORAGE_KEY)).toBe('A')
  })

  it('keeps the conversation across 会话 and imagegen, and restores non-Bot from Bot into imagegen', async () => {
    addImagegenTabs(dom)
    const storage = memoryStorage()
    const conv = makeConversationFake({ sessions: ['A', 'B'], initialMain: 'A' })
    const { service } = makeService({
      storage,
      sessions: conv.sessions,
      uiWorkspace: conv.uiWorkspace,
      layout: { selectPanel: vi.fn() }
    })
    await flush()
    conv.uiWorkspace.openSession.mockClear()
    expect(service.enterImagegen()).toBe(true)
    expect(service.getMode()).toBe('imagegen')
    expect(conv.getMain()).toBe('A')
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()

    service.enterSession()
    expect(service.getMode()).toBe('session')
    expect(conv.getMain()).toBe('A')
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()

    service.enterBot()
    expect(service.getMode()).toBe('bot')
    expect(conv.getMain()).toBeUndefined()
    service.openBotSession('B')
    await flush()
    expect(conv.getMain()).toBe('B')
    conv.uiWorkspace.openSession.mockClear()
    conv.uiWorkspace.clearMain.mockClear()

    expect(service.enterImagegen()).toBe(true)
    await flush()
    expect(service.getMode()).toBe('imagegen')
    expect(conv.getMain()).toBe('A')
    expect(conv.uiWorkspace.openSession).toHaveBeenCalledWith('A', 'explicit-session')
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()
  })

  it('restores the persisted Bot session once the session list becomes ready', async () => {
    const storage = memoryStorage({
      [MODE_STORAGE_KEY]: 'bot',
      [BOT_SESSION_STORAGE_KEY]: 'B',
      [NON_BOT_SESSION_STORAGE_KEY]: 'A'
    })
    const conv = makeConversationFake({ sessions: ['A', 'B'], initialMain: 'A', phase: 'pending' })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    expect(service.getMode()).toBe('bot')
    await flush()
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()

    conv.setListPhase('ready')
    await flush()
    expect(conv.getMain()).toBe('B')
    expect(conv.uiWorkspace.openSession).toHaveBeenCalledWith('B', 'explicit-session')
  })

  it('clears a main session restored by DSH when the persisted Bot memory is gone', async () => {
    const storage = memoryStorage({
      [MODE_STORAGE_KEY]: 'bot',
      [BOT_SESSION_STORAGE_KEY]: 'deleted-bot'
    })
    const conv = makeConversationFake({ sessions: ['A'], initialMain: 'A' })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    expect(service.getMode()).toBe('bot')
    await flush()
    expect(conv.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(conv.getMain()).toBeUndefined()
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()
  })

  it('replaces a Bot session restored by DSH in session mode with the plain memory or clears it', async () => {
    const storage = memoryStorage({
      [MODE_STORAGE_KEY]: 'session',
      [NON_BOT_SESSION_STORAGE_KEY]: 'A'
    })
    const conv = makeConversationFake({ sessions: ['A', 'B'], initialMain: 'B' })
    const { service } = makeService({ storage, sessions: conv.sessions, uiWorkspace: conv.uiWorkspace })
    await flush()
    // Before the Bot session ids arrive the restored session is not yet known
    // to be a Bot session, so the remembered plain session must be preserved.
    expect(conv.getMain()).toBe('B')
    expect(storage.getItem(NON_BOT_SESSION_STORAGE_KEY)).toBe('A')
    expect(conv.uiWorkspace.openSession).not.toHaveBeenCalled()

    service.setBotSessionIds(['B'])
    await flush()
    expect(service.getMode()).toBe('session')
    expect(conv.getMain()).toBe('A')
    expect(conv.uiWorkspace.openSession).toHaveBeenCalledWith('A', 'explicit-session')
    expect(conv.uiWorkspace.clearMain).not.toHaveBeenCalled()

    const noMemoryStorage = memoryStorage({ [MODE_STORAGE_KEY]: 'session' })
    const second = makeConversationFake({ sessions: ['B'], initialMain: 'B' })
    const secondService = makeService({
      storage: noMemoryStorage,
      sessions: second.sessions,
      uiWorkspace: second.uiWorkspace
    }).service
    await flush()
    expect(second.getMain()).toBe('B')
    secondService.setBotSessionIds(['B'])
    await flush()
    expect(secondService.getMode()).toBe('session')
    expect(second.uiWorkspace.clearMain).toHaveBeenCalledTimes(1)
    expect(second.getMain()).toBeUndefined()
  })
})

describe('ModeSwitcher', () => {
  it('renders the segment control, hides imagegen when unavailable and forwards children', async () => {
    const layout = { selectPanel: vi.fn() }
    const uiWorkspace = { openSession: vi.fn() }
    const { service, bridge } = makeService({ layout, uiWorkspace })
    const container = dom.window.document.getElementById('root')
    const root = createRoot(container)
    roots.push(root)
    const tr = (key, params) => resolveMessage('zh', key, params)
    const locale = { getSnapshot: () => ({ active: 'zh', revision: 1 }), subscribe: () => () => {} }
    await act(async () => {
      root.render(
        React.createElement(ModeSwitcher, { wide: true, service, bridge, translate: tr, locale },
          React.createElement('button', { 'data-dsh-sidebar-new-session': '' }, '新建会话'))
      )
    })
    const tabs = () => [...container.querySelectorAll('[data-pb-mode-tab]')].map(node => node.getAttribute('data-pb-mode-tab'))
    expect(tabs()).toEqual(['session', 'bot'])
    expect(container.querySelector('[data-slot-children="sidebar.session.action"] [data-dsh-sidebar-new-session]')).toBeTruthy()
    expect(container.querySelector('[data-pb-mode-tab="session"]').getAttribute('aria-selected')).toBe('true')

    await act(async () => {
      container.querySelector('[data-pb-mode-tab="bot"]').click()
    })
    expect(service.getMode()).toBe('bot')
    expect(dom.window.document.documentElement.hasAttribute(BOT_ACTIVE_ATTR)).toBe(true)
    expect(container.querySelector('[data-pb-mode-row]').getAttribute('data-mode')).toBe('bot')
    // Children stay mounted; Bot mode hides them through CSS.
    expect(container.querySelector('[data-slot-children="sidebar.session.action"]')).toBeTruthy()

    await act(async () => {
      container.querySelector('[data-pb-mode-tab="session"]').click()
    })
    expect(service.getMode()).toBe('session')
  })

  it('shows the imagegen tab once tabs exist and drives imagegen/bot modes', async () => {
    const { imageTab } = addImagegenTabs(dom)
    const { service, bridge } = makeService()
    await flush()
    const container = dom.window.document.getElementById('root')
    const root = createRoot(container)
    roots.push(root)
    const tr = (key, params) => resolveMessage('zh', key, params)
    await act(async () => {
      root.render(React.createElement(ModeSwitcher, { wide: false, service, bridge, translate: tr }))
    })
    expect(container.querySelector('[data-pb-mode-row]').getAttribute('data-pb-mode-wide')).toBe('false')
    expect(container.querySelector('[data-pb-mode-tab="imagegen"]')).toBeTruthy()
    await act(async () => {
      container.querySelector('[data-pb-mode-tab="imagegen"]').click()
    })
    expect(service.getMode()).toBe('imagegen')
    expect(imageTab.getAttribute('data-dsh-imagegen-tab')).toBe('image')
    expect(dom.window.document.documentElement.hasAttribute('data-dsh-imagegen-active')).toBe(true)

    await act(async () => {
      container.querySelector('[data-pb-mode-tab="bot"]').click()
    })
    expect(service.getMode()).toBe('bot')
    expect(dom.window.document.documentElement.hasAttribute('data-dsh-imagegen-active')).toBe(false)
  })
})
