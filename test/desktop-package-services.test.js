import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply } from '../packages/pengbao-desktop-package-services/index.js'

const homes = []
const disposers = []

afterEach(async () => {
  for (const dispose of disposers.splice(0).reverse()) await dispose()
  vi.unstubAllEnvs()
  await Promise.all(homes.splice(0).map(home => rm(home, { recursive: true, force: true })))
})

describe('desktop package services', () => {
  it('always provides the verified package backend and market services without a web UI', async () => {
    const home = await mkdtemp(join(tmpdir(), 'dsh-package-services-'))
    homes.push(home)
    vi.stubEnv('DSH_HOME', home)
    vi.stubEnv('DSH_DESKTOP_PROFILE', 'desktop')
    const services = new Map()
    const inject = vi.fn()
    await apply({
      provide(name, service) { services.set(name, service) },
      effect(callback) { disposers.push(callback()) },
      inject
    })
    expect([...services.keys()].sort()).toEqual(['desktopPnpm', 'desktopProfiles', 'profileBundlePackageBackend'])
    expect(services.get('desktopProfiles')).toMatchObject({ current: { name: 'desktop' } })
    expect(services.get('profileBundlePackageBackend').supportsVerifiedInstall).toBe(true)
    expect(services.get('profileBundlePackageBackend').install).toBeTypeOf('function')
    expect(services.get('profileBundlePackageBackend').remove).toBeTypeOf('function')
    expect(inject).not.toHaveBeenCalled()
  })

  it('does not register a second provider when the optional market installer already owns the services', async () => {
    const services = new Map([['desktopProfiles', { current: { name: 'desktop' } }]])
    const provided = new Map()
    const set = vi.fn()
    await apply({
      get(name) { return services.get(name) },
      provide(name, service) { provided.set(name, service) },
      effect: set,
      inject: vi.fn()
    })
    expect([...provided.keys()]).toEqual([])
    expect(set).not.toHaveBeenCalled()
  })

  it('defers to services provided by a sibling plugin that is still applying', async () => {
    const services = new Map([['desktopProfiles', { current: { name: 'desktop' } }]])
    const provided = new Map()
    const set = vi.fn()
    await apply({
      // Cordis strict get hides implementations until the providing fiber is active.
      get(name, strict) { return strict === false ? services.get(name) : undefined },
      provide(name, service) { provided.set(name, service) },
      effect: set,
      inject: vi.fn()
    })
    expect([...provided.keys()]).toEqual([])
    expect(set).not.toHaveBeenCalled()
  })
})