import { afterEach, describe, expect, it, vi } from 'vitest'
import { createBotFeed, parseSseFrames } from '../packages/pengbao-desktop-bots/src/bot-feed.js'

const encoder = new TextEncoder()

async function flush() {
  for (let index = 0; index < 8; index += 1) await Promise.resolve()
}

function streamResponse() {
  let controller
  const stream = new ReadableStream({
    start(next) {
      controller = next
    }
  })
  const response = { ok: true, status: 200, body: stream }
  return {
    response,
    push(text) {
      controller.enqueue(encoder.encode(text))
    },
    close() {
      controller.close()
    }
  }
}

function pendingResponse() {
  return new Promise(() => {})
}

afterEach(() => {
  vi.useRealTimers()
  delete globalThis.document
})

describe('parseSseFrames', () => {
  it('parses complete frames and keeps an incomplete frame in rest', () => {
    const first = parseSseFrames('event: hello\ndata: {}\n\nevent: live\ndata: {"tool":')
    expect(first.frames).toEqual([{ event: 'hello', data: '{}' }])
    expect(first.rest).toBe('event: live\ndata: {"tool":')
    const second = parseSseFrames(`${first.rest}"bash"}\n\n`)
    expect(second.frames).toEqual([{ event: 'live', data: '{"tool":"bash"}' }])
    expect(second.rest).toBe('')
  })

  it('supports multi-line data, CRLF delimiters, ids, default events and comments', () => {
    const multiline = parseSseFrames('event: stream\ndata: line1\ndata: line2\n\n')
    expect(multiline.frames).toEqual([{ event: 'stream', data: 'line1\nline2' }])

    const crlf = parseSseFrames('id: 7\r\nevent: revision\r\ndata: {"revision":2}\r\n\r\n')
    expect(crlf.frames).toEqual([{ id: '7', event: 'revision', data: '{"revision":2}' }])

    const commented = parseSseFrames(': rotate\n\ndata: payload\n\n: keepalive\n\n')
    expect(commented.frames).toEqual([{ event: 'message', data: 'payload' }])
    expect(commented.rest).toBe('')

    const inlineComment = parseSseFrames('event: live\n: ignore me\ndata: {}\n\n')
    expect(inlineComment.frames).toEqual([{ event: 'live', data: '{}' }])
  })

  it('keeps a trailing partial comment or frame untouched', () => {
    const partial = parseSseFrames('event: hello\ndata: {}\n\n: rot')
    expect(partial.frames).toEqual([{ event: 'hello', data: '{}' }])
    expect(partial.rest).toBe(': rot')
  })
})

