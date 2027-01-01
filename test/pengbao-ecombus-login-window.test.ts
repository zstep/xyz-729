import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  class FakeWebContents {
    url = ''
    windowOpenHandler: ((details: { url: string }) => { action: string }) | undefined
    listeners = new Map<string, Array<(...args: unknown[]) => void>>()
    setWindowOpenHandler(handler: (details: { url: string }) => { action: string }) {
      this.windowOpenHandler = handler
    }
    on(event: string, listener: (...args: unknown[]) => void) {
      const list = this.listeners.get(event) ?? []
      list.push(listener)
      this.listeners.set(event, list)
    }
    emit(event: string, ...args: unknown[]) {
      for (const listener of this.listeners.get(event) ?? []) listener(...args)
    }
    getURL() {
      return this.url
    }
    async loadURL(url: string) {
      this.url = url
    }
  }

  class FakeBrowserWindow {
    static instances: FakeBrowserWindow[] = []
    readonly options: Record<string, unknown>
    readonly webContents = new FakeWebContents()
    readonly listeners = new Map<string, Array<(...args: unknown[]) => void>>()
    destroyed = false
    show = vi.fn()
    focus = vi.fn()
    close = vi.fn(() => {
      this.destroyed = true
      this.emit('closed')
    })
    destroy = vi.fn(() => { this.destroyed = true })
    constructor(options: Record<string, unknown>) {
      this.options = options
      FakeBrowserWindow.instances.push(this)
    }
    async loadURL(url: string) {
      await this.webContents.loadURL(url)
    }
    isDestroyed() {
      return this.destroyed
    }
    on(event: string, listener: (...args: unknown[]) => void) {
      const list = this.listeners.get(event) ?? []
      list.push(listener)
      this.listeners.set(event, list)
    }
    once(event: string, listener: (...args: unknown[]) => void) {
      this.on(event, listener)
    }
    emit(event: string, ...args: unknown[]) {
      for (const listener of this.listeners.get(event) ?? []) listener(...args)
    }
  }

  const cookiesGet = vi.fn(async () => [] as Array<{ name: string, value: string, expirationDate?: number }>)
  const clearStorageData = vi.fn(async () => undefined)
  const setPermissionCheckHandler = vi.fn()
  const setPermissionRequestHandler = vi.fn()
  const sessionListeners = new Map<string, Array<(...args: unknown[]) => void>>()
  const on = vi.fn((event: string, listener: (...args: unknown[]) => void) => {
    const list = sessionListeners.get(event) ?? []
    list.push(listener)
    sessionListeners.set(event, list)
  })
  const fakeSession = {
    cookies: { get: cookiesGet },
    clearStorageData,
    setPermissionCheckHandler,
    setPermissionRequestHandler,
    on
  }
  const fromPartition = vi.fn(() => fakeSession)

  return {
    FakeBrowserWindow,
    cookiesGet,
    clearStorageData,
    setPermissionCheckHandler,
    setPermissionRequestHandler,
    sessionListeners,
    fakeSession,
    fromPartition
  }
})

vi.mock('electron', () => ({
  BrowserWindow: mocks.FakeBrowserWindow,
  session: { fromPartition: mocks.fromPartition }
}))

import {
  createElectronEcombusLoginWindow,
  isAllowedEcombusLoginUrl
} from '../src/main/enterprise/ecombus-login-window'

function firstWindow() {
  const window = mocks.FakeBrowserWindow.instances[0]
  if (window === undefined) throw new Error('Expected a login window instance')
  return window
}

beforeEach(() => {
  mocks.FakeBrowserWindow.instances.length = 0
  mocks.fromPartition.mockClear()
  mocks.cookiesGet.mockClear()
  mocks.cookiesGet.mockResolvedValue([])
  mocks.clearStorageData.mockClear()
  mocks.setPermissionCheckHandler.mockClear()
  mocks.setPermissionRequestHandler.mockClear()
  mocks.sessionListeners.clear()
})

