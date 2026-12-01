import { appendFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { format } from 'node:util'

/**
 * Mirror console output to the per-account `logs/harness.log` that the desktop
 * menu reveals. Best-effort: a failed write must never disturb startup.
 */
export function installDesktopLogFile(path: string): () => void {
  let active = true
  const write = (level: string, args: readonly unknown[]): void => {
    if (!active) return
    let text: string
    try { text = format(...args) } catch { text = args.map(value => String(value)).join(' ') }
    const line = `${new Date().toISOString()} [${level}] ${text}\n`
    void mkdir(dirname(path), { recursive: true })
      .then(() => appendFile(path, line, 'utf8'))
      .catch(() => { /* Diagnostics are optional. */ })
  }
  const originals = { log: console.log, warn: console.warn, error: console.error }
  console.log = (...args: unknown[]) => { originals.log(...args); write('log', args) }
  console.warn = (...args: unknown[]) => { originals.warn(...args); write('warn', args) }
  console.error = (...args: unknown[]) => { originals.error(...args); write('error', args) }
  write('log', [`[desktop] log file opened at ${path}`])
  return () => {
    active = false
    console.log = originals.log
    console.warn = originals.warn
    console.error = originals.error
  }
}
