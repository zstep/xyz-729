import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Scalar, stringify } from 'yaml'

export const BOT_MARKET_OVERLAY_NAME = 'pengbao-bot-market.patch.yml'
const ROW_ID = 'pengbao-desktop-bots'
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/desktop-bots$/u
const LOOPBACK_WORKSPACE_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/bot-workspace$/u
const SAFE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u

export interface PengbaoBotMarketOverlayLease {
  baseUrl: string
  capabilityToken: string
}

export interface PengbaoBotWorkspaceOverlayLease {
  baseUrl: string
  capabilityToken: string
}

function validLease(lease: PengbaoBotMarketOverlayLease): void {
  if (!lease || typeof lease.baseUrl !== 'string' || typeof lease.capabilityToken !== 'string' ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao bot market lease')
  }
  const match = LOOPBACK_BASE.exec(lease.baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error('Invalid Pengbao bot market lease')
}

function validWorkspaceLease(lease: PengbaoBotWorkspaceOverlayLease): void {
  if (!lease || typeof lease.baseUrl !== 'string' || typeof lease.capabilityToken !== 'string' ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao bot workspace lease')
  }
  const match = LOOPBACK_WORKSPACE_BASE.exec(lease.baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error('Invalid Pengbao bot workspace lease')
}

function jsExpr(expression: string): Scalar<string> {
  const node = new Scalar(expression)
  node.tag = '!!js'
  return node
}

/**
 * Compose the managed bot market overlay. The overlay carries only the
 * loopback gateway URL and its per-launch capability token; the account JWT
 * never leaves the main process. It replaces the bot row config, so the
 * desktop-owned bot root expressions are preserved here as well.
 */
export function pengbaoBotMarketOverlayText(
  lease: PengbaoBotMarketOverlayLease,
  workspaceLease?: PengbaoBotWorkspaceOverlayLease
): string {
  validLease(lease)
  if (workspaceLease !== undefined) validWorkspaceLease(workspaceLease)
  const patches = [{
    id: ROW_ID,
    config: {
      root: jsExpr("dshHomePath('desktop-bots')"),
      botRoot: jsExpr("dshHomePath('bot')"),
      catalogUrl: lease.baseUrl,
      marketBaseUrl: `${lease.baseUrl}/`,
      marketToken: lease.capabilityToken,
      ...(workspaceLease === undefined ? {} : {
        workspaceBaseUrl: workspaceLease.baseUrl,
        workspaceToken: workspaceLease.capabilityToken
      })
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

/** Atomically write the managed bot market overlay and return its path. */
export async function preparePengbaoBotMarketOverlay(
  dshHome: string,
  lease: PengbaoBotMarketOverlayLease,
  workspaceLease?: PengbaoBotWorkspaceOverlayLease
): Promise<string> {
  const overlayPath = join(dshHome, BOT_MARKET_OVERLAY_NAME)
  const text = pengbaoBotMarketOverlayText(lease, workspaceLease)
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

/** Withdraw the managed bot market overlay. */
export async function removePengbaoBotMarketOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, BOT_MARKET_OVERLAY_NAME), { force: true })
}