describe('createBotFeed', () => {
  it('streams frames, reports streaming after hello and coalesces bursts into one onEvent', async () => {
    vi.useFakeTimers()
    const stream = streamResponse()
    const fetchImpl = vi.fn(async () => stream.response)
    const events = []
    const statuses = []
    const feed = createBotFeed({
      fetchImpl,
      onEvent: (event, data) => events.push([event, data]),
      onStatus: status => statuses.push(status)
    })
    feed.start()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/bot/feed')
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'same-origin', cache: 'no-store' })
    await flush()

    stream.push('event: hel')
    await flush()
    stream.push('lo\ndata: {"boot":"x"}\n\nevent: revision\ndata: {"revision":1}\n\nevent: live\ndata: {"tool":"bash"}\n\n')
    await flush()
    expect(feed.status()).toBe('streaming')
    expect(statuses).toContain('streaming')

    // hello is forwarded immediately (not coalesced) so subscribers can reset
    // notice dedupe on a boot change; revision/live still coalesce.
    expect(events).toEqual([['hello', { boot: 'x' }]])
    await vi.advanceTimersByTimeAsync(299)
    expect(events).toEqual([['hello', { boot: 'x' }]])
    await vi.advanceTimersByTimeAsync(1)
    expect(events).toEqual([['hello', { boot: 'x' }], ['live', { tool: 'bash' }]])
    feed.stop()
  })

  it('falls back to polling when hello does not arrive within helloTimeoutMs', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    const fetchImpl = vi.fn(() => pendingResponse())
    const refresh = vi.fn()
    const feed = createBotFeed({
      fetchImpl,
      refresh,
      onStatus: () => {}
    })
    feed.start()
    await flush()
    expect(feed.status()).not.toBe('polling')
    await vi.advanceTimersByTimeAsync(5000)
    expect(feed.status()).toBe('polling')
    expect(refresh).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(2)

    globalThis.document.hidden = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(2)
    globalThis.document.hidden = false
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(3)

    // Retries SSE every 30s while polling.
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    feed.stop()
  })

  it('delivers message events immediately even when live arrives in the merge window', async () => {
    vi.useFakeTimers()
    const stream = streamResponse()
    const fetchImpl = vi.fn(async () => stream.response)
    const events = []
    const feed = createBotFeed({
      fetchImpl,
      onEvent: (event, data) => events.push([event, data])
    })
    feed.start()
    await flush()
    stream.push('event: hello\ndata: {}\n\n')
    await flush()
    const schedule = {
      botId: 'b1',
      sessionId: 's-b1',
      item: { kind: 'event', role: 'schedule', text: '每日汇总' }
    }
    stream.push(`event: message\ndata: ${JSON.stringify(schedule)}\n\n`)
    await flush()
    expect(events).toEqual([['hello', {}], ['message', schedule]])

    stream.push('event: live\ndata: {}\n\n')
    await flush()
    expect(events.map(([event]) => event)).toEqual(['hello', 'message'])
    await vi.advanceTimersByTimeAsync(150)
    stream.push('event: live\ndata: {}\n\n')
    await vi.advanceTimersByTimeAsync(300)
    expect(events.map(([event]) => event)).toEqual(['hello', 'message', 'live'])
    feed.stop()
  })

  it('polls at a lower frequency while hidden so hidden notifications still refresh', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    const fetchImpl = vi.fn(() => pendingResponse())
    const refresh = vi.fn()
    const feed = createBotFeed({ fetchImpl, refresh, hiddenPollMs: 6000 })
    feed.start()
    await flush()
    await vi.advanceTimersByTimeAsync(5000)
    expect(feed.status()).toBe('polling')
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(1)

    globalThis.document.hidden = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(4000)
    expect(refresh).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(2)

    globalThis.document.hidden = false
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(3)
    feed.stop()
  })

  it('falls back to polling when fetch fails directly and never throws unhandled', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    const fetchImpl = vi.fn(async () => { throw new Error('offline') })
    const refresh = vi.fn()
    const feed = createBotFeed({ fetchImpl, refresh })
    feed.start()
    await flush()
    expect(feed.status()).toBe('polling')
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(1)
    feed.stop()
  })

  it('enters polling when a stream ends before hello instead of reconnecting forever', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    const stream = streamResponse()
    const fetchImpl = vi.fn(async () => stream.response)
    const refresh = vi.fn()
    const feed = createBotFeed({ fetchImpl, refresh })
    feed.start()
    await flush()
    expect(feed.status()).toBe('connecting')
    stream.close()
    await flush()
    expect(feed.status()).toBe('polling')
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(refresh).toHaveBeenCalledTimes(1)
    feed.stop()
  })

  it('reconnects after the stream closes', async () => {
    vi.useFakeTimers()
    const first = streamResponse()
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(first.response)
      .mockImplementationOnce(() => pendingResponse())
    const feed = createBotFeed({ fetchImpl, onEvent: () => {} })
    feed.start()
    await flush()
    first.push('event: hello\ndata: {}\n\n')
    await flush()
    expect(feed.status()).toBe('streaming')
    first.close()
    await flush()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    feed.stop()
  })

  it('stops all callbacks and timers after stop()', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    const stream = streamResponse()
    const fetchImpl = vi.fn(async () => stream.response)
    const events = []
    const statuses = []
    const refresh = vi.fn()
    let controller
    const feed = createBotFeed({
      fetchImpl: (url, init) => {
        controller = init.signal
        return fetchImpl(url, init)
      },
      onEvent: (event, data) => events.push([event, data]),
      onStatus: status => statuses.push(status),
      refresh
    })
    feed.start()
    await flush()
    stream.push('event: hello\ndata: {}\n\n')
    await flush()
    feed.stop()
    expect(controller.aborted).toBe(true)
    const statusCount = statuses.length
    stream.push('event: revision\ndata: {"revision":9}\n\n')
    await flush()
    await vi.advanceTimersByTimeAsync(60_000)
    // The hello delivered before stop() is the only event; nothing after stop.
    expect(events).toEqual([['hello', {}]])
    expect(refresh).not.toHaveBeenCalled()
    expect(statuses).toHaveLength(statusCount)
  })

  it('clears polling intervals on stop()', async () => {
    vi.useFakeTimers()
    globalThis.document = { hidden: false }
    let controller
    const fetchImpl = vi.fn((_url, init) => {
      controller = init.signal
      return pendingResponse()
    })
    const refresh = vi.fn()
    const feed = createBotFeed({ fetchImpl, refresh })
    feed.start()
    await vi.advanceTimersByTimeAsync(5000)
    expect(feed.status()).toBe('polling')
    feed.stop()
    expect(controller.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(refresh).not.toHaveBeenCalled()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})