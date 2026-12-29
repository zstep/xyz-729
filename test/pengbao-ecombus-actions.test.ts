import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createPengbaoEcombusActionsClient,
  EcombusActionConfirmationStore,
  EcombusActionsApiError,
  ecombusActionsError,
  injectEcombusConfirmationArguments,
  normalizeEcombusPendingAction
} from '../src/main/enterprise/ecombus-actions'
import { createEcombusActionsIpc } from '../src/main/shell/ecombus-actions-ipc'
import { createMcpProxy } from '../src/main/enterprise/mcp-proxy'

const servers: Server[] = []
const proxies: Array<{ stop(): Promise<void> }> = []

afterEach(async () => {
  await Promise.all(proxies.splice(0).map(proxy => proxy.stop()))
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

const previewSummary = {
  action: 'trade.approve',
  title: '销售单审核通过',
  description: '审核单个销售单',
  risk: 'medium',
  read_only: false,
  target_type: 'order',
  target_ref: 'T-100',
  shop_id: 'shop-1',
  status: 'PAID',
  verified: {
    shop_id: 'shop-1',
    shop_name: '一店',
    code: 'SO-100',
    status: 'PAID',
    remark: '请尽快发货',
    pay_amount: 128.5
  },
  params: { trade_id: 'T-100' },
  requires_confirmation: true,
  requires_approval: false
}

const pendingPayload = {
  pending_action_id: 'pending_ABC_123',
  action: 'trade.approve',
  status: 'pending',
  risk: 'medium',
  target_type: 'order',
  target_ref: 'T-100',
  summary: previewSummary,
  requires_confirmation: true,
  requires_approval: false,
  approved: false,
  expires_at: '2026-12-29T10:05:00+00:00',
  created_at: '2026-12-29T10:00:00+00:00'
}

describe('Pengbao ecombus actions client', () => {
  it('calls the fixed pending endpoints with the current account bearer token', async () => {
    const calls: Array<{ url: string, method: string, auth: string | null, body?: string }> = []
    const client = createPengbaoEcombusActionsClient({
      baseUrl: 'https://example.test/',
      token: 'account-one',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers)
        calls.push({
          url: String(input),
          method: init?.method ?? 'GET',
          auth: headers.get('authorization'),
          ...(typeof init?.body === 'string' ? { body: init.body } : {})
        })
        const url = String(input)
        if (init?.method === 'GET') return jsonResponse(pendingPayload)
        if (url.endsWith('/confirm')) {
          return jsonResponse({
            pending_action_id: 'pending_ABC_123',
            action: 'trade.approve',
            title: '销售单审核通过',
            risk: 'medium',
            summary: previewSummary,
            confirmation_token: 'one-time-confirmation-token',
            expires_at: '2026-12-29T10:04:00+00:00',
            requires_approval: false,
            approved: false
          })
        }
        return jsonResponse({ pending_action_id: 'pending_ABC_123', status: 'cancelled' })
      })
    })

    const pending = await client.getPending('pending_ABC_123')
    expect(pending).toMatchObject({
      pendingActionId: 'pending_ABC_123',
      action: 'trade.approve',
      title: '销售单审核通过',
      status: 'pending',
      risk: 'medium',
      targetType: 'order',
      targetRef: 'T-100',
      requiresConfirmation: true,
      requiresApproval: false,
      approved: false,
      expiresAt: '2026-12-29T10:05:00+00:00',
      createdAt: '2026-12-29T10:00:00+00:00'
    })
    expect(pending.summary.verified).toEqual({
      shop_id: 'shop-1',
      shop_name: '一店',
      code: 'SO-100',
      status: 'PAID',
      remark: '请尽快发货',
      pay_amount: 128.5
    })
    expect(pending.summary.params).toEqual({ trade_id: 'T-100' })

    const confirmed = await client.confirmPending('pending_ABC_123')
    expect(confirmed.result).toEqual({
      pendingActionId: 'pending_ABC_123',
      action: 'trade.approve',
      title: '销售单审核通过',
      risk: 'medium',
      summary: expect.objectContaining({ action: 'trade.approve', title: '销售单审核通过' }),
      expiresAt: '2026-12-29T10:04:00+00:00',
      requiresApproval: false,
      approved: false
    })
    expect(confirmed.confirmationToken).toBe('one-time-confirmation-token')
    expect(JSON.stringify(confirmed.result)).not.toContain('one-time-confirmation-token')

    expect(await client.cancelPending('pending_ABC_123')).toEqual({ pendingActionId: 'pending_ABC_123', status: 'cancelled' })

    expect(calls).toEqual([
      {
        url: 'https://example.test/api/v1/ecombus/actions/pending/pending_ABC_123',
        method: 'GET',
        auth: 'Bearer account-one'
      },
      {
        url: 'https://example.test/api/v1/ecombus/actions/pending/pending_ABC_123/confirm',
        method: 'POST',
        auth: 'Bearer account-one'
      },
      {
        url: 'https://example.test/api/v1/ecombus/actions/pending/pending_ABC_123/cancel',
        method: 'POST',
        auth: 'Bearer account-one'
      }
    ])

    client.updateToken('account-two')
    await client.getPending('pending_ABC_123')
    expect(calls[3]?.auth).toBe('Bearer account-two')
  })

  it('rejects invalid pending ids and malformed or tokenless confirm responses', async () => {
    const client = createPengbaoEcombusActionsClient({
      baseUrl: 'https://example.test',
      token: 'account-one',
      fetch: vi.fn(async () => jsonResponse({ ...pendingPayload, confirmation_token: '' }))
    })
    for (const id of ['', 'short', 'bad id', 'a'.repeat(65), 'bad\nline']) {
      await expect(client.getPending(id)).rejects.toBeInstanceOf(EcombusActionsApiError)
    }
    await expect(client.confirmPending('pending_ABC_123')).rejects.toMatchObject({
      name: 'EcombusActionsApiError',
      status: 502
    })
  })

  it('drops unknown and sensitive fields from summaries', () => {
    const normalized = normalizeEcombusPendingAction({
      ...pendingPayload,
      summary: {
        ...previewSummary,
        verified: {
          shop_name: '一店',
          secret_token: 'must-not-leak',
          accessToken: 'must-not-leak',
          pay_amount: 99,
          nested: { hidden: true }
        },
        params: { remark: 'x'.repeat(900), empty: '', unknown: { a: 1 } }
      }
    })
    expect(normalized).toBeTruthy()
    expect(normalized?.summary.verified).toEqual({ shop_name: '一店', pay_amount: 99 })
    expect(normalized?.summary.params).toEqual({ remark: 'x'.repeat(512) })
    expect(JSON.stringify(normalized)).not.toContain('must-not-leak')
  })

  it('maps server errors to stable codes and redacts credentials', async () => {
    expect(ecombusActionsError(410, JSON.stringify({ detail: 'pending_expired' }))).toEqual({
      code: 'pending_expired',
      message: '该操作已过期，请让 AI 重新预检。'
    })
    expect(ecombusActionsError(403, JSON.stringify({ detail: 'ecombus_binding_required' }))).toEqual({
      code: 'ecombus_binding_required',
      message: '尚未绑定 ecombus 账号，请先在「连接器」中绑定。'
    })
    expect(ecombusActionsError(403, JSON.stringify({ detail: { code: 'forbidden_shop', message: 'secret detail' } }))).toEqual({
      code: 'forbidden_shop',
      message: '目标店铺不在当前账号的授权店铺范围内。'
    })
    expect(ecombusActionsError(502, 'Bearer secret-token-value-1234567890').message).not.toContain('secret-token-value')
    expect(ecombusActionsError(502, 'shot token-value-abcdefghijklmnopqrstuvwxyz1234').message).not.toContain('abcdefghijklmnopqrstuvwxyz')
    expect(ecombusActionsError(500, JSON.stringify({ detail: 'boom' }))).toMatchObject({ code: 'boom' })

    const client = createPengbaoEcombusActionsClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      fetch: vi.fn(async () => jsonResponse({ detail: 'pending_forbidden' }, 403))
    })
    await expect(client.confirmPending('pending_ABC_123')).rejects.toMatchObject({
      name: 'EcombusActionsApiError',
      code: 'pending_forbidden',
      status: 403,
      message: '该待确认操作不属于当前账号。'
    })

    const blank = createPengbaoEcombusActionsClient({
      baseUrl: 'https://example.test',
      token: '   ',
      fetch: vi.fn()
    })
    await expect(blank.getPending('pending_ABC_123')).rejects.toMatchObject({ code: 'unauthorized', status: 401 })
  })
})

