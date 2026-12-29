/** Shared contracts for the ecombus Action Gateway pending confirmation flow. */

/** Server-side pending action lifecycle as stored by pengbao-data. */
export type EcombusPendingActionStatus = 'pending' | 'consuming' | 'consumed' | 'expired' | 'cancelled'

/** Action risk level used for display and audit. */
export type EcombusActionRisk = 'low' | 'medium' | 'high'

/** One display-safe value extracted from a preview summary. */
export type EcombusActionFieldValue = string | number | boolean | null | Array<string | number | boolean | null>

/** Preview summary returned alongside a pending action. */
export interface EcombusActionSummary {
  action: string
  title: string
  description?: string
  risk: EcombusActionRisk
  readOnly: boolean
  targetType?: string
  targetRef?: string
  shopId?: string
  status?: string
  verified: Record<string, EcombusActionFieldValue>
  params: Record<string, EcombusActionFieldValue>
  requiresConfirmation: boolean
  requiresApproval: boolean
}

/** Normalized pending action exposed to the confirmation card. */
export interface EcombusPendingAction {
  pendingActionId: string
  action: string
  title: string
  status: EcombusPendingActionStatus
  risk: EcombusActionRisk
  targetType?: string
  targetRef?: string
  summary: EcombusActionSummary
  requiresConfirmation: boolean
  requiresApproval: boolean
  approved: boolean
  expiresAt?: string
  createdAt?: string
}

/**
 * Result of a user confirmation. The one-time confirmation token is kept in
 * the Main process and intentionally absent from this renderer contract.
 */
export interface EcombusConfirmedAction {
  pendingActionId: string
  action: string
  title: string
  risk: EcombusActionRisk
  summary: EcombusActionSummary
  expiresAt?: string
  requiresApproval: boolean
  approved: boolean
}

export interface EcombusCancelledAction {
  pendingActionId: string
  status: 'cancelled'
}

/** Result envelope returned by the ecombus action IPC handler. */
export interface EcombusActionsIpcResult {
  ok: boolean
  result?: unknown
  error?: string
  code?: string
  status?: number
}

export const ECOMMBUS_ACTION_REQUESTS = {
  getPending: 'pending.get',
  confirm: 'pending.confirm',
  cancel: 'pending.cancel'
} as const

export type EcombusActionRequest = typeof ECOMMBUS_ACTION_REQUESTS[keyof typeof ECOMMBUS_ACTION_REQUESTS]
