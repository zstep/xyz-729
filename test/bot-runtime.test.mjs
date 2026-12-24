import { describe, expect, it, vi } from 'vitest'
import { BotRpcError, createBotRuntime } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'

function fakeResponse(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: vi.fn(async () => body)
  }
}

function recordingFetch(handler) {
  const calls = []
  const fetchImpl = vi.fn(async (url, init = {}) => {
    const parsed = init.body ? JSON.parse(init.body) : undefined
    calls.push({ url: String(url), init, body: parsed })
    return handler(parsed, calls.length)
  })
  return { fetchImpl, calls }
}

describe('createBotRuntime', () => {
  it('posts the endpoint and payload to /api/bot with same-origin credentials and returns value', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { revision: 7, bots: [] } }))
    const runtime = createBotRuntime({ fetchImpl })
    const state = await runtime.state()
    expect(state).toEqual({ revision: 7, bots: [] })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/bot')
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.credentials).toBe('same-origin')
    expect(calls[0].init.cache).toBe('no-store')
    expect(calls[0].init.headers).toMatchObject({ 'content-type': 'application/json' })
    expect(calls[0].body).toEqual({ endpoint: 'state', payload: { avatars: 'ref' } })
  })

  it('honors a custom baseUrl and custom avatars option', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: {} }))
    const runtime = createBotRuntime({ fetchImpl, baseUrl: '/custom/bot' })
    await runtime.state({ avatars: 'full' })
    expect(calls[0].url).toBe('/custom/bot')
    expect(calls[0].body).toEqual({ endpoint: 'state', payload: { avatars: 'full' } })
  })

  it('throws BotRpcError for ok:false responses', async () => {
    const { fetchImpl } = recordingFetch(() => fakeResponse({
      ok: false,
      error: { code: 'bot/stale', message: 'x' }
    }, { ok: true, status: 200 }))
    const runtime = createBotRuntime({ fetchImpl })
    await expect(runtime.answerApproval({ id: 'a1', choice: 'allow' })).rejects.toMatchObject({
      name: 'BotRpcError',
      code: 'bot/stale',
      message: 'x',
      status: 200
    })
    try {
      await runtime.hello()
      throw new Error('expected rejection')
    } catch (error) {
      expect(error).toBeInstanceOf(BotRpcError)
      expect(error).toBeInstanceOf(Error)
      expect(error.code).toBe('bot/stale')
      expect(error.status).toBe(200)
    }
  })

  it('throws BotRpcError for non-2xx HTTP responses and defaults missing codes', async () => {
    const { fetchImpl } = recordingFetch(() => fakeResponse({
      ok: false,
      error: { message: 'denied' }
    }, { ok: false, status: 403 }))
    const runtime = createBotRuntime({ fetchImpl })
    await expect(runtime.deleteBot('b1')).rejects.toMatchObject({
      code: 'bot/error',
      message: 'denied',
      status: 403
    })
  })

  it('uses the exact endpoints and payload shapes for session links and templates', async () => {
    const { fetchImpl, calls } = recordingFetch((body) => fakeResponse({ ok: true, value: { endpoint: body.endpoint } }))
    const runtime = createBotRuntime({ fetchImpl })
    await runtime.linkSession({ botId: 'b1', sessionId: 's1', makeCurrent: false })
    await runtime.linkSession({ botId: 'b1', sessionId: 's1', makeCurrent: true })
    await runtime.linkSession({ botId: 'b1', sessionId: 's1' })
    await runtime.exportTemplate('b1', { packageId: 'demo-bot', version: '1.0.0' })
    const importPayload = {
      mode: 'create',
      manifest: { schemaVersion: 1, id: 'demo-bot' },
      files: { 'skills/a/SKILL.md': 'aGVsbG8=' },
      overrides: { name: '演示', workDir: '~/鹏宝 Bot/演示' },
      source: { entryId: 'entry-1' }
    }
    await runtime.importTemplate(importPayload)

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'bot-link-session', payload: { botId: 'b1', sessionId: 's1', makeCurrent: false } },
      { endpoint: 'bot-link-session', payload: { botId: 'b1', sessionId: 's1', makeCurrent: true } },
      { endpoint: 'bot-link-session', payload: { botId: 'b1', sessionId: 's1' } },
      { endpoint: 'bot-template-export', payload: { botId: 'b1', packageId: 'demo-bot', version: '1.0.0' } },
      { endpoint: 'bot-template-import', payload: importPayload }
    ])
  })

  it('sends the exact skill endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { skills: [] } }))
    const runtime = createBotRuntime({ fetchImpl })
    const bundle = {
      kind: 'pengbao-skill',
      schemaVersion: 1,
      name: 'imported-skill',
      description: 'd',
      content: 'c'
    }
    await runtime.skillsList('b1')
    await runtime.skillRead('b1', 'okr-writer')
    await runtime.skillSave('b1', { name: 'weekly-report', description: '周报', content: '# 周报' })
    await runtime.skillDelete('b1', 'okr-writer')
    await runtime.skillImport('b1', bundle)
    await runtime.skillExport('b1', 'okr-writer')
    await runtime.skillDisable('b1', 'okr-writer')
    await runtime.skillEnable('b1', 'okr-writer')
    await runtime.skillsConsent('b1')

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'bot-skills-list', payload: { botId: 'b1' } },
      { endpoint: 'bot-skill-read', payload: { botId: 'b1', name: 'okr-writer' } },
      {
        endpoint: 'bot-skill-save',
        payload: { botId: 'b1', name: 'weekly-report', description: '周报', content: '# 周报' }
      },
      { endpoint: 'bot-skill-delete', payload: { botId: 'b1', name: 'okr-writer' } },
      { endpoint: 'bot-skill-import', payload: { botId: 'b1', bundle } },
      { endpoint: 'bot-skill-export', payload: { botId: 'b1', name: 'okr-writer' } },
      { endpoint: 'bot-skill-disable', payload: { botId: 'b1', name: 'okr-writer' } },
      { endpoint: 'bot-skill-enable', payload: { botId: 'b1', name: 'okr-writer' } },
      { endpoint: 'bot-skills-consent', payload: { botId: 'b1' } }
    ])
  })

  it('sends the exact connector and secret endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { connectors: [] } }))
    const runtime = createBotRuntime({ fetchImpl })
    const addPayload = {
      name: 'mymcp',
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer abc' }
    }
    await runtime.connectors()
    await runtime.connectorConnect('github')
    await runtime.connectorConnect('amap', { key: 'sk-1' })
    await runtime.connectorConnect('github', { token: 'ghp_1' })
    await runtime.connectorClient('figma', { clientId: 'cid', clientSecret: 'cs-value' })
    await runtime.connectorClient('figma', { clientId: 'cid' })
    await runtime.connectorSignInCode('github', 'http://127.0.0.1:38517/callback?code=abc&state=xyz')
    await runtime.connectorCancel('github')
    await runtime.connectorDisconnect('github')
    await runtime.connectorRetry('github')
    await runtime.connectorSet('github', { readOnly: true })
    await runtime.connectorSet('github', { offFor: ['b1'] })
    await runtime.connectorAdd(addPayload)
    await runtime.connectorRemove('mymcp')
    await runtime.connectorRequestCancel('req-1')
    await runtime.secretSet({ requestId: 'sr-1', value: 'v1', scope: 'all' })
    await runtime.secretSet({ requestId: 'sr-2', value: 'v2' })
    await runtime.secretCancel('sr-1')

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'connectors', payload: {} },
      { endpoint: 'connector-connect', payload: { id: 'github' } },
      { endpoint: 'connector-connect', payload: { id: 'amap', key: 'sk-1' } },
      { endpoint: 'connector-connect', payload: { id: 'github', token: 'ghp_1' } },
      { endpoint: 'connector-client', payload: { id: 'figma', clientId: 'cid', clientSecret: 'cs-value' } },
      { endpoint: 'connector-client', payload: { id: 'figma', clientId: 'cid' } },
      {
        endpoint: 'connector-sign-in-code',
        payload: { id: 'github', input: 'http://127.0.0.1:38517/callback?code=abc&state=xyz' }
      },
      { endpoint: 'connector-cancel', payload: { id: 'github' } },
      { endpoint: 'connector-disconnect', payload: { id: 'github' } },
      { endpoint: 'connector-retry', payload: { id: 'github' } },
      { endpoint: 'connector-set', payload: { id: 'github', readOnly: true } },
      { endpoint: 'connector-set', payload: { id: 'github', offFor: ['b1'] } },
      { endpoint: 'connector-add', payload: addPayload },
      { endpoint: 'connector-remove', payload: { id: 'mymcp' } },
      { endpoint: 'connector-request-cancel', payload: { requestId: 'req-1' } },
      { endpoint: 'secret-set', payload: { requestId: 'sr-1', value: 'v1', scope: 'all' } },
      { endpoint: 'secret-set', payload: { requestId: 'sr-2', value: 'v2' } },
      { endpoint: 'secret-cancel', payload: { requestId: 'sr-1' } }
    ])
  })

  it('falls back to state.connectors when the connectors endpoint is absent', async () => {
    const { fetchImpl, calls } = recordingFetch((body) => {
      if (body.endpoint === 'connectors') {
        return fakeResponse({
          ok: false,
          error: { code: 'bot/not-found', message: 'Unknown endpoint connectors' }
        }, { ok: true, status: 200 })
      }
      if (body.endpoint === 'state') {
        return fakeResponse({
          ok: true,
          value: {
            connectors: {
              connectors: [{ id: 'github', name: 'GitHub', state: 'off' }],
              mail: { accounts: [] }
            }
          }
        })
      }
      return fakeResponse({ ok: false, error: { code: 'bot/error', message: 'unexpected' } }, { ok: false, status: 500 })
    })
    const runtime = createBotRuntime({ fetchImpl })
    await expect(runtime.connectors()).resolves.toEqual({
      connectors: [{ id: 'github', name: 'GitHub', state: 'off' }],
      mail: { accounts: [] }
    })
    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'connectors', payload: {} },
      { endpoint: 'state', payload: { avatars: 'ref' } }
    ])

    const emptyFetch = recordingFetch((body) => {
      if (body.endpoint === 'connectors') {
        return fakeResponse({ ok: false, error: { code: 'bot/not-found', message: 'Unknown endpoint connectors' } })
      }
      return fakeResponse({ ok: true, value: { bots: [] } })
    })
    const emptyRuntime = createBotRuntime({ fetchImpl: emptyFetch.fetchImpl })
    await expect(emptyRuntime.connectors()).resolves.toEqual({ connectors: [], mail: { accounts: [] } })
  })

  it('does not fall back to state for connectors errors other than not-found', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({
      ok: false,
      error: { code: 'bot/refused', message: 'Connectors are not connected in PengBao Bot yet' }
    }))
    const runtime = createBotRuntime({ fetchImpl })
    await expect(runtime.connectors()).rejects.toMatchObject({
      name: 'BotRpcError',
      code: 'bot/refused',
      message: 'Connectors are not connected in PengBao Bot yet'
    })
    expect(calls.map(call => call.body)).toEqual([{ endpoint: 'connectors', payload: {} }])

    const httpFailure = recordingFetch(() => fakeResponse({
      ok: false,
      error: { code: 'bot/error', message: 'backend down' }
    }, { ok: false, status: 500 }))
    const failedRuntime = createBotRuntime({ fetchImpl: httpFailure.fetchImpl })
    await expect(failedRuntime.connectors()).rejects.toMatchObject({ code: 'bot/error', status: 500 })
    expect(httpFailure.calls).toHaveLength(1)
  })

  it('sends the exact schedule, template task and background job endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { available: true, tasks: [] } }))
    const runtime = createBotRuntime({ fetchImpl })
    await runtime.schedules()
    await runtime.scheduleEnable()
    await runtime.scheduleCreate({
      target: 'b1',
      title: '周报',
      prompt: '汇总本周',
      when: { kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }
    })
    await runtime.schedulePause({ id: 's1', sessionId: 'sess-b1', active: false })
    await runtime.schedulePause({ id: 's1', sessionId: 'sess-b1', active: true })
    await runtime.scheduleDelete({ id: 's1', sessionId: 'sess-b1' })
    await runtime.templateTasks('b1')
    await runtime.templateTaskEnable('b1', 'daily-digest')
    await runtime.templateTaskDisable('b1', 'daily-digest')
    await runtime.templateTaskDelete('b1', 'daily-digest')
    await runtime.jobList('sess-b1')
    await runtime.jobRead('sess-b1', 'j1')
    await runtime.jobRead('sess-b1', 'j1', 12)
    await runtime.jobKill('sess-b1', 'j1')

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'schedules', payload: {} },
      { endpoint: 'schedule-enable', payload: {} },
      {
        endpoint: 'schedule-create',
        payload: {
          target: 'b1',
          title: '周报',
          prompt: '汇总本周',
          when: { kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }
        }
      },
      { endpoint: 'schedule-pause', payload: { id: 's1', sessionId: 'sess-b1', active: false } },
      { endpoint: 'schedule-pause', payload: { id: 's1', sessionId: 'sess-b1', active: true } },
      { endpoint: 'schedule-delete', payload: { id: 's1', sessionId: 'sess-b1' } },
      { endpoint: 'bot-template-tasks', payload: { botId: 'b1' } },
      { endpoint: 'bot-template-task-enable', payload: { botId: 'b1', key: 'daily-digest' } },
      { endpoint: 'bot-template-task-disable', payload: { botId: 'b1', key: 'daily-digest' } },
      { endpoint: 'bot-template-task-delete', payload: { botId: 'b1', key: 'daily-digest' } },
      { endpoint: 'job-list', payload: { sessionId: 'sess-b1' } },
      { endpoint: 'job-read', payload: { sessionId: 'sess-b1', jobId: 'j1' } },
      { endpoint: 'job-read', payload: { sessionId: 'sess-b1', jobId: 'j1', from: 12 } },
      { endpoint: 'job-kill', payload: { sessionId: 'sess-b1', jobId: 'j1' } }
    ])
  })

  it('sends decision card, view reply and dismiss endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: true }))
    const runtime = createBotRuntime({ fetchImpl })
    await runtime.answerQuestion({ sessionId: 's1', questionId: 'q1', answer: { selected: ['本月'], custom: '补充' } })
    await runtime.viewReply({ sessionId: 's2', viewId: 'v1', action: 'approve', values: {} })
    await runtime.dismissQuestion('s1')
    await runtime.dismissView('s2')

    expect(calls.map(call => call.body)).toEqual([
      {
        endpoint: 'answer-question',
        payload: { sessionId: 's1', questionId: 'q1', answer: { selected: ['本月'], custom: '补充' } }
      },
      {
        endpoint: 'view-reply',
        payload: { sessionId: 's2', viewId: 'v1', action: 'approve', values: {} }
      },
      { endpoint: 'dismiss-question', payload: { sessionId: 's1' } },
      { endpoint: 'dismiss-view', payload: { sessionId: 's2' } }
    ])
  })

  it('sends the browser status endpoint payload', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { available: true } }))
    const runtime = createBotRuntime({ fetchImpl })
    await expect(runtime.browserStatus()).resolves.toEqual({ available: true })
    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'pengbao-browser-status', payload: {} }
    ])
  })

  it('sends collaboration endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: { works: [], calls: [], waits: [] } }))
    const runtime = createBotRuntime({ fetchImpl })
    await runtime.works()
    await runtime.works({ roomId: 'r1', activeOnly: true, limit: 5 })
    await runtime.workDetail('W7')
    await runtime.answerQuestion({ sessionId: 's1', questionId: 'q1', answer: { selected: ['A'] } })
    await runtime.answerView({ sessionId: 's1', viewId: 'v1', action: 'approve' })
    await runtime.answerView({ sessionId: 's1', viewId: 'v1', action: 'approve', values: null })
    await runtime.answerView({ sessionId: 's1', viewId: 'v1', action: 'submit', values: { a: 1 } })
    await runtime.cancelWork({ id: 'w1' })
    await runtime.cancelWork({ id: 'w1', reason: '不要了' })
    await runtime.cancelWork({ id: 'w1', reason: '' })
    await runtime.resumeWork({ id: 'w2' })
    await runtime.abandonWork({ id: 'w3' })
    await runtime.stopChat({ botId: 'b1' })
    await runtime.send({ sessionId: 's1', text: '你好' })
    await runtime.send({
      sessionId: 's1',
      text: '看图',
      requestId: 'req-1',
      images: ['a.png'],
      files: ['b.pdf']
    })
    await runtime.send({ sessionId: 's1', text: '空附件', images: [], files: [] })
    await runtime.roomChat({ roomId: 'r1' })
    await runtime.roomChat({ roomId: 'r1', cursor: { part: 0, beforeSeq: 5 } })
    await runtime.roomChat({ roomId: 'r1', cursor: null })
    await runtime.dismissBlocked([{ botId: 'b1', at: 1 }])
    await runtime.resumeRoomPause('r1')

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'pengbao-works', payload: {} },
      { endpoint: 'pengbao-works', payload: { roomId: 'r1', activeOnly: true, limit: 5 } },
      { endpoint: 'pengbao-work-detail', payload: { id: 'W7' } },
      {
        endpoint: 'answer-question',
        payload: { sessionId: 's1', questionId: 'q1', answer: { selected: ['A'] } }
      },
      {
        endpoint: 'view-reply',
        payload: { sessionId: 's1', viewId: 'v1', action: 'approve', values: {} }
      },
      {
        endpoint: 'view-reply',
        payload: { sessionId: 's1', viewId: 'v1', action: 'approve', values: {} }
      },
      {
        endpoint: 'view-reply',
        payload: { sessionId: 's1', viewId: 'v1', action: 'submit', values: { a: 1 } }
      },
      { endpoint: 'cancel-work', payload: { id: 'w1' } },
      { endpoint: 'cancel-work', payload: { id: 'w1', reason: '不要了' } },
      { endpoint: 'cancel-work', payload: { id: 'w1' } },
      { endpoint: 'resume-work', payload: { id: 'w2' } },
      { endpoint: 'abandon-work', payload: { id: 'w3' } },
      { endpoint: 'stop-chat', payload: { botId: 'b1' } },
      { endpoint: 'send', payload: { sessionId: 's1', text: '你好' } },
      {
        endpoint: 'send',
        payload: {
          sessionId: 's1',
          text: '看图',
          requestId: 'req-1',
          images: ['a.png'],
          files: ['b.pdf']
        }
      },
      { endpoint: 'send', payload: { sessionId: 's1', text: '空附件' } },
      { endpoint: 'room-chat', payload: { roomId: 'r1' } },
      { endpoint: 'room-chat', payload: { roomId: 'r1', cursor: { part: 0, beforeSeq: 5 } } },
      { endpoint: 'room-chat', payload: { roomId: 'r1' } },
      { endpoint: 'dismiss-blocked', payload: { items: [{ botId: 'b1', at: 1 }] } },
      { endpoint: 'resume-room-pause', payload: { roomId: 'r1' } }
    ])
  })

  it('throws BotRpcError with the server code for collaboration endpoints', async () => {
    const { fetchImpl } = recordingFetch(() => fakeResponse({
      ok: false,
      error: { code: 'bot/not-found', message: 'Unknown work' }
    }))
    const runtime = createBotRuntime({ fetchImpl })
    const attempts = [
      ['works', () => runtime.works()],
      ['workDetail', () => runtime.workDetail('W404')],
      ['answerView', () => runtime.answerView({ sessionId: 's1', viewId: 'v1', action: 'approve' })],
      ['cancelWork', () => runtime.cancelWork({ id: 'w1' })],
      ['resumeWork', () => runtime.resumeWork({ id: 'w1' })],
      ['abandonWork', () => runtime.abandonWork({ id: 'w1' })],
      ['stopChat', () => runtime.stopChat({ botId: 'b1' })],
      ['send', () => runtime.send({ sessionId: 's1', text: 'hi' })],
      ['roomChat', () => runtime.roomChat({ roomId: 'r1' })],
      ['dismissBlocked', () => runtime.dismissBlocked([])],
      ['resumeRoomPause', () => runtime.resumeRoomPause('r1')]
    ]
    for (const [name, attempt] of attempts) {
      await expect(attempt(), name).rejects.toMatchObject({
        name: 'BotRpcError',
        code: 'bot/not-found',
        message: 'Unknown work'
      })
    }
  })

  it('sends the remaining runtime endpoint payloads', async () => {
    const { fetchImpl, calls } = recordingFetch(() => fakeResponse({ ok: true, value: null }))
    const runtime = createBotRuntime({ fetchImpl })
    await runtime.hello()
    await runtime.models()
    await runtime.presets()
    await runtime.efforts('deepseek-chat')
    await runtime.createBot({ name: '新 Bot', role: '助手', instructions: 'hi', workDir: '~/鹏宝 Bot/新 Bot' })
    await runtime.updateBot('b1', { name: '改名', model: 'm1' })
    await runtime.deleteBot('b1')
    await runtime.answerApproval({ id: 'a1', choice: 'reject' })
    await runtime.avatar('b1')
    await runtime.chat('b1', { part: 0, seq: 12 })

    expect(calls.map(call => call.body)).toEqual([
      { endpoint: 'hello', payload: {} },
      { endpoint: 'models', payload: {} },
      { endpoint: 'presets', payload: {} },
      { endpoint: 'efforts', payload: { ref: 'deepseek-chat' } },
      { endpoint: 'create-bot', payload: { name: '新 Bot', role: '助手', instructions: 'hi', workDir: '~/鹏宝 Bot/新 Bot' } },
      { endpoint: 'update-bot', payload: { id: 'b1', name: '改名', model: 'm1' } },
      { endpoint: 'delete-bot', payload: { id: 'b1' } },
      { endpoint: 'approval-answer', payload: { id: 'a1', choice: 'reject' } },
      { endpoint: 'avatar', payload: { botId: 'b1' } },
      { endpoint: 'chat', payload: { botId: 'b1', cursor: { part: 0, seq: 12 } } }
    ])
  })
})
