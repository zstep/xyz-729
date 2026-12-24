import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extract as extractTar } from 'tar'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as botRuntimeValidation from '../build/bot-runtime-validation.mjs'
import {
  assertBotGenerationDirectory,
  computeBotGenerationDigest,
  validateHostOnlyBotPackage
} from '../build/bot-runtime-validation.mjs'
import {
  HOST_COPY,
  assertSourceClean,
  materializeGitSource,
  pruneStaleBotTarballs,
  sanitizeHostPackage
} from '../scripts/bot/vendor-pengbao-bot.mjs'
import {
  assembleBotGeneration,
  verifyVendoredBotLock
} from '../scripts/bot/prepare-pengbao-bot.mjs'

const roots = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

async function makeTempDir(prefix) {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  roots.push(dir)
  return dir
}

async function makePengbaoBotSource({ importClient = false, hostEntryImports = [] } = {}) {
  const root = await makeTempDir('pengbao-bot-source-')
  const dsBot = join(root, 'ds-bot')
  await mkdir(join(dsBot, 'pengbao'), { recursive: true })
  await mkdir(join(dsBot, 'src', 'host'), { recursive: true })
  await mkdir(join(dsBot, 'src', 'client'), { recursive: true })
  await mkdir(join(dsBot, 'src', 'shared'), { recursive: true })
  await mkdir(join(dsBot, 'src', 'deep-view'), { recursive: true })
  await mkdir(join(dsBot, 'src', 'office'), { recursive: true })
  await mkdir(join(dsBot, 'assets'), { recursive: true })
  await mkdir(join(dsBot, 'test'), { recursive: true })
  await mkdir(join(dsBot, 'dev'), { recursive: true })

  const manifest = {
    name: 'ds-bot',
    version: '0.4.15',
    type: 'module',
    main: 'plugin.js',
    exports: {
      '.': './plugin.js',
      './client': './client.js'
    },
    dsh: {
      client: { platform: 'web' },
      bundle: { patch: './pengbao/cordis.patch.yml' }
    },
    dependencies: {
      '@dagrejs/dagre': '3.1.4',
      'jpeg-js': '0.4.4'
    }
  }
  await writeFile(join(dsBot, 'package.json'), JSON.stringify(manifest, null, 2))
  await writeFile(
    join(dsBot, 'index.js'),
    importClient ? "import '../client/util.js'\nexport const host = true\n" : 'export const host = true\n'
  )
  await writeFile(join(dsBot, 'plugin.js'), "export { name, inject } from './src/host/entry.js'\n")
  await writeFile(join(dsBot, 'link.js'), "export const LINK_PATH = 'link'\n")
  await writeFile(join(dsBot, 'code-mode.js'), 'export {}\n')
  await writeFile(join(dsBot, 'web-fetch.js'), 'export {}\n')
  await writeFile(join(dsBot, 'web-search.js'), 'export {}\n')
  await writeFile(join(dsBot, 'pengbao', 'cordis.patch.yml'), '- insert: []\n')
  await writeFile(join(dsBot, 'pengbao', 'config.js'), 'export const pengbao = true\n')
  await writeFile(
    join(dsBot, 'src', 'host', 'entry.js'),
    [...hostEntryImports, 'export const name = "ds-bot"', 'export const inject = []'].join('\n') + '\n'
  )
  await writeFile(
    join(dsBot, 'src', 'host', 'phone.js'),
    "import { LINK_PATH } from '../../link.js'\nexport const PHONE_PATH = LINK_PATH\n"
  )
  await writeFile(join(dsBot, 'src', 'client', 'util.js'), 'export const util = true\n')
  await writeFile(join(dsBot, 'src', 'shared', 'shared.js'), 'export const shared = true\n')
  await writeFile(join(dsBot, 'src', 'deep-view', 'core.js'), 'export const core = true\n')
  await writeFile(join(dsBot, 'src', 'office', 'docx.js'), 'export const docx = true\n')
  await writeFile(join(dsBot, 'assets', 'logo.txt'), 'asset\n')
  await writeFile(join(dsBot, 'client.js'), 'export const client = true\n')
  await writeFile(join(dsBot, 'office.js'), 'export const office = true\n')
  await writeFile(join(dsBot, 'test', 'fixture.test.js'), '')
  await writeFile(join(dsBot, 'dev', 'smoke.mjs'), '')
  await writeFile(join(dsBot, 'LICENSE'), 'Apache License 2.0\n')
  await writeFile(join(root, 'NOTICE'), 'DS Bot\nCopyright 2026 Fei2411 and the DS Bot contributors\n')
  await writeFile(join(root, 'README.md'), '# DS Bot\n')
  return root
}

