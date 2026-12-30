import { JSDOM } from 'jsdom'
import React, { act } from 'react'
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KnowledgePanel } from '../packages/pengbao-desktop-knowledge/src/knowledge-panel.jsx'
import { createKnowledgeNavigation } from '../packages/pengbao-desktop-knowledge/src/view-store.js'
import { knowledgeMessage } from '../packages/pengbao-desktop-knowledge/src/locales.js'
import {
  classifyItemKind,
  filterLibraryItems,
  isModelAsset,
  isTaskArtifactItem
} from '../packages/pengbao-desktop-knowledge/src/filters.js'
import { buildLibraryModel, buildLibraryRows } from '../packages/pengbao-desktop-knowledge/src/artifacts-model.js'
import {
  ArtifactPreviewModal,
  ConnectorsView,
  ItemPreviewSection,
  TaskArtifactGroups
} from '../packages/pengbao-desktop-knowledge/src/artifacts-view.jsx'

const t = (key, params) => knowledgeMessage('zh-CN', key, params)

function personalSpace(overrides = {}) {
  return { id: 'sp-1', name: '我的空间', description: '个人资料', kind: 'personal', access: 'owner', can_manage: true, visibility: 'private', item_count: 2, indexed_count: 2, ...overrides }
}

function artifactsResponse(overrides = {}) {
  return {
    tasks: [],
    artifacts: [],
    summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
    sync_available: true,
    ...overrides
  }
}

const localHtmlArtifact = {
  artifact_id: 'ta_local',
  task_id: 'sess-task-1',
  session_id: 'sess-task-1',
  task_title: '将三星企业微信个人信息保护政策word转为html',
  filename: '政策转HTML.html',
  title: '政策转HTML.html',
  resource_type: 'webpage',
  artifact_kind: 'html',
  mime_type: 'text/html',
  size: 128,
  created_at: '2026-12-30T09:00:00Z',
  updated_at: '2026-12-30T09:10:00Z',
  source: 'artifact',
  storage: 'local',
  sync_state: 'pending',
  sync_error: '平台任务产物接口尚未上线，已加入本地待同步队列，稍后自动重试。',
  visibility: 'private',
  shares: [],
  local_available: true
}

const syncedPdfArtifact = {
  ...localHtmlArtifact,
  artifact_id: 'ta_pdf',
  filename: '季度报告.pdf',
  title: '季度报告.pdf',
  resource_type: 'document',
  artifact_kind: 'pdf',
  mime_type: 'application/pdf',
  storage: 'cloud',
  sync_state: 'synced',
  sync_error: undefined,
  updated_at: '2026-12-30T09:20:00Z'
}

const remoteTaskItem = {
  id: 'it-remote',
  space_id: 'sp-1',
  space_name: '我的空间',
  resource_type: 'webpage',
  title: '远程生成报告.html',
  status: 'indexed',
  can_manage: true,
  metadata: { source: 'task_artifact', artifact_id: 'ta_remote', task_id: 'sess-task-2', task_title: '远程任务：生成年度网页', filename: '远程生成报告.html' },
  updated_at: '2026-12-30T08:00:00Z'
}

const regularItem = {
  id: 'it-doc',
  space_id: 'sp-1',
  space_name: '我的空间',
  space_kind: 'personal',
  resource_type: 'document',
  title: '退款手册',
  description: '退款口径说明',
  status: 'indexed',
  can_manage: true,
  updated_at: '2026-12-20T10:00:00Z'
}

