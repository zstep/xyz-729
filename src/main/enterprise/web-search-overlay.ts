import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stringify } from 'yaml'

export const WEB_SEARCH_OVERLAY_NAME = 'pengbao-web-search.patch.yml'
export const WEB_SEARCH_PROVIDER_ROW_ID = 'pengbao-desktop-web-search'
export const WEB_SEARCH_PROVIDER_ID = 'pengbao-web-search'
export const WEB_SEARCH_FETCH_PROVIDER_ID = 'pengbao-web-fetch'
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/desktop-web-search$/u
const SAFE_TOKEN = /^[A-Za-z0-9_-]{32,512}$/u

export interface PengbaoWebSearchOverlayLease {
  baseUrl: string
  capabilityToken: string
}

function validLease(lease: PengbaoWebSearchOverlayLease): void {
  if (!lease || typeof lease.baseUrl !== 'string' || typeof lease.capabilityToken !== 'string' ||
    !SAFE_TOKEN.test(lease.capabilityToken)) {
    throw new Error('Invalid Pengbao web search lease')
  }
  const match = LOOPBACK_BASE.exec(lease.baseUrl)
  const port = match ? Number(match[1]) : 0
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) throw new Error('Invalid Pengbao web search lease')
}

/**
 * Compose the managed web search overlay. It pins Harness's web service to the
 * desktop providers and carries only the loopback gateway URL and per-launch
 * capability token to the provider plugin; the account JWT never leaves the
 * main process. Built-in provider rows stay mounted as a manual fallback.
 */
export function pengbaoWebSearchOverlayText(lease: PengbaoWebSearchOverlayLease): string {
  validLease(lease)
  const patches = [
    {
      id: 'web',
      config: {
        searchProvider: WEB_SEARCH_PROVIDER_ID,
        fetchProvider: WEB_SEARCH_FETCH_PROVIDER_ID
      }
    },
    {
      id: WEB_SEARCH_PROVIDER_ROW_ID,
      config: {
        baseUrl: lease.baseUrl,
        capabilityToken: lease.capabilityToken
      }
    }
  ]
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

/** Atomically write the managed web search overlay and return its path. */
export async function preparePengbaoWebSearchOverlay(
  dshHome: string,
  lease: PengbaoWebSearchOverlayLease
): Promise<string> {
  const overlayPath = join(dshHome, WEB_SEARCH_OVERLAY_NAME)
  const text = pengbaoWebSearchOverlayText(lease)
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

/** Withdraw the managed web search overlay. */
export async function removePengbaoWebSearchOverlay(dshHome: string): Promise<void> {
  await rm(join(dshHome, WEB_SEARCH_OVERLAY_NAME), { force: true })
}