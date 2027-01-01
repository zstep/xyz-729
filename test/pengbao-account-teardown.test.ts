import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { afterEach, describe, expect, it, vi } from 'vitest'

function fixture({ switching = true, quitting = false } = {}) {
  const source = readFileSync(new URL('../src/main/shell/app.ts', import.meta.url), 'utf8')
  const start = source.indexOf('async function deactivateAccount(')
  const end = source.indexOf('/** Block Harness startup until', start)
  const code = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText
  const gatewayStop = vi.fn(async () => {})
  const backendStop = vi.fn(async () => {})
  const flush = vi.fn()
  const showAccountWindow = vi.fn()
  const revokeLeases = vi.fn()
  const revokeMcpLease = vi.fn()
  const removeMcpOverlay = vi.fn(async () => {})
  const revokeWorkbenchMarketLease = vi.fn()
  const removeWorkbenchMarketOverlay = vi.fn(async () => {})
  const removeTeamPluginMarketOverlay = vi.fn(async () => {})
  const removeBotMarketOverlay = vi.fn(async () => {})
  const removeBotRuntimeOverlay = vi.fn(async () => {})
  const removeWebSearchOverlay = vi.fn(async () => {})
  const revokeKnowledgePluginKey = vi.fn(async () => {})
  const knowledgeStore = { load: async () => undefined, save: async () => {}, clear: async () => {} }
  const context = {
    knowledgeClient: { updateToken: vi.fn() },
    dirname: () => 'fixture-account-root',
    join: (...parts: string[]) => parts.join('/'),
    safeStorage: {},
    pengbaoSecretStore: () => ({}),
    createKnowledgePluginKeyStore: () => knowledgeStore,
    revokeKnowledgePluginKey,
    accountRelay: { stop: vi.fn() },
    stopLanBridge: vi.fn(async () => {}),
    accountCleanupBlocked: false,
    accountSwitching: switching,
    quitting,
    accountGateway: { stop: gatewayStop },
    activeAccount: { home: 'fixture-home' },
    ecombusBindingClient: undefined,
    ecombusLoginController: { cancel: vi.fn() },
    utoperBindingClient: undefined,
    utoperLoginController: { cancel: vi.fn() },
    ecombusActionsClient: undefined,
    ecombusActionConfirmations: { clear: vi.fn() },
    stopTaskArtifactService: undefined,
    accountModels: ['fixture'],
    revokePrivateLeases: revokeLeases,
    revokeMcpLease,
    revokeWorkbenchMarketLease,
    removePengbaoProviderOverlay: vi.fn(async () => {}),
    removePengbaoMcpOverlay: removeMcpOverlay,
    removePengbaoWorkbenchMarketOverlay: removeWorkbenchMarketOverlay,
    removePengbaoTeamPluginMarketOverlay: removeTeamPluginMarketOverlay,
    removePengbaoBotMarketOverlay: removeBotMarketOverlay,
    removePengbaoBotRuntimeOverlay: removeBotRuntimeOverlay,
    removePengbaoWebSearchOverlay: removeWebSearchOverlay,
    stopAccountBackend: backendStop,
    flushAccountStorage: flush,
    showAccountWindow,
    setTimeout,
    clearTimeout
  }
  const deactivate: () => Promise<void> = runInNewContext(code + ';deactivateAccount', context)
  return { context, gatewayStop, backendStop, flush, showAccountWindow, revokeLeases, revokeMcpLease, revokeWorkbenchMarketLease, removeMcpOverlay, removeWorkbenchMarketOverlay, removeTeamPluginMarketOverlay, removeBotMarketOverlay, removeBotRuntimeOverlay, removeWebSearchOverlay, revokeKnowledgePluginKey, deactivate }
}

afterEach(() => { vi.useRealTimers() })

describe('account switch resource teardown', () => {
  it('revokes the gateway and stops the backend before clearing the identity', async () => {
    const f = fixture()
    const relay = f.context.accountRelay
    const stopLan = f.context.stopLanBridge
    f.backendStop.mockImplementation(async () => {
      expect(f.gatewayStop).toHaveBeenCalledOnce()
      expect(f.context.activeAccount).toBeDefined()
    })
    await f.deactivate()
    expect(f.gatewayStop).toHaveBeenCalledOnce()
    expect(relay.stop).toHaveBeenCalledOnce()
    expect(stopLan).toHaveBeenCalledOnce()
    expect(f.revokeLeases).toHaveBeenCalledOnce()
    expect(f.context.ecombusLoginController.cancel).toHaveBeenCalledOnce()
    expect(f.context.utoperLoginController.cancel).toHaveBeenCalledOnce()
    expect(f.revokeMcpLease).toHaveBeenCalledOnce()
    expect(f.removeMcpOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.removeWorkbenchMarketOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.removeTeamPluginMarketOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.removeBotMarketOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.removeBotRuntimeOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.removeWebSearchOverlay).toHaveBeenCalledWith('fixture-home')
    expect(f.revokeKnowledgePluginKey).toHaveBeenCalledOnce()
    expect(f.context.knowledgeClient).toBeUndefined()
    expect(f.backendStop).toHaveBeenCalledOnce()
    expect(f.flush).toHaveBeenCalledOnce()
    expect(f.context.activeAccount).toBeUndefined()
    expect(f.context.accountCleanupBlocked).toBe(false)
    expect(f.showAccountWindow).not.toHaveBeenCalled()
  })

  it('returns to the account surface only when the app is not switching or quitting', async () => {
    const f = fixture({ switching: false, quitting: false })
    await f.deactivate()
    expect(f.showAccountWindow).toHaveBeenCalledOnce()
  })

  it('does not show the account surface while quitting', async () => {
    const f = fixture({ switching: false, quitting: true })
    await f.deactivate()
    expect(f.showAccountWindow).not.toHaveBeenCalled()
  })
})
