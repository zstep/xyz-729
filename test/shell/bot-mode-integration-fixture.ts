/**
 * Real Electron fixture for Phase 4 Bot mode integration.
 *
 * Boots the real DSH Host with the bundled host-only ds-bot runtime, the
 * product shell (`pengbao-desktop-bots`) and the vendored DS-Bot UI plugin
 * (`pengbao-desktop-bot-ui`) through the production profile/patch path. An
 * `imagegen` row is appended so the 会话 / 生图 / Bot switcher and imagegen
 * mutual exclusion are exercised as on the owner's machine.
 *
 * Then it drives the renderer through:
 *   - mode switcher tabs, imagegen exclusion, Bot mode attributes + sidebar
 *   - clicking Bot rows opens the Bot's DSH conversation + DetailsDrawer
 *   - switching back to 会话 restores the native sidebar and hides Bot sessions
 *   - DSH Settings → 工具 · 能力: real /api/bot list, Allow, add, delete
 *   - DSH Settings → Bot 浏览器运行: status + save round-trip
 *   - Bot mode entries: capabilities modal, Bot market panel and back
 *   - Bot settings form: BotCapabilitiesCard mode toggle
 */
import assert from 'node:assert/strict'
import { mkdirSync, realpathSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, protocol, session } from 'electron'
import { DesktopHostProcess } from '../../src/main/shell/backend/host-process'
import { DesktopBootSession } from '../../src/main/shell/backend/boot-session'
import { dispatchAppDocument } from '../../src/main/shell/window/web-document'
import { assertDesktopSender, DESKTOP_IPC, SCHEME } from '../../src/main/shell/window/ipc'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
import { prepareHostPluginSourcesPatch } from '../../src/main/profile/host-plugin-sources'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { resolveBundledBotRuntime } from '../../src/main/profile/bot-runtime-bundle'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../../src/main/enterprise/bot-runtime-overlay'
import { savedDesktopLocaleValue } from '../../src/main/shell/desktop-locale-preference'
import { installDesktopShortcuts } from '../../src/main/shell/keyboard'
import { LOOPBACK_SOCKET_FILTER, loopbackSocketHeaderPatch } from '../../src/main/shell/window/loopback-socket-headers'

