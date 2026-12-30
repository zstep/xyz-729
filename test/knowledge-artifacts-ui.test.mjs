import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true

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
import { buildLibraryModel, buildLibraryRows, buildUnifiedRows } from '../packages/pengbao-desktop-knowledge/src/artifacts-model.js'
import {
  ArtifactPreviewModal,
  ConnectorsView,
  ItemPreviewSection,
  PreviewBody,
  TaskArtifactGroups,
  UploadConfirmModal
} from '../packages/pengbao-desktop-knowledge/src/artifacts-view.jsx'
import { ShareLinksModal } from '../packages/pengbao-desktop-knowledge/src/share-links-view.jsx'
import { SidebarPinnedGroup } from '../packages/pengbao-desktop-knowledge/src/sidebar-pins.jsx'
import { ComposerLibraryPicker, createLibraryPickerController } from '../packages/pengbao-desktop-knowledge/src/composer-picker.jsx'
import { createLibraryPinStore } from '../packages/pengbao-desktop-knowledge/src/pin-store.js'
import { createComposerBridge } from '../packages/pengbao-desktop-knowledge/src/composer-bridge.js'

const { createRoot } = await import('react-dom/client')
const t = (key, params) => knowledgeMessage('zh-CN', key, params)

function personalSpace(overrides = {}) {
  return { id: 'sp-1', name: '我的空间', description: '个人资料', kind: 'personal', access: 'owner', can_manage: true, visibility: 'private', item_count: 3, indexed_count: 3, ...overrides }
}

function teamSpace(overrides = {}) {
  return { id: 'sp-2', name: '运营团队知识集', description: '团队共享资料', kind: 'team', access: 'owner', can_manage: true, visibility: 'shared', item_count: 1, indexed_count: 1, updated_at: '2026-12-21T10:00:00Z', ...overrides }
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
  sync_state: 'local',
  sync_hint: '本机归档，尚未上传到鹏宝数智',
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
  remote_item_id: 'it-cloud-pdf',
  remote_resource_id: 'res-pdf',
  updated_at: '2026-12-30T09:20:00Z'
}

const remoteTaskItem = {
  id: 'it-remote',
  space_id: 'sp-1',
  space_name: '我的空间',
  space_kind: 'personal',
  resource_type: 'webpage',
  title: '远程生成报告.html',
  status: 'indexed',
  can_manage: true,
  source_label: '任务产物',
  metadata: { source: 'task_artifact', artifact_id: 'ta_remote', task_id: 'sess-task-2', task_title: '远程任务：生成年度网页', filename: '远程生成报告.html' },
  updated_at: '2026-12-30T08:00:00Z'
}

