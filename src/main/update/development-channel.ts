import { readFileSync } from 'node:fs'
import { join } from 'node:path'

function readPackageMetadata(appPath: string): Record<string, unknown> | undefined {
  try {
    const metadata: unknown = JSON.parse(readFileSync(join(appPath, 'package.json'), 'utf8'))
    return typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata)
      ? metadata as Record<string, unknown>
      : undefined
  } catch {
    return undefined
  }
}

function readChannel(appPath: string): unknown {
  return readPackageMetadata(appPath)?.dshDesktopChannel
}

/** A packaged development build must never replace itself with a production installer. */
export function isDevelopmentChannel(appPath: string): boolean {
  const metadata = readPackageMetadata(appPath)
  return metadata === undefined || metadata.dshDesktopChannel === 'development'
}

/**
 * Unsigned public download builds keep production identity but cannot self-update
 * through Squirrel.Mac. Windows download builds continue to auto-update.
 */
export function isDownloadChannel(appPath: string): boolean {
  try {
    return readChannel(appPath) === 'download'
  } catch {
    return false
  }
}

/**
 * macOS auto-updates need packaged update configuration; built-but-unconfigured
 * builds stay on the website download page. Present invalid metadata is left to
 * the update check so it still fails closed instead of silently falling back.
 */
export function hasDesktopUpdateConfig(appPath: string): boolean {
  const metadata = readPackageMetadata(appPath)
  return metadata !== undefined && metadata.dshDesktopUpdates !== undefined
}