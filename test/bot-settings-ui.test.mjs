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

import { BotSettingsDialog } from '../packages/pengbao-desktop-bots/src/bot-settings.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { BotsApiError } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function fakeLocale(active = 'zh') {
  let snapshot = { active, revision: 0 }
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    bind: () => (key, params) => resolveMessage(snapshot.active, key, params),
    setLocale(next) {
      snapshot = { active: next, revision: snapshot.revision + 1 }
      for (const listener of [...listeners]) listener()
    }
  }
}

function fakeSessions(initialList = { ids: [], byId: {} }) {
  return {
    refresh: vi.fn(async () => {}),
    list: {
      getSnapshot: () => initialList,
      subscribe: () => () => {}
    }
  }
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

function manifestFixture(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'sales-bot',
    version: '1.2.0',
    name: '销售助手',
    role: '销售',
    description: '一个销售助手',
    identityPrompt: '你是销售助手',
    avatar: null,
    skills: [
      { name: 'lead', path: 'skills/lead/SKILL.md', description: '线索跟进' },
      { name: 'report', path: 'skills/report/SKILL.md', description: '生成周报' }
    ],
    connectors: [
      {
        id: 'crm',
        kind: 'connector',
        name: 'CRM',
        authKind: 'key',
        docsUrl: 'https://docs.example.com/crm',
        requiredSecrets: [
          { name: 'CRM_KEY', label: 'API 密钥', required: true },
          { name: 'CRM_TOKEN', label: '访问令牌', required: false }
        ]
      }
    ],
    tasks: [
      {
        key: 'daily',
        title: '每日跟进',
        prompt: '生成跟进清单',
        trigger: { daily: { time: '09:00', time_zone: 'Asia/Shanghai' } },
        enabled: false
      },
      {
        key: 'weekly',
        title: '每周汇总',
        prompt: '汇总本周进展',
        trigger: 'every monday',
        enabled: false
      }
    ],
    workdirInit: [{ path: 'README.md' }],
    distribution: { sha256: 'b'.repeat(64), bytes: 2000 },
    ...overrides
  }
}

function bindingFixture(overrides = {}) {
  return {
    entryId: 'entry-1',
    packageId: 'sales-bot',
    version: '1.2.0',
    sha256: 'a'.repeat(64),
    bytes: 1234,
    scope: 'team',
    teamId: 't1',
    teamName: '产品团队',
    generationId: '1.2.0-abcdef123456',
    ...overrides
  }
}

function entryFixture(version = '1.2.0', overrides = {}) {
  return {
    id: 'entry-1',
    packageId: 'sales-bot',
    version,
    title: '销售助手',
    sourceType: 'team',
    teamId: 't1',
    teamName: '产品团队',
    owner: 'Alice',
    distribution: { sha256: 'c'.repeat(64), bytes: 2222 },
    ...overrides
  }
}

function snapshotFixture({ bots = [botFixture()], entries = [entryFixture()], bindings = {}, templates = [] } = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId: bots[0]?.id ?? null,
        mainBotIds: bots[0]?.id ? [bots[0].id] : [],
        bots,
        work: { bots: {}, approvals: [] },
        models: []
      }
    },
    catalog: { status: 'ready', entries, categories: [], stale: false },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings,
      templates
    },
    feedStatus: 'streaming'
  }
}

function createFakeStore(initialSnapshot, extras = {}) {
  let snapshot = initialSnapshot
  const listeners = new Set()
  const store = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setSnapshot(next) {
      snapshot = typeof next === 'function' ? next(snapshot) : next
      for (const listener of [...listeners]) listener()
    },
    botSessionMap() {
      const bots = snapshot.bots?.value?.bots ?? []
      return buildBotSessionMap({ bots, mappings: snapshot.desktop?.sessions ?? {} })
    },
    refreshBots: vi.fn(async () => {}),
    refreshCatalog: vi.fn(async () => {}),
    refreshDesktop: vi.fn(async () => {}),
    ...extras
  }
  return store
}

