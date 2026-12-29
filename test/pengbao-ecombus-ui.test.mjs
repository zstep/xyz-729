import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEcombusBindingApi, normalizeBindingResult } from '../packages/pengbao-desktop-ecombus/src/api.js'
import { dictionaries, ecombusMessage } from '../packages/pengbao-desktop-ecombus/src/locales.js'
import { EcombusConnectorPanel } from '../packages/pengbao-desktop-ecombus/src/panel.jsx'

const projectRoot = path.resolve(import.meta.dirname, '..')
const t = (key, params) => ecombusMessage('zh-CN', key, params)

function fakeLocale(active = 'zh-CN') {
  let current = active
  return {
    getSnapshot: () => ({ active: current }),
    setActive: next => { current = next },
    subscribe: () => () => {},
    bind: () => (key, params) => ecombusMessage(current, key, params),
    register: (ns, dict) => {
      expect(ns).toBe('pengbao-desktop-ecombus')
      expect(dict).toEqual(dictionaries)
      return () => {}
    }
  }
}

describe('ecombus connector client bundle contract', () => {
  it('declares the local package and registers the connector page slot', async () => {
    const manifest = JSON.parse(await readFile(path.join(projectRoot, 'packages/pengbao-desktop-ecombus/package.json'), 'utf8'))
    expect(manifest).toMatchObject({
      name: 'pengbao-desktop-ecombus',
      private: true,
      type: 'module',
      main: './index.js',
      exports: {
        '.': './index.js',
        './client': './client.js',
        './package.json': './package.json'
      }
    })
    expect(manifest.dsh?.client?.platform).toBe('web')
    expect(manifest.dsh.client.inject).toEqual(expect.arrayContaining([
      '@deepseek-ai/dsh-client-locale',
      '@deepseek-ai/dsh-client-ui-conversation',
      '@deepseek-ai/dsh-api-session-controller'
    ]))

    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-ecombus/client.js'), 'utf8')
    expect(source).toContain('window.__ModuleLoader__.load({')
    expect(source).toMatch(/id:\s*'pengbao-desktop-ecombus'/)
    expect(source).toContain('conversation.chat.node')
    expect(source).toContain('ecombus-confirm-card')
    expect(source).toContain('pending_confirmation')
    expect(source).toContain('preview_action')
    expect(source).toContain('execute_action')
    const requires = [...new Set([...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/gu)].map(match => match[1]))]
    expect(requires).toEqual(['react'])

    let definition
    vm.runInNewContext(source, {
      window: { __ModuleLoader__: { load(value) { definition = value } } },
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      queueMicrotask
    })
    expect(definition).toMatchObject({ id: 'pengbao-desktop-ecombus' })
    expect(typeof definition.factory).toBe('function')
    const plugin = definition.factory(name => {
      if (name === 'react') return React
      throw new Error(`unexpected require ${name}`)
    })
    expect(typeof plugin.apply).toBe('function')
    expect(plugin.inject).toEqual(['slots', 'locale', 'uiConversation', 'sessions'])

    const registrations = []
    const definitions = []
    const prompts = []
    const locale = fakeLocale('zh-CN')
    const sessions = {
      binding: sessionId => ({
        session: {
          prompt: vi.fn(async (blocks, mode) => {
            prompts.push({ sessionId, blocks, mode })
            return { ok: true }
          })
        }
      })
    }
    const ctx = {
      locale,
      effect: setup => setup(),
      get: name => (name === 'sessions' ? sessions : undefined),
      uiConversation: { events: { register: value => { definitions.push(value); return () => undefined } } },
      slots: {
        inject: (_name, callback) => callback(),
        register: (config, component) => {
          registrations.push({ config, component })
          return () => undefined
        }
      }
    }
    plugin.apply(ctx)
    expect(registrations).toHaveLength(2)
    expect(definitions).toHaveLength(1)
    expect(definitions[0]).toMatchObject({ kind: 'ecombus-confirm-card', target: 'chat' })
    const registration = registrations.find(entry => entry.config.name === 'connectors.connector')
    expect(registration.config).toMatchObject({
      name: 'connectors.connector',
      key: 'ecombus',
      locale: 'pengbao-desktop-ecombus'
    })
    const injected = registration.config.inject()
    expect(typeof injected.api.getBinding).toBe('function')
    expect(injected.t('title')).toBe('ecombus')
    locale.setActive('en-US')
    expect(injected.t('statusConnected')).toBe('Authorized')

    const cardRegistration = registrations.find(entry => entry.config.name === 'conversation.chat.node')
    expect(cardRegistration.config).toMatchObject({
      name: 'conversation.chat.node',
      key: 'ecombus-confirm-card',
      locale: 'pengbao-desktop-ecombus'
    })
    const cardInjected = cardRegistration.config.inject('session-1')
    expect(typeof cardInjected.api.getPending).toBe('function')
    expect(typeof cardInjected.api.confirmPending).toBe('function')
    expect(typeof cardInjected.api.cancelPending).toBe('function')
    expect(cardInjected.t('confirmAction')).toBe('Confirm')
    await cardInjected.sendPrompt('hello')
    expect(prompts).toEqual([{ sessionId: 'session-1', blocks: [{ type: 'text', text: 'hello' }], mode: 'queue' }])
  })

  it('renders the unconnected state clearly in both languages', () => {
    const api = { getBinding: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })) }
    const zh = renderToStaticMarkup(React.createElement(EcombusConnectorPanel, { api, t }))
    expect(zh).toContain('ecombus')
    expect(zh).toContain('正在读取 ecombus 绑定状态')
    const en = renderToStaticMarkup(React.createElement(EcombusConnectorPanel, {
      api,
      t: (key, params) => ecombusMessage('en-US', key, params)
    }))
    expect(en).toContain('Reading the ecombus binding status')
  })
})

