import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { BotWorkspacesCollection, createBotSessionMenuItems } from '../packages/pengbao-desktop-bots/src/bot-sidebar.jsx'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function fakeSessions(snapshot = { ids: [], byId: {} }) {
  const listeners = new Set()
  let current = snapshot
  return {
    refresh: vi.fn(async () => {}),
    list: {
      getSnapshot: () => current,
      subscribe(listener) {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      setSnapshot(next) {
        current = next
        for (const listener of [...listeners]) listener()
      }
    }
  }
}

function snapshotFixture({ bots = [], mainBotId = 'b1', work = { bots: {}, approvals: [] }, desktop = {} } = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId,
        mainBotIds: mainBotId === null || mainBotId === undefined ? [] : [mainBotId],
        bots,
        work
      }
    },
    catalog: { status: 'ready', entries: [], categories: [], stale: false },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings: {},
      templates: [],
      ...desktop
    },
    feedStatus: 'streaming'
  }
}

function createFakeStore(initialSnapshot, extras = {}) {
  let snapshot = initialSnapshot
  const listeners = new Set()
  const store = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setSnapshot(next) {
      snapshot = typeof next === 'function' ? next(snapshot) : next
      for (const listener of [...listeners]) listener()
    },
    botSessionMap() {
      const bots = snapshot.bots?.value?.bots ?? []
      return buildBotSessionMap({ bots, mappings: snapshot.desktop?.sessions ?? {} })
    },
    refreshDesktop: vi.fn(async () => {}),
    ...extras
  }
  return store
}

function botFixture(overrides = {}) {
  return {
    id: 'b1',
    name: '鹏宝',
    role: '主理 Bot',
    sessionId: 'session-b1',
    ...overrides
  }
}

