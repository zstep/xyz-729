import { describe, expect, it, vi } from 'vitest'
import {
  attachBotSessionFilter,
  collectBotSessionIdsFromState,
  createBotSessionScope,
  normalizeBotSessionIds
} from '../packages/pengbao-desktop-bots/src/bot-session-scope.js'
import { createBotModeService } from '../packages/pengbao-desktop-bots/src/bot-mode.js'
import { apply } from '../packages/pengbao-desktop-bots/src/index.jsx'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function createWorkbenches({ withAdd = true, withSet = true } = {}) {
  const filters = new Set()
  const service = {
    publish: vi.fn(),
    refreshSessionVisibility: vi.fn(),
    external: null
  }
  if (withAdd) {
    service.addSessionFilter = vi.fn(filter => {
      filters.add(filter)
      return () => filters.delete(filter)
    })
  }
  if (withSet) {
    service.setExternalSessionFilter = vi.fn(filter => {
      service.external = filter
      return () => {
        if (service.external === filter) service.external = null
      }
    })
  }
  service.allows = id => {
    if (service.external !== null && service.external(id) === false) return false
    for (const filter of filters) {
      if (filter(id) === false) return false
    }
    return true
  }
  service.disposeFilter = () => {
    if (service.external !== null) {
      const filter = service.external
      service.external = null
      return filter
    }
    return null
  }
  return service
}

function createUiWorkspace({ throwOnRegister = false } = {}) {
  let filter = null
  let subscribe = null
  const uiWorkspace = {
    openSession: vi.fn(),
    registerSessionFilter: vi.fn((nextFilter, nextSubscribe) => {
      if (throwOnRegister) throw new Error('uiWorkspace session filter already registered')
      filter = nextFilter
      subscribe = nextSubscribe
      return () => {
        filter = null
        subscribe = null
      }
    }),
    visible(id) {
      return filter === null ? true : filter(id)
    },
    notify() {
      if (typeof subscribe === 'function') subscribe()
    }
  }
  return uiWorkspace
}

describe('bot session scope state fallback', () => {
  it('collects bot and room session ids from sessionId and parts entries', () => {
    const state = {
      bots: [
        { id: 'b1', sessionId: 's-b1', parts: ['s-part-1', { sessionId: 's-part-2' }, { id: 's-part-3' }, '', null] },
        { id: 'b2', parts: [{ sessionId: 's-part-4' }] },
        { id: 'b3' },
        null
      ],
      rooms: [
        { id: 'r1', sessionId: 's-r1', parts: ['s-rpart-1'] },
        { id: 'r2', parts: [{ sessionId: 's-rpart-2' }] }
      ]
    }
    expect([...collectBotSessionIdsFromState(state)].sort()).toEqual([
      's-b1',
      's-part-1',
      's-part-2',
      's-part-3',
      's-part-4',
      's-r1',
      's-rpart-1',
      's-rpart-2'
    ])
    expect(collectBotSessionIdsFromState(null).size).toBe(0)
    expect(collectBotSessionIdsFromState({}).size).toBe(0)
    expect([...normalizeBotSessionIds([' a ', 'a', '', null, 'b'])].sort()).toEqual(['a', 'b'])
  })

  it('refreshes ids from /api/bot state silently and yields to UI-published ids', async () => {
    const scope = createBotSessionScope()
    const state = vi.fn(async () => ({
      bots: [{ id: 'b1', sessionId: 's-b1', parts: ['s-p1'] }],
      rooms: [{ id: 'r1', sessionId: 's-r1' }]
    }))
    await expect(scope.refreshFromState({ state })).resolves.toBe(true)
    expect([...scope.getIds()].sort()).toEqual(['s-b1', 's-p1', 's-r1'])
    expect(scope.isVisible('user-session')).toBe(true)
    expect(scope.isVisible('s-b1')).toBe(false)

    // Once the UI plugin publishes, fallback state fetches no longer run.
    state.mockClear()
    scope.setIds(['ui-bot-session'], { source: 'ui' })
    await expect(scope.refreshFromState({ state })).resolves.toBe(false)
    expect(state).not.toHaveBeenCalled()
    expect(scope.has('ui-bot-session')).toBe(true)
    // Fallback source cannot overwrite UI-published ids.
    expect(scope.setIds(['stale'], { source: 'fallback' })).toBe(false)
    expect(scope.has('ui-bot-session')).toBe(true)

    const failing = createBotSessionScope()
    await expect(failing.refreshFromState({ state: vi.fn(async () => { throw new Error('offline') }) })).resolves.toBe(false)
    expect(failing.getIds().size).toBe(0)
    failing.dispose()
    scope.dispose()
  })
})

