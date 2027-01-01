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

interface Report {
  evidence: Evidence
  errors: string[]
  fixture: {
    pageUpdates: number
    pageVersions: Record<string, { versionId: string, revision: number, url: string }>
    notifications: number
    approvalRequests: number
    externalApprovalSubmits: number
    externalApprovalGets: number
    cloudUses: number
    cloudTemplateUses: number
    cloudUpgrades: number
    cloudGrants: number
    cloudFavorites: string[]
  }
}

function evidenceOf(stdout: string): Report | undefined {
  const line = stdout.split('\n').find(candidate => candidate.startsWith('E2E_EVIDENCE '))
  if (line === undefined) return undefined
  return JSON.parse(line.slice('E2E_EVIDENCE '.length)) as Report
}

const REQUIRED_PHASES = [
  'boot',
  'main-bot-pinned',
  'single-create',
  'work-panel-open',
  'selection-cancel',
  'selection-extract-save',
  'market-recommendation-use',
  'market-template-use',
  'market-personal-update',
  'market-grant',
  'cloud-task-approval',
  'market-return',
  'device-task-approve',
  'device-task-denied',
  'device-task-expired',
  'external-approval-click',
  'session-switch'
]

it('runtime-integrates work-team creation, selection extraction, market and tasks in real Electron at 1280 and 1024', async () => {
  await ensureHostBundle()
  const electron: unknown = createRequire(import.meta.url)('electron')
  if (typeof electron !== 'string') throw new Error('Electron executable required')
  const root = realpathSync.native(resolve('.'))
  const fixtureDir = realpathSync.native(await mkdtemp(join(tmpdir(), 'dsh-workteam-integration-')))
  const fixtureEntry = join(fixtureDir, 'fixture.cjs')
  let passed = false
  try {
    await build({
      entryPoints: [resolve('test/shell/workteam-integration-fixture.ts')],
      outfile: fixtureEntry,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      external: ['electron'],
      logLevel: 'silent'
    })
    for (const [width, height] of [[1280, 800], [1024, 720]] as const) {
      const temporary = realpathSync.native(await mkdtemp(join(tmpdir(), `dsh-workteam-e2e-${width}-`)))
      const reportPath = join(temporary, 'report.json')
      try {
        const env: NodeJS.ProcessEnv = {
          ...process.env,
          DSH_E2E_ROOT: root,
          DSH_E2E_TEMP: temporary,
          DSH_E2E_REPORT: reportPath,
          DSH_E2E_WINDOW_WIDTH: String(width),
          DSH_E2E_WINDOW_HEIGHT: String(height)
        }
        delete env.ELECTRON_RUN_AS_NODE
        const result = spawnSync(electron, [fixtureEntry], {
          cwd: temporary,
          env,
          encoding: 'utf8',
          timeout: 600_000,
          killSignal: 'SIGKILL',
          maxBuffer: 12_000_000
        })
        const output = result.stdout + '\n' + result.stderr
        expect(result.error, output).toBeUndefined()
        expect(result.status, output).toBe(0)
        expect(result.stdout, output).toContain('PASS workteam-integration')
        const report = JSON.parse(await readFile(reportPath, 'utf8')) as Report
        expect(report.evidence.error, output).toBeUndefined()
        expect(report.errors, output).toEqual([])
        const names = report.evidence.phases.map(phase => phase.name)
        for (const phase of REQUIRED_PHASES) {
          expect(names, `missing phase ${phase} at ${width}px\n${output}`).toContain(phase)
        }
        expect(report.evidence.summary).toMatchObject({ width })
        expect(Number(report.evidence.summary?.height)).toBeGreaterThan(0)
        expect(Number(report.evidence.summary?.height)).toBeLessThanOrEqual(height)
        // The approved device task updated the bound page once; denial and expiry never wrote.
        expect(report.fixture.pageUpdates).toBe(1)
        expect(report.fixture.pageVersions['page-e2e']).toMatchObject({ versionId: 'v2', revision: 2, url: 'https://pages.example/page-e2e' })
        expect(report.fixture.pageVersions['page-denied']).toMatchObject({ versionId: 'v1', revision: 1 })
        expect(report.fixture.notifications).toBeGreaterThanOrEqual(1)
        expect(report.fixture.approvalRequests).toBeGreaterThanOrEqual(1)
        expect(report.fixture.externalApprovalSubmits).toBe(1)
        expect(report.fixture.externalApprovalGets).toBeGreaterThanOrEqual(1)
        const externalPhase = report.evidence.phases.find(phase => phase.name === 'external-approval-click')
        expect(externalPhase?.detail).toMatchObject({
          url: 'https://data.ecombus.net/report-approvals?approval_id=appr_external_1&draft_id=draft_external_1'
        })
        expect(report.fixture.cloudUses).toBe(1)
        expect(report.fixture.cloudTemplateUses).toBe(1)
        expect(report.fixture.cloudUpgrades).toBe(1)
        expect(report.fixture.cloudGrants).toBe(0)
        expect(report.fixture.cloudFavorites).toContain('bot-rec')
        console.log(`workteam e2e ${width}x${height}:`, JSON.stringify(report.fixture))
      } finally {
        if (passed || process.env.DSH_E2E_KEEP !== '1') await rm(temporary, { recursive: true, force: true })
      }
    }
    passed = true
  } finally {
    if (passed && process.env.DSH_E2E_KEEP !== '1') await rm(fixtureDir, { recursive: true, force: true })
    else console.error('Work-team integration native evidence retained at', fixtureDir)
  }
}, 1_200_000)