describe('isolated ecombus Electron login window', () => {
  it('uses an ephemeral secure session without preload and locks down navigation and permissions', () => {
    const parent = { isDestroyed: () => false } as never
    createElectronEcombusLoginWindow({ parent })

    expect(mocks.FakeBrowserWindow.instances).toHaveLength(1)
    const window = firstWindow()
    const options = window.options as {
      show?: boolean
      parent?: unknown
      webPreferences: Record<string, unknown>
    }
    expect(options.show).toBe(false)
    expect(options.parent).toBe(parent)
    expect(options.webPreferences).toMatchObject({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false,
      devTools: false
    })
    expect(options.webPreferences.preload).toBeUndefined()
    expect(typeof options.webPreferences.partition).toBe('string')
    const partition = options.webPreferences.partition as string
    expect(partition).toMatch(/^ecombus-login-/)
    expect(partition.startsWith('persist:')).toBe(false)
    expect(mocks.fromPartition).toHaveBeenCalledWith(partition)

    expect(mocks.setPermissionCheckHandler).toHaveBeenCalledOnce()
    const checkHandler = mocks.setPermissionCheckHandler.mock.calls[0]?.[0] as () => boolean
    expect(checkHandler()).toBe(false)
    expect(mocks.setPermissionRequestHandler).toHaveBeenCalledOnce()
    const requestHandler = mocks.setPermissionRequestHandler.mock.calls[0]?.[0] as (
      contents: unknown,
      permission: string,
      callback: (allowed: boolean) => void
    ) => void
    const callback = vi.fn()
    requestHandler({}, 'media', callback)
    expect(callback).toHaveBeenCalledWith(false)

    const downloadPrevent = vi.fn()
    for (const listener of mocks.sessionListeners.get('will-download') ?? []) {
      listener({ preventDefault: downloadPrevent })
    }
    expect(downloadPrevent).toHaveBeenCalledOnce()

    const webContents = window.webContents
    expect(webContents.windowOpenHandler?.({ url: 'https://login.dingtalk.com/oauth' })).toEqual({ action: 'deny' })
    expect(webContents.url).toBe('https://login.dingtalk.com/oauth')
    expect(webContents.windowOpenHandler?.({ url: 'http://insecure.example/' })).toEqual({ action: 'deny' })
    expect(webContents.url).toBe('https://login.dingtalk.com/oauth')

    const blocked = { preventDefault: vi.fn() }
    webContents.emit('will-navigate', blocked, 'http://insecure.example/')
    expect(blocked.preventDefault).toHaveBeenCalledOnce()
    const allowed = { preventDefault: vi.fn() }
    webContents.emit('will-navigate', allowed, 'https://center.ecombus.net/account/login')
    expect(allowed.preventDefault).not.toHaveBeenCalled()
    const redirectBlocked = { preventDefault: vi.fn() }
    webContents.emit('will-redirect', redirectBlocked, 'file:///etc/passwd')
    expect(redirectBlocked.preventDefault).toHaveBeenCalledOnce()
    const webviewBlocked = { preventDefault: vi.fn() }
    webContents.emit('will-attach-webview', webviewBlocked)
    expect(webviewBlocked.preventDefault).toHaveBeenCalledOnce()

    window.emit('ready-to-show')
    expect(window.show).toHaveBeenCalledOnce()
    expect(window.focus).toHaveBeenCalledOnce()
  })

  it('reads only the ecombus access-token cookie from its own session and disposes it', async () => {
    const port = createElectronEcombusLoginWindow()
    const window = firstWindow()
    mocks.cookiesGet.mockResolvedValueOnce([
      { name: 'X-Access-Token', value: 'expired-token', expirationDate: 1 },
      { name: 'X-Access-Token', value: 'fresh-token', expirationDate: -1 }
    ])
    await expect(port.readAccessToken()).resolves.toBe('fresh-token')
    expect(mocks.cookiesGet).toHaveBeenCalledWith({
      url: 'https://center.ecombus.net/',
      name: 'X-Access-Token'
    })

    await port.dispose()
    expect(mocks.clearStorageData).toHaveBeenCalledOnce()
    expect(window.destroy).toHaveBeenCalledOnce()
    await port.dispose()
    expect(mocks.clearStorageData).toHaveBeenCalledOnce()
    expect(window.destroy).toHaveBeenCalledOnce()
  })

  it('opens an isolated utoper login window with its own title, partition and cookie URL', async () => {
    const port = createElectronEcombusLoginWindow({ businessLine: 'utoper' })
    expect(mocks.FakeBrowserWindow.instances).toHaveLength(1)
    const window = firstWindow()
    const options = window.options as { title?: string, webPreferences: Record<string, unknown> }
    expect(options.title).toBe('登录新业务数据')
    expect(typeof options.webPreferences.partition).toBe('string')
    const partition = options.webPreferences.partition as string
    expect(partition).toMatch(/^utoper-login-/)
    expect(partition.startsWith('persist:')).toBe(false)
    expect(mocks.fromPartition).toHaveBeenCalledWith(partition)
    expect(options.webPreferences.preload).toBeUndefined()

    mocks.cookiesGet.mockResolvedValueOnce([{ name: 'X-Access-Token', value: 'utoper-token', expirationDate: -1 }])
    await expect(port.readAccessToken()).resolves.toBe('utoper-token')
    expect(mocks.cookiesGet).toHaveBeenCalledWith({
      url: 'https://center.utoper.com/',
      name: 'X-Access-Token'
    })
  })

  it('allows only credentialed-free HTTPS URLs in the login window', () => {
    expect(isAllowedEcombusLoginUrl('https://center.ecombus.net/account/login')).toBe(true)
    expect(isAllowedEcombusLoginUrl('https://center.utoper.com/account/login')).toBe(true)
    expect(isAllowedEcombusLoginUrl('https://login.dingtalk.com/oauth')).toBe(true)
    expect(isAllowedEcombusLoginUrl('http://center.ecombus.net/')).toBe(false)
    expect(isAllowedEcombusLoginUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedEcombusLoginUrl('file:///tmp/login.html')).toBe(false)
    expect(isAllowedEcombusLoginUrl('https://user:pass@center.ecombus.net/')).toBe(false)
    expect(isAllowedEcombusLoginUrl('not a url')).toBe(false)
  })
})
