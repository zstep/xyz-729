import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BotHomePage, NotificationToggle } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { NOTICE_PREFS_KEY, readNoticePrefs } from '../packages/pengbao-desktop-bots/src/notice-model.js'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value))
    },
    removeItem: key => {
      map.delete(key)
    },
    raw: () => Object.fromEntries(map)
  }
}

function fakeLocale(active = 'zh') {
  return {
    getSnapshot: () => ({ active, revision: 0 }),
    subscribe: () => () => {},
    bind: () => (key, params) => resolveMessage(active, key, params)
  }
}

function snapshotFixture() {
  const bots = [{ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' }]
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId: 'b1',
        mainBotIds: ['b1'],
        bots,
        rooms: [],
        work: { bots: {}, approvals: [] }
      }
    },
    catalog: { status: 'ready', entries: [], categories: [], stale: false },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings: {},
      templates: []
    },
    works: { status: 'idle', items: [], calls: [], waiting: [] },
    feedStatus: 'streaming'
  }
}

function createFakeStore(snapshot = snapshotFixture()) {
  const state = { snapshot }
  return {
    getSnapshot: () => state.snapshot,
    subscribe: () => () => {},
    refreshBots: vi.fn(async () => {}),
    refreshCatalog: vi.fn(async () => {}),
    refreshDesktop: vi.fn(async () => {}),
    botSessionMap() {
      return buildBotSessionMap({ bots: state.snapshot.bots.value.bots, mappings: {} })
    }
  }
}

let dom
let root
let container
let previousWindow
let previousDocument
let previousAct

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = dom.window.document.getElementById('root')
  root = createRoot(container)
})

afterEach(async () => {
  if (root) {
    await act(async () => {
      root.unmount()
    })
    root = null
  }
  if (previousWindow !== undefined) {
    globalThis.window = previousWindow
    previousWindow = undefined
  }
  if (previousDocument !== undefined) {
    globalThis.document = previousDocument
    previousDocument = undefined
  }
  if (previousAct !== undefined) {
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
    previousAct = undefined
  }
})

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

describe('NotificationToggle', () => {
  it('defaults to on, writes enabled:false on click and restores on second click', async () => {
    const storage = memoryStorage()
    await act(async () => {
      root.render(React.createElement(NotificationToggle, { prefsStorage: storage, t: zhT }))
    })
    const button = container.querySelector('[data-action="toggle-notifications"]')
    expect(button).toBeTruthy()
    expect(button.textContent).toContain('桌面通知：开')
    expect(button.getAttribute('aria-pressed')).toBe('true')

    await click(button)
    expect(JSON.parse(storage.getItem(NOTICE_PREFS_KEY))).toMatchObject({ enabled: false })
    expect(readNoticePrefs(storage).enabled).toBe(false)
    expect(button.textContent).toContain('桌面通知：关')
    expect(button.getAttribute('aria-pressed')).toBe('false')

    await click(button)
    expect(JSON.parse(storage.getItem(NOTICE_PREFS_KEY))).toMatchObject({ enabled: true })
    expect(button.textContent).toContain('桌面通知：开')
  })

  it('reads an existing disabled pref and renders the off label', async () => {
    const storage = memoryStorage({
      [NOTICE_PREFS_KEY]: JSON.stringify({ enabled: false, includeUpdates: true })
    })
    await act(async () => {
      root.render(React.createElement(NotificationToggle, { prefsStorage: storage, t: zhT }))
    })
    const button = container.querySelector('[data-action="toggle-notifications"]')
    expect(button.textContent).toContain('桌面通知：关')
  })

  it('renders in the Bot home header button group', async () => {
    const storage = memoryStorage()
    await act(async () => {
      root.render(React.createElement(BotHomePage, {
        store: createFakeStore(),
        api: {},
        runtime: { avatar: vi.fn(async () => null), linkSession: vi.fn(async () => ({})) },
        sessions: { refresh: vi.fn(async () => {}) },
        ui: { openSession: vi.fn(), startSession: vi.fn() },
        locale: fakeLocale('zh'),
        t: zhT,
        prefsStorage: storage,
        onOpenCreate: vi.fn(),
        onOpenSettings: vi.fn(),
        onOpenPublish: vi.fn(),
        onOpenMarket: vi.fn()
      }))
    })
    const header = container.querySelector('header.dshBotsHeader')
    const button = header?.querySelector('[data-action="toggle-notifications"]')
    expect(button).toBeTruthy()
    expect(button.textContent).toContain('桌面通知：开')
  })
})

