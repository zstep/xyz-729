import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value))
    },
    removeItem: key => {
      map.delete(key)
    },
    raw: () => Object.fromEntries(map)
  }
}

function createFakeDocument() {
  let node = null
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => ({
      tagName: String(tag).toUpperCase(),
      id: '',
      textContent: '',
      remove: vi.fn(() => {
        if (node && node.tagName === 'STYLE') node = null
      })
    })),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    }
  }
}

function createSandbox() {
  const storage = memoryStorage()
  const instances = []
  class FakeNotification {
    static permission = 'granted'

    constructor(title, options) {
      this.title = title
      this.options = options ?? {}
      this.onclick = null
      this.closed = false
      instances.push(this)
    }

    close() {
      this.closed = true
    }
  }
  let definition
  const fetch = vi.fn(async url => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: {
            revision: 1,
            mainBotId: 'b1',
            mainBotIds: ['b1'],
            bots: [{ id: 'b1', sessionId: 's-b1', parts: [] }],
            rooms: [],
            work: { bots: {}, approvals: [] }
          }
        })
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      Notification: FakeNotification
    },
    document: createFakeDocument(),
    navigator: { language: 'zh-CN' },
    localStorage: storage,
    fetch,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    URLSearchParams,
    AbortController,
    TextDecoder,
    TextEncoder
  })
  const registered = []
  const effects = []
  const ctx = {
    slots: {
      inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
      register: vi.fn(config => {
        registered.push(config)
        return () => {}
      })
    },
    locale: {
      register: vi.fn(() => () => {}),
      getSnapshot: () => ({ active: 'zh' }),
      bind: () => zhT
    },
    sessions: { refresh: vi.fn() },
    uiWorkspace: { openSession: vi.fn() },
    layout: { selectPanel: vi.fn() },
    effect: vi.fn(setup => {
      const cleanup = setup()
      effects.push(cleanup)
      return cleanup
    })
  }
  return {
    definition,
    ctx,
    registered,
    effects,
    instances,
    storage,
    cleanup() {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  }
}

describe('client apply notice wiring', () => {
  it('subscribes to store feed events and cleans up without throwing', async () => {
    const sandbox = createSandbox()
    expect(sandbox.definition).toBeDefined()
    const required = []
    const client = sandbox.definition.factory(name => {
      required.push(name)
      if (name === 'react') return { createElement: vi.fn() }
      throw new Error(`Unexpected require: ${name}`)
    })
    expect(client.inject).toEqual(['slots', 'locale', 'sessions', 'uiWorkspace', 'layout'])
    client.apply(sandbox.ctx)

    const store = client.currentBotsStore()
    expect(store).toBeTruthy()
    expect(typeof store.onFeedEvent).toBe('function')
    await store.refreshBots()

    store.handleFeedEvent('notice', { seq: 7, kind: 'approval', botId: 'b1', text: '需要你批准 bash' })
    expect(sandbox.instances).toHaveLength(1)
    expect(sandbox.instances[0].title).toBe(resolveMessage('zh', 'notify.title.approval'))
    expect(sandbox.instances[0].options).toMatchObject({
      body: '需要你批准 bash',
      tag: 'pengbao-bot-notice-7'
    })
    expect(typeof sandbox.instances[0].onclick).toBe('function')
    expect(() => sandbox.instances[0].onclick()).not.toThrow()
    expect(sandbox.instances[0].closed).toBe(true)
    // Clicking a Bot notification switches to Bot mode and opens the bot session.
    expect(client.currentBotShell().getMode()).toBe('bot')
    expect(sandbox.ctx.layout.selectPanel).toHaveBeenCalledWith(null)
    expect(sandbox.ctx.uiWorkspace.openSession).toHaveBeenCalledWith('s-b1', 'explicit-session')

    // A restarted host announces a new boot on hello; seq 7 must notify again.
    store.handleFeedEvent('hello', { boot: 'B2' })
    store.handleFeedEvent('notice', { seq: 7, kind: 'approval', botId: 'b1', text: '重启后需要你批准' })
    expect(sandbox.instances).toHaveLength(2)
    expect(sandbox.instances[1].options.tag).toBe('pengbao-bot-notice-7')

    expect(() => sandbox.cleanup()).not.toThrow()
    expect(() => {
      store.handleFeedEvent('notice', { seq: 8, kind: 'approval', botId: 'b1', text: '清理后不再弹' })
    }).not.toThrow()
    expect(sandbox.instances).toHaveLength(2)
    expect(sandbox.ctx.locale.register).toHaveBeenCalledWith(LOCALE_NS, expect.objectContaining({ zh: expect.any(Object), en: expect.any(Object) }))
  })
})
