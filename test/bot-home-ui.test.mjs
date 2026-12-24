import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApprovalsSheet, BotGlyph, BotHomePage } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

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
    assignSession: vi.fn(async args => {
      store.setSnapshot(prev => ({
        ...prev,
        desktop: {
          ...prev.desktop,
          sessions: { ...prev.desktop.sessions, [args.sessionId]: { botId: args.botId, source: args.source } }
        }
      }))
      return { sessions: snapshot.desktop.sessions }
    }),
    setGuideSeen: vi.fn(async seen => {
      store.setSnapshot(prev => ({
        ...prev,
        desktop: { ...prev.desktop, onboarding: { ...prev.desktop.onboarding, guideSeen: Boolean(seen) } }
      }))
      return { guideSeen: Boolean(seen) }
    }),
    refreshBots: vi.fn(async () => {}),
    refreshCatalog: vi.fn(async () => {}),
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

function snapshotFixture({
  bots = [],
  mainBotId = 'b1',
  work = { bots: {}, approvals: [] },
  state = {},
  catalog = {},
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
    catalog: { status: 'ready', entries: [], categories: [], stale: false, ...catalog },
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

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function renderPage(props) {
  await act(async () => {
    root.render(React.createElement(BotHomePage, props))
  })
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

function pageProps(overrides = {}) {
  return {
    store: null,
    api: {},
    runtime: { avatar: vi.fn(async () => null), linkSession: vi.fn(async () => ({})), answerApproval: vi.fn(async () => ({})) },
    sessions: fakeSessions(),
    ui: { openSession: vi.fn(), startSession: vi.fn() },
    locale: fakeLocale('zh'),
    t: zhT,
    onOpenCreate: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenPublish: vi.fn(),
    onOpenMarket: vi.fn(),
    ...overrides
  }
}

describe('bot home page', () => {
  it('renders_main_bot_first_with_status_badges', async () => {
    const sales = botFixture({
      id: 'b2',
      name: '销售助手',
      role: '销售',
      sessionId: 'session-b2',
      avatar: { imageRef: 'avatar-b2' },
      preview: '今天的线索',
      lastAt: Date.UTC(2026, 11, 24, 8, 0)
    })
    const pengbao = botFixture({
      id: 'b1',
      name: '鹏宝',
      role: '主理 Bot',
      sessionId: 'session-b1',
      preview: '上次聊到发布流程'
    })
    const snapshot = snapshotFixture({
      bots: [sales, pengbao],
      mainBotId: 'b1',
      work: {
        bots: { b1: { tool: 'bash' } },
        approvals: [{ id: 'a1', botId: 'b2', tool: 'shell', reason: 'ls' }]
      },
      desktop: {
        status: 'ready',
        sessions: {},
        onboarding: { guideSeen: true },
        bindings: { b2: { entryId: 'e2', packageId: 'sales-bot', version: '1.3.0' } },
        templates: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      avatar: vi.fn(async () => ({ botId: 'b2', ref: 'avatar-b2', image: 'data:image/png;base64,AAAA' }))
    }
    await renderPage(pageProps({ store, runtime }))
    await flush()

    const cards = [...container.querySelectorAll('[data-bot-card]')]
    expect(cards.map(card => card.getAttribute('data-bot-card'))).toEqual(['b1', 'b2'])
    expect(cards[0].hasAttribute('data-main-bot')).toBe(true)
    expect(cards[1].hasAttribute('data-main-bot')).toBe(false)
    expect(cards[0].textContent).toContain('主理')
    expect(cards[0].textContent).toContain('工作中 · bash')
    expect(cards[0].textContent).toContain('上次聊到发布流程')
    expect(cards[1].textContent).toContain('等你审批')
    expect(cards[1].textContent).toContain('市场版 v1.3.0')
    expect(cards[1].textContent).toContain('待你处理 1')
    expect(cards[0].querySelector('.dshBotsAvatarFallback')?.textContent).toBe('鹏')
    expect(runtime.avatar).toHaveBeenCalledWith('b2')
    expect(cards[1].querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
  })

  it('falls_back_to_initial_avatar_when_avatar_load_fails', async () => {
    const bot = botFixture({ id: 'b1', name: '鹏宝', avatar: { imageRef: 'broken' } })
    const store = createFakeStore(snapshotFixture({ bots: [bot] }))
    const runtime = { avatar: vi.fn(async () => { throw new Error('boom') }) }
    await renderPage(pageProps({ store, runtime }))
    await flush()
    const card = container.querySelector('[data-bot-card="b1"]')
    expect(card.querySelector('img')).toBeNull()
    expect(card.querySelector('.dshBotsAvatarFallback')?.textContent).toBe('鹏')
  })

  it('renders_inline_avatar_image_without_requesting_the_avatar_route', async () => {
    const bot = botFixture({
      id: 'b1',
      name: '鹏宝',
      avatar: { image: 'data:image/png;base64,BBBB' }
    })
    const store = createFakeStore(snapshotFixture({ bots: [bot] }))
    const runtime = { avatar: vi.fn(async () => null) }
    await renderPage(pageProps({ store, runtime }))
    await flush()
    const card = container.querySelector('[data-bot-card="b1"]')
    expect(card.querySelector('img')?.getAttribute('src')).toBe('data:image/png;base64,BBBB')
    expect(runtime.avatar).not.toHaveBeenCalled()
  })

  it('guide_shows_once_and_assigns_selected_to_pengbao', async () => {
    const mainBot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'bot-session' })
    const snapshot = snapshotFixture({
      bots: [mainBot],
      mainBotId: 'b1',
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: false }, bindings: {}, templates: [] }
    })
    const store = createFakeStore(snapshot)
    const runtime = { avatar: vi.fn(async () => null), linkSession: vi.fn(async () => ({ sessionId: 'linked' })) }
    const sessions = fakeSessions({
      ids: ['u1', 'u2', 'u3', 'bot-session', 'blank-1'],
      byId: {
        u1: { id: 'u1', title: '会话一', updatedAt: 300 },
        u2: { id: 'u2', title: '会话二', updatedAt: 200 },
        u3: { id: 'u3', title: '会话三', updatedAt: 100 },
        'bot-session': { id: 'bot-session', title: '鹏宝对话', updatedAt: 400 },
        'blank-1': { id: 'blank-1', title: '空白', updatedAt: 500, blank: true }
      }
    })
    await renderPage(pageProps({ store, runtime, sessions }))

    const guide = container.querySelector('[data-dsh-bots="guide"]')
    expect(guide).toBeTruthy()
    expect(guide.textContent).toContain('把最近的对话归给鹏宝')
    const inputs = [...guide.querySelectorAll('input[type="checkbox"]')]
    expect(inputs.map(input => input.closest('label')?.textContent?.trim())).toEqual(['会话一', '会话二', '会话三'])
    expect(guide.textContent).not.toContain('鹏宝对话')
    expect(guide.textContent).not.toContain('空白')

    await click(inputs[0])
    await click(container.querySelectorAll('[data-dsh-bots="guide"] input[type="checkbox"]')[2])
    const assign = findButton(container.querySelector('[data-dsh-bots="guide"]'), '归到鹏宝')
    expect(assign.disabled).toBe(false)
    await click(assign)
    await flush()

    expect(runtime.linkSession).toHaveBeenCalledTimes(2)
    expect(runtime.linkSession.mock.calls.map(([args]) => args)).toEqual([
      { botId: 'b1', sessionId: 'u1', makeCurrent: false },
      { botId: 'b1', sessionId: 'u3', makeCurrent: false }
    ])
    expect(store.assignSession).toHaveBeenCalledTimes(2)
    expect(store.assignSession).toHaveBeenCalledWith({ sessionId: 'u1', botId: 'b1', source: 'guide' })
    expect(store.assignSession).toHaveBeenCalledWith({ sessionId: 'u3', botId: 'b1', source: 'guide' })
    expect(store.setGuideSeen).toHaveBeenCalledTimes(1)
    expect(store.setGuideSeen).toHaveBeenCalledWith(true)
    expect(container.querySelector('[data-dsh-bots="guide"]')).toBeNull()

    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, desktop: { ...prev.desktop, onboarding: { guideSeen: true } } }))
    })
    expect(container.querySelector('[data-dsh-bots="guide"]')).toBeNull()
    expect(container.textContent).not.toContain('归到鹏宝')
  })

  it('guide_disables_assign_without_main_bot', async () => {
    const other = botFixture({ id: 'b2', name: '普通 Bot', role: '助手', sessionId: 'session-b2' })
    const snapshot = snapshotFixture({
      bots: [other],
      mainBotId: null,
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: false }, bindings: {}, templates: [] }
    })
    const store = createFakeStore(snapshot)
    const runtime = { avatar: vi.fn(async () => null), linkSession: vi.fn(async () => ({})) }
    const sessions = fakeSessions({
      ids: ['u1'],
      byId: { u1: { id: 'u1', title: '会话一', updatedAt: 100 } }
    })
    await renderPage(pageProps({ store, runtime, sessions }))
    const guide = container.querySelector('[data-dsh-bots="guide"]')
    const assign = findButton(guide, '归到鹏宝')
    expect(assign.disabled).toBe(true)
    await click(assign)
    expect(runtime.linkSession).not.toHaveBeenCalled()
    expect(store.setGuideSeen).not.toHaveBeenCalled()
  })

  it('guide_failure_does_not_block_remaining_and_reports', async () => {
    const mainBot = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'bot-session' })
    const snapshot = snapshotFixture({
      bots: [mainBot],
      mainBotId: 'b1',
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: false }, bindings: {}, templates: [] }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      avatar: vi.fn(async () => null),
      linkSession: vi.fn(async ({ sessionId }) => {
        if (sessionId === 'u1') throw new BotRpcError('bot/refused', 'denied', 403)
        return { sessionId }
      })
    }
    const sessions = fakeSessions({
      ids: ['u1', 'u2'],
      byId: {
        u1: { id: 'u1', title: '会话一', updatedAt: 200 },
        u2: { id: 'u2', title: '会话二', updatedAt: 100 }
      }
    })
    await renderPage(pageProps({ store, runtime, sessions }))
    const checkboxes = container.querySelectorAll('[data-dsh-bots="guide"] input[type="checkbox"]')
    await click(checkboxes[0])
    await click(container.querySelectorAll('[data-dsh-bots="guide"] input[type="checkbox"]')[1])
    await click(findButton(container.querySelector('[data-dsh-bots="guide"]'), '归到鹏宝'))
    await flush()

    expect(runtime.linkSession).toHaveBeenCalledTimes(2)
    expect(store.assignSession).toHaveBeenCalledTimes(1)
    expect(store.assignSession).toHaveBeenCalledWith({ sessionId: 'u2', botId: 'b1', source: 'guide' })
    expect(store.setGuideSeen).toHaveBeenCalledWith(true)
    expect(container.textContent).toContain('有 1 条对话未能归到鹏宝')
  })

  it('guide_waits_for_onboarding_to_load', async () => {
    const snapshot = snapshotFixture({
      bots: [botFixture()],
      mainBotId: 'b1',
      desktop: { status: 'idle', sessions: {}, onboarding: { guideSeen: false }, bindings: {}, templates: [] }
    })
    const store = createFakeStore(snapshot)
    await renderPage(pageProps({ store }))
    expect(container.querySelector('[data-dsh-bots="guide"]')).toBeNull()
    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, desktop: { ...prev.desktop, status: 'ready' } }))
    })
    expect(container.querySelector('[data-dsh-bots="guide"]')).toBeTruthy()
  })

  it('guide_dismiss_marks_guide_seen', async () => {
    const snapshot = snapshotFixture({
      bots: [botFixture()],
      mainBotId: 'b1',
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: false }, bindings: {}, templates: [] }
    })
    const store = createFakeStore(snapshot)
    await renderPage(pageProps({ store }))
    await click(findButton(container.querySelector('[data-dsh-bots="guide"]'), '不用了，留在历史'))
    expect(store.setGuideSeen).toHaveBeenCalledTimes(1)
    expect(store.setGuideSeen).toHaveBeenCalledWith(true)
    expect(container.querySelector('[data-dsh-bots="guide"]')).toBeNull()
  })

  it('card_actions_open_conversation_and_approval', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const snapshot = snapshotFixture({
      bots: [main],
      mainBotId: 'b1',
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls' }] }
    })
    const store = createFakeStore(snapshot)
    const order = []
    const runtime = { avatar: vi.fn(async () => null), answerApproval: vi.fn(async () => ({ ok: true })) }
    runtime.answerApproval.mockImplementation(async () => {
      order.push('answer')
      return { ok: true }
    })
    store.answerApproval = vi.fn(async args => {
      const result = await runtime.answerApproval(args)
      await store.refreshBots()
      return result
    })
    store.refreshBots.mockImplementation(async () => {
      order.push('refresh')
    })
    const sessions = fakeSessions()
    sessions.refresh.mockImplementation(async () => {
      order.push('refresh-sessions')
    })
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    ui.openSession.mockImplementation(() => {
      order.push('open')
    })
    const onOpenSettings = vi.fn()
    const onOpenPublish = vi.fn()
    await renderPage(pageProps({ store, runtime, sessions, ui, onOpenSettings, onOpenPublish }))

    const card = container.querySelector('[data-bot-card="b1"]')
    await click(findButton(card, '打开对话'))
    expect(sessions.refresh).toHaveBeenCalledTimes(1)
    expect(ui.openSession).toHaveBeenCalledWith('session-b1', 'explicit-session')
    expect(sessions.refresh.mock.invocationCallOrder[0]).toBeLessThan(ui.openSession.mock.invocationCallOrder[0])

    await click(findButton(container.querySelector('[data-bot-card="b1"]'), '设置'))
    expect(onOpenSettings).toHaveBeenCalledWith(main)
    await click(findButton(container.querySelector('[data-bot-card="b1"]'), '分享'))
    expect(onOpenPublish).toHaveBeenCalledWith(main)

    await click(findButton(container.querySelector('[data-bot-card="b1"]'), '待你处理'))
    const sheet = container.querySelector('[data-dsh-bots="needs-you"]')
    expect(sheet).toBeTruthy()
    expect(sheet.textContent).toContain('待你处理')
    expect(sheet.textContent).toContain('shell')
    expect(sheet.textContent).toContain('ls')
    await click(findButton(sheet, '拒绝'))
    await flush()
    expect(runtime.answerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'reject' })
    expect(store.refreshBots).toHaveBeenCalledTimes(1)
    expect(order).toEqual(['refresh-sessions', 'open', 'answer', 'refresh'])
  })

  it('card_shows_needs_you_for_questions_and_answers_through_runtime', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const snapshot = snapshotFixture({
      bots: [main],
      mainBotId: 'b1',
      work: { bots: {}, approvals: [] },
      state: {
        questions: {
          'session-b1': {
            id: 'q1',
            header: '范围',
            question: '选范围',
            options: [{ label: '本月' }, { label: '本季 (Recommended)' }]
          }
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      avatar: vi.fn(async () => null),
      answerQuestion: vi.fn(async () => true),
      viewReply: vi.fn(async () => true),
      dismissQuestion: vi.fn(async () => true),
      dismissView: vi.fn(async () => true)
    }
    await renderPage(pageProps({ store, runtime }))
    await flush()

    const card = container.querySelector('[data-bot-card="b1"]')
    expect(card.textContent).toContain('待你处理 1')
    expect(card.querySelector('[data-bot-status]').getAttribute('data-bot-status')).toBe('needs_you')
    expect(card.querySelector('[data-bot-status]').textContent).toContain('等你决定')
    await click(findButton(card, '待你处理'))
    const sheet = container.querySelector('[data-dsh-bots="needs-you"]')
    expect(sheet).toBeTruthy()
    expect(sheet.textContent).toContain('选范围')
    expect(sheet.textContent).toContain('推荐')
    const options = [...sheet.querySelectorAll('[data-question-option]')]
    expect(options.map(node => node.getAttribute('data-question-option'))).toEqual(['本季', '本月'])
    await click(options[1])
    await click(findButton(sheet, '提交'))
    expect(runtime.answerQuestion).toHaveBeenCalledWith({
      sessionId: 'session-b1',
      questionId: 'q1',
      answer: { selected: ['本月'] }
    })
    expect(store.refreshBots).toHaveBeenCalledTimes(1)
    // Skipping sends no answer; the host's dismiss endpoint closes the card.
    await click(findButton(sheet, '跳过'))
    expect(runtime.dismissQuestion).toHaveBeenCalledWith('session-b1')
    expect(runtime.answerQuestion).toHaveBeenCalledTimes(1)
    expect(store.refreshBots).toHaveBeenCalledTimes(2)
  })

  it('talk_to_main_opens_main_bot_conversation', async () => {
    const other = botFixture({ id: 'b2', name: '销售助手', role: '销售', sessionId: 's-b2' })
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '助手', sessionId: 's-b1' })
    const snapshot = snapshotFixture({ bots: [other, main], mainBotId: 'b1' })
    const store = createFakeStore(snapshot)
    const order = []
    const sessions = fakeSessions()
    sessions.refresh.mockImplementation(async () => {
      order.push('refresh-sessions')
    })
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    ui.openSession.mockImplementation(() => {
      order.push('open')
    })
    await renderPage(pageProps({ store, sessions, ui }))

    const cards = [...container.querySelectorAll('[data-bot-card]')]
    expect(cards.map(card => card.getAttribute('data-bot-card'))).toEqual(['b1', 'b2'])

    const cta = container.querySelector('[data-action="talk-to-main"]')
    expect(cta).toBeTruthy()
    expect(cta.textContent).toContain('跟鹏宝说')
    expect(cta.disabled).toBe(false)
    expect(container.querySelector('[data-talk-main-unavailable]')).toBeNull()

    await click(cta)
    expect(sessions.refresh).toHaveBeenCalledTimes(1)
    expect(ui.openSession).toHaveBeenCalledWith('s-b1', 'explicit-session')
    expect(order).toEqual(['refresh-sessions', 'open'])
  })

  it('talk_to_main_is_disabled_when_main_bot_is_unavailable', async () => {
    const other = botFixture({ id: 'b2', name: '业务 Bot', role: '助手', sessionId: 's-b2' })
    const snapshot = snapshotFixture({ bots: [other], mainBotId: null })
    const store = createFakeStore(snapshot)
    const sessions = fakeSessions()
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderPage(pageProps({ store, sessions, ui }))

    const cta = container.querySelector('[data-action="talk-to-main"]')
    expect(cta).toBeTruthy()
    expect(cta.disabled).toBe(true)
    expect(container.querySelector('[data-talk-main-unavailable]').textContent).toContain(
      zhT('home.talkMainUnavailable')
    )
    await click(cta)
    expect(ui.openSession).not.toHaveBeenCalled()
  })

  it('talk_to_main_is_disabled_when_main_bot_has_no_session', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: '' })
    const snapshot = snapshotFixture({ bots: [main], mainBotId: 'b1' })
    const store = createFakeStore(snapshot)
    const sessions = fakeSessions()
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderPage(pageProps({ store, sessions, ui }))

    const cta = container.querySelector('[data-action="talk-to-main"]')
    expect(cta.disabled).toBe(true)
    expect(container.textContent).toContain(zhT('home.talkMainUnavailable'))
    await click(cta)
    expect(ui.openSession).not.toHaveBeenCalled()
  })

  it('approval_always_refused_keeps_sheet_and_shows_hint', async () => {
    const approvals = [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls' }]
    const bots = [{ id: 'b1', name: '鹏宝' }]
    const onAnswer = vi.fn(async ({ id, choice }) => {
      if (choice === 'always') throw new BotRpcError('bot/refused', '该请求不支持总是允许', 403)
      return { id, choice }
    })
    await act(async () => {
      root.render(React.createElement(ApprovalsSheet, { approvals, bots, onAnswer, t: zhT }))
    })
    const sheet = container.querySelector('[data-dsh-bots="approvals"]')
    expect(sheet).toBeTruthy()
    const row = sheet.querySelector('[data-approval-id="a1"]')
    await click(findButton(row, '总是允许'))
    await flush()

    expect(sheet.textContent).toContain('该请求不支持总是允许')
    expect(container.querySelector('[data-dsh-bots="approvals"]')).toBeTruthy()
    const reject = findButton(sheet.querySelector('[data-approval-id="a1"]'), '拒绝')
    expect(reject.disabled).toBe(false)
    await click(reject)
    await flush()
    expect(onAnswer).toHaveBeenLastCalledWith({ id: 'a1', choice: 'reject' })
    expect(container.querySelector('[data-approval-id="a1"] [role="alert"]')).toBeNull()
  })

  it('approvals_sheet_title_count_matches_inbox_decide_approvals', async () => {
    const approval = { id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls', at: 1 }
    const snapshot = snapshotFixture({
      bots: [botFixture({ id: 'b1', name: '鹏宝' })],
      mainBotId: 'b1',
      work: { bots: {}, approvals: [approval] },
      state: {
        inbox: {
          items: [
            { id: 'approval:a1', kind: 'approval', group: 'decide', ref: 'a1', botId: 'b1', tool: 'shell', note: 'ls', at: 1 }
          ]
        }
      }
    })
    await renderPage(pageProps({ store: createFakeStore(snapshot) }))
    await flush()

    const panel = container.querySelector('[data-dsh-bots="collab"] [data-inbox-count]')
    expect(panel.getAttribute('data-inbox-count')).toBe('1')

    const onAnswer = vi.fn(async () => ({}))
    await act(async () => {
      root.render(React.createElement(ApprovalsSheet, { approvals: [approval], bots: [botFixture()], onAnswer, t: zhT }))
    })
    const title = container.querySelector('#dsh-bots-approvals-title')
    expect(title.textContent).toContain('1')
    expect(container.querySelector('[data-approval-id="a1"]')).toBeTruthy()
  })

  it('approvals_sheet_groups_choices_and_reports_refusal', async () => {
    const approvals = [
      { id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls' },
      { id: 'a2', botId: 'b2', tool: 'write', reason: 'edit file' }
    ]
    const bots = [
      { id: 'b1', name: '鹏宝' },
      { id: 'b2', name: '销售助手' }
    ]
    const onAnswer = vi.fn(async ({ id, choice }) => {
      if (choice === 'always') throw new BotRpcError('bot/refused', 'refused', 403)
      return { id }
    })
    const onClose = vi.fn()
    await act(async () => {
      root.render(React.createElement(ApprovalsSheet, { approvals, bots, onAnswer, onClose, t: zhT }))
    })
    const sheet = container.querySelector('[data-dsh-bots="approvals"]')
    expect(sheet).toBeTruthy()
    expect(sheet.textContent).toContain('鹏宝')
    expect(sheet.textContent).toContain('销售助手')
    await click(findButton(sheet.querySelector('[data-approval-id="a1"]'), '允许一次'))
    expect(onAnswer).toHaveBeenCalledWith({ id: 'a1', choice: 'allow' })
    await click(findButton(sheet.querySelector('[data-approval-id="a2"]'), '总是允许'))
    expect(onAnswer).toHaveBeenCalledWith({ id: 'a2', choice: 'always' })
    await flush()
    expect(sheet.textContent).toContain('该请求不支持总是允许')
    await click(findButton(sheet, '关闭'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('catalog_sections_and_market_navigation', async () => {
    const enterprise = {
      id: 'e1',
      packageId: 'ent-bot',
      sourceType: 'enterprise',
      teamId: '',
      teamName: '',
      owner: 'Alice',
      title: '企业 Bot',
      descriptionZh: '企业简介',
      descriptionEn: 'Enterprise description',
      version: '1.0.0',
      summary: { skills: 2, connectors: 1, tasks: 0, workdirInit: 0 }
    }
    const team = {
      id: 'e2',
      packageId: 'team-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '前端组',
      owner: 'Bob',
      title: '团队 Bot',
      descriptionZh: '团队简介',
      descriptionEn: 'Team description',
      version: '2.0.0',
      summary: { skills: 1, connectors: 0, tasks: 0, workdirInit: 0 }
    }
    const snapshot = snapshotFixture({
      bots: [],
      mainBotId: null,
      catalog: { status: 'ready', entries: [enterprise, team], categories: [], stale: false },
      desktop: {
        status: 'ready',
        sessions: {},
        onboarding: { guideSeen: true },
        bindings: { b9: { entryId: 'e2', packageId: 'team-bot', version: '2.0.0' } },
        templates: []
      }
    })
    const onOpenCreate = vi.fn()
    const onOpenMarket = vi.fn()
    await renderPage(pageProps({ store: createFakeStore(snapshot), onOpenCreate, onOpenMarket }))

    const enterpriseSection = container.querySelector('[data-dsh-bots-section="enterprise"]')
    const teamSection = container.querySelector('[data-dsh-bots-section="team"]')
    expect(enterpriseSection).toBeTruthy()
    expect(teamSection).toBeTruthy()
    expect(enterpriseSection.textContent).toContain('来自企业的 Bot')
    expect(enterpriseSection.textContent).toContain('企业 Bot')
    expect(enterpriseSection.textContent).toContain('企业简介')
    expect(enterpriseSection.textContent).toContain('Alice')
    expect(enterpriseSection.textContent).toContain('1.0.0')
    expect(enterpriseSection.textContent).toContain('2 个技能')
    expect(enterpriseSection.textContent).toContain('1 个连接器')
    expect(enterpriseSection.textContent).not.toContain('团队 Bot')
    expect(teamSection.textContent).toContain('团队分享的 Bot')
    expect(teamSection.textContent).toContain('团队 Bot')
    expect(teamSection.textContent).toContain('团队简介')
    expect(teamSection.textContent).toContain('已创建')
    expect(teamSection.textContent).not.toContain('企业 Bot')

    await click(findButton(enterpriseSection, '创建'))
    expect(onOpenCreate).toHaveBeenCalledWith('market', enterprise)
    await click(findButton(container, 'Bot 市场'))
    expect(onOpenMarket).toHaveBeenCalledTimes(1)
  })

  it('catalog_states_show_loading_empty_and_retry', async () => {
    const snapshot = snapshotFixture({
      bots: [],
      mainBotId: null,
      catalog: { status: 'error', entries: [], categories: [], stale: false, error: '网络错误' }
    })
    const store = createFakeStore(snapshot)
    await renderPage(pageProps({ store }))
    const enterpriseSection = container.querySelector('[data-dsh-bots-section="enterprise"]')
    expect(enterpriseSection.textContent).toContain(zhT('error.failed'))
    expect(enterpriseSection.textContent).not.toContain('网络错误')
    await click(findButton(enterpriseSection, '重试'))
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })

    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, catalog: { status: 'ready', entries: [], categories: [], stale: false } }))
    })
    expect(container.querySelector('[data-dsh-bots-section="enterprise"]').textContent).toContain('企业暂未发布 Bot')
    expect(container.querySelector('[data-dsh-bots-section="team"]').textContent).toContain('团队暂未分享 Bot')

    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, catalog: { status: 'loading', entries: [], categories: [], stale: false } }))
    })
    expect(container.querySelector('[data-dsh-bots-section="enterprise"]').textContent).toContain('正在加载')
  })

  it('localizes bot list load errors from structured store errors', async () => {
    const snapshot = snapshotFixture({ bots: [], mainBotId: null })
    snapshot.bots = { status: 'error', value: null, error: 'unauthorized', errorStatus: 401 }
    const store = createFakeStore(snapshot)
    await renderPage(pageProps({ store }))
    const myBots = () => container.querySelector('[data-dsh-bots-section="my-bots"]')
    expect(myBots().textContent).toContain(zhT('error.relogin'))
    expect(myBots().textContent).not.toContain('unauthorized')

    await act(async () => {
      store.setSnapshot(prev => ({
        ...prev,
        bots: { status: 'error', value: null, error: 'desktop too old', errorCode: 'bot/desktop-too-old', errorStatus: 0 }
      }))
    })
    expect(myBots().textContent).toContain(zhT('error.desktopTooOld'))
    expect(myBots().textContent).not.toContain('desktop too old')

    await act(async () => {
      store.setSnapshot(prev => ({
        ...prev,
        bots: { status: 'error', value: null, error: 'Failed to fetch', errorStatus: 0 }
      }))
    })
    expect(myBots().textContent).toContain(zhT('error.failed'))
    expect(myBots().textContent).not.toContain('Failed to fetch')
  })

  it('renders_new_bot_history_slot_and_temp_chat_entry', async () => {
    const onOpenCreate = vi.fn()
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    const snapshot = snapshotFixture({ bots: [botFixture()], mainBotId: 'b1' })
    await renderPage(pageProps({
      store: createFakeStore(snapshot),
      ui,
      onOpenCreate,
      historySlot: React.createElement('div', { 'data-testid': 'history-slot' }, 'history-slot')
    }))
    await click(findButton(container, '新建 Bot'))
    expect(onOpenCreate).toHaveBeenCalledWith('blank')
    expect(container.querySelector('[data-testid="history-slot"]')).toBeTruthy()
    expect(container.textContent).toContain('临时对话')
    expect(container.textContent).toContain('开启一段不属于任何 Bot 的临时对话')
    await click(findButton(container, '临时对话'))
    expect(ui.startSession).toHaveBeenCalledTimes(1)
  })

  it('bot_cards_show_waiting_and_inbox_needs_you_instead_of_idle', async () => {
    const main = botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' })
    const waitingBot = botFixture({ id: 'b2', name: '业务 Bot', role: '研究', sessionId: 'session-b2' })
    const other = botFixture({ id: 'b3', name: '复核 Bot', role: '复核', sessionId: 'session-b3' })
    const snapshot = snapshotFixture({
      bots: [main, waitingBot, other],
      mainBotId: 'b1',
      work: {
        bots: {},
        approvals: [],
        waiting: {
          b2: { bots: ['b3'], rooms: [], for: [], waits: [{ id: 'w1', to: 'b3', name: '复核 Bot', at: 10 }] }
        }
      },
      state: {
        inbox: {
          items: [
            { id: 'blocked:b1:1', kind: 'blocked', group: 'fix', ref: '1', botId: 'b1', at: 1, text: '上一步失败了' }
          ]
        }
      }
    })
    await renderPage(pageProps({ store: createFakeStore(snapshot) }))

    const mainCard = container.querySelector('[data-bot-card="b1"]')
    expect(mainCard.querySelector('[data-bot-status]').getAttribute('data-bot-status')).toBe('needs_you')
    expect(mainCard.textContent).toContain('等你决定')
    expect(mainCard.textContent).not.toContain('空闲')

    const waitingCard = container.querySelector('[data-bot-card="b2"]')
    expect(waitingCard.querySelector('[data-bot-status]').getAttribute('data-bot-status')).toBe('waiting')
    expect(waitingCard.textContent).toContain('等待外部')
    expect(waitingCard.textContent).not.toContain('空闲')

    const idleCard = container.querySelector('[data-bot-card="b3"]')
    expect(idleCard.querySelector('[data-bot-status]').getAttribute('data-bot-status')).toBe('idle')
  })

  it('bot_glyph_draws_a_decorative_svg', async () => {
    await act(async () => {
      root.render(React.createElement('div', null,
        React.createElement(BotGlyph, { size: 20, active: true }),
        React.createElement(BotGlyph, { variant: 'market' })))
    })
    const icons = container.querySelectorAll('svg')
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute('aria-hidden')).toBe('true')
    expect(icons[0].getAttribute('width')).toBe('20')
    expect(icons[1].getAttribute('aria-hidden')).toBe('true')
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

describe('bot client registration', () => {
  it('registration_is_additive_only', async () => {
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

      const nav = registrations.filter(({ config }) => config.name === 'sidebar.panellist')
      expect(nav.map(({ config }) => config.id)).toEqual(['bots', 'bot-market', 'bot-phone'])
      expect(nav[0].config).toMatchObject({ name: 'sidebar.panellist', id: 'bots', order: -20, locale: LOCALE_NS })
      expect(nav[1].config).toMatchObject({ name: 'sidebar.panellist', id: 'bot-market', order: -19, locale: LOCALE_NS })
      expect(nav[2].config).toMatchObject({ name: 'sidebar.panellist', id: 'bot-phone', order: -18, locale: LOCALE_NS })
      expect(nav[0].config.label()).toBe('Bot')
      expect(nav[1].config.label()).toBe('Bot 市场')
      expect(nav[2].config.label()).toBe('手机')
      expect(typeof nav[0].component).toBe('function')
      expect(typeof nav[1].component).toBe('function')
      expect(typeof nav[2].component).toBe('function')

      const main = registrations.filter(({ config }) => config.name === 'main')
      expect(main.map(({ config }) => config.key)).toEqual(['bots', 'bot-market', 'bot-phone'])
      const home = main.find(({ config }) => config.key === 'bots')
      expect(home.config.locale).toBe(LOCALE_NS)
      expect(typeof home.config.inject).toBe('function')
      const injected = home.config.inject()
      expect(typeof injected.store.getSnapshot).toBe('function')
      expect(injected.api).toBeTruthy()
      expect(typeof injected.runtime.linkSession).toBe('function')
      expect(injected.sessions).toBe(sessions)
      expect(injected.ui).toBe(uiWorkspace)
      expect(typeof injected.t).toBe('function')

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
      for (const name of injections) {
        expect(['sidebar.panellist', 'main', 'sidebar.workspaces.collection', 'sidebar.workspaces.session.menu.item']).toContain(name)
      }

      expect(layout.selectPanel).not.toHaveBeenCalled()
      await Promise.resolve()
      await Promise.resolve()
      expect(layout.selectPanel).toHaveBeenCalledTimes(1)
      expect(layout.selectPanel).toHaveBeenCalledWith('bots')
    } finally {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  })

  it('menu_action_selects_bots_panel_and_opens_the_dialog_when_the_shell_mounts', async () => {
    const { client } = loadClient()
    const registrations = []
    const effects = []
    const layout = { selectPanel: vi.fn() }
    const slots = {
      inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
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
      list: { getSnapshot: () => ({ ids: ['u-1'], byId: { 'u-1': { id: 'u-1', title: '会话一' } } }), subscribe: () => () => {} }
    }
    const ctx = {
      slots,
      locale,
      sessions,
      uiWorkspace: { openSession: vi.fn(), startSession: vi.fn() },
      layout,
      effect: vi.fn(setup => {
        const cleanup = setup()
        effects.push(cleanup)
        return cleanup
      })
    }
    try {
      client.apply(ctx)
      await flush()
      layout.selectPanel.mockClear()
      const menuItem = registrations.find(({ config }) => config.id === 'bot-create-from-session')?.component
      const main = registrations.find(({ config }) => config.name === 'main' && config.key === 'bots')
      expect(typeof menuItem).toBe('function')
      expect(main).toBeTruthy()
      const menuOpenState = () => [true, () => {}]

      await act(async () => {
        root.render(React.createElement(menuItem, {
          sessionId: 'u-1',
          displayTitle: '会话一',
          isUnassigned: true,
          useMenuOpenState: menuOpenState,
          t: zhT,
          locale: fakeLocale('zh')
        }))
      })
      await click(container.querySelector('[data-bot-menu-item="create-from-session"]'))
      expect(layout.selectPanel).toHaveBeenCalledWith('bots')

      // The Bot shell was not mounted yet; mounting it later consumes the pending action.
      await act(async () => { root.render(null) })
      const injected = main.config.inject()
      await act(async () => {
        root.render(React.createElement(main.component, { ...injected, t: zhT }))
      })
      await flush()
      const dialog = container.querySelector('[data-bot-dialog="create-from-session"]')
      expect(dialog).toBeTruthy()
      expect(dialog.textContent).toContain('会话一')

      // An invalid session id clears pending instead of selecting the panel or opening a dialog.
      layout.selectPanel.mockClear()
      await act(async () => { root.render(null) })
      await act(async () => {
        root.render(React.createElement(menuItem, {
          sessionId: '   ',
          displayTitle: '无会话',
          isUnassigned: true,
          useMenuOpenState: menuOpenState,
          t: zhT,
          locale: fakeLocale('zh')
        }))
      })
      await click(container.querySelector('[data-bot-menu-item="create-from-session"]'))
      expect(layout.selectPanel).not.toHaveBeenCalled()
      await act(async () => { root.render(null) })
      await act(async () => {
        root.render(React.createElement(main.component, { ...injected, t: zhT }))
      })
      await flush()
      expect(container.querySelector('[data-bot-dialog="create-from-session"]')).toBeNull()
    } finally {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  })
})