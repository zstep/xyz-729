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

import { GroupChatPage, RoomComposer } from '../packages/pengbao-desktop-bots/src/group-chat.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { draftKey } from '../packages/pengbao-desktop-bots/src/group-model.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const room = {
  id: 'r1',
  name: '项目组',
  sessionId: 's-r1',
  members: ['b1', 'b2'],
  admin: 'b1',
  mode: 'admin'
}

const bots = [
  { id: 'b1', name: '鹏宝', color: '#1f6feb' },
  { id: 'b2', name: '业务 Bot', color: '#2da44e' },
  { id: 'b3', name: '外部 Bot', color: '#bf8700' }
]

function snapshotOf({ bots: botList = bots, rooms = [room], work = {} } = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        bots: botList,
        rooms,
        work: { bots: {}, approvals: [], ...work }
      }
    }
  }
}

function createFakeStore(snapshot) {
  let current = snapshot
  const listeners = new Set()
  const feedListeners = new Set()
  return {
    getSnapshot: () => current,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setSnapshot(next) {
      current = typeof next === 'function' ? next(current) : next
      for (const listener of [...listeners]) listener()
    },
    onFeedEvent: vi.fn(listener => {
      feedListeners.add(listener)
      return () => feedListeners.delete(listener)
    }),
    emitFeed(event, data) {
      for (const listener of [...feedListeners]) listener(event, data)
    }
  }
}

function createFakeRuntime(overrides = {}) {
  return {
    roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null })),
    send: vi.fn(async () => ({ ok: true })),
    stopRoomWork: vi.fn(async () => ({ ok: true })),
    stopMemberWork: vi.fn(async () => ({ ok: true })),
    delegateWork: vi.fn(async () => ({ ok: true })),
    delegate_work: vi.fn(async () => ({ ok: true })),
    ...overrides
  }
}

function createMemoryStorage() {
  const data = new Map()
  return {
    data,
    getItem: key => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)) },
    removeItem: key => { data.delete(key) }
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
  vi.useRealTimers()
  if (root) {
    await act(async () => { root.unmount() })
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

async function typeInto(element, value, caret) {
  expect(element, 'textarea target').toBeTruthy()
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value').set
    setter.call(element, value)
    if (typeof caret === 'number') element.setSelectionRange(caret, caret)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
    await Promise.resolve()
  })
}

