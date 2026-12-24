import { describe, expect, it } from 'vitest'
import {
  SCHEDULE_SLEEP_HINT_KEY,
  formatScheduleSummary,
  scheduleStateLabelKey,
  scheduleStateTone,
  schedulesForOwner,
  schedulesViewOf,
  whenInputToPayload
} from '../packages/pengbao-desktop-bots/src/schedule-model.js'

describe('schedulesViewOf', () => {
  it('normalizes tasks, derives missing state and keeps view flags', () => {
    const view = schedulesViewOf({
      available: true,
      canPause: true,
      tasks: [
        { id: 't1', sessionId: 'sess1', botId: 'b1', title: '每日汇总', prompt: '汇总', kind: 'daily', status: 'active', state: 'scheduled', scheduledAt: '2026-12-25T01:00:00Z', time: '09:00', timeZone: 'Asia/Shanghai', updatedAt: '2026-12-24T00:00:00Z' },
        { id: 't2', sessionId: 'sess1', botId: 'b1', title: '暂停', status: 'paused' },
        { id: 't3', sessionId: 'sess1', botId: 'b1', title: '结束', status: 'done' },
        { id: 't4', sessionId: 'sess1', botId: 'b1', title: '过期', status: 'active', overdue: true },
        { id: 't5', sessionId: 'sess1', roomId: 'r1', title: '每半小时', kind: 'every', status: 'active', everySeconds: 1800 },
        { id: 't6' }
      ]
    })

    expect(view.available).toBe(true)
    expect(view.canPause).toBe(true)
    expect(view.restartRequired).toBe(false)
    expect(view.canEnable).toBe(false)

    expect(view.tasks.map(task => task.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 't6'])
    expect(view.tasks.map(task => task.state)).toEqual(['scheduled', 'paused', 'finished', 'overdue', 'scheduled', 'unknown'])

    const first = view.tasks[0]
    expect(first).toMatchObject({
      id: 't1',
      sessionId: 'sess1',
      botId: 'b1',
      title: '每日汇总',
      prompt: '汇总',
      kind: 'daily',
      status: 'active',
      state: 'scheduled',
      scheduledAt: '2026-12-25T01:00:00Z',
      time: '09:00',
      timeZone: 'Asia/Shanghai',
      updatedAt: '2026-12-24T00:00:00Z'
    })
    expect(typeof first.ownerName).toBe('string')

    const every = view.tasks[4]
    expect(every.roomId).toBe('r1')
    expect(every.ownerName).toBe('')
    expect(every.everySeconds).toBe(1800)
    expect(every.prompt).toBe('')
    expect(every.title).toBe('每半小时')
    expect(every.state).toBe('scheduled')

    const fallback = view.tasks[5]
    expect(fallback.sessionId).toBe('')
    expect(fallback.title).toBe('t6')
    expect(fallback.state).toBe('unknown')
  })

  it('handles unavailable and malformed views', () => {
    const disabled = schedulesViewOf({ available: false, reason: 'disabled', canEnable: true, tasks: [] })
    expect(disabled.available).toBe(false)
    expect(disabled.canPause).toBe(false)
    expect(disabled.canEnable).toBe(true)
    expect(disabled.restartRequired).toBe(false)
    expect(disabled.reason).toBe('disabled')
    expect(disabled.tasks).toEqual([])

    const restart = schedulesViewOf({ available: false, restartRequired: true })
    expect(restart.restartRequired).toBe(true)

    const malformed = schedulesViewOf(null)
    expect(malformed).toMatchObject({
      available: false,
      canPause: false,
      restartRequired: false,
      canEnable: false,
      tasks: []
    })
  })
})

describe('schedulesForOwner', () => {
  const tasks = [
    { id: 'a', botId: 'b1', roomId: undefined },
    { id: 'b', botId: 'b2' },
    { id: 'c', roomId: 'r1' },
    { id: 'd', botId: 'b1', roomId: 'r1' }
  ]

  it('filters by botId or roomId only', () => {
    expect(schedulesForOwner(tasks, { botId: 'b1' }).map(task => task.id)).toEqual(['a', 'd'])
    expect(schedulesForOwner(tasks, { roomId: 'r1' }).map(task => task.id)).toEqual(['c', 'd'])
    expect(schedulesForOwner(tasks, { botId: 'b1', roomId: 'r1' }).map(task => task.id)).toEqual(['a', 'c', 'd'])
    expect(schedulesForOwner(tasks, {})).toEqual([])
    expect(schedulesForOwner(null, { botId: 'b1' })).toEqual([])
    expect(schedulesForOwner({ tasks }, { botId: 'b2' }).map(task => task.id)).toEqual(['b'])
  })
})