describe('ecombus action confirmation store and MCP injection', () => {
  it('remembers credentials until expiry, caps the lifetime and clears on request', () => {
    let now = 1_000_000
    const store = new EcombusActionConfirmationStore(() => now)
    store.remember('pending_ABC_123', 'token-one', new Date(now + 10_000).toISOString())
    expect(store.tokenFor('pending_ABC_123')).toBe('token-one')
    expect(store.size).toBe(1)

    now += 10_001
    expect(store.tokenFor('pending_ABC_123')).toBeUndefined()
    expect(store.size).toBe(0)

    // Lifetimes beyond the pending-action window are clamped.
    store.remember('pending_ABC_123', 'token-two', new Date(now + 24 * 60 * 60 * 1000).toISOString())
    now += 10 * 60 * 1000 + 1
    expect(store.tokenFor('pending_ABC_123')).toBeUndefined()

    store.remember('pending_ABC_123', 'token-three')
    expect(store.tokenFor('pending_ABC_123')).toBe('token-three')
    store.clear()
    expect(store.tokenFor('pending_ABC_123')).toBeUndefined()
    expect(() => store.remember('pending_ABC_123', 'bad token')).toThrow(EcombusActionsApiError)
    expect(() => store.remember('bad id', 'token-four')).not.toThrow()
  })

  it('injects only host-confirmed credentials into execute_action arguments', () => {
    const store = new EcombusActionConfirmationStore()
    store.remember('pending_ABC_123', 'host-token')
    expect(injectEcombusConfirmationArguments(store, 'execute_action', {
      pending_action_id: 'pending_ABC_123',
      idempotency_key: 'idem-1',
      confirmation_token: 'model-guess'
    })).toEqual({
      pending_action_id: 'pending_ABC_123',
      idempotency_key: 'idem-1',
      confirmation_token: 'host-token'
    })
    // A model-supplied credential is stripped when no host confirmation exists.
    expect(injectEcombusConfirmationArguments(store, 'execute_action', {
      pending_action_id: 'pending_OTHER_9',
      idempotency_key: 'idem-2',
      confirmation_token: 'model-guess'
    })).toEqual({ pending_action_id: 'pending_OTHER_9', idempotency_key: 'idem-2' })
    expect(injectEcombusConfirmationArguments(store, 'execute_action', {
      pending_action_id: 'pending_OTHER_9',
      idempotency_key: 'idem-3'
    })).toBeUndefined()
    expect(injectEcombusConfirmationArguments(store, 'preview_action', { name: 'trade.approve' })).toBeUndefined()
  })

  it('rewrites execute_action JSON-RPC bodies through the MCP proxy without touching other calls', async () => {
    const store = new EcombusActionConfirmationStore()
    store.remember('pending_ABC_123', 'host-token')
    const received: string[] = []
    const fakeFetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      received.push(init?.body ? Buffer.from(init.body as Uint8Array).toString('utf8') : '')
      return new Response('{"jsonrpc":"2.0","id":1,"result":{}}', {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    })
    let proxy!: ReturnType<typeof createMcpProxy>
    const server = createServer((req, res) => { void proxy.handle(req, res) })
    servers.push(server)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('not listening')
    const authority = `127.0.0.1:${address.port}`
    proxy = createMcpProxy({
      upstreamUrl: 'https://data.ecombus.net/mcp',
      getJwt: () => 'account-jwt',
      fetch: fakeFetch as typeof fetch,
      allowedAuthority: authority,
      injectToolArguments: (toolName, args) => injectEcombusConfirmationArguments(store, toolName, args)
    })
    proxies.push(proxy)
    const lease = proxy.createLease()

    const send = (body: string) => new Promise<number>((resolve, reject) => {
      const req = httpRequest(`${lease.url}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${lease.capabilityToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream'
        }
      }, res => {
        res.resume()
        res.on('end', () => resolve(res.statusCode ?? 0))
      })
      req.on('error', reject)
      req.end(body)
    })

    expect(await send(JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'execute_action',
        arguments: {
          pending_action_id: 'pending_ABC_123',
          idempotency_key: 'idem-1',
          confirmation_token: 'model-guess'
        }
      }
    }))).toBe(200)
    expect(JSON.parse(received[0] ?? '{}')).toMatchObject({
      params: {
        name: 'execute_action',
        arguments: {
          pending_action_id: 'pending_ABC_123',
          idempotency_key: 'idem-1',
          confirmation_token: 'host-token'
        }
      }
    })

    // Unrelated tool calls and non-tools/call bodies pass through untouched.
    const previewBody = JSON.stringify({
      jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'preview_action', arguments: { name: 'trade.approve' } }
    })
    expect(await send(previewBody)).toBe(200)
    expect(received[1]).toBe(previewBody)

    const listBody = JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' })
    expect(await send(listBody)).toBe(200)
    expect(received[2]).toBe(listBody)

    // A batch containing one execute_action rewrites only that message.
    expect(await send(JSON.stringify([
      { jsonrpc: '2.0', id: 4, method: 'tools/list' },
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'execute_action', arguments: { pending_action_id: 'pending_ABC_123', idempotency_key: 'idem-4' } }
      }
    ]))).toBe(200)
    expect(JSON.parse(received[3] ?? '{}')).toEqual([
      { jsonrpc: '2.0', id: 4, method: 'tools/list' },
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'execute_action',
          arguments: { pending_action_id: 'pending_ABC_123', idempotency_key: 'idem-4', confirmation_token: 'host-token' }
        }
      }
    ])
    expect(received.join('\n')).not.toContain('model-guess')
  })
})

describe('ecombus actions IPC', () => {
  it('validates payloads, keeps confirmation tokens in Main and returns safe errors', async () => {
    const confirmations = new EcombusActionConfirmationStore()
    const pending = normalizeEcombusPendingAction(pendingPayload)
    expect(pending).toBeTruthy()
    const client = {
      getPending: vi.fn(async () => pending!),
      confirmPending: vi.fn(async () => ({
        result: {
          pendingActionId: 'pending_ABC_123',
          action: 'trade.approve',
          title: '销售单审核通过',
          risk: 'medium' as const,
          summary: pending!.summary,
          expiresAt: '2099-12-29T10:04:00+00:00',
          requiresApproval: false,
          approved: false
        },
        confirmationToken: 'secret-confirmation-token'
      })),
      cancelPending: vi.fn(async () => ({ pendingActionId: 'pending_ABC_123', status: 'cancelled' as const }))
    }
    const ipc = createEcombusActionsIpc({ getClient: () => client as never, confirmations })

    const got = await ipc.handle('pending.get', { pendingActionId: 'pending_ABC_123' })
    expect(got).toMatchObject({ ok: true, result: { pendingActionId: 'pending_ABC_123', status: 'pending' } })
    expect(await ipc.handle('pending.get', { pending_action_id: 'pending_ABC_123' })).toMatchObject({ ok: true })

    const confirmed = await ipc.handle('pending.confirm', { pendingActionId: 'pending_ABC_123' })
    expect(confirmed).toMatchObject({ ok: true, result: { pendingActionId: 'pending_ABC_123', title: '销售单审核通过' } })
    expect(JSON.stringify(confirmed)).not.toContain('secret-confirmation-token')
    expect(confirmations.tokenFor('pending_ABC_123')).toBe('secret-confirmation-token')
    expect(JSON.stringify(await ipc.handle('pending.cancel', { pendingActionId: 'pending_ABC_123' }))).toContain('cancelled')

    expect(await ipc.handle('pending.get', {})).toMatchObject({ ok: false })
    expect(await ipc.handle('pending.get', null)).toMatchObject({ ok: false })
    expect(await ipc.handle('pending.get', { pendingActionId: 'bad id' })).toMatchObject({ ok: false })
    expect(await ipc.handle('pending.get', { pendingActionId: 'pending_ABC_123', extra: true })).toMatchObject({ ok: false })
    expect(await ipc.handle('pending.unknown', {})).toMatchObject({ ok: false })
    expect(await ipc.handle('', {})).toMatchObject({ ok: false })

    const failing = createEcombusActionsIpc({
      getClient: () => ({
        ...client,
        confirmPending: vi.fn(async () => { throw new EcombusActionsApiError('该操作已过期，请让 AI 重新预检。', 'pending_expired', 410) })
      }) as never,
      confirmations
    })
    expect(await failing.handle('pending.confirm', { pendingActionId: 'pending_ABC_123' })).toEqual({
      ok: false,
      error: '该操作已过期，请让 AI 重新预检。',
      code: 'pending_expired',
      status: 410
    })

    const unexpected = createEcombusActionsIpc({
      getClient: () => ({
        ...client,
        getPending: vi.fn(async () => { throw new Error('boom secret-confirmation-token') })
      }) as never,
      confirmations
    })
    const failed = await unexpected.handle('pending.get', { pendingActionId: 'pending_ABC_123' })
    expect(failed).toEqual({ ok: false, error: 'ecombus 操作确认失败，请稍后重试。' })
    expect(JSON.stringify(failed)).not.toContain('secret-confirmation-token')

    const unavailable = createEcombusActionsIpc({ getClient: () => undefined, confirmations })
    expect(await unavailable.handle('pending.get', { pendingActionId: 'pending_ABC_123' })).toMatchObject({ ok: false })
  })
})
