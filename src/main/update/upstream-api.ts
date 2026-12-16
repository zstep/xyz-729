import { createRequire } from 'node:module'
import type { AppUpdater } from 'electron-updater'

// electron-updater 6.8.9 exposes this executor at runtime but omits it from AppUpdater.d.ts.
// Keep the deep import and runtime assignment here when upgrading the locked dependency.
export type { CancellationToken } from 'builder-util-runtime'
export type { DownloadCallOptions } from 'builder-util-runtime/out/httpExecutor.js'
export { ElectronHttpExecutor } from 'electron-updater/out/electronHttpExecutor.js'

export type UpdaterVersion = AppUpdater['currentVersion']

let semverParse: ((version: string) => UpdaterVersion | null) | undefined

/**
 * Parse with the exact semver module electron-updater compares against.
 * AppUpdater checks `instanceof` SemVer, so a separately resolved copy cannot
 * be assigned to `currentVersion`.
 */
export function parseUpdaterVersion(version: string): UpdaterVersion | null {
  if (semverParse === undefined) {
    const require = createRequire(import.meta.url)
    const requireFromUpdater = createRequire(require.resolve('electron-updater/package.json'))
    const semver = requireFromUpdater('semver') as { parse?: (value: string) => UpdaterVersion | null }
    if (typeof semver.parse !== 'function') throw new Error('electron-updater semver parser is unavailable')
    semverParse = semver.parse.bind(semver)
  }
  return semverParse(version)
}

export function setUpdateHttpExecutor(updater: object, httpExecutor: object): void {
  Object.assign(updater, { httpExecutor })
}

/** AppUpdater types currentVersion readonly, but the JavaScript field is mutable. */
export function setUpdateCurrentVersion(updater: object, version: UpdaterVersion): void {
  Object.assign(updater, { currentVersion: version })
}
