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

import { TaskOverview } from '../packages/pengbao-desktop-bots/src/task-overview.jsx'
import { BotHomePage } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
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
    bind: () => (key, params) => resolveMessage(snapshot.active, key, params)
  }
}

function fakeSessions(initialList = { ids: [], byId: {} }) {
  const listeners = new Set()
  const current = initialList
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
  return {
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
    refreshCatalog: vi.fn(async () => {}),
    answerApproval: vi.fn(async () => ({})),
    ...extras
  }
}

function overviewSnapshot({
  bots = [],
  rooms = [],
  state = {},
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
        work: { bots: {}, approvals: [] },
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

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function renderOverview(props) {
  await act(async () => {
    root.render(h(TaskOverview, { t: zhT, now: 10_000, ...props }))
  })
}

function openRows() {
  return [...container.querySelectorAll('[data-task-overview="open"] [data-task-row]')]
}

function recentRows() {
  return [...container.querySelectorAll('[data-task-overview="recent"] [data-task-row]')]
}

function rowFor(text) {
  return [...container.querySelectorAll('[data-task-row]')]
    .find(row => (row.textContent || '').includes(text))
}

describe('TaskOverview', () => {
  it('renders_open_tasks_from_rooms_and_works', async () => {
    const bots = [
      { id: 'b1', name: '鹏宝' },
      { id: 'b2', name: '业务 Bot' }
    ]
    const room = {
      id: 'r1',
      name: '项目组',
      admin: 'b1',
      goal: { id: 'g1', title: '季度目标', status: 'active', updatedAt: 1000, stages: [] },
      tasks: {
        t1: { id: 't1', botId: 'b2', status: 'review', goal: '写简报', updatedAt: 2000 }
      },
      todos: [{ id: 'd1', text: '整理资料', done: false, updatedAt: 3000 }]
    }
    const works = {
      status: 'ready',
      items: [
        { id: 'w1', ref: 'W7', botId: 'b2', title: '调研', status: 'running', state: 'active', updatedAt: 4000 }
      ],
      calls: [],
      waiting: []
    }
    const store = createFakeStore(overviewSnapshot({ bots, rooms: [room], works }))
    const onOpenRoom = vi.fn()
    const onOpenBot = vi.fn()
    const onNewGroup = vi.fn()
    await renderOverview({ store, bots, rooms: [room], onOpenRoom, onOpenBot, onNewGroup })

    expect(container.querySelector('[data-dsh-bots="tasks"]')).toBeTruthy()
    expect(container.querySelector('[data-dsh-bots="tasks"]').textContent).toContain(zhT('tasks.title'))
    const rows = openRows()
    expect(rows).toHaveLength(4)
    const allText = rows.map(row => row.textContent).join('\n')
    expect(allText).toContain('进行中')
    expect(allText).toContain('等你决定')
    expect(allText).toContain('计划中')
    expect(allText).toContain('季度目标')
    expect(allText).toContain('写简报')
    expect(allText).toContain('整理资料')
    expect(allText).toContain('#W7')
    expect(allText).toContain('项目组 · 鹏宝')

    const runningChip = container.querySelector('[data-task-count="running"]')
    expect(runningChip?.textContent).toContain('进行中')
    expect(runningChip?.textContent).toContain('2')
    const needsChip = container.querySelector('[data-task-count="needs_you"]')
    expect(needsChip?.textContent).toContain('等你决定')
    expect(needsChip?.textContent).toContain('1')
    const plannedChip = container.querySelector('[data-task-count="planned"]')
    expect(plannedChip?.textContent).toContain('计划中')
    expect(plannedChip?.textContent).toContain('1')
    expect(container.querySelector('[data-task-count="done"]')).toBeNull()
    expect(container.querySelector('[data-task-count="cancelled"]')).toBeNull()
    expect(container.querySelector('[data-task-count="waiting_external"]')).toBeNull()

    const taskGroup = container.querySelector('[data-task-source-group="tasks"]')
    expect(taskGroup).toBeTruthy()
    expect(taskGroup.textContent).toContain('任务')
    expect(taskGroup.querySelector('[data-task-source-count="tasks:running"]')?.textContent).toContain('进行中 1')
    expect(taskGroup.querySelector('[data-task-source-count="tasks:needs_you"]')?.textContent).toContain('等你决定 1')
    expect(taskGroup.querySelector('[data-task-source-count="tasks:planned"]')?.textContent).toContain('计划中 1')
    const workGroup = container.querySelector('[data-task-source-group="works"]')
    expect(workGroup).toBeTruthy()
    expect(workGroup.textContent).toContain('委派')
    expect(workGroup.querySelector('[data-task-source-count="works:running"]')?.textContent).toContain('进行中 1')
    expect(workGroup.querySelector('[data-task-source-count="works:needs_you"]')).toBeNull()

    const goalRow = rowFor('季度目标')
    expect(goalRow.textContent).toContain('项目组 · 鹏宝')
    await click(goalRow.querySelector('button'))
    expect(onOpenRoom).toHaveBeenCalledWith('r1')

    const workRow = rowFor('#W7')
    await click(workRow.querySelector('button'))
    expect(onOpenBot).toHaveBeenCalledWith('b2')
  })

  it('unlinked_task_and_work_stay_separate_rows', async () => {
    const bots = [
      { id: 'b1', name: '鹏宝' },
      { id: 'b2', name: '业务 Bot' }
    ]
    // Real host tasks carry no workRef, so a group task and a work for the same
    // room/bot are both shown and counted in their own source groups.
    const room = {
      id: 'r1',
      name: '项目组',
      tasks: {
        t1: { id: 't1', botId: 'b2', status: 'active', goal: '写简报', updatedAt: 2000 }
      }
    }
    const works = {
      status: 'ready',
      items: [
        { id: 'w1', ref: 'W7', botId: 'b2', title: '调研', status: 'running', state: 'active', roomId: 'r1', updatedAt: 3000 }
      ],
      calls: [],
      waiting: []
    }
    const store = createFakeStore(overviewSnapshot({ bots, rooms: [room], works }))
    await renderOverview({ store, bots, rooms: [room] })

    const rows = openRows()
    expect(rows).toHaveLength(2)
    const text = rows.map(row => row.textContent).join('\n')
    expect(text).toContain('写简报')
    expect(text).toContain('#W7')
    expect(text).toContain('调研')
    const taskGroup = container.querySelector('[data-task-source-group="tasks"]')
    expect(taskGroup.querySelector('[data-task-source-count="tasks:running"]')?.textContent).toContain('进行中 1')
    const workGroup = container.querySelector('[data-task-source-group="works"]')
    expect(workGroup.querySelector('[data-task-source-count="works:running"]')?.textContent).toContain('进行中 1')
    expect(container.querySelector('[data-task-count="running"]')?.textContent).toContain('进行中 2')
  })

  it('recent_collapsed_by_default_and_toggles', async () => {
    const bots = [
      { id: 'b1', name: '鹏宝' },
      { id: 'b2', name: '业务 Bot' }
    ]
    const room = {
      id: 'r1',
      name: '项目组',
      tasks: {
        t2: { id: 't2', botId: 'b1', status: 'done', goal: '已完成任务', updatedAt: 100 }
      }
    }
    const works = {
      status: 'ready',
      items: [
        { id: 'w2', ref: 'W8', botId: 'b2', title: '已停止工作', status: 'stopped', state: 'terminal', updatedAt: 200 }
      ],
      calls: [],
      waiting: []
    }
    const store = createFakeStore(overviewSnapshot({ bots, rooms: [room], works }))
    await renderOverview({ store, bots, rooms: [room] })

    expect(openRows()).toHaveLength(0)
    const recent = container.querySelector('[data-task-overview="recent"]')
    expect(recent).toBeTruthy()
    expect(recentRows()).toHaveLength(0)
    const toggle = recent.querySelector('[data-task-recent-toggle]')
    expect(toggle.textContent).toContain('最近完成')

    await click(toggle)
    const rows = recentRows()
    expect(rows).toHaveLength(2)
    expect(rows.map(row => row.textContent).join('\n')).toContain('已完成任务')
    expect(rows.map(row => row.textContent).join('\n')).toContain('#W8')

    await click(recent.querySelector('[data-task-recent-toggle]'))
    expect(recentRows()).toHaveLength(0)
  })

  it('empty_state_guides_to_group_creation', async () => {
    const twoBots = [{ id: 'b1', name: '鹏宝' }, { id: 'b2', name: '业务 Bot' }]
    const store = createFakeStore(overviewSnapshot({ bots: twoBots }))
    const onNewGroup = vi.fn()
    await renderOverview({ store, bots: twoBots, rooms: [], onNewGroup })

    const section = container.querySelector('[data-dsh-bots="tasks"]')
    expect(section.textContent).toContain(zhT('tasks.empty'))
    const button = section.querySelector('[data-action="new-group-goal"]')
    expect(button).toBeTruthy()
    expect(button.textContent).toContain('为长期目标建群聊')
    expect(button.disabled).toBe(false)
    expect(section.textContent).not.toContain('至少需要 2 个 Bot')
    await click(button)
    expect(onNewGroup).toHaveBeenCalledTimes(1)

    const single = [{ id: 'b1', name: '鹏宝' }]
    const storeOne = createFakeStore(overviewSnapshot({ bots: single }))
    const onNewGroupOne = vi.fn()
    await renderOverview({ store: storeOne, bots: single, rooms: [], onNewGroup: onNewGroupOne })
    const disabled = container.querySelector('[data-action="new-group-goal"]')
    expect(disabled.disabled).toBe(true)
    expect(container.querySelector('[data-dsh-bots="tasks"]').textContent).toContain('至少需要 2 个 Bot')
    await click(disabled)
    expect(onNewGroupOne).not.toHaveBeenCalled()
  })

  it('works_error_shows_retry', async () => {
    const works = {
      status: 'error',
      items: [],
      calls: [],
      waiting: [],
      error: 'boom',
      errorStatus: 500,
      errorCode: 'bot/error'
    }
    const store = createFakeStore(overviewSnapshot({ works }))
    await renderOverview({ store, bots: [], rooms: [] })

    const errorBox = container.querySelector('[data-task-overview-error]')
    expect(errorBox).toBeTruthy()
    expect(errorBox.querySelector('[role="alert"]').textContent.trim()).not.toBe('')
    const retry = errorBox.querySelector('[data-task-overview-retry]')
    expect(retry.textContent).toContain('重试')
    expect(container.querySelector('[data-task-overview-empty]')).toBeNull()
    await click(retry)
    expect(store.refreshWorks).toHaveBeenCalledTimes(1)
  })

  it('home_renders_task_overview_section', async () => {
    const bots = [
      { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' },
      { id: 'b2', name: '业务 Bot', sessionId: 'session-b2' }
    ]
    const room = {
      id: 'r1',
      name: '项目组',
      admin: 'b1',
      tasks: {
        t1: { id: 't1', botId: 'b2', status: 'active', goal: '首页总览任务', updatedAt: 1000 }
      }
    }
    const works = {
      status: 'ready',
      items: [
        { id: 'w1', ref: 'W9', botId: 'b2', title: '跨 Bot 工作', status: 'running', state: 'active', updatedAt: 2000 }
      ],
      calls: [],
      waiting: []
    }
    const store = createFakeStore(overviewSnapshot({ bots, rooms: [room], works }))
    await act(async () => {
      root.render(h(BotHomePage, {
        store,
        api: {},
        runtime: { avatar: vi.fn(async () => null), answerApproval: vi.fn(async () => ({})) },
        sessions: fakeSessions(),
        ui: { openSession: vi.fn(), startSession: vi.fn() },
        locale: fakeLocale('zh'),
        t: zhT,
        onOpenRoom: vi.fn(),
        onNewGroup: vi.fn()
      }))
    })

    const section = container.querySelector('[data-dsh-bots="tasks"]')
    expect(section).toBeTruthy()
    expect(section.textContent).toContain(zhT('tasks.title'))
    expect(section.textContent).toContain('首页总览任务')
    expect(section.textContent).toContain('#W9')
    expect(container.querySelector('[data-bot-card="b1"]')).toBeTruthy()
    expect(container.querySelector('[data-dsh-bots="collab"]')).toBeTruthy()
  })
})
