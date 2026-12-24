import { afterEach, describe, expect, it, vi } from 'vitest'
import { notificationEventsOf } from '../packages/pengbao-desktop-bots/src/bot-model.js'
import { createBotNotifier } from '../packages/pengbao-desktop-bots/src/bot-notifications.js'
import { createBotFeed } from '../packages/pengbao-desktop-bots/src/bot-feed.js'
import { createBotsStore } from '../packages/pengbao-desktop-bots/src/store.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const bots = [
  { id: 'b1', name: '鹏宝', sessionId: 's-b1' },
  { id: 'b2', name: '销售', sessionId: 's-b2' },
  { id: 'b3', name: '运营', sessionId: 's-b3' }
]

function snapshotOf(state) {
  return {
    bots: { status: 'ready', value: state },
    catalog: { status: 'idle', entries: [], categories: [], stale: false },
    desktop: { status: 'idle', sessions: {}, onboarding: { guideSeen: true }, bindings: {}, templates: [] },
    feedStatus: 'idle'
  }
}

class FakeNotification {
  static permission = 'granted'

  static instances = []

  constructor(title, options) {
    this.title = title
    this.options = options
    this.onclick = null
    this.closed = false
    FakeNotification.instances.push(this)
  }

  close() {
    this.closed = true
  }
}

function resetFakeNotifications() {
  FakeNotification.instances = []
}

afterEach(() => {
  resetFakeNotifications()
  vi.useRealTimers()
})

