import { afterEach, describe, expect, it, vi } from 'vitest'
import { PengbaoAccountController } from '../src/main/enterprise/account-controller'
import { PengbaoClient, type PengbaoSession } from '../src/main/enterprise/client'
import { pengbaoAccountId } from '../src/main/enterprise/config'
import type { SessionStore } from '../src/main/enterprise/session-store'

afterEach(() => { vi.useRealTimers() })

function setup() {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({
    token: 'private-token', id: 'account-a', role: 'user', name: 'Person'
  }))
  const client = new PengbaoClient({ fetch: fetcher })
  const store: SessionStore = {
    load: vi.fn(async () => undefined), save: vi.fn(async () => {}), clear: vi.fn(async () => {})
  }
  const activate = vi.fn(async (_session: PengbaoSession) => {})
  const deactivate = vi.fn(async () => {})
  const updateSession = vi.fn(async () => {})
  const controller = new PengbaoAccountController({ client, store, activate, deactivate, updateSession })
  return { controller, store, fetcher, activate, deactivate, updateSession }
}

const login = { email: 'person@example.test', password: 'private-password' }

describe('Pengbao account lifecycle', () => {
  it('exposes no token or password in renderer state', async () => {
    const { controller, activate } = setup()
    const state = await controller.signIn(login)
    expect(state).toEqual({ phase: 'signed-in', name: 'Person', email: '', persistent: true })
    expect(JSON.stringify(state)).not.toContain('private-')
    expect(activate).toHaveBeenCalledOnce()
  })

  it('publishes the relay credential only while a verified account owns the workspace', async () => {
    const { controller, fetcher, activate, deactivate } = setup()
    expect(controller.relayCredential()).toBeUndefined()
    fetcher.mockResolvedValueOnce(Response.json({ challenge_token: 'secret-challenge', next_step: 'verify' }))
    await controller.signIn(login)
    expect(controller.snapshot().phase).toBe('mfa')
    // An unverified challenge is not an account and never reaches the phone relay.
    expect(controller.relayCredential()).toBeUndefined()
    activate.mockImplementationOnce(async () => {
      // The relay is created while activation starts the workspace, so the credential is already there.
      expect(controller.relayCredential()).toMatchObject({ token: 'private-token' })
    })
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
    const credential = controller.relayCredential()
    expect(credential).toEqual({
      token: 'private-token', expiresAt: undefined, accountId: pengbaoAccountId('account-a')
    })
    // Only the access token and its expiry are handed over; never the refresh token.
    expect(JSON.stringify(credential)).not.toContain('refresh')
    deactivate.mockImplementationOnce(async () => {
      expect(controller.relayCredential()).toBeUndefined()
    })
    await controller.signOut()
    expect(deactivate).toHaveBeenCalledOnce()
    expect(controller.relayCredential()).toBeUndefined()
  })

  it('withholds the relay credential when activation fails', async () => {
    const { controller, activate } = setup()
    activate.mockRejectedValueOnce(new Error('Host unavailable'))
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    expect(controller.relayCredential()).toBeUndefined()
    expect(controller.snapshot()).not.toMatchObject({ phase: 'signed-in' })
  })

  it('supports memory-only sessions after removing stale persisted credentials', async () => {
    const { controller, store } = setup()
    vi.mocked(store.save).mockRejectedValue(new Error('Encryption unavailable'))
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in', persistent: false })
    expect(store.clear).toHaveBeenCalledOnce()
  })

  it('does not activate if stale persisted credentials cannot be removed', async () => {
    const { controller, store, activate } = setup()
    vi.mocked(store.save).mockRejectedValue(new Error('Encryption unavailable'))
    vi.mocked(store.clear).mockRejectedValue(new Error('Disk unavailable'))
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    expect(activate).not.toHaveBeenCalled()
  })

  it('stops the runtime before remote logout, and clears local credentials on network failure', async () => {
    const { controller, deactivate, fetcher, store } = setup()
    await controller.signIn(login)
    fetcher.mockImplementationOnce(async () => {
      expect(deactivate).toHaveBeenCalledOnce()
      throw new Error('Offline')
    })
    expect(await controller.signOut()).toEqual({ remoteConfirmed: false })
    expect(store.clear).toHaveBeenCalledOnce()
    expect(controller.snapshot()).toEqual({ phase: 'signed-out' })
  })

  it('blocks another identity if runtime shutdown fails', async () => {
    const { controller, deactivate, activate } = setup()
    await controller.signIn(login)
    deactivate.mockRejectedValue(new Error('Runtime still running'))
    await controller.signOut()
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
    expect(activate).toHaveBeenCalledOnce()
  })

  it('blocks restore and account switching until failed credential deletion is retried', async () => {
    const { controller, store, activate } = setup()
    await controller.signIn(login)
    vi.mocked(store.clear).mockRejectedValueOnce(new Error('Disk unavailable'))
    await controller.signOut()
    expect(controller.snapshot()).toEqual({ phase: 'error', reason: 'storage' })
    expect(await controller.restore()).toEqual({ phase: 'error', reason: 'storage' })
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
    expect(activate).toHaveBeenCalledOnce()
    await controller.signOut()
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
  })

  it('revalidates persisted credentials before activating a workspace', async () => {
    const { controller, store, activate } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'saved-token' })
    expect(await controller.restore()).toMatchObject({ phase: 'signed-in' })
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ token: 'saved-token' }))
  })

  it('blocks account changes after partial activation when cleanup fails', async () => {
    const { controller, activate, deactivate } = setup()
    activate.mockRejectedValue(new Error('Partially started'))
    deactivate.mockRejectedValue(new Error('Cannot stop'))
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    expect(activate).toHaveBeenCalledOnce()
  })

  it('keeps the signed-in identity and retries shutdown after a transient failure', async () => {
    const { controller, deactivate, fetcher } = setup()
    const signedIn = await controller.signIn(login)
    deactivate.mockRejectedValueOnce(new Error('Still running'))
    expect(await controller.signOut()).toEqual({ remoteConfirmed: false })
    expect(controller.snapshot()).toEqual(signedIn)
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(await controller.signIn(login)).toEqual(signedIn)
    expect(await controller.signOut()).toEqual({ remoteConfirmed: true })
    expect(controller.snapshot()).toEqual({ phase: 'signed-out' })
  })

  it('keeps credential deletion blocked after failed memory-only cleanup', async () => {
    const { controller, store, activate } = setup()
    vi.mocked(store.save).mockRejectedValue(new Error('No key'))
    vi.mocked(store.clear).mockRejectedValueOnce(new Error('Disk unavailable'))
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
    expect(activate).not.toHaveBeenCalled()
    await controller.signOut()
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in', persistent: false })
  })

  it('does not rewrite saved credentials when restoring and blocks failed revocation', async () => {
    const { controller, store, activate } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'saved-token' })
    vi.mocked(store.save).mockRejectedValue(new Error('No key'))
    expect(await controller.restore()).toMatchObject({ phase: 'signed-in', persistent: true })
    expect(store.save).not.toHaveBeenCalled()
    expect(activate).toHaveBeenCalledOnce()
  })

  it('blocks switching after restore cannot delete a rejected credential', async () => {
    const { controller, store, fetcher } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'saved-token' })
    fetcher.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    vi.mocked(store.clear).mockRejectedValueOnce(new Error('Disk unavailable'))
    expect(await controller.restore()).toEqual({ phase: 'error', reason: 'storage' })
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
  })

  it('does not retain the bearer token after an activation failure with failed shutdown', async () => {
    const { controller, activate, deactivate, fetcher } = setup()
    activate.mockRejectedValueOnce(new Error('Partial activation'))
    deactivate.mockRejectedValueOnce(new Error('Cannot stop'))
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    await controller.signOut()
    const request = fetcher.mock.calls.at(-1)?.[1]
    expect(new Headers(request?.headers).get('authorization')).toBeNull()
  })


  it('blocks a new identity if cleanup after partial activation cannot erase its token', async () => {
    const { controller, store, activate } = setup()
    activate.mockRejectedValueOnce(new Error('Partially started'))
    vi.mocked(store.clear).mockRejectedValueOnce(new Error('Disk unavailable'))
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'storage' })
    expect(activate).toHaveBeenCalledOnce()
    await controller.signOut()
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
  })

  it('keeps an active restored workspace locked if activation partially fails', async () => {
    const { controller, store, activate, deactivate } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'saved-token' })
    activate.mockRejectedValueOnce(new Error('Partial activation'))
    deactivate.mockRejectedValueOnce(new Error('Cannot stop'))
    expect(await controller.restore()).toMatchObject({ phase: 'error' })
    expect(await controller.signIn(login)).toMatchObject({ phase: 'error' })
    expect(activate).toHaveBeenCalledOnce()
  })


  it('reports rejected passwords as credential errors', async () => {
    const { controller, fetcher } = setup()
    fetcher.mockResolvedValueOnce(new Response('{}', { status: 400 }))
    expect(await controller.signIn(login)).toEqual({ phase: 'error', reason: 'credentials' })
  })

  it('keeps a retryable MFA challenge available without exposing its token', async () => {
    const { controller, fetcher, activate } = setup()
    fetcher.mockResolvedValueOnce(Response.json({ challenge_token: 'secret-challenge', next_step: 'verify' }))
    expect(await controller.signIn(login)).toEqual({ phase: 'mfa', enrollmentRequired: false })
    fetcher.mockResolvedValueOnce(new Response('{}', { status: 400 }))
    const rejected = await controller.verifyMfa({ code: 'wrong-code', recovery: false })
    expect(rejected).toEqual({ phase: 'mfa', enrollmentRequired: false, error: 'credentials' })
    expect(JSON.stringify(rejected)).not.toContain('secret-challenge')
    fetcher.mockResolvedValueOnce(new Response('{}', { status: 429 }))
    expect(await controller.verifyMfa({ code: '123456', recovery: false })).toEqual({ phase: 'mfa', enrollmentRequired: false, error: 'rate-limit' })
    expect(await controller.verifyMfa({ code: '654321', recovery: false })).toMatchObject({ phase: 'signed-in' })
    expect(activate).toHaveBeenCalledOnce()
    const attempts = fetcher.mock.calls.filter(([url]) => String(url).endsWith('/auths/mfa/verify'))
    expect(attempts).toHaveLength(3)
    expect(attempts.every(([, init]) => JSON.parse(String(init?.body)).challenge_token === 'secret-challenge')).toBe(true)
  })

  it('does not start a workspace for pending accounts or MFA challenges', async () => {
    const { controller, fetcher, activate } = setup()
    fetcher.mockResolvedValueOnce(Response.json({ next_step: 'pending' }))
    expect(await controller.signIn(login)).toEqual({ phase: 'pending' })
    fetcher.mockResolvedValueOnce(Response.json({ challenge_token: 'secret-challenge', next_step: 'enroll' }))
    expect(await controller.signIn(login)).toEqual({ phase: 'mfa', enrollmentRequired: true })
    expect(await controller.verifyMfa({ code: '123456', recovery: false })).toMatchObject({ phase: 'error', reason: 'expired' })
    expect(activate).not.toHaveBeenCalled()
  })

  it('refreshes the short-lived bearer token before expiry without signing out', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T00:00:00Z'))
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher, deactivate, updateSession } = setup()
    let refreshCount = 0
    fetcher.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/v1/auths/signin') {
        return Response.json({ token: 'short-access', id: 'account-a', role: 'user', name: 'Person', expires_at: now + 900 })
      }
      if (path === '/api/v1/auths/sessions') {
        expect(new Headers(init?.headers).get('authorization')).toBe('Bearer short-access')
        expect(JSON.parse(String(init?.body))).toEqual({ name: 'Pengbao AI Desktop' })
        return Response.json({ token: 'access-1', token_type: 'Bearer', expires_at: now + 900,
          refresh_token: 'refresh-1', refresh_expires_at: now + 86_400 })
      }
      if (path === '/api/v1/auths/sessions/refresh') {
        refreshCount += 1
        expect(new Headers(init?.headers).get('authorization')).toBeNull()
        expect(JSON.parse(String(init?.body))).toMatchObject({ refresh_token: refreshCount === 1 ? 'refresh-1' : 'refresh-2' })
        return Response.json({ token: `access-${refreshCount + 1}`, token_type: 'Bearer',
          expires_at: now + 900 + refreshCount * 900, refresh_token: `refresh-${refreshCount + 1}`, refresh_expires_at: now + 86_400 })
      }
      if (path === '/api/v1/auths/signout') return Response.json({})
      throw new Error(`unexpected ${path}`)
    })
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
    expect(store.save).toHaveBeenCalledWith('https://pengbao.ecombus.net', expect.objectContaining({
      token: 'access-1', expiresAt: now + 900, refreshToken: 'refresh-1', refreshExpiresAt: now + 86_400
    }))
    await vi.advanceTimersByTimeAsync(840_000)
    expect(refreshCount).toBe(1)
    expect(updateSession).toHaveBeenCalledWith(expect.objectContaining({ token: 'access-2', refreshToken: 'refresh-2' }))
    expect(store.save).toHaveBeenLastCalledWith('https://pengbao.ecombus.net', expect.objectContaining({ token: 'access-2', refreshToken: 'refresh-2' }))
    expect(controller.snapshot()).toMatchObject({ phase: 'signed-in' })
    // The phone relay re-authenticates with the rotated access token, not the replaced one.
    expect(controller.relayCredential()).toEqual({
      token: 'access-2', expiresAt: now + 900 + 900, accountId: pengbaoAccountId('account-a')
    })
    expect(deactivate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(900_000)
    expect(refreshCount).toBe(2)
    expect(controller.snapshot()).toMatchObject({ phase: 'signed-in' })
  })

  it('restores an expired access token by refreshing the persisted credential', async () => {
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher, activate } = setup()
    vi.mocked(store.load).mockResolvedValue({
      token: 'expired-access', expiresAt: now - 10, refreshToken: 'refresh-1', refreshExpiresAt: now + 86_400
    })
    const calls: { path: string; auth: string | null }[] = []
    fetcher.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname
      calls.push({ path, auth: new Headers(init?.headers).get('authorization') })
      if (path === '/api/v1/auths/sessions/refresh') {
        return Response.json({ token: 'fresh-access', token_type: 'Bearer', expires_at: now + 900,
          refresh_token: 'refresh-2', refresh_expires_at: now + 86_400 })
      }
      if (path === '/api/v1/auths/') return Response.json({ id: 'account-a', email: 'person@example.test', role: 'user', name: 'Person' })
      throw new Error(`unexpected ${path}`)
    })
    expect(await controller.restore()).toMatchObject({ phase: 'signed-in' })
    expect(calls[0]).toEqual({ path: '/api/v1/auths/sessions/refresh', auth: null })
    expect(calls[1]).toEqual({ path: '/api/v1/auths/', auth: 'Bearer fresh-access' })
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ token: 'fresh-access', refreshToken: 'refresh-2' }))
    expect(store.save).toHaveBeenCalledWith('https://pengbao.ecombus.net', expect.objectContaining({ token: 'fresh-access', refreshToken: 'refresh-2' }))
  })

  it('upgrades a still-valid legacy short session to a renewable session on restore', async () => {
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher, activate } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'legacy-access', expiresAt: now + 300 })
    const calls: { path: string; method: string; auth: string | null }[] = []
    fetcher.mockImplementation(async (url, init) => {
      const path = new URL(String(url)).pathname
      calls.push({ path, method: init?.method ?? 'GET', auth: new Headers(init?.headers).get('authorization') })
      if (path === '/api/v1/auths/') return Response.json({ id: 'account-a', email: 'person@example.test', role: 'user', name: 'Person', expires_at: now + 300 })
      if (path === '/api/v1/auths/sessions') {
        expect(JSON.parse(String(init?.body))).toEqual({ name: 'Pengbao AI Desktop' })
        return Response.json({ token: 'renewed-access', token_type: 'Bearer', expires_at: now + 900,
          refresh_token: 'refresh-1', refresh_expires_at: now + 86_400 })
      }
      throw new Error(`unexpected ${path}`)
    })
    expect(await controller.restore()).toMatchObject({ phase: 'signed-in' })
    expect(calls).toEqual([
      { path: '/api/v1/auths/', method: 'GET', auth: 'Bearer legacy-access' },
      { path: '/api/v1/auths/sessions', method: 'POST', auth: 'Bearer legacy-access' }
    ])
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({
      token: 'renewed-access', refreshToken: 'refresh-1', refreshExpiresAt: now + 86_400
    }))
    expect(store.save).toHaveBeenCalledWith('https://pengbao.ecombus.net', expect.objectContaining({
      token: 'renewed-access', expiresAt: now + 900, refreshToken: 'refresh-1', refreshExpiresAt: now + 86_400
    }))
  })

  it('keeps the validated legacy short token when the renewable upgrade is unavailable', async () => {
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher, activate } = setup()
    vi.mocked(store.load).mockResolvedValue({ token: 'legacy-access', expiresAt: now + 300 })
    fetcher.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/v1/auths/') return Response.json({ id: 'account-a', role: 'user', name: 'Person', expires_at: now + 300 })
      if (path === '/api/v1/auths/sessions') return Response.json({ detail: 'not found' }, { status: 404 })
      throw new Error(`unexpected ${path}`)
    })
    expect(await controller.restore()).toMatchObject({ phase: 'signed-in' })
    expect(activate).toHaveBeenCalledWith(expect.objectContaining({ token: 'legacy-access' }))
    expect(activate.mock.calls[0]?.[0]?.refreshToken).toBeUndefined()
    expect(store.save).not.toHaveBeenCalled()
  })

  it('signs out when the server rejects a refresh token', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T00:00:00Z'))
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher, deactivate } = setup()
    fetcher.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/v1/auths/signin') {
        return Response.json({ token: 'short-access', id: 'account-a', role: 'user', name: 'Person', expires_at: now + 900 })
      }
      if (path === '/api/v1/auths/sessions') {
        return Response.json({ token: 'access-1', token_type: 'Bearer', expires_at: now + 900,
          refresh_token: 'refresh-1', refresh_expires_at: now + 86_400 })
      }
      if (path === '/api/v1/auths/sessions/refresh') return Response.json({ detail: 'revoked' }, { status: 401 })
      if (path === '/api/v1/auths/signout') return Response.json({})
      throw new Error(`unexpected ${path}`)
    })
    await controller.signIn(login)
    await vi.advanceTimersByTimeAsync(840_000)
    expect(deactivate).toHaveBeenCalledOnce()
    expect(store.clear).toHaveBeenCalledWith('https://pengbao.ecombus.net')
    expect(controller.snapshot()).toEqual({ phase: 'signed-out' })
  })

  it('keeps a short session when the server cannot issue a renewable one', async () => {
    const now = Math.floor(Date.now() / 1000)
    const { controller, store, fetcher } = setup()
    fetcher.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/v1/auths/signin') {
        return Response.json({ token: 'short-access', id: 'account-a', role: 'user', name: 'Person', expires_at: now + 900 })
      }
      if (path === '/api/v1/auths/sessions') return Response.json({ detail: 'not found' }, { status: 404 })
      throw new Error(`unexpected ${path}`)
    })
    expect(await controller.signIn(login)).toMatchObject({ phase: 'signed-in' })
    expect(store.save).toHaveBeenCalledWith('https://pengbao.ecombus.net', {
      token: 'short-access', expiresAt: now + 900
    })
  })

  it('keeps the session active and retries after a transient refresh failure', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-20T00:00:00Z'))
    const now = Math.floor(Date.now() / 1000)
    const { controller, fetcher, deactivate } = setup()
    let attempts = 0
    fetcher.mockImplementation(async (url) => {
      const path = new URL(String(url)).pathname
      if (path === '/api/v1/auths/signin') {
        return Response.json({ token: 'short-access', id: 'account-a', role: 'user', name: 'Person', expires_at: now + 900 })
      }
      if (path === '/api/v1/auths/sessions') {
        return Response.json({ token: 'access-1', token_type: 'Bearer', expires_at: now + 900,
          refresh_token: 'refresh-1', refresh_expires_at: now + 86_400 })
      }
      if (path === '/api/v1/auths/sessions/refresh') {
        attempts += 1
        if (attempts === 1) throw new TypeError('offline')
        return Response.json({ token: 'access-2', token_type: 'Bearer', expires_at: now + 1800,
          refresh_token: 'refresh-2', refresh_expires_at: now + 86_400 })
      }
      throw new Error(`unexpected ${path}`)
    })
    await controller.signIn(login)
    await vi.advanceTimersByTimeAsync(840_000)
    expect(attempts).toBe(1)
    expect(deactivate).not.toHaveBeenCalled()
    expect(controller.snapshot()).toMatchObject({ phase: 'signed-in' })
    await vi.advanceTimersByTimeAsync(15_000)
    expect(attempts).toBe(2)
    expect(controller.snapshot()).toMatchObject({ phase: 'signed-in' })
    expect(deactivate).not.toHaveBeenCalled()
  })
})