const sharedItem = {
  id: 'it-shared',
  space_id: 'sp-shared',
  space_name: '同事分享',
  space_kind: 'personal',
  resource_type: 'pdf',
  title: '同事分享的资料.pdf',
  status: 'indexed',
  can_manage: false,
  access: 'viewer',
  source_label: '上传',
  updated_at: '2026-12-29T08:00:00Z'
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
  const pins = []
  let collapsed = false
  const items = [
    regularItem,
    remoteTaskItem,
    sharedItem,
    { id: 'it-sem', space_id: 'sp-1', resource_type: 'semantic_model', title: '语义模型', status: 'indexed', updated_at: '2026-12-20T10:00:00Z' },
    { id: 'it-voice', space_id: 'sp-1', resource_type: 'voice_model', title: '语音模型', status: 'indexed', updated_at: '2026-12-20T10:00:00Z' }
  ]
  const links = [
    {
      link_id: 'sl_existing',
      url: 'https://data.ecombus.net/s/existing',
      url_available: true,
      token_available: true,
      resource_id: 'res-pdf',
      resource_type: 'document',
      resource_name: '季度报告.pdf',
      visibility: 'public',
      state: 'active',
      role: 'view',
      allow_download: true,
      can_edit: true,
      can_revoke: true,
      access_count: 2,
      created_at: '2026-12-30T09:00:00Z'
    }
  ]
  return {
    listSpaces: vi.fn(async () => [personalSpace(), teamSpace()]),
    listProjects: vi.fn(async () => []),
    listLibrarySets: vi.fn(async () => [teamSpace()]),
    listItems: vi.fn(async () => ({ items, total: items.length, has_more: false })),
    listLibraryItems: vi.fn(async params => {
      let result = items
      if (params.scope === 'shared') result = items.filter(item => item.access === 'viewer' || item.can_manage === false)
      else if (params.scope === 'task') result = items.filter(item => isTaskArtifactItem(item))
      else if (params.scope === 'team') result = items.filter(item => item.space_kind === 'team' || item.space_kind === 'project')
      else if (params.scope === 'mine') result = items.filter(item => item.space_kind !== 'team')
      if (params.space_id) result = items.filter(item => item.space_id === params.space_id)
      return { items: result, total: result.length, has_more: false, legacy: false, scope: params.scope || 'all' }
    }),
    getItem: vi.fn(async id => items.find(item => item.id === id) || regularItem),
    getRaw: vi.fn(async id => ({ item_id: id, contentType: 'text/markdown', kind: 'text', text: '# 原始内容', size: 8 })),
    deleteItem: vi.fn(async () => undefined),
    reindexItem: vi.fn(async id => items.find(item => item.id === id) || regularItem),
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
      summary: { total: 2, synced: 1, pending: 0, failed: 0, unsupported: 0, missing: 0 }
    })),
    readTaskArtifact: vi.fn(async id => ({
      artifact_id: id,
      filename: '政策转HTML.html',
      contentType: 'text/html',
      kind: 'html',
      text: '<!doctype html><html><body><h1>政策内容</h1></body></html>',
      size: 58,
      pages: undefined
    })),
    readTaskArtifactAttachment: vi.fn(async id => ({
      artifact_id: id,
      filename: '政策转HTML.html',
      mime_type: 'text/html',
      size: 12,
      data_base64: Buffer.from('<html></html>').toString('base64')
    })),
    openTaskArtifact: vi.fn(async () => ({ opened: true })),
    revealTaskArtifact: vi.fn(async () => ({ revealed: true })),
    uploadTaskArtifact: vi.fn(async id => artifactsResponse({
      artifacts: [{ ...localHtmlArtifact, sync_state: 'synced', storage: 'cloud', remote_item_id: 'it-uploaded', remote_resource_id: 'res-uploaded', uploaded_at: '2026-12-30T10:00:00Z' }],
      summary: { total: 1, synced: 1, pending: 0, failed: 0, unsupported: 0, missing: 0 }
    })),
    recordLibraryView: vi.fn(async () => undefined),
    updateTaskArtifactSharing: vi.fn(async () => artifactsResponse()),
    listPins: vi.fn(async () => ({ pins: [...pins], collapsed })),
    setPin: vi.fn(async pin => {
      const entry = { ...pin, pinned_at: '2026-12-30T10:00:00Z', order: 0 }
      const existing = pins.findIndex(item => item.key === pin.key)
      if (existing >= 0) pins[existing] = entry
      else pins.unshift(entry)
      return { pins: [...pins], collapsed }
    }),
    removePin: vi.fn(async key => {
      const index = pins.findIndex(item => item.key === key)
      if (index >= 0) pins.splice(index, 1)
      return { pins: [...pins], collapsed }
    }),
    movePinTop: vi.fn(async key => {
      const index = pins.findIndex(item => item.key === key)
      if (index > 0) pins.unshift(pins.splice(index, 1)[0])
      return { pins: [...pins], collapsed }
    }),
    setPinsCollapsed: vi.fn(async value => { collapsed = value === true; return { pins: [...pins], collapsed } }),
    prunePins: vi.fn(async keys => {
      const valid = new Set(keys || [])
      for (let index = pins.length - 1; index >= 0; index -= 1) {
        if (!valid.has(pins[index].key)) pins.splice(index, 1)
      }
      return { pins: [...pins], collapsed }
    }),
    listShareLinks: vi.fn(async params => {
      const filtered = links.filter(link => !params.resource_id || link.resource_id === params.resource_id)
      return { links: filtered, total: filtered.length, has_more: false }
    }),
    createShareLink: vi.fn(async payload => {
      const link = {
        link_id: 'sl_created',
        url: 'https://data.ecombus.net/s/created-token',
        url_available: true,
        token_available: true,
        state: 'active',
        can_edit: true,
        can_revoke: true,
        access_count: 0,
        ...payload
      }
      links.unshift(link)
      return link
    }),
    updateShareLink: vi.fn(async (linkId, patch) => {
      const index = links.findIndex(link => link.link_id === linkId)
      if (index >= 0) links[index] = { ...links[index], ...patch }
      return links[index] || { link_id: linkId, ...patch }
    }),
    revokeShareLink: vi.fn(async linkId => {
      const index = links.findIndex(link => link.link_id === linkId)
      if (index >= 0) links[index] = { ...links[index], state: 'revoked', can_revoke: false }
      return { revoked: true, link: links[index] }
    }),
    retryShareLink: vi.fn(async () => ({ revoked: true })),
    searchLibraryPrincipals: vi.fn(async () => ({ items: [], total: 0, has_more: false })),
    ...overrides
  }
}

