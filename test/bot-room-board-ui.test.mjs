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
  RoomBoardDialog,
  RoomGoalPanel,
  RoomTasksPanel,
  RoomTodosPanel
} from '../packages/pengbao-desktop-bots/src/room-board.jsx'
import { buildRoomBoard } from '../packages/pengbao-desktop-bots/src/task-board-model.js'
import { BotRpcError, createBotRuntime } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { GroupChatPage } from '../packages/pengbao-desktop-bots/src/group-chat.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { createBotGroupNav } from '../packages/pengbao-desktop-bots/src/bot-group-nav.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const bots = [
  { id: 'b1', name: '鹏宝', main: true, role: '主理 Bot' },
  { id: 'b2', name: '业务 Bot', role: '助手' }
]

const baseRoom = {
  id: 'r1',
  name: '项目组',
  members: ['b1', 'b2'],
  admin: 'b1',
  mode: 'admin'
}

function tasksRoomOf() {
  return {
    ...baseRoom,
    todos: [
      { id: 'd1', text: '整理需求', done: false },
      { id: 'd2', text: '写周报', done: true },
      { id: 'd3', text: '删除我', done: false }
    ],
    tasks: {
      t_1: {
        id: 't_1',
        botId: 'b2',
        goal: '写方案',
        status: 'active',
        progress: '完成一半',
        notes: [
          { at: 1, by: 'user', text: '备注一' },
          { at: 2, by: 'user', text: '备注二' },
          { at: 3, by: 'b2', text: '备注三' },
          { at: 4, by: 'user', text: '备注四' }
        ],
        startedAt: 1,
        updatedAt: 2
      },
      t_2: {
        id: 't_2',
        botId: 'b1',
        goal: '等数据',
        status: 'blocked',
        blocked: { by: 'system', cause: 'model_failed', at: 3, from: 'active' },
        startedAt: 2,
        updatedAt: 3
      },
      t_3: {
        id: 't_3',
        botId: 'b2',
        goal: '写总结',
        status: 'done',
        result: '总结已完成',
        startedAt: 3,
        updatedAt: 4
      }
    }
  }
}

function activeGoal() {
  const events = []
  for (let index = 0; index < 10; index += 1) {
    events.push({ at: index + 1, kind: `custom-${index}`, by: 'b1', text: `事件${index}` })
  }
  events.push({ at: 11, kind: 'start', by: 'b1' })
  events.push({ at: 12, kind: 'complete', by: 'b1' })
  return {
    id: 'g1',
    title: '季度目标',
    brief: '第一季度把日报自动化',
    objective: '把日报自动化',
    acceptance: '日报零人工',
    constraints: ['只用内部工具'],
    status: 'active',
    current: 0,
    stages: [
      {
        id: 's1',
        title: '阶段一',
        acceptance: '跑通脚本',
        status: 'active',
        tasks: [
          { id: 'gt1', botId: 'b2', task: '收集数据', status: 'working' },
          { id: 'gt2', botId: 'b1', task: '写脚本', status: 'reported', note: '脚本已就绪' }
        ]
      },
      {
        id: 's2',
        title: '阶段二',
        acceptance: '上线运行',
        status: 'pending',
        tasks: [
          { id: 'gt3', botId: 'b2', task: '部署', status: 'pending', result: '旧字段结果' }
        ]
      }
    ],
    events,
    updatedAt: 100
  }
}

