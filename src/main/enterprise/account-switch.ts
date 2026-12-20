import type { PengbaoAccountState } from '../../shared/pengbao-account'

export interface AccountSwitchOptions {
  confirm(): Promise<boolean>
  signOut(): Promise<{ remoteConfirmed: boolean }>
  snapshot(): PengbaoAccountState
  setSwitching(value: boolean): void
  reportFailure(): Promise<void>
  warnRemoteLogout(): Promise<void>
  restart(): void
}

/** Local cleanup, not the remote response, authorizes a fresh login process. */
export function createAccountSwitch(options: AccountSwitchOptions): () => Promise<void> {
  let pending: Promise<void> | undefined
  return () => {
    if (pending) return pending
    pending = (async () => {
      if (!await options.confirm()) return
      options.setSwitching(true)
      let restart = false
      try {
        const result = await options.signOut()
        if (options.snapshot().phase !== 'signed-out') {
          await options.reportFailure()
          return
        }
        if (!result.remoteConfirmed) await options.warnRemoteLogout()
        restart = true
      } finally {
        // Restart is only allowed after switch ownership is released; app quit
        // handlers treat an active switch transition as a reason to stay open.
        options.setSwitching(false)
      }
      if (restart) options.restart()
    })().finally(() => { pending = undefined })
    return pending
  }
}
