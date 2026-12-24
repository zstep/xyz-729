import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { mkdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, protocol, session } from 'electron'
import { DesktopHostProcess, redactHostOutput } from '../../src/main/shell/backend/host-process'
import { DesktopBootSession } from '../../src/main/shell/backend/boot-session'
import { dispatchAppDocument } from '../../src/main/shell/window/web-document'
import { assertDesktopSender, DESKTOP_IPC, SCHEME } from '../../src/main/shell/window/ipc'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
import { prepareHostPluginSourcesPatch } from '../../src/main/profile/host-plugin-sources'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { resolveBundledBotRuntime } from '../../src/main/profile/bot-runtime-bundle'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../../src/main/enterprise/bot-runtime-overlay'
import { ensureSafeModeProfile, SAFE_MODE_PROFILE } from '../../src/main/recovery/safe-mode-profile'
import { SAFE_MODE_RENDERER_FLAG } from '../../src/main/shell/mobile-pairing'
import { savedDesktopLocaleValue } from '../../src/main/shell/desktop-locale-preference'
import { installDesktopShortcuts } from '../../src/main/shell/keyboard'
import { LOOPBACK_SOCKET_FILTER, loopbackSocketHeaderPatch } from '../../src/main/shell/window/loopback-socket-headers'

const configuredRoot = process.env.DSH_AUTH_UI_ROOT
const configuredTemporary = process.env.DSH_AUTH_UI_TEMP
if (configuredRoot === undefined || configuredTemporary === undefined) throw new Error('Native fixture directories required')
// DSH_HOME, the profile directory and product patch files must use the long
// spelling of Windows Temp so dsh-app-boot's profile prefixes match Node's
// native real paths.
const root = realpathSync.native(configuredRoot)
const temporary = realpathSync.native(configuredTemporary)
for (const name of ['userData', 'logs', 'crashDumps'] as const) {
  const path = join(temporary, name)
  mkdirSync(path, { recursive: true })
  app.setPath(name, path)
}
const home = join(temporary, 'harness')
const documents = join(temporary, 'documents')
const workspace = join(temporary, 'workspace')
process.env.DSH_HOME = home
app.on('window-all-closed', () => undefined)
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }])
const boot = new DesktopBootSession()
const frontend = join(root, 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist')
const errors: string[] = []
let window: BrowserWindow | undefined
let host: DesktopHostProcess | undefined
let safeMode = false
const hostOutput: string[] = []
const watchdog = setTimeout(() => { console.error('Native authentication UI deadline exceeded'); app.exit(2) }, 140_000)
ipcMain.on('dsh:storage-load-sync', event => { event.returnValue = {} })
ipcMain.on('dsh:storage-sync', () => undefined)
ipcMain.handle('updates:status', () => ({ phase: 'idle' }))
ipcMain.handle(DESKTOP_IPC.localeBootstrap, async () => ({ languages: [...app.getPreferredSystemLanguages()],
  preference: await savedDesktopLocaleValue(home, safeMode ? SAFE_MODE_PROFILE : 'desktop') ?? null }))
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
async function mount(mode: string, safe: boolean): Promise<void> {
  window = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: {
    preload: join(root ?? '', 'out', 'preload', 'app.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true,
    additionalArguments: safe ? [SAFE_MODE_RENDERER_FLAG] : []
  } })
  shortcuts.attach(window)
  window.webContents.on('preload-error', (_event, _path, error) => { errors.push(error.message) })
  window.webContents.on('console-message', event => {
    if (event.level === 'error' && !event.message.includes('Electron Security Warning')) errors.push(event.message)
  })
  await window.loadURL('dsh-app://app/')
  const result: { cookie: string; serializedBoot: string; loaderMode: string; legacyHomeMounted: boolean; modeTabs: string[]; botActive: boolean; botSide: boolean; composerCount: number; mobile: string } = await window.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const expectShell = ${safe ? 'false' : 'true'}
    const deadline = Date.now() + 60000
    const timer = setInterval(async () => {
      const modeTabs = [...document.querySelectorAll('[data-pb-mode-tab]')].map(element => element.getAttribute('data-pb-mode-tab'))
      const legacyHome = document.querySelector('[data-dsh-bots="home"]')
      const inputs = [...document.querySelectorAll('[data-composer-card] [data-composer-input][role="textbox"][aria-multiline="true"]')].filter(element => {
        const rect = element.getBoundingClientRect()
        return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && rect.width > 100 && rect.height > 20 && rect.top >= 0 && rect.bottom <= innerHeight
      })
      const shellReady = !legacyHome && modeTabs.includes('session') && modeTabs.includes('bot') && inputs.length === 1
      const ready = expectShell ? shellReady : !legacyHome && modeTabs.length === 0 && inputs.length === 1
      if (window.__ModuleLoader__?.mode !== 'queue' && ready) {
        clearInterval(timer)
        let botActive = false
        let botSide = false
        if (expectShell) {
          const botTab = document.querySelector('[data-pb-mode-tab="bot"]')
          if (botTab) botTab.click()
          const botDeadline = Date.now() + 15000
          while (Date.now() < botDeadline) {
            botActive = document.documentElement.hasAttribute('data-dsh-bot-active')
            botSide = Boolean(document.querySelector('[data-pb-bot-side] .bt-side-embedded') ?? document.querySelector('[data-pb-bot-side]'))
            if (botActive && botSide) break
            await new Promise(done => setTimeout(done, 100))
          }
        }
        resolve({
          cookie: document.cookie,
          serializedBoot: JSON.stringify(await dshDesktopBoot.ready()),
          loaderMode: window.__ModuleLoader__?.mode,
          legacyHomeMounted: Boolean(legacyHome),
          modeTabs,
          botActive,
          botSide,
          composerCount: inputs.length,
          mobile: typeof dshDesktop.openMobilePairing
        })
      } else if (Date.now() > deadline) {
        clearInterval(timer)
        reject(new Error((expectShell ? 'Bot shell' : 'Safe Mode composer') + '/bootstrap did not mount: ' + document.body.innerText.slice(0, 1000)))
      }
    }, 100)
  })`)
  assert.equal(result.loaderMode, 'live')
  assert.equal(result.cookie.length === 0, true, 'Renderer cookie jar must stay empty')
  assert.equal(result.mobile, safe ? 'undefined' : 'function')
  assert.equal(result.legacyHomeMounted, false, 'The retired self-built Bot home is never mounted')
  assert.equal(result.composerCount, 1)
  if (safe) {
    assert.deepEqual(result.modeTabs, [], 'Safe Mode keeps the stock composer without the Bot shell switcher')
    assert.equal(result.botActive, false)
    assert.equal(result.botSide, false)
  } else {
    assert.ok(result.modeTabs.includes('session'), 'Normal startup mounts the mode switcher tabs')
    assert.ok(result.modeTabs.includes('bot'), 'Normal startup exposes the Bot mode tab')
    assert.equal(result.botActive, true, 'Clicking the Bot tab activates Bot mode')
    assert.equal(result.botSide, true, 'Bot mode mounts the vendored DS-Bot sidebar seat')
  }
  const cookie = boot.ready?.cookie
  assert.ok(cookie)
  assert.equal(result.serializedBoot.includes(cookie.slice(cookie.indexOf('=') + 1)), false)
  assert.equal((await session.defaultSession.cookies.get({})).some(item => item.name.startsWith('dsh-')), false)
  assert.deepEqual(errors, [])
  console.log('PASS ' + mode + ' bootstrap-active ' + (safe ? 'safe-composer-visible' : 'bot-shell-visible') + ' cookie-main-only')
}
async function start(safe: boolean): Promise<void> {
  safeMode = safe
  const generation = boot.suspend()
  await mkdir(documents, { recursive: true })
  await mkdir(workspace, { recursive: true })
  await prepareDesktopProfileForHost({
    dshHome: home,
    runtimeDir: root,
    safeMode: safe,
    note: line => { console.error('[prepare] ' + line) },
    botRuntime: resolveBundledBotRuntime(root)
  })
  const profile = safe ? await ensureSafeModeProfile(home, 'desktop') : join(home, 'profiles', 'desktop')
  const basePatch = await writeDesktopProductPatch(home, safe ? 'safe' : 'desktop')
  const fixturePatch = join(home, 'private-auth-fixture.patch.yml')
  await writeFile(fixturePatch, `${(await readFile(basePatch, 'utf8')).trimEnd()}\n- id: workspace-controller\n  config:\n    documentsDirectory: ${JSON.stringify(documents)}\n`, 'utf8')
  const hostPatch = await prepareHostPluginSourcesPatch(home, fixturePatch, join(root, 'package.json'))
  const additionalPatchFiles: string[] = []
  if (!safe) additionalPatchFiles.push(await preparePengbaoBotRuntimeOverlay(home, defaultBotRuntimeSettings()))
  const current = new DesktopHostProcess({ node: process.execPath, entry: join(root ?? '', 'out/main/host.js'), runtimeDir: root ?? '', projectDir: profile,
    dshHome: home, profile: safe ? SAFE_MODE_PROFILE : 'desktop', primaryRuntime: join(temporary ?? '', 'unused-runtime'),
    environment: {
      DSH_DESKTOP_PATCH_FILE: hostPatch,
      PENGBAO_WORKSPACE_ROOT: workspace,
      ...(additionalPatchFiles.length === 0 ? {} : { DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify(additionalPatchFiles) })
    },
    onOutput: (_source, chunk) => {
      hostOutput.push(redactHostOutput(chunk))
      if (hostOutput.length > 200) hostOutput.shift()
    }
  })
  host = current
  const attempt = (async () => {
    const ready = await current.start()
    assert.equal(new URL(ready.url).search, '')
    assert.equal((await fetch(ready.url)).status, 401)
    const cookie = await current.readyCookie()
    boot.publish(generation, { url: ready.url, injections: ready.injections ?? [], cookie })
  })()
  boot.track(attempt)
  await attempt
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
      window
    }))
  })
  await start(false)
  await mount('normal', false)
  const old = boot.ready
  assert.ok(old)
  const staleGeneration = boot.capture()
  window?.destroy()
  boot.suspend()
  assert.equal((await dispatchAppDocument(new Request('dsh-app://app/api/desktop/boot'), boot.documentTarget(frontend))).status, 503)
  await assert.rejects(boot.readBoot(), /unavailable/)
  boot.publish(staleGeneration, old)
  assert.equal(boot.documentTarget(frontend).cookie, undefined)
  console.log('PASS stale-generation-rejected')
  await host?.stop()
  await start(false)
  assert.equal(boot.ready?.cookie === old.cookie, false, 'Restart must rotate the private credential')
  const current = boot.ready
  assert.ok(current)
  assert.equal((await fetch(current.url, { headers: { cookie: old.cookie } })).status, 401)
  console.log('PASS credential-rotation')
  await mount('restart', false)
  window?.destroy()
  boot.suspend()
  await host?.stop()
  await start(true)
  await mount('safe', true)
}
void run().then(async () => {
  window?.destroy(); boot.suspend(); await host?.stop(); clearTimeout(watchdog); app.exit(0)
}).catch(async (error: unknown) => {
  console.error(error, JSON.stringify(errors))
  if (hostOutput.length > 0) console.error(hostOutput.join('').slice(-8_000))
  if (window && !window.isDestroyed()) console.error(await window.webContents.executeJavaScript("JSON.stringify({loader:window.__ModuleLoader__?.mode,scripts:[...document.scripts].map(s=>s.src),boot:typeof dshDesktopBoot,bridge:typeof dshDesktop})"))
  window?.destroy(); boot.suspend(); await host?.stop(); clearTimeout(watchdog); app.exit(1)
})
