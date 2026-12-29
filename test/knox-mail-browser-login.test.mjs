import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  launchPersistentContext: vi.fn()
}))

vi.mock('playwright-core', () => ({
  chromium: { launchPersistentContext: mocks.launchPersistentContext }
}))

import { ensureSsoSession, loginToKnox, openBrowserKnoxClient } from '../packages/pengbao-desktop-knox-mail/lib/browser.js'

const roots = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

beforeEach(() => {
  mocks.launchPersistentContext.mockReset()
})

function jsonResponse(status, body) {
  return {
    status: () => status,
    headers: () => ({ 'content-type': 'application/json' }),
    body: async () => Buffer.from(JSON.stringify(body))
  }
}

function authFailure() {
  return jsonResponse(403, { errorCode: 'CO403', errorMessage: 'usertoken is null' })
}

function loggedInUser() {
  return jsonResponse(200, {
    resourceVOModel: { email: 'me@samsung.net', userID: 'me', locale: 'zh_CN' }
  })
}

function createContext(fetchHandler, cookieProvider = () => []) {
  let closeListener
  const page = { goto: vi.fn(async () => undefined) }
  const fetch = vi.fn(async (...args) => fetchHandler(...args))
  return {
    page,
    fetch,
    cookies: vi.fn(async () => cookieProvider()),
    pages: () => [page],
    newPage: vi.fn(async () => page),
    on: vi.fn((event, listener) => {
      if (event === 'close') closeListener = listener
    }),
    request: { fetch },
    close: vi.fn(async () => undefined),
    emitClose: () => closeListener?.()
  }
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'knox-login-loop-'))
  roots.push(root)
  const profileDir = join(root, 'profile')
  return { root, profileDir, resolvedProfileDir: resolve(profileDir) }
}

