import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MAX_CREATE_SEED_SELECTION_TEXT,
  normalizeCreateSeed,
  redactSensitiveText
} from '../packages/pengbao-desktop-bots/src/create-seed.js'
import { createBotModeService } from '../packages/pengbao-desktop-bots/src/bot-mode.js'
import { createImagegenBridge } from '../packages/pengbao-desktop-bots/src/imagegen-bridge.js'
import { SaveAsBotSelectionLayer } from '../packages/pengbao-desktop-bots/src/save-as-bot.jsx'

function memoryStorage() {
  const map = new Map()
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key)
  }
}

function makeService(options = {}) {
  const service = createBotModeService({}, {
    documentRef: options.doc ?? dom.window.document,
    windowRef: dom.window,
    MutationObserver: dom.window.MutationObserver,
    storage: options.storage ?? memoryStorage(),
    layout: { selectPanel: vi.fn() },
    uiWorkspace: { openSession: vi.fn() },
    imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window })
  })
  services.push(service)
  return service
}

let dom
let previousWindow
let previousDocument
let previousAct
let services
let roots

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  services = []
  roots = []
})

afterEach(async () => {
  for (const root of roots) {
    try { await act(async () => { root.unmount() }) } catch { /* already unmounted */ }
  }
  roots = []
  for (const service of services) {
    try { service.dispose() } catch { /* already disposed */ }
  }
  services = []
  if (previousWindow !== undefined) globalThis.window = previousWindow
  if (previousDocument !== undefined) globalThis.document = previousDocument
  if (previousAct !== undefined) globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
})

const flush = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 5)) })

describe('create seed contract', () => {
  it('keeps only explicit contract fields and drops attachments or raw chat payloads', () => {
    const seed = normalizeCreateSeed({
      sessionId: 'sess-1',
      name: '规则助手',
      sentence: '按规则执行',
      files: [{ path: '/secret.txt' }],
      messages: [{ text: 'whole chat' }],
      credentials: { token: 'secret' },
      selections: [{
        id: 'm1',
        messageId: 'msg-1',
        role: 'user',
        text: '  以后所有报告必须列出来源和口径  ',
        attachments: ['file'],
        nested: { anything: true }
      }]
    })
    expect(seed).toEqual({
      sessionId: 'sess-1',
      name: '规则助手',
      sentence: '按规则执行',
      selections: [{ id: 'm1', messageId: 'msg-1', role: 'user', text: '以后所有报告必须列出来源和口径' }]
    })
    expect(Object.keys(seed.selections[0]).sort()).toEqual(['id', 'messageId', 'role', 'text'])
  })

  it('fails closed on empty, oversized or malformed excerpts', () => {
    expect(normalizeCreateSeed(null)).toBeNull()
    expect(normalizeCreateSeed({})).toBeNull()
    expect(normalizeCreateSeed({ selections: [] })).toBeNull()
    expect(normalizeCreateSeed({ selections: [{ text: '   ' }] })).toBeNull()
    expect(normalizeCreateSeed({ selections: [{ text: 'x'.repeat(MAX_CREATE_SEED_SELECTION_TEXT + 1) }] })).toBeNull()
    expect(normalizeCreateSeed({ selections: Array.from({ length: 21 }, (_, i) => ({ text: `rule ${i}` })) })).toBeNull()
    expect(normalizeCreateSeed({ selections: [{ text: 'ok', id: 5 }] })).toEqual({ selections: [{ text: 'ok' }] })
  })

  it('supports a sentence-only seed for explicit one-time prefills', () => {
    expect(normalizeCreateSeed({ sentence: '每天巡检退款' })).toEqual({ selections: [], sentence: '每天巡检退款' })
  })
})

describe('selection redaction', () => {
  it('masks credentials, personal ids and local paths while keeping rule text', () => {
    const text = redactSensitiveText([
      '以后所有报告必须列出来源和口径，联系 alice@example.com 或 13800138000。',
      '不要把 Bearer abcdefghijklmnopqrstuvwxyz0123456789 和 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcdefghijklmnop 写进日志。',
      '密钥 sk-abcdefghijklmnopqrstuvwx，密码 password=TopSecret123，文件 /Users/alice/secret.xlsx。',
      '身份证 11010519491231002X，卡号 6222020202020202020。'
    ].join('\n'))
    expect(text).toContain('以后所有报告必须列出来源和口径')
    expect(text).not.toContain('alice@example.com')
    expect(text).not.toContain('13800138000')
    expect(text).not.toContain('abcdefghijklmnopqrstuvwxyz0123456789')
    expect(text).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(text).not.toContain('sk-abcdefghijklmnopqrstuvwx')
    expect(text).not.toContain('TopSecret123')
    expect(text).not.toContain('/Users/alice/secret.xlsx')
    expect(text).not.toContain('11010519491231002X')
    expect(text).not.toContain('6222020202020202020')
    expect(text).toContain('[邮箱已脱敏]')
    expect(text).toContain('[手机号已脱敏]')
    expect(text).toContain('[本机路径已脱敏]')
  })
})

