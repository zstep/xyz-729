import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, readlink, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join, posix } from 'node:path'
import { promisify } from 'node:util'
import { requireDesktopPlatform } from '../../shared/desktop-platform'
import { PROFILE_USE_FILENAME } from '../../shared/profile-use'

const execFileAsync = promisify(execFile)
const OWNER_QUERY_TIMEOUT_MS = 5_000
const PID_RECORD = /^([1-9][0-9]*)\n?$/u
const PROCESS_START_TOLERANCE_MS = 1_000

export type ProfileUseLockState = 'absent' | 'exited' | 'reused' | 'active' | 'unrecognized'

type ProcessLookup =
  | { kind: 'found'; executable: string }
  | { kind: 'missing' }
  | { kind: 'unknown' }

type Ownership = boolean | undefined

const ownershipCache = new Map<string, Promise<Ownership>>()

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

function appExecutableNames(): Set<string> {
  const names = new Set<string>()
  const add = (path: string | undefined): void => {
    if (path === undefined) return
    const name = basename(path).toLowerCase()
    if (name) names.add(name)
  }
  add(process.execPath)
  try {
    if (requireDesktopPlatform(process.platform).nodeExecutable === 'helper') {
      // Keep in sync with shell/backend/electron-node-executable; profile modules must not import shell.
      const name = posix.basename(process.execPath)
      const contents = posix.dirname(posix.dirname(process.execPath))
      add(posix.join(contents, 'Frameworks', `${name} Helper.app`, 'Contents', 'MacOS', `${name} Helper`))
    }
  } catch { /* The helper path is optional on non-Electron runtimes. */ }
  return names
}

async function lookupProcess(pid: number): Promise<ProcessLookup> {
  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync('tasklist.exe', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
        encoding: 'utf8',
        timeout: OWNER_QUERY_TIMEOUT_MS,
        windowsHide: true,
        maxBuffer: 64 * 1024
      })
      for (const line of stdout.split(/\r?\n/u)) {
        const match = /^"([^"]+)","(\d+)",/u.exec(line)
        if (match?.[1] !== undefined && Number(match[2]) === pid) return { kind: 'found', executable: match[1] }
      }
      return { kind: 'missing' }
    } catch {
      return { kind: 'unknown' }
    }
  }
  if (process.platform === 'linux') {
    try {
      return { kind: 'found', executable: await readlink(`/proc/${String(pid)}/exe`) }
    } catch (error) {
      return errorCode(error) === 'ENOENT' ? { kind: 'missing' } : { kind: 'unknown' }
    }
  }
  try {
    const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', 'comm='], {
      encoding: 'utf8',
      timeout: OWNER_QUERY_TIMEOUT_MS,
      maxBuffer: 16 * 1024
    })
    const executable = stdout.trim().split(/\r?\n/u)[0]?.trim()
    return executable ? { kind: 'found', executable } : { kind: 'unknown' }
  } catch {
    return { kind: 'unknown' }
  }
}

async function queryOwnership(pid: number): Promise<Ownership> {
  const lookup = await lookupProcess(pid)
  if (lookup.kind === 'missing') return false
  if (lookup.kind === 'unknown') return undefined
  return appExecutableNames().has(basename(lookup.executable).toLowerCase())
}

/**
 * A recorded PID is only proof of the Profile owner when it still names this
 * application's executable. After an abrupt Host exit Windows can reuse the
 * PID for an unrelated process (for example svchost.exe); treating that PID as
 * live would permanently block the Profile.
 */
async function processOwnedByApp(pid: number, signature: string, fresh = false): Promise<Ownership> {
  const key = `${String(pid)}:${signature}`
  if (fresh) ownershipCache.delete(key)
  const cached = ownershipCache.get(key)
  if (cached !== undefined) return cached
  if (ownershipCache.size > 64) ownershipCache.clear()
  const pending = queryOwnership(pid)
  ownershipCache.set(key, pending)
  try {
    return await pending
  } catch (error) {
    ownershipCache.delete(key)
    throw error
  }
}

function probeProcess(pid: number): 'gone' | 'live' | 'unknown' {
  try {
    process.kill(pid, 0)
    return 'live'
  } catch (error) {
    const code = errorCode(error)
    if (code === 'ESRCH') return 'gone'
    // EPERM means the process exists but belongs to a more privileged user.
    return code === 'EPERM' ? 'live' : 'unknown'
  }
}

export interface ProfileUseLockInspection {
  state: ProfileUseLockState
  lockPath: string
  record?: string
}

/** Inspect the `.desktop-profile-use.lock` record without changing it. */
export async function inspectProfileUseLock(directory: string): Promise<ProfileUseLockInspection> {
  const lockPath = join(directory, `${PROFILE_USE_FILENAME}.lock`)
  let record: string
  let info: Awaited<ReturnType<typeof stat>>
  try {
    info = await stat(lockPath)
    record = await readFile(lockPath, 'utf8')
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return { state: 'absent', lockPath }
    return { state: 'unrecognized', lockPath }
  }
  const match = PID_RECORD.exec(record)
  const pid = match?.[1] === undefined ? undefined : Number(match[1])
  if (pid === undefined || !Number.isSafeInteger(pid) || pid > 2_147_483_647) {
    return { state: 'unrecognized', lockPath, record }
  }
  if (pid === process.pid) {
    // A lock file predating this process cannot belong to it; this process
    // itself can reuse a dead owner's PID after a restart.
    const startedAt = Date.now() - process.uptime() * 1000
    return { state: info.mtimeMs < startedAt - PROCESS_START_TOLERANCE_MS ? 'reused' : 'active', lockPath, record }
  }
  if (probeProcess(pid) === 'gone') return { state: 'exited', lockPath, record }
  const signature = `${String(info.mtimeMs)}:${String(info.size)}`
  const owned = await processOwnedByApp(pid, signature)
  if (owned === false) return { state: 'reused', lockPath, record }
  return { state: 'active', lockPath, record }
}

/**
 * Remove a Profile lease whose recorded PID was reused by another executable.
 * The claim file matches the upstream lock protocol so concurrent reclaimers
 * serialize, and the record is re-read before removal.
 */
export async function reclaimReusedProfileUseLock(directory: string): Promise<boolean> {
  const initial = await inspectProfileUseLock(directory)
  if (initial.state !== 'reused' || initial.record === undefined) return false
  const pidMatch = PID_RECORD.exec(initial.record)
  const pid = pidMatch?.[1] === undefined ? undefined : Number(pidMatch[1])
  if (pid === undefined) return false
  const info = await stat(initial.lockPath).catch(() => undefined)
  if (info === undefined) return false
  if (pid !== process.pid) await processOwnedByApp(pid, `${String(info.mtimeMs)}:${String(info.size)}`, true)
  const claim = `${initial.lockPath}.takeover-${createHash('sha256').update(initial.record).digest('hex').slice(0, 16)}`
  try {
    await writeFile(claim, `${String(process.pid)}\n`, { mode: 0o600, flag: 'wx' })
  } catch (error) {
    const code = errorCode(error)
    if (code === 'EEXIST' || code === 'EPERM') return false
    throw error
  }
  try {
    const current = await inspectProfileUseLock(directory)
    if (current.state !== 'reused' || current.record !== initial.record) return false
    try {
      await rm(initial.lockPath, { force: true })
      return true
    } catch {
      return false
    }
  } finally {
    // Best-effort cleanup of the short-lived claim; a failure here only leaves a stale claim.
    await rm(claim, { force: true }).catch(() => {})
  }
}