describe('loginToKnox polling loop', () => {
  it('returns the signed-in profile path after a successful poll', async () => {
    const { profileDir, resolvedProfileDir } = await fixture()
    const context = createContext(() => loggedInUser())
    mocks.launchPersistentContext.mockResolvedValueOnce(context)

    const result = await loginToKnox({ profileDir, timeoutMs: 2000, pollMs: 10, progressMs: 100000 })

    expect(mocks.launchPersistentContext).toHaveBeenCalledWith(
      resolvedProfileDir,
      expect.objectContaining({ headless: false })
    )
    expect(context.page.goto).toHaveBeenCalledWith(
      'https://www.samsung.net/',
      expect.objectContaining({ waitUntil: 'domcontentloaded' })
    )
    expect(result).toMatchObject({
      loggedIn: true,
      email: 'me@samsung.net',
      userId: 'me',
      locale: 'zh_CN',
      profilePath: resolvedProfileDir
    })
    expect(result.profilePath).toBe(resolvedProfileDir)
    expect(context.close).toHaveBeenCalledOnce()
    await expect(access(`${resolvedProfileDir}.lock`)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('uses a configurable login entry URL from options or environment', async () => {
    const first = await fixture()
    const firstContext = createContext(() => loggedInUser())
    mocks.launchPersistentContext.mockResolvedValueOnce(firstContext)
    await loginToKnox({ profileDir: first.profileDir, loginUrl: 'https://sso.example.test/login', timeoutMs: 2000, pollMs: 10, progressMs: 100000 })
    expect(firstContext.page.goto).toHaveBeenCalledWith(
      'https://sso.example.test/login',
      expect.objectContaining({ waitUntil: 'domcontentloaded' })
    )

    const second = await fixture()
    const secondContext = createContext(() => loggedInUser())
    mocks.launchPersistentContext.mockResolvedValueOnce(secondContext)
    await loginToKnox({
      profileDir: second.profileDir,
      env: { KNOX_MAIL_LOGIN_URL: 'https://env.example.test/sso' },
      timeoutMs: 2000,
      pollMs: 10,
      progressMs: 100000
    })
    expect(secondContext.page.goto).toHaveBeenCalledWith(
      'https://env.example.test/sso',
      expect.objectContaining({ waitUntil: 'domcontentloaded' })
    )
  })

  it('rejects an invalid login entry URL before launching the browser', async () => {
    const { profileDir } = await fixture()
    await expect(loginToKnox({ profileDir, loginUrl: 'not-a-url' })).rejects.toMatchObject({
      code: 'INVALID_LOGIN_URL'
    })
    expect(mocks.launchPersistentContext).not.toHaveBeenCalled()
  })

  it('reports waiting progress with profilePath without throwing and then signs in', async () => {
    const { profileDir, resolvedProfileDir } = await fixture()
    let calls = 0
    const context = createContext(() => {
      calls += 1
      return calls <= 2 ? authFailure() : loggedInUser()
    })
    const onProgress = vi.fn()
    mocks.launchPersistentContext.mockResolvedValueOnce(context)

    const result = await loginToKnox({
      profileDir,
      timeoutMs: 5000,
      pollMs: 10,
      progressMs: 0,
      onProgress
    })

    expect(calls).toBe(3)
    expect(result).toMatchObject({ loggedIn: true, profilePath: resolvedProfileDir })
    expect(onProgress).toHaveBeenCalled()
    for (const [progress] of onProgress.mock.calls) {
      expect(progress).toMatchObject({
        phase: 'waiting',
        profilePath: resolvedProfileDir,
        remainingMs: expect.any(Number)
      })
      expect(progress.profilePath).toBe(resolvedProfileDir)
    }
    expect(context.close).toHaveBeenCalledOnce()
  })

  it('stops when the login window closes before authentication', async () => {
    const { profileDir, resolvedProfileDir } = await fixture()
    const context = createContext(() => authFailure())
    mocks.launchPersistentContext.mockResolvedValueOnce(context)
    setTimeout(() => context.emitClose(), 15)

    await expect(loginToKnox({
      profileDir,
      timeoutMs: 5000,
      pollMs: 40,
      progressMs: 100000
    })).rejects.toMatchObject({
      code: 'KNOX_AUTH_REQUIRED',
      needsLogin: true,
      message: expect.stringContaining('登录窗口已关闭')
    })

    expect(context.close).toHaveBeenCalledOnce()
    await expect(access(`${resolvedProfileDir}.lock`)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('times out with a clear LOGIN_TIMEOUT error and releases the browser and lock', async () => {
    const { profileDir, resolvedProfileDir } = await fixture()
    const context = createContext(() => authFailure())
    mocks.launchPersistentContext.mockResolvedValueOnce(context)

    await expect(loginToKnox({
      profileDir,
      timeoutMs: 30,
      pollMs: 10,
      progressMs: 100000
    })).rejects.toMatchObject({
      code: 'LOGIN_TIMEOUT',
      message: expect.stringContaining('等待 Knox Mail 登录超时')
    })

    expect(context.close).toHaveBeenCalledOnce()
    await expect(access(`${resolvedProfileDir}.lock`)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})

describe('ensureSsoSession handshake', () => {
  const usableCookie = [{ name: 'EP6_UTOKEN', value: 'opaque-token', domain: '.samsung.net', expires: -1 }]

  it('skips navigation when a usable EP6_UTOKEN cookie already exists', async () => {
    const context = createContext(() => loggedInUser(), () => usableCookie)
    const result = await ensureSsoSession(context)
    expect(result).toMatchObject({ loginUrl: 'https://www.samsung.net/', navigated: false, ready: true })
    expect(context.page.goto).not.toHaveBeenCalled()
  })

  it('visits the Samsung SSO entry once and waits for EP6_UTOKEN to appear', async () => {
    let minted = false
    const context = createContext(() => loggedInUser(), () => (minted ? usableCookie : []))
    context.page.goto.mockImplementation(async () => {
      minted = true
    })
    const result = await ensureSsoSession(context, { handshakeTimeoutMs: 500, handshakePollMs: 5 })
    expect(context.page.goto).toHaveBeenCalledWith(
      'https://www.samsung.net/',
      expect.objectContaining({ waitUntil: 'domcontentloaded' })
    )
    expect(result).toMatchObject({ loginUrl: 'https://www.samsung.net/', navigated: true, ready: true })
  })

  it('ignores expired cookies and returns ready=false on handshake timeout', async () => {
    const expired = [{ name: 'EP6_UTOKEN', value: 'expired', domain: '.samsung.net', expires: 1 }]
    const context = createContext(() => loggedInUser(), () => expired)
    const result = await ensureSsoSession(context, { handshakeTimeoutMs: 30, handshakePollMs: 5 })
    expect(context.page.goto).toHaveBeenCalledOnce()
    expect(result).toMatchObject({ loginUrl: 'https://www.samsung.net/', navigated: true, ready: false })
  })

  it('runs the handshake once during openBrowserKnoxClient before the first API call', async () => {
    const { profileDir, resolvedProfileDir } = await fixture()
    let minted = false
    const context = createContext(
      async url => {
        expect(url).toContain('/menu/userInfoJson')
        return loggedInUser()
      },
      () => (minted ? usableCookie : [])
    )
    context.page.goto.mockImplementation(async () => {
      minted = true
    })
    mocks.launchPersistentContext.mockResolvedValueOnce(context)

    const opened = await openBrowserKnoxClient({ profileDir, headless: true })
    try {
      expect(opened.profileDir).toBe(resolvedProfileDir)
      const user = await opened.api.userInfo()
      expect(user.resourceVOModel.email).toBe('me@samsung.net')
      await opened.api.userInfo()
    } finally {
      await opened.close()
    }

    expect(context.page.goto).toHaveBeenCalledOnce()
    expect(context.page.goto.mock.invocationCallOrder[0]).toBeLessThan(context.fetch.mock.invocationCallOrder[0])
    await expect(access(`${resolvedProfileDir}.lock`)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
