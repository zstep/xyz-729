import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it.
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { CollabPanel, DecisionCard } from '../packages/pengbao-desktop-bots/src/bot-collab.jsx'
import { BotHomePage } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function enT(key, params) {
  return resolveMessage('en', key, params)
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
    refreshBots: vi.fn(async () => {}),
    refreshWorks: vi.fn(async () => {}),
    ...extras
  }
  return store
}

function collabSnapshot({
  bots = [],
  rooms = [],
  state = {},
  approvals = [],
  works = { status: 'ready', items: [], calls: [], waiting: [] }
} = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId: bots.length > 0 ? bots[0].id : null,
        bots,
        rooms,
        work: { bots: {}, approvals },
        ...state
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
    feedStatus: 'streaming',
    works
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

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function changeValue(element, value) {
  expect(element, 'input target').toBeTruthy()
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await Promise.resolve()
  })
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

async function renderCollab(props) {
  await act(async () => {
    root.render(h(CollabPanel, { t: zhT, ...props }))
  })
}

describe('CollabPanel and DecisionCard', () => {
  it('renders_decision_card_with_background_question_options', async () => {
    const bot = { id: 'b1', name: '鹏宝' }
    const question = {
      id: 'q1',
      question: '要哪个方案？',
      detail: '背景：A 方案便宜',
      options: [{ label: 'A', description: '便宜' }, { label: 'B', recommended: true }],
      multiSelect: false
    }
    const snapshot = collabSnapshot({
      bots: [bot],
      state: {
        questions: { 's-b1': question },
        inbox: {
          items: [
            {
              id: 'question:q1',
              kind: 'question',
              group: 'decide',
              ref: 'q1',
              botId: 'b1',
              sessionId: 's-b1',
              text: '要哪个方案？'
            }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { answerQuestion: vi.fn(async () => true) }
    await renderCollab({ store, runtime, bots: [bot], rooms: [] })

    const card = container.querySelector('[data-decision-card="question:q1"]')
    expect(card).toBeTruthy()
    expect(card.textContent).toContain('背景：A 方案便宜')
    expect(card.textContent).toContain('要哪个方案？')
    const options = [...card.querySelectorAll('[data-decision-option]')]
    expect(options).toHaveLength(2)
    expect(options[0].textContent).toContain('A')
    expect(options[0].textContent).toContain('便宜')
    expect(options[1].textContent).toContain('B')
    expect(options[1].textContent).toContain('推荐')

    await click(options[0])
    expect(runtime.answerQuestion).toHaveBeenCalledWith({
      sessionId: 's-b1',
      questionId: 'q1',
      answer: { selected: ['A'] }
    })
    expect(store.refreshBots).toHaveBeenCalled()
    expect(store.refreshWorks).toHaveBeenCalled()
  })

  it('multi_select_and_custom_answer', async () => {
    const bot = { id: 'b1', name: '鹏宝' }
    const snapshot = collabSnapshot({
      bots: [bot],
      state: {
        questions: {
          's-b1': {
            id: 'q2',
            question: '选哪些？',
            detail: '',
            options: [{ label: 'A' }, { label: 'B', recommended: true }],
            multiSelect: true,
            allowCustom: true
          }
        },
        inbox: {
          items: [
            {
              id: 'question:q2',
              kind: 'question',
              group: 'decide',
              ref: 'q2',
              botId: 'b1',
              sessionId: 's-b1',
              text: '选哪些？'
            }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { answerQuestion: vi.fn(async () => true) }
    await renderCollab({ store, runtime, bots: [bot], rooms: [] })

    const card = container.querySelector('[data-decision-card="question:q2"]')
    expect(card).toBeTruthy()
    await click(card.querySelectorAll('[data-decision-option]')[0])
    await click(card.querySelectorAll('[data-decision-option]')[1])
    expect(runtime.answerQuestion).not.toHaveBeenCalled()
    await click(card.querySelector('[data-decision-submit]'))
    expect(runtime.answerQuestion).toHaveBeenLastCalledWith({
      sessionId: 's-b1',
      questionId: 'q2',
      answer: { selected: ['A', 'B'] }
    })

    await changeValue(card.querySelector('[data-decision-custom]'), '自定义')
    await click(card.querySelector('[data-decision-submit]'))
    expect(runtime.answerQuestion).toHaveBeenLastCalledWith({
      sessionId: 's-b1',
      questionId: 'q2',
      answer: { selected: [], custom: '自定义' }
    })
  })

  it('approval_always_refused_shows_hint', async () => {
    const bot = { id: 'b1', name: '鹏宝' }
    const snapshot = collabSnapshot({
      bots: [bot],
      approvals: [{ id: 'a1', botId: 'b1', tool: 'bash', note: '要执行 bash', reason: 'ls' }],
      state: {
        inbox: {
          items: [
            {
              id: 'approval:a1',
              kind: 'approval',
              group: 'decide',
              ref: 'a1',
              botId: 'b1',
              tool: 'bash',
              text: '要执行 bash'
            }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      answerApproval: vi.fn(async ({ id, choice }) => {
        if (choice === 'always') throw new BotRpcError('bot/refused', '该请求不支持总是允许', 403)
        return { id }
      })
    }
    await renderCollab({ store, runtime, bots: [bot], rooms: [] })

    const card = container.querySelector('[data-decision-card="approval:a1"]')
    expect(card).toBeTruthy()
    expect(card.textContent).toContain('要执行 bash')
    await click(findButton(card, '总是允许'))
    await flush()
    expect(runtime.answerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'always' })
    expect(container.querySelector('[data-decision-card="approval:a1"]')).toBeTruthy()
    expect(card.textContent).toContain('该请求不支持总是允许')

    await click(findButton(card, '允许一次'))
    expect(runtime.answerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'allow' })
  })

  it('works_list_shows_ref_state_and_actions', async () => {
    const bots = [
      { id: 'b2', name: '业务 Bot' },
      { id: 'b3', name: '复核 Bot' }
    ]
    const now = 1_000_000
    const snapshot = collabSnapshot({
      bots,
      works: {
        status: 'ready',
        items: [
          { id: 'w1', ref: 'W7', botId: 'b2', title: '写简报', status: 'running', state: 'active', updatedAt: now - 2 * 60 * 1000 },
          { id: 'w2', ref: 'W8', botId: 'b3', title: '复核', status: 'paused', state: 'active', updatedAt: now - 3 * 60 * 1000 },
          { id: 'w3', ref: 'W9', botId: 'b2', title: '整理', status: 'waiting', state: 'active', updatedAt: now - 4 * 60 * 1000 },
          { id: 'w4', ref: 'W10', botId: 'b2', title: '归档', status: 'done', state: 'terminal', summary: '结果摘要', updatedAt: now - 5 * 60 * 1000 }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      cancelWork: vi.fn(async () => true),
      resumeWork: vi.fn(async () => true),
      abandonWork: vi.fn(async () => true)
    }
    await renderCollab({ store, runtime, bots, rooms: [], now })

    const w1 = container.querySelector('[data-work-id="w1"]')
    expect(w1).toBeTruthy()
    expect(w1.textContent).toContain('#W7')
    expect(w1.textContent).toContain('业务 Bot')
    expect(w1.textContent).toContain('写简报')
    expect(w1.textContent).toContain('进行中')
    expect(w1.textContent).toContain('2 分钟前')
    await click(findButton(w1, '取消'))
    expect(runtime.cancelWork).toHaveBeenCalledWith({ id: 'w1' })

    const w2 = container.querySelector('[data-work-id="w2"]')
    expect(w2.textContent).toContain('等你决定')
    await click(findButton(w2, '恢复'))
    expect(runtime.resumeWork).toHaveBeenCalledWith({ id: 'w2' })

    const w3 = container.querySelector('[data-work-id="w3"]')
    expect(w3.textContent).toContain('等待外部')
    await click(findButton(w3, '不再等待'))
    expect(runtime.abandonWork).toHaveBeenCalledWith({ id: 'w3' })

    const w4 = container.querySelector('[data-work-id="w4"]')
    expect(w4.textContent).toContain('已完成')
    expect(w4.textContent).toContain('结果摘要')

    expect(container.querySelector('[data-collab-inbox]')).toBeNull()
    await act(async () => {
      store.setSnapshot(prev => ({
        ...prev,
        works: { status: 'ready', items: [], calls: [], waiting: [] }
      }))
    })
    expect(container.querySelector('[data-dsh-bots="collab"]').textContent).toContain(zhT('collab.empty'))
  })

  it('blocked_and_room_paused_actions', async () => {
    const bots = [{ id: 'b1', name: '鹏宝' }]
    const rooms = [{ id: 'r1', name: '项目组' }]
    const snapshot = collabSnapshot({
      bots,
      rooms,
      state: {
        inbox: {
          items: [
            {
              id: 'blocked:b1:111',
              kind: 'blocked',
              group: 'fix',
              ref: '111',
              botId: 'b1',
              at: 111,
              text: '上一步失败了，需要你处理'
            },
            {
              id: 'room-paused:r1',
              kind: 'room-paused',
              group: 'fix',
              ref: 'r1',
              roomId: 'r1',
              text: '群聊已暂停，等待你继续'
            }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      dismissBlocked: vi.fn(async () => true),
      resumeRoomPause: vi.fn(async () => true)
    }
    await renderCollab({ store, runtime, bots, rooms })

    const blocked = container.querySelector('[data-decision-card="blocked:b1:111"]')
    expect(blocked).toBeTruthy()
    expect(blocked.textContent).toContain('上一步失败了，需要你处理')
    await click(findButton(blocked, '知道了'))
    expect(runtime.dismissBlocked).toHaveBeenCalledWith([{ botId: 'b1', at: 111 }])

    const paused = container.querySelector('[data-decision-card="room-paused:r1"]')
    expect(paused).toBeTruthy()
    expect(paused.textContent).toContain('项目组')
    await click(findButton(paused, '继续'))
    expect(runtime.resumeRoomPause).toHaveBeenCalledWith('r1')
  })

  it('works_action_failure_keeps_list_and_shows_inline_error', async () => {
    const bots = [{ id: 'b2', name: '业务 Bot' }]
    const snapshot = collabSnapshot({
      bots,
      works: {
        status: 'ready',
        items: [
          { id: 'w1', ref: 'W7', botId: 'b2', title: '写简报', status: 'running', state: 'active', updatedAt: 1000 }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      cancelWork: vi.fn(async () => {
        throw new BotRpcError('bot/refused', 'no', 403)
      })
    }
    await renderCollab({ store, runtime, bots, rooms: [] })
    await click(findButton(container.querySelector('[data-work-id="w1"]'), '取消'))
    await flush()
    expect(container.querySelector('[data-collab-error]').textContent).toContain(zhT('error.refused'))
    expect(container.querySelector('[data-work-id="w1"]')).toBeTruthy()
  })

  it('home_renders_collab_panel_without_breaking_existing', async () => {
    const main = { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' }
    const snapshot = collabSnapshot({ bots: [main] })
    const store = createFakeStore(snapshot)
    await act(async () => {
      root.render(h(BotHomePage, {
        store,
        api: {},
        runtime: { avatar: vi.fn(async () => null) },
        sessions: fakeSessions(),
        ui: { openSession: vi.fn(), startSession: vi.fn() },
        locale: fakeLocale('zh'),
        t: zhT,
        historySlot: h('div', { 'data-testid': 'history-slot' }, '历史占位'),
        onOpenMarket: vi.fn()
      }))
    })
    expect(container.querySelector('[data-bot-card="b1"]')).toBeTruthy()
    expect(container.querySelector('[data-bot-card="b1"]').textContent).toContain('鹏宝')
    expect(container.querySelector('[data-testid="history-slot"]')).toBeTruthy()
    expect(findButton(container, 'Bot 市场')).toBeTruthy()
    const collab = container.querySelector('[data-dsh-bots="collab"]')
    expect(collab).toBeTruthy()
    expect(collab.textContent).toContain('协作工作')
  })

  it('question_recommended_suffix_renders_badge_and_submits_raw_label', async () => {
    const bot = { id: 'b1', name: '鹏宝' }
    const snapshot = collabSnapshot({
      bots: [bot],
      state: {
        questions: {
          's-b1': {
            id: 'q3',
            question: '选哪个？',
            detail: '',
            options: [{ label: 'A' }, { label: 'B (Recommended)' }],
            multiSelect: false
          }
        },
        inbox: {
          items: [
            {
              id: 'question:q3',
              kind: 'question',
              group: 'decide',
              ref: 'q3',
              botId: 'b1',
              sessionId: 's-b1',
              text: '选哪个？'
            }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { answerQuestion: vi.fn(async () => true) }
    await renderCollab({ store, runtime, bots: [bot], rooms: [] })

    const card = container.querySelector('[data-decision-card="question:q3"]')
    const options = [...card.querySelectorAll('[data-decision-option]')]
    expect(options).toHaveLength(2)
    expect(options[0].textContent).toContain('A')
    expect(options[0].getAttribute('data-recommended')).toBe('false')
    expect(options[0].textContent).not.toContain('推荐')
    expect(options[1].textContent).toContain('B')
    expect(options[1].textContent).not.toContain('(Recommended)')
    expect(options[1].getAttribute('data-recommended')).toBe('true')
    expect(options[1].textContent).toContain('推荐')

    await click(options[1])
    expect(runtime.answerQuestion).toHaveBeenCalledWith({
      sessionId: 's-b1',
      questionId: 'q3',
      answer: { selected: ['B (Recommended)'] }
    })
  })

  it('decision_card_english_labels_for_approval_blocked_and_room_paused', async () => {
    const approvalCard = {
      id: 'approval:a1',
      ref: 'a1',
      kind: 'approval',
      sessionId: 's-b1',
      botId: 'b1',
      title: 'shell',
      background: 'run ls',
      question: '',
      tool: 'shell',
      options: [
        { id: 'allow', label: '允许一次', recommended: true, value: 'allow' },
        { id: 'always', label: '总是允许', recommended: true, value: 'always' },
        { id: 'reject', label: '拒绝', recommended: false, value: 'reject' }
      ]
    }
    const onAnswer = vi.fn(async () => true)
    await act(async () => {
      root.render(h(DecisionCard, { card: approvalCard, onAnswer, t: enT }))
    })
    expect(findButton(container, 'Allow once')).toBeTruthy()
    expect(findButton(container, 'Always allow')).toBeTruthy()
    expect(findButton(container, 'Reject')).toBeTruthy()
    expect(container.textContent).not.toContain('允许一次')
    expect(container.querySelector('[data-decision-background]').textContent).toContain('Background')
    expect(container.querySelector('[data-decision-option="allow"]').textContent).toContain('Recommended')

    await act(async () => {
      root.render(h(DecisionCard, {
        card: {
          id: 'blocked:b1',
          ref: 'b1',
          kind: 'blocked',
          botId: 'b1',
          title: 'Pengbao',
          background: 'failed',
          question: '',
          options: [{ id: 'dismiss', label: '知道了', recommended: true, value: 'dismiss' }]
        },
        onDismissBlocked: vi.fn(),
        t: enT
      }))
    })
    expect(findButton(container, 'Got it')).toBeTruthy()
    expect(container.textContent).not.toContain('知道了')

    await act(async () => {
      root.render(h(DecisionCard, {
        card: {
          id: 'room-paused:r1',
          ref: 'r1',
          kind: 'room-paused',
          roomId: 'r1',
          title: 'Project',
          background: 'paused',
          question: '',
          options: [{ id: 'resume', label: '继续', recommended: true, value: 'resume' }]
        },
        onResumeRoom: vi.fn(),
        t: enT
      }))
    })
    expect(findButton(container, 'Continue')).toBeTruthy()
    expect(container.textContent).not.toContain('继续')
  })

  it('works_error_state_shows_error_and_retry', async () => {
    const snapshot = collabSnapshot({
      works: {
        status: 'error',
        items: [],
        calls: [],
        waiting: [],
        error: 'Failed to fetch',
        errorStatus: 0
      }
    })
    const store = createFakeStore(snapshot)
    await renderCollab({ store, runtime: {}, bots: [], rooms: [] })

    const errorBox = container.querySelector('[data-collab-works-error]')
    expect(errorBox).toBeTruthy()
    expect(errorBox.textContent).toContain(zhT('error.failed'))
    expect(container.querySelector('[data-collab-empty]')).toBeNull()
    await click(errorBox.querySelector('[data-collab-retry]'))
    expect(store.refreshWorks).toHaveBeenCalled()

    await act(async () => {
      store.setSnapshot(prev => ({
        ...prev,
        works: { status: 'ready', items: [], calls: [], waiting: [] }
      }))
    })
    expect(container.querySelector('[data-collab-works-error]')).toBeNull()
    expect(container.querySelector('[data-collab-empty]').textContent).toContain(zhT('collab.empty'))
  })

  it('missing_works_data_shows_empty_state_instead_of_error', async () => {
    const snapshot = collabSnapshot({ bots: [], works: undefined })
    const store = createFakeStore(snapshot)
    await renderCollab({ store, runtime: {}, bots: [], rooms: [] })

    expect(container.querySelector('[data-collab-works-error]')).toBeNull()
    expect(container.querySelector('[data-collab-empty]').textContent).toContain(zhT('collab.empty'))
    expect(container.querySelector('[data-dsh-bots="collab"] [role="alert"]')).toBeNull()
  })

  it('multi_select_disables_empty_submit_and_single_merges_custom', async () => {
    const bot = { id: 'b1', name: '鹏宝' }
    const snapshot = collabSnapshot({
      bots: [bot],
      state: {
        questions: {
          's-b1': {
            id: 'q3',
            question: '多选',
            detail: '',
            options: [{ label: 'A' }, { label: 'B' }],
            multiSelect: true,
            allowCustom: true
          },
          's-b2': {
            id: 'q4',
            question: '单选',
            detail: '',
            options: [{ label: 'A' }, { label: 'B' }],
            multiSelect: false,
            allowCustom: true
          }
        },
        inbox: {
          items: [
            { id: 'question:q3', kind: 'question', group: 'decide', ref: 'q3', botId: 'b1', sessionId: 's-b1', text: '多选' },
            { id: 'question:q4', kind: 'question', group: 'decide', ref: 'q4', botId: 'b1', sessionId: 's-b2', text: '单选' }
          ]
        }
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { answerQuestion: vi.fn(async () => true) }
    await renderCollab({ store, runtime, bots: [bot], rooms: [] })

    const multiCard = container.querySelector('[data-decision-card="question:q3"]')
    expect(multiCard.querySelector('[data-decision-submit]').disabled).toBe(true)
    await changeValue(multiCard.querySelector('[data-decision-custom]'), '自定义')
    expect(multiCard.querySelector('[data-decision-submit]').disabled).toBe(false)
    await click(multiCard.querySelector('[data-decision-submit]'))
    expect(runtime.answerQuestion).toHaveBeenLastCalledWith({
      sessionId: 's-b1',
      questionId: 'q3',
      answer: { selected: [], custom: '自定义' }
    })

    const singleCard = container.querySelector('[data-decision-card="question:q4"]')
    await changeValue(singleCard.querySelector('[data-decision-custom]'), '补充')
    await click(singleCard.querySelectorAll('[data-decision-option]')[0])
    expect(runtime.answerQuestion).toHaveBeenLastCalledWith({
      sessionId: 's-b2',
      questionId: 'q4',
      answer: { selected: ['A'], custom: '补充' }
    })
  })

  it('decision_card_renders_view_blocked_and_readonly_without_actions', async () => {
    const viewCard = {
      id: 'view:v1',
      ref: 'v1',
      kind: 'view',
      sessionId: 's-b1',
      title: '查看结果',
      background: '',
      question: '查看结果',
      options: []
    }
    const onOpenSession = vi.fn()
    await act(async () => {
      root.render(h(DecisionCard, { card: viewCard, onOpenSession, t: zhT }))
    })
    await click(findButton(container, '打开对话'))
    expect(onOpenSession).toHaveBeenCalledWith('s-b1')
  })
})
