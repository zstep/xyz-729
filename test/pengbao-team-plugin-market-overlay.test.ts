import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, describe, expect, it } from 'vitest'
import {
  pengbaoTeamPluginMarketOverlayText,
  preparePengbaoTeamPluginMarketOverlay,
  removePengbaoTeamPluginMarketOverlay
} from '../src/main/enterprise/team-plugin-market-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { baseUrl: 'http://127.0.0.1:43129/desktop-plugins', capabilityToken: 'local-capability-token-1234567890' }

describe('Pengbao team plugin market overlay', () => {
  it('targets the plugin market row with loopback config only', () => {
    const text = pengbaoTeamPluginMarketOverlayText(lease)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text).not.toContain('private-jwt')
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches).toHaveLength(1)
    expect(patches[0]).toMatchObject({
      id: 'dsh-desktop-team-plugins',
      name: 'dsh-desktop-team-plugins',
      config: {
        catalogUrl: 'http://127.0.0.1:43129/desktop-plugins/catalog',
        marketBaseUrl: 'http://127.0.0.1:43129/desktop-plugins/',
        marketToken: lease.capabilityToken
      }
    })
    expect(patches[0].config.root).toBeDefined()
  })

  it('writes a mode 0600 overlay and is idempotent', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-team-plugin-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoTeamPluginMarketOverlay(home, lease)
    expect(await readFile(path, 'utf8')).toBe(pengbaoTeamPluginMarketOverlayText(lease))
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await preparePengbaoTeamPluginMarketOverlay(home, lease)).toBe(path)
  })

  it('rejects invalid leases and removes the overlay', async () => {
    expect(() => pengbaoTeamPluginMarketOverlayText({ baseUrl: 'https://evil.example/desktop-plugins', capabilityToken: lease.capabilityToken })).toThrow()
    expect(() => pengbaoTeamPluginMarketOverlayText({ baseUrl: 'http://127.0.0.1:4000/desktop-workbenches', capabilityToken: lease.capabilityToken })).toThrow()
    expect(() => pengbaoTeamPluginMarketOverlayText({ baseUrl: lease.baseUrl, capabilityToken: 'short' })).toThrow()
    const home = await mkdtemp(join(tmpdir(), 'pengbao-team-plugin-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoTeamPluginMarketOverlay(home, lease)
    await removePengbaoTeamPluginMarketOverlay(home)
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoTeamPluginMarketOverlay(home)).resolves.toBeUndefined()
  })
})
