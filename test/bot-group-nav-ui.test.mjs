import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBotGroupNav } from '../packages/pengbao-desktop-bots/src/bot-group-nav.js'
import { createBotRuntime } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { BotWorkspacesCollection } from '../packages/pengbao-desktop-bots/src/bot-sidebar.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function fakeLocale(active = 'zh') {
  let snapshot = { active, revision: 0 }
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    bind: () => (key, params) => resolveMessage(snapshot.active, key, params),
    setLocale(next) {
      snapshot = { active: next, revision: snapshot.revision + 1 }
      for (const listener of [...listeners]) listener()
    }
  }
}

function fakeSessions(initialList = { ids: [], byId: {} }) {
  const listeners = new Set()
  let current = initialList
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

function botFixture(overrides = {}) {
  return {
    id: 'b1',
    name: '鹏宝',
    role: '主理 Bot',
    sessionId: 'session-b1',
    ...overrides
  }
}

function snapshotFixture({
  bots = [],
  mainBotId = 'b1',
  work = { bots: {}, approvals: [] },
  state = {},
  desktop = {}
} = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId,
        mainBotIds: mainBotId === null || mainBotId === undefined ? [] : [mainBotId],
        bots,
        work,
        ...state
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
    refreshBots: vi.fn(async () => {}),
    refreshDesktop: vi.fn(async () => {}),
    ...extras
  }
  return store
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

describe('bot group nav store', () => {
  it('group_nav_store_notifies_and_closes', () => {
    const nav = createBotGroupNav()
    const listener = vi.fn()
    const unsubscribe = nav.subscribe(listener)
    expect(nav.getSnapshot()).toEqual({ roomId: null, version: 0 })

    nav.open('r1')
    expect(nav.getSnapshot().roomId).toBe('r1')
    expect(nav.getSnapshot().version).toBeGreaterThan(0)
    expect(listener).toHaveBeenCalledTimes(1)

    const afterOpenVersion = nav.getSnapshot().version
    nav.close()
    expect(nav.getSnapshot().roomId).toBeNull()
    expect(nav.getSnapshot().version).toBe(afterOpenVersion + 1)
    expect(listener).toHaveBeenCalledTimes(2)

    nav.open('r2')
    nav.open('')
    expect(nav.getSnapshot().roomId).toBeNull()
    expect(nav.getSnapshot().version).toBe(afterOpenVersion + 3)
    expect(listener).toHaveBeenCalledTimes(4)

    unsubscribe()
    nav.open('r3')
    expect(listener).toHaveBeenCalledTimes(4)
    expect(nav.getSnapshot().roomId).toBe('r3')
  })
})

describe('bot runtime group endpoints', () => {
  function fakeRuntime() {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url, body: JSON.parse(init.body) })
      return { ok: true, status: 200, json: async () => ({ ok: true, value: { ok: true } }) }
    })
    return { runtime: createBotRuntime({ fetchImpl, baseUrl: '/api/bot' }), calls }
  }

  it('runtime_group_endpoints_payloads', async () => {
    const { runtime, calls } = fakeRuntime()

    await runtime.createRoom({ members: ['b1', 'b2'], name: '项目组', mode: 'admin' })
    expect(calls.at(-1)).toEqual({
      url: '/api/bot',
      body: {
        endpoint: 'create-room',
        payload: { members: ['b1', 'b2'], name: '项目组', mode: 'admin', greet: true }
      }
    })

    await runtime.createRoom({ members: ['b1', 'b2'], greet: false })
    expect(calls.at(-1).body).toEqual({
      endpoint: 'create-room',
      payload: { members: ['b1', 'b2'] }
    })

    await runtime.updateRoom({ id: 'r1', name: '新名', add: ['b3'], remove: ['b2'] })
    expect(calls.at(-1).body).toEqual({
      endpoint: 'update-room',
      payload: { name: '新名', add: ['b3'], remove: ['b2'], id: 'r1' }
    })

    await runtime.deleteRoom('r1')
    expect(calls.at(-1).body).toEqual({ endpoint: 'delete-room', payload: { id: 'r1' } })

    await runtime.stopRoomWork('r1')
    expect(calls.at(-1).body).toEqual({ endpoint: 'stop-room-work', payload: { roomId: 'r1' } })

    await runtime.stopMemberWork({ roomId: 'r1', botId: 'b2' })
    expect(calls.at(-1).body).toEqual({
      endpoint: 'stop-member-work',
      payload: { roomId: 'r1', botId: 'b2' }
    })
  })
})

