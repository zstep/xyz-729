import { describe, expect, it, vi } from 'vitest'
import {
  createPengbaoEcombusBindingClient,
  ECOMMBUS_BIND_TOKEN_FIELD,
  EcombusBindingApiError,
  ecombusBindingErrorMessage,
  normalizeEcombusBinding
} from '../src/main/enterprise/ecombus-binding'
import { EcombusLoginError } from '../src/main/enterprise/ecombus-login'
import { createEcombusBindingIpc } from '../src/main/shell/ecombus-binding-ipc'

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

describe('Pengbao ecombus binding client', () => {
  it('calls the fixed Pengbao Data endpoints with the current account bearer token', async () => {
    const calls: Array<{ url: string, method: string, auth: string | null, body?: string }> = []
    const client = createPengbaoEcombusBindingClient({
      token: 'account-one',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers)
        calls.push({
          url: String(input),
          method: init?.method ?? 'GET',
          auth: headers.get('authorization'),
          ...(typeof init?.body === 'string' ? { body: init.body } : {})
        })
        return jsonResponse({
          status: 'active',
          ecombus_user_id: 'eu-1',
          ecombus_username: 'alice',
          org_id: 'org-1',
          org_name: '鹏宝',
          shop_scope: [{ shop_id: 'shop-1', shop_name: '一店' }, 'shop-2'],
          updated_at: '2026-12-28T10:00:00Z',
          last_synced_at: '2026-12-28T11:00:00Z'
        })
      })
    })
    const binding = await client.getBinding()
    expect(binding).toEqual({
      bound: true,
      phase: 'bound',
      status: 'active',
      ecombusUserId: 'eu-1',
      ecombusUsername: 'alice',
      orgId: 'org-1',
      orgName: '鹏宝',
      shops: [{ id: 'shop-1', name: '一店' }, { id: 'shop-2' }],
      updatedAt: '2026-12-28T10:00:00Z',
      lastSyncedAt: '2026-12-28T11:00:00Z'
    })
    expect(calls[0]).toEqual({
      url: 'https://data.ecombus.net/api/v1/ecombus/binding',
      method: 'GET',
      auth: 'Bearer account-one'
    })

    client.updateToken('account-two')
    await client.getBinding()
    expect(calls[1]?.auth).toBe('Bearer account-two')
  })

  it('treats a missing binding as unbound and posts the token under the adapter field', async () => {
    const calls: Array<{ url: string, method: string, body?: string }> = []
    const client = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test/',
      token: 'account-token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        calls.push({ url, method: init?.method ?? 'GET', ...(typeof init?.body === 'string' ? { body: init.body } : {}) })
        if (init?.method === 'GET') return new Response('{"detail":"not found"}', { status: 404 })
        if (init?.method === 'POST' && url.endsWith('/bind')) return jsonResponse({ ok: true, status: 'active', ecombus_user_id: 'eu-2', ecombus_username: 'bob', shop_scope: ['shop-9'] })
        if (init?.method === 'POST') return jsonResponse({ binding: { status: 'active', ecombusUserId: 'eu-3', shops: [{ id: 'shop-3', name: '三店' }] } })
        return new Response(null, { status: 204 })
      })
    })
    expect(await client.getBinding()).toEqual({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })

    const bound = await client.bind('  ecombus-secret-token  ')
    expect(bound).toMatchObject({ bound: true, phase: 'bound', ecombusUserId: 'eu-2', ecombusUsername: 'bob', shops: [{ id: 'shop-9' }] })
    const bindCall = calls.find(call => call.url.endsWith('/api/v1/ecombus/bind'))
    expect(bindCall?.method).toBe('POST')
    expect(JSON.parse(bindCall?.body ?? '{}')).toEqual({
      [ECOMMBUS_BIND_TOKEN_FIELD]: 'ecombus-secret-token',
      business_line: 'ecombus'
    })

    const refreshed = await client.refreshBinding()
    expect(refreshed).toMatchObject({ bound: true, phase: 'bound', ecombusUserId: 'eu-3', shops: [{ id: 'shop-3', name: '三店' }] })
    expect(calls.some(call => call.url === 'https://example.test/api/v1/ecombus/binding/refresh' && call.method === 'POST' && call.body === '{}')).toBe(true)

    expect(await client.unbind()).toEqual({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })
    expect(calls.some(call => call.url === 'https://example.test/api/v1/ecombus/binding' && call.method === 'DELETE')).toBe(true)
  })

  it('keeps ecombus on default query-free URLs while selecting business_line=utoper everywhere for utoper', async () => {
    const calls: Array<{ url: string, method: string, auth?: string | null, body?: string }> = []
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const headers = new Headers(init?.headers)
      calls.push({
        url,
        method: init?.method ?? 'GET',
        ...(headers.get('authorization') === null ? {} : { auth: headers.get('authorization') }),
        ...(typeof init?.body === 'string' ? { body: init.body } : {})
      })
      if (url.includes('business_line=utoper')) {
        return jsonResponse({
          status: 'active',
          ecombus_user_id: 'eu-u',
          ecombus_username: 'utoper-user',
          org_id: 'org-u',
          shop_scope: ['shop-u'],
          provider: 'utoper',
          business_line: 'utoper'
        })
      }
      if (init?.method === 'POST' && url.endsWith('/bind')) {
        return jsonResponse({ status: 'active', ecombus_user_id: 'eu-u', ecombus_username: 'utoper-user', provider: 'utoper', business_line: 'utoper' })
      }
      if (init?.method === 'POST') {
        return jsonResponse({ status: 'active', ecombus_user_id: 'eu-u', ecombus_username: 'utoper-user' })
      }
      if (init?.method === 'DELETE') return new Response(null, { status: 204 })
      return jsonResponse({ status: 'active', ecombus_user_id: 'eu-e', ecombus_username: 'ecombus-user' })
    })

    const utoper = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      businessLine: 'utoper',
      fetch
    })
    expect(utoper.businessLine).toBe('utoper')
    const utoperBinding = await utoper.getBinding()
    expect(utoperBinding).toMatchObject({
      bound: true,
      phase: 'bound',
      ecombusUserId: 'eu-u',
      ecombusUsername: 'utoper-user',
      shops: [{ id: 'shop-u' }],
      provider: 'utoper',
      businessLine: 'utoper'
    })
    expect(calls[0]).toEqual({
      url: 'https://example.test/api/v1/ecombus/binding?business_line=utoper',
      method: 'GET',
      auth: 'Bearer account-token'
    })

    await utoper.bind('  utoper-secret-token  ')
    const utoperBind = calls.find(call => call.method === 'POST' && call.url.endsWith('/api/v1/ecombus/bind'))
    expect(utoperBind?.url).toBe('https://example.test/api/v1/ecombus/bind')
    expect(JSON.parse(utoperBind?.body ?? '{}')).toEqual({
      access_token: 'utoper-secret-token',
      business_line: 'utoper'
    })

    await utoper.refreshBinding()
    const utoperRefresh = calls.find(call => call.method === 'POST' && call.url.includes('/binding/refresh'))
    expect(utoperRefresh?.url).toBe('https://example.test/api/v1/ecombus/binding/refresh?business_line=utoper')
    expect(JSON.parse(utoperRefresh?.body ?? '{}')).toEqual({ business_line: 'utoper' })

    await utoper.unbind()
    expect(calls.at(-1)).toMatchObject({
      url: 'https://example.test/api/v1/ecombus/binding?business_line=utoper',
      method: 'DELETE'
    })

    calls.length = 0
    const ecombus = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      businessLine: 'ecombus',
      fetch
    })
    expect(ecombus.businessLine).toBe('ecombus')
    await ecombus.getBinding()
    await ecombus.bind('ecombus-secret-token')
    await ecombus.refreshBinding()
    await ecombus.unbind()
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      'GET https://example.test/api/v1/ecombus/binding',
      'POST https://example.test/api/v1/ecombus/bind',
      'POST https://example.test/api/v1/ecombus/binding/refresh',
      'DELETE https://example.test/api/v1/ecombus/binding'
    ])
    expect(JSON.parse(calls[1]?.body ?? '{}')).toEqual({
      access_token: 'ecombus-secret-token',
      business_line: 'ecombus'
    })
    expect(calls[2]?.body).toBe('{}')
    expect(JSON.stringify(calls)).not.toContain('utoper-secret-token')
  })

  it('localizes utoper binding errors and rejects invalid utoper tokens', async () => {
    expect(ecombusBindingErrorMessage(404, '', 'utoper')).toBe('未找到新业务数据绑定。')
    expect(ecombusBindingErrorMessage(403, '', 'utoper')).toBe('没有权限操作新业务数据绑定，或当前账号未开通数据权限。')
    expect(ecombusBindingErrorMessage(502, '', 'ecombus')).toBe('ecombus 绑定服务暂时不可用，请稍后重试。')
    const client = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      businessLine: 'utoper',
      fetch: vi.fn()
    })
    await expect(client.bind('   ')).rejects.toMatchObject({ message: '请填写新业务数据访问令牌。' })
    await expect(client.bind('line\nbreak')).rejects.toMatchObject({ message: '新业务数据访问令牌格式不正确。' })
  })

  it('re-reads the binding state when bind or refresh returns only an acknowledgement', async () => {
    const calls: string[] = []
    const client = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${String(input)}`)
        if (init?.method === 'GET') return jsonResponse({ status: 'active', ecombus_user_id: 'eu-read' })
        if (String(input).endsWith('/bind')) return jsonResponse({ ok: true })
        return new Response(null, { status: 204 })
      })
    })
    expect(await client.bind('ecombus-token')).toMatchObject({ bound: true, ecombusUserId: 'eu-read' })
    expect(calls).toEqual([
      'POST https://example.test/api/v1/ecombus/bind',
      'GET https://example.test/api/v1/ecombus/binding'
    ])
    expect(await client.refreshBinding()).toMatchObject({ bound: true, ecombusUserId: 'eu-read' })
  })

  it('normalizes the confirmed pengbao-data binding payload and its aliases', () => {
    expect(normalizeEcombusBinding({
      bound: true,
      status: 'active',
      valid: true,
      ecombus_user_id: 'eu-9',
      org_id: 'org-9',
      shop_ids: ['s1', 's2', 's3'],
      shops: [{ id: 's1', name: '一店' }, { id: 's2', name: '二店' }],
      bound_at: '2026-12-28T09:00:00Z',
      verified_at: '2026-12-28T10:00:00Z',
      updated_at: '2026-12-28T11:00:00Z'
    })).toEqual({
      bound: true,
      phase: 'bound',
      status: 'active',
      ecombusUserId: 'eu-9',
      orgId: 'org-9',
      shops: [{ id: 's1', name: '一店' }, { id: 's2', name: '二店' }, { id: 's3' }],
      updatedAt: '2026-12-28T11:00:00Z',
      lastSyncedAt: '2026-12-28T10:00:00Z'
    })
    expect(normalizeEcombusBinding({ bound: true, status: 'invalid', valid: false, ecombus_user_id: 'eu-9' }))
      .toMatchObject({ bound: false, phase: 'expired', status: 'invalid' })
    expect(normalizeEcombusBinding({ bound: true, status: 'active', valid: false }))
      .toMatchObject({ bound: false, phase: 'expired' })
    expect(normalizeEcombusBinding({ bound: false, status: 'unbound', valid: false }))
      .toMatchObject({ bound: false, phase: 'unbound', status: 'unbound' })
  })

  it('normalizes the contract aliases and statuses without echoing unknown fields', () => {
    expect(normalizeEcombusBinding(null)).toEqual({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })
    expect(normalizeEcombusBinding({ state: 'expired' })).toEqual({ bound: false, phase: 'expired', status: 'expired', shops: [] })
    expect(normalizeEcombusBinding({ status: 'unauthorized', bound: true })).toEqual({ bound: false, phase: 'expired', status: 'unauthorized', shops: [] })
    expect(normalizeEcombusBinding({
      data: {
        userId: 'u-1',
        username: 'carol',
        organization: { id: 'o-1', name: '组织' },
        shops: { s1: '一店', s2: true },
        access_token: 'must-not-cross-the-bridge'
      }
    })).toEqual({
      bound: true,
      phase: 'bound',
      status: 'active',
      ecombusUserId: 'u-1',
      ecombusUsername: 'carol',
      orgId: 'o-1',
      orgName: '组织',
      shops: [{ id: 's1', name: '一店' }, { id: 's2' }]
    })
    expect(normalizeEcombusBinding({ status: 'active', ecombusUserId: 'u-1', shops: [{ id: 's1' }, { id: 's1' }] }))
      .toMatchObject({ shops: [{ id: 's1' }] })
  })

  it('maps failures to clear messages and redacts anything token-shaped', async () => {
    expect(ecombusBindingErrorMessage(401, '')).toBe('鹏宝账号登录已失效，请重新登录后再试。')
    expect(ecombusBindingErrorMessage(403, JSON.stringify({ detail: 'forbidden' }))).toBe('forbidden')
    expect(ecombusBindingErrorMessage(422, JSON.stringify({ detail: { code: 'invalid_token', message: 'token invalid' } }))).toContain('token invalid')
    expect(ecombusBindingErrorMessage(502, 'Bearer secret-token-value-1234567890')).not.toContain('secret-token-value')
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signaturePart'
    expect(ecombusBindingErrorMessage(502, jwt)).not.toContain(jwt)
    expect(ecombusBindingErrorMessage(502, 'echo ecombus-raw-token-abcdefghijklmnopqrstuvwxyz')).not.toContain('ecombus-raw-token')

    const fetch = vi.fn(async () => jsonResponse({ detail: 'forbidden' }, 403))
    const client = createPengbaoEcombusBindingClient({ baseUrl: 'https://example.test', token: 'token', fetch })
    await expect(client.getBinding()).rejects.toMatchObject({ name: 'EcombusBindingApiError', status: 403, message: 'forbidden' })

    const invalidTokenClient = createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: 'account-token',
      fetch: vi.fn()
    })
    for (const bad of ['', '   ', 'line\nbreak', 'has space']) {
      await expect(invalidTokenClient.bind(bad)).rejects.toBeInstanceOf(EcombusBindingApiError)
    }
    expect(fetch).toHaveBeenCalledTimes(1)

    await expect(createPengbaoEcombusBindingClient({
      baseUrl: 'https://example.test',
      token: '   ',
      fetch: vi.fn()
    }).getBinding()).rejects.toMatchObject({ status: 401 })
  })
})

describe('ecombus binding IPC validation', () => {
  it('validates each action and never echoes the access token', async () => {
    const state = { bound: true, phase: 'bound', status: 'active', shops: [] }
    const client = {
      getBinding: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })),
      bind: vi.fn(async (token: string) => ({ ...state, ecombusUsername: `bound-${token.length}` })),
      refreshBinding: vi.fn(async () => state),
      unbind: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] }))
    }
    const ipc = createEcombusBindingIpc(() => client as never)
    expect(await ipc.handle('binding.get', {})).toMatchObject({ ok: true, result: { phase: 'unbound' } })
    expect(await ipc.handle('binding.refresh', null)).toMatchObject({ ok: true, result: { phase: 'bound' } })
    expect(await ipc.handle('binding.unbind', undefined)).toMatchObject({ ok: true, result: { phase: 'unbound' } })

    expect(await ipc.handle('binding.bind', {})).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.bind', null)).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.bind', { accessToken: '   ' })).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.bind', { accessToken: 'line\nbreak' })).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.bind', { accessToken: `x${'a'.repeat(9000)}` })).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.get', { extra: true })).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.unknown', {})).toMatchObject({ ok: false })
    expect(await ipc.handle('', {})).toMatchObject({ ok: false })

    const bound = await ipc.handle('binding.bind', { accessToken: '  secret-ecombus-token  ' })
    expect(bound).toEqual({ ok: true, result: { ...state, ecombusUsername: 'bound-20' } })
    expect(JSON.stringify(bound)).not.toContain('secret-ecombus-token')
    expect(client.bind).toHaveBeenCalledWith('secret-ecombus-token')

    const failing = createEcombusBindingIpc(() => ({
      ...client,
      bind: vi.fn(async () => { throw new EcombusBindingApiError('访问令牌无效', 422) })
    }) as never)
    expect(await failing.handle('binding.bind', { accessToken: 'secret-ecombus-token' })).toEqual({
      ok: false,
      error: '访问令牌无效',
      status: 422
    })

    const unexpected = createEcombusBindingIpc(() => ({
      ...client,
      getBinding: vi.fn(async () => { throw new Error('boom secret-ecombus-token') })
    }) as never)
    const failed = await unexpected.handle('binding.get', {})
    expect(failed).toEqual({ ok: false, error: 'ecombus 绑定操作失败，请稍后重试。' })
    expect(JSON.stringify(failed)).not.toContain('secret-ecombus-token')

    const unavailable = createEcombusBindingIpc(() => undefined)
    expect(await unavailable.handle('binding.get', {})).toMatchObject({ ok: false })
  })

  it('dispatches web login and cancel through the login controller and preserves error codes', async () => {
    const state = { bound: true, phase: 'bound', status: 'active', shops: [] }
    const client = {
      getBinding: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })),
      bind: vi.fn(async () => state),
      refreshBinding: vi.fn(async () => state),
      unbind: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] }))
    }
    const login = {
      login: vi.fn(async () => state),
      cancel: vi.fn(() => true)
    }
    const ipc = createEcombusBindingIpc(() => client as never, { login: login as never })
    expect(await ipc.handle('binding.login', {})).toEqual({ ok: true, result: state })
    expect(login.login).toHaveBeenCalledOnce()
    expect(await ipc.handle('binding.cancelLogin', null)).toEqual({ ok: true, result: { cancelled: true } })
    expect(login.cancel).toHaveBeenCalledOnce()
    expect(await ipc.handle('binding.login', { extra: true })).toMatchObject({ ok: false })
    expect(await ipc.handle('binding.cancelLogin', { extra: true })).toMatchObject({ ok: false })

    const noClient = createEcombusBindingIpc(() => undefined, { login: login as never })
    expect(await noClient.handle('binding.cancelLogin', {})).toEqual({ ok: true, result: { cancelled: true } })
    expect(await noClient.handle('binding.login', {})).toMatchObject({ ok: false })

    login.login.mockRejectedValueOnce(new EcombusLoginError('LOGIN_TIMEOUT', '等待 ecombus 登录超时，请重试。'))
    expect(await ipc.handle('binding.login', {})).toEqual({
      ok: false,
      error: '等待 ecombus 登录超时，请重试。',
      code: 'LOGIN_TIMEOUT'
    })

    login.login.mockRejectedValueOnce(new EcombusLoginError('LOGIN_CANCELLED', '已取消 ecombus 登录。'))
    const cancelled = await ipc.handle('binding.login', {})
    expect(cancelled).toEqual({ ok: false, error: '已取消 ecombus 登录。', code: 'LOGIN_CANCELLED' })
    expect(JSON.stringify(cancelled)).not.toContain('accessToken')

    const noLogin = createEcombusBindingIpc(() => client as never)
    expect(await noLogin.handle('binding.login', {})).toMatchObject({ ok: false })
  })

  it('parameterizes utoper IPC validation and error messages while forwarding tokens only to the client', async () => {
    const state = { bound: true, phase: 'bound', status: 'active', shops: [] }
    const client = {
      getBinding: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })),
      bind: vi.fn(async (token: string) => ({ ...state, ecombusUsername: `utoper-${token.length}` })),
      refreshBinding: vi.fn(async () => state),
      unbind: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] }))
    }
    const login = { login: vi.fn(async () => state), cancel: vi.fn(() => true) }
    const ipc = createEcombusBindingIpc(() => client as never, { login: login as never, businessLine: 'utoper' })
    expect(await ipc.handle('binding.bind', {})).toMatchObject({ ok: false, error: '请填写新业务数据访问令牌。' })
    expect(await ipc.handle('binding.bind', { accessToken: 'line\nbreak' })).toMatchObject({ ok: false, error: '新业务数据访问令牌格式不正确。' })
    expect(await ipc.handle('binding.unknown', {})).toMatchObject({ ok: false, error: '不支持的新业务数据绑定操作。' })
    expect(await ipc.handle('binding.login', {})).toEqual({ ok: true, result: state })
    expect(login.login).toHaveBeenCalledOnce()

    const bound = await ipc.handle('binding.bind', { accessToken: '  secret-utoper-token  ' })
    expect(bound).toEqual({ ok: true, result: { ...state, ecombusUsername: 'utoper-19' } })
    expect(JSON.stringify(bound)).not.toContain('secret-utoper-token')
    expect(client.bind).toHaveBeenCalledWith('secret-utoper-token')

    const unexpected = createEcombusBindingIpc(() => ({
      ...client,
      getBinding: vi.fn(async () => { throw new Error('boom secret-utoper-token') })
    }) as never, { businessLine: 'utoper' })
    expect(await unexpected.handle('binding.get', {})).toEqual({
      ok: false,
      error: '新业务数据绑定操作失败，请稍后重试。'
    })
    const noLogin = createEcombusBindingIpc(() => client as never, { businessLine: 'utoper' })
    expect(await noLogin.handle('binding.login', {})).toMatchObject({
      ok: false,
      error: '当前环境不支持新业务数据登录窗口。'
    })
  })
})
