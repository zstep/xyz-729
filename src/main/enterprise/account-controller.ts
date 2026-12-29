import { randomUUID } from 'node:crypto'
import type { PengbaoAccountState, PengbaoMfaInput, PengbaoSignInInput } from '../../shared/pengbao-account'
import { isPengbaoMfaInput, isPengbaoSignInInput } from '../../shared/pengbao-account'
import { pengbaoAccountId } from './config'
import { PengbaoClient, PengbaoError, type PengbaoCredential, type PengbaoLoginResult, type PengbaoSession } from './client'
import type { SessionStore, StoredSession } from './session-store'

export interface AccountControllerOptions {
  client: PengbaoClient
  store: SessionStore
  activate(session: PengbaoSession): Promise<void>
  deactivate(): Promise<void>
  /** Publish a rotated credential to the live account gateway. */
  updateSession?: (session: PengbaoSession) => void | Promise<void>
}

const REFRESH_RETRY_MS = 15_000
const REFRESH_LEAD_MS = 60_000

function storedSession(session: PengbaoCredential): StoredSession {
  return {
    token: session.token,
    ...(session.expiresAt === undefined ? {} : { expiresAt: session.expiresAt }),
    ...(session.refreshToken === undefined ? {} : { refreshToken: session.refreshToken }),
    ...(session.refreshExpiresAt === undefined ? {} : { refreshExpiresAt: session.refreshExpiresAt })
  }
}

/** Serializes credential persistence and runtime transitions across all windows. */
export class PengbaoAccountController {
  private state: PengbaoAccountState = { phase: 'signed-out' }
  private challenge?: { token: string; expires: number; enrollment: boolean }
  private queue: Promise<unknown> = Promise.resolve()
  private active = false
  private storageBlocked = false
  private expiry?: ReturnType<typeof setTimeout>
  private session?: PengbaoSession
  private renewing?: Promise<void>
  private signingOut = false
  private pendingRefresh?: { refreshToken: string; requestId: string }

  constructor(private readonly options: AccountControllerOptions) {}

  snapshot(): PengbaoAccountState { return { ...this.state } }

  /** Only main may hand the current access token to the first-party relay. */
  relayCredential(): Pick<PengbaoCredential, 'token' | 'expiresAt'> & { accountId: string } | undefined {
    if (!this.active || this.signingOut || !this.session) return undefined
    return {
      token: this.session.token,
      expiresAt: this.session.expiresAt,
      accountId: pengbaoAccountId(this.session.user.id)
    }
  }

  private run(action: () => Promise<void>, preserveActive = false): Promise<PengbaoAccountState> {
    const result = this.queue.then(async () => {
      const previous = this.state
      this.state = { phase: 'busy' }
      try { await action() } catch (error) {
        if (!this.active) this.options.client.clearToken()
        if (this.storageBlocked) this.state = { phase: 'error', reason: 'storage' }
        else if (preserveActive && this.active && previous.phase === 'signed-in') this.state = previous
        else this.state = this.errorState(error)
      }
      return this.snapshot()
    })
    this.queue = result
    return result
  }

  restore(): Promise<PengbaoAccountState> {
    return this.run(async () => {
      if (this.active) throw new Error('Account already active')
      if (this.storageBlocked) { this.state = { phase: 'error', reason: 'storage' }; return }
      let stored: StoredSession | undefined
      try { stored = await this.options.store.load(this.options.client.serverUrl) }
      catch { this.state = { phase: 'error', reason: 'storage' }; return }
      if (!stored) { this.state = { phase: 'signed-out' }; return }
      let credential: PengbaoCredential = stored
      let refreshed = false
      try {
        if (this.shouldRefresh(credential)) {
          credential = await this.options.client.refresh(credential.refreshToken!, randomUUID())
          refreshed = true
        }
        this.options.client.setToken(credential.token)
        let session: PengbaoSession
        try {
          session = await this.options.client.session()
        } catch (error) {
          if (!refreshed && error instanceof PengbaoError && error.status === 401 && credential.refreshToken !== undefined) {
            credential = await this.options.client.refresh(credential.refreshToken, randomUUID())
            refreshed = true
            this.options.client.setToken(credential.token)
            session = await this.options.client.session()
          } else {
            throw error
          }
        }
        let merged: PengbaoSession = {
          ...session,
          token: credential.token,
          ...(credential.expiresAt === undefined ? {} : { expiresAt: credential.expiresAt }),
          ...(credential.refreshToken === undefined ? {} : { refreshToken: credential.refreshToken }),
          ...(credential.refreshExpiresAt === undefined ? {} : { refreshExpiresAt: credential.refreshExpiresAt })
        }
        let renewed = refreshed
        if (credential.refreshToken === undefined) {
          // Upgrade a still-valid legacy short session (for example one saved
          // by a build before renewable sessions existed) before its expiry
          // would log the user out. Never replace the validated bearer token
          // unless the server actually issued a refresh token.
          const previousToken = credential.token
          try {
            const renewable = await this.options.client.createSession('Pengbao AI Desktop')
            if (renewable.refreshToken !== undefined) {
              credential = { ...credential, ...renewable }
              merged = {
                ...merged,
                token: credential.token,
                ...(credential.expiresAt === undefined ? {} : { expiresAt: credential.expiresAt }),
                refreshToken: credential.refreshToken,
                ...(credential.refreshExpiresAt === undefined ? {} : { refreshExpiresAt: credential.refreshExpiresAt })
              }
              renewed = true
            } else {
              this.options.client.setToken(previousToken)
            }
          } catch {
            this.options.client.setToken(previousToken)
          }
        }
        let persistent = true
        if (renewed) {
          try { await this.options.store.save(this.options.client.serverUrl, storedSession(merged)) }
          catch { persistent = false }
        }
        await this.accept(merged, true, persistent)
      } catch (error) {
        if (this.active || this.storageBlocked) throw error
        this.options.client.clearToken()
        if (error instanceof PengbaoError && error.status === 401) {
          this.storageBlocked = true
          await this.options.store.clear(this.options.client.serverUrl)
          this.storageBlocked = false
        }
        throw error
      }
    })
  }

