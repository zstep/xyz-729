import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Scalar, stringify } from 'yaml'
import { PENGBAO_PRODUCT } from './config'

export const BOT_RUNTIME_OVERLAY_NAME = 'pengbao-bot-runtime.patch.yml'
const ROW_ID = 'bot'
const SETTINGS_RELATIVE_PATH = ['desktop-bots', 'settings.json'] as const
const UNSAFE_TEXT = /[\s\u0000-\u001f\u007f]/u
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/u

export interface PengbaoBotRuntimeSettings {
  connectors: boolean
  oauthClientId: string
  browser?: { executablePath?: string; headless?: boolean | null }
}

function singleQuoted(value: string): Scalar<string> {
  const node = new Scalar(value)
  node.type = Scalar.QUOTE_SINGLE
  return node
}

/** Default PengBao connector settings; the account JWT is never involved. */
export function defaultBotRuntimeSettings(env: NodeJS.ProcessEnv = process.env): PengbaoBotRuntimeSettings {
  const configured = typeof env.PENGBAO_OAUTH_CIMD_CLIENT_ID === 'string'
    ? env.PENGBAO_OAUTH_CIMD_CLIENT_ID
    : ''
  return {
    connectors: true,
    oauthClientId: configured || `${PENGBAO_PRODUCT.serverUrl.replace(/\/$/u, '')}/oauth/client.json`
  }
}

function browserSetting(value: unknown): PengbaoBotRuntimeSettings['browser'] | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const raw = value as Record<string, unknown>
  const browser: { executablePath?: string; headless?: boolean | null } = {}
  if (typeof raw.executablePath === 'string' && !CONTROL_CHAR.test(raw.executablePath)) {
    browser.executablePath = raw.executablePath
  }
  if (typeof raw.headless === 'boolean' || raw.headless === null) browser.headless = raw.headless
  return Object.keys(browser).length > 0 ? browser : undefined
}

/**
 * Read the desktop-owned bot settings sidecar. Only the non-sensitive `browser`
 * choice is adopted from disk; connectors and the OAuth client metadata always
 * come from main-process defaults/environment and can never be overridden by
 * renderer- or Host-written settings. Missing or corrupt files fall back to
 * defaults, and the account JWT is never read.
 */
export async function readBotRuntimeSettings(
  dshHome: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<PengbaoBotRuntimeSettings> {
  const defaults = defaultBotRuntimeSettings(env)
  let raw: unknown
  try {
    raw = JSON.parse(await readFile(join(dshHome, ...SETTINGS_RELATIVE_PATH), 'utf8'))
  } catch {
    return defaults
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return defaults
  const browser = browserSetting((raw as Record<string, unknown>).browser)
  return browser === undefined ? defaults : { ...defaults, browser }
}

function validOAuthClientId(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2_048 || UNSAFE_TEXT.test(value)) {
    throw new Error('Invalid Pengbao bot runtime OAuth client id')
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error('Invalid Pengbao bot runtime OAuth client id')
  }
  const https = parsed.protocol === 'https:' && parsed.hostname !== ''
  const loopback = parsed.protocol === 'http:' && parsed.hostname === '127.0.0.1'
  const bannedHost = parsed.hostname === 'dsbot.app' || parsed.hostname.endsWith('.dsbot.app')
  if ((!https && !loopback) || bannedHost) throw new Error('Invalid Pengbao bot runtime OAuth client id')
  return value
}

/**
 * Compose the managed bot runtime patch. The `id: bot` patch replaces the whole
 * config of the bundle-inserted `bot` row, so every managed key must be emitted
 * here together. No credentials are written: only connector enablement and the
 * public OAuth client metadata URL.
 */
export function pengbaoBotRuntimeOverlayText(settings: PengbaoBotRuntimeSettings): string {
  if (settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new Error('Invalid Pengbao bot runtime settings')
  }
  if (typeof settings.connectors !== 'boolean') {
    throw new Error('Invalid Pengbao bot runtime connector setting')
  }
  const oauthClientId = validOAuthClientId(settings.oauthClientId)
  const patches = [{
    id: ROW_ID,
    config: {
      codeMode: { enabled: false },
      pengbao: {
        enabled: true,
        connectors: settings.connectors,
        oauthClientId: singleQuoted(oauthClientId)
      }
    }
  }]
  const body = stringify(patches, { lineWidth: 0 })
  const text = body.endsWith('\n') ? body : `${body}\n`
  return `# Managed by Pengbao Desktop. Do not edit.\n${text}`
}

async function readIfPresent(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/** Atomically write the managed bot runtime overlay and return its path. */
export async function preparePengbaoBotRuntimeOverlay(
  dshHome: string,
  settings: PengbaoBotRuntimeSettings
): Promise<string> {
  const overlayPath = join(dshHome, BOT_RUNTIME_OVERLAY_NAME)
  const text = pengbaoBotRuntimeOverlayText(settings)
  if (await readIfPresent(overlayPath) === text) return overlayPath
  const temporary = `${overlayPath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, text, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, overlayPath)
  } finally {
    await rm(temporary, { force: true })
  }
  return overlayPath
}

/** Withdraw the managed bot runtime overlay. */
export async function removePengbaoBotRuntimeOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, BOT_RUNTIME_OVERLAY_NAME), { force: true })
}
