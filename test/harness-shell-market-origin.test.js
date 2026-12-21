import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply } from '../packages/pengbao-desktop-market-installer/index.js'

// The recommendation uses the authenticated Plugin Manager transport. There
// must be no parallel HTTP mutation route with its own Origin/auth policy.
describe('recommended market host integration', () => {
  let home
  const disposers = []
  afterEach(async () => {
    for (const dispose of disposers.splice(0).reverse()) await dispose()
    vi.unstubAllEnvs()
    if (home) await rm(home, { recursive: true, force: true })
  })

  it('provides plugin services and uses only the authenticated Plugin Manager transport', async () => {
    home = await mkdtemp(join(tmpdir(), 'recommended-market-'))
    vi.stubEnv('DSH_HOME', home)
    vi.stubEnv('DSH_DESKTOP_PROFILE', 'desktop')
    const services = new Map()
    const register = vi.fn()
    const inject = vi.fn()
    await apply({
      provide(name, service) { services.set(name, service) },
      effect(callback) { disposers.push(callback()) },
      inject,
      webServer: { register }
    })
    expect([...services.keys()].sort()).toEqual(['desktopPnpm', 'desktopProfiles', 'profileBundlePackageBackend'])
    expect(services.get('desktopProfiles').current.name).toBe('desktop')
    expect(services.get('profileBundlePackageBackend').install).toBeTypeOf('function')
    expect(services.get('profileBundlePackageBackend').remove).toBeTypeOf('function')
    // Default market provisioning depends only on the ordinary Plugin Manager
    // Remote contract and never awaits the optional experimental pluginMarket.
    expect(inject.mock.calls.map(([deps]) => deps)).toEqual([['pluginManager']])
    expect(register).not.toHaveBeenCalled()
  })

  it('provisions a pending default market through Plugin Manager without waiting for pluginMarket', async () => {
    home = await mkdtemp(join(tmpdir(), 'recommended-market-'))
    vi.stubEnv('DSH_HOME', home)
    vi.stubEnv('DSH_DESKTOP_PROFILE', 'desktop')
    const profile = join(home, 'profiles', 'desktop')
    await mkdir(profile, { recursive: true })
    await writeFile(join(profile, 'package.json'), JSON.stringify({
      name: 'dsh-profile-desktop', private: true, dependencies: {},
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } }
    }))
    await writeFile(join(profile, 'cordis.patch.yml'), '[]\n')
    await writeFile(join(profile, 'desktop-default-market.json'), JSON.stringify({
      version: 1, status: 'pending', versionSpec: '1.66.47', reason: 'fresh-profile'
    }))
    let pluginInject
    await apply({
      provide() {},
      get() { return undefined },
      effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose) },
      inject(deps, callback) {
        if (deps.length === 1 && deps[0] === 'pluginManager') pluginInject = callback
      }
    })
    expect(pluginInject).toBeTypeOf('function')
    const installBundle = vi.fn(async () => ({
      application: 'restart-required', bundle: 'dshmarket', version: '1.66.47'
    }))
    pluginInject({
      pluginManager: {
        profile: { dir: profile },
        listBundles: vi.fn(async () => []),
        installBundle
      },
      get() { return undefined },
      effect(callback) { const dispose = callback(); if (typeof dispose === 'function') disposers.push(dispose) }
    })
    await vi.waitFor(() => {
      expect(installBundle).toHaveBeenCalledExactlyOnceWith('dshmarket@1.66.47', {
        expectedName: 'dshmarket',
        expectedVersion: '1.66.47',
        enabled: true
      })
    })
    await vi.waitFor(async () => {
      expect(JSON.parse(await readFile(join(profile, 'desktop-default-market.json'), 'utf8')))
        .toMatchObject({ status: 'completed', application: 'restart-required' })
    })
  })

  it('does not register duplicate package services when the always-mounted provider already owns them', async () => {
    home = await mkdtemp(join(tmpdir(), 'recommended-market-'))
    vi.stubEnv('DSH_HOME', home)
    vi.stubEnv('DSH_DESKTOP_PROFILE', 'desktop')
    const existing = new Map([
      ['desktopProfiles', { current: { name: 'desktop' } }],
      ['desktopPnpm', {}],
      ['profileBundlePackageBackend', {}]
    ])
    const provided = new Map()
    await apply({
      get(name) { return existing.get(name) },
      provide(name, service) { provided.set(name, service) },
      effect(callback) { disposers.push(callback()) },
      inject: vi.fn(),
      webServer: { register: vi.fn() }
    })
    expect([...provided.keys()]).toEqual([])
    expect([...existing.keys()].sort()).toEqual(['desktopPnpm', 'desktopProfiles', 'profileBundlePackageBackend'])
  })
})
