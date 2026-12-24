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

import { RoomInfoDialog } from '../packages/pengbao-desktop-bots/src/room-info.jsx'
import { GroupChatPage } from '../packages/pengbao-desktop-bots/src/group-chat.jsx'
import { createBotRuntime } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const room = {
  id: 'r1',
  name: '项目组',
  members: ['b1', 'b2'],
  admin: 'b1',
  mode: 'admin',
  workDir: '/work/proj',
  createdAt: 1
}

const bots = [
  { id: 'b1', name: '鹏宝', main: true, role: '主理 Bot' },
  { id: 'b2', name: '业务 Bot', role: '助手' },
  { id: 'b3', name: '外部 Bot', role: '外部' }
]

function createFakeRuntime(overrides = {}) {
  return {
    memoryView: vi.fn(async () => ({ entries: [], summary: null })),
    memoryAdd: vi.fn(async () => ({ entries: [], summary: null })),
    memoryForget: vi.fn(async () => ({ entries: [], summary: null })),
    memoryAsk: vi.fn(async () => ({ reply: '好的', view: { entries: [], summary: null } })),
    roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null })),
    send: vi.fn(async () => ({ ok: true })),
    stopRoomWork: vi.fn(async () => ({ ok: true })),
    stopMemberWork: vi.fn(async () => ({ ok: true })),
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
  vi.unstubAllGlobals()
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

async function typeInto(element, value) {
  expect(element, 'input target').toBeTruthy()
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await Promise.resolve()
  })
}

function tab(name) {
  return container.querySelector(`[data-room-info-tab="${name}"]`)
}

