import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const FEED_URL = 'https://pengbao.ecombus.net/api/desktop/downloads/'

const remote = vi.hoisted(() => ({
  root: '',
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

function writePackage(extra: Record<string, unknown> = {}) {
  writeFileSync(join(remote.root, 'package.json'), JSON.stringify({
    version: '0.15.1+pengbao.9',
    dshDesktopUpdates: { updatesBaseUrl: FEED_URL, feedUrl: FEED_URL, strategy: 'feed' },
    ...extra
  }))
}

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  remote.handlers.clear()
  for (const name of ['setFeedURL', 'checkForUpdates', 'downloadUpdate', 'quitAndInstall', 'on'] as const) {
    remote.updater[name].mockReset()
  }
  remote.root = mkdtempSync(join(tmpdir(), 'pengbao-macos-update-'))
  writePackage()
  remote.updater.on.mockImplementation((event: string, callback: (...args: any[]) => void) => {
    remote.handlers.set(event, callback)
  })
  remote.updater.disableDifferentialDownload = false
  remote.updater.currentVersion = undefined
  remote.netFetch.mockReset()
  remote.openExternal.mockReset()
  vi.stubGlobal('process', Object.create(process, {
    platform: { value: 'darwin' },
    arch: { value: 'arm64' }
  }))
  manager = await import('../src/main/update/update-manager')
})

afterEach(() => {
  manager?.stopUpdateManager()
  vi.unstubAllGlobals()
  rmSync(remote.root, { recursive: true, force: true })
})

it('checks the Pengbao feed, downloads on consent, and installs signed macOS updates', async () => {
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
  expect(remote.updater.quitAndInstall).toHaveBeenCalledWith(true, true)
})

it('reports macOS download verification failures without installing', async () => {
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  remote.updater.checkForUpdates.mockImplementation(async () => {
    remote.handlers.get('update-available')?.({ version: '0.15.1-pengbao.10' })
    return { updateInfo: { version: '0.15.1-pengbao.10' } }
  })
  await manager.checkForUpdates(true)
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', availableVersion: '0.15.1.10' })
  remote.updater.downloadUpdate.mockRejectedValue(Object.assign(
    new Error('New version signature is invalid'),
    { code: 'ERR_UPDATER_INVALID_SIGNATURE' }
  ))

  expect((await manager.downloadAvailableUpdate()).phase).toBe('error')
  expect(manager.getUpdateStatus().message).toContain('signature is invalid')
  await manager.installDownloadedUpdate()
  expect(remote.updater.quitAndInstall).not.toHaveBeenCalled()
})

it('keeps unsigned macOS download builds on the website download page', async () => {
  writePackage({ dshDesktopChannel: 'download' })
  remote.netFetch.mockResolvedValue(Response.json({
    version: '0.15.1.10',
    available: true,
    platforms: [{ id: 'mac-arm64' }]
  }))
  manager.startUpdateManager({ prepareToInstall: async () => {} })

  expect(remote.updater.on).not.toHaveBeenCalled()
  await manager.checkForUpdates(true)
  expect(remote.updater.setFeedURL).not.toHaveBeenCalled()
  expect(remote.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(manager.getUpdateStatus()).toMatchObject({
    phase: 'available',
    availableVersion: '0.15.1.10',
    downloadPage: true
  })
  await manager.downloadAvailableUpdate()
  expect(remote.openExternal).toHaveBeenCalledWith('https://pengbao.ecombus.net/download')
})

it('keeps packaged macOS development builds on the website download page', async () => {
  writePackage({ dshDesktopChannel: 'development' })
  remote.netFetch.mockResolvedValue(Response.json({
    version: '0.15.1.10',
    available: true,
    platforms: [{ id: 'mac-arm64' }]
  }))
  manager.startUpdateManager({ prepareToInstall: async () => {} })

  expect(remote.updater.on).not.toHaveBeenCalled()
  await manager.checkForUpdates(true)
  expect(remote.updater.setFeedURL).not.toHaveBeenCalled()
  expect(remote.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', downloadPage: true })
})

it('falls back to the download page when a macOS build has no update feed configured', async () => {
  writeFileSync(join(remote.root, 'package.json'), JSON.stringify({ version: '0.15.1+pengbao.9' }))
  remote.netFetch.mockResolvedValue(Response.json({
    version: '0.15.1.10',
    available: true,
    platforms: [{ id: 'mac-arm64' }]
  }))
  manager.startUpdateManager({ prepareToInstall: async () => {} })

  expect(remote.updater.on).not.toHaveBeenCalled()
  await manager.checkForUpdates(true)
  expect(remote.updater.setFeedURL).not.toHaveBeenCalled()
  expect(remote.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(manager.getUpdateStatus()).toMatchObject({
    phase: 'available',
    availableVersion: '0.15.1.10',
    downloadPage: true
  })
})

it('fails closed for invalid macOS update metadata instead of falling back to the website', async () => {
  writePackage({ dshDesktopUpdates: { updatesBaseUrl: 'http://insecure.example/', strategy: 'feed' } })
  manager.startUpdateManager({ prepareToInstall: async () => {} })

  await manager.checkForUpdates(true)
  expect(remote.updater.on).toHaveBeenCalled()
  expect(remote.updater.setFeedURL).not.toHaveBeenCalled()
  expect(remote.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(remote.netFetch).not.toHaveBeenCalled()
  expect(manager.getUpdateStatus().phase).toBe('error')
})

it('skips an unpublished macOS feed on automatic checks and reports manual errors', async () => {
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  const missing = Object.assign(new Error('Cannot find channel "latest-mac.yml" update info'), {
    code: 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND'
  })
  remote.updater.checkForUpdates.mockImplementation(async () => {
    remote.handlers.get('error')?.(missing)
    throw missing
  })

  await manager.checkForUpdates(false, 'startup')
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'up-to-date' })

  await manager.checkForUpdates(true)
  expect(manager.getUpdateStatus()).toMatchObject({
    phase: 'error',
    message: expect.stringContaining('latest-mac.yml')
  })
})
