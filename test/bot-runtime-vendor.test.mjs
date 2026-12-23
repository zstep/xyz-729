import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  assertBotGenerationDirectory,
  validateHostOnlyBotPackage
} from '../build/bot-runtime-validation.mjs'
import {
  HOST_COPY,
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

async function makePengbaoBotSource({ importClient = false } = {}) {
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
  await writeFile(join(dsBot, 'code-mode.js'), 'export {}\n')
  await writeFile(join(dsBot, 'web-fetch.js'), 'export {}\n')
  await writeFile(join(dsBot, 'web-search.js'), 'export {}\n')
  await writeFile(join(dsBot, 'pengbao', 'cordis.patch.yml'), '- insert: []\n')
  await writeFile(join(dsBot, 'pengbao', 'config.js'), 'export const pengbao = true\n')
  await writeFile(join(dsBot, 'src', 'host', 'entry.js'), 'export const name = "ds-bot"\nexport const inject = []\n')
  await writeFile(join(dsBot, 'src', 'client', 'util.js'), 'export const util = true\n')
  await writeFile(join(dsBot, 'src', 'shared', 'shared.js'), 'export const shared = true\n')
  await writeFile(join(dsBot, 'src', 'deep-view', 'core.js'), 'export const core = true\n')
  await writeFile(join(dsBot, 'src', 'office', 'docx.js'), 'export const docx = true\n')
  await writeFile(join(dsBot, 'assets', 'logo.txt'), 'asset\n')
  await writeFile(join(dsBot, 'client.js'), 'export const client = true\n')
  await writeFile(join(dsBot, 'link.js'), 'export {}\n')
  await writeFile(join(dsBot, 'office.js'), 'export {}\n')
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
  for (const dependency of ['@dagrejs/dagre', 'jpeg-js', 'jsonrepair', 'ws', 'semver']) {
    const dependencyDir = join(dir, 'node_modules', ...dependency.split('/'))
    await mkdir(dependencyDir, { recursive: true })
    await writeFile(join(dependencyDir, 'package.json'), JSON.stringify({ name: dependency, version: '1.0.0' }))
  }
  const manifest = {
    pluginName: 'ds-bot',
    version: '0.4.15',
    ref: 'a'.repeat(40),
    tarballSha256: 'b'.repeat(64),
    lockfileSha256: 'c'.repeat(64),
    digest: 'd'.repeat(64),
    ...manifestOverrides
  }
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2))
  return { dir, manifest }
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
    expect(result.files).toContain('pengbao/cordis.patch.yml')
    expect(result.files).toContain('LICENSE')
    expect(result.files).toContain('NOTICE')
    expect(result.files).not.toContain('client.js')
    expect(result.files.some(file => file.startsWith('src/client/'))).toBe(false)

    const manifest = JSON.parse(await readFile(join(packageDir, 'package.json'), 'utf8'))
    expect(manifest.dsh.client).toBeUndefined()
    expect(manifest.exports['./client']).toBeUndefined()
    expect(manifest.dsh.bundle.patch).toBe('./pengbao/cordis.patch.yml')

    expect(existsSync(join(packageDir, 'client.js'))).toBe(false)
    expect(existsSync(join(packageDir, 'link.js'))).toBe(false)
    expect(existsSync(join(packageDir, 'office.js'))).toBe(false)
    expect(existsSync(join(packageDir, 'src', 'client'))).toBe(false)
    expect(existsSync(join(packageDir, 'test'))).toBe(false)
    expect(existsSync(join(packageDir, 'dev'))).toBe(false)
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
    expect(HOST_COPY).toContain('pengbao')
  })

  it('sanitize_rejects_host_importing_client', async () => {
    const source = await makePengbaoBotSource({ importClient: true })
    const outDir = await makeTempDir('pengbao-bot-bad-')
    await expect(sanitizeHostPackage({
      sourceDir: join(source, 'ds-bot'),
      outDir,
      notices: noticesFor(source)
    })).rejects.toThrow(/client/u)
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
    await writeFile(join(root, 'pengbao-bot.lock.json'), JSON.stringify(lock, null, 2))

    const verified = await verifyVendoredBotLock({ root })
    expect(verified.lock.version).toBe('0.4.15')
    expect(verified.tarballPath).toBe(tarballPath)
    expect(verified.lockfilePath).toBe(lockfilePath)

    await writeFile(join(root, 'pengbao-bot.lock.json'), JSON.stringify({
      ...lock,
      sha256: '0'.repeat(64)
    }, null, 2))
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/sha256/u)

    await writeFile(join(root, 'pengbao-bot.lock.json'), JSON.stringify(lock, null, 2))
    await writeFile(tarballPath, 'fake tarball with tampered bytes')
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/sha256/u)

    await writeFile(tarballPath, 'fake tarball')
    await writeFile(lockfilePath, "lockfileVersion: '9.0'\n# tampered\n")
    await expect(verifyVendoredBotLock({ root })).rejects.toThrow(/lockfile sha256/u)
  })

  it('assemble_builds_generation_with_injected_pnpm', async () => {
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
        for (const dependency of ['@dagrejs/dagre', 'jpeg-js', 'jsonrepair', 'ws', 'semver']) {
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
})