function collectionProps(overrides = {}) {
  return {
    mode: 'flat',
    query: '',
    searchPending: false,
    projects: vi.fn(() => null),
    items: [],
    store: createFakeStore(snapshotFixture()),
    sessions: fakeSessions(),
    ui: { openSession: vi.fn(), startSession: vi.fn() },
    t: zhT,
    usePanelInfo: selector => selector({ activePanelId: null }),
    ...overrides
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

async function renderElement(element) {
  await act(async () => {
    root.render(element)
  })
}

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

describe('bot sidebar collection', () => {
  it('groups_bot_sessions_history_and_workspaces', async () => {
    const now = Date.now()
    const todayTs = now - 60_000
    const earlierTs = now - 10 * 24 * 60 * 60 * 1000
    const bot = botFixture({ sessionId: 'session-b1', parts: [{ sessionId: 'session-b1-part' }] })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const rendered = {}
    const row = (id, updatedAt, title, extra = {}) => ({
      id,
      updatedAt,
      ...extra,
      render: active => {
        rendered[id] = active
        return h('div', { 'data-row': id, 'data-active': String(active) }, title)
      }
    })
    const items = [
      row('session-b1', todayTs + 1000, '鹏宝对话一'),
      row('session-b1-part', todayTs, '鹏宝对话二'),
      row('u-today', todayTs + 500, '今天的普通会话'),
      row('u-earlier', earlierTs, '更早的普通会话'),
      row('blank-1', todayTs + 2000, '空白会话', { blank: true })
    ]
    const projects = vi.fn(active => h('div', { 'data-ws': '1', 'data-ws-active': String(active) }, '工作区节点'))
    await renderElement(h(BotWorkspacesCollection, collectionProps({ items, projects, store })))
    await flush()

    const temp = container.querySelector('[data-bots-temp-chat]')
    expect(temp).toBeTruthy()
    expect(temp.textContent).toContain('临时对话')

    const group = container.querySelector('[data-bot-group="b1"]')
    expect(group).toBeTruthy()
    const header = group.querySelector('[data-bot-group-title="b1"]')
    expect(header).toBeTruthy()
    expect(header.textContent).toContain('鹏宝')
    const status = group.querySelector('[data-bot-status]')
    expect(status).toBeTruthy()
    expect(status.getAttribute('data-bot-status')).toBe('idle')
    expect([...group.querySelectorAll('[data-row]')].map(node => node.getAttribute('data-row')))
      .toEqual(['session-b1', 'session-b1-part'])

    expect(container.querySelector('[data-row="blank-1"]')).toBeNull()
    expect(container.textContent).not.toContain('空白会话')

    const history = container.querySelector('[data-bot-history]')
    expect(history).toBeTruthy()
    expect(history.textContent).toContain('历史对话')
    const buckets = [...history.querySelectorAll('[data-history-bucket]')]
    expect(buckets.map(node => node.getAttribute('data-history-bucket'))).toEqual(['today', 'earlier'])
    expect(history.querySelector('[data-history-bucket="today"] [data-row="u-today"]')).toBeTruthy()
    expect(history.querySelector('[data-history-bucket="earlier"] [data-row="u-earlier"]')).toBeTruthy()
    expect(history.querySelector('[data-history-bucket="today"]').textContent).toContain('今天')
    expect(history.querySelector('[data-history-bucket="earlier"]').textContent).toContain('更早')

    expect(projects).toHaveBeenCalled()
    expect(projects.mock.calls[0][0]).toBe(true)
    const workspace = container.querySelector('[data-ws]')
    expect(workspace).toBeTruthy()
    expect(workspace.getAttribute('data-ws-active')).toBe('true')
    expect(container.textContent).toContain('工作区')

    expect(Object.keys(rendered).sort()).toEqual(['session-b1', 'session-b1-part', 'u-earlier', 'u-today'])
    for (const value of Object.values(rendered)) expect(value).toBe(true)
    for (const node of container.querySelectorAll('[data-row]')) {
      expect(node.getAttribute('data-active')).toBe('true')
    }
  })

  it('search_mode_groups_results_by_bot_and_history', async () => {
    const bot = botFixture({ sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const now = Date.now()
    const sessions = fakeSessions({
      ids: ['session-b1', 'u-other'],
      byId: {
        'session-b1': { id: 'session-b1', title: '鹏宝对话', updatedAt: now },
        'u-other': { id: 'u-other', title: '历史会话', updatedAt: now - 1000 }
      }
    })
    const items = [
      {
        id: 'session-b1',
        updatedAt: now,
        render: active => h('div', { 'data-search-row': 'session-b1', 'data-active': String(active) }, '命中 Bot 内容')
      },
      {
        id: 'u-other',
        updatedAt: now - 1000,
        render: active => h('div', { 'data-search-row': 'u-other', 'data-active': String(active) }, '命中历史内容')
      }
    ]
    const projects = vi.fn(() => [])
    const props = collectionProps({ mode: 'search', query: 'abc', items, sessions, projects, store })
    await renderElement(h(BotWorkspacesCollection, props))
    await flush()

    const group = container.querySelector('[data-bot-group="b1"]')
    expect(group).toBeTruthy()
    expect(group.textContent).toContain('鹏宝')
    expect(group.querySelector('[data-search-row="session-b1"]')).toBeTruthy()
    expect(group.querySelector('[data-search-row="u-other"]')).toBeNull()

    const history = container.querySelector('[data-bot-history]')
    expect(history).toBeTruthy()
    expect(history.textContent).toContain('历史对话')
    expect(history.querySelector('[data-search-row="u-other"]')).toBeTruthy()
    expect(history.querySelector('[data-search-row="session-b1"]')).toBeNull()

    expect(projects).toHaveBeenCalled()
    expect(container.querySelector('[data-bot-workspaces]')).toBeNull()

    await renderElement(h(BotWorkspacesCollection, collectionProps({
      mode: 'search',
      query: 'abc',
      searchPending: true,
      items: [],
      sessions,
      projects,
      store
    })))
    expect(container.querySelector('[data-bots-loading]')).toBeTruthy()
    expect(container.textContent).toContain('正在加载')
  })

  it('temp_chat_and_bot_header_navigate', async () => {
    const bot = botFixture({ sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const order = []
    const sessions = fakeSessions()
    sessions.refresh.mockImplementation(async () => {
      order.push('refresh')
    })
    const ui = {
      startSession: vi.fn(),
      openSession: vi.fn(() => {
        order.push('open')
      })
    }
    const items = [
      {
        id: 'session-b1',
        updatedAt: Date.now(),
        render: active => h('div', { 'data-row': 'session-b1', 'data-active': String(active) }, '鹏宝对话')
      }
    ]
    await renderElement(h(BotWorkspacesCollection, collectionProps({ items, store, sessions, ui })))
    await flush()

    await click(container.querySelector('[data-bots-temp-chat]'))
    expect(ui.startSession).toHaveBeenCalledTimes(1)

    await click(container.querySelector('[data-bot-group-title="b1"]'))
    await flush()
    expect(sessions.refresh).toHaveBeenCalledTimes(1)
    expect(ui.openSession).toHaveBeenCalledWith('session-b1', 'explicit-session')
    expect(order).toEqual(['refresh', 'open'])
  })

  it('empty_state_requires_no_sessions_projects_and_is_not_reused_for_search', async () => {
    const store = createFakeStore(snapshotFixture({ bots: [botFixture()], mainBotId: 'b1' }))
    const emptyProjects = vi.fn(() => null)
    await renderElement(h(BotWorkspacesCollection, collectionProps({ items: [], projects: emptyProjects, store })))
    await flush()
    const empty = container.querySelector('[data-bots-empty]')
    expect(empty).toBeTruthy()
    expect(empty.textContent).toContain('还没有对话')
    expect(container.querySelector('[data-bots-search-empty]')).toBeNull()

    const filledProjects = vi.fn(active => h('div', { 'data-ws': '1', 'data-ws-active': String(active) }, '工作区节点'))
    await renderElement(h(BotWorkspacesCollection, collectionProps({ items: [], projects: filledProjects, store })))
    expect(container.querySelector('[data-bots-empty]')).toBeNull()
    expect(container.querySelector('[data-ws="1"]')).toBeTruthy()
    expect(container.textContent).not.toContain('还没有对话')

    await renderElement(h(BotWorkspacesCollection, collectionProps({
      mode: 'search',
      query: 'no-match',
      items: [],
      projects: vi.fn(() => []),
      store
    })))
    expect(container.querySelector('[data-bots-empty]')).toBeNull()
    const searchEmpty = container.querySelector('[data-bots-search-empty]')
    expect(searchEmpty).toBeTruthy()
    expect(searchEmpty.textContent).toContain('没有找到匹配的对话')
    expect(container.textContent).not.toContain('还没有对话')
  })

  it('orders_main_bot_first_and_reflects_running_and_approval_status', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const sales = botFixture({ id: 'b2', name: '销售助手', role: '销售', sessionId: 'session-b2' })
    const store = createFakeStore(snapshotFixture({
      bots: [sales, main],
      mainBotId: 'b1',
      work: {
        bots: { b1: { tool: 'bash' } },
        approvals: [{ id: 'a1', botId: 'b2', tool: 'shell', reason: 'ls' }]
      }
    }))
    const now = Date.now()
    const items = [
      { id: 'session-b2', updatedAt: now - 1000, render: active => h('div', { 'data-row': 'session-b2', 'data-active': String(active) }, '销售对话') },
      { id: 'session-b1', updatedAt: now, render: active => h('div', { 'data-row': 'session-b1', 'data-active': String(active) }, '鹏宝对话') }
    ]
    await renderElement(h(BotWorkspacesCollection, collectionProps({ items, store })))
    await flush()

    const groups = [...container.querySelectorAll('[data-bot-group]')]
    expect(groups.map(node => node.getAttribute('data-bot-group'))).toEqual(['b1', 'b2'])
    const mainStatus = groups[0].querySelector('[data-bot-status]')
    expect(mainStatus.getAttribute('data-bot-status')).toBe('running')
    expect(mainStatus.getAttribute('title')).toContain('bash')
    expect(mainStatus.className).toContain('dshBotsSidebarStatusRunning')
    const salesStatus = groups[1].querySelector('[data-bot-status]')
    expect(salesStatus.getAttribute('data-bot-status')).toBe('approval')
    expect(salesStatus.getAttribute('title')).toContain('等你审批')
    expect(salesStatus.className).toContain('dshBotsSidebarStatusApproval')
  })
})

describe('bot session menu items', () => {
  it('session_menu_items_only_for_unassigned', async () => {
    const bot = botFixture({ sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      mainBotId: 'b1',
      desktop: { status: 'idle', sessions: {}, onboarding: { guideSeen: true }, bindings: {}, templates: [] }
    }))
    const onAction = vi.fn()
    const items = createBotSessionMenuItems({ store, onAction })
    expect(items.map(({ id, order }) => ({ id, order }))).toEqual([
      { id: 'bot-create-from-session', order: 700 },
      { id: 'bot-link-session', order: 710 }
    ])
    for (const item of items) expect(typeof item.component).toBe('function')

    const setMenuOpen = vi.fn()
    const useMenuOpenState = () => [true, setMenuOpen]
    const CreateFromSessionItem = items[0].component
    const LinkSessionItem = items[1].component

    // Assigned sessions produce no menu entries and the factory refreshes a
    // not-yet-ready desktop snapshot once.
    await renderElement(h(React.Fragment, null,
      h(CreateFromSessionItem, {
        key: 'assigned-create',
        sessionId: 'session-b1',
        displayTitle: '鹏宝对话',
        useMenuOpenState,
        t: zhT,
        isUnassigned: false
      }),
      h(LinkSessionItem, {
        key: 'assigned-link',
        sessionId: 'session-b1',
        displayTitle: '鹏宝对话',
        useMenuOpenState,
        t: zhT,
        isUnassigned: false
      })
    ))
    await flush()
    expect(container.querySelectorAll('button')).toHaveLength(0)
    expect(onAction).not.toHaveBeenCalled()
    expect(store.refreshDesktop).toHaveBeenCalledTimes(1)

    store.setSnapshot(prev => ({ ...prev, desktop: { ...prev.desktop, status: 'ready' } }))
    await renderElement(h(React.Fragment, null,
      h(CreateFromSessionItem, {
        key: 'unassigned-create',
        sessionId: 'u-1',
        displayTitle: '会话一',
        useMenuOpenState,
        t: zhT,
        isUnassigned: true
      }),
      h(LinkSessionItem, {
        key: 'unassigned-link',
        sessionId: 'u-1',
        displayTitle: '会话一',
        useMenuOpenState,
        t: zhT,
        isUnassigned: true
      })
    ))
    const buttons = [...container.querySelectorAll('button')]
    expect(buttons).toHaveLength(2)
    expect(buttons[0].textContent).toContain('用这条对话创建 Bot')
    expect(buttons[1].textContent).toContain('并入某个 Bot')

    await click(buttons[0])
    expect(setMenuOpen).toHaveBeenCalledWith(false)
    expect(onAction).toHaveBeenCalledWith('create-from-session', { sessionId: 'u-1', displayTitle: '会话一' })

    setMenuOpen.mockClear()
    onAction.mockClear()
    await click(buttons[1])
    expect(setMenuOpen).toHaveBeenCalledWith(false)
    expect(onAction).toHaveBeenCalledWith('link-session', { sessionId: 'u-1', displayTitle: '会话一' })

    // Without an explicit `isUnassigned`, assignment is derived from the store mapping.
    store.setSnapshot(prev => ({
      ...prev,
      desktop: { ...prev.desktop, sessions: { 'mapped-1': { botId: 'b1', source: 'guide' } } }
    }))
    await renderElement(h(React.Fragment, null,
      h(CreateFromSessionItem, {
        key: 'mapped-create',
        sessionId: 'mapped-1',
        displayTitle: '已归属会话',
        useMenuOpenState,
        t: zhT
      }),
      h(LinkSessionItem, {
        key: 'mapped-link',
        sessionId: 'mapped-1',
        displayTitle: '已归属会话',
        useMenuOpenState,
        t: zhT
      })
    ))
    expect(container.querySelectorAll('button')).toHaveLength(0)

    await renderElement(h(CreateFromSessionItem, {
      key: 'unmapped-create',
      sessionId: 'u-unmapped',
      displayTitle: '未归属会话',
      useMenuOpenState,
      t: zhT
    }))
    const derivedButtons = [...container.querySelectorAll('button')]
    expect(derivedButtons).toHaveLength(1)
    expect(derivedButtons[0].textContent).toContain('用这条对话创建 Bot')
  })

  it('menu_items_fallback_to_host_locale_and_reject_invalid_session_ids', async () => {
    const store = createFakeStore(snapshotFixture({ bots: [botFixture()], mainBotId: 'b1' }))
    const onAction = vi.fn()
    const items = createBotSessionMenuItems({ store, onAction })
    const CreateFromSessionItem = items[0].component
    const setMenuOpen = vi.fn()
    const useMenuOpenState = () => [true, setMenuOpen]

    await renderElement(h(CreateFromSessionItem, {
      sessionId: 'u-1',
      displayTitle: '会话一',
      useMenuOpenState,
      locale: { getSnapshot: () => ({ active: 'zh' }) }
    }))
    expect(container.querySelector('button').textContent).toContain('用这条对话创建 Bot')

    await renderElement(h(CreateFromSessionItem, {
      key: 'en',
      sessionId: 'u-1',
      displayTitle: '会话一',
      useMenuOpenState,
      locale: 'en-US'
    }))
    expect(container.querySelector('button').textContent).toContain('Create Bot from this chat')

    for (const sessionId of ['', '   ', undefined]) {
      await renderElement(h(CreateFromSessionItem, {
        key: `invalid-${String(sessionId)}`,
        sessionId,
        displayTitle: '非法会话',
        useMenuOpenState,
        t: zhT
      }))
      expect(container.querySelectorAll('button')).toHaveLength(0)
    }
  })
})

function createFakeDocument() {
  let node = null
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => {
      const element = {
        tagName: String(tag).toUpperCase(),
        id: '',
        textContent: '',
        remove: vi.fn(() => {
          if (node === element) node = null
        })
      }
      return element
    }),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    }
  }
}

function loadClient() {
  let definition
  const fetch = vi.fn(async url => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: { revision: 1, mainBotId: null, mainBotIds: [], bots: [], work: { bots: {}, approvals: [] } }
        })
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document: createFakeDocument(),
    navigator: { language: 'zh-CN' },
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
  expect(definition).toBeDefined()
  const client = definition.factory(name => {
    if (name === 'react') return React
    throw new Error(`Unexpected require: ${name}`)
  })
  return { definition, client }
}

