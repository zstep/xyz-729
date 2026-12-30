import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { KnowledgePanel } from '../packages/pengbao-desktop-knowledge/src/knowledge-panel.jsx'
import { createKnowledgeNavigation } from '../packages/pengbao-desktop-knowledge/src/view-store.js'
import { knowledgeMessage } from '../packages/pengbao-desktop-knowledge/src/locales.js'

const t = (key, params) => knowledgeMessage('zh-CN', key, params)

function personalSpace(overrides = {}) {
  return {
    id: 'sp-1',
    name: '我的空间',
    description: '个人资料',
    kind: 'personal',
    access: 'owner',
    can_manage: true,
    visibility: 'private',
    item_count: 2,
    indexed_count: 2,
    ...overrides
  }
}

function teamSpace(overrides = {}) {
  return {
    id: 'sp-2',
    name: '团队空间',
    description: '共享资料',
    kind: 'team',
    access: 'viewer',
    can_manage: false,
    visibility: 'shared',
    item_count: 1,
    indexed_count: 1,
    ...overrides
  }
}

function item(overrides = {}) {
  return {
    id: 'it-1',
    space_id: 'sp-1',
    space_name: '我的空间',
    space_kind: 'personal',
    resource_type: 'document',
    title: '退款手册',
    description: '退款口径说明',
    status: 'indexed',
    can_manage: true,
    updated_at: '2026-12-20T10:00:00Z',
    ...overrides
  }
}