async function pressEnter(element) {
  expect(element, 'keydown target').toBeTruthy()
  await act(async () => {
    element.dispatchEvent(new dom.window.KeyboardEvent('keydown', {
      key: 'Enter',
      code: 'Enter',
      bubbles: true,
      cancelable: true
    }))
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

async function renderGroup(overrides = {}) {
  const props = {
    room,
    bots,
    store: createFakeStore(snapshotOf()),
    runtime: createFakeRuntime(),
    t: zhT,
    ...overrides
  }
  await act(async () => {
    root.render(h(GroupChatPage, props))
  })
  await flush()
  return props
}

describe('GroupChatPage', () => {
  it('loads_and_renders_user_bot_event_rows', async () => {
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: [
          { id: '1', kind: 'user', text: '大家好', time: 1 },
          { id: '2', kind: 'bot', botId: 'b2', name: '业务 Bot', text: '我来做', time: 2 },
          { id: '3', kind: 'event', event: 'group-changed', text: '业务 Bot 加入群聊', time: 3 }
        ],
        cursor: { part: 0, beforeSeq: 5 },
        running: false,
        speaking: null
      }))
    })
    await renderGroup({ runtime })

    expect(runtime.roomChat).toHaveBeenCalledWith({ roomId: 'r1' })
    expect(container.textContent).toContain('大家好')
    expect(container.textContent).toContain('业务 Bot')
    expect(container.textContent).toContain('我来做')
    expect(container.textContent).toContain('业务 Bot 加入群聊')
    const earlier = container.querySelector('[data-action="load-earlier"]')
    expect(earlier).toBeTruthy()
    expect(earlier.textContent).toContain('加载更早的消息')
    expect(container.querySelector('[data-event="group-changed"]')).toBeTruthy()
  })

  it('load_earlier_prepends_and_dedupes', async () => {
    const runtime = createFakeRuntime({
      roomChat: vi.fn()
        .mockImplementationOnce(async () => ({
          items: [{ id: '2', kind: 'user', text: '当前消息', time: 2 }],
          cursor: { part: 0, beforeSeq: 5 },
          running: false,
          speaking: null
        }))
        .mockImplementationOnce(async () => ({
          items: [
            { id: '1', kind: 'user', text: '旧消息', time: 1 },
            { id: '2', kind: 'user', text: '重复消息', time: 2 }
          ],
          cursor: null,
          running: false,
          speaking: null
        }))
    })
    await renderGroup({ runtime })

    await click(container.querySelector('[data-action="load-earlier"]'))
    expect(runtime.roomChat).toHaveBeenCalledTimes(2)
    expect(runtime.roomChat.mock.calls[1][0]).toEqual({
      roomId: 'r1',
      cursor: { part: 0, beforeSeq: 5 }
    })
    const ids = [...container.querySelectorAll('[data-msg-id]')].map(el => el.getAttribute('data-msg-id'))
    expect(ids).toEqual(['1', '2'])
    expect(container.textContent).toContain('旧消息')
    expect(container.querySelectorAll('[data-msg-id="2"]')).toHaveLength(1)
    expect(container.querySelector('[data-action="load-earlier"]')).toBeNull()
  })

  it('composer_sends_with_session_and_request_id_and_clears_draft', async () => {
    vi.stubGlobal('crypto', {
      randomUUID: vi.fn().mockReturnValueOnce('fixed-id').mockReturnValue('retry-id')
    })
    const storage = createMemoryStorage()
    let serverItems = []
    const send = vi.fn(async args => {
      serverItems = [
        ...serverItems,
        { id: args.requestId, kind: 'user', text: args.text, requestId: args.requestId, time: 5 }
      ]
      return { ok: true }
    })
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: serverItems,
        cursor: null,
        running: false,
        speaking: null
      })),
      send
    })
    const store = createFakeStore(snapshotOf())
    await renderGroup({ runtime, store, draftStorage: storage })

    let textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '帮我总结')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 220)) })
    expect(storage.getItem(draftKey('r1'))).toBe('帮我总结')

    await pressEnter(textarea)
    expect(runtime.send).toHaveBeenCalledTimes(1)
    expect(runtime.send.mock.calls[0][0]).toEqual({
      sessionId: 's-r1',
      text: '帮我总结',
      requestId: 'fixed-id'
    })
    expect(storage.getItem(draftKey('r1')) || '').toBe('')
    expect(container.textContent).toContain('帮我总结')
    expect(container.querySelector('[data-msg-kind="user"]')).toBeTruthy()

    runtime.send.mockRejectedValueOnce(new BotRpcError('bot/refused', 'refused', 403))
    textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '再试一次')
    await pressEnter(textarea)

    expect(runtime.send).toHaveBeenCalledTimes(2)
    const failedArgs = runtime.send.mock.calls[1][0]
    expect(failedArgs.text).toBe('再试一次')
    expect(failedArgs.requestId).toBe('retry-id')
    const retryButton = container.querySelector('[data-action="retry-send"]')
    expect(retryButton).toBeTruthy()
    expect(retryButton.textContent).toContain('重发')
    expect(container.querySelectorAll(`[data-msg-id="${failedArgs.requestId}"]`)).toHaveLength(1)

    runtime.send.mockImplementationOnce(async args => {
      serverItems = [
        ...serverItems,
        { id: args.requestId, kind: 'user', text: args.text, requestId: args.requestId, time: 6 }
      ]
      return { ok: true }
    })
    await click(retryButton)
    expect(runtime.send).toHaveBeenCalledTimes(3)
    expect(runtime.send.mock.calls[2][0]).toEqual(failedArgs)
    expect(container.querySelectorAll(`[data-msg-id="${failedArgs.requestId}"]`)).toHaveLength(1)
    expect(container.querySelector('[data-action="retry-send"]')).toBeNull()
    expect(container.querySelectorAll('[data-msg-kind="user"]')).toHaveLength(2)
  })

  it('mention_menu_lists_only_members_and_inserts_text', async () => {
    const memberRoom = { ...room, members: ['b1', 'b2'], admin: 'b1' }
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null }))
    })
    const store = createFakeStore(snapshotOf({ rooms: [memberRoom] }))
    await renderGroup({ runtime, store, room: memberRoom })

    const textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '@', 1)
    const menu = container.querySelector('[data-mention-menu]')
    expect(menu).toBeTruthy()
    const options = [...menu.querySelectorAll('[data-mention-id]')]
    expect(options.map(el => el.getAttribute('data-mention-id'))).toEqual(['b1', 'b2'])
    expect(menu.textContent).toContain('鹏宝')
    expect(menu.textContent).toContain('业务 Bot')
    expect(menu.textContent).not.toContain('外部 Bot')

    await click(options[1])
    expect(textarea.value).toBe('@业务 Bot ')
    await pressEnter(textarea)
    expect(runtime.send).toHaveBeenCalledTimes(1)
    expect(runtime.send.mock.calls[0][0].text).toBe('@业务 Bot')
    expect(runtime.delegateWork).not.toHaveBeenCalled()
    expect(runtime.delegate_work).not.toHaveBeenCalled()
  })

  it('mention_with_query_replaces_typed_query', async () => {
    const memberRoom = { ...room, members: ['b1', 'b2'], admin: 'b1' }
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null }))
    })
    const store = createFakeStore(snapshotOf({ rooms: [memberRoom] }))
    await renderGroup({ runtime, store, room: memberRoom })

    const textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '请 @业', 4)
    const menu = container.querySelector('[data-mention-menu]')
    expect(menu).toBeTruthy()
    await click(menu.querySelector('[data-mention-id="b2"]'))
    expect(textarea.value).toBe('请 @业务 Bot ')

    await typeInto(textarea, '@业', 2)
    const menuAfter = container.querySelector('[data-mention-menu]')
    expect(menuAfter).toBeTruthy()
    await click(menuAfter.querySelector('[data-mention-id="b2"]'))
    expect(textarea.value).toBe('@业务 Bot ')
  })

  it('mention_menu_enter_selects_first_candidate', async () => {
    const memberRoom = { ...room, members: ['b1', 'b2'], admin: 'b1' }
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null }))
    })
    const store = createFakeStore(snapshotOf({ rooms: [memberRoom] }))
    await renderGroup({ runtime, store, room: memberRoom })

    const textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '@业', 2)
    await pressEnter(textarea)
    expect(textarea.value).toBe('@业务 Bot ')
    expect(runtime.send).not.toHaveBeenCalled()
  })

  it('user_attachment_names_from_file_and_image_refs', async () => {
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: [
          {
            id: 'u1',
            kind: 'user',
            text: '',
            time: 1,
            fileRefs: [{ name: '会议纪要.pdf' }, 'plain.txt'],
            imageRefs: [{ name: '现场.png' }]
          },
          { id: 'u2', kind: 'user', text: '看看', time: 2, files: [{ name: 'bot-style.doc' }] }
        ],
        cursor: null,
        running: false,
        speaking: null
      }))
    })
    await renderGroup({ runtime })
    const names = [...container.querySelectorAll('[data-msg-file]')].map(el => el.textContent)
    expect(names).toEqual(['会议纪要.pdf', 'plain.txt', '现场.png', 'bot-style.doc'])
  })

  it('cross_part_messages_with_same_id_stay_distinct', async () => {
    const roomChat = vi.fn()
      .mockImplementationOnce(async () => ({
        items: [{ id: '1', sessionId: 's-a', kind: 'user', text: 'A1', time: 1 }],
        cursor: { part: 1 },
        running: false,
        speaking: null
      }))
      .mockImplementationOnce(async () => ({
        items: [{ id: '1', sessionId: 's-b', kind: 'user', text: 'B1', time: 0 }],
        cursor: null,
        running: false,
        speaking: null
      }))
      .mockImplementationOnce(async () => ({
        items: [{ id: '1', sessionId: 's-a', kind: 'user', text: 'A1', time: 1 }],
        cursor: { part: 1 },
        running: false,
        speaking: null
      }))
    const runtime = createFakeRuntime({ roomChat })
    const store = createFakeStore(snapshotOf())
    await renderGroup({ runtime, store })

    await click(container.querySelector('[data-action="load-earlier"]'))
    let rows = [...container.querySelectorAll('[data-msg-kind="user"]')]
    expect(rows).toHaveLength(2)
    expect(rows.map(row => row.getAttribute('data-msg-key'))).toEqual(['s-b:1', 's-a:1'])
    expect(container.textContent).toContain('B1')
    expect(container.textContent).toContain('A1')

    store.emitFeed('room', { roomId: 'r1' })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 240)) })
    rows = [...container.querySelectorAll('[data-msg-kind="user"]')]
    expect(rows).toHaveLength(2)
    expect(rows.map(row => row.getAttribute('data-msg-key'))).toEqual(['s-b:1', 's-a:1'])
  })

  it('resend_keeps_newer_draft_text', async () => {
    vi.stubGlobal('crypto', { randomUUID: vi.fn(() => 'retry-id') })
    const storage = createMemoryStorage()
    let serverItems = []
    let attempt = 0
    const send = vi.fn(async args => {
      attempt += 1
      if (attempt === 1) throw new BotRpcError('bot/refused', 'refused', 403)
      serverItems = [{ id: args.requestId, kind: 'user', text: args.text, requestId: args.requestId, time: 5 }]
      return { ok: true }
    })
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({ items: serverItems, cursor: null, running: false, speaking: null })),
      send
    })
    await renderGroup({ runtime, store: createFakeStore(snapshotOf()), draftStorage: storage })

    let textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '旧消息')
    await pressEnter(textarea)
    const retryButton = container.querySelector('[data-action="retry-send"]')
    expect(retryButton).toBeTruthy()

    textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '新草稿')
    await click(retryButton)
    expect(runtime.send).toHaveBeenCalledTimes(2)
    expect(container.querySelector('[data-role="room-composer"]').value).toBe('新草稿')
  })

  it('draft_is_flushed_when_switching_rooms', async () => {
    const storage = createMemoryStorage()
    const roomTwo = { ...room, id: 'r2', name: '第二群' }
    await act(async () => {
      root.render(h(RoomComposer, {
        room,
        bots,
        t: zhT,
        onSend: vi.fn(async () => {}),
        draftStorage: storage
      }))
    })
    await flush()
    const textarea = container.querySelector('[data-role="room-composer"]')
    await typeInto(textarea, '未发送草稿')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)) })
    await act(async () => {
      root.render(h(RoomComposer, {
        room: roomTwo,
        bots,
        t: zhT,
        onSend: vi.fn(async () => {}),
        draftStorage: storage
      }))
    })
    await flush()
    expect(storage.getItem(draftKey('r1'))).toBe('未发送草稿')
  })

  it('shows_progress_and_stop_controls', async () => {
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: [],
        cursor: null,
        running: true,
        speaking: 'b2'
      }))
    })
    const store = createFakeStore(snapshotOf({
      work: { rooms: { r1: [{ botId: 'b2', tool: '读取文件' }] } }
    }))
    await renderGroup({ runtime, store })

    expect(container.textContent).toContain('业务 Bot 正在回复…')
    expect(container.textContent).toContain('读取文件')
    const stopMember = container.querySelector('[data-action="stop-member"]')
    expect(stopMember).toBeTruthy()
    expect(stopMember.textContent).toContain('停止业务 Bot')
    await click(stopMember)
    expect(runtime.stopMemberWork).toHaveBeenCalledWith({ roomId: 'r1', botId: 'b2' })

    const stopRoom = container.querySelector('[data-action="stop-room"]')
    expect(stopRoom).toBeTruthy()
    expect(stopRoom.textContent).toContain('停止群聊')
    await click(stopRoom)
    expect(runtime.stopRoomWork).toHaveBeenCalledWith('r1')

    await act(async () => { root.render(null) })
    const idleRuntime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: [],
        cursor: null,
        running: false,
        speaking: null
      }))
    })
    await renderGroup({
      runtime: idleRuntime,
      store: createFakeStore(snapshotOf())
    })
    expect(container.querySelector('[data-action="stop-member"]')).toBeNull()
    expect(container.querySelector('[data-action="stop-room"]')).toBeNull()
  })

  it('refresh_on_room_feed_event_debounced', async () => {
    const roomChat = vi.fn(async () => ({
      items: [{ id: '1', kind: 'user', text: 'hi', time: 1 }],
      cursor: null,
      running: false,
      speaking: null
    }))
    const runtime = createFakeRuntime({ roomChat })
    const store = createFakeStore(snapshotOf())
    await renderGroup({ runtime, store })
    await flush()
    expect(roomChat).toHaveBeenCalledTimes(1)

    const listener = store.onFeedEvent.mock.calls[0][0]
    expect(typeof listener).toBe('function')

    vi.useFakeTimers()
    await act(async () => {
      listener('room', { roomId: 'r1' })
      listener('room', { roomId: 'r1' })
      vi.advanceTimersByTime(199)
      await Promise.resolve()
    })
    expect(roomChat).toHaveBeenCalledTimes(1)
    await act(async () => {
      vi.advanceTimersByTime(1)
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(roomChat).toHaveBeenCalledTimes(2)

    await act(async () => { root.unmount() })
    root = null
    vi.useRealTimers()
    listener('room', { roomId: 'r1' })
    await new Promise(resolve => setTimeout(resolve, 240))
    expect(roomChat).toHaveBeenCalledTimes(2)
  })

  it('unknown_bot_name_is_placeholder', async () => {
    const runtime = createFakeRuntime({
      roomChat: vi.fn(async () => ({
        items: [{ id: 'm1', kind: 'bot', botId: 'ghost', text: '你好', time: 1 }],
        cursor: null,
        running: false,
        speaking: null
      }))
    })
    await renderGroup({ runtime })
    expect(container.textContent).toContain('未知成员')
    expect(container.textContent).toContain('你好')
  })
})