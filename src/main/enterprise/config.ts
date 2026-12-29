import { createHash } from 'node:crypto'
import { join } from 'node:path'

export const PENGBAO_PRODUCT = {
  name: '鹏宝 AI',
  nameEn: 'Pengbao AI',
  appId: 'net.ecombus.pengbao.desktop',
  dataDirectory: 'PengbaoAI',
  serverUrl: 'https://pengbao.ecombus.net',
  // Phone relay address. Intentionally unset: the desktop never falls back to
  // a third-party relay domain; an operator configures PENGBAO_RELAY_URL.
  relayUrl: ''
} as const

const DSBOT_RELAY_DOMAIN = 'dsbot.app'

/**
 * Resolve the phone relay address from the environment or the product default.
 * Returns '' unless the value is a trimmed ws:// or wss:// URL with a host
 * that is not dsbot.app (or a subdomain of it).
 */
export function pengbaoRelayUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.PENGBAO_RELAY_URL ?? PENGBAO_PRODUCT.relayUrl
  if (typeof raw !== 'string') return ''
  const candidate = raw.trim()
  if (candidate === '') return ''
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return ''
  }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return ''
  const hostname = url.hostname.toLowerCase()
  if (hostname === '' || hostname === DSBOT_RELAY_DOMAIN || hostname.endsWith(`.${DSBOT_RELAY_DOMAIN}`)) {
    return ''
  }
  return candidate
}

/** Account identity is bound to the service, never to a mutable email or name. */
export function pengbaoAccountId(userId: string): string {
  if (!userId.trim() || userId.length > 1024) throw new Error('Invalid Pengbao account ID')
  return createHash('sha256')
    .update(JSON.stringify([PENGBAO_PRODUCT.serverUrl, userId]))
    .digest('hex')
}

export function pengbaoAccountPaths(userData: string, userId: string): {
  accountId: string
  home: string
  partition: string
} {
  const accountId = pengbaoAccountId(userId)
  return {
    accountId,
    home: join(userData, 'accounts', accountId, 'harness'),
    partition: `persist:pengbao-${accountId}`
  }
}
