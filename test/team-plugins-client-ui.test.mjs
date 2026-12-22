import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const source = await readFile(new URL('../packages/pengbao-desktop-team-plugins/client.js', import.meta.url), 'utf8')
let mountedRoot
let previousWindow
let previousDocument
let previousAct

function fakeLocale(initial = 'zh') {
  let snapshot = { active: initial, revision: 0 }
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    bind: () => key => key,
    register: () => () => {},
    setLocale(active) {
      snapshot = { active, revision: snapshot.revision + 1 }
      for (const listener of [...listeners]) listener()
    }
  }
}

function json(body) {
  return { ok: true, status: 200, json: async () => body }
}

async function mount({ locale = fakeLocale('zh') } = {}) {
  const dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const requests = []
  const fetch = vi.fn(async (input, init = {}) => {
    const url = String(input)
    requests.push({ url, method: init.method || 'GET' })
    if (url.includes('/catalog')) return json({
      catalog: {
        plugins: [{
          id: 'p1', packageName: 'demo-plugin', name: '示例插件', nameEn: 'Demo Plugin',
          owner: 'alice', version: '1.0.0', category: 'general',
          description: { zh: '中文介绍', en: 'English description' }
        }],
        categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }]
      }
    })
    if (url.includes('/installed')) return json({ plugins: [{ name: 'demo-plugin', title: '示例插件', version: '1.0.0' }] })
    if (url.includes('/published')) return json({ plugins: [] })
    if (url.includes('/market-installs')) return json({ installs: {} })
    if (url.includes('/audience')) return json({
      groups: [{ id: 'g1', name: '产品部' }],
      teams: [{ id: 't1', name: '前端组' }],
      user: { id: 'u1', name: 'Alice' },
      capabilities: { accessGrants: true }
    })
    if (url.includes('/users')) return json({ users: [] })
    if (url.includes('/upload')) return json({ ok: true })
    return json({})
  })
  let definition
  vm.runInNewContext(source, {
    window: {
      __ModuleLoader__: { load(value) { definition = value } },
      addEventListener() {},
      removeEventListener() {},
      location: dom.window.location,
      confirm: vi.fn(() => true)
    },
    console,
    document: dom.window.document,
    navigator: dom.window.navigator,
    fetch,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    AbortController
  })
  if (!definition) throw new Error('team plugins client did not register')
  const client = definition.factory(name => name === 'react' ? React : {})
  const registrations = []
  await act(async () => {
    client.apply({
      effect: fn => fn(),
      locale,
      slots: {
        inject(_name, callback) { return callback() },
        register(config, component) {
          registrations.push({ config, component })
          return () => {}
        }
      }
    })
  })
  const root = createRoot(dom.window.document.getElementById('root'))
  const registration = registrations.find(({ config }) => config.id === 'team-plugins')
  await act(async () => { root.render(React.createElement(registration.component)) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 30)) })
  mountedRoot = root
  return { dom, client, locale, requests, registration }
}

function button(root, text) {
  return [...root.querySelectorAll('button')].find(item => (item.textContent || '').trim().includes(text))
}

afterEach(async () => {
  if (mountedRoot) {
    await act(async () => mountedRoot.unmount())
    mountedRoot = null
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

describe('team plugins client UI locale and modal behavior', () => {
  it('switches page, publish modal and add-access dialog text immediately with the host locale', async () => {
    const { dom, locale } = await mount()
    const document = dom.window.document
    expect(document.body.textContent).toContain('团队插件')
    expect(document.body.textContent).toContain('中文介绍')
    expect(document.body.textContent).not.toContain('English description')

    await act(async () => { button(document, '发布插件').click() })
    const publishDialog = document.querySelector('[aria-labelledby="dsh-tp-share-title"]')
    expect(publishDialog).toBeTruthy()
    expect(publishDialog.textContent).toContain('发布插件到团队插件市场')
    expect(publishDialog.closest('.dshTpModalBackdrop').hasAttribute('data-window-drag-exclude')).toBe(true)
    expect(publishDialog.hasAttribute('data-window-drag-exclude')).toBe(true)

    await act(async () => { button(publishDialog, '添加访问').click() })
    const accessDialog = document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]')
    expect(accessDialog).toBeTruthy()
    expect(accessDialog.closest('.dshTpModalBackdrop').hasAttribute('data-window-drag-exclude')).toBe(true)
    expect(accessDialog.textContent).toContain('添加访问')

    await act(async () => { locale.setLocale('en') })
    expect(document.body.textContent).toContain('Team Plugins')
    expect(document.body.textContent).toContain('English description')
    expect(document.body.textContent).not.toContain('中文介绍')
    expect(document.querySelector('[aria-labelledby="dsh-tp-share-title"]').textContent).toContain('Publish plugin to the team plugin market')
    expect(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]').textContent).toContain('Add access')
    expect(button(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]'), 'Cancel')).toBeTruthy()

    await act(async () => { locale.setLocale('zh') })
    expect(document.body.textContent).toContain('团队插件')
    expect(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]').textContent).toContain('添加访问')
    await act(async () => { button(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]'), '取消').click() })
    expect(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]')).toBeNull()
    expect(document.querySelector('[aria-labelledby="dsh-tp-share-title"]')).toBeTruthy()
  })

  it('closes the publish modal from its top-right close button without submitting', async () => {
    const { dom, requests } = await mount()
    const document = dom.window.document
    await act(async () => { button(document, '发布插件').click() })
    const dialog = document.querySelector('[aria-labelledby="dsh-tp-share-title"]')
    expect(dialog).toBeTruthy()
    const close = dialog.querySelector('.dshTpModalHead button[aria-label="关闭"]')
    expect(close).toBeTruthy()
    await act(async () => { close.click() })
    expect(document.querySelector('[aria-labelledby="dsh-tp-share-title"]')).toBeNull()
    expect(requests.some(request => request.url.includes('/upload'))).toBe(false)

    await act(async () => { button(document, '发布插件').click() })
    const reopened = document.querySelector('[aria-labelledby="dsh-tp-share-title"]')
    const addAccess = button(reopened, '添加访问')
    await act(async () => { addAccess.click() })
    const access = document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]')
    await act(async () => { access.querySelector('.dshTpModalHead button[aria-label="关闭"]').click() })
    expect(document.querySelector('[aria-labelledby="dsh-tp-add-access-title"]')).toBeNull()
    expect(document.querySelector('[aria-labelledby="dsh-tp-share-title"]')).toBeTruthy()
  })
})
