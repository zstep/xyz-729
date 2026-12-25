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
  const requestedWidth = Number.parseInt(process.env.DSH_E2E_WINDOW_WIDTH ?? '', 10)
  const requestedHeight = Number.parseInt(process.env.DSH_E2E_WINDOW_HEIGHT ?? '', 10)
  const windowWidth = Number.isFinite(requestedWidth) && requestedWidth > 0 ? requestedWidth : 1280
  const windowHeight = Number.isFinite(requestedHeight) && requestedHeight > 0 ? requestedHeight : 900
  console.log('E2E_WINDOW_REQUESTED ' + JSON.stringify({ width: windowWidth, height: windowHeight }))
  window = new BrowserWindow({ show: false, width: windowWidth, height: windowHeight, enableLargerThanScreen: true, webPreferences: {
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
    const rect = element => {
      if (!element) return null
      const box = element.getBoundingClientRect()
      return { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height), right: Math.round(box.right), bottom: Math.round(box.bottom) }
    }
    const near = (value, expected, tolerance = 2) => Math.abs(value - expected) <= tolerance
    const rightbarWidthOf = snapshot => (snapshot.rightbar ? snapshot.rightbar.w : 0)
    const expectedCenterWidth = snapshot => snapshot.viewport.w - snapshot.sidebar.w - (rightbarWidthOf(snapshot) > 1 ? rightbarWidthOf(snapshot) : 0)
    const frameElement = () => [...document.querySelectorAll('[class*="_frame"]')].find(element => element.querySelector('[class*="_sidebarCol"]') && element.querySelector('[data-pengbao-mode-content]')) ?? null
    const layoutSnapshot = () => {
      const frame = frameElement()
      const sidebar = frame?.querySelector('[class*="_sidebarCol"]') ?? null
      const center = frame?.querySelector('[class*="_centerCol"]') ?? null
      const rightbar = frame?.querySelector('[data-rightbar-col]') ?? null
      const modeContent = frame?.querySelector('[data-pengbao-mode-content]') ?? null
      const frameStyle = frame ? getComputedStyle(frame) : null
      const centerStyle = center ? getComputedStyle(center) : null
      const columns = frameStyle ? frameStyle.gridTemplateColumns.split(' ').filter(part => part !== '') : []
      const visibleInput = [...document.querySelectorAll('[data-composer-card] [data-composer-input][role="textbox"][aria-multiline="true"]')].find(element => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
      const composerCard = visibleInput?.closest('[data-composer-card]') ?? visibleInput
      const handle = frame?.querySelector('[data-side="rightbar"]') ?? null
      const botSide = document.querySelector('[data-pb-bot-side]')
      const imagegenView = document.querySelector('[data-dsh-imagegen-view]')
      const tabs = [...document.querySelectorAll('[data-pb-mode-tab]')]
      return {
        viewport: { w: innerWidth, h: innerHeight },
        frame: { rect: rect(frame), columns, template: frameStyle?.gridTemplateColumns ?? '', animating: Boolean(frame?.hasAttribute('data-animating')) },
        sidebar: rect(sidebar),
        center: rect(center),
        rightbar: rect(rightbar),
        modeContent: rect(modeContent),
        composer: rect(composerCard),
        botSide: rect(botSide),
        rightbarHandle: rect(handle),
        drawer: rect(document.querySelector('[data-rightbar-col] [data-pb-bot-pane]')),
        tabs: tabs.map(tab => ({ key: tab.getAttribute('data-pb-mode-tab'), rect: rect(tab), visible: tab.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) })),
        centerStyle: center ? { display: centerStyle.display, gridTemplateColumns: centerStyle.gridTemplateColumns, gridTemplateRows: centerStyle.gridTemplateRows } : null,
        imagegenChatCollapsed: document.documentElement.hasAttribute('data-dsh-imagegen-chat-collapsed'),
        imagegen: { rect: rect(imagegenView), visible: Boolean(imagegenView && imagegenView.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) }
      }
    }
    const checkTabsInSidebar = (snapshot, label) => {
      check(snapshot.tabs.length >= 2, label + ': mode tabs present', snapshot.tabs.map(tab => tab.key))
      for (const tab of snapshot.tabs) {
        check(tab.visible && tab.rect !== null, label + ': mode tab visible ' + tab.key, tab)
        check(tab.rect.x >= snapshot.sidebar.x - 1 && tab.rect.right <= snapshot.sidebar.right + 1 && tab.rect.w > 10, label + ': mode tab sits inside the sidebar ' + tab.key, { tab, sidebar: snapshot.sidebar })
      }
    }
    const checkComposerInMain = (snapshot, label) => {
      check(snapshot.composer !== null, label + ': composer rendered', snapshot.composer)
      check(snapshot.composer.x >= snapshot.center.x - 1 && snapshot.composer.right <= snapshot.center.right + 1 && snapshot.composer.w > 150, label + ': composer sits inside the main column', { composer: snapshot.composer, center: snapshot.center })
    }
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

      // ---- Session mode geometry: the nested desktop.mode.content grid must
      // keep the centre column beside the sidebar instead of collapsing into
      // its track (the signed 0.16.0.13 regression put everything in ~280px).
      const sessionLayout = await waitFor('session layout geometry', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.modeContent || !snapshot.composer) return null
        if (snapshot.frame.animating) return null
        if (snapshot.sidebar.w < 250 || snapshot.center.x < 250 || snapshot.center.w < 400 - 1) return null
        if (!near(snapshot.center.w, expectedCenterWidth(snapshot), 2)) return null
        if (snapshot.tabs.length < 2 || !snapshot.tabs.every(tab => tab.visible)) return null
        return snapshot
      }, 15000)
      mark('session-layout', sessionLayout)
      check(sessionLayout.frame.columns.length === 3, 'session layout: frame declares three columns', sessionLayout.frame)
      check(near(sessionLayout.sidebar.x, 0), 'session layout: sidebar starts at the frame left edge', sessionLayout.sidebar)
      check(sessionLayout.sidebar.w >= 250 && sessionLayout.sidebar.w <= 320, 'session layout: sidebar keeps its ~280px width', sessionLayout.sidebar)
      check(near(sessionLayout.center.x, sessionLayout.sidebar.right), 'session layout: centre column starts at the sidebar edge', { center: sessionLayout.center, sidebar: sessionLayout.sidebar })
      check(rightbarWidthOf(sessionLayout) <= 1, 'session layout: rightbar track stays collapsed', sessionLayout.rightbar)
      check(near(sessionLayout.center.w, expectedCenterWidth(sessionLayout), 2), 'session layout: centre column fills the frame width left by the sidebar', { center: sessionLayout.center, viewport: sessionLayout.viewport, sidebar: sessionLayout.sidebar })
      check(sessionLayout.center.w > sessionLayout.viewport.w * 0.5, 'session layout: centre column takes the majority of the viewport', { center: sessionLayout.center, viewport: sessionLayout.viewport })
      check(near(sessionLayout.center.h, sessionLayout.viewport.h, 3), 'session layout: centre column fills the viewport height', { center: sessionLayout.center, viewport: sessionLayout.viewport })
      check(near(sessionLayout.modeContent.x, sessionLayout.center.x) && near(sessionLayout.modeContent.w, sessionLayout.center.w), 'session layout: mode wrapper spans the centre column', { modeContent: sessionLayout.modeContent, center: sessionLayout.center })
      checkTabsInSidebar(sessionLayout, 'session layout')
      checkComposerInMain(sessionLayout, 'session layout')

      // imagegen native tabs are hidden by the shell CSS and the switcher drives them.
      const imageButton = document.querySelector('[data-dsh-imagegen-tab="image"]')
      const sessionImageButton = document.querySelector('[data-dsh-imagegen-tab="session"]')
      check(Boolean(imageButton && sessionImageButton), 'imagegen tabs mounted')
      const hiddenByCss = !imageButton.checkVisibility()
      document.querySelector('[data-pb-mode-tab="imagegen"]').click()
      await waitFor('imagegen active', () => document.documentElement.hasAttribute('data-dsh-imagegen-active'), 8000)
      const imagegenLayout = await waitFor('imagegen layout geometry', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center) return null
        if (snapshot.frame.animating) return null
        if (snapshot.center.x < 250 || snapshot.center.w < 400 - 1) return null
        if (!near(snapshot.center.w, expectedCenterWidth(snapshot), 2)) return null
        if (!snapshot.imagegen.visible || !snapshot.imagegen.rect || snapshot.imagegen.rect.w <= 0) return null
        return snapshot
      }, 8000)
      const botActiveAfterImage = document.documentElement.hasAttribute('data-dsh-bot-active')
      const imageViewVisible = imagegenLayout.imagegen.visible
      const imagegenCenterTracks = imagegenLayout.centerStyle.gridTemplateColumns.split(' ').filter(part => part !== '')
      const expectedImagegenTracks = imagegenLayout.imagegenChatCollapsed ? 1 : 3
      mark('imagegen-layout', imagegenLayout)
      check(near(imagegenLayout.center.x, imagegenLayout.sidebar.right), 'imagegen layout: centre column starts at the sidebar edge', { center: imagegenLayout.center, sidebar: imagegenLayout.sidebar })
      check(near(imagegenLayout.center.w, expectedCenterWidth(imagegenLayout), 2), 'imagegen layout: centre column fills the frame width left by the sidebar', { center: imagegenLayout.center, viewport: imagegenLayout.viewport, sidebar: imagegenLayout.sidebar, rightbar: imagegenLayout.rightbar })
      check(imagegenLayout.center.w > imagegenLayout.viewport.w * 0.5, 'imagegen layout: centre column keeps the main viewport width', { center: imagegenLayout.center, viewport: imagegenLayout.viewport })
      check(imagegenLayout.centerStyle.display === 'grid' && imagegenCenterTracks.length === expectedImagegenTracks, 'imagegen layout: centre column owns the imagegen studio grid', { style: imagegenLayout.centerStyle, chatCollapsed: imagegenLayout.imagegenChatCollapsed })
      check(imagegenLayout.imagegen.rect.x >= imagegenLayout.center.x - 1 && imagegenLayout.imagegen.rect.right <= imagegenLayout.center.right + 1, 'imagegen layout: studio view stays inside the main column', { imagegen: imagegenLayout.imagegen, center: imagegenLayout.center })
      check(imagegenLayout.imagegen.rect.w > 300 && near(imagegenLayout.imagegen.rect.h, imagegenLayout.center.h, 3), 'imagegen layout: studio view keeps a usable width and full height', imagegenLayout.imagegen)
      if (imagegenLayout.imagegenChatCollapsed) {
        check(near(imagegenLayout.imagegen.rect.w, imagegenLayout.center.w, 3), 'imagegen layout: collapsed chat lets the studio span the main column', { imagegen: imagegenLayout.imagegen, center: imagegenLayout.center })
      }
      document.querySelector('[data-pb-mode-tab="session"]').click()
      await waitFor('imagegen inactive', () => !document.documentElement.hasAttribute('data-dsh-imagegen-active'), 8000)
      mark('imagegen-exclusion', { hiddenByCss, botActiveAfterImage, imageViewVisible, centerTracks: imagegenCenterTracks })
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
      const botLayout = await waitFor('bot layout geometry', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.botSide || !snapshot.composer) return null
        if (snapshot.frame.animating) return null
        if (snapshot.botSide.w < 100 || snapshot.center.x < 250 || snapshot.center.w < 400 - 1) return null
        if (!near(snapshot.center.w, expectedCenterWidth(snapshot), 2)) return null
        return snapshot
      }, 10000)
      mark('bot-layout', botLayout)
      check(botLayout.botSide.x >= botLayout.sidebar.x - 1 && botLayout.botSide.right <= botLayout.sidebar.right + 1 && botLayout.botSide.h > 100, 'bot layout: bot sidebar stays inside the left column', { botSide: botLayout.botSide, sidebar: botLayout.sidebar })
      check(near(botLayout.center.x, botLayout.sidebar.right), 'bot layout: centre column starts at the sidebar edge', { center: botLayout.center, sidebar: botLayout.sidebar })
      check(botLayout.center.w >= 400 - 1, 'bot layout: main column keeps its protected minimum', botLayout.center)
      check(near(botLayout.center.w, expectedCenterWidth(botLayout), 2), 'bot layout: centre column fills the width left by the sidebar and rightbar', { center: botLayout.center, viewport: botLayout.viewport, sidebar: botLayout.sidebar, rightbar: botLayout.rightbar })
      checkComposerInMain(botLayout, 'bot layout')

      // Bot mode starts with the details drawer closed: no rightbar, no
      // [data-pb-bot-pane] and the centre column keeps the full width.
      await sleep(600)
      const rightbarOpen = () => Boolean(document.querySelector('[data-rightbar-col] [data-pb-bot-pane]')) && Boolean(document.querySelector('[data-side="rightbar"]'))
      const detailsEntry = () => document.querySelector('[data-pb-bot-side] [data-pb-mode-entry="details"]') ?? document.querySelector('[data-pb-mode-entry="details"]')
      const clickDetailsEntry = async label => {
        const entry = await waitFor(label + ' details entry', detailsEntry, 10000)
        check(/详情|Details/i.test((entry.textContent ?? '').trim()), label + ': explicit details entry has a readable label', entry.textContent)
        entry.click()
      }
      const detailsClosedLayoutNow = () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.composer) return null
        if (snapshot.frame.animating) return null
        if (document.querySelector('[data-pb-bot-pane]') || document.querySelector('[data-side="rightbar"]') || snapshot.rightbarHandle !== null) return null
        if (rightbarWidthOf(snapshot) > 1) return null
        if (!near(snapshot.center.x, snapshot.sidebar.right) || !near(snapshot.center.w, snapshot.viewport.w - snapshot.sidebar.w, 2)) return null
        return snapshot
      }
      const defaultClosedLayout = await waitFor('bot default closed layout', detailsClosedLayoutNow, 5000)
      const detailsEntryButton = await waitFor('details entry', detailsEntry, 10000)
      check(/详情|Details/i.test((detailsEntryButton.textContent ?? '').trim()), 'bot default: explicit details entry is rendered', detailsEntryButton.textContent)
      mark('bot-details-closed', { pane: Boolean(document.querySelector('[data-pb-bot-pane]')), rightbar: Boolean(document.querySelector('[data-side="rightbar"]')), detailsEntry: (detailsEntryButton.textContent ?? '').trim(), layout: defaultClosedLayout })
      check(!document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]') && defaultClosedLayout.rightbarHandle === null, 'bot default: details drawer and rightbar stay closed until the explicit Details entry is clicked')
      check(near(defaultClosedLayout.center.x, defaultClosedLayout.sidebar.right) && near(defaultClosedLayout.center.w, defaultClosedLayout.viewport.w - defaultClosedLayout.sidebar.w, 2) && defaultClosedLayout.center.w > defaultClosedLayout.viewport.w * 0.5, 'bot default: centre column fills the frame width while details are closed', { center: defaultClosedLayout.center, viewport: defaultClosedLayout.viewport, sidebar: defaultClosedLayout.sidebar })
      checkComposerInMain(defaultClosedLayout, 'bot default closed')

      const snapshot = await state()
      const bots = snapshot.bots || []
      const mainBot = bots.find(bot => bot.id === snapshot.mainBotId)
      const helperBot = bots.find(bot => bot.name === 'E2E Helper')
      check(Boolean(mainBot && helperBot), 'state has main and helper bots', bots.map(bot => bot.name))
      check(mainBot.name === '鹏宝' && mainBot.role === '主理 Bot', 'real Main Bot roster', { name: mainBot.name, role: mainBot.role })
      const mainSessionId = mainBot.sessionId || mainBot.id
      const helperSessionId = helperBot.sessionId || helperBot.id
      mark('bot-sessions', { mainSessionId, helperSessionId, mainBotId: mainBot.id, helperBotId: helperBot.id })

      // Click the Main Bot -> its DSH conversation mounts, but the details
      // drawer/rightbar stay closed until the explicit Details entry is used.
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
      const mainRowLayout = await waitFor('main bot row layout', detailsClosedLayoutNow, 10000)
      mark('main-bot-row', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), composer: visibleComposerCount(), pane: Boolean(document.querySelector('[data-pb-bot-pane]')), rightbar: Boolean(document.querySelector('[data-side="rightbar"]')), layout: mainRowLayout })
      check(!document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]') && mainRowLayout.rightbarHandle === null, 'main bot row: clicking a Bot row opens the conversation without opening details')
      check(near(mainRowLayout.center.x, mainRowLayout.sidebar.right) && near(mainRowLayout.center.w, mainRowLayout.viewport.w - mainRowLayout.sidebar.w, 2) && mainRowLayout.center.w > mainRowLayout.viewport.w * 0.5, 'main bot row: centre column keeps the full frame width while details stay closed', { center: mainRowLayout.center, viewport: mainRowLayout.viewport, sidebar: mainRowLayout.sidebar })
      checkComposerInMain(mainRowLayout, 'main bot row')
      check(visibleComposerCount() === 1, 'composer still 1 after opening a Bot conversation')

      // The explicit Details entry opens the selected Main Bot details and rightbar.
      await clickDetailsEntry('main bot')
      await waitFor('main bot details', () => detailsText().includes('鹏宝') && document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && rightbarOpen(), 15000)
      mark('main-bot-open', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), composer: visibleComposerCount(), pane: Boolean(document.querySelector('[data-pb-bot-pane]')), rightbar: Boolean(document.querySelector('[data-side="rightbar"]')), details: detailsText().slice(0, 120) })
      check(rightbarOpen(), 'details entry opens the DSH rightbar for the selected Bot')
      const rightbarMinFor = snapshot => Math.min(300, Math.max(0, snapshot.viewport.w - snapshot.sidebar.w - 400))
      const detailsLayout = await waitFor('details layout geometry', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.rightbar || !snapshot.rightbarHandle || !snapshot.composer || !snapshot.drawer) return null
        if (snapshot.frame.animating) return null
        if (snapshot.rightbar.w < 300 - 1 || snapshot.center.w < 400 - 1) return null
        if (!near(snapshot.rightbar.w, snapshot.viewport.w - snapshot.sidebar.w - snapshot.center.w, 2)) return null
        return snapshot
      }, 10000)
      mark('details-layout', detailsLayout)
      check(near(detailsLayout.center.x, detailsLayout.sidebar.right), 'details layout: centre column starts at the sidebar edge', { center: detailsLayout.center, sidebar: detailsLayout.sidebar })
      check(detailsLayout.center.w >= 400 - 1, 'details layout: main column keeps its protected minimum', detailsLayout.center)
      check(detailsLayout.rightbar.w >= rightbarMinFor(detailsLayout) - 1 && detailsLayout.rightbar.w > 250, 'details layout: rightbar opens with a usable width', { rightbar: detailsLayout.rightbar, min: rightbarMinFor(detailsLayout) })
      check(near(detailsLayout.center.w, expectedCenterWidth(detailsLayout), 2), 'details layout: centre column fills the width left by the sidebar and rightbar', { center: detailsLayout.center, viewport: detailsLayout.viewport, sidebar: detailsLayout.sidebar, rightbar: detailsLayout.rightbar })
      check(near(detailsLayout.rightbar.x, detailsLayout.center.right) && near(detailsLayout.rightbar.right, detailsLayout.frame.rect.right), 'details layout: rightbar occupies the right track', { rightbar: detailsLayout.rightbar, center: detailsLayout.center, frame: detailsLayout.frame.rect })
      check(near(detailsLayout.modeContent.x, detailsLayout.center.x) && near(detailsLayout.modeContent.w, detailsLayout.center.w + detailsLayout.rightbar.w), 'details layout: nested mode grid spans centre and rightbar tracks', { modeContent: detailsLayout.modeContent, center: detailsLayout.center, rightbar: detailsLayout.rightbar })
      const detailsHandleCenter = detailsLayout.rightbarHandle.x + detailsLayout.rightbarHandle.w / 2
      check(near(detailsHandleCenter, detailsLayout.rightbar.x), 'details layout: rightbar drag handle straddles the column border', { handle: detailsLayout.rightbarHandle, rightbar: detailsLayout.rightbar })
      check(detailsLayout.rightbarHandle.w >= 6 && detailsLayout.rightbarHandle.w <= 10, 'details layout: drag handle keeps its 8px hit strip', detailsLayout.rightbarHandle)
      check(near(detailsLayout.rightbarHandle.y, 0, 3) && near(detailsLayout.rightbarHandle.h, detailsLayout.frame.rect.h, 3), 'details layout: drag handle spans the frame height', { handle: detailsLayout.rightbarHandle, frame: detailsLayout.frame.rect })
      check(detailsLayout.drawer.x >= detailsLayout.rightbar.x - 1 && detailsLayout.drawer.right <= detailsLayout.rightbar.right + 1 && detailsLayout.drawer.w > 250, 'details layout: details drawer renders inside the rightbar', { drawer: detailsLayout.drawer, rightbar: detailsLayout.rightbar })
      checkComposerInMain(detailsLayout, 'details layout')

      // Exercise the rightbar resize handle. Synthetic pointer events do not own
      // a native pointer, so pointer capture is stubbed for the gesture; the
      // app's own pointermove/pointerup handlers still drive the resize.
      const dragStart = layoutSnapshot()
      const dragHandleElement = document.querySelector('[data-side="rightbar"]')
      check(Boolean(dragHandleElement), 'rightbar drag handle present for resize')
      const dragBox = dragHandleElement.getBoundingClientRect()
      const dragX = dragBox.left + dragBox.width / 2
      const dragY = Math.min(innerHeight / 2, dragBox.top + 120)
      // Narrow the rightbar when it has 40px of headroom above its 300px
      // protected minimum; otherwise widen it so the drag delta stays
      // observable on small viewports.
      const dragDx = dragStart.rightbar.w - 40 >= 300 - 1 ? 40 : -40
      const pointerPatch = {
        set: Element.prototype.setPointerCapture,
        has: Element.prototype.hasPointerCapture,
        release: Element.prototype.releasePointerCapture
      }
      Element.prototype.setPointerCapture = function () {}
      Element.prototype.hasPointerCapture = () => false
      Element.prototype.releasePointerCapture = function () {}
      try {
        dragHandleElement.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, pointerId: 41, clientX: dragX, clientY: dragY, isPrimary: true }))
        dragHandleElement.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 41, clientX: dragX + dragDx, clientY: dragY, isPrimary: true }))
        await sleep(120)
        dragHandleElement.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 41, clientX: dragX + dragDx, clientY: dragY, isPrimary: true }))
        await sleep(180)
      } finally {
        Element.prototype.setPointerCapture = pointerPatch.set
        Element.prototype.hasPointerCapture = pointerPatch.has
        Element.prototype.releasePointerCapture = pointerPatch.release
      }
      const dragEnd = layoutSnapshot()
      mark('details-drag', { dx: dragDx, before: { rightbar: dragStart.rightbar, center: dragStart.center, handle: dragStart.rightbarHandle }, after: { rightbar: dragEnd.rightbar, center: dragEnd.center, handle: dragEnd.rightbarHandle } })
      const rightbarDelta = dragDx > 0 ? dragStart.rightbar.w - dragEnd.rightbar.w : dragEnd.rightbar.w - dragStart.rightbar.w
      const centerDelta = dragDx > 0 ? dragEnd.center.w - dragStart.center.w : dragStart.center.w - dragEnd.center.w
      check(rightbarDelta >= 25 && rightbarDelta <= 55, dragDx > 0 ? 'details drag: dragging right narrows the rightbar by dx' : 'details drag: dragging left widens the rightbar by dx', { before: dragStart.rightbar, after: dragEnd.rightbar })
      check(centerDelta >= 25 && centerDelta <= 55, dragDx > 0 ? 'details drag: the centre column gains the freed width' : 'details drag: the centre column yields the width', { before: dragStart.center, after: dragEnd.center })
      check(near(dragEnd.rightbarHandle.x + dragEnd.rightbarHandle.w / 2, dragEnd.rightbar.x), 'details drag: handle follows the resized border', { handle: dragEnd.rightbarHandle, rightbar: dragEnd.rightbar })
      check(near(dragEnd.center.w, expectedCenterWidth(dragEnd), 2), 'details drag: columns still sum to the frame width', { center: dragEnd.center, viewport: dragEnd.viewport, sidebar: dragEnd.sidebar, rightbar: dragEnd.rightbar })
      check(dragEnd.center.w >= 400 - 1 && dragEnd.rightbar.w >= 250 && dragEnd.rightbar.w >= rightbarMinFor(dragEnd) - 1, 'details drag: both columns keep usable widths after resize', { center: dragEnd.center, rightbar: dragEnd.rightbar })

      const mainDetails = detailsText()
      mark('main-bot-details', { text: mainDetails.slice(0, 160) })
      check(mainDetails.includes('鹏宝'), 'main bot details shows the Main Bot name', mainDetails.slice(0, 200))
      for (const [label, pattern] of [['model', /Model|模型/], ['permissions', /权限|Permissions/], ['folder', /工作文件夹|Working folder/], ['about', /About|关于/], ['memory', /Memory|记忆/], ['schedules', /定时任务|Scheduled tasks/]]) {
        check(pattern.test(mainDetails), 'details includes ' + label, mainDetails.slice(0, 600))
      }

      // Close details -> rightbar collapses back to the full centre width.
      const closeDetails = [...document.querySelectorAll('[data-pb-bot-pane] button')].find(button => /Close details|关闭详情/.test(button.getAttribute('aria-label') ?? ''))
      check(Boolean(closeDetails), 'details close button present')
      closeDetails.click()
      await waitFor('details closed', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      const closedLayout = await waitFor('details closed layout', detailsClosedLayoutNow, 10000)
      mark('details-closed', { rightbarHandle: Boolean(document.querySelector('[data-side="rightbar"]')), layout: closedLayout })
      check(rightbarWidthOf(closedLayout) <= 1, 'details closed: rightbar track collapses back to zero', closedLayout.rightbar)
      check(near(closedLayout.center.x, closedLayout.sidebar.right) && near(closedLayout.center.w, closedLayout.viewport.w - closedLayout.sidebar.w, 2) && closedLayout.center.w > closedLayout.viewport.w * 0.5, 'details closed: centre column reclaims the frame width', { center: closedLayout.center, sidebar: closedLayout.sidebar, viewport: closedLayout.viewport })
      check(closedLayout.rightbarHandle === null && !document.querySelector('[data-side="rightbar"]'), 'details closed: rightbar drag handle is removed', closedLayout.rightbarHandle)
      checkComposerInMain(closedLayout, 'details closed')

      // The explicit Details entry reopens the selected Bot after closing.
      await clickDetailsEntry('main bot reopen')
      await waitFor('details reopened', () => detailsText().includes('鹏宝') && document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && rightbarOpen(), 15000)
      const reopenedLayout = await waitFor('details reopened layout', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.rightbar || !snapshot.rightbarHandle || !snapshot.composer) return null
        if (snapshot.frame.animating) return null
        if (snapshot.rightbar.w < 300 - 1 || snapshot.center.w < 400 - 1) return null
        if (!near(snapshot.center.w, expectedCenterWidth(snapshot), 2)) return null
        return snapshot
      }, 10000)
      mark('details-reopened-layout', { details: detailsText().slice(0, 120), layout: reopenedLayout })
      check(near(reopenedLayout.rightbar.x, reopenedLayout.center.right) && near(reopenedLayout.rightbarHandle.x + reopenedLayout.rightbarHandle.w / 2, reopenedLayout.rightbar.x), 'details reopened: rightbar and handle return to the right track border', { rightbar: reopenedLayout.rightbar, center: reopenedLayout.center, handle: reopenedLayout.rightbarHandle })
      check(reopenedLayout.rightbar.w >= rightbarMinFor(reopenedLayout) - 1 && reopenedLayout.center.w >= 400 - 1, 'details reopened: columns keep their protected widths', { center: reopenedLayout.center, rightbar: reopenedLayout.rightbar })
      check(detailsText().includes('鹏宝'), 'details reopened via the entry shows the Main Bot', detailsText().slice(0, 200))
      checkComposerInMain(reopenedLayout, 'details reopened')

      // Close again so selecting another Bot row must not open details on its own.
      const closeReopened = [...document.querySelectorAll('[data-pb-bot-pane] button')].find(button => /Close details|关闭详情/.test(button.getAttribute('aria-label') ?? ''))
      check(Boolean(closeReopened), 'reopened details close button present')
      closeReopened.click()
      await waitFor('details closed before helper', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      const closedBeforeHelper = await waitFor('details closed layout before helper', detailsClosedLayoutNow, 10000)
      check(near(closedBeforeHelper.center.w, closedBeforeHelper.viewport.w - closedBeforeHelper.sidebar.w, 2) && closedBeforeHelper.center.w > closedBeforeHelper.viewport.w * 0.5, 'details closed before helper: centre column returns to the full frame width', { center: closedBeforeHelper.center, viewport: closedBeforeHelper.viewport, sidebar: closedBeforeHelper.sidebar })

      // Selecting the helper Bot only switches the conversation; the explicit
      // Details entry then opens the helper Bot's details.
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
      const helperRowLayout = await waitFor('helper bot row layout', detailsClosedLayoutNow, 10000)
      mark('helper-bot-row', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), pane: Boolean(document.querySelector('[data-pb-bot-pane]')), rightbar: Boolean(document.querySelector('[data-side="rightbar"]')), layout: helperRowLayout })
      check(!document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]') && helperRowLayout.rightbarHandle === null, 'helper bot row: clicking a Bot row opens the conversation without opening details')
      check(near(helperRowLayout.center.x, helperRowLayout.sidebar.right) && near(helperRowLayout.center.w, helperRowLayout.viewport.w - helperRowLayout.sidebar.w, 2) && helperRowLayout.center.w > helperRowLayout.viewport.w * 0.5, 'helper bot row: centre column keeps the full frame width while details stay closed', { center: helperRowLayout.center, viewport: helperRowLayout.viewport, sidebar: helperRowLayout.sidebar })
      checkComposerInMain(helperRowLayout, 'helper bot row')
      await clickDetailsEntry('helper bot')
      await waitFor('helper details', () => detailsText().includes('E2E Helper') && document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && rightbarOpen(), 15000)
      mark('helper-bot-open', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), details: detailsText().slice(0, 120) })
      check(rightbarOpen(), 'details entry opens the DSH rightbar for the helper Bot')
      check(detailsText().includes('E2E Helper'), 'helper details shows the selected helper Bot', detailsText().slice(0, 200))

      // Switch back to the Main Bot conversation, then explicitly switch details.
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      await waitFor('back to main bot conversation', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 30000)
      await clickDetailsEntry('switch back to main bot')
      await waitFor('back to main bot', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]') && detailsText().includes('鹏宝') && document.querySelector('[data-pb-bot-pane] .bt-drawer-body') && rightbarOpen(), 15000)
      mark('bot-switch-back', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session'), details: detailsText().slice(0, 120) })

      // ---- Session mode restores the native tree and hides Bot sessions ----
      const botConversationBeforeSwitch = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? null
      document.querySelector('[data-pb-mode-tab="session"]').click()
      await waitFor('session mode active', () => !document.documentElement.hasAttribute('data-dsh-bot-active') && !document.querySelector('[data-pb-bot-side]'), 10000)
      await waitFor('rightbar closed in session mode', () => !document.querySelector('[data-pb-bot-pane]') && !document.querySelector('[data-side="rightbar"]'), 10000)
      await waitFor('native sidebar restored', () => document.querySelector('[data-slot="sidebar.workspaces"]') && !document.querySelector('[data-slot="sidebar.workspaces"] .bt-side-embedded'), 15000)
      await sleep(800)
      const restoredLayout = await waitFor('session layout restored', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center || !snapshot.composer) return null
        if (snapshot.frame.animating) return null
        if (snapshot.center.x < 250 || snapshot.center.w < 400 - 1 || rightbarWidthOf(snapshot) > 1) return null
        if (!near(snapshot.center.w, snapshot.viewport.w - snapshot.sidebar.w, 2)) return null
        return snapshot
      }, 15000)
      mark('session-layout-restored', restoredLayout)
      check(near(restoredLayout.center.x, restoredLayout.sidebar.right) && near(restoredLayout.center.w, restoredLayout.viewport.w - restoredLayout.sidebar.w, 2) && restoredLayout.center.w > restoredLayout.viewport.w * 0.5, 'session restored: centre column returns to the full main width', { center: restoredLayout.center, sidebar: restoredLayout.sidebar, viewport: restoredLayout.viewport })
      check(rightbarWidthOf(restoredLayout) <= 1 && restoredLayout.rightbarHandle === null, 'session restored: rightbar track and handle are gone', { rightbar: restoredLayout.rightbar, handle: restoredLayout.rightbarHandle })
      checkTabsInSidebar(restoredLayout, 'session restored')
      checkComposerInMain(restoredLayout, 'session restored')
      const nativeRows = [...document.querySelectorAll('[data-slot="sidebar.workspaces"] [class*="_sessionRow"]')].map(row => (row.textContent || '').trim())
      const botNamesInList = nativeRows.filter(text => /鹏宝|E2E Helper/.test(text))
      const newSessionVisible = document.querySelector('[data-dsh-sidebar-new-session]')?.checkVisibility() === true
      mark('session-mode', { sessionRowCount: nativeRows.length, rows: nativeRows.slice(0, 10), newSessionVisible, botSessionStillOpen: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })
      check(nativeRows.length === 0 || botNamesInList.length === 0, 'Bot sessions hidden from the native session list', nativeRows)
      check(botNamesInList.length === 0, 'no Bot session title in the native session list', nativeRows)
      check(newSessionVisible, 'DSH new-session button restored in session mode')

      // Conversation follows the mode: switching to 会话 must not keep showing
      // the Bot chat; switching back to Bot restores the remembered Bot chat.
      await waitFor('bot conversation hidden in session mode', () => !document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]') && !document.querySelector('[data-conversation-session="' + CSS.escape(helperSessionId) + '"]'), 10000)
      const sessionConversationId = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? null
      const sessionComposer = visibleComposerCount()
      mark('mode-session-switch', { from: 'bot', to: 'session', botConversationBeforeSwitch, botSessionId: mainSessionId, sessionConversationId, sessionComposer, sessionMemory: localStorage.getItem('pengbao:shell:session'), botMemory: localStorage.getItem('pengbao:shell:bot-session'), botConversationStillShown: document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]') !== null })
      check(botConversationBeforeSwitch === mainSessionId, 'mode switch: Bot conversation was open before switching to 会话', { botConversationBeforeSwitch, mainSessionId })
      check(sessionConversationId !== mainSessionId && sessionConversationId !== helperSessionId, 'mode switch: Bot conversation is hidden after switching to 会话', { sessionConversationId, mainSessionId, helperSessionId })
      check(sessionComposer === 1, 'mode switch: 会话 mode shows a composer (welcome or plain session)', sessionComposer)

      document.querySelector('[data-pb-mode-tab="bot"]').click()
      await waitFor('bot mode active after switch back', () => document.documentElement.hasAttribute('data-dsh-bot-active') && Boolean(document.querySelector('[data-pb-bot-side] .bt-side-embedded')), 15000)
      await waitFor('bot conversation restored', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      const restoredBotSession = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? null
      const restoredBotComposer = visibleComposerCount()
      const restoredBotPane = Boolean(document.querySelector('[data-pb-bot-pane]')) || Boolean(document.querySelector('[data-side="rightbar"]'))
      mark('mode-bot-restore', { from: 'session', to: 'bot', restoredBotSession, composer: restoredBotComposer, paneOpen: restoredBotPane })
      check(restoredBotSession === mainSessionId, 'mode switch: switching back to Bot restores the remembered Bot conversation', { restoredBotSession, mainSessionId })
      check(restoredBotComposer === 1, 'mode switch: restored Bot conversation keeps the composer', restoredBotComposer)
      check(!restoredBotPane, 'mode switch: restoring Bot mode keeps the details drawer closed')

      // Return to 会话 for the Settings checks below.
      document.querySelector('[data-pb-mode-tab="session"]').click()
      await waitFor('session mode active again', () => !document.documentElement.hasAttribute('data-dsh-bot-active') && !document.querySelector('[data-pb-bot-side]'), 10000)
      await waitFor('bot conversation hidden again', () => !document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 10000)
      await waitFor('native sidebar restored again', () => document.querySelector('[data-slot="sidebar.workspaces"]') && !document.querySelector('[data-slot="sidebar.workspaces"] .bt-side-embedded'), 15000)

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
      const reenteredClosed = await waitFor('bot reentered layout', () => {
        const snapshot = layoutSnapshot()
        if (!snapshot.frame.rect || !snapshot.sidebar || !snapshot.center) return null
        if (snapshot.frame.animating) return null
        if (document.querySelector('[data-pb-bot-pane]') || document.querySelector('[data-side="rightbar"]') || snapshot.rightbarHandle !== null) return null
        if (rightbarWidthOf(snapshot) > 1) return null
        if (!near(snapshot.center.x, snapshot.sidebar.right) || !near(snapshot.center.w, snapshot.viewport.w - snapshot.sidebar.w, 2)) return null
        return snapshot
      }, 10000)
      mark('bot-reentered-closed', { layout: reenteredClosed })
      check(near(reenteredClosed.center.w, reenteredClosed.viewport.w - reenteredClosed.sidebar.w, 2), 'bot reentered: centre column fills the frame width with details closed', { center: reenteredClosed.center, viewport: reenteredClosed.viewport, sidebar: reenteredClosed.sidebar })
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
      const marketNewBot = document.querySelector('[data-market-new-bot]')
      const marketPublish = document.querySelector('[data-market-publish]')
      check(marketNewBot === null, 'market header has no new-bot entry', marketNewBot?.outerHTML?.slice(0, 200))
      check(Boolean(marketPublish), 'market header exposes the publish Bot entry')
      mark('bot-market', { marketTitle, globalPanel, sidebar: Boolean(document.querySelector('[data-pb-bot-side]')), marketNewBot: Boolean(marketNewBot), marketPublish: Boolean(marketPublish) })
      check(globalPanel, 'bot market occupies the keyed main panel')
      check(Boolean(document.querySelector('[data-pb-bot-side]')), 'Bot sidebar stays mounted on the market panel')
      const backButton = document.querySelector('[data-market-back]')
      check(Boolean(backButton), 'market back button present')
      backButton.click()
      await waitFor('returned from market', () => !document.querySelector('[data-dsh-bots="market"]') && !document.querySelector('[data-global-panel]') && document.documentElement.hasAttribute('data-dsh-bot-active'), 15000)
      await waitFor('conversation back after market', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      mark('market-return', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })

      // ---- Sidebar 「发布」 entry (pengbao-ui W17 + shell openPublish W16) ----
      const publishEntry = await waitFor('publish entry', () => document.querySelector('[data-pb-side-entries] [data-pb-mode-entry="publish"]'), 10000)
      const publishEntryLabel = (publishEntry.textContent ?? '').trim()
      check(/发布|Publish/i.test(publishEntryLabel), 'publish entry has a readable label', publishEntryLabel)
      publishEntry.click()
      await waitFor('publish market panel', () => document.querySelector('[data-dsh-bots="market"]'), 15000)
      const publishDialog = await waitFor('publish dialog for selected bot', () => document.querySelector('[data-bot-dialog="publish"]'), 15000)
      const publishLabel = publishDialog.querySelector('[data-publish-bot]')?.textContent ?? ''
      check(publishLabel.includes('鹏宝'), 'publish entry opens the publish dialog for the selected Bot', publishLabel)
      check(Boolean(publishDialog.querySelector('[data-publish-submit]')), 'publish dialog renders its submit control')
      check(Boolean(document.querySelector('[data-dsh-bots="market"] [data-market-publish]')), 'publish entry keeps the market panel mounted behind the dialog')
      mark('publish-entry', { label: publishEntryLabel, dialog: publishLabel, market: Boolean(document.querySelector('[data-dsh-bots="market"]')) })
      const publishClose = publishDialog.querySelector('[data-publish-close]')
      check(Boolean(publishClose), 'publish dialog close button present')
      publishClose.click()
      await waitFor('publish dialog closed', () => !document.querySelector('[data-bot-dialog="publish"]'), 10000)
      const publishBack = await waitFor('publish market back', () => document.querySelector('[data-market-back]'), 10000)
      publishBack.click()
      await waitFor('returned from publish market', () => !document.querySelector('[data-dsh-bots="market"]') && !document.querySelector('[data-global-panel]') && document.documentElement.hasAttribute('data-dsh-bot-active'), 15000)
      await waitFor('conversation back after publish', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      mark('publish-entry-return', { session: document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') })

      // ---- Bot settings form: BotCapabilitiesCard ----
      document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBot.id) + '"]').click()
      await waitFor('main bot selected for settings', () => document.querySelector('[data-conversation-session="' + CSS.escape(mainSessionId) + '"]'), 15000)
      await clickDetailsEntry('bot settings')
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
  if (evidence.error && window && !window.isDestroyed()) {
    try {
      const image = await window.webContents.capturePage()
      const failureScreenshot = join(temporary, 'failure.png')
      await writeFile(failureScreenshot, image.toPNG())
      evidence.screenshot = failureScreenshot
      console.error('Bot mode integration failure screenshot retained at', failureScreenshot)
    } catch (error) {
      console.error('Bot mode failure screenshot failed', error)
    }
  }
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