describe('bot sidebar group chats', () => {
  function roomFixtures() {
    return {
      room1: {
        id: 'r1',
        name: '项目组',
        members: ['b1', 'b2'],
        admin: 'b1',
        mode: 'admin',
        sessionId: 's-r1',
        preview: '大家早上好',
        lastAt: 2000
      },
      room2: {
        id: 'r2',
        name: '运营群',
        members: ['b1', 'b2'],
        admin: 'b2',
        mode: 'everyone',
        sessionId: 's-r2',
        preview: '周报已发送',
        lastAt: 1000
      }
    }
  }

  function sidebarProps(overrides = {}) {
    const { room1, room2 } = roomFixtures()
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const now = Date.now()
    const items = [
      {
        id: 's-r1',
        updatedAt: now,
        render: active => h('div', { 'data-row': 's-r1', 'data-active': String(active) }, '群会话')
      },
      {
        id: 's-r2',
        updatedAt: now - 500,
        render: active => h('div', { 'data-row': 's-r2', 'data-active': String(active) }, '群会话二')
      },
      {
        id: 'u-1',
        updatedAt: now - 1000,
        render: active => h('div', { 'data-row': 'u-1', 'data-active': String(active) }, '普通会话')
      }
    ]
    const store = createFakeStore(snapshotFixture({
      bots: [main],
      mainBotId: 'b1',
      work: { bots: {}, approvals: [], rooms: { r1: [{ botId: 'b2' }] } },
      state: { rooms: [room2, room1] }
    }))
    return {
      mode: 'flat',
      query: '',
      searchPending: false,
      projects: vi.fn(() => null),
      items,
      store,
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      t: zhT,
      locale: fakeLocale('zh'),
      usePanelInfo: selector => selector({ activePanelId: null }),
      ...overrides
    }
  }

  it('sidebar_renders_rooms_section_and_opens_room', async () => {
    const onOpenRoom = vi.fn()
    const props = sidebarProps({ onOpenRoom })
    await renderElement(h(BotWorkspacesCollection, props))
    await flush()

    const section = container.querySelector('[data-bot-group="rooms"]')
    expect(section).toBeTruthy()
    expect(section.textContent).toContain('群聊')
    const rows = [...section.querySelectorAll('[data-room-row]')]
    expect(rows.map(row => row.getAttribute('data-room-row'))).toEqual(['r1', 'r2'])

    const r1 = rows[0]
    expect(r1.textContent).toContain('项目组')
    expect(r1.textContent).toContain('进行中')
    expect(r1.textContent).toContain('大家早上好')
    expect(r1.textContent).toContain('主理')
    expect(r1.querySelector('[data-room-status]')?.getAttribute('data-room-status')).toBe('running')
    const r2 = rows[1]
    expect(r2.textContent).toContain('管理员')

    await click(r1)
    expect(onOpenRoom).toHaveBeenCalledTimes(1)
    expect(onOpenRoom).toHaveBeenCalledWith('r1')
    expect(props.ui.openSession).not.toHaveBeenCalled()

    const history = container.querySelector('[data-bot-history]')
    expect(history).toBeTruthy()
    expect(history.querySelector('[data-row="u-1"]')).toBeTruthy()
    expect(history.querySelector('[data-row="s-r1"]')).toBeNull()
    expect(history.querySelector('[data-row="s-r2"]')).toBeNull()
  })

  it('sidebar_without_rooms_keeps_old_layout', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({
      bots: [main],
      mainBotId: 'b1',
      state: { rooms: [] }
    }))
    const onOpenRoom = vi.fn()
    const props = sidebarProps({ store, rooms: [], onOpenRoom })
    props.items = [
      {
        id: 'session-b1',
        updatedAt: Date.now(),
        render: active => h('div', { 'data-row': 'session-b1', 'data-active': String(active) }, '鹏宝对话')
      },
      ...props.items
    ]
    await renderElement(h(BotWorkspacesCollection, props))
    await flush()

    expect(container.querySelector('[data-bot-group="rooms"]')).toBeNull()
    expect(container.querySelector('[data-bot-group="b1"]')).toBeTruthy()
    expect(container.querySelector('[data-bot-history]')).toBeTruthy()
    expect(container.querySelector('[data-row="u-1"]')).toBeTruthy()
    expect(container.querySelector('[data-row="s-r1"]')).toBeTruthy()
    expect(onOpenRoom).not.toHaveBeenCalled()
  })
})

