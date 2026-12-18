import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Scalar, stringify } from 'yaml'

const OVERLAY_NAME = 'pengbao-workbench-market.patch.yml'
const ROW_ID = 'dsh-desktop-workbenches'
const ROW_NAME = 'dsh-desktop-workbenches'
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/desktop-workbenches$/u
const SAFE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u

export interface PengbaoWorkbenchMarketOverlayLease {
  baseUrl: string
  capabilityToken: string
}

function validLease(lease: PengbaoWorkbenchMarketOverlayLease): void {
  if (!lease || typeof lease.baseUrl !== 'string' || typeof lease.capabilityToken !== 'string' ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao workbench market lease')
  }
  const match = LOOPBACK_BASE.exec(lease.baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error('Invalid Pengbao workbench market lease')
}

function jsExpr(expression: string): Scalar<string> {
  const node = new Scalar(expression)
  node.tag = '!!js'
  return node
}

/**
 * Compose the managed workbench market overlay. The overlay carries only the
 * loopback gateway URL and its per-launch capability token; the account JWT
 * never leaves the main process. It replaces the workbench row config, so the
 * desktop-owned root expression is preserved here as well.
 */
export function pengbaoWorkbenchMarketOverlayText(lease: PengbaoWorkbenchMarketOverlayLease): string {
  validLease(lease)
  const patches = [{
    id: ROW_ID,
    name: ROW_NAME,
    config: {
      root: jsExpr("dshHomePath('desktop-workbenches')"),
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

/** Atomically write the managed workbench market overlay and return its path. */
export async function preparePengbaoWorkbenchMarketOverlay(
  dshHome: string,
  lease: PengbaoWorkbenchMarketOverlayLease
): Promise<string> {
  const overlayPath = join(dshHome, OVERLAY_NAME)
  const text = pengbaoWorkbenchMarketOverlayText(lease)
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

/** Withdraw the managed workbench market overlay. */
export async function removePengbaoWorkbenchMarketOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, OVERLAY_NAME), { force: true })
}