describe('shell create seed handoff', () => {
  it('passes a normalized seed to the registered create studio and switches to Bot mode', () => {
    const service = makeService()
    const handler = vi.fn()
    const off = service.registerUi({ openCreateStudio: handler, openWorkPanel: vi.fn() })
    const opened = service.openCreateStudio({
      selections: [{ text: '输出风格要简洁', extra: 'drop me' }],
      messages: ['whole chat'],
      sessionId: 'sess-1'
    })
    expect(opened).toBe(true)
    expect(service.getMode()).toBe('bot')
    expect(handler).toHaveBeenCalledWith({
      sessionId: 'sess-1',
      selections: [{ text: '输出风格要简洁' }]
    })
    expect(service.getCreateSeed()).toBeNull()
    off()
  })

  it('rejects invalid seeds without opening the studio', () => {
    const service = makeService()
    const handler = vi.fn()
    service.registerUi({ openCreateStudio: handler })
    expect(service.openCreateStudio({ selections: [{ text: '' }] })).toBe(false)
    expect(handler).not.toHaveBeenCalled()
    expect(service.getMode()).toBe('session')
  })

  it('keeps a one-time fallback seed when no create handler is registered and clears it on leave', () => {
    const service = makeService()
    expect(service.openCreateStudio({ selections: [{ text: '规则一' }] })).toBe(false)
    expect(service.getMode()).toBe('bot')
    const stored = service.getCreateSeed()
    expect(stored).toEqual({ selections: [{ text: '规则一' }] })
    stored.selections[0].text = 'mutated'
    expect(service.getCreateSeed()).toEqual({ selections: [{ text: '规则一' }] })
    service.clearCreateSeed()
    expect(service.getCreateSeed()).toBeNull()
    service.openCreateStudio({ selections: [{ text: '规则二' }] })
    expect(service.getCreateSeed()).not.toBeNull()
    service.enterSession()
    expect(service.getCreateSeed()).toBeNull()
    service.openCreateStudio({ selections: [{ text: '规则三' }] })
    service.enterBot()
    expect(service.getCreateSeed()).toBeNull()
  })

  it('opens the registered work panel in Bot mode and clears residual seeds', () => {
    const service = makeService()
    const openWorkPanel = vi.fn()
    service.registerUi({ openWorkPanel })
    service.openCreateStudio({ selections: [{ text: '残留' }] })
    expect(service.getCreateSeed()).toEqual({ selections: [{ text: '残留' }] })
    expect(service.openWorkPanel()).toBe(true)
    expect(service.getCreateSeed()).toBeNull()
    expect(openWorkPanel).toHaveBeenCalledTimes(1)
    expect(service.getMode()).toBe('bot')
  })

  it('drops a pending seed when the service is disposed', () => {
    const service = makeService()
    service.openCreateStudio({ selections: [{ text: '规则' }] })
    expect(service.getCreateSeed()).not.toBeNull()
    service.dispose()
    expect(service.getCreateSeed()).toBeNull()
  })
})

function makeSelectionMock(text, rect = { left: 120, top: 80, right: 240, bottom: 104, width: 120, height: 24 }) {
  const range = {
    commonAncestorContainer: null,
    getBoundingClientRect: () => rect,
    getClientRects: () => [rect]
  }
  const result = {
    range,
    cleared: false,
    selection: null
  }
  result.selection = {
    rangeCount: 1,
    isCollapsed: false,
    anchorNode: null,
    focusNode: null,
    getRangeAt: () => range,
    toString: () => text,
    removeAllRanges: () => { result.cleared = true }
  }
  return result
}

async function mountSelectionLayer(service) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  roots.push(root)
  const translate = (key, params) => {
    const copy = {
      'saveAsBot.action': '保存为 Bot',
      'saveAsBot.title': '从选中内容创建 Bot',
      'saveAsBot.hint': '只使用选中的文本',
      'saveAsBot.fieldLabel': '选中的规则草稿',
      'saveAsBot.redact': '脱敏',
      'saveAsBot.cancel': '取消',
      'saveAsBot.confirm': '用选中内容创建',
      'saveAsBot.tooLong': '超过 {max} 字',
      'saveAsBot.empty': '空',
      'saveAsBot.openFailed': '打开失败',
      'saveAsBot.count': '{count} / {max} 字'
    }
    return copy[key] ?? key
  }
  await act(async () => {
    root.render(React.createElement(SaveAsBotSelectionLayer, { service, translate }))
  })
  return root
}

