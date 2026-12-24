import { describe, expect, it, vi } from 'vitest'
import {
  botStatusOf,
  buildBotSessionMap,
  groupSessionsByBot,
  needsYouCount,
  needsYouItems,
  notificationEventsOf,
  openBotConversation,
  questionCardsOf,
  searchResultGroups
} from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { roomSessionIds } from '../packages/pengbao-desktop-bots/src/group-model.js'

describe('buildBotSessionMap', () => {
  it('maps mappings first and lets each bot own its current and earlier sessions', () => {
    const result = buildBotSessionMap({
      bots: [
        { id: 'b1', sessionId: 's1', parts: ['s0', 'sp'] },
        { id: 'b2', sessionId: 's4', parts: [] },
        { id: 'b3' }
      ],
      mappings: {
        s1: { botId: 'mapped' },
        s5: { botId: 'b2' },
        s6: { botId: 'b1' },
        s7: 'b2'
      }
    })
    expect(result.map).toBeInstanceOf(Map)
    expect(result.botOf('s1')).toBe('b1')
    expect(result.botOf('s0')).toBe('b1')
    expect(result.botOf('sp')).toBe('b1')
    expect(result.botOf('s4')).toBe('b2')
    expect(result.botOf('s5')).toBe('b2')
    expect(result.botOf('s6')).toBe('b1')
    expect(result.botOf('s7')).toBe('b2')
    expect(result.botOf('unknown')).toBeUndefined()
    expect(result.isBotSession('s0')).toBe(true)
    expect(result.isBotSession('s7')).toBe(true)
    expect(result.isBotSession('unknown')).toBe(false)
    expect(result.map.get('s5')).toBe('b2')
  })

  it('handles empty input and ignores blank ids', () => {
    const empty = buildBotSessionMap({})
    expect(empty.map.size).toBe(0)
    expect(empty.botOf('x')).toBeUndefined()
    const messy = buildBotSessionMap({
      bots: [{ id: 'b1', sessionId: '', parts: [null, 's9', { sessionId: 's10' }] }],
      mappings: { '': { botId: 'b1' } }
    })
    expect(messy.map.has('')).toBe(false)
    expect(messy.botOf('s9')).toBe('b1')
    expect(messy.botOf('s10')).toBe('b1')
  })
})

// Canonical interface: botStatusOf returns an object `{ status, tool?, said? }`
// (coordinator ruling, task-9 review). Task 10/11 read `.status`; running badges
// read `.tool` / `.said` for the detail text.
describe('botStatusOf', () => {
  const work = {
    bots: {
      running: { tool: 'bash' },
      saying: { said: '正在整理结果' },
      both: { tool: 'read', said: '读取文件' }
    },
    approvals: [{ id: 'a1', botId: 'approval', tool: 'shell', reason: 'rm -rf' }]
  }
  const approvals = work.approvals

  it('prefers approval over running over idle', () => {
    expect(botStatusOf('approval', work, approvals)).toEqual({ status: 'approval' })
    expect(botStatusOf('running', work, approvals)).toEqual({ status: 'running', tool: 'bash' })
    expect(botStatusOf('both', work, approvals)).toEqual({ status: 'running', tool: 'read', said: '读取文件' })
    expect(botStatusOf('saying', work, approvals)).toEqual({ status: 'running', said: '正在整理结果' })
    expect(botStatusOf('idle', work, approvals)).toEqual({ status: 'idle' })
    expect(botStatusOf('approval', { bots: { approval: { tool: 'x' } } }, approvals)).toEqual({ status: 'approval' })
  })

  it('tolerates missing work and approvals', () => {
    expect(botStatusOf('b1', undefined, undefined)).toEqual({ status: 'idle' })
    expect(botStatusOf('b1', {}, [])).toEqual({ status: 'idle' })
    expect(botStatusOf('b1', { bots: {} }, null)).toEqual({ status: 'idle' })
  })
})