function fakeApi(overrides = {}) {
  return {
    listSpaces: vi.fn(async () => [personalSpace()]),
    listProjects: vi.fn(async () => []),
    listItems: vi.fn(async () => ({
      items: [
        regularItem,
        remoteTaskItem,
        { id: 'it-sem', space_id: 'sp-1', resource_type: 'semantic_model', title: '语义模型', status: 'indexed', updated_at: '2026-12-20T10:00:00Z' },
        { id: 'it-voice', space_id: 'sp-1', resource_type: 'voice_model', title: '语音模型', status: 'indexed', updated_at: '2026-12-20T10:00:00Z' }
      ],
      total: 4,
      summary: { total: 4, indexed: 4, indexing: 0, failed: 0, deleted: 0 },
      has_more: false
    })),
    getItem: vi.fn(async id => regularItem),
    getRaw: vi.fn(async id => ({ item_id: id, contentType: 'text/markdown', kind: 'text', text: '# 原始内容', size: 8 })),
    deleteItem: vi.fn(async () => undefined),
    reindexItem: vi.fn(async id => regularItem),
    listShares: vi.fn(async () => []),
    createShare: vi.fn(async () => ({ id: 'sh-1', share_type: 'link' })),
    revokeShare: vi.fn(async () => undefined),
    search: vi.fn(async payload => ({ query: payload.query, total: 0, hits: [] })),
    ask: vi.fn(async payload => ({ question: payload.query, answer: '答案' })),
    save: vi.fn(async payload => ({ id: 'it-saved', title: payload.title })),
    createItem: vi.fn(async (spaceId, payload) => ({ id: 'it-new', space_id: spaceId, ...payload })),
    uploadFile: vi.fn(async (spaceId, payload) => ({ id: 'it-upload', space_id: spaceId, title: payload.title })),
    listTaskArtifacts: vi.fn(async () => artifactsResponse({
      artifacts: [localHtmlArtifact, syncedPdfArtifact],
      summary: { total: 2, synced: 1, pending: 1, failed: 0, unsupported: 0, missing: 0 }
    })),
    readTaskArtifact: vi.fn(async id => ({
      artifact_id: id,
      filename: '政策转HTML.html',
      contentType: 'text/html',
      kind: 'html',
      text: '<!doctype html><html><body><h1>政策内容</h1></body></html>',
      size: 58
    })),
    openTaskArtifact: vi.fn(async () => ({ opened: true })),
    syncTaskArtifacts: vi.fn(async () => artifactsResponse({ artifacts: [{ ...localHtmlArtifact, sync_state: 'synced', storage: 'cloud' }] })),
    updateTaskArtifactSharing: vi.fn(async (id, payload) => artifactsResponse({ artifacts: [{ ...localHtmlArtifact, visibility: payload.visibility, shares: payload.shares, sync_state: 'synced', storage: 'cloud' }] })),
    ...overrides
  }
}

describe('library filters and artifact merge model', () => {
  it('filters semantic, voice and audio model assets', () => {
    expect(isModelAsset({ resource_type: 'semantic_model' })).toBe(true)
    expect(isModelAsset({ resource_type: 'audio_model' })).toBe(true)
    expect(isModelAsset({ resource_type: 'voice-model' })).toBe(true)
    expect(isModelAsset({ resource_type: 'document', metadata: { kind: 'semantic_model' } })).toBe(true)
    expect(isModelAsset({ resource_type: 'document', title: '退款手册' })).toBe(false)
    expect(isModelAsset({ title: '语音模型' })).toBe(true)
    expect(filterLibraryItems([
      { id: 'a', resource_type: 'document' },
      { id: 'b', resource_type: 'semantic_model' },
      { id: 'c', resource_type: 'voice_model' },
      { id: 'd', resource_type: 'audio_model' }
    ]).map(item => item.id)).toEqual(['a'])
    expect(isTaskArtifactItem(remoteTaskItem)).toBe(true)
    expect(classifyItemKind({ resource_type: 'document', metadata: { filename: 'a.pdf' } })).toBe('pdf')
    expect(classifyItemKind({ resource_type: 'webpage' })).toBe('webpage')
    expect(classifyItemKind({ resource_type: 'image' })).toBe('image')
    expect(buildLibraryRows([{ id: 'x', resource_type: 'semantic_model' }])).toEqual([])
  })

  it('merges local and cloud task artifacts, groups by task, and hides model items', () => {
    const model = buildLibraryModel({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [
        { ...remoteTaskItem, id: 'it-pdf', title: '季度报告.pdf', metadata: { source: 'task_artifact', artifact_id: 'ta_pdf', task_id: 'sess-task-1', task_title: localHtmlArtifact.task_title, filename: '季度报告.pdf' } },
        remoteTaskItem,
        regularItem,
        { id: 'it-sem', resource_type: 'semantic_model', title: '语义模型' }
      ]
    })
    expect(model.taskGroups).toHaveLength(2)
    const first = model.taskGroups.find(group => group.task_id === 'sess-task-1')
    expect(first?.rows).toHaveLength(2)
    expect(first?.rows.find(row => row.filename === '季度报告.pdf')?.remoteItem?.id).toBe('it-pdf')
    expect(first?.rows.find(row => row.filename === '政策转HTML.html')?.storage).toBe('local')
    expect(model.otherRows.map(row => row.item.id)).toEqual(['it-doc'])
    expect(JSON.stringify(model)).not.toContain('语义模型')

    const filtered = buildLibraryModel({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem],
      filterKey: 'pdf'
    })
    expect(filtered.taskGroups).toHaveLength(1)
    expect(filtered.taskGroups[0]?.rows.map(row => row.filename)).toEqual(['季度报告.pdf'])
    expect(filtered.otherRows).toEqual([])

    const searched = buildLibraryModel({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem],
      query: '季度'
    })
    expect(searched.taskGroups).toHaveLength(1)
    expect(searched.taskGroups[0]?.rows).toHaveLength(1)
  })
})

