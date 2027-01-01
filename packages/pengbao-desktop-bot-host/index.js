// Desktop-owned host wrapper for the vendored host-only DS-Bot runtime.
//
// The vendored package keeps the upstream host implementation untouched; this
// wrapper mounts it from the account Profile's projected generation and injects
// the desktop `rt.pengbaoBridges` / `rt.pengbaoIdentity` hooks together with
// the managed runtime config. It never rewrites or copies the DS-Bot runtime,
// and it rejects any bridge URL that is not the loopback desktop gateway.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const name = 'pengbao-desktop-bot-host'
// Mirrors the DS-Bot host entry dependency contract (ds-bot/src/host/entry.js).
export const inject = [
  'llm',
  'tools',
  'systemPrompt',
  'sessionController',
  'sessions',
  'sessionTitle',
  'workspaceRegistry',
  'connection'
]

const BRIDGE_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/bot-bridge$/u
const SAFE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u
const MAX_BRIDGE_RESPONSE_BYTES = 2 * 1024 * 1024
const BRIDGE_TIMEOUT_MS = 120_000
// The desktop shell owns the one trusted interactive report-approval page.
const TRUSTED_DATA_APPROVAL_URL = 'https://data.ecombus.net/report-approvals'

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

/** Validate the managed loopback bridge config; absent config means no bridges. */
export function parseBridgeConfig(raw) {
  if (raw === undefined || raw === null) return null
  if (!isRecord(raw)) throw new Error('Invalid bot bridge configuration')
  const baseUrl = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : ''
  const token = typeof raw.token === 'string' ? raw.token : ''
  const match = BRIDGE_BASE.exec(baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw new Error('Bot bridge must use the loopback gateway')
  if (!SAFE_TOKEN.test(token)) throw new Error('Invalid bot bridge capability token')
  return { baseUrl: baseUrl.replace(/\/+$/u, ''), token }
}

export function normalizeBridgeIdentity(raw) {
  if (!isRecord(raw)) return null
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (id === '') return null
  const teams = Array.isArray(raw.teams)
    ? raw.teams
      .filter(team => isRecord(team) && typeof team.id === 'string' && team.id.trim() !== '')
      .slice(0, 200)
      .map(team => ({
        id: team.id.trim(),
        ...(typeof team.name === 'string' ? { name: team.name } : {})
      }))
    : []
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() !== '' ? raw.name.trim() : id,
    teams,
    isAdmin: raw.isAdmin === true
  }
}

export function createBotBridgeClient(config, { fetchImpl = globalThis.fetch } = {}) {
  const bridge = parseBridgeConfig(config)
  if (bridge === null) return null
  async function post(path, payload) {
    if (typeof fetchImpl !== 'function') throw new Error('Desktop bot bridge is unavailable')
    let response
    try {
      response = await fetchImpl(`${bridge.baseUrl}${path}`, {
        method: 'POST',
        redirect: 'error',
        credentials: 'omit',
        headers: {
          authorization: `Bearer ${bridge.token}`,
          accept: 'application/json',
          'content-type': 'application/json'
        },
        body: JSON.stringify(payload ?? {}),
        signal: AbortSignal.timeout(BRIDGE_TIMEOUT_MS)
      })
    } catch (error) {
      throw new Error(`Desktop bot bridge is unreachable: ${errorText(error)}`)
    }
    let text = ''
    try {
      text = await response.text()
    } catch {
      text = ''
    }
    if (Buffer.byteLength(text, 'utf8') > MAX_BRIDGE_RESPONSE_BYTES) {
      throw new Error('Desktop bot bridge response is too large')
    }
    let body
    try {
      body = text === '' ? null : JSON.parse(text)
    } catch {
      throw new Error('Desktop bot bridge returned invalid JSON')
    }
    if (!response.ok || !isRecord(body) || body.ok !== true) {
      const message = isRecord(body?.error) && typeof body.error.message === 'string' && body.error.message !== ''
        ? body.error.message
        : `Desktop bot bridge request failed (${response.status})`
      const error = new Error(message)
      error.status = response.status
      error.httpStatus = response.status
      if (isRecord(body?.error)) {
        if (typeof body.error.code === 'string') error.code = body.error.code
        if (isRecord(body.error.details)) {
          error.details = body.error.details
          if (typeof body.error.details.upstreamCode === 'string') error.upstreamCode = body.error.details.upstreamCode
        }
      }
      throw error
    }
    return body.value
  }

  return {
    identity: async () => {
      const value = await post('/identity', {})
      return isRecord(value) ? normalizeBridgeIdentity(value.identity) : null
    },
    bridges: {
      data: {
        snapshot: input => post('/data-snapshot', input),
        inspect: input => post('/data-inspect', input)
      },
      page: {
        update: input => post('/page-update', input)
      },
      report: {
        submitApproval: input => post('/report-submit', input),
        getApproval: input => post('/report-get', input),
        cancelDraft: input => post('/report-cancel', input)
        // decideApproval is intentionally not exposed: external pengbao-data report
        // approvals are decided only by the user on the trusted /report-approvals page
        // and then read back through getApproval.
      },
      notify: {
        send: input => post('/notify', input).then(() => true)
      },
      approval: {
        request: input => post('/approval-request', input).then(() => true)
      }
    }
  }
}