function runtimeFixture(overrides = {}) {
  return {
    updateBot: vi.fn(async (id, patch) => ({ ...botFixture(), ...patch, id })),
    deleteBot: vi.fn(async () => ({})),
    models: vi.fn(async () => ({
      models: [
        { ref: 'deepseek/deepseek-chat', name: 'DeepSeek Chat' },
        { ref: 'openai/gpt-5', name: 'GPT-5' },
        { ref: 'local/agent', name: 'Local Agent' }
      ],
      defaultModel: 'deepseek/deepseek-chat'
    })),
    presets: vi.fn(async () => ({
      presets: [
        { id: 'standard', name: 'Standard' },
        { id: 'ptc', name: 'PTC', broken: 'replaces the Bot prompt' }
      ]
    })),
    efforts: vi.fn(async ref => (ref === 'local/agent'
      ? { efforts: [] }
      : { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' })),
    importTemplate: vi.fn(async () => ({ botId: 'b1', created: false, updated: true })),
    avatar: vi.fn(async () => ({ image: null, ref: null })),
    connectors: vi.fn(async () => ({ connectors: [], mail: { accounts: [] } })),
    ...overrides
  }
}

function apiFixture(overrides = {}) {
  return {
    templates: vi.fn(async () => ({
      templates: [{
        entryId: 'entry-1',
        current: '1.2.0-abcdef123456',
        previous: '1.1.0-111111111111',
        generations: ['1.1.0-111111111111', '1.2.0-abcdef123456'],
        manifest: manifestFixture()
      }]
    })),
    plugins: vi.fn(async () => ({ plugins: [] })),
    download: vi.fn(async () => { throw new Error('unexpected download') }),
    rollback: vi.fn(async () => { throw new Error('unexpected rollback') }),
    bindBot: vi.fn(async (botId, binding) => ({ bindings: { [botId]: binding } })),
    unbindBot: vi.fn(async () => ({})),
    removeSessions: vi.fn(async () => ({ sessions: {} })),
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

async function selectFile(element, file) {
  expect(element, 'file target').toBeTruthy()
  await act(async () => {
    Object.defineProperty(element, 'files', {
      value: file === null ? [] : [file],
      configurable: true
    })
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    await Promise.resolve()
  })
}

async function renderSettings({
  bot = botFixture(),
  store,
  runtime = runtimeFixture(),
  api = apiFixture(),
  ui = { pickDirectory: vi.fn(async () => ({ path: '/tmp/new-dir' })) },
  onClose = vi.fn(),
  onChanged = vi.fn(),
  onOpenPublish = vi.fn()
} = {}) {
  const finalStore = store ?? createFakeStore(snapshotFixture({ bots: [bot] }))
  await renderElement(React.createElement(BotSettingsDialog, {
    open: true,
    bot,
    bots: [bot],
    store: finalStore,
    runtime,
    api,
    ui,
    t: zhT,
    onClose,
    onChanged,
    onOpenPublish
  }))
  return { store: finalStore, runtime, api, ui, onClose, onChanged, onOpenPublish }
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

describe('bot settings dialog', () => {
  it('renders_sections_from_binding_template', async () => {
    const bot = botFixture()
    const binding = bindingFixture()
    const store = createFakeStore(snapshotFixture({ bots: [bot], bindings: { b1: binding } }))
    const api = apiFixture()
    const runtime = runtimeFixture()
    await renderSettings({ bot, store, runtime, api })

    await waitFor(() => (
      container.querySelector('[data-settings-skills-status="ready"]')
      && container.querySelector('[data-settings-plugins-status="ready"]')
    ))

    const dialog = container.querySelector('[data-bot-dialog="settings"]')
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('role')).toBe('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.textContent).toContain('Bot 设置')

    for (const section of ['identity', 'model', 'skills', 'connectors', 'tasks', 'plugins', 'source', 'danger']) {
      expect(container.querySelector(`[data-settings-section="${section}"]`), section).toBeTruthy()
    }

    const skills = container.querySelector('[data-settings-section="skills"]')
    expect(skills.textContent).toContain('lead')
    expect(skills.textContent).toContain('线索跟进')
    expect(skills.textContent).toContain('skills/lead/SKILL.md')
    expect(skills.textContent).toContain('report')
    expect(skills.textContent).toContain('生成周报')
    expect(skills.textContent).toContain('skills/report/SKILL.md')

    const connectors = container.querySelector('[data-settings-section="connectors"]')
    expect(connectors.textContent).toContain('CRM')
    expect(connectors.textContent).toContain('connector')
    expect(connectors.textContent).toContain('key')
    expect(connectors.textContent).toContain('API 密钥')
    expect(connectors.textContent).toContain('访问令牌')
    expect(connectors.textContent).toContain('https://docs.example.com/crm')
    expect(connectors.textContent).toContain(resolveMessage('zh', 'settings.connectorNotInCatalog'))
    expect(connectors.textContent).not.toContain(resolveMessage('zh', 'settings.connectorsPhase2'))
    expect(connectors.querySelector('[data-manifest-connector="crm"]').querySelectorAll('input, textarea')).toHaveLength(0)

    const tasks = container.querySelector('[data-settings-section="tasks"]')
    expect(tasks.textContent).toContain('每日跟进')
    expect(tasks.textContent).toContain('每周汇总')
    expect(tasks.textContent).toContain('09:00')
    expect(tasks.textContent).toContain('every monday')
    expect(tasks.querySelectorAll('[data-settings-task-default-off]')).toHaveLength(2)
    expect(tasks.textContent).toContain('默认关闭')

    const source = container.querySelector('[data-settings-section="source"]')
    expect(source.textContent).toContain('产品团队')
    expect(source.textContent).toContain('Alice')
    expect(source.textContent).toContain('sales-bot')
    expect(source.textContent).toContain('1.2.0')
    expect(source.textContent).toContain('1.2.0-abc')

    await clearView()
    const selfStore = createFakeStore(snapshotFixture({ bots: [bot], bindings: {} }))
    const selfApi = apiFixture({
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] }))
    })
    const onOpenPublish = vi.fn()
    await renderSettings({ bot, store: selfStore, runtime: runtimeFixture(), api: selfApi, onOpenPublish })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))

    const selfSource = container.querySelector('[data-settings-section="source"]')
    expect(selfSource.textContent).toContain(resolveMessage('zh', 'settings.selfBuilt'))
    const share = container.querySelector('[data-settings-share-publish]')
    expect(share).toBeTruthy()
    expect(share.textContent).toContain('分享/发布')
    expect(selfSource.querySelector('[data-settings-update]')).toBeNull()
    expect(selfSource.querySelector('[data-settings-rollback]')).toBeNull()
    expect(selfSource.querySelector('[data-settings-detach]')).toBeNull()
    await click(share)
    expect(onOpenPublish).toHaveBeenCalledWith(bot)

    expect(container.querySelector('[data-settings-section="skills"]').textContent)
      .toContain(resolveMessage('zh', 'settings.noInlineSkills'))
    expect(container.querySelector('[data-settings-section="connectors"]').textContent)
      .toContain(resolveMessage('zh', 'settings.connectorsEmpty'))
    expect(container.querySelector('[data-settings-section="tasks"]').textContent)
      .toContain(resolveMessage('zh', 'settings.tasksEmpty'))
  })

  it('save_identity_models_and_presets', async () => {
    const bot = botFixture()
    const runtime = runtimeFixture()
    const onChanged = vi.fn()
    const ui = { pickDirectory: vi.fn(async () => ({ path: '/tmp/new-dir' })) }
    await renderSettings({ bot, store: createFakeStore(snapshotFixture({ bots: [bot] })), runtime, ui, onChanged })

    await waitFor(() => (
      container.querySelector('[data-settings-models-status="ready"]')
      && container.querySelector('[data-settings-presets-status="ready"]')
      && container.querySelector('[data-settings-efforts-status="ready"]')
    ))

    const modelSelect = container.querySelector('[data-settings-field="model"]')
    expect(modelSelect).toBeTruthy()
    const modelOptions = [...modelSelect.querySelectorAll('option')]
    expect(modelOptions.find(option => option.value === 'deepseek/deepseek-chat').textContent).toContain('默认')
    expect(modelOptions.find(option => option.value === 'openai/gpt-5')).toBeTruthy()
    expect(modelOptions.find(option => option.value === 'local/agent')).toBeTruthy()

    const presetSelect = container.querySelector('[data-settings-field="agentPreset"]')
    expect(presetSelect).toBeTruthy()
    const broken = [...presetSelect.querySelectorAll('option')].find(option => option.value === 'ptc')
    expect(broken).toBeTruthy()
    expect(broken.disabled).toBe(true)
    expect(broken.textContent).toContain('replaces the Bot prompt')

    await changeValue(container.querySelector('[data-settings-field="name"]'), '销售助手 2')
    await click(container.querySelector('[data-settings-pick-dir]'))
    await flush()
    expect(container.querySelector('[data-settings-field="workDir"]').value).toBe('/tmp/new-dir')
    await click(container.querySelector('[data-settings-save-identity]'))
    await flush()
    expect(runtime.updateBot).toHaveBeenCalledTimes(1)
    expect(runtime.updateBot).toHaveBeenCalledWith('b1', { name: '销售助手 2', workDir: '/tmp/new-dir' })
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({
      id: 'b1',
      name: '销售助手 2',
      workDir: '/tmp/new-dir'
    }))

    await selectValue(modelSelect, 'openai/gpt-5')
    await waitFor(() => runtime.efforts.mock.calls.some(call => call[0] === 'openai/gpt-5'))
    await waitFor(() => container.querySelector('[data-settings-field="effort"]'))
    const effortSelect = container.querySelector('[data-settings-field="effort"]')
    await selectValue(effortSelect, 'high')
    await selectValue(presetSelect, 'standard')
    await click(container.querySelector('[data-settings-save-model]'))
    await flush()
    expect(runtime.updateBot).toHaveBeenLastCalledWith('b1', { model: 'openai/gpt-5', effort: 'high', agentPreset: 'standard' })

    await selectValue(modelSelect, 'local/agent')
    await waitFor(() => runtime.efforts.mock.calls.some(call => call[0] === 'local/agent'))
    await waitFor(() => container.querySelector('[data-settings-field="effort"]') === null)
    expect(container.querySelector('[data-settings-field="effort"]')).toBeNull()
  })

  it('update_flow_order', async () => {
    const order = []
    const bot = botFixture()
    const binding = bindingFixture({ version: '1.2.0' })
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [entryFixture('1.3.0')],
      bindings: { b1: binding }
    }), {
      refreshBots: vi.fn(async () => { order.push('refresh-bots') }),
      refreshDesktop: vi.fn(async () => { order.push('refresh-desktop') })
    })
    const nextManifest = manifestFixture({ version: '1.3.0', avatar: null })
    const skillText = '---\nname: lead\n---\n# Lead\n'
    const workdirBase64 = Buffer.from('hello', 'utf8').toString('base64')
    const dl = {
      entryId: 'entry-1',
      generationId: '1.3.0-newgen123456',
      manifest: nextManifest,
      files: {
        'skills/lead/SKILL.md': Buffer.from(skillText, 'utf8').toString('base64'),
        'workdir/README.md': workdirBase64
      },
      source: {
        entryId: 'entry-1',
        packageId: 'sales-bot',
        version: '1.3.0',
        sha256: 'e'.repeat(64),
        bytes: 2222,
        scope: 'team',
        teamId: 't1',
        teamName: '产品团队'
      }
    }
    const runtime = runtimeFixture({
      importTemplate: vi.fn(async () => {
        order.push('import')
        return { botId: 'b1', created: false, updated: true }
      })
    })
    const api = apiFixture({
      download: vi.fn(async () => {
        order.push('download')
        return dl
      }),
      bindBot: vi.fn(async (botId, payload) => {
        order.push('bind')
        return { bindings: { [botId]: payload } }
      })
    })
    await renderSettings({ bot, store, runtime, api })

    await waitFor(() => container.querySelector('[data-settings-update]'))
    await click(container.querySelector('[data-settings-update]'))
    await waitFor(() => order.includes('bind') && order.includes('refresh-desktop'))

    expect(order.indexOf('download')).toBeLessThan(order.indexOf('import'))
    expect(order.indexOf('import')).toBeLessThan(order.indexOf('bind'))
    expect(order.indexOf('bind')).toBeLessThan(order.indexOf('refresh-desktop'))
    const bindIndex = order.indexOf('bind')
    expect(order.slice(bindIndex + 1)).toContain('refresh-bots')
    expect(store.refreshBots).toHaveBeenCalled()
    expect(store.refreshDesktop).toHaveBeenCalled()
    expect(api.download).toHaveBeenCalledWith({ id: 'entry-1', version: '1.3.0' })
    expect(runtime.importTemplate).toHaveBeenCalledTimes(1)
    const payload = runtime.importTemplate.mock.calls[0][0]
    expect(payload).toMatchObject({ mode: 'update', botId: 'b1' })
    expect(payload.manifest.version).toBe('1.3.0')
    expect(payload.manifest.avatar).toBeUndefined()
    expect(payload.manifest.distribution).toBeUndefined()
    expect(payload.files['skills/lead/SKILL.md']).toEqual({ encoding: 'utf8', data: skillText })
    expect(payload.files['workdir/README.md']).toEqual({ encoding: 'base64', data: workdirBase64 })
    expect(payload.source).toMatchObject({ entryId: 'entry-1', generationId: '1.3.0-newgen123456' })

    expect(api.bindBot).toHaveBeenCalledTimes(1)
    expect(api.bindBot).toHaveBeenCalledWith('b1', expect.objectContaining({
      entryId: 'entry-1',
      packageId: 'sales-bot',
      version: '1.3.0',
      sha256: 'e'.repeat(64),
      generationId: '1.3.0-newgen123456'
    }))
  })

  it('rollback_unbind_and_plugins_view', async () => {
    const order = []
    const bot = botFixture()
    const binding = bindingFixture({ version: '1.2.0' })
    const prevManifest = manifestFixture({ version: '1.1.0', avatar: null })
    const prevSha = 'd'.repeat(64)
    const prevSkill = '---\nname: lead\n---\n# Old Lead\n'
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [entryFixture('1.2.0')],
      bindings: { b1: binding }
    }), {
      refreshBots: vi.fn(async () => { order.push('refresh-bots') }),
      refreshDesktop: vi.fn(async () => { order.push('refresh-desktop') })
    })
    const runtime = runtimeFixture({
      importTemplate: vi.fn(async () => {
        order.push('import')
        return { botId: 'b1', created: false, updated: true }
      })
    })
    const api = apiFixture({
      plugins: vi.fn(async () => ({
        plugins: [
          { name: 'dsh-alpha', version: '1.2.3', installed: true, enabled: true },
          { name: 'dsh-beta', version: '0.4.0', installed: true, enabled: false },
          { name: 'dsh-hidden', version: '0.0.1', installed: false, enabled: false }
        ]
      })),
      rollback: vi.fn(async () => {
        order.push('rollback')
        return {
          manifest: prevManifest,
          files: {
            'skills/lead/SKILL.md': Buffer.from(prevSkill, 'utf8').toString('base64')
          },
          generationId: '1.1.0-prevgen12345',
          source: { ...binding, version: '1.1.0', sha256: prevSha }
        }
      }),
      bindBot: vi.fn(async (botId, payload) => {
        order.push('bind')
        return { bindings: { [botId]: payload } }
      }),
      unbindBot: vi.fn(async () => {
        order.push('unbind')
        return {}
      })
    })
    await renderSettings({ bot, store, runtime, api })

    await waitFor(() => (
      container.querySelector('[data-settings-rollback]')
      && container.querySelector('[data-settings-plugins-status="ready"]')
    ))

    const plugins = container.querySelector('[data-settings-section="plugins"]')
    expect(plugins.querySelectorAll('[data-settings-plugin]')).toHaveLength(2)
    expect(plugins.textContent).toContain('dsh-alpha v1.2.3')
    expect(plugins.textContent).toContain('dsh-beta v0.4.0')
    expect(plugins.textContent).not.toContain('dsh-hidden')
    expect(plugins.querySelector('[data-settings-plugin="dsh-alpha"]').textContent)
      .toContain(resolveMessage('zh', 'settings.pluginEnabled'))
    expect(plugins.querySelector('[data-settings-plugin="dsh-beta"]').textContent)
      .toContain(resolveMessage('zh', 'settings.pluginDisabled'))
    expect(plugins.textContent).toContain(resolveMessage('zh', 'settings.pluginsSharedNote'))

    await click(container.querySelector('[data-settings-rollback]'))
    await waitFor(() => order.includes('bind') && order.includes('refresh-desktop'))
    expect(order.indexOf('rollback')).toBeLessThan(order.indexOf('import'))
    expect(order.indexOf('import')).toBeLessThan(order.indexOf('bind'))
    expect(order.slice(order.indexOf('bind') + 1)).toContain('refresh-bots')
    expect(api.rollback).toHaveBeenCalledWith('b1')
    const payload = runtime.importTemplate.mock.calls[0][0]
    expect(payload).toMatchObject({ mode: 'update', botId: 'b1' })
    expect(payload.manifest.version).toBe('1.1.0')
    expect(payload.manifest.avatar).toBeUndefined()
    expect(payload.files['skills/lead/SKILL.md']).toEqual({ encoding: 'utf8', data: prevSkill })
    expect(api.bindBot).toHaveBeenCalledWith('b1', expect.objectContaining({
      entryId: 'entry-1',
      version: '1.1.0',
      sha256: prevSha,
      generationId: '1.1.0-prevgen12345'
    }))

    await click(container.querySelector('[data-settings-detach]'))
    expect(api.unbindBot).not.toHaveBeenCalled()
    await waitFor(() => container.querySelector('[data-settings-detach-confirm]'))
    await click(container.querySelector('[data-settings-detach-confirm]'))
    await flush()
    expect(api.unbindBot).toHaveBeenCalledWith('b1')
    expect(order).toContain('unbind')

    await clearView()
    const emptyApi = apiFixture({
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] }))
    })
    await renderSettings({
      bot,
      store: createFakeStore(snapshotFixture({ bots: [bot], entries: [], bindings: {} })),
      runtime: runtimeFixture(),
      api: emptyApi
    })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))
    const emptyPlugins = container.querySelector('[data-settings-section="plugins"]')
    expect(emptyPlugins.querySelectorAll('[data-settings-plugin]')).toHaveLength(0)
    expect(emptyPlugins.textContent).toContain(resolveMessage('zh', 'settings.pluginsEmpty'))
    expect(emptyPlugins.textContent).toContain(resolveMessage('zh', 'settings.pluginsSharedNote'))
  })

  it('delete_bot_cleans_runtime_and_sidecar', async () => {
    const order = []
    const bot = botFixture()
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [],
      bindings: { b1: bindingFixture() }
    }))
    const runtime = runtimeFixture({
      deleteBot: vi.fn(async () => {
        order.push('delete')
        return {}
      })
    })
    const api = apiFixture({
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] })),
      removeSessions: vi.fn(async () => {
        order.push('sessions')
        return { sessions: {} }
      }),
      unbindBot: vi.fn(async () => {
        order.push('unbind')
        throw new BotsApiError('not found', 404)
      })
    })
    const onChanged = vi.fn()
    const onClose = vi.fn()
    await renderSettings({ bot, store, runtime, api, onChanged, onClose })

    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))
    await click(container.querySelector('[data-settings-delete]'))
    expect(runtime.deleteBot).not.toHaveBeenCalled()
    await waitFor(() => container.querySelector('[data-settings-delete-confirm]'))
    await click(container.querySelector('[data-settings-delete-confirm]'))
    await flush()

    expect(order).toEqual(['delete', 'sessions', 'unbind'])
    expect(runtime.deleteBot).toHaveBeenCalledWith('b1')
    expect(api.removeSessions).toHaveBeenCalledWith({ botId: 'b1' })
    expect(api.unbindBot).toHaveBeenCalledWith('b1')
    expect(onChanged).toHaveBeenCalledWith(null, { deleted: true })
    expect(onClose).toHaveBeenCalled()
  })

  it('avatar_selection_save_preview_and_limits', async () => {
    const bot = botFixture()
    const runtime = runtimeFixture()
    const onChanged = vi.fn()
    await renderSettings({ bot, store: createFakeStore(snapshotFixture({ bots: [bot] })), runtime, onChanged })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))

    const input = container.querySelector('[data-settings-field="avatar"]')
    const oversized = new dom.window.File([new Uint8Array(150 * 1024)], 'big.png', { type: 'image/png' })
    await selectFile(input, oversized)
    await waitFor(() => container.querySelector('[data-settings-avatar-error]'))
    expect(container.querySelector('[data-settings-avatar-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.avatarTooLarge'))
    expect(container.querySelector('[data-settings-avatar-preview]')).toBeNull()

    const gif = new dom.window.File([new Uint8Array(8)], 'cat.gif', { type: 'image/gif' })
    await selectFile(input, gif)
    await waitFor(() => (
      container.querySelector('[data-settings-avatar-error]')?.textContent
        ?.includes(resolveMessage('zh', 'settings.avatarInvalidType'))
    ))
    expect(container.querySelector('[data-settings-avatar-error]').textContent)
      .toContain(resolveMessage('zh', 'settings.avatarInvalidType'))

    const png = new dom.window.File(
      [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
      'avatar.png',
      { type: 'image/png' }
    )
    await selectFile(input, png)
    await waitFor(() => container.querySelector('[data-settings-avatar-preview]'))
    const previewSrc = container.querySelector('[data-settings-avatar-preview]').getAttribute('src')
    expect(previewSrc.startsWith('data:image/png;base64,')).toBe(true)
    expect(container.querySelector('[data-settings-avatar-error]')).toBeNull()

    await changeValue(container.querySelector('[data-settings-field="name"]'), '头像助手')
    await click(container.querySelector('[data-settings-save-identity]'))
    await waitFor(() => runtime.updateBot.mock.calls.length > 0)
    expect(runtime.updateBot).toHaveBeenCalledWith('b1', {
      name: '头像助手',
      avatar: { image: previewSrc }
    })
    await waitFor(() => (
      container.querySelector('[data-settings-avatar-preview]')?.getAttribute('src') === previewSrc
    ))
    expect(container.querySelector('[data-settings-avatar-preview]').getAttribute('src')).toBe(previewSrc)
    expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1', name: '头像助手' }))
  })

  it('avatar_backend_rejection_shows_readable_error', async () => {
    const bot = botFixture()
    const runtime = runtimeFixture({
      updateBot: vi.fn(async () => {
        throw Object.assign(new Error('The avatar image is too large: 200000 bytes'), {
          name: 'BotRpcError',
          code: 'bot/refused',
          status: 200
        })
      })
    })
    await renderSettings({ bot, store: createFakeStore(snapshotFixture({ bots: [bot] })), runtime })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))

    const input = container.querySelector('[data-settings-field="avatar"]')
    const png = new dom.window.File([new Uint8Array([1, 2, 3, 4])], 'avatar.png', { type: 'image/png' })
    await selectFile(input, png)
    await waitFor(() => container.querySelector('[data-settings-avatar-preview]'))
    await changeValue(container.querySelector('[data-settings-field="name"]'), '头像助手')
    await click(container.querySelector('[data-settings-save-identity]'))
    await waitFor(() => container.querySelector('[data-settings-error]'))
    expect(container.querySelector('[data-settings-error]').textContent).toContain(
      resolveMessage('zh', 'settings.avatarRejected', { reason: 'The avatar image is too large: 200000 bytes' })
    )
  })

  it('saved_avatar_is_not_overridden_by_a_late_initial_avatar_response', async () => {
    let resolveAvatar
    const oldAvatar = 'data:image/png;base64,T0xE'
    const runtime = runtimeFixture({
      avatar: vi.fn(() => new Promise(resolve => { resolveAvatar = resolve }))
    })
    const bot = botFixture()
    const onChanged = vi.fn()
    await renderSettings({
      bot,
      store: createFakeStore(snapshotFixture({ bots: [bot] })),
      runtime,
      onChanged
    })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))
    expect(runtime.avatar).toHaveBeenCalledWith('b1')

    const input = container.querySelector('[data-settings-field="avatar"]')
    const png = new dom.window.File([new Uint8Array([1, 2, 3, 4])], 'avatar.png', { type: 'image/png' })
    await selectFile(input, png)
    await waitFor(() => container.querySelector('[data-settings-avatar-preview]'))
    const previewSrc = container.querySelector('[data-settings-avatar-preview]').getAttribute('src')
    expect(previewSrc).not.toBe(oldAvatar)

    await changeValue(container.querySelector('[data-settings-field="name"]'), '新头像助手')
    await click(container.querySelector('[data-settings-save-identity]'))
    await waitFor(() => onChanged.mock.calls.length > 0)

    await act(async () => {
      resolveAvatar({ botId: 'b1', ref: 'old', image: oldAvatar })
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(container.querySelector('[data-settings-avatar-preview]').getAttribute('src')).toBe(previewSrc)
  })

  it('identity_validation_and_busy_guard', async () => {
    const bot = botFixture()
    let resolveUpdate
    const updateBot = vi.fn(() => new Promise(resolve => { resolveUpdate = resolve }))
    const runtime = runtimeFixture({ updateBot })
    const onChanged = vi.fn()
    await renderSettings({ bot, store: createFakeStore(snapshotFixture({ bots: [bot] })), runtime, onChanged })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))

    const nameInput = container.querySelector('[data-settings-field="name"]')
    const roleInput = container.querySelector('[data-settings-field="role"]')
    const instructionsInput = container.querySelector('[data-settings-field="instructions"]')
    const saveButton = () => container.querySelector('[data-settings-save-identity]')

    await changeValue(nameInput, '')
    await waitFor(() => container.querySelector('[data-settings-field-error="name"]'))
    expect(container.querySelector('[data-settings-field-error="name"]').textContent)
      .toContain(resolveMessage('zh', 'settings.nameInvalid'))
    expect(saveButton().disabled).toBe(true)

    await changeValue(nameInput, '新名称')
    await changeValue(roleInput, '角色'.repeat(15))
    await waitFor(() => container.querySelector('[data-settings-field-error="role"]'))
    expect(container.querySelector('[data-settings-field-error="role"]').textContent)
      .toContain(resolveMessage('zh', 'settings.roleInvalid'))
    expect(saveButton().disabled).toBe(true)

    await changeValue(roleInput, '销售')
    await changeValue(instructionsInput, '新的身份说明')
    expect(saveButton().disabled).toBe(false)

    await click(saveButton())
    expect(updateBot).toHaveBeenCalledTimes(1)
    expect(updateBot).toHaveBeenCalledWith('b1', { name: '新名称', instructions: '新的身份说明' })
    expect(saveButton().disabled).toBe(true)
    expect(saveButton().textContent).toContain(resolveMessage('zh', 'settings.saving'))

    await click(saveButton())
    expect(updateBot).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveUpdate({ ...bot, name: '新名称', instructions: '新的身份说明' })
      await Promise.resolve()
    })
    await flush()
    expect(onChanged).toHaveBeenCalledTimes(1)
  })

  it('update_rejects_missing_generation_and_invalid_import_result', async () => {
    const bot = botFixture()
    const binding = bindingFixture()
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [entryFixture('1.3.0')],
      bindings: { b1: binding }
    }))
    const runtime = runtimeFixture()
    const apiNoGeneration = apiFixture({
      download: vi.fn(async () => ({
        entryId: 'entry-1',
        manifest: manifestFixture({ version: '1.3.0' }),
        files: {},
        source: { entryId: 'entry-1', packageId: 'sales-bot', version: '1.3.0' }
      }))
    })
    await renderSettings({ bot, store, runtime, api: apiNoGeneration })
    await waitFor(() => container.querySelector('[data-settings-update]'))
    await click(container.querySelector('[data-settings-update]'))
    await waitFor(() => container.querySelector('[data-settings-error]'))
    expect(container.querySelector('[data-settings-error]').textContent)
      .toContain(resolveMessage('zh', 'error.invalid'))
    expect(runtime.importTemplate).not.toHaveBeenCalled()
    expect(apiNoGeneration.bindBot).not.toHaveBeenCalled()

    await clearView()
    const runtimeBadImport = runtimeFixture({
      importTemplate: vi.fn(async () => ({ botId: '', created: false, updated: true }))
    })
    const apiValid = apiFixture({
      download: vi.fn(async () => ({
        entryId: 'entry-1',
        generationId: '1.3.0-newgen123456',
        manifest: manifestFixture({ version: '1.3.0' }),
        files: {},
        source: { entryId: 'entry-1', packageId: 'sales-bot', version: '1.3.0' }
      }))
    })
    await renderSettings({ bot, store, runtime: runtimeBadImport, api: apiValid })
    await waitFor(() => container.querySelector('[data-settings-update]'))
    await click(container.querySelector('[data-settings-update]'))
    await waitFor(() => container.querySelector('[data-settings-error]'))
    expect(container.querySelector('[data-settings-error]').textContent)
      .toContain(resolveMessage('zh', 'error.invalid'))
    expect(runtimeBadImport.importTemplate).toHaveBeenCalledTimes(1)
    expect(apiValid.bindBot).not.toHaveBeenCalled()
  })

  it('delete_still_cleans_up_when_remove_sessions_fails', async () => {
    const bot = botFixture()
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [],
      bindings: { b1: bindingFixture() }
    }))
    const runtime = runtimeFixture()
    const api = apiFixture({
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] })),
      removeSessions: vi.fn(async () => { throw new BotsApiError('cleanup failed', 500) }),
      unbindBot: vi.fn(async () => ({}))
    })
    const onChanged = vi.fn()
    const onClose = vi.fn()
    await renderSettings({ bot, store, runtime, api, onChanged, onClose })
    await waitFor(() => container.querySelector('[data-settings-plugins-status="ready"]'))

    await click(container.querySelector('[data-settings-delete]'))
    await waitFor(() => container.querySelector('[data-settings-delete-confirm]'))
    await click(container.querySelector('[data-settings-delete-confirm]'))
    await flush()

    expect(runtime.deleteBot).toHaveBeenCalledWith('b1')
    expect(api.removeSessions).toHaveBeenCalledWith({ botId: 'b1' })
    expect(api.unbindBot).toHaveBeenCalledWith('b1')
    expect(store.refreshBots).toHaveBeenCalled()
    expect(store.refreshDesktop).toHaveBeenCalled()
    expect(onChanged).toHaveBeenCalledWith(null, { deleted: true })
    expect(onClose).toHaveBeenCalled()
  })

  it('template_missing_manifest_shows_unavailable', async () => {
    const bot = botFixture()
    const binding = bindingFixture()
    const store = createFakeStore(snapshotFixture({
      bots: [bot],
      entries: [],
      bindings: { b1: binding }
    }))
    const api = apiFixture({
      templates: vi.fn(async () => ({
        templates: [{
          entryId: 'entry-1',
          current: '1.2.0-abcdef123456',
          previous: '1.1.0-111111111111',
          generations: ['1.1.0-111111111111', '1.2.0-abcdef123456']
        }]
      })),
      plugins: vi.fn(async () => ({ plugins: [] }))
    })
    await renderSettings({ bot, store, runtime: runtimeFixture(), api })
    await waitFor(() => (
      container.querySelector('[data-settings-skills-status="ready"]')
      && container.querySelector('[data-settings-plugins-status="ready"]')
    ))

    const unavailable = resolveMessage('zh', 'settings.templateUnavailable')
    for (const section of ['skills', 'connectors', 'tasks']) {
      const node = container.querySelector(`[data-settings-section="${section}"]`)
      expect(node.querySelector('[data-settings-template-unavailable]'), section).toBeTruthy()
      expect(node.textContent).toContain(unavailable)
    }
    expect(container.querySelector('[data-settings-section="skills"]').textContent)
      .not.toContain(resolveMessage('zh', 'settings.noInlineSkills'))
    expect(container.querySelector('[data-settings-section="connectors"]').textContent)
      .not.toContain(resolveMessage('zh', 'settings.connectorsEmpty'))
    expect(container.querySelector('[data-settings-section="tasks"]').textContent)
      .not.toContain(resolveMessage('zh', 'settings.tasksEmpty'))
  })

  it('shell_opens_card_settings_and_share_publish_wires_dialog', async () => {
    const bot = botFixture()
    const store = createFakeStore(snapshotFixture({ bots: [bot], entries: [], bindings: {} }))
    const runtime = runtimeFixture({
      exportTemplate: vi.fn(async () => ({
        manifest: manifestFixture(),
        files: { 'skills/lead/SKILL.md': { encoding: 'utf8', data: '---\nname: lead\n---\n' } }
      }))
    })
    const api = apiFixture({
      templates: vi.fn(async () => ({ templates: [] })),
      audience: vi.fn(async () => ({
        user: { id: 'u1', name: 'Alice', role: 'user' },
        teams: [{ id: 't1', name: '产品团队' }],
        capabilities: { botScopes: ['team'] }
      }))
    })
    const onOpenPublish = vi.fn()
    const onOpenSettings = vi.fn()
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: { pickDirectory: vi.fn(), openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      onOpenPublish,
      onOpenSettings
    }))

    await waitFor(() => container.querySelector('[data-bot-card="b1"]'))
    const card = container.querySelector('[data-bot-card="b1"]')
    await click(findButton(card, '设置'))
    await waitFor(() => container.querySelector('[data-bot-dialog="settings"]'))
    expect(onOpenSettings).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }))

    await waitFor(() => container.querySelector('[data-settings-share-publish]'))
    await click(container.querySelector('[data-settings-share-publish]'))
    await waitFor(() => container.querySelector('[data-bot-dialog="publish"]'))
    expect(container.querySelector('[data-bot-dialog="settings"]')).toBeNull()
    expect(onOpenPublish).toHaveBeenCalledTimes(1)
    expect(onOpenPublish.mock.calls[0][0]).toMatchObject({ id: 'b1' })
  })
})
