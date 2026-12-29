import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { knoxMailMessage } from '../packages/pengbao-desktop-knox-mail-ui/src/locales.js'

const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')
const { KnoxMailSettingsSection } = await import('../packages/pengbao-desktop-knox-mail-ui/src/panel.jsx')

const t = (key, params) => knoxMailMessage('zh-CN', key, params)

function fakeApi(overrides = {}) {
  return {
    pluginStatus: vi.fn(async () => ({ enabled: true, effectiveSource: 'host', effectiveEnabled: true })),
    status: vi.fn(async () => ({
      loggedIn: true,
      email: 'me@samsung.net',
      name: 'Me',
      profilePath: '/tmp/knox-profile',
      checkedAt: '2026-12-29T00:00:00Z'
    })),
    setEnabled: vi.fn(async enabled => ({
      enabled,
      effectiveSource: enabled ? 'host' : 'disabled',
      effectiveEnabled: enabled,
      ...(enabled ? {} : { reason: 'host-disabled' }),
      restartRequired: true
    })),
    login: vi.fn(async () => ({ loggedIn: true, email: 'me@samsung.net', profilePath: '/tmp/knox-profile' })),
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
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = dom.window.document.getElementById('root')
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

describe('Knox Mail settings interaction', () => {
  it('renders the host plugin switch, toggles off/on and shows restart-required', async () => {
    const api = fakeApi()
    await act(async () => {
      root.render(React.createElement(KnoxMailSettingsSection, { api, t }))
    })
    expect(await waitFor(() => container.textContent.includes('me@samsung.net'))).toBe(true)
    expect(api.pluginStatus).toHaveBeenCalledOnce()
    expect(api.status).toHaveBeenCalledOnce()
    const switchButton = container.querySelector('[data-plugin-switch]')
    expect(switchButton).toBeTruthy()
    expect(switchButton.getAttribute('role')).toBe('switch')
    expect(switchButton.getAttribute('aria-checked')).toBe('true')
    expect(container.textContent).toContain('已开启')
    expect(container.querySelector('[data-login-card]')).toBeTruthy()
    expect(container.querySelector('[data-restart-required]')).toBeNull()

    await click(switchButton)
    expect(api.setEnabled).toHaveBeenCalledWith(false)
    expect(await waitFor(() => container.textContent.includes('重启后生效'))).toBe(true)
    const switchedOff = container.querySelector('[data-plugin-switch]')
    expect(switchedOff.getAttribute('aria-checked')).toBe('false')
    expect(container.textContent).toContain('已关闭')
    expect(container.querySelector('[data-login-card]')).toBeNull()
    expect(container.querySelector('[data-plugin-disabled-card]')).toBeTruthy()
    expect(container.textContent).toContain('Knox Mail 已关闭')
    expect(container.querySelector('[data-restart-required]')).toBeTruthy()
    expect(api.status).toHaveBeenCalledTimes(1)

    await click(switchedOff)
    expect(api.setEnabled).toHaveBeenLastCalledWith(true)
    expect(await waitFor(() => api.status.mock.calls.length === 2)).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-login-card]') !== null)).toBe(true)
    expect(container.querySelector('[data-plugin-switch]').getAttribute('aria-checked')).toBe('true')
    expect(container.textContent).toContain('重启后生效')
  })

  it('does not check sign-in status while the host plugin is disabled and keeps the switch visible', async () => {
    const api = fakeApi({
      pluginStatus: vi.fn(async () => ({ enabled: false, effectiveSource: 'disabled', effectiveEnabled: false, reason: 'host-disabled' }))
    })
    await act(async () => {
      root.render(React.createElement(KnoxMailSettingsSection, { api, t }))
    })
    expect(await waitFor(() => container.querySelector('[data-plugin-disabled-card]') !== null)).toBe(true)
    expect(api.pluginStatus).toHaveBeenCalledOnce()
    expect(api.status).not.toHaveBeenCalled()
    const switchButton = container.querySelector('[data-plugin-switch]')
    expect(switchButton).toBeTruthy()
    expect(switchButton.getAttribute('aria-checked')).toBe('false')
    expect(container.querySelector('[data-login-card]')).toBeNull()
    expect(container.textContent).toContain('Knox Mail 已关闭')
    expect(container.textContent).toContain('不再检查登录状态')
  })

  it('surfaces plugin and sign-in errors with an alert', async () => {
    const api = fakeApi({
      pluginStatus: vi.fn(async () => { throw new Error('状态文件损坏') })
    })
    await act(async () => {
      root.render(React.createElement(KnoxMailSettingsSection, { api, t }))
    })
    expect(await waitFor(() => container.querySelector('[role="alert"]') !== null)).toBe(true)
    expect(container.querySelector('[role="alert"]').textContent).toContain('状态文件损坏')
    expect(api.status).not.toHaveBeenCalled()
  })
})
