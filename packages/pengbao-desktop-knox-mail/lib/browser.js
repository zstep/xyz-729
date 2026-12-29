import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import {
  KNOX_LOGIN_URL,
  KNOX_SSO_COOKIE,
  KNOX_SSO_HANDSHAKE_POLL_MS,
  KNOX_SSO_HANDSHAKE_TIMEOUT_MS
} from './constants.js'
import { KnoxAuthError, KnoxMailError, safeDetail } from './errors.js'
import { acquireProfileLock } from './lock.js'
import { createKnoxApi, normalizeUserInfoPayload } from './knox-api.js'
import { resolveProfileDir } from './profile.js'

const LOGIN_POLL_MS = 1500

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/** Resolve the interactive SSO entry URL: option > env override > default www.samsung.net. */
export function resolveLoginUrl(options = {}) {
  const raw = options.loginUrl ?? options.env?.KNOX_MAIL_LOGIN_URL ?? process.env.KNOX_MAIL_LOGIN_URL ?? KNOX_LOGIN_URL
  if (typeof raw !== 'string' || raw.trim() === '') return KNOX_LOGIN_URL
  let parsed
  try {
    parsed = new URL(raw.trim())
  } catch {
    throw new KnoxMailError('INVALID_LOGIN_URL', `登录入口 URL 无效：${raw}`, { hint: `请提供 https:// 开头的登录入口地址，例如 ${KNOX_LOGIN_URL}` })
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new KnoxMailError('INVALID_LOGIN_URL', `不支持的登录入口 URL：${raw}`, { hint: `登录入口必须是 http/https 地址，例如 ${KNOX_LOGIN_URL}` })
  }
  return parsed.toString()
}

async function loadChromium() {
  try {
    const playwright = await import('playwright-core')
    const chromium = playwright.chromium ?? playwright.default?.chromium
    if (!chromium) throw new Error('playwright-core 未导出 chromium')
    return chromium
  } catch (error) {
    throw new KnoxMailError(
      'BROWSER_UNAVAILABLE',
      '无法加载 playwright-core。请确认依赖已安装（npm ci）后重试。',
      { cause: error }
    )
  }
}

function launchCandidates(options) {
  const executablePath = options.executablePath ?? process.env.KNOX_MAIL_BROWSER_EXECUTABLE
  const channel = options.channel ?? process.env.KNOX_MAIL_BROWSER_CHANNEL
  if (typeof executablePath === 'string' && executablePath.trim() !== '') return [{ executablePath: executablePath.trim() }]
  if (typeof channel === 'string' && channel.trim() !== '') return [{ channel: channel.trim() }]
  if (process.platform === 'win32' || process.platform === 'darwin') {
    return [{ channel: 'msedge' }, { channel: 'chrome' }, {}]
  }
  return [{ channel: 'msedge' }, { channel: 'chrome' }, {}]
}

async function hasUsableSsoCookie(context) {
  if (!context || typeof context.cookies !== 'function') return false
  let cookies
  try {
    cookies = await context.cookies()
  } catch {
    return false
  }
  if (!Array.isArray(cookies)) return false
  return cookies.some(cookie => {
    if (!cookie || cookie.name !== KNOX_SSO_COOKIE || typeof cookie.value !== 'string' || cookie.value === '') return false
    if (typeof cookie.expires === 'number' && cookie.expires > 0 && cookie.expires * 1000 <= Date.now()) return false
    return true
  })
}

/**
 * The mail REST API reads `usertoken` from the HttpOnly `EP6_UTOKEN` cookie,
 * which is minted only after the browser visits https://www.samsung.net/ (its
 * login page JS calls the Knox SSO endpoint). Opening the profile context alone
 * never performs that request, so status/read/write clients run this handshake
 * once per context before their first API call.
 */
