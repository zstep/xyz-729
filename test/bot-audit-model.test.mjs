import { describe, expect, it } from 'vitest'
import { auditEventLabelKey, buildAuditTimeline } from '../packages/pengbao-desktop-bots/src/audit-model.js'

describe('audit timeline model', () => {
  it('builds_ordered_timeline_from_work_calls_waits_inbox', () => {
    const work = {
      workId: 'w1',
      workRef: 'W7',
      botId: 'b1',
      kind: 'room_work',
      status: 'done',
      title: '写简报',
      createdAt: 10,
      startedAt: 20,
      finishedAt: 50,
      summary: '简报完成'
    }
    const detail = {
      work,
      calls: [
        {
          callId: 'c1',
          parentWorkId: 'w1',
          childWorkId: 'w9',
          callerBotId: 'b1',
          calleeBotId: 'b2',
          status: 'done',
          createdAt: 15,
          settledAt: 40,
          deliveredAt: 45,
          resultSummary: '子任务完成'
        }
      ],
      waits: [{ waitId: 'q1', workId: 'w1', kind: 'call', targetId: 'c1', createdAt: 25, resolvedAt: 30 }],
      inbox: [{ id: 'i1', seq: 1, kind: 'result', at: 48, summary: '结果摘要' }]
    }
    const result = buildAuditTimeline(detail, { bots: { b1: { name: '鹏宝' } }, rooms: {} })

    expect(result.work).toBe(work)
    expect(result.work.workRef).toBe('W7')

    const events = result.events
    expect(events.map(event => event.at)).toEqual([10, 15, 20, 25, 30, 40, 45, 48, 50])
    expect(events.map(event => event.kind)).toEqual([
      'delegated',
      'delegated',
      'started',
      'waiting',
      'answered',
      'settled',
      'settled',
      'settled',
      'settled'
    ])

    const callDelegated = events.find(event => event.at === 15)
    expect(callDelegated.actor).toEqual({ kind: 'bot', botId: 'b1', name: '鹏宝' })
    expect(callDelegated.text).toBe('鹏宝 委派给 b2')
    expect(events.find(event => event.at === 25).actor).toEqual({ kind: 'bot', botId: 'b1', name: '鹏宝' })
    expect(events.find(event => event.at === 30).kind).toBe('answered')
    expect(events.find(event => event.at === 48).text).toBe('结果摘要')

    for (const event of events) {
      expect(typeof event.id).toBe('string')
      expect(typeof event.at).toBe('number')
      expect(['bot', 'user', 'system']).toContain(event.actor.kind)
      expect(typeof event.actor.name).toBe('string')
      expect(typeof event.text).toBe('string')
    }
  })

  it('failed_and_stopped_outcomes_and_missing_fields', () => {
    const failed = buildAuditTimeline(
      {
        work: {
          workId: 'wf',
          workRef: 'W8',
          botId: 'b1',
          kind: 'task',
          status: 'failed',
          title: '失败任务',
          createdAt: 1,
          startedAt: 2,
          finishedAt: 3,
          error: 'boom'
        }
      },
      { bots: [{ id: 'b1', name: '鹏宝' }] }
    )
    expect(failed.events.map(event => event.kind)).toEqual(['queued', 'started', 'failed'])
    expect(failed.events[2].text).toBe('boom')

    const stopped = buildAuditTimeline({
      work: { workId: 'ws', workRef: 'W9', botId: 'b1', status: 'stopped', createdAt: 1, finishedAt: 2 }
    })
    expect(stopped.events.map(event => event.kind)).toEqual(['queued', 'stopped'])

    expect(() => buildAuditTimeline({ work: { workId: 'w1', status: 'done', createdAt: 1 } })).not.toThrow()
    expect(buildAuditTimeline({})).toEqual({ work: null, events: [] })
    expect(buildAuditTimeline()).toEqual({ work: null, events: [] })
    expect(buildAuditTimeline({ calls: null, waits: undefined, inbox: 'bad' })).toEqual({ work: null, events: [] })
  })

  it('circular_or_duplicate_rows_do_not_loop_or_duplicate', () => {
    const callA = {
      callId: 'c1',
      parentWorkId: 'w2',
      childWorkId: 'w1',
      callerBotId: 'b1',
      calleeBotId: 'b2',
      status: 'done',
      createdAt: 1,
      settledAt: 2
    }
    const callB = {
      callId: 'c2',
      parentWorkId: 'w1',
      childWorkId: 'w2',
      callerBotId: 'b2',
      calleeBotId: 'b1',
      status: 'done',
      createdAt: 3,
      settledAt: 4
    }
    callA.calls = [callB]
    callB.calls = [callA]

    const detail = {
      work: { workId: 'w1', workRef: 'W7', botId: 'b1', kind: 'room_work', status: 'done', createdAt: 1, finishedAt: 9 },
      calls: [callA, callB],
      waits: [],
      inbox: [
        { seq: 1, kind: 'result', at: 5, summary: '结果' },
        { seq: 1, kind: 'result', at: 5, summary: '结果' },
        { id: 'n1', kind: 'note', at: 6, text: '备注' },
        { id: 'n1', kind: 'note', at: 6, text: '备注' }
      ]
    }

    const started = Date.now()
    const result = buildAuditTimeline(detail, { bots: { b1: '鹏宝', b2: '业务 Bot' } })
    const elapsed = Date.now() - started

    expect(elapsed).toBeLessThan(50)
    expect(result.events).toHaveLength(8)
    expect(result.events.filter(event => event.kind === 'note')).toHaveLength(1)
    expect(result.events.filter(event => event.kind === 'delegated')).toHaveLength(3)
    const keys = result.events.map(event => `${event.kind}|${event.at}|${event.id}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('event_labels_are_complete', () => {
    const kinds = ['delegated', 'queued', 'started', 'waiting', 'settled', 'failed', 'stopped', 'note', 'answered']
    for (const kind of kinds) {
      expect(auditEventLabelKey(kind)).toBe(`audit.kind.${kind}`)
      expect(auditEventLabelKey(kind).startsWith('audit.kind.')).toBe(true)
    }
  })
})