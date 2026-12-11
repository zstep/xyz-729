import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ApplicationRollback } from '../src/main/update/application-rollback'
import type { DesktopUpdateConfig } from '../src/main/update/update-config'
import { PENGBAO_CATALOG_URL, PENGBAO_DOWNLOAD_URL } from '../src/main/update/website-update'

const updateConfig: DesktopUpdateConfig = {
  updatesBaseUrl: 'https://updates.example/desktop/',
  strategy: 'policy',
  policyUrl: 'https://updates.example/policy'
}

const mocks = vi.hoisted(() => ({
  root: '',
  packaged: true,
  useNativeFixture: false,
  catalog: vi.fn(),
  policy: vi.fn(),
  netFetch: vi.fn(),
  openExternal: vi.fn(),
  ipcHandlers: new Map<string, (...args: unknown[]) => unknown>(),
  updateEvents: new Map<string, (info: { version: string }) => void>(),
  updater: { setFeedURL: vi.fn(), checkForUpdates: vi.fn(), downloadUpdate: vi.fn(), quitAndInstall: vi.fn(), on: vi.fn() }
}))
vi.mock('electron', () => ({
  app: { getAppPath: () => mocks.root, get isPackaged() { return mocks.packaged }, getVersion: () => '0.13.0', getPath: () => mocks.root, isReady: () => true },
  BrowserWindow: { getAllWindows: () => [] },
  powerMonitor: { on: vi.fn(), removeListener: vi.fn() },
  ipcMain: { handle: vi.fn((name: string, handler: (...args: unknown[]) => unknown) => mocks.ipcHandlers.set(name, handler)) },
  net: { fetch: mocks.netFetch },
  shell: { openExternal: mocks.openExternal }
}))
vi.mock('electron-updater', () => ({ default: { autoUpdater: mocks.updater } }))
vi.mock('../src/main/desktop-service', () => ({ checkDesktopUpdate: mocks.policy }))
vi.mock('../src/main/update/update-policy', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/main/update/update-policy')>()
  return {
    ...actual,
    // Exercise upstream rollback for a fixture product; Pengbao tests use the shipped policy.
    supportsAutoUpdates: (...args: Parameters<typeof actual.supportsAutoUpdates>) => mocks.useNativeFixture
      ? args[0] && (args[1] === 'darwin' || args[1] === 'win32')
      : actual.supportsAutoUpdates(...args)
  }
})
vi.mock('../src/main/update/version-catalog', async original => ({ ...await original<object>(), fetchAvailableReleases: mocks.catalog }))
let manager: typeof import('../src/main/update/update-manager') | undefined
let journalPath: string

beforeEach(async () => {
  vi.resetModules()
  vi.resetAllMocks()
  mocks.ipcHandlers.clear()
  mocks.updateEvents.clear()
  mocks.root = await mkdtemp(join(tmpdir(), 'pengbao-rollback-manager-'))
  journalPath = join(mocks.root, 'application-rollback.json')
  mocks.updater.on.mockImplementation((event: string, callback: (info: { version: string }) => void) => mocks.updateEvents.set(event, callback))
  mocks.catalog.mockResolvedValue([{ version: '0.11.2' }, { version: '0.12.1' }])
  mocks.policy.mockResolvedValue({ updateAvailable: false })
  mocks.updater.checkForUpdates.mockImplementation(async () => {
    mocks.updateEvents.get('update-available')?.({ version: '0.11.2' })
    return { updateInfo: { version: '0.11.2' } }
  })
  mocks.updater.downloadUpdate.mockImplementation(async () => {
    mocks.updateEvents.get('update-downloaded')?.({ version: '0.11.2' })
    return []
  })
})

