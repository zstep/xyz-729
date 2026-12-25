import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { expect, it } from 'vitest'
import { ensureHostBundle } from '../host/host-bundle-helper'

interface Phase {
  name: string
  detail: unknown
}

interface Evidence {
  phases: Phase[]
  error?: string
  summary?: Record<string, unknown>
}

function evidenceOf(stdout: string): { evidence: Evidence; errors: string[] } | undefined {
  const line = stdout.split('\n').find(candidate => candidate.startsWith('E2E_EVIDENCE '))
  if (line === undefined) return undefined
  const parsed = JSON.parse(line.slice('E2E_EVIDENCE '.length)) as { evidence: Evidence; errors: string[] }
  return parsed
}

it('integrates the Bot mode shell, vendored DS-Bot UI and host-only runtime in the real Electron app', async () => {
  await ensureHostBundle()
  const electron: unknown = createRequire(import.meta.url)('electron')
  if (typeof electron !== 'string') throw new Error('Electron executable required')
  // Windows runners expose Temp as an 8.3 short path (RUNNER~1). dsh-app-boot's
  // profile resolution matches native real paths with startsWith, so every
  // directory handed to the Host must be the long spelling from the start.
  const root = realpathSync.native(resolve('.'))
  const temporary = realpathSync.native(await mkdtemp(join(tmpdir(), 'dsh-bot-mode-integration-')))
  expect(root).toBe(realpathSync.native(root))
  expect(temporary).toBe(realpathSync.native(temporary))
  if (process.platform === 'win32') {
    expect(root).not.toMatch(/~\d/u)
    expect(temporary).not.toMatch(/~\d/u)
  }
  let passed = false
  try {
    await build({
      entryPoints: [resolve('test/shell/bot-mode-integration-fixture.ts')],
      outfile: join(temporary, 'fixture.cjs'),
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
      logLevel: 'silent',
    })
    const reportPath = join(temporary, 'report.json')
    const env: NodeJS.ProcessEnv = { ...process.env, DSH_E2E_ROOT: root, DSH_E2E_TEMP: temporary, DSH_E2E_REPORT: reportPath }
    delete env.ELECTRON_RUN_AS_NODE
    const result = spawnSync(electron, [join(temporary, 'fixture.cjs')], {
      cwd: temporary,
      env,
      encoding: 'utf8',
      timeout: 240_000,
      killSignal: 'SIGKILL',
      maxBuffer: 8_000_000,
    })
    const output = result.stdout + '\n' + result.stderr
    expect(result.error, output).toBeUndefined()
    expect(result.status, output).toBe(0)
    expect(result.stdout, output).toContain('PASS bot-mode-integration')
    const report = JSON.parse(await readFile(reportPath, 'utf8')) as { evidence: Evidence; errors: string[]; second: { id: string } }
    expect(report.evidence.error, output).toBeUndefined()
    expect(report.errors, output).toEqual([])
    const names = report.evidence.phases.map(phase => phase.name)
    for (const phase of [
      'mode-tabs',
      'session-layout',
      'imagegen-layout',
      'imagegen-exclusion',
      'bot-mode',
      'bot-layout',
      'bot-details-closed',
      'bot-sessions',
      'main-bot-row',
      'main-bot-open',
      'details-layout',
      'details-drag',
      'main-bot-details',
      'details-closed',
      'details-reopened-layout',
      'helper-bot-row',
      'helper-bot-open',
      'bot-switch-back',
      'session-mode',
      'session-layout-restored',
      'mode-session-switch',
      'mode-bot-restore',
      'capabilities-list',
      'capability-approve',
      'capability-add',
      'capability-delete',
      'runtime-config',
      'bot-reentered-closed',
      'capabilities-modal',
      'bot-market',
      'market-return',
      'publish-entry',
      'publish-entry-return',
      'bot-capability-catalog',
      'bot-capability-off',
    ]) {
      expect(names, `missing phase ${phase}\n${output}`).toContain(phase)
    }
    console.log(result.stdout.trim())
    passed = true
  } finally {
    const keep = process.env.DSH_E2E_KEEP === '1'
    if (passed && !keep) await rm(temporary, { recursive: true, force: true })
    else console.error('Bot mode integration native evidence retained at', temporary)
  }
}, 260_000)