describe('notificationEventsOf', () => {
  it('reports a new approval with a stable key and bot id', () => {
    const prev = { bots, work: { bots: {}, approvals: [] } }
    const next = {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell', reason: 'rm -rf' }] }
    }
    const result = notificationEventsOf(prev, next, { bots })
    expect(result.completed).toEqual([])
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      key: 'approval:a1',
      kind: 'approval',
      botId: 'b1',
      titleKey: 'notify.approvalTitle',
      bodyKey: 'notify.approvalBody'
    })
    expect(result.added[0].params).toMatchObject({ bot: '鹏宝', tool: 'shell' })
  })

  it('does not repeat an approval that already existed in prev', () => {
    const approval = { id: 'a1', botId: 'b1', tool: 'shell' }
    const prev = { bots, work: { bots: {}, approvals: [approval] } }
    const next = { bots, work: { bots: {}, approvals: [approval] } }
    expect(notificationEventsOf(prev, next, { bots })).toEqual({ added: [], completed: [] })
  })

  it('reports new questions, views, connector and secret requests each once', () => {
    const prev = {
      bots,
      work: { bots: {}, approvals: [] },
      questions: { 's-b1': { id: 'q1', question: '选范围' } },
      views: { 's-b1': { id: 'v1', title: '发布计划' } },
      connectorRequests: {
        b1: [
          { id: 'c1', status: 'pending', name: 'GitHub' },
          { id: 'c0', status: 'done', name: 'Old' }
        ]
      },
      secretRequests: { b1: [{ id: 'k1', status: 'pending', name: 'API Key' }] }
    }
    const next = {
      bots,
      work: { bots: {}, approvals: [] },
      questions: {
        's-b1': { id: 'q1', question: '选范围' },
        's-b2': { id: 'q2', question: '继续吗？' }
      },
      views: {
        's-b1': { id: 'v1', title: '发布计划' },
        's-b3': { id: 'v2', title: '确认发布' }
      },
      connectorRequests: {
        b1: [
          { id: 'c1', status: 'pending', name: 'GitHub' },
          { id: 'c2', status: 'pending', name: 'Notion' },
          { id: 'c3', status: 'done', name: 'Finished' }
        ]
      },
      secretRequests: {
        b1: [
          { id: 'k1', status: 'pending', name: 'API Key' },
          { id: 'k2', status: 'pending', name: 'Token' }
        ]
      }
    }
    const result = notificationEventsOf(prev, next, { bots })
    expect(result.added.map(event => event.key)).toEqual([
      'question:q2',
      'view:v2',
      'connector:c2',
      'secret:k2'
    ])
    expect(result.added.find(event => event.key === 'question:q2')).toMatchObject({
      kind: 'question',
      botId: 'b2',
      sessionId: 's-b2',
      titleKey: 'notify.questionTitle',
      bodyKey: 'notify.questionBody'
    })
    expect(result.added.find(event => event.key === 'view:v2')).toMatchObject({
      kind: 'view',
      botId: 'b3',
      sessionId: 's-b3',
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody'
    })
    expect(result.added.find(event => event.key === 'connector:c2')).toMatchObject({
      kind: 'connector',
      botId: 'b1',
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody'
    })
    expect(result.added.find(event => event.key === 'secret:k2')).toMatchObject({
      kind: 'secret',
      botId: 'b1',
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody'
    })
  })

  it('adds new inbox items by id, dedupes them and skips kinds already reported', () => {
    const prev = {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1' }] },
      inbox: {
        items: [{ id: 'approval:a1', kind: 'approval', ref: 'a1', botId: 'b1' }]
      }
    }
    const next = {
      bots,
      work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1' }, { id: 'a2', botId: 'b1' }] },
      connectorRequests: { b1: [{ id: 'c1', status: 'pending', name: 'GitHub' }] },
      inbox: {
        items: [
          { id: 'approval:a1', kind: 'approval', ref: 'a1', botId: 'b1' },
          { id: 'approval:a2', kind: 'approval', ref: 'a2', botId: 'b1' },
          { id: 'connector:c1', kind: 'connector', ref: 'c1', botId: 'b1', text: 'GitHub' },
          { id: 'mail:m1', kind: 'mail', ref: 'm1', botId: 'b1', text: '周报' },
          { id: 'mail:m1', kind: 'mail', ref: 'm1', botId: 'b1', text: '周报' }
        ]
      }
    }
    const result = notificationEventsOf(prev, next, { bots })
    expect(result.added.map(event => event.key)).toEqual(['approval:a2', 'connector:c1', 'mail:m1'])
    expect(result.added.find(event => event.key === 'mail:m1')).toMatchObject({
      kind: 'mail',
      botId: 'b1',
      titleKey: 'notify.requestTitle',
      bodyKey: 'notify.requestBody',
      params: { bot: '鹏宝', name: '周报' }
    })
  })

  it('reports a completed build when a running bot disappears without new pending items', () => {
    const prev = {
      bots,
      work: { bots: { b1: { tool: 'bash' }, b2: { tool: 'read' } }, approvals: [] }
    }
    const next = {
      bots,
      work: { bots: {}, approvals: [] },
      questions: { 's-b2': { id: 'q1', question: '选哪个？' } }
    }
    const result = notificationEventsOf(prev, next, { bots })
    expect(result.completed).toHaveLength(1)
    expect(result.completed[0]).toMatchObject({
      key: 'completed:b1',
      kind: 'completed',
      botId: 'b1',
      titleKey: 'notify.completedTitle',
      bodyKey: 'notify.completedBody',
      params: { bot: '鹏宝' }
    })
  })

  it('marks a completed build as schedule when a schedule delivery or active schedule is known', () => {
    const prev = { bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }
    const next = { bots, work: { bots: {}, approvals: [] } }

    const approximated = notificationEventsOf(prev, next, {
      bots,
      schedules: [{ id: 'sch1', botId: 'b1', state: 'scheduled' }]
    })
    expect(approximated.completed).toHaveLength(1)
    expect(approximated.completed[0]).toMatchObject({
      key: 'schedule:b1',
      kind: 'schedule',
      botId: 'b1',
      titleKey: 'notify.scheduleTitle',
      bodyKey: 'notify.scheduleBody',
      params: { bot: '鹏宝' }
    })

    const paused = notificationEventsOf(prev, next, {
      bots,
      schedules: [{ id: 'sch1', botId: 'b1', state: 'paused' }]
    })
    expect(paused.completed[0]).toMatchObject({ key: 'completed:b1', kind: 'completed' })

    const delivered = notificationEventsOf(prev, next, { bots, scheduleDeliveries: ['b1'] })
    expect(delivered.completed[0]).toMatchObject({ key: 'schedule:b1', kind: 'schedule' })

    const notice = notificationEventsOf(
      prev,
      { ...next, live: { notices: [{ source: { kind: 'schedule' }, botId: 'b1' }] } },
      { bots }
    )
    expect(notice.completed[0]).toMatchObject({ key: 'schedule:b1', kind: 'schedule' })
  })

  it('uses the schedule view payload and keeps completions of other bots as completed', () => {
    const prev = { bots, work: { bots: { b1: { tool: 'bash' }, b2: { tool: 'read' } }, approvals: [] } }
    const next = { bots, work: { bots: {}, approvals: [] } }
    const result = notificationEventsOf(prev, next, {
      bots,
      schedules: { available: true, tasks: [{ id: 'sch1', target: 'b1', state: 'scheduled' }] }
    })
    expect(result.completed.map(event => event.key)).toEqual(['schedule:b1', 'completed:b2'])
    expect(result.completed.find(event => event.botId === 'b1')).toMatchObject({
      kind: 'schedule',
      titleKey: 'notify.scheduleTitle'
    })
    expect(result.completed.find(event => event.botId === 'b2')).toMatchObject({
      kind: 'completed',
      titleKey: 'notify.completedTitle'
    })
  })

  it('accepts store snapshots as well as state values', () => {
    const empty = { bots, work: { bots: {}, approvals: [] } }
    const withApproval = { bots, work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] } }
    const prev = snapshotOf(empty)
    const next = snapshotOf(withApproval)
    const result = notificationEventsOf(prev, next, { bots: next.bots.value.bots })
    expect(result.added.map(event => event.key)).toEqual(['approval:a1'])
  })
})

