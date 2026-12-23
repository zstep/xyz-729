import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CreateBotFromSessionDialog,
  HistorySection,
  LinkSessionDialog
} from '../packages/pengbao-desktop-bots/src/bot-history.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { createBotMenuActionStore } from '../packages/pengbao-desktop-bots/src/bot-sidebar.jsx'
import { buildBotSessionMap, groupSessionsByBot } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it (the component tests type into search/form inputs).
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function fakeSessions(snapshot = { ids: [], byId: {} }) {
  const listeners = new Set()
  let current = snapshot
  const sessions = {
    refresh: vi.fn(async () => {}),
    search: vi.fn(async () => ({ ok: true, value: { items: [], hasMore: false } })),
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
  return sessions
}

function snapshotFixture({ bots = [], mainBotId = 'b1', desktop = {} } = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId,
        mainBotIds: mainBotId === null || mainBotId === undefined ? [] : [mainBotId],
        bots,
        work: { bots: {}, approvals: [] }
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

function botFixture(overrides = {}) {
  return {
    id: 'b1',
    name: '鹏宝',
    role: '主理 Bot',
    sessionId: 'session-b1',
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
    await Promise.resolve()
    await Promise.resolve()
  })
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function setNativeValue(element, value) {
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(element, value)
  element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

describe('history section', () => {
  it('lists_unassigned_sessions_in_time_buckets_and_excludes_bot_sessions', async () => {
    const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
    const hour = 60 * 60 * 1000
    const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'bot-1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const sessions = fakeSessions({
      ids: ['today-1', 'yesterday-1', 'earlier-1', 'bot-1', 'blank-1'],
      byId: {
        'today-1': { id: 'today-1', title: '今天的对话', updatedAt: now - 10 * 60 * 1000 },
        'yesterday-1': { id: 'yesterday-1', title: '昨天的对话', updatedAt: now - 24 * hour },
        'earlier-1': { id: 'earlier-1', title: '更早的对话', updatedAt: now - 20 * 24 * hour },
        'bot-1': { id: 'bot-1', title: '鹏宝的对话', updatedAt: now - 5 * 60 * 1000 },
        'blank-1': { id: 'blank-1', title: '空白对话', updatedAt: now - 60 * 1000, blank: true }
      }
    })
    const onCreateFromSession = vi.fn()
    const onLinkSession = vi.fn()
    const onOpenSession = vi.fn()
    await renderElement(React.createElement(HistorySection, {
      store,
      sessions,
      runtime: {},
      api: {},
      ui: { openSession: vi.fn() },
      t: zhT,
      now,
      onCreateFromSession,
      onLinkSession,
      onOpenSession
    }))

    const rows = [...container.querySelectorAll('[data-bot-history-row]')]
    expect(rows.map(row => row.getAttribute('data-session-id'))).toEqual(['today-1', 'yesterday-1', 'earlier-1'])
    const buckets = [...container.querySelectorAll('[data-history-bucket]')]
    expect(buckets.map(node => node.getAttribute('data-history-bucket'))).toEqual(['today', 'yesterday', 'earlier'])
    expect(container.textContent).toContain('今天的对话')
    expect(container.textContent).toContain('昨天的对话')
    expect(container.textContent).toContain('更早的对话')
    expect(container.textContent).not.toContain('鹏宝的对话')
    expect(container.textContent).not.toContain('空白对话')
    expect(container.querySelector('[data-session-id="bot-1"]')).toBeNull()

    const todayRow = container.querySelector('[data-bot-history-row][data-session-id="today-1"]')
    await click(todayRow.querySelector('[data-bot-history-action="create"]'))
    expect(onCreateFromSession).toHaveBeenCalledWith('today-1', '今天的对话')
    await click(todayRow.querySelector('[data-bot-history-action="link"]'))
    expect(onLinkSession).toHaveBeenCalledWith('today-1', '今天的对话')
    await click(todayRow.querySelector('[data-bot-history-action="open"]'))
    expect(onOpenSession).toHaveBeenCalledWith('today-1')
  })

  it('open_action_falls_back_to_ui_open_session', async () => {
    const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
    const store = createFakeStore(snapshotFixture({ bots: [], mainBotId: null }))
    const sessions = fakeSessions({
      ids: ['s1'],
      byId: { s1: { id: 's1', title: '会话一', updatedAt: now - 60 * 1000 } }
    })
    const ui = { openSession: vi.fn() }
    await renderElement(React.createElement(HistorySection, {
      store,
      sessions,
      runtime: {},
      api: {},
      ui,
      t: zhT,
      now
    }))
    const row = container.querySelector('[data-bot-history-row][data-session-id="s1"]')
    await click(row.querySelector('[data-bot-history-action="open"]'))
    await flush()
    expect(sessions.refresh).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('s1', 'explicit-session')
  })

  it('search_debounces_aborts_and_groups_results', async () => {
    vi.useFakeTimers()
    try {
      const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
      const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'bot-sess' })
      const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
      const sessions = fakeSessions({
        ids: ['bot-sess', 'hist-1'],
        byId: {
          'bot-sess': { id: 'bot-sess', title: 'Bot 对话', updatedAt: now - 1000 },
          'hist-1': { id: 'hist-1', title: '历史对话', updatedAt: now - 2000 }
        }
      })
      sessions.search.mockImplementationOnce(async () => ({
        ok: true,
        value: {
          items: [
            { sessionId: 'bot-sess', snippet: 'bot 片段' },
            { sessionId: 'hist-1', snippet: '历史片段' },
            { sessionId: 'missing-1', snippet: '未知片段' }
          ],
          hasMore: false
        }
      }))
      sessions.search.mockImplementationOnce(async () => ({
        ok: false,
        error: { code: 'boom', message: 'nope' }
      }))
      await renderElement(React.createElement(HistorySection, {
        store,
        sessions,
        runtime: {},
        api: {},
        ui: { openSession: vi.fn() },
        t: zhT,
        now
      }))

      const input = container.querySelector(`input[aria-label="${zhT('history.search')}"]`)
      expect(input).toBeTruthy()
      await act(async () => {
        setNativeValue(input, 'abc')
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200)
      })
      expect(sessions.search).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(50)
      })
      expect(sessions.search).toHaveBeenCalledTimes(1)
      expect(sessions.search.mock.calls[0][0]).toBe('abc')
      const firstSignal = sessions.search.mock.calls[0][1]
      expect(firstSignal).toBeTruthy()
      expect(firstSignal.aborted).toBe(false)
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })

      const botGroup = container.querySelector('[data-search-bot-group="b1"]')
      expect(botGroup).toBeTruthy()
      expect(botGroup.textContent).toContain('鹏宝')
      const historyRow = container.querySelector('[data-bot-search-row][data-session-id="hist-1"]')
      expect(historyRow).toBeTruthy()
      expect(historyRow.textContent).toContain('历史片段')
      expect(container.textContent).toContain('bot 片段')
      const unknownRow = container.querySelector('[data-bot-search-row][data-session-id="missing-1"]')
      expect(unknownRow).toBeTruthy()
      expect(unknownRow.querySelector('.dshBotsHistoryTitle')?.textContent).toBe(zhT('history.untitled'))
      expect(unknownRow.textContent).not.toContain('missing-1')
      expect(unknownRow.textContent).toContain('未知片段')

      await act(async () => {
        setNativeValue(input, 'abcd')
      })
      expect(firstSignal.aborted).toBe(true)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250)
      })
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(sessions.search).toHaveBeenCalledTimes(2)
      expect(sessions.search.mock.calls[1][0]).toBe('abcd')
      expect(container.textContent).toContain(zhT('history.searchError'))
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('create bot from session dialog', () => {
  it('create_from_session_flow_order', async () => {
    const order = []
    const runtime = {
      createBot: vi.fn(async payload => {
        order.push('createBot')
        expect(payload).toEqual({
          name: '历史会话',
          role: '助理',
          instructions: '请帮我总结',
          workDir: '~/鹏宝 Bot/历史会话'
        })
        return { id: 'new-bot', sessionId: 'created-sess' }
      }),
      linkSession: vi.fn(async args => {
        order.push('linkSession')
        expect(args).toEqual({ botId: 'new-bot', sessionId: 'hist-1', makeCurrent: true })
        return { sessionId: 'linked-1' }
      })
    }
    const api = {
      assignSession: vi.fn(async args => {
        order.push('assignSession')
        return { sessions: {} }
      })
    }
    const store = createFakeStore(snapshotFixture({ bots: [] }), {
      refreshBots: vi.fn(async () => {
        order.push('refreshBots')
      }),
      refreshDesktop: vi.fn(async () => {
        order.push('refreshDesktop')
      })
    })
    const onClose = vi.fn()
    const onDone = vi.fn(sessionId => {
      order.push('onDone')
      void sessionId
    })
    await renderElement(React.createElement(CreateBotFromSessionDialog, {
      open: true,
      sessionId: 'hist-1',
      displayTitle: '历史会话',
      bots: [],
      store,
      runtime,
      api,
      ui: {},
      t: zhT,
      onClose,
      onDone
    }))

    const dialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    expect(dialog).toBeTruthy()
    const nameInput = dialog.querySelector('[data-bot-field="name"]')
    expect(nameInput.value).toBe('历史会话')
    await act(async () => {
      setNativeValue(dialog.querySelector('[data-bot-field="role"]'), '助理')
      setNativeValue(dialog.querySelector('[data-bot-field="instructions"]'), '请帮我总结')
    })
    await act(async () => {
      dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()

    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledTimes(1)
    expect(api.assignSession.mock.calls.map(([args]) => args)).toEqual([
      { sessionId: 'linked-1', botId: 'new-bot', source: 'history-create' },
      { sessionId: 'hist-1', botId: 'new-bot', source: 'history-create' }
    ])
    expect(store.refreshBots).toHaveBeenCalledTimes(1)
    expect(store.refreshDesktop).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith('linked-1')
    expect(onClose).not.toHaveBeenCalled()
    expect(order).toEqual([
      'createBot',
      'linkSession',
      'assignSession',
      'assignSession',
      'refreshBots',
      'refreshDesktop',
      'onDone'
    ])

    // createBot failure: no follow-up calls and the dialog stays open with an error.
    const failureOrder = []
    const failRuntime = {
      createBot: vi.fn(async () => {
        failureOrder.push('createBot')
        throw new BotRpcError('bot/refused', 'denied', 403)
      }),
      linkSession: vi.fn(async () => {
        failureOrder.push('linkSession')
        return {}
      })
    }
    const failApi = { assignSession: vi.fn(async () => {}) }
    const failStore = createFakeStore(snapshotFixture({ bots: [] }), {
      refreshBots: vi.fn(async () => {
        failureOrder.push('refreshBots')
      }),
      refreshDesktop: vi.fn(async () => {
        failureOrder.push('refreshDesktop')
      })
    })
    const failOnDone = vi.fn()
    await renderElement(React.createElement(CreateBotFromSessionDialog, {
      open: true,
      sessionId: 'hist-2',
      displayTitle: '第二个会话',
      bots: [],
      store: failStore,
      runtime: failRuntime,
      api: failApi,
      ui: {},
      t: zhT,
      onClose: vi.fn(),
      onDone: failOnDone
    }))
    const failDialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    expect(failDialog).toBeTruthy()
    await act(async () => {
      failDialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(failureOrder).toEqual(['createBot'])
    expect(failRuntime.linkSession).not.toHaveBeenCalled()
    expect(failApi.assignSession).not.toHaveBeenCalled()
    expect(failStore.refreshBots).not.toHaveBeenCalled()
    expect(failStore.refreshDesktop).not.toHaveBeenCalled()
    expect(failOnDone).not.toHaveBeenCalled()
    expect(container.querySelector('[data-bot-dialog="create-from-session"]')).toBeTruthy()
    expect(failDialog.textContent).toContain(zhT('error.refused'))
  })

  it('create_from_session_retries_link_without_duplicating_create', async () => {
    const order = []
    let linkAttempts = 0
    const runtime = {
      createBot: vi.fn(async () => {
        order.push('createBot')
        return { id: 'new-bot', sessionId: 'created-sess' }
      }),
      linkSession: vi.fn(async args => {
        linkAttempts += 1
        order.push(`linkSession${linkAttempts}`)
        expect(args).toEqual({ botId: 'new-bot', sessionId: 'hist-1', makeCurrent: true })
        if (linkAttempts === 1) throw new BotRpcError('bot/refused', 'denied', 403)
        return { sessionId: 'linked-1' }
      })
    }
    const api = {
      assignSession: vi.fn(async args => {
        order.push(`assignSession:${args.sessionId}`)
        return { sessions: {} }
      })
    }
    const store = createFakeStore(snapshotFixture({ bots: [] }), {
      refreshBots: vi.fn(async () => {
        order.push('refreshBots')
      }),
      refreshDesktop: vi.fn(async () => {
        order.push('refreshDesktop')
      })
    })
    const onDone = vi.fn()
    await renderElement(React.createElement(CreateBotFromSessionDialog, {
      open: true,
      sessionId: 'hist-1',
      displayTitle: '历史会话',
      bots: [],
      store,
      runtime,
      api,
      ui: {},
      t: zhT,
      onClose: vi.fn(),
      onDone
    }))

    const dialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    const submit = async () => {
      await act(async () => {
        dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
        await new Promise(resolve => setTimeout(resolve, 0))
        await Promise.resolve()
        await Promise.resolve()
      })
      await flush()
    }

    await submit()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledTimes(1)
    expect(api.assignSession).not.toHaveBeenCalled()
    expect(store.refreshBots).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
    expect(dialog.textContent).toContain(zhT('error.refused'))

    await submit()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledTimes(2)
    expect(api.assignSession.mock.calls.map(([args]) => args)).toEqual([
      { sessionId: 'linked-1', botId: 'new-bot', source: 'history-create' },
      { sessionId: 'hist-1', botId: 'new-bot', source: 'history-create' }
    ])
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith('linked-1')
    expect(order).toEqual([
      'createBot',
      'linkSession1',
      'linkSession2',
      'assignSession:linked-1',
      'assignSession:hist-1',
      'refreshBots',
      'refreshDesktop'
    ])
  })

  it('create_from_session_retries_assign_without_repeating_link', async () => {
    let assignAttempts = 0
    const runtime = {
      createBot: vi.fn(async () => ({ id: 'new-bot', sessionId: 'created-sess' })),
      linkSession: vi.fn(async () => ({ sessionId: 'linked-1' }))
    }
    const api = {
      assignSession: vi.fn(async () => {
        assignAttempts += 1
        if (assignAttempts === 1) throw new BotRpcError('bot/refused', 'denied', 403)
        return { sessions: {} }
      })
    }
    const store = createFakeStore(snapshotFixture({ bots: [] }))
    const onDone = vi.fn()
    await renderElement(React.createElement(CreateBotFromSessionDialog, {
      open: true,
      sessionId: 'hist-1',
      displayTitle: '历史会话',
      bots: [],
      store,
      runtime,
      api,
      ui: {},
      t: zhT,
      onClose: vi.fn(),
      onDone
    }))
    const dialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    const submit = async () => {
      await act(async () => {
        dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
        await new Promise(resolve => setTimeout(resolve, 0))
        await Promise.resolve()
        await Promise.resolve()
      })
      await flush()
    }
    await submit()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledTimes(1)
    expect(api.assignSession).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()

    await submit()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledTimes(1)
    expect(api.assignSession).toHaveBeenCalledTimes(3)
    expect(api.assignSession.mock.calls.map(([args]) => args)).toEqual([
      { sessionId: 'linked-1', botId: 'new-bot', source: 'history-create' },
      { sessionId: 'linked-1', botId: 'new-bot', source: 'history-create' },
      { sessionId: 'hist-1', botId: 'new-bot', source: 'history-create' }
    ])
    expect(onDone).toHaveBeenCalledWith('linked-1')
  })
})

describe('link session dialog', () => {
  it('link_session_flow_order', async () => {
    const order = []
    const bots = [
      botFixture({ id: 'b2', name: '销售助手', role: '销售', sessionId: 'session-b2' }),
      botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    ]
    const runtime = {
      linkSession: vi.fn(async args => {
        order.push('linkSession')
        expect(args).toEqual({ botId: 'b2', sessionId: 'hist-1', makeCurrent: false })
        return { sessionId: 'linked-1' }
      })
    }
    const api = {
      assignSession: vi.fn(async args => {
        order.push('assignSession')
        expect(args).toEqual({ sessionId: 'hist-1', botId: 'b2', source: 'bot-link' })
        return { sessions: {} }
      })
    }
    const store = createFakeStore(snapshotFixture({ bots }), {
      refreshBots: vi.fn(async () => {
        order.push('refreshBots')
      }),
      refreshDesktop: vi.fn(async () => {
        order.push('refreshDesktop')
      })
    })
    const onDone = vi.fn(botId => {
      order.push('onDone')
      void botId
    })
    await renderElement(React.createElement(LinkSessionDialog, {
      open: true,
      sessionId: 'hist-1',
      displayTitle: '历史会话',
      bots,
      store,
      runtime,
      api,
      t: zhT,
      onClose: vi.fn(),
      onDone
    }))

    const dialog = container.querySelector('[data-bot-dialog="link-session"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain('主理')
    const radios = [...dialog.querySelectorAll('input[type="radio"]')]
    expect(radios.map(radio => radio.value)).toEqual(['b1', 'b2'])
    await click(dialog.querySelector('input[type="radio"][value="b2"]'))
    await act(async () => {
      dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()

    expect(runtime.linkSession).toHaveBeenCalledTimes(1)
    expect(api.assignSession).toHaveBeenCalledTimes(1)
    expect(onDone).not.toHaveBeenCalled()
    expect(order).toEqual(['linkSession', 'assignSession', 'refreshBots', 'refreshDesktop'])
    expect(container.textContent).toContain(zhT('history.linked', { name: '销售助手' }))
    expect(container.querySelector('[data-bot-dialog-linked]')?.textContent).toBe(zhT('history.linked', { name: '销售助手' }))
    expect(container.querySelector('[data-bot-dialog-submit]')).toBeNull()
    await click(container.querySelector('[data-bot-dialog-confirm]'))
    expect(onDone).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledWith('b2')

    // No bots: submit disabled and noBots hint shown.
    const noBotsRuntime = { linkSession: vi.fn(async () => ({})) }
    const noBotsApi = { assignSession: vi.fn(async () => ({})) }
    const noBotsDone = vi.fn()
    await renderElement(React.createElement(LinkSessionDialog, {
      open: true,
      sessionId: 'hist-2',
      displayTitle: '历史会话二',
      bots: [],
      store,
      runtime: noBotsRuntime,
      api: noBotsApi,
      t: zhT,
      onClose: vi.fn(),
      onDone: noBotsDone
    }))
    const emptyDialog = container.querySelector('[data-bot-dialog="link-session"]')
    expect(emptyDialog).toBeTruthy()
    expect(emptyDialog.querySelector('[data-bot-link-no-bots]')?.textContent).toContain(zhT('history.noBots'))
    const submit = emptyDialog.querySelector('button[type="submit"]')
    expect(submit.disabled).toBe(true)
    await act(async () => {
      emptyDialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(noBotsRuntime.linkSession).not.toHaveBeenCalled()
    expect(noBotsApi.assignSession).not.toHaveBeenCalled()
    expect(noBotsDone).not.toHaveBeenCalled()
  })
})

describe('history scale', () => {
  it('history_section_scale', async () => {
    const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
    const bots = Array.from({ length: 20 }, (_, index) => ({
      id: `b${index}`,
      name: `Bot ${index}`,
      role: index === 0 ? '主理 Bot' : '助手',
      sessionId: `bot-session-${index}`
    }))
    const mappings = {}
    for (let index = 0; index < 100; index += 1) {
      mappings[`mapped-${index}`] = { botId: `b${index % 20}`, source: 'guide' }
    }
    const ids = []
    const byId = {}
    for (let index = 0; index < 5000; index += 1) {
      let id
      if (index < 20) id = `bot-session-${index}`
      else if (index < 120) id = `mapped-${index - 20}`
      else id = `free-${index}`
      ids.push(id)
      byId[id] = {
        id,
        title: `会话 ${index}`,
        updatedAt: now - index * 60 * 1000,
        ...(index >= 4990 ? { blank: true } : {})
      }
    }
    const botSessionMap = buildBotSessionMap({ bots, mappings })
    const items = ids.map(id => byId[id])
    const startedAt = performance.now()
    const grouped = groupSessionsByBot({ items, botSessionMap, bots, mainBotId: 'b0', now })
    const elapsed = performance.now() - startedAt
    const historyIds = grouped.history.flatMap(group => group.items.map(item => item.id))
    expect(elapsed).toBeLessThan(1500)
    // 5000 - 20 bot sessions - 100 mapped sessions - 10 blank = 4870
    expect(historyIds.length).toBe(4870)
    expect(new Set(historyIds).size).toBe(4870)
    expect(historyIds.some(id => id.startsWith('bot-session-') || id.startsWith('mapped-'))).toBe(false)
    expect(historyIds.some(id => byId[id].blank === true)).toBe(false)
    const botItems = grouped.botGroups.reduce((total, group) => total + group.items.length, 0)
    expect(botItems).toBe(120)
    expect(botItems + historyIds.length).toBe(4990)

    // Component render with 200 sessions stays bounded and complete.
    const smallIds = []
    const smallById = {}
    for (let index = 0; index < 200; index += 1) {
      const id = `free-${index}`
      smallIds.push(id)
      smallById[id] = { id, title: `会话 ${index}`, updatedAt: now - index * 60 * 1000 }
    }
    const store = createFakeStore(snapshotFixture({ bots, mainBotId: 'b0' }))
    const sessions = fakeSessions({ ids: smallIds, byId: smallById })
    await renderElement(React.createElement(HistorySection, {
      store,
      sessions,
      runtime: {},
      api: {},
      ui: { openSession: vi.fn() },
      t: zhT,
      now
    }))
    expect(container.querySelectorAll('[data-bot-history-row]')).toHaveLength(200)
  })
})

describe('bot shell history dialogs', () => {
  it('menu_action_opens_dialog_and_clears_when_settled', async () => {
    const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const sessions = fakeSessions({ ids: ['hist-1', 'hist-2'], byId: {} })
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    const api = { assignSession: vi.fn(async () => ({ sessions: {} })) }
    const runtime = {
      avatar: vi.fn(async () => null),
      createBot: vi.fn(async () => ({ id: 'new-bot', sessionId: 'created' })),
      linkSession: vi.fn(async () => ({ sessionId: 'linked-1' })),
      answerApproval: vi.fn(async () => ({}))
    }
    const layout = { selectPanel: vi.fn() }
    const menuActionStore = createBotMenuActionStore()
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions,
      ui,
      locale: null,
      t: zhT,
      layout,
      menuActionStore
    }))

    await act(async () => {
      menuActionStore.dispatch('create-from-session', { sessionId: 'hist-1', displayTitle: '菜单会话' })
    })
    const createDialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    expect(createDialog).toBeTruthy()
    expect(createDialog.querySelector('[data-bot-field="name"]').value).toBe('菜单会话')
    expect(menuActionStore.getSnapshot()).not.toBeNull()

    await click(findButton(createDialog, zhT('history.cancel')))
    expect(container.querySelector('[data-bot-dialog="create-from-session"]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()

    // The same action can be triggered again after the dialog settles.
    await act(async () => {
      menuActionStore.dispatch('create-from-session', { sessionId: 'hist-1', displayTitle: '菜单会话' })
    })
    const reopened = container.querySelector('[data-bot-dialog="create-from-session"]')
    expect(reopened).toBeTruthy()
    await act(async () => {
      reopened.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.linkSession).toHaveBeenCalledWith({ botId: 'new-bot', sessionId: 'hist-1', makeCurrent: true })
    expect(api.assignSession).toHaveBeenCalledWith({ sessionId: 'linked-1', botId: 'new-bot', source: 'history-create' })
    expect(sessions.refresh).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('linked-1', 'explicit-session')
    expect(container.querySelector('[data-bot-dialog="create-from-session"]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()

    await act(async () => {
      menuActionStore.dispatch('link-session', { sessionId: 'hist-2', displayTitle: '菜单会话二' })
    })
    expect(container.querySelector('[data-bot-dialog="link-session"]')).toBeTruthy()
    await click(findButton(container.querySelector('[data-bot-dialog="link-session"]'), zhT('history.cancel')))
    expect(container.querySelector('[data-bot-dialog="link-session"]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()
  })

  it('history_rows_open_the_same_dialogs_as_the_sidebar_menu', async () => {
    const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
    const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const sessions = fakeSessions({
      ids: ['hist-1'],
      byId: { 'hist-1': { id: 'hist-1', title: '历史会话', updatedAt: now - 60 * 1000 } }
    })
    const runtime = { avatar: vi.fn(async () => null), createBot: vi.fn(), linkSession: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api: { assignSession: vi.fn() },
      runtime,
      sessions,
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: null,
      t: zhT,
      layout: { selectPanel: vi.fn() },
      menuActionStore: createBotMenuActionStore(),
      now
    }))

    const row = container.querySelector('[data-bot-history-row][data-session-id="hist-1"]')
    expect(row).toBeTruthy()
    await click(row.querySelector('[data-bot-history-action="create"]'))
    const createDialog = container.querySelector('[data-bot-dialog="create-from-session"]')
    expect(createDialog).toBeTruthy()
    expect(createDialog.querySelector('[data-bot-field="name"]').value).toBe('历史会话')
    await click(findButton(createDialog, zhT('history.cancel')))
    expect(container.querySelector('[data-bot-dialog="create-from-session"]')).toBeNull()

    await click(container.querySelector('[data-bot-history-row][data-session-id="hist-1"] [data-bot-history-action="link"]'))
    const linkDialog = container.querySelector('[data-bot-dialog="link-session"]')
    expect(linkDialog).toBeTruthy()
    expect(linkDialog.textContent).toContain('鹏宝')
    await click(findButton(linkDialog, zhT('history.cancel')))
    expect(container.querySelector('[data-bot-dialog="link-session"]')).toBeNull()
  })

  it('shell_link_flow_shows_confirmation_before_navigating', async () => {
    const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const sessions = fakeSessions({ ids: [], byId: {} })
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    const api = { assignSession: vi.fn(async () => ({ sessions: {} })) }
    const runtime = {
      avatar: vi.fn(async () => null),
      linkSession: vi.fn(async () => ({ sessionId: 'linked-9' })),
      answerApproval: vi.fn(async () => ({}))
    }
    const menuActionStore = createBotMenuActionStore()
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions,
      ui,
      locale: null,
      t: zhT,
      layout: { selectPanel: vi.fn() },
      menuActionStore
    }))

    await act(async () => {
      menuActionStore.dispatch('link-session', { sessionId: 'hist-9', displayTitle: '并入会话' })
    })
    const dialog = container.querySelector('[data-bot-dialog="link-session"]')
    expect(dialog).toBeTruthy()
    await act(async () => {
      dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
      await Promise.resolve()
    })
    await flush()

    expect(runtime.linkSession).toHaveBeenCalledWith({ botId: 'b1', sessionId: 'hist-9', makeCurrent: false })
    expect(api.assignSession).toHaveBeenCalledWith({ sessionId: 'hist-9', botId: 'b1', source: 'bot-link' })
    // The dialog stays open with the confirmation so the user actually sees it.
    expect(container.querySelector('[data-bot-dialog="link-session"]')).toBeTruthy()
    expect(container.querySelector('[data-bot-dialog-linked]')?.textContent).toBe(zhT('history.linked', { name: '鹏宝' }))
    expect(ui.openSession).not.toHaveBeenCalled()
    expect(sessions.refresh).not.toHaveBeenCalled()
    expect(menuActionStore.getSnapshot()).not.toBeNull()

    await click(container.querySelector('[data-bot-dialog-confirm]'))
    await flush()
    expect(container.querySelector('[data-bot-dialog="link-session"]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()
    expect(sessions.refresh).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('session-b1', 'explicit-session')
  })

  it('invalid_menu_action_clears_without_opening_dialog', async () => {
    const bot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const store = createFakeStore(snapshotFixture({ bots: [bot], mainBotId: 'b1' }))
    const menuActionStore = createBotMenuActionStore()
    await renderElement(React.createElement(BotsShell, {
      store,
      api: { assignSession: vi.fn() },
      runtime: { avatar: vi.fn(async () => null), linkSession: vi.fn() },
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: null,
      t: zhT,
      layout: { selectPanel: vi.fn() },
      menuActionStore
    }))

    await act(async () => {
      menuActionStore.dispatch('create-from-session', { sessionId: '   ', displayTitle: '坏会话' })
    })
    expect(container.querySelector('[data-bot-dialog]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()

    await act(async () => {
      menuActionStore.dispatch('link-session', { sessionId: undefined, displayTitle: '坏会话' })
    })
    expect(container.querySelector('[data-bot-dialog]')).toBeNull()
    expect(menuActionStore.getSnapshot()).toBeNull()
  })
})