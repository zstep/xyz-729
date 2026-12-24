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

import { ExternalChannelsSection, externalChannelsOf } from '../packages/pengbao-desktop-bots/src/external-channels.jsx'
import { BotSettingsDialog } from '../packages/pengbao-desktop-bots/src/bot-settings.jsx'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function botFixture(overrides = {}) {
  return {
    id: 'b1',
    name: '销售助手',
    role: '销售',
    instructions: '你是销售助手',
    workDir: '~/鹏宝 Bot/销售助手',
    model: 'deepseek/deepseek-chat',
    effort: '',
    agentPreset: '',
    sessionId: 'session-b1',
    ...overrides
  }
}

function snapshotFixture({ im } = {}) {
  const value = {
    revision: 1,
    mainBotId: 'b1',
    mainBotIds: ['b1'],
    bots: [botFixture()],
    work: { bots: {}, approvals: [] },
    models: []
  }
  if (im !== undefined) value.im = im
  return {
    bots: { status: 'ready', value },
    catalog: { status: 'ready', entries: [], categories: [], stale: false },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings: {},
      templates: []
    },
    feedStatus: 'streaming'
  }
}

function createFakeStore(initialSnapshot) {
  let snapshot = initialSnapshot
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    refreshBots: vi.fn(async () => {}),
    refreshCatalog: vi.fn(async () => {}),
    refreshDesktop: vi.fn(async () => {})
  }
}

const runtimeFixture = {
  updateBot: vi.fn(async (id, patch) => ({ ...botFixture(), ...patch, id })),
  deleteBot: vi.fn(async () => ({})),
  models: vi.fn(async () => ({ models: [], defaultModel: '' })),
  presets: vi.fn(async () => ({ presets: [] })),
  efforts: vi.fn(async () => ({ efforts: [] })),
  importTemplate: vi.fn(async () => ({ botId: 'b1', created: false, updated: true })),
  avatar: vi.fn(async () => ({ image: null, ref: null })),
  connectors: vi.fn(async () => ({ connectors: [], mail: { accounts: [] } }))
}

