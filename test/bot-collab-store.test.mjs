import { describe, expect, it, vi } from 'vitest'
import { createBotsStore } from '../packages/pengbao-desktop-bots/src/store.js'

function minimalState() {
  return {
    revision: 1,
    mainBotId: 'b1',
    bots: [{ id: 'b1' }],
    work: { bots: {}, approvals: [] }
  }
}

function fakeFeed() {
  let handlers = null
  let status = 'idle'
  const feed = {
    start: vi.fn(() => {
      status = 'streaming'
    }),
    stop: vi.fn(() => {
      status = 'idle'
    }),
    status: () => status,
    setHandlers: vi.fn(next => {
      handlers = next
    })
  }
  return { feed, handlers: () => handlers }
}

function fakeApi() {
  return {
    catalog: vi.fn(async () => ({ catalog: { bots: [], categories: [] } })),
    sessions: vi.fn(async () => ({ sessions: {} })),
    onboarding: vi.fn(async () => ({ guideSeen: false })),
    bindings: vi.fn(async () => ({ bindings: {} })),
    templates: vi.fn(async () => ({ templates: [] }))
  }
}

const W1 = { id: 'w1', ref: 'W1', botId: 'b2', status: 'running', state: 'active', title: '写简报' }

function collaborationRuntime(overrides = {}) {
  return {
    state: vi.fn(async () => minimalState()),
    works: vi.fn(async () => ({ works: [W1], calls: [], waits: [] })),
    answerApproval: vi.fn(async () => ({ ok: true })),
    answerQuestion: vi.fn(async () => ({ ok: true })),
    answerView: vi.fn(async () => ({ ok: true })),
    cancelWork: vi.fn(async () => ({ ok: true })),
    resumeWork: vi.fn(async () => ({ ok: true })),
    abandonWork: vi.fn(async () => ({ ok: true })),
    dismissBlocked: vi.fn(async () => ({ ok: true })),
    resumeRoomPause: vi.fn(async () => ({ ok: true })),
    ...overrides
  }
}

function makeStore(runtime, feed = fakeFeed().feed) {
  return createBotsStore({
    runtime,
    feed,
    api: fakeApi(),
    sessions: {},
    now: () => 1000
  })
}

