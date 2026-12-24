import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it.
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { PhoneGlyph, PhoneRemotePanel } from '../packages/pengbao-desktop-bots/src/phone-panel.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

const h = React.createElement
const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function createFakeStore(phone, extras = {}) {
  let snapshot = {
    bots: { status: 'ready', value: { revision: 1, phone } },
    catalog: { status: 'ready', entries: [], categories: [], stale: false },
    desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: true }, bindings: {}, templates: [] },
    feedStatus: 'streaming',
    works: { status: 'ready', items: [], calls: [], waiting: [] }
  }
  const listeners = new Set()
  const store = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setPhone(next) {
      snapshot = { ...snapshot, bots: { ...snapshot.bots, value: { ...snapshot.bots.value, phone: next } } }
      for (const listener of [...listeners]) listener()
    },
    refreshBots: vi.fn(async () => {}),
    ...extras
  }
  return store
}

function createFakeRuntime(overrides = {}) {
  return {
    phoneSet: vi.fn(async patch => ({ ...patch })),
    phonePair: vi.fn(async () => ({})),
    phonePairCancel: vi.fn(async () => ({})),
    phoneRemove: vi.fn(async () => ({})),
    phoneProbe: vi.fn(async () => ({})),
    phoneTest: vi.fn(async () => ({ ok: true, latencyMs: 12 })),
    ...overrides
  }
}

function createFakeApi(overrides = {}) {
  return {
    qr: vi.fn(async () => ({ svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>' })),
    ...overrides
  }
}

let dom
let root
let container
let previousWindow
let previousDocument
let previousAct

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  dom.window.navigator.clipboard = { writeText: vi.fn(async () => {}) }
  vi.stubGlobal('navigator', dom.window.navigator)
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = dom.window.document.getElementById('root')
  root = createRoot(container)
})

afterEach(async () => {
  if (root) {
    await act(async () => {
      root.unmount()
    })
    root = null
  }
  vi.useRealTimers()
  vi.unstubAllGlobals()
  if (previousWindow !== undefined) {
    globalThis.window = previousWindow
    previousWindow = undefined
  }
  if (previousDocument !== undefined) {
    globalThis.document = previousDocument
    previousDocument = undefined
  }
  if (previousAct !== undefined) {
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
    previousAct = undefined
  }
})

async function flush() {
  await act(async () => {
    for (let i = 0; i < 12; i += 1) await Promise.resolve()
  })
}

async function renderElement(element) {
  await act(async () => {
    root.render(element)
  })
  await flush()
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
  })
  await flush()
}

async function typeInto(element, value) {
  expect(element, 'input target').toBeTruthy()
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  })
  await flush()
}

function panelProps({ phone = {}, store, runtime, api, now } = {}) {
  const fakeStore = store ?? createFakeStore(phone)
  return {
    props: {
      store: fakeStore,
      runtime: runtime ?? createFakeRuntime(),
      api: api ?? createFakeApi(),
      t: zhT,
      now: now ?? (() => 1_000_000)
    },
    store: fakeStore
  }
}