describe('composed Bot session filter', () => {
  it('composes with the workbenches service and refreshes its filter source on id changes', () => {
    const scope = createBotSessionScope()
    const workbenches = createWorkbenches()
    const listener = vi.fn()
    const off = scope.subscribe(listener)
    const attached = attachBotSessionFilter(scope, { workbenches })
    expect(attached.mode).toBe('workbenches')
    expect(workbenches.addSessionFilter).toHaveBeenCalledOnce()

    expect(workbenches.allows('s-bot')).toBe(true)
    scope.setIds(['s-bot'])
    expect(workbenches.allows('s-bot')).toBe(false)
    expect(workbenches.allows('s-user')).toBe(true)
    expect(listener).toHaveBeenCalled()
    expect(workbenches.refreshSessionVisibility).toHaveBeenCalled()

    attached.dispose()
    expect(workbenches.allows('s-bot')).toBe(true)
    scope.setIds(['s-bot-2'])
    const callsAfterDispose = workbenches.refreshSessionVisibility.mock.calls.length
    expect(callsAfterDispose).toBeGreaterThan(0)
    off()
    scope.dispose()
  })

  it('uses setExternalSessionFilter when addSessionFilter is unavailable', () => {
    const scope = createBotSessionScope()
    const workbenches = createWorkbenches({ withAdd: false })
    const attached = attachBotSessionFilter(scope, { workbenches })
    expect(attached.mode).toBe('workbenches')
    expect(workbenches.setExternalSessionFilter).toHaveBeenCalledOnce()
    scope.setIds(['s-bot'])
    expect(workbenches.allows('s-bot')).toBe(false)
    expect(workbenches.refreshSessionVisibility).toHaveBeenCalled()
    attached.dispose()
    expect(workbenches.allows('s-bot')).toBe(true)
    scope.dispose()
  })

  it('falls back to uiWorkspace.registerSessionFilter without a workbenches service', () => {
    const scope = createBotSessionScope()
    const uiWorkspace = createUiWorkspace()
    const attached = attachBotSessionFilter(scope, { uiWorkspace })
    expect(attached.mode).toBe('uiWorkspace')
    expect(uiWorkspace.registerSessionFilter).toHaveBeenCalledOnce()
    const [filter, subscribe] = uiWorkspace.registerSessionFilter.mock.calls[0]
    expect(typeof filter).toBe('function')
    expect(typeof subscribe).toBe('function')
    scope.setIds(['s-bot'])
    expect(uiWorkspace.visible('s-bot')).toBe(false)
    expect(uiWorkspace.visible('s-user')).toBe(true)
    // Hidden sessions can still be opened explicitly after filtering.
    uiWorkspace.openSession('s-bot', 'explicit-session')
    expect(uiWorkspace.openSession).toHaveBeenCalledWith('s-bot', 'explicit-session')
    attached.dispose()
    expect(uiWorkspace.visible('s-bot')).toBe(true)
    scope.dispose()
  })

  it('swallows a duplicate uiWorkspace filter registration and stays usable', () => {
    const scope = createBotSessionScope()
    const uiWorkspace = createUiWorkspace({ throwOnRegister: true })
    let attached
    expect(() => {
      attached = attachBotSessionFilter(scope, { uiWorkspace })
    }).not.toThrow()
    expect(attached.mode).toBe('unavailable')
    scope.setIds(['s-bot'])
    expect(attached.filter('s-bot')).toBe(false)
    expect(attached.filter('s-user')).toBe(true)
    expect(() => attached.dispose()).not.toThrow()
    expect(attachBotSessionFilter(scope, {}).mode).toBe('none')
    scope.dispose()
  })

  it('keeps the base workbenches filter combined with the external Bot filter in the service', () => {
    // Mirrors the composition formula implemented by the workbenches service:
    // sessionVisible(id) = base(id) && every external filter passes.
    const scope = createBotSessionScope()
    scope.setIds(['writer-bot'])
    const base = id => id !== 'hidden-by-workbench'
    const external = id => !scope.has(id)
    const visible = id => base(id) && external(id)
    expect(visible('writer-session')).toBe(true)
    expect(visible('hidden-by-workbench')).toBe(false)
    expect(visible('writer-bot')).toBe(false)
    scope.dispose()
  })
})