describe('ecombus browser API wrapper', () => {
  const previousWindow = globalThis.window
  afterEach(() => {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  })

  it('normalizes bridge results and forwards the token only when binding', async () => {
    const request = vi.fn(async (action, payload) => {
      if (action === 'binding.bind') return { ok: true, result: { bound: true, phase: 'bound', status: 'active', ecombusUsername: 'alice', shops: [{ id: 's1', name: '一店' }] } }
      return { ok: true, result: { bound: false, phase: 'unbound', status: 'unbound', shops: [] } }
    })
    globalThis.window = { dshDesktop: { ecombusBinding: { request } } }
    const api = createEcombusBindingApi()
    expect(await api.getBinding()).toMatchObject({ bound: false, phase: 'unbound' })
    expect(await api.bind('  token-1  ')).toMatchObject({ bound: true, ecombusUsername: 'alice', shops: [{ id: 's1', name: '一店' }] })
    expect(request).toHaveBeenLastCalledWith('binding.bind', { accessToken: 'token-1' })
    await api.refreshBinding()
    expect(request).toHaveBeenLastCalledWith('binding.refresh', {})
    await api.unbind()
    expect(request).toHaveBeenLastCalledWith('binding.unbind', {})

    await expect(api.bind('   ')).rejects.toMatchObject({ name: 'EcombusBindingClientError' })
    request.mockResolvedValueOnce({ ok: false, error: '令牌无效', status: 422 })
    await expect(api.getBinding()).rejects.toMatchObject({ message: '令牌无效', status: 422 })
    globalThis.window = {}
    await expect(api.getBinding()).rejects.toMatchObject({ name: 'EcombusBindingClientError' })
  })

  it('sanitizes fields and keeps only recognized scopes', () => {
    expect(normalizeBindingResult({ bound: true, phase: 'bound', shops: [{ id: 's1', name: '一店' }, { id: 's1' }, { id: '' }, 's2'], unknown: 'x' }))
      .toEqual({ bound: true, phase: 'bound', status: 'bound', shops: [{ id: 's1', name: '一店' }, { id: 's2' }] })
    expect(normalizeBindingResult('bad')).toMatchObject({ bound: false, phase: 'unbound' })
  })
})

