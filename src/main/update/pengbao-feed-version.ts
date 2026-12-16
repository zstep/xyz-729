import { desktopVersion } from '../../shared/desktop-version'

/**
 * Pengbao releases carry their fourth revision outside SemVer precedence:
 * `0.15.1+pengbao.10` is valid full SemVer but compares equal to `0.15.1`.
 * electron-updater uses strict three-part SemVer, so the generic feed encodes
 * the revision as a numeric prerelease (`0.15.1-pengbao.10`) and converts
 * back to the public `0.15.1.10` display form at the manager boundary.
 */
const PUBLIC_VERSION = /^(\d+\.\d+\.\d+)(?:\.([1-9]\d{0,8}))?$/
const FEED_VERSION = /^(\d+\.\d+\.\d+)-pengbao\.(0|[1-9]\d{0,8})$/

export function isPengbaoPublicVersion(value: string): boolean {
  return PUBLIC_VERSION.test(value)
}

/** Convert the packaged application version to the feed's comparable SemVer form. */
export function updaterVersionForApp(appVersion: string): string {
  const match = PUBLIC_VERSION.exec(desktopVersion(appVersion))
  if (!match) throw new Error('Invalid Pengbao application version')
  return `${match[1]}-pengbao.${match[2] ?? 0}`
}

/** Present a feed version as the public version; non-Pengbao versions pass through. */
export function displayFeedVersion(version: string): string {
  const match = FEED_VERSION.exec(version)
  const core = match?.[1]
  if (!match || !core) return desktopVersion(version)
  return match[2] === '0' ? core : `${core}.${match[2]}`
}