/** Shared contracts for the ecombus connector's account binding. */

/**
 * Business line sharing the ecombus binding API. Ecombus and utoper are the
 * same system deployed separately; each keeps its own binding and login flow.
 */
export type EcombusBusinessLine = 'ecombus' | 'utoper'

export const ECOMMBUS_BUSINESS_LINES: readonly EcombusBusinessLine[] = ['ecombus', 'utoper']

export function isEcombusBusinessLine(value: unknown): value is EcombusBusinessLine {
  return value === 'ecombus' || value === 'utoper'
}

/** Normalized binding state the Main process exposes to the connector UI. */
export type EcombusBindingPhase = 'bound' | 'unbound' | 'expired'

/** One shop (or store) the bound ecombus user is authorized to query. */
export interface EcombusShopScope {
  id: string
  name?: string
}

/**
 * Binding state after the Main-process adapter normalizes the pengbao-data
 * payload. Only identifiers and display labels cross the preload bridge; the
 * ecombus access token never leaves the Main process.
 */
export interface EcombusBindingState {
  bound: boolean
  phase: EcombusBindingPhase
  /** Raw server status when provided, such as `active`, `expired`, or `unbound`. */
  status: string
  ecombusUserId?: string
  ecombusUsername?: string
  orgId?: string
  orgName?: string
  shops: EcombusShopScope[]
  updatedAt?: string
  lastSyncedAt?: string
  /** Provider/business line echoed by the binding endpoint, when provided. */
  provider?: string
  businessLine?: string
}

/** Result envelope returned by the ecombus binding IPC handler. */
export interface EcombusBindingIpcResult {
  ok: boolean
  result?: unknown
  error?: string
  code?: string
  status?: number
}

/** Maximum accepted ecombus access token length across login and manual binding. */
export const ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH = 8_192

export const ECOMMBUS_BINDING_ACTIONS = {
  get: 'binding.get',
  bind: 'binding.bind',
  login: 'binding.login',
  cancelLogin: 'binding.cancelLogin',
  refresh: 'binding.refresh',
  unbind: 'binding.unbind'
} as const

export type EcombusBindingAction = typeof ECOMMBUS_BINDING_ACTIONS[keyof typeof ECOMMBUS_BINDING_ACTIONS]
