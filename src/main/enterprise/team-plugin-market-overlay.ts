import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Scalar, stringify } from 'yaml'

export const TEAM_PLUGIN_MARKET_OVERLAY_NAME = 'pengbao-team-plugins.patch.yml'
const ROW_ID = 'dsh-desktop-team-plugins'
const ROW_NAME = 'dsh-desktop-team-plugins'
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/desktop-plugins$/u
const SAFE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u

export interface PengbaoTeamPluginMarketOverlayLease {
  baseUrl: string
  capabilityToken: string
}

function validLease(lease: PengbaoTeamPluginMarketOverlayLease): void {
  if (!lease || typeof lease.baseUrl !== 'string' || typeof lease.capabilityToken !== 'string' ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao team plugin market lease')
  }
  const match = LOOPBACK_BASE.exec(lease.baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error('Invalid Pengbao team plugin market lease')
}

function jsExpr(expression: string): Scalar<string> {
  const node = new Scalar(expression)
  node.tag = '!!js'
  return node
}

export function pengbaoTeamPluginMarketOverlayText(lease: PengbaoTeamPluginMarketOverlayLease): string {
  validLease(lease)
  const patches = [{
    id: ROW_ID,
    name: ROW_NAME,
    config: {
      root: jsExpr("dshHomePath('desktop-team-plugins')"),
      catalogUrl: `${lease.baseUrl}/catalog`,
      marketBaseUrl: `${lease.baseUrl}/`,
      marketToken: lease.capabilityToken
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

export async function preparePengbaoTeamPluginMarketOverlay(
  dshHome: string,
  lease: PengbaoTeamPluginMarketOverlayLease
): Promise<string> {
  const overlayPath = join(dshHome, TEAM_PLUGIN_MARKET_OVERLAY_NAME)
  const text = pengbaoTeamPluginMarketOverlayText(lease)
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

export async function removePengbaoTeamPluginMarketOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, TEAM_PLUGIN_MARKET_OVERLAY_NAME), { force: true })
}
