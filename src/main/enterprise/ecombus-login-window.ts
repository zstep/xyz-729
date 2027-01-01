import { randomUUID } from 'node:crypto'
import { BrowserWindow, session, type BrowserWindow as ElectronBrowserWindow } from 'electron'
import type { EcombusBusinessLine } from '../../shared/ecombus-binding'
import {
  ECOMMBUS_ACCESS_TOKEN_COOKIE,
  ECOMMBUS_LOGIN_PROFILES,
  type EcombusLoginWindowPort
} from './ecombus-login'

/** Only HTTPS pages may load in the isolated login window. */
export function isAllowedEcombusLoginUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl)
    return url.protocol === 'https:' && url.username === '' && url.password === ''
  } catch {
    return false
  }
}

export interface ElectronEcombusLoginWindowOptions {
  parent?: ElectronBrowserWindow
  /** Business line whose login window is opened; defaults to ecombus. */
  businessLine?: EcombusBusinessLine
  loginUrl?: string
  title?: string
}

/**
 * Create a dedicated, non-persistent Electron session for one ecombus or
 * utoper login. The partition has no `persist:` prefix, so the token cookie
 * only lives in memory until the window is disposed. No preload is installed;
 * the page gets no Node or desktop bridge access.
 */
export function createElectronEcombusLoginWindow(options: ElectronEcombusLoginWindowOptions = {}): EcombusLoginWindowPort {
  const businessLine: EcombusBusinessLine = options.businessLine === 'utoper' ? 'utoper' : 'ecombus'
  const profile = ECOMMBUS_LOGIN_PROFILES[businessLine]
  const loginUrl = options.loginUrl ?? profile.loginUrl
  const partition = `${businessLine}-login-${randomUUID()}`
  const window = new BrowserWindow({
    width: 720,
    height: 820,
    minWidth: 560,
    minHeight: 640,
    show: false,
    title: options.title ?? profile.loginWindowTitle,
    autoHideMenuBar: true,
    ...(options.parent === undefined ? {} : { parent: options.parent }),
    backgroundColor: '#ffffff',
    webPreferences: {
      partition,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      devTools: false
    }
  })
  const loginSession = session.fromPartition(partition)

  loginSession.setPermissionCheckHandler(() => false)
  loginSession.setPermissionRequestHandler((_contents, _permission, callback) => { callback(false) })
  loginSession.on('will-download', event => { event.preventDefault() })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedEcombusLoginUrl(url)) {
      void window.loadURL(url).catch(() => undefined)
    }
    return { action: 'deny' }
  })
  const restrictNavigation = (event: { preventDefault(): void }, url: string): void => {
    if (!isAllowedEcombusLoginUrl(url)) event.preventDefault()
  }
  window.webContents.on('will-navigate', restrictNavigation)
  window.webContents.on('will-redirect', restrictNavigation)
  window.webContents.on('will-attach-webview', event => { event.preventDefault() })
  window.once('ready-to-show', () => {
    if (!window.isDestroyed()) {
      window.show()
      window.focus()
    }
  })

  let disposed = false
  return {
    async loadUrl(url) {
      await window.loadURL(url)
    },
    currentUrl() {
      try {
        return window.webContents.getURL()
      } catch {
        return ''
      }
    },
    isDestroyed() {
      return window.isDestroyed()
    },
    focus() {
      if (window.isDestroyed()) return
      window.show()
      window.focus()
    },
    close() {
      if (!window.isDestroyed()) window.close()
    },
    async readAccessToken() {
      const cookies = await loginSession.cookies.get({
        url: loginUrl,
        name: ECOMMBUS_ACCESS_TOKEN_COOKIE
      })
      for (const cookie of cookies) {
        if (cookie.name !== ECOMMBUS_ACCESS_TOKEN_COOKIE) continue
        if (typeof cookie.value !== 'string' || cookie.value === '') continue
        if (typeof cookie.expirationDate === 'number' && cookie.expirationDate > 0 && cookie.expirationDate * 1000 <= Date.now()) continue
        return cookie.value
      }
      return undefined
    },
    async dispose() {
      if (disposed) return
      disposed = true
      try {
        await loginSession.clearStorageData()
      } catch {
        // The session may already be torn down while the app exits.
      }
      try {
        if (!window.isDestroyed()) window.destroy()
      } catch {
        // Already closed by the user or process shutdown.
      }
    },
    onClosed(listener) {
      window.on('closed', listener)
    }
  }
}
