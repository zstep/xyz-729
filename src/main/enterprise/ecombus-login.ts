/**
 * Interactive ecombus web-login orchestration for the desktop binding flow.
 *
 * Production flow verified against https://center.ecombus.net/ and the bto3
 * frontend/backend sources:
 * - `/` renders the PC SPA and redirects unauthenticated users to `/account/login`.
 * - Password/phone/DingTalk login calls `/v3/users/account/*`; after the user
 *   selects an organization, `/v3/users/account/login/org` returns
 *   `{ accessToken }` and sets the non-HttpOnly `X-Access-Token` cookie. The
 *   axios interceptor reads that cookie for the `X-Access-Token` request header
 *   and slides `X-Token-Expires`; localStorage/sessionStorage are not used for it.
 * - The organization-scoped access token is a signed two-part value whose
 *   base64url JSON payload contains `orgId` and `token`.
 *
 * The login window reads that cookie from its isolated Electron session,
 * hands the token straight to the existing binding client, and never persists
 * or logs it. A pre-organization cookie is ignored until organization
 * selection produces the scoped token (or the page reaches an authenticated
 * route, in case the upstream token format changes).
 */
import {
  ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH,
  type EcombusBindingState
} from '../../shared/ecombus-binding'

/** Production ecombus entry URL. */
export const ECOMMBUS_LOGIN_URL = 'https://center.ecombus.net/'
/** Cookie carrying the active ecombus access token after login / org selection. */
export const ECOMMBUS_ACCESS_TOKEN_COOKIE = 'X-Access-Token'
/** Default wait for a user to finish login, MFA and organization selection. */
export const ECOMMBUS_LOGIN_TIMEOUT_MS = 5 * 60_000
/** How often the isolated login session is checked while the window is open. */
export const ECOMMBUS_LOGIN_POLL_MS = 500
export const ECOMMBUS_LOGIN_WINDOW_TITLE = '登录 ecombus'

export type EcombusLoginErrorCode =
  | 'LOGIN_CANCELLED'
  | 'LOGIN_WINDOW_CLOSED'
  | 'LOGIN_TIMEOUT'
  | 'LOGIN_FAILED'
  | 'LOGIN_ACCOUNT_UNAVAILABLE'

export class EcombusLoginError extends Error {
  constructor(readonly code: EcombusLoginErrorCode, message: string) {
    super(message)
    this.name = 'EcombusLoginError'
  }
}

/** Minimal window contract; the Electron adapter supplies the real BrowserWindow. */
export interface EcombusLoginWindowPort {
  loadUrl(url: string): Promise<void>
  currentUrl(): string
  isDestroyed(): boolean
  focus(): void
  close(): void
  readAccessToken(): Promise<string | undefined>
  /** Clear the ephemeral session and destroy the window. */
  dispose(): Promise<void>
  onClosed(listener: () => void): void
}

export interface EcombusLoginControllerOptions {
  createWindow: () => EcombusLoginWindowPort
  bind: (accessToken: string) => Promise<EcombusBindingState>
  loginUrl?: string
  timeoutMs?: number
  pollMs?: number
  now?: () => number
  wait?: (ms: number) => Promise<void>
}

interface ActiveLogin {
  readonly state: LoginRunState
  readonly promise: Promise<EcombusBindingState>
}

interface LoginRunState {
  cancelled: boolean
  closed: boolean
  window?: EcombusLoginWindowPort
}

const LOGIN_FAILED_MESSAGE = '无法打开 ecombus 登录页面，请检查网络后重试。'
const LOGIN_CLOSED_MESSAGE = 'ecombus 登录窗口已关闭，未完成授权。'
const LOGIN_TIMEOUT_MESSAGE = '等待 ecombus 登录超时，请重试。'
const LOGIN_CANCELLED_MESSAGE = '已取消 ecombus 登录。'

function cancelledError(): EcombusLoginError {
  return new EcombusLoginError('LOGIN_CANCELLED', LOGIN_CANCELLED_MESSAGE)
}

function closedError(): EcombusLoginError {
  return new EcombusLoginError('LOGIN_WINDOW_CLOSED', LOGIN_CLOSED_MESSAGE)
}

function timeoutError(): EcombusLoginError {
  return new EcombusLoginError('LOGIN_TIMEOUT', LOGIN_TIMEOUT_MESSAGE)
}

function failedError(): EcombusLoginError {
  return new EcombusLoginError('LOGIN_FAILED', LOGIN_FAILED_MESSAGE)
}

function defaultWait(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function usableAccessToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH) return undefined
  if (/[\s\u0000-\u001f\u007f]/u.test(trimmed)) return undefined
  return trimmed
}

function tokenPayload(token: string): Record<string, unknown> | undefined {
  const separator = token.indexOf('.')
  const encoded = separator === -1 ? token : token.slice(0, separator)
  if (encoded === '') return undefined
  try {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const parsed: unknown = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    return parsed as Record<string, unknown>
  } catch {
    return undefined
  }
}

