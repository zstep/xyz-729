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

import { BotPublishDialog, BotPublishTargetPicker, DEFAULT_CATEGORIES } from '../packages/pengbao-desktop-bots/src/bot-publish.jsx'
import { BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { BotMarketShell } from '../packages/pengbao-desktop-bots/src/index.jsx'
import { BotsApiError } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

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
    refreshCatalog: vi.fn(async () => {}),
    refreshBots: vi.fn(async () => {}),
    refreshDesktop: vi.fn(async () => {}),
    ...extras
  }
  return store
}

function botFixture(overrides = {}) {
  return {
    id: 'b1',
    name: '鹏宝',
    role: '主理 Bot',
    sessionId: 'session-b1',
    ...overrides
  }
}

function snapshotFixture({ bots = [], entries = [], categories = [], bindings = {} } = {}) {
  return {
    bots: {
      status: 'ready',
      value: { revision: 1, mainBotId: bots[0]?.id ?? null, mainBotIds: [], bots, work: { bots: {}, approvals: [] } }
    },
    catalog: { status: 'ready', entries, categories, stale: false },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings,
      templates: []
    },
    feedStatus: 'streaming'
  }
}

function manifestFixture(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'sales-bot',
    version: '1.2.0',
    name: '销售 Bot',
    role: '销售助手',
    description: '一个销售助手',
    identityPrompt: '你是销售助手',
    avatar: null,
    skills: [
      { name: 'lead', path: 'skills/lead/SKILL.md' },
      { name: 'report', path: 'skills/report/SKILL.md' }
    ],
    connectors: [
      {
        id: 'crm',
        kind: 'connector',
        name: 'CRM',
        authKind: 'key',
        requiredSecrets: [{ name: 'CRM_KEY', label: 'API Key', required: true }]
      }
    ],
    tasks: [
      { key: 'daily', title: '日报', prompt: '生成日报', trigger: { at: '09:00' }, enabled: false },
      { key: 'weekly', title: '周报', prompt: '生成周报', trigger: { at: '10:00' }, enabled: false }
    ],
    workdirInit: [
      { path: 'README.md' },
      { path: 'notes/guide.md' },
      { path: 'templates/report.md' }
    ],
    license: 'Apache-2.0',
    category: 'sales',
    minDesktopVersion: '0.0.0',
    ...overrides
  }
}

function exportedFixture(overrides = {}) {
  const manifest = manifestFixture(overrides.manifest)
  return {
    manifest,
    files: {
      'skills/lead/SKILL.md': { encoding: 'utf8', data: '---\nname: lead\ndescription: Lead\n---\n# Lead\n' },
      'skills/report/SKILL.md': { encoding: 'base64', data: 'cmVwb3J0' },
      'workdir/README.md': { encoding: 'utf8', data: '# Readme\n' }
    }
  }
}

function audienceFixture(overrides = {}) {
  return {
    user: { id: 'u1', name: 'Alice', role: 'user' },
    teams: [{ id: 't1', name: '产品团队' }],
    capabilities: { botScopes: ['enterprise', 'team'] },
    ...overrides
  }
}

function runtimeWith(exportTemplate) {
  return {
    exportTemplate: exportTemplate ?? vi.fn(async () => exportedFixture())
  }
}

function publishedBotFixture() {
  return {
    id: 'e9',
    packageId: 'sales-bot',
    title: '销售 Bot',
    version: '1.2.0',
    sourceType: 'team',
    teamId: 't1'
  }
}

function apiWith(overrides = {}) {
  return {
    audience: vi.fn(async () => audienceFixture()),
    publish: vi.fn(async () => ({ bot: publishedBotFixture(), version: '1.2.0' })),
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
    await Promise.resolve()
  })
}

function findExactButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim() === text)
}

function dialogProps(overrides = {}) {
  const bot = botFixture()
  return {
    open: true,
    bot,
    existing: null,
    bots: [bot],
    runtime: runtimeWith(),
    api: apiWith(),
    locale: fakeLocale('zh'),
    t: zhT,
    onClose: vi.fn(),
    onPublished: vi.fn(),
    ...overrides
  }
}

async function renderDialog(props) {
  await renderElement(React.createElement(BotPublishDialog, props))
}

function readyForForm() {
  return Boolean(
    container.querySelector('[data-publish-preview]')
    && container.querySelector('[data-publish-field="title"]')
    && container.querySelector('[data-publish-field="scope"]')
    && container.querySelector('[data-publish-field="scope"]').value !== ''
  )
}