function screenshotSafe(value) {
  return value
}

describe('library filters and unified model', () => {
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
    expect(buildLibraryRows([{ id: 'x', resource_type: 'semantic_model' }])).toEqual([])
  })

  it('merges local/cloud task artifacts and builds unified V3 rows with sets and sources', () => {
    const model = buildLibraryModel({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem, { id: 'it-sem', resource_type: 'semantic_model', title: '语义模型' }]
    })
    expect(model.taskGroups).toHaveLength(2)
    expect(JSON.stringify(model)).not.toContain('语义模型')

    const rows = buildUnifiedRows({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem, sharedItem, { id: 'it-sem', resource_type: 'semantic_model', title: '语义模型' }],
      sets: [teamSpace()]
    })
    expect(rows.some(row => row.type === 'artifact' && row.artifact.artifact_id === 'ta_local' && row.location === 'local')).toBe(true)
    expect(rows.some(row => row.type === 'set' && row.title === '运营团队知识集')).toBe(true)
    expect(JSON.stringify(rows)).not.toContain('语义模型')
    const taskRows = buildUnifiedRows({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem],
      sourceFilter: 'task'
    })
    expect(taskRows.every(row => row.source === 'task_artifact')).toBe(true)
    expect(taskRows.some(row => row.filename === '政策转HTML.html')).toBe(true)
    const deviceRows = buildUnifiedRows({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact, syncedPdfArtifact] }),
      items: [regularItem, remoteTaskItem],
      sourceFilter: 'device'
    })
    expect(deviceRows.every(row => row.location === 'local')).toBe(true)
    const webRows = buildUnifiedRows({
      artifactsResponse: artifactsResponse({ artifacts: [localHtmlArtifact] }),
      items: [{ id: 'it-web', resource_type: 'webpage', title: '网页版产物', source_label: '网页版产物', metadata: { source: 'web_artifact' }, updated_at: '2026-12-30T10:00:00Z' }],
      sourceFilter: 'web'
    })
    expect(webRows.map(row => row.item.id)).toEqual(['it-web'])
    expect(webRows[0].sourceLabelKey).toBe('source_web_artifact')
  })
})

describe('preview, upload and share static rendering', () => {
  it('renders image zoom, PDF page controls and sandboxed HTML previews', () => {
    const html = renderToStaticMarkup(React.createElement(PreviewBody, {
      kind: 'html',
      contentType: 'text/html',
      text: '<!doctype html><html><body>hi</body></html>',
      title: '网页.html',
      t
    }))
    expect(html).toContain('pb-knowledge-preview-frame')
    expect(html).toContain('sandbox="allow-scripts allow-popups"')
    expect(html).not.toContain('allow-same-origin')

    const image = renderToStaticMarkup(React.createElement(PreviewBody, {
      kind: 'image',
      contentType: 'image/png',
      base64: 'AAAA',
      title: '图片.png',
      t
    }))
    expect(image).toContain('data:image/png;base64,AAAA')
    expect(image).toContain('aria-label="放大"')
    expect(image).toContain('aria-label="缩小"')

    const pdf = renderToStaticMarkup(React.createElement(PreviewBody, {
      kind: 'pdf',
      contentType: 'application/pdf',
      base64: 'JVBERi0=',
      pages: 3,
      title: '报告.pdf',
      t
    }))
    expect(pdf).toContain('data:application/pdf;base64,JVBERi0=')
    expect(pdf).toContain('1 / 3')
    expect(pdf).toContain('aria-label="下一页"')
    expect(pdf).toContain('aria-label="上一页"')

    const itemPreview = renderToStaticMarkup(React.createElement(ItemPreviewSection, {
      item: { title: '在线网页', resource_type: 'webpage', viewer_url: 'https://data.ecombus.net/resources/r1' },
      raw: { contentType: 'application/json', kind: 'json', text: '{"kind":"asset"}', size: 16 },
      rawLoading: false,
      rawError: '',
      t
    }))
    expect(itemPreview).toContain('https://data.ecombus.net/resources/r1')
    expect(itemPreview).toContain('iframe')
  })

  it('renders upload confirmation copy and connector placeholders', () => {
    const upload = renderToStaticMarkup(React.createElement(UploadConfirmModal, {
      artifact: localHtmlArtifact,
      mode: 'share',
      t,
      onClose: () => {},
      onConfirm: () => {}
    }))
    expect(upload).toContain('分享前需要上传')
    expect(upload).toContain('上传并设置分享')
    expect(upload).toContain('仅自己可见')
    expect(upload).toContain('未确认前不会上传文件、路径或摘要')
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
        rows: [{ key: 'local:ta_local', artifact: localHtmlArtifact, remoteItem: null, kind: 'html', title: localHtmlArtifact.filename, filename: localHtmlArtifact.filename, taskId: 'sess-task-1', taskTitle: localHtmlArtifact.task_title, source: 'artifact', storage: 'local', syncState: 'local', updatedAt: localHtmlArtifact.updated_at, localAvailable: true, shares: [], visibility: 'private' }]
      }],
      onOpenRow: () => {}, onOpenDetail: () => {}, onShare: () => {}, onRetrySync: () => {}
    }))
    expect(groups).toContain('将三星企业微信个人信息保护政策word转为html')
    expect(groups).toContain('名称')
    expect(groups).toContain('来源')
    expect(groups).toContain('存储位置')
    expect(groups).toContain('更新时间')
    expect(groups).toContain('产物')
    expect(groups).toContain('这台电脑')
  })
})

