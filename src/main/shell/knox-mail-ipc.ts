import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'
import type { KnoxMailIpcResult } from '../../shared/knox-mail'
import { resolveHostPluginState, type ResolvedHostPluginState } from '../profile/host-plugin-selection'
import { setHostPluginEnabled } from '../profile/host-plugin-state'

const MAX_OUTPUT_BYTES = 512 * 1024
const MAX_ERROR_TEXT = 400
export const KNOX_MAIL_HOST_PLUGIN = 'pengbao-desktop-knox-mail'

export interface KnoxMailCliResult {
  code: number | null
  stdout: string
  stderr: string
  timedOut?: boolean
  spawnError?: string
}

export type KnoxMailCliRunner = (
  args: readonly string[],
  options?: { timeoutMs?: number }
) => Promise<KnoxMailCliResult>

export interface NodeCliRunnerOptions {
  cliPath?: string
  resolveCli?: () => string
  nodePath?: string
  env?: NodeJS.ProcessEnv
  cwd?: string
  maxOutputBytes?: number
}

function safeText(value: unknown, max = MAX_ERROR_TEXT): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._~+/=-]+|KNOX_[A-Z0-9_]+=[^;\s]+|EP[0-9A-Z_]*=[^;\s]+)\b/gi, '[redacted]')
    .trim()
  if (text === '') return undefined
  return text.length > max ? `${text.slice(0, max)}...` : text
}

export function resolveKnoxMailCli(anchor: string | URL): string {
  const require = createRequire(anchor)
  return require.resolve('pengbao-desktop-knox-mail/cli')
}