const apiFixture = {
  templates: vi.fn(async () => ({ templates: [] })),
  plugins: vi.fn(async () => ({ plugins: [] })),
  bindBot: vi.fn(async () => ({})),
  unbindBot: vi.fn(async () => ({})),
  removeSessions: vi.fn(async () => ({ sessions: {} }))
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

async function renderElement(element) {
  await act(async () => {
    root.render(element)
  })
}

async function clearView() {
  await act(async () => {
    root.render(null)
  })
}

describe('external channels read-only status', () => {
  it('empty_or_missing_im_renders_nothing', () => {
    expect(externalChannelsOf({})).toEqual([])
    expect(externalChannelsOf()).toEqual([])
    expect(ExternalChannelsSection({ state: {}, t: zhT })).toBeNull()
    expect(ExternalChannelsSection({ state: { im: { connections: [], platforms: [] } }, t: zhT })).toBeNull()
  })

  it('maps_connections_tolerantly', () => {
    const state = {
      im: {
        connections: [
          { id: 'c1', platform: 'feishu', name: '飞书 · 团队群', status: 'connected' },
          { kind: 'slack', status: 'disconnected' }
        ]
      }
    }
    const items = externalChannelsOf(state)
    expect(items).toHaveLength(2)
    expect(items[0]).toEqual({
      id: 'c1',
      platform: 'feishu',
      label: '飞书 · 团队群',
      status: 'connected',
      connected: true
    })
    expect(items[1].platform).toBe('slack')
    expect(items[1].label).toBe('slack')
    expect(items[1].connected).toBe(false)
    // Tolerates unexpected shapes without throwing.
    expect(externalChannelsOf(null)).toEqual([])
    expect(externalChannelsOf({ im: { connections: 'nope' } })).toEqual([])
    expect(() => externalChannelsOf({ im: { connections: [null, 7] } })).not.toThrow()
  })

  it('maps_real_im_view_and_top_level_im_status', async () => {
    const state = {
      im: {
        connections: [
          {
            id: 'im1',
            platform: 'feishu',
            account: '团队群机器人',
            botId: 'b1',
            settings: { appSecret: 'secret-value' },
            secrets: { token: 'top-secret' },
            enabled: true,
            paired: true,
            requests: [],
            chats: ['oc_group_secret'],
            createdAt: 1
          },
          { id: 'im2', platform: 'qq', account: '客服 QQ', enabled: true, paired: false },
          { id: 'im3', platform: 'wecom', account: '', enabled: false, paired: false },
          { id: 'im4', platform: 'slack', account: 'Slack 群' }
        ],
        platforms: ['feishu', 'qq', 'wecom', 'slack']
      },
      imStatus: {
        im1: { state: 'ready', at: 10 },
        im2: { state: 'connecting', at: 11 },
        im3: { state: 'error', error: 'auth expired', at: 12 },
        im4: { state: 'off', at: 13 }
      }
    }
    const items = externalChannelsOf(state)
    expect(items).toHaveLength(4)
    expect(items[0]).toEqual({
      id: 'im1',
      platform: 'feishu',
      label: '团队群机器人',
      status: 'connected',
      connected: true,
      enabled: true
    })
    expect(items[1]).toMatchObject({ label: '客服 QQ', status: 'connecting', connected: false })
    expect(items[2]).toMatchObject({ label: 'wecom', status: 'disconnected', connected: false, enabled: false, error: 'auth expired' })
    expect(items[3]).toMatchObject({ label: 'Slack 群', status: 'disconnected', connected: false })
    for (const item of items) {
      expect(JSON.stringify(item)).not.toContain('secret')
      expect(Object.keys(item)).not.toContain('secrets')
      expect(Object.keys(item)).not.toContain('chats')
    }

    await renderElement(React.createElement(ExternalChannelsSection, { state, t: zhT }))
    const section = container.querySelector('[data-dsh-bots="channels"]')
    expect(section.textContent).toContain('团队群机器人')
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.statusConnected'))
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.statusConnecting'))
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.statusDisconnected'))
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.disabled'))
    expect(section.textContent).toContain('auth expired')
    expect(section.textContent).not.toContain('secret-value')
    expect(section.textContent).not.toContain('oc_group_secret')
  })

  it('renders_readonly_list_and_hint', async () => {
    const state = {
      im: {
        connections: [
          { id: 'c1', platform: 'feishu', name: '飞书 · 团队群', status: 'connected' },
          { id: 'c2', kind: 'slack', status: 'disconnected' }
        ]
      }
    }
    await renderElement(React.createElement(ExternalChannelsSection, { state, t: zhT }))
    const section = container.querySelector('[data-dsh-bots="channels"]')
    expect(section).toBeTruthy()
    expect(section.textContent).toContain('飞书 · 团队群')
    expect(section.textContent).toContain('feishu')
    expect(section.textContent).toContain('slack')
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.statusConnected'))
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.statusDisconnected'))
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.manageHint'))
    expect(section.querySelectorAll('button')).toHaveLength(0)
    expect(section.querySelectorAll('input, select, textarea')).toHaveLength(0)
  })

  it('bot_settings_mounts_section_only_when_connected', async () => {
    const bot = botFixture()
    const renderSettings = async im => {
      await clearView()
      await renderElement(React.createElement(BotSettingsDialog, {
        open: true,
        bot,
        bots: [bot],
        store: createFakeStore(snapshotFixture({ im })),
        runtime: runtimeFixture,
        api: apiFixture,
        ui: { pickDirectory: vi.fn() },
        t: zhT,
        onClose: vi.fn(),
        onChanged: vi.fn()
      }))
      await waitFor(() => container.querySelector('[data-bot-dialog="settings"]'))
    }

    await renderSettings(undefined)
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))
    expect(container.querySelector('[data-dsh-bots="channels"]')).toBeNull()

    await renderSettings({ connections: [], platforms: [] })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))
    expect(container.querySelector('[data-dsh-bots="channels"]')).toBeNull()

    await renderSettings({
      connections: [{ id: 'c1', platform: 'feishu', name: '飞书 · 团队群', status: 'connected' }]
    })
    await waitFor(() => container.querySelector('[data-dsh-bots="channels"]'))
    const section = container.querySelector('[data-dsh-bots="channels"]')
    expect(section.textContent).toContain('飞书 · 团队群')
    expect(section.textContent).toContain(resolveMessage('zh', 'channels.manageHint'))
  })
})
