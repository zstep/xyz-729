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

import {
  CreateRoomDialog,
  RoomSettingsDialog,
  defaultAdminFor,
  roomPatchOf,
  validateRoomDraft
} from '../packages/pengbao-desktop-bots/src/group-admin.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { createBotGroupNav } from '../packages/pengbao-desktop-bots/src/bot-group-nav.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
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

const bots = [
  botFixture({ id: 'b1', name: '鹏宝', role: '主理 Bot' }),
  botFixture({ id: 'b2', name: '业务 Bot', role: '助手' }),
  botFixture({ id: 'b3', name: '分析 Bot', role: '助手' }),
  botFixture({ id: 'bp', name: '私有 Bot', role: '助手', private: true })
]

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

async function setValue(element, value, eventName = 'input') {
  expect(element, 'input target').toBeTruthy()
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : element.tagName === 'SELECT'
      ? dom.window.HTMLSelectElement.prototype
      : dom.window.HTMLInputElement.prototype
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event(eventName, { bubbles: true }))
    await Promise.resolve()
  })
}

function memberBox(id) {
  return container.querySelector(`[data-member-id="${id}"] input[type="checkbox"]`)
}

describe('group admin draft helpers', () => {
  it('validate_room_draft_rules', () => {
    const all = [
      ...Array.from({ length: 13 }, (_, index) => botFixture({ id: `b${index + 1}`, name: `Bot ${index + 1}` }))
    ]
    const privateBot = botFixture({ id: 'bp', name: '私有 Bot', private: true })
    const hiddenBot = botFixture({ id: 'bv', name: '隐藏 Bot', visibility: 'private' })

    expect(validateRoomDraft({ members: ['b1'], bots: all, admin: 'b1' })).toEqual({ ok: false, reason: 'too_few' })
    expect(validateRoomDraft({ members: [], bots: all })).toEqual({ ok: false, reason: 'too_few' })
    expect(validateRoomDraft({
      members: Array.from({ length: 13 }, (_, index) => `b${index + 1}`),
      bots: all,
      admin: 'b1'
    })).toEqual({ ok: false, reason: 'too_many' })
    expect(validateRoomDraft({ members: ['b1', 'b2'], bots: all, admin: 'b3' }))
      .toEqual({ ok: false, reason: 'admin_not_member' })
    expect(validateRoomDraft({ members: ['b1', 'bp'], bots: [...all, privateBot] }))
      .toEqual({ ok: false, reason: 'private_member' })
    expect(validateRoomDraft({ members: ['b1', 'bv'], bots: [...all, hiddenBot] }))
      .toEqual({ ok: false, reason: 'private_member' })
    expect(validateRoomDraft({ members: ['b1', 'b2'], bots: all, admin: 'b2' })).toEqual({ ok: true })
    expect(validateRoomDraft({ members: ['b1', 'b1', 'b2'], bots: all })).toEqual({ ok: true })
    expect(validateRoomDraft({
      members: Array.from({ length: 12 }, (_, index) => `b${index + 1}`),
      bots: all,
      admin: null
    })).toEqual({ ok: true })
  })

  it('default_admin_prefers_main_and_room_patch_is_minimal', () => {
    const members = ['b1', 'b2', 'b3']
    expect(defaultAdminFor({ members, bots, mainBotId: 'b1' })).toBe('b1')
    expect(defaultAdminFor({ members: ['b2', 'b3'], bots, mainBotId: 'b1' })).toBeNull()
    expect(defaultAdminFor({ members: ['b1'], bots, mainBotId: null })).toBeNull()

    const room = {
      id: 'r1',
      name: '项目组',
      notice: '公告',
      mode: 'admin',
      admin: 'b1',
      members: ['b1', 'b2']
    }

    expect(roomPatchOf({
      room,
      name: '项目组',
      notice: '公告',
      mode: 'admin',
      admin: null,
      members: ['b1', 'b2'],
      bots
    })).toEqual({ id: 'r1', admin: '', add: [], remove: [] })

    expect(roomPatchOf({
      room,
      name: '项目组',
      notice: '公告',
      mode: 'admin',
      admin: 'b1',
      members: ['b1', 'b3'],
      bots
    })).toEqual({ id: 'r1', add: ['b3'], remove: ['b2'] })

    expect(roomPatchOf({
      room,
      name: '新群名',
      notice: '新公告',
      mode: 'everyone',
      admin: 'b3',
      members: ['b1', 'b3'],
      bots
    })).toEqual({
      id: 'r1',
      name: '新群名',
      notice: '新公告',
      mode: 'everyone',
      admin: 'b3',
      add: ['b3'],
      remove: ['b2']
    })
  })
})

