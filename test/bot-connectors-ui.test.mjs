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

import { BotConnectorsSection, connectorRowOf, connectorStatusLabel } from '../packages/pengbao-desktop-bots/src/bot-connectors.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function viewOf(rows) {
  return { connectors: rows, mail: { accounts: [] } }
}

const githubRow = {
  id: 'github',
  name: 'GitHub',
  about: 'Repos',
  auth: { kind: 'oauth' },
  state: 'off',
  tools: 0,
  offFor: []
}

const amapRow = {
  id: 'amap',
  name: 'Amap',
  auth: { kind: 'key' },
  state: 'off',
  tools: 0,
  offFor: []
}

const customRow = {
  id: 'localmock',
  name: 'Local',
  auth: { kind: 'custom' },
  state: 'ready',
  tools: 2,
  offFor: [],
  custom: true
}

const manifestConnectors = [{
  id: 'github',
  name: 'GitHub',
  authKind: 'oauth',
  requiredSecrets: [{ name: 'GITHUB_TOKEN', label: 'GitHub token', required: true }]
}]

function runtimeFixture(overrides = {}) {
  const state = {
    rows: []
  }
  const runtime = {
    connectors: vi.fn(async () => viewOf(state.rows)),
    connectorConnect: vi.fn(async () => viewOf(state.rows)),
    connectorClient: vi.fn(async () => viewOf(state.rows)),
    connectorSignInCode: vi.fn(async () => viewOf(state.rows)),
    connectorCancel: vi.fn(async () => viewOf(state.rows)),
    connectorDisconnect: vi.fn(async () => viewOf(state.rows)),
    connectorRetry: vi.fn(async () => viewOf(state.rows)),
    connectorSet: vi.fn(async () => viewOf(state.rows)),
    connectorAdd: vi.fn(async () => viewOf(state.rows)),
    connectorRemove: vi.fn(async () => viewOf(state.rows)),
    connectorRequestCancel: vi.fn(async () => true),
    secretSet: vi.fn(async () => ({ name: 'API_KEY', status: 'saved' })),
    secretCancel: vi.fn(async () => true),
    ...overrides
  }
  return { runtime, state }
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
  dom.window.open = vi.fn()
  dom.window.HTMLElement.prototype.scrollIntoView = vi.fn()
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
  bot = { id: 'b1', name: '测试 Bot' },
  runtime,
  manifest = [],
  connectorRequests = {},
  secretRequests = {},
  onChanged = vi.fn()
} = {}) {
  await act(async () => {
    root.render(React.createElement(BotConnectorsSection, {
      bot,
      runtime,
      manifestConnectors: manifest,
      connectorRequests,
      secretRequests,
      t: zhT,
      onChanged
    }))
  })
  return { onChanged }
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

async function toggleCheckbox(element) {
  expect(element, 'checkbox target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function attributeValuesContain(element, secret) {
  for (const node of [element, ...element.querySelectorAll('*')]) {
    for (const attribute of [...node.attributes]) {
      if (attribute.name.startsWith('data-') && attribute.value.includes(secret)) return true
    }
  }
  return false
}

describe('connector pure helpers', () => {
  it('connectorRowOf finds rows by id and returns null for absent or invalid input', () => {
    const view = viewOf([githubRow, customRow])
    expect(connectorRowOf(view, 'github')).toEqual(githubRow)
    expect(connectorRowOf(view, 'localmock')).toEqual(customRow)
    expect(connectorRowOf(view, 'missing')).toBeNull()
    expect(connectorRowOf(view, '')).toBeNull()
    expect(connectorRowOf(null, 'github')).toBeNull()
    expect(connectorRowOf([githubRow], 'github')).toEqual(githubRow)
  })

  it('connectorStatusLabel maps every state to localized text', () => {
    expect(connectorStatusLabel(zhT, { state: 'off' })).toBe(resolveMessage('zh', 'settings.state.off'))
    expect(connectorStatusLabel(zhT, { state: 'connecting' })).toBe(resolveMessage('zh', 'settings.state.connecting'))
    expect(connectorStatusLabel(zhT, { state: 'ready' })).toBe(resolveMessage('zh', 'settings.state.ready'))
    expect(connectorStatusLabel(zhT, { state: 'error' })).toBe(resolveMessage('zh', 'settings.state.error'))
    expect(connectorStatusLabel(zhT, { state: 'needs-sign-in' })).toBe(resolveMessage('zh', 'settings.state.needsSignIn'))
    expect(connectorStatusLabel(zhT, { state: 'needs-client' })).toBe(resolveMessage('zh', 'settings.state.needsClient'))
    expect(connectorStatusLabel(zhT, null)).toBe(resolveMessage('zh', 'settings.state.off'))
  })
})

describe('bot connectors section', () => {
  it('shows template requirements, connects OAuth in the browser and reports connected account and tool count', async () => {
    const { runtime, state } = runtimeFixture()
    const hiddenRow = { ...amapRow, id: 'hidden', name: 'Hidden', offFor: ['b1'] }
    state.rows = [githubRow, amapRow, customRow, hiddenRow]
    const pendingUrl = 'https://github.com/login/oauth/authorize?client_id=abc&state=xyz'
    const pendingRow = { ...githubRow, state: 'connecting', pending: { kind: 'browser', url: pendingUrl } }
    runtime.connectorConnect = vi.fn(async () => {
      state.rows = [pendingRow]
      return viewOf(state.rows)
    })
    runtime.connectors = vi.fn(async () => viewOf(state.rows))

    const { onChanged } = await renderSection({ runtime, manifest: manifestConnectors })
    await waitFor(() => container.querySelector('[data-connector="github"]'))

    // Template requirements: GitHub is declared but not connected yet.
    const manifestNode = container.querySelector('[data-connectors-manifest]')
    expect(manifestNode.textContent).toContain('GitHub')
    expect(manifestNode.textContent).toContain(resolveMessage('zh', 'settings.state.off'))
    expect(manifestNode.textContent).toContain('GITHUB_TOKEN')

    // Rows turned off for this Bot are hidden and custom rows are listed separately.
    expect(container.querySelector('[data-connector="hidden"]')).toBeNull()
    expect(container.querySelector('[data-connectors-custom] [data-connector="localmock"]')).toBeTruthy()
    expect(container.querySelector('[data-connectors-catalog] [data-connector="localmock"]')).toBeNull()

    const row = container.querySelector('[data-connector="github"]')
    expect(row.getAttribute('data-connector-state')).toBe('off')
    expect(row.textContent).toContain('Repos')

    const connect = row.querySelector('[data-connector-action="connect"]')
    expect(connect.textContent).toContain(resolveMessage('zh', 'settings.connect'))
    await click(connect)
    await flush()

    expect(runtime.connectorConnect).toHaveBeenCalledWith('github', {})
    state.rows = [{ ...githubRow, state: 'connecting', pending: { kind: 'browser', url: pendingUrl } }]
    await waitFor(() => container.querySelector('[data-connector="github"]')?.getAttribute('data-connector-state') === 'connecting')
    await waitFor(() => dom.window.open.mock.calls.length > 0)
    expect(dom.window.open).toHaveBeenCalledWith(pendingUrl, '_blank', 'noopener')
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.loginOpened'))
    expect(findButton(container.querySelector('[data-connector="github"]'), resolveMessage('zh', 'settings.reopenLogin'))).toBeTruthy()
    expect(onChanged).toHaveBeenCalled()

    // The next refresh reports the connected account and tool count.
    state.rows = [{ ...githubRow, state: 'ready', account: 'octocat', tools: 12 }]
    await act(async () => {
      root.render(null)
    })
    await renderSection({ runtime, manifest: manifestConnectors })
    await waitFor(() => container.querySelector('[data-connector="github"]')?.getAttribute('data-connector-state') === 'ready')
    const readyRow = container.querySelector('[data-connector="github"]')
    expect(readyRow.textContent).toContain(resolveMessage('zh', 'settings.state.ready'))
    expect(readyRow.textContent).toContain('octocat')
    expect(readyRow.textContent).toContain('12')
  })

  it('renders needs-client form, sends the client secret once and never keeps it in the DOM', async () => {
    const { runtime, state } = runtimeFixture()
    const clientRow = {
      id: 'figma',
      name: 'Figma',
      about: 'Design',
      auth: { kind: 'oauth' },
      state: 'needs-client',
      redirectUri: 'http://127.0.0.1:38517/callback',
      tools: 0,
      offFor: []
    }
    state.rows = [clientRow]
    runtime.connectorClient = vi.fn(async () => viewOf(state.rows))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="figma"]'))

    const row = container.querySelector('[data-connector="figma"]')
    expect(row.textContent).toContain('http://127.0.0.1:38517/callback')
    expect(row.textContent).toContain(resolveMessage('zh', 'settings.clientId'))
    expect(row.textContent).toContain(resolveMessage('zh', 'settings.clientSecret'))

    const clientId = row.querySelector('[data-connector-client-id]')
    const clientSecret = row.querySelector('[data-connector-client-secret]')
    expect(clientId).toBeTruthy()
    expect(clientSecret).toBeTruthy()
    expect(clientSecret.getAttribute('type')).toBe('password')

    await changeValue(clientId, 'cid')
    await changeValue(clientSecret, 'cs-value')
    await click(row.querySelector('[data-connector-client-submit]'))
    await flush()

    expect(runtime.connectorClient).toHaveBeenCalledWith('figma', { clientId: 'cid', clientSecret: 'cs-value' })
    expect(container.textContent).not.toContain('cs-value')
    expect(document.body.innerHTML).not.toContain('cs-value')
    expect(attributeValuesContain(container, 'cs-value')).toBe(false)
    expect(container.querySelector('[data-connector="figma"] [data-connector-client-id]').value).toBe('')
    expect(container.querySelector('[data-connector="figma"] [data-connector-client-secret]').value).toBe('')
  })

  it('connects a key connector from a password field and clears the value after submit', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = [amapRow]
    runtime.connectorConnect = vi.fn(async () => viewOf(state.rows))
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="amap"]'))

    const row = container.querySelector('[data-connector="amap"]')
    const toggle = row.querySelector('[data-connector-key-toggle]')
    expect(toggle.textContent).toContain(resolveMessage('zh', 'settings.apiKeyPlaceholder'))
    await click(toggle)
    const input = container.querySelector('[data-connector="amap"] [data-connector-key-input]')
    expect(input).toBeTruthy()
    expect(input.getAttribute('type')).toBe('password')
    expect(input.getAttribute('placeholder')).toBe(resolveMessage('zh', 'settings.apiKeyPlaceholder'))

    await changeValue(input, 'sk-super-secret')
    await click(container.querySelector('[data-connector="amap"] [data-connector-key-submit]'))
    await flush()

    expect(runtime.connectorConnect).toHaveBeenCalledWith('amap', { key: 'sk-super-secret' })
    expect(container.textContent).not.toContain('sk-super-secret')
    expect(document.body.innerHTML).not.toContain('sk-super-secret')
    expect(attributeValuesContain(container, 'sk-super-secret')).toBe(false)
    expect(container.querySelector('[data-connector="amap"] [data-connector-key-input]').value).toBe('')
    expect(onChanged).toHaveBeenCalled()
  })

  it('adds a custom remote MCP server with headers and blocks non-http login URLs', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = []
    runtime.connectors = vi.fn(async () => viewOf(state.rows))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-custom-mcp]'))

    const form = container.querySelector('[data-custom-mcp]')
    await changeValue(form.querySelector('[data-custom-field="name"]'), 'mymcp')
    await selectValue(form.querySelector('[data-custom-field="mode"]'), 'remote')
    await changeValue(form.querySelector('[data-custom-field="url"]'), 'https://example.com/mcp')
    expect(form.querySelector('[data-custom-headers-key]')).toBeTruthy()
    await changeValue(form.querySelector('[data-custom-headers-key]'), 'Authorization')
    await changeValue(form.querySelector('[data-custom-headers-value]'), 'Bearer abc')
    await click(form.querySelector('[data-custom-submit]'))
    await flush()

    expect(runtime.connectorAdd).toHaveBeenCalledWith({
      name: 'mymcp',
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer abc' }
    })
    expect(form.querySelector('[data-custom-field="name"]').value).toBe('')
    expect(form.querySelector('[data-custom-field="url"]').value).toBe('')
    expect(form.querySelector('[data-custom-headers-key]').value).toBe('')

    // A javascript: address is never opened in the browser.
    await changeValue(form.querySelector('[data-custom-field="name"]'), 'bad')
    await changeValue(form.querySelector('[data-custom-field="url"]'), 'javascript:alert(1)')
    await click(form.querySelector('[data-custom-submit]'))
    await flush()
    expect(dom.window.open).not.toHaveBeenCalled()
    expect(runtime.connectorAdd).toHaveBeenCalledTimes(1)

    // Nor is a pending browser URL with a non-http scheme opened.
    state.rows = [{
      ...githubRow,
      id: 'evil',
      state: 'connecting',
      pending: { kind: 'browser', url: 'javascript:alert(1)' }
    }]
    await act(async () => {
      root.render(null)
    })
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="evil"]'))
    const reopen = container.querySelector('[data-connector="evil"] [data-connector-reopen]')
    expect(reopen).toBeTruthy()
    await click(reopen)
    expect(dom.window.open).not.toHaveBeenCalled()
  })

  it('renders bot connector and secret request cards and handles dismiss and secret submit', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = [githubRow]
    const connectorRequests = {
      b1: [{ id: 'req-1', connectorId: 'github', name: 'GitHub', purpose: '访问仓库', status: 'pending' }]
    }
    const secretRequests = {
      b1: [{ id: 'sr-1', name: 'API_KEY', purpose: '调用天气', status: 'pending', delivery: 'vault' }]
    }
    await renderSection({ runtime, connectorRequests, secretRequests })
    await waitFor(() => (
      container.querySelector('[data-connector-request="req-1"]')
      && container.querySelector('[data-secret-request="sr-1"]')
    ))

    const connectorCard = container.querySelector('[data-connector-request="req-1"]')
    expect(connectorCard.textContent).toContain('GitHub')
    expect(connectorCard.textContent).toContain('访问仓库')
    await click(connectorCard.querySelector('[data-connector-request-connect]'))
    expect(dom.window.HTMLElement.prototype.scrollIntoView).toHaveBeenCalled()

    await click(connectorCard.querySelector('[data-connector-request-dismiss]'))
    await flush()
    expect(runtime.connectorRequestCancel).toHaveBeenCalledWith('req-1')

    const secretCard = container.querySelector('[data-secret-request="sr-1"]')
    expect(secretCard.textContent).toContain('API_KEY')
    expect(secretCard.textContent).toContain('调用天气')
    const input = secretCard.querySelector('[data-secret-request-input]')
    expect(input.getAttribute('type')).toBe('password')
    await changeValue(input, 'v1')
    await click(secretCard.querySelector('[data-secret-request-submit]'))
    await flush()

    expect(runtime.secretSet).toHaveBeenCalledWith({ requestId: 'sr-1', value: 'v1', scope: 'all' })
    expect(container.textContent).not.toContain('v1')
    expect(document.body.innerHTML).not.toContain('v1')
    expect(attributeValuesContain(container, 'v1')).toBe(false)
    expect(container.querySelector('[data-secret-request="sr-1"] [data-secret-request-input]').value).toBe('')

    await click(container.querySelector('[data-secret-request="sr-1"] [data-secret-request-cancel]'))
    await flush()
    expect(runtime.secretCancel).toHaveBeenCalledWith('sr-1')
  })

  it('shows error text and retries, toggles read-only and removes custom connectors with confirmation', async () => {
    const { runtime, state } = runtimeFixture()
    const errorRow = {
      ...githubRow,
      state: 'error',
      error: 'Could not reach the server',
      readOnly: false
    }
    state.rows = [errorRow, customRow]
    runtime.connectorRetry = vi.fn(async () => {
      const { error: _error, ...rest } = errorRow
      state.rows = [{ ...rest, state: 'ready', tools: 1 }, customRow]
      return viewOf(state.rows)
    })
    runtime.connectorSet = vi.fn(async (id, patch) => {
      state.rows = state.rows.map(row => (row.id === id ? { ...row, ...patch } : row))
      return viewOf(state.rows)
    })
    runtime.connectorRemove = vi.fn(async (id) => {
      state.rows = state.rows.filter(row => row.id !== id)
      return viewOf(state.rows)
    })
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github"]'))

    const row = container.querySelector('[data-connector="github"]')
    expect(row.getAttribute('data-connector-state')).toBe('error')
    expect(row.textContent).toContain('Could not reach the server')
    const retry = row.querySelector('[data-connector-action="retry"]')
    expect(retry.textContent).toContain(resolveMessage('zh', 'settings.retry'))
    await click(retry)
    await flush()
    expect(runtime.connectorRetry).toHaveBeenCalledWith('github')

    const readyRow = container.querySelector('[data-connector="github"]')
    const readOnly = readyRow.querySelector('[data-connector-readonly]')
    expect(readOnly).toBeTruthy()
    expect(readOnly.checked).toBe(false)
    await toggleCheckbox(readOnly)
    await flush()
    expect(runtime.connectorSet).toHaveBeenCalledWith('github', { readOnly: true })

    const custom = container.querySelector('[data-connector="localmock"]')
    expect(custom.querySelector('[data-connector-action="disconnect"]')).toBeTruthy()
    await click(custom.querySelector('[data-connector-action="remove"]'))
    expect(runtime.connectorRemove).not.toHaveBeenCalled()
    const confirmBox = container.querySelector('[data-connector-remove-box="localmock"]')
    expect(confirmBox.textContent).toContain(resolveMessage('zh', 'settings.removeConfirm'))
    await click(container.querySelector('[data-connector-remove-confirm="localmock"]'))
    await flush()
    expect(runtime.connectorRemove).toHaveBeenCalledWith('localmock')
  })

  it('shows device flow user code with a safe verification link and no code-paste form', async () => {
    const { runtime, state } = runtimeFixture()
    const verificationUri = 'https://github.com/login/device'
    state.rows = [{
      ...githubRow,
      id: 'github-device',
      name: 'GitHub Device',
      state: 'connecting',
      pending: { kind: 'device', userCode: 'ABCD-1234', verificationUri }
    }]
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github-device"]'))

    const row = container.querySelector('[data-connector="github-device"]')
    expect(row.querySelector('[data-connector-code-input]')).toBeNull()
    expect(row.querySelector('[data-connector-code-submit]')).toBeNull()
    expect(row.querySelector('[data-connector-user-code]').textContent).toContain('ABCD-1234')
    expect(row.querySelector('[data-connector-verification-uri]').textContent).toContain(verificationUri)
    expect(row.textContent).toContain(resolveMessage('zh', 'settings.deviceWaiting'))
    const open = row.querySelector('[data-connector-open-verification]')
    expect(open).toBeTruthy()
    expect(open.textContent).toContain(resolveMessage('zh', 'settings.openVerification'))
    await click(open)
    expect(dom.window.open).toHaveBeenCalledWith(verificationUri, '_blank', 'noopener')
    expect(runtime.connectorSignInCode).not.toHaveBeenCalled()
    await waitFor(() => container.textContent.includes(resolveMessage('zh', 'settings.loginOpened')))
    expect(findButton(container.querySelector('[data-connector="github-device"]'), resolveMessage('zh', 'settings.reopenLogin'))).toBeTruthy()

    // Without a verification address the row only explains that it is waiting.
    await act(async () => {
      root.render(null)
    })
    dom.window.open.mockClear()
    state.rows = [{
      ...githubRow,
      id: 'github-device',
      name: 'GitHub Device',
      state: 'connecting',
      pending: { kind: 'device', userCode: 'WXYZ-9876' }
    }]
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github-device"]'))
    const minimal = container.querySelector('[data-connector="github-device"]')
    expect(minimal.querySelector('[data-connector-code-input]')).toBeNull()
    expect(minimal.querySelector('[data-connector-open-verification]')).toBeNull()
    expect(minimal.textContent).toContain('WXYZ-9876')
    expect(minimal.textContent).toContain(resolveMessage('zh', 'settings.deviceWaiting'))

    // A non-http verification address is never opened.
    await act(async () => {
      root.render(null)
    })
    state.rows = [{
      ...githubRow,
      id: 'github-device',
      name: 'GitHub Device',
      state: 'connecting',
      pending: { kind: 'device', userCode: 'BAD-0000', verificationUri: 'javascript:alert(1)' }
    }]
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github-device"]'))
    await click(container.querySelector('[data-connector="github-device"] [data-connector-open-verification]'))
    expect(dom.window.open).not.toHaveBeenCalled()
    expect(container.querySelector('[data-connector-section-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.invalidUrl'))
  })

  it('shows host validation messages, ignores re-entrant clicks and releases busy after failures', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = [githubRow]
    const gate = deferred()
    runtime.connectorConnect = vi.fn(() => gate.promise)
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github"]'))

    const connect = container.querySelector('[data-connector="github"] [data-connector-action="connect"]')
    await act(async () => {
      connect.click()
      connect.click()
      await Promise.resolve()
    })
    expect(runtime.connectorConnect).toHaveBeenCalledTimes(1)
    expect(runtime.connectorConnect).toHaveBeenCalledWith('github', {})
    expect(container.querySelector('[data-connector="github"] [data-connector-action="connect"]').disabled).toBe(true)

    const serverMessage = 'Connectors are not connected in PengBao Bot yet'
    await act(async () => {
      gate.reject(new BotRpcError('bot/refused', serverMessage, 403))
      await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    await waitFor(() => container.querySelector('[data-connector-section-error]'))
    expect(container.querySelector('[data-connector-section-error]').textContent).toContain(serverMessage)
    const recovered = container.querySelector('[data-connector="github"] [data-connector-action="connect"]')
    expect(recovered.disabled).toBe(false)

    state.rows = [{ ...githubRow, state: 'ready', tools: 1 }]
    runtime.connectorConnect = vi.fn(async () => viewOf(state.rows))
    await click(recovered)
    await waitFor(() => container.querySelector('[data-connector="github"]')?.getAttribute('data-connector-state') === 'ready')
    expect(runtime.connectorConnect).toHaveBeenCalledTimes(1)
  })

  it('keeps custom MCP busy guarded and surfaces server rejection reasons', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = []
    const gate = deferred()
    runtime.connectorAdd = vi.fn(() => gate.promise)
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-custom-mcp]'))

    const form = container.querySelector('[data-custom-mcp]')
    await changeValue(form.querySelector('[data-custom-field="name"]'), 'mymcp')
    await changeValue(form.querySelector('[data-custom-field="url"]'), 'https://example.com/mcp')
    const submit = form.querySelector('[data-custom-submit]')
    await act(async () => {
      submit.click()
      submit.click()
      await Promise.resolve()
    })
    expect(runtime.connectorAdd).toHaveBeenCalledTimes(1)
    expect(runtime.connectorAdd).toHaveBeenCalledWith({ name: 'mymcp', url: 'https://example.com/mcp' })

    const serverMessage = 'Enter an address or a command'
    await act(async () => {
      gate.reject(new BotRpcError('bot/invalid', serverMessage, 400))
      await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    await waitFor(() => container.querySelector('[data-connector-section-error]'))
    expect(container.querySelector('[data-connector-section-error]').textContent).toContain(serverMessage)
    expect(container.querySelector('[data-custom-submit]').disabled).toBe(false)
  })

  it('blocks the reserved pengbao_data connector name in custom forms and reserved rows', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = []
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-custom-mcp]'))

    const form = container.querySelector('[data-custom-mcp]')
    await changeValue(form.querySelector('[data-custom-field="name"]'), 'pengbao_data')
    await changeValue(form.querySelector('[data-custom-field="url"]'), 'https://example.com/mcp')
    await click(form.querySelector('[data-custom-submit]'))
    expect(runtime.connectorAdd).not.toHaveBeenCalled()
    expect(container.querySelector('[data-connector-section-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.reservedName'))

    await changeValue(form.querySelector('[data-custom-field="name"]'), 'pengbao-data')
    await click(form.querySelector('[data-custom-submit]'))
    expect(runtime.connectorAdd).not.toHaveBeenCalled()
    expect(container.querySelector('[data-connector-section-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.reservedName'))

    await act(async () => {
      root.render(null)
    })
    state.rows = [{
      id: 'pengbao_data',
      name: 'PENGBao Data',
      auth: { kind: 'custom' },
      state: 'off',
      tools: 0,
      offFor: [],
      custom: true
    }]
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="pengbao_data"]'))
    const row = container.querySelector('[data-connector="pengbao_data"]')
    expect(row.querySelector('[data-connector-reserved]').textContent)
      .toContain(resolveMessage('zh', 'settings.reservedName'))
    expect(row.querySelector('[data-connector-action="connect"]')).toBeNull()
    expect(row.querySelector('[data-connector-action="disconnect"]')).toBeTruthy()
    expect(row.querySelector('[data-connector-action="remove"]')).toBeTruthy()
  })

  it('handles code sign-in and local command custom MCP submission', async () => {
    const { runtime, state } = runtimeFixture()
    state.rows = [{
      ...githubRow,
      state: 'connecting',
      pending: { kind: 'code' }
    }]
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-connector="github"]'))
    const codeInput = container.querySelector('[data-connector-code-input]')
    expect(codeInput).toBeTruthy()
    await changeValue(codeInput, 'http://127.0.0.1:38517/callback?code=abc&state=xyz')
    await click(container.querySelector('[data-connector-code-submit]'))
    await flush()
    expect(runtime.connectorSignInCode).toHaveBeenCalledWith('github', 'http://127.0.0.1:38517/callback?code=abc&state=xyz')
    expect(container.querySelector('[data-connector-code-input]').value).toBe('')

    const form = container.querySelector('[data-custom-mcp]')
    await changeValue(form.querySelector('[data-custom-field="name"]'), 'local-tool')
    await selectValue(form.querySelector('[data-custom-field="mode"]'), 'local')
    await changeValue(form.querySelector('[data-custom-field="command"]'), 'npx')
    await changeValue(form.querySelector('[data-custom-field="args"]'), '-y  my-mcp  --port 3000')
    await changeValue(form.querySelector('[data-custom-env-key]'), 'TOKEN')
    await changeValue(form.querySelector('[data-custom-env-value]'), 'env-secret')
    await click(form.querySelector('[data-custom-submit]'))
    await flush()
    expect(runtime.connectorAdd).toHaveBeenLastCalledWith({
      name: 'local-tool',
      command: 'npx',
      args: ['-y', 'my-mcp', '--port', '3000'],
      env: { TOKEN: 'env-secret' }
    })
    expect(document.body.innerHTML).not.toContain('env-secret')
    expect(form.querySelector('[data-custom-field="name"]').value).toBe('')
    expect(form.querySelector('[data-custom-field="command"]').value).toBe('')
    expect(form.querySelector('[data-custom-env-value]').value).toBe('')
  })
})