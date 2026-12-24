import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { expect, it } from 'vitest'
import { ensureHostBundle } from '../host/host-bundle-helper'

it('mounts the real custom-scheme client with main-only credentials across restart and Safe Mode', async () => {
  await ensureHostBundle()
  const electron: unknown = createRequire(import.meta.url)('electron')
  if (typeof electron !== 'string') throw new Error('Electron executable required')
  // Windows Temp is exposed as an 8.3 short path (RUNNER~1); pass only the
  // long spelling to the Host so dsh-app-boot's profile prefixes match the
  // real paths Node resolves for profile and plugin modules.
  const root = realpathSync.native(resolve('.'))
  const temporary = realpathSync.native(await mkdtemp(join(tmpdir(), 'dsh-private-auth-ui-')))
  expect(root).toBe(realpathSync.native(root))
  expect(temporary).toBe(realpathSync.native(temporary))
  if (process.platform === 'win32') {
    expect(root).not.toMatch(/~\d/u)
    expect(temporary).not.toMatch(/~\d/u)
  }
  let passed = false
  try {
    await build({ entryPoints: [resolve('test/shell/private-auth-ui-electron-fixture.ts')],
      outfile: join(temporary, 'fixture.cjs'), bundle: true, platform: 'node', format: 'cjs', external: ['electron'], logLevel: 'silent' })
    const env: NodeJS.ProcessEnv = { ...process.env, DSH_AUTH_UI_ROOT: root, DSH_AUTH_UI_TEMP: temporary }
    delete env.ELECTRON_RUN_AS_NODE
    const result = spawnSync(electron, [join(temporary, 'fixture.cjs')], {
      cwd: temporary, env, encoding: 'utf8', timeout: 150_000, killSignal: 'SIGKILL', maxBuffer: 2_000_000
    })
    const evidence = result.stdout + '\n' + result.stderr
    expect(result.error, evidence).toBeUndefined()
    expect(result.status, evidence).toBe(0)
    for (const phase of ['normal', 'restart', 'safe', 'stale-generation-rejected', 'credential-rotation']) {
      expect(result.stdout, evidence).toContain('PASS ' + phase)
    }
    console.log(result.stdout.trim())
    passed = true
  } finally {
    if (passed) await rm(temporary, { recursive: true, force: true })
    else console.error('Private authentication native evidence retained at', temporary)
  }
}, 160_000)
