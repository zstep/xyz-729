import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { extract as extractTar } from 'tar'
import {
  BOT_UI_ARTIFACT,
  BOT_UI_MAX_BYTES,
  assertBotUiDirectory,
  validateBotUiClientSource,
  validateBotUiLock,
  validateBotUiManifest
} from '../build/bot-runtime-validation.mjs'
import {
  assertUiSourceClean,
  pruneStaleBotUiTarballs,
  sanitizeBotUiPackage,
  vendorBotUi
} from '../scripts/bot/vendor-pengbao-bot-ui.mjs'
import { assembleBotUi, verifyVendoredBotUiLock } from '../scripts/bot/prepare-bot-ui.mjs'
import { verifyVendoredBotLock } from '../scripts/bot/prepare-pengbao-bot.mjs'

const require = createRequire(import.meta.url)
const { verifyPackagedBotUi } = require('../scripts/verify/verify-packaged-bot-runtime.cjs')

const projectRoot = join(import.meta.dirname, '..')
const HOST_VERSION = '0.4.15'
const roots = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(' ')} failed`)
  return result.stdout.trim()
}

async function makeTempDir(prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  roots.push(dir)
  return dir
}

function makeBundle({ id = 'pengbao-desktop-bot-ui', extraRequire = '', marker = '' } = {}) {
  return [
    `// fixture ${marker}`,
    'window.__ModuleLoader__.load({',
    `  id: '${id}',`,
    '  factory: (require) => {',
    '    var module = { exports: {} };',
    "    require('react');",
    "    require('react-dom');",
    ...(extraRequire === '' ? [] : [`    ${extraRequire}`]),
    "    module.exports = { apply() {}, inject: ['slots'] };",
    '    return module.exports;',
    '  }',
    '});',
    ''
  ].join('\n')
}

function makeManifest(bundle, overrides = {}) {
  const buffer = Buffer.from(bundle, 'utf8')
  return {
    schema: 1,
    pluginName: 'pengbao-desktop-bot-ui',
    version: HOST_VERSION,
    sourceRef: 'a'.repeat(40),
    bytes: buffer.byteLength,
    sha256: sha256(buffer),
    externals: ['react', 'react-dom'],
    ...overrides
  }
}

async function createGitRepo({ includeReadme = true } = {}) {
  const dir = await makeTempDir('pengbao-bot-ui-git-')
  git(dir, ['init', '-q'])
  git(dir, ['config', 'user.email', 'test@example.com'])
  git(dir, ['config', 'user.name', 'Test'])
  await mkdir(join(dir, 'ds-bot'), { recursive: true })
  await writeFile(join(dir, 'ds-bot', 'LICENSE'), 'Apache License 2.0\n')
  await writeFile(join(dir, 'NOTICE'), 'DS Bot notice\n')
  if (includeReadme) await writeFile(join(dir, 'README.md'), '# DS Bot\n')
  await commitAll(dir, 'base')
  return dir
}

async function writeUiTree(dir, manifest, bundle = makeBundle()) {
  await mkdir(join(dir, 'pengbao-ui', 'dist'), { recursive: true })
  await writeFile(join(dir, 'pengbao-ui', 'dist', BOT_UI_ARTIFACT), bundle)
  await writeFile(join(dir, 'pengbao-ui', 'dist', 'manifest.json'), JSON.stringify(manifest, null, 2))
}

async function commitAll(dir, message) {
  git(dir, ['add', '-A'])
  git(dir, ['commit', '-q', '-m', message])
  return git(dir, ['rev-parse', 'HEAD'])
}

async function commitUi(dir, message, { bundle = makeBundle({ marker: message }), sourceRef, manifestOverrides = {} } = {}) {
  const ref = sourceRef ?? git(dir, ['rev-parse', 'HEAD'])
  await writeUiTree(dir, makeManifest(bundle, { sourceRef: ref, ...manifestOverrides }), bundle)
  return commitAll(dir, message)
}

