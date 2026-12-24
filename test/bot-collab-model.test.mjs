import { describe, expect, it } from 'vitest'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import {
  TASK_STATES,
  botCollabStatus,
  buildInboxSections,
  decisionCardOf,
  mainBotOf,
  normalizeWorkRef,
  summarizeWorks,
  workStateOf
} from '../packages/pengbao-desktop-bots/src/collab-model.js'

describe('collab-model', () => {
  it('maps_every_work_status_to_task_state', () => {
    expect(TASK_STATES).toEqual(['planned', 'running', 'needs_you', 'waiting_external', 'done', 'cancelled'])

    const table = {
      idle: 'planned',
      queued: 'planned',
      running: 'running',
      stopping: 'running',
      waiting: 'waiting_external',
      paused: 'needs_you',
      needs_verification: 'needs_you',
      failed: 'needs_you',
      done: 'done',
      stopped: 'cancelled'
    }
    for (const [status, state] of Object.entries(table)) {
      expect(workStateOf({ status })).toBe(state)
      expect(workStateOf({ id: 'w1', ref: 'W1', status })).toBe(state)
      expect(TASK_STATES).toContain(state)
    }
    expect(workStateOf({ status: 'overdue' })).toBe('waiting_external')
    expect(workStateOf({})).toBe('waiting_external')
    expect(workStateOf(null)).toBe('waiting_external')
  })

  it('bot_status_precedence_and_waiting_never_idle', () => {
    const bots = [
      { id: 'b1', name: '主理 Bot' },
      { id: 'b2', name: '业务 Bot B' },
      { id: 'b3', name: '业务 Bot C' }
    ]
    const work = {
      bots: { b2: { tool: 'write_briefing' } },
      waiting: {
        b2: {
          bots: ['b3'],
          rooms: [],
          for: ['b1'],
          waits: [{ id: 'w9', to: 'b3', name: '业务 Bot C', at: 1 }]
        }
      }
    }
    const inbox = {
      items: [
        { id: 'question:q1', kind: 'question', group: 'decide', ref: 'q1', botId: 'b2', sessionId: 's-b2', text: '要哪个方案？' }
      ]
    }
    const runningWork = { id: 'w3', ref: 'W3', botId: 'b2', status: 'running', state: 'active' }

    // approval wins over needs_you, running and waiting
    const approval = botCollabStatus('b2', { work, approvals: [{ botId: 'b2', tool: 'shell' }], inbox, works: { items: [runningWork] }, bots })
    expect(approval).toMatchObject({ state: 'approval', detail: 'shell' })

    // needs_you wins over running and waiting
    const needsYou = botCollabStatus('b2', { work, approvals: [], inbox, works: { items: [runningWork] }, bots })
    expect(needsYou.state).toBe('needs_you')

    // running wins over waiting even when the work row carries no `state` field
    const running = botCollabStatus('b2', {
      work,
      approvals: [],
      inbox: [],
      works: { items: [{ botId: 'b2', status: 'running', ref: 'W3' }] },
      bots
    })
    expect(running.state).toBe('running')
    expect(running.workRef).toBe('W3')
    expect(running.detail).toBe('write_briefing')

    // waiting names come from waits[].name and `for` resolved through the Bot name table
    const waiting = botCollabStatus('b2', { work, approvals: [], inbox: [], works: { items: [] }, bots })
    expect(waiting.state).toBe('waiting')
    expect(waiting.waitingFor).toContain('业务 Bot C')
    expect(waiting.waitingFor).toContain('主理 Bot')

    // a Bot with only `waiting.for` is still waiting
    const waitingFor = botCollabStatus('b1', {
      work: { waiting: { b1: { bots: [], rooms: [], for: ['b2'], waits: [] } } },
      bots
    })
    expect(waitingFor.state).toBe('waiting')
    expect(waitingFor.waitingFor).toContain('业务 Bot B')

    // waiting Bots must never collapse to idle
    expect(botCollabStatus('b2', { work, bots }).state).not.toBe('idle')

    // idle only when nothing waits on the Bot
    expect(botCollabStatus('b9', { work, approvals: [], inbox: [], works: { items: [] }, bots })).toMatchObject({
      state: 'idle',
      detail: ''
    })
  })

  it('inbox_sections_and_question_decision_card', () => {
    const state = {
      bots: [
        { id: 'b1', name: '主理 Bot' },
        { id: 'b2', name: '业务 Bot' }
      ],
      rooms: [{ id: 'r1', name: '项目组' }],
      questions: {
        's-b1': {
          id: 'q1',
          question: '要哪个方案？',
          detail: '背景：A 方案便宜',
          options: [
            { label: 'A', description: '便宜' },
            { label: 'B', recommended: true }
          ],
          multiSelect: true,
          allowCustom: true
        }
      },
      views: {
        's-b1': { id: 'v1', title: '计划预览', view: { type: 'page', children: [] } }
      },
      work: {
        approvals: [
          { id: 'a1', botId: 'b1', sessionId: 's-b1', tool: 'shell', note: '运行 ls', alwaysAllowable: true },
          { id: 'a2', botId: 'b1', sessionId: 's-b1', tool: 'write_file', alwaysAllowable: false }
        ]
      }
    }
    const inbox = {
      items: [
        { id: 'approval:a1', kind: 'approval', group: 'decide', ref: 'a1', botId: 'b1', sessionId: 's-b1', tool: 'shell', note: '运行 ls', at: 1 },
        { id: 'question:q1', kind: 'question', group: 'decide', ref: 'q1', botId: 'b1', sessionId: 's-b1', text: '要哪个方案？', at: 2 },
        { id: 'view:v1', kind: 'view', group: 'decide', ref: 'v1', botId: 'b1', sessionId: 's-b1', text: '计划预览', at: 3 },
        { id: 'blocked:b2', kind: 'blocked', group: 'fix', ref: 'b2', botId: 'b2', text: 'model_failed', at: 4 },
        { id: 'room-paused:r1', kind: 'room-paused', group: 'fix', ref: 'r1', roomId: 'r1', at: 5 },
        { id: 'learning:l1', kind: 'learning', group: 'suggest', ref: 'l1', botId: 'b2', text: 'skills/x/SKILL.md', at: 6 }
      ]
    }

    const sections = buildInboxSections(inbox, state)
    expect(sections.decide.map(item => item.id)).toEqual(['approval:a1', 'question:q1', 'view:v1'])
    expect(sections.fix.map(item => item.id)).toEqual(['blocked:b2', 'room-paused:r1'])
    expect(sections.suggest.map(item => item.id)).toEqual(['learning:l1'])

    const questionItem = sections.decide.find(item => item.id === 'question:q1')
    expect(questionItem.text).toBe('要哪个方案？')
    expect(questionItem.botName).toBe('主理 Bot')
    expect(questionItem.card).toEqual(state.questions['s-b1'])
    expect(sections.decide.find(item => item.id === 'approval:a1').card.id).toBe('a1')
    expect(sections.decide.find(item => item.id === 'view:v1').card.title).toBe('计划预览')
    expect(sections.fix.find(item => item.id === 'room-paused:r1').roomName).toBe('项目组')
    expect(sections.fix.find(item => item.id === 'room-paused:r1').card).toBeNull()
    expect(sections.suggest[0].card).toBeNull()

    const questionCard = decisionCardOf(questionItem, state)
    expect(questionCard).toMatchObject({
      id: 'question:q1',
      ref: 'q1',
      kind: 'question',
      title: '主理 Bot',
      background: '背景：A 方案便宜',
      question: '要哪个方案？',
      multiSelect: true,
      allowCustom: true,
      sessionId: 's-b1',
      botId: 'b1'
    })
    expect(questionCard.options).toEqual([
      { id: 'opt-0', label: 'A', description: '便宜', recommended: false, value: { selected: ['A'] } },
      { id: 'opt-1', label: 'B', description: undefined, recommended: true, value: { selected: ['B'] } }
    ])

    const approvalItem = sections.decide.find(item => item.id === 'approval:a1')
    const approvalCard = decisionCardOf(approvalItem, state)
    expect(approvalCard).toMatchObject({
      kind: 'approval',
      title: 'shell',
      tool: 'shell',
      background: '运行 ls',
      question: ''
    })
    expect(approvalCard.options.map(option => [option.label, option.value])).toEqual([
      ['允许一次', 'allow'],
      ['总是允许', 'always'],
      ['拒绝', 'reject']
    ])
    expect(approvalCard.options[1].disabled).toBeUndefined()

    const deniedAlways = decisionCardOf(
      { id: 'approval:a2', kind: 'approval', group: 'decide', ref: 'a2', botId: 'b1', sessionId: 's-b1', tool: 'write_file', text: 'write_file', at: 2 },
      state
    )
    expect(deniedAlways.title).toBe('write_file')
    expect(deniedAlways.background).toBe('write_file')
    expect(deniedAlways.options[1]).toMatchObject({
      label: '总是允许',
      value: 'always',
      recommended: false,
      disabled: true
    })

    const viewCard = decisionCardOf(sections.decide.find(item => item.id === 'view:v1'), state)
    expect(viewCard).toMatchObject({ kind: 'view', title: '计划预览', background: '', question: '计划预览', options: [] })

    const blockedCard = decisionCardOf(sections.fix.find(item => item.id === 'blocked:b2'), state)
    expect(blockedCard).toMatchObject({ kind: 'blocked', title: '业务 Bot', background: 'model_failed', question: '' })
    expect(blockedCard.options).toEqual([{ id: 'dismiss', label: '知道了', recommended: true, value: 'dismiss' }])

    const pausedCard = decisionCardOf(sections.fix.find(item => item.id === 'room-paused:r1'), state)
    expect(pausedCard).toMatchObject({ kind: 'room-paused', roomId: 'r1' })
    expect(pausedCard.options).toEqual([{ id: 'resume', label: '继续', recommended: true, value: 'resume' }])

    expect(decisionCardOf(sections.suggest[0], state)).toMatchObject({ kind: 'other' })
  })

  it('works_dedupe_circular_calls_resolve_to_terminal_states', () => {
    expect(normalizeWorkRef('#w7')).toBe('W7')
    expect(normalizeWorkRef('W7')).toBe('W7')
    expect(normalizeWorkRef('  #w12  ')).toBe('W12')
    expect(normalizeWorkRef('')).toBeUndefined()
    expect(normalizeWorkRef('#')).toBeUndefined()
    expect(normalizeWorkRef(undefined)).toBeUndefined()
    expect(normalizeWorkRef(null)).toBeUndefined()
    expect(normalizeWorkRef(7)).toBeUndefined()

    const selfReferencing = { id: 'w5', ref: '#w5', botId: 'b1', status: 'stopped', state: 'terminal', updatedAt: 50, finishedAt: 35 }
    selfReferencing.calls = [selfReferencing]

    const works = [
      { id: 'w1', ref: '#w1', botId: 'b1', status: 'running', state: 'active', updatedAt: 10 },
      { id: 'w2', ref: '#w2', botId: 'b2', status: 'done', state: 'terminal', updatedAt: 20, finishedAt: 25 },
      { id: 'w2', ref: '#w2', botId: 'b2', status: 'running', state: 'active', updatedAt: 15 },
      { id: 'w3', ref: 'w3', botId: 'b1', status: 'failed', state: 'terminal', updatedAt: 30, finishedAt: 18 },
      { id: 'w4', ref: 'W4', botId: 'b2', status: 'waiting', state: 'active', updatedAt: 40 },
      { id: 'w1', ref: '#w1', botId: 'b1', status: 'paused', state: 'active', updatedAt: 5 },
      selfReferencing
    ]

    const summary = summarizeWorks(works)
    expect(summary.active.map(work => work.id)).toEqual(['w4', 'w1'])
    expect(summary.recent.map(work => work.id)).toEqual(['w5', 'w2', 'w3'])
    expect(summary.active.find(work => work.id === 'w1')).toMatchObject({ ref: 'W1', status: 'running' })
    expect(summary.recent.find(work => work.id === 'w2')).toMatchObject({ ref: 'W2' })
    expect(summary.active.find(work => work.id === 'w4')).toMatchObject({ ref: 'W4' })
    expect(summary.recent.find(work => work.id === 'w5')).toMatchObject({ ref: 'W5' })

    expect(summarizeWorks(works, { botId: 'b2' }).active.map(work => work.id)).toEqual(['w4'])
    expect(summarizeWorks(works, { botId: 'b2' }).recent.map(work => work.id)).toEqual(['w2'])
    expect(summarizeWorks(works, { roomId: 'r9' })).toEqual({ active: [], recent: [] })
    expect(summarizeWorks(undefined)).toEqual({ active: [], recent: [] })

    const many = []
    for (let i = 0; i < 24; i += 1) {
      many.push({ id: `a${i}`, ref: `#a${i}`, status: 'running', state: 'active', updatedAt: i })
      many.push({ id: `t${i}`, ref: `#t${i}`, status: 'done', state: 'terminal', updatedAt: i, finishedAt: i * 10 })
    }
    const capped = summarizeWorks(many)
    expect(capped.active).toHaveLength(20)
    expect(capped.recent).toHaveLength(20)
    expect(capped.active[0].id).toBe('a23')
    expect(capped.active[19].id).toBe('a4')
    expect(capped.recent[0].id).toBe('t23')
    expect(capped.recent[19].id).toBe('t4')
  })

  it('question_options_parse_recommended_suffix_and_keep_raw_label', () => {
    const state = {
      bots: [{ id: 'b1', name: '主理 Bot' }],
      questions: {
        's-b1': {
          id: 'q1',
          question: '选哪个？',
          options: [
            { label: 'A', description: '便宜' },
            { label: 'B (Recommended)' },
            { label: 'C（推荐）' }
          ]
        }
      }
    }
    const item = { id: 'question:q1', kind: 'question', group: 'decide', ref: 'q1', botId: 'b1', sessionId: 's-b1', text: '选哪个？' }
    const card = decisionCardOf(item, state)
    expect(card.options).toEqual([
      { id: 'opt-0', label: 'A', description: '便宜', recommended: false, value: { selected: ['A'] } },
      {
        id: 'opt-1',
        label: 'B',
        rawLabel: 'B (Recommended)',
        description: undefined,
        recommended: true,
        value: { selected: ['B (Recommended)'] }
      },
      {
        id: 'opt-2',
        label: 'C',
        rawLabel: 'C（推荐）',
        description: undefined,
        recommended: true,
        value: { selected: ['C（推荐）'] }
      }
    ])
  })

  it('decision_card_labels_follow_locale_with_chinese_fallback', () => {
    const zh = key => resolveMessage('zh', key)
    const en = key => resolveMessage('en', key)
    const state = {
      bots: [],
      rooms: [{ id: 'r1', name: '项目组' }],
      questions: { 's-x': { id: 'q9', question: '继续吗？', options: [{ label: '是' }, { label: '否' }] } },
      views: { 's-x': { id: 'v9' } },
      work: { approvals: [{ id: 'a9', botId: 'b1', tool: 'shell', alwaysAllowable: false }] }
    }
    const questionItem = { id: 'question:q9', kind: 'question', ref: 'q9', sessionId: 's-x' }
    expect(decisionCardOf(questionItem, state).title).toBe('需要你决定')
    expect(decisionCardOf(questionItem, state, zh).title).toBe('需要你决定')
    expect(decisionCardOf(questionItem, state, en).title).toBe('Needs your decision')

    const viewItem = { id: 'view:v9', kind: 'view', ref: 'v9', sessionId: 's-x' }
    expect(decisionCardOf(viewItem, state).title).toBe('查看')
    expect(decisionCardOf(viewItem, state, en).title).toBe('View')

    const approvalItem = { id: 'approval:a9', kind: 'approval', ref: 'a9', botId: 'b1' }
    expect(decisionCardOf(approvalItem, state, zh).options.map(option => option.label))
      .toEqual(['允许一次', '总是允许', '拒绝'])
    expect(decisionCardOf(approvalItem, state, en).options.map(option => option.label))
      .toEqual(['Allow once', 'Always allow', 'Reject'])

    const blockedItem = { id: 'blocked:b1', kind: 'blocked', ref: 'b1', botId: 'b1', text: 'failed' }
    expect(decisionCardOf(blockedItem, state).options[0].label).toBe('知道了')
    expect(decisionCardOf(blockedItem, state, en).options[0].label).toBe('Got it')

    const pausedItem = { id: 'room-paused:r1', kind: 'room-paused', ref: 'r1', roomId: 'r1', text: 'paused' }
    expect(decisionCardOf(pausedItem, state).options[0].label).toBe('继续')
    expect(decisionCardOf(pausedItem, state, en).options[0].label).toBe('Continue')
  })

  it('mainBotOf_prefers_mainBotId_then_main_flag', () => {
    const plain = { id: 'b1', name: '普通 Bot' }
    const firstMain = { id: 'b2', name: '鹏宝', main: true }
    const secondMain = { id: 'b3', name: '另一个主理', main: true }
    const bots = [plain, firstMain, secondMain]

    expect(mainBotOf(bots, 'b1')).toBe(plain)
    expect(mainBotOf(bots, 'b3')).toBe(secondMain)
    expect(mainBotOf(bots, 'b1').name).toBe('普通 Bot')

    // Missing or empty mainBotId falls back to the first bot flagged main.
    expect(mainBotOf(bots, 'missing')).toBe(firstMain)
    expect(mainBotOf(bots, null)).toBe(firstMain)
    expect(mainBotOf(bots, '')).toBe(firstMain)

    expect(mainBotOf([{ id: 'x' }], 'missing')).toBeUndefined()
    expect(mainBotOf([], 'b1')).toBeUndefined()
    expect(mainBotOf(undefined, 'b1')).toBeUndefined()
    expect(mainBotOf(null, null)).toBeUndefined()
  })
})
