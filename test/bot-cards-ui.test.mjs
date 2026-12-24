import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it.
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { NeedsYouSheet } from '../packages/pengbao-desktop-bots/src/bot-cards.jsx'
import { BotWorkspacesCollection } from '../packages/pengbao-desktop-bots/src/bot-sidebar.jsx'
import { needsYouItems } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const projectRoot = path.resolve(import.meta.dirname, '..')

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
    bind: () => (key, params) => resolveMessage(snapshot.active, key, params)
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
    ...extras
  }
  return store
}

function snapshotFixture({ bots = [], mainBotId = 'b1', work = { bots: {}, approvals: [] }, state = {} } = {}) {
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
      templates: []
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

const bots = [
  { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' },
  { id: 'b2', name: '销售助手', role: '销售', sessionId: 's2' }
]

function questionAndViewItems() {
  return needsYouItems({
    approvals: [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'rm -rf' }],
    questions: {
      s1: {
        id: 'q1',
        questions: [
          {
            id: 'scope',
            header: '范围',
            question: '选范围',
            detail: '请选择本季度报告的统计范围',
            options: [
              { label: '本月', description: 'd1' },
              { label: '本季 (Recommended)', description: 'd2' }
            ]
          }
        ]
      }
    },
    views: {
      s2: {
        id: 'v1',
        title: '发布计划',
        body: '确认发布计划',
        actions: [
          { id: 'approve', label: '批准', primary: true },
          { id: 'cancel', label: '取消' }
        ]
      }
    },
    bots
  })
}

function sheetProps(overrides = {}) {
  return {
    items: questionAndViewItems(),
    bots,
    onAnswerApproval: vi.fn(async () => ({ ok: true })),
    onAnswerQuestion: vi.fn(async () => true),
    onAnswerView: vi.fn(async () => true),
    onDismiss: vi.fn(async () => true),
    onOpenBot: vi.fn(),
    onOpenSettings: vi.fn(),
    onClose: vi.fn(),
    t: zhT,
    locale: fakeLocale('zh'),
    ...overrides
  }
}

describe('NeedsYouSheet', () => {
  it('groups approval, question and view items and answers each card', async () => {
    const props = sheetProps()
    await renderElement(h(NeedsYouSheet, props))
    const sheet = container.querySelector('[data-dsh-bots="needs-you"]')
    expect(sheet).toBeTruthy()
    expect(sheet.getAttribute('role')).toBe('presentation')
    expect(sheet.textContent).toContain('待你处理')
    const cards = [...sheet.querySelectorAll('[data-needs-you-item]')]
    expect(cards.map(card => card.getAttribute('data-needs-you-item'))).toEqual(['approval', 'question', 'view'])
    expect(sheet.textContent).toContain('鹏宝')
    expect(sheet.textContent).toContain('销售助手')

    // Approval card keeps the three choices and reports the selected one.
    const approval = sheet.querySelector('[data-approval-id="a1"]')
    expect(approval.textContent).toContain('shell')
    expect(approval.textContent).toContain('rm -rf')
    await click(findButton(approval, '拒绝'))
    expect(props.onAnswerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'reject' })

    // Question card sorts the recommended option first and marks it.
    const question = sheet.querySelector('[data-needs-you-item="question"]')
    const optionNodes = [...question.querySelectorAll('[data-question-option]')]
    expect(optionNodes.map(node => node.getAttribute('data-question-option'))).toEqual(['本季', '本月'])
    expect(optionNodes[0].getAttribute('data-recommended')).toBe('true')
    expect(optionNodes[0].textContent).toContain('推荐')
    expect(optionNodes[1].getAttribute('data-recommended')).toBe('false')
    expect(question.textContent).toContain('范围')
    expect(question.textContent).toContain('选范围')
    expect(question.textContent).toContain('请选择本季度报告的统计范围')
    expect(question.querySelector('[data-question-body]').textContent).toBe('请选择本季度报告的统计范围')
    expect(question.textContent).toContain('d2')

    await click(optionNodes[1])
    await click(findButton(question, '提交'))
    expect(props.onAnswerQuestion).toHaveBeenCalledWith({
      sessionId: 's1',
      questionId: 'q1',
      answer: { answers: [{ id: 'scope', selected: ['本月'] }] }
    })

    // The recommended option keeps the host's raw label, including the suffix.
    props.onAnswerQuestion.mockClear()
    await click(optionNodes[0])
    await click(findButton(question, '提交'))
    expect(props.onAnswerQuestion).toHaveBeenCalledWith({
      sessionId: 's1',
      questionId: 'q1',
      answer: { answers: [{ id: 'scope', selected: ['本季 (Recommended)'] }] }
    })

    // Skipping submits an empty selection.
    props.onAnswerQuestion.mockClear()
    await click(findButton(question, '跳过'))
    expect(props.onAnswerQuestion).toHaveBeenCalledWith({
      sessionId: 's1',
      questionId: 'q1',
      answer: { answers: [{ id: 'scope', selected: [] }] }
    })

    // Dismissing the question card.
    await click(findButton(question, '忽略'))
    expect(props.onDismiss).toHaveBeenCalledWith({ kind: 'question', sessionId: 's1' })

    // View card actions and dismiss.
    const view = sheet.querySelector('[data-view-id="v1"]')
    expect(view.textContent).toContain('发布计划')
    expect(view.textContent).toContain('确认发布计划')
    await click(findButton(view, '批准'))
    expect(props.onAnswerView).toHaveBeenCalledWith({
      sessionId: 's2',
      viewId: 'v1',
      action: 'approve',
      values: {}
    })
    await click(findButton(view, '忽略'))
    expect(props.onDismiss).toHaveBeenCalledWith({ kind: 'view', sessionId: 's2' })

    await click(findButton(sheet, '关闭'))
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })

  it('supports multi-select questions and custom answers', async () => {
    const items = needsYouItems({
      questions: {
        s1: {
          id: 'q2',
          question: '选择要处理的项',
          multiSelect: true,
          options: [{ label: '甲' }, { label: '乙' }, { label: '丙 (Recommended)' }]
        }
      },
      bots
    })
    const onAnswerQuestion = vi.fn(async () => true)
    await renderElement(h(NeedsYouSheet, sheetProps({ items, onAnswerQuestion })))
    const question = container.querySelector('[data-needs-you-item="question"]')
    const checkboxes = [...question.querySelectorAll('input[type="checkbox"]')]
    expect(checkboxes).toHaveLength(3)
    expect(question.querySelector('[data-question-body]')).toBeNull()
    // 丙 is recommended and therefore first.
    expect(checkboxes.map(box => box.closest('label')?.getAttribute('data-question-option'))).toEqual(['丙', '甲', '乙'])
    await click(checkboxes[0])
    await click(checkboxes[1])
    await click(checkboxes[2])
    const input = question.querySelector('input[type="text"]')
    expect(input.getAttribute('placeholder')).toBe('输入你的回答')
    await changeValue(input, '补充说明')
    await click(findButton(question, '提交'))
    expect(onAnswerQuestion).toHaveBeenCalledWith({
      sessionId: 's1',
      questionId: 'q2',
      answer: { answers: [{ id: 'q2', selected: ['丙 (Recommended)', '甲', '乙'], custom: '补充说明' }] }
    })
  })

  it('rejects an empty submit with a validation message instead of dismissing the card', async () => {
    const items = needsYouItems({
      questions: {
        s1: { id: 'q3', question: '选择一项', options: [{ label: '甲' }, { label: '乙' }] }
      },
      bots
    })
    const onAnswerQuestion = vi.fn(async () => true)
    const onDismiss = vi.fn(async () => true)
    await renderElement(h(NeedsYouSheet, sheetProps({ items, onAnswerQuestion, onDismiss })))
    const question = container.querySelector('[data-needs-you-item="question"]')
    expect(question.querySelector('[data-question-body]')).toBeNull()
    await click(findButton(question, '提交'))
    expect(onAnswerQuestion).not.toHaveBeenCalled()
    expect(onDismiss).not.toHaveBeenCalled()
    expect(question.textContent).toContain(resolveMessage('zh', 'needsYou.questionRequired'))
    await click([...question.querySelectorAll('[data-question-option]')][0])
    await click(findButton(question, '提交'))
    expect(onAnswerQuestion).toHaveBeenCalledWith({
      sessionId: 's1',
      questionId: 'q3',
      answer: { answers: [{ id: 'q3', selected: ['甲'] }] }
    })
  })

  it('sends typed values for confirm, options and form views and hints unsupported actions', async () => {
    const items = needsYouItems({
      views: {
        s10: {
          id: 'v-confirm',
          title: '确认发布',
          view: {
            type: 'stack',
            children: [
              { type: 'text', text: '确认发布计划' },
              { type: 'confirm', id: 'ok', confirmLabel: '发布', cancelLabel: '取消' }
            ]
          }
        },
        s11: {
          id: 'v-options',
          title: '选颜色',
          view: {
            type: 'options',
            id: 'pick',
            label: '提交颜色',
            options: [{ label: '红' }, { label: '蓝' }]
          }
        },
        s12: {
          id: 'v-form',
          title: '填写表单',
          view: {
            type: 'form',
            id: 'f1',
            fields: [{ id: 'note', label: '备注' }],
            cancelLabel: '放弃'
          }
        },
        s13: {
          id: 'v-unsupported',
          title: '未知动作',
          actions: [{ id: 'odd', label: '滑块', type: 'slider' }]
        }
      },
      bots
    })
    const props = sheetProps({ items, onAnswerQuestion: vi.fn(async () => true) })
    await renderElement(h(NeedsYouSheet, props))

    const confirm = container.querySelector('[data-view-id="v-confirm"]')
    expect(confirm.textContent).toContain('确认发布计划')
    await click(findButton(confirm, '发布'))
    expect(props.onAnswerView).toHaveBeenLastCalledWith({
      sessionId: 's10',
      viewId: 'v-confirm',
      action: 'ok',
      values: { confirmed: true }
    })
    await click(findButton(confirm, '取消'))
    expect(props.onAnswerView).toHaveBeenLastCalledWith({
      sessionId: 's10',
      viewId: 'v-confirm',
      action: 'ok',
      values: { confirmed: false }
    })

    const options = container.querySelector('[data-view-id="v-options"]')
    const submit = options.querySelector('[data-view-action-submit="pick"]')
    expect(submit.disabled).toBe(true)
    await click(options.querySelector('[data-view-option="蓝"]'))
    expect(options.querySelector('[data-view-option="蓝"]').getAttribute('data-selected')).toBe('true')
    expect(submit.disabled).toBe(false)
    await click(submit)
    expect(props.onAnswerView).toHaveBeenLastCalledWith({
      sessionId: 's11',
      viewId: 'v-options',
      action: 'pick',
      values: { selected: ['蓝'] }
    })

    const form = container.querySelector('[data-view-id="v-form"]')
    expect(form.querySelector('[data-view-form-hint]').textContent).toBe(resolveMessage('zh', 'needsYou.viewFormHint'))
    const cancel = form.querySelector('[data-view-cancel="true"]')
    expect(cancel.textContent).toBe('放弃')
    await click(cancel)
    expect(props.onAnswerView).toHaveBeenLastCalledWith({
      sessionId: 's12',
      viewId: 'v-form',
      action: 'f1',
      values: { canceled: true }
    })

    const unsupported = container.querySelector('[data-view-id="v-unsupported"]')
    expect(findButton(unsupported, '滑块')).toBeUndefined()
    expect(unsupported.querySelector('[data-view-unsupported="odd"]').textContent).toBe(resolveMessage('zh', 'needsYou.viewReplyInChat'))
  })

  it('shows connector and secret requests without a secret input', async () => {
    const items = needsYouItems({
      inbox: {
        items: [
          { id: 'connector:r1', kind: 'connector', ref: 'r1', botId: 'b1', text: 'GitHub 连接' },
          { id: 'secret:r2', kind: 'secret', ref: 'r2', botId: 'b1', text: 'API Key' }
        ]
      },
      bots
    })
    const props = sheetProps({ items })
    await renderElement(h(NeedsYouSheet, props))
    const requests = [...container.querySelectorAll('[data-needs-you-request]')]
    expect(requests.map(node => node.getAttribute('data-needs-you-request'))).toEqual(['connector', 'secret'])
    expect(requests[0].textContent).toContain('GitHub 连接')
    expect(requests[1].textContent).toContain('API Key')
    for (const request of requests) {
      expect(request.querySelectorAll('input, textarea')).toHaveLength(0)
      expect(findButton(request, '去 Bot 设置处理')).toBeTruthy()
    }
    await click(findButton(requests[0], '去 Bot 设置处理'))
    expect(props.onOpenSettings).toHaveBeenCalledWith('b1')
    expect(props.onOpenBot).not.toHaveBeenCalled()
  })

  it('labels the request action as opening the Bot when no settings handler is provided', async () => {
    const items = needsYouItems({
      inbox: {
        items: [{ id: 'connector:r1', kind: 'connector', ref: 'r1', botId: 'b1', text: 'GitHub 连接' }]
      },
      bots
    })
    const props = sheetProps({ items, onOpenSettings: undefined })
    await renderElement(h(NeedsYouSheet, props))
    const request = container.querySelector('[data-needs-you-request="connector"]')
    expect(request.querySelector('[data-needs-you-request-action]').getAttribute('data-needs-you-request-action')).toBe('open')
    await click(findButton(request, resolveMessage('zh', 'needsYou.openBot')))
    expect(props.onOpenBot).toHaveBeenCalledWith('b1')
    expect(props.onOpenSettings).toBeUndefined()
  })

  it('shows the empty hint when there is nothing to handle', async () => {
    await renderElement(h(NeedsYouSheet, sheetProps({ items: [] })))
    const sheet = container.querySelector('[data-dsh-bots="needs-you"]')
    expect(sheet.textContent).toContain('现在没有需要你处理的事项')
  })
})

