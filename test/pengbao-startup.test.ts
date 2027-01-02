import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { PengbaoAccountController } from '../src/main/enterprise/account-controller'
import { PengbaoClient } from '../src/main/enterprise/client'

function fixture({ stored, port = 1234 }: { stored?: { port: number; token: string }; port?: number } = {}) {
  const source = readFileSync(new URL('../src/main/shell/app.ts', import.meta.url), 'utf8')
  const start = source.indexOf('async function activateAccount(')
  const end = source.indexOf('function revokePrivateLeases(', start)
  const code = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }
  }).outputText
  const gateway = { url: `http://127.0.0.1:${port}`, port, capabilityToken: 'fixture-token' }
  const resolvedGate = vi.fn()
  const models = vi.fn(async () => [{ id: 'test-model' }])
  const removeOverlay = vi.fn(async () => {})
  const assertModels = vi.fn()
  const startGateway = vi.fn(async (_options: unknown) => gateway)
  const endpointStore = {
    load: vi.fn(async () => stored),
    save: vi.fn(async () => {})
  }
  const manualToken = 'r'.repeat(32)
  const context = {
    accountCleanupBlocked: false,
    activeAccount: undefined,
    activeBotIdentity: undefined,
    accountGateway: undefined,
    accountModels: [],
    accountGateResolve: resolvedGate,
    accountClient: { models },
    resolveBotIdentity: vi.fn(async () => ({ id: 'fixture-user', name: 'Fixture', teams: [], isAdmin: false })),
    app: { getPath: () => 'isolated-test-profile', relaunch: vi.fn(), quit: vi.fn() },
    skipQuitConfirmation: false,
    pengbaoAccountPaths: () => ({ home: 'isolated-test-home/account', partition: 'test' }),
    startPengbaoGateway: startGateway,
    assertServableModels: assertModels,
    removePengbaoProviderOverlay: removeOverlay,
    accountHome: () => 'isolated-test-home/account',
    dirname: () => 'isolated-test-home',
    join: (...parts: string[]) => parts.join('/'),
    randomBytes: (length: number) => ({ toString: () => manualToken.slice(0, length) }),
    safeStorage: {},
    pengbaoSecretStore: () => ({}),
    createManualEndpointStore: () => endpointStore,
    createPengbaoKnowledgeClient: () => ({ updateToken: () => {} }),
    createPengbaoEcombusBindingClient: () => ({ updateToken: () => {} }),
    createPengbaoEcombusActionsClient: () => ({ updateToken: () => {} }),
    ecombusActionConfirmations: { clear: vi.fn() },
    injectEcombusConfirmationArguments: (_confirmations: unknown, _toolName: string, args: unknown) => args
  }
  const activate: ConstructorParameters<typeof PengbaoAccountController>[0]['activate'] =
    runInNewContext(code + ';activateAccount', context)
  const client = new PengbaoClient({
    fetch: vi.fn(async () => Response.json({
      token: 'fixture-token', id: 'fixture-user', role: 'user', name: 'Fixture'
    }))
  })
  const controller = new PengbaoAccountController({
    client,
    store: { load: async () => ({ token: 'fixture-token' }), save: async () => {}, clear: async () => {} },
    activate,
    deactivate: async () => {}
  })
  return { controller, context, gateway, resolvedGate, models, removeOverlay, assertModels, startGateway, endpointStore, manualToken, app: context.app }
}

describe('Pengbao account activation', () => {
  it.each(['restore', 'sign-in'] as const)('starts the gateway and resolves the boot gate on %s', async method => {
    const f = fixture()
    const state = method === 'restore'
      ? await f.controller.restore()
      : await f.controller.signIn({ email: 'fixture@example.test', password: 'fixture-password' })
    expect(state.phase).toBe('signed-in')
    expect(f.startGateway).toHaveBeenCalledOnce()
    expect(f.models).toHaveBeenCalledOnce()
    expect(f.assertModels).toHaveBeenCalledOnce()
    expect(f.removeOverlay).toHaveBeenCalledWith('isolated-test-home/account')
    expect(f.context.accountGateway).toBe(f.gateway)
    expect(f.context.activeAccount).toEqual({ home: 'isolated-test-home/account', partition: 'test' })
    expect(f.resolvedGate).toHaveBeenCalledOnce()
    expect(f.context.accountGateResolve).toBeUndefined()
    const call = f.startGateway.mock.calls[0]?.[0] as { manualToken?: string; listenPort?: number } | undefined
    expect(call).toMatchObject({ manualToken: f.manualToken })
    expect(call?.listenPort).toBeUndefined()
    expect(f.endpointStore.save).toHaveBeenCalledWith({ port: 1234, token: f.manualToken })
  })

  it('relaunches after signing in again so a runtime sign-out gets a fresh Host', async () => {
    const f = fixture()
    ;(f.context as { accountGateResolve?: () => void }).accountGateResolve = undefined
    const state = await f.controller.restore()
    expect(state.phase).toBe('signed-in')
    expect(f.resolvedGate).not.toHaveBeenCalled()
    expect(f.startGateway).toHaveBeenCalledOnce()
    expect(f.context.skipQuitConfirmation).toBe(true)
    expect(f.app.relaunch).toHaveBeenCalledOnce()
    expect(f.app.quit).toHaveBeenCalledOnce()
  })

  it('reuses a stored manual gateway endpoint across restarts', async () => {
    const stored = { port: 4321, token: 's'.repeat(43) }
    const f = fixture({ stored, port: 4321 })
    expect((await f.controller.restore()).phase).toBe('signed-in')
    expect(f.startGateway.mock.calls[0]?.[0]).toMatchObject({ listenPort: 4321, manualToken: stored.token })
    expect(f.endpointStore.save).not.toHaveBeenCalled()
  })

  it('persists a new port when the preferred port was taken', async () => {
    const stored = { port: 4321, token: 's'.repeat(43) }
    const f = fixture({ stored, port: 5432 })
    expect((await f.controller.restore()).phase).toBe('signed-in')
    expect(f.endpointStore.save).toHaveBeenCalledWith({ port: 5432, token: stored.token })
  })

  it('rejects a second identity without a clean teardown', async () => {
    const f = fixture()
    await f.controller.restore()
    const second = await f.controller.signIn({ email: 'fixture@example.test', password: 'fixture-password' })
    expect(second.phase).toBe('signed-in')
    expect(f.startGateway).toHaveBeenCalledOnce()
  })
})