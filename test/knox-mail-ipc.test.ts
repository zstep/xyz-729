import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKnoxMailIpc, createNodeCliRunner, KNOX_MAIL_HOST_PLUGIN, resolveKnoxMailCli } from '../src/main/shell/knox-mail-ipc'

const homes: string[] = []
afterEach(async () => {
  await Promise.all(homes.splice(0).map(home => rm(home, { recursive: true, force: true })))
})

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
      runCli: async () => ({ code: 1, stdout: '', stderr: '错误：Knox Mail 登录超时 KNOX_K8S=secret-token' })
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

  it('reads and writes the host plugin switch via plugin-status and set-enabled with strict validation', async () => {
    const home = await mkdtemp(join(tmpdir(), 'knox-mail-ipc-'))
    homes.push(home)
    const runCli = vi.fn(async () => ({ code: 0, stdout: '{"ok":true}', stderr: '' }))
    const ipc = createKnoxMailIpc({ runCli, dshHome: home })

    expect(await ipc.handle('plugin-status', {})).toEqual({
      ok: true,
      result: { enabled: true, effectiveSource: 'host', effectiveEnabled: true }
    })
    expect(await ipc.handle('set-enabled', { enabled: false })).toEqual({
      ok: true,
      result: {
        enabled: false,
        effectiveSource: 'disabled',
        effectiveEnabled: false,
        reason: 'host-disabled',
        restartRequired: true
      }
    })
    expect(JSON.parse(await readFile(join(home, 'desktop-host-plugins.json'), 'utf8'))).toEqual({
      version: 1,
      disabled: [KNOX_MAIL_HOST_PLUGIN]
    })
    expect(await ipc.handle('plugin-status', {})).toEqual({
      ok: true,
      result: { enabled: false, effectiveSource: 'disabled', effectiveEnabled: false, reason: 'host-disabled' }
    })
    expect(await ipc.handle('set-enabled', { enabled: true })).toMatchObject({
      ok: true,
      result: { enabled: true, effectiveSource: 'host', effectiveEnabled: true, restartRequired: true }
    })
    expect(runCli).not.toHaveBeenCalled()

    for (const invalid of [undefined, null, {}, { enabled: 'false' }, { enabled: 1 }, { enabled: true, extra: 1 }, 'enabled']) {
      expect(await ipc.handle('set-enabled', invalid), JSON.stringify(invalid)).toMatchObject({
        ok: false,
        code: 'KNOX_INVALID_PAYLOAD'
      })
    }
    expect(await ipc.handle('plugin-status', 'bad')).toMatchObject({ ok: false, code: 'KNOX_INVALID_PAYLOAD' })
    expect(JSON.parse(await readFile(join(home, 'desktop-host-plugins.json'), 'utf8'))).toEqual({
      version: 1,
      disabled: []
    })
  })

  it('returns structured plugin state failures without mutating state', async () => {
    const missingHome = createKnoxMailIpc({ runCli: async () => ({ code: 0, stdout: '{"ok":true}', stderr: '' }) })
    expect(await missingHome.handle('plugin-status', {})).toMatchObject({ ok: false, code: 'KNOX_PLUGIN_STATE_UNAVAILABLE' })
    expect(await missingHome.handle('set-enabled', { enabled: false })).toMatchObject({ ok: false, code: 'KNOX_PLUGIN_STATE_UNAVAILABLE' })

    const failing = createKnoxMailIpc({
      runCli: async () => ({ code: 0, stdout: '{"ok":true}', stderr: '' }),
      dshHome: 'C:/unused',
      resolveHostPluginState: async () => { throw new Error('state corrupt') },
      setHostPluginEnabled: async () => { throw new Error('write failed') }
    })
    expect(await failing.handle('plugin-status', {})).toMatchObject({ ok: false, code: 'KNOX_PLUGIN_STATE_ERROR', error: 'state corrupt' })
    expect(await failing.handle('set-enabled', { enabled: false })).toMatchObject({ ok: false, code: 'KNOX_PLUGIN_STATE_ERROR', error: 'write failed' })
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
