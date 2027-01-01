import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEcombusBindingApi, createUtoperBindingApi, normalizeBindingResult } from '../packages/pengbao-desktop-ecombus/src/api.js'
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
    expect(registrations).toHaveLength(3)
    expect(definitions).toHaveLength(1)
    expect(definitions[0]).toMatchObject({ kind: 'ecombus-confirm-card', target: 'chat' })
    const registration = registrations.find(entry => entry.config.name === 'connectors.connector' && entry.config.key === 'ecombus')
    expect(registration.config).toMatchObject({
      name: 'connectors.connector',
      key: 'ecombus',
      locale: 'pengbao-desktop-ecombus'
    })
    const injected = registration.config.inject()
    expect(typeof injected.api.getBinding).toBe('function')
    expect(injected.provider).toBe('ecombus')
    expect(injected.t('title')).toBe('ecombus')
    const utoperRegistration = registrations.find(entry => entry.config.name === 'connectors.connector' && entry.config.key === 'utoper')
    expect(utoperRegistration.config).toMatchObject({
      name: 'connectors.connector',
      key: 'utoper',
      locale: 'pengbao-desktop-ecombus'
    })
    const utoperInjected = utoperRegistration.config.inject()
    expect(typeof utoperInjected.api.getBinding).toBe('function')
    expect(utoperInjected.provider).toBe('utoper')
    expect(utoperInjected.t('title')).toBe('新业务数据')
    locale.setActive('en-US')
    expect(injected.t('statusConnected')).toBe('Authorized')
    expect(utoperInjected.t('title')).toBe('New Business Data')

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

  it('keeps zh and en connector dictionaries aligned', () => {
    expect(dictionaries.zh['utoper.title']).toBe('新业务数据')
    expect(dictionaries.en['utoper.title']).toBe('New Business Data')
    expect(Object.keys(dictionaries.zh).sort()).toEqual(Object.keys(dictionaries.en).sort())
    for (const key of Object.keys(dictionaries.zh)) {
      expect(dictionaries.zh[key], key).not.toBe('')
      expect(dictionaries.en[key], key).not.toBe('')
    }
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

  it('normalizes bridge results, forwards tokens only when binding and carries login error codes', async () => {
    const request = vi.fn(async (action, payload) => {
      if (action === 'binding.bind' || action === 'binding.login') {
        return { ok: true, result: { bound: true, phase: 'bound', status: 'active', ecombusUsername: 'alice', shops: [{ id: 's1', name: '一店' }] } }
      }
      if (action === 'binding.cancelLogin') return { ok: true, result: { cancelled: true } }
      return { ok: true, result: { bound: false, phase: 'unbound', status: 'unbound', shops: [] } }
    })
    globalThis.window = { dshDesktop: { ecombusBinding: { request } } }
    const api = createEcombusBindingApi()
    expect(await api.getBinding()).toMatchObject({ bound: false, phase: 'unbound' })
    expect(await api.bind('  token-1  ')).toMatchObject({ bound: true, ecombusUsername: 'alice', shops: [{ id: 's1', name: '一店' }] })
    expect(request).toHaveBeenLastCalledWith('binding.bind', { accessToken: 'token-1' })
    expect(await api.login()).toMatchObject({ bound: true, ecombusUsername: 'alice' })
    expect(request).toHaveBeenLastCalledWith('binding.login', {})
    await api.cancelLogin()
    expect(request).toHaveBeenLastCalledWith('binding.cancelLogin', {})
    await api.refreshBinding()
    expect(request).toHaveBeenLastCalledWith('binding.refresh', {})
    await api.unbind()
    expect(request).toHaveBeenLastCalledWith('binding.unbind', {})

    await expect(api.bind('   ')).rejects.toMatchObject({ name: 'EcombusBindingClientError' })
    request.mockResolvedValueOnce({ ok: false, error: '令牌无效', status: 422 })
    await expect(api.getBinding()).rejects.toMatchObject({ message: '令牌无效', status: 422 })
    request.mockResolvedValueOnce({ ok: false, error: '已取消 ecombus 登录。', code: 'LOGIN_CANCELLED' })
    await expect(api.login()).rejects.toMatchObject({ message: '已取消 ecombus 登录。', code: 'LOGIN_CANCELLED' })
    globalThis.window = {}
    await expect(api.getBinding()).rejects.toMatchObject({ name: 'EcombusBindingClientError' })
  })

  it('routes utoper requests through the utoper bridge and keeps the ecombus bridge untouched', async () => {
    const ecombusRequest = vi.fn()
    const request = vi.fn(async (action, payload) => {
      if (action === 'binding.bind' || action === 'binding.login') {
        return {
          ok: true,
          result: {
            bound: true,
            phase: 'bound',
            status: 'active',
            ecombusUsername: 'utoper-user',
            shops: [{ id: 'su', name: '新店' }],
            provider: 'utoper',
            business_line: 'utoper'
          }
        }
      }
      if (action === 'binding.cancelLogin') return { ok: true, result: { cancelled: true } }
      return { ok: true, result: { bound: false, phase: 'unbound', status: 'unbound', shops: [] } }
    })
    globalThis.window = {
      dshDesktop: {
        ecombusBinding: { request: ecombusRequest },
        utoperBinding: { request }
      }
    }
    const api = createUtoperBindingApi()
    expect(await api.getBinding()).toMatchObject({ bound: false, phase: 'unbound' })
    expect(await api.bind('  utoper-token-1  ')).toMatchObject({
      bound: true,
      ecombusUsername: 'utoper-user',
      shops: [{ id: 'su', name: '新店' }],
      provider: 'utoper',
      businessLine: 'utoper'
    })
    expect(request).toHaveBeenLastCalledWith('binding.bind', { accessToken: 'utoper-token-1' })
    expect(await api.login()).toMatchObject({ bound: true, ecombusUsername: 'utoper-user' })
    expect(request).toHaveBeenLastCalledWith('binding.login', {})
    await api.cancelLogin()
    expect(request).toHaveBeenLastCalledWith('binding.cancelLogin', {})
    await api.refreshBinding()
    expect(request).toHaveBeenLastCalledWith('binding.refresh', {})
    await api.unbind()
    expect(request).toHaveBeenLastCalledWith('binding.unbind', {})
    expect(ecombusRequest).not.toHaveBeenCalled()

    await expect(api.bind('   ')).rejects.toMatchObject({
      name: 'EcombusBindingClientError',
      message: '请填写新业务数据访问令牌。'
    })
    request.mockResolvedValueOnce({ ok: false, error: '新业务数据令牌无效', status: 422 })
    await expect(api.getBinding()).rejects.toMatchObject({ message: '新业务数据令牌无效', status: 422 })
    request.mockResolvedValueOnce({ ok: false, error: '已取消新业务数据登录。', code: 'LOGIN_CANCELLED' })
    await expect(api.login()).rejects.toMatchObject({ message: '已取消新业务数据登录。', code: 'LOGIN_CANCELLED' })

    globalThis.window = { dshDesktop: { ecombusBinding: { request: ecombusRequest } } }
    await expect(api.getBinding()).rejects.toMatchObject({
      name: 'EcombusBindingClientError',
      message: '当前环境不支持新业务数据绑定服务。'
    })
    expect(ecombusRequest).not.toHaveBeenCalled()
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

  it('renders and operates the utoper connector panel with its own copy and provider', async () => {
    const utoperT = (key, params) => ecombusMessage('zh-CN', `utoper.${key}`, params)
    const unbound = { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
    const bound = {
      bound: true,
      phase: 'bound',
      status: 'active',
      ecombusUserId: 'eu-u',
      ecombusUsername: 'utoper-alice',
      orgId: 'org-u',
      orgName: '新业务组织',
      shops: [{ id: 'su-1', name: '新店' }]
    }
    const api = {
      getBinding: vi.fn(async () => unbound),
      login: vi.fn(async () => bound),
      cancelLogin: vi.fn(async () => {}),
      bind: vi.fn(async () => bound),
      refreshBinding: vi.fn(async () => bound),
      unbind: vi.fn(async () => unbound)
    }
    await act(async () => {
      root.render(React.createElement(EcombusConnectorPanel, { api, t: utoperT, provider: 'utoper' }))
    })
    await waitFor(() => container.textContent.includes('未连接'))
    expect(container.querySelector('[data-connector-page="utoper"]')).toBeTruthy()
    expect(container.textContent).toContain('新业务数据')
    expect(container.textContent).toContain('尚未绑定新业务数据账号')
    expect(container.textContent).toContain('会打开新业务数据登录窗口')
    expect(container.textContent).not.toContain('ecombus')

    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接新业务数据')
    await click(connect)
    await waitFor(() => container.textContent.includes('已授权'))
    expect(api.login).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('utoper-alice')
    expect(container.textContent).toContain('新业务数据账号已绑定')

    const unbind = [...container.querySelectorAll('button')].find(button => button.textContent === '解绑')
    await click(unbind)
    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog.textContent).toContain('解绑新业务数据？')
    const confirm = [...dialog.querySelectorAll('button')].find(button => button.textContent === '确认解绑')
    await click(confirm)
    await waitFor(() => container.textContent.includes('未连接'))
    expect(api.unbind).toHaveBeenCalledOnce()
  })

  it('opens the ecombus web login flow, binds automatically and shows the authorized account', async () => {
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
      login: vi.fn(async () => bound),
      cancelLogin: vi.fn(async () => {}),
      bind: vi.fn(async () => bound),
      refreshBinding: vi.fn(async () => bound),
      unbind: vi.fn(async () => unbound)
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('未连接'))
    expect(container.textContent).toContain('尚未绑定 ecombus 账号')
    expect(container.textContent).toContain('会打开 ecombus 登录窗口')

    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接 ecombus')
    await click(connect)
    await waitFor(() => container.textContent.includes('已授权'))
    expect(api.login).toHaveBeenCalledOnce()
    expect(api.bind).not.toHaveBeenCalled()
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.textContent).toContain('alice')
    expect(container.textContent).toContain('一店（s1）')
    expect(container.textContent).toContain('ecombus 账号已绑定')

    const refresh = [...container.querySelectorAll('button')].find(button => button.textContent === '重新同步')
    await click(refresh)
    await waitFor(() => container.textContent.includes('已重新同步'))
    expect(api.refreshBinding).toHaveBeenCalledOnce()
  })

  it('keeps manual token paste as a fallback', async () => {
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
      login: vi.fn(async () => bound),
      cancelLogin: vi.fn(async () => {}),
      bind: vi.fn(async () => bound),
      refreshBinding: vi.fn(async () => bound),
      unbind: vi.fn(async () => unbound)
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('未连接'))

    const manual = [...container.querySelectorAll('button')].find(button => button.textContent === '手动粘贴访问令牌')
    await click(manual)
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
    expect(api.login).not.toHaveBeenCalled()
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.textContent).toContain('alice')
  })

  it('shows waiting state during web login and supports cancelling it', async () => {
    const unbound = { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
    let resolveLogin
    let rejectLogin
    const pendingLogin = new Promise((resolve, reject) => {
      resolveLogin = resolve
      rejectLogin = reject
    })
    const api = {
      getBinding: vi.fn(async () => unbound),
      login: vi.fn(() => pendingLogin),
      cancelLogin: vi.fn(async () => {
        rejectLogin(Object.assign(new Error('ignored'), { code: 'LOGIN_CANCELLED' }))
      }),
      bind: vi.fn(),
      refreshBinding: vi.fn(),
      unbind: vi.fn()
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('未连接'))

    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接 ecombus')
    await click(connect)
    await waitFor(() => container.textContent.includes('请在打开的登录窗口中登录'))
    const cancel = [...container.querySelectorAll('button')].find(button => button.textContent === '取消登录')
    expect(cancel).toBeTruthy()
    await click(cancel)
    await waitFor(() => container.textContent.includes('已取消 ecombus 登录'))
    expect(api.cancelLogin).toHaveBeenCalledOnce()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('已取消 ecombus 登录')
    expect(container.textContent).not.toContain('请在打开的登录窗口中登录')
    expect(resolveLogin).toBeDefined()
  })

  it.each([
    ['LOGIN_TIMEOUT', '等待 ecombus 登录超时，请重试。'],
    ['LOGIN_WINDOW_CLOSED', 'ecombus 登录窗口已关闭，未完成授权。'],
    ['LOGIN_FAILED', '无法打开 ecombus 登录窗口，请检查网络后重试。']
  ])('maps %s to a localized login failure message', async (code, expected) => {
    const api = {
      getBinding: vi.fn(async () => ({ bound: false, phase: 'unbound', status: 'unbound', shops: [] })),
      login: vi.fn(async () => {
        throw Object.assign(new Error('ignored'), { code })
      }),
      cancelLogin: vi.fn(),
      bind: vi.fn(),
      refreshBinding: vi.fn(),
      unbind: vi.fn()
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('未连接'))
    const connect = [...container.querySelectorAll('button')].find(button => button.textContent === '连接 ecombus')
    await click(connect)
    await waitFor(() => container.textContent.includes(expected))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(expected)
    expect([...container.querySelectorAll('button')].some(button => button.textContent === '取消登录')).toBe(false)
  })

  it('lets a bound account reconnect to switch organizations', async () => {
    const bound = { bound: true, phase: 'bound', status: 'active', ecombusUsername: 'alice', orgName: '旧组织', shops: [] }
    const rebound = { ...bound, orgName: '新组织' }
    const api = {
      getBinding: vi.fn(async () => bound),
      login: vi.fn(async () => rebound),
      cancelLogin: vi.fn(),
      bind: vi.fn(),
      refreshBinding: vi.fn(),
      unbind: vi.fn()
    }
    await act(async () => { root.render(React.createElement(EcombusConnectorPanel, { api, t })) })
    await waitFor(() => container.textContent.includes('旧组织'))
    const reconnect = [...container.querySelectorAll('button')].find(button => button.textContent === '重新连接')
    await click(reconnect)
    await waitFor(() => container.textContent.includes('新组织'))
    expect(api.login).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('ecombus 账号已绑定')
  })

  it('shows a safe error inside the manual dialog and supports refresh, cancel and unbind', async () => {
    const bound = { bound: true, phase: 'bound', status: 'active', ecombusUsername: 'alice', shops: [] }
    const unbound = { bound: false, phase: 'unbound', status: 'unbound', shops: [] }
    const api = {
      getBinding: vi.fn(async () => bound),
      login: vi.fn(),
      cancelLogin: vi.fn(),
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

    const manual = [...container.querySelectorAll('button')].find(button => button.textContent === '手动粘贴访问令牌')
    await click(manual)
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
      login: vi.fn(),
      cancelLogin: vi.fn(),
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
