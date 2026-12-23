import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DesktopBotsError,
  MAX_BOT_BINDINGS,
  MAX_SESSION_ENTRIES,
  createDesktopBotsStore
} from '../packages/pengbao-desktop-bots/session-index.mjs'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function tempRoot() {
  const root = await mkdtemp(join(tmpdir(), 'bots-session-index-'))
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

describe('desktop bots session index', () => {
  it('crud_and_atomic_writes', async () => {
    const base = await tempRoot()
    const root = join(base, 'desktop-bots')
    const store = createDesktopBotsStore(root)
    expect(MAX_SESSION_ENTRIES).toBe(10000)

    await store.assignSession({ sessionId: 's1', botId: 'b1', source: 'bot-link' })
    await store.assignSession({ sessionId: 's2', botId: 'b1', source: 'guide' })
    let sessions = await store.readSessions()
    expect(Object.keys(sessions).sort()).toEqual(['s1', 's2'])
    expect(sessions.s1).toMatchObject({ botId: 'b1', source: 'bot-link' })
    expect(sessions.s2).toMatchObject({ botId: 'b1', source: 'guide' })
    expect(sessions.s1.assignedAt).toBeDefined()

    const saved = JSON.parse(await readFile(join(root, 'sessions.json'), 'utf8'))
    expect(saved).toMatchObject({ version: 1, sessions: { s1: { botId: 'b1', source: 'bot-link' } } })
    expect(await mode(root)).toBe(0o700)
    expect(await mode(join(root, 'sessions.json'))).toBe(0o600)

    await store.removeSessions({ sessionId: 's1' })
    sessions = await store.readSessions()
    expect(Object.keys(sessions)).toEqual(['s2'])

    await store.assignSession({ sessionId: 's3', botId: 'b2', source: 'history-create' })
    await store.removeSessions({ botId: 'b1' })
    sessions = await store.readSessions()
    expect(Object.keys(sessions)).toEqual(['s3'])

    await store.assignSession({ sessionId: 's4', botId: 'b2', source: 'import' })
    await store.assignSession({ sessionId: 's5', botId: 'b3', source: 'bot-link' })
    sessions = await store.pruneSessions(['s3', 's5'])
    expect(Object.keys(sessions).sort()).toEqual(['s3', 's5'])
    expect(Object.keys(await store.readSessions()).sort()).toEqual(['s3', 's5'])

    await writeFile(join(root, 'sessions.json'), '{', 'utf8')
    await expect(store.readSessions()).rejects.toBeInstanceOf(DesktopBotsError)
    await expect(store.readSessions()).rejects.toMatchObject({ status: 500 })
  })

  it('validates_ids_sources_and_caps', async () => {
    const base = await tempRoot()
    const store = createDesktopBotsStore(join(base, 'valid'))
    for (const invalid of [
      { sessionId: '', botId: 'b1', source: 'bot-link' },
      { sessionId: '../escape', botId: 'b1', source: 'bot-link' },
      { sessionId: 'has space', botId: 'b1', source: 'bot-link' },
      { sessionId: 's'.repeat(257), botId: 'b1', source: 'bot-link' },
      { sessionId: 's1', botId: 'bad id', source: 'bot-link' },
      { sessionId: 's1', botId: 'b1', source: 'unknown' },
      { sessionId: 's1', botId: 'b1' }
    ]) {
      await expect(store.assignSession(invalid)).rejects.toMatchObject({ status: 400 })
    }
    for (const source of ['bot-link', 'history-create', 'guide', 'import']) {
      await expect(store.assignSession({ sessionId: `s-${source}`, botId: 'b1', source })).resolves.toBeDefined()
    }

    const capped = createDesktopBotsStore(join(base, 'capped'), { limits: { sessions: 3, bindings: 1 } })
    await capped.assignSession({ sessionId: 'a1', botId: 'b1', source: 'guide' })
    await capped.assignSession({ sessionId: 'a2', botId: 'b1', source: 'guide' })
    await capped.assignSession({ sessionId: 'a3', botId: 'b1', source: 'guide' })
    await expect(capped.assignSession({ sessionId: 'a4', botId: 'b1', source: 'guide' })).rejects.toMatchObject({ status: 413 })
    // Updating an existing mapping does not add an entry.
    await expect(capped.assignSession({ sessionId: 'a1', botId: 'b2', source: 'import' })).resolves.toBeDefined()
    await capped.bindBot('b1', binding)
    expect(MAX_BOT_BINDINGS).toBe(5000)
    await expect(capped.bindBot('b2', binding)).rejects.toMatchObject({ status: 413 })
  })

  it('onboarding_and_bindings', async () => {
    const base = await tempRoot()
    const root = join(base, 'onboarding')
    const store = createDesktopBotsStore(root)
    expect(await store.readOnboarding()).toEqual({ guideSeen: false })
    expect(await store.markGuideSeen()).toEqual({ guideSeen: true })
    expect(await store.readOnboarding()).toEqual({ guideSeen: true })
    expect(await store.markGuideSeen(false)).toEqual({ guideSeen: false })
    expect(JSON.parse(await readFile(join(root, 'onboarding.json'), 'utf8'))).toEqual({ version: 1, guideSeen: false })
    expect(await mode(join(root, 'onboarding.json'))).toBe(0o600)

    expect(await store.readBindings()).toEqual({})
    const bound = await store.bindBot('b1', binding)
    expect(bound.b1).toMatchObject(binding)
    expect(typeof bound.b1.updatedAt).toBe('number')
    expect((await store.readBindings()).b1).toMatchObject(binding)
    // SemVer build metadata (`+`) is valid in a generation id.
    const buildMetadata = {
      ...binding,
      version: '1.2.3+build.5',
      generationId: '1.2.3+build.5-aaaaaaaaaaaa'
    }
    const buildStore = createDesktopBotsStore(join(base, 'onboarding-build'))
    const boundBuild = await buildStore.bindBot('b3', buildMetadata)
    expect(boundBuild.b3).toMatchObject(buildMetadata)
    const saved = JSON.parse(await readFile(join(root, 'bot-sources.json'), 'utf8'))
    expect(saved).toMatchObject({ version: 1, bindings: { b1: { entryId: binding.entryId, teamId: 'team-1' } } })
    expect(await mode(join(root, 'bot-sources.json'))).toBe(0o600)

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

    const unbound = await store.unbindBot('b1')
    expect(unbound.b1).toBeUndefined()
    expect(await store.readBindings()).toEqual({})
  })

  it('two_roots_are_isolated', async () => {
    const base = await tempRoot()
    const first = createDesktopBotsStore(join(base, 'account-a'))
    const second = createDesktopBotsStore(join(base, 'account-b'))
    await first.assignSession({ sessionId: 's1', botId: 'b1', source: 'guide' })
    await first.markGuideSeen(true)
    await first.bindBot('b1', binding)

    expect(await first.readSessions()).toHaveProperty('s1')
    expect(await second.readSessions()).toEqual({})
    expect(await second.readOnboarding()).toEqual({ guideSeen: false })
    expect(await second.readBindings()).toEqual({})
  })
})
