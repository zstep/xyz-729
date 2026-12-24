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

import { BotSchedulesSection } from '../packages/pengbao-desktop-bots/src/schedule-panel.jsx'
import { BotSettingsDialog } from '../packages/pengbao-desktop-bots/src/bot-settings.jsx'
import { RoomInfoDialog } from '../packages/pengbao-desktop-bots/src/room-info.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const target = { kind: 'bot', botId: 'b1', name: '测试 Bot' }

function createRuntime(overrides = {}) {
  return {
    schedules: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
    scheduleCreate: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
    schedulePause: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
    scheduleDelete: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
    scheduleEnable: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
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
  })
}

async function waitFor(predicate, attempts = 40) {
  for (let index = 0; index < attempts; index += 1) {
    await flush()
    if (predicate()) return true
  }
  return predicate()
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

async function selectValue(element, value) {
  expect(element, 'select target').toBeTruthy()
  await act(async () => {
    element.value = value
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  })
}

describe('BotSchedulesSection', () => {
  it('renders_tasks_with_states_and_sleep_hint', async () => {
    const runtime = createRuntime({
      schedules: vi.fn(async () => ({
        available: true,
        canPause: true,
        tasks: [
          {
            id: 's1',
            sessionId: 'sess1',
            botId: 'b1',
            title: '每日汇总',
            prompt: '汇总',
            kind: 'daily',
            status: 'active',
            state: 'overdue',
            scheduledAt: '2026-12-24T01:00:00Z',
            time: '09:00',
            timeZone: 'Asia/Shanghai'
          },
          { id: 's2', sessionId: 'sess1', botId: 'b1', title: '周报', state: 'paused', status: 'paused' },
          { id: 's3', sessionId: 'sess1', roomId: 'r1', title: '别群任务', state: 'scheduled', status: 'active' }
        ]
      }))
    })
    await renderElement(h(BotSchedulesSection, { target, runtime, t: zhT }))
    await waitFor(() => container.querySelector('[data-schedules-for="bot:b1"] [data-schedule-id="s1"]'))

    const section = container.querySelector('[data-schedules-for="bot:b1"]')
    expect(section).toBeTruthy()
    expect(section.querySelectorAll('[data-schedule-id]')).toHaveLength(2)
    expect(section.textContent).toContain('每日汇总')
    expect(section.textContent).toContain('每天 09:00')
    expect(section.textContent).toContain('已过期（等下次运行）')
    expect(section.textContent).toContain('已暂停')
    expect(section.textContent).toContain(resolveMessage('zh', 'schedule.sleepHint'))
    expect(section.textContent).toContain('电脑休眠或退出期间定时任务不会运行；恢复后只补最近一次错过的运行。')
    expect(section.textContent).not.toContain('别群任务')
    expect(section.querySelector('[data-schedule-id="s3"]')).toBeNull()
    expect(section.querySelector('[data-schedule-id="s1"] [data-schedule-state-badge]').getAttribute('data-schedule-tone')).toBe('warn')
    expect(section.querySelector('[data-schedule-id="s2"] [data-schedule-state-badge]').getAttribute('data-schedule-tone')).toBe('muted')
  })

  it('pause_resume_and_delete', async () => {
    const activeView = {
      available: true,
      canPause: true,
      tasks: [{ id: 's1', sessionId: 'sess1', botId: 'b1', title: '汇总', state: 'scheduled', status: 'active', scheduledAt: '2026-12-25T01:00:00Z' }]
    }
    const pausedView = {
      available: true,
      canPause: true,
      tasks: [{ id: 's1', sessionId: 'sess1', botId: 'b1', title: '汇总', state: 'paused', status: 'paused' }]
    }
    const emptyView = { available: true, canPause: true, tasks: [] }
    const runtime = createRuntime({
      schedules: vi.fn(async () => activeView),
      schedulePause: vi.fn(async () => pausedView),
      scheduleDelete: vi.fn(async () => emptyView)
    })
    const onChanged = vi.fn()
    await renderElement(h(BotSchedulesSection, { target, runtime, t: zhT, onChanged }))
    await waitFor(() => container.querySelector('[data-schedule-id="s1"]'))

    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-pause]'))
    expect(runtime.schedulePause).toHaveBeenCalledWith({ id: 's1', sessionId: 'sess1', active: false })
    expect(onChanged).toHaveBeenCalled()

    await waitFor(() => container.querySelector('[data-schedule-id="s1"] [data-schedule-resume]'))
    runtime.schedulePause.mockResolvedValueOnce(activeView)
    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-resume]'))
    expect(runtime.schedulePause).toHaveBeenLastCalledWith({ id: 's1', sessionId: 'sess1', active: true })

    await waitFor(() => container.querySelector('[data-schedule-id="s1"] [data-schedule-delete]'))
    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-delete]'))
    expect(runtime.scheduleDelete).not.toHaveBeenCalled()
    expect(container.querySelector('[data-schedule-delete-confirm]')).toBeTruthy()
    await click(container.querySelector('[data-schedule-delete-confirm]'))
    expect(runtime.scheduleDelete).toHaveBeenCalledWith({ id: 's1', sessionId: 'sess1' })
    await waitFor(() => container.querySelector('[data-schedule-id="s1"]') === null)
    expect(onChanged.mock.calls.length).toBeGreaterThanOrEqual(3)
  })

  it('falls_back_to_the_bot_session_id_for_pause_and_delete', async () => {
    const activeView = {
      available: true,
      canPause: true,
      tasks: [{ id: 's1', botId: 'b1', title: '汇总', state: 'scheduled', status: 'active' }]
    }
    const emptyView = { available: true, canPause: true, tasks: [] }
    const runtime = createRuntime({
      schedules: vi.fn(async () => activeView),
      schedulePause: vi.fn(async () => ({ ...activeView, tasks: [] })),
      scheduleDelete: vi.fn(async () => emptyView)
    })
    await renderElement(h(BotSchedulesSection, {
      target,
      runtime,
      t: zhT,
      fallbackSessionId: 'bot-session-1'
    }))
    await waitFor(() => container.querySelector('[data-schedule-id="s1"]'))
    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-pause]'))
    expect(runtime.schedulePause).toHaveBeenCalledWith({ id: 's1', sessionId: 'bot-session-1', active: false })

    await act(async () => {
      root.render(null)
    })
    await renderElement(h(BotSchedulesSection, {
      target,
      runtime,
      t: zhT,
      fallbackSessionId: 'bot-session-1'
    }))
    await waitFor(() => container.querySelector('[data-schedule-id="s1"] [data-schedule-delete]'))
    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-delete]'))
    await click(container.querySelector('[data-schedule-delete-confirm]'))
    expect(runtime.scheduleDelete).toHaveBeenCalledWith({ id: 's1', sessionId: 'bot-session-1' })
  })

  it('create_task_validates_and_submits', async () => {
    const runtime = createRuntime({
      schedules: vi.fn(async () => ({ available: true, canPause: true, tasks: [] }))
    })
    await renderElement(h(BotSchedulesSection, {
      target,
      runtime,
      t: zhT,
      timeZone: 'Asia/Shanghai'
    }))
    await waitFor(() => container.querySelector('[data-schedule-submit]'))

    await typeInto(container.querySelector('[data-schedule-field="title"]'), '每日汇总')
    await typeInto(container.querySelector('[data-schedule-field="prompt"]'), '汇总今天')
    await typeInto(container.querySelector('[data-schedule-field="time"]'), '09:00')
    await click(container.querySelector('[data-schedule-submit]'))

    expect(runtime.scheduleCreate).toHaveBeenCalledWith({
      target: 'b1',
      title: '每日汇总',
      prompt: '汇总今天',
      when: { kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }
    })

    await typeInto(container.querySelector('[data-schedule-field="title"]'), '坏时间')
    await typeInto(container.querySelector('[data-schedule-field="prompt"]'), '不该提交')
    await typeInto(container.querySelector('[data-schedule-field="time"]'), '')
    await click(container.querySelector('[data-schedule-submit]'))
    expect(runtime.scheduleCreate).toHaveBeenCalledTimes(1)
    const formError = container.querySelector('[data-schedule-form-error]')
    expect(formError).toBeTruthy()
    expect(formError.textContent.trim()).not.toBe('')
  })

  it('unavailable_shows_reason_without_form', async () => {
    const runtime = createRuntime({
      schedules: vi.fn(async () => ({ available: false, reason: 'disabled', canEnable: true, tasks: [] }))
    })
    await renderElement(h(BotSchedulesSection, { target, runtime, t: zhT }))
    await waitFor(() => container.querySelector('[data-schedules-for="bot:b1"] [data-schedules-unavailable]'))

    const section = container.querySelector('[data-schedules-for="bot:b1"]')
    const unavailable = section.querySelector('[data-schedules-unavailable]')
    expect(unavailable.getAttribute('data-schedules-reason')).toBe('disabled')
    expect(unavailable.textContent).toContain(resolveMessage('zh', 'settings.taskEnableSchedules'))
    expect(section.querySelector('[data-schedule-form]')).toBeNull()
    expect(section.querySelector('[data-schedule-submit]')).toBeNull()
    expect(section.querySelector('[data-schedules-sleep-hint]').textContent).toContain('电脑休眠')
  })

  it('error_from_backend_is_shown', async () => {
    const runtime = createRuntime({
      schedules: vi.fn(async () => ({ available: true, canPause: true, tasks: [] })),
      scheduleCreate: vi.fn(async () => {
        throw new BotRpcError('bot/invalid', 'Pick a time of day', 400)
      })
    })
    await renderElement(h(BotSchedulesSection, { target, runtime, t: zhT, timeZone: 'UTC' }))
    await waitFor(() => container.querySelector('[data-schedule-submit]'))

    await typeInto(container.querySelector('[data-schedule-field="title"]'), '日报')
    await typeInto(container.querySelector('[data-schedule-field="prompt"]'), '汇总')
    await typeInto(container.querySelector('[data-schedule-field="time"]'), '09:00')
    await click(container.querySelector('[data-schedule-submit]'))

    await waitFor(() => container.textContent.includes('Pick a time of day'))
    expect(container.textContent).toContain('Pick a time of day')
  })

  it('room_target_submits_room_id_and_filters_room_tasks', async () => {
    const runtime = createRuntime({
      schedules: vi.fn(async () => ({
        available: true,
        canPause: true,
        tasks: [
          { id: 'r-task', sessionId: 'sr', roomId: 'r1', title: '群周报', state: 'scheduled', status: 'active' },
          { id: 'b-task', sessionId: 'sb', botId: 'b1', title: '私聊日报', state: 'scheduled', status: 'active' }
        ]
      }))
    })
    await renderElement(h(BotSchedulesSection, {
      target: { kind: 'room', roomId: 'r1', name: '项目组' },
      runtime,
      t: zhT,
      timeZone: 'UTC'
    }))
    await waitFor(() => container.querySelector('[data-schedules-for="room:r1"] [data-schedule-id="r-task"]'))
    expect(container.querySelector('[data-schedule-id="b-task"]')).toBeNull()

    await typeInto(container.querySelector('[data-schedule-field="title"]'), '群提醒')
    await typeInto(container.querySelector('[data-schedule-field="prompt"]'), '提醒大家')
    await typeInto(container.querySelector('[data-schedule-field="time"]'), '09:00')
    await click(container.querySelector('[data-schedule-submit]'))
    expect(runtime.scheduleCreate).toHaveBeenCalledWith({
      target: 'r1',
      title: '群提醒',
      prompt: '提醒大家',
      when: { kind: 'daily', time: '09:00', timeZone: 'UTC' }
    })
  })
})