describe('groupSessionsByBot', () => {
  const now = new Date(2026, 11, 24, 12, 0, 0).getTime()
  const at = (daysAgo, hour = 12) => new Date(2026, 11, 24 - daysAgo, hour, 0, 0).getTime()

  it('groups bot sessions by bots order and history by local day buckets', () => {
    const bots = [
      { id: 'main', name: '鹏宝', role: '主理 Bot' },
      { id: 'sales', name: '销售' }
    ]
    const botSessionMap = buildBotSessionMap({
      bots: [
        { id: 'main', sessionId: 'main-now', parts: ['main-last-week'] },
        { id: 'sales', sessionId: 'sales-now', parts: [] }
      ],
      mappings: { 'mapped-today': { botId: 'main' } }
    })
    const render = id => () => id
    const items = [
      { id: 'main-now', updatedAt: at(0, 9), render: render('main-now'), tag: 'a' },
      { id: 'main-last-week', updatedAt: at(4, 9), render: render('main-last-week') },
      { id: 'sales-now', updatedAt: at(1, 9), render: render('sales-now') },
      { id: 'mapped-today', updatedAt: at(0, 10), render: render('mapped-today') },
      { id: 'history-today', updatedAt: at(0, 11), render: render('history-today') },
      { id: 'history-yesterday', updatedAt: at(1, 11), render: render('history-yesterday') },
      { id: 'history-week', updatedAt: at(3, 11), render: render('history-week') },
      { id: 'history-earlier', updatedAt: at(10, 11), render: render('history-earlier') },
      { id: 'blank', updatedAt: at(0, 12), blank: true, render: render('blank') },
      { id: 'unknown-bot', updatedAt: at(0, 8), render: render('unknown-bot') }
    ]
    const result = groupSessionsByBot({
      items,
      botSessionMap: buildBotSessionMap({
        bots: [
          { id: 'main', sessionId: 'main-now', parts: ['main-last-week'] },
          { id: 'sales', sessionId: 'sales-now', parts: [] }
        ],
        mappings: { 'mapped-today': { botId: 'main' }, 'unknown-bot': { botId: 'missing-bot' } }
      }),
      bots,
      now,
      t: key => key
    })
    expect(result.botGroups.map(group => group.bot.id)).toEqual(['main', 'sales'])
    expect(result.botGroups[0].items.map(item => item.id)).toEqual(['mapped-today', 'main-now', 'main-last-week'])
    expect(result.botGroups[0].items[1].tag).toBe('a')
    expect(result.botGroups[0].items[1].render).toBe(items[0].render)
    expect(result.botGroups[1].items.map(item => item.id)).toEqual(['sales-now'])
    expect(result.history.map(group => group.bucket)).toEqual(['today', 'yesterday', 'week', 'earlier'])
    expect(result.history.map(group => group.items.map(item => item.id))).toEqual([
      ['history-today', 'unknown-bot'],
      ['history-yesterday'],
      ['history-week'],
      ['history-earlier']
    ])
    expect(result.botGroups.every(group => group.bot !== undefined)).toBe(true)
    expect(result.botGroups.flatMap(group => group.items).some(item => item.id === 'blank')).toBe(false)
  })

  it('sorts within groups by updatedAt descending and omits empty bot groups', () => {
    const bots = [{ id: 'empty' }, { id: 'b1' }]
    const botSessionMap = buildBotSessionMap({ bots: [{ id: 'b1', sessionId: 's1', parts: ['s2'] }] })
    const result = groupSessionsByBot({
      items: [
        { id: 's2', updatedAt: 20, render: () => 's2' },
        { id: 's1', updatedAt: 40, render: () => 's1' }
      ],
      botSessionMap,
      bots,
      now,
      t: key => key
    })
    expect(result.botGroups.map(group => group.bot.id)).toEqual(['b1'])
    expect(result.botGroups[0].items.map(item => item.id)).toEqual(['s1', 's2'])
    expect(result.history).toEqual([])
  })

  it('handles 5,000 sessions, 20 bots and 100 mappings in linear time', () => {
    const bots = Array.from({ length: 20 }, (_, index) => ({
      id: `b${index}`,
      name: `Bot ${index}`,
      sessionId: `own-${index}`,
      parts: [`own-${index}-old`]
    }))
    const mappings = {}
    for (let index = 0; index < 100; index += 1) {
      mappings[`mapped-${index}`] = { botId: `b${index % 20}` }
    }
    const botSessionMap = buildBotSessionMap({ bots, mappings })
    const day = 24 * 60 * 60 * 1000
    const items = []
    let nonBlank = 0
    for (let index = 0; index < 5000; index += 1) {
      const blank = index >= 140 && index % 11 === 0
      if (!blank) nonBlank += 1
      const id = index < 100
        ? `mapped-${index}`
        : index < 140
          ? index < 120 ? `own-${index - 100}` : `own-${index - 120}-old`
          : `history-${index}`
      items.push({
        id,
        updatedAt: now - (index % 30) * day,
        ...(blank ? { blank: true } : {}),
        render: () => id
      })
    }
    const started = performance.now()
    const result = groupSessionsByBot({ items, botSessionMap, bots, now, t: key => key })
    const elapsed = performance.now() - started
    const botRows = result.botGroups.flatMap(group => group.items)
    const historyRows = result.history.flatMap(group => group.items)
    const rows = [...botRows, ...historyRows]
    expect(rows.length).toBe(nonBlank)
    const ids = rows.map(item => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(result.botGroups.map(group => group.bot.id)).toEqual(bots.map(bot => bot.id))
    expect(result.history.map(group => group.bucket)).toEqual(['today', 'yesterday', 'week', 'earlier'])
    for (const group of [...result.botGroups, ...result.history]) {
      for (let index = 1; index < group.items.length; index += 1) {
        expect(group.items[index - 1].updatedAt).toBeGreaterThanOrEqual(group.items[index].updatedAt)
      }
    }
    expect(elapsed).toBeLessThan(500)
  })
})

describe('searchResultGroups', () => {
  it('groups bot results by bot order and unassigned results under history, keeping render and snippet', () => {
    const bots = [{ id: 'b1' }, { id: 'b2' }]
    const botSessionMap = buildBotSessionMap({
      bots: [
        { id: 'b1', sessionId: 's1', parts: [] },
        { id: 'b2', sessionId: 's2', parts: [] }
      ],
      mappings: { s3: { botId: 'b2' } }
    })
    const renderOne = () => 'one'
    const renderTwo = () => 'two'
    const renderThree = () => 'three'
    const items = [
      { id: 's3', render: renderThree, snippet: 'match three' },
      { id: 's1', render: renderOne, snippet: 'match one' },
      { id: 's9', render: renderTwo, snippet: 'match nine' }
    ]
    const sessionsById = {
      s1: { id: 's1', title: 'One' },
      s2: { id: 's2', title: 'Two' },
      s3: { id: 's3', title: 'Three' },
      s9: { id: 's9', title: 'Nine' }
    }
    const result = searchResultGroups({ items, sessionsById, botSessionMap, bots })
    expect(result.botGroups.map(group => group.bot.id)).toEqual(['b1', 'b2'])
    expect(result.botGroups[0].items).toEqual([{ id: 's1', render: renderOne, snippet: 'match one' }])
    expect(result.botGroups[1].items).toEqual([{ id: 's3', render: renderThree, snippet: 'match three' }])
    expect(result.history).toEqual([{ items: [{ id: 's9', render: renderTwo, snippet: 'match nine' }] }])
    expect(result.botGroups[0].items[0].render).toBe(renderOne)
  })

  it('accepts search result items keyed by sessionId and empty results', () => {
    const bots = [{ id: 'b1' }]
    const botSessionMap = buildBotSessionMap({ bots: [{ id: 'b1', sessionId: 's1', parts: [] }] })
    const render = () => 'r'
    const result = searchResultGroups({
      items: [{ sessionId: 's1', render, snippet: 'x' }],
      sessionsById: { s1: { id: 's1' } },
      botSessionMap,
      bots
    })
    expect(result.botGroups[0].items[0]).toEqual({ id: 's1', sessionId: 's1', render, snippet: 'x' })
    expect(result.history).toEqual([])
    const empty = searchResultGroups({ items: [], sessionsById: {}, botSessionMap, bots })
    expect(empty.botGroups).toEqual([])
    expect(empty.history).toEqual([])
  })
})

describe('openBotConversation', () => {
  it('refreshes sessions before opening the bot session explicitly', async () => {
    const calls = []
    const sessions = {
      refresh: vi.fn(async () => { calls.push('refresh'); await Promise.resolve(); calls.push('refresh-done') })
    }
    const ui = {
      openSession: vi.fn((...args) => { calls.push(['open', ...args]); return 'opened' })
    }
    const result = await openBotConversation({ bot: { id: 'b1', sessionId: 'session-b1' }, ui, sessions })
    expect(sessions.refresh).toHaveBeenCalledOnce()
    expect(ui.openSession).toHaveBeenCalledWith('session-b1', 'explicit-session')
    expect(calls).toEqual(['refresh', 'refresh-done', ['open', 'session-b1', 'explicit-session']])
    expect(result).toBe('opened')
  })

  it('skips sessions without a sessionId', async () => {
    const ui = { openSession: vi.fn() }
    const sessions = { refresh: vi.fn() }
    await openBotConversation({ bot: {}, ui, sessions })
    expect(sessions.refresh).not.toHaveBeenCalled()
    expect(ui.openSession).not.toHaveBeenCalled()
  })
})

describe('questionCardsOf', () => {
  it('normalizes multi-question cards and puts recommended options first', () => {
    const result = questionCardsOf({
      id: 'q1',
      questions: [
        {
          id: 'scope',
          question: '选范围',
          header: '范围',
          options: [
            { label: '本月', description: 'd1' },
            { label: '本季 (Recommended)', description: 'd2' }
          ]
        }
      ]
    })
    expect(result.questions).toHaveLength(1)
    const card = result.questions[0]
    expect(card).toMatchObject({ id: 'scope', header: '范围', question: '选范围', multiSelect: false })
    expect(card.options.map(option => option.label)).toEqual(['本季', '本月'])
    expect(card.options[0]).toEqual({
      label: '本季',
      rawLabel: '本季 (Recommended)',
      description: 'd2',
      recommended: true
    })
    expect(card.options[1]).toEqual({ label: '本月', description: 'd1', recommended: false })
  })

  it('keeps raw host labels for trimmed and recommended options', () => {
    const result = questionCardsOf({
      id: 'q3',
      options: ['自动', { label: '手动（推荐）', description: '自行确认' }, { label: ' 跳过 ' }, { label: '完成', recommended: true }]
    })
    const options = result.questions[0].options
    expect(options.map(option => option.label)).toEqual(['手动', '完成', '自动', '跳过'])
    expect(options.find(option => option.label === '手动').rawLabel).toBe('手动（推荐）')
    expect(options.find(option => option.label === '完成').rawLabel).toBeUndefined()
    expect(options.find(option => option.label === '跳过').rawLabel).toBe(' 跳过 ')
  })

  it('keeps multiSelect and parses the legacy single-question shape', () => {
    const result = questionCardsOf({
      id: 'q2',
      header: '执行方式',
      question: '怎么做',
      multiSelect: true,
      options: ['自动', { label: '手动（推荐）', description: '自行确认' }, { label: '跳过', recommended: true }]
    })
    expect(result.questions).toHaveLength(1)
    const card = result.questions[0]
    expect(card.id).toBe('q2')
    expect(card.multiSelect).toBe(true)
    expect(card.options.map(option => option.label)).toEqual(['手动', '跳过', '自动'])
    expect(card.options[0].recommended).toBe(true)
    expect(card.options[1].recommended).toBe(true)
    expect(card.options[2].recommended).toBe(false)
  })

  it('tolerates empty or malformed entries', () => {
    expect(questionCardsOf(null)).toEqual({ questions: [] })
    expect(questionCardsOf({})).toEqual({ questions: [] })
  })
})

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

describe('needsYouItems and needsYouCount', () => {
  const bots = [{ id: 'b1', name: '鹏宝', sessionId: 'session-b1' }]

  it('sums approvals, questions, views and connector/secret inbox items', () => {
    const input = {
      approvals: [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'rm -rf', at: 10 }],
      questions: {
        'session-b1': { id: 'q1', question: '选范围', askedAt: 20, options: [{ label: '本月' }, { label: '本季 (Recommended)' }] },
        s2: { id: 'q2', question: '确认吗', askedAt: 21 }
      },
      views: {
        s3: { id: 'v1', title: '发布计划', body: '请确认', askedAt: 30, actions: [{ id: 'approve', label: '批准', primary: true }] }
      },
      inbox: {
        groups: {
          decide: [
            { id: 'connector:r1', kind: 'connector', ref: 'r1', botId: 'b1', text: 'GitHub', at: 40 },
            { id: 'secret:r2', kind: 'secret', ref: 'r2', botId: 'b1', text: 'API Key', at: 41 },
            { id: 'approval:a1', kind: 'approval', ref: 'a1', botId: 'b1', at: 10 }
          ]
        },
        items: [
          { id: 'connector:r1', kind: 'connector', ref: 'r1', botId: 'b1', text: 'GitHub', at: 40 }
        ]
      },
      bots
    }
    const items = needsYouItems(input)
    expect(items.map(item => item.kind)).toEqual(['approval', 'question', 'question', 'view', 'connector', 'secret'])
    expect(items.map(item => item.id)).toEqual(['a1', 'q1', 'q2', 'v1', 'connector:r1', 'secret:r2'])
    expect(needsYouCount(input)).toBe(6)
    const question = items.find(item => item.id === 'q1')
    expect(question).toMatchObject({ kind: 'question', botId: 'b1', sessionId: 'session-b1', title: '选范围' })
    expect(question.questions[0].options.map(option => option.label)).toEqual(['本季', '本月'])
    const view = items.find(item => item.id === 'v1')
    expect(view).toMatchObject({
      kind: 'view',
      botId: '',
      sessionId: 's3',
      title: '发布计划',
      body: '请确认',
      actions: [{ id: 'approve', label: '批准', primary: true }]
    })
  })

  it('lists approval and question items together when both exist', () => {
    const items = needsYouItems({
      approvals: [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls' }],
      questions: { 'session-b1': { id: 'q1', question: '选范围', options: ['本月'] } },
      bots
    })
    expect(items.map(item => item.kind)).toEqual(['approval', 'question'])
    expect(items[0]).toMatchObject({ kind: 'approval', id: 'a1', botId: 'b1', tool: 'shell', reason: 'ls' })
    expect(needsYouCount({})).toBe(0)
    expect(needsYouCount()).toBe(0)
  })

  it('accepts inbox list items grouped by item.group and derives view actions from a view tree', () => {
    const items = needsYouItems({
      inbox: {
        items: [
          { kind: 'connector', group: 'decide', ref: 'c1', botId: 'b1', text: 'Notion' },
          { kind: 'approval', group: 'decide', ref: 'a9', botId: 'b1' }
        ]
      },
      views: {
        s9: {
          id: 'v9',
          title: '计划',
          view: {
            type: 'stack',
            children: [
              { type: 'text', text: '准备发布' },
              { type: 'submit', id: 'go', label: '开始', primary: true }
            ]
          }
        }
      },
      bots
    })
    expect(items.map(item => item.id)).toEqual(['v9', 'connector:c1'])
    expect(items.map(item => item.kind)).toEqual(['view', 'connector'])
    expect(items[0].body).toContain('准备发布')
    expect(items[0].actions).toEqual([{ id: 'go', label: '开始', primary: true, type: 'submit' }])
    expect(items[1]).toMatchObject({ kind: 'connector', id: 'connector:c1', botId: 'b1', title: 'Notion' })
  })

  it('derives typed actions for options, confirm and form nodes of a view', () => {
    const items = needsYouItems({
      views: {
        s1: {
          id: 'v2',
          title: '发布',
          view: {
            type: 'stack',
            children: [
              { type: 'text', text: '确认发布' },
              { type: 'confirm', id: 'ok', confirmLabel: '发布', cancelLabel: '取消' },
              { type: 'form', id: 'f1', fields: [{ id: 'note', label: '备注' }], cancelLabel: '放弃' },
              { type: 'options', id: 'pick', label: '选择范围', options: [{ label: '本月' }, { label: '本季' }], multi: true }
            ]
          }
        }
      },
      bots: []
    })
    const view = items.find(item => item.id === 'v2')
    expect(view.actions).toEqual([
      { id: 'ok', label: '发布', cancelLabel: '取消', primary: true, type: 'confirm' },
      { id: 'f1', label: '放弃', primary: false, type: 'form', canceled: true },
      { id: 'pick', label: '选择范围', primary: true, type: 'options', multi: true, options: ['本月', '本季'] }
    ])
  })

  it('preserves explicit view action types and drops nothing from typed option actions', () => {
    const items = needsYouItems({
      views: {
        s1: {
          id: 'v3',
          title: '自定义',
          actions: [
            { id: 'ok', label: '确认', type: 'confirm', primary: true },
            { id: 'skip', label: '跳过', type: 'form', canceled: true },
            { id: 'pick', label: '提交选择', type: 'options', multi: false, options: ['甲', '乙'] },
            { id: 'odd', label: '未知', type: 'slider' }
          ]
        }
      },
      bots: []
    })
    const view = items.find(item => item.id === 'v3')
    expect(view.actions).toEqual([
      { id: 'ok', label: '确认', primary: true, type: 'confirm', confirmed: true },
      { id: 'skip', label: '跳过', primary: false, type: 'form', canceled: true },
      { id: 'pick', label: '提交选择', primary: false, type: 'options', multi: false, options: ['甲', '乙'] },
      { id: 'odd', label: '未知', primary: false, type: 'slider' }
    ])
  })
})

describe('room session exclusion', () => {
  const now = new Date(2026, 11, 24, 12, 0, 0).getTime()

  it('excludes_room_sessions_from_history_and_search', () => {
    const bots = Array.from({ length: 20 }, (_, index) => ({
      id: `b${index}`,
      name: `Bot ${index}`,
      sessionId: `own-${index}`,
      parts: [`own-${index}-old`]
    }))
    const mappings = {}
    for (let index = 0; index < 100; index += 1) {
      mappings[`mapped-${index}`] = { botId: `b${index % 20}` }
    }
    const botSessionMap = buildBotSessionMap({ bots, mappings })
    const day = 24 * 60 * 60 * 1000
    const items = []
    let nonBlank = 0
    for (let index = 0; index < 5000; index += 1) {
      const blank = index >= 140 && index % 11 === 0
      if (!blank) nonBlank += 1
      const id = index < 100
        ? `mapped-${index}`
        : index < 140
          ? index < 120 ? `own-${index - 100}` : `own-${index - 120}-old`
          : `history-${index}`
      items.push({
        id,
        updatedAt: now - (index % 30) * day,
        ...(blank ? { blank: true } : {}),
        render: () => id
      })
    }
    const rooms = [
      {
        id: 'room-1',
        sessionId: 'history-500',
        ownParts: ['history-501', 'history-501'],
        parts: ['history-502'],
        memberSessions: { b1: 'history-503', b2: 'mapped-0' }
      },
      {
        id: 'room-2',
        sessionId: 'history-504',
        ownParts: [],
        parts: [],
        memberSessions: { b3: 'own-0' }
      },
      {
        id: 'room-3',
        sessionId: 'room-3',
        ownParts: ['history-505', 'history-505'],
        parts: ['history-507', '', 'history-506'],
        memberSessions: { b1: 'history-508' }
      }
    ]
    const allRoomIds = new Set(rooms.flatMap(room => roomSessionIds(room)))
    const itemById = new Map(items.map(item => [item.id, item]))
    let nonBlankRoomSessions = 0
    for (const id of allRoomIds) {
      const item = itemById.get(id)
      if (item !== undefined && item.blank !== true) nonBlankRoomSessions += 1
    }
    expect(nonBlankRoomSessions).toBeGreaterThan(0)
    expect(allRoomIds.has('history-506')).toBe(true)
    expect(itemById.get('history-506').blank).toBe(true)

    const result = groupSessionsByBot({ items, botSessionMap, bots, rooms, now, t: key => key })
    const rows = [
      ...result.botGroups.flatMap(group => group.items),
      ...result.history.flatMap(group => group.items)
    ]
    expect(result.roomGroups).toEqual([])
    expect(rows.length).toBe(nonBlank - nonBlankRoomSessions)
    const ids = rows.map(item => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.some(id => allRoomIds.has(id))).toBe(false)
    expect(rows.some(item => item.blank === true)).toBe(false)

    const nonBlankItems = items.filter(item => item.blank !== true)
    const searched = searchResultGroups({ items: nonBlankItems, sessionsById: {}, botSessionMap, bots, rooms })
    const searchRows = [
      ...searched.botGroups.flatMap(group => group.items),
      ...searched.history.flatMap(group => group.items)
    ]
    expect(searched.roomGroups).toEqual([])
    expect(searchRows.length).toBe(nonBlankItems.length - nonBlankRoomSessions)
    const searchIds = searchRows.map(item => item.id)
    expect(new Set(searchIds).size).toBe(searchIds.length)
    expect(searchIds.some(id => allRoomIds.has(id))).toBe(false)

    // Without `rooms` the old behavior is unchanged: room sessions show up.
    const legacy = groupSessionsByBot({ items, botSessionMap, bots, now, t: key => key })
    const legacyRows = [
      ...legacy.botGroups.flatMap(group => group.items),
      ...legacy.history.flatMap(group => group.items)
    ]
    expect(legacyRows.length).toBe(nonBlank)
    expect(legacyRows.some(item => allRoomIds.has(item.id))).toBe(true)
    const legacySearched = searchResultGroups({ items: nonBlankItems, sessionsById: {}, botSessionMap, bots })
    const legacySearchRows = [
      ...legacySearched.botGroups.flatMap(group => group.items),
      ...legacySearched.history.flatMap(group => group.items)
    ]
    expect(legacySearchRows.length).toBe(nonBlankItems.length)
    expect(legacySearchRows.some(item => allRoomIds.has(item.id))).toBe(true)
    const emptyRooms = groupSessionsByBot({ items, botSessionMap, bots, rooms: [], now, t: key => key })
    expect(emptyRooms.botGroups).toEqual(legacy.botGroups)
    expect(emptyRooms.history).toEqual(legacy.history)
  })
})