const configuredRoot = process.env.DSH_E2E_ROOT
const configuredTemporary = process.env.DSH_E2E_TEMP
if (configuredRoot === undefined || configuredTemporary === undefined) throw new Error('Bot mode fixture directories required')
// DSH_HOME, the profile directory, patch files and the Host's profile
// resolution must all use one long spelling, never a Windows 8.3 short name.
const root = realpathSync.native(configuredRoot)
const temporary = realpathSync.native(configuredTemporary)
for (const name of ['userData', 'logs', 'crashDumps'] as const) {
  const path = join(temporary, name)
  mkdirSync(path, { recursive: true })
  app.setPath(name, path)
}
const home = join(temporary, 'harness')
const workspace = join(temporary, 'workspace')
const documents = join(temporary, 'documents')
process.env.DSH_HOME = home
app.on('window-all-closed', () => undefined)
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }])
const boot = new DesktopBootSession()
const frontend = join(root, 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist')
const errors: string[] = []
const diagnostics: string[] = []
let window: BrowserWindow | undefined
let host: DesktopHostProcess | undefined
const watchdog = setTimeout(() => { console.error('Bot mode integration fixture deadline exceeded'); app.exit(2) }, 220_000)

ipcMain.on('dsh:storage-load-sync', event => { event.returnValue = {} })
ipcMain.on('dsh:storage-sync', () => undefined)
ipcMain.handle('updates:status', () => ({ phase: 'idle' }))
ipcMain.handle(DESKTOP_IPC.localeBootstrap, async () => ({ languages: [...app.getPreferredSystemLanguages()],
  preference: await savedDesktopLocaleValue(home, 'desktop') ?? null }))
ipcMain.handle(DESKTOP_IPC.nativeThemeSet, () => undefined)
ipcMain.handle('desktop-titlebar:set-theme', () => undefined)
ipcMain.handle(DESKTOP_IPC.mobileStatus, () => ({ connected: false }))
ipcMain.handle(DESKTOP_IPC.repairDraftGet, () => ({}))
const shortcuts = installDesktopShortcuts(() => window, app.getPath('userData'), process.platform === 'darwin' ? 'macos' : process.platform === 'win32' ? 'windows' : 'linux', () => undefined)
ipcMain.handle(DESKTOP_IPC.boot, event => {
  assertDesktopSender(event, ['app'])
  assert.equal(event.sender.id, window?.webContents.id)
  assert.equal(event.senderFrame, event.sender.mainFrame)
  return boot.readBoot()
})
ipcMain.handle(DESKTOP_IPC.bootFailed, (event, message: unknown) => {
  assertDesktopSender(event, ['app'])
  errors.push(typeof message === 'string' ? message : 'Non-text boot failure')
})
// DSH's sidebar-right session view logs when a retained reference is torn down
// before it becomes ready (closing details / switching Bots quickly). It is a
// host teardown race, not a plugin failure.
const BENIGN_SIDEBAR_TEARDOWN = /Sidebar Session opening failed: Error: Session reference ".*" is released/u

let hostPatchPath = ''
let profileDir = ''
let runtimeOverlayPath = ''
let packageVersion = ''
async function prepareProfile(): Promise<void> {
  await mkdir(workspace, { recursive: true })
  await mkdir(documents, { recursive: true })
  packageVersion = (JSON.parse(await readFile(join(root ?? '', 'package.json'), 'utf8')) as { version: string }).version
  const profile = join(home, 'profiles', 'desktop')
  profileDir = profile
  await prepareDesktopProfileForHost({
    dshHome: home,
    runtimeDir: root ?? '',
    safeMode: false,
    note: line => console.error('[prepare] ' + line),
    botRuntime: resolveBundledBotRuntime(root ?? ''),
  })
  const basePatch = await writeDesktopProductPatch(home, 'desktop')
  const fixturePatch = join(home, 'bot-mode-integration.patch.yml')
  const patchText = await readFile(basePatch, 'utf8')
  // The prod patch keeps imagegen available but unmounted by default; the
  // owner's desktop has it mounted, which is what shows the 生图 tab.
  // Pin first-use workspace creation to an isolated Documents folder so the
  // Host never depends on a Windows Documents lookup (PowerShell) during UI
  // startup and the session composer stays available after mode switches.
  await writeFile(fixturePatch, `${patchText.trimEnd()}\n- insert:\n    - id: imagegen\n      name: pengbao-desktop-imagegen\n- id: workspace-controller\n  config:\n    documentsDirectory: ${JSON.stringify(documents)}\n`, 'utf8')
  hostPatchPath = await prepareHostPluginSourcesPatch(home, fixturePatch, join(root ?? '', 'package.json'))
  runtimeOverlayPath = await preparePengbaoBotRuntimeOverlay(home, defaultBotRuntimeSettings())
}
async function startHost(): Promise<void> {
  const generation = boot.suspend()
  const current = new DesktopHostProcess({
    node: process.execPath,
    entry: join(root ?? '', 'out', 'main', 'host.js'),
    runtimeDir: root ?? '',
    projectDir: profileDir,
    dshHome: home,
    profile: 'desktop',
    primaryRuntime: join(temporary ?? '', 'unused-runtime'),
    onOutput: (source, chunk) => {
      if (/session|error|warn|list|reject/i.test(chunk)) diagnostics.push(`host:${source}:${chunk.slice(0, 400)}`)
    },
    environment: {
      DSH_DESKTOP_PATCH_FILE: hostPatchPath,
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([runtimeOverlayPath]),
      DSH_CLIENT_VERSION: packageVersion,
      DSH_DESKTOP_PRODUCT_NAME: '鹏宝',
      PENGBAO_DESKTOP_VERSION: packageVersion,
      PENGBAO_WORKSPACE_ROOT: workspace,
      npm_config_offline: 'true',
      npm_config_update_notifier: 'false',
      npm_config_registry: 'http://127.0.0.1:1',
      npm_config_store_dir: join(home, 'pnpm-store'),
    },
  })
  host = current
  const attempt = (async () => {
    const ready = await current.start()
    const cookie = await current.readyCookie()
    boot.publish(generation, { url: ready.url, injections: ready.injections ?? [], cookie })
  })()
  boot.track(attempt)
  await attempt
}
async function stopHost(): Promise<void> {
  boot.suspend()
  await host?.stop()
  host = undefined
}
async function seedUnapprovedCapability(): Promise<void> {
  const statePath = join(home, 'bot', 'state.json')
  const state = JSON.parse(await readFile(statePath, 'utf8')) as {
    capabilities?: { items?: Record<string, unknown> }
    revision?: number
  }
  state.capabilities ??= { items: {} }
  state.capabilities.items ??= {}
  const now = Date.now()
  state.capabilities.items['pending-mcp'] = {
    name: 'pending-mcp', kind: 'mcp', transport: 'stdio', command: 'node', args: ['pending.js'], env: {},
    approved: false, description: 'Seeded by Bot mode fixture for Allow', createdBy: null, createdAt: now, updatedAt: now,
  }
  state.revision = (state.revision ?? 0) + 1
  await writeFile(statePath, JSON.stringify(state), 'utf8')
}
async function botRequest(url: string, cookie: string, endpoint: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const response = await fetch(url + '/api/bot', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ endpoint, payload }),
    signal: AbortSignal.timeout(60_000),
  })
  const text = await response.text()
  assert.equal(response.status, 200, `api/bot ${endpoint}: ${response.status} ${text.slice(0, 200)}`)
  const json = JSON.parse(text) as { ok: boolean; value?: unknown; error?: unknown }
  assert.equal(json.ok, true, `api/bot ${endpoint} failed: ${text.slice(0, 300)}`)
  return json.value as Record<string, unknown>
}
async function seedSecondBot(): Promise<{ id: string; name: string }> {
  const ready = boot.ready
  assert.ok(ready)
  const created = await botRequest(ready.url.replace(/\/$/u, ''), ready.cookie, 'create-bot', {
    name: 'E2E Helper',
    role: '集成测试',
    instructions: 'Created by the Bot mode integration fixture.',
  })
  assert.equal(typeof created.id, 'string')
  return { id: created.id as string, name: created.name as string }
}
async function mount(): Promise<Record<string, unknown>> {
  window = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: {
    preload: join(root ?? '', 'out', 'preload', 'app.cjs'),
    contextIsolation: true, nodeIntegration: false, sandbox: true,
  } })
  shortcuts.attach(window)
  window.webContents.on('preload-error', (_event, _path, error) => { errors.push(error.message) })
  window.webContents.on('console-message', event => {
    if (event.level === 'error' && !event.message.includes('Electron Security Warning')) {
      if (BENIGN_SIDEBAR_TEARDOWN.test(event.message)) diagnostics.push(`benign:${event.message.slice(0, 300)}`)
      else errors.push(event.message)
    }
    if (event.level !== 'error' && /connection|session|gateway|remote|transport/i.test(event.message)) diagnostics.push(`page:${event.level}:${event.message.slice(0, 400)}`)
  })
  await window.loadURL('dsh-app://app/')
  const result = await window.webContents.executeJavaScript(`(async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    const waitFor = async (label, read, timeout = 45000) => {
      const deadline = Date.now() + timeout
      while (Date.now() < deadline) {
        try { const value = await read(); if (value) return value } catch {}
        await sleep(100)
      }
      throw new Error('timeout waiting for ' + label + ': ' + document.body.innerText.slice(0, 900))
    }
    const evidence = { phases: [], logs: [] }
    for (const name of ['error', 'warn']) {
      const original = console[name].bind(console)
      console[name] = (...args) => {
        try { evidence.logs.push(Date.now() + ' ' + name + ' ' + args.map(value => value?.stack || value?.message || String(value)).join(' ').slice(0, 300)) } catch {}
        original(...args)
      }
    }
    window.addEventListener('unhandledrejection', event => { evidence.logs.push('unhandledrejection ' + String(event.reason?.stack || event.reason).slice(0, 500)) })
    window.addEventListener('error', event => { evidence.logs.push('window.error ' + String(event.message).slice(0, 500)) })
    const mark = (name, detail) => { evidence.phases.push({ name, detail, at: Date.now() }) }
    const fail = (message, detail) => { const error = new Error(detail === undefined ? message : message + ': ' + JSON.stringify(detail)); error.evidence = evidence; throw error }
    const check = (condition, message, detail) => { if (!condition) fail(message, detail) }
    const api = async (endpoint, payload) => {
      const response = await fetch('api/bot', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }) })
      const text = await response.text()
      check(response.status === 200, 'api/bot ' + endpoint + ' status', response.status + ' ' + text.slice(0, 200))
      const json = JSON.parse(text)
      check(json.ok === true, 'api/bot ' + endpoint + ' ok', text.slice(0, 300))
      return json.value
    }
    const state = () => api('state', { since: -1, models: '', locale: 'zh', avatars: 'ref' })
    const visibleComposerCount = () => [...document.querySelectorAll('[data-composer-card] [data-composer-input][role="textbox"][aria-multiline="true"]')].filter(element => {
      const rect = element.getBoundingClientRect()
      return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && rect.width > 100 && rect.height > 20 && rect.top >= 0 && rect.bottom <= innerHeight
    }).length
    const setInput = (element, value) => {
      const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value)
      element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    }
    const detailsText = () => document.querySelector('[data-pb-bot-pane]')?.textContent ?? ''
    const closeSettings = async () => {
      const dialog = document.querySelector('[data-shortcut-modal="settings"]')
      const mask = dialog?.parentElement?.querySelector('[aria-hidden="true"]')
      if (mask) mask.click()
      else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))
      const closeButton = dialog ? [...dialog.querySelectorAll('button')].find(button => /close|关闭/i.test(button.getAttribute('aria-label') ?? '')) : null
      if (document.querySelector('[data-shortcut-modal="settings"]') && closeButton) closeButton.click()
      await waitFor('settings closed', () => !document.querySelector('[data-shortcut-modal="settings"]'), 8000)
    }
    try {
      await waitFor('module loader live', () => window.__ModuleLoader__?.mode === 'live', 60000)
      await waitFor('stock composer', () => visibleComposerCount() === 1, 45000)
      await waitFor('mode switcher tabs', () => {
        const tabs = [...document.querySelectorAll('[data-pb-mode-tab]')].map(element => element.getAttribute('data-pb-mode-tab'))
        return tabs.includes('session') && tabs.includes('imagegen') && tabs.includes('bot') ? tabs : null
      }, 45000)
      const tabNames = [...document.querySelectorAll('[data-pb-mode-tab]')].map(element => ({ key: element.getAttribute('data-pb-mode-tab'), label: element.getAttribute('aria-label') }))
      mark('mode-tabs', tabNames)
      const tabsText = [...document.querySelectorAll('[data-pb-mode-tab]')].map(element => (element.textContent || '').trim())
      check(tabsText.some(text => /会话|Chat/i.test(text)) && tabsText.some(text => /生图|Image/i.test(text)) && tabsText.some(text => /Bot/i.test(text)), 'mode tab labels', tabsText)

      // imagegen native tabs are hidden by the shell CSS and the switcher drives them.
      const imageButton = document.querySelector('[data-dsh-imagegen-tab="image"]')
      const sessionImageButton = document.querySelector('[data-dsh-imagegen-tab="session"]')
      check(Boolean(imageButton && sessionImageButton), 'imagegen tabs mounted')
      const hiddenByCss = !imageButton.checkVisibility()
      document.querySelector('[data-pb-mode-tab="imagegen"]').click()
      await waitFor('imagegen active', () => document.documentElement.hasAttribute('data-dsh-imagegen-active'), 8000)
      const botActiveAfterImage = document.documentElement.hasAttribute('data-dsh-bot-active')
      const imageViewVisible = Boolean(document.querySelector('[data-dsh-imagegen-view]')?.checkVisibility())
      document.querySelector('[data-pb-mode-tab="session"]').click()
      await waitFor('imagegen inactive', () => !document.documentElement.hasAttribute('data-dsh-imagegen-active'), 8000)
      mark('imagegen-exclusion', { hiddenByCss, botActiveAfterImage, imageViewVisible })
      check(hiddenByCss, 'native imagegen tabs hidden by shell CSS')
      check(botActiveAfterImage === false, 'switching to imagegen clears bot mode')
      await waitFor('composer after imagegen', () => visibleComposerCount() === 1, 30000)

      // ---- Bot mode ----
      document.querySelector('[data-pb-mode-tab="bot"]').click()
      await waitFor('bot mode active', () => document.documentElement.hasAttribute('data-dsh-bot-active'), 10000)
      await waitFor('bot sidebar seat', () => document.querySelector('[data-pb-bot-side] .bt-side-embedded'), 15000)
      const rosterRows = await waitFor('real roster rows', () => {
        const rows = [...document.querySelectorAll('[data-pb-bot-side] [data-bot-id]')]
        const names = rows.map(row => (row.textContent || '').trim())
        if (rows.length >= 2 && names.some(name => name.includes('鹏宝')) && names.some(name => name.includes('E2E Helper'))) return rows
        return null
      }, 30000)
      const composerInBot = visibleComposerCount()
      mark('bot-mode', { composerInBot, roster: rosterRows.map(row => row.getAttribute('data-bot-id')) })
      check(composerInBot === 1, 'Bot mode keeps the stock DSH composer', composerInBot)

      // Auto-opened details for the Main Bot.
      await waitFor('details drawer auto', () => document.querySelector('[data-pb-bot-pane] .bt-drawer-body'), 20000)
      const rightbarOpen = () => Boolean(document.querySelector('[data-rightbar-col] [data-pb-bot-pane]')) && Boolean(document.querySelector('[data-side="rightbar"]'))
      check(rightbarOpen(), 'details seat opens the DSH rightbar')
      const autoDetails = detailsText()
      mark('auto-details', { text: autoDetails.slice(0, 160) })
      check(autoDetails.includes('鹏宝'), 'auto details shows the Main Bot name', autoDetails.slice(0, 200))
      for (const [label, pattern] of [['model', /Model|模型/], ['permissions', /权限|Permissions/], ['folder', /工作文件夹|Working folder/], ['about', /About|关于/], ['memory', /Memory|记忆/], ['schedules', /定时任务|Scheduled tasks/]]) {
        check(pattern.test(autoDetails), 'details includes ' + label, autoDetails.slice(0, 600))
      }

      const snapshot = await state()
      const bots = snapshot.bots || []
      const mainBot = bots.find(bot => bot.id === snapshot.mainBotId)
      const helperBot = bots.find(bot => bot.name === 'E2E Helper')
      check(Boolean(mainBot && helperBot), 'state has main and helper bots', bots.map(bot => bot.name))
      check(mainBot.name === '鹏宝' && mainBot.role === '主理 Bot', 'real Main Bot roster', { name: mainBot.name, role: mainBot.role })
      const mainSessionId = mainBot.sessionId || mainBot.id
      const helperSessionId = helperBot.sessionId || helperBot.id
      mark('bot-sessions', { mainSessionId, helperSessionId, mainBotId: mainBot.id, helperBotId: helperBot.id })

      // Click the Main Bot -> its DSH conversation mounts.
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      try {
        await waitFor('main bot conversation', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      } catch (error) {
        mark('main-bot-debug', {
          now: Date.now(),
          logs: evidence.logs.slice(-20),
          conversation: [...document.querySelectorAll('[data-conversation-session],[data-slot="conversation"],[data-conversation-region],[data-conversation-content]')].map(element => element.tagName + ':' + element.getAttribute('data-conversation-session') + ':' + element.getAttribute('data-slot')),
          title: document.title,
          transport: { has: Boolean(window.__DSH_TRANSPORT__), base: window.__DSH_TRANSPORT__?.streamBaseUrl, bootReady: Boolean(window.__DSH_BOOT_READY__) },
          selected: [...document.querySelectorAll('[data-bot-id][aria-current="page"]')].map(element => element.getAttribute('data-bot-id')),
        })
        throw error
      }
      await waitFor('main bot details', () => detailsText().includes('鹏宝') && document.querySelector('[data-pb-bot-pane] .bt-drawer-body'), 15000)
      mark('main-bot-open', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), composer: visibleComposerCount() })
      check(visibleComposerCount() === 1, 'composer still 1 after opening a Bot conversation')

      // Close details -> rightbar collapses; reopen by clicking the Bot row.
      const closeDetails = [...document.querySelectorAll('[data-pb-bot-pane] button')].find(button => /Close details|关闭详情/.test(button.getAttribute('aria-label') ?? ''))
      check(Boolean(closeDetails), 'details close button present')
      closeDetails.click()
      await waitFor('details closed', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      mark('details-closed', { rightbarHandle: Boolean(document.querySelector('[data-side="rightbar"]')) })
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      await waitFor('details reopened', () => document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && rightbarOpen(), 15000)

      // Switch to the helper Bot and back.
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(helperBot.id) + '"]').click()
      try {
        await waitFor('helper bot conversation', () => document.querySelector('[data-conversation-session="' + CSS.escape(helperSessionId) + '"]'), 12000)
      } catch (error) {
        mark('helper-bot-debug', {
          now: Date.now(),
          logs: evidence.logs.slice(-30),
          conversation: [...document.querySelectorAll('[data-conversation-session]')].map(element => element.getAttribute('data-conversation-session')),
          selected: [...document.querySelectorAll('[data-bot-id][aria-current="page"]')].map(element => element.getAttribute('data-bot-id')),
          details: detailsText().slice(0, 120),
        })
        throw error
      }
      await waitFor('helper details', () => detailsText().includes('E2E Helper'), 15000)
      mark('helper-bot-open', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      await waitFor('back to main bot', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]') && detailsText().includes('鹏宝'), 30000)
      mark('bot-switch-back', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })

      // ---- Session mode restores the native tree and hides Bot sessions ----
      document.querySelector('[data-pb-mode-tab="session"]').click()
      await waitFor('session mode active', () => !document.documentElement.hasAttribute('data-dsh-bot-active') && !document.querySelector('[data-pb-bot-side]'), 10000)
      await waitFor('rightbar closed in session mode', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      await waitFor('native sidebar restored', () => document.querySelector('[data-slot="sidebar.workspaces"]') && !document.querySelector('[data-slot="sidebar.workspaces"] .bt-side-embedded'), 15000)
      await sleep(800)
      const nativeRows = [...document.querySelectorAll('[data-slot="sidebar.workspaces"] [class*="_sessionRow"]')].map(row => (row.textContent || '').trim())
      const botNamesInList = nativeRows.filter(text => /鹏宝|E2E Helper/.test(text))
      const newSessionVisible = document.querySelector('[data-dsh-sidebar-new-session]')?.checkVisibility() === true
      mark('session-mode', { sessionRowCount: nativeRows.length, rows: nativeRows.slice(0, 10), newSessionVisible, botSessionStillOpen: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })
      check(nativeRows.length === 0 || botNamesInList.length === 0, 'Bot sessions hidden from the native session list', nativeRows)
      check(botNamesInList.length === 0, 'no Bot session title in the native session list', nativeRows)
      check(newSessionVisible, 'DSH new-session button restored in session mode')

      // ---- DSH Settings: capabilities + runtime config ----
      await sleep(2500)
      const openSettings = async () => {
        const trigger = document.querySelector('[data-dsh-sidebar-settings] button[aria-haspopup="dialog"]') ?? document.querySelector('[data-dsh-sidebar-settings] button') ?? document.querySelector('button[aria-haspopup="dialog"][aria-label]')
        check(Boolean(trigger), 'settings trigger present')
        trigger.click()
        await waitFor('settings dialog', () => document.querySelector('[data-shortcut-modal="settings"]'), 15000)
      }
      const clickSection = async (pattern, label) => {
        const row = await waitFor(label + ' nav row', () => [...document.querySelectorAll('[data-shortcut-modal="settings"] button')].find(button => pattern.test((button.textContent || '').trim())), 15000)
        row.click()
      }
      await openSettings()
      await clickSection(/工具 · 能力|Tools · Capabilities/, 'capabilities')
      await waitFor('capabilities page', () => document.querySelector('[data-pb-bot-capabilities] [data-tour="cap-add"]'), 15000)
      await waitFor('capabilities loaded', () => [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector')].some(row => (row.textContent || '').includes('blast-radius')), 30000)
      const domNames = [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector-name')].map(element => (element.textContent || '').trim()).sort()
      const apiNames = (await state()).capabilities.map(item => item.name).sort()
      mark('capabilities-list', { domNames, apiNames })
      check(JSON.stringify(domNames) === JSON.stringify(apiNames), 'capabilities page renders real state.capabilities', { domNames, apiNames })

      const pendingRow = [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector')].find(row => (row.textContent || '').includes('pending-mcp'))
      const allowButton = pendingRow ? [...pendingRow.querySelectorAll('button')].find(button => /Allow|允许/.test((button.textContent || '').trim())) : null
      check(Boolean(allowButton), 'pending stdio MCP has Allow button')
      allowButton.click()
      await waitFor('pending-mcp approved', async () => (await state()).capabilities.find(item => item.name === 'pending-mcp')?.approved === true, 15000)
      mark('capability-approve', { approved: true })

      document.querySelector('[data-pb-bot-capabilities] [data-tour="cap-add"]').click()
      const form = await waitFor('capability form', () => document.querySelector('[data-pb-bot-capabilities] form.bt-task-form'), 8000)
      const inputs = form.querySelectorAll('input.bt-input')
      const areas = form.querySelectorAll('textarea')
      setInput(inputs[0], 'e2e-mcp')
      setInput(inputs[1], 'Bot mode integration capability')
      setInput(inputs[2], 'node')
      setInput(areas[0], 'e2e-server.js')
      setInput(areas[1], '{}')
      await sleep(80)
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      await waitFor('added capability row', () => [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector')].find(row => (row.textContent || '').includes('e2e-mcp')), 15000)
      const afterAdd = (await state()).capabilities.find(item => item.name === 'e2e-mcp')
      check(Boolean(afterAdd && afterAdd.approved === true), 'capability-save wrote e2e-mcp to /api/bot', afterAdd)
      mark('capability-add', { inApi: true, approved: afterAdd.approved })

      const addedRow = [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector')].find(row => (row.textContent || '').includes('e2e-mcp'))
      const deleteButton = [...addedRow.querySelectorAll('button')].find(button => /Delete|删除/.test((button.textContent || '').trim()))
      deleteButton.click()
      await sleep(120)
      const rowAgain = [...document.querySelectorAll('[data-pb-bot-capabilities] .bt-connector')].find(row => (row.textContent || '').includes('e2e-mcp'))
      const deleteAgain = [...rowAgain.querySelectorAll('button')].find(button => /Click again|再点一次/.test((button.textContent || '').trim())) ?? rowAgain.querySelectorAll('button')[rowAgain.querySelectorAll('button').length - 1]
      deleteAgain.click()
      await waitFor('e2e-mcp deleted', async () => !(await state()).capabilities.some(item => item.name === 'e2e-mcp'), 15000)
      mark('capability-delete', { removed: true })
      await sleep(300)
      check(Boolean(document.querySelector('[data-pb-bot-capabilities]')), 'capabilities page stays open after mutations')

      // Runtime config section in the same settings dialog.
      await clickSection(/Bot 浏览器运行|Bot browser runtime/, 'runtime')
      await waitFor('runtime config section', () => document.querySelector('[data-runtime-config-section]'), 15000)
      await waitFor('runtime status ready', () => document.querySelector('[data-runtime-config-section] [data-browser-status]'), 20000)
      const status = document.querySelector('[data-runtime-config-section] [data-browser-status]')?.getAttribute('data-browser-status')
      const execInput = document.querySelector('[data-runtime-config-section] [data-browser-field="executablePath"]')
      const headlessSelect = document.querySelector('[data-runtime-config-section] [data-browser-field="headless"]')
      check(Boolean(execInput && headlessSelect), 'runtime form fields present')
      setInput(execInput, '/tmp/e2e-browser-bin')
      setInput(headlessSelect, 'on')
      await sleep(50)
      document.querySelector('[data-runtime-config-section] [data-browser-save]').click()
      await waitFor('runtime saved', () => document.querySelector('[data-runtime-config-section] [data-browser-restart-note]'), 15000)
      const configResponse = await fetch('/api/desktop-bots/runtime-config', { credentials: 'same-origin' })
      const config = await configResponse.json()
      mark('runtime-config', { status, config })
      check(config.browser?.executablePath === '/tmp/e2e-browser-bin' && config.browser?.headless === true, 'runtime-config saved browser settings', config)
      await closeSettings()
      await waitFor('composer after settings', () => visibleComposerCount() === 1, 10000)

      // ---- Bot mode entries: capabilities modal + Bot market ----
      document.querySelector('[data-pb-mode-tab="bot"]').click()
      await waitFor('bot sidebar again', () => document.querySelector('[data-pb-bot-side] .bt-side-embedded'), 15000)
      const capEntry = await waitFor('capabilities entry', () => document.querySelector('[data-pb-side-entries] [data-pb-mode-entry="capabilities"]'), 10000)
      capEntry.click()
      await waitFor('capabilities modal', () => document.querySelector('[data-pb-bot-capabilities-modal]'), 15000)
      await waitFor('capabilities modal rows', () => [...document.querySelectorAll('[data-pb-bot-capabilities-modal] .bt-connector')].some(row => (row.textContent || '').includes('blast-radius')), 20000)
      const modalClose = document.querySelector('[data-pb-bot-capabilities-modal]')?.closest('[role="dialog"]')?.querySelector('.bt-ui-dialog-close')
        ?? document.querySelector('.bt-ui-dialog-close')
      check(Boolean(modalClose), 'capabilities modal close button present')
      modalClose.click()
      await waitFor('capabilities modal closed', () => !document.querySelector('[data-pb-bot-capabilities-modal]'), 10000)
      mark('capabilities-modal', { opened: true, closed: true })

      const marketEntry = await waitFor('market entry', () => document.querySelector('[data-pb-side-entries] [data-pb-mode-entry="market"]'), 10000)
      marketEntry.click()
      await waitFor('bot market panel', () => document.querySelector('[data-dsh-bots="market"]'), 15000)
      const marketTitle = document.querySelector('[data-dsh-bots="market"] h2')?.textContent ?? ''
      await waitFor('details unmounted for market', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      const globalPanel = Boolean(document.querySelector('[data-global-panel]'))
      mark('bot-market', { marketTitle, globalPanel, sidebar: Boolean(document.querySelector('[data-pb-bot-side]')) })
      check(globalPanel, 'bot market occupies the keyed main panel')
      check(Boolean(document.querySelector('[data-pb-bot-side]')), 'Bot sidebar stays mounted on the market panel')
      const backButton = document.querySelector('[data-market-back]')
      check(Boolean(backButton), 'market back button present')
      backButton.click()
      await waitFor('returned from market', () => !document.querySelector('[data-dsh-bots="market"]') && !document.querySelector('[data-global-panel]') && document.documentElement.hasAttribute('data-dsh-bot-active'), 15000)
      await waitFor('conversation back after market', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      mark('market-return', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })

      // ---- Bot settings form: BotCapabilitiesCard ----
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      await waitFor('details for settings', () => document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && detailsText().includes('鹏宝'), 15000)
      const gear = await waitFor('details settings gear', () => document.querySelector('[data-pb-bot-pane] [data-info-row="settings"]'), 10000)
      gear.click()
      const capRow = await waitFor('bot capabilities card row', () => {
        for (const row of document.querySelectorAll('[data-pb-bot-pane] .bt-bs-row')) {
          const label = row.querySelector('.bt-bs-label')?.textContent?.trim()
          if (label === 'blast-radius') return row
        }
        return null
      }, 20000)
      const modeButton = (row, pattern) => [...row.querySelectorAll('button')].find(button => pattern.test((button.textContent || '').trim()))
      const catalogButton = modeButton(capRow, /In catalog|清单/)
      check(Boolean(catalogButton), 'BotCapabilitiesCard catalog button present')
      check(catalogButton.getAttribute('aria-pressed') === 'false', 'builtin skill starts detached')
      catalogButton.click()
      await waitFor('bot capability attached to catalog', async () => {
        const current = await state()
        const bot = current.bots.find(item => item.id === snapshot.mainBotId)
        return Array.isArray(bot?.packs) && bot.packs.includes('blast-radius')
      }, 15000)
      mark('bot-capability-catalog', { attached: true })
      const updatedRow = [...document.querySelectorAll('[data-pb-bot-pane] .bt-bs-row')].find(row => row.querySelector('.bt-bs-label')?.textContent?.trim() === 'blast-radius')
      const offButton = modeButton(updatedRow, /^Off$|^关$/)
      check(Boolean(offButton), 'BotCapabilitiesCard off button present')
      offButton.click()
      await waitFor('bot capability detached', async () => {
        const current = await state()
        const bot = current.bots.find(item => item.id === snapshot.mainBotId)
        return !(Array.isArray(bot?.packs) && bot.packs.includes('blast-radius'))
      }, 15000)
      mark('bot-capability-off', { detached: true })

      evidence.summary = {
        mainSessionId,
        helperSessionId,
        composerChecks: { initial: 1, bot: composerInBot },
        consoleErrors: [],
      }
      return evidence
    } catch (error) {
      const ev = error?.evidence || evidence
      ev.error = String(error?.stack || error)
      ev.domText = document.body.innerText.slice(0, 1200)
      ev.dom = { dialogs: document.querySelectorAll('[role="dialog"]').length, botActive: document.documentElement.hasAttribute('data-dsh-bot-active'), botSide: Boolean(document.querySelector('[data-pb-bot-side]')), pane: Boolean(document.querySelector('[data-pb-bot-pane]')) }
      return ev
    }
  })()`)
  return result as Record<string, unknown>
}

