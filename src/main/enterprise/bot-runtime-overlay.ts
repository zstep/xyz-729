import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { Scalar, stringify } from 'yaml'
import { PENGBAO_PRODUCT } from './config'
import { TRUSTED_DATA_APPROVAL_URL } from './data-approval-url'

export const BOT_RUNTIME_OVERLAY_NAME = 'pengbao-bot-runtime.patch.yml'
const ROW_ID = 'pengbao-desktop-bot-host'
const SETTINGS_RELATIVE_PATH = ['desktop-bots', 'settings.json'] as const
const UNSAFE_TEXT = /[\s\u0000-\u001f\u007f]/u
const CONTROL_CHAR = /[\u0000-\u001f\u007f]/u
const MAX_BROWSER_EXECUTABLE_PATH = 1024
const BRIDGE_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/bot-bridge$/u
const SAFE_BRIDGE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u

export interface PengbaoBotBrowserSettings {
  executablePath: string
  headless: boolean | null
}

export interface PengbaoBotBridgeSettings {
  baseUrl: string
  token: string
}

export interface PengbaoBotRuntimeSettings {
  connectors: boolean
  oauthClientId: string
  browser?: PengbaoBotBrowserSettings
  bridge?: PengbaoBotBridgeSettings
}

/** Default browser settings: auto-detect a system browser and follow the platform headless default. */
export function defaultBotBrowserSettings(): PengbaoBotBrowserSettings {
  return { executablePath: '', headless: null }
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
    oauthClientId: configured || `${PENGBAO_PRODUCT.serverUrl.replace(/\/$/u, '')}/oauth/client.json`,
    browser: defaultBotBrowserSettings()
  }
}

function isValidBrowserExecutablePath(value: unknown): value is string {
  if (typeof value !== 'string') return false
  if (value === '') return true
  if (value.length > MAX_BROWSER_EXECUTABLE_PATH) return false
  if (CONTROL_CHAR.test(value)) return false
  if (!isAbsolute(value)) return false
  return !value.split(/[\\/]/u).includes('..')
}

function browserSetting(value: unknown): PengbaoBotBrowserSettings {
  const browser = defaultBotBrowserSettings()
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return browser
  const raw = value as Record<string, unknown>
  if (isValidBrowserExecutablePath(raw.executablePath)) browser.executablePath = raw.executablePath
  if (raw.headless === null || typeof raw.headless === 'boolean') browser.headless = raw.headless
  return browser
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
  return { ...defaults, browser }
}

function validBridge(value: unknown): PengbaoBotBridgeSettings | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Pengbao bot runtime bridge settings')
  const raw = value as Record<string, unknown>
  const baseUrl = typeof raw.baseUrl === 'string' ? raw.baseUrl.trim() : ''
  const token = typeof raw.token === 'string' ? raw.token : ''
  const match = BRIDGE_BASE.exec(baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    throw new Error('Pengbao bot runtime bridge must use the loopback gateway')
  }
  if (!SAFE_BRIDGE_TOKEN.test(token)) throw new Error('Invalid Pengbao bot runtime bridge token')
  return { baseUrl, token }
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
  const browser = browserSetting(settings.browser)
  const config: Record<string, unknown> = {
    codeMode: { enabled: false },
    browser: false,
    browserPlugin: singleQuoted('bot-browser')
  }
  if (browser.headless !== null) config.browserHeadless = browser.headless
  if (browser.executablePath !== '') config.browserExecutablePath = singleQuoted(browser.executablePath)
  config.pengbao = {
    enabled: true,
    connectors: settings.connectors,
    oauthClientId: singleQuoted(oauthClientId),
    dataApprovalUrl: singleQuoted(TRUSTED_DATA_APPROVAL_URL)
  }
  const bridge = validBridge(settings.bridge)
  if (bridge !== undefined) {
    config.bridge = {
      baseUrl: singleQuoted(bridge.baseUrl),
      token: singleQuoted(bridge.token)
    }
  }
  const patches = [{ id: ROW_ID, config }]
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
