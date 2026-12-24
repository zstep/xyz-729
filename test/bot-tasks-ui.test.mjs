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

import { BotTasksSection, botSchedulesOf, taskWhenFromForm } from '../packages/pengbao-desktop-bots/src/bot-tasks.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const botFixture = { id: 'b1', name: '测试 Bot', sessionId: 'sess-b1' }

const manifestTasksFixture = [
  {
    key: 'daily',
    title: '每日跟进',
    prompt: '生成跟进清单',
    trigger: { daily: { time: '09:00', time_zone: 'Asia/Shanghai' } },
    enabled: false
  },
  {
    key: 'weekly',
    title: '每周汇总',
    prompt: '汇总本周进展',
    trigger: 'every monday',
    enabled: false
  }
]

function runtimeFixture(overrides = {}) {
  const state = {
    templateView: { available: true, tasks: [] },
    schedulesView: { available: true, canPause: true, tasks: [] },
    jobsView: { available: true, jobs: [] }
  }
  const runtime = {
    templateTasks: vi.fn(async () => state.templateView),
    templateTaskEnable: vi.fn(async () => state.templateView),
    templateTaskDisable: vi.fn(async () => state.templateView),
    templateTaskDelete: vi.fn(async () => state.templateView),
    schedules: vi.fn(async () => state.schedulesView),
    scheduleEnable: vi.fn(async () => state.schedulesView),
    scheduleCreate: vi.fn(async () => state.schedulesView),
    schedulePause: vi.fn(async () => state.schedulesView),
    scheduleDelete: vi.fn(async () => state.schedulesView),
    jobList: vi.fn(async () => state.jobsView),
    jobRead: vi.fn(async () => ({ job: { id: 'j1' }, from: 0, next: 11, lossy: false, text: 'all tests passed', chunks: [] })),
    jobKill: vi.fn(async () => ({ outcome: 'killed', job: { id: 'j1' } })),
    ...overrides
  }
  return { runtime, state }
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
    await Promise.resolve()
  })
}

async function waitFor(predicate, attempts = 40) {
  for (let index = 0; index < attempts; index += 1) {
    await flush()
    if (predicate()) return true
  }
  return predicate()
}

