import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { BotPackageError } from '../packages/pengbao-desktop-bots/bot-package.mjs'
import { createTemplateStore } from '../packages/pengbao-desktop-bots/template-store.mjs'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function tempRoot() {
  const root = await mkdtemp(join(tmpdir(), 'bots-templates-'))
  roots.push(root)
  return root
}

function manifest(version = '1.0.0', overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'demo-bot',
    version,
    name: '演示 Bot',
    description: '一个演示 Bot',
    identityPrompt: 'You are a helpful demo bot.',
    skills: [{ name: 'helper' }],
    workdirInit: [{ path: 'notes.md' }],
    ...overrides
  }
}

function files(label = 'v1') {
  return {
    'skills/helper/SKILL.md': Buffer.from('---\nname: helper\n---\n# Helper\n'),
    'workdir/notes.md': Buffer.from(`${label}\n`)
  }
}

function source(version, sha256, bytes) {
  return {
    entryId: 'entry-1',
    packageId: 'demo-bot',
    version,
    sha256,
    bytes,
    scope: 'enterprise',
    teamId: ''
  }
}

async function caughtAsync(promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to reject.')
}

describe('bot template store', () => {
  it('install_versions_and_rollback', async () => {
    const root = await tempRoot()
    const store = createTemplateStore({ botRoot: root })
    expect(await store.listTemplates()).toEqual([])

    const sha1 = '1'.repeat(64)
    const source1 = source('1.0.0', sha1, 100)
    const v1 = await store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('1.0.0'),
      files: files('v1'),
      source: source1,
      sha256: sha1
    })
    const gen1 = `1.0.0-${sha1.slice(0, 12)}`
    expect(v1.generationId).toBe(gen1)
    expect((await store.current('entry-1')).generationId).toBe(gen1)
    expect(await store.previous('entry-1')).toBeNull()

    const genDir = join(root, 'templates', 'entry-1', 'generations', gen1)
    const botJson = JSON.parse(await readFile(join(genDir, 'bot.json'), 'utf8'))
    expect(botJson.version).toBe('1.0.0')
    expect((await readFile(join(genDir, 'skills', 'helper', 'SKILL.md'), 'utf8')).startsWith('---')).toBe(true)
    expect(await readFile(join(genDir, 'workdir', 'notes.md'), 'utf8')).toBe('v1\n')
    expect((await stat(join(root, 'templates', 'entry-1', 'current.json'))).mode & 0o777).toBe(0o600)

    const sha2 = '2'.repeat(64)
    const source2 = source('1.1.0', sha2, 200)
    const v2 = await store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('1.1.0'),
      files: files('v2'),
      source: source2,
      sha256: sha2
    })
    const gen2 = `1.1.0-${sha2.slice(0, 12)}`
    expect(v2.generationId).toBe(gen2)
    expect((await store.current('entry-1')).generationId).toBe(gen2)
    expect((await store.previous('entry-1')).generationId).toBe(gen1)

    const listed = await store.listTemplates()
    expect(listed).toEqual([{
      entryId: 'entry-1',
      current: gen2,
      previous: gen1,
      generations: [gen1, gen2]
    }])

    const installed = await store.readGeneration('entry-1', gen1)
    expect(installed.generationId).toBe(gen1)
    expect(installed.manifest.version).toBe('1.0.0')
    expect(installed.source).toEqual(source1)
    expect(installed.files['workdir/notes.md'].toString('utf8')).toBe('v1\n')

    const rolled = await store.switchToPrevious('entry-1')
    expect(rolled.generationId).toBe(gen1)
    expect(rolled.manifest.version).toBe('1.0.0')
    expect(rolled.files['workdir/notes.md'].toString('utf8')).toBe('v1\n')
    expect(rolled.source).toEqual(source1)
    expect((await store.current('entry-1')).generationId).toBe(gen1)
    expect((await store.previous('entry-1')).generationId).toBe(gen2)

    const toggled = await store.switchToPrevious('entry-1')
    expect(toggled.generationId).toBe(gen2)
    expect((await store.current('entry-1')).generationId).toBe(gen2)
    expect((await store.previous('entry-1')).generationId).toBe(gen1)

    const sha3 = '3'.repeat(64)
    await store.installTemplate({
      entryId: 'entry-single',
      manifest: manifest('1.0.0'),
      files: files('single'),
      sha256: sha3
    })
    const noPrevious = await caughtAsync(store.switchToPrevious('entry-single'))
    expect(noPrevious.status).toBe(400)
    expect(noPrevious.code).toBe('bot_no_previous_template')
    const missing = await caughtAsync(store.switchToPrevious('entry-missing'))
    expect(missing.status).toBe(400)
    expect(missing.code).toBe('bot_no_previous_template')
  })

  it('failed_install_preserves_current', async () => {
    const root = await tempRoot()
    const store = createTemplateStore({ botRoot: root })
    const sha1 = 'a'.repeat(64)
    const v1 = await store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('1.0.0'),
      files: files('v1'),
      sha256: sha1
    })
    const gen1 = v1.generationId

    const sha2 = 'b'.repeat(64)
    const traversal = await caughtAsync(store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('2.0.0'),
      files: { ...files('v2'), '../evil.md': Buffer.from('evil') },
      sha256: sha2
    }))
    expect(traversal).toBeInstanceOf(BotPackageError)
    expect(traversal.status).toBe(400)

    const sensitive = await caughtAsync(store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('2.0.0'),
      files: { ...files('v2'), 'memory/a.md': Buffer.from('memory') },
      sha256: sha2
    }))
    expect(sensitive).toBeInstanceOf(BotPackageError)
    expect(sensitive.status).toBe(400)

    const badManifest = await caughtAsync(store.installTemplate({
      entryId: 'entry-1',
      manifest: manifest('2.0.0', { version: 'not-semver' }),
      files: files('v2'),
      sha256: sha2
    }))
    expect(badManifest).toBeInstanceOf(BotPackageError)

    expect((await store.current('entry-1')).generationId).toBe(gen1)
    expect(await store.previous('entry-1')).toBeNull()
    const generations = await readdir(join(root, 'templates', 'entry-1', 'generations'))
    expect(generations).toEqual([gen1])
  })

  it('two_bot_roots_are_isolated', async () => {
    const rootA = await tempRoot()
    const rootB = await tempRoot()
    const storeA = createTemplateStore({ botRoot: rootA })
    const storeB = createTemplateStore({ botRoot: rootB })
    const sha = 'c'.repeat(64)

    await storeA.installTemplate({
      entryId: 'entry-a',
      manifest: manifest('1.0.0'),
      files: files('a'),
      sha256: sha
    })
    await storeB.installTemplate({
      entryId: 'entry-b',
      manifest: manifest('1.0.0', { id: 'other-bot' }),
      files: files('b'),
      sha256: sha
    })

    expect((await storeA.listTemplates()).map(item => item.entryId)).toEqual(['entry-a'])
    expect((await storeB.listTemplates()).map(item => item.entryId)).toEqual(['entry-b'])
    expect(await storeA.current('entry-b')).toBeNull()
    expect(await storeB.current('entry-a')).toBeNull()

    const genA = `1.0.0-${sha.slice(0, 12)}`
    const readA = await storeA.readGeneration('entry-a', genA)
    expect(readA.files['workdir/notes.md'].toString('utf8')).toBe('a\n')
    const readB = await storeB.readGeneration('entry-b', genA)
    expect(readB.files['workdir/notes.md'].toString('utf8')).toBe('b\n')
  })
})
