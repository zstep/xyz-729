import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BotCreateWizard, semverLt } from '../packages/pengbao-desktop-bots/src/bot-create.jsx'
import { BotHomePage, BotsShell } from '../packages/pengbao-desktop-bots/src/bot-home.jsx'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { buildBotSessionMap } from '../packages/pengbao-desktop-bots/src/bot-model.js'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it (the wizard tests type into search/form inputs).
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function enT(key, params) {
  return resolveMessage('en', key, params)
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
    name: '鹏宝',
    role: '主理 Bot',
    sessionId: 'session-b1',
    ...overrides
  }
}

function snapshotFixture({
  bots = [],
  mainBotId = 'b1',
  work = { bots: {}, approvals: [] },
  catalog = {},
  desktop = {}
} = {}) {
  return {
    bots: {
      status: 'ready',
      value: {
        revision: 1,
        mainBotId,
        mainBotIds: mainBotId === null || mainBotId === undefined ? [] : [mainBotId],
        bots,
        work
      }
    },
    catalog: { status: 'ready', entries: [], categories: [], stale: false, ...catalog },
    desktop: {
      status: 'ready',
      sessions: {},
      onboarding: { guideSeen: true },
      bindings: {},
      templates: [],
      ...desktop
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

async function submitForm(form) {
  expect(form, 'form').toBeTruthy()
  await act(async () => {
    form.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true }))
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

async function uploadFile(input, file) {
  expect(input, 'file input').toBeTruthy()
  await act(async () => {
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    input.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
  })
}

function findButton(scope, text) {
  return [...scope.querySelectorAll('button')].find(button => (button.textContent || '').trim().includes(text))
}

function wizardProps(overrides = {}) {
  return {
    open: true,
    mode: 'blank',
    entry: null,
    bots: [],
    catalog: { entries: [], categories: [] },
    runtime: { createBot: vi.fn(async () => ({ id: 'b-new', name: '新 Bot', sessionId: 's-new' })) },
    api: { health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) },
    ui: {},
    t: zhT,
    onClose: vi.fn(),
    onCreated: vi.fn(),
    ...overrides
  }
}

function catalogEntry(overrides = {}) {
  return {
    id: 'e1',
    packageId: 'sales-bot',
    sourceType: 'team',
    teamId: 't1',
    teamName: '销售组',
    owner: 'Alice',
    title: '销售 Bot',
    descriptionZh: '销售简介',
    descriptionEn: 'Sales description',
    version: '1.2.0',
    category: 'sales',
    license: 'Internal',
    updatedAt: '2026-12-01T08:00:00.000Z',
    minDesktopVersion: '0.16.0',
    summary: { skills: 1, connectors: 1, tasks: 1, workdirInit: 2 },
    skills: [{ name: 'weekly-report', description: '生成周报' }],
    connectors: [{
      id: 'slack',
      kind: 'connector',
      name: 'Slack',
      authKind: 'key',
      requiredSecrets: [{ name: 'SLACK_BOT_TOKEN', label: 'Slack Token', required: true }]
    }],
    tasks: [{ key: 'daily', title: '每日汇总', prompt: '汇总今天的线索', enabled: false }],
    workdirInit: [{ path: 'README.md' }, { path: 'notes.md' }],
    ...overrides
  }
}

const SKILL_FILE_TEXT = '---\nname: weekly-report\n---\n# Weekly\n'
const README_FILE_TEXT = '# Readme\n'

function base64Text(value) {
  return Buffer.from(value, 'utf8').toString('base64')
}

function downloadFixture(entry) {
  const defaults = catalogEntry()
  const skills = Array.isArray(entry.skills) ? entry.skills : defaults.skills
  const connectors = Array.isArray(entry.connectors) ? entry.connectors : defaults.connectors
  const tasks = Array.isArray(entry.tasks) ? entry.tasks : defaults.tasks
  const workdirInit = Array.isArray(entry.workdirInit) ? entry.workdirInit : defaults.workdirInit
  return {
    entryId: entry.id,
    generationId: `${entry.version}-abc123def456`,
    manifest: {
      schemaVersion: 1,
      id: entry.packageId,
      version: entry.version,
      name: entry.title,
      role: '销售',
      description: entry.descriptionZh,
      avatar: null,
      identityPrompt: '你是销售助手',
      skills,
      connectors,
      tasks,
      workdirInit,
      minDesktopVersion: entry.minDesktopVersion
    },
    files: {
      'skills/weekly-report/SKILL.md': base64Text(SKILL_FILE_TEXT),
      'workdir/README.md': base64Text(README_FILE_TEXT)
    },
    source: {
      entryId: entry.id,
      packageId: entry.packageId,
      version: entry.version,
      sha256: 'a'.repeat(64),
      bytes: 2048,
      scope: entry.sourceType,
      teamId: entry.teamId,
      teamName: entry.teamName
    }
  }
}

describe('semverLt', () => {
  it('compares numeric core versions and treats prereleases conservatively', () => {
    expect(semverLt('0.16.0', '0.17.0')).toBe(true)
    expect(semverLt('0.17.0', '0.16.0')).toBe(false)
    expect(semverLt('0.16.0', '0.16.0')).toBe(false)
    expect(semverLt('0.16.0', '0.16.1')).toBe(true)
    expect(semverLt('0.16.10', '0.16.2')).toBe(false)
    expect(semverLt('1.2.0', '1.10.0')).toBe(true)
    expect(semverLt('0.17.0-rc.1', '0.17.0')).toBe(true)
    expect(semverLt('0.17.0', '0.17.0-rc.1')).toBe(false)
    expect(semverLt('0.17.0-rc.1', '0.17.0-rc.2')).toBe(true)
    expect(semverLt('not-a-version', '0.17.0')).toBe(false)
    expect(semverLt('0.16.0', '')).toBe(false)
  })
})

describe('BotCreateWizard', () => {
  it('blank_create_passes_fields_and_calls_back', async () => {
    const order = []
    const store = createFakeStore(snapshotFixture(), {
      refreshBots: vi.fn(async () => { order.push('refresh') })
    })
    const created = { id: 'b-new', name: '销售助手', role: '销售', sessionId: 's-new' }
    const runtime = {
      createBot: vi.fn(async payload => {
        order.push('create')
        return created
      })
    }
    const onCreated = vi.fn(() => { order.push('created') })
    const onClose = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      store,
      runtime,
      onCreated,
      onClose
    })))

    const dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog).toBeTruthy()
    expect(dialog.textContent).toContain('空白创建')
    expect(dialog.textContent).toContain('从市场创建')

    const nameInput = dialog.querySelector('[data-create-field="name"]')
    const workDirInput = dialog.querySelector('[data-create-field="workDir"]')
    expect(nameInput).toBeTruthy()
    expect(workDirInput).toBeTruthy()

    await changeValue(nameInput, '销售助手')
    expect(workDirInput.value).toBe('~/鹏宝 Bot/销售助手')

    await changeValue(dialog.querySelector('[data-create-field="role"]'), '销售')
    await changeValue(dialog.querySelector('[data-create-field="instructions"]'), '跟进客户线索')
    await changeValue(workDirInput, '/tmp/sales-work')

    await submitForm(dialog.querySelector('form'))
    await flush()

    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    const payload = runtime.createBot.mock.calls[0][0]
    expect(payload).toEqual({
      name: '销售助手',
      role: '销售',
      instructions: '跟进客户线索',
      workDir: '/tmp/sales-work'
    })
    expect(payload).not.toHaveProperty('avatar')
    expect(order).toEqual(['create', 'refresh', 'created'])
    expect(store.refreshBots).toHaveBeenCalledTimes(1)
    expect(onCreated).toHaveBeenCalledWith(created)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('avatar_size_limit', async () => {
    const created = { id: 'b-avatar', name: '头像 Bot', sessionId: 's-avatar' }
    const runtime = { createBot: vi.fn(async () => created) }
    const onCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, onCreated })))

    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '头像 Bot')
    const avatarInput = dialog.querySelector('[data-create-field="avatar"]')
    expect(avatarInput).toBeTruthy()
    expect(avatarInput.getAttribute('accept')).toBe('image/png,image/jpeg,image/webp')

    const bigFile = new dom.window.File([new Uint8Array(130 * 1024)], 'big.png', { type: 'image/png' })
    await uploadFile(avatarInput, bigFile)
    await flush()
    expect(dialog.textContent).toContain(zhT('create.avatarTooLarge'))
    expect(dialog.querySelector('[data-create-avatar-error]')).toBeTruthy()
    const submit = dialog.querySelector('[data-create-submit]')
    expect(submit.disabled).toBe(true)
    await submitForm(dialog.querySelector('form'))
    await flush()
    expect(runtime.createBot).not.toHaveBeenCalled()

    const smallBytes = new Uint8Array(100 * 1024)
    smallBytes[0] = 0x89
    const smallFile = new dom.window.File([smallBytes], 'avatar.png', { type: 'image/png' })
    await uploadFile(avatarInput, smallFile)
    const ready = await waitFor(() => {
      const current = container.querySelector('[data-bot-dialog="create"] [data-create-submit]')
      return current !== null && current.disabled === false
    })
    expect(ready).toBe(true)
    expect(container.querySelector('[data-create-avatar-error]')).toBeNull()

    await submitForm(container.querySelector('[data-bot-dialog="create"] form'))
    await flush()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    const payload = runtime.createBot.mock.calls[0][0]
    expect(payload.avatar).toBeTruthy()
    expect(payload.avatar.image.startsWith('data:image/png;base64,')).toBe(true)
    expect(onCreated).toHaveBeenCalledWith(created)
  })

  it('avatar_backend_rejection_shows_readable_error', async () => {
    const reason = 'The avatar image is too large: 200000 bytes'
    const runtime = {
      createBot: vi.fn(async () => {
        throw Object.assign(new Error(reason), {
          name: 'BotRpcError',
          code: 'bot/refused',
          status: 200
        })
      })
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime })))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '头像 Bot')
    const png = new dom.window.File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], 'avatar.png', { type: 'image/png' })
    await uploadFile(dialog.querySelector('[data-create-field="avatar"]'), png)
    await flush()
    await submitForm(dialog.querySelector('form'))
    await waitFor(() => container.querySelector('[data-create-error]'))
    expect(container.querySelector('[data-create-error]').textContent).toContain(
      zhT('create.avatarRejected', { reason })
    )
  })

  it('market_create_orchestrates_download_import_bind', async () => {
    const entry = catalogEntry()
    const dl = downloadFixture(entry)
    const order = []
    const store = createFakeStore(snapshotFixture(), {
      refreshBots: vi.fn(async () => { order.push('refresh') })
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async args => {
        order.push('download')
        return dl
      }),
      bindBot: vi.fn(async (...args) => {
        order.push('bind')
        return { bindings: {} }
      })
    }
    const runtime = {
      importTemplate: vi.fn(async args => {
        order.push('import')
        return {
          botId: 'b-market',
          created: true,
          updated: false,
          version: dl.manifest.version,
          source: dl.source,
          overrides: [],
          warnings: [],
          template: {}
        }
      }),
      updateBot: vi.fn(async (id, patch) => {
        order.push('update')
        return { id, ...patch }
      })
    }
    const onCreated = vi.fn(() => { order.push('created') })
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [{ id: 'sales', name: { zh: '销售', en: 'Sales' } }] },
      store,
      api,
      runtime,
      onCreated
    })))
    await flush()

    const dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog).toBeTruthy()
    const detail = dialog.querySelector('[data-create-detail]')
    expect(detail).toBeTruthy()
    const detailText = detail.textContent
    expect(detailText).toContain('销售 Bot')
    expect(detailText).toContain('Alice')
    expect(detailText).toContain('团队')
    expect(detailText).toContain('销售组')
    expect(detailText).toContain('1.2.0')
    expect(detailText).toContain('销售简介')
    expect(detailText).toContain('weekly-report')
    expect(detailText).toContain('Slack')
    expect(detailText).toContain('SLACK_BOT_TOKEN')
    expect(detailText).toContain('每日汇总')
    expect(detailText).toContain('默认关闭')
    expect(detail.querySelector('[data-create-workdir-init]').getAttribute('data-create-workdir-init')).toBe('2')
    expect(detailText).toContain(zhT('create.minDesktopVersion', { version: '0.16.0' }))

    const nameInput = dialog.querySelector('[data-create-field="name"]')
    const workDirInput = dialog.querySelector('[data-create-field="workDir"]')
    expect(nameInput.value).toBe('销售 Bot')
    expect(workDirInput.value).toBe('~/鹏宝 Bot/销售 Bot')
    await changeValue(nameInput, '销售助手')
    expect(workDirInput.value).toBe('~/鹏宝 Bot/销售助手')
    await changeValue(workDirInput, '/tmp/sales')

    await submitForm(dialog.querySelector('form'))
    await flush()
    await flush()

    expect(order).toEqual(['download', 'import', 'update', 'bind', 'refresh', 'created'])
    expect(api.download).toHaveBeenCalledWith({ id: 'e1', version: '1.2.0' })
    const runtimeManifest = { ...dl.manifest }
    delete runtimeManifest.avatar
    expect(runtime.importTemplate).toHaveBeenCalledWith({
      manifest: runtimeManifest,
      files: {
        'skills/weekly-report/SKILL.md': { encoding: 'utf8', data: SKILL_FILE_TEXT },
        'workdir/README.md': { encoding: 'base64', data: base64Text(README_FILE_TEXT) }
      },
      bot: { workDir: '/tmp/sales' },
      source: dl.source
    })
    expect(runtime.importTemplate.mock.calls[0][0].manifest).not.toHaveProperty('avatar')
    expect(runtime.importTemplate.mock.calls[0][0]).not.toHaveProperty('mode')
    expect(runtime.importTemplate.mock.calls[0][0]).not.toHaveProperty('overrides')
    expect(runtime.updateBot).toHaveBeenCalledWith('b-market', { name: '销售助手' })
    expect(api.bindBot).toHaveBeenCalledWith('b-market', {
      ...dl.source,
      generationId: dl.generationId
    })
    expect(store.refreshDesktop).toHaveBeenCalled()
    expect(onCreated).toHaveBeenCalledWith({ id: 'b-market', name: '销售助手' }, { credentialsHint: true })
  })

  it('market_list_supports_search_and_category_and_picks_an_entry', async () => {
    const sales = catalogEntry()
    const ops = catalogEntry({
      id: 'e2',
      packageId: 'ops-bot',
      title: '运维 Bot',
      owner: 'Bob',
      sourceType: 'enterprise',
      teamId: '',
      teamName: '',
      category: 'ops',
      descriptionZh: '运维简介',
      skills: [],
      connectors: [],
      tasks: [],
      workdirInit: [],
      summary: { skills: 0, connectors: 0, tasks: 0, workdirInit: 0 }
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry: null,
      catalog: {
        entries: [sales, ops],
        categories: [{ id: 'sales', name: { zh: '销售', en: 'Sales' } }, { id: 'ops', name: { zh: '运维', en: 'Ops' } }]
      },
      api
    })))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    const list = dialog.querySelector('[data-create-catalog-list]')
    expect(list).toBeTruthy()
    expect(list.textContent).toContain('销售 Bot')
    expect(list.textContent).toContain('运维 Bot')

    await changeValue(dialog.querySelector('[data-create-search]'), '运维')
    await flush()
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).toContain('运维 Bot')
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).not.toContain('销售 Bot')

    await changeValue(dialog.querySelector('[data-create-search]'), '')
    const opsChip = dialog.querySelector('[data-create-category="ops"]')
    expect(opsChip).toBeTruthy()
    await click(opsChip)
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).toContain('运维 Bot')
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).not.toContain('销售 Bot')

    await click(dialog.querySelector('[data-create-category="all"]'))
    const openButton = dialog.querySelector('[data-create-entry-open="e1"]')
    expect(openButton).toBeTruthy()
    await click(openButton)
    const detail = dialog.querySelector('[data-create-detail]')
    expect(detail).toBeTruthy()
    expect(detail.textContent).toContain('销售 Bot')
    expect(detail.querySelector('[data-create-field="name"]').value).toBe('销售 Bot')
  })

  it('market_create_blocks_old_desktop_and_download_failure', async () => {
    const entry = catalogEntry({ minDesktopVersion: '0.17.0' })
    const runtime = { importTemplate: vi.fn() }
    const oldApi = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.16.0' })),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api: oldApi,
      runtime
    })))
    await flush()
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog.textContent).toContain(zhT('create.tooOld'))
    const blockedSubmit = dialog.querySelector('[data-create-submit]')
    expect(blockedSubmit.disabled).toBe(true)
    await submitForm(dialog.querySelector('form'))
    await flush()
    expect(oldApi.download).not.toHaveBeenCalled()
    expect(runtime.importTemplate).not.toHaveBeenCalled()
    expect(oldApi.bindBot).not.toHaveBeenCalled()

    await clearView()
    const failEntry = catalogEntry({ id: 'e3', title: '失败 Bot', minDesktopVersion: '0.16.0' })
    const failRuntime = { importTemplate: vi.fn() }
    const failApi = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => { throw new Error('download failed') }),
      bindBot: vi.fn()
    }
    const onCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry: failEntry,
      catalog: { entries: [failEntry], categories: [] },
      api: failApi,
      runtime: failRuntime,
      onCreated
    })))
    await flush()
    const failDialog = container.querySelector('[data-bot-dialog="create"]')
    await submitForm(failDialog.querySelector('form'))
    await flush()
    const error = failDialog.querySelector('[data-create-error]')
    expect(error).toBeTruthy()
    expect(error.textContent).toContain(zhT('error.failed'))
    expect(failApi.download).toHaveBeenCalledTimes(1)
    expect(failRuntime.importTemplate).not.toHaveBeenCalled()
    expect(failApi.bindBot).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeTruthy()
  })

  it('market_detail_fetches_manifest_for_summary_only_catalog_entry', async () => {
    const entry = catalogEntry({
      skills: undefined,
      connectors: undefined,
      tasks: undefined,
      workdirInit: undefined
    })
    const dl = downloadFixture(entry)
    const store = createFakeStore(snapshotFixture())
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => dl),
      bindBot: vi.fn(async () => ({ bindings: {} }))
    }
    const runtime = {
      importTemplate: vi.fn(async () => ({
        botId: 'b-real',
        created: true,
        updated: false,
        version: dl.manifest.version,
        source: dl.source,
        overrides: [],
        warnings: [],
        template: {}
      })),
      updateBot: vi.fn()
    }
    const onCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      store,
      api,
      runtime,
      onCreated
    })))
    await flush()
    await flush()

    const dialog = container.querySelector('[data-bot-dialog="create"]')
    const detail = dialog.querySelector('[data-create-detail]')
    expect(detail).toBeTruthy()
    expect(api.download).toHaveBeenCalledWith({ id: 'e1', version: '1.2.0' })
    expect(detail.textContent).toContain('weekly-report')
    expect(detail.textContent).toContain('Slack')
    expect(detail.textContent).toContain('SLACK_BOT_TOKEN')
    expect(detail.textContent).toContain('每日汇总')
    expect(detail.textContent).toContain('默认关闭')
    expect(detail.querySelector('[data-create-workdir-init]').getAttribute('data-create-workdir-init')).toBe('2')
    expect(detail.querySelector('[data-create-placeholder]')).toBeNull()

    await submitForm(dialog.querySelector('form'))
    await flush()
    await flush()

    expect(api.download).toHaveBeenCalledTimes(1)
    expect(runtime.importTemplate).toHaveBeenCalledTimes(1)
    expect(runtime.importTemplate.mock.calls[0][0].files['skills/weekly-report/SKILL.md']).toEqual({
      encoding: 'utf8',
      data: SKILL_FILE_TEXT
    })
    expect(runtime.importTemplate.mock.calls[0][0].files['workdir/README.md']).toEqual({
      encoding: 'base64',
      data: base64Text(README_FILE_TEXT)
    })
    expect(runtime.importTemplate.mock.calls[0][0].manifest).not.toHaveProperty('avatar')
    expect(runtime.importTemplate.mock.calls[0][0].bot).toEqual({ workDir: '~/鹏宝 Bot/销售 Bot' })
    expect(runtime.updateBot).not.toHaveBeenCalled()
    expect(api.bindBot).toHaveBeenCalledWith('b-real', { ...dl.source, generationId: dl.generationId })
    expect(store.refreshDesktop).toHaveBeenCalled()
    expect(onCreated).toHaveBeenCalledWith({ id: 'b-real', name: '销售 Bot' }, { credentialsHint: true })
  })

  it('market_detail_shows_placeholder_when_manifest_download_fails', async () => {
    const entry = catalogEntry({
      skills: undefined,
      connectors: undefined,
      tasks: undefined,
      workdirInit: undefined
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => { throw new Error('download failed') }),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api,
      runtime: { importTemplate: vi.fn() }
    })))
    await flush()
    await flush()
    const detail = container.querySelector('[data-bot-dialog="create"] [data-create-detail]')
    expect(detail).toBeTruthy()
    expect(api.download).toHaveBeenCalledWith({ id: 'e1', version: '1.2.0' })
    const placeholders = [...detail.querySelectorAll('[data-create-placeholder]')]
    expect(placeholders.map(node => node.getAttribute('data-create-placeholder'))).toEqual(['skills', 'connectors', 'tasks'])
    for (const node of placeholders) {
      expect(node.textContent).toContain(zhT('create.detailAfterCreate'))
    }
  })

  it('market_create_retries_only_bind_after_partial_failure', async () => {
    const entry = catalogEntry()
    const dl = downloadFixture(entry)
    const order = []
    let bindAttempts = 0
    const store = createFakeStore(snapshotFixture(), {
      refreshBots: vi.fn(async () => { order.push('refreshBots') }),
      refreshDesktop: vi.fn(async () => { order.push('refreshDesktop') })
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => {
        order.push('download')
        return dl
      }),
      bindBot: vi.fn(async () => {
        order.push('bind')
        bindAttempts += 1
        if (bindAttempts === 1) throw new Error('bind failed')
        return { bindings: {} }
      })
    }
    const runtime = {
      importTemplate: vi.fn(async () => {
        order.push('import')
        return { botId: 'b-partial', created: true, updated: false, version: dl.manifest.version, source: dl.source, overrides: [], warnings: [], template: {} }
      }),
      updateBot: vi.fn(async (id, patch) => {
        order.push('update')
        return { id, ...patch }
      })
    }
    const onCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      store,
      api,
      runtime,
      onCreated
    })))
    await flush()
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '销售助手')

    await submitForm(dialog.querySelector('form'))
    await flush()
    expect(order).toEqual(['download', 'import', 'update', 'bind'])
    expect(container.querySelector('[data-create-error]')).toBeTruthy()
    expect(onCreated).not.toHaveBeenCalled()
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeTruthy()

    await submitForm(container.querySelector('[data-bot-dialog="create"] form'))
    await flush()
    await flush()
    expect(order).toEqual(['download', 'import', 'update', 'bind', 'bind', 'refreshBots', 'refreshDesktop'])
    expect(api.download).toHaveBeenCalledTimes(1)
    expect(runtime.importTemplate).toHaveBeenCalledTimes(1)
    expect(runtime.updateBot).toHaveBeenCalledTimes(1)
    expect(api.bindBot).toHaveBeenCalledTimes(2)
    expect(onCreated).toHaveBeenCalledTimes(1)
    expect(onCreated).toHaveBeenCalledWith({ id: 'b-partial', name: '销售助手' }, { credentialsHint: true })
  })

  it('market_create_rejects_invalid_result_and_import_failure', async () => {
    const entry = catalogEntry()
    const dl = downloadFixture(entry)
    const noIdApi = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => dl),
      bindBot: vi.fn()
    }
    const noIdRuntime = { importTemplate: vi.fn(async () => ({ created: true })), updateBot: vi.fn() }
    const noIdCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api: noIdApi,
      runtime: noIdRuntime,
      onCreated: noIdCreated
    })))
    await flush()
    let dialog = container.querySelector('[data-bot-dialog="create"]')
    await submitForm(dialog.querySelector('form'))
    await flush()
    expect(noIdRuntime.importTemplate).toHaveBeenCalledTimes(1)
    expect(noIdApi.bindBot).not.toHaveBeenCalled()
    expect(noIdCreated).not.toHaveBeenCalled()
    expect(dialog.querySelector('[data-create-error]').textContent).toContain(zhT('error.invalid'))
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeTruthy()

    await clearView()
    const importFailApi = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => dl),
      bindBot: vi.fn()
    }
    const importFailRuntime = { importTemplate: vi.fn(async () => { throw new Error('import failed') }), updateBot: vi.fn() }
    const importFailCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api: importFailApi,
      runtime: importFailRuntime,
      onCreated: importFailCreated
    })))
    await flush()
    dialog = container.querySelector('[data-bot-dialog="create"]')
    await submitForm(dialog.querySelector('form'))
    await flush()
    expect(importFailRuntime.importTemplate).toHaveBeenCalledTimes(1)
    expect(importFailApi.bindBot).not.toHaveBeenCalled()
    expect(importFailCreated).not.toHaveBeenCalled()
    expect(dialog.querySelector('[data-create-error]').textContent).toContain(zhT('error.failed'))
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeTruthy()
  })

  it('busy_prevents_duplicate_submit', async () => {
    let resolveCreate
    const pending = new Promise(resolve => { resolveCreate = resolve })
    const created = { id: 'b-dup', name: '重复 Bot' }
    const runtime = { createBot: vi.fn(() => pending) }
    const onCreated = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, onCreated })))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '重复 Bot')
    await submitForm(dialog.querySelector('form'))
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(dialog.querySelector('[data-create-submit]').disabled).toBe(true)
    expect(findButton(dialog, '取消').disabled).toBe(true)
    await submitForm(dialog.querySelector('form'))
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolveCreate(created)
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    await flush()
    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(onCreated).toHaveBeenCalledWith(created)
  })

  it('open_prop_cycle_resets_wizard_state', async () => {
    const runtime = { createBot: vi.fn(async () => ({ id: 'b-cycle', name: '循环' })) }
    const onClose = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, onClose })))
    let dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '临时名称')
    await changeValue(dialog.querySelector('[data-create-field="role"]'), '临时角色')
    await changeValue(dialog.querySelector('[data-create-field="workDir"]'), '/tmp/临时')
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ open: false, runtime, onClose })))
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeNull()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ open: true, runtime, onClose })))
    dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog.querySelector('[data-create-field="name"]').value).toBe('')
    expect(dialog.querySelector('[data-create-field="role"]').value).toBe('')
    expect(dialog.querySelector('[data-create-field="workDir"]').value).toBe('~/鹏宝 Bot/')
  })

  it('market_detail_uses_english_labels_when_ui_locale_is_english', async () => {
    const entry = catalogEntry({
      title: 'Sales Bot',
      teamName: 'Sales Team',
      descriptionZh: '销售简介',
      descriptionEn: 'Sales description'
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry: null,
      locale: 'en',
      t: enT,
      catalog: {
        entries: [entry],
        categories: [{ id: 'sales', name: { zh: '销售', en: 'Sales' } }]
      },
      api
    })))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog.querySelector('[data-create-category="sales"]').textContent).toBe('Sales')
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).toContain('Sales description')
    expect(dialog.querySelector('[data-create-catalog-list]').textContent).not.toContain('销售简介')
    await click(dialog.querySelector('[data-create-entry-open="e1"]'))
    const detail = dialog.querySelector('[data-create-detail]')
    expect(detail.textContent).toContain('Sales description')
    expect(detail.textContent).not.toContain('销售简介')
    expect(detail.textContent).not.toContain('年')
  })

  it('market_detail_warns_when_desktop_version_unverified', async () => {
    const entry = catalogEntry({ minDesktopVersion: '0.17.0' })
    const api = {
      health: vi.fn(async () => { throw new Error('health failed') }),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api,
      runtime: { importTemplate: vi.fn() }
    })))
    await flush()
    let warning = container.querySelector('[data-create-version-unverified]')
    expect(warning).toBeTruthy()
    expect(warning.textContent).toContain(zhT('create.versionUnverified'))

    await clearView()
    const nullApi = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: null })),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({
      mode: 'market',
      entry,
      catalog: { entries: [entry], categories: [] },
      api: nullApi,
      runtime: { importTemplate: vi.fn() }
    })))
    await flush()
    warning = container.querySelector('[data-create-version-unverified]')
    expect(warning).toBeTruthy()
    expect(warning.textContent).toContain(zhT('create.versionUnverified'))
  })

  it('blank_create_picks_a_directory_and_keeps_manual_workdir', async () => {
    const runtime = { createBot: vi.fn(async () => ({ id: 'b-pick', name: '目录 Bot', sessionId: 's-pick' })) }
    const ui = { pickDirectory: vi.fn(async () => ({ path: '/Users/me/picked' })) }
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, ui })))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    const nameInput = dialog.querySelector('[data-create-field="name"]')
    const workDirInput = dialog.querySelector('[data-create-field="workDir"]')
    await changeValue(nameInput, '目录 Bot')
    const pick = findButton(dialog, '选择目录')
    expect(pick).toBeTruthy()
    await click(pick)
    await flush()
    expect(ui.pickDirectory).toHaveBeenCalledTimes(1)
    expect(workDirInput.value).toBe('/Users/me/picked')
    await changeValue(nameInput, '目录 Bot 2')
    expect(workDirInput.value).toBe('/Users/me/picked')
  })

  it('closing_releases_state_between_opens', async () => {
    const runtime = { createBot: vi.fn(async () => ({ id: 'b-reset', name: '重置', sessionId: 's-reset' })) }
    const onClose = vi.fn()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, onClose })))
    let dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), '临时名称')
    await changeValue(dialog.querySelector('[data-create-field="role"]'), '临时角色')
    await click(findButton(dialog, '取消'))
    expect(onClose).toHaveBeenCalledTimes(1)

    await clearView()
    await renderElement(React.createElement(BotCreateWizard, wizardProps({ runtime, onClose })))
    dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog.querySelector('[data-create-field="name"]').value).toBe('')
    expect(dialog.querySelector('[data-create-field="role"]').value).toBe('')
    expect(dialog.querySelector('[data-create-field="workDir"]').value).toBe('~/鹏宝 Bot/')
  })
})

