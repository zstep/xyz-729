import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it.
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { BotRuntimeConfigSection } from '../packages/pengbao-desktop-bots/src/bot-runtime-config.jsx'
import { BotsApiError } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

const botFixture = { id: 'b1', name: '测试 Bot', sessionId: 'sess-b1' }

const readyStatus = {
  available: true,
  source: 'system',
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: false,
  profileRoot: '/x/bot/browser-profiles',
  activePlugin: 'builtin:bot-browser',
  fallback: false,
  guidanceKey: 'browser.ready'
}

const unavailableStatus = {
  available: false,
  source: 'none',
  headless: false,
  profileRoot: '/x/bot/browser-profiles',
  activePlugin: 'builtin:readonly',
  fallback: true,
  guidanceKey: 'browser.installChrome',
  reason: 'No system Chrome, Edge, or Chromium executable found'
}

const fallbackStatus = {
  ...readyStatus,
  activePlugin: 'builtin:readonly',
  fallback: true
}

function emptyConfig() {
  return { browser: { executablePath: '', headless: null } }
}

function runtimeFixture(status, overrides = {}) {
  return {
    browserStatus: vi.fn(async () => status),
    ...overrides
  }
}

function apiFixture(runtimeConfig = emptyConfig(), overrides = {}) {
  return {
    runtimeConfig: vi.fn(async () => runtimeConfig),
    setRuntimeConfig: vi.fn(async () => ({
      settings: { browser: { executablePath: '/opt/chrome', headless: true } },
      restartRequired: true
    })),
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
    await act(async () => {
      root.unmount()
    })
    root = null
  }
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

async function renderSection({
  bot = botFixture,
  domainStatus = readyStatus,
  runtimeOverrides = {},
  runtimeConfig = emptyConfig(),
  apiOverrides = {},
  runtime,
  api
} = {}) {
  const finalRuntime = runtime ?? runtimeFixture(domainStatus, runtimeOverrides)
  const finalApi = api ?? apiFixture(runtimeConfig, apiOverrides)
  await act(async () => {
    root.render(React.createElement(BotRuntimeConfigSection, {
      bot,
      runtime: finalRuntime,
      api: finalApi,
      t: zhT
    }))
  })
  return { runtime: finalRuntime, api: finalApi }
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function setNativeInputValue(element, value) {
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(element, value)
  element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}

async function changeValue(element, value) {
  expect(element, 'input target').toBeTruthy()
  await act(async () => {
    setNativeInputValue(element, value)
    await Promise.resolve()
  })
}

async function selectValue(element, value) {
  expect(element, 'select target').toBeTruthy()
  await act(async () => {
    element.value = value
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  })
}

async function waitForStatus(status) {
  const found = await waitFor(() => container.querySelector(`[data-browser-status="${status}"]`))
  expect(found, `status ${status}`).toBe(true)
  return container.querySelector(`[data-browser-status="${status}"]`)
}

describe('bot runtime config settings section', () => {
  it('shows ready status, source, engine and isolation/approval/headed notes', async () => {
    const { runtime, api } = await renderSection({ domainStatus: readyStatus })
    const card = await waitForStatus('ready')

    const section = container.querySelector('[data-runtime-config-section]')
    expect(section).toBeTruthy()
    expect(section.querySelector('h2').textContent).toBe(resolveMessage('zh', 'runtime.sectionTitle'))

    expect(runtime.browserStatus).toHaveBeenCalledOnce()
    expect(api.runtimeConfig).toHaveBeenCalledOnce()
    expect(card.textContent).toContain(resolveMessage('zh', 'settings.browserReady'))
    expect(card.textContent).toContain('已就绪')
    expect(card.textContent).toContain(resolveMessage('zh', 'settings.browserSourceSystem'))
    expect(card.querySelector('[data-browser-source="system"]')).toBeTruthy()
    expect(card.textContent).toContain('builtin:bot-browser')
    expect(card.querySelector('[data-browser-engine="builtin:bot-browser"]')).toBeTruthy()

    expect(container.textContent).toContain(resolveMessage('zh', 'settings.browserIsolationNote'))
    expect(container.textContent).toContain('每个 Bot 使用独立的浏览器配置目录，登录状态互不共享；删除 Bot 会清理它的浏览器数据。')
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.browserApprovalNote'))
    expect(container.textContent).toContain('发布、上传、下载、删除操作需要你审批；支付由你自己完成；遇到登录/验证码时 Bot 会请你接管。')
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.browserHeadedNote'))
    expect(container.textContent).toContain('桌面系统默认显示浏览器窗口；无图形界面的 Linux 默认无窗口运行。')

    const input = container.querySelector('[data-browser-field="executablePath"]')
    expect(input).toBeTruthy()
    expect(input.value).toBe('')
    expect(input.getAttribute('placeholder')).toContain('/Applications/Google Chrome.app/')
    const headless = container.querySelector('[data-browser-field="headless"]')
    expect(headless.value).toBe('default')
    expect(container.querySelector('[data-browser-restart-note]')).toBeNull()
    expect(container.querySelector('[data-browser-restart-now]')).toBeNull()
  })

  it('shows the unavailable state with install guidance and reason instead of ready', async () => {
    await renderSection({ domainStatus: unavailableStatus })
    const card = await waitForStatus('unavailable')

    expect(card.textContent).toContain(resolveMessage('zh', 'settings.browserUnavailable'))
    expect(card.textContent).toContain('未检测到 Chrome / Edge / Chromium')
    expect(card.textContent).toContain(resolveMessage('zh', 'settings.browserInstallChrome'))
    expect(card.textContent).toContain(unavailableStatus.reason)
    expect(card.textContent).not.toContain(resolveMessage('zh', 'settings.browserReady'))
    expect(card.textContent).not.toContain('已就绪')
  })

  it('shows the fallback hint when only the read-only browser plugin is active', async () => {
    await renderSection({ domainStatus: fallbackStatus })
    const card = await waitForStatus('fallback')

    expect(card.textContent).toContain(resolveMessage('zh', 'settings.browserFallback'))
    expect(card.textContent).toContain('可交互浏览器不可用，仅只读浏览器')
    expect(card.textContent).toContain('builtin:readonly')
    expect(card.querySelector('[data-browser-engine="builtin:readonly"]')).toBeTruthy()
  })

  it('prefills the form from runtime config and maps the headless tri-state', async () => {
    const { api } = await renderSection({
      runtimeConfig: { browser: { executablePath: '/custom/chrome', headless: false } }
    })
    await waitForStatus('ready')
    const input = container.querySelector('[data-browser-field="executablePath"]')
    const headless = container.querySelector('[data-browser-field="headless"]')
    await waitFor(() => input.value === '/custom/chrome')
    expect(input.value).toBe('/custom/chrome')
    expect(headless.value).toBe('off')

    await selectValue(headless, 'default')
    await click(container.querySelector('[data-browser-save]'))
    await waitFor(() => api.setRuntimeConfig.mock.calls.length > 0)
    expect(api.setRuntimeConfig).toHaveBeenCalledWith({
      browser: { executablePath: '/custom/chrome', headless: null }
    })
  })

  it('saves trimmed path with headless on, shows restart note and restarts via the desktop bridge', async () => {
    const restartHarness = vi.fn(async () => ({ ok: true }))
    dom.window.dshDesktop = { restartHarness }
    const { api } = await renderSection({ domainStatus: readyStatus })
    await waitForStatus('ready')

    const input = container.querySelector('[data-browser-field="executablePath"]')
    const headless = container.querySelector('[data-browser-field="headless"]')
    await changeValue(input, '  /opt/chrome  ')
    await selectValue(headless, 'on')
    expect(container.querySelector('[data-browser-restart-note]')).toBeNull()

    await click(container.querySelector('[data-browser-save]'))
    expect(api.setRuntimeConfig).toHaveBeenCalledOnce()
    expect(api.setRuntimeConfig).toHaveBeenCalledWith({
      browser: { executablePath: '/opt/chrome', headless: true }
    })

    const found = await waitFor(() => container.querySelector('[data-browser-restart-note]'))
    expect(found).toBe(true)
    const note = container.querySelector('[data-browser-restart-note]')
    expect(note.textContent).toContain(resolveMessage('zh', 'settings.browserSaved'))
    expect(note.textContent).toContain('已保存，重启桌面端后生效')

    const restart = container.querySelector('[data-browser-restart-now]')
    expect(restart).toBeTruthy()
    expect(restart.textContent).toContain(resolveMessage('zh', 'settings.browserRestartNow'))
    await click(restart)
    expect(restartHarness).toHaveBeenCalledOnce()
  })

  it('omits the restart button without a desktop bridge and reports restart failures', async () => {
    const { api } = await renderSection({ domainStatus: readyStatus })
    await waitForStatus('ready')
    await click(container.querySelector('[data-browser-save]'))
    expect(api.setRuntimeConfig).toHaveBeenCalledWith({
      browser: { executablePath: '', headless: null }
    })
    await waitFor(() => container.querySelector('[data-browser-restart-note]'))
    expect(container.querySelector('[data-browser-restart-now]')).toBeNull()

    const failing = vi.fn(async () => ({ ok: false }))
    dom.window.dshDesktop = { restartHarness: failing }
    await click(container.querySelector('[data-browser-save]'))
    await waitFor(() => container.querySelector('[data-browser-restart-now]'))
    await click(container.querySelector('[data-browser-restart-now]'))
    expect(failing).toHaveBeenCalledOnce()
    const failure = await waitFor(() => container.querySelector('[data-browser-restart-error]'))
    expect(failure).toBe(true)
    expect(container.querySelector('[data-browser-restart-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.browserRestartFailed'))
  })

  it('shows the save error and no saved notice when setRuntimeConfig returns 400', async () => {
    const setRuntimeConfig = vi.fn(async () => {
      throw new BotsApiError('invalid executable path', 400, 'bot/invalid')
    })
    await renderSection({ domainStatus: readyStatus, apiOverrides: { setRuntimeConfig } })
    await waitForStatus('ready')
    await changeValue(container.querySelector('[data-browser-field="executablePath"]'), '/opt/chrome')
    await click(container.querySelector('[data-browser-save]'))

    const found = await waitFor(() => container.querySelector('[data-browser-save-error]'))
    expect(found).toBe(true)
    expect(container.querySelector('[data-browser-save-error]').textContent)
      .toBe(resolveMessage('zh', 'error.invalid'))
    expect(container.querySelector('[data-browser-restart-note]')).toBeNull()
    expect(container.textContent).not.toContain(resolveMessage('zh', 'settings.browserSaved'))
  })

  it('shows a retry action when loading the browser status fails', async () => {
    let attempt = 0
    const browserStatus = vi.fn(async () => {
      attempt += 1
      if (attempt === 1) throw new Error('status unavailable')
      return readyStatus
    })
    await renderSection({ runtimeOverrides: { browserStatus } })
    const failed = await waitFor(() => container.querySelector('[data-browser-load-error]'))
    expect(failed).toBe(true)
    expect(container.querySelector('[data-browser-load-error]').textContent)
      .toBe(resolveMessage('zh', 'error.failed'))

    await click(container.querySelector('[data-browser-retry]'))
    await waitForStatus('ready')
    expect(browserStatus).toHaveBeenCalledTimes(2)
  })
})