function fakeApi(overrides = {}) {
  return {
    listSpaces: vi.fn(async () => [personalSpace(), teamSpace()]),
    listProjects: vi.fn(async () => [{ id: 'p-1', name: '退款项目', slug: 'refund' }]),
    listItems: vi.fn(async () => ({
      items: [
        item(),
        item({ id: 'it-2', title: '团队共享文档', space_id: 'sp-2', space_name: '团队空间', space_kind: 'team', can_manage: false })
      ],
      total: 2,
      summary: { total: 2, indexed: 2, indexing: 0, failed: 0, deleted: 0 },
      has_more: false
    })),
    getItem: vi.fn(async id => item({ id, content: '这是正文内容' })),
    getRaw: vi.fn(async id => ({ item_id: id, contentType: 'text/markdown', kind: 'text', text: '# 原始内容', size: 8 })),
    createItem: vi.fn(async (spaceId, payload) => item({ id: 'it-new', space_id: spaceId, ...payload })),
    uploadFile: vi.fn(async (spaceId, payload) => item({ id: 'it-upload', space_id: spaceId, title: payload.title })),
    deleteItem: vi.fn(async () => undefined),
    reindexItem: vi.fn(async id => item({ id, status: 'indexing' })),
    listShares: vi.fn(async () => []),
    createShare: vi.fn(async () => ({ id: 'sh-1', share_type: 'link', share_url: 'https://data.ecombus.net/knowledge/shared/tok', share_token: 'tok' })),
    revokeShare: vi.fn(async () => undefined),
    search: vi.fn(async payload => ({
      query: payload.query,
      total: 1,
      hits: [{ chunk_id: 'c1', item_id: 'it-1', title: '命中标题', snippet: '命中片段', score: 0.9, space_name: '我的空间' }]
    })),
    ask: vi.fn(async payload => ({
      question: payload.query,
      answer: '答案见 [doc:1] 与 [data:1]。',
      answer_source: 'llm',
      model: 'test-model',
      document_citations: [{ index: 1, item_id: 'it-1', title: '退款手册', snippet: '引用片段', space_name: '我的空间' }],
      data_citations: [{ index: 1, tool: 'run_sql', project: '退款项目', summary: { row_count: 1 } }],
      tool_calls: [{ tool: 'run_sql', ok: true, arguments: {} }]
    })),
    save: vi.fn(async payload => item({ id: 'it-saved', title: payload.title })),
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
  dom.window.confirm = vi.fn(() => true)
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

async function render(api = fakeApi()) {
  const navigation = createKnowledgeNavigation()
  await act(async () => {
    root.render(React.createElement(KnowledgePanel, { api, navigation, t }))
  })
  await waitFor(() => container.textContent.includes('退款手册'))
  return { api, navigation }
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function setNativeValue(element, value) {
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : element.tagName === 'SELECT'
      ? dom.window.HTMLSelectElement.prototype
      : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(element, value)
  element.dispatchEvent(new dom.window.Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
}

async function changeValue(element, value) {
  expect(element, 'input target').toBeTruthy()
  await act(async () => {
    setNativeValue(element, value)
    await Promise.resolve()
  })
}

function findButton(text, exact = false) {
  return [...container.querySelectorAll('button')].find(button => {
    const content = (button.textContent || '').trim()
    return exact ? content === text : content.includes(text)
  })
}

describe('knowledge library panel interactions', () => {
  it('loads spaces and items, shows read-only state and opens detail with raw content', async () => {
    const { api } = await render()
    expect(api.listSpaces).toHaveBeenCalledOnce()
    expect(api.listProjects).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('我的空间')
    expect(container.textContent).toContain('团队空间')
    expect(container.textContent).toContain('退款手册')
    expect(container.textContent).toContain('团队共享文档')
    expect(container.textContent).toContain('只读')

    const titleButton = [...container.querySelectorAll('.pb-knowledge-item-title')].find(button => button.textContent.includes('退款手册'))
    await click(titleButton)
    expect(api.getItem).toHaveBeenCalledWith('it-1')
    await waitFor(() => container.textContent.includes('这是正文内容'))
    expect(container.textContent).toContain('内容预览')

    await click(findButton('查看原始内容'))
    expect(api.getRaw).toHaveBeenCalledWith('it-1')
    await waitFor(() => container.textContent.includes('# 原始内容'))

    await click(findButton('关闭', true))
    await waitFor(() => !container.textContent.includes('内容预览'))
  })

  it('creates a document from the modal and refreshes the list', async () => {
    const { api } = await render()
    await click(findButton('新建文档'))
    await waitFor(() => container.querySelector('#pbk-new-doc-title'))
    await changeValue(container.querySelector('#pbk-new-doc-title'), '新文档')
    await changeValue(container.querySelector('#pbk-new-doc-content'), '新正文')
    const form = container.querySelector('#pbk-new-doc-title').closest('form')
    await act(async () => {
      form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(api.createItem).toHaveBeenCalledWith('sp-1', expect.objectContaining({
      title: '新文档',
      content: '新正文',
      resource_type: 'note'
    }))
    await waitFor(() => !container.querySelector('#pbk-new-doc-title'))
  })

  it('runs search and ask with clickable citation markers', async () => {
    const { api } = await render()
    await click([...container.querySelectorAll('[role="tab"]')].find(button => button.textContent === '检索'))
    const searchInput = container.querySelector('input[type="search"]')
    await changeValue(searchInput, '退款')
    const searchButton = [...container.querySelectorAll('button')].filter(button => (button.textContent || '').trim() === '检索').at(-1)
    await click(searchButton)
    await waitFor(() => api.search.mock.calls.length > 0)
    expect(api.search).toHaveBeenLastCalledWith(expect.objectContaining({ query: '退款', mode: 'hybrid' }))
    await waitFor(() => container.textContent.includes('命中标题'))
    expect(container.textContent).toContain('命中片段')

    await click([...container.querySelectorAll('[role="tab"]')].find(button => button.textContent === '问答'))
    const textarea = container.querySelector('.pb-knowledge-textarea')
    await changeValue(textarea, '退款怎么算')
    const askButton = [...container.querySelectorAll('button')].filter(button => (button.textContent || '').trim() === '提问').at(-1)
    await click(askButton)
    await waitFor(() => api.ask.mock.calls.length > 0)
    await waitFor(() => container.textContent.includes('答案见'))
    const docMarker = container.querySelector('.pb-knowledge-marker[data-kind="doc"]')
    expect(docMarker).toBeTruthy()
    await click(docMarker)
    expect(api.getItem).toHaveBeenCalledWith('it-1')
  })

  it('deletes and reindexes manageable items through the row menu', async () => {
    const { api } = await render()
    const itemCard = [...container.querySelectorAll('[data-knowledge-item-id]')].find(card => card.textContent.includes('退款手册'))
    await click(itemCard.querySelector('.pb-row-more'))
    await waitFor(() => itemCard.querySelector('.pb-row-menu'))
    const reindexButton = [...itemCard.querySelectorAll('.pb-row-menu button')].find(button => button.textContent.includes('重建索引'))
    await click(reindexButton)
    expect(api.reindexItem).toHaveBeenCalledWith('it-1')
    await click(itemCard.querySelector('.pb-row-more'))
    await waitFor(() => itemCard.querySelector('.pb-row-menu'))
    const deleteButton = [...itemCard.querySelectorAll('.pb-row-menu button')].find(button => button.textContent.includes('删除'))
    await click(deleteButton)
    expect(dom.window.confirm).toHaveBeenCalled()
    expect(api.deleteItem).toHaveBeenCalledWith('it-1')
  })

  it('opens item detail from navigation events and lists space shares', async () => {
    const api = fakeApi({
      listSpaces: vi.fn(async () => [personalSpace(), teamSpace({ can_manage: true, access: 'owner' })])
    })
    const { navigation } = await render(api)
    await act(async () => { navigation.openItem('it-2') })
    await waitFor(() => api.getItem.mock.calls.some(call => call[0] === 'it-2'))
    await click(container.querySelector('.pb-knowledge-modal-close'))
    await waitFor(() => !container.querySelector('.pb-knowledge-modal'))

    await click([...container.querySelectorAll('[role="tab"]')].find(button => button.textContent.includes('团队资料')))
    await waitFor(() => container.textContent.includes('团队空间'))
    const teamRow = [...container.querySelectorAll('.pb-library-row[data-set-id]')].find(row => row.textContent.includes('团队空间'))
    await click(teamRow.querySelector('.pb-knowledge-item-title'))
    expect(await waitFor(() => container.textContent.includes('成员授权'))).toBe(true)
    await click(findButton('成员授权'))
    expect(api.listShares).toHaveBeenCalledWith('sp-2')
    await waitFor(() => container.querySelector('#pbk-share-type'))
  })
})
