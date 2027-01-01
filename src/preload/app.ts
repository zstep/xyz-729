import { contextBridge, ipcRenderer, webFrame, webUtils, type IpcRendererEvent } from 'electron'
import type {
  DesktopShortcutInput,
  ShortcutConfigSnapshot,
  ShortcutEdit,
  ShortcutRevision,
  ShortcutSaveResult
} from '@deepseek-ai/dsh-client-shortcuts/protocol'
import type { DesktopFileSource, FileDragHandle, FileDragRequestId } from '@deepseek-ai/dsh-util-file-drag'
import { DESKTOP_IPC, SCHEME } from '../main/shell/window/ipc'
import { setupDesktopStoragePersistence } from './desktop-storage'
import { createSidebarBrowserBridge } from './sidebar-browser'
import { usesDesktopCaption } from '../shared/desktop-menu'
import { markDesktopPlatform } from './desktop-platform'
import { mountMacosPreviewChrome } from './macos-window-chrome'
import { mountMacosWindowTheme } from './macos-window-theme'
import { mountDesktopUpdateUi } from './desktop-update-ui'
import { markWindowsTitlebar, mountWindowsTitlebarLayout } from './windows-titlebar'
import { mountSafeModeFrame } from './safe-mode-frame'
import { isSafeModeRenderer } from '../main/shell/mobile-pairing'
import { collectHtmlShareBundle, type ShareWorkspaceRead } from '../main/shell/publish-html-assets'
import { installScrollDragRegionRefresh } from './scroll-drag-region-refresh'
import { preloadProductName } from './product-name'
import { acceptsGuestKeyboardInput } from './guest-keyboard'
import { installAppNavigationGuard } from './app-navigation'

const appDocument = location.protocol === `${SCHEME}:` && location.hostname === 'app'
const webImportDocument = location.protocol === 'file:' && location.pathname.endsWith('/web-import.html')

if (usesDesktopCaption(process.platform)) {
  // This preload runs before <html> exists. Harness reads the marker while
  // creating its first frame, so the attribute has to land as soon as the
  // element appears. The caption menu itself waits until the body exists.
  markWindowsTitlebar(document)
  const mountCaption = (): void => {
    mountWindowsTitlebarLayout({ document, ipcRenderer })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCaption, { once: true })
  else mountCaption()
}

if (webImportDocument) {
  contextBridge.exposeInMainWorld('dshWebImport', {
    action: (action: string) => ipcRenderer.invoke(DESKTOP_IPC.webImportAction, action) as Promise<{ ok: boolean }>
  })
}

if (appDocument) {
  contextBridge.exposeInMainWorld('__DSH_PRODUCT_NAME__', preloadProductName(process.argv))
  installAppNavigationGuard(window)
  markDesktopPlatform(document, process.platform)
  if (process.platform === 'darwin') {
    mountMacosPreviewChrome(document, () => webFrame.getZoomFactor(), listener => {
      const receive = (_event: IpcRendererEvent, value: unknown): void => {
        if (typeof value === 'boolean') listener(value)
      }
      ipcRenderer.on(DESKTOP_IPC.windowFullscreen, receive)
      return () => ipcRenderer.off(DESKTOP_IPC.windowFullscreen, receive)
    })
    // The page publishes data-ds-theme-source before the sidebar paints.
    // Native vibrancy follows that source only after the main process sees it.
    const mountTheme = (): void => {
      if (document.body === null) return
      const dispose = mountMacosWindowTheme(document, ipcRenderer)
      window.addEventListener('unload', dispose, { once: true })
    }
    if (document.body !== null) mountTheme()
    else document.addEventListener('DOMContentLoaded', mountTheme, { once: true })
  }
  setupDesktopStoragePersistence()
  // The custom-scheme preload runs before documentElement exists. Mounting the
  // update card at that moment throws and drops the rest of this bridge.
  const mountUpdateUi = () => { mountDesktopUpdateUi() }
  if (document.documentElement) mountUpdateUi()
  else document.addEventListener('DOMContentLoaded', mountUpdateUi, { once: true })
  mountSafeModeFrame()
  contextBridge.exposeInMainWorld('dshDesktopBoot', {
    ready: () => ipcRenderer.invoke(DESKTOP_IPC.boot) as Promise<unknown>,
    failed: (message: string) => ipcRenderer.invoke(DESKTOP_IPC.bootFailed, message) as Promise<void>
  })
  contextBridge.exposeInMainWorld('__DSH_HOST_PATHS__', {
    pathFor: (file: File) => webUtils.getPathForFile(file)
  })
}