function noticesFor(sourceRoot) {
  return {
    NOTICE: join(sourceRoot, 'NOTICE'),
    'README.md': join(sourceRoot, 'README.md')
  }
}

async function writeHostPackage(dir, manifest, { clientJs = false } = {}) {
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
  if (clientJs) await writeFile(join(dir, 'client.js'), 'export const client = true\n')
}

async function makeGeneration({ manifestOverrides = {}, packageVersion = '0.4.15' } = {}) {
  const dir = await makeTempDir('pengbao-bot-generation-')
  const pluginDir = join(dir, 'node_modules', 'ds-bot')
  await mkdir(join(pluginDir, 'pengbao'), { recursive: true })
  await writeFile(join(pluginDir, 'package.json'), JSON.stringify({
    name: 'ds-bot',
    version: packageVersion,
    dsh: { bundle: { patch: './pengbao/cordis.patch.yml' } }
  }))
  await writeFile(join(pluginDir, 'pengbao', 'cordis.patch.yml'), '- insert: []\n')
  for (const dependency of ['@dagrejs/dagre', 'jpeg-js', 'jsonrepair', 'ws', 'semver', 'playwright-core']) {
    const dependencyDir = join(dir, 'node_modules', ...dependency.split('/'))
    await mkdir(dependencyDir, { recursive: true })
    await writeFile(join(dependencyDir, 'package.json'), JSON.stringify({ name: dependency, version: '1.0.0' }))
  }
  const body = {
    pluginName: 'ds-bot',
    version: '0.4.15',
    ref: 'a'.repeat(40),
    tarballSha256: 'b'.repeat(64),
    lockfileSha256: 'c'.repeat(64)
  }
  const manifest = {
    ...body,
    digest: sha256(JSON.stringify(body)),
    ...manifestOverrides
  }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return { dir, manifest }
}

async function makeVendoredBotRoot() {
  const source = await makePengbaoBotSource()
  const root = await makeTempDir('pengbao-bot-assemble-')
  const vendorDir = join(root, 'vendor', 'pengbao-bot')
  await mkdir(vendorDir, { recursive: true })

  const stage = join(root, '.stage')
  const sanitized = await sanitizeHostPackage({
    sourceDir: join(source, 'ds-bot'),
    outDir: stage,
    notices: noticesFor(source)
  })
  const tarballName = `pengbao-bot-host-${sanitized.version}.tgz`
  await cp(join(stage, tarballName), join(vendorDir, tarballName))
  const lockfilePath = join(vendorDir, 'pnpm-lock.yaml')
  await writeFile(lockfilePath, "lockfileVersion: '9.0'\n")

  const lock = {
    pluginName: 'ds-bot',
    version: sanitized.version,
    ref: 'f'.repeat(40),
    tarball: `vendor/pengbao-bot/${tarballName}`,
    sha256: sanitized.sha256,
    lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
    lockfileSha256: sha256(await readFile(lockfilePath))
  }
  await writeFile(join(root, 'pengbao-bot.lock.json'), JSON.stringify(lock, null, 2))
  return { root, lock, tarballName }
}

function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  if (result.status !== 0) throw new Error(result.stderr || `git ${args.join(' ')} failed`)
  return result.stdout.trim()
}

async function makeGitSource() {
  const dir = await makeTempDir('pengbao-bot-git-')
  git(dir, ['init', '-q'])
  git(dir, ['config', 'user.email', 'test@example.com'])
  git(dir, ['config', 'user.name', 'Test'])
  await mkdir(join(dir, 'ds-bot'), { recursive: true })
  await writeFile(join(dir, 'ds-bot', 'package.json'), JSON.stringify({ name: 'ds-bot', version: '0.4.15' }))
  await writeFile(join(dir, 'ds-bot', 'index.js'), 'export const version = "first"\n')
  await writeFile(join(dir, 'NOTICE'), 'NOTICE first\n')
  await writeFile(join(dir, 'README.md'), '# first\n')
  git(dir, ['add', '.'])
  git(dir, ['commit', '-q', '-m', 'first'])
  const first = git(dir, ['rev-parse', 'HEAD'])
  await writeFile(join(dir, 'ds-bot', 'index.js'), 'export const version = "second"\n')
  await writeFile(join(dir, 'NOTICE'), 'NOTICE second\n')
  git(dir, ['add', '.'])
  git(dir, ['commit', '-q', '-m', 'second'])
  return { dir, first, second: git(dir, ['rev-parse', 'HEAD']) }
}

