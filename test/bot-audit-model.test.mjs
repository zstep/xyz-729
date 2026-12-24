import { describe, expect, it } from 'vitest'
import {
  AUDIT_EVENT_KINDS,
  auditEventLabelKey,
  auditInboxKindOf,
  buildAuditTimeline
} from '../packages/pengbao-desktop-bots/src/audit-model.js'
import { dictionaries, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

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
    expect(callDelegated.text).toBe('')
    expect(callDelegated.textKey).toBe('audit.text.delegated')
    expect(callDelegated.textParams).toEqual({ caller: '鹏宝', callee: 'b2' })
    expect(events.find(event => event.at === 25).actor).toEqual({ kind: 'bot', botId: 'b1', name: '鹏宝' })
    expect(events.find(event => event.at === 30).kind).toBe('answered')
    expect(events.find(event => event.at === 30).textKey).toBe('audit.text.answered')
    expect(events.find(event => event.at === 45).textKey).toBe('audit.text.delivered')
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
    const kinds = ['delegated', 'queued', 'started', 'waiting', 'ask', 'settled', 'failed', 'stopped', 'note', 'answered', 'revise']
    for (const kind of kinds) {
      expect(AUDIT_EVENT_KINDS).toContain(kind)
      expect(auditEventLabelKey(kind)).toBe(`audit.kind.${kind}`)
      expect(typeof dictionaries.zh[auditEventLabelKey(kind)]).toBe('string')
      expect(typeof dictionaries.en[auditEventLabelKey(kind)]).toBe('string')
    }
    // Unknown kinds never resolve to a raw i18n key.
    expect(auditEventLabelKey('bogus')).toBe('audit.kind.note')
    for (const key of ['audit.text.delegated', 'audit.text.delivered', 'audit.text.answered']) {
      expect(typeof dictionaries.zh[key]).toBe('string')
      expect(typeof dictionaries.en[key]).toBe('string')
    }
  })

  it('maps_real_six_inbox_kinds_and_text_never_shows_raw_keys', () => {
    expect(auditInboxKindOf('result')).toBe('settled')
    expect(auditInboxKindOf('request')).toBe('delegated')
    expect(auditInboxKindOf('ask')).toBe('ask')
    expect(auditInboxKindOf('revise')).toBe('revise')
    expect(auditInboxKindOf('answer')).toBe('answered')
    expect(auditInboxKindOf('note')).toBe('note')
    expect(auditInboxKindOf('unknown-kind')).toBe('note')
    expect(auditInboxKindOf('')).toBe('note')

    const detail = {
      work: { workId: 'w1', workRef: 'W1', botId: 'b1', kind: 'task', status: 'running', createdAt: 1 },
      calls: [],
      waits: [],
      inbox: [
        { seq: 1, kind: 'request', status: 'open', createdAt: 10 },
        { seq: 2, kind: 'revise', status: 'open', createdAt: 11 },
        { seq: 3, kind: 'ask', status: 'open', createdAt: 12 },
        { seq: 4, kind: 'answer', status: 'done', createdAt: 13 },
        { seq: 5, kind: 'result', status: 'done', createdAt: 14 },
        { seq: 6, kind: 'note', status: 'done', createdAt: 15 },
        { seq: 7, kind: 'mystery', status: 'done', createdAt: 16 }
      ]
    }
    const result = buildAuditTimeline(detail, { bots: { b1: '鹏宝' } })
    const inboxKinds = result.events.filter(event => event.id.startsWith('inbox:')).map(event => event.kind)
    expect(inboxKinds).toEqual(['delegated', 'revise', 'ask', 'answered', 'settled', 'note', 'note'])
    for (const event of result.events) {
      expect(AUDIT_EVENT_KINDS).toContain(event.kind)
      const key = auditEventLabelKey(event.kind)
      expect(resolveMessage('zh', key)).not.toBe(key)
      expect(resolveMessage('en', key)).not.toBe(key)
      expect(key).not.toMatch(/mystery/)
    }
  })

  it('projection_with_sender_summary_body_previews_and_real_waits', () => {
    const detail = {
      work: {
        workId: 'w1',
        ref: 'W7',
        botId: 'b1',
        botName: '鹏宝',
        kind: 'room_work',
        status: 'done',
        title: '写简报',
        createdAt: 1,
        finishedAt: 50,
        summary: '完成'
      },
      calls: [
        {
          callId: 'c1',
          parentWorkId: 'w1',
          childWorkId: 'w2',
          callerBotId: 'b1',
          callerName: '鹏宝',
          calleeBotId: 'b2',
          calleeName: '业务 Bot',
          status: 'done',
          createdAt: 5,
          settledAt: 20,
          deliveredAt: 25,
          resultSummary: '简报已返回'
        }
      ],
      waits: [
        { id: 'wt1', workId: 'w1', kind: 'question', targetId: 'b2', createdAt: 8, resolvedAt: 12, resolvedBy: 'b1' },
        { id: 'wt2', workId: 'w1', kind: 'approval', targetId: 'b1', createdAt: 9 }
      ],
      inbox: [
        { seq: 1, kind: 'ask', status: 'done', createdAt: 10, senderBotId: 'b2', bodyPreview: '要哪个方案？' },
        { seq: 2, kind: 'result', status: 'done', createdAt: 11, senderBotId: 'b2', summary: '结果摘要' }
      ]
    }
    const result = buildAuditTimeline(detail, { bots: [{ id: 'b1', name: '鹏宝' }, { id: 'b2', name: '业务 Bot' }] })
    const byAt = at => result.events.find(event => event.at === at)
    expect(byAt(8).kind).toBe('waiting')
    expect(byAt(12).kind).toBe('answered')
    expect(byAt(12).textKey).toBe('audit.text.answered')
    expect(byAt(12).actor).toMatchObject({ kind: 'bot', botId: 'b1', name: '鹏宝' })
    expect(byAt(10).kind).toBe('ask')
    expect(byAt(10).actor).toEqual({ kind: 'bot', botId: 'b2', name: '业务 Bot' })
    expect(byAt(10).text).toBe('要哪个方案？')
    expect(byAt(11).kind).toBe('settled')
    expect(byAt(11).text).toBe('结果摘要')
    expect(byAt(25).textKey).toBe('audit.text.delivered')
    expect(byAt(9).kind).toBe('waiting')
  })
})