describe('createBotNotifier', () => {
  const emptyState = { bots, work: { bots: {}, approvals: [] } }
  const approvalState = {
    bots,
    work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] }
  }

  function makeNotifier(overrides = {}) {
    const windowRef = { Notification: FakeNotification }
    const docRef = { hidden: true }
    const onOpen = vi.fn()
    const notifier = createBotNotifier({
      windowRef,
      docRef,
      now: () => overrides.clock?.value ?? 1_000_000,
      onOpen,
      locale: 'zh',
      ...overrides
    })
    return { notifier, windowRef, docRef, onOpen }
  }

  it('notifies once while hidden with the event key as tag and opens the bot session on click', () => {
    const { notifier, onOpen } = makeNotifier()
    const prev = snapshotOf(emptyState)
    const next = snapshotOf(approvalState)
    const result = notifier.notifySnapshot(prev, next, { bots })

    expect(result.added.map(event => event.key)).toEqual(['approval:a1'])
    expect(FakeNotification.instances).toHaveLength(1)
    const instance = FakeNotification.instances[0]
    expect(instance.title).toBe(resolveMessage('zh', 'notify.approvalTitle', { bot: '鹏宝', tool: 'shell' }))
    expect(instance.options.body).toBe(resolveMessage('zh', 'notify.approvalBody', { bot: '鹏宝', tool: 'shell' }))
    expect(instance.options.tag).toBe('approval:a1')
    expect(typeof instance.onclick).toBe('function')

    instance.onclick()
    expect(onOpen).toHaveBeenCalledWith({ botId: 'b1', sessionId: 's-b1' })
  })

  it('does not repeat the same event and dedupes tags for ten minutes', () => {
    const clock = { value: 1_000_000 }
    const { notifier } = makeNotifier({ clock })
    const prev = snapshotOf(emptyState)
    const next = snapshotOf(approvalState)

    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(1)

    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(1)

    clock.value += 9 * 60_000
    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(1)

    clock.value += 2 * 60_000
    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(2)
  })

  it('does not notify while the window is visible but updates its dedupe state', () => {
    const clock = { value: 2_000_000 }
    const { notifier, docRef } = makeNotifier({ clock })
    docRef.hidden = false
    const prev = snapshotOf(emptyState)
    const next = snapshotOf(approvalState)

    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(0)

    docRef.hidden = true
    notifier.notifySnapshot(prev, next, { bots })
    expect(FakeNotification.instances).toHaveLength(0)
  })

  it('classifies scheduled completions and consumes feed schedule hints', () => {
    const { notifier } = makeNotifier()
    const prev = snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } })
    const next = snapshotOf({ bots, work: { bots: {}, approvals: [] } })

    notifier.noteFeedEvent('message', {
      botId: 'b1',
      sessionId: 's-b1',
      item: { kind: 'event', role: 'schedule', text: '每日汇总' }
    })
    const result = notifier.notifySnapshot(prev, next, { bots })
    expect(result.completed.map(event => event.key)).toEqual(['schedule:b1'])
    expect(FakeNotification.instances).toHaveLength(1)
    expect(FakeNotification.instances[0].title).toBe(resolveMessage('zh', 'notify.scheduleTitle', { bot: '鹏宝' }))

    notifier.noteFeedEvent('message', {
      botId: 'b1',
      sessionId: 's-b1',
      item: { kind: 'bot', text: '普通回复' }
    })
    const normal = notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      { bots }
    )
    expect(normal.completed.map(event => event.key)).toEqual(['completed:b1'])
  })

  it('consumes a schedule hint when the scheduled run ends by asking a question', () => {
    const { notifier } = makeNotifier()
    notifier.noteFeedEvent('message', {
      botId: 'b1',
      sessionId: 's-b1',
      item: { kind: 'event', role: 'schedule', text: '每日汇总' }
    })
    const added = notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
      snapshotOf({
        bots,
        work: { bots: {}, approvals: [] },
        questions: { 's-b1': { id: 'q-schedule', question: '继续吗？' } }
      }),
      { bots }
    )
    expect(added.added.map(event => event.key)).toEqual(['question:q-schedule'])
    expect(added.completed).toEqual([])

    const normal = notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      { bots }
    )
    expect(normal.completed.map(event => event.key)).toEqual(['completed:b1'])
  })

  it('clears a schedule hint after an observed run ends without a completion event', () => {
    const { notifier } = makeNotifier()
    notifier.noteFeedEvent('message', {
      botId: 'b1',
      sessionId: 's-b1',
      item: { kind: 'event', role: 'schedule', text: '每日汇总' }
    })
    notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
      { bots }
    )
    notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      { bots }
    )
    const normal = notifier.notifySnapshot(
      snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
      snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
      { bots }
    )
    expect(normal.completed.map(event => event.key)).toEqual(['completed:b1'])
  })

  it('keeps a schedule message delivered before a live event inside the feed merge window', async () => {
    vi.useFakeTimers()
    const encoder = new TextEncoder()
    let controller
    const stream = new ReadableStream({
      start(next) {
        controller = next
      }
    })
    const fetchImpl = vi.fn(async () => ({ ok: true, status: 200, body: stream }))
    const notifier = createBotNotifier({
      windowRef: { Notification: FakeNotification },
      docRef: { hidden: true },
      onOpen: vi.fn(),
      locale: 'zh'
    })
    const seen = []
    const feed = createBotFeed({
      fetchImpl,
      onEvent: (event, data) => {
        seen.push(event)
        notifier.noteFeedEvent(event, data)
      }
    })
    const flushPromises = async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve()
    }
    try {
      feed.start()
      await flushPromises()
      controller.enqueue(encoder.encode('event: hello\ndata: {}\n\n'))
      await flushPromises()
      controller.enqueue(encoder.encode(
        `event: message\ndata: ${JSON.stringify({
          botId: 'b1',
          sessionId: 's-b1',
          item: { kind: 'event', role: 'schedule', text: '每日汇总' }
        })}\n\n`
      ))
      await flushPromises()
      await vi.advanceTimersByTimeAsync(100)
      controller.enqueue(encoder.encode('event: live\ndata: {}\n\n'))
      await flushPromises()
      await vi.advanceTimersByTimeAsync(300)

      expect(seen).toContain('message')
      const result = notifier.notifySnapshot(
        snapshotOf({ bots, work: { bots: { b1: { tool: 'bash' } }, approvals: [] } }),
        snapshotOf({ bots, work: { bots: {}, approvals: [] } }),
        { bots }
      )
      expect(result.completed.map(event => event.key)).toEqual(['schedule:b1'])
    } finally {
      feed.stop()
    }
  })

  it('swallows notification failures and missing constructors without throwing', () => {
    const empty = snapshotOf(emptyState)
    const next = snapshotOf(approvalState)
    const throwing = createBotNotifier({
      windowRef: { Notification: FakeNotification },
      docRef: { hidden: true },
      notify: () => {
        throw new Error('desktop bridge unavailable')
      },
      locale: 'zh'
    })
    expect(() => throwing.notifySnapshot(empty, next, { bots })).not.toThrow()

    const missingCtor = createBotNotifier({
      windowRef: {},
      docRef: { hidden: true },
      locale: 'zh'
    })
    expect(() => missingCtor.notifySnapshot(empty, next, { bots })).not.toThrow()
    expect(FakeNotification.instances).toHaveLength(0)
  })

  it('supports an injected notify function and cleans up on dispose', () => {
    const created = []
    const notify = vi.fn((title, options) => {
      const instance = { title, options, onclick: null, close: vi.fn() }
      created.push(instance)
      return instance
    })
    const notifier = createBotNotifier({
      windowRef: {},
      docRef: { hidden: true },
      notify,
      onOpen: vi.fn(),
      locale: 'zh'
    })
    notifier.notifySnapshot(snapshotOf(emptyState), snapshotOf(approvalState), { bots })
    expect(notify).toHaveBeenCalledOnce()
    expect(created[0].options.tag).toBe('approval:a1')

    notifier.dispose()
    expect(created[0].close).toHaveBeenCalledOnce()
    notifier.notifySnapshot(snapshotOf(emptyState), snapshotOf(approvalState), { bots })
    expect(notify).toHaveBeenCalledOnce()
  })
})

