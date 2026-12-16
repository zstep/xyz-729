import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** A packaged development build must never replace itself with a production installer. */
export function isDevelopmentChannel(appPath: string): boolean {
  try {
    const metadata: unknown = JSON.parse(readFileSync(join(appPath, 'package.json'), 'utf8'))
    return typeof metadata === 'object' && metadata !== null &&
      (metadata as Record<string, unknown>).dshDesktopChannel === 'development'
  } catch {
    return true
  }
}