export async function ensureSsoSession(context, options = {}) {
  const loginUrl = resolveLoginUrl(options)
  const timeoutMs = options.handshakeTimeoutMs ?? KNOX_SSO_HANDSHAKE_TIMEOUT_MS
  const pollMs = options.handshakePollMs ?? KNOX_SSO_HANDSHAKE_POLL_MS
  if (await hasUsableSsoCookie(context)) return { loginUrl, navigated: false, ready: true }

  let page
  try {
    const pages = typeof context.pages === 'function' ? context.pages() : []
    page = Array.isArray(pages) ? pages[0] : undefined
    if (!page && typeof context.newPage === 'function') page = await context.newPage()
  } catch {
    page = undefined
  }
  let navigation
  if (page && typeof page.goto === 'function') {
    navigation = page.goto(loginUrl, {
      waitUntil: 'domcontentloaded',
      timeout: Math.max(1000, timeoutMs)
    }).catch(() => {})
  }
  const deadline = Date.now() + Math.max(0, timeoutMs)
  let ready = false
  while (Date.now() < deadline) {
    if (await hasUsableSsoCookie(context)) {
      ready = true
      break
    }
    const remaining = deadline - Date.now()
    if (remaining <= 0) break
    await sleep(Math.min(Math.max(1, pollMs), remaining))
  }
  if (navigation) await navigation
  if (!ready) ready = await hasUsableSsoCookie(context)
  return { loginUrl, navigated: true, ready }
}

/** Launch an isolated persistent Chromium context; never touches the user's default Edge profile. */
export async function launchPersistentContext(options = {}) {
  const chromium = await loadChromium()
  const profileDir = resolveProfileDir(options)
  await mkdir(profileDir, { recursive: true })
  const headless = options.headless !== false
  const timeout = options.launchTimeoutMs ?? 30_000
  const failures = []
  for (const candidate of launchCandidates(options)) {
    try {
      const context = await chromium.launchPersistentContext(profileDir, {
        headless,
        timeout,
        locale: options.locale ?? 'zh-CN',
        acceptDownloads: true,
        ...candidate
      })
      return { context, profileDir }
    } catch (error) {
      failures.push(`${candidate.channel ? `channel=${candidate.channel}` : candidate.executablePath ? `executablePath=${candidate.executablePath}` : 'bundled'}: ${safeDetail(error?.message) ?? error}`)
    }
  }
  throw new KnoxMailError(
    'BROWSER_LAUNCH_FAILED',
    `无法启动独立浏览器配置目录的 Chromium。请安装 Microsoft Edge 或 Google Chrome，或设置 KNOX_MAIL_BROWSER_EXECUTABLE 指向浏览器可执行文件。尝试记录：${failures.join('；')}`,
    { cause: failures.length ? new Error(failures.join('; ')) : undefined }
  )
}

/** Build a fetch-like request function backed by the browser context's shared cookie jar. */
export function createBrowserRequest(context) {
  return async function browserRequest(url, init = {}) {
    const headers = { ...(init.headers ?? {}) }
    const fetchOptions = {
      method: init.method ?? 'GET',
      headers,
      timeout: init.timeoutMs ?? 60_000,
      failOnStatusCode: false,
      maxRedirects: 0
    }
    if (init.multipart) {
      const multipart = { ...(init.multipart.fields ?? {}) }
      for (const file of init.multipart.files ?? []) {
        multipart[file.field] = {
          name: file.fileName,
          mimeType: file.mimeType || 'application/octet-stream',
          buffer: Buffer.from(file.buffer)
        }
      }
      fetchOptions.multipart = multipart
    } else if (init.body !== undefined && fetchOptions.method !== 'GET' && fetchOptions.method !== 'HEAD') {
      fetchOptions.data = init.body
    }
    const response = await context.request.fetch(url, fetchOptions)
    const body = await response.body()
    return { status: response.status(), headers: response.headers(), body }
  }
}

/**
 * Open the dedicated profile headless and return an API client. The browser
 * context is closed by the caller; cookies never leave the profile directory.
 */
export async function openBrowserKnoxClient(options = {}) {
  const profileDir = resolveProfileDir(options)
  await mkdir(profileDir, { recursive: true })
  const lock = await acquireProfileLock(profileDir, { waitMs: options.lockWaitMs ?? 15_000 })
  let context
  try {
    const launched = await launchPersistentContext({ ...options, profileDir, headless: options.headless !== false })
    context = launched.context
    await ensureSsoSession(context, options)
    const api = createKnoxApi({
      request: createBrowserRequest(context),
      origin: options.origin,
      baseUrl: options.baseUrl,
      timeoutMs: options.timeoutMs
    })
    let closed = false
    return {
      api,
      context,
      profileDir,
      async close() {
        if (closed) return
        closed = true
        try {
          await context.close()
        } catch {
          // Closing an already closed context is harmless.
        } finally {
          await lock.release()
        }
      }
    }
  } catch (error) {
    if (context) await context.close().catch(() => {})
    await lock.release()
    throw error
  }
}