const desktopBridge: {
  protocolVersion: number
  openMobilePairing?: () => Promise<{ ok?: boolean; error?: string } | void>
  getMobileStatus?: () => Promise<{ connected?: boolean }>
  onMobileStatus?: (listener: (status: { connected: boolean }) => void) => () => void
  openRepairAgent?: () => Promise<{ ok?: boolean; error?: string }>
  restartHarness?: () => Promise<{ ok: boolean }>
  getBuiltInImageGenerationStatus?: () => Promise<{
    enabled: boolean
    marketActive: boolean
    effectiveSource: 'host' | 'profile' | 'disabled'
    effectiveEnabled: boolean
    reason?: string
  }>
  setBuiltInImageGenerationEnabled?: (enabled: boolean) => Promise<{
    ok: boolean
    enabled?: boolean
    restartRequired?: boolean
    reason?: string
  }>
  getRepairDraft?: (sessionId: string) => Promise<{ text?: string; token?: string }>
  acknowledgeRepairDraft?: (sessionId: string, token: string) => Promise<{ ok: boolean }>
  knowledge?: {
    request: (action: string, payload?: unknown) => Promise<{ ok: boolean, result?: unknown, error?: string, status?: number }>
  }
  knoxMail?: {
    request: (action: string, payload?: unknown) => Promise<{ ok: boolean, result?: unknown, error?: string, code?: string }>
  }
  ecombusBinding?: {
    request: (action: string, payload?: unknown) => Promise<{ ok: boolean, result?: unknown, error?: string, code?: string, status?: number }>
  }
  utoperBinding?: {
    request: (action: string, payload?: unknown) => Promise<{ ok: boolean, result?: unknown, error?: string, code?: string, status?: number }>
  }
  ecombusActions?: {
    request: (action: string, payload?: unknown) => Promise<{ ok: boolean, result?: unknown, error?: string, code?: string, status?: number }>
  }
  publishHtmlWorkspace?: (
    path: string,
    read: ShareWorkspaceRead,
    password?: string
  ) => Promise<{ url: string; expires_at: number | null; has_password?: boolean }>
  setPublishedPassword?: (token: string, password: string | null) => Promise<{ has_password: boolean }>
  browser?: ReturnType<typeof createSidebarBrowserBridge>
  fileDrag?: {
    prepare: (source: DesktopFileSource, requestId: FileDragRequestId) => Promise<FileDragHandle | undefined>
    cancel: (requestId: FileDragRequestId) => void
    start: (handle: FileDragHandle) => Promise<boolean>
    release: (handle: FileDragHandle) => void
  }
  keyboard?: {
    closeWindow: (revision: ShortcutRevision) => Promise<void>
    subscribe: (listener: (input: DesktopShortcutInput) => void) => () => void
  }
  shortcuts?: {
    get: (definitions: readonly unknown[]) => Promise<ShortcutConfigSnapshot>
    edit: (edit: ShortcutEdit, revision: ShortcutRevision) => Promise<ShortcutSaveResult>
    recording: (active: boolean) => Promise<void>
    subscribe: (listener: (snapshot: ShortcutConfigSnapshot) => void) => () => void
  }
} = { protocolVersion: 1 }
if (appDocument) {
  desktopBridge.keyboard = {
    closeWindow: revision => ipcRenderer.invoke(DESKTOP_IPC.shortcutsCloseWindow, revision) as Promise<void>,
    subscribe: listener => {
      const handle = (_event: IpcRendererEvent, input: DesktopShortcutInput): void => {
        if (!acceptsGuestKeyboardInput(document, input)) return
        listener(input)
      }
      ipcRenderer.on(DESKTOP_IPC.shortcutsInput, handle)
      return () => { ipcRenderer.off(DESKTOP_IPC.shortcutsInput, handle) }
    }
  }
  desktopBridge.shortcuts = {
    get: definitions => ipcRenderer.invoke(DESKTOP_IPC.shortcutsGet, definitions) as Promise<ShortcutConfigSnapshot>,
    edit: (edit, revision) => ipcRenderer.invoke(DESKTOP_IPC.shortcutsEdit, edit, revision) as Promise<ShortcutSaveResult>,
    recording: active => ipcRenderer.invoke(DESKTOP_IPC.shortcutsRecording, active) as Promise<void>,
    subscribe: listener => {
      const handle = (_event: IpcRendererEvent, snapshot: ShortcutConfigSnapshot): void => { listener(snapshot) }
      ipcRenderer.on(DESKTOP_IPC.shortcutsChanged, handle)
      return () => { ipcRenderer.off(DESKTOP_IPC.shortcutsChanged, handle) }
    }
  }
  desktopBridge.browser = createSidebarBrowserBridge()
  desktopBridge.fileDrag = {
    prepare: (source, requestId) => ipcRenderer.invoke(DESKTOP_IPC.fileDragPrepare, source, requestId) as Promise<FileDragHandle | undefined>,
    cancel: requestId => {
      // Shutdown removes the handler; a late cancel is not a failed drag.
      void ipcRenderer.invoke(DESKTOP_IPC.fileDragCancel, requestId).catch(() => undefined)
    },
    start: handle => ipcRenderer.invoke(DESKTOP_IPC.fileDragStart, handle) as Promise<boolean>,
    release: handle => {
      // Shutdown also releases every prepared file.
      void ipcRenderer.invoke(DESKTOP_IPC.fileDragRelease, handle).catch(() => undefined)
    }
  }
  desktopBridge.openRepairAgent = () => ipcRenderer.invoke(DESKTOP_IPC.repairOpen) as Promise<{ ok?: boolean; error?: string }>
  desktopBridge.restartHarness = () => ipcRenderer.invoke(DESKTOP_IPC.restartHarness) as Promise<{ ok: boolean }>
  desktopBridge.getBuiltInImageGenerationStatus = () =>
    ipcRenderer.invoke('desktop-host-plugin:status') as Promise<{
      enabled: boolean
      marketActive: boolean
      effectiveSource: 'host' | 'profile' | 'disabled'
      effectiveEnabled: boolean
      reason?: string
    }>
  desktopBridge.setBuiltInImageGenerationEnabled = (enabled: boolean) =>
    ipcRenderer.invoke('desktop-host-plugin:set-enabled', enabled) as Promise<{
      ok: boolean
      enabled?: boolean
      restartRequired?: boolean
      reason?: string
    }>
  desktopBridge.getRepairDraft = sessionId => ipcRenderer.invoke(DESKTOP_IPC.repairDraftGet, sessionId) as Promise<{ text?: string; token?: string }>
  desktopBridge.acknowledgeRepairDraft = (sessionId, token) => ipcRenderer.invoke(DESKTOP_IPC.repairDraftAck, sessionId, token) as Promise<{ ok: boolean }>
  desktopBridge.publishHtmlWorkspace = async (path, read, password) => {
    if (typeof path !== 'string' || !/\.html?$/i.test(path) || typeof read !== 'function') throw new Error('Only workspace HTML files can be shared')
    const bundle = await collectHtmlShareBundle(path, read)
    if (typeof password === 'string' && password.trim()) bundle.password = password.trim()
    return ipcRenderer.invoke(DESKTOP_IPC.publishHtml, bundle) as Promise<{ url: string; expires_at: number | null; has_password?: boolean }>
  }
  desktopBridge.setPublishedPassword = (token, password) => {
    if (typeof token !== 'string' || !/^[a-f0-9]{16}$/.test(token)) throw new Error('Invalid published page token')
    if (password !== null && typeof password !== 'string') throw new Error('Invalid published page password')
    return ipcRenderer.invoke(DESKTOP_IPC.publishHtmlPassword, token, password) as Promise<{ has_password: boolean }>
  }
  desktopBridge.knowledge = {
    request: (action, payload) => ipcRenderer.invoke(DESKTOP_IPC.knowledgeRequest, action, payload) as Promise<{
      ok: boolean
      result?: unknown
      error?: string
      status?: number
    }>
  }
  desktopBridge.knoxMail = {
    request: (action, payload) => ipcRenderer.invoke(DESKTOP_IPC.knoxMailRequest, action, payload) as Promise<{
      ok: boolean
      result?: unknown
      error?: string
      code?: string
    }>
  }
  desktopBridge.ecombusBinding = {
    request: (action, payload) => ipcRenderer.invoke(DESKTOP_IPC.ecombusBindingRequest, action, payload) as Promise<{
      ok: boolean
      result?: unknown
      error?: string
      code?: string
      status?: number
    }>
  }
  desktopBridge.utoperBinding = {
    request: (action, payload) => ipcRenderer.invoke(DESKTOP_IPC.utoperBindingRequest, action, payload) as Promise<{
      ok: boolean
      result?: unknown
      error?: string
      code?: string
      status?: number
    }>
  }
  desktopBridge.ecombusActions = {
    request: (action, payload) => ipcRenderer.invoke(DESKTOP_IPC.ecombusActionsRequest, action, payload) as Promise<{
      ok: boolean
      result?: unknown
      error?: string
      code?: string
      status?: number
    }>
  }
}
if (appDocument && !isSafeModeRenderer(process.argv)) {
  desktopBridge.openMobilePairing = () => ipcRenderer.invoke(DESKTOP_IPC.mobileOpen) as Promise<{ ok?: boolean; error?: string } | void>
  desktopBridge.getMobileStatus = () => ipcRenderer.invoke(DESKTOP_IPC.mobileStatus) as Promise<{ connected?: boolean }>
  desktopBridge.onMobileStatus = listener => {
    const receive = (_event: IpcRendererEvent, status: unknown): void => {
      if (typeof status !== 'object' || status === null || !('connected' in status)) return
      listener({ connected: status.connected === true })
    }
    ipcRenderer.on(DESKTOP_IPC.mobileStatusChanged, receive)
    return () => { ipcRenderer.removeListener(DESKTOP_IPC.mobileStatusChanged, receive) }
  }
}
if (appDocument) {
  contextBridge.exposeInMainWorld('__DSH_DIRECTORY_PICKER__', {
    pick: (): Promise<string | null> => ipcRenderer.invoke(DESKTOP_IPC.directoryPick) as Promise<string | null>
  })
  contextBridge.exposeInMainWorld('__DSH_LOCALE__', {
    read: (): Promise<unknown> => ipcRenderer.invoke(DESKTOP_IPC.localeBootstrap),
    onChange: (locale: unknown): void => {
      if (typeof locale === 'string') ipcRenderer.send(DESKTOP_IPC.localeChanged, locale)
    }
  })
}
contextBridge.exposeInMainWorld('dshDesktop', desktopBridge)
if (appDocument && process.platform === 'darwin') installScrollDragRegionRefresh(document)
