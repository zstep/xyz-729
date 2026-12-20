import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, win32 } from 'node:path'
import { profilePackageJsonPath } from '../recovery/plugin-recovery'

/**
 * Where the profile's packages are linked from, and why it has to be written
 * down.
 *
 * pnpm records the store it materialized `node_modules` from in
 * `.modules.yaml`, and refuses every later operation if the store it would use
 * now is a different one — `ERR_PNPM_UNEXPECTED_STORE`. That refusal is total:
 * not just installs, but uninstalls, updates and repairs, which is a plugin
 * system locked shut from the outside. A profile whose store sits inside
 * itself reaches that state the moment anything runs pnpm without saying so,
 * because the default store lives under the user's home instead.
 *
 * The desktop already writes the profile's `.npmrc`. Pinning the recorded
 * store there keeps the two accounts of the same fact from drifting apart.
 */

/** The store `node_modules` was linked from, as pnpm recorded it. */
export async function recordedStoreDir(profileDirectory: string): Promise<string | undefined> {
  try {
    const raw = await readFile(join(profileDirectory, 'node_modules', '.modules.yaml'), 'utf8')
    // pnpm writes this file as JSON-in-YAML, so the value arrives quoted and
    // comma-terminated; older layouts write it bare.
    const quoted = /^\s*"?storeDir"?\s*:\s*"([^"]+)"/mu.exec(raw)
    const bare = /^\s*"?storeDir"?\s*:\s*([^"\s][^,\n]*?)\s*,?\s*$/mu.exec(raw)
    const value = (quoted?.[1] ?? bare?.[1])?.trim()
    if (!value) return undefined
    // A double-quoted YAML scalar escapes backslashes; a Windows store path is
    // therefore written as `C:\\Users\\…`. The `.npmrc` this feeds is not YAML,
    // so the escape has to be removed or pnpm compares a doubled path.
    return quoted === null ? value : value.replace(/\\\\/gu, '\\')
  } catch {
    return undefined
  }
}

/** The store an `.npmrc` pins, if it pins one. */
export function configuredStoreDir(npmrc: string): string | undefined {
  const match = /^\s*store-dir\s*=\s*(.+?)\s*$/mu.exec(npmrc)
  const value = match?.[1]
  return value ? value : undefined
}

/**
 * An `.npmrc` that pins the store pnpm actually used.
 * @returns the text to write, or undefined when it already says so — callers
 * leave the file alone rather than rewriting it on every launch.
 */
export function pinStoreDir(npmrc: string, storeDir: string): string | undefined {
  const configured = configuredStoreDir(npmrc)
  if (configured === storeDir) return undefined
  const newline = npmrc.includes('\r\n') ? '\r\n' : '\n'
  // pnpm strips the trailing store version segment from what it records, so
  // the pinned value is the directory that contains it.
  const body = configured === undefined
    ? npmrc
    : npmrc.replace(/^\s*store-dir\s*=.*(?:\r?\n|$)/mu, '')
  const separator = body.length === 0 || body.endsWith('\n') ? '' : newline
  return `${body}${separator}store-dir=${storeDir}${newline}`
}

async function writeFileAtomically(path: string, contents: string): Promise<void> {
  const temporary = `${path}.pengbao-desktop-${process.pid}-${Date.now()}.tmp`
  try {
    await writeFile(temporary, contents, 'utf8')
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

/**
 * pnpm records the store including its version segment (`…/v10`); the setting
 * names the directory above it.
 */
export function storeDirSetting(recorded: string): string {
  if (!/[/\\]v\d+$/u.test(recorded)) return recorded
  // A Windows pnpm store recorded on another host still uses backslashes.
  return recorded.includes('\\') && !recorded.includes('/') ? win32.dirname(recorded) : dirname(recorded)
}

/**
 * Write the recorded store into the profile's `.npmrc`, so the next pnpm run
 * uses the store its `node_modules` was built from.
 *
 * Only what pnpm already recorded is written — this states an existing fact
 * rather than choosing a new store, and a profile that never installed
 * anything has nothing to state. Run before Harness starts, alongside the
 * other repairs, so the operations that follow can actually run.
 * @returns the pinned store, or undefined when nothing needed doing.
 */
export async function ensureStoreDirPinned(dshHome: string, profile = 'web'): Promise<string | undefined> {
  const profileDirectory = dirname(profilePackageJsonPath(dshHome, profile))
  const recorded = await recordedStoreDir(profileDirectory)
  if (recorded === undefined) return undefined

  const npmrcPath = join(profileDirectory, '.npmrc')
  let npmrc = ''
  try {
    npmrc = await readFile(npmrcPath, 'utf8')
  } catch {
    // A profile without an .npmrc still deserves the pin.
  }

  const expected = storeDirSetting(recorded)
  const pinned = pinStoreDir(npmrc, expected)
  if (pinned === undefined) return undefined

  try {
    await writeFileAtomically(npmrcPath, pinned)
    return expected
  } catch {
    return undefined
  }
}

/**
 * pnpm 10+ isolates its store by major version (`…/store/v10`); the older
 * content-addressed layout used `v3`.
 */
export function storeVersionSuffix(major: number): string {
  return major >= 10 ? `v${major}` : 'v3'
}

function majorOf(version: string | undefined): number | undefined {
  const major = version === undefined ? NaN : Number.parseInt(version, 10)
  return Number.isSafeInteger(major) && major > 0 ? major : undefined
}

/** The pnpm version `.modules.yaml` says produced the tree, if it says. */
export function recordedPackageManager(modulesYaml: string): string | undefined {
  return /^\s*"?packageManager"?\s*:\s*"pnpm@([^"]+)"/mu.exec(modulesYaml)?.[1]
}

