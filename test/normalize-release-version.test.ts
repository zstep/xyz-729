import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  applyReleaseVersion,
  normalizeReleaseVersion
} from '../scripts/release/normalize-release-version.mjs'

const roots: string[] = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

describe('normalizeReleaseVersion', () => {
  it('maps the public client revision onto valid npm SemVer build metadata', () => {
    expect(normalizeReleaseVersion('v0.13.2.15')).toBe('0.13.2+pengbao.15')
    expect(normalizeReleaseVersion('0.13.3.1')).toBe('0.13.3+pengbao.1')
    expect(normalizeReleaseVersion('v0.13.2')).toBe('0.13.2')
    expect(normalizeReleaseVersion('0.13.0-test.4')).toBe('0.13.0-test.4')
  })

  it('rejects versions that do not carry a semver core', () => {
    for (const value of ['latest', 'v0.13', '0.13.2.0', 'v1.2.3.']) {
      expect(() => normalizeReleaseVersion(value)).toThrow('Release version must be')
    }
  })

  it('rewrites package and lockfile versions without invoking npm', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'dsh-release-version-'))
    roots.push(root)
    await writeFile(path.join(root, 'package.json'), `${JSON.stringify({ name: 'fixture', version: '0.13.2+pengbao.14' }, null, 2)}\n`)
    await writeFile(path.join(root, 'package-lock.json'), `${JSON.stringify({
      name: 'fixture',
      version: '0.13.2+pengbao.14',
      packages: { '': { name: 'fixture', version: '0.13.2+pengbao.14' } }
    }, null, 2)}\n`)

    expect(await applyReleaseVersion(root, 'v0.13.2.17')).toBe('0.13.2+pengbao.17')
    const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
    const lock = JSON.parse(await readFile(path.join(root, 'package-lock.json'), 'utf8'))
    expect(pkg.version).toBe('0.13.2+pengbao.17')
    expect(lock.version).toBe('0.13.2+pengbao.17')
    expect(lock.packages[''].version).toBe('0.13.2+pengbao.17')
    expect(await readFile(path.join(root, 'package.json'), 'utf8')).toMatch(/\n$/)
  })
})