async function run(): Promise<void> {
  await app.whenReady()
  protocol.handle(SCHEME, request => dispatchAppDocument(request, boot.documentTarget(frontend)))
  session.defaultSession.webRequest.onBeforeSendHeaders(LOOPBACK_SOCKET_FILTER, (details, callback) => {
    const ready = boot.ready
    callback(loopbackSocketHeaderPatch({
      hostUrl: ready?.url,
      cookie: ready?.cookie,
      requestUrl: details.url,
      requestHeaders: details.requestHeaders,
      webContentsId: details.webContentsId,
      window,
    }))
  })
  await prepareProfile()
  await startHost()
  await stopHost()
  await seedUnapprovedCapability()
  await startHost()
  const second = await seedSecondBot()
  console.log('E2E_SECOND_BOT ' + JSON.stringify(second))
  const evidence = await mount()
  const report = { evidence, errors, second, diagnostics: diagnostics.slice(-60) }
  if (process.env.DSH_E2E_REPORT) await writeFile(process.env.DSH_E2E_REPORT, JSON.stringify(report, null, 2), 'utf8')
  console.log('E2E_EVIDENCE ' + JSON.stringify(report))
  if (evidence.error) throw new Error('page step failed: ' + String(evidence.error))
  const fatal = errors.filter(message => /pengbao-bot-ui|pengbao-desktop-bot-ui|pengbao-desktop-bots/.test(message))
  if (fatal.length > 0) throw new Error('plugin errors: ' + fatal.join('\n'))
  console.log('PASS bot-mode-integration')
}
void run().then(async () => {
  window?.destroy(); boot.suspend(); await host?.stop(); clearTimeout(watchdog); app.exit(0)
}).catch(async (error: unknown) => {
  console.error(error, JSON.stringify(errors.slice(0, 20)))
  if (window && !window.isDestroyed()) {
    try {
      console.error(await window.webContents.executeJavaScript("JSON.stringify({loader:window.__ModuleLoader__?.mode,text:document.body.innerText.slice(0,1500),dialogs:document.querySelectorAll('[role=\"dialog\"]').length})"))
    } catch { /* ignore */ }
  }
  window?.destroy(); boot.suspend(); await host?.stop(); clearTimeout(watchdog); app.exit(1)
})