describe('home create entries and shell wiring', () => {
  it('home_entry_buttons_call_on_open_create', async () => {
    const enterprise = catalogEntry({
      id: 'e-ent',
      packageId: 'ent-bot',
      sourceType: 'enterprise',
      teamId: '',
      teamName: '',
      title: '企业 Bot'
    })
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [enterprise], categories: [], stale: false }
    }))
    const onOpenCreate = vi.fn()
    await renderElement(React.createElement(BotHomePage, {
      store,
      api: {},
      runtime: { avatar: vi.fn(async () => null) },
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT,
      onOpenCreate,
      onOpenSettings: vi.fn(),
      onOpenPublish: vi.fn(),
      onOpenMarket: vi.fn()
    }))
    await click(findButton(container, '新建 Bot'))
    expect(onOpenCreate).toHaveBeenCalledWith('blank')
    const enterpriseSection = container.querySelector('[data-dsh-bots-section="enterprise"]')
    await click(findButton(enterpriseSection, '创建'))
    expect(onOpenCreate).toHaveBeenCalledWith('market', enterprise)
  })

  it('shell_opens_wizard_and_opens_conversation_after_create', async () => {
    const created = { id: 'b-shell', name: 'Shell Bot', role: '', instructions: '' }
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [], categories: [], stale: false }
    }), {
      refreshBots: vi.fn(async () => {
        store.setSnapshot(prev => ({
          ...prev,
          bots: {
            ...prev.bots,
            value: {
              ...prev.bots.value,
              bots: [...prev.bots.value.bots, { ...created, sessionId: 's-shell' }]
            }
          }
        }))
      })
    })
    const runtime = {
      avatar: vi.fn(async () => null),
      createBot: vi.fn(async () => created)
    }
    const api = { health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) }
    const sessions = fakeSessions()
    const ui = { openSession: vi.fn(), startSession: vi.fn(), pickDirectory: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions,
      ui,
      locale: fakeLocale('zh'),
      t: zhT
    }))

    await click(findButton(container, '新建 Bot'))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    expect(dialog).toBeTruthy()
    await changeValue(dialog.querySelector('[data-create-field="name"]'), 'Shell Bot')
    await submitForm(dialog.querySelector('form'))
    await flush()
    await flush()

    expect(runtime.createBot).toHaveBeenCalledTimes(1)
    expect(runtime.createBot.mock.calls[0][0]).not.toHaveProperty('sessionId')
    expect(store.refreshBots).toHaveBeenCalled()
    expect(sessions.refresh).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('s-shell', 'explicit-session')
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeNull()
  })

  it('shell_uses_bot_session_map_when_refreshed_bot_lacks_session_id', async () => {
    const created = { id: 'b-map', name: 'Mapped Bot' }
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [], categories: [], stale: false }
    }), {
      refreshBots: vi.fn(async () => {
        store.setSnapshot(prev => ({
          ...prev,
          bots: {
            ...prev.bots,
            value: { ...prev.bots.value, bots: [...prev.bots.value.bots, created] }
          },
          desktop: {
            ...prev.desktop,
            sessions: { ...prev.desktop.sessions, 's-map': { botId: 'b-map', source: 'import' } }
          }
        }))
      })
    })
    const runtime = { avatar: vi.fn(async () => null), createBot: vi.fn(async () => created) }
    const sessions = fakeSessions()
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api: { health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) },
      runtime,
      sessions,
      ui,
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await click(findButton(container, '新建 Bot'))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), 'Mapped Bot')
    await submitForm(dialog.querySelector('form'))
    await flush()
    await flush()
    expect(sessions.refresh).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('s-map', 'explicit-session')
  })

  it('shell_shows_a_notice_when_created_bot_session_cannot_be_found', async () => {
    const created = { id: 'b-nosession', name: 'No Session' }
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [], categories: [], stale: false }
    }), {
      refreshBots: vi.fn(async () => {
        store.setSnapshot(prev => ({
          ...prev,
          bots: {
            ...prev.bots,
            value: { ...prev.bots.value, bots: [...prev.bots.value.bots, created] }
          }
        }))
      })
    })
    const runtime = { avatar: vi.fn(async () => null), createBot: vi.fn(async () => created) }
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api: { health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })) },
      runtime,
      sessions: fakeSessions(),
      ui,
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await click(findButton(container, '新建 Bot'))
    const dialog = container.querySelector('[data-bot-dialog="create"]')
    await changeValue(dialog.querySelector('[data-create-field="name"]'), 'No Session')
    await submitForm(dialog.querySelector('form'))
    await flush()
    await flush()
    expect(ui.openSession).not.toHaveBeenCalled()
    const notice = container.querySelector('[data-bot-create-notice]')
    expect(notice).toBeTruthy()
    expect(notice.textContent).toContain(zhT('create.botNotFound'))
  })

  it('shell_market_entry_opens_wizard_with_entry_detail', async () => {
    const entry = catalogEntry()
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [entry], categories: [], stale: false }
    }))
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(),
      bindBot: vi.fn()
    }
    const runtime = { avatar: vi.fn(async () => null), importTemplate: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions: fakeSessions(),
      ui: { openSession: vi.fn(), startSession: vi.fn() },
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await flush()
    const enterpriseSection = container.querySelector('[data-dsh-bots-section="team"]')
    await click(findButton(enterpriseSection, '创建'))
    const detail = container.querySelector('[data-bot-dialog="create"] [data-create-detail]')
    expect(detail).toBeTruthy()
    expect(detail.textContent).toContain('销售 Bot')
    expect(detail.textContent).toContain('SLACK_BOT_TOKEN')
  })

  it('shell_market_create_surfaces_credentials_hint_after_success', async () => {
    const entry = catalogEntry()
    const dl = downloadFixture(entry)
    const store = createFakeStore(snapshotFixture({
      bots: [botFixture()],
      catalog: { status: 'ready', entries: [entry], categories: [], stale: false }
    }), {
      refreshBots: vi.fn(async () => {
        store.setSnapshot(prev => ({
          ...prev,
          bots: {
            ...prev.bots,
            value: {
              ...prev.bots.value,
              bots: [...prev.bots.value.bots, { id: 'b-mkt', name: '销售 Bot', sessionId: 's-mkt' }]
            }
          }
        }))
      })
    })
    const api = {
      health: vi.fn(async () => ({ ok: true, desktopVersion: '0.17.0' })),
      download: vi.fn(async () => dl),
      bindBot: vi.fn(async () => ({ bindings: {} }))
    }
    const runtime = {
      avatar: vi.fn(async () => null),
      importTemplate: vi.fn(async () => ({
        botId: 'b-mkt',
        created: true,
        updated: false,
        version: dl.manifest.version,
        source: dl.source,
        overrides: [],
        warnings: [],
        template: {}
      })),
      updateBot: vi.fn()
    }
    const sessions = fakeSessions()
    const ui = { openSession: vi.fn(), startSession: vi.fn() }
    await renderElement(React.createElement(BotsShell, {
      store,
      api,
      runtime,
      sessions,
      ui,
      locale: fakeLocale('zh'),
      t: zhT
    }))
    await flush()
    const teamSection = container.querySelector('[data-dsh-bots-section="team"]')
    await click(findButton(teamSection, '创建'))
    await flush()
    await submitForm(container.querySelector('[data-bot-dialog="create"] form'))
    await flush()
    await flush()

    expect(api.download).toHaveBeenCalledWith({ id: 'e1', version: '1.2.0' })
    expect(api.bindBot).toHaveBeenCalledWith('b-mkt', { ...dl.source, generationId: dl.generationId })
    expect(runtime.updateBot).not.toHaveBeenCalled()
    expect(store.refreshDesktop).toHaveBeenCalled()
    expect(ui.openSession).toHaveBeenCalledWith('s-mkt', 'explicit-session')
    expect(container.querySelector('[data-bot-dialog="create"]')).toBeNull()
    const notice = container.querySelector('[data-bot-create-notice]')
    expect(notice).toBeTruthy()
    expect(notice.textContent).toContain(zhT('create.credentialsHint'))
  })
})