  private shouldRefresh(credential: PengbaoCredential): boolean {
    if (credential.refreshToken === undefined || credential.expiresAt === undefined) return false
    if (credential.refreshExpiresAt !== undefined && credential.refreshExpiresAt * 1000 <= Date.now()) return false
    return credential.expiresAt * 1000 <= Date.now() + REFRESH_LEAD_MS
  }

  signIn(input: PengbaoSignInInput): Promise<PengbaoAccountState> {
    if (!isPengbaoSignInInput(input)) return Promise.reject(new Error('Invalid login input'))
    return this.run(async () => {
      if (this.active) throw new Error('Sign out before changing accounts')
      if (this.storageBlocked) { this.state = { phase: 'error', reason: 'storage' }; return }
      this.challenge = undefined
      this.options.client.clearToken()
      await this.accept(await this.options.client.signIn(input.email.trim(), input.password))
    }, true)
  }

  verifyMfa(input: PengbaoMfaInput): Promise<PengbaoAccountState> {
    if (!isPengbaoMfaInput(input)) return Promise.reject(new Error('Invalid MFA input'))
    return this.run(async () => {
      if (this.active) throw new Error('Account already active')
      if (this.storageBlocked) { this.state = { phase: 'error', reason: 'storage' }; return }
      const challenge = this.challenge
      if (!challenge || challenge.enrollment || challenge.expires <= Date.now()) {
        this.challenge = undefined
        this.state = { phase: 'error', reason: 'expired' }
        return
      }
      let result: PengbaoLoginResult
      try {
        result = await this.options.client.verifyMfa({
          challengeToken: challenge.token, code: input.code.trim(), recovery: input.recovery
        })
      } catch (error) {
        const status = error instanceof PengbaoError ? error.status : undefined
        if (challenge.expires > Date.now() && (status === 400 || status === 401 || status === 429 || status === undefined)) {
          const reason = status === 400 || status === 401 ? 'credentials' : status === 429 ? 'rate-limit' :
            error instanceof PengbaoError ? 'network' : 'unknown'
          this.state = { phase: 'mfa', enrollmentRequired: false, error: reason }
          return
        }
        this.challenge = undefined
        throw error
      }
      await this.accept(result)
      if (this.state.phase === 'mfa') return
      this.challenge = undefined
    })
  }

  private async accept(result: PengbaoLoginResult, restored = false, restoredPersistent = true): Promise<void> {
    if (result.kind === 'pending') { this.state = { phase: 'pending' }; return }
    if (result.kind === 'mfa') {
      this.challenge = {
        token: result.challengeToken,
        expires: Date.now() + (result.expiresIn ?? 300) * 1000,
        enrollment: result.nextStep === 'enroll'
      }
      this.state = { phase: 'mfa', enrollmentRequired: this.challenge.enrollment }
      return
    }
    if (!['user', 'admin'].includes(result.user.role ?? '') ||
      (result.expiresAt !== undefined && result.expiresAt * 1000 <= Date.now())) {
      this.options.client.clearToken()
      this.state = { phase: 'error', reason: 'expired' }
      return
    }
    this.challenge = undefined
    this.signingOut = false
    this.options.client.setToken(result.token)
    let session = result
    if (!restored) {
      // Password/MFA sign-in returns only a short-lived bearer token. Exchange
      // it immediately for a renewable session so refresh works across restarts.
      try {
        const renewable = await this.options.client.createSession('Pengbao AI Desktop')
        session = { ...result, ...renewable, kind: 'session' }
        this.options.client.setToken(session.token)
      } catch {
        this.options.client.setToken(result.token)
      }
    }
    let persistent = restoredPersistent
    if (!restored) {
      persistent = true
      try { await this.options.store.save(this.options.client.serverUrl, storedSession(session)) }
      catch {
        // Remove any older identity before allowing an explicitly memory-only session.
        this.storageBlocked = true
        await this.options.store.clear(this.options.client.serverUrl)
        this.storageBlocked = false
        persistent = false
      }
    }
    // Activation may partially start processes before rejecting. Keep the identity
    // locked until cleanup has positively completed.
    // The session is published before activation so services started during
    // activation (the phone relay) already see the credential they must use.
    this.active = true
    this.session = session
    try { await this.options.activate(session) }
    catch (error) {
      this.session = undefined
      this.options.client.clearToken()
      try { await this.options.deactivate() }
      catch { throw error }
      this.active = false
      this.storageBlocked = true
      await this.options.store.clear(this.options.client.serverUrl)
      this.storageBlocked = false
      throw error
    }
    this.active = true
    this.session = session
    this.pendingRefresh = undefined
    this.state = {
      phase: 'signed-in', name: session.user.name ?? '', email: session.user.email ?? '', persistent
    }
    this.scheduleSession(session.expiresAt)
  }

