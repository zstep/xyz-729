import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import * as ReactDOM from 'react-dom'
import { JSDOM } from 'jsdom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const source = await readFile(new URL('../packages/pengbao-desktop-workbenches/client.js', import.meta.url), 'utf8')
let mountedRoot
let previousWindow
let previousDocument
let previousAct

function loadClient(document = { querySelector: () => null }) {
  let exports
  const storage = { getItem: () => null, setItem() {}, removeItem() {} }
  vm.runInNewContext(source, {
    window: {
      localStorage: storage,
      sessionStorage: storage,
      __ModuleLoader__: {
        load({ factory }) {
          exports = factory((name) => {
            if (name === 'react') return React
            if (name === 'react-dom') return ReactDOM
            if (name === '@deepseek-ai/cordis') return { Service: { tracker: Symbol('service-tracker') } }
            if (name === '@deepseek-ai/dsh-client-ui-primitives/client') {
              return {
                Switch: () => null,
                Toast: () => null,
                Modal: ({ children }) => React.createElement('div', null, children),
                Button: ({ children, ...props }) => React.createElement('button', props, children)
              }
            }
            return {}
          })
        }
      }
    },
    document,
    console,
    setTimeout,
    clearTimeout,
    AbortController
  })
  return exports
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

function service({ audience, published = [], users = [] } = {}) {
  return {
    pluginFor: vi.fn(() => 'project-helper'),
    readPublishAudience: vi.fn(async () => audience ?? {
      groups: [{ id: 'g1', name: '产品部' }],
      teams: [{ id: 't1', name: '前端组' }],
      user: { id: 'u-alice', name: 'Alice', email: 'alice@example.com' },
      capabilities: { accessGrants: true }
    }),
    readPublishedWorkbenches: vi.fn(async () => published),
    readPublishUsers: vi.fn(async query => {
      const needle = String(query || '').toLowerCase()
      return {
        users: users.filter(user => !needle || user.name.toLowerCase().includes(needle) || user.email.toLowerCase().includes(needle))
      }
    }),
    publishWorkbench: vi.fn(async () => ({ workbench: { id: 'pengbao/project-helper-12345678' } }))
  }
}

const entry = {
  id: 'local:project-helper',
  title: '康比特达人看板',
  description: '整理达人合作数据。',
  descriptionEn: 'Organize creator data.',
  categoryId: 'office'
}
const categories = [{ id: 'office', name: '办公协作' }]

async function mountShare(shareService) {
  const dom = new JSDOM('<!doctype html><body><div id="root"></div></body>')
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const client = loadClient(dom.window.document)
  const onClose = vi.fn()
  const onShared = vi.fn()
  mountedRoot = createRoot(dom.window.document.getElementById('root'))
  await act(async () => {
    mountedRoot.render(React.createElement(client.ShareWorkbenchModal, {
      service: shareService, entry, categories, onClose, onShared
    }))
  })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
  return { dom, client, onClose, onShared }
}

function button(root, text) {
  return [...root.querySelectorAll('button')].find(item => (item.textContent || '').trim().includes(text))
}

function candidate(dialog, text) {
  return [...dialog.querySelectorAll('label')].find(item => (item.textContent || '').includes(text))?.querySelector('input[type=checkbox]')
}

describe('workbench share access grant helpers', () => {
  it('normalizes grants and derives public/private selections like team plugin publishing', () => {
    const client = loadClient()
    const publicGrant = { principal_type: 'user', principal_id: '*', permission: 'read' }
    expect(client.buildPublishGrants('public')).toEqual([publicGrant])
    expect(client.buildPublishGrants('private')).toEqual([])
    expect(client.buildPublishGrants('selected', {})).toEqual([])
    expect(client.buildPublishGrants('selected', {
      users: [{ id: 'u1' }, 'u2', 'u1'],
      groups: ['g1', 'g1'],
      teams: ['t1']
    })).toEqual([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'user', principal_id: 'u2', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'read' },
      { principal_type: 'team', principal_id: 't1', permission: 'read' }
    ])
    expect(client.selectionFromGrants([publicGrant])).toEqual({ mode: 'public', users: [], groups: [], teams: [] })
    expect(client.selectionFromGrants([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'read' },
      { principal_type: 'team', principal_id: 't1', permission: 'read' }
    ])).toEqual({ mode: 'private', users: ['u1'], groups: ['g1'], teams: ['t1'] })
    expect(client.selectionFromGrants([])).toEqual({ mode: 'private', users: [], groups: [], teams: [] })
    expect(client.normalizeAccessGrantsForSave([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'write' },
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])).toEqual([publicGrant])
  })
})

