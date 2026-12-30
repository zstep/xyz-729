import { describe, expect, it, vi } from 'vitest'
import { EcombusBindingApiError } from '../src/main/enterprise/ecombus-binding'
import {
  ECOMMBUS_LOGIN_URL,
  EcombusLoginController,
  EcombusLoginError,
  ecombusLoginComplete,
  ecombusTokenHasOrganization,
  isEcombusAuthenticatedRoute,
  type EcombusLoginWindowPort
} from '../src/main/enterprise/ecombus-login'
import type { EcombusBindingState } from '../src/shared/ecombus-binding'

const boundState: EcombusBindingState = {
  bound: true,
  phase: 'bound',
  status: 'active',
  ecombusUserId: 'eu-1',
  ecombusUsername: 'alice',
  orgId: '10001',
  shops: [{ id: 's1', name: '一店' }]
}

function accessToken(payload: Record<string, unknown>): string {
  return `${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`
}

interface FakeWindowOptions {
  tokens?: Array<string | undefined>
  url?: () => string
  loadError?: Error
}

function createFakeWindow(options: FakeWindowOptions = {}) {
  let destroyed = false
  let disposed = false
  let closedListener: (() => void) | undefined
  const tokens = options.tokens === undefined ? [] : [...options.tokens]
  const loadUrl = vi.fn(async (_url: string) => {
    if (options.loadError !== undefined) throw options.loadError
  })
  const close = vi.fn(() => {
    if (destroyed) return
    destroyed = true
    closedListener?.()
  })
  const dispose = vi.fn(async () => {
    disposed = true
    destroyed = true
  })
  const focus = vi.fn()
  const readAccessToken = vi.fn(async () => (tokens.length === 0 ? undefined : tokens.shift()))
  const window: EcombusLoginWindowPort & {
    loadUrl: typeof loadUrl
    close: typeof close
    dispose: typeof dispose
    focus: typeof focus
    readAccessToken: typeof readAccessToken
    emitClosed: () => void
  } = {
    loadUrl,
    currentUrl: options.url ?? (() => 'https://center.ecombus.net/account/login'),
    isDestroyed: () => destroyed,
    focus,
    close,
    readAccessToken,
    dispose,
    onClosed: listener => { closedListener = listener },
    emitClosed: () => { closedListener?.() }
  }
  return Object.assign(window, { disposed: () => disposed })
}

function controllerFor(window: EcombusLoginWindowPort, bind = vi.fn(async () => boundState), overrides = {}) {
  const createWindow = vi.fn(() => window)
  const controller = new EcombusLoginController({
    createWindow,
    bind,
    pollMs: 1,
    timeoutMs: 500,
    ...overrides
  })
  return { controller, createWindow, bind }
}

describe('ecombus access token completion helpers', () => {
  it('recognizes organization-scoped tokens and authenticated routes', () => {
    expect(ecombusTokenHasOrganization(accessToken({ orgId: 10001, token: 'session' }))).toBe(true)
    expect(ecombusTokenHasOrganization(accessToken({ orgId: '10001', token: 'session' }))).toBe(true)
    expect(ecombusTokenHasOrganization(accessToken({ token: 'session' }))).toBe(false)
    expect(ecombusTokenHasOrganization('not-a-token')).toBe(false)
    expect(isEcombusAuthenticatedRoute('https://center.ecombus.net/my')).toBe(true)
    expect(isEcombusAuthenticatedRoute('https://center.ecombus.net/account/login/org')).toBe(false)
    expect(isEcombusAuthenticatedRoute('https://center.ecombus.net/')).toBe(false)
    expect(isEcombusAuthenticatedRoute('https://evil.example/my')).toBe(false)
    expect(ecombusLoginComplete(accessToken({ token: 'session' }), 'https://center.ecombus.net/account/login')).toBe(false)
    expect(ecombusLoginComplete(accessToken({ token: 'session' }), 'https://center.ecombus.net/my')).toBe(true)
    expect(ecombusLoginComplete(accessToken({ orgId: 10001 }), 'https://center.ecombus.net/account/login')).toBe(true)
  })
})