  private scheduleSession(expiresAt?: number): void {
    if (this.expiry) clearTimeout(this.expiry)
    this.expiry = undefined
    if (expiresAt === undefined) return
    const remaining = expiresAt * 1000 - Date.now()
    if (this.session?.refreshToken !== undefined) {
      const lead = Math.min(REFRESH_LEAD_MS, Math.max(5_000, Math.floor(remaining / 5)))
      this.expiry = setTimeout(() => {
        this.expiry = undefined
        void this.renewSession()
      }, Math.max(0, Math.min(remaining - lead, 2_147_483_647)))
    } else {
      // Older servers issued only a bearer token; keep the historical expiry behavior.
      this.expiry = setTimeout(() => {
        this.expiry = undefined
        if (expiresAt * 1000 > Date.now()) this.scheduleSession(expiresAt)
        else void this.signOut()
      }, Math.max(0, Math.min(remaining, 2_147_483_647)))
    }
    this.expiry.unref()
  }

  private renewSession(): Promise<void> {
    if (this.renewing !== undefined) return this.renewing
    const task = this.performRenewal().finally(() => { this.renewing = undefined })
    this.renewing = task
    return task
  }

  private async performRenewal(): Promise<void> {
    const current = this.session
    if (!this.active || this.signingOut || current?.refreshToken === undefined) return
    if (current.refreshExpiresAt !== undefined && current.refreshExpiresAt * 1000 <= Date.now()) {
      await this.signOut()
      return
    }
    if (this.pendingRefresh === undefined || this.pendingRefresh.refreshToken !== current.refreshToken) {
      this.pendingRefresh = { refreshToken: current.refreshToken, requestId: randomUUID() }
    }
    try {
      const credential = await this.options.client.refresh(current.refreshToken, this.pendingRefresh.requestId)
      this.pendingRefresh = undefined
      if (!this.active || this.signingOut || this.session !== current) return
      const next: PengbaoSession = { ...current, ...credential, kind: 'session' }
      this.session = next
      this.options.client.setToken(next.token)
      if (this.state.phase === 'signed-in' && this.state.persistent) {
        try { await this.options.store.save(this.options.client.serverUrl, storedSession(next)) }
        catch {
          if (this.state.phase === 'signed-in') this.state = { ...this.state, persistent: false }
        }
      }
      await this.options.updateSession?.(next)
      this.scheduleSession(next.expiresAt)
    } catch (error) {
      if (!this.active || this.signingOut || this.session !== current) return
      const status = error instanceof PengbaoError ? error.status : undefined
      if (status === 401 || status === 403) {
        await this.signOut()
        return
      }
      // Keep the running workspace alive across transient network failures.
      if (this.expiry) clearTimeout(this.expiry)
      this.expiry = setTimeout(() => {
        this.expiry = undefined
        void this.renewSession()
      }, REFRESH_RETRY_MS)
      this.expiry.unref()
    }
  }

  signOut(): Promise<{ remoteConfirmed: boolean }> {
    let remoteConfirmed = false
    return this.run(async () => {
      // Failure here blocks the next identity and leaves its state and expiry intact.
      this.signingOut = true
      try { await this.options.deactivate() }
      catch (error) {
        this.signingOut = false
        throw error
      }
      this.active = false
      this.signingOut = false
      this.challenge = undefined
      this.session = undefined
      this.pendingRefresh = undefined
      if (this.expiry) clearTimeout(this.expiry)
      this.expiry = undefined
      try { await this.options.client.signOut(); remoteConfirmed = true }
      catch { /* Local logout still proceeds when the service is unreachable. */ }
      finally { this.options.client.clearToken() }
      this.storageBlocked = true
      try { await this.options.store.clear(this.options.client.serverUrl) }
      catch { this.state = { phase: 'error', reason: 'storage' }; return }
      this.storageBlocked = false
      this.state = { phase: 'signed-out' }
    }, true).then(() => ({ remoteConfirmed }))
  }

  private errorState(error: unknown): PengbaoAccountState {
    const status = error instanceof PengbaoError ? error.status : undefined
    return { phase: 'error', reason: status === 400 || status === 401 ? 'credentials' : status === 403 ? 'forbidden' :
      status === 429 ? 'rate-limit' : error instanceof PengbaoError ? 'network' : 'unknown' }
  }
}