describe('bot runtime vendoring', () => {
  it('sanitize_removes_client_surface_and_assets', async () => {
    const source = await makePengbaoBotSource()
    const outDir = await makeTempDir('pengbao-bot-out-')
    const result = await sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir,
      notices: noticesFor(source)
    })

    const packageDir = join(outDir, 'package')
    expect(result.version).toBe('0.4.15')
    expect(result.sha256).toMatch(/^[0-9a-f]{64}$/u)
    expect(result.files).toContain('index.js')
    expect(result.files).toContain('link.js')
    expect(result.files).toContain('pengbao/cordis.patch.yml')
    expect(result.files).toContain('LICENSE')
    expect(result.files).toContain('NOTICE')
    expect(result.files).not.toContain('client.js')
    expect(result.files).not.toContain('office.js')
    expect(result.files.some(file => file.startsWith('src/client/'))).toBe(false)

    const manifest = JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8'))
    expect(manifest.dsh.client).toBeUndefined()
    expect(manifest.exports['./client']).toBeUndefined()
    expect(manifest.dsh.bundle.patch).toBe('./pengbao/cordis.patch.yml')

    expect(existsSync(join(packageDir, 'client.js'))).toBe(false)
    expect(existsSync(join(packageDir, 'office.js'))).toBe(false)
    expect(existsSync(join(packageDir, 'src', 'client'))).toBe(false)
    expect(existsSync(join(packageDir, 'test'))).toBe(false)
    expect(existsSync(join(packageDir, 'dev'))).toBe(false)
    expect(existsSync(join(packageDir, 'link.js'))).toBe(true)
    expect(existsSync(join(packageDir, 'pengbao', 'cordis.patch.yml'))).toBe(true)
    expect(existsSync(join(packageDir, 'LICENSE'))).toBe(true)
    expect(existsSync(join(packageDir, 'NOTICE'))).toBe(true)
    expect(existsSync(join(packageDir, 'README.md'))).toBe(true)

    const tarballPath = join(outDir, 'pengbao-bot-host-0.4.15.tgz')
    expect(existsSync(tarballPath)).toBe(true)
    expect(sha256(await readFile(tarballPath))).toBe(result.sha256)

    expect(validateHostOnlyBotPackage(packageDir)).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      bundlePatch: './pengbao/cordis.patch.yml'
    })
    expect(HOST_COPY).toContain('link.js')
    expect(HOST_COPY).toContain('pengbao')
  })

  it('sanitize_packs_link_js_so_host_phone_imports_resolve', async () => {
    const source = await makePengbaoBotSource()
    const outDir = await makeTempDir('pengbao-bot-link-')
    const result = await sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir,
      notices: noticesFor(source)
    })
    expect(result.files).toContain('link.js')

    const unpacked = await makeTempDir('pengbao-bot-unpacked-')
    await extractTar({
      file: join(outDir, 'pengbao-bot-host-0.4.15.tgz'),
      cwd: unpacked,
      strict: true,
      preservePaths: false
    })
    const packageDir = join(unpacked, 'package')
    expect(existsSync(join(packageDir, 'link.js'))).toBe(true)
    const script = [
      `const m = await import(${JSON.stringify(pathToFileURL(join(packageDir, 'src', 'host', 'phone.js')).href)})`,
      "process.stdout.write(String(m.PHONE_PATH))"
    ].join('\n')
    const imported = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
    expect(imported.status, imported.stderr).toBe(0)
    expect(imported.stdout).toBe('link')
  })

  it('sanitize_is_byte_for_byte_deterministic', async () => {
    const source = await makePengbaoBotSource()
    const first = await makeTempDir('pengbao-bot-deterministic-a-')
    const second = await makeTempDir('pengbao-bot-deterministic-b-')
    const one = await sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir: first,
      notices: noticesFor(source)
    })
    const two = await sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir: second,
      notices: noticesFor(source)
    })
    expect(one.sha256).toBe(two.sha256)
    const oneTarball = await readFile(join(first, 'pengbao-bot-host-0.4.15.tgz'))
    const twoTarball = await readFile(join(second, 'pengbao-bot-host-0.4.15.tgz'))
    expect(oneTarball.equals(twoTarball)).toBe(true)
  })

  it('sanitize_rejects_host_importing_client', async () => {
    const source = await makePengbaoBotSource({ importClient: true })
    const outDir = await makeTempDir('pengbao-bot-bad-')
    await expect(sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir,
      notices: noticesFor(source)
    })).rejects.toThrow(/index\.js:1.*client/u)
  })

  it('sanitize_rejects_host_importing_excluded_or_escaping_module', async () => {
    const excludedSource = await makePengbaoBotSource({
      hostEntryImports: ["import '../../office.js'"]
    })
    const excludedOut = await makeTempDir('pengbao-bot-excluded-')
    let excludedError
    try {
      await sanitizeHostPackage({
        sourceDir: join(excludedSource, 'ds-bot'),
        outDir: excludedOut,
        notices: noticesFor(excludedSource)
      })
    } catch (error) {
      excludedError = error
    }
    expect(excludedError?.message).toMatch(/src\/host\/entry\.js:1/u)
    expect(excludedError?.message).toMatch(/office\.js/u)
    expect(excludedError?.message).toMatch(/excluded/u)

    const escapingSource = await makePengbaoBotSource({
      hostEntryImports: ["import '../../../outside.js'"]
    })
    const escapingOut = await makeTempDir('pengbao-bot-escaping-')
    let escapingError
    try {
      await sanitizeHostPackage({
        sourceDir: join(escapingSource, 'ds-bot'),
        outDir: escapingOut,
        notices: noticesFor(escapingSource)
      })
    } catch (error) {
      escapingError = error
    }
    expect(escapingError?.message).toMatch(/src\/host\/entry\.js:1/u)
    expect(escapingError?.message).toMatch(/outside\.js/u)
    expect(escapingError?.message).toMatch(/escapes/u)
  })

  it('validate_rejects_client_declaration', async () => {
    const root = await makeTempDir('pengbao-bot-validate-')
    const base = {
      name: 'ds-bot',
      version: '0.4.15',
      exports: { '.': './index.js' },
      dsh: { bundle: { patch: './pengbao/cordis.patch.yml' } }
    }

    const withClient = join(root, 'with-client')
    await writeHostPackage(withClient, {
      ...base,
      dsh: { ...base.dsh, client: { platform: 'web' } }
    })
    let clientError
    try {
      validateHostOnlyBotPackage(withClient)
    } catch (error) {
      clientError = error
    }
    expect(clientError?.code).toBe('BOT_HOST_ONLY_VIOLATION')

    const withClientExport = join(root, 'with-client-export')
    await writeHostPackage(withClientExport, {
      ...base,
      exports: { '.': './index.js', './client': './client.js' }
    })
    expect(() => validateHostOnlyBotPackage(withClientExport)).toThrowError(/client/u)

    const withClientFile = join(root, 'with-client-file')
    await writeHostPackage(withClientFile, base, { clientJs: true })
    let fileError
    try {
      validateHostOnlyBotPackage(withClientFile)
    } catch (error) {
      fileError = error
    }
    expect(fileError?.code).toBe('BOT_HOST_ONLY_VIOLATION')

    const withoutPatch = join(root, 'without-patch')
    await writeHostPackage(withoutPatch, {
      name: 'ds-bot',
      version: '0.4.15',
      dsh: { bundle: {} }
    })
    expect(() => validateHostOnlyBotPackage(withoutPatch)).toThrowError(/dsh\.bundle\.patch/u)
  })

  it('assert_generation_checks_manifest_and_deps', async () => {
    const { dir, manifest } = await makeGeneration()
    expect(assertBotGenerationDirectory(dir)).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      digest: manifest.digest
    })

    await rm(join(dir, 'node_modules', 'jpeg-js', 'package.json'))
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/jpeg-js/u)

    const mismatched = await makeGeneration({
      manifestOverrides: { version: '0.4.16' }
    })
    expect(() => assertBotGenerationDirectory(mismatched.dir)).toThrowError(/version/u)

    const declaredClient = await makeGeneration()
    const packagePath = join(declaredClient.dir, 'node_modules', 'ds-bot', 'package.json')
    const packageManifest = JSON.parse(await readFile(packagePath, 'utf8'))
    packageManifest.dsh.client = { platform: 'web' }
    await writeFile(packagePath, JSON.stringify(packageManifest))
    expect(() => assertBotGenerationDirectory(declaredClient.dir)).toThrowError(/client/u)
  })

  it('assert_generation_requires_playwright_core_with_prepare_guidance', async () => {
    expect(botRuntimeValidation.REQUIRED_GENERATION_DEPENDENCIES).toContain('playwright-core')
    const valid = await makeGeneration()
    expect(assertBotGenerationDirectory(valid.dir)).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      digest: valid.manifest.digest
    })

    const { dir } = await makeGeneration()
    await rm(join(dir, 'node_modules', 'playwright-core', 'package.json'))
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/playwright-core/u)
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/npm run bot:prepare/u)
  })

  it('assert_generation_rejects_tampered_digest_and_formats', async () => {
    const { dir, manifest } = await makeGeneration()
    expect(computeBotGenerationDigest(manifest)).toBe(manifest.digest)
    expect(assertBotGenerationDirectory(dir)).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      digest: manifest.digest
    })

    const manifestPath = join(dir, 'manifest.json')
    const writeManifest = overrides => writeFile(manifestPath, JSON.stringify({ ...manifest, ...overrides }, null, 2))
    for (const overrides of [
      { digest: 'e'.repeat(64) },
      { tarballSha256: 'f'.repeat(64) },
      { lockfileSha256: '9'.repeat(64) }
    ]) {
      await writeManifest(overrides)
      expect(() => assertBotGenerationDirectory(dir)).toThrowError(/digest/u)
    }

    await writeManifest({ ref: 'abc123' })
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/ref/u)
    await writeManifest({ tarballSha256: 'xyz' })
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/tarballSha256/u)
    await writeManifest({ lockfileSha256: 'xyz' })
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/lockfileSha256/u)
    await writeManifest({ digest: 'xyz' })
    expect(() => assertBotGenerationDirectory(dir)).toThrowError(/digest/u)
  })

  it('verify_vendored_lock_rejects_tampered_tarball', async () => {
    const root = await makeTempDir('pengbao-bot-lock-')
    const vendorDir = join(root, 'vendor', 'pengbao-bot')
    await mkdir(vendorDir, { recursive: true })
    const tarballPath = join(vendorDir, 'pengbao-bot-host-0.4.15.tgz')
    const lockfilePath = join(vendorDir, 'pnpm-lock.yaml')
    await writeFile(tarballPath, 'fake tarball')
    await writeFile(lockfilePath, "lockfileVersion: '9.0'\n")

    const lock = {
      pluginName: 'ds-bot',
      version: '0.4.15',
      ref: 'e'.repeat(40),
      tarball: 'vendor/pengbao-bot/pengbao-bot-host-0.4.15.tgz',
      sha256: sha256(await readFile(tarballPath)),
      lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
      lockfileSha256: sha256(await readFile(lockfilePath))
    }
    const lockPath = join(root, 'pengbao-bot.lock.json')
    await writeFile(lockPath, JSON.stringify(lock, null, 2))

    const verified = await verifyVendoredBotLock({ root })
    expect(verified.lock.version).toBe('0.4.15')
    expect(verified.tarballPath).toBe(tarballPath)
    expect(verified.lockfilePath).toBe(lockfilePath)

    await writeFile(lockPath, JSON.stringify({
      ...lock,
      sha256: '0'.repeat(64)
    }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/sha256/u)

    await writeFile(lockPath, JSON.stringify(lock, null, 2))
    await writeFile(tarballPath, 'fake tarball with tampered bytes')
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/sha256/u)

    await writeFile(tarballPath, 'fake tarball')
    await writeFile(lockfilePath, "lockfileVersion: '9.0'\n# tampered\n")
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/lockfile sha256/u)
  })

  it('verify_vendored_lock_rejects_invalid_json_and_formats', async () => {
    const root = await makeTempDir('pengbao-bot-lock-format-')
    const lockPath = join(root, 'pengbao-bot.lock.json')
    const base = {
      pluginName: 'ds-bot',
      version: '0.4.15',
      ref: 'e'.repeat(40),
      tarball: 'vendor/pengbao-bot/pengbao-bot-host-0.4.15.tgz',
      sha256: '1'.repeat(64),
      lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
      lockfileSha256: '2'.repeat(64)
    }

    await writeFile(lockPath, '{ not-json')
    await expect(verifyVendoredBotLock({ root })).rejects.toThrowError(/Invalid JSON/u)

    await writeFile(lockPath, JSON.stringify({ ...base, ref: 'abc' }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrowError(/ref/u)

    await writeFile(lockPath, JSON.stringify({ ...base, sha256: 'abc' }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrowError(/sha256/u)

    await writeFile(lockPath, JSON.stringify({ ...base, lockfileSha256: 'abc' }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrowError(/lockfileSha256/u)

    await writeFile(lockPath, JSON.stringify({ ...base, version: '0.4' }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrowError(/version/u)
  })

  it('assemble_builds_generation_with_injected_pnpm', async () => {
    const { root, lock } = await makeVendoredBotRoot()
    const calls = []
    const result = await assembleBotGeneration({
      root,
      runPnpm: async ({ cwd, args }) => {
        const workManifest = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'))
        calls.push({
          cwd,
          args,
          workManifest,
          hasLockfile: existsSync(join(cwd, 'pnpm-lock.yaml')),
          hasUnpackedPackage: existsSync(join(cwd, 'package', 'package.json'))
        })
        const nodeModules = join(cwd, 'node_modules')
        await mkdir(nodeModules, { recursive: true })
        await cp(join(cwd, 'package'), join(nodeModules, 'ds-bot'), { recursive: true })
        for (const dependency of ['@dagrejs/dagre', 'jpeg-js', 'jsonrepair', 'ws', 'semver', 'playwright-core']) {
          const dependencyDir = join(nodeModules, ...dependency.split('/'))
          await mkdir(dependencyDir, { recursive: true })
          await writeFile(join(dependencyDir, 'package.json'), JSON.stringify({
            name: dependency,
            version: '1.0.0'
          }))
        }
      }
    })

    expect(calls).toHaveLength(1)
    expect(calls[0].hasLockfile).toBe(true)
    expect(calls[0].hasUnpackedPackage).toBe(true)
    expect(calls[0].workManifest.dependencies['ds-bot']).toMatch(/^file:.*\.tgz$/u)
    expect(calls[0].args).toEqual(expect.arrayContaining([
      'install',
      '--prod',
      '--frozen-lockfile',
      '--ignore-scripts',
      '--node-linker=hoisted'
    ]))

    const generationDir = join(root, '.build', 'pengbao-bot', 'generation')
    expect(result).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      digest: expect.stringMatching(/^[0-9a-f]{64}$/u)
    })
    const manifest = JSON.parse(await readFile(join(generationDir, 'manifest.json'), 'utf8'))
    expect(manifest).toEqual({
      pluginName: 'ds-bot',
      version: '0.4.15',
      ref: lock.ref,
      tarballSha256: lock.sha256,
      lockfileSha256: lock.lockfileSha256,
      digest: result.digest
    })
    expect(assertBotGenerationDirectory(generationDir)).toEqual(result)
  })

  it('assemble_cleans_work_directory_on_failure', async () => {
    const { root } = await makeVendoredBotRoot()
    const workDir = join(root, '.build', 'pengbao-bot', 'work')
    const generationDir = join(root, '.build', 'pengbao-bot', 'generation')
    await expect(assembleBotGeneration({
      root,
      runPnpm: async () => {
        throw new Error('pnpm failed')
      }
    })).rejects.toThrowError(/pnpm failed/u)
    expect(existsSync(workDir)).toBe(false)
    expect(existsSync(generationDir)).toBe(false)
  })

  it('vendor_source_rejects_dirty_worktree_unless_allowed', async () => {
    const { dir } = await makeGitSource()
    expect(() => assertSourceClean(dir)).not.toThrow()

    await writeFile(join(dir, 'NOTICE'), 'NOTICE dirty\n')
    expect(() => assertSourceClean(dir)).toThrowError(/M NOTICE/u)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      expect(() => assertSourceClean(dir, { allowDirty: true })).not.toThrow()
    } finally {
      warn.mockRestore()
    }

    git(dir, ['checkout', '--', 'NOTICE'])
    await writeFile(join(dir, 'README.md'), '# dirty\n')
    expect(() => assertSourceClean(dir)).toThrowError(/M README\.md/u)
    git(dir, ['checkout', '--', 'README.md'])

    await writeFile(join(dir, 'ds-bot', 'index.js'), 'export const dirty = true\n')
    expect(() => assertSourceClean(dir)).toThrowError(/M ds-bot\/index\.js/u)
    git(dir, ['checkout', '--', 'ds-bot/index.js'])

    await writeFile(join(dir, 'ds-bot', 'untracked.js'), 'export const untracked = true\n')
    expect(() => assertSourceClean(dir)).toThrowError(/\?\? ds-bot\/untracked\.js/u)
  })

  it('vendor_materializes_exact_ref_commit_not_dirty_tree', async () => {
    const { dir, first } = await makeGitSource()
    await writeFile(join(dir, 'ds-bot', 'index.js'), 'export const version = "dirty"\n')
    await writeFile(join(dir, 'NOTICE'), 'NOTICE dirty\n')
    await writeFile(join(dir, 'README.md'), '# dirty\n')
    const parent = await makeTempDir('pengbao-bot-materialize-')
    const destination = join(parent, 'source')
    const { commit, root } = await materializeGitSource({
      sourceDir: dir,
      ref: first.slice(0, 10),
      destination
    })
    expect(commit).toBe(first)
    expect(root).toBe(destination)
    expect(await readFile(join(destination, 'ds-bot', 'index.js'), 'utf8'))
      .toBe('export const version = "first"\n')
    expect(await readFile(join(destination, 'NOTICE'), 'utf8')).toBe('NOTICE first\n')
    expect(await readFile(join(destination, 'README.md'), 'utf8')).toBe('# first\n')
  })

  it('prune_stale_bot_tarballs_keeps_only_current_version', async () => {
    const dir = await makeTempDir('pengbao-bot-prune-')
    await writeFile(join(dir, 'pengbao-bot-host-0.4.14.tgz'), 'old')
    await writeFile(join(dir, 'pengbao-bot-host-0.4.15.tgz'), 'new')
    await writeFile(join(dir, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n")
    const removed = await pruneStaleBotTarballs(dir, 'pengbao-bot-host-0.4.15.tgz')
    expect(removed).toEqual(['pengbao-bot-host-0.4.14.tgz'])
    expect(existsSync(join(dir, 'pengbao-bot-host-0.4.14.tgz'))).toBe(false)
    expect(existsSync(join(dir, 'pengbao-bot-host-0.4.15.tgz'))).toBe(true)
    expect(existsSync(join(dir, 'pnpm-lock.yaml'))).toBe(true)
  })

  it('ships a complete pinned pengbao-bot lockfile', async () => {
    const repoRoot = join(import.meta.dirname, '..')
    const lockPath = join(repoRoot, 'pengbao-bot.lock.json')
    expect(existsSync(lockPath)).toBe(true)
    const lock = JSON.parse(await readFile(lockPath, 'utf8'))
    expect(Object.keys(lock).sort()).toEqual([
      'lockfile',
      'lockfileSha256',
      'pluginName',
      'ref',
      'sha256',
      'tarball',
      'version'
    ])
    expect(lock.pluginName).toBe('ds-bot')
    expect(lock.version).toMatch(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u)
    expect(lock.ref).toMatch(/^[0-9a-f]{40}$/u)
    expect(lock.tarball).toBe(`vendor/pengbao-bot/pengbao-bot-host-${lock.version}.tgz`)
    expect(lock.lockfile).toBe('vendor/pengbao-bot/pnpm-lock.yaml')
    expect(lock.sha256).toMatch(/^[0-9a-f]{64}$/u)
    expect(lock.lockfileSha256).toMatch(/^[0-9a-f]{64}$/u)

    const tarballPath = join(repoRoot, lock.tarball)
    const lockfilePath = join(repoRoot, lock.lockfile)
    expect(existsSync(tarballPath)).toBe(true)
    expect(existsSync(lockfilePath)).toBe(true)
    expect(sha256(await readFile(tarballPath))).toBe(lock.sha256)
    expect(sha256(await readFile(lockfilePath))).toBe(lock.lockfileSha256)
  })

  it('verify_packaged_bot_runtime_checks_lock_and_host_only', async () => {
    const { verifyPackagedBotRuntime } = createRequire(import.meta.url)('../scripts/verify/verify-packaged-bot-runtime.cjs')
    const { dir, manifest } = await makeGeneration()
    const resources = await makeTempDir('pengbao-bot-packaged-')
    const generationDir = join(resources, 'pengbao-bot', 'generation')
    await mkdir(join(resources, 'pengbao-bot'), { recursive: true })
    await cp(dir, generationDir, { recursive: true })
    const packageDir = join(generationDir, 'node_modules', 'ds-bot')
    const packagePath = join(packageDir, 'package.json')
    await writeFile(join(packageDir, 'LICENSE'), 'Apache License 2.0\n')
    await writeFile(join(packageDir, 'NOTICE'), 'DS Bot\n')
    const lock = {
      pluginName: 'ds-bot',
      version: manifest.version,
      ref: manifest.ref,
      tarball: 'vendor/pengbao-bot/pengbao-bot-host-0.4.15.tgz',
      sha256: 'b'.repeat(64),
      lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
      lockfileSha256: 'c'.repeat(64)
    }
    expect(() => verifyPackagedBotRuntime(resources, lock)).not.toThrow()

    await rm(join(packageDir, 'NOTICE'))
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/NOTICE/u)
    await writeFile(join(packageDir, 'NOTICE'), 'DS Bot\n')

    await rm(join(packageDir, 'LICENSE'))
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/LICENSE/u)
    await writeFile(join(packageDir, 'LICENSE'), 'Apache License 2.0\n')

    expect(() => verifyPackagedBotRuntime(resources, { ...lock, version: '0.4.16' })).toThrowError(/version/u)
    expect(() => verifyPackagedBotRuntime(resources, { ...lock, version: '' })).toThrowError(/version/u)
    expect(() => verifyPackagedBotRuntime(resources, { ...lock, version: undefined })).toThrowError(/version/u)
    expect(() => verifyPackagedBotRuntime(resources, { ...lock, ref: 'f'.repeat(40) })).toThrowError(/ref/u)
    expect(() => verifyPackagedBotRuntime(resources, { ...lock, ref: undefined })).toThrowError(/ref/u)

    const pkg = JSON.parse(await readFile(packagePath, 'utf8'))
    await writeFile(packagePath, JSON.stringify({
      ...pkg,
      dsh: { ...pkg.dsh, client: { platform: 'web' } }
    }))
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/client/u)

    await writeFile(packagePath, JSON.stringify({
      ...pkg,
      exports: { ...(pkg.exports ?? {}), './client': './client.js' }
    }))
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/client/u)

    await writeFile(packagePath, JSON.stringify(pkg))
    await writeFile(join(packageDir, 'client.js'), 'export const client = true\n')
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/client/u)
    await rm(join(packageDir, 'client.js'))

    await rm(join(generationDir, 'node_modules', 'playwright-core'), { recursive: true })
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/playwright-core/u)
    await cp(join(dir, 'node_modules', 'playwright-core'), join(generationDir, 'node_modules', 'playwright-core'), { recursive: true })

    await rm(join(generationDir, 'node_modules', 'jpeg-js'), { recursive: true })
    expect(() => verifyPackagedBotRuntime(resources, lock)).toThrowError(/jpeg-js/u)
  })

  it('vendored_tarball_supports_real_host_phone_import', async () => {
    const repoRoot = join(import.meta.dirname, '..')
    const lock = JSON.parse(await readFile(join(repoRoot, 'pengbao-bot.lock.json'), 'utf8'))
    const unpacked = await makeTempDir('pengbao-bot-real-')
    await extractTar({
      file: join(repoRoot, lock.tarball),
      cwd: unpacked,
      strict: true,
      preservePaths: false
    })
    const packageDir = join(unpacked, 'package')
    expect(existsSync(join(packageDir, 'link.js'))).toBe(true)
    expect(existsSync(join(packageDir, 'client.js'))).toBe(false)
    const script = [
      `const m = await import(${JSON.stringify(pathToFileURL(join(packageDir, 'src', 'host', 'phone.js')).href)})`,
      "process.stdout.write(typeof m.install === 'function' ? 'ok' : 'missing')"
    ].join('\n')
    const imported = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' })
    expect(imported.status, imported.stderr).toBe(0)
    expect(imported.stdout).toBe('ok')
  })
})