describe('sidebar needs-you badge', () => {
  it('shows a count badge and opens the NeedsYouSheet', async () => {
    const bot = bots[0]
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      mainBotId: 'b1',
      state: {
        questions: {
          'session-b1': { id: 'q1', question: '选范围', options: [{ label: '本月' }] }
        }
      }
    }))
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderElement(h(BotWorkspacesCollection, {
      mode: 'flat',
      query: '',
      searchPending: false,
      projects: () => null,
      items: [],
      store,
      sessions: { refresh: vi.fn(), list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      ui,
      runtime: { answerQuestion: vi.fn(), viewReply: vi.fn(), dismissQuestion: vi.fn(), dismissView: vi.fn() },
      t: zhT,
      locale: fakeLocale('zh'),
      usePanelInfo: selector => selector({ activePanelId: null })
    }))
    await flush()
    const badge = container.querySelector('[data-needs-you-count]')
    expect(badge).toBeTruthy()
    expect(badge.getAttribute('data-needs-you-count')).toBe('1')
    expect(badge.textContent).toContain('待你处理')
    expect(container.querySelector('[data-dsh-bots="needs-you"]')).toBeNull()
    await click(badge)
    const sheet = container.querySelector('[data-dsh-bots="needs-you"]')
    expect(sheet).toBeTruthy()
    expect(sheet.textContent).toContain('选范围')
  })

  it('hides the badge when nothing needs the user', async () => {
    const store = createFakeStore(snapshotFixture({ bots: [bots[0]], mainBotId: 'b1' }))
    await renderElement(h(BotWorkspacesCollection, {
      mode: 'flat',
      query: '',
      searchPending: false,
      projects: () => null,
      items: [],
      store,
      sessions: { refresh: vi.fn(), list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      runtime: {},
      t: zhT,
      locale: fakeLocale('zh'),
      usePanelInfo: selector => selector({ activePanelId: null })
    }))
    await flush()
    expect(container.querySelector('[data-needs-you-count]')).toBeNull()
  })
})

beforeAll(() => {
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bot:ui:build'], {
    cwd: projectRoot,
    stdio: 'pipe',
    timeout: 120_000
  })
})