describe('BotPublishDialog', () => {
  it('non_admin_limited_to_team_scope', async () => {
    const api = apiWith()
    const props = dialogProps({ api })
    await renderDialog(props)
    expect(await waitFor(readyForForm)).toBe(true)

    const scopeSelect = container.querySelector('[data-publish-field="scope"]')
    expect(scopeSelect.value).toBe('team')
    expect(scopeSelect.disabled).toBe(true)
    expect([...scopeSelect.options].map(option => option.value)).toEqual(['team'])
    const scopeField = container.querySelector('[data-publish-scope-field]')
    expect(scopeField.textContent).not.toContain(zhT('publish.scopeEnterprise'))

    const teamSelect = container.querySelector('[data-publish-field="teamId"]')
    expect(teamSelect).toBeTruthy()
    await selectValue(teamSelect, 't1')

    const preview = container.querySelector('[data-publish-preview]')
    expect(preview.textContent).toContain(zhT('publish.previewSkills', { count: 2 }))
    expect(preview.textContent).toContain(zhT('publish.previewConnectors', { count: 1 }))
    expect(preview.textContent).toContain(zhT('publish.previewTasks', { count: 2 }))
    expect(preview.textContent).toContain(zhT('publish.previewWorkdir', { count: 3 }))

    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => api.publish.mock.calls.length > 0)).toBe(true)
    const payload = api.publish.mock.calls[0][0]
    expect(payload.template).toEqual(exportedFixture())
    expect(payload.meta).toEqual({
      packageId: 'sales-bot',
      version: '1.2.0',
      scope: 'team',
      teamId: 't1',
      title: '销售 Bot',
      descriptionZh: '一个销售助手',
      descriptionEn: '',
      category: 'sales',
      license: 'Apache-2.0'
    })
    expect(await waitFor(() => props.onPublished.mock.calls.length > 0)).toBe(true)
    expect(props.onPublished).toHaveBeenCalledWith({
      bot: publishedBotFixture(),
      version: '1.2.0',
      scope: 'team'
    })
    expect(props.onClose).toHaveBeenCalled()

    await clearView()
    const noTeamsApi = apiWith({ audience: vi.fn(async () => audienceFixture({ teams: [] })) })
    await renderDialog(dialogProps({ api: noTeamsApi }))
    expect(await waitFor(() => container.querySelector('[data-publish-preview]') && container.querySelector('[data-publish-no-teams]'))).toBe(true)
    expect(container.querySelector('[data-publish-no-teams]').textContent).toContain(zhT('publish.noTeams'))
    expect(container.querySelector('[data-publish-field="teamId"]')).toBeNull()
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(true)
  })

  it('admin_can_publish_to_enterprise', async () => {
    const api = apiWith({
      audience: vi.fn(async () => audienceFixture({ user: { id: 'u1', name: 'Admin', role: 'admin' } }))
    })
    const props = dialogProps({ api })
    await renderDialog(props)
    expect(await waitFor(readyForForm)).toBe(true)

    const scopeSelect = container.querySelector('[data-publish-field="scope"]')
    expect(scopeSelect.disabled).toBe(false)
    const values = [...scopeSelect.options].map(option => option.value)
    expect(values).toContain('enterprise')
    expect(values).toContain('team')

    await selectValue(scopeSelect, 'enterprise')
    expect(container.querySelector('[data-publish-field="teamId"]')).toBeNull()
    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => api.publish.mock.calls.length > 0)).toBe(true)
    const payload = api.publish.mock.calls[0][0]
    expect(payload.meta.scope).toBe('enterprise')
    expect(Object.prototype.hasOwnProperty.call(payload.meta, 'teamId')).toBe(false)
    expect(payload.meta.packageId).toBe('sales-bot')
    expect(payload.meta.version).toBe('1.2.0')
  })

  it('exports_before_submit_and_sends_manifest_fields', async () => {
    const runtime = runtimeWith()
    const api = apiWith()
    const props = dialogProps({ runtime, api })
    await renderDialog(props)
    expect(runtime.exportTemplate).toHaveBeenCalledWith('b1', { packageId: 'b1-bot', version: '0.1.0' })
    expect(await waitFor(readyForForm)).toBe(true)

    expect(container.querySelector('[data-publish-field="title"]').value).toBe('销售 Bot')
    expect(container.querySelector('[data-publish-field="descriptionZh"]').value).toBe('一个销售助手')
    expect(container.querySelector('[data-publish-field="version"]').value).toBe('1.2.0')
    expect(container.querySelector('[data-publish-field="license"]').value).toBe('Apache-2.0')
    expect(container.querySelector('[data-publish-field="category"]').value).toBe('sales')

    await changeValue(container.querySelector('[data-publish-field="descriptionEn"]'), 'Sales helper')
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')

    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => api.publish.mock.calls.length > 0)).toBe(true)
    const payload = api.publish.mock.calls[0][0]
    expect(payload.template).toEqual(exportedFixture())
    expect(payload.meta).toEqual({
      packageId: 'sales-bot',
      version: '1.2.0',
      scope: 'team',
      teamId: 't1',
      title: '销售 Bot',
      descriptionZh: '一个销售助手',
      descriptionEn: 'Sales helper',
      category: 'sales',
      license: 'Apache-2.0'
    })
    expect(await waitFor(() => props.onPublished.mock.calls.length > 0)).toBe(true)
    expect(props.onPublished.mock.calls[0][0]).toEqual({
      bot: publishedBotFixture(),
      version: '1.2.0',
      scope: 'team'
    })
    expect(props.onClose).toHaveBeenCalled()
  })

  it('new_version_prefills_existing_entry', async () => {
    const existing = {
      id: 'm1',
      packageId: 'sales-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '销售 Bot 旧版',
      descriptionZh: '旧简介',
      descriptionEn: 'Old description',
      category: 'sales',
      license: 'Apache-2.0',
      version: '1.2.0',
      status: 'active',
      latestVersion: '1.2.0',
      owner: 'Alice',
      mine: true
    }
    const runtime = runtimeWith()
    const api = apiWith({
      audience: vi.fn(async () => audienceFixture({ user: { id: 'u1', name: 'Admin', role: 'admin' } }))
    })
    const props = dialogProps({ existing, runtime, api })
    await renderDialog(props)
    expect(runtime.exportTemplate).toHaveBeenCalledWith('b1', { packageId: 'sales-bot', version: '1.2.1' })
    expect(await waitFor(() => readyForForm() && container.querySelector('[data-publish-field="version"]').value === '1.2.1')).toBe(true)

    expect(container.querySelector('[data-publish-field="title"]').value).toBe('销售 Bot 旧版')
    expect(container.querySelector('[data-publish-field="scope"]').value).toBe('team')
    expect(container.querySelector('[data-publish-field="teamId"]').value).toBe('t1')

    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => api.publish.mock.calls.length > 0)).toBe(true)
    const payload = api.publish.mock.calls[0][0]
    expect(payload.template).toEqual(exportedFixture())
    expect(payload.meta).toMatchObject({
      packageId: 'sales-bot',
      version: '1.2.1',
      scope: 'team',
      teamId: 't1',
      title: '销售 Bot 旧版'
    })
    expect(await waitFor(() => props.onPublished.mock.calls.length > 0)).toBe(true)
    expect(props.onPublished.mock.calls[0][0]).toEqual({
      bot: publishedBotFixture(),
      version: '1.2.0',
      scope: 'team'
    })
  })

  it('errors_and_sensitive_notice', async () => {
    let attempts = 0
    const exportTemplate = vi.fn(async () => {
      attempts += 1
      if (attempts === 1) throw new Error('boom')
      return exportedFixture()
    })
    const api = apiWith()
    await renderDialog(dialogProps({ runtime: runtimeWith(exportTemplate), api }))

    expect(container.querySelector('[data-publish-excluded]').textContent).toContain(zhT('publish.excludedNote'))
    expect(await waitFor(() => container.querySelector('[data-publish-error]'))).toBe(true)
    expect(container.querySelector('[data-publish-excluded]')).toBeTruthy()
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(true)
    expect(container.querySelector('[data-publish-export-retry]')).toBeTruthy()

    await click(container.querySelector('[data-publish-export-retry]'))
    expect(await waitFor(() => container.querySelector('[data-publish-preview]') && !container.querySelector('[data-publish-error]'))).toBe(true)
    expect(exportTemplate).toHaveBeenCalledTimes(2)

    await clearView()
    const conflictApi = apiWith({
      publish: vi.fn(async () => {
        throw new BotsApiError('版本号已存在', 409)
      })
    })
    await renderDialog(dialogProps({ api: conflictApi }))
    expect(await waitFor(readyForForm)).toBe(true)
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')
    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => container.querySelector('[data-publish-error]'))).toBe(true)
    expect(container.querySelector('[data-publish-error]').textContent).toContain('版本号已存在')
    expect(container.querySelector('[data-publish-excluded]')).toBeTruthy()

    await clearView()
    const forbiddenApi = apiWith({
      publish: vi.fn(async () => {
        const error = new BotsApiError('', 403)
        error.detail = '没有权限发布到企业目录'
        throw error
      }),
      audience: vi.fn(async () => audienceFixture({ user: { id: 'u1', name: 'Admin', role: 'admin' } }))
    })
    await renderDialog(dialogProps({ api: forbiddenApi }))
    expect(await waitFor(readyForForm)).toBe(true)
    await selectValue(container.querySelector('[data-publish-field="scope"]'), 'enterprise')
    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => container.querySelector('[data-publish-error]'))).toBe(true)
    expect(container.querySelector('[data-publish-error]').textContent).toContain('没有权限发布到企业目录')

    await clearView()
    const unauthorizedApi = apiWith({
      publish: vi.fn(async () => {
        throw new BotsApiError('unauthorized', 401)
      })
    })
    await renderDialog(dialogProps({ api: unauthorizedApi }))
    expect(await waitFor(readyForForm)).toBe(true)
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')
    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => container.querySelector('[data-publish-error]'))).toBe(true)
    expect(container.querySelector('[data-publish-error]').textContent).toContain(zhT('error.relogin'))
    expect(container.querySelector('[data-publish-excluded]')).toBeTruthy()
  })

  it('home_share_opens_publish_dialog_and_refreshes_after_publish', async () => {
    const bot = botFixture()
    const store = createFakeStore(snapshotFixture({ bots: [bot] }))
    const runtime = {
      avatar: vi.fn(async () => null),
      exportTemplate: vi.fn(async () => exportedFixture()),
      linkSession: vi.fn(async () => ({}))
    }
    const api = apiWith()
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: {},
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await flush()
    const card = container.querySelector('[data-bot-card="b1"]')
    expect(card).toBeTruthy()
    await click(findExactButton(card, zhT('home.share')))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') && container.querySelector('[data-publish-preview]'))).toBe(true)
    expect(runtime.exportTemplate).toHaveBeenCalledWith('b1', { packageId: 'b1-bot', version: '0.1.0' })
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')
    await click(container.querySelector('[data-publish-submit]'))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') === null)).toBe(true)
    expect(api.publish).toHaveBeenCalledTimes(1)
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
    const notice = container.querySelector('[data-bot-create-notice]')
    expect(notice).toBeTruthy()
    expect(notice.textContent).toContain(zhT('publish.published', {
      version: '1.2.0',
      scope: zhT('publish.publishedScopeTeam')
    }))
  })

  it('market_publish_new_version_picks_local_bot_then_opens_dialog', async () => {
    const bot = botFixture()
    const entry = {
      id: 'm1',
      packageId: 'sales-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '销售 Bot 旧版',
      descriptionZh: '旧简介',
      descriptionEn: 'Old description',
      category: 'sales',
      license: 'Apache-2.0',
      version: '1.2.0',
      status: 'active',
      latestVersion: '1.2.0',
      owner: 'Alice',
      mine: true
    }
    const store = createFakeStore(snapshotFixture({ bots: [bot] }))
    const api = apiWith({
      manage: vi.fn(async scope => ({ bots: scope === 'mine' ? [entry] : [] })),
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' }))
    })
    const runtime = {
      avatar: vi.fn(async () => null),
      exportTemplate: vi.fn(async () => exportedFixture()),
      linkSession: vi.fn(async () => ({}))
    }
    const layout = { selectPanel: vi.fn() }
    await renderElement(React.createElement(BotMarketShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      layout
    }))
    await flush()
    await click(container.querySelector('[data-market-tab="mine"]'))
    expect(await waitFor(() => container.querySelector('[data-market-manage-row="m1"]'))).toBe(true)
    const row = container.querySelector('[data-market-manage-row="m1"]')
    await click(findExactButton(row, zhT('market.publishNewVersion')))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish-picker"]'))).toBe(true)
    const picker = container.querySelector('[data-bot-dialog="publish-picker"]')
    const select = picker.querySelector('[data-publish-picker-select]')
    expect(select).toBeTruthy()
    expect([...select.options].map(option => option.value)).toContain('b1')
    await selectValue(select, 'b1')
    await click(picker.querySelector('[data-publish-picker-next]'))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') && container.querySelector('[data-publish-preview]'))).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-publish-field="version"]')?.value === '1.2.1')).toBe(true)
    expect(runtime.exportTemplate).toHaveBeenCalledWith('b1', { packageId: 'sales-bot', version: '1.2.1' })
    expect(container.querySelector('[data-publish-field="title"]').value).toBe('销售 Bot 旧版')
    expect(container.querySelector('[data-publish-field="scope"]').value).toBe('team')
    expect(container.querySelector('[data-publish-field="teamId"]').value).toBe('t1')
  })

  it('market_publish_new_version_refreshes_manage_row_and_versions', async () => {
    const bot = botFixture()
    const baseEntry = {
      id: 'm1',
      packageId: 'sales-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '销售 Bot 旧版',
      descriptionZh: '旧简介',
      descriptionEn: 'Old description',
      category: 'sales',
      license: 'Apache-2.0',
      version: '1.2.0',
      latestVersion: '1.2.0',
      status: 'active',
      owner: 'Alice',
      mine: true
    }
    const updatedEntry = { ...baseEntry, version: '1.2.1', latestVersion: '1.2.1' }
    let published = false
    const manage = vi.fn(async scope => ({ bots: scope === 'mine' ? [published ? updatedEntry : baseEntry] : [] }))
    const versions = vi.fn(async () => ({
      versions: published
        ? [{ version: '1.2.1', latest: true }, { version: '1.2.0', latest: false }]
        : [{ version: '1.2.0', latest: true }]
    }))
    const store = createFakeStore(snapshotFixture({ bots: [bot] }))
    const api = apiWith({
      manage,
      versions,
      publish: vi.fn(async () => {
        published = true
        return { bot: updatedEntry, version: '1.2.1' }
      }),
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' }))
    })
    const runtime = {
      avatar: vi.fn(async () => null),
      exportTemplate: vi.fn(async () => exportedFixture()),
      linkSession: vi.fn(async () => ({}))
    }
    await renderElement(React.createElement(BotMarketShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      layout: { selectPanel: vi.fn() }
    }))
    await flush()
    await click(container.querySelector('[data-market-tab="mine"]'))
    expect(await waitFor(() => container.querySelector('[data-market-manage-row="m1"]'))).toBe(true)
    expect(container.querySelector('[data-market-manage-row="m1"]').textContent).toContain(zhT('market.latestVersion', { version: '1.2.0' }))
    await click(container.querySelector('[data-market-versions-toggle="m1"]'))
    expect(await waitFor(() => container.querySelector('[data-market-versions="m1"] [data-market-version="1.2.0"]'))).toBe(true)
    expect(versions).toHaveBeenCalledTimes(1)
    expect(manage).toHaveBeenCalledTimes(1)

    await click(findExactButton(container.querySelector('[data-market-manage-row="m1"]'), zhT('market.publishNewVersion')))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish-picker"]'))).toBe(true)
    await click(container.querySelector('[data-publish-picker-next]'))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') && container.querySelector('[data-publish-preview]'))).toBe(true)
    expect(await waitFor(() => {
      const submit = container.querySelector('[data-publish-submit]')
      return container.querySelector('[data-publish-field="version"]')?.value === '1.2.1' && submit && !submit.disabled
    })).toBe(true)
    await click(container.querySelector('[data-publish-submit]'))

    expect(await waitFor(() => {
      const row = container.querySelector('[data-market-manage-row="m1"]')
      const versionsBox = container.querySelector('[data-market-versions="m1"]')
      return Boolean(
        row
        && row.textContent.includes(zhT('market.latestVersion', { version: '1.2.1' }))
        && versionsBox
        && versionsBox.querySelector('[data-market-version="1.2.1"]')
      )
    })).toBe(true)
    expect(container.querySelector('[data-bot-dialog="publish"]')).toBeNull()
    expect(container.querySelector('[data-market-manage-row="m1"]').textContent).not.toContain(zhT('market.latestVersion', { version: '1.2.0' }))
    expect(container.querySelector('[data-market-versions="m1"]').querySelector('[data-market-version="1.2.0"]')).toBeTruthy()
    expect(manage.mock.calls.length).toBeGreaterThanOrEqual(2)
    expect(versions.mock.calls.length).toBeGreaterThanOrEqual(2)
  })

  it('existing_fallbacks_and_stale_team_handling', async () => {
    const existing = {
      id: 'm1',
      packageId: 'sales-bot',
      sourceType: 'team',
      teamId: 't-gone',
      teamName: '旧团队',
      title: '旧标题',
      descriptionZh: '旧中文简介',
      descriptionEn: 'Old description',
      category: 'sales',
      license: 'Apache-2.0',
      version: '1.2.0'
    }
    const fallbackExport = exportedFixture({
      manifest: { description: '', category: 'other', license: 'Internal' }
    })
    const runtime = runtimeWith(vi.fn(async () => fallbackExport))
    const api = apiWith()
    await renderDialog(dialogProps({ existing, runtime, api }))
    expect(await waitFor(readyForForm)).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-publish-field="teamId"]')?.value === '')).toBe(true)
    expect(container.querySelector('[data-publish-field="descriptionZh"]').value).toBe('旧中文简介')
    expect(container.querySelector('[data-publish-field="category"]').value).toBe('sales')
    expect(container.querySelector('[data-publish-field="license"]').value).toBe('Apache-2.0')
    const teamSelect = container.querySelector('[data-publish-field="teamId"]')
    expect([...teamSelect.options].map(option => option.value)).not.toContain('t-gone')
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(true)
    await selectValue(teamSelect, 't1')
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(false)

    await clearView()
    const adminApi = apiWith({
      audience: vi.fn(async () => audienceFixture({ user: { id: 'u1', name: 'Admin', role: 'admin' } }))
    })
    await renderDialog(dialogProps({ existing, runtime, api: adminApi }))
    expect(await waitFor(() => readyForForm() && container.querySelector('[data-publish-field="teamId"]')?.value === 't-gone')).toBe(true)
    expect([...container.querySelector('[data-publish-field="teamId"]').options].map(option => option.value)).toContain('t-gone')
  })

  it('uses_contract_categories_when_catalog_has_none', async () => {
    expect(DEFAULT_CATEGORIES.map(category => category.id)).toEqual([
      'general',
      'office',
      'data',
      'design',
      'development',
      'sales',
      'finance',
      'hr',
      'other'
    ])
    await renderDialog(dialogProps({ categories: null }))
    expect(await waitFor(readyForForm)).toBe(true)
    const options = [...container.querySelector('[data-publish-field="category"]').options].map(option => option.value)
    expect(options).toEqual(['', ...DEFAULT_CATEGORIES.map(category => category.id)])
  })

  it('validates_lengths_with_utf16_units_and_requires_export_files', async () => {
    const props = dialogProps()
    await renderDialog(props)
    expect(await waitFor(readyForForm)).toBe(true)
    const titleInput = container.querySelector('[data-publish-field="title"]')
    await changeValue(titleInput, '😀'.repeat(50))
    expect(container.querySelector('[data-publish-field-error="title"]')).toBeTruthy()
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(true)
    await changeValue(titleInput, '😀'.repeat(40))
    expect(container.querySelector('[data-publish-field-error="title"]')).toBeNull()
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(false)

    await clearView()
    const badFilesRuntime = runtimeWith(vi.fn(async () => ({ manifest: manifestFixture(), files: null })))
    await renderDialog(dialogProps({ runtime: badFilesRuntime }))
    expect(await waitFor(() => container.querySelector('[data-publish-error]'))).toBe(true)
    expect(container.querySelector('[data-publish-preview]')).toBeNull()
    expect(container.querySelector('[data-publish-submit]').disabled).toBe(true)
    expect(container.querySelector('[data-publish-export-retry]')).toBeTruthy()
    expect(container.querySelector('[data-publish-excluded]')).toBeTruthy()
  })
})

describe('BotPublishTargetPicker', () => {
  it('shows an empty state when there are no local bots', async () => {
    const props = {
      open: true,
      bots: [],
      existing: null,
      locale: fakeLocale('zh'),
      t: zhT,
      onClose: vi.fn(),
      onSelect: vi.fn()
    }
    await renderElement(React.createElement(BotPublishTargetPicker, props))
    const picking = container.querySelector('[data-bot-dialog="publish-picker"]')
    expect(picking).toBeTruthy()
    expect(picking.textContent).toContain(zhT('publish.noLocalBots'))
    expect(container.querySelector('[data-publish-picker-select]')).toBeNull()
    expect(container.querySelector('[data-publish-picker-next]').disabled).toBe(true)
  })
})