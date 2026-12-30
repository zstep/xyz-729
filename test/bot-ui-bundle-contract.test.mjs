import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { afterEach, describe, expect, it } from 'vitest'
import { extract as extractTar } from 'tar'
import {
  BOT_UI_ALLOWED_EXTERNALS,
  BOT_UI_ARTIFACT,
  BOT_UI_FORBIDDEN_MARKERS,
  BOT_UI_MAX_BYTES,
  assertBotUiDirectory,
  validateBotUiClientSource,
  validateBotUiLock
} from '../build/bot-runtime-validation.mjs'

const projectRoot = join(import.meta.dirname, '..')
const roots = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

function sha256(data) {
  return createHash('sha256').update(data).digest('hex')
}

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

function requireIds(bundle) {
  return [...new Set([...bundle.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/gu)].map(match => match[1]))].sort()
}

describe('vendored bot UI bundle contract', () => {
  it('matches the lock, manifest, tarball and prepared directories', async () => {
    const lock = await readJson(join(projectRoot, 'pengbao-bot-ui.lock.json'))
    const hostLock = await readJson(join(projectRoot, 'pengbao-bot.lock.json'))
    validateBotUiLock(lock, { hostLock })
    expect(lock.version).toBe(hostLock.version)

    const tarballPath = join(projectRoot, lock.tarball)
    const tarball = await readFile(tarballPath)
    expect(sha256(tarball)).toBe(lock.sha256)

    const extracted = await mkdtemp(join(tmpdir(), 'pengbao-bot-ui-tarball-'))
    roots.push(extracted)
    await extractTar({ file: tarballPath, cwd: extracted, strict: true, preservePaths: false })
    const packageDir = join(extracted, 'package')
    const packageManifest = await readJson(join(packageDir, 'manifest.json'))
    expect(packageManifest).toMatchObject({
      schema: 1,
      pluginName: 'pengbao-desktop-bot-ui',
      version: lock.version,
      sha256: lock.artifactSha256
    })
    expect(await readFile(join(packageDir, 'LICENSE'), 'utf8')).toContain('Apache License')
    expect((await readFile(join(packageDir, 'NOTICE'), 'utf8')).length).toBeGreaterThan(100)
    assertBotUiDirectory(packageDir, lock)
    const packagedBundle = await readFile(join(packageDir, BOT_UI_ARTIFACT), 'utf8')
    expect(Buffer.byteLength(packagedBundle)).toBe(packageManifest.bytes)

    const preparedDir = join(projectRoot, '.build', 'pengbao-bot', 'ui')
    const prepared = assertBotUiDirectory(preparedDir, lock)
    expect(prepared).toMatchObject({
      pluginName: 'pengbao-desktop-bot-ui',
      version: lock.version,
      bytes: packageManifest.bytes,
      artifactSha256: lock.artifactSha256
    })
    expect(await readJson(join(preparedDir, 'manifest.json'))).toEqual(packageManifest)
    expect(await readFile(join(preparedDir, BOT_UI_ARTIFACT), 'utf8')).toBe(packagedBundle)
    expect(await readFile(join(projectRoot, 'packages', 'pengbao-desktop-bot-ui', 'client.js'), 'utf8')).toBe(packagedBundle)
  })

  it('registers the DSH module id and stays within externals, size and forbidden-marker budgets', async () => {
    const lock = await readJson(join(projectRoot, 'pengbao-bot-ui.lock.json'))
    const manifest = await readJson(join(projectRoot, '.build', 'pengbao-bot', 'ui', 'manifest.json'))
    const bundle = await readFile(join(projectRoot, '.build', 'pengbao-bot', 'ui', BOT_UI_ARTIFACT), 'utf8')
    const validated = validateBotUiClientSource(bundle, {
      expectedBytes: manifest.bytes,
      expectedSha256: lock.artifactSha256
    })
    expect(validated.sha256).toBe(lock.artifactSha256)
    expect(validated.bytes).toBeLessThanOrEqual(BOT_UI_MAX_BYTES)

    expect(bundle).toContain('window.__ModuleLoader__.load({')
    expect(bundle).toMatch(/id:\s*'pengbao-desktop-bot-ui'/)
    const requires = requireIds(bundle)
    expect(requires).toContain('react')
    for (const id of requires) {
      expect(BOT_UI_ALLOWED_EXTERNALS, id).toContain(id)
      expect(manifest.externals, id).toContain(id)
    }
    for (const marker of BOT_UI_FORBIDDEN_MARKERS) {
      expect(bundle.includes(marker), marker).toBe(false)
    }
    // Locale prose may mention "conversation"; no slot names may appear.
    for (const slot of ['conversation.composer', 'conversation.input', 'conversation.chat', 'conversation.user']) {
      expect(bundle.includes(slot), slot).toBe(false)
    }
    expect(bundle.includes('function apply') || bundle.includes('apply:') || bundle.includes('exports.apply')).toBe(true)
  })

  it('loads through the DSH module loader wrapper and exports apply/inject', async () => {
    const bundle = await readFile(join(projectRoot, '.build', 'pengbao-bot', 'ui', BOT_UI_ARTIFACT), 'utf8')
    let definition
    vm.runInNewContext(bundle, {
      window: { __ModuleLoader__: { load(value) { definition = value } } },
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      queueMicrotask
    })
    expect(definition).toMatchObject({ id: 'pengbao-desktop-bot-ui' })
    expect(typeof definition.factory).toBe('function')
    const stub = new Proxy(function () {}, {
      get(_target, property) {
        if (property === 'then') return undefined
        if (property === Symbol.toPrimitive) return () => ''
        return stub
      },
      apply() { return stub },
      construct() { return {} }
    })
    const requested = []
    const client = definition.factory(name => {
      requested.push(name)
      return stub
    })
    expect([...new Set(requested)].every(name => BOT_UI_ALLOWED_EXTERNALS.includes(name))).toBe(true)
    expect(typeof client.apply).toBe('function')
    expect(Array.isArray(client.inject)).toBe(true)
  })

  it('declares the local host placeholder package and generated client is ignored', async () => {
    const manifest = await readJson(join(projectRoot, 'packages', 'pengbao-desktop-bot-ui', 'package.json'))
    expect(manifest).toMatchObject({
      name: 'pengbao-desktop-bot-ui',
      private: true,
      type: 'module',
      main: './index.js',
      license: 'Apache-2.0',
      exports: {
        '.': './index.js',
        './client': './client.js',
        './package.json': './package.json'
      }
    })
    expect(manifest.dsh?.client?.platform).toBe('web')
    expect(manifest.dsh.client.inject).toEqual(expect.arrayContaining([
      '@deepseek-ai/dsh-client-modules',
      '@deepseek-ai/dsh-client-locale',
      '@deepseek-ai/dsh-client-ui-layout',
      '@deepseek-ai/dsh-client-ui-sidebar',
      '@deepseek-ai/dsh-client-ui-workspace',
      '@deepseek-ai/dsh-client-ui-settings'
    ]))
    const host = await readFile(join(projectRoot, 'packages', 'pengbao-desktop-bot-ui', 'index.js'), 'utf8')
    expect(host).toContain("export const name = 'pengbao-desktop-bot-ui'")
    expect(host).toContain('export function apply()')

    const root = await readJson(join(projectRoot, 'package.json'))
    const lock = await readJson(join(projectRoot, 'package-lock.json'))
    expect(root.version).toMatch(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/u)
    expect(lock.version).toBe(root.version)
    expect(lock.packages?.['']?.version).toBe(root.version)
    expect(root.dependencies['pengbao-desktop-bot-ui']).toBe('file:packages/pengbao-desktop-bot-ui')
    for (const script of ['bot:ui:vendor', 'bot:ui:prepare']) {
      expect(root.scripts[script]).toMatch(/^node scripts\/bot\//u)
    }
    expect(root.scripts.dev).toContain('npm run bot:ui:prepare')
    expect(root.scripts.build).toContain('npm run bot:ui:prepare')
    expect(root.scripts.pretest).toContain('npm run bot:ui:prepare')
    expect(root.scripts.build.indexOf('npm run bot:prepare')).toBeLessThan(root.scripts.build.indexOf('npm run bot:ui:prepare'))
    expect(root.scripts.build.indexOf('npm run bot:ui:prepare')).toBeLessThan(root.scripts.build.indexOf('electron-vite build'))
    const gitignore = await readFile(join(projectRoot, '.gitignore'), 'utf8')
    expect(gitignore).toContain('/packages/pengbao-desktop-bot-ui/client.js')
  })
})