describe('workbench share modal access grants', () => {
  it('offers public/private and adds teams, groups and colleagues to a private access list', async () => {
    const shareService = service({
      users: [
        { id: 'u-bob', name: 'Bob', email: 'bob@example.com' },
        { id: 'u-alice', name: 'Alice', email: 'alice@example.com' }
      ]
    })
    const { dom, onShared } = await mountShare(shareService)
    const dialog = dom.window.document.querySelector('[role=dialog]')
    const visibility = dialog.querySelector('select[aria-label="可见范围"]')
    expect([...visibility.options].map(option => option.value)).toEqual(['private', 'public'])
    expect([...visibility.options].map(option => option.textContent)).toEqual(['私有', '公开'])
    expect(visibility.value).toBe('private')

    await act(async () => { button(dialog, '添加访问').click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)) })
    const addDialog = dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]')
    expect(addDialog).toBeTruthy()
    expect(addDialog.textContent).toContain('前端组')
    expect(addDialog.textContent).toContain('产品部')
    expect(addDialog.textContent).toContain('Bob')
    expect(addDialog.textContent).not.toContain('Alice')

    await act(async () => { candidate(addDialog, '前端组').click() })
    await act(async () => { candidate(addDialog, '产品部').click() })
    await act(async () => { candidate(addDialog, 'Bob').click() })
    await act(async () => { button(addDialog, '添加').click() })
    expect(dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]')).toBeNull()
    expect(dialog.textContent).toContain('前端组')
    expect(dialog.textContent).toContain('产品部')
    expect(dialog.textContent).toContain('Bob')
    expect(dialog.textContent).toContain('指定的团队、用户组和同事可以查看和安装。')

    await act(async () => { button(dialog, '确认分享').click() })
    expect(shareService.publishWorkbench).toHaveBeenCalledOnce()
    const payload = shareService.publishWorkbench.mock.calls[0][0]
    expect(payload).toMatchObject({
      pluginName: 'project-helper',
      title: '康比特达人看板',
      descriptionZh: '整理达人合作数据。',
      accessGrants: [
        { principal_type: 'user', principal_id: 'u-bob', permission: 'read' },
        { principal_type: 'group', principal_id: 'g1', permission: 'read' },
        { principal_type: 'team', principal_id: 't1', permission: 'read' }
      ]
    })
    expect(payload).not.toHaveProperty('visibility')
    expect(onShared).toHaveBeenCalledOnce()
  })

  it('submits a public grant and prefills existing grants when sharing an update', async () => {
    const shareService = service({
      published: [{
        distribution: { name: 'project-helper' },
        accessGrants: [{ principal_type: 'user', principal_id: '*', permission: 'read' }]
      }]
    })
    const { dom } = await mountShare(shareService)
    const dialog = dom.window.document.querySelector('[role=dialog]')
    const visibility = dialog.querySelector('select[aria-label="可见范围"]')
    expect(visibility.value).toBe('public')
    expect(dialog.textContent).toContain('所有同事都可以查看和安装。')
    await act(async () => { button(dialog, '确认分享').click() })
    expect(shareService.publishWorkbench.mock.calls[0][0].accessGrants).toEqual([
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])
  })

  it('keeps the legacy visibility path when the server lacks access grant support', async () => {
    const shareService = service({
      audience: { groups: [{ id: 'g1', name: '产品部' }], teams: [], user: { id: 'u-alice', name: 'Alice' }, capabilities: {} }
    })
    const { dom } = await mountShare(shareService)
    const dialog = dom.window.document.querySelector('[role=dialog]')
    const visibility = dialog.querySelector('select[aria-label="可见范围"]')
    expect([...visibility.options].map(option => option.value)).toEqual(['everyone', 'groups', 'private'])
  })

  it('uses host theme tokens for the share modal and access list styling', () => {
    expect(source).not.toContain('#6b8df5')
    expect(source).not.toContain('#b7791f')
    expect(source).toContain('--dsw-alias-bg-layer-1')
    expect(source).toContain('--dsw-alias-label-primary')
    expect(source).toMatch(/\.dshWbModal\{[^}]*background:var\(--dsw-alias-bg-layer-1\)[^}]*color:var\(--dsw-alias-label-primary\)/)
    expect(source).toContain('.dshWbShareForm select option{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}')
    expect(source).toMatch(/\.dshWbShareAvatarTeam\{[^}]*var\(--dsw-alias-state-business-primary\)/)
    expect(source).toContain('body[data-ds-dark-theme] .dshWbShareAvatarGroup')
  })

  it('updates share and add-access dialogs immediately when the host locale changes', async () => {
    let snapshot = { active: 'zh', revision: 0 }
    const listeners = new Set()
    const locale = {
      getSnapshot: () => snapshot,
      subscribe: listener => { listeners.add(listener); return () => listeners.delete(listener) },
      setLocale(active) {
        snapshot = { active, revision: snapshot.revision + 1 }
        for (const listener of [...listeners]) listener()
      }
    }
    const shareService = service({ users: [{ id: 'u-bob', name: 'Bob', email: 'bob@example.com' }] })
    shareService.ctx = { locale }
    const { dom } = await mountShare(shareService)
    const dialog = dom.window.document.querySelector('[role=dialog]')
    expect(dialog.textContent).toContain('分享到团队市场')
    await act(async () => { button(dialog, '添加访问').click() })
    const addDialog = dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]')
    expect(addDialog.textContent).toContain('添加访问')
    await act(async () => { locale.setLocale('en') })
    expect(dom.window.document.querySelector('[role=dialog]').textContent).toContain('Share to Team Market')
    expect(dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]').textContent).toContain('Add access')
    expect(button(dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]'), 'Cancel')).toBeTruthy()
    await act(async () => { locale.setLocale('zh') })
    expect(dom.window.document.querySelector('[aria-labelledby="dsh-wb-add-access-title"]').textContent).toContain('添加访问')
    expect(dom.window.document.querySelector('[role=dialog]').textContent).toContain('分享到团队市场')
  })
})