describe('PhoneRemotePanel', () => {
  it('disabled_phone_shows_notice_only', async () => {
    const { props } = panelProps({
      phone: { disabled: true, mode: 'off', server: '', on: false, status: 'off', phones: [] }
    })
    await renderElement(h(PhoneRemotePanel, props))
    expect(container.textContent).toContain(zhT('phone.disabled'))
    expect(container.querySelector('[data-phone-disabled]')).toBeTruthy()
    expect(container.querySelector('[data-action="phone-toggle"]')).toBeNull()
    expect(container.querySelector('[data-action="phone-pair"]')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
  })

  it('unconfigured_relay_disables_toggle_and_pair', async () => {
    const phone = {
      mode: 'custom-relay',
      server: '',
      customServer: '',
      on: false,
      status: 'off',
      phones: []
    }
    const runtime = createFakeRuntime({
      phoneSet: vi.fn(async patch => ({ ...phone, ...patch }))
    })
    const { props, store } = panelProps({ phone, runtime })
    await renderElement(h(PhoneRemotePanel, props))

    const toggle = container.querySelector('[data-action="phone-toggle"]')
    expect(toggle).toBeTruthy()
    expect(toggle.disabled).toBe(true)
    expect(container.textContent).toContain('先填写 Relay 地址')
    expect(container.textContent).toContain('由管理员配置默认 Relay')
    const pair = container.querySelector('[data-action="phone-pair"]')
    expect(pair).toBeTruthy()
    expect(pair.disabled).toBe(true)

    const input = container.querySelector('[data-role="phone-relay-input"]')
    expect(input).toBeTruthy()
    await typeInto(input, 'wss://relay.example/v1/link')
    await click(container.querySelector('[data-action="phone-save-relay"]'))

    expect(runtime.phoneSet).toHaveBeenCalledWith({
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link'
    })
    expect(store.refreshBots).toHaveBeenCalled()
  })

  it('test_connection_shows_result_and_error', async () => {
    const phone = {
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: false,
      status: 'off',
      phones: []
    }
    const runtime = createFakeRuntime()
    runtime.phoneTest
      .mockResolvedValueOnce({ ok: true, url: phone.server, latencyMs: 12 })
      .mockRejectedValueOnce(new BotRpcError('bot/refused', 'DS Bot Cloud Relay is not available in PengBao', 200))
    const { props } = panelProps({ phone, runtime })
    await renderElement(h(PhoneRemotePanel, props))

    await click(container.querySelector('[data-action="phone-test"]'))
    expect(runtime.phoneTest).toHaveBeenCalledWith('wss://relay.example/v1/link')
    const result = container.querySelector('[data-phone-test-result="ok"]')
    expect(result).toBeTruthy()
    expect(result.textContent).toContain('ok')

    await click(container.querySelector('[data-action="phone-test"]'))
    expect(container.textContent).toContain('DS Bot Cloud Relay is not available in PengBao')
  })

  it('pairing_shows_qr_countdown_and_cancel', async () => {
    vi.useFakeTimers()
    const T0 = Date.UTC(2026, 11, 24, 12, 0, 0)
    vi.setSystemTime(T0)
    const phone = {
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: true,
      status: 'online',
      webSupported: true,
      phones: []
    }
    const pairing = {
      uri: 'dsbot://pair?code=abc',
      browserUri: 'dsbot://pair?code=abc&device=browser',
      expiresAt: T0 + 120_000
    }
    const runtime = createFakeRuntime({
      phonePair: vi.fn(async () => ({ ...phone, pairing }))
    })
    const api = createFakeApi()
    const { props, store } = panelProps({ phone, runtime, api, now: () => Date.now() })
    await renderElement(h(PhoneRemotePanel, props))

    await click(container.querySelector('[data-action="phone-pair"]'))
    expect(runtime.phonePair).toHaveBeenCalledTimes(1)
    expect(api.qr).toHaveBeenCalledWith('dsbot://pair?code=abc')
    const img = container.querySelector('img[data-role="pair-qr"]')
    expect(img).toBeTruthy()
    expect(img.getAttribute('src').startsWith('data:image/svg+xml;base64,')).toBe(true)
    expect(container.querySelector('[data-role="pair-countdown"]').textContent).toBe('2:00')
    expect(container.querySelector('[data-action="phone-copy-browser"]')).toBeTruthy()

    const expectedBrowserLink = `https://relay.example/web/#pair=${encodeURIComponent(pairing.browserUri)}`
    const openLink = container.querySelector('[data-action="phone-open-browser"]')
    expect(openLink).toBeTruthy()
    expect(openLink.getAttribute('href')).toBe(expectedBrowserLink)
    await click(container.querySelector('[data-action="phone-copy-browser"]'))
    expect(globalThis.navigator.clipboard.writeText).toHaveBeenCalledWith(expectedBrowserLink)
    expect(globalThis.navigator.clipboard.writeText).not.toHaveBeenCalledWith(pairing.browserUri)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000)
    })
    await flush()
    expect(container.querySelector('[data-role="pair-countdown"]').textContent).toBe('0:59')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    await flush()
    expect(container.textContent).toContain('已过期')
    expect(container.querySelector('img[data-role="pair-qr"]')).toBeNull()
    expect(container.querySelector('[data-action="phone-copy-uri"]').disabled).toBe(true)

    await click(container.querySelector('[data-action="phone-pair-cancel"]'))
    expect(runtime.phonePairCancel).toHaveBeenCalledTimes(1)
    expect(store.refreshBots).toHaveBeenCalled()
  })

  it('browser_link_falls_back_to_raw_browser_uri', async () => {
    vi.useFakeTimers()
    const T0 = Date.UTC(2026, 11, 24, 12, 0, 0)
    vi.setSystemTime(T0)
    const phone = {
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: true,
      status: 'online',
      webSupported: true,
      phones: []
    }
    const pairing = {
      uri: 'dsbot://pair?code=abc',
      browserUri: 'dsbot://pair?code=abc&device=browser',
      expiresAt: T0 + 120_000
    }
    const runtime = createFakeRuntime({
      phonePair: vi.fn(async () => ({ ...phone, server: 'http://not-a-relay.example', pairing }))
    })
    const { props } = panelProps({ phone, runtime, now: () => Date.now() })
    await renderElement(h(PhoneRemotePanel, props))
    await click(container.querySelector('[data-action="phone-pair"]'))
    const openLink = container.querySelector('[data-action="phone-open-browser"]')
    expect(openLink.getAttribute('href')).toBe(pairing.browserUri)
    await click(container.querySelector('[data-action="phone-copy-browser"]'))
    expect(globalThis.navigator.clipboard.writeText).toHaveBeenCalledWith(pairing.browserUri)
  })

  it('pair_disabled_when_offline_or_expired', async () => {
    const offline = {
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: true,
      status: 'offline',
      phones: []
    }
    const { props, store } = panelProps({ phone: offline })
    await renderElement(h(PhoneRemotePanel, props))
    expect(container.querySelector('[data-action="phone-pair"]').disabled).toBe(true)

    await act(async () => {
      store.setPhone({ ...offline, on: false, status: 'off' })
    })
    await flush()
    expect(container.querySelector('[data-action="phone-pair"]').disabled).toBe(true)
  })

  it('paired_device_remove_confirms', async () => {
    const phone = {
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: true,
      status: 'online',
      phones: [{ id: 'd1', name: '我的手机', pairedAt: 100, kind: 'phone', connected: true }]
    }
    const runtime = createFakeRuntime()
    const { props, store } = panelProps({ phone, runtime })
    await renderElement(h(PhoneRemotePanel, props))
    expect(container.textContent).toContain('我的手机')
    expect(container.textContent).toContain('已连接')

    await click(container.querySelector('[data-action="phone-remove"]'))
    expect(container.querySelector('[data-action="phone-remove-confirm"]')).toBeTruthy()
    await click(container.querySelector('[data-action="phone-remove-cancel"]'))
    expect(runtime.phoneRemove).not.toHaveBeenCalled()
    expect(container.querySelector('[data-action="phone-remove-confirm"]')).toBeNull()

    await click(container.querySelector('[data-action="phone-remove"]'))
    await click(container.querySelector('[data-action="phone-remove-confirm"]'))
    expect(runtime.phoneRemove).toHaveBeenCalledWith({ id: 'd1' })
    expect(store.refreshBots).toHaveBeenCalled()
  })

  it('renders_the_glyph_as_a_decorative_svg', async () => {
    await renderElement(h('div', null, h(PhoneGlyph, { size: 20, active: true }), h(PhoneGlyph)))
    const icons = container.querySelectorAll('svg')
    expect(icons).toHaveLength(2)
    expect(icons[0].getAttribute('aria-hidden')).toBe('true')
    expect(icons[0].getAttribute('width')).toBe('20')
  })
})

