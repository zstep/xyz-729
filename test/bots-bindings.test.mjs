import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DesktopBotsError,
  MAX_BOT_BINDINGS,
  createDesktopBotsStore,
  normalizeBinding
} from '../packages/pengbao-desktop-bots/bot-bindings.mjs'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function tempRoot() {
  const root = await mkdtemp(join(tmpdir(), 'bots-bindings-'))
  roots.push(root)
  return root
}

const binding = {
  entryId: 'pengbao/demo-bot-12345678',
  packageId: 'demo-bot',
  version: '1.2.3',
  sha256: 'a'.repeat(64),
  scope: 'team',
  teamId: 'team-1',
  teamName: 'Team One',
  generationId: '1.2.3-aaaaaaaaaaaa'
}

async function mode(path) {
  return (await stat(path)).mode & 0o777
}

describe('desktop bots bindings store', () => {
  it('binds, persists atomically and unbinds with 0700/0600 modes', async () => {
    const base = await tempRoot()
    const root = join(base, 'desktop-bots')
    const store = createDesktopBotsStore(root)
    expect(MAX_BOT_BINDINGS).toBe(5000)

    expect(await store.readBindings()).toEqual({})
    const bound = await store.bindBot('b1', binding)
    expect(bound.b1).toMatchObject(binding)
    expect(typeof bound.b1.updatedAt).toBe('number')
    expect((await store.readBindings()).b1).toMatchObject(binding)
    expect(await mode(root)).toBe(0o700)

    const saved = JSON.parse(await readFile(join(root, 'bot-sources.json'), 'utf8'))
    expect(saved).toMatchObject({ version: 1, bindings: { b1: { entryId: binding.entryId, teamId: 'team-1' } } })
    expect(await mode(join(root, 'bot-sources.json'))).toBe(0o600)

    const unbound = await store.unbindBot('b1')
    expect(unbound.b1).toBeUndefined()
    expect(await store.readBindings()).toEqual({})

    await writeFile(join(root, 'bot-sources.json'), '{', 'utf8')
    await expect(store.readBindings()).rejects.toBeInstanceOf(DesktopBotsError)
    await expect(store.readBindings()).rejects.toMatchObject({ status: 500 })
  })

  it('validates bindings, ids and the binding cap', async () => {
    const base = await tempRoot()
    const store = createDesktopBotsStore(join(base, 'valid'), { limits: { bindings: 1 } })
    for (const invalid of [
      { ...binding, entryId: '' },
      { ...binding, packageId: 'Bad Name' },
      { ...binding, version: 'v1' },
      { ...binding, sha256: 'a'.repeat(63) },
      { ...binding, scope: 'public' },
      { ...binding, teamId: '' },
      { ...binding, generationId: '' }
    ]) {
      await expect(store.bindBot('b2', invalid)).rejects.toMatchObject({ status: 400 })
    }
    await expect(store.bindBot('bad id', binding)).rejects.toMatchObject({ status: 400 })
    expect(() => normalizeBinding(null)).toThrow(DesktopBotsError)

    await store.bindBot('b1', binding)
    await expect(store.bindBot('b2', binding)).rejects.toMatchObject({ status: 413 })
    // Updating an existing binding does not count against the cap.
    await expect(store.bindBot('b1', { ...binding, version: '1.2.4' })).resolves.toBeDefined()

    // SemVer build metadata (`+`) is valid in a generation id.
    const buildMetadata = {
      ...binding,
      version: '1.2.3+build.5',
      generationId: '1.2.3+build.5-aaaaaaaaaaaa'
    }
    const buildStore = createDesktopBotsStore(join(base, 'build'))
    const boundBuild = await buildStore.bindBot('b3', buildMetadata)
    expect(boundBuild.b3).toMatchObject(buildMetadata)
  })

  it('keeps two roots isolated', async () => {
    const base = await tempRoot()
    const first = createDesktopBotsStore(join(base, 'account-a'))
    const second = createDesktopBotsStore(join(base, 'account-b'))
    await first.bindBot('b1', binding)

    expect(await first.readBindings()).toHaveProperty('b1')
    expect(await second.readBindings()).toEqual({})
  })
})