async function loadManager(platform: NodeJS.Platform = 'darwin', options: { useNativeFixture?: boolean; packaged?: boolean } = {}) {
  mocks.packaged = options.packaged ?? true
  mocks.useNativeFixture = options.useNativeFixture ?? true
  // Set platform independently of the test host. Only the native fixture owns a feed.
  vi.stubGlobal('process', Object.create(process, {
    platform: { value: platform },
    arch: { value: 'x64' }
  }))
  await writeFile(join(mocks.root, 'package.json'), JSON.stringify(mocks.useNativeFixture ? { dshDesktopUpdates: updateConfig } : {}))
  await new ApplicationRollback(journalPath, {
    version: '0.11.2', platform, arch: 'x64', packaged: true
  }).recordUpgrade('0.13.0')
  manager = await import('../src/main/update/update-manager')
  return manager
}

afterEach(async () => {
  try {
    manager?.stopUpdateManager()
    await rm(mocks.root, { recursive: true, force: true })
  } finally {
    manager = undefined
    vi.unstubAllGlobals()
  }
})

function expectNoNativeUpdate(): void {
  expect(mocks.policy).not.toHaveBeenCalled()
  expect(mocks.catalog).not.toHaveBeenCalled()
  expect(mocks.updater.setFeedURL).not.toHaveBeenCalled()
  expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled()
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
}

it('keeps packaged Pengbao recovery unavailable and preserves the previous-version journal', async () => {
  const manager = await loadManager('win32', { useNativeFixture: false })
  const prepare = vi.fn(async () => {})
  const compatibility = vi.fn(async () => ({ compatible: true }))
  const before = await readFile(journalPath, 'utf8')
  manager.startUpdateManager({ prepareToInstall: prepare, rollbackCompatibility: compatibility })
  expect(await manager.getApplicationRollbackStatus()).toEqual({ available: false, reason: 'pengbao-update-service-unconfigured' })
  await expect(manager.rollbackApplication()).rejects.toThrow('pengbao-update-service-unconfigured')
  expect(await readFile(journalPath, 'utf8')).toBe(before)
  expect(compatibility).not.toHaveBeenCalled()
  expect(prepare).not.toHaveBeenCalled()
  expectNoNativeUpdate()
  expect(mocks.netFetch).not.toHaveBeenCalled()
})

it('allows packaged Pengbao website checks and downloads without contacting the former vendor', async () => {
  const manager = await loadManager('win32', { useNativeFixture: false })
  mocks.netFetch.mockImplementation(async () => new Response(JSON.stringify({
    version: '0.13.1', available: true, platforms: [{ id: 'windows-x64' }]
  })))
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  await manager.installSpecificVersion('0.11.2')
  await manager.checkForUpdates(false, 'startup')
  await manager.checkForUpdates(true)
  expect(mocks.netFetch.mock.calls.map(([url]) => url)).toEqual([PENGBAO_CATALOG_URL, PENGBAO_CATALOG_URL])
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'available', downloadPage: true })
  await manager.downloadAvailableUpdate()
  await manager.installDownloadedUpdate()
  expect(mocks.openExternal).toHaveBeenCalledExactlyOnceWith(PENGBAO_DOWNLOAD_URL)
  expectNoNativeUpdate()
})

it('keeps registered update IPC routes offline in unpackaged builds, including release history', async () => {
  const manager = await loadManager('win32', { useNativeFixture: false, packaged: false })
  manager.registerUpdateHandlers()
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  expect(await mocks.ipcHandlers.get('updates:list-versions')?.()).toEqual([])
  expect(await mocks.ipcHandlers.get('updates:check')?.()).toMatchObject({ phase: 'unsupported' })
  expect(await mocks.ipcHandlers.get('updates:install-version')?.({}, '0.11.2')).toMatchObject({ phase: 'unsupported' })
  await mocks.ipcHandlers.get('updates:download')?.()
  await mocks.ipcHandlers.get('updates:install')?.()
  expectNoNativeUpdate()
  expect(mocks.netFetch).not.toHaveBeenCalled()
  expect(mocks.openExternal).not.toHaveBeenCalled()
})