beforeAll(() => {
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bot:ui:build'], {
    cwd: projectRoot,
    stdio: 'pipe',
    timeout: 120_000
  })
})

describe('bot sidebar registration', () => {
  it('registers collection and session menu slots additively', () => {
    const { client } = loadClient()
    const registrations = []
    const injections = []
    const effects = []
    const slots = {
      inject: vi.fn((name, callback) => {
        injections.push(name)
        return typeof callback === 'function' ? callback() : () => {}
      }),
      register: vi.fn((config, component) => {
        registrations.push({ config, component })
        return () => {}
      })
    }
    const locale = {
      register: vi.fn(() => () => {}),
      bind: () => (key, params) => resolveMessage('zh', key, params),
      getSnapshot: () => ({ active: 'zh' }),
      subscribe: () => () => {}
    }
    const sessions = {
      refresh: vi.fn(),
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }
    }
    const uiWorkspace = { openSession: vi.fn(), startSession: vi.fn() }
    const layout = { selectPanel: vi.fn() }
    const ctx = {
      slots,
      locale,
      sessions,
      uiWorkspace,
      layout,
      effect: vi.fn(setup => {
        const cleanup = setup()
        effects.push(cleanup)
        return cleanup
      })
    }
    try {
      client.apply(ctx)

      // The custom sidebar collection and session menu were removed in favour
      // of the native sidebar plus the shell mode switcher.
      expect(registrations.filter(({ config }) => config.name === 'sidebar.workspaces.collection')).toEqual([])
      expect(registrations.filter(({ config }) => config.name === 'sidebar.workspaces.session.menu.item')).toEqual([])
      const switcher = registrations.find(({ config }) => config.name === 'sidebar.session.action')
      expect(switcher.config).toMatchObject({
        name: 'sidebar.session.action',
        id: 'pengbao-mode-switcher',
        order: 100,
        locale: LOCALE_NS
      })
      expect(typeof switcher.component).toBe('function')
      expect(typeof switcher.config.inject).toBe('function')
      const injected = switcher.config.inject()
      expect(typeof injected.service.getMode).toBe('function')
      expect(typeof injected.service.openMarket).toBe('function')
      expect(typeof injected.translate).toBe('function')
      expect(registrations.find(({ config }) => config.name === 'desktop.mode.content')).toBeTruthy()
      const market = registrations.find(({ config }) => config.name === 'main' && config.key === 'bot-market')
      expect(market).toBeTruthy()
      const marketInjected = market.config.inject()
      expect(typeof marketInjected.store.getSnapshot).toBe('function')
      expect(marketInjected.sessions).toBe(sessions)
      expect(marketInjected.ui).toBe(uiWorkspace)

      expect(injections).toEqual(expect.arrayContaining([
        'sidebar.session.action',
        'desktop.mode.content',
        'main'
      ]))
      expect(injections).not.toContain('sidebar.workspaces.collection')
      expect(injections).not.toContain('sidebar.workspaces.session.menu.item')

      const forbidden = [
        'sidebar',
        'sidebar.brand.mark',
        'sidebar.brand.name',
        'sidebar.settings',
        'sidebar.primaryNavigation',
        'sidebar.workspaces'
      ]
      for (const { config } of registrations) {
        expect(forbidden).not.toContain(config.name)
      }
    } finally {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  })
})