describe('createBotsStore collaboration state', () => {
  it('start loads state and works', async () => {
    const runtime = collaborationRuntime()
    const { feed } = fakeFeed()
    const store = makeStore(runtime, feed)
    await store.start()

    expect(runtime.state).toHaveBeenCalledWith({ avatars: 'ref' })
    expect(runtime.works).toHaveBeenCalledWith({})
    expect(store.getSnapshot().bots.status).toBe('ready')
    expect(store.getSnapshot().works).toEqual({
      status: 'ready',
      items: [W1],
      calls: [],
      waiting: []
    })
    store.stop()
  })

  it('works failure keeps previous items and records error status', async () => {
    const failure = Object.assign(new Error('works down'), { status: 503, code: 'bot/error' })
    const runtime = collaborationRuntime({
      works: vi.fn()
        .mockResolvedValueOnce({ works: [W1], calls: [{ id: 'c1' }], waits: [{ id: 'wt1' }] })
        .mockRejectedValueOnce(failure)
    })
    const store = makeStore(runtime)
    await store.start()
    expect(store.getSnapshot().works).toEqual({
      status: 'ready',
      items: [W1],
      calls: [{ id: 'c1' }],
      waiting: [{ id: 'wt1' }]
    })

    await store.refreshWorks()
    expect(store.getSnapshot().works).toMatchObject({
      status: 'error',
      items: [W1],
      calls: [{ id: 'c1' }],
      waiting: [{ id: 'wt1' }],
      error: 'works down',
      errorStatus: 503
    })
    store.stop()
  })

  it('actions refresh bots and works', async () => {
    const runtime = collaborationRuntime()
    const store = makeStore(runtime)
    await store.start()
    expect(runtime.state).toHaveBeenCalledTimes(1)
    expect(runtime.works).toHaveBeenCalledTimes(1)

    const questionArgs = { sessionId: 's1', questionId: 'q1', answer: { selected: ['A'] } }
    await expect(store.answerQuestion(questionArgs)).resolves.toEqual({ ok: true })
    expect(runtime.answerQuestion).toHaveBeenCalledTimes(1)
    expect(runtime.answerQuestion).toHaveBeenCalledWith(questionArgs)
    expect(runtime.state).toHaveBeenCalledTimes(2)
    expect(runtime.works).toHaveBeenCalledTimes(2)

    const cancelArgs = { id: 'w1', reason: '不要了' }
    await expect(store.cancelWork(cancelArgs)).resolves.toEqual({ ok: true })
    expect(runtime.cancelWork).toHaveBeenCalledTimes(1)
    expect(runtime.cancelWork).toHaveBeenCalledWith(cancelArgs)
    expect(runtime.state).toHaveBeenCalledTimes(3)
    expect(runtime.works).toHaveBeenCalledTimes(3)

    const resumeArgs = { id: 'w2' }
    await expect(store.resumeWork(resumeArgs)).resolves.toEqual({ ok: true })
    expect(runtime.resumeWork).toHaveBeenCalledTimes(1)
    expect(runtime.resumeWork).toHaveBeenCalledWith(resumeArgs)
    expect(runtime.state).toHaveBeenCalledTimes(4)
    expect(runtime.works).toHaveBeenCalledTimes(4)

    store.stop()
  })

  it('delegates remaining collaboration actions and refreshes', async () => {
    const runtime = collaborationRuntime()
    const store = makeStore(runtime)
    await store.start()
    const before = { state: runtime.state.mock.calls.length, works: runtime.works.mock.calls.length }

    const viewArgs = { sessionId: 's1', viewId: 'v1', action: 'approve', values: { a: 1 } }
    await store.answerView(viewArgs)
    expect(runtime.answerView).toHaveBeenCalledWith(viewArgs)
    await store.abandonWork({ id: 'w3' })
    expect(runtime.abandonWork).toHaveBeenCalledWith({ id: 'w3' })
    const blocked = [{ botId: 'b1', at: 1 }]
    await store.dismissBlocked(blocked)
    expect(runtime.dismissBlocked).toHaveBeenCalledWith(blocked)
    await store.resumeRoomPause('r1')
    expect(runtime.resumeRoomPause).toHaveBeenCalledWith('r1')

    expect(runtime.state).toHaveBeenCalledTimes(before.state + 4)
    expect(runtime.works).toHaveBeenCalledTimes(before.works + 4)
    store.stop()
  })

  it('answerApproval also refreshes works and swallows works failures', async () => {
    const runtime = collaborationRuntime({
      works: vi.fn()
        .mockResolvedValueOnce({ works: [W1], calls: [], waits: [] })
        .mockRejectedValueOnce(new Error('works down'))
    })
    const store = makeStore(runtime)
    await store.start()

    const approval = await store.answerApproval({ id: 'a1', choice: 'allow' })
    expect(approval).toEqual({ ok: true })
    expect(runtime.answerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'allow' })
    expect(runtime.state).toHaveBeenCalledTimes(2)
    expect(runtime.works).toHaveBeenCalledTimes(2)
    expect(store.getSnapshot().bots.status).toBe('ready')
    expect(store.getSnapshot().works.status).toBe('error')
    expect(store.getSnapshot().works.items).toEqual([W1])
    store.stop()
  })

  it('onFeedEvent notifies listeners before the debounce and unsubscribes', async () => {
    vi.useFakeTimers()
    try {
      const runtime = collaborationRuntime()
      const { feed, handlers } = fakeFeed()
      const store = makeStore(runtime, feed)
      await store.start()
      expect(typeof handlers().onEvent).toBe('function')
      expect(runtime.state).toHaveBeenCalledTimes(1)

      const received = []
      const unsubscribe = store.onFeedEvent((event, data) => received.push([event, data]))
      const payload = { seq: 1, kind: 'approval', text: 'x' }
      handlers().onEvent('notice', payload)
      expect(received).toEqual([['notice', payload]])
      expect(runtime.state).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(149)
      expect(runtime.state).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      await Promise.resolve()
      await Promise.resolve()
      expect(runtime.state).toHaveBeenCalledTimes(2)

      unsubscribe()
      handlers().onEvent('notice', { seq: 2, kind: 'approval', text: 'y' })
      expect(received).toHaveLength(1)

      store.stop()
      expect(store.getSnapshot().works.status).not.toBe('loading')
    } finally {
      vi.useRealTimers()
    }
  })

  it('existing snapshot fields are preserved', () => {
    const store = makeStore(collaborationRuntime())
    const snapshot = store.getSnapshot()
    expect(snapshot).toHaveProperty('bots')
    expect(snapshot).toHaveProperty('catalog')
    expect(snapshot).toHaveProperty('desktop')
    expect(snapshot).toHaveProperty('feedStatus')
    expect(snapshot.works).toEqual({ status: 'idle', items: [], calls: [], waiting: [] })
  })
})