describe('bot shell group view', () => {
  function shellProps({ bots, mainBotId, rooms, groupNav, onOpenRoom }) {
    const store = createFakeStore(snapshotFixture({
      bots,
      mainBotId,
      state: { rooms }
    }))
    return {
      store,
      api: {},
      runtime: { avatar: vi.fn(async () => null) },
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      groupNav,
      onOpenRoom
    }
  }

  const room = { id: 'r1', name: '项目组', members: ['b1', 'b2'], admin: 'b1', mode: 'admin' }

  it('shell_switches_to_group_view_when_nav_active', async () => {
    const groupNav = createBotGroupNav()
    const single = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    await renderElement(h(BotsShell, shellProps({
      bots: [single],
      mainBotId: 'missing',
      rooms: [room],
      groupNav
    })))
    await flush()

    expect(container.querySelector('[data-dsh-bots="home"]')).toBeTruthy()
    const newGroup = container.querySelector('[data-action="new-group"]')
    expect(newGroup).toBeTruthy()
    expect(newGroup.textContent).toContain('新建群聊')
    expect(newGroup.disabled).toBe(true)
    expect(container.querySelector('[data-new-group-hint]')).toBeTruthy()

    await act(async () => {
      groupNav.open('r1')
    })
    const chat = container.querySelector('[data-dsh-bots="group-chat"]')
    expect(chat).toBeTruthy()
    expect(chat.getAttribute('data-room-id')).toBe('r1')
    expect(container.querySelector('[data-dsh-bots="home"]')).toBeNull()

    await act(async () => {
      groupNav.close()
    })
    expect(container.querySelector('[data-dsh-bots="group-chat"]')).toBeNull()
    expect(container.querySelector('[data-dsh-bots="home"]')).toBeTruthy()

    await act(async () => { root.render(null) })
    const first = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const second = botFixture({ id: 'b2', name: '业务 Bot', role: '助手', sessionId: 'session-b2' })
    await renderElement(h(BotsShell, shellProps({
      bots: [first, second],
      mainBotId: 'ghost',
      rooms: [room],
      groupNav
    })))
    await flush()
    const enabled = container.querySelector('[data-action="new-group"]')
    expect(enabled).toBeTruthy()
    expect(enabled.disabled).toBe(false)
    expect(container.querySelector('[data-new-group-hint]')).toBeNull()
  })
})

describe('bot workspace ui compatibility', () => {
  it('keeps existing sidebar props working when groupNav is absent', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [main], mainBotId: 'b1' }))
    await renderElement(h(BotsShell, {
      store,
      api: {},
      runtime: { avatar: vi.fn(async () => null) },
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await flush()
    expect(container.querySelector('[data-dsh-bots="home"]')).toBeTruthy()
  })
})