function createFakeDocument() {
  let node = null
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => {
      const element = {
        tagName: String(tag).toUpperCase(),
        id: '',
        textContent: '',
        remove: vi.fn(() => {
          if (node === element) node = null
        })
      }
      return element
    }),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    }
  }
}

function loadClient() {
  let definition
  const fetch = vi.fn(async url => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: { revision: 1, mainBotId: null, mainBotIds: [], bots: [], work: { bots: {}, approvals: [] } }
        })
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document: createFakeDocument(),
    navigator: { language: 'zh-CN' },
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
  expect(definition).toBeDefined()
  const client = definition.factory(name => {
    if (name === 'react') return React
    throw new Error(`Unexpected require: ${name}`)
  })
  return { definition, client }
}

beforeAll(() => {
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bot:ui:build'], {
    cwd: projectRoot,
    stdio: 'pipe',
    timeout: 120_000
  })
})

describe('phone panel registration', () => {
  it('registration_is_additive_only', async () => {
    const { client } = loadClient()
    const registrations = []
    const effects = []
    const slots = {
      inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
      register: vi.fn((config, component) => {
        registrations.push({ config, component })
        return () => {}
      })
    }
    const locale = {
      register: vi.fn(() => () => {}),
      bind: () => (key, params) => resolveMessage('zh', key, params),
      getSnapshot: () => ({ active: 'zh' }),
      subscribe: () => () => {}
    }
    const sessions = {
      refresh: vi.fn(),
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }
    }
    const uiWorkspace = { openSession: vi.fn(), startSession: vi.fn() }
    const layout = { selectPanel: vi.fn() }
    const ctx = {
      slots,
      locale,
      sessions,
      uiWorkspace,
      layout,
      effect: vi.fn(setup => {
        const cleanup = setup()
        effects.push(cleanup)
        return cleanup
      })
    }
    try {
      client.apply(ctx)
      const nav = registrations.filter(({ config }) => config.name === 'sidebar.panellist')
      const phoneNav = nav.find(({ config }) => config.id === 'bot-phone')
      expect(phoneNav).toBeTruthy()
      expect(phoneNav.config).toMatchObject({
        name: 'sidebar.panellist',
        id: 'bot-phone',
        order: -18,
        locale: LOCALE_NS
      })
      expect(phoneNav.config.label()).toBe('手机')
      expect(typeof phoneNav.component).toBe('function')

      const main = registrations.filter(({ config }) => config.name === 'main')
      const phoneMain = main.find(({ config }) => config.key === 'bot-phone')
      expect(phoneMain).toBeTruthy()
      expect(phoneMain.config.locale).toBe(LOCALE_NS)
      expect(typeof phoneMain.config.inject).toBe('function')
      const injected = phoneMain.config.inject()
      expect(typeof injected.store.getSnapshot).toBe('function')
      expect(injected.api).toBeTruthy()
      expect(typeof injected.runtime.phoneSet).toBe('function')
      expect(typeof injected.t).toBe('function')

      const forbidden = [
        'sidebar',
        'sidebar.brand.mark',
        'sidebar.brand.name',
        'sidebar.settings',
        'sidebar.primaryNavigation',
        'sidebar.workspaces'
      ]
      for (const { config } of registrations) {
        expect(forbidden).not.toContain(config.name)
      }
      expect(layout.selectPanel).not.toHaveBeenCalled()
      await Promise.resolve()
      await Promise.resolve()
      expect(layout.selectPanel).toHaveBeenCalledTimes(1)
      expect(layout.selectPanel).toHaveBeenCalledWith('bots')
    } finally {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  })
})