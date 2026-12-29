import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createKnoxMailIpc, createNodeCliRunner, resolveKnoxMailCli } from '../src/main/shell/knox-mail-ipc'

describe('Knox mail main-process IPC', () => {
  it('runs status/login through the CLI JSON contract and validates actions', async () => {
    const calls: { args: readonly string[], timeoutMs?: number }[] = []
    const runCli = vi.fn(async (args: readonly string[], options?: { timeoutMs?: number }) => {
      calls.push({ args, timeoutMs: options?.timeoutMs })
      if (args[1] === 'login') {
        return { code: 0, stdout: '{"ok":true,"loggedIn":true,"email":"me@samsung.net"}\n', stderr: '' }
      }
      return { code: 0, stdout: JSON.stringify({ ok: true, loggedIn: false, reason: 'profile_missing', profilePath: '/home/.pengbao/knox-mail/profile' }), stderr: '' }
    })
    const ipc = createKnoxMailIpc({ runCli })

    const status = await ipc.handle('status', {})
    expect(status).toEqual({ ok: true, result: { loggedIn: false, reason: 'profile_missing', profilePath: '/home/.pengbao/knox-mail/profile' } })
    expect(calls[0]).toEqual({ args: ['auth', 'status', '--json'], timeoutMs: 120_000 })

    const login = await ipc.handle('login', undefined)
    expect(login).toEqual({ ok: true, result: { loggedIn: true, email: 'me@samsung.net' } })
    expect(calls[1]).toEqual({ args: ['auth', 'login', '--json'], timeoutMs: 600_000 })

    expect(await ipc.handle('list', {})).toMatchObject({ ok: false, code: 'KNOX_UNKNOWN_ACTION' })
    expect(await ipc.handle('status', 'bad')).toMatchObject({ ok: false, code: 'KNOX_INVALID_PAYLOAD' })
    expect(await ipc.handle('status', [1])).toMatchObject({ ok: false, code: 'KNOX_INVALID_PAYLOAD' })
  })

  it('returns structured failures with safe messages for CLI errors, timeouts and missing CLI', async () => {
    const authFailure = createKnoxMailIpc({
      runCli: async () => ({
        code: 1,
        stdout: JSON.stringify({ ok: false, error: { code: 'KNOX_AUTH_REQUIRED', message: '登录已失效，请运行 knox-mail auth login' } }),
        stderr: ''
      })
    })
    expect(await authFailure.handle('status', {})).toEqual({
      ok: false,
      code: 'KNOX_AUTH_REQUIRED',
      error: '登录已失效，请运行 knox-mail auth login'
    })

    const stderrFailure = createKnoxMailIpc({
      runCli: async () => ({ code: 1, stdout: '', stderr: '错误：Knox Portal 登录超时 KNOX_K8S=secret-token' })
    })
    const stderrResult = await stderrFailure.handle('login', {})
    expect(stderrResult).toMatchObject({ ok: false })
    expect(stderrResult.error).not.toContain('secret-token')

    const timedOut = createKnoxMailIpc({ runCli: async () => ({ code: null, stdout: '', stderr: '', timedOut: true }) })
    expect(await timedOut.handle('login', {})).toMatchObject({ ok: false, code: 'KNOX_TIMEOUT' })

    const missing = createKnoxMailIpc({
      runCli: async () => ({ code: null, stdout: '', stderr: '', spawnError: 'Cannot find module' })
    })
    expect(await missing.handle('status', {})).toMatchObject({ ok: false, code: 'KNOX_CLI_UNAVAILABLE' })
  })

  it('resolves the bundled CLI entry and spawns it without a shell', async () => {
    const anchor = join(process.cwd(), 'package.json')
    const cliPath = resolveKnoxMailCli(anchor)
    expect(cliPath.replace(/\\/g, '/')).toMatch(/pengbao-desktop-knox-mail\/bin\/knox-mail\.mjs$/u)
    const require = createRequire(anchor)
    expect(require.resolve('pengbao-desktop-knox-mail/cli')).toBe(cliPath)

    const runner = createNodeCliRunner({ resolveCli: () => cliPath })
    const result = await runner(['--version'], { timeoutMs: 20_000 })
    expect(result.spawnError).toBeUndefined()
    expect(result.code).toBe(0)
    expect(result.stdout.trim()).toBe('knox-mail 0.1.0')
  })

  it('reports a clear error when the CLI cannot be resolved', async () => {
    const runner = createNodeCliRunner({ resolveCli: () => { throw new Error('missing cli') } })
    const result = await runner(['--version'])
    expect(result.code).toBeNull()
    expect(result.spawnError).toContain('missing cli')
  })
})