function profileDirectory(ctx) {
  try {
    if (typeof ctx?.get === 'function') {
      const profile = ctx.get('profileContext')
      if (isRecord(profile) && typeof profile.dir === 'string' && profile.dir !== '') return profile.dir
    }
  } catch {
    // Fall back to the account DSH_HOME layout below.
  }
  const home = process.env.DSH_HOME
  if (typeof home === 'string' && home !== '') return join(home, 'profiles', 'desktop')
  return undefined
}

export function resolveDsBotHostEntry(ctx) {
  const profileDir = profileDirectory(ctx)
  if (profileDir === undefined) throw new Error('Bot host: profile directory is unavailable')
  const requireFromProfile = createRequire(join(profileDir, 'package.json'))
  const packagePath = requireFromProfile.resolve('ds-bot/package.json')
  return join(dirname(packagePath), 'index.js')
}

function isMissingDsBotRuntime(error) {
  return error?.code === 'MODULE_NOT_FOUND' &&
    /ds-bot/iu.test(errorText(error))
}

export async function apply(ctx, config = {}) {
  const bridgeClient = createBotBridgeClient(config?.bridge)
  let entryPath
  try {
    entryPath = resolveDsBotHostEntry(ctx)
  } catch (error) {
    // Bare or Safe-mode style Profiles used by host-level diagnostics and tests
    // may not have the bundled generation projected yet. Keep the Host bootable
    // without the Bot runtime instead of failing unrelated desktop features.
    if (isMissingDsBotRuntime(error)) {
      ctx.logger?.warn?.('pengbao-desktop-bot-host: vendored ds-bot runtime is unavailable: %s', errorText(error))
      return undefined
    }
    throw error
  }
  let identity = null
  if (bridgeClient !== null) {
    try {
      identity = await bridgeClient.identity()
    } catch (error) {
      ctx.logger?.warn?.('pengbao-desktop-bot-host: identity bridge unavailable: %s', errorText(error))
    }
  }
  const basePengbao = isRecord(config?.pengbao) ? config.pengbao : {}
  const runtimeConfig = {
    ...config,
    pengbao: {
      ...basePengbao,
      // Always override any profile/env value with the trusted HTTPS origin/path.
      dataApprovalUrl: TRUSTED_DATA_APPROVAL_URL,
      ...(identity === null ? {} : { account: identity })
    }
  }
  const host = await import(pathToFileURL(entryPath).href)
  if (typeof host.apply !== 'function') throw new Error('Bot host: vendored ds-bot host does not export apply')
  const rt = host.apply(ctx, runtimeConfig)
  if (rt === null || typeof rt !== 'object') throw new Error('Bot host: vendored ds-bot runtime did not initialize')
  if (bridgeClient !== null) {
    rt.pengbaoBridges = bridgeClient.bridges
    if (identity !== null) rt.pengbaoIdentity = () => identity
  }
  return undefined
}
