/** Shared contracts for the Samsung Knox Portal company mailbox bridge. */

export interface KnoxMailStatus {
  loggedIn: boolean
  email?: string
  name?: string
  userId?: string
  locale?: string
  reason?: string
  hint?: string
  profilePath?: string
  checkedAt?: string
}

export interface KnoxMailIpcResult {
  ok: boolean
  result?: unknown
  error?: string
  code?: string
}