/** Rewrite the two facts pnpm compares before treating `node_modules` as foreign. */
export function alignModulesYaml(
  modulesYaml: string,
  pnpmVersion: string,
  storeDir: string
): string | undefined {
  const manager = /^(\s*"?packageManager"?\s*:\s*")[^"]*(")/mu
  const stored = /^(\s*"?storeDir"?\s*:\s*")[^"]*(")/mu
  if (!manager.test(modulesYaml) || !stored.test(modulesYaml)) return undefined
  const escaped = storeDir.replace(/\\/gu, '\\\\')
  // Replacer functions: a store path may contain `$`, which a replacement
  // string would read as a capture reference.
  return modulesYaml
    .replace(manager, (_match, before: string, after: string) => `${before}pnpm@${pnpmVersion}${after}`)
    .replace(stored, (_match, before: string, after: string) => `${before}${escaped}${after}`)
}

/**
 * pnpm refuses a tree produced by a different major ("Aborted removal of
 * modules directory" or ERR_PNPM_UNEXPECTED_STORE) because the recorded
 * `packageManager` and the recorded versioned store both belong to the old
 * runtime. Profiles written by a user's global pnpm 11 are otherwise unusable
 * from the bundled pnpm 10 — every install, update and removal dies there.
 *
 * The v10+ layouts share the same isolated node_modules; only the metadata
 * names differ. Restate them for the bundled runtime so the existing tree is
 * accepted. Older (v3) layouts are left alone: their on-disk shape differs.
 * @returns the previous and aligned pnpm versions, or undefined when equal,
 * absent, or not safely alignable.
 */
export async function alignRecordedPnpm(
  dshHome: string,
  profile: string,
  pnpmVersion: string
): Promise<{ from: string; to: string } | undefined> {
  const bundledMajor = majorOf(pnpmVersion)
  if (bundledMajor === undefined) return undefined
  const profileDirectory = dirname(profilePackageJsonPath(dshHome, profile))
  const modulesPath = join(profileDirectory, 'node_modules', '.modules.yaml')
  let raw: string
  try {
    raw = await readFile(modulesPath, 'utf8')
  } catch {
    return undefined
  }
  const recorded = recordedPackageManager(raw)
  const recordedMajor = majorOf(recorded)
  if (recorded === undefined || recordedMajor === undefined || recordedMajor < 10) return undefined
  if (recordedMajor === bundledMajor) return undefined
  const recordedStore = await recordedStoreDir(profileDirectory)
  if (recordedStore === undefined || !/[/\\]v\d+$/u.test(recordedStore)) return undefined
  const base = storeDirSetting(recordedStore)
  const separator = base.includes('\\') ? '\\' : '/'
  const alignedStore = `${base}${separator}${storeVersionSuffix(bundledMajor)}`
  const aligned = alignModulesYaml(raw, pnpmVersion, alignedStore)
  if (aligned === undefined) return undefined
  try {
    await writeFileAtomically(modulesPath, aligned)
  } catch {
    return undefined
  }
  return { from: `pnpm@${recorded}`, to: `pnpm@${pnpmVersion}` }
}

/**
 * Whether a profile is about to meet ERR_PNPM_UNEXPECTED_STORE.
 * @returns a sentence naming the mismatch, or undefined when the two agree —
 * or when there is nothing recorded yet to disagree with.
 */
export async function inspectStoreConsistency(dshHome: string, profile = 'web'): Promise<string | undefined> {
  const profileDirectory = dirname(profilePackageJsonPath(dshHome, profile))
  const recorded = await recordedStoreDir(profileDirectory)
  if (recorded === undefined) return undefined

  let npmrc = ''
  try {
    npmrc = await readFile(join(profileDirectory, '.npmrc'), 'utf8')
  } catch {
    // No .npmrc pins nothing, which is exactly the drift being reported.
  }

  const configured = configuredStoreDir(npmrc)
  const expected = storeDirSetting(recorded)
  if (configured === expected) return undefined

  return configured === undefined
    ? `node_modules was linked from ${recorded}, which no .npmrc pins — pnpm will refuse to run here`
    : `node_modules was linked from ${recorded}, but .npmrc pins ${configured} — pnpm will refuse to run here`
}
