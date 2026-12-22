import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { projectRoot } from './patch-path'

interface ClientModuleExports {
  createClientModuleSystem(
    target: { mode: string; pendingQueue: unknown[]; load?: (registration: unknown) => void },
    bootstrap: { id: string; exports: unknown },
    options: { boot: unknown; staticModules: readonly unknown[] }
  ): {
    entries: {
      state: { getSnapshot(): { failures: Array<{ id: string; message: string }> } }
      start(loader: FakeLoader, manifest: unknown): Promise<void>
    }
    manifest: unknown
  }
}

interface FakeEntry {
  id: string
  options: { id?: string; name: string }
  failure?: Error
  fiber?: { state: number }
}

interface FakeLoader {
  ctx: { effect(register: () => unknown): void; on(event: string, callback: (...args: unknown[]) => unknown, options?: { prepend: boolean }): void }
  ensureId(options: FakeEntry['options']): string
  create(options: FakeEntry['options'], parent: null, position: number, settleFailure: boolean): Promise<string>
  resolve(id: string): FakeEntry
  await(): Promise<void>
}

async function loadClientModules(): Promise<ClientModuleExports> {
  const source = await readFile(
    join(projectRoot, 'node_modules/@deepseek-ai/dsh-client-modules/lib/client.js'),
    'utf8'
  )
  let loaded: ClientModuleExports | undefined
  vm.runInNewContext(source, {
    structuredClone,
    window: {
      __ModuleLoader__: {
        load({ factory }: { factory: (require: (name: string) => never) => ClientModuleExports }) {
          loaded = factory((name) => { throw new Error(`unexpected require: ${name}`) })
        }
      }
    }
  })
  if (!loaded) throw new Error('client modules bundle did not register')
  return loaded
}

function boot(rows: Array<string | { id: string; inject: string[] }>): {
  rev: string
  entries: Array<{ id: string; url: string; rev: string; inject: string[] }>
  batches: Array<{ phase: string; url: string; rev: string; entries: string[] }>
} {
  const entries = rows.map(row => {
    const id = typeof row === 'string' ? row : row.id
    return {
      id,
      url: `/plugins/${id}/client.js?rev=1`,
      rev: '1',
      inject: typeof row === 'string' ? [] : row.inject
    }
  })
  return {
    rev: 'boot-1',
    entries,
    batches: [{ phase: 'application', url: '/??all/client.js&rev=1', rev: '1', entries: entries.map(({ id }) => id) }]
  }
}

function failingLoader(message = 'incompatible client API'): FakeLoader {
  const entries = new Map<string, FakeEntry>()
  return {
    ctx: { effect(register) { register() }, on() {} },
    ensureId(options) {
      options.id ??= options.name
      return options.id
    },
    async create(options, _parent, _position, settleFailure) {
      expect(settleFailure).toBe(true)
      const id = options.id ?? options.name
      entries.set(id, { id, options, failure: new Error(message) })
      return id
    },
    resolve(id) {
      const entry = entries.get(id)
      if (!entry) throw new Error(`missing entry ${id}`)
      return entry
    },
    async await() {}
  }
}

describe('client module failure isolation', () => {
  it('keeps client boot alive and records a failed third-party plugin', async () => {
    const api = await loadClientModules()
    const wire = boot(['broken-plugin'])
    const modules = api.createClientModuleSystem(
      { mode: 'queue', pendingQueue: [] },
      { id: '@deepseek-ai/dsh-client-modules', exports: api },
      { boot: wire, staticModules: [] }
    )

    await expect(modules.entries.start(failingLoader(), modules.manifest)).resolves.toBeUndefined()
    expect(modules.entries.state.getSnapshot().failures).toEqual([{
      id: 'broken-plugin',
      message: 'Error: incompatible client API'
    }])
  })

  it('isolates multiple third-party activation failures without an AggregateError', async () => {
    const api = await loadClientModules()
    const wire = boot(['first-broken', 'second-broken'])
    const modules = api.createClientModuleSystem(
      { mode: 'queue', pendingQueue: [] },
      { id: '@deepseek-ai/dsh-client-modules', exports: api },
      { boot: wire, staticModules: [] }
    )

    await expect(modules.entries.start(failingLoader(), modules.manifest)).resolves.toBeUndefined()
    expect(modules.entries.state.getSnapshot().failures).toEqual([
      { id: 'first-broken', message: 'Error: incompatible client API' },
      { id: 'second-broken', message: 'Error: incompatible client API' }
    ])
  })

  it('still rejects a failed required core client module with the module id and cause', async () => {
    const api = await loadClientModules()
    const wire = boot(['@deepseek-ai/dsh-client-ui-renderer'])
    const modules = api.createClientModuleSystem(
      { mode: 'queue', pendingQueue: [] },
      { id: '@deepseek-ai/dsh-client-modules', exports: api },
      { boot: wire, staticModules: [] }
    )

    await expect(modules.entries.start(failingLoader(), modules.manifest)).rejects.toThrow(
      /@deepseek-ai\/dsh-client-ui-renderer: (?:Error: )?incompatible client API/
    )
  })

  it('keeps the failure summary in the fatal error when multiple core modules fail', async () => {
    const api = await loadClientModules()
    const wire = boot([
      '@deepseek-ai/dsh-client-ui-renderer',
      '@deepseek-ai/dsh-client-ui-chat'
    ])
    const modules = api.createClientModuleSystem(
      { mode: 'queue', pendingQueue: [] },
      { id: '@deepseek-ai/dsh-client-modules', exports: api },
      { boot: wire, staticModules: [] }
    )

    await expect(modules.entries.start(failingLoader(), modules.manifest)).rejects.toThrow(
      /required client modules failed to activate: @deepseek-ai\/dsh-client-ui-renderer: .*; @deepseek-ai\/dsh-client-ui-chat: /
    )
  })
})