async function renderSection({
  bot = botFixture,
  runtime,
  manifest = [],
  now,
  onChanged = vi.fn()
} = {}) {
  await act(async () => {
    root.render(React.createElement(BotTasksSection, {
      bot,
      runtime,
      manifestTasks: manifest,
      t: zhT,
      ...(now === undefined ? {} : { now }),
      onChanged
    }))
  })
  return { onChanged }
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function setNativeInputValue(element, value) {
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(element, value)
  element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}

async function changeValue(element, value) {
  expect(element, 'input target').toBeTruthy()
  await act(async () => {
    setNativeInputValue(element, value)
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

describe('taskWhenFromForm', () => {
  it('builds schedule-create when payloads for every trigger kind', () => {
    expect(taskWhenFromForm({
      kind: 'daily',
      time: '09:00',
      timeZone: 'Asia/Shanghai'
    })).toEqual({ kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' })
    expect(taskWhenFromForm({
      kind: 'weekly',
      time: '09:30',
      weekdays: ['3', 1, 3],
      timeZone: 'Asia/Shanghai'
    })).toEqual({ kind: 'weekly', time: '09:30', weekdays: [1, 3], timeZone: 'Asia/Shanghai' })
    expect(taskWhenFromForm({ kind: 'every', minutes: '30' })).toEqual({ kind: 'every', minutes: 30 })
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    expect(taskWhenFromForm({ kind: 'at', at: future })).toEqual({ kind: 'at', at: new Date(future).toISOString() })
  })

  it('rejects invalid times, intervals, weekdays and past one-time triggers', () => {
    expect(taskWhenFromForm({ kind: 'at', at: '2020-01-01T10:00' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'at', at: '' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'daily', time: '9:00', timeZone: 'Asia/Shanghai' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'daily', time: '25:00', timeZone: 'Asia/Shanghai' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'daily', time: '09:00', timeZone: '' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'weekly', time: '09:00', weekdays: [], timeZone: 'Asia/Shanghai' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'weekly', time: '09:00', weekdays: [0, 8], timeZone: 'Asia/Shanghai' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'every', minutes: '0' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'every', minutes: '10081' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'every', minutes: '1.5' })).toBeNull()
    expect(taskWhenFromForm({ kind: 'cron' })).toBeNull()
    expect(taskWhenFromForm(null)).toBeNull()
  })
})

describe('botSchedulesOf', () => {
  it('matches schedules by Bot id or Bot session id and ignores others', () => {
    const view = {
      available: true,
      tasks: [
        { id: 's1', botId: 'b1', sessionId: 'sess-b1' },
        { id: 's2', botId: 'b2', sessionId: 'sess-b2' },
        { id: 's3', sessionId: 'sess-b1' },
        { id: 's4', botId: 'b1', sessionId: 'other' },
        { id: 's5', botId: 'b3', sessionId: 'sess-b3' }
      ]
    }
    expect(botSchedulesOf(view, botFixture).map(task => task.id)).toEqual(['s1', 's3', 's4'])
    expect(botSchedulesOf({ tasks: [{ id: 's1', botId: 'b1' }] }, { id: 'b1' }).map(task => task.id)).toEqual(['s1'])
    expect(botSchedulesOf(null, botFixture)).toEqual([])
  })
})

describe('BotTasksSection', () => {
  it('renders the desktop-only note and falls back to manifest example tasks when template tasks fail', async () => {
    const { runtime } = runtimeFixture({
      templateTasks: vi.fn(async () => {
        throw new BotRpcError('bot/not-found', 'Unknown endpoint bot-template-tasks', 200)
      })
    })
    await renderSection({ runtime, manifest: manifestTasksFixture })
    await waitFor(() => container.querySelector('[data-schedules-runtime-note]'))

    const note = container.querySelector('[data-schedules-runtime-note]')
    expect(note.textContent).toContain('只在鹏宝桌面端运行时执行')
    expect(note.textContent).toBe(resolveMessage('zh', 'settings.tasksDesktopOnly'))

    await waitFor(() => container.querySelector('[data-template-tasks-fallback]'))
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.templateTasksFallback'))
    expect(container.querySelector('[data-settings-task="daily"]').textContent).toContain('每日跟进')
    expect(container.querySelector('[data-settings-task="daily"]').textContent).toContain('09:00')
    expect(container.querySelector('[data-settings-task="weekly"]').textContent).toContain('every monday')
    expect(container.querySelectorAll('[data-settings-task-default-off]')).toHaveLength(2)
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.tasksDefaultOff'))
  })

  it('lists template tasks and enables, disables, restarts and deletes them', async () => {
    const { runtime, state } = runtimeFixture()
    state.templateView = {
      available: true,
      tasks: [
        {
          key: 'daily-digest',
          title: '每日摘要',
          prompt: '汇总今天的消息',
          trigger: { daily: { time: '09:00', time_zone: 'Asia/Shanghai' } },
          state: 'off'
        },
        {
          key: 'cron-job',
          title: '定时脚本',
          prompt: '跑脚本',
          trigger: { cron: '0 9 * * *' },
          state: 'unsupported'
        },
        {
          key: 'weekly-report',
          title: '周报',
          prompt: '汇总本周',
          trigger: { weekly: { time: '09:00', time_zone: 'Asia/Shanghai', weekdays: [1] } },
          state: 'active'
        },
        {
          key: 'paused-task',
          title: '暂停的任务',
          prompt: '继续',
          trigger: { daily: { time: '10:00', time_zone: 'Asia/Shanghai' } },
          state: 'paused'
        },
        {
          key: 'missing-task',
          title: '失效的任务',
          prompt: '重开',
          trigger: { daily: { time: '11:00', time_zone: 'Asia/Shanghai' } },
          state: 'missing'
        }
      ]
    }
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-template-task="daily-digest"]'))

    const daily = container.querySelector('[data-template-task="daily-digest"]')
    const enable = daily.querySelector('[data-template-task-enable]')
    expect(enable.textContent).toContain('开启')
    expect(enable.disabled).toBe(false)
    await click(enable)
    expect(runtime.templateTaskEnable).toHaveBeenCalledWith('b1', 'daily-digest')
    expect(onChanged).toHaveBeenCalled()

    const cron = container.querySelector('[data-template-task="cron-job"]')
    expect(cron.textContent).toMatch(/cron/iu)
    const cronButton = cron.querySelector('button')
    expect(cronButton).toBeTruthy()
    expect(cronButton.disabled).toBe(true)
    expect(runtime.templateTaskEnable).not.toHaveBeenCalledWith('b1', 'cron-job')

    const weekly = container.querySelector('[data-template-task="weekly-report"]')
    expect(weekly.querySelector('[data-template-task-disable]').textContent).toContain('关闭')
    expect(weekly.querySelector('[data-template-task-delete]').textContent).toContain('删除')
    await click(weekly.querySelector('[data-template-task-disable]'))
    expect(runtime.templateTaskDisable).toHaveBeenCalledWith('b1', 'weekly-report')
    await click(container.querySelector('[data-template-task="weekly-report"] [data-template-task-delete]'))
    expect(runtime.templateTaskDelete).toHaveBeenCalledWith('b1', 'weekly-report')

    const paused = container.querySelector('[data-template-task="paused-task"]')
    expect(paused.querySelector('[data-template-task-enable]').textContent).toContain('开启')
    expect(paused.querySelector('[data-template-task-delete]')).toBeTruthy()

    const missing = container.querySelector('[data-template-task="missing-task"]')
    const restart = missing.querySelector('[data-template-task-enable]')
    expect(restart.textContent).toContain('重新开启')
    await click(restart)
    expect(runtime.templateTaskEnable).toHaveBeenCalledWith('b1', 'missing-task')
  })

  it('lists the Bot schedules and pauses, resumes and deletes them', async () => {
    const { runtime, state } = runtimeFixture()
    state.schedulesView = {
      available: true,
      canPause: true,
      tasks: [
        {
          id: 's1',
          title: '晨报',
          botId: 'b1',
          sessionId: 'sess-b1',
          state: 'scheduled',
          scheduledAt: '2026-12-25T01:00:00.000Z'
        },
        {
          id: 's-paused',
          title: '暂停的报告',
          botId: 'b1',
          sessionId: 'sess-b1',
          state: 'paused',
          scheduledAt: '2026-12-26T01:00:00.000Z'
        },
        {
          id: 's-other',
          title: '别人的任务',
          botId: 'b2',
          sessionId: 'sess-b2',
          state: 'scheduled',
          scheduledAt: '2026-12-25T02:00:00.000Z'
        }
      ]
    }
    const { onChanged } = await renderSection({
      runtime,
      now: () => new Date('2026-12-24T00:00:00.000Z')
    })
    await waitFor(() => container.querySelector('[data-schedule-id="s1"]'))

    expect(container.querySelector('[data-schedule-id="s-other"]')).toBeNull()
    const row = container.querySelector('[data-schedule-id="s1"]')
    expect(row.textContent).toContain('晨报')
    expect(row.textContent).toContain(resolveMessage('zh', 'settings.taskStateScheduled'))
    const nextAt = row.querySelector('[data-schedule-next-at]')
    expect(nextAt).toBeTruthy()
    const nextWake = row.querySelector('[data-schedule-next]')
    expect(nextWake).toBeTruthy()
    expect(nextWake.textContent).toContain(resolveMessage('zh', 'settings.nextRunAt', { time: '' }).trim())
    expect(nextWake.textContent).toContain('2026')

    await click(row.querySelector('[data-schedule-pause]'))
    expect(runtime.schedulePause).toHaveBeenCalledWith({ id: 's1', sessionId: 'sess-b1', active: false })

    const pausedRow = container.querySelector('[data-schedule-id="s-paused"]')
    expect(pausedRow.querySelector('[data-schedule-pause]')).toBeNull()
    await click(pausedRow.querySelector('[data-schedule-resume]'))
    expect(runtime.schedulePause).toHaveBeenCalledWith({ id: 's-paused', sessionId: 'sess-b1', active: true })

    await click(container.querySelector('[data-schedule-id="s1"] [data-schedule-delete]'))
    expect(runtime.scheduleDelete).not.toHaveBeenCalled()
    expect(container.querySelector('[data-schedule-delete-confirm]')).toBeTruthy()
    await click(container.querySelector('[data-schedule-delete-confirm]'))
    expect(runtime.scheduleDelete).toHaveBeenCalledWith({ id: 's1', sessionId: 'sess-b1' })
    expect(onChanged).toHaveBeenCalled()
  })

  it('shows the next wake time in local time and marks due or paused schedules', async () => {
    const { runtime, state } = runtimeFixture()
    const futureAt = '2026-12-25T01:00:00.000Z'
    const dueAt = '2026-12-24T00:00:00.000Z'
    const pausedAt = '2026-12-24T00:00:00.000Z'
    state.schedulesView = {
      available: true,
      canPause: true,
      tasks: [
        {
          id: 's-future',
          title: '晨报',
          botId: 'b1',
          sessionId: 'sess-b1',
          state: 'scheduled',
          scheduledAt: futureAt
        },
        {
          id: 's-due',
          title: '到期的任务',
          botId: 'b1',
          sessionId: 'sess-b1',
          state: 'overdue',
          scheduledAt: dueAt
        },
        {
          id: 's-paused',
          title: '暂停的任务',
          botId: 'b1',
          sessionId: 'sess-b1',
          state: 'paused',
          scheduledAt: pausedAt
        }
      ]
    }
    await renderSection({ runtime, now: () => Date.parse('2026-12-24T01:00:00.000Z') })
    await waitFor(() => container.querySelector('[data-schedule-id="s-future"]'))

    const expectedFuture = new Intl.DateTimeFormat('zh', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(futureAt))
    const future = container.querySelector('[data-schedule-id="s-future"]')
    const futureNext = future.querySelector('[data-schedule-next]')
    expect(futureNext).toBeTruthy()
    expect(futureNext.getAttribute('data-schedule-next')).toBe('scheduled')
    expect(futureNext.textContent).toBe(resolveMessage('zh', 'settings.nextRunAt', { time: expectedFuture }))
    expect(futureNext.textContent).toContain('下次唤醒：')
    expect(futureNext.textContent).toContain(expectedFuture)

    const due = container.querySelector('[data-schedule-id="s-due"]')
    const dueNext = due.querySelector('[data-schedule-next]')
    expect(dueNext).toBeTruthy()
    expect(dueNext.getAttribute('data-schedule-next')).toBe('due')
    expect(dueNext.textContent).toBe(resolveMessage('zh', 'settings.nextWakeDue'))
    expect(dueNext.textContent).not.toContain(expectedFuture)

    const paused = container.querySelector('[data-schedule-id="s-paused"]')
    expect(paused.textContent).toContain(resolveMessage('zh', 'settings.taskStatePaused'))
    expect(paused.querySelector('[data-schedule-resume]')).toBeTruthy()
    const pausedNext = paused.querySelector('[data-schedule-next]')
    expect(pausedNext).toBeTruthy()
    expect(pausedNext.getAttribute('data-schedule-next')).toBe('paused')
    expect(pausedNext.textContent).toBe(resolveMessage('zh', 'settings.taskStatePaused'))
    expect(pausedNext.textContent).not.toContain('下次唤醒')
  })

  it('creates daily and every schedules from the form and rejects invalid triggers', async () => {
    const { runtime, state } = runtimeFixture()
    state.schedulesView = { available: true, canPause: true, tasks: [] }
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-task-submit]'))

    await changeValue(container.querySelector('[data-task-field="title"]'), '周报')
    await changeValue(container.querySelector('[data-task-field="prompt"]'), '汇总本周')
    await changeValue(container.querySelector('[data-task-field="time"]'), '09:00')
    await changeValue(container.querySelector('[data-task-field="timeZone"]'), 'Asia/Shanghai')
    await click(container.querySelector('[data-task-submit]'))

    expect(runtime.scheduleCreate).toHaveBeenCalledWith({
      target: 'b1',
      title: '周报',
      prompt: '汇总本周',
      when: { kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }
    })
    expect(onChanged).toHaveBeenCalled()
    expect(container.querySelector('[data-task-field="title"]').value).toBe('')
    expect(container.querySelector('[data-task-field="prompt"]').value).toBe('')
    const schedulesCallsAfterCreate = runtime.schedules.mock.calls.length
    expect(schedulesCallsAfterCreate).toBeGreaterThanOrEqual(2)

    await changeValue(container.querySelector('[data-task-field="title"]'), '轮询')
    await changeValue(container.querySelector('[data-task-field="prompt"]'), '检查状态')
    await selectValue(container.querySelector('[data-task-field="kind"]'), 'every')
    await changeValue(container.querySelector('[data-task-field="minutes"]'), '30')
    await click(container.querySelector('[data-task-submit]'))
    expect(runtime.scheduleCreate).toHaveBeenLastCalledWith({
      target: 'b1',
      title: '轮询',
      prompt: '检查状态',
      when: { kind: 'every', minutes: 30 }
    })

    const createCalls = runtime.scheduleCreate.mock.calls.length
    await changeValue(container.querySelector('[data-task-field="title"]'), '过去')
    await changeValue(container.querySelector('[data-task-field="prompt"]'), '不该提交')
    await selectValue(container.querySelector('[data-task-field="kind"]'), 'at')
    await changeValue(container.querySelector('[data-task-field="at"]'), '2020-01-01T10:00')
    await click(container.querySelector('[data-task-submit]'))
    expect(runtime.scheduleCreate).toHaveBeenCalledTimes(createCalls)
    const formError = container.querySelector('[data-task-form-error]')
    expect(formError).toBeTruthy()
    expect(formError.textContent.trim()).not.toBe('')
  })

  it('shows the unavailable reason and enables schedules when allowed', async () => {
    const { runtime, state } = runtimeFixture()
    state.schedulesView = { available: false, canEnable: true, reason: 'disabled', tasks: [] }
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-schedules-unavailable]'))

    const unavailable = container.querySelector('[data-schedules-unavailable]')
    expect(unavailable.textContent).toContain(resolveMessage('zh', 'settings.taskUnavailable'))
    expect(unavailable.textContent).toContain(resolveMessage('zh', 'settings.taskEnableSchedules'))
    expect(unavailable.textContent).toContain('需要在 DSH 中启用定时任务服务')
    const enable = container.querySelector('[data-schedule-enable]')
    expect(enable).toBeTruthy()
    await click(enable)
    expect(runtime.scheduleEnable).toHaveBeenCalledTimes(1)
    expect(runtime.schedules.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('lists background jobs, reads their output and stops them', async () => {
    const { runtime, state } = runtimeFixture()
    state.jobsView = {
      available: true,
      jobs: [{
        id: 'j1',
        kind: 'shell',
        label: 'npm test',
        status: 'running',
        detail: 'step 2',
        progress: '50%'
      }]
    }
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-job-id="j1"]'))

    const row = container.querySelector('[data-job-id="j1"]')
    expect(row.textContent).toContain('npm test')
    expect(row.textContent).toContain('step 2')
    expect(row.textContent).toContain('50%')
    expect(row.textContent).toContain(resolveMessage('zh', 'settings.jobStatusRunning'))

    await click(row.querySelector('[data-job-view-output]'))
    expect(runtime.jobRead).toHaveBeenCalledWith('sess-b1', 'j1')
    await waitFor(() => container.querySelector('[data-job-output="j1"]'))
    const output = container.querySelector('[data-job-output="j1"]')
    expect(output.tagName).toBe('PRE')
    expect(output.textContent).toContain('all tests passed')

    await click(container.querySelector('[data-job-id="j1"] [data-job-stop]'))
    expect(runtime.jobKill).not.toHaveBeenCalled()
    await click(container.querySelector('[data-job-stop-confirm]'))
    expect(runtime.jobKill).toHaveBeenCalledWith('sess-b1', 'j1')
    expect(onChanged).toHaveBeenCalled()
    expect(runtime.jobList.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('shows the empty state when jobs are unavailable or empty', async () => {
    const { runtime, state } = runtimeFixture()
    state.jobsView = { available: false, jobs: [] }
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-jobs-empty]'))
    expect(container.querySelector('[data-jobs-empty]').textContent)
      .toContain(resolveMessage('zh', 'settings.jobsEmpty'))
  })

  it('polls jobList every five seconds while a job is running and clears the timer on unmount', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const { runtime, state } = runtimeFixture()
      state.jobsView = {
        available: true,
        jobs: [{ id: 'j1', kind: 'shell', label: 'npm test', status: 'running', progress: '50%' }]
      }
      await renderSection({ runtime })
      await waitFor(() => container.querySelector('[data-job-id="j1"]'))
      expect(runtime.jobList).toHaveBeenCalledTimes(1)

      await act(async () => {
        vi.advanceTimersByTime(5000)
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(runtime.jobList).toHaveBeenCalledTimes(2)

      await act(async () => {
        root.unmount()
      })
      root = null
      vi.advanceTimersByTime(15000)
      await Promise.resolve()
      expect(runtime.jobList).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})