/** Query login state from the dedicated profile without mutating cookies. */
export async function readAuthStatus(options = {}) {
  const profileDir = resolveProfileDir(options)
  const checkedAt = new Date().toISOString()
  if (!existsSync(profileDir)) {
    return {
      loggedIn: false,
      reason: 'profile_missing',
      profilePath: profileDir,
      checkedAt,
      hint: '尚未完成首次登录，请运行 `knox-mail auth login` 或点击桌面端“打开登录窗口”。'
    }
  }
  const opened = await openBrowserKnoxClient({ ...options, headless: true, lockWaitMs: options.lockWaitMs ?? 10_000 })
  try {
    const payload = await opened.api.userInfo()
    const user = normalizeUserInfoPayload(payload)
    return {
      loggedIn: true,
      email: user.email,
      name: user.name,
      userId: user.userId,
      locale: user.locale,
      profilePath: opened.profileDir,
      checkedAt
    }
  } catch (error) {
    if (error instanceof KnoxAuthError || error?.needsLogin === true) {
      return {
        loggedIn: false,
        reason: 'needs_login',
        profilePath: opened.profileDir,
        checkedAt,
        hint: 'Knox Mail 登录已失效，请重新运行 `knox-mail auth login` 或在桌面端设置页点击“打开登录窗口”。'
      }
    }
    throw error
  } finally {
    await opened.close()
  }
}

/**
 * Open a headed browser on the dedicated profile for interactive Samsung SSO
 * (including 2FA), poll the authenticated userInfo endpoint, then save and close.
 */
export async function loginToKnox(options = {}) {
  const profileDir = resolveProfileDir(options)
  const loginUrl = resolveLoginUrl(options)
  await mkdir(profileDir, { recursive: true })
  const timeoutMs = options.timeoutMs ?? 300_000
  const pollMs = options.pollMs ?? LOGIN_POLL_MS
  const progressMs = options.progressMs ?? 5000
  const lock = await acquireProfileLock(profileDir, { waitMs: options.lockWaitMs ?? 10_000 })
  let context
  let closed = false
  try {
    const launched = await launchPersistentContext({ ...options, profileDir, headless: false })
    context = launched.context
    context.on('close', () => { closed = true })
    const api = createKnoxApi({
      request: createBrowserRequest(context),
      origin: options.origin,
      baseUrl: options.baseUrl,
      timeoutMs: options.timeoutMs
    })
    try {
      const page = context.pages()[0] ?? await context.newPage()
      await page.goto(loginUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => {})
    } catch {
      // Navigation errors are non-fatal; login cookies are checked by polling.
    }
    const deadline = Date.now() + timeoutMs
    let lastProgress = 0
    let lastError
    while (Date.now() < deadline) {
      if (closed) {
        throw new KnoxAuthError('登录窗口已关闭，未检测到登录成功。请重新运行 `knox-mail auth login` 并完成公司 SSO 登录。')
      }
      try {
        const payload = await api.userInfo()
        const user = normalizeUserInfoPayload(payload)
        return {
          loggedIn: true,
          email: user.email,
          name: user.name,
          userId: user.userId,
          locale: user.locale,
          profilePath: profileDir,
          checkedAt: new Date().toISOString()
        }
      } catch (error) {
        if (error instanceof KnoxAuthError || error?.needsLogin === true) {
          lastError = undefined
        } else if (error?.code === 'KNOX_API_ERROR' && error.status === undefined) {
          lastError = error
        } else if (!(error instanceof KnoxMailError)) {
          lastError = error
        }
      }
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      if (typeof options.onProgress === 'function' && Date.now() - lastProgress > progressMs) {
        lastProgress = Date.now()
        options.onProgress({
          phase: 'waiting',
          profilePath: profileDir,
          remainingMs: remaining,
          ...(lastError ? { detail: safeDetail(lastError.message) } : {})
        })
      }
      await sleep(Math.min(pollMs, remaining))
    }
    throw new KnoxMailError(
      'LOGIN_TIMEOUT',
      `等待 Knox Mail 登录超时（${Math.round(timeoutMs / 1000)} 秒）。请确认已在打开的浏览器窗口（${loginUrl}）完成公司 SSO 及二次验证，然后重试。`,
      lastError ? { cause: lastError } : undefined
    )
  } catch (error) {
    if (error instanceof KnoxAuthError || error instanceof KnoxMailError) throw error
    throw new KnoxMailError('LOGIN_FAILED', `Knox Mail 登录失败：${safeDetail(error?.message) ?? error}`, { cause: error })
  } finally {
    if (context) await context.close().catch(() => {})
    await lock.release()
  }
}
