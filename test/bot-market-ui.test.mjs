import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it (the market tests type into the search input).
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { BotMarketPage } from '../packages/pengbao-desktop-bots/src/bot-market.jsx'
import { BotMarketShell } from '../packages/pengbao-desktop-bots/src/index.jsx'
import { createBotModeService } from '../packages/pengbao-desktop-bots/src/bot-mode.js'
import { createImagegenBridge } from '../packages/pengbao-desktop-bots/src/imagegen-bridge.js'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotsApiError } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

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

function snapshotFixture({ bots = [], entries = [], categories = [], bindings = {}, catalog = {} } = {}) {
  return {
    bots: {
      status: 'ready',
      value: { revision: 1, mainBotId: bots[0]?.id ?? null, mainBotIds: [], bots, work: { bots: {}, approvals: [] } }
    },
    catalog: { status: 'ready', entries, categories, stale: false, ...catalog },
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

function catalogEntry(overrides = {}) {
  return {
    id: 'e1',
    packageId: 'sales-bot',
    sourceType: 'enterprise',
    teamId: '',
    teamName: '',
    owner: 'Alice',
    title: '销售 Bot',
    descriptionZh: '销售简介',
    descriptionEn: 'Sales description',
    category: 'sales',
    license: 'Internal',
    version: '1.0.0',
    minDesktopVersion: '0.0.0',
    summary: { skills: 2, connectors: 1, tasks: 1, workdirInit: 1 },
    updatedAt: '2026-12-24T00:00:00Z',
    ...overrides
  }
}

function manageEntry(overrides = {}) {
  const base = catalogEntry({
    id: 'm1',
    title: '销售 Bot',
    version: '1.2.0',
    latestVersion: '1.2.0',
    status: 'active',
    statusReason: '',
    ownerId: 'u1',
    ...overrides
  })
  return base
}

function defaultApi(overrides = {}) {
  return {
    audience: vi.fn(async () => ({
      user: { id: 'u1', name: 'Alice', role: 'user' },
      teams: [{ id: 't1', name: '产品团队' }],
      capabilities: { botScopes: ['team'] }
    })),
    manage: vi.fn(async () => ({ bots: [] })),
    versions: vi.fn(async () => ({ versions: [] })),
    withdraw: vi.fn(async () => ({})),
    setStatus: vi.fn(async () => ({})),
    deleteVersion: vi.fn(async () => ({ deleted: true })),
    iconUrl: vi.fn((id, version) => `/api/desktop-bots/icon?id=${id}&version=${version}`),
    ...overrides
  }
}

let dom
let root
let container
let previousWindow
let previousDocument
let previousAct
let services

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
  services = []
})