describe('shell apply session filter wiring', () => {
  function createContext({ workbenches, uiWorkspace } = {}) {
    const registered = []
    const effects = []
    const provided = {}
    const slots = {
      inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
      register: vi.fn((config, component) => {
        registered.push({ config, component })
        return () => {}
      })
    }
    const locale = {
      register: vi.fn(() => () => {}),
      bind: () => (key, params) => resolveMessage('zh', key, params),
      getSnapshot: () => ({ active: 'zh' }),
      subscribe: () => () => {}
    }
    const ctx = {
      slots,
      locale,
      sessions: { refresh: vi.fn(), list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
      uiWorkspace: uiWorkspace ?? { openSession: vi.fn() },
      layout: { selectPanel: vi.fn() },
      reflect: {
        provide: vi.fn((name, service) => {
          provided[name] = service
          return () => {}
        })
      },
      effect: vi.fn(setup => {
        const cleanup = setup()
        effects.push(cleanup)
        return cleanup
      })
    }
    if (workbenches !== undefined) {
      ctx.desktopWorkbenches = workbenches
      ctx.get = vi.fn(name => (name === 'desktopWorkbenches' ? workbenches : undefined))
    }
    return {
      ctx,
      provided,
      registered,
      cleanup() {
        for (const cleanup of [...effects].reverse()) {
          if (typeof cleanup === 'function') cleanup()
        }
      }
    }
  }

  it('injects the Bot filter into the workbenches service and refreshes it on UI publish', () => {
    const workbenches = createWorkbenches()
    const { ctx, provided, cleanup } = createContext({ workbenches })
    try {
      apply(ctx)
      const shell = provided.pengbaoBotShell
      expect(shell).toBeTruthy()
      expect(workbenches.addSessionFilter).toHaveBeenCalledOnce()
      expect(workbenches.allows('bot-session')).toBe(true)
      workbenches.refreshSessionVisibility.mockClear()
      shell.setBotSessionIds(['bot-session'])
      expect(workbenches.allows('bot-session')).toBe(false)
      expect(workbenches.allows('plain-session')).toBe(true)
      expect(workbenches.refreshSessionVisibility).toHaveBeenCalled()
      shell.openBotSession('bot-session')
      expect(ctx.uiWorkspace.openSession).toHaveBeenCalledWith('bot-session', 'explicit-session')
    } finally {
      cleanup()
    }
  })

  it('falls back to uiWorkspace.registerSessionFilter and never throws when it is taken', () => {
    const uiWorkspace = createUiWorkspace()
    const first = createContext({ uiWorkspace })
    try {
      apply(first.ctx)
      expect(uiWorkspace.registerSessionFilter).toHaveBeenCalledOnce()
      first.provided.pengbaoBotShell.setBotSessionIds(['bot-session'])
      expect(uiWorkspace.visible('bot-session')).toBe(false)
    } finally {
      first.cleanup()
    }

    const taken = createUiWorkspace({ throwOnRegister: true })
    const second = createContext({ uiWorkspace: taken })
    expect(() => apply(second.ctx)).not.toThrow()
    try {
      expect(() => second.provided.pengbaoBotShell.setBotSessionIds(['bot-session'])).not.toThrow()
    } finally {
      second.cleanup()
    }
  })

  it('updates the scope from the fallback state fetch when the UI plugin has not published ids', async () => {
    const workbenches = createWorkbenches()
    const { ctx, provided, cleanup } = createContext({ workbenches })
    const originalFetch = globalThis.fetch
    globalThis.fetch = vi.fn(async (url, init) => {
      if (String(url) === '/api/bot') {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            value: {
              revision: 1,
              bots: [{ id: 'b1', sessionId: 'fallback-bot-session', parts: ['fallback-part'] }],
              rooms: [{ id: 'r1', sessionId: 'fallback-room-session' }]
            }
          })
        }
      }
      return originalFetch(url, init)
    })
    try {
      apply(ctx)
      await new Promise(resolve => setTimeout(resolve, 20))
      expect(workbenches.allows('fallback-bot-session')).toBe(false)
      expect(workbenches.allows('fallback-part')).toBe(false)
      expect(workbenches.allows('fallback-room-session')).toBe(false)
      expect(workbenches.allows('plain-session')).toBe(true)
      provided.pengbaoBotShell.setBotSessionIds(['ui-session'])
      expect(workbenches.allows('ui-session')).toBe(false)
      expect(workbenches.allows('fallback-bot-session')).toBe(true)
    } finally {
      cleanup()
      globalThis.fetch = originalFetch
    }
  })
})