describe('create room dialog', () => {
  it('create_room_dialog_validates_and_submits', async () => {
    const onCreate = vi.fn(async () => ({ id: 'r-new' }))
    const onClose = vi.fn()
    await renderElement(h(CreateRoomDialog, {
      bots,
      mainBotId: 'b1',
      t: zhT,
      onClose,
      onCreate
    }))
    await flush()

    expect(container.querySelector('[data-dialog="create-room"]')).toBeTruthy()

    const submit = () => container.querySelector('[data-action="submit-room"]')
    expect(submit().disabled).toBe(true)
    expect(container.textContent).toContain('至少 2 个')

    const privateBox = memberBox('bp')
    expect(privateBox).toBeTruthy()
    expect(privateBox.disabled).toBe(true)
    await click(privateBox)
    expect(privateBox.checked).toBe(false)

    await click(memberBox('b1'))
    await flush()
    expect(submit().disabled).toBe(true)
    expect(container.textContent).toContain('至少 2 个')

    await click(memberBox('b2'))
    await setValue(container.querySelector('[data-field="name"]'), '项目组')
    await setValue(container.querySelector('[data-field="mode"]'), 'everyone', 'change')
    const greet = container.querySelector('[data-field="greet"]')
    expect(greet.checked).toBe(true)
    await click(greet)
    await flush()

    expect(submit().disabled).toBe(false)
    await click(submit())
    await flush()

    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(onCreate).toHaveBeenCalledWith({
      members: ['b1', 'b2'],
      name: '项目组',
      admin: 'b1',
      mode: 'everyone',
      notice: '',
      greet: false
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('create_room_error_shows_message', async () => {
    const onCreate = vi.fn(async () => {
      throw new BotRpcError('bot/invalid', 'A group chat needs at least two Bots')
    })
    const onClose = vi.fn()
    await renderElement(h(CreateRoomDialog, {
      bots,
      mainBotId: 'b1',
      t: zhT,
      onClose,
      onCreate
    }))
    await flush()

    await click(memberBox('b1'))
    await click(memberBox('b2'))
    await click(container.querySelector('[data-action="submit-room"]'))
    await flush()

    expect(onCreate).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-dialog="create-room"]')).toBeTruthy()
    const error = container.querySelector('[data-dialog-error]')
    expect(error).toBeTruthy()
    expect(error.textContent).toContain('A group chat needs at least two Bots')
    expect(onClose).not.toHaveBeenCalled()
  })
})

describe('room settings dialog', () => {
  const room = {
    id: 'r1',
    name: '项目组',
    notice: '',
    mode: 'admin',
    admin: 'b1',
    members: ['b1', 'b2'],
    workDir: '/work/proj'
  }

  it('room_settings_removes_admin_requires_reassign', async () => {
    const onSave = vi.fn(async () => {})
    const onClose = vi.fn()
    const onDelete = vi.fn(async () => {})
    await renderElement(h(RoomSettingsDialog, {
      room,
      bots,
      t: zhT,
      onClose,
      onSave,
      onDelete
    }))
    await flush()

    expect(container.querySelector('[data-dialog="room-settings"]')).toBeTruthy()
    const workDir = container.querySelector('[data-field="workDir"]')
    expect(workDir.value).toBe('/work/proj')
    expect(workDir.readOnly).toBe(true)
    expect(container.textContent).toContain('群文件夹由电脑端设置')

    const save = () => container.querySelector('[data-action="save-room"]')
    expect(save().disabled).toBe(false)

    await click(memberBox('b1'))
    await click(memberBox('b3'))
    await flush()
    expect(save().disabled).toBe(true)
    expect(container.querySelector('[data-dialog-error]').textContent).toContain('新管理员')

    await setValue(container.querySelector('[data-field="admin"]'), 'b2', 'change')
    await flush()
    expect(save().disabled).toBe(false)

    await click(save())
    await flush()
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenCalledWith({
      id: 'r1',
      admin: 'b2',
      add: ['b3'],
      remove: ['b1']
    })
  })

  it('delete_room_requires_confirmation', async () => {
    const onSave = vi.fn(async () => {})
    const onClose = vi.fn()
    const onDelete = vi.fn(async () => {})
    await renderElement(h(RoomSettingsDialog, {
      room,
      bots,
      t: zhT,
      onClose,
      onSave,
      onDelete
    }))
    await flush()

    await click(container.querySelector('[data-action="delete-room"]'))
    await flush()
    expect(container.querySelector('[data-delete-confirm]')).toBeTruthy()
    expect(onDelete).not.toHaveBeenCalled()

    await click(container.querySelector('[data-action="cancel-delete"]'))
    await flush()
    expect(container.querySelector('[data-delete-confirm]')).toBeNull()
    expect(onDelete).not.toHaveBeenCalled()

    await click(container.querySelector('[data-action="delete-room"]'))
    await flush()
    await click(container.querySelector('[data-action="confirm-delete"]'))
    await flush()
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledWith('r1')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('home new group entry', () => {
  function createFakeStore(snapshot) {
    return {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      botSessionMap() {
        const botList = snapshot.bots?.value?.bots ?? []
        return buildBotSessionMap({ bots: botList, mappings: snapshot.desktop?.sessions ?? {} })
      },
      refreshBots: vi.fn(async () => {}),
      refreshDesktop: vi.fn(async () => {})
    }
  }

  function shellProps(botList, extras = {}) {
    const { rooms = [], runtime, groupNav } = extras
    return {
      store: createFakeStore({
        bots: {
          status: 'ready',
          value: {
            revision: 1,
            mainBotId: 'b1',
            mainBotIds: ['b1'],
            bots: botList,
            work: { bots: {}, approvals: [] },
            rooms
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
      }),
      api: {},
      runtime: runtime ?? { avatar: vi.fn(async () => null) },
      sessions: { refresh: vi.fn(async () => {}), list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: { getSnapshot: () => ({ active: 'zh', revision: 0 }), subscribe: () => () => {} },
      t: zhT,
      groupNav: groupNav ?? createBotGroupNav()
    }
  }

  it('home_new_group_button_opens_dialog', async () => {
    const two = [botFixture({ id: 'b1' }), botFixture({ id: 'b2', name: '业务 Bot' })]
    await renderElement(h(BotsShell, shellProps(two)))
    await flush()

    const trigger = container.querySelector('[data-action="new-group"]')
    expect(trigger).toBeTruthy()
    expect(trigger.disabled).toBe(false)
    await click(trigger)
    await flush()

    expect(container.querySelector('[data-dialog="create-room"]')).toBeTruthy()
    await click(container.querySelector('[data-action="cancel-room"]'))
    await flush()
    expect(container.querySelector('[data-dialog="create-room"]')).toBeNull()

    await act(async () => { root.render(null) })
    await renderElement(h(BotsShell, shellProps([botFixture({ id: 'b1' })])))
    await flush()
    const disabledTrigger = container.querySelector('[data-action="new-group"]')
    expect(disabledTrigger.disabled).toBe(true)
    await click(disabledTrigger)
    await flush()
    expect(container.querySelector('[data-dialog="create-room"]')).toBeNull()
  })

  function createRoomRuntime(overrides = {}) {
    return {
      avatar: vi.fn(async () => null),
      createRoom: vi.fn(async () => ({ id: 'r-new' })),
      updateRoom: vi.fn(async () => ({ ok: true })),
      roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null })),
      send: vi.fn(async () => ({ ok: true })),
      stopRoomWork: vi.fn(async () => ({ ok: true })),
      stopMemberWork: vi.fn(async () => ({ ok: true })),
      ...overrides
    }
  }

  async function fillCreateRoomForm(botList, runtime) {
    const groupNav = createBotGroupNav()
    await renderElement(h(BotsShell, shellProps(botList, { runtime, groupNav })))
    await flush()
    await click(container.querySelector('[data-action="new-group"]'))
    await flush()
    await click(memberBox('b1'))
    await click(memberBox('b2'))
    await setValue(container.querySelector('[data-field="name"]'), '项目组')
    await setValue(container.querySelector('[data-field="mode"]'), 'everyone', 'change')
    await setValue(container.querySelector('[data-field="notice"]'), '欢迎加入')
    await click(container.querySelector('[data-action="submit-room"]'))
    await flush()
    return groupNav
  }

  it('create_room_applies_mode_and_notice_after_create', async () => {
    const two = [botFixture({ id: 'b1' }), botFixture({ id: 'b2', name: '业务 Bot' })]
    const runtime = createRoomRuntime()
    const groupNav = await fillCreateRoomForm(two, runtime)

    expect(runtime.createRoom).toHaveBeenCalledTimes(1)
    expect(runtime.createRoom).toHaveBeenCalledWith({
      members: ['b1', 'b2'],
      name: '项目组',
      admin: 'b1',
      mode: 'everyone',
      notice: '欢迎加入',
      greet: true
    })
    expect(runtime.updateRoom).toHaveBeenCalledTimes(1)
    expect(runtime.updateRoom).toHaveBeenCalledWith({
      id: 'r-new',
      mode: 'everyone',
      notice: '欢迎加入'
    })
    expect(runtime.updateRoom.mock.invocationCallOrder[0])
      .toBeGreaterThan(runtime.createRoom.mock.invocationCallOrder[0])
    expect(groupNav.getSnapshot().roomId).toBe('r-new')
  })

  it('create_room_update_failure_shows_error', async () => {
    const two = [botFixture({ id: 'b1' }), botFixture({ id: 'b2', name: '业务 Bot' })]
    const runtime = createRoomRuntime({
      updateRoom: vi.fn(async () => {
        throw new BotRpcError('bot/refused', 'refused', 403)
      })
    })
    const groupNav = await fillCreateRoomForm(two, runtime)

    const dialog = container.querySelector('[data-dialog="create-room"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain('模式或公告保存失败')
    expect(dialog.textContent).toContain(zhT('error.refused'))
    expect(groupNav.getSnapshot().roomId).toBeNull()
  })

  it('create_room_without_mode_or_notice_skips_update_room', async () => {
    const two = [botFixture({ id: 'b1' }), botFixture({ id: 'b2', name: '业务 Bot' })]
    const runtime = createRoomRuntime()
    const groupNav = createBotGroupNav()
    await renderElement(h(BotsShell, shellProps(two, { runtime, groupNav })))
    await flush()
    await click(container.querySelector('[data-action="new-group"]'))
    await flush()
    await click(memberBox('b1'))
    await click(memberBox('b2'))
    await click(container.querySelector('[data-action="submit-room"]'))
    await flush()
    expect(runtime.createRoom).toHaveBeenCalledTimes(1)
    expect(runtime.updateRoom).not.toHaveBeenCalled()
    expect(groupNav.getSnapshot().roomId).toBe('r-new')
  })

  it('create_dialog_focuses_name_and_escape_closes', async () => {
    const onClose = vi.fn()
    await renderElement(h(CreateRoomDialog, {
      bots,
      mainBotId: 'b1',
      t: zhT,
      onClose,
      onCreate: vi.fn(async () => ({ id: 'r-new' }))
    }))
    await flush()
    expect(dom.window.document.activeElement).toBe(container.querySelector('[data-field="name"]'))
    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shell_room_settings_saves_and_deletes', async () => {
    const room = {
      id: 'r1',
      name: '项目组',
      notice: '',
      mode: 'admin',
      admin: 'b1',
      members: ['b1', 'b2'],
      workDir: ''
    }
    const groupNav = createBotGroupNav()
    const runtime = {
      avatar: vi.fn(async () => null),
      roomChat: vi.fn(async () => ({ items: [], cursor: null, running: false, speaking: null })),
      updateRoom: vi.fn(async () => ({ ok: true })),
      deleteRoom: vi.fn(async () => ({ ok: true })),
      send: vi.fn(async () => ({ ok: true })),
      stopRoomWork: vi.fn(async () => ({ ok: true })),
      stopMemberWork: vi.fn(async () => ({ ok: true }))
    }
    const two = [botFixture({ id: 'b1' }), botFixture({ id: 'b2', name: '业务 Bot' })]
    await renderElement(h(BotsShell, shellProps(two, { rooms: [room], runtime, groupNav })))
    await flush()
    await act(async () => { groupNav.open('r1') })
    await flush()

    await click(container.querySelector('[data-action="room-settings"]'))
    await flush()
    expect(container.querySelector('[data-dialog="room-settings"]')).toBeTruthy()
    await setValue(container.querySelector('[data-dialog="room-settings"] [data-field="name"]'), '新群名')
    await click(container.querySelector('[data-action="save-room"]'))
    await flush()
    expect(runtime.updateRoom).toHaveBeenCalledTimes(1)
    expect(runtime.updateRoom).toHaveBeenCalledWith({ id: 'r1', name: '新群名', add: [], remove: [] })
    expect(container.querySelector('[data-dialog="room-settings"]')).toBeNull()

    await click(container.querySelector('[data-action="room-settings"]'))
    await flush()
    await click(container.querySelector('[data-action="delete-room"]'))
    await flush()
    await click(container.querySelector('[data-action="confirm-delete"]'))
    await flush()
    expect(runtime.deleteRoom).toHaveBeenCalledWith('r1')
    expect(groupNav.getSnapshot().roomId).toBeNull()
    expect(container.querySelector('[data-dsh-bots="home"]')).toBeTruthy()
  })
})