describe('ecombus connector panel interaction', () => {
  let dom
  let root
  let container
  let createRoot
  let previousWindow
  let previousDocument
  let previousAct

  beforeEach(async () => {
    dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
    previousWindow = globalThis.window
    previousDocument = globalThis.document
    previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
    globalThis.window = dom.window
    globalThis.document = dom.window.document
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = dom.window.document.getElementById('root')
    if (createRoot === undefined) {
      const client = await import('react-dom/client')
      createRoot = client.createRoot
    }
    root = createRoot(container)
  })

  afterEach(async () => {
    if (root) {
      await act(async () => { root.unmount() })
      root = null
    }
    globalThis.window = previousWindow
    globalThis.document = previousDocument
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
  })

  async function flush() {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
    })
  }

  async function waitFor(predicate, attempts = 40) {
    for (let index = 0; index < attempts; index += 1) {
      await flush()
      if (predicate()) return true
    }
    return predicate()
  }

  async function click(element) {
    expect(element, 'click target').toBeTruthy()
    await act(async () => {
      element.click()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }

  function setNativeValue(element, value) {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
    setter.call(element, value)
    element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
  }

  async function typeInto(element, value) {
    await act(async () => {
      setNativeValue(element, value)
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }

  it('opens the connect dialog, binds a token and shows the bound account', async () => {
    const unbound = { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
    const bound = {
      bound: true,
      phase: 'bound',
      status: 'active',
      ecombusUserId: 'eu-1',
      ecombusUsername: 'alice',
      orgId: 'org-1',
      orgName: '鹏宝',
      shops: [{ id: 's1', name: '一店' }]
    }
    const api = {
      getBinding: vi.fn(async () => unbound),
      bind: vi.fn(async () => bound),
      refreshBinding: vi.fn(async () => bound),
      unbind: vi.fn(async () => unbound)
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('未连接'))
    expect(container.textContent).toContain('尚未绑定 ecombus 账号')

    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接 ecombus')
    await click(connect)
    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    const input = dialog.querySelector('input[type="password"]')
    expect(input).toBeTruthy()
    await typeInto(input, 'ecombus-token-1')
    const submit = [...dialog.querySelectorAll('button')].find(button => button.textContent === '连接')
    await click(submit)
    await waitFor(() => container.textContent.includes('已授权'))
    expect(api.bind).toHaveBeenCalledWith('ecombus-token-1')
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.textContent).toContain('alice')
    expect(container.textContent).toContain('一店（s1）')
    expect(container.textContent).toContain('ecombus 账号已绑定')

    const refresh = [...container.querySelectorAll('button')].find(button => button.textContent === '重新同步')
    await click(refresh)
    await waitFor(() => container.textContent.includes('已重新同步'))
    expect(api.refreshBinding).toHaveBeenCalledOnce()
  })

  it('shows a safe error inside the dialog and supports cancel and unbind', async () => {
    const bound = { bound: true, phase: 'bound', status: 'active', ecombusUsername: 'alice', shops: [] }
    const unbound = { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
    const api = {
      getBinding: vi.fn(async () => bound),
      bind: vi.fn(async () => { throw new Error('令牌无效') }),
      refreshBinding: vi.fn(async () => { throw new Error('同步失败') }),
      unbind: vi.fn(async () => unbound)
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('已授权'))

    const refresh = [...container.querySelectorAll('button')].find(button => button.textContent === '重新同步')
    await click(refresh)
    await waitFor(() => container.textContent.includes('同步失败'))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('同步失败')

    const unbind = [...container.querySelectorAll('button')].find(button => button.textContent === '解绑')
    await click(unbind)
    let dialog = container.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('解绑 ecombus？')
    const cancel = [...dialog.querySelectorAll('button')].find(button => button.textContent === '取消')
    await click(cancel)
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    await click(unbind)
    dialog = container.querySelector('[role="dialog"]')
    const confirm = [...dialog.querySelectorAll('button')].find(button => button.textContent === '确认解绑')
    await click(confirm)
    await waitFor(() => container.textContent.includes('未连接'))
    expect(api.unbind).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('已解绑 ecombus 账号')

    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接 ecombus')
    await click(connect)
    dialog = container.querySelector('[role="dialog"]')
    const input = dialog.querySelector('input')
    await typeInto(input, 'bad-token')
    const submit = [...dialog.querySelectorAll('button')].find(button => button.textContent === '连接')
    await click(submit)
    await waitFor(() => container.textContent.includes('令牌无效'))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('令牌无效')
    expect(container.querySelector('[role="dialog"]')).toBeTruthy()
  })

  it('shows a load failure with a retry action without breaking the page', async () => {
    const api = {
      getBinding: vi.fn()
        .mockRejectedValueOnce(new Error('网络不可用'))
        .mockResolvedValueOnce({ bound: false, phase: 'expired', status: 'expired', shops: [] }),
      bind: vi.fn(),
      refreshBinding: vi.fn(),
      unbind: vi.fn()
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('网络不可用'))
    const retry = [...container.querySelectorAll('button')].find(button => button.textContent === '重试')
    await click(retry)
    await waitFor(() => container.textContent.includes('授权已失效'))
    expect(container.textContent).toContain('ecombus 授权已失效')
  })
})
