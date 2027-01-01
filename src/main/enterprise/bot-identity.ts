import { PENGBAO_PRODUCT } from './config'
import type { PengbaoUser } from './client'
import type { BotBridgeIdentity } from './bot-bridge'

const AUDIENCE_TIMEOUT_MS = 5_000
const MAX_TEAMS = 200

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (text === '') return undefined
  return text.length > max ? text.slice(0, max) : text
}

export function fallbackBotIdentity(user: PengbaoUser): BotBridgeIdentity {
  const id = typeof user.id === 'string' ? user.id.trim() : ''
  const name = cleanText(user.name, 120) ?? cleanText(user.email, 160) ?? id
  return {
    id,
    name: name === '' ? 'local' : name,
    teams: [],
    isAdmin: user.role === 'admin'
  }
}

export interface ResolveBotIdentityOptions {
  baseUrl?: string
  fetch?: typeof fetch
  timeoutMs?: number
}

/**
 * Resolve the caller-scoped identity snapshot for the desktop Bot runtime.
 * Teams come from the authenticated desktop-bots audience endpoint; a missing
 * or unreachable audience service falls back to the verified session user with
 * no teams, never to another account.
 */
export async function resolveBotIdentity(
  user: PengbaoUser,
  token: string,
  options: ResolveBotIdentityOptions = {}
): Promise<BotBridgeIdentity> {
  const fallback = fallbackBotIdentity(user)
  if (fallback.id === '' || typeof token !== 'string' || token.trim() === '' || /[\r\n]/u.test(token)) return fallback
  const upstreamFetch = options.fetch ?? fetch
  const baseUrl = (options.baseUrl ?? PENGBAO_PRODUCT.serverUrl).replace(/\/+$/u, '')
  let response: Response
  try {
    response = await upstreamFetch(`${baseUrl}/api/desktop/bots/audience`, {
      method: 'GET',
      redirect: 'error',
      credentials: 'omit',
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(options.timeoutMs ?? AUDIENCE_TIMEOUT_MS)
    })
  } catch {
    return fallback
  }
  if (!response.ok) {
    void response.body?.cancel().catch(() => undefined)
    return fallback
  }
  let body: unknown
  try {
    body = await response.json()
  } catch {
    return fallback
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return fallback
  const record = body as Record<string, unknown>
  const rawTeams = Array.isArray(record.teams) ? record.teams : []
  const teams = rawTeams
    .filter(item => item !== null && typeof item === 'object' && !Array.isArray(item))
    .map(item => {
      const team = item as Record<string, unknown>
      const id = cleanText(team.id, 128)
      if (id === undefined) return undefined
      const name = cleanText(team.name, 120)
      return { id, ...(name === undefined ? {} : { name }) }
    })
    .filter((team): team is { id: string, name?: string } => team !== undefined)
    .slice(0, MAX_TEAMS)
  const userRecord = record.user !== null && typeof record.user === 'object' && !Array.isArray(record.user)
    ? record.user as Record<string, unknown>
    : {}
  const role = cleanText(userRecord.role, 32)
  return {
    id: fallback.id,
    name: cleanText(userRecord.name, 120) ?? fallback.name,
    teams,
    isAdmin: role === 'admin' || fallback.isAdmin
  }
}
