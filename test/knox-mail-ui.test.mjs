import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createKnoxMailApi } from '../packages/pengbao-desktop-knox-mail-ui/src/api.js'
import { KnoxMailSettingsSection } from '../packages/pengbao-desktop-knox-mail-ui/src/panel.jsx'
import { dictionaries, knoxMailMessage } from '../packages/pengbao-desktop-knox-mail-ui/src/locales.js'
import { KNOX_MAIL_CSS } from '../packages/pengbao-desktop-knox-mail-ui/src/styles.js'

const projectRoot = path.resolve(import.meta.dirname, '..')

afterEach(() => { delete globalThis.window })

function translator(active) {
  return (key, params) => knoxMailMessage(active, key, params)
}

function fakeLocale(active = 'zh-CN') {
  let current = active
  return {
    getSnapshot: () => ({ active: current }),
    setActive: next => { current = next },
    subscribe: () => () => {},
    bind: () => (key, params) => knoxMailMessage(current, key, params),
    register: (ns, dict) => { expect(ns).toBe('pengbao-desktop-knox-mail'); expect(dict).toEqual(dictionaries); return () => {} }
  }
}

describe('Knox Mail settings UI', () => {
  it('declares the settings package and registers a Knox Mail settings section', async () => {
    const manifest = JSON.parse(await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knox-mail-ui/package.json'), 'utf8'))
    expect(manifest).toMatchObject({
      name: 'pengbao-desktop-knox-mail-ui',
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
      '@deepseek-ai/dsh-client-ui-settings'
    ]))
    const hostManifest = JSON.parse(await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knox-mail/package.json'), 'utf8'))
    expect(hostManifest.name).toBe('pengbao-desktop-knox-mail')
    expect(hostManifest.bin).toEqual({ 'knox-mail': './bin/knox-mail.mjs' })
    expect(hostManifest.dsh).toBeUndefined()

    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knox-mail-ui/client.js'), 'utf8')
    expect(source).toContain('window.__ModuleLoader__.load({')
    expect(source).toMatch(/id:\s*'pengbao-desktop-knox-mail-ui'/)
    const requires = [...new Set([...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/gu)].map(match => match[1]))]
    expect(requires).toEqual(['react'])

    let definition
    vm.runInNewContext(source, {
      window: { __ModuleLoader__: { load(value) { definition = value } } },
      console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask
    })
    expect(definition).toMatchObject({ id: 'pengbao-desktop-knox-mail-ui' })
    const plugin = definition.factory(name => {
      if (name === 'react') return React
      throw new Error(`unexpected require ${name}`)
    })
    expect(typeof plugin.apply).toBe('function')
    expect(plugin.inject).toEqual(['slots', 'locale'])

    const registrations = []
    const locale = fakeLocale('zh-CN')
    const ctx = {
      locale,
      effect: setup => setup(),
      slots: {
        inject: (_name, callback) => callback(),
        register: (config, component) => { registrations.push({ config, component }); return () => undefined }
      }
    }
    plugin.apply(ctx)
    expect(registrations).toHaveLength(1)
    const { config } = registrations[0]
    expect(config.name).toBe('settings.section')
    expect(config.id).toBe('pengbao-knox-mail')
    expect(config.order).toBe(22)
    expect(config.label()).toBe('Knox Mail')
    const injected = config.inject()
    expect(typeof injected.api.status).toBe('function')
    expect(typeof injected.api.login).toBe('function')
    expect(typeof injected.api.pluginStatus).toBe('function')
    expect(typeof injected.api.setEnabled).toBe('function')
    expect(typeof injected.t).toBe('function')
    locale.setActive('en-US')
    expect(config.label()).toBe('Knox Mail')
  })

  it('renders the Knox Mail section, switch and accessible controls', () => {
    const t = translator('zh-CN')
    const api = {
      status: async () => ({ loggedIn: false }),
      login: async () => ({}),
      pluginStatus: async () => ({ enabled: true, effectiveEnabled: true }),
      setEnabled: async () => ({ enabled: false, restartRequired: true })
    }
    const loading = renderToStaticMarkup(React.createElement(KnoxMailSettingsSection, { api, t }))
    expect(loading).toContain('Knox Mail')
    expect(loading).toContain('启用 Knox Mail 工具')
    expect(loading).toContain('role="switch"')
    expect(loading).toContain('aria-checked="true"')
    expect(loading).toContain('打开登录窗口')
    expect(loading).toContain('https://www.samsung.net/')
    expect(loading).toContain('刷新状态')
    expect(loading).toContain('可用工具')
    expect(loading).toContain('send_mail')
    expect(loading).toContain('安全提示')
    expect(loading).toContain('aria-live')
    expect(loading).toContain('role="note"')

    const english = renderToStaticMarkup(React.createElement(KnoxMailSettingsSection, { api, t: translator('en-US') }))
    expect(english).toContain('Knox Mail')
    expect(english).toContain('Enable Knox Mail tools')
    expect(english).toContain('Open sign-in window')
    expect(english).toContain('https://www.samsung.net/')
    expect(english).toContain('Security: Knox Mail keeps its session only in an isolated browser profile')
  })

  it('uses only design-token colors in the injected stylesheet', () => {
    expect(KNOX_MAIL_CSS).toContain('--dsw-alias-')
    expect(KNOX_MAIL_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b/u)
    expect(KNOX_MAIL_CSS).toContain('prefers-reduced-motion')
  })
})

describe('Knox Mail UI bridge', () => {
  it('forwards status/login/plugin actions and surfaces errors', async () => {
    const request = vi.fn(async (action, payload) => {
      if (action === 'status') return { ok: true, result: { loggedIn: true, email: 'me@samsung.net' } }
      if (action === 'login') return { ok: true, result: { loggedIn: true, email: 'me@samsung.net' } }
      if (action === 'plugin-status') return { ok: true, result: { enabled: true, effectiveSource: 'host', effectiveEnabled: true } }
      if (action === 'set-enabled') return { ok: true, result: { enabled: payload.enabled, restartRequired: true } }
      return { ok: false, error: `unknown ${action}` }
    })
    globalThis.window = { dshDesktop: { knoxMail: { request } } }
    const api = createKnoxMailApi()
    expect(await api.status()).toEqual({ loggedIn: true, email: 'me@samsung.net' })
    expect(await api.login()).toEqual({ loggedIn: true, email: 'me@samsung.net' })
    expect(await api.pluginStatus()).toEqual({ enabled: true, effectiveSource: 'host', effectiveEnabled: true })
    expect(await api.setEnabled(false)).toEqual({ enabled: false, restartRequired: true })
    expect(request).toHaveBeenNthCalledWith(1, 'status', {})
    expect(request).toHaveBeenNthCalledWith(2, 'login', {})
    expect(request).toHaveBeenNthCalledWith(3, 'plugin-status', {})
    expect(request).toHaveBeenNthCalledWith(4, 'set-enabled', { enabled: false })

    request.mockResolvedValueOnce({ ok: false, error: '需要重新登录' })
    await expect(api.status()).rejects.toThrow('需要重新登录')

    globalThis.window = {}
    await expect(api.status()).rejects.toThrow('当前环境不支持 Knox Mail 服务')
  })
})
