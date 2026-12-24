import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const FEED_URL = 'https://pengbao.ecombus.net/api/desktop/downloads/'

const remote = vi.hoisted(() => ({
  root: '',
  policy: vi.fn(),
  catalog: vi.fn(),
  netFetch: vi.fn(),
  openExternal: vi.fn(),
  handlers: new Map<string, (...args: any[]) => void>(),
  updater: {
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn(),
    quitAndInstall: vi.fn(),
    on: vi.fn(),
    disableDifferentialDownload: false,
    currentVersion: undefined as { version: string } | undefined,
    autoDownload: true,
    allowDowngrade: false,
    allowPrerelease: false
  }
}))

vi.mock('../src/main/desktop-service', () => ({ checkDesktopUpdate: remote.policy }))
vi.mock('../src/main/update/version-catalog', async original => ({
  ...await original<object>(),
  fetchAvailableReleases: remote.catalog
}))
vi.mock('electron-updater', () => ({ default: { autoUpdater: remote.updater } }))
vi.mock('electron', () => ({
  app: {
    isPackaged: true,
    getVersion: () => '0.15.1+pengbao.9',
    getAppPath: () => remote.root,
    getPath: () => remote.root,
    isReady: () => true
  },
  BrowserWindow: { getAllWindows: () => [] },
  net: { fetch: remote.netFetch },
  shell: { openExternal: remote.openExternal },
  powerMonitor: { on: vi.fn(), removeListener: vi.fn() },
  ipcMain: { handle: vi.fn() }
}))

let manager: typeof import('../src/main/update/update-manager')

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  remote.handlers.clear()
  remote.root = mkdtempSync(join(tmpdir(), 'pengbao-windows-update-'))
  writeFileSync(join(remote.root, 'package.json'), JSON.stringify({
    version: '0.15.1+pengbao.9',
    dshDesktopUpdates: { updatesBaseUrl: FEED_URL, feedUrl: FEED_URL, strategy: 'feed' }
  }))
  remote.updater.on.mockImplementation((event: string, callback: (...args: any[]) => void) => {
    remote.handlers.set(event, callback)
  })
  remote.updater.disableDifferentialDownload = false
  remote.updater.currentVersion = undefined
  vi.stubGlobal('process', Object.create(process, {
    platform: { value: 'win32' },
    arch: { value: 'x64' }
  }))
  manager = await import('../src/main/update/update-manager')
})

afterEach(() => {
  delete process.env.PENGBAO_DESKTOP_SILENT_UPDATE
  manager?.stopUpdateManager()
  vi.unstubAllGlobals()
  rmSync(remote.root, { recursive: true, force: true })
})

it('checks the Pengbao Windows feed, downloads on consent, and installs the encoded revision', async () => {
  const prepare = vi.fn(async () => {})
  manager.startUpdateManager({ prepareToInstall: prepare })
  expect(remote.updater.disableDifferentialDownload).toBe(true)
  expect(remote.updater.currentVersion?.version).toBe('0.15.1-pengbao.9')
  expect(remote.updater.autoDownload).toBe(false)

  remote.updater.checkForUpdates.mockImplementation(async () => {
    remote.handlers.get('checking-for-update')?.()
    remote.handlers.get('update-available')?.({ version: '0.15.1-pengbao.10' })
    return { updateInfo: { version: '0.15.1-pengbao.10' } }
  })
  await manager.checkForUpdates(true)
  expect(remote.updater.setFeedURL).toHaveBeenCalledWith({ provider: 'generic', url: FEED_URL })
  expect(manager.getUpdateStatus()).toMatchObject({
    phase: 'available',
    currentVersion: '0.15.1.9',
    availableVersion: '0.15.1.10',
    manual: true
  })
  expect(manager.getUpdateStatus().downloadPage).toBeUndefined()
  expect(remote.policy).not.toHaveBeenCalled()
  expect(remote.catalog).not.toHaveBeenCalled()
  expect(remote.netFetch).not.toHaveBeenCalled()
  expect(remote.openExternal).not.toHaveBeenCalled()
  expect(remote.updater.downloadUpdate).not.toHaveBeenCalled()

  remote.updater.downloadUpdate.mockImplementation(async () => {
    remote.handlers.get('download-progress')?.({ percent: 42 })
    expect(manager.getUpdateStatus()).toMatchObject({ phase: 'downloading', percent: 42 })
    remote.handlers.get('update-downloaded')?.({ version: '0.15.1-pengbao.10' })
    return []
  })
  expect((await manager.downloadAvailableUpdate()).phase).toBe('downloaded')
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'downloaded', availableVersion: '0.15.1.10' })

  await manager.installDownloadedUpdate()
  expect(prepare).toHaveBeenCalledTimes(1)
  expect(process.env.PENGBAO_DESKTOP_SILENT_UPDATE).toBe('1')
  expect(remote.updater.quitAndInstall).toHaveBeenCalledWith(true, true)
})

it('keeps a skipped revision silent until the user checks manually', async () => {
  manager.skipUpdate('0.15.1.10')
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  remote.updater.checkForUpdates.mockImplementation(async () => {
    remote.handlers.get('update-available')?.({ version: '0.15.1-pengbao.10' })
    return { updateInfo: { version: '0.15.1-pengbao.10' } }
  })
  await manager.checkForUpdates(false, 'startup')
  expect(manager.getUpdateStatus().phase).toBe('idle')
  await manager.checkForUpdates(true)
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', availableVersion: '0.15.1.10', manual: true })
})

it('keeps packaged Windows download builds on the auto-update feed', async () => {
  writeFileSync(join(remote.root, 'package.json'), JSON.stringify({
    version: '0.15.1+pengbao.9',
    dshDesktopChannel: 'download',
    dshDesktopUpdates: { updatesBaseUrl: FEED_URL, feedUrl: FEED_URL, strategy: 'feed' }
  }))
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  expect(remote.updater.on).toHaveBeenCalled()
  remote.updater.checkForUpdates.mockImplementation(async () => {
    remote.handlers.get('update-available')?.({ version: '0.15.1-pengbao.10' })
    return { updateInfo: { version: '0.15.1-pengbao.10' } }
  })
  await manager.checkForUpdates(true)
  expect(remote.updater.setFeedURL).toHaveBeenCalledWith({ provider: 'generic', url: FEED_URL })
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', availableVersion: '0.15.1.10' })
  expect(manager.getUpdateStatus().downloadPage).toBeUndefined()
})

it('does not let a packaged development build install the production feed', async () => {
  writeFileSync(join(remote.root, 'package.json'), JSON.stringify({
    version: '0.15.1+pengbao.9',
    dshDesktopChannel: 'development',
    dshDesktopUpdates: { updatesBaseUrl: FEED_URL, feedUrl: FEED_URL, strategy: 'feed' }
  }))
  remote.netFetch.mockResolvedValue(Response.json({ version: '0.15.1.10', available: true, platforms: [{ id: 'windows-x64' }] }))
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  await manager.checkForUpdates(true)
  expect(remote.updater.on).not.toHaveBeenCalled()
  expect(remote.updater.setFeedURL).not.toHaveBeenCalled()
  expect(remote.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', availableVersion: '0.15.1.10', downloadPage: true })
})