describe('artifact preview and connector static rendering', () => {
  it('renders html, image, pdf and platform viewer previews', () => {
    const html = renderToStaticMarkup(React.createElement(ItemPreviewSection, {
      item: { title: '网页.html', resource_type: 'webpage' },
      raw: { contentType: 'text/html', kind: 'text', text: '<!doctype html><html><body>hi</body></html>', size: 40 },
      rawLoading: false,
      rawError: '',
      t
    }))
    expect(html).toContain('pb-knowledge-preview-frame')
    expect(html).toContain('sandbox="allow-scripts allow-popups"')
    const image = renderToStaticMarkup(React.createElement(ItemPreviewSection, {
      item: { title: '图片.png', resource_type: 'image' },
      raw: { contentType: 'image/png', kind: 'binary', base64: 'AAAA', size: 3 },
      rawLoading: false,
      rawError: '',
      t
    }))
    expect(image).toContain('<img')
    expect(image).toContain('data:image/png;base64,AAAA')
    const pdf = renderToStaticMarkup(React.createElement(ItemPreviewSection, {
      item: { title: '报告.pdf', resource_type: 'document', metadata: { filename: '报告.pdf' } },
      raw: { contentType: 'application/pdf', kind: 'binary', base64: 'JVBERi0=', size: 5 },
      rawLoading: false,
      rawError: '',
      t
    }))
    expect(pdf).toContain('data:application/pdf;base64,JVBERi0=')
    const viewer = renderToStaticMarkup(React.createElement(ItemPreviewSection, {
      item: { title: '在线网页', resource_type: 'webpage', viewer_url: 'https://data.ecombus.net/resources/r1' },
      raw: { contentType: 'application/json', kind: 'json', text: '{"kind":"asset"}', size: 16 },
      rawLoading: false,
      rawError: '',
      t
    }))
    expect(viewer).toContain('https://data.ecombus.net/resources/r1')
    expect(viewer).toContain('iframe')
  })

  it('renders connectors with Tencent Docs placeholder and task group columns', () => {
    const connectors = renderToStaticMarkup(React.createElement(ConnectorsView, { t }))
    expect(connectors).toContain('腾讯文档')
    expect(connectors).toContain('即将支持')
    expect(connectors).toContain('data-connector-id="tencent-docs"')
    const groups = renderToStaticMarkup(React.createElement(TaskArtifactGroups, {
      t,
      formatTime: () => '2026-12-30 09:10',
      groups: [{
        task_id: 'sess-task-1',
        task_title: localHtmlArtifact.task_title,
        updated_at: localHtmlArtifact.updated_at,
        rows: [{ key: 'local:ta_local', artifact: localHtmlArtifact, remoteItem: null, kind: 'html', title: localHtmlArtifact.filename, filename: localHtmlArtifact.filename, taskId: 'sess-task-1', taskTitle: localHtmlArtifact.task_title, source: 'artifact', storage: 'local', syncState: 'pending', updatedAt: localHtmlArtifact.updated_at, localAvailable: true, shares: [], visibility: 'private' }]
      }],
      onOpenRow: () => {},
      onOpenDetail: () => {},
      onShare: () => {},
      onRetrySync: () => {}
    }))
    expect(groups).toContain('将三星企业微信个人信息保护政策word转为html')
    expect(groups).toContain('名称')
    expect(groups).toContain('来源')
    expect(groups).toContain('存储位置')
    expect(groups).toContain('更新时间')
    expect(groups).toContain('产物')
    expect(groups).toContain('这台电脑')
    expect(groups).toContain('待同步')
  })
})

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

