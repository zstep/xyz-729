import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  BOT_ACTIVE_ATTR,
  MODE_ATTR,
  MODE_STORAGE_KEY,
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