function createFakeDocument() {
  let node = null
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => ({
      tagName: String(tag).toUpperCase(),
      id: '',
      textContent: '',
      remove: vi.fn(() => {
        if (node && node.tagName === 'STYLE') node = null
      })
    })),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    }
  }
}

function createSandbox() {
  const storage = memoryStorage()
  const instances = []
  class FakeNotification {
    static permission = 'granted'

    constructor(title, options) {
      this.title = title
      this.options = options ?? {}
      this.onclick = null
      this.closed = false
      instances.push(this)
    }

    close() {
      this.closed = true
    }
  }
  let definition
  const fetch = vi.fn(async url => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: {
            revision: 1,
            mainBotId: 'b1',
            mainBotIds: ['b1'],
            bots: [{ id: 'b1', sessionId: 's-b1', parts: [] }],
            rooms: [],
            work: { bots: {}, approvals: [] }
          }
        })
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      Notification: FakeNotification
    },
    document: createFakeDocument(),
    navigator: { language: 'zh-CN' },
    localStorage: storage,
    fetch,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    URLSearchParams,
    AbortController,
    TextDecoder,
    TextEncoder
  })
  const registered = []
  const effects = []
  const ctx = {
    slots: {
      inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
      register: vi.fn(config => {
        registered.push(config)
        return () => {}
      })
    },
    locale: {
      register: vi.fn(() => () => {}),
      getSnapshot: () => ({ active: 'zh' }),
      bind: () => zhT
    },
    sessions: { refresh: vi.fn() },
    uiWorkspace: { openSession: vi.fn() },
    layout: { selectPanel: vi.fn() },
    effect: vi.fn(setup => {
      const cleanup = setup()
      effects.push(cleanup)
      return cleanup
    })
  }
  return {
    definition,
    ctx,
    registered,
    effects,
    instances,
    storage,
    cleanup() {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  }
}

describe('client apply notice wiring', () => {
  it('subscribes to store feed events and cleans up without throwing', async () => {
    const sandbox = createSandbox()
    expect(sandbox.definition).toBeDefined()
    const required = []
    const client = sandbox.definition.factory(name => {
      required.push(name)
      if (name === 'react') return { createElement: vi.fn() }
      throw new Error(`Unexpected require: ${name}`)
    })
    expect(client.inject).toEqual(['slots', 'locale', 'sessions', 'uiWorkspace', 'layout'])
    client.apply(sandbox.ctx)

    const store = client.currentBotsStore()
    expect(store).toBeTruthy()
    expect(typeof store.onFeedEvent).toBe('function')
    await store.refreshBots()

    store.handleFeedEvent('notice', { seq: 7, kind: 'approval', botId: 'b1', text: '需要你批准 bash' })
    expect(sandbox.instances).toHaveLength(1)
    expect(sandbox.instances[0].title).toBe(resolveMessage('zh', 'notify.title.approval'))
    expect(sandbox.instances[0].options).toMatchObject({
      body: '需要你批准 bash',
      tag: 'pengbao-bot-notice-7'
    })
    expect(typeof sandbox.instances[0].onclick).toBe('function')
    expect(() => sandbox.instances[0].onclick()).not.toThrow()
    expect(sandbox.instances[0].closed).toBe(true)
    // Clicking a Bot notification switches to Bot mode and opens the bot session.
    expect(client.currentBotShell().getMode()).toBe('bot')
    expect(sandbox.ctx.layout.selectPanel).toHaveBeenCalledWith(null)
    expect(sandbox.ctx.uiWorkspace.openSession).toHaveBeenCalledWith('s-b1', 'explicit-session')

    // A restarted host announces a new boot on hello; seq 7 must notify again.
    store.handleFeedEvent('hello', { boot: 'B2' })
    store.handleFeedEvent('notice', { seq: 7, kind: 'approval', botId: 'b1', text: '重启后需要你批准' })
    expect(sandbox.instances).toHaveLength(2)
    expect(sandbox.instances[1].options.tag).toBe('pengbao-bot-notice-7')

    expect(() => sandbox.cleanup()).not.toThrow()
    expect(() => {
      store.handleFeedEvent('notice', { seq: 8, kind: 'approval', botId: 'b1', text: '清理后不再弹' })
    }).not.toThrow()
    expect(sandbox.instances).toHaveLength(2)
    expect(sandbox.ctx.locale.register).toHaveBeenCalledWith(LOCALE_NS, expect.objectContaining({ zh: expect.any(Object), en: expect.any(Object) }))
  })
})