describe('store notifier integration', () => {
  it('calls notifier.notifySnapshot on state updates and forwards feed events', async () => {
    vi.useFakeTimers()
    const emptyState = { revision: 1, bots, work: { bots: {}, approvals: [] } }
    const approvalState = { revision: 2, bots, work: { bots: {}, approvals: [{ id: 'a1', botId: 'b1', tool: 'shell' }] } }
    const runtime = {
      state: vi.fn()
        .mockResolvedValueOnce(emptyState)
        .mockResolvedValueOnce(approvalState)
    }
    let handlers = null
    const feed = {
      start: vi.fn(),
      stop: vi.fn(),
      status: () => 'idle',
      setHandlers: vi.fn(next => {
        handlers = next
      })
    }
    const api = {
      catalog: vi.fn(async () => ({ catalog: { bots: [], categories: [] } })),
      sessions: vi.fn(async () => ({ sessions: {} })),
      onboarding: vi.fn(async () => ({ guideSeen: true })),
      bindings: vi.fn(async () => ({ bindings: {} })),
      templates: vi.fn(async () => ({ templates: [] }))
    }
    const notifier = {
      notifySnapshot: vi.fn(),
      noteFeedEvent: vi.fn()
    }
    const store = createBotsStore({ runtime, feed, api, sessions: {}, notifier })
    try {
      await store.start()
      expect(notifier.notifySnapshot).toHaveBeenCalled()
      expect(handlers).not.toBeNull()

      const data = { botId: 'b1', sessionId: 's-b1', item: { kind: 'event', role: 'schedule', text: 'x' } }
      handlers.onEvent('message', data)
      expect(notifier.noteFeedEvent).toHaveBeenCalledWith('message', data)

      await vi.advanceTimersByTimeAsync(150)
      await Promise.resolve()
      await Promise.resolve()

      const calls = notifier.notifySnapshot.mock.calls
      expect(calls.length).toBeGreaterThan(0)
      const last = calls[calls.length - 1]
      expect(last[0].bots.value).toBe(emptyState)
      expect(last[1].bots.value).toBe(approvalState)
      expect(last[2]).toEqual({ bots: approvalState.bots })
    } finally {
      store.stop()
    }
  })

  it('keeps the store working when the notifier throws', async () => {
    const emptyState = { revision: 1, bots, work: { bots: {}, approvals: [] } }
    const runtime = { state: vi.fn(async () => emptyState) }
    const feed = { start: vi.fn(), stop: vi.fn(), status: () => 'idle' }
    const api = {
      catalog: vi.fn(async () => ({ catalog: { bots: [], categories: [] } })),
      sessions: vi.fn(async () => ({ sessions: {} })),
      onboarding: vi.fn(async () => ({ guideSeen: true })),
      bindings: vi.fn(async () => ({ bindings: {} })),
      templates: vi.fn(async () => ({ templates: [] }))
    }
    const notifier = {
      notifySnapshot: vi.fn(() => {
        throw new Error('boom')
      })
    }
    const store = createBotsStore({ runtime, feed, api, sessions: {}, notifier })
    await expect(store.start()).resolves.toBeUndefined()
    expect(store.getSnapshot().bots.status).toBe('ready')
    expect(notifier.notifySnapshot).toHaveBeenCalled()
    store.stop()
  })
})