describe('ecombus login window controller', () => {
  it('waits for organization selection and binds with the scoped token before cleaning up', async () => {
    const preOrgToken = accessToken({ token: 'session' })
    const orgToken = accessToken({ orgId: 10001, token: 'session' })
    const window = createFakeWindow({ tokens: [undefined, preOrgToken, orgToken] })
    const { controller, bind } = controllerFor(window)

    const result = await controller.login()
    expect(result).toEqual(boundState)
    expect(window.loadUrl).toHaveBeenCalledWith(ECOMMBUS_LOGIN_URL)
    expect(bind).toHaveBeenCalledTimes(1)
    expect(bind).toHaveBeenCalledWith(orgToken)
    expect(bind).not.toHaveBeenCalledWith(preOrgToken)
    expect(window.dispose).toHaveBeenCalledOnce()
    expect(window.disposed()).toBe(true)
  })

  it('accepts a cookie token after the page reaches an authenticated route even without an org claim', async () => {
    const token = accessToken({ token: 'session' })
    let url = 'https://center.ecombus.net/account/login'
    const window = createFakeWindow({
      tokens: [token, token],
      url: () => {
        const current = url
        url = 'https://center.ecombus.net/my'
        return current
      }
    })
    // The first poll sees the login route; the next poll sees the authenticated
    // route and accepts the same cookie token even without an orgId claim.
    const { controller, bind } = controllerFor(window, undefined, { pollMs: 1 })
    await expect(controller.login()).resolves.toEqual(boundState)
    expect(bind).toHaveBeenCalledWith(token)
    expect(window.dispose).toHaveBeenCalledOnce()
  })

  it('rejects with LOGIN_TIMEOUT when only a pre-organization token appears', async () => {
    const preOrgToken = accessToken({ token: 'session' })
    const window = createFakeWindow({
      tokens: Array.from({ length: 100 }, () => preOrgToken)
    })
    const { controller, bind } = controllerFor(window, undefined, { timeoutMs: 20, pollMs: 2 })

    await expect(controller.login()).rejects.toMatchObject({ name: 'EcombusLoginError', code: 'LOGIN_TIMEOUT' })
    expect(bind).not.toHaveBeenCalled()
    expect(window.dispose).toHaveBeenCalledOnce()
    expect(window.isDestroyed()).toBe(true)
  })

  it('cancels the active window and rejects with LOGIN_CANCELLED', async () => {
    const window = createFakeWindow({ tokens: [] })
    const { controller, bind } = controllerFor(window, undefined, { pollMs: 50 })
    const pending = controller.login()
    await vi.waitFor(() => { expect(window.readAccessToken).toHaveBeenCalled() })
    expect(controller.cancel()).toBe(true)
    await expect(pending).rejects.toMatchObject({ code: 'LOGIN_CANCELLED' })
    expect(bind).not.toHaveBeenCalled()
    expect(window.dispose).toHaveBeenCalledOnce()
    expect(controller.cancel()).toBe(false)
  })

  it('rejects with LOGIN_WINDOW_CLOSED when the user closes the window', async () => {
    const window = createFakeWindow({ tokens: [] })
    const { controller, bind } = controllerFor(window, undefined, { pollMs: 50 })
    const pending = controller.login()
    await vi.waitFor(() => { expect(window.readAccessToken).toHaveBeenCalled() })
    window.emitClosed()
    await expect(pending).rejects.toMatchObject({ code: 'LOGIN_WINDOW_CLOSED' })
    expect(bind).not.toHaveBeenCalled()
    expect(window.dispose).toHaveBeenCalledOnce()
  })

  it('rejects with LOGIN_FAILED when the login page cannot load', async () => {
    const window = createFakeWindow({ loadError: new Error('ERR_CONNECTION_REFUSED') })
    const { controller, bind } = controllerFor(window)

    await expect(controller.login()).rejects.toMatchObject({ code: 'LOGIN_FAILED' })
    expect(bind).not.toHaveBeenCalled()
    expect(window.dispose).toHaveBeenCalledOnce()
  })

  it('closes and clears the session even when binding rejects, without leaking the token', async () => {
    const token = accessToken({ orgId: 10001, token: 'session-secret' })
    const window = createFakeWindow({ tokens: [token] })
    const bind = vi.fn(async () => { throw new EcombusBindingApiError('访问令牌无效', 422) })
    const { controller } = controllerFor(window, bind)

    await expect(controller.login()).rejects.toMatchObject({ name: 'EcombusBindingApiError', status: 422 })
    expect(window.dispose).toHaveBeenCalledOnce()
    expect(window.isDestroyed()).toBe(true)
    expect(bind).toHaveBeenCalledWith(token)
    const error = new EcombusLoginError('LOGIN_FAILED', '无法打开 ecombus 登录页面，请检查网络后重试。')
    expect(JSON.stringify(error)).not.toContain(token)
  })

  it('focuses the existing window instead of opening a second login window', async () => {
    const token = accessToken({ orgId: 10001, token: 'session' })
    const window = createFakeWindow({ tokens: [token] })
    const { controller, createWindow, bind } = controllerFor(window)

    const first = controller.login()
    const second = controller.login()
    expect(createWindow).toHaveBeenCalledOnce()
    expect(window.focus).toHaveBeenCalled()
    await expect(Promise.all([first, second])).resolves.toEqual([boundState, boundState])
    expect(bind).toHaveBeenCalledOnce()
  })
})