async function makeRoot({ hostRef, version = HOST_VERSION } = {}) {
  const root = await makeTempDir('pengbao-bot-ui-root-')
  await mkdir(join(root, 'vendor', 'pengbao-bot'), { recursive: true })
  await writeFile(join(root, 'pengbao-bot.lock.json'), JSON.stringify({
    pluginName: 'ds-bot',
    version,
    ref: hostRef,
    tarball: 'vendor/pengbao-bot/pengbao-bot-host-0.4.15.tgz',
    sha256: '1'.repeat(64),
    lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
    lockfileSha256: '2'.repeat(64)
  }, null, 2))
  return root
}

async function extractTarball(tarballPath) {
  const dir = await makeTempDir('pengbao-bot-ui-extract-')
  await extractTar({ file: tarballPath, cwd: dir, strict: true, preservePaths: false })
  return join(dir, 'package')
}

async function makeVendoredRoot({ includeReadme = true } = {}) {
  const repo = await createGitRepo({ includeReadme })
  const first = await commitUi(repo, 'first')
  const second = await commitUi(repo, 'second')
  const root = await makeRoot({ hostRef: first })
  const { lock, tarballPath } = await vendorBotUi({ sourceDir: repo, ref: second, root })
  return { repo, root, first, second, lock, tarballPath }
}

