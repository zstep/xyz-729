import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { runInNewContext } from 'node:vm'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'

const workflow = parse(readFileSync('.github/workflows/release.yml', 'utf8'))
const { jobs } = workflow
function enabled(job, inputs = {}, results = {}, ref = 'refs/heads/main', event = 'workflow_dispatch') {
  const expression = jobs[job].if.replace(/needs\[['"]([^'"]+)['"]\]/g, (_, name) => `needs['${name}']`)
    .replace(/needs[.]([a-z0-9]+(?:-[a-z0-9]+)+)/g, (_, name) => `needs['${name}']`)
  return runInNewContext(expression, {
    github: { event_name: event, ref },
    inputs: { mode: 'development', target: 'all', version: '', ...inputs },
    needs: Object.fromEntries(['validate-dispatch', 'macos', 'windows-x64'].map(name =>
      [name, { result: results[name] ?? 'success' }])),
    always: () => true,
    cancelled: () => false,
    startsWith: (value, prefix) => value.startsWith(prefix)
  })
}
const step = name => jobs.publish.steps.find(item => item.name === name)

describe('official release publication recovery', () => {
  it('rejects invalid source runs and signed artifacts through the real validator', () => {
    const result = spawnSync('python3', ['test/release-publish-source.py'], { encoding: 'utf8', timeout: 15_000 })
    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(0)
  })

  it('reuses the existing publish job and never schedules build jobs', () => {
    for (const ref of ['refs/heads/main', 'refs/tags/v1.2.3']) {
      for (const job of ['macos', 'windows-x64']) {
        expect(enabled(job, { mode: 'publish' }, {}, ref)).toBe(false)
      }
      expect(enabled('publish', { mode: 'publish' }, { macos: 'skipped', 'windows-x64': 'skipped' }, ref)).toBe(true)
    }
    expect(enabled('publish', { mode: 'publish' }, { 'validate-dispatch': 'failure' })).toBe(false)
    expect(jobs.publish.needs).toContain('validate-dispatch')
    expect(step('Download verified artifacts from original run').with['artifact-ids']).toBe('${{ steps.source.outputs.artifact_ids }}')
    expect(jobs.publish.steps.filter(item => item.uses === 'actions/download-artifact@v4' && !item.with['artifact-ids'])
      .every(item => item.if === "inputs.mode != 'publish'")).toBe(true)
  })

  it('builds and publishes a dispatched formal release from a branch', () => {
    const input = { mode: 'release', target: 'all', version: '0.16.0.13' }
    expect(enabled('macos', input, {}, 'refs/heads/prod')).toBe(true)
    expect(enabled('windows-x64', input, {}, 'refs/heads/prod')).toBe(true)
    expect(enabled('publish', input, {}, 'refs/heads/prod')).toBe(true)
    expect(enabled('publish', input, { macos: 'failure' }, 'refs/heads/prod')).toBe(false)
    expect(enabled('publish', input, { 'windows-x64': 'failure' }, 'refs/heads/prod')).toBe(false)
    expect(enabled('publish', { ...input, target: 'macos' }, {}, 'refs/heads/prod')).toBe(false)
    expect(enabled('publish', { ...input, version: '' }, {}, 'refs/heads/prod')).toBe(false)
    expect(enabled('macos', { ...input, target: 'windows' }, {}, 'refs/heads/prod')).toBe(false)
    expect(enabled('windows-x64', { ...input, target: 'macos' }, {}, 'refs/heads/prod')).toBe(false)
    expect(enabled('publish', { mode: 'publish', target: 'all', version: 'v0.16.0.13' }, {}, 'refs/heads/prod')).toBe(true)
  })

  it.each(['development', 'signed'])('preserves native scheduling for %s', mode => {
    for (const target of ['all', 'macos', 'windows']) {
      expect(enabled('macos', { mode, target })).toBe(target !== 'windows')
      expect(enabled('windows-x64', { mode, target })).toBe(target !== 'macos')
      expect(enabled('publish', { mode, target })).toBe(false)
    }
    expect(enabled('publish', { mode }, {}, 'refs/tags/v1.2.3', 'push')).toBe(true)
    expect(enabled('publish', { mode }, { macos: 'failure' }, 'refs/tags/v1.2.3', 'push')).toBe(false)
    expect(enabled('publish', { mode }, { 'windows-x64': 'failure' }, 'refs/tags/v1.2.3', 'push')).toBe(false)
    expect(enabled('windows-x64', { mode }, {}, 'refs/pull/1/merge', 'pull_request')).toBe(true)
  })

  it('requires successful platform builds for tag publication', () => {
    expect(jobs['publish-prerelease']).toBeUndefined()
    expect(jobs['publish-signed-test']).toBeUndefined()
    expect(jobs['sign-windows']).toBeUndefined()
    for (const result of ['failure', 'cancelled', 'skipped']) {
      expect(enabled('publish', {}, { macos: result }, 'refs/tags/v1.2.3', 'push')).toBe(false)
      expect(enabled('publish', {}, { 'windows-x64': result }, 'refs/tags/v1.2.3', 'push')).toBe(false)
    }
    expect(jobs.publish.needs).toEqual(['validate-dispatch', 'macos', 'windows-x64'])
  })

  it('validates the five-field form for every operation and rejects mismatched inputs', () => {
    const script = jobs['validate-dispatch'].steps.find(item => item.name === 'Validate workflow_dispatch inputs').run
    const validate = overrides => spawnSync('bash', ['-c', script], { env: {
      ...process.env, MODE: 'publish', TARGET: 'all', VERSION: 'v1.2.3', SOURCE_RUN_ID: '42',
      CHECKS: 'standard', ...overrides
    }, encoding: 'utf8' }).status
    expect(validate({})).toBe(0)
    for (const input of [{ TARGET: 'windows' }, { VERSION: 'main' }, { SOURCE_RUN_ID: '' },
      { SOURCE_RUN_ID: '0' }, { VERSION: '1.2.3' }, { CHECKS: 'invalid' }, { MODE: 'unknown' },
      { MODE: 'prerelease' }, { MODE: 'resign' }]) expect(validate(input)).toBe(1)
    expect(validate({ MODE: 'development', VERSION: '', SOURCE_RUN_ID: '' })).toBe(0)
    expect(validate({ MODE: 'development' })).toBe(1)
    for (const mode of ['signed']) {
      expect(validate({ MODE: mode, VERSION: '1.2.3-test.1', SOURCE_RUN_ID: '' })).toBe(0)
      expect(validate({ MODE: mode, VERSION: '', SOURCE_RUN_ID: '' })).toBe(1)
      expect(validate({ MODE: mode, SOURCE_RUN_ID: '' })).toBe(1)
      expect(validate({ MODE: mode, VERSION: '1.2.3' })).toBe(1)
      expect(validate({ MODE: mode, VERSION: '1.2.3-test.1', SOURCE_RUN_ID: '42' })).toBe(1)
    }
    expect(validate({ MODE: 'release', VERSION: '0.16.0.13', TARGET: 'all', SOURCE_RUN_ID: '' })).toBe(0)
    expect(validate({ MODE: 'release', VERSION: 'v0.16.0.13', TARGET: 'all', SOURCE_RUN_ID: '' })).toBe(1)
    expect(validate({ MODE: 'release', VERSION: '0.16.0.13', TARGET: 'windows', SOURCE_RUN_ID: '' })).toBe(1)
    expect(validate({ MODE: 'release', VERSION: '0.16.0.13', TARGET: 'all', SOURCE_RUN_ID: '42' })).toBe(1)
    expect(validate({ CHECKS: 'extended' })).toBe(0)
  })

  it('binds release consumers to validated identity and mirrors only to OSS', () => {
    expect(jobs.publish.env.RELEASE_TAG).toContain('inputs.version')
    for (const item of jobs.publish.steps) expect(item.env?.RELEASE_TAG).toBeUndefined()
    expect(step('Verify release assets before publication').run).toContain('RELEASE_TAG#v')
    expect(step('Validate OSS credentials').run).toContain('Missing OSS_ACCESS_KEY_ID')
    expect(step('Mirror release assets to OSS').run).toContain('mirror-to-oss.py')
    expect(step('Mirror release assets to OSS').run).not.toContain('GITHUB_REF_NAME')
    const index = name => jobs.publish.steps.findIndex(item => item.name === name)
    expect(index('Verify release assets before publication')).toBeGreaterThanOrEqual(0)
    expect(index('Validate OSS credentials')).toBeGreaterThan(index('Verify release assets before publication'))
    expect(index('Mirror release assets to OSS')).toBeGreaterThan(index('Validate OSS credentials'))
    for (const removed of ['Wait for Feishu release confirmation', 'Inject approved popup notes into update feeds',
      'Recheck immutable source after human approval', 'Create or update release', 'Mirror release assets to ModelScope',
      'Configure initial 5% rollout on crash service']) {
      expect(step(removed)).toBeUndefined()
    }
    expect(jobs.publish.permissions.contents).toBe('read')
  })
})
