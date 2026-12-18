import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply } from 'dsh-desktop-package-services'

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
})