describe('bot UI vendoring', () => {
  it('vendors a reproducible tarball and 9-field lock aligned with the host ref', async () => {
    const { repo, root, second, first, lock, tarballPath } = await makeVendoredRoot()
    expect(lock).toMatchObject({
      pluginName: 'pengbao-bot-ui',
      version: HOST_VERSION,
      ref: second,
      hostRef: first,
      tarball: `vendor/pengbao-bot/pengbao-bot-ui-${HOST_VERSION}.tgz`,
      artifact: BOT_UI_ARTIFACT,
      manifest: 'manifest.json'
    })
    expect(lock.artifactSha256).toMatch(/^[a-f0-9]{64}$/u)
    expect(lock.sha256).toBe(sha256(await readFile(tarballPath)))
    expect(await readFile(join(root, 'pengbao-bot-ui.lock.json'), 'utf8')).toBe(`${JSON.stringify(lock, null, 2)}\n`)
    validateBotUiLock(lock, { hostLock: JSON.parse(await readFile(join(root, 'pengbao-bot.lock.json'), 'utf8')) })

    const packageDir = await extractTarball(tarballPath)
    const files = ['LICENSE', 'NOTICE', 'README.md', 'manifest.json', BOT_UI_ARTIFACT]
    for (const file of files) {
      expect(await readFile(join(packageDir, file), 'utf8')).not.toBe('')
    }
    const manifest = JSON.parse(await readFile(join(packageDir, 'manifest.json'), 'utf8'))
    expect(manifest).toMatchObject({
      schema: 1,
      pluginName: 'pengbao-desktop-bot-ui',
      version: HOST_VERSION,
      sha256: lock.artifactSha256
    })
    expect(await readFile(join(packageDir, BOT_UI_ARTIFACT), 'utf8')).toContain('// fixture second')

    const rerun = await vendorBotUi({ sourceDir: repo, ref: second, root })
    expect(rerun.lock).toEqual(lock)
    expect(rerun.lock.sha256).toBe(lock.sha256)

    const checked = await vendorBotUi({ sourceDir: repo, ref: second, root, check: true })
    expect(checked.check).toBe(true)
    await expect(vendorBotUi({ sourceDir: repo, ref: first, root, check: true }))
      .rejects.toThrow(/--check failed/u)
  })

  it('vendors when ui ref equals host ref and omits README when the commit has none', async () => {
    const repo = await createGitRepo({ includeReadme: false })
    const first = await commitUi(repo, 'only')
    const root = await makeRoot({ hostRef: first })
    const { lock, tarballPath } = await vendorBotUi({ sourceDir: repo, ref: first, root })
    expect(lock.ref).toBe(first)
    expect(lock.hostRef).toBe(first)
    const packageDir = await extractTarball(tarballPath)
    expect(await readFile(join(packageDir, 'README.md')).catch(error => error.code)).toBe('ENOENT')
    expect(await readFile(join(packageDir, 'LICENSE'), 'utf8')).toBe('Apache License 2.0\n')
  })

  it('rejects a dirty worktree unless allowDirty and exports only committed content', async () => {
    const repo = await createGitRepo()
    const first = await commitUi(repo, 'first')
    await writeFile(join(repo, 'NOTICE'), 'uncommitted notice\n')
    expect(() => assertUiSourceClean(repo)).toThrow(/uncommitted changes/u)
    const root = await makeRoot({ hostRef: first })
    await expect(vendorBotUi({ sourceDir: repo, ref: first, root })).rejects.toThrow(/uncommitted changes/u)

    // Uncommitted client source outside the vendor scope does not block vendoring.
    await mkdir(join(repo, 'ds-bot', 'src', 'client'), { recursive: true })
    await writeFile(join(repo, 'ds-bot', 'src', 'client', 'sidebar.js'), '// work in progress\n')
    expect(() => assertUiSourceClean(repo, { allowDirty: true })).not.toThrow()
    const { tarballPath } = await vendorBotUi({ sourceDir: repo, ref: first, root, allowDirty: true })
    const packageDir = await extractTarball(tarballPath)
    expect(await readFile(join(packageDir, 'NOTICE'), 'utf8')).toBe('DS Bot notice\n')
  })

  it('rejects a UI ref that is not the host ref or a descendant, and version drift', async () => {
    const repo = await createGitRepo()
    const first = await commitUi(repo, 'first')
    const second = await commitUi(repo, 'second')
    const root = await makeRoot({ hostRef: second })
    await expect(vendorBotUi({ sourceDir: repo, ref: first, root })).rejects.toThrow(/must be the host ref/u)

    const mismatched = await makeRoot({ hostRef: first, version: '0.4.16' })
    await expect(vendorBotUi({ sourceDir: repo, ref: second, root: mismatched }))
      .rejects.toThrow(/does not match host bot version/u)
  })

  it('rejects manifest sourceRef that is dirty or not an ancestor of the vendored ref', async () => {
    const repo = await createGitRepo()
    const base = git(repo, ['rev-parse', 'HEAD'])
    const unrelated = await commitUi(repo, 'unrelated', { manifestOverrides: { sourceRef: 'f'.repeat(40) } })
    const root = await makeRoot({ hostRef: unrelated })
    await expect(vendorBotUi({ sourceDir: repo, ref: unrelated, root }))
      .rejects.toThrow(/is not an ancestor of --ref/u)

    const dirty = await commitUi(repo, 'dirty', { manifestOverrides: { sourceRef: `${base}-dirty` } })
    const dirtyRoot = await makeRoot({ hostRef: dirty })
    await expect(vendorBotUi({ sourceDir: repo, ref: dirty, root: dirtyRoot }))
      .rejects.toThrow(/clean 40-character source commit/u)

    const clean = await commitUi(repo, 'clean', { sourceRef: unrelated })
    const cleanRoot = await makeRoot({ hostRef: clean })
    const { lock } = await vendorBotUi({ sourceDir: repo, ref: clean, root: cleanRoot })
    expect(lock.ref).toBe(clean)
    expect(lock.hostRef).toBe(clean)
  })

  it('rejects manifest, digest, wrapper and forbidden-marker violations', async () => {
    async function stage({ bundle = makeBundle(), manifest = makeManifest(bundle) } = {}) {
      const source = await makeTempDir('pengbao-bot-ui-src-')
      await mkdir(join(source, 'ds-bot'), { recursive: true })
      await writeFile(join(source, 'ds-bot', 'LICENSE'), 'Apache License 2.0\n')
      await writeFile(join(source, 'NOTICE'), 'DS Bot notice\n')
      await writeUiTree(source, manifest, bundle)
      const outDir = await makeTempDir('pengbao-bot-ui-out-')
      return sanitizeBotUiPackage({ sourceDir: source, outDir })
    }

    const valid = makeBundle()
    await expect(stage({ manifest: makeManifest(valid, { bytes: Buffer.byteLength(valid) + 1 }) }))
      .rejects.toThrow(/byte size mismatch/u)
    await expect(stage({ manifest: makeManifest(valid, { sha256: '0'.repeat(64) }) }))
      .rejects.toThrow(/sha256 mismatch/u)
    await expect(stage({ manifest: makeManifest(valid, { version: 'v0.4.15' }) }))
      .rejects.toThrow(/version/u)
    await expect(stage({ manifest: makeManifest(valid, { schema: 2 }) }))
      .rejects.toThrow(/schema/u)
    await expect(stage({ manifest: makeManifest(valid, { pluginName: 'pengbao-desktop-bot-ui-other' }) }))
      .rejects.toThrow(/pluginName/u)

    const forbidden = makeBundle({ marker: 'installSettingsShell' })
    await expect(stage({ bundle: forbidden, manifest: makeManifest(forbidden) }))
      .rejects.toThrow(/forbidden marker/u)
    const slot = makeBundle({ marker: "conversation.composer" })
    await expect(stage({ bundle: slot, manifest: makeManifest(slot) }))
      .rejects.toThrow(/forbidden marker/u)

    const badId = makeBundle({ id: 'pengbao-desktop-other' })
    await expect(stage({ bundle: badId, manifest: makeManifest(badId) }))
      .rejects.toThrow(/does not register module id/u)

    const unwrapped = "const x = 1\n"
    await expect(stage({ bundle: unwrapped, manifest: makeManifest(unwrapped) }))
      .rejects.toThrow(/not wrapped/u)

    const badExternal = makeBundle({ extraRequire: "require('node:fs');" })
    await expect(stage({ bundle: badExternal, manifest: makeManifest(badExternal) }))
      .rejects.toThrow(/disallowed module/u)

    const undeclared = makeManifest(valid, { externals: ['react'] })
    await expect(stage({ bundle: valid, manifest: undeclared }))
      .rejects.toThrow(/does not declare required external/u)

    const manifest = makeManifest(valid)
    expect(() => validateBotUiManifest(manifest)).not.toThrow()
    expect(() => validateBotUiClientSource(valid, { expectedBytes: manifest.bytes, expectedSha256: manifest.sha256 }))
      .not.toThrow()

    const oversized = `window.__ModuleLoader__.load({ id: 'pengbao-desktop-bot-ui', factory: () => {} })\n${'x'.repeat(BOT_UI_MAX_BYTES)}`
    expect(() => validateBotUiClientSource(oversized)).toThrow(/exceeding the .*byte budget/u)
  })

  it('validates cross-lock version and ref/hostRef alignment', async () => {
    const base = {
      pluginName: 'pengbao-bot-ui',
      version: HOST_VERSION,
      ref: 'b'.repeat(40),
      hostRef: 'a'.repeat(40),
      tarball: `vendor/pengbao-bot/pengbao-bot-ui-${HOST_VERSION}.tgz`,
      sha256: 'c'.repeat(64),
      artifact: BOT_UI_ARTIFACT,
      artifactSha256: 'd'.repeat(64),
      manifest: 'manifest.json'
    }
    const host = { pluginName: 'ds-bot', version: HOST_VERSION, ref: 'a'.repeat(40) }
    expect(() => validateBotUiLock(base, { hostLock: host })).not.toThrow()
    expect(() => validateBotUiLock(base, { hostLock: { ...host, version: '0.4.16' } }))
      .toThrow(/does not match host bot lock version/u)
    const { hostRef: _drop, ...withoutHostRef } = base
    expect(() => validateBotUiLock(withoutHostRef, { hostLock: host })).toThrow(/hostRef/u)
    expect(() => validateBotUiLock(withoutHostRef, { hostLock: { ...host, ref: 'b'.repeat(40) } })).not.toThrow()
    expect(() => validateBotUiLock({ ...base, artifact: 'client.js' })).toThrow(/artifact/u)
    expect(() => validateBotUiLock({ ...base, tarball: '../escape.tgz' })).toThrow(/repository-relative/u)
    expect(() => validateBotUiLock({ ...base, ref: 'main' })).toThrow(/40-character/u)
  })

  it('detects tampered locks, tarballs, manifests and assembled directories', async () => {
    const { root, lock } = await makeVendoredRoot()
    const verified = await verifyVendoredBotUiLock({ root })
    expect(verified.lock).toEqual(lock)

    const tarballPath = join(root, lock.tarball)
    const original = await readFile(tarballPath)
    await writeFile(tarballPath, Buffer.concat([original, Buffer.from('x')]))
    await expect(verifyVendoredBotUiLock({ root })).rejects.toThrow(/tarball sha256 mismatch/u)
    await writeFile(tarballPath, original)

    await writeFile(join(root, 'pengbao-bot-ui.lock.json'), JSON.stringify({ ...lock, sha256: 'e'.repeat(64) }))
    await expect(verifyVendoredBotUiLock({ root })).rejects.toThrow(/tarball sha256 mismatch/u)
    await writeFile(join(root, 'pengbao-bot-ui.lock.json'), JSON.stringify({ ...lock, version: '0.4.16' }))
    await expect(verifyVendoredBotUiLock({ root })).rejects.toThrow(/does not match host bot lock version/u)
    await writeFile(join(root, 'pengbao-bot-ui.lock.json'), JSON.stringify(lock))

    const assembled = await assembleBotUi({ root })
    expect(assembled.version).toBe(HOST_VERSION)
    expect(assembled.artifactSha256).toBe(lock.artifactSha256)
    const uiDir = join(root, '.build', 'pengbao-bot', 'ui')
    expect(assembled.uiDir).toBe(uiDir)
    expect(await readFile(join(uiDir, BOT_UI_ARTIFACT))).toEqual(await readFile(join(root, 'packages', 'pengbao-desktop-bot-ui', 'client.js')))
    for (const file of ['manifest.json', 'LICENSE', 'NOTICE']) {
      expect((await readFile(join(uiDir, file))).byteLength).toBeGreaterThan(0)
    }
    assertBotUiDirectory(uiDir, lock)

    // Tampered manifest digest inside an otherwise valid directory.
    const tamperedDir = await makeTempDir('pengbao-bot-ui-tampered-')
    await cp(uiDir, tamperedDir, { recursive: true })
    const manifest = JSON.parse(await readFile(join(tamperedDir, 'manifest.json'), 'utf8'))
    await writeFile(join(tamperedDir, 'manifest.json'), JSON.stringify({ ...manifest, sha256: '0'.repeat(64) }))
    expect(() => assertBotUiDirectory(tamperedDir)).toThrow(/sha256 mismatch/u)
    expect(() => assertBotUiDirectory(tamperedDir, lock)).toThrow(/does not match lock artifactSha256/u)

    // Same-size client tampering is caught by the digest.
    const clientTampered = await makeTempDir('pengbao-bot-ui-client-')
    await cp(uiDir, clientTampered, { recursive: true })
    const clientPath = join(clientTampered, BOT_UI_ARTIFACT)
    const clientBytes = await readFile(clientPath)
    clientBytes[0] = clientBytes[0] === 0x2f ? 0x20 : 0x2f
    await writeFile(clientPath, clientBytes)
    expect(() => assertBotUiDirectory(clientTampered)).toThrow(/sha256 mismatch/u)

    // Missing notice.
    const noLicense = await makeTempDir('pengbao-bot-ui-nolicense-')
    await cp(uiDir, noLicense, { recursive: true })
    await rm(join(noLicense, 'LICENSE'))
    expect(() => assertBotUiDirectory(noLicense)).toThrow(/missing LICENSE/u)

    // Packaged verification against Resources/pengbao-bot/ui.
    const resources = await makeTempDir('pengbao-bot-ui-resources-')
    await mkdir(join(resources, 'pengbao-bot'), { recursive: true })
    await cp(uiDir, join(resources, 'pengbao-bot', 'ui'), { recursive: true })
    expect(verifyPackagedBotUi(resources, lock)).toMatchObject({ version: HOST_VERSION, artifactSha256: lock.artifactSha256 })
    expect(() => verifyPackagedBotUi(resources, { ...lock, version: '0.4.16' })).toThrow(/version mismatch/u)
    expect(() => verifyPackagedBotUi(resources, { ...lock, pluginName: 'ds-bot' })).toThrow(/pluginName/u)
    expect(() => verifyPackagedBotUi(resources, { ...lock, artifactSha256: 'f'.repeat(64) })).toThrow(/sha256 mismatch/u)
  })

  it('rejects a tarball whose manifest disagrees with the bundled client', async () => {
    const { root, lock } = await makeVendoredRoot()
    const tarballPath = join(root, lock.tarball)
    const packageDir = await extractTarball(tarballPath)
    const manifest = JSON.parse(await readFile(join(packageDir, 'manifest.json'), 'utf8'))
    await writeFile(join(packageDir, 'manifest.json'), JSON.stringify({ ...manifest, sha256: '0'.repeat(64) }))
    const staged = await makeTempDir('pengbao-bot-ui-stage-')
    await mkdir(join(staged, 'package'), { recursive: true })
    for (const file of ['LICENSE', 'NOTICE', 'manifest.json', BOT_UI_ARTIFACT]) {
      await cp(join(packageDir, file), join(staged, 'package', file))
    }
    const { create: createTar } = require('tar')
    await createTar({ cwd: staged, file: tarballPath, gzip: { level: 9 }, portable: true, noMtime: true }, [
      `package/${BOT_UI_ARTIFACT}`,
      'package/LICENSE',
      'package/NOTICE',
      'package/manifest.json'
    ])
    const nextSha = sha256(await readFile(tarballPath))
    await writeFile(join(root, 'pengbao-bot-ui.lock.json'), JSON.stringify({ ...lock, sha256: nextSha }))
    await expect(assembleBotUi({ root })).rejects.toThrow(/does not match lock artifactSha256|sha256 mismatch/u)
  })

  it('prunes only stale UI tarballs and leaves the host artifacts untouched', async () => {
    const dir = await makeTempDir('pengbao-bot-ui-prune-')
    for (const name of ['pengbao-bot-ui-0.4.14.tgz', 'pengbao-bot-ui-0.4.15.tgz', 'pengbao-bot-host-0.4.15.tgz']) {
      await writeFile(join(dir, name), 'x')
    }
    expect(await pruneStaleBotUiTarballs(dir, 'pengbao-bot-ui-0.4.15.tgz')).toEqual(['pengbao-bot-ui-0.4.14.tgz'])
    expect(await readFile(join(dir, 'pengbao-bot-host-0.4.15.tgz'), 'utf8')).toBe('x')
  })

  it('keeps the host-only lock and validation unchanged', async () => {
    const hostLock = JSON.parse(await readFile(join(projectRoot, 'pengbao-bot.lock.json'), 'utf8'))
    expect(Object.keys(hostLock)).toEqual([
      'pluginName', 'version', 'ref', 'tarball', 'sha256', 'lockfile', 'lockfileSha256'
    ])
    expect(() => validateBotUiLock(hostLock)).toThrow(/pluginName/u)
    const verified = await verifyVendoredBotLock({ root: projectRoot })
    expect(verified.lock.version).toBe(HOST_VERSION)
    expect(verified.lock.pluginName).toBe('ds-bot')

    const uiLock = JSON.parse(await readFile(join(projectRoot, 'pengbao-bot-ui.lock.json'), 'utf8'))
    expect(() => validateBotUiLock(uiLock, { hostLock })).not.toThrow()
    await expect(verifyVendoredBotUiLock({ root: projectRoot })).resolves.toMatchObject({ lock: uiLock })
  })
})