async function expectDesktopSessionRequest(request: unknown): Promise<void> {
  expect(request).toEqual(expect.any(Function))
  if (typeof request !== 'function') throw new Error('missing version index request')
  const signal = new AbortController().signal
  const response = { ok: true, status: 200, json: async () => ({ versions: [] }) }
  mocks.netFetch.mockResolvedValue(response)
  await expect(request('https://updates.example/desktop/versions.json', { signal })).resolves.toBe(response)
  expect(mocks.netFetch).toHaveBeenCalledWith('https://updates.example/desktop/versions.json', { signal })
}

it('keeps recovery downgrade closed without a verified data compatibility policy', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {} })
  expect(await manager.getApplicationRollbackStatus()).toMatchObject({ available: false, reason: 'data-compatibility-unverified' })
  await expect(manager.rollbackApplication()).rejects.toThrow('data-compatibility-unverified')
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled()
})
it.each(['darwin', 'win32'] as const)('downloads only the actual pre-upgrade version and invokes the existing verified installer on %s', async platform => {
  const manager = await loadManager(platform)
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  await manager.rollbackApplication()
  const requests = mocks.catalog.mock.calls.map(call => call[1])
  expect(requests.length).toBeGreaterThan(0)
  expect(new Set(requests).size).toBe(1)
  expect(mocks.catalog).toHaveBeenCalledWith('0.13.0', requests[0], updateConfig)
  await expectDesktopSessionRequest(requests[0])
  expect(mocks.updater.setFeedURL).toHaveBeenCalledWith({ provider: 'generic', url: 'https://updates.example/desktop/archive/0.11.2/' })
  expect(mocks.updater.quitAndInstall).toHaveBeenCalledWith(false, true)
  expect(await manager.getApplicationRollbackStatus()).toMatchObject({ available: false, reason: 'rollback-installing' })
})
it('keeps Linux recovery unsupported even with a compatible previous installation', async () => {
  const manager = await loadManager('linux')
  const prepare = vi.fn(async () => {})
  manager.startUpdateManager({ prepareToInstall: prepare, rollbackCompatibility: async () => ({ compatible: true }) })
  expect(manager.getUpdateStatus()).toMatchObject({ phase: 'unsupported' })
  expect(await manager.getApplicationRollbackStatus()).toEqual({ available: false, reason: 'unsupported-installation' })
  await expect(manager.rollbackApplication()).rejects.toThrow('unsupported-installation')
  expectNoNativeUpdate()
  expect(prepare).not.toHaveBeenCalled()
})

it('blocks missing exact archive rather than selecting a nearby release', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.catalog.mockResolvedValue([{ version: '0.12.1' }])
  await expect(manager.rollbackApplication()).rejects.toThrow('previous-version-archive-unavailable')
  expect(mocks.updater.checkForUpdates).not.toHaveBeenCalled()
})
it('persists failed downloads and prevents repeat installation attempts', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.updater.downloadUpdate.mockRejectedValue(new Error('checksum mismatch'))
  await expect(manager.rollbackApplication()).rejects.toThrow('checksum mismatch')
  await expect(manager.rollbackApplication()).rejects.toThrow('checksum mismatch')
  expect(mocks.updater.downloadUpdate).toHaveBeenCalledTimes(1)
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
})
it('rejects archive metadata for the wrong application before downloading', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.updater.checkForUpdates.mockImplementation(async () => ({ updateInfo: { version: '0.12.1' } }))
  await expect(manager.rollbackApplication()).rejects.toThrow('Update archive does not match')
  expect(mocks.updater.downloadUpdate).not.toHaveBeenCalled()
})