describe('PreviewBody interactive controls', () => {
  let dom, root, container
  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
    globalThis.window = dom.window
    globalThis.document = dom.window.document
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = dom.window.document.getElementById('root')
    root = createRoot(container)
  })
  afterEach(async () => {
    await act(async () => { root.unmount() })
  })
  it('zooms images and turns PDF pages', async () => {
    await act(async () => {
      root.render(React.createElement(PreviewBody, { kind: 'image', contentType: 'image/png', base64: 'AAAA', title: '图.png', t }))
    })
    expect(container.querySelector('.pb-preview-tools').textContent).toContain('100%')
    await act(async () => { container.querySelector('button[aria-label="放大"]').click() })
    expect(container.querySelector('.pb-preview-tools').textContent).toContain('125%')
    await act(async () => {
      root.render(React.createElement(PreviewBody, { kind: 'pdf', contentType: 'application/pdf', base64: 'JVBERi0=', pages: 3, title: '报告.pdf', t }))
    })
    expect(container.textContent).toContain('1 / 3')
    await act(async () => { container.querySelector('button[aria-label="下一页"]').click() })
    expect(container.textContent).toContain('2 / 3')
    expect(container.querySelector('.pb-knowledge-preview-pdf').getAttribute('src')).toContain('#page=2')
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

async function renderPanel(api = fakeApi(), options = {}) {
  const pinStore = options.pinStore || createLibraryPinStore(api)
  const navigation = options.navigation || createKnowledgeNavigation()
  await act(async () => {
    root.render(React.createElement(KnowledgePanel, {
      api,
      navigation,
      t,
      pinStore,
      composerBridge: options.composerBridge,
      openSession: options.openSession
    }))
  })
  await waitFor(() => container.textContent.includes('退款手册') || container.textContent.includes('暂无资料'))
  return { api, pinStore, navigation }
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

function findTab(name) {
  return [...container.querySelectorAll('[role="tab"]')].find(button => (button.textContent || '').trim().includes(name))
}

describe('V3 unified library panel', () => {
  it('shows V3 tabs, task grouping, local archive state and hides model assets', async () => {
    const { api } = await renderPanel()
    expect(api.listTaskArtifacts).toHaveBeenCalled()
    expect(container.textContent).toContain('政策转HTML.html')
    expect(container.textContent).toContain('退款手册')
    expect(container.textContent).toContain('未上传')
    expect(container.textContent).not.toContain('语义模型')
    expect(container.textContent).not.toContain('语音模型')
    for (const label of ['最近', '来自任务', '我的资料', '团队资料', '分享给我', '已固定']) {
      expect(findTab(label)).toBeTruthy()
    }
    expect(findTab('最近').getAttribute('aria-selected')).toBe('true')

    await click(findTab('来自任务'))
    await waitFor(() => container.querySelector('.pb-task-group'))
    expect(container.textContent).toContain('将三星企业微信个人信息保护政策word转为html')
    expect(container.textContent).toContain('名称')
    expect(container.textContent).toContain('来源')
    expect(container.textContent).toContain('存储位置')
    expect(container.textContent).toContain('更新时间')
    expect(container.textContent).toContain('任务产物')
    expect(container.textContent).toContain('这台电脑')
    expect(container.textContent).toContain('云端')
    expect(container.textContent).not.toContain('退款手册')

    await click(findTab('我的资料'))
    await waitFor(() => container.textContent.includes('政策转HTML.html'))
    await click(findTab('团队资料'))
    await waitFor(() => container.textContent.includes('运营团队知识集'))
    await click(findTab('分享给我'))
    await waitFor(() => container.textContent.includes('同事分享的资料.pdf'))
    await click(findTab('已固定'))
    await waitFor(() => container.textContent.includes('暂无固定资料'))
  })

  it('pins rows, shows 已固定, and supports explicit upload confirmation before sharing', async () => {
    const api = fakeApi()
    const { pinStore } = await renderPanel(api)
    const row = [...container.querySelectorAll('.pb-library-row')].find(entry => entry.textContent.includes('政策转HTML.html'))
    await click(row.querySelector('.pb-top-pin'))
    await waitFor(() => api.setPin.mock.calls.length > 0)
    expect(api.setPin).toHaveBeenCalledWith(expect.objectContaining({
      key: 'artifact:ta_local', kind: 'artifact', target_id: 'ta_local', title: '政策转HTML.html', local: true
    }))
    await click(findTab('已固定'))
    await waitFor(() => container.querySelector('.pb-library-row[data-pin-key="artifact:ta_local"]'))
    expect(pinStore.getSnapshot().pins).toHaveLength(1)

    await click(findTab('最近'))
    const again = await waitFor(() => container.querySelector('.pb-library-row[data-artifact-id="ta_local"]'))
    expect(again).toBe(true)
    const liveRow = container.querySelector('.pb-library-row[data-artifact-id="ta_local"]')
    await click(liveRow.querySelector('.pb-row-more'))
    await waitFor(() => liveRow.querySelector('.pb-row-menu'))
    const shareAction = [...liveRow.querySelectorAll('.pb-row-menu button')].find(button => button.textContent.includes('授权'))
    await click(shareAction)
    await waitFor(() => container.querySelector('.pb-knowledge-modal'))
    expect(container.textContent).toContain('分享前需要上传')
    expect(container.textContent).toContain('未确认前不会上传文件、路径或摘要')
    expect(api.uploadTaskArtifact).not.toHaveBeenCalled()
    await click(findButton('上传并设置分享'))
    await waitFor(() => api.uploadTaskArtifact.mock.calls.length > 0)
    expect(api.uploadTaskArtifact).toHaveBeenCalledWith('ta_local')
    await waitFor(() => container.textContent.includes('新建分享链接'))
    expect(api.listShareLinks).toHaveBeenCalledWith(expect.objectContaining({ resource_id: 'res-uploaded' }))
  })

  it('previews local HTML artifacts and opens platform HTML preview', async () => {
    const api = fakeApi()
    await renderPanel(api)
    await waitFor(() => container.textContent.includes('政策转HTML.html'))
    const artifactTitle = [...container.querySelectorAll('.pb-knowledge-item-title')].find(button => button.textContent.includes('政策转HTML.html'))
    await click(artifactTitle)
    await waitFor(() => api.readTaskArtifact.mock.calls.length > 0)
    expect(api.readTaskArtifact).toHaveBeenCalledWith('ta_local')
    expect(await waitFor(() => container.querySelector('.pb-knowledge-preview-frame'))).toBe(true)
    expect(container.querySelector('.pb-knowledge-preview-frame').getAttribute('srcdoc')).toContain('政策内容')
    expect(container.querySelector('.pb-knowledge-preview-frame').getAttribute('sandbox')).toBe('allow-scripts allow-popups')
    await click(findButton('用系统应用打开'))
    expect(api.openTaskArtifact).toHaveBeenCalledWith('ta_local')
    await click(findButton('关闭', true))
    await waitFor(() => !container.querySelector('.pb-knowledge-modal-preview'))

    const webApi = fakeApi({
      listLibraryItems: vi.fn(async () => ({
        items: [{ ...regularItem, id: 'it-web', title: '网页报告.html', resource_type: 'webpage' }],
        total: 1, has_more: false, legacy: false, scope: 'recent'
      })),
      getItem: vi.fn(async () => ({ ...regularItem, id: 'it-web', title: '网页报告.html', resource_type: 'webpage' })),
      getRaw: vi.fn(async id => ({ item_id: id, contentType: 'text/html', kind: 'text', text: '<html><body>平台网页内容</body></html>', size: 30 })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await renderPanel(webApi)
    await waitFor(() => container.textContent.includes('网页报告.html'))
    const title = [...container.querySelectorAll('.pb-knowledge-item-title')].find(button => button.textContent.includes('网页报告.html'))
    await click(title)
    await waitFor(() => webApi.getRaw.mock.calls.some(call => call[0] === 'it-web'))
    expect(await waitFor(() => container.querySelector('.pb-knowledge-modal .pb-knowledge-preview-frame'))).toBe(true)
    expect(container.querySelector('.pb-knowledge-modal .pb-knowledge-preview-frame').getAttribute('srcdoc')).toContain('平台网页内容')
  })

  it('shows share link creation, copy, edit and revoke in the sharing modal', async () => {
    const api = fakeApi()
    await act(async () => {
      root.render(React.createElement(ShareLinksModal, {
        api,
        t,
        mode: 'resource',
        target: { resourceType: 'document', resourceId: 'res-pdf', title: '季度报告.pdf' },
        onClose: () => {},
        onChanged: () => {}
      }))
    })
    await waitFor(() => container.textContent.includes('季度报告.pdf'))
    expect(api.listShareLinks).toHaveBeenCalledWith(expect.objectContaining({ resource_id: 'res-pdf' }))
    expect(container.textContent).toContain('https://data.ecombus.net/s/existing')
    expect(container.textContent).toContain('访问 2 次')

    // Public link creation is an explicit choice; default is internal.
    expect(container.querySelector('#pbk-share-visibility').value).toBe('internal')
    await changeValue(container.querySelector('#pbk-share-visibility'), 'public')
    await changeValue(container.querySelector('#pbk-share-label'), '公开演示')
    await click(findButton('创建分享链接'))
    await waitFor(() => api.createShareLink.mock.calls.length > 0)
    expect(api.createShareLink).toHaveBeenCalledWith(expect.objectContaining({
      resource_type: 'document',
      resource_id: 'res-pdf',
      visibility: 'public',
      role: 'view',
      scope_type: 'public',
      principals: [],
      allow_download: true,
      label: '公开演示'
    }))
    expect(await waitFor(() => container.textContent.includes('https://data.ecombus.net/s/created-token'))).toBe(true)

    const existingCard = container.querySelector('[data-share-link-id="sl_existing"]')
    await click([...existingCard.querySelectorAll('button')].find(button => button.textContent.includes('取消分享')))
    await waitFor(() => api.revokeShareLink.mock.calls.length > 0)
    expect(dom.window.confirm).toHaveBeenCalled()
    expect(api.revokeShareLink).toHaveBeenCalledWith('sl_existing')
  })

  it('handles empty, no-permission and model-only responses', async () => {
    const emptyApi = fakeApi({
      listLibraryItems: vi.fn(async () => ({ items: [], total: 0, has_more: false, legacy: false })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await renderPanel(emptyApi)
    await waitFor(() => container.textContent.includes('暂无资料'))
    expect(container.textContent).toContain('上传文件')

    await act(async () => { root.unmount() })
    root = createRoot(container)
    const unauthorized = fakeApi({
      listLibraryItems: vi.fn(async () => { throw new Error('没有权限访问该知识空间。') }),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await renderPanel(unauthorized)
    await waitFor(() => container.textContent.includes('没有权限'))
    expect(container.textContent).toContain('没有访问权限')

    await act(async () => { root.unmount() })
    root = createRoot(container)
    const modelOnly = fakeApi({
      listLibraryItems: vi.fn(async () => ({ items: [{ id: 'sem', resource_type: 'semantic_model', title: '语义模型' }], total: 1, has_more: false, legacy: false })),
      listTaskArtifacts: vi.fn(async () => artifactsResponse())
    })
    await renderPanel(modelOnly)
    await waitFor(() => container.textContent.includes('暂无资料'))
    expect(container.textContent).not.toContain('语义模型')
  })
})

describe('sidebar pinned group', () => {
  it('collapses, opens, attaches and reorders or removes pins', async () => {
    const api = fakeApi()
    await api.setPin({ key: 'item:it-doc', kind: 'item', target_id: 'it-doc', resource_id: 'res-doc', title: '退款手册', subtitle: '平台资料', local: false })
    await api.setPin({ key: 'artifact:ta_local', kind: 'artifact', target_id: 'ta_local', title: '政策转HTML.html', subtitle: '这台电脑', local: true })
    const pinStore = createLibraryPinStore(api)
    await pinStore.load()
    const navigation = { openItem: vi.fn(), openArtifact: vi.fn(), openItems: vi.fn() }
    const composerBridge = { attach: vi.fn(async () => ({ delivered: true })) }
    await act(async () => {
      root.render(React.createElement(SidebarPinnedGroup, { wide: true, pinStore, t, navigation, composerBridge }))
    })
    await waitFor(() => container.querySelectorAll('.pb-pin-row').length === 2)
    expect(container.textContent).toContain('已固定')
    expect(container.textContent).toContain('退款手册')
    const itemPinRow = [...container.querySelectorAll('.pb-pin-row')].find(row => row.textContent.includes('退款手册'))
    await click(itemPinRow.querySelector('.pb-pin-open'))
    expect(navigation.openItem).toHaveBeenCalledWith('it-doc')
    await click(itemPinRow.querySelector('.pb-pin-more'))
    await waitFor(() => container.querySelector('.pb-pin-menu'))
    await click([...container.querySelectorAll('.pb-pin-menu button')].find(button => button.textContent.includes('添加到会话')))
    expect(composerBridge.attach).toHaveBeenCalledWith([{ type: 'item', itemId: 'it-doc', resourceId: 'res-doc', title: '退款手册' }])

    await click(itemPinRow.querySelector('.pb-pin-more'))
    await click([...container.querySelectorAll('.pb-pin-menu button')].find(button => button.textContent.includes('移到最上方')))
    await waitFor(() => api.movePinTop.mock.calls.length > 0)
    const artifactPinRow = [...container.querySelectorAll('.pb-pin-row')].find(row => row.textContent.includes('政策转HTML.html'))
    await click(artifactPinRow.querySelector('.pb-pin-more'))
    await click([...container.querySelectorAll('.pb-pin-menu button')].find(button => button.textContent.includes('取消固定')))
    await waitFor(() => api.removePin.mock.calls.length > 0)
    expect(api.removePin).toHaveBeenCalledWith('artifact:ta_local')

    await click(container.querySelector('.pb-pin-head'))
    await waitFor(() => api.setPinsCollapsed.mock.calls.length > 0)
    expect(api.setPinsCollapsed).toHaveBeenCalledWith(true)
  })
})

describe('composer library picker', () => {
  it('attaches local files as message-only attachments and cloud items as library references', async () => {
    const api = fakeApi()
    const pinStore = createLibraryPinStore(api)
    const composerBridge = createComposerBridge()
    const stageLocalFiles = vi.fn(async () => ['draft-1'])
    const insertReferences = vi.fn(async () => true)
    const inputActions = { addAttachments: vi.fn(() => true) }
    const pickerController = createLibraryPickerController()
    await act(async () => {
      root.render(React.createElement(ComposerLibraryPicker, {
        sessionId: 'sess-1',
        inputActions,
        api,
        t,
        pinStore,
        composerBridge,
        stageLocalFiles,
        insertReferences,
        picker: pickerController
      }))
    })
    expect(container.querySelector('.pb-library-trigger')).toBeNull()
    await act(async () => { pickerController.open('sess-1') })
    await waitFor(() => container.ownerDocument.body.querySelector('.pb-picker-list'))
    const picker = container.ownerDocument.body
    const artifactRow = [...picker.querySelectorAll('.pb-picker-row')].find(row => row.textContent.includes('政策转HTML.html'))
    const itemRow = [...picker.querySelectorAll('.pb-picker-row')].find(row => row.textContent.includes('退款手册'))
    await click(artifactRow.querySelector('.pb-picker-row-main'))
    await click(itemRow.querySelector('.pb-picker-row-main'))
    await click([...picker.querySelectorAll('button')].find(button => button.textContent.includes('添加到会话')))
    await waitFor(() => stageLocalFiles.mock.calls.length > 0)
    expect(stageLocalFiles).toHaveBeenCalledWith('sess-1', [expect.any(File)])
    expect(inputActions.addAttachments).toHaveBeenCalledWith(['draft-1'])
    expect(insertReferences).toHaveBeenCalledWith('sess-1', [expect.objectContaining({
      source: 'library',
      ref: 'it-doc',
      label: '退款手册',
      clipboardText: '@退款手册'
    })])
    expect(api.uploadTaskArtifact).not.toHaveBeenCalled()

    // Bridge delivers sidebar/pin "add to conversation" actions to the mounted composer.
    await act(async () => {
      await composerBridge.attach([{ type: 'item', itemId: 'it-doc', resourceId: 'res-doc', title: '退款手册' }])
    })
    await waitFor(() => insertReferences.mock.calls.length >= 2)
    expect(insertReferences).toHaveBeenLastCalledWith('sess-1', [expect.objectContaining({ source: 'library', ref: 'it-doc' })])
  })

  it('queues attach actions when no composer is mounted and drains them on mount', async () => {
    const bridge = createComposerBridge()
    const result = await bridge.attach([{ type: 'item', itemId: 'it-doc', title: '退款手册' }])
    expect(result).toEqual({ queued: true, delivered: false })
    const handler = { id: 'composer-1', attach: vi.fn(async () => true) }
    bridge.register(handler)
    expect(handler.attach).toHaveBeenCalledWith([{ type: 'item', itemId: 'it-doc', title: '退款手册' }])
  })
})

describe('V3 recipient search and revocation cleanup', () => {
  it('searches authorized recipients and creates an internal selected link with the chosen principal', async () => {
    const api = fakeApi({
      searchLibraryPrincipals: vi.fn(async ({ q }) => ({
        items: q.includes('林') ? [{ type: 'user', id: 'user-1', label: '林悦', subtitle: '运营团队' }] : [],
        total: 1,
        has_more: false
      }))
    })
    await act(async () => {
      root.render(React.createElement(ShareLinksModal, {
        api,
        t,
        mode: 'resource',
        target: { resourceType: 'document', resourceId: 'res-doc', title: '退款手册' },
        onClose: () => {},
        onChanged: () => {}
      }))
    })
    // ShareFields only renders principals when scope_type=selected (internal default).
    const targetInput = container.querySelector('input[aria-label="主体 ID"]')
    expect(targetInput).toBeTruthy()
    await changeValue(targetInput, '林')
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 260)); await Promise.resolve() })
    expect(await waitFor(() => api.searchLibraryPrincipals.mock.calls.length > 0)).toBe(true)
    expect(api.searchLibraryPrincipals).toHaveBeenCalledWith(expect.objectContaining({ q: '林', type: 'user' }))
    expect(await waitFor(() => container.querySelector('.pb-share-principal-suggestion'))).toBe(true)
    await click(container.querySelector('.pb-share-principal-suggestion'))
    expect(container.textContent).toContain('林悦')
    await click(findButton('创建分享链接'))
    await waitFor(() => api.createShareLink.mock.calls.length > 0)
    expect(api.createShareLink).toHaveBeenCalledWith(expect.objectContaining({
      visibility: 'internal',
      scope_type: 'selected',
      principals: [{ type: 'user', id: 'user-1', label: '林悦' }]
    }))
  })

  it('prunes cloud shortcuts when the account loses access to the pinned item', async () => {
    const api = fakeApi({
      listLibraryItems: vi.fn(async params => {
        if (params.scope === 'all') return { items: [regularItem], total: 1, has_more: false, legacy: false }
        return { items: [sharedItem], total: 1, has_more: false, legacy: false }
      })
    })
    await api.setPin({ key: 'item:it-shared', kind: 'item', target_id: 'it-shared', title: '同事分享的资料.pdf', subtitle: '共享', local: false })
    const pinStore = createLibraryPinStore(api)
    await pinStore.load()
    expect(pinStore.getSnapshot().pins).toHaveLength(1)
    await renderPanel(api, { pinStore })
    expect(await waitFor(() => api.prunePins.mock.calls.length > 0)).toBe(true)
    expect(api.prunePins.mock.calls[0][0]).not.toContain('item:it-shared')
    expect(pinStore.getSnapshot().pins).toEqual([])
  })

  it('keeps the patched sidebar pinned slot declared and rendered before the workspace region', async () => {
    const { readFile } = await import('node:fs/promises')
    const source = await readFile(new URL('../node_modules/@deepseek-ai/dsh-client-ui-sidebar/lib/client.js', import.meta.url), 'utf8')
    expect(source).toContain('"sidebar.pinned":{kind:`single`,scope:`root`}')
    const pinnedIndex = source.indexOf('renderSlot("sidebar.pinned"')
    const regionIndex = source.indexOf('SidebarRoot_module_css_default.regionArea')
    expect(pinnedIndex).toBeGreaterThan(-1)
    expect(regionIndex).toBeGreaterThan(-1)
    expect(pinnedIndex).toBeLessThan(regionIndex)
    const patch = await readFile(new URL('../patches/@deepseek-ai+dsh-client-ui-sidebar+0.3.0-rc.2.patch', import.meta.url), 'utf8')
    expect(patch).toContain('"sidebar.pinned":{kind:`single`,scope:`root`}')
    expect(patch).toContain('renderSlot("sidebar.pinned",{wide})')
  })
})
