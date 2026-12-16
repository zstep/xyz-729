import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'

const OVERLAY_NAME = 'pengbao-mcp.patch.yml'
const ROW_ID = 'mcp-pengbao-data'
const CLIENT_NAME = '@deepseek-ai/dsh-mcp-client'
const SERVER_NAME = 'pengbao_data'
const UNSAFE_TEXT = /[\s\u0000-\u001f\u007f]/
const SAFE_TOKEN = /^[A-Za-z0-9._~-]+$/

export interface PengbaoMcpOverlayLease {
  url: string
  capabilityToken: string
}

export interface PengbaoMcpOverlayOptions {
  /**
   * Whether an earlier profile layer already inserts `mcp-pengbao-data`.
   * When true the overlay emits an id-targeted override (including
   * `disabled: false`); otherwise it must emit an `insert` row so the MCP
   * client actually mounts into an empty composed tree.
   */
  existingRow?: boolean
}

function validLease(lease: PengbaoMcpOverlayLease): void {
  if (!lease || typeof lease.url !== 'string' || typeof lease.capabilityToken !== 'string' ||
    lease.url.length > 2_048 || lease.capabilityToken.length > 512 || UNSAFE_TEXT.test(lease.url) ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao MCP lease')
  }
  let parsed: URL
  try {
    parsed = new URL(lease.url)
  } catch {
    throw new Error('Invalid Pengbao MCP lease')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Invalid Pengbao MCP lease')
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

/** Whether a direct caller's user configuration already names the managed row id. */
function declaresSameIdRow(userConfig: Record<string, unknown> | undefined): boolean {
  if (userConfig === undefined) return false
  const config = record(userConfig)
  if (!config) return false
  if (Object.hasOwn(config, ROW_ID) || config.id === ROW_ID) return true
  if (Array.isArray(config.insert)) {
    return config.insert.some(entry => record(entry)?.id === ROW_ID)
  }
  return false
}

function managedRow(lease: PengbaoMcpOverlayLease): Record<string, unknown> {
  return {
    id: ROW_ID,
    name: CLIENT_NAME,
    disabled: false,
    config: {
      serverName: SERVER_NAME,
      transport: 'streamable-http',
      url: lease.url,
      headers: { Authorization: `Bearer ${lease.capabilityToken}` },
      failOnStartupError: false,
      reconnect: { enabled: true }
    }
  }
}

/**
 * Compose the managed MCP overlay. The overlay carries only the loopback
 * gateway URL and its per-launch capability token; the account JWT never
 * leaves the main process. An existing same-id user row is superseded by the
 * managed config (and re-enabled) when an earlier layer inserted it; otherwise
 * the overlay inserts the row itself so the MCP client mounts.
 */
export function pengbaoMcpOverlayText(
  lease: PengbaoMcpOverlayLease,
  userConfig: Record<string, unknown> | undefined,
  options?: PengbaoMcpOverlayOptions
): string {
  validLease(lease)
  if (userConfig !== undefined && (userConfig === null || typeof userConfig !== 'object' || Array.isArray(userConfig))) {
    throw new Error('Invalid Pengbao MCP user configuration')
  }
  const row = managedRow(lease)
  const existingRow = options?.existingRow ?? declaresSameIdRow(userConfig)
  const patches = existingRow ? [row] : [{ insert: [row] }]
  const body = stringify(patches)
  const text = body.endsWith('\n') ? body : `${body}\n`
  return `# Managed by Pengbao Desktop. Do not edit.\n${text}`
}

interface McpPatchState {
  inserted: boolean
  config?: Record<string, unknown>
}

function rowConfig(row: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!Object.hasOwn(row, 'config') || row.config === undefined) return undefined
  if (row.config === null || typeof row.config !== 'object' || Array.isArray(row.config)) {
    throw new Error('The mcp-pengbao-data patch row does not carry a config object')
  }
  return row.config as Record<string, unknown>
}

/**
 * Read what one user patch layer does to the managed row: whether it inserts
 * the id (so a later override can target it), and any legacy row config.
 * Malformed layers fail loudly like the provider overlay.
 */
function mcpPatchState(patchText: string | undefined): McpPatchState {
  if (patchText === undefined) return { inserted: false }
  let patches: unknown
  try {
    patches = parse(patchText, { logLevel: 'silent' })
  } catch {
    throw new Error('The profile patch layer could not be read for the Pengbao MCP overlay')
  }
  if (!Array.isArray(patches)) {
    throw new Error('The profile patch layer could not be read for the Pengbao MCP overlay')
  }
  const state: McpPatchState = { inserted: false }
  for (const patch of patches) {
    const row = record(patch)
    if (!row) continue
    if (Array.isArray(row.insert)) {
      for (const entry of row.insert) {
        const inserted = record(entry)
        if (!inserted || inserted.id !== ROW_ID) continue
        state.inserted = true
        const config = rowConfig(inserted)
        if (config !== undefined) state.config = config
      }
    }
    if (row.id === ROW_ID) {
      const config = rowConfig(row)
      if (config !== undefined) state.config = config
    }
  }
  return state
}

async function readIfPresent(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/**
 * Atomically write the managed MCP overlay and return its path. It is appended
 * after the profile/user layers so the desktop-owned row wins.
 */
export async function preparePengbaoMcpOverlay(
  dshHome: string,
  profile: string,
  lease: PengbaoMcpOverlayLease
): Promise<string> {
  const homePatch = join(dshHome, 'cordis.patch.yml')
  const profilePatch = join(dshHome, 'profiles', profile, 'cordis.patch.yml')
  const profileState = mcpPatchState(await readIfPresent(profilePatch))
  const homeState = mcpPatchState(await readIfPresent(homePatch))
  const effective = homeState.config ?? profileState.config
  const existingRow = profileState.inserted || homeState.inserted
  const overlayPath = join(dshHome, OVERLAY_NAME)
  const text = pengbaoMcpOverlayText(lease, effective, { existingRow })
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

/** Withdraw the managed MCP overlay; the composition no longer references it. */
export async function removePengbaoMcpOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, OVERLAY_NAME), { force: true })
}