describe('RoomInfoDialog', () => {
  it('renders_members_and_folder', async () => {
    const runtime = createFakeRuntime()
    await renderElement(
      h(RoomInfoDialog, { room, bots, runtime, t: zhT, onClose: vi.fn(), now: 1700000000000 })
    )
    await flush()

    expect(tab('members').getAttribute('aria-selected')).toBe('true')
    const b1Row = container.querySelector('[data-member-id="b1"]')
    expect(b1Row).toBeTruthy()
    expect(b1Row.textContent).toContain('鹏宝')
    expect(b1Row.textContent).toContain('管理员')
    expect(b1Row.textContent).toContain('主理')
    const b2Row = container.querySelector('[data-member-id="b2"]')
    expect(b2Row).toBeTruthy()
    expect(b2Row.textContent).toContain('业务 Bot')
    expect(b2Row.textContent).not.toContain('管理员')
    expect(b2Row.textContent).not.toContain('主理')
    expect(container.querySelector('[data-member-id="b3"]')).toBeNull()
    expect(container.querySelector('[data-room-notice]')).toBeNull()

    await click(tab('directory'))
    await flush()
    expect(tab('directory').getAttribute('aria-selected')).toBe('true')
    expect(container.textContent).toContain('/work/proj')
    expect(container.textContent).toContain(resolveMessage('zh', 'room.folder.readonly'))
    expect(container.textContent).toContain('助手')

    await renderElement(
      h(RoomInfoDialog, {
        room: { ...room, workDir: '', notice: '每周五同步' },
        bots,
        runtime,
        t: zhT,
        onClose: vi.fn(),
        now: 1700000000000
      })
    )
    await flush()
    await click(tab('directory'))
    await flush()
    expect(container.textContent).toContain(resolveMessage('zh', 'room.folder.unset'))
    expect(container.textContent).not.toContain('/work/proj')
    expect(container.querySelector('[data-room-notice]').textContent).toContain('每周五同步')
  })

  it('memory_view_add_forget', async () => {
    const prefEntry = { text: '偏好中文', topic: '偏好', by: 'user', added: '2026-12-24', source: 'memory panel' }
    const addedEntry = { text: '记住用简体', topic: '偏好', by: 'user', added: '2026-12-24', source: 'memory panel' }
    const runtime = createFakeRuntime({
      memoryView: vi.fn(async () => ({
        entries: [prefEntry],
        summary: { text: '摘要' }
      })),
      memoryAdd: vi.fn(async () => ({ entries: [prefEntry, addedEntry], summary: { text: '摘要' } })),
      memoryForget: vi.fn(async () => ({ entries: [addedEntry], summary: null })),
      memoryAsk: vi.fn(async () => ({ reply: '好的', view: { entries: [addedEntry], summary: { text: '新摘要' } } }))
    })
    await renderElement(
      h(RoomInfoDialog, { room, bots, runtime, t: zhT, onClose: vi.fn(), now: 1700000000000 })
    )
    await flush()
    expect(runtime.memoryView).toHaveBeenCalledWith({ roomId: 'r1' })

    await click(tab('memory'))
    await flush()
    expect(container.textContent).toContain('摘要')
    expect(container.textContent).toContain('偏好中文')
    expect(container.textContent).toContain('偏好')
    expect(container.textContent).toContain('user')
    expect(container.textContent).toContain('2026-12-24')
    expect(container.textContent).toContain('memory panel')

    const addInput = container.querySelector('[data-field="memory-add"]')
    await typeInto(addInput, '记住用简体')
    await click(container.querySelector('[data-action="memory-add"]'))
    await flush()
    expect(runtime.memoryAdd).toHaveBeenCalledWith({ roomId: 'r1', text: '记住用简体' })
    expect(container.textContent).toContain('记住用简体')
    expect(container.querySelector('[data-field="memory-add"]').value).toBe('')

    const deleteButtons = container.querySelectorAll('[data-action="memory-delete"]')
    expect(deleteButtons.length).toBe(2)
    await click(deleteButtons[0])
    await flush()
    expect(runtime.memoryForget).toHaveBeenCalledWith({ roomId: 'r1', text: '偏好中文', topic: '偏好' })
    expect(container.textContent).not.toContain('偏好中文')

    const askInput = container.querySelector('[data-field="memory-ask"]')
    await typeInto(askInput, '群里用什么语言')
    await click(container.querySelector('[data-action="memory-ask"]'))
    await flush()
    expect(runtime.memoryAsk).toHaveBeenCalledWith({ roomId: 'r1', text: '群里用什么语言' })
    expect(container.textContent).toContain(resolveMessage('zh', 'room.memory.asked'))
  })

  it('memory_error_shows_retry', async () => {
    const runtime = createFakeRuntime({
      memoryView: vi.fn()
        .mockRejectedValueOnce(new Error('boom'))
        .mockResolvedValueOnce({
          entries: [{ text: '恢复后的记忆', topic: null, by: 'user', added: '2026-12-24' }],
          summary: null
        })
    })
    await renderElement(
      h(RoomInfoDialog, { room, bots, runtime, t: zhT, onClose: vi.fn(), now: 1700000000000 })
    )
    await flush()
    await click(tab('memory'))
    await flush()
    expect(container.querySelector('[role="alert"]')).toBeTruthy()
    expect(container.textContent).toContain(resolveMessage('zh', 'error.failed'))
    const retry = container.querySelector('[data-action="memory-retry"]')
    expect(retry).toBeTruthy()
    expect(retry.textContent).toContain(resolveMessage('zh', 'common.retry'))
    expect(runtime.memoryView).toHaveBeenCalledTimes(1)

    await click(retry)
    await flush()
    expect(runtime.memoryView).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain('恢复后的记忆')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('dialog_closes_and_switches_tabs', async () => {
    const onClose = vi.fn()
    const runtime = createFakeRuntime()
    await renderElement(
      h(RoomInfoDialog, { room, bots, runtime, t: zhT, onClose, now: 1700000000000 })
    )
    await flush()
    expect(container.querySelector('[data-dialog="room-info"]')).toBeTruthy()

    await click(tab('memory'))
    await flush()
    expect(tab('memory').getAttribute('aria-selected')).toBe('true')
    expect(tab('members').getAttribute('aria-selected')).toBe('false')
    expect(container.querySelector('[data-room-info-panel="memory"]')).toBeTruthy()

    await click(container.querySelector('[data-action="close-room-info"]'))
    expect(onClose).toHaveBeenCalledTimes(1)

    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('group_chat_topbar_opens_room_info', async () => {
    const runtime = createFakeRuntime()
    await renderElement(
      h(GroupChatPage, {
        room: { ...room, sessionId: 's-r1' },
        bots,
        store: undefined,
        runtime,
        t: zhT,
        onBack: vi.fn(),
        now: 1700000000000
      })
    )
    await flush()
    expect(container.querySelector('[data-dialog="room-info"]')).toBeNull()
    await click(container.querySelector('[data-action="room-info"]'))
    await flush()
    expect(container.querySelector('[data-dialog="room-info"]')).toBeTruthy()
    await click(container.querySelector('[data-action="close-room-info"]'))
    await flush()
    expect(container.querySelector('[data-dialog="room-info"]')).toBeNull()
  })
})

describe('bot runtime memory endpoints', () => {
  it('runtime_memory_endpoints_payload', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url, body: JSON.parse(init.body) })
      return { ok: true, status: 200, json: async () => ({ ok: true, value: { entries: [], summary: null } }) }
    })
    const runtime = createBotRuntime({ fetchImpl, baseUrl: '/api/bot' })

    await runtime.memoryView({ roomId: 'r1' })
    await runtime.memoryAdd({ roomId: 'r1', text: '记住用简体' })
    await runtime.memoryAdd({ roomId: 'r1', text: '偏好中文', topic: '偏好' })
    await runtime.memoryForget({ roomId: 'r1', text: '偏好中文' })
    await runtime.memoryForget({ roomId: 'r1', text: '偏好中文', topic: '偏好' })
    await runtime.memoryAsk({ roomId: 'r1', text: '群里用什么语言' })

    expect(calls.map(call => call.url)).toEqual(Array(6).fill('/api/bot'))
    expect(calls.map(call => call.body.endpoint)).toEqual([
      'memory-view',
      'memory-add',
      'memory-add',
      'memory-forget',
      'memory-forget',
      'memory-ask'
    ])
    expect(calls[0].body.payload).toEqual({ roomId: 'r1' })
    expect(calls[1].body.payload).toEqual({ roomId: 'r1', text: '记住用简体' })
    expect('topic' in calls[1].body.payload).toBe(false)
    expect(calls[2].body.payload).toEqual({ roomId: 'r1', text: '偏好中文', topic: '偏好' })
    expect(calls[3].body.payload).toEqual({ roomId: 'r1', text: '偏好中文' })
    expect('topic' in calls[3].body.payload).toBe(false)
    expect(calls[4].body.payload).toEqual({ roomId: 'r1', text: '偏好中文', topic: '偏好' })
    expect(calls[5].body.payload).toEqual({ roomId: 'r1', text: '群里用什么语言' })
  })
})