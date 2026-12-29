import { randomUUID } from 'node:crypto'
import { mkdir, open, readFile, stat, unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { KnoxMailError } from './errors.js'

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error?.code === 'EPERM'
  }
}

async function readLock(path) {
  try {
    const raw = await readFile(path, 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') return parsed
  } catch {
    // Fall through to the file's modification time.
  }
  try {
    const info = await stat(path)
    return { pid: 0, createdAt: info.mtimeMs, unreadable: true }
  } catch {
    return undefined
  }
}

/**
 * Serialize access to one Chromium persistent profile directory.
 * A second browser instance on the same user-data-dir would corrupt or fail to
 * start, so commands wait briefly and then fail with an actionable message.
 */
export async function acquireProfileLock(profileDir, options = {}) {
  const waitMs = options.waitMs ?? 15_000
  const staleMs = options.staleMs ?? 10 * 60 * 1000
  const lockPath = `${profileDir.replace(/[\\/]+$/u, '')}.lock`
  await mkdir(dirname(lockPath), { recursive: true })
  const token = randomUUID()
  const deadline = Date.now() + waitMs
  let lastError
  for (;;) {
    try {
      const handle = await open(lockPath, 'wx')
      try {
        await handle.writeFile(JSON.stringify({
          pid: process.pid,
          token,
          createdAt: Date.now(),
          profileDir
        }), 'utf8')
      } finally {
        await handle.close()
      }
      return {
        path: lockPath,
        async release() {
          try {
            const current = await readLock(lockPath)
            if (current?.token === token) await unlink(lockPath)
          } catch {
            // The lock is already gone; release is idempotent.
          }
        }
      }
    } catch (error) {
      lastError = error
      if (error?.code !== 'EEXIST') {
        throw new KnoxMailError('PROFILE_LOCK_FAILED', `无法创建邮箱配置目录锁：${error?.message ?? error}`, { cause: error })
      }
    }
    const current = await readLock(lockPath)
    if (current === undefined) continue
    const age = Date.now() - Number(current.createdAt ?? 0)
    const stale = age > staleMs || (!current.unreadable && !processAlive(Number(current.pid)))
    if (stale) {
      await unlink(lockPath).catch(() => {})
      continue
    }
    if (Date.now() >= deadline) {
      throw new KnoxMailError(
        'PROFILE_BUSY',
        '邮箱独立浏览器配置目录正被另一个登录窗口或命令占用。请等待其结束（例如关闭 auth login 打开的登录窗口）后重试。',
        { cause: lastError }
      )
    }
    await sleep(200)
  }
}
