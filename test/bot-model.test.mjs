import { describe, expect, it } from 'vitest'
import { notificationEventsOf } from '../packages/pengbao-desktop-bots/src/bot-model.js'

describe('notificationEventsOf', () => {
  const bots = [{ id: 'b1', name: '鹏宝', sessionId: 'session-b1' }]

  it('dedupes by id across approvals, cards, requests and inbox items', () => {
    const prev = {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] },
      questions: { 'session-b1': { id: 'q1', question: '选范围' } },
      connectorRequests: { b1: [{ id: 'c1', status: 'pending', name: 'GitHub' }] },
      inbox: { items: [{ id: 'approval:a1', kind: 'approval', ref: 'a1', botId: 'b1' }] }
    }
    const next = {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] },
      questions: { 'session-b1': { id: 'q1', question: '选范围' } },
      connectorRequests: { b1: [{ id: 'c1', status: 'pending', name: 'GitHub' }] },
      inbox: {
        items: [
          { id: 'approval:a1', kind: 'approval', ref: 'a1', botId: 'b1' },
          { id: 'question:q1', kind: 'question', ref: 'q1', botId: 'b1' },
          { id: 'connector:c1', kind: 'connector', ref: 'c1', botId: 'b1' },
          { id: 'blocked:b1', kind: 'blocked', ref: 'b1', botId: 'b1', text: '模型错误' },
          { id: 'blocked:b1', kind: 'blocked', ref: 'b1', botId: 'b1', text: '模型错误' }
        ]
      }
    }
    const result = notificationEventsOf(prev, next, { bots })
    expect(result.added.map(event => event.key)).toEqual(['blocked:b1'])
    expect(result.added[0]).toMatchObject({ kind: 'blocked', botId: 'b1', bodyKey: 'notify.requestBody' })
  })

  it('approximates scheduled completions with an active schedule and ignores paused ones', () => {
    const prev = { bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }
    const next = { bots, work: { bots: {}, approvals: [] } }
    const active = notificationEventsOf(prev, next, {
      bots,
      schedules: { available: true, tasks: [{ id: 's1', botId: 'b1', state: 'scheduled' }] }
    })
    expect(active.completed).toEqual([
      expect.objectContaining({ key: 'schedule:b1', kind: 'schedule', titleKey: 'notify.scheduleTitle' })
    ])
    const paused = notificationEventsOf(prev, next, {
      bots,
      schedules: { available: true, tasks: [{ id: 's1', botId: 'b1', state: 'paused' }] }
    })
    expect(paused.completed).toEqual([
      expect.objectContaining({ key: 'completed:b1', kind: 'completed', titleKey: 'notify.completedTitle' })
    ])
    const finished = notificationEventsOf(prev, next, {
      bots,
      schedules: { available: true, tasks: [{ id: 's1', botId: 'b1', state: 'finished' }] }
    })
    expect(finished.completed[0].kind).toBe('completed')
  })

  it('ignores a missing next state and reports every pending item on the first snapshot', () => {
    expect(notificationEventsOf({ bots, work: { bots: { b1: {} }, approvals: [] } }, null, { bots })).toEqual({
      added: [],
      completed: []
    })
    const first = notificationEventsOf(null, {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] }
    }, { bots })
    expect(first.added.map(event => event.key)).toEqual(['approval:a1'])
  })
})