describe('mounting in settings and room info', () => {
  it('settings_and_room_info_mount_section', async () => {
    const runtime = createRuntime({
      models: vi.fn(async () => ({ models: [] })),
      presets: vi.fn(async () => ({ presets: [] })),
      efforts: vi.fn(async () => ({ efforts: [] })),
      avatar: vi.fn(async () => ({ image: null, ref: null })),
      connectors: vi.fn(async () => ({ connectors: [], mail: { accounts: [] } })),
      templateTasks: vi.fn(async () => ({ available: true, tasks: [] })),
      jobList: vi.fn(async () => ({ available: true, jobs: [] }))
    })
    const store = {
      subscribe: () => () => {},
      getSnapshot: () => null,
      refreshBots: vi.fn(async () => {}),
      refreshDesktop: vi.fn(async () => {})
    }
    const api = {
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] }))
    }
    const bot = {
      id: 'b1',
      name: '测试 Bot',
      role: '助手',
      instructions: '你是助手',
      workDir: '~/鹏宝 Bot/测试',
      sessionId: 'sess-b1'
    }
    await renderElement(h(BotSettingsDialog, {
      open: true,
      bot,
      bots: [bot],
      store,
      runtime,
      api,
      t: zhT,
      onClose: vi.fn(),
      onChanged: vi.fn()
    }))
    await waitFor(() => container.querySelector('[data-schedules-for="bot:b1"]'))
    expect(container.querySelector('[data-schedules-for="bot:b1"]')).toBeTruthy()
    expect(container.querySelector('[data-schedules-for="bot:b1"] [data-schedules-runtime-note]').textContent)
      .toContain(resolveMessage('zh', 'settings.tasksDesktopOnly'))

    await renderElement(h(RoomInfoDialog, {
      room: { id: 'r1', name: '项目组', members: ['b1'], admin: 'b1', mode: 'admin' },
      bots: [bot],
      runtime,
      t: zhT,
      onClose: vi.fn(),
      now: 1700000000000
    }))
    await flush()
    await click(container.querySelector('[data-room-info-tab="schedules"]'))
    await flush()
    await waitFor(() => container.querySelector('[data-room-info-panel="schedules"] [data-schedules-for="room:r1"]'))
    expect(container.querySelector('[data-room-info-panel="schedules"] [data-schedules-for="room:r1"]')).toBeTruthy()
  })
})
