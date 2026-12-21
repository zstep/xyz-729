import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_MARKET_VERSION,
  LEGACY_MARKET_VERSION,
  MARKET_PACKAGE,
  MARKET_SPEC,
  prepareDefaultMarketIntent,
  provisionDefaultMarket,
  readDefaultMarketIntent,
} from '../packages/pengbao-desktop-market-installer/default-market.mjs'

const homes = []
afterEach(async () => { await Promise.all(homes.splice(0).map(home => rm(home, { recursive: true, force: true }))) })

async function fixture(intent = true) {
  const home = await mkdtemp(join(tmpdir(), 'desktop-default-market-provision-'))
  homes.push(home)
  const directory = join(home, 'profiles', 'desktop')
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, 'package.json'), JSON.stringify({
    name: 'dsh-profile-desktop', private: true, dependencies: {},
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } }
  }))
  await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
  if (intent) await prepareDefaultMarketIntent(home, { fresh: true })
  const pluginManager = {
    listBundles: vi.fn(async () => []),
    installBundle: vi.fn(async () => ({ application: 'restart-required', bundle: MARKET_PACKAGE, version: '1.88.8' }))
  }
  return { home, directory, pluginManager }
}

describe('default dsh-market provisioning', () => {
  it('installs the latest market through Plugin Manager and completes the intent', async () => {
    const f = await fixture()
    const state = await provisionDefaultMarket(f)
    expect(MARKET_SPEC).toBe('dshmarket@latest')
    expect(f.pluginManager.installBundle).toHaveBeenCalledExactlyOnceWith('dshmarket@latest', {
      expectedName: MARKET_PACKAGE,
      enabled: true
    })
    expect(state).toEqual({
      version: 1,
      status: 'completed',
      versionSpec: DEFAULT_MARKET_VERSION,
      application: 'restart-required',
      reason: 'fresh-profile'
    })
    expect(await readDefaultMarketIntent(f.directory)).toEqual(state)
    await provisionDefaultMarket(f)
    expect(f.pluginManager.installBundle).toHaveBeenCalledOnce()
  })

  it('adopts an installed market without reinstalling even when its version differs', async () => {
    const f = await fixture()
    f.pluginManager.listBundles.mockResolvedValue([{ name: MARKET_PACKAGE, installed: true, version: '1.88.8' }])
    const state = await provisionDefaultMarket(f)
    expect(state).toMatchObject({ status: 'adopted', reason: 'fresh-profile' })
    expect(f.pluginManager.installBundle).not.toHaveBeenCalled()
  })

  it('keeps failures pending with retryable diagnostics and succeeds on a later attempt', async () => {
    const f = await fixture()
    f.pluginManager.installBundle.mockResolvedValueOnce({
      application: 'failed',
      error: { code: 'network', message: 'offline' }
    })
    const reported = []
    const failed = await provisionDefaultMarket({ ...f, report: error => reported.push(error) })
    expect(failed).toMatchObject({
      status: 'pending',
      versionSpec: DEFAULT_MARKET_VERSION,
      reason: 'fresh-profile',
      lastFailure: { application: 'failed', code: 'network', message: 'offline' }
    })
    expect(reported).toHaveLength(1)
    expect(await readDefaultMarketIntent(f.directory)).toEqual(failed)
    const retried = await provisionDefaultMarket(f)
    expect(retried).toMatchObject({ status: 'completed', application: 'restart-required' })
    expect(retried.lastFailure).toBeUndefined()
    expect(f.pluginManager.installBundle).toHaveBeenCalledTimes(2)
  })

  it('turns a thrown transport error into a retryable pending state', async () => {
    const f = await fixture()
    f.pluginManager.installBundle.mockRejectedValueOnce(new Error('connection lost'))
    const reported = []
    const failed = await provisionDefaultMarket({ ...f, report: error => reported.push(error) })
    expect(failed).toMatchObject({ status: 'pending', lastFailure: { message: 'connection lost' } })
    expect(reported).toHaveLength(1)
    expect((await provisionDefaultMarket(f)).status).toBe('completed')
  })

  it('respects a disabled decision made after the intent was seeded', async () => {
    const f = await fixture()
    await mkdir(join(f.directory, '.dsh-market'), { recursive: true })
    await writeFile(join(f.directory, '.dsh-market', 'state.json'), JSON.stringify({ disabled: [MARKET_PACKAGE] }))
    const state = await provisionDefaultMarket(f)
    expect(state).toMatchObject({ status: 'skipped', reason: 'disabled' })
    expect(f.pluginManager.installBundle).not.toHaveBeenCalled()
  })

  it('migrates a legacy pending intent before provisioning the desktop profile', async () => {
    const f = await fixture(false)
    const legacy = join(f.home, 'profiles', 'web')
    await mkdir(legacy, { recursive: true })
    const pending = { version: 1, status: 'pending', versionSpec: LEGACY_MARKET_VERSION, reason: 'fresh-profile' }
    await writeFile(join(legacy, 'desktop-default-market.json'), JSON.stringify(pending))
    const state = await provisionDefaultMarket(f)
    expect(state).toMatchObject({ status: 'completed', versionSpec: DEFAULT_MARKET_VERSION })
    expect(f.pluginManager.installBundle).toHaveBeenCalledOnce()
  })

  it('does nothing without an intent (including Safe Mode)', async () => {
    const f = await fixture(false)
    expect(await provisionDefaultMarket(f)).toBeUndefined()
    expect(f.pluginManager.listBundles).not.toHaveBeenCalled()
    expect(f.pluginManager.installBundle).not.toHaveBeenCalled()
  })

  it('preserves refusal outcomes such as cancelled or overridden as retryable failures', async () => {
    const f = await fixture()
    for (const application of ['cancelled', 'overridden']) {
      f.pluginManager.installBundle.mockResolvedValueOnce({ application, error: { code: 'cancelled' } })
      const state = await provisionDefaultMarket(f)
      expect(state).toMatchObject({ status: 'pending', lastFailure: { application } })
    }
  })
})
