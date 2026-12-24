import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { CollabPanel } from '../packages/pengbao-desktop-bots/src/bot-collab.jsx'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function createFakeStore(initialSnapshot) {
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
    refreshWorks: vi.fn(async () => {})
  }
}

function collabSnapshot({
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

function detailFixture() {
  return {
    work: {
      workId: 'w1',
      workRef: 'W7',
      botId: 'b2',
      kind: 'room_work',
      status: 'done',
      title: '写简报',
      createdAt: 10,
      startedAt: 20,
      finishedAt: 50,
      updatedAt: 50
    },
    calls: [
      {
        callId: 'c1',
        parentWorkId: 'w1',
        callerBotId: 'b1',
        calleeBotId: 'b2',
        status: 'done',
        createdAt: 15,
        settledAt: 40
      }
    ],
    waits: [],
    inbox: []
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

async function renderCollab(props) {
  await act(async () => {
    root.render(h(CollabPanel, { t: zhT, ...props }))
  })
}

function auditButton(workId) {
  const row = container.querySelector(`[data-work-id="${workId}"]`)
  expect(row, `work row ${workId}`).toBeTruthy()
  return row.querySelector('[data-action="audit"]')
}

const bots = [
  { id: 'b1', name: '鹏宝' },
  { id: 'b2', name: '业务 Bot' }
]

describe('AuditDialog', () => {
  it('opens_loads_and_renders_events', async () => {
    const snapshot = collabSnapshot({
      bots,
      works: {
        status: 'ready',
        items: [
          {
            id: 'w1',
            ref: 'W7',
            botId: 'b2',
            title: '写简报',
            status: 'done',
            state: 'terminal',
            updatedAt: 50,
            finishedAt: 50
          }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { workDetail: vi.fn(async () => detailFixture()) }
    await renderCollab({ store, runtime, bots, rooms: [] })

    await click(auditButton('w1'))
    expect(runtime.workDetail).toHaveBeenCalledWith('w1')
    await flush()

    const dialog = container.querySelector('[data-dialog="audit"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain('#W7')
    expect(dialog.textContent).toContain('写简报')
    expect(dialog.textContent).toContain('业务 Bot')

    const rows = [...dialog.querySelectorAll('[data-audit-event]')]
    expect(rows.map(row => row.getAttribute('data-audit-event'))).toEqual([
      'delegated',
      'delegated',
      'started',
      'settled',
      'settled'
    ])
    expect(rows[0].textContent).toContain(zhT('audit.kind.delegated'))
    expect(rows[0].textContent).toContain('业务 Bot')
    expect(rows[1].textContent).toContain('鹏宝 委派给 业务 Bot')
    expect(rows[3].textContent).toContain(zhT('audit.kind.settled'))
    const time = rows[0].querySelector('[data-audit-time]')
    expect(time.textContent).toMatch(/\d{4}-\d{2}-\d{2}/)
    expect(time.textContent).toMatch(/\d{2}:\d{2}:\d{2}/)

    await click(dialog.querySelector('[data-action="close-audit"]'))
    expect(container.querySelector('[data-dialog="audit"]')).toBeNull()
  })

  it('loading_error_and_retry', async () => {
    const snapshot = collabSnapshot({
      bots,
      works: {
        status: 'ready',
        items: [
          {
            id: 'w1',
            ref: 'W7',
            botId: 'b2',
            title: '写简报',
            status: 'done',
            state: 'terminal',
            updatedAt: 50,
            finishedAt: 50
          }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      workDetail: vi
        .fn()
        .mockRejectedValueOnce(new BotRpcError('bot/not-found', 'Unknown work', 404))
        .mockResolvedValueOnce(detailFixture())
    }
    await renderCollab({ store, runtime, bots, rooms: [] })

    await click(auditButton('w1'))
    await flush()

    let dialog = container.querySelector('[data-dialog="audit"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain(zhT('error.notFound'))
    const retry = dialog.querySelector('[data-audit-retry]')
    expect(retry).toBeTruthy()
    expect(retry.textContent).toContain(zhT('common.retry'))

    await click(retry)
    await flush()
    expect(runtime.workDetail).toHaveBeenCalledTimes(2)
    dialog = container.querySelector('[data-dialog="audit"]')
    expect(dialog.querySelectorAll('[data-audit-event]').length).toBeGreaterThan(0)
  })

  it('escape_closes', async () => {
    const snapshot = collabSnapshot({
      bots,
      works: {
        status: 'ready',
        items: [
          {
            id: 'w1',
            ref: 'W7',
            botId: 'b2',
            title: '写简报',
            status: 'done',
            state: 'terminal',
            updatedAt: 50,
            finishedAt: 50
          }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = { workDetail: vi.fn(async () => detailFixture()) }
    await renderCollab({ store, runtime, bots, rooms: [] })

    await click(auditButton('w1'))
    await flush()
    expect(container.querySelector('[data-dialog="audit"]')).toBeTruthy()

    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(container.querySelector('[data-dialog="audit"]')).toBeNull()
  })

  it('unknown_bot_names_fall_back', async () => {
    const snapshot = collabSnapshot({
      bots: [],
      works: {
        status: 'ready',
        items: [
          {
            id: 'w1',
            ref: 'W7',
            botId: 'ghost',
            title: '神秘任务',
            status: 'done',
            state: 'terminal',
            updatedAt: 10,
            finishedAt: 10
          }
        ],
        calls: [],
        waiting: []
      }
    })
    const store = createFakeStore(snapshot)
    const runtime = {
      workDetail: vi.fn(async () => ({
        work: {
          workId: 'w1',
          workRef: 'W7',
          botId: 'ghost',
          kind: 'task',
          status: 'done',
          title: '神秘任务',
          createdAt: 1,
          finishedAt: 3
        },
        calls: [
          {
            callId: 'c1',
            callerBotId: 'ghost',
            calleeBotId: 'ghost2',
            status: 'done',
            createdAt: 2,
            settledAt: 3
          }
        ],
        waits: [],
        inbox: [{ id: 'n1', kind: 'note', at: 4, by: 'ghost', text: '来自未知 Bot' }]
      }))
    }
    await renderCollab({ store, runtime, bots: [], rooms: [] })

    await click(auditButton('w1'))
    await flush()

    const dialog = container.querySelector('[data-dialog="audit"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain('ghost')
    expect(dialog.textContent).toContain('ghost2')
    expect(dialog.textContent).toContain('来自未知 Bot')
  })
})