afterEach(async () => {
  if (root) {
    await act(async () => {
      root.unmount()
    })
    root = null
  }
  for (const service of services) {
    try {
      service.dispose()
    } catch {
      // Already disposed.
    }
  }
  services = []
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

async function waitFor(predicate, attempts = 30) {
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

async function renderPage(props) {
  await renderElement(React.createElement(BotMarketPage, props))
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

function setNativeValue(element, value) {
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
    setNativeValue(element, value)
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

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key)
  }
}

function exportFixture(overrides = {}) {
  const manifest = {
    schemaVersion: 1,
    id: 'b1-bot',
    version: '0.1.0',
    name: '鹏宝',
    role: '主理 Bot',
    description: '一个销售助手',
    identityPrompt: '你是销售助手',
    avatar: null,
    skills: [],
    connectors: [],
    tasks: [],
    workdirInit: [],
    license: 'Internal',
    category: 'general',
    minDesktopVersion: '0.0.0',
    ...overrides
  }
  return {
    manifest,
    files: {
      'workdir/README.md': { encoding: 'utf8', data: '# Readme\n' }
    }
  }
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

function findExactButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim() === text)
}

function pageProps(overrides = {}) {
  return {
    store: createFakeStore(snapshotFixture()),
    api: defaultApi(),
    sessions: fakeSessions(),
    ui: {},
    locale: fakeLocale('zh'),
    t: zhT,
    onOpenCreate: vi.fn(),
    onOpenPublish: vi.fn(),
    onBackHome: vi.fn(),
    ...overrides
  }
}

function cardIds() {
  return [...container.querySelectorAll('[data-market-card]')].map(card => card.getAttribute('data-market-card'))
}

describe('bot market page', () => {
  it('renders_tabs_cards_and_filters', async () => {
    const enterprise = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      sourceType: 'enterprise',
      teamName: '',
      title: '销售 Bot',
      descriptionZh: '销售简介',
      descriptionEn: 'Sales description',
      owner: 'Alice',
      version: '1.0.0',
      category: 'sales',
      summary: { skills: 2, connectors: 1 }
    })
    const team = catalogEntry({
      id: 'e2',
      packageId: 'team-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '团队 Bot',
      descriptionZh: '团队简介',
      descriptionEn: 'Team description',
      owner: 'Bob',
      version: '2.1.0',
      category: 'design',
      summary: { skills: 1, connectors: 0 }
    })
    const categories = [
      { id: 'sales', name: { zh: '销售', en: 'Sales' } },
      { id: 'design', name: { zh: '设计', en: 'Design' } }
    ]
    const store = createFakeStore(snapshotFixture({ entries: [enterprise, team], categories }))
    const api = defaultApi()
    const onOpenCreate = vi.fn()
    const onOpenPublish = vi.fn()
    const onBackHome = vi.fn()
    await renderPage(pageProps({ store, api, onOpenCreate, onOpenPublish, onBackHome }))
    await flush()

    expect(api.audience).toHaveBeenCalledTimes(1)
    const tabs = [...container.querySelectorAll('[role="tab"]')].map(tab => (tab.textContent || '').trim())
    expect(tabs).toEqual([zhT('market.tabAll'), zhT('market.tabEnterprise'), zhT('market.tabTeam'), zhT('market.tabMine')])
    expect(container.querySelector('[data-market-tab="admin"]')).toBeNull()
    expect(findExactButton(container, zhT('market.tabAdmin'))).toBeUndefined()

    expect(cardIds()).toEqual(['e1', 'e2'])
    const enterpriseCard = container.querySelector('[data-market-card="e1"]')
    expect(enterpriseCard.textContent).toContain('销售 Bot')
    expect(enterpriseCard.textContent).toContain('销售简介')
    expect(enterpriseCard.textContent).toContain(zhT('market.sourceEnterprise'))
    expect(enterpriseCard.textContent).toContain('Alice')
    expect(enterpriseCard.textContent).toContain('v1.0.0')
    expect(enterpriseCard.textContent).toContain('2 个技能')
    expect(enterpriseCard.textContent).toContain('1 个连接器')
    const teamCard = container.querySelector('[data-market-card="e2"]')
    expect(teamCard.textContent).toContain(`团队 · 产品团队`)
    expect(teamCard.textContent).toContain('团队简介')
    expect(teamCard.textContent).toContain('1 个技能')
    expect(teamCard.textContent).toContain('0 个连接器')

    // Source tabs filter enterprise and team entries.
    await click(container.querySelector('[data-market-tab="enterprise"]'))
    expect(cardIds()).toEqual(['e1'])
    await click(container.querySelector('[data-market-tab="team"]'))
    expect(cardIds()).toEqual(['e2'])
    await click(container.querySelector('[data-market-tab="all"]'))
    expect(cardIds()).toEqual(['e1', 'e2'])

    // Search filters cards by title/description/owner.
    const search = container.querySelector('[data-market-search]')
    await changeValue(search, '团队')
    expect(cardIds()).toEqual(['e2'])
    await changeValue(search, '')
    expect(cardIds()).toEqual(['e1', 'e2'])

    // Category chips filter cards.
    await click(container.querySelector('[data-market-category="design"]'))
    expect(cardIds()).toEqual(['e2'])
    await click(container.querySelector('[data-market-category="all"]'))
    expect(cardIds()).toEqual(['e1', 'e2'])

    // Detail modal shows catalog summary and the credentials placeholder.
    const enterpriseCardAfterFilters = container.querySelector('[data-market-card="e1"]')
    await click(findExactButton(enterpriseCardAfterFilters, zhT('market.detail')))
    const detail = container.querySelector('[data-market-detail]')
    expect(detail).toBeTruthy()
    expect(detail.textContent).toContain('销售 Bot')
    expect(detail.textContent).toContain('2 个技能')
    expect(detail.textContent).toContain('1 个连接器')
    expect(detail.textContent).toContain(zhT('create.detailAfterCreate'))
    await click(findExactButton(detail, zhT('market.create')))
    expect(onOpenCreate).toHaveBeenCalledWith('market', enterprise)
    expect(container.querySelector('[data-market-detail]')).toBeNull()

    // Card create and header actions. Creating a Bot lives only in the DS Bot
    // sidebar; the market header publishes local Bots instead.
    await click(findExactButton(enterpriseCardAfterFilters, zhT('market.create')))
    expect(onOpenCreate).toHaveBeenCalledWith('market', enterprise)
    expect(container.querySelector('[data-market-new-bot]')).toBeNull()
    expect(findExactButton(container, zhT('market.newBot'))).toBeUndefined()
    await click(container.querySelector('[data-market-publish]'))
    expect(onOpenPublish).toHaveBeenCalledTimes(1)
    expect(onOpenPublish).toHaveBeenCalledWith()
    await click(findExactButton(container, zhT('common.refresh')))
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
    await click(findExactButton(container, zhT('market.backHome')))
    expect(onBackHome).toHaveBeenCalledTimes(1)

    // Empty catalog.
    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, catalog: { status: 'ready', entries: [], categories: [], stale: false } }))
    })
    expect(container.textContent).toContain(zhT('market.empty'))

    // Catalog error shows retry and reloads the catalog.
    await act(async () => {
      store.setSnapshot(prev => ({ ...prev, catalog: { status: 'error', entries: [], categories: [], stale: false, error: '网络错误' } }))
    })
    expect(container.textContent).toContain(zhT('error.failed'))
    expect(container.textContent).not.toContain('网络错误')
    const retriesBefore = store.refreshCatalog.mock.calls.length
    await click(findExactButton(container, zhT('common.retry')))
    expect(store.refreshCatalog.mock.calls.length).toBe(retriesBefore + 1)
    expect(store.refreshCatalog).toHaveBeenLastCalledWith({ force: true })
  })

  it('update_badge_from_bindings', async () => {
    const updatable = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      title: '可更新 Bot',
      version: '1.1.0',
      category: 'sales'
    })
    const sameVersion = catalogEntry({
      id: 'e2',
      packageId: 'same-bot',
      title: '同版 Bot',
      version: '1.0.0',
      category: 'sales'
    })
    const localNewer = catalogEntry({
      id: 'e3',
      packageId: 'newer-bot',
      title: '本地较新 Bot',
      version: '1.0.0',
      category: 'sales'
    })
    const store = createFakeStore(snapshotFixture({
      entries: [updatable, sameVersion, localNewer],
      categories: [{ id: 'sales', name: { zh: '销售', en: 'Sales' } }],
      bindings: {
        b1: { packageId: 'sales-bot', version: '1.0.0' },
        b2: { packageId: 'same-bot', version: '1.0.0' },
        b3: { packageId: 'newer-bot', version: '1.2.0' }
      }
    }))
    await renderPage(pageProps({ store }))
    await flush()

    const updatableCard = container.querySelector('[data-market-card="e1"]')
    expect(updatableCard.querySelector('[data-market-updatable]')).toBeTruthy()
    expect(updatableCard.textContent).toContain(zhT('market.updatable'))
    const sameCard = container.querySelector('[data-market-card="e2"]')
    expect(sameCard.querySelector('[data-market-updatable]')).toBeNull()
    expect(sameCard.textContent).not.toContain(zhT('market.updatable'))
    const newerCard = container.querySelector('[data-market-card="e3"]')
    expect(newerCard.querySelector('[data-market-updatable]')).toBeNull()
    expect(newerCard.textContent).not.toContain(zhT('market.updatable'))
  })

  it('manage_mine_actions', async () => {
    const active = manageEntry({
      id: 'm1',
      packageId: 'sales-bot',
      title: '销售 Bot',
      status: 'active',
      version: '1.2.0',
      latestVersion: '1.2.0'
    })
    const withdrawn = manageEntry({
      id: 'm2',
      packageId: 'old-bot',
      title: '旧版 Bot',
      status: 'withdrawn',
      statusReason: '暂停维护',
      version: '1.0.0',
      latestVersion: '1.0.0'
    })
    const onOpenPublish = vi.fn()
    const api = defaultApi({
      manage: vi.fn(async scope => (scope === 'mine' ? { bots: [active, withdrawn] } : { bots: [] })),
      versions: vi.fn(async () => ({
        versions: [
          { version: '1.2.0', latest: true },
          { version: '1.0.0', latest: false }
        ]
      })),
      withdraw: vi.fn(async () => ({ bot: { ...active, status: 'withdrawn' } })),
      deleteVersion: vi.fn(async () => ({ deleted: true }))
    })
    const store = createFakeStore(snapshotFixture())
    await renderPage(pageProps({ store, api, onOpenPublish }))
    await flush()

    await click(container.querySelector('[data-market-tab="mine"]'))
    expect(api.manage).toHaveBeenCalledWith('mine')
    await flush()
    expect(container.querySelectorAll('[data-market-manage-row]')).toHaveLength(2)

    const activeRow = container.querySelector('[data-market-manage-row="m1"]')
    expect(activeRow.textContent).toContain(zhT('market.statusActive'))
    expect(activeRow.querySelector('[data-market-status="active"]')).toBeTruthy()
    expect(activeRow.textContent).toContain('v1.2.0')
    const withdrawnRow = container.querySelector('[data-market-manage-row="m2"]')
    expect(withdrawnRow.textContent).toContain(zhT('market.statusWithdrawn'))
    expect(withdrawnRow.querySelector('[data-market-status="withdrawn"]')).toBeTruthy()
    expect(withdrawnRow.textContent).toContain('暂停维护')

    // Withdraw confirms, calls api.withdraw({id, reason}), then reloads manage and catalog.
    await click(findExactButton(activeRow, zhT('market.withdraw')))
    expect(dom.window.confirm).toHaveBeenCalledTimes(1)
    expect(api.withdraw).toHaveBeenCalledWith({ id: 'm1', reason: undefined })
    await flush()
    expect(api.manage.mock.calls.filter(call => call[0] === 'mine').length).toBe(2)
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })

    // Versions lazy-loads api.versions(id) and renders the version list.
    const rowAfterWithdraw = container.querySelector('[data-market-manage-row="m1"]')
    await click(rowAfterWithdraw.querySelector('[data-market-versions-toggle="m1"]'))
    expect(api.versions).toHaveBeenCalledWith('m1')
    await flush()
    const versionsPanel = container.querySelector('[data-market-versions="m1"]')
    expect(versionsPanel).toBeTruthy()
    expect(versionsPanel.textContent).toContain('v1.2.0')
    expect(versionsPanel.textContent).toContain('v1.0.0')

    // Delete version confirms, calls api.deleteVersion({id, version}), then reloads.
    await click(versionsPanel.querySelector('[data-market-delete-version="1.0.0"]'))
    expect(dom.window.confirm).toHaveBeenCalledTimes(2)
    expect(api.deleteVersion).toHaveBeenCalledWith({ id: 'm1', version: '1.0.0' })
    await flush()
    expect(api.manage.mock.calls.filter(call => call[0] === 'mine').length).toBe(3)

    // A withdrawn row can publish a new version through onOpenPublish(null, { entry }).
    const withdrawnAfter = container.querySelector('[data-market-manage-row="m2"]')
    await click(findExactButton(withdrawnAfter, zhT('market.publishNewVersion')))
    expect(onOpenPublish).toHaveBeenCalledWith(null, { entry: withdrawn })
  })

  it('admin_manage_tab_and_status', async () => {
    const active = manageEntry({
      id: 'a1',
      packageId: 'enterprise-bot',
      title: '企业 Bot',
      status: 'active',
      version: '2.0.0',
      latestVersion: '2.0.0'
    })
    const delisted = manageEntry({
      id: 'a2',
      packageId: 'delisted-bot',
      title: '下架 Bot',
      status: 'delisted',
      statusReason: '违规',
      version: '1.0.0',
      latestVersion: '1.0.0'
    })
    const api = defaultApi({
      audience: vi.fn(async () => ({
        user: { id: 'admin', name: 'Admin', role: 'admin' },
        teams: [],
        capabilities: { botScopes: ['enterprise', 'team'] }
      })),
      manage: vi.fn(async scope => (scope === 'all' ? { bots: [active, delisted] } : { bots: [] })),
      setStatus: vi.fn(async () => ({}))
    })
    const store = createFakeStore(snapshotFixture())
    await renderPage(pageProps({ store, api }))
    await waitFor(() => container.querySelector('[data-market-tab="admin"]') !== null)

    const adminTab = container.querySelector('[data-market-tab="admin"]')
    expect(adminTab).toBeTruthy()
    expect((adminTab.textContent || '').trim()).toBe(zhT('market.tabAdmin'))
    await click(adminTab)
    expect(api.manage).toHaveBeenCalledWith('all')
    await flush()

    const activeRow = container.querySelector('[data-market-manage-row="a1"]')
    expect(activeRow.querySelector('[data-market-status="active"]')).toBeTruthy()
    const delistedRow = container.querySelector('[data-market-manage-row="a2"]')
    expect(delistedRow.querySelector('[data-market-status="delisted"]')).toBeTruthy()
    expect(delistedRow.textContent).toContain('违规')

    await click(findExactButton(activeRow, zhT('market.delist')))
    expect(api.setStatus).toHaveBeenCalledWith({ id: 'a1', status: 'delisted', reason: undefined })
    await flush()
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
    expect(api.manage.mock.calls.filter(call => call[0] === 'all').length).toBe(2)

    const delistedRowAfter = container.querySelector('[data-market-manage-row="a2"]')
    await click(findExactButton(delistedRowAfter, zhT('market.restore')))
    expect(api.setStatus).toHaveBeenCalledWith({ id: 'a2', status: 'active', reason: undefined })
    await flush()
    expect(api.manage.mock.calls.filter(call => call[0] === 'all').length).toBe(3)

    // Non-admins never see the manage tab or call manage('all').
    await clearView()
    const userApi = defaultApi()
    await renderPage(pageProps({ store: createFakeStore(snapshotFixture()), api: userApi }))
    await flush()
    expect(container.querySelector('[data-market-tab="admin"]')).toBeNull()
    expect(userApi.manage.mock.calls.some(call => call[0] === 'all')).toBe(false)
    expect(userApi.manage).not.toHaveBeenCalled()
  })

  it('detail_fetches_manifest_on_demand_and_renders_manifest_details', async () => {
    const entry = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      title: '销售 Bot',
      version: '1.2.0',
      summary: { skills: 1, connectors: 1, tasks: 1, workdirInit: 2 },
      skills: undefined,
      connectors: undefined,
      tasks: undefined,
      workdirInit: undefined
    })
    const download = {
      entryId: 'e1',
      generationId: '1.2.0-abc123',
      manifest: {
        schemaVersion: 1,
        id: 'sales-bot',
        version: '1.2.0',
        name: '销售 Bot',
        skills: [{ name: 'weekly-report', description: '生成周报' }],
        connectors: [{
          id: 'slack',
          kind: 'connector',
          name: 'Slack',
          authKind: 'key',
          requiredSecrets: [{ name: 'SLACK_BOT_TOKEN', label: 'Slack Token', required: true }]
        }],
        tasks: [{ key: 'daily', title: '每日汇总', prompt: '汇总今天的线索', enabled: false }],
        workdirInit: [{ path: 'README.md' }, { path: 'notes.md' }]
      }
    }
    const api = defaultApi({ download: vi.fn(async () => download) })
    const store = createFakeStore(snapshotFixture({ entries: [entry] }))
    await renderPage(pageProps({ store, api }))
    await flush()

    await click(findExactButton(container.querySelector('[data-market-card="e1"]'), zhT('market.detail')))
    expect(await waitFor(() => container.querySelector('[data-market-skill="weekly-report"]') !== null)).toBe(true)
    expect(api.download).toHaveBeenCalledWith({ id: 'e1', version: '1.2.0' })

    const detail = container.querySelector('[data-market-detail]')
    expect(detail.textContent).toContain('weekly-report')
    expect(detail.textContent).toContain('生成周报')
    expect(detail.textContent).toContain('Slack')
    expect(detail.textContent).toContain('SLACK_BOT_TOKEN')
    const task = detail.querySelector('[data-market-task="daily"]')
    expect(task).toBeTruthy()
    expect(task.textContent).toContain('每日汇总')
    expect(task.textContent).toContain(zhT('create.tasksDefaultOff'))
    expect(detail.querySelector('[data-market-workdir-file="README.md"]')).toBeTruthy()
    expect(detail.querySelector('[data-market-workdir-file="notes.md"]')).toBeTruthy()

    // Reopening the same detail reuses the cached manifest.
    await click(findExactButton(detail, zhT('common.close')))
    await click(findExactButton(container.querySelector('[data-market-card="e1"]'), zhT('market.detail')))
    await flush()
    expect(container.querySelector('[data-market-skill="weekly-report"]')).toBeTruthy()
    expect(api.download).toHaveBeenCalledTimes(1)
  })

  it('detail_manifest_failure_falls_back_to_placeholder', async () => {
    const entry = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      title: '销售 Bot',
      summary: { skills: 2, connectors: 1, tasks: 1, workdirInit: 1 },
      skills: undefined,
      connectors: undefined,
      tasks: undefined,
      workdirInit: undefined
    })
    const api = defaultApi({ download: vi.fn(async () => { throw new Error('download failed') }) })
    const store = createFakeStore(snapshotFixture({ entries: [entry] }))
    await renderPage(pageProps({ store, api }))
    await flush()

    await click(findExactButton(container.querySelector('[data-market-card="e1"]'), zhT('market.detail')))
    expect(await waitFor(() => container.querySelector('[data-market-detail-placeholder="skills"]') !== null)).toBe(true)
    const detail = container.querySelector('[data-market-detail]')
    expect(detail.querySelector('[data-market-detail-placeholder="skills"]').textContent).toContain(zhT('create.detailAfterCreate'))
    expect(detail.querySelector('[data-market-detail-placeholder="connectors"]')).toBeTruthy()
    expect(detail.querySelector('[data-market-detail-placeholder="tasks"]')).toBeTruthy()
    expect(detail.querySelector('[data-market-detail-placeholder="workdir"]')).toBeTruthy()
  })

  it('delete_version_refreshes_versions_and_promotes_latest', async () => {
    const active = manageEntry({
      id: 'm1',
      packageId: 'sales-bot',
      title: '销售 Bot',
      status: 'active',
      version: '1.2.0',
      latestVersion: '1.2.0'
    })
    const versions = vi.fn()
      .mockResolvedValueOnce({
        versions: [
          { version: '1.2.0', latest: true },
          { version: '1.1.0', latest: false }
        ]
      })
      .mockResolvedValueOnce({
        versions: [{ version: '1.1.0', latest: true }]
      })
    const api = defaultApi({
      manage: vi.fn(async scope => (scope === 'mine' ? { bots: [active] } : { bots: [] })),
      versions,
      deleteVersion: vi.fn(async () => ({ deleted: true }))
    })
    await renderPage(pageProps({ store: createFakeStore(snapshotFixture()), api }))
    await flush()
    await click(container.querySelector('[data-market-tab="mine"]'))
    await flush()

    const row = container.querySelector('[data-market-manage-row="m1"]')
    await click(row.querySelector('[data-market-versions-toggle="m1"]'))
    await flush()
    const before = container.querySelector('[data-market-versions="m1"]')
    expect(before.querySelector('[data-market-version="1.2.0"] [data-market-latest]')).toBeTruthy()

    await click(before.querySelector('[data-market-delete-version="1.2.0"]'))
    expect(api.deleteVersion).toHaveBeenCalledWith({ id: 'm1', version: '1.2.0' })
    await waitFor(() => versions.mock.calls.length === 2)
    expect(versions).toHaveBeenNthCalledWith(1, 'm1')
    expect(versions).toHaveBeenNthCalledWith(2, 'm1')
    expect(await waitFor(() => {
      const panel = container.querySelector('[data-market-versions="m1"]')
      return panel !== null
        && panel.querySelector('[data-market-version="1.2.0"]') === null
        && panel.querySelector('[data-market-version="1.1.0"] [data-market-latest]') !== null
    })).toBe(true)
  })

  it('created_and_published_badges_on_cards_and_detail', async () => {
    const bound = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      title: '已安装 Bot',
      mine: false,
      summary: { skills: 0, connectors: 0, tasks: 0, workdirInit: 0 }
    })
    const mineEntry = catalogEntry({
      id: 'e2',
      packageId: 'mine-bot',
      title: '我的 Bot',
      mine: true,
      summary: { skills: 0, connectors: 0, tasks: 0, workdirInit: 0 }
    })
    const plain = catalogEntry({
      id: 'e3',
      packageId: 'plain-bot',
      title: '普通 Bot',
      mine: false,
      summary: { skills: 0, connectors: 0, tasks: 0, workdirInit: 0 }
    })
    const store = createFakeStore(snapshotFixture({
      entries: [bound, mineEntry, plain],
      bindings: {
        b1: { packageId: 'sales-bot', version: '1.0.0' },
        b2: { entryId: 'e2', version: '1.0.0' }
      }
    }))
    await renderPage(pageProps({ store }))
    await flush()

    const boundCard = container.querySelector('[data-market-card="e1"]')
    expect(boundCard.querySelector('[data-market-created]')).toBeTruthy()
    expect(boundCard.querySelector('[data-market-created]').textContent).toContain(zhT('market.created'))
    expect(boundCard.querySelector('[data-market-published]')).toBeNull()

    const mineCard = container.querySelector('[data-market-card="e2"]')
    expect(mineCard.querySelector('[data-market-created]')).toBeTruthy()
    expect(mineCard.querySelector('[data-market-published]')).toBeTruthy()
    expect(mineCard.querySelector('[data-market-published]').textContent).toContain(zhT('market.published'))

    const plainCard = container.querySelector('[data-market-card="e3"]')
    expect(plainCard.querySelector('[data-market-created]')).toBeNull()
    expect(plainCard.querySelector('[data-market-published]')).toBeNull()

    await click(findExactButton(mineCard, zhT('market.detail')))
    await flush()
    const detail = container.querySelector('[data-market-detail]')
    expect(detail.querySelector('[data-market-detail-created]')).toBeTruthy()
    expect(detail.querySelector('[data-market-detail-published]')).toBeTruthy()
  })

  it('delisted_row_hides_owner_actions_and_shows_hint', async () => {
    const delisted = manageEntry({
      id: 'm1',
      packageId: 'delisted-bot',
      title: '下架 Bot',
      status: 'delisted',
      statusReason: '违规'
    })
    const api = defaultApi({ manage: vi.fn(async scope => (scope === 'mine' ? { bots: [delisted] } : { bots: [] })) })
    await renderPage(pageProps({ store: createFakeStore(snapshotFixture()), api }))
    await flush()
    await click(container.querySelector('[data-market-tab="mine"]'))
    await flush()

    const row = container.querySelector('[data-market-manage-row="m1"]')
    expect(row.querySelector('[data-market-publish-new]')).toBeNull()
    expect(row.querySelector('[data-market-withdraw]')).toBeNull()
    expect(row.querySelector('[data-market-versions-toggle]')).toBeTruthy()
    expect(row.querySelector('[data-market-delisted-hint]').textContent).toContain(zhT('market.delistedHint'))
  })

  it('header_refresh_reloads_current_manage_scope', async () => {
    const active = manageEntry({ id: 'm1', title: '销售 Bot', status: 'active' })
    const api = defaultApi({ manage: vi.fn(async scope => (scope === 'mine' ? { bots: [active] } : { bots: [] })) })
    const store = createFakeStore(snapshotFixture())
    await renderPage(pageProps({ store, api }))
    await flush()
    await click(container.querySelector('[data-market-tab="mine"]'))
    await flush()
    expect(api.manage).toHaveBeenCalledTimes(1)

    await click(findExactButton(container, zhT('common.refresh')))
    await flush()
    expect(api.manage).toHaveBeenCalledTimes(2)
    expect(api.manage).toHaveBeenLastCalledWith('mine')
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
  })

  it('catalog_error_object_uses_error_message_and_retry', async () => {
    const store = createFakeStore(snapshotFixture({
      catalog: { status: 'error', entries: [], categories: [], stale: false, error: new BotsApiError('forbidden', 403) }
    }))
    await renderPage(pageProps({ store }))
    await flush()
    expect(container.textContent).toContain(zhT('error.forbidden'))
    await click(findExactButton(container, zhT('common.retry')))
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
  })

  it('detail_closes_on_escape_and_backdrop_and_icon_falls_back', async () => {
    const entry = catalogEntry({
      id: 'e1',
      packageId: 'sales-bot',
      title: '销售 Bot',
      summary: { skills: 0, connectors: 0, tasks: 0, workdirInit: 0 }
    })
    const store = createFakeStore(snapshotFixture({ entries: [entry] }))
    await renderPage(pageProps({ store }))
    await flush()

    const img = container.querySelector('[data-market-card="e1"] img')
    expect(img).toBeTruthy()
    await act(async () => {
      img.dispatchEvent(new dom.window.Event('error', { bubbles: true }))
    })
    expect(container.querySelector('[data-market-card="e1"] img')).toBeNull()

    await click(findExactButton(container.querySelector('[data-market-card="e1"]'), zhT('market.detail')))
    await flush()
    const dialog = container.querySelector('[data-market-detail]')
    expect(dialog).toBeTruthy()
    expect(dom.window.document.activeElement).toBe(dialog)
    await act(async () => {
      dom.window.document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[data-market-detail]')).toBeNull()

    await click(findExactButton(container.querySelector('[data-market-card="e1"]'), zhT('market.detail')))
    await flush()
    expect(container.querySelector('[data-market-detail]')).toBeTruthy()
    const backdrop = container.querySelector('[data-market-detail-backdrop]')
    expect(backdrop).toBeTruthy()
    await click(backdrop)
    expect(container.querySelector('[data-market-detail]')).toBeNull()
  })

  it('shell_wires_create_wizard_back_home_and_publish_picker', async () => {
    const active = manageEntry({ id: 'm1', title: '销售 Bot', status: 'active' })
    const store = createFakeStore(snapshotFixture({ entries: [], categories: [] }))
    const api = defaultApi({
      manage: vi.fn(async scope => (scope === 'mine' ? { bots: [active] } : { bots: [] })),
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' }))
    })
    const runtime = {
      avatar: vi.fn(async () => null),
      createBot: vi.fn(async () => ({ id: 'b-new', name: '新 Bot' })),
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

    await click(findExactButton(container, zhT('market.backHome')))
    expect(layout.selectPanel).toHaveBeenCalledWith(null)

    expect(container.querySelector('[data-market-new-bot]')).toBeNull()
    expect(findExactButton(container, zhT('market.newBot'))).toBeUndefined()
    await click(container.querySelector('[data-market-publish]'))
    const headerPicker = container.querySelector('[data-bot-dialog="publish-picker"]')
    expect(headerPicker).toBeTruthy()
    expect(headerPicker.textContent).toContain(zhT('publish.noLocalBots'))
    await click(headerPicker.querySelector('[data-publish-picker-close]'))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeNull()

    await click(container.querySelector('[data-market-tab="mine"]'))
    await flush()
    const row = container.querySelector('[data-market-manage-row="m1"]')
    expect(row).toBeTruthy()
    await click(findExactButton(row, zhT('market.publishNewVersion')))
    // With no local Bots the publish target picker explains why nothing can be published.
    const picker = container.querySelector('[data-bot-dialog="publish-picker"]')
    expect(picker).toBeTruthy()
    expect(picker.textContent).toContain(zhT('publish.noLocalBots'))
    expect(picker.querySelector('[data-publish-picker-next]').disabled).toBe(true)
    expect(container.querySelector('[data-market-notice]')).toBeNull()
    await click(picker.querySelector('[data-publish-picker-close]'))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeNull()

    // Switching tabs clears any open publish request.
    await click(findExactButton(container.querySelector('[data-market-manage-row="m1"]'), zhT('market.publishNewVersion')))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeTruthy()
    await click(container.querySelector('[data-market-tab="all"]'))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeNull()
    expect(container.querySelector('[data-market-notice]')).toBeNull()
  })

  it('market_publish_button_publishes_local_bot_to_team_and_refreshes_catalog', async () => {
    const bot = { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 's1' }
    const publishedEntry = catalogEntry({
      id: 'e-pub',
      packageId: 'b1-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '鹏宝',
      descriptionZh: '一个销售助手',
      descriptionEn: '',
      owner: 'Alice',
      version: '0.1.0',
      mine: true,
      status: 'active',
      latestVersion: '0.1.0'
    })
    const manage = vi.fn(async scope => ({ bots: scope === 'mine' ? [publishedEntry] : [] }))
    const publish = vi.fn(async () => ({ bot: publishedEntry, version: '0.1.0' }))
    const store = createFakeStore(snapshotFixture({ bots: [bot], entries: [], categories: [] }))
    store.refreshCatalog.mockImplementation(async () => {
      store.setSnapshot(prev => ({
        ...prev,
        catalog: { status: 'ready', entries: [publishedEntry], categories: [], stale: false }
      }))
    })
    const api = defaultApi({
      manage,
      publish,
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' }))
    })
    const runtime = {
      avatar: vi.fn(async () => null),
      exportTemplate: vi.fn(async () => exportFixture()),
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

    await click(container.querySelector('[data-market-publish]'))
    const picker = container.querySelector('[data-bot-dialog="publish-picker"]')
    expect(picker).toBeTruthy()
    const select = picker.querySelector('[data-publish-picker-select]')
    expect([...select.options].map(option => option.value)).toContain('b1')
    await selectValue(select, 'b1')
    await click(picker.querySelector('[data-publish-picker-next]'))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') && container.querySelector('[data-publish-preview]'))).toBe(true)
    expect(await waitFor(() => {
      const field = container.querySelector('[data-publish-field="scope"]')
      return Boolean(field && field.value === 'team' && container.querySelector('[data-publish-field="teamId"]'))
    })).toBe(true)
    await selectValue(container.querySelector('[data-publish-field="teamId"]'), 't1')
    expect(await waitFor(() => {
      const submit = container.querySelector('[data-publish-submit]')
      return Boolean(submit && submit.disabled === false)
    })).toBe(true)
    await click(container.querySelector('[data-publish-submit]'))

    expect(await waitFor(() => publish.mock.calls.length > 0)).toBe(true)
    const payload = publish.mock.calls[0][0]
    expect(payload.meta).toEqual({
      packageId: 'b1-bot',
      version: '0.1.0',
      scope: 'team',
      teamId: 't1',
      title: '鹏宝',
      descriptionZh: '一个销售助手',
      descriptionEn: '',
      category: 'general',
      license: 'Internal'
    })
    expect(store.refreshCatalog).toHaveBeenCalledWith({ force: true })
    expect(await waitFor(() => {
      const notice = container.querySelector('[data-market-notice]')
      return Boolean(notice && notice.textContent.includes(
        zhT('publish.published', { version: '0.1.0', scope: zhT('publish.publishedScopeTeam') })
      ))
    })).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]') === null)).toBe(true)

    // The refreshed team-scoped publication shows up in All, Team and Mine.
    expect(await waitFor(() => container.querySelector('[data-market-card="e-pub"]'))).toBe(true)
    await click(container.querySelector('[data-market-tab="team"]'))
    expect(cardIds()).toContain('e-pub')
    await click(container.querySelector('[data-market-tab="mine"]'))
    expect(await waitFor(() => container.querySelector('[data-market-manage-row="e-pub"]'))).toBe(true)
    expect(manage).toHaveBeenCalledWith('mine')
  })

  it('shell_open_publish_requests_open_publish_dialog_or_picker', async () => {
    const bot = { id: 'b1', name: '鹏宝', role: '主理 Bot', sessionId: 's1' }
    const entry = catalogEntry({
      id: 'm1',
      packageId: 'b1-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '销售 Bot',
      descriptionZh: '旧简介',
      version: '1.2.0',
      mine: true
    })
    const bindings = {
      b1: {
        entryId: 'm1',
        packageId: 'b1-bot',
        version: '1.2.0',
        scope: 'team',
        teamId: 't1',
        teamName: '产品团队'
      }
    }
    const store = createFakeStore(snapshotFixture({ bots: [bot], entries: [entry], bindings }))
    const api = defaultApi({ health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) })
    const runtime = {
      avatar: vi.fn(async () => null),
      exportTemplate: vi.fn(async () => exportFixture({ version: '1.2.0' })),
      linkSession: vi.fn(async () => ({}))
    }
    const layout = { selectPanel: vi.fn() }
    const shell = createBotModeService({}, {
      documentRef: dom.window.document,
      windowRef: dom.window,
      MutationObserver: dom.window.MutationObserver,
      storage: memoryStorage(),
      layout,
      imagegen: createImagegenBridge({ documentRef: dom.window.document, windowRef: dom.window }),
      uiWorkspace: { openSession: vi.fn() },
      sessions: {
        refresh: vi.fn(async () => {}),
        list: { getSnapshot: () => ({ byId: {} }), subscribe: () => () => {} }
      }
    })
    services.push(shell)

    // A request issued before the market panel mounts is consumed on mount.
    await act(async () => {
      shell.openPublish('b1')
    })
    expect(layout.selectPanel).toHaveBeenLastCalledWith('bot-market')
    expect(shell.getMode()).toBe('bot')
    expect(shell.getPublishRequest()).toEqual({ botId: 'b1', token: 1 })

    await renderElement(React.createElement(BotMarketShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      layout,
      shell
    }))
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]'))).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-publish-preview]'))).toBe(true)
    expect(await waitFor(() => container.querySelector('[data-publish-field="version"]')?.value === '1.2.1')).toBe(true)
    expect(runtime.exportTemplate).toHaveBeenCalledWith('b1', { packageId: 'b1-bot', version: '1.2.1' })
    expect(container.querySelector('[data-publish-field="title"]').value).toBe('销售 Bot')
    expect(shell.getPublishRequest()).toBeNull()
    await click(container.querySelector('[data-publish-close]'))
    expect(container.querySelector('[data-bot-dialog="publish"]')).toBeNull()

    // Repeated clicks while mounted re-trigger the dialog.
    await act(async () => {
      shell.openPublish('b1')
    })
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish"]'))).toBe(true)
    expect(shell.getPublishRequest()).toBeNull()
    await click(container.querySelector('[data-publish-close]'))
    expect(container.querySelector('[data-bot-dialog="publish"]')).toBeNull()

    // Unknown Bot ids fall back to the target picker.
    await act(async () => {
      shell.openPublish('missing')
    })
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish-picker"]'))).toBe(true)
    expect(shell.getPublishRequest()).toBeNull()
    await click(container.querySelector('[data-publish-picker-close]'))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeNull()

    // No Bot id opens the target picker too.
    await act(async () => {
      shell.openPublish()
    })
    expect(await waitFor(() => container.querySelector('[data-bot-dialog="publish-picker"]'))).toBe(true)
    expect(shell.getPublishRequest()).toBeNull()
    await click(container.querySelector('[data-publish-picker-close]'))
    expect(container.querySelector('[data-bot-dialog="publish-picker"]')).toBeNull()
  })

  it('market_template_create_keeps_only_market_mode_without_blank_entry', async () => {
    const entry = catalogEntry({
      id: 'e1',
      packageId: 'team-bot',
      sourceType: 'team',
      teamId: 't1',
      teamName: '产品团队',
      title: '团队 Bot',
      descriptionZh: '团队简介'
    })
    const store = createFakeStore(snapshotFixture({ entries: [entry], categories: [] }))
    const api = defaultApi({ health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) })
    const runtime = {
      avatar: vi.fn(async () => null),
      createBot: vi.fn(async () => ({ id: 'b-new', name: '团队 Bot' })),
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
    await click(container.querySelector('[data-market-create="e1"]'))
    const wizard = container.querySelector('[data-bot-dialog="create"]')
    expect(wizard).toBeTruthy()
    expect(wizard.querySelector('[data-create-tab="blank"]')).toBeNull()
    expect(wizard.querySelector('[data-create-tab="market"]')).toBeNull()
    expect(wizard.textContent).not.toContain(zhT('create.tabBlank'))
    expect(wizard.textContent).toContain('团队 Bot')
  })

  it('toggles_favorite_through_cloud_api', async () => {
    const entry = catalogEntry({
      id: 'bot-rec', packageId: 'pengbao.bot-rec', sourceType: 'team', teamName: '测试团队',
      recommended: true, recommendedRank: 1, favorited: false
    })
    const api = defaultApi({
      favorites: vi.fn(async () => ({ bots: [] })),
      favorite: vi.fn(async (id, next) => ({ favorited: next, botId: id })),
      unfavorite: vi.fn(async id => ({ favorited: false, botId: id }))
    })
    await renderPage(pageProps({ store: createFakeStore(snapshotFixture({ entries: [entry] })), api }))
    await flush()
    const button = container.querySelector('[data-market-favorite="bot-rec"]')
    expect(button.getAttribute('data-market-favorite-state')).toBe('off')
    await click(button)
    await flush()
    expect(api.favorite).toHaveBeenCalledWith('bot-rec', true)
    expect(container.querySelector('[data-market-favorite="bot-rec"]').getAttribute('data-market-favorite-state')).toBe('on')
  })

  it('manage_failure_and_action_errors_are_inline', async () => {
    const entry = manageEntry({ id: 'm1', title: '销售 Bot', status: 'active' })
    const api = defaultApi({
      manage: vi.fn()
        .mockRejectedValueOnce(new BotsApiError('forbidden', 403))
        .mockResolvedValue({ bots: [entry] }),
      withdraw: vi.fn(async () => {
        throw new BotsApiError('refused', 403)
      })
    })
    await renderPage(pageProps({ store: createFakeStore(snapshotFixture()), api }))
    await flush()

    await click(container.querySelector('[data-market-tab="mine"]'))
    await flush()
    expect(container.textContent).toContain(zhT('error.forbidden'))
    const retry = container.querySelector('[data-market-manage-retry]')
    expect(retry).toBeTruthy()
    await click(retry)
    await flush()
    expect(api.manage).toHaveBeenCalledTimes(2)
    expect(container.querySelector('[data-market-manage-row="m1"]')).toBeTruthy()

    const row = container.querySelector('[data-market-manage-row="m1"]')
    await click(findExactButton(row, zhT('market.withdraw')))
    await flush()
    const error = container.querySelector('[data-market-error]')
    expect(error).toBeTruthy()
    expect(error.textContent).toContain(zhT('error.forbidden'))
  })
})

function createFakeDocument() {
  let node = null
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => {
      const element = {
        tagName: String(tag).toUpperCase(),
        id: '',
        textContent: '',
        remove: vi.fn(() => {
          if (node === element) node = null
        })
      }
      return element
    }),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    }
  }
}

function loadClient() {
  let definition
  const fetch = vi.fn(async url => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: { revision: 1, mainBotId: null, mainBotIds: [], bots: [], work: { bots: {}, approvals: [] } }
        })
      }
    }
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document: createFakeDocument(),
    navigator: { language: 'zh-CN' },
    fetch,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    URLSearchParams,
    AbortController,
    TextDecoder,
    TextEncoder
  })
  expect(definition).toBeDefined()
  const client = definition.factory(name => {
    if (name === 'react') return React
    throw new Error(`Unexpected require: ${name}`)
  })
  return { definition, client }
}

beforeAll(() => {
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bot:ui:build'], {
    cwd: projectRoot,
    stdio: 'pipe',
    timeout: 120_000
  })
})

describe('bot market registration', () => {
  it('registers_bot_market_panel_without_forbidden_slots', () => {
    const { client } = loadClient()
    const registrations = []
    const injections = []
    const effects = []
    const slots = {
      inject: vi.fn((name, callback) => {
        injections.push(name)
        return typeof callback === 'function' ? callback() : () => {}
      }),
      register: vi.fn((config, component) => {
        registrations.push({ config, component })
        return () => {}
      })
    }
    const locale = {
      register: vi.fn(() => () => {}),
      bind: () => (key, params) => resolveMessage('zh', key, params),
      getSnapshot: () => ({ active: 'zh' }),
      subscribe: () => () => {}
    }
    const sessions = {
      refresh: vi.fn(),
      list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} }
    }
    const uiWorkspace = { openSession: vi.fn(), startSession: vi.fn() }
    const layout = { selectPanel: vi.fn() }
    const ctx = {
      slots,
      locale,
      sessions,
      uiWorkspace,
      layout,
      effect: vi.fn(setup => {
        const cleanup = setup()
        effects.push(cleanup)
        return cleanup
      })
    }
    try {
      client.apply(ctx)

      const main = registrations.filter(({ config }) => config.name === 'main')
      expect(main.map(({ config }) => config.key)).toEqual(['bot-market'])
      const market = main.find(({ config }) => config.key === 'bot-market')
      expect(market.config.locale).toBe(LOCALE_NS)
      expect(typeof market.component).toBe('function')
      expect(typeof market.config.inject).toBe('function')
      const injected = market.config.inject()
      expect(typeof injected.store.getSnapshot).toBe('function')
      expect(injected.api).toBeTruthy()
      expect(typeof injected.runtime.linkSession).toBe('function')
      expect(injected.sessions).toBe(sessions)
      expect(injected.ui).toBe(uiWorkspace)
      expect(typeof injected.t).toBe('function')
      expect(typeof injected.shell.openMarket).toBe('function')
      expect(registrations.find(({ config }) => config.name === 'sidebar.session.action')?.config.id).toBe('pengbao-mode-switcher')
      expect(registrations.find(({ config }) => config.name === 'desktop.mode.content')).toBeTruthy()
      expect(registrations.find(({ config }) => config.name === 'sidebar.panellist')).toBeUndefined()
      const runtimeSettings = registrations.find(({ config }) => config.name === 'settings.section')
      expect(runtimeSettings?.config).toMatchObject({ id: 'pengbao-bot-runtime', order: 21, locale: LOCALE_NS })
      expect(runtimeSettings?.config.label()).toBe('Bot 浏览器运行')

      const forbidden = [
        'sidebar',
        'sidebar.brand.mark',
        'sidebar.brand.name',
        'sidebar.settings',
        'sidebar.primaryNavigation',
        'sidebar.workspaces'
      ]
      for (const { config } of registrations) {
        expect(forbidden).not.toContain(config.name)
      }
      for (const name of injections) {
        expect(['sidebar.session.action', 'desktop.mode.content', 'settings.section', 'main', 'shell.overlay']).toContain(name)
      }
      expect(layout.selectPanel).not.toHaveBeenCalled()
    } finally {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  })
})
