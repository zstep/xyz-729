import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { SESSION_FORMAT_VERSION, SessionId } from '@deepseek-ai/dsh-session'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import Storage from '@deepseek-ai/dsh-storage'
import * as StorageDomain from '@deepseek-ai/dsh-storage-domain'
import * as JsonStorage from '@deepseek-ai/dsh-storage-json'
import WorkspaceRegistry from '@deepseek-ai/dsh-workspace'
import { describe, expect, it } from 'vitest'
import { patchPath, projectRoot } from './patch-path'

describe('default Workspace initialization with existing Bot sessions', () => {
  it('keeps the patched first-use condition in both installed implementations and the patch file', async () => {
    const [patch, main, types] = await Promise.all([
      readFile(patchPath('@deepseek-ai/dsh-workspace'), 'utf8'),
      readFile(path.join(projectRoot, 'node_modules', '@deepseek-ai', 'dsh-workspace', 'lib', 'index.js'), 'utf8'),
      readFile(path.join(projectRoot, 'node_modules', '@deepseek-ai', 'dsh-workspace', 'lib', 'types', 'index.js'), 'utf8')
    ])
    const marker = 'defaultWorkspaceId still permanently disables'
    for (const source of [patch, main, types]) {
      expect(source).toContain(marker)
      expect(source).toContain('if (state.workspaceIds.length > 0)')
    }
    expect(main).not.toContain('sessions.list().length > 0 || (await this.listStoredHeaders()).length > 0')
    expect(types).not.toContain('|| sessions.list().length > 0 || (await this.listStoredHeaders()).length > 0')
  })

  it('creates the default Workspace after a cwd-only Bot Session already exists, while deletion still disables recreation', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'pengbao-workspace-default-'))
    const ctx = new Context()
    try {
      await ctx.plugin(Storage)
      await ctx.plugin(JsonStorage, { root: path.join(root, 'storage') })
      await ctx.plugin(StorageDomain, { backend: 'json' })
      await ctx.plugin(JsonlSessionPersistence, { root: path.join(root, 'sessions'), compression: 'none' })
      await ctx.plugin(WorkspaceRegistry)

      const botDir = path.join(root, 'PengBao Bot', 'Chief')
      const botSession = SessionId('bot-session-before-default-workspace')
      const handle = await ctx.sessionPersistence.create({
        version: SESSION_FORMAT_VERSION,
        id: botSession,
        createdAt: Date.now(),
        cwd: botDir,
        isSeeded: false
      })
      try {
        await handle.flush()
      } finally {
        await handle.close()
      }
      expect((await ctx.sessionPersistence.list()).map(snapshot => snapshot.header.id)).toContain(botSession)

      const requested = path.join(root, 'Documents', 'deepseek-harness', 'default-workspace')
      const workspace = await ctx.workspaceRegistry.initializeDefault(async () => requested)
      expect(workspace).toBeDefined()
      expect(workspace?.title).toBe('default-workspace')
      expect(workspace?.path).toBe(await realpath(requested))
      expect(workspace?.sessionIds).not.toContain(botSession)
      expect(ctx.workspaceRegistry.list().map(entry => entry.id)).toEqual([workspace?.id])

      const repeated = await ctx.workspaceRegistry.initializeDefault(async () => {
        throw new Error('directory resolver must not run after first-use initialization')
      })
      expect(repeated?.id).toBe(workspace?.id)

      await ctx.workspaceRegistry.delete(workspace!.id)
      const afterDelete = await ctx.workspaceRegistry.initializeDefault(async () => {
        throw new Error('directory resolver must not run after the default Workspace was deleted')
      })
      expect(afterDelete).toBeUndefined()
      expect(ctx.workspaceRegistry.list()).toEqual([])
    } finally {
      await ctx.fiber.dispose()
      await rm(root, { recursive: true, force: true })
    }
  })
})