function createFakeRuntime(overrides = {}) {
  return {
    taskNote: vi.fn(async () => ({})),
    taskCancel: vi.fn(async () => ({})),
    roomTodo: vi.fn(async () => ({})),
    goalDraft: vi.fn(async () => ({})),
    goalControl: vi.fn(async () => ({})),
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

describe('RoomTasksPanel', () => {
  it('tasks_panel_renders_states_and_actions', async () => {
    const room = tasksRoomOf()
    const board = buildRoomBoard({ room, works: [], bots })
    const runtime = createFakeRuntime()
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomTasksPanel, {
      room,
      board,
      bots,
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()

    const openHeading = container.querySelector('[data-board-section="open"]')
    expect(openHeading).toBeTruthy()
    expect(openHeading.textContent).toContain('进行中')
    expect(openHeading.textContent).toContain('等你决定')
    const pastHeading = container.querySelector('[data-board-section="past"]')
    expect(pastHeading).toBeTruthy()
    expect(pastHeading.textContent).toContain('已完成')

    const row = id => container.querySelector(`[data-task-id="${id}"]`)

    let t1 = row('t_1')
    expect(t1).toBeTruthy()
    expect(t1.textContent).toContain('#t_1')
    expect(t1.textContent).toContain('业务 Bot')
    expect(t1.textContent).toContain('写方案')
    expect(t1.textContent).toContain('进行中')
    expect(t1.textContent).toContain('完成一半')
    // Only the last three notes are shown.
    expect(t1.textContent).not.toContain('备注一')
    expect(t1.textContent).toContain('备注二')
    expect(t1.textContent).toContain('备注三')
    expect(t1.textContent).toContain('备注四')

    const t2 = row('t_2')
    expect(t2).toBeTruthy()
    expect(t2.textContent).toContain('#t_2')
    expect(t2.textContent).toContain('鹏宝')
    expect(t2.textContent).toContain('等你决定')
    expect(t2.textContent).toContain(resolveMessage('zh', 'board.blocked.model_failed'))
    expect(t2.textContent).toContain('模型调用失败')

    const t3 = row('t_3')
    expect(t3).toBeTruthy()
    expect(t3.textContent).toContain('#t_3')
    expect(t3.textContent).toContain('已完成')
    expect(t3.textContent).toContain('总结已完成')
    expect(t3.querySelector('[data-action="task-cancel"]')).toBeNull()
    expect(t3.querySelector('[data-action="task-note-open"]')).toBeNull()

    await click(t1.querySelector('[data-action="task-note-open"]'))
    t1 = row('t_1')
    const noteInput = t1.querySelector('[data-field="task-note"]')
    expect(noteInput).toBeTruthy()
    await typeInto(noteInput, '先做 A')
    await click(t1.querySelector('[data-action="task-note-submit"]'))
    await flush()
    expect(runtime.taskNote).toHaveBeenCalledWith({ roomId: 'r1', id: 't_1', text: '先做 A' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(row('t_1').textContent).toContain('先做 A')

    t1 = row('t_1')
    await click(t1.querySelector('[data-action="task-cancel"]'))
    expect(runtime.taskCancel).not.toHaveBeenCalled()
    expect(row('t_1').querySelector('[data-action="task-cancel-confirm"]')).toBeTruthy()
    await click(row('t_1').querySelector('[data-action="task-cancel-confirm"]'))
    await flush()
    expect(runtime.taskCancel).toHaveBeenCalledWith({ roomId: 'r1', id: 't_1' })
    expect(onChanged).toHaveBeenCalledTimes(2)
    expect(row('t_1').textContent).toContain('已取消')
    expect(row('t_1').querySelector('[data-action="task-cancel"]')).toBeNull()
  })
})

describe('RoomTasksPanel view responses and errors', () => {
  it('task_actions_parse_view_rooms_and_show_errors', async () => {
    const room = tasksRoomOf()
    const board = buildRoomBoard({ room, works: [], bots })
    const updatedRoom = {
      ...room,
      tasks: {
        ...room.tasks,
        t_1: {
          ...room.tasks.t_1,
          notes: [{ at: 9, by: 'user', text: '服务端备注' }]
        }
      }
    }
    const runtime = createFakeRuntime({
      taskNote: vi.fn(async () => ({ rooms: [updatedRoom] })),
      taskCancel: vi.fn(async () => {
        throw new BotRpcError('bot/read-only', 'read only')
      })
    })
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomTasksPanel, {
      room,
      board,
      bots,
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()

    const row = id => container.querySelector(`[data-task-id="${id}"]`)
    await click(row('t_1').querySelector('[data-action="task-note-open"]'))
    await typeInto(row('t_1').querySelector('[data-field="task-note"]'), '本地备注')
    await click(row('t_1').querySelector('[data-action="task-note-submit"]'))
    await flush()
    expect(runtime.taskNote).toHaveBeenCalledWith({ roomId: 'r1', id: 't_1', text: '本地备注' })
    // The returned view room replaces the local task list.
    expect(row('t_1').textContent).toContain('服务端备注')
    expect(row('t_1').textContent).not.toContain('本地备注')

    await click(row('t_1').querySelector('[data-action="task-cancel"]'))
    await click(row('t_1').querySelector('[data-action="task-cancel-confirm"]'))
    await flush()
    expect(runtime.taskCancel).toHaveBeenCalledWith({ roomId: 'r1', id: 't_1' })
    const error = container.querySelector('[data-board-error]')
    expect(error).toBeTruthy()
    expect(error.textContent.trim()).not.toBe('')
    // A failed cancel leaves the task open.
    expect(row('t_1').getAttribute('data-task-state')).toBe('running')
    expect(row('t_1').querySelector('[data-action="task-cancel"]')).toBeTruthy()
  })
})

describe('RoomTodosPanel', () => {
  it('todos_toggle_remove_clear', async () => {
    const room = tasksRoomOf()
    const runtime = createFakeRuntime()
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomTodosPanel, {
      room,
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()

    expect(container.textContent).toContain('待办由用户勾选/清理')
    expect(container.textContent).toContain('group_todo')

    const todoRow = id => container.querySelector(`[data-todo-id="${id}"]`)
    await click(todoRow('d1').querySelector('input[type="checkbox"]'))
    await flush()
    expect(runtime.roomTodo).toHaveBeenCalledWith({ roomId: 'r1', id: 'd1', done: true })
    expect(todoRow('d1').getAttribute('data-todo-done')).toBe('true')

    await click(todoRow('d3').querySelector('[data-action="todo-remove"]'))
    await flush()
    expect(runtime.roomTodo).toHaveBeenLastCalledWith({ roomId: 'r1', action: 'remove', id: 'd3' })
    expect(todoRow('d3')).toBeNull()

    const clearButton = container.querySelector('[data-action="todo-clear"]')
    expect(clearButton).toBeTruthy()
    await click(clearButton)
    await flush()
    expect(runtime.roomTodo).toHaveBeenLastCalledWith({ roomId: 'r1', action: 'clear' })
    expect(todoRow('d2')).toBeNull()
    expect(onChanged).toHaveBeenCalledTimes(3)

    await renderElement(h(RoomTodosPanel, {
      room: { ...baseRoom, todos: [] },
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()
    expect(container.querySelector('[data-todos-empty]').textContent).toContain(resolveMessage('zh', 'board.todos.empty'))
    expect(container.querySelector('[data-action="todo-clear"]')).toBeNull()
  })
})

describe('RoomGoalPanel', () => {
  it('goal_draft_and_controls', async () => {
    const onChanged = vi.fn(async () => {})

    // No goal: draft a brief.
    const emptyRoom = { ...baseRoom }
    const draftRuntime = createFakeRuntime()
    await renderElement(h(RoomGoalPanel, {
      room: emptyRoom,
      board: buildRoomBoard({ room: emptyRoom, works: [], bots }),
      bots,
      t: zhT,
      runtime: draftRuntime,
      onChanged
    }))
    await flush()
    expect(container.textContent).toContain('还没有目标')
    const briefInput = container.querySelector('[data-field="goal-brief"]')
    expect(briefInput).toBeTruthy()
    expect(briefInput.getAttribute('placeholder')).toContain('告诉管理员 Bot')
    await typeInto(briefInput, '第一季度把日报自动化')
    await click(container.querySelector('[data-action="goal-draft"]'))
    await flush()
    expect(draftRuntime.goalDraft).toHaveBeenCalledWith({ roomId: 'r1', text: '第一季度把日报自动化' })
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-goal-status="drafting"]')).toBeTruthy()
    expect(container.textContent).toContain('第一季度把日报自动化')
    expect(container.textContent).toContain('等管理员 Bot 起草阶段')
    expect(container.querySelector('[data-action="goal-clear"]')).toBeTruthy()

    // Active goal: stages, acceptance and task rows.
    const activeRoom = { ...baseRoom, goal: activeGoal() }
    const activeRuntime = createFakeRuntime()
    const activeChanged = vi.fn(async () => {})
    await renderElement(h(RoomGoalPanel, {
      room: activeRoom,
      board: buildRoomBoard({ room: activeRoom, works: [], bots }),
      bots,
      t: zhT,
      runtime: activeRuntime,
      onChanged: activeChanged
    }))
    await flush()
    expect(container.textContent).toContain('季度目标')
    expect(container.querySelector('[data-goal-status="active"]').textContent).toContain('进行中')
    expect(container.textContent).toContain('把日报自动化')
    expect(container.textContent).toContain('日报零人工')
    expect(container.textContent).toContain('只用内部工具')

    const stage1 = container.querySelector('[data-stage-id="s1"]')
    expect(stage1).toBeTruthy()
    expect(stage1.textContent).toContain('阶段一')
    expect(stage1.textContent).toContain('跑通脚本')
    expect(stage1.textContent).toContain(resolveMessage('zh', 'board.goal.stageDoneWhen', { text: '跑通脚本' }))
    expect(stage1.textContent).toContain('业务 Bot')
    expect(stage1.textContent).toContain('收集数据')
    expect(stage1.textContent).toContain('进行中')
    expect(stage1.textContent).toContain('鹏宝')
    expect(stage1.textContent).toContain('写脚本')
    expect(stage1.textContent).toContain('已汇报')
    expect(stage1.textContent).toContain('脚本已就绪')
    const stage2 = container.querySelector('[data-stage-id="s2"]')
    expect(stage2).toBeTruthy()
    expect(stage2.textContent).toContain('阶段二')
    expect(stage2.textContent).toContain('上线运行')
    expect(stage2.textContent).toContain('部署')
    expect(stage2.textContent).toContain('旧字段结果')

    // Timeline shows only the most recent 10 events.
    const events = container.querySelectorAll('[data-goal-event]')
    expect(events.length).toBe(10)
    expect(container.textContent).not.toContain('事件0')
    expect(container.textContent).not.toContain('事件1')
    expect(container.textContent).toContain('事件2')
    expect(container.textContent).toContain('目标已完成')

    await click(container.querySelector('[data-action="goal-pause"]'))
    await flush()
    expect(activeRuntime.goalControl).toHaveBeenCalledWith({ roomId: 'r1', goalId: 'g1', action: 'pause' })
    expect(activeChanged).toHaveBeenCalledTimes(1)

    // Paused goal: resume, then stop with confirmation.
    const pausedRoom = { ...baseRoom, goal: { ...activeGoal(), status: 'paused' } }
    const pausedRuntime = createFakeRuntime()
    const pausedChanged = vi.fn(async () => {})
    await renderElement(h(RoomGoalPanel, {
      room: pausedRoom,
      board: buildRoomBoard({ room: pausedRoom, works: [], bots }),
      bots,
      t: zhT,
      runtime: pausedRuntime,
      onChanged: pausedChanged
    }))
    await flush()
    expect(container.querySelector('[data-goal-status="paused"]').textContent).toContain('已暂停')
    expect(container.querySelector('[data-action="goal-pause"]')).toBeNull()
    const resume = container.querySelector('[data-action="goal-resume"]')
    expect(resume).toBeTruthy()
    expect(resume.textContent).toContain('继续')
    await click(resume)
    await flush()
    expect(pausedRuntime.goalControl).toHaveBeenCalledWith({ roomId: 'r1', goalId: 'g1', action: 'resume' })

    await click(container.querySelector('[data-action="goal-stop"]'))
    expect(pausedRuntime.goalControl).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-action="goal-stop-confirm"]')).toBeTruthy()
    await click(container.querySelector('[data-action="goal-stop-confirm"]'))
    await flush()
    expect(pausedRuntime.goalControl).toHaveBeenCalledTimes(2)
    expect(pausedRuntime.goalControl).toHaveBeenLastCalledWith({ roomId: 'r1', goalId: 'g1', action: 'stop' })
    expect(pausedChanged).toHaveBeenCalledTimes(2)

    // Completed goal: clear.
    const completeRoom = { ...baseRoom, goal: { ...activeGoal(), status: 'complete' } }
    const completeRuntime = createFakeRuntime()
    await renderElement(h(RoomGoalPanel, {
      room: completeRoom,
      board: buildRoomBoard({ room: completeRoom, works: [], bots }),
      bots,
      t: zhT,
      runtime: completeRuntime,
      onChanged: vi.fn(async () => {})
    }))
    await flush()
    expect(container.querySelector('[data-goal-status="complete"]').textContent).toContain('已完成')
    const clear = container.querySelector('[data-action="goal-clear"]')
    expect(clear).toBeTruthy()
    expect(clear.textContent).toContain('清除')
    await click(clear)
    await flush()
    expect(completeRuntime.goalControl).toHaveBeenCalledWith({ roomId: 'r1', goalId: 'g1', action: 'clear' })

    // Backend refusal text is shown verbatim.
    const refusedRuntime = createFakeRuntime({
      goalControl: vi.fn(async () => {
        throw new BotRpcError('bot/refused', 'Only the user, a Main Bot, or the admin can control the goal')
      })
    })
    await renderElement(h(RoomGoalPanel, {
      room: activeRoom,
      board: buildRoomBoard({ room: activeRoom, works: [], bots }),
      bots,
      t: zhT,
      runtime: refusedRuntime,
      onChanged: vi.fn(async () => {})
    }))
    await flush()
    await click(container.querySelector('[data-action="goal-pause"]'))
    await flush()
    const alert = container.querySelector('[role="alert"]')
    expect(alert).toBeTruthy()
    expect(alert.textContent).toContain('Only the user, a Main Bot, or the admin')
  })

  it('goal_control_uses_returned_view_room', async () => {
    const room = { ...baseRoom, goal: activeGoal() }
    const pausedRoom = { ...room, goal: { ...activeGoal(), status: 'paused' } }
    const runtime = createFakeRuntime({
      goalControl: vi.fn(async () => ({ rooms: [pausedRoom] }))
    })
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomGoalPanel, {
      room,
      board: buildRoomBoard({ room, works: [], bots }),
      bots,
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()
    await click(container.querySelector('[data-action="goal-pause"]'))
    await flush()
    expect(runtime.goalControl).toHaveBeenCalledWith({ roomId: 'r1', goalId: 'g1', action: 'pause' })
    expect(container.querySelector('[data-goal-status="paused"]').textContent).toContain('已暂停')
    expect(container.querySelector('[data-action="goal-resume"]')).toBeTruthy()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('goal_error_does_not_optimistically_overwrite', async () => {
    const room = { ...baseRoom, goal: activeGoal() }
    const runtime = createFakeRuntime({
      goalControl: vi.fn(async () => {
        throw new BotRpcError('bot/refused', 'Only the user, a Main Bot, or the admin can control the goal')
      })
    })
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomGoalPanel, {
      room,
      board: buildRoomBoard({ room, works: [], bots }),
      bots,
      t: zhT,
      runtime,
      onChanged
    }))
    await flush()
    await click(container.querySelector('[data-action="goal-pause"]'))
    await flush()
    expect(container.querySelector('[role="alert"]').textContent).toContain('Only the user, a Main Bot, or the admin')
    expect(container.querySelector('[data-goal-status="active"]')).toBeTruthy()
    expect(container.querySelector('[data-goal-status="paused"]')).toBeNull()
    expect(container.querySelector('[data-goal-status="active"]').textContent).toContain('进行中')
    expect(container.querySelector('[data-action="goal-pause"]')).toBeTruthy()
    expect(container.querySelector('[data-action="goal-resume"]')).toBeNull()
    expect(container.querySelector('[data-action="goal-clear"]')).toBeNull()
    expect(container.textContent).toContain('季度目标')
    expect(onChanged).not.toHaveBeenCalled()
  })
})

describe('RoomBoardDialog', () => {
  it('dialog_tabs_and_close', async () => {
    const room = tasksRoomOf()
    const runtime = createFakeRuntime()
    const onClose = vi.fn()
    const onChanged = vi.fn(async () => {})
    await renderElement(h(RoomBoardDialog, {
      room,
      bots,
      works: [],
      state: { inbox: {} },
      runtime,
      t: zhT,
      onClose,
      onChanged
    }))
    await flush()

    expect(container.querySelector('[data-dialog="room-board"]')).toBeTruthy()
    const tasksTab = container.querySelector('[data-board-tab="tasks"]')
    const goalTab = container.querySelector('[data-board-tab="goal"]')
    expect(tasksTab.getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector('[data-task-id="t_1"]')).toBeTruthy()
    expect(container.querySelector('[data-board-tab="tasks"]').textContent).toContain('任务')
    expect(goalTab.textContent).toContain('目标')

    await click(goalTab)
    await flush()
    expect(container.querySelector('[data-board-tab="goal"]').getAttribute('aria-selected')).toBe('true')
    expect(container.querySelector('[data-goal-empty]')).toBeTruthy()
    expect(container.querySelector('[data-task-id="t_1"]')).toBeNull()

    await click(container.querySelector('[data-board-tab="tasks"]'))
    await flush()
    expect(container.querySelector('[data-task-id="t_1"]')).toBeTruthy()

    // Works are recomputed when the `works` prop changes.
    const work = {
      id: 'w1',
      ref: 'W7',
      botId: 'b2',
      botName: '业务 Bot',
      title: '整理周报',
      status: 'running',
      state: 'active',
      roomId: 'r1',
      updatedAt: 10
    }
    await renderElement(h(RoomBoardDialog, {
      room,
      bots,
      works: [work],
      state: { inbox: {} },
      runtime,
      t: zhT,
      onClose,
      onChanged
    }))
    await flush()
    let workRow = container.querySelector('[data-work-row="w1"]')
    expect(workRow).toBeTruthy()
    expect(workRow.textContent).toContain('#W7')
    expect(workRow.textContent).toContain('业务 Bot')
    expect(workRow.textContent).toContain('整理周报')
    expect(workRow.textContent).toContain('进行中')

    await renderElement(h(RoomBoardDialog, {
      room,
      bots,
      works: [{ ...work, title: '整理月报', updatedAt: 20 }],
      state: { inbox: {} },
      runtime,
      t: zhT,
      onClose,
      onChanged
    }))
    await flush()
    workRow = container.querySelector('[data-work-row="w1"]')
    expect(workRow.textContent).toContain('整理月报')
    expect(workRow.textContent).not.toContain('整理周报')

    await click(container.querySelector('[data-action="close-room-board"]'))
    expect(onClose).toHaveBeenCalledTimes(1)
    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('group_chat_board_button_and_shell_dialog', async () => {
    const room = { ...tasksRoomOf(), sessionId: 's-r1' }
    const runtime = createFakeRuntime()
    await renderElement(h(GroupChatPage, {
      room,
      bots,
      store: undefined,
      runtime,
      t: zhT,
      onBack: vi.fn()
    }))
    await flush()
    const button = container.querySelector('[data-action="room-board"]')
    expect(button).toBeTruthy()
    expect(button.textContent).toContain('任务/目标')

    const groupNav = createBotGroupNav()
    groupNav.open('r1')
    let snapshot = {
      bots: {
        status: 'ready',
        value: {
          revision: 1,
          mainBotId: 'b1',
          mainBotIds: ['b1'],
          bots: [
            { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 'session-b1' },
            { id: 'b2', name: '业务 Bot', role: '助手', sessionId: 'session-b2' }
          ],
          rooms: [room],
          work: { bots: {}, approvals: [] }
        }
      },
      works: { status: 'ready', items: [{ id: 'w1', ref: 'W7', botId: 'b2', botName: '业务 Bot', title: '整理周报', status: 'running', state: 'active', roomId: 'r1', updatedAt: 10 }], calls: [], waiting: [] },
      catalog: { status: 'ready', entries: [], categories: [], stale: false },
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: true }, bindings: {}, templates: [] },
      feedStatus: 'streaming'
    }
    const listeners = new Set()
    const store = {
      getSnapshot: () => snapshot,
      subscribe: listener => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
      botSessionMap: () => buildBotSessionMap({ bots: snapshot.bots.value.bots, mappings: {} }),
      refreshBots: vi.fn(async () => {}),
      refreshDesktop: vi.fn(async () => {})
    }
    const shellRuntime = createFakeRuntime()
    await renderElement(h(BotsShell, {
      store,
      api: {},
      runtime: shellRuntime,
      sessions: {
        refresh: vi.fn(async () => {}),
        list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }
      },
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      t: zhT,
      groupNav
    }))
    await flush()
    expect(container.querySelector('[data-dsh-bots="group-chat"]')).toBeTruthy()
    await click(container.querySelector('[data-action="room-board"]'))
    await flush()
    expect(container.querySelector('[data-dialog="room-board"]')).toBeTruthy()
    expect(container.querySelector('[data-work-row="w1"]')).toBeTruthy()
    await click(container.querySelector('[data-action="close-room-board"]'))
    await flush()
    expect(container.querySelector('[data-dialog="room-board"]')).toBeNull()
  })
})

describe('bot runtime board endpoints', () => {
  it('runtime_board_payloads', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url, body: JSON.parse(init.body) })
      return { ok: true, status: 200, json: async () => ({ ok: true, value: {} }) }
    })
    const runtime = createBotRuntime({ fetchImpl, baseUrl: '/api/bot' })

    await runtime.taskNote({ roomId: 'r1', id: 't_1', text: '先做 A' })
    await runtime.taskCancel({ roomId: 'r1', id: 't_1' })
    await runtime.roomTodo({ roomId: 'r1', id: 'd1', done: true })
    await runtime.roomTodo({ roomId: 'r1', action: 'remove', id: 'd2' })
    await runtime.roomTodo({ roomId: 'r1', action: 'clear' })
    await runtime.goalDraft({ roomId: 'r1', text: '第一季度把日报自动化' })
    await runtime.goalControl({ roomId: 'r1', goalId: 'g1', action: 'pause' })
    await runtime.goalControl({ roomId: 'r1', goalId: 'g1', action: 'pause', stopWork: true })

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'task-note', payload: { roomId: 'r1', id: 't_1', text: '先做 A' } },
      { endpoint: 'task-cancel', payload: { roomId: 'r1', id: 't_1' } },
      { endpoint: 'room-todo', payload: { roomId: 'r1', id: 'd1', done: true } },
      { endpoint: 'room-todo', payload: { roomId: 'r1', action: 'remove', id: 'd2' } },
      { endpoint: 'room-todo', payload: { roomId: 'r1', action: 'clear' } },
      { endpoint: 'goal-draft', payload: { roomId: 'r1', text: '第一季度把日报自动化' } },
      { endpoint: 'goal-control', payload: { roomId: 'r1', goalId: 'g1', action: 'pause' } },
      { endpoint: 'goal-control', payload: { roomId: 'r1', goalId: 'g1', action: 'pause', stopWork: true } }
    ])
    expect(Object.prototype.hasOwnProperty.call(calls[6].body.payload, 'stopWork')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(calls[2].body.payload, 'action')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(calls[4].body.payload, 'done')).toBe(false)
    expect(Object.prototype.hasOwnProperty.call(calls[3].body.payload, 'done')).toBe(false)
    expect(fetchImpl).toHaveBeenCalledTimes(8)
    expect(calls.every(call => call.url === '/api/bot')).toBe(true)
  })
})