const { createRoot } = await import('react-dom/client')

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    await Promise.resolve()
  })
}

async function waitFor(predicate, attempts = 50) {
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
  await waitFor(() => container.textContent.includes('退款手册') || container.textContent.includes('最近任务'))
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

describe('unified knowledge library UI', () => {
  it('shows task groups with columns, merges local and cloud artifacts and hides model assets', async () => {
    const { api } = await render()
    await waitFor(() => container.textContent.includes('政策转HTML.html'))
    expect(api.listTaskArtifacts).toHaveBeenCalled()
    expect(container.textContent).toContain('最近任务')
    expect(container.textContent).toContain(localHtmlArtifact.task_title)
    expect(container.textContent).toContain('政策转HTML.html')
    expect(container.textContent).toContain('季度报告.pdf')
    expect(container.textContent).toContain('远程生成报告.html')
    expect(container.textContent).toContain('名称')
    expect(container.textContent).toContain('来源')
    expect(container.textContent).toContain('存储位置')
    expect(container.textContent).toContain('更新时间')
    expect(container.textContent).toContain('产物')
    expect(container.textContent).toContain('这台电脑')
    expect(container.textContent).toContain('云端')
    expect(container.textContent).toContain('待同步')
    expect(container.textContent).toContain('已同步')
    expect(container.textContent).not.toContain('语义模型')
    expect(container.textContent).not.toContain('语音模型')
    expect(container.textContent).toContain('来自任务')
    expect(container.textContent).toContain('连接更多')

    const tasksNav = [...container.querySelectorAll('.pb-knowledge-rail-item')].find(button => button.querySelector('.pb-knowledge-rail-name')?.textContent === '来自任务')
    await click(tasksNav)
    await waitFor(() => container.querySelector('[data-knowledge-tasks]'))
    expect(container.textContent).toContain('来自任务')
    expect(container.textContent).not.toContain('最近资料')
  })

  it('previews local HTML artifacts and saves artifact sharing', async () => {
    const { api } = await render()
    await waitFor(() => container.textContent.includes('政策转HTML.html'))
    const artifactTitle = [...container.querySelectorAll('.pb-knowledge-artifact-title')].find(button => button.textContent.includes('政策转HTML.html'))
    await click(artifactTitle)
    await waitFor(() => api.readTaskArtifact.mock.calls.length > 0)
    await waitFor(() => container.querySelector('.pb-knowledge-modal-preview'))
    expect(api.readTaskArtifact).toHaveBeenCalledWith('ta_local')
    await waitFor(() => container.querySelector('.pb-knowledge-preview-frame'))
    const frame = container.querySelector('.pb-knowledge-preview-frame')
    expect(frame.getAttribute('srcdoc')).toContain('政策内容')
    expect(container.textContent).toContain('用系统应用打开')
    await click(findButton('用系统应用打开'))
    expect(api.openTaskArtifact).toHaveBeenCalledWith('ta_local')
    await click(findButton('关闭', true))
    await waitFor(() => !container.querySelector('.pb-knowledge-modal-preview'))

    const shareButton = [...container.querySelectorAll('.pb-knowledge-artifact-row')]
      .find(row => row.textContent.includes('政策转HTML.html'))
      .querySelectorAll('button')
    const share = [...shareButton].find(button => button.textContent.includes('授权'))
    await click(share)
    await waitFor(() => container.querySelector('#pbk-artifact-visibility'))
    expect(container.querySelector('#pbk-artifact-visibility').value).toBe('private')
    expect(container.textContent).toContain('仅自己可见')
    await changeValue(container.querySelector('#pbk-artifact-visibility'), 'shared')
    const targetInput = container.querySelector('input[aria-label="授权对象 / 备注"]')
    await changeValue(targetInput, 'sales-team')
    const labelInput = container.querySelector('input[aria-label="备注（可选）"]')
    await changeValue(labelInput, '销售团队')
    await click(findButton('添加授权'))
    expect(container.textContent).toContain('sales-team')
    await click(findButton('保存权限'))
    await waitFor(() => api.updateTaskArtifactSharing.mock.calls.length > 0)
    expect(api.updateTaskArtifactSharing).toHaveBeenCalledWith('ta_local', {
      visibility: 'shared',
      shares: [{ share_type: 'user', target_id: 'sales-team', label: '销售团队' }]
    })
    await waitFor(() => container.textContent.includes('权限已保存'))
  })

  it('renders platform HTML preview from raw content and shows retry sync state', async () => {
    const item = { ...regularItem, id: 'it-web', title: '网页报告.html', resource_type: 'webpage' }
    const api = fakeApi({
      listItems: vi.fn(async () => ({ items: [item], total: 1, has_more: false })),
      getItem: vi.fn(async () => item),
      getRaw: vi.fn(async id => ({ item_id: id, contentType: 'text/html', kind: 'text', text: '<html><body>平台网页内容</body></html>', size: 30 })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse({ artifacts: [{ ...localHtmlArtifact, sync_state: 'failed', sync_error: '网络错误' }], summary: { total: 1, synced: 0, pending: 0, failed: 1, unsupported: 0, missing: 0 } }))
    })
    await render(api)
    await waitFor(() => container.textContent.includes('网页报告.html'))
    const title = [...container.querySelectorAll('.pb-knowledge-item-title')].find(button => button.textContent.includes('网页报告.html'))
    await click(title)
    await waitFor(() => api.getRaw.mock.calls.some(call => call[0] === 'it-web'))
    await waitFor(() => container.querySelector('.pb-knowledge-modal .pb-knowledge-preview-frame'))
    expect(container.querySelector('.pb-knowledge-modal .pb-knowledge-preview-frame').getAttribute('srcdoc')).toContain('平台网页内容')
    await click(findButton('关闭', true))
    await waitFor(() => !container.querySelector('.pb-knowledge-modal'))

    const retryButton = [...container.querySelectorAll('.pb-knowledge-artifact-row button')].find(button => button.textContent.includes('重试'))
    await click(retryButton)
    await waitFor(() => api.syncTaskArtifacts.mock.calls.length > 0)
    expect(api.syncTaskArtifacts).toHaveBeenCalledWith('ta_local')
  })

  it('shows connectors placeholder and empty/error states', async () => {
    const api = fakeApi({
      listItems: vi.fn(async () => ({ items: [], total: 0, has_more: false })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await render(api)
    const connectNav = [...container.querySelectorAll('.pb-knowledge-rail-item')].find(button => button.querySelector('.pb-knowledge-rail-name')?.textContent === '连接更多')
    await click(connectNav)
    await waitFor(() => container.querySelector('[data-knowledge-connect]'))
    expect(container.textContent).toContain('腾讯文档')
    expect(container.textContent).toContain('即将支持')
    const disabled = [...container.querySelectorAll('[data-connector-id="tencent-docs"] button')].find(button => button.disabled)
    expect(disabled).toBeTruthy()

    const emptyApi = fakeApi({
      listItems: vi.fn(async () => ({ items: [], total: 0, has_more: false })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await act(async () => { root.unmount() })
    root = createRoot(container)
    await act(async () => {
      root.render(React.createElement(KnowledgePanel, { api: emptyApi, navigation: createKnowledgeNavigation(), t }))
    })
    await waitFor(() => container.textContent.includes('暂无任务产物'))
    expect(container.textContent).toContain('暂无资料')

    const unauthorized = fakeApi({
      listItems: vi.fn(async () => { throw new Error('没有权限访问该知识空间。') })
    })
    await act(async () => { root.unmount() })
    root = createRoot(container)
    await act(async () => {
      root.render(React.createElement(KnowledgePanel, { api: unauthorized, navigation: createKnowledgeNavigation(), t }))
    })
    await waitFor(() => container.textContent.includes('没有权限'))
  })
})
