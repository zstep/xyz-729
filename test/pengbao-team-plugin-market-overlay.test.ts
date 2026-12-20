import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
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
      id: 'pengbao-desktop-team-plugins',
      config: {
        catalogUrl: 'http://127.0.0.1:43129/desktop-plugins/catalog',
        marketBaseUrl: 'http://127.0.0.1:43129/desktop-plugins/',
        marketToken: lease.capabilityToken
      }
    })
    expect(patches[0].config.root).toBeDefined()
    expect('name' in patches[0]).toBe(false)
  })

  it('applies when the packaged host patch rewrites the row name to a file URL', () => {
    const patches = parse(pengbaoTeamPluginMarketOverlayText(lease), { logLevel: 'silent' }) as any[]
    const packaged = { id: 'pengbao-desktop-team-plugins', name: 'file:///Applications/Pengbao%20AI.app/Contents/Resources/app.asar/node_modules/pengbao-desktop-team-plugins/index.js', config: { root: { __jsExpr: "dshHomePath('desktop-team-plugins')" } } }
    const warnings: string[] = []
    let tree: any[] = []
    for (const layer of [[{ insert: [packaged] }], patches]) {
      tree = applyEntryPatches(tree, layer as any, (format, ...args) => {
        let index = 0
        warnings.push(format.replace(/%C/g, () => JSON.stringify(args[index++])))
      }).data
    }
    expect(warnings).toEqual([])
    expect(tree[0].name).toBe(packaged.name)
    expect(tree[0].config).toMatchObject(patches[0].config)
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