describe('whenInputToPayload', () => {
  it('builds valid payloads for each frequency', () => {
    expect(whenInputToPayload({ kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }))
      .toEqual({ kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' })
    expect(whenInputToPayload({ kind: 'weekly', time: '09:30', weekdays: ['3', 1, 3], timeZone: 'Asia/Shanghai' }))
      .toEqual({ kind: 'weekly', time: '09:30', weekdays: [1, 3], timeZone: 'Asia/Shanghai' })
    expect(whenInputToPayload({ kind: 'every', minutes: '30' })).toEqual({ kind: 'every', minutes: 30 })
    expect(whenInputToPayload({ kind: 'every', minutes: 10080 })).toEqual({ kind: 'every', minutes: 10080 })
    const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    expect(whenInputToPayload({ kind: 'at', at: future })).toEqual({ kind: 'at', at: new Date(future).toISOString() })
  })

  it('uses the local time zone when none is provided', () => {
    const payload = whenInputToPayload({ kind: 'daily', time: '09:00' })
    expect(payload.kind).toBe('daily')
    expect(typeof payload.timeZone).toBe('string')
    expect(payload.timeZone.trim()).not.toBe('')
  })

  it('returns inline errors for invalid inputs', () => {
    expect(whenInputToPayload({ kind: 'daily', time: '25:00', timeZone: 'Asia/Shanghai' })).toEqual({ error: 'time' })
    expect(whenInputToPayload({ kind: 'daily', time: '9:00', timeZone: 'Asia/Shanghai' })).toEqual({ error: 'time' })
    expect(whenInputToPayload({ kind: 'daily', time: '' })).toEqual({ error: 'time' })
    expect(whenInputToPayload({ kind: 'weekly', time: '09:00', weekdays: [], timeZone: 'Asia/Shanghai' })).toEqual({ error: 'weekdays' })
    expect(whenInputToPayload({ kind: 'weekly', time: '09:00', weekdays: [0, 8], timeZone: 'Asia/Shanghai' })).toEqual({ error: 'weekdays' })
    expect(whenInputToPayload({ kind: 'every', minutes: 0 })).toEqual({ error: 'minutes' })
    expect(whenInputToPayload({ kind: 'every', minutes: '10081' })).toEqual({ error: 'minutes' })
    expect(whenInputToPayload({ kind: 'every', minutes: 1.5 })).toEqual({ error: 'minutes' })
    expect(whenInputToPayload({ kind: 'at', at: '2020-01-01T10:00' })).toEqual({ error: 'at' })
    expect(whenInputToPayload({ kind: 'at', at: 'not-a-date' })).toEqual({ error: 'at' })
    expect(whenInputToPayload({ kind: 'at', at: '' })).toEqual({ error: 'at' })
  })
})

describe('formatScheduleSummary', () => {
  it('formats all four frequencies', () => {
    expect(formatScheduleSummary({ kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' })).toBe('每天 09:00')
    expect(formatScheduleSummary({ kind: 'weekly', weekdays: [5, 1, 3, 1], time: '09:00', timeZone: 'Asia/Shanghai' })).toBe('每周一三五 09:00')
    expect(formatScheduleSummary({ kind: 'every', everySeconds: 1800 })).toBe('每 30 分钟')
    expect(formatScheduleSummary({
      kind: 'at',
      scheduledAt: '2026-12-25T02:00:00Z',
      timeZone: 'Asia/Shanghai'
    })).toBe('2026-12-25 10:00')
  })

  it('localizes summaries for English and truncates seconds from clock times', () => {
    expect(formatScheduleSummary({ kind: 'daily', time: '09:00:00', timeZone: 'Asia/Shanghai' })).toBe('每天 09:00')
    expect(formatScheduleSummary({ kind: 'weekly', weekdays: [1, 3, 5], time: '09:00:00' })).toBe('每周一三五 09:00')
    const en = { locale: 'en' }
    expect(formatScheduleSummary({ kind: 'daily', time: '09:00:00', timeZone: 'Asia/Shanghai' }, en)).toBe('Daily at 09:00')
    expect(formatScheduleSummary({ kind: 'weekly', weekdays: [1, 3, 5], time: '09:00' }, en)).toBe('Weekly on Mon, Wed, Fri at 09:00')
    expect(formatScheduleSummary({ kind: 'every', everySeconds: 1800 }, en)).toBe('Every 30 minutes')
    expect(formatScheduleSummary({ kind: 'every', everySeconds: 45 }, en)).toBe('Every 45 seconds')
    expect(formatScheduleSummary({ kind: 'every' }, en)).toBe('Recurring')
    expect(formatScheduleSummary({ kind: 'daily' }, en)).toBe('Daily')
    const t = (key, params) => `${key}:${JSON.stringify(params ?? {})}`
    expect(formatScheduleSummary({ kind: 'daily', time: '07:30' }, { t, locale: 'en' }))
      .toBe('schedule.summary.daily:{"time":"07:30"}')
  })

  it('falls back gracefully for missing fields', () => {
    expect(formatScheduleSummary(null)).toBe('')
    expect(formatScheduleSummary({ title: 'x' })).toBe('')
  })
})

describe('schedule state labels and tones', () => {
  it('maps states to locale keys and tones', () => {
    expect(SCHEDULE_SLEEP_HINT_KEY).toBe('schedule.sleepHint')
    expect(scheduleStateLabelKey('scheduled')).toBe('schedule.state.scheduled')
    expect(scheduleStateLabelKey('overdue')).toBe('schedule.state.overdue')
    expect(scheduleStateLabelKey('paused')).toBe('schedule.state.paused')
    expect(scheduleStateLabelKey('finished')).toBe('schedule.state.finished')
    expect(scheduleStateLabelKey('unknown')).toBe('schedule.state.unknown')
    expect(scheduleStateLabelKey('bogus')).toBe('schedule.state.unknown')

    expect(scheduleStateTone('scheduled')).toBe('ok')
    expect(scheduleStateTone('overdue')).toBe('warn')
    expect(scheduleStateTone('paused')).toBe('muted')
    expect(scheduleStateTone('finished')).toBe('muted')
    expect(scheduleStateTone('unknown')).toBe('muted')
  })
})
