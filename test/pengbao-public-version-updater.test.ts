import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  root: '',
  adapterVersion: undefined as string | undefined,
  platform: 'darwin'
}))

vi.mock('electron-updater', () => ({
  default: {
    get autoUpdater() {
      throw new Error('default autoUpdater must not be constructed for a four-part app version')
    },
    MacUpdater: class {
      constructor(_options: unknown, adapter: { version: string }) {
        state.adapterVersion = adapter.version
      }
    }
  }
}))

vi.mock('electron', () => ({
  app: {
    isPackaged: true,
    getVersion: () => '0.16.0.13',
    getAppPath: () => state.root,
    getPath: () => state.root,
    isReady: () => true,
    whenReady: () => Promise.resolve(),
    getName: () => 'Pengbao AI'
  },
  BrowserWindow: { getAllWindows: () => [] },
  net: { fetch: vi.fn() },
  shell: { openExternal: vi.fn() },
  powerMonitor: { on: vi.fn(), removeListener: vi.fn() },
  ipcMain: { handle: vi.fn() }
}))

let manager: typeof import('../src/main/update/update-manager')

beforeEach(async () => {
  vi.resetModules()
  state.adapterVersion = undefined
  state.root = mkdtempSync(join(tmpdir(), 'pengbao-public-updater-'))
  writeFileSync(join(state.root, 'package.json'), JSON.stringify({
    version: '0.16.0.13',
    dshDesktopUpdates: {
      updatesBaseUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/',
      feedUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/',
      strategy: 'feed'
    }
  }))
  vi.stubGlobal('process', Object.create(process, {
    platform: { value: state.platform },
    arch: { value: 'arm64' }
  }))
  manager = await import('../src/main/update/update-manager')
})

afterEach(() => {
  manager?.stopUpdateManager()
  vi.unstubAllGlobals()
  rmSync(state.root, { recursive: true, force: true })
})

it('constructs the macOS updater with the encoded SemVer current version', () => {
  expect(state.adapterVersion).toBe('0.16.0-pengbao.13')
})
