export const name: 'pengbao-desktop-bot-host'
export const inject: readonly string[]

export interface BotBridgeConfig {
  baseUrl: string
  token: string
}

export interface BotBridgeIdentity {
  id: string
  name: string
  teams: Array<{ id: string, name?: string }>
  isAdmin: boolean
}

export interface BotBridgeClient {
  identity: () => Promise<BotBridgeIdentity | null>
  bridges: {
    data: {
      snapshot: (input: unknown) => Promise<unknown>
      inspect: (input: unknown) => Promise<unknown>
    }
    page: { update: (input: unknown) => Promise<unknown> }
    report: {
      submitApproval: (input: unknown) => Promise<unknown>
      getApproval: (input: unknown) => Promise<unknown>
      cancelDraft: (input: unknown) => Promise<unknown>
    }
    notify: { send: (input: unknown) => Promise<boolean> }
    approval: { request: (input: unknown) => Promise<boolean> }
  }
}

export function parseBridgeConfig(raw: unknown): BotBridgeConfig | null
export function normalizeBridgeIdentity(raw: unknown): BotBridgeIdentity | null
export function createBotBridgeClient(
  config: unknown,
  options?: { fetchImpl?: typeof fetch }
): BotBridgeClient | null
export function resolveDsBotHostEntry(ctx: unknown): string
export function apply(ctx: any, config?: Record<string, unknown>): Promise<void>