/** Spawn the packaged Knox mail CLI without a shell and capture bounded JSON output. */
export function createNodeCliRunner(options: NodeCliRunnerOptions = {}): KnoxMailCliRunner {
  const maxOutputBytes = options.maxOutputBytes ?? MAX_OUTPUT_BYTES
  return async (args, runOptions = {}) => {
    let cliPath: string
    try {
      cliPath = options.cliPath ?? options.resolveCli?.() ?? resolveKnoxMailCli(import.meta.url)
    } catch (error) {
      return {
        code: null,
        stdout: '',
        stderr: '',
        spawnError: safeText(error instanceof Error ? error.message : String(error)) ?? 'Knox mail CLI is unavailable'
      }
    }
    const timeoutMs = runOptions.timeoutMs ?? 60_000
    return await new Promise<KnoxMailCliResult>(resolve => {
      let child
      try {
        child = spawn(options.nodePath ?? process.execPath, [cliPath, ...args], {
          cwd: options.cwd ?? homedir(),
          env: { ...(options.env ?? process.env), ELECTRON_RUN_AS_NODE: '1' },
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe']
        })
      } catch (error) {
        resolve({ code: null, stdout: '', stderr: '', spawnError: safeText(error instanceof Error ? error.message : String(error)) })
        return
      }
      const chunksOut: Buffer[] = []
      const chunksErr: Buffer[] = []
      let outBytes = 0
      let errBytes = 0
      let timedOut = false
      let settled = false
      const finish = (result: KnoxMailCliResult): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        resolve(result)
      }
      const timer = setTimeout(() => {
        timedOut = true
        try { child.kill() } catch { /* Process already exited. */ }
      }, timeoutMs)
      child.stdout?.on('data', (chunk: Buffer) => {
        if (outBytes >= maxOutputBytes) return
        const piece = chunk.byteLength > maxOutputBytes - outBytes ? chunk.subarray(0, maxOutputBytes - outBytes) : chunk
        chunksOut.push(piece)
        outBytes += piece.byteLength
      })
      child.stderr?.on('data', (chunk: Buffer) => {
        if (errBytes >= maxOutputBytes) return
        const piece = chunk.byteLength > maxOutputBytes - errBytes ? chunk.subarray(0, maxOutputBytes - errBytes) : chunk
        chunksErr.push(piece)
        errBytes += piece.byteLength
      })
      child.once('error', error => {
        finish({ code: null, stdout: '', stderr: '', spawnError: safeText(error.message) })
      })
      child.once('close', (code, signal) => {
        finish({
          code: typeof code === 'number' ? code : signal ? 1 : null,
          stdout: Buffer.concat(chunksOut, outBytes).toString('utf8'),
          stderr: Buffer.concat(chunksErr, errBytes).toString('utf8'),
          ...(timedOut ? { timedOut: true } : {})
        })
      })
    })
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseCliJson(stdout: string): Record<string, unknown> | undefined {
  const text = stdout.trim()
  if (text === '') return undefined
  try {
    const parsed: unknown = JSON.parse(text)
    return isPlainRecord(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

export interface KnoxMailIpcOptions {
  runCli: KnoxMailCliRunner
  /** Harness home whose desktop-host-plugins.json owns the host tool switch. */
  dshHome?: string | (() => string)
  resolveHostPluginState?: (dshHome: string, name: string) => Promise<ResolvedHostPluginState>
  setHostPluginEnabled?: (dshHome: string, name: string, enabled: boolean) => Promise<void>
}

export interface KnoxMailIpcHandler {
  handle(action: unknown, payload: unknown): Promise<KnoxMailIpcResult>
}

/** Validate one renderer request and launch the isolated CLI login/status command. */
export function createKnoxMailIpc(options: KnoxMailIpcOptions): KnoxMailIpcHandler {
  async function run(args: readonly string[], timeoutMs: number): Promise<KnoxMailIpcResult> {
    const result = await options.runCli(args, { timeoutMs })
    const parsed = parseCliJson(result.stdout)
    const parsedError = isPlainRecord(parsed?.error) ? parsed.error : undefined
    if (result.spawnError !== undefined) {
      return {
        ok: false,
        error: `Knox Mail 命令行组件不可用：${result.spawnError}`,
        code: 'KNOX_CLI_UNAVAILABLE'
      }
    }
    if (result.timedOut === true) {
      return {
        ok: false,
        error: '操作超时。登录需要在弹出的浏览器窗口中完成公司 SSO；请确认浏览器窗口未关闭后重试。',
        code: 'KNOX_TIMEOUT'
      }
    }
    if (parsed?.ok === true && result.code === 0) {
      const { ok: _ok, ...rest } = parsed
      return { ok: true, result: rest }
    }
    const message = safeText(parsedError?.message)
      ?? safeText(parsed?.message)
      ?? safeText(result.stderr)
      ?? safeText(result.stdout)
      ?? 'Knox Mail 操作失败。'
    const code = typeof parsedError?.code === 'string' && parsedError.code !== '' ? parsedError.code : undefined
    return {
      ok: false,
      error: message,
      ...(code === undefined ? {} : { code })
    }
  }

  const readHostPluginState = options.resolveHostPluginState ?? resolveHostPluginState
  const writeHostPluginEnabled = options.setHostPluginEnabled ?? setHostPluginEnabled

  function resolveHome(): string | undefined {
    const value = typeof options.dshHome === 'function' ? options.dshHome() : options.dshHome
    return typeof value === 'string' && value.trim() !== '' ? value : undefined
  }

  async function pluginStatus(): Promise<KnoxMailIpcResult> {
    const home = resolveHome()
    if (home === undefined) {
      return { ok: false, error: 'Knox Mail 宿主插件状态不可用。', code: 'KNOX_PLUGIN_STATE_UNAVAILABLE' }
    }
    try {
      return { ok: true, result: await readHostPluginState(home, KNOX_MAIL_HOST_PLUGIN) }
    } catch (error) {
      return {
        ok: false,
        error: safeText(error instanceof Error ? error.message : String(error)) ?? '读取 Knox Mail 开关状态失败。',
        code: 'KNOX_PLUGIN_STATE_ERROR'
      }
    }
  }

  async function setEnabled(payload: unknown): Promise<KnoxMailIpcResult> {
    if (!isPlainRecord(payload)) {
      return { ok: false, error: '参数格式不正确：需要 { enabled: boolean }。', code: 'KNOX_INVALID_PAYLOAD' }
    }
    const keys = Object.keys(payload)
    if (keys.length !== 1 || keys[0] !== 'enabled' || typeof payload.enabled !== 'boolean') {
      return { ok: false, error: '参数 enabled 必须是布尔值。', code: 'KNOX_INVALID_PAYLOAD' }
    }
    const home = resolveHome()
    if (home === undefined) {
      return { ok: false, error: 'Knox Mail 宿主插件状态不可用。', code: 'KNOX_PLUGIN_STATE_UNAVAILABLE' }
    }
    try {
      await writeHostPluginEnabled(home, KNOX_MAIL_HOST_PLUGIN, payload.enabled)
      const state = await readHostPluginState(home, KNOX_MAIL_HOST_PLUGIN)
      return { ok: true, result: { ...state, enabled: payload.enabled, restartRequired: true } }
    } catch (error) {
      return {
        ok: false,
        error: safeText(error instanceof Error ? error.message : String(error)) ?? '保存 Knox Mail 开关状态失败。',
        code: 'KNOX_PLUGIN_STATE_ERROR'
      }
    }
  }

  return {
    async handle(action: unknown, payload: unknown): Promise<KnoxMailIpcResult> {
      if (payload !== undefined && payload !== null && !isPlainRecord(payload)) {
        return { ok: false, error: '请求参数格式不正确。', code: 'KNOX_INVALID_PAYLOAD' }
      }
      if (action === 'status') return await run(['auth', 'status', '--json'], 120_000)
      if (action === 'login') return await run(['auth', 'login', '--json'], 600_000)
      if (action === 'plugin-status') return await pluginStatus()
      if (action === 'set-enabled') return await setEnabled(payload)
      return { ok: false, error: '不支持的 Knox Mail 操作。', code: 'KNOX_UNKNOWN_ACTION' }
    }
  }
}
