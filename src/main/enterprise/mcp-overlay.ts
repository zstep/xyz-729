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

/**
 * Compose the managed MCP overlay row. The overlay carries only the loopback
 * gateway URL and its per-launch capability token; the account JWT never
 * leaves the main process. Any existing same-id user row is replaced by this
 * managed config, so stale credentials or endpoints cannot survive.
 */
export function pengbaoMcpOverlayText(
  lease: PengbaoMcpOverlayLease,
  userConfig: Record<string, unknown> | undefined
): string {
  validLease(lease)
  if (userConfig !== undefined && (userConfig === null || typeof userConfig !== 'object' || Array.isArray(userConfig))) {
    throw new Error('Invalid Pengbao MCP user configuration')
  }
  const row = {
    id: ROW_ID,
    name: CLIENT_NAME,
    config: {
      serverName: SERVER_NAME,
      transport: 'streamable-http',
      url: lease.url,
      headers: { Authorization: `Bearer ${lease.capabilityToken}` },
      failOnStartupError: false,
      reconnect: { enabled: true }
    }
  }
  return `# Managed by Pengbao Desktop. Do not edit.\n${stringify([row])}`
}

/**
 * Read the user's existing `mcp-pengbao-data` row config from one patch layer.
 * Malformed layers fail loudly like the provider overlay; a legacy user row is
 * simply superseded by the managed config.
 */
function mcpRowConfig(patchText: string | undefined): Record<string, unknown> | undefined {
  if (patchText === undefined) return undefined
  let patches: unknown
  try {
    patches = parse(patchText, { logLevel: 'silent' })
  } catch {
    throw new Error('The profile patch layer could not be read for the Pengbao MCP overlay')
  }
  if (!Array.isArray(patches)) {
    throw new Error('The profile patch layer could not be read for the Pengbao MCP overlay')
  }
  let found: Record<string, unknown> | undefined
  const visit = (row: unknown): void => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) return
    const record = row as { id?: unknown; config?: unknown; insert?: unknown }
    if (record.id === ROW_ID) {
      if (record.config === undefined) { found = undefined; return }
      if (record.config === null || typeof record.config !== 'object' || Array.isArray(record.config)) {
        throw new Error('The mcp-pengbao-data patch row does not carry a config object')
      }
      found = record.config as Record<string, unknown>
      return
    }
    if (Array.isArray(record.insert)) for (const entry of record.insert) visit(entry)
  }
  for (const patch of patches) visit(patch)
  return found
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
  const profileConfig = mcpRowConfig(await readIfPresent(profilePatch))
  const homeConfig = mcpRowConfig(await readIfPresent(homePatch))
  const effective = homeConfig ?? profileConfig
  const overlayPath = join(dshHome, OVERLAY_NAME)
  const text = pengbaoMcpOverlayText(lease, effective)
  if (await readIfPresent(overlayPath) === text) return overlayPath
  const temporary = `${overlayPath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, text, 'utf8')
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