it('keeps other update handlers from replacing the payload while recovery prepares installation', async () => {
  const manager = await loadManager()
  let release: (() => void) | undefined
  let prepared: (() => void) | undefined
  const preparing = new Promise<void>(resolve => { prepared = resolve })
  const finish = new Promise<void>(resolve => { release = resolve })
  manager.startUpdateManager({ prepareToInstall: async () => { prepared?.(); await finish }, rollbackCompatibility: async () => ({ compatible: true }) })
  const rollback = manager.rollbackApplication()
  await Promise.race([preparing, rollback])
  try {
    await manager.checkForUpdates(true)
    await manager.installSpecificVersion('0.12.1')
    await manager.installDownloadedUpdate()
    manager.skipUpdate('0.11.2')
    expect(manager.getUpdateStatus()).toMatchObject({ phase: 'downloaded', availableVersion: '0.11.2' })
    expect(mocks.updater.checkForUpdates).toHaveBeenCalledTimes(1)
    expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
  } finally {
    release?.()
    await rollback
  }
  expect(mocks.updater.quitAndInstall).toHaveBeenCalledTimes(1)
})
it('does not claim installation when runtime preparation fails', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => { throw new Error('runtime-stop-failed') }, rollbackCompatibility: async () => ({ compatible: true }) })
  await expect(manager.rollbackApplication()).rejects.toThrow('runtime-stop-failed')
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
  expect(await manager.getApplicationRollbackStatus()).toMatchObject({ available: false, targetVersion: '0.11.2', reason: 'runtime-stop-failed' })
})
it('persists installer exceptions as failure without losing the previous installed version', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.updater.quitAndInstall.mockImplementationOnce(() => { throw new Error('installer-not-started') })
  await expect(manager.rollbackApplication()).rejects.toThrow('installer-not-started')
  expect(await manager.getApplicationRollbackStatus()).toMatchObject({ available: false, targetVersion: '0.11.2', reason: 'installer-not-started' })
})
it('rejects downloaded metadata for a different payload', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => {}, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.updater.downloadUpdate.mockImplementationOnce(async () => {
    mocks.updateEvents.get('update-downloaded')?.({ version: '0.12.1' })
    return []
  })
  await expect(manager.rollbackApplication()).rejects.toThrow('Update archive does not match')
  expect(mocks.updater.quitAndInstall).not.toHaveBeenCalled()
})

it('restores the recovery environment after runtime preparation has started and failed', async () => {
  const manager = await loadManager()
  const restore = vi.fn(async () => {})
  manager.startUpdateManager({ prepareToInstall: async () => { throw new Error('stop-failed') },
    installFailed: restore, rollbackCompatibility: async () => ({ compatible: true }) })
  await expect(manager.rollbackApplication()).rejects.toThrow('stop-failed')
  expect(restore).toHaveBeenCalledTimes(1)
})
it('does not stop or restore the runtime for an archive failure before installation preparation', async () => {
  const manager = await loadManager()
  const prepare = vi.fn(async () => {})
  const restore = vi.fn(async () => {})
  manager.startUpdateManager({ prepareToInstall: prepare, installFailed: restore, rollbackCompatibility: async () => ({ compatible: true }) })
  mocks.updater.downloadUpdate.mockRejectedValueOnce(new Error('invalid-checksum'))
  await expect(manager.rollbackApplication()).rejects.toThrow('invalid-checksum')
  expect(prepare).not.toHaveBeenCalled()
  expect(restore).not.toHaveBeenCalled()
})
it('retains the original install error and reports an unsuccessful runtime restoration', async () => {
  const manager = await loadManager()
  manager.startUpdateManager({ prepareToInstall: async () => { throw new Error('stop-failed') },
    installFailed: async () => { throw new Error('safe-runtime-failed') }, rollbackCompatibility: async () => ({ compatible: true }) })
  await expect(manager.rollbackApplication()).rejects.toThrow('stop-failed; installation failure recovery failed: safe-runtime-failed')
})
it('suppresses automatic update checks in recovery while preserving explicit manual checks', async () => {
  const manager = await loadManager()
  const allowed = vi.fn(() => false)
  manager.startUpdateManager({ prepareToInstall: async () => {}, canCheckAutomatically: allowed })
  await manager.checkForUpdates(false, 'startup')
  expect(manager.getUpdateStatus().phase).toBe('idle')
  expect(mocks.policy).not.toHaveBeenCalled()
  await manager.checkForUpdates(true)
  expect(manager.getUpdateStatus().phase).not.toBe('idle')
  expect(mocks.policy).toHaveBeenCalledWith(true, updateConfig)
})