describe('normal-conversation save-as-bot layer', () => {
  it('requires an explicit conversation selection, allows review/redact/cancel and passes only selected text', async () => {
    const service = makeService()
    const openCreateStudio = vi.fn(() => true)
    service.registerUi({ openCreateStudio })
    document.body.innerHTML = '<div data-conversation-session="sess-9"><div data-chat-flow><div data-chat-node-key="msg-1"><p id="chat-text">以后所有报告必须列出来源和口径，联系 alice@example.com</p></div></div></div><div data-composer-card><div data-composer-input contenteditable="true">composer text</div></div>'

    const mock = makeSelectionMock('以后所有报告必须列出来源和口径，联系 alice@example.com')
    const textNode = document.getElementById('chat-text').firstChild
    mock.selection.anchorNode = textNode
    mock.selection.focusNode = textNode
    mock.range.commonAncestorContainer = textNode
    dom.window.getSelection = () => mock.selection
    await mountSelectionLayer(service)

    document.dispatchEvent(new dom.window.Event('selectionchange'))
    await flush()
    const action = document.querySelector('[data-pb-save-as-bot]')
    expect(action).not.toBeNull()
    expect(action.textContent).toBe('保存为 Bot')

    await act(async () => { action.click() })
    const dialog = document.querySelector('[data-pb-save-bot-dialog]')
    expect(dialog).not.toBeNull()
    const textarea = document.querySelector('[data-pb-save-bot-text]')
    expect(textarea.value).toBe('以后所有报告必须列出来源和口径，联系 alice@example.com')
    expect(mock.cleared).toBe(true)

    await act(async () => { document.querySelector('[data-pb-save-bot-redact]').click() })
    expect(textarea.value).toContain('[邮箱已脱敏]')
    expect(textarea.value).not.toContain('alice@example.com')
    expect(document.querySelector('[data-pb-save-bot-count]').textContent).toContain('/')

    await act(async () => { document.querySelector('[data-pb-save-bot-confirm]').click() })
    expect(openCreateStudio).toHaveBeenCalledTimes(1)
    expect(openCreateStudio).toHaveBeenCalledWith({
      sessionId: 'sess-9',
      selections: [{ id: 'sel-1', messageId: 'msg-1', text: '以后所有报告必须列出来源和口径，联系 [邮箱已脱敏]' }]
    })
    expect(service.getMode()).toBe('bot')
    expect(document.querySelector('[data-pb-save-bot-dialog]')).toBeNull()
  })

  it('cancels without creating a seed and ignores composer/input selections', async () => {
    const service = makeService()
    const openCreateStudio = vi.fn(() => true)
    service.registerUi({ openCreateStudio })
    document.body.innerHTML = '<div data-conversation-session="sess-2"><div data-chat-flow><p id="chat-text">规则必须保留来源</p></div></div>'
    const mock = makeSelectionMock('规则必须保留来源')
    const textNode = document.getElementById('chat-text').firstChild
    mock.selection.anchorNode = textNode
    mock.selection.focusNode = textNode
    mock.range.commonAncestorContainer = textNode
    dom.window.getSelection = () => mock.selection
    await mountSelectionLayer(service)

    document.dispatchEvent(new dom.window.Event('selectionchange'))
    await flush()
    await act(async () => { document.querySelector('[data-pb-save-as-bot]').click() })
    expect(document.querySelector('[data-pb-save-bot-dialog]')).not.toBeNull()
    await act(async () => { document.querySelector('[data-pb-save-bot-cancel]').click() })
    expect(document.querySelector('[data-pb-save-bot-dialog]')).toBeNull()
    expect(openCreateStudio).not.toHaveBeenCalled()
    expect(service.getCreateSeed()).toBeNull()

    // A selection anchored inside the composer must not offer the action.
    document.body.innerHTML = '<div data-conversation-session="sess-2"><div data-conversation-content><p id="chat-text">ok</p><div data-composer-card><div data-composer-input contenteditable="true" id="composer">draft</div></div></div></div>'
    const composer = document.getElementById('composer')
    mock.selection.anchorNode = composer.firstChild
    mock.selection.focusNode = composer.firstChild
    mock.range.commonAncestorContainer = composer.firstChild
    document.dispatchEvent(new dom.window.Event('selectionchange'))
    await flush()
    expect(document.querySelector('[data-pb-save-as-bot]')).toBeNull()
  })
})