/** Whether the access token carries the organization scope required by ecombus data APIs. */
export function ecombusTokenHasOrganization(token: string): boolean {
  const payload = tokenPayload(token)
  if (payload === undefined) return false
  const orgId = payload.orgId
  if (typeof orgId === 'number') return Number.isFinite(orgId)
  if (typeof orgId === 'string') return orgId.trim() !== ''
  return false
}

/** Whether the login window has reached an authenticated ecombus application route. */
export function isEcombusAuthenticatedRoute(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:' || url.hostname !== 'center.ecombus.net') return false
    return url.pathname !== '/' && !url.pathname.startsWith('/account/')
  } catch {
    return false
  }
}

/** A token is usable once it is scoped to an organization or the page left the login routes. */
export function ecombusLoginComplete(token: string, currentUrl: string): boolean {
  return ecombusTokenHasOrganization(token) || isEcombusAuthenticatedRoute(currentUrl)
}

/**
 * Owns at most one login window at a time. Repeated login requests focus the
 * existing window and join its result; cancel/dispose close it without exposing
 * any token to the renderer.
 */
export class EcombusLoginController {
  private active: ActiveLogin | undefined
  private readonly loginUrl: string
  private readonly timeoutMs: number
  private readonly pollMs: number
  private readonly now: () => number
  private readonly wait: (ms: number) => Promise<void>

  constructor(private readonly options: EcombusLoginControllerOptions) {
    this.loginUrl = options.loginUrl ?? ECOMMBUS_LOGIN_URL
    this.timeoutMs = options.timeoutMs ?? ECOMMBUS_LOGIN_TIMEOUT_MS
    this.pollMs = Math.max(1, options.pollMs ?? ECOMMBUS_LOGIN_POLL_MS)
    this.now = options.now ?? Date.now
    this.wait = options.wait ?? defaultWait
  }

  login(): Promise<EcombusBindingState> {
    if (this.active !== undefined) {
      this.focus(this.active.state.window)
      return this.active.promise
    }
    const state: LoginRunState = { cancelled: false, closed: false }
    const promise = this.run(state).finally(() => {
      if (this.active?.state === state) this.active = undefined
    })
    // The IPC caller normally observes the rejection; this handler prevents an
    // unhandled rejection if the renderer or app disappears first.
    void promise.catch(() => undefined)
    this.active = { state, promise }
    return promise
  }

  /** Close the active login window; returns whether one was running. */
  cancel(): boolean {
    const active = this.active
    if (active === undefined) return false
    active.state.cancelled = true
    const window = active.state.window
    if (window !== undefined) {
      try { window.close() } catch { /* The window may already be gone. */ }
    }
    return true
  }

  dispose(): void {
    this.cancel()
  }

  private focus(window: EcombusLoginWindowPort | undefined): void {
    if (window === undefined) return
    try {
      if (!window.isDestroyed()) window.focus()
    } catch {
      // Focusing an already closed window is harmless.
    }
  }

  private async disposeWindow(window: EcombusLoginWindowPort): Promise<void> {
    try {
      await window.dispose()
    } catch {
      // Cleanup is best-effort; the window and ephemeral session are already gone.
    }
  }

  private async run(state: LoginRunState): Promise<EcombusBindingState> {
    let window: EcombusLoginWindowPort | undefined
    try {
      try {
        window = this.options.createWindow()
      } catch {
        throw failedError()
      }
      state.window = window
      window.onClosed(() => { state.closed = true })
      if (state.cancelled) throw cancelledError()
      if (state.closed || window.isDestroyed()) throw closedError()
      try {
        await window.loadUrl(this.loginUrl)
      } catch {
        if (state.cancelled) throw cancelledError()
        if (state.closed || window.isDestroyed()) throw closedError()
        throw failedError()
      }

      const deadline = this.now() + Math.max(0, this.timeoutMs)
      while (true) {
        if (state.cancelled) throw cancelledError()
        if (state.closed || window.isDestroyed()) throw closedError()
        let token: string | undefined
        try {
          token = usableAccessToken(await window.readAccessToken())
        } catch {
          // A transient cookie-store read should not abort an interactive login.
          token = undefined
        }
        if (token !== undefined && ecombusLoginComplete(token, window.currentUrl())) {
          const accessToken = token
          await this.disposeWindow(window)
          window = undefined
          if (state.cancelled) throw cancelledError()
          return await this.options.bind(accessToken)
        }
        const remaining = deadline - this.now()
        if (remaining <= 0) throw timeoutError()
        await this.wait(Math.min(this.pollMs, remaining))
      }
    } finally {
      if (window !== undefined) await this.disposeWindow(window)
    }
  }
}
