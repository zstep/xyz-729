import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { afterEach, describe, expect, it } from 'vitest'
import {
  pengbaoWorkbenchMarketOverlayText,
  preparePengbaoWorkbenchMarketOverlay,
  removePengbaoWorkbenchMarketOverlay
} from '../src/main/enterprise/workbench-market-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { baseUrl: 'http://127.0.0.1:43129/desktop-workbenches', capabilityToken: 'local-capability-token-1234567890' }

function mount(layers: unknown[][]): { tree: any[]; warnings: string[] } {
  const warnings: string[] = []
  let tree: any[] = []
  for (const patches of layers) {
    tree = applyEntryPatches(tree, patches as any, (format, ...args) => {
      let index = 0
      warnings.push(format.replace(/%C/g, () => JSON.stringify(args[index++])))
    }).data
  }
  return { tree, warnings }
}

describe('Pengbao workbench market overlay', () => {
  it('targets the workbench row with the loopback catalog, base URL and capability token', () => {
    const text = pengbaoWorkbenchMarketOverlayText(lease)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text.endsWith('\n')).toBe(true)
    expect(text).not.toContain('private-jwt')
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches).toHaveLength(1)
    expect(patches[0]).toMatchObject({
      id: 'pengbao-desktop-workbenches',
      config: {
        catalogUrl: 'http://127.0.0.1:43129/desktop-workbenches/catalog',
        marketBaseUrl: 'http://127.0.0.1:43129/desktop-workbenches/',
        marketToken: lease.capabilityToken
      }
    })
    expect(patches[0].config.root).toBeDefined()

    const base = [{ id: 'pengbao-desktop-workbenches', name: 'pengbao-desktop-workbenches', config: { root: { __jsExpr: "dshHomePath('desktop-workbenches')" } } }]
    const { tree, warnings } = mount([[{ insert: base }], patches])
    expect(warnings).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree[0].config).toMatchObject(patches[0].config)
    expect('name' in patches[0]).toBe(false)
  })

  it('applies when the packaged host patch rewrites the row name to a file URL', () => {
    const patches = parse(pengbaoWorkbenchMarketOverlayText(lease), { logLevel: 'silent' }) as any[]
    const packaged = { id: 'pengbao-desktop-workbenches', name: 'file:///Applications/Pengbao%20AI.app/Contents/Resources/app.asar/node_modules/pengbao-desktop-workbenches/index.js', config: { root: { __jsExpr: "dshHomePath('desktop-workbenches')" } } }
    const { tree, warnings } = mount([[{ insert: [packaged] }], patches])
    expect(warnings).toEqual([])
    expect(tree[0].name).toBe(packaged.name)
    expect(tree[0].config).toMatchObject(patches[0].config)
  })

  it('parses as a Harness overlay with the expected !!js root expression', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-workbench-market-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoWorkbenchMarketOverlay(home, lease)
    const entries = loadOverlayPatches('test', path) as any[]
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({
      id: 'pengbao-desktop-workbenches',
      config: {
        root: { __jsExpr: "dshHomePath('desktop-workbenches')" },
        catalogUrl: 'http://127.0.0.1:43129/desktop-workbenches/catalog',
        marketBaseUrl: 'http://127.0.0.1:43129/desktop-workbenches/',
        marketToken: lease.capabilityToken
      }
    })
  })

  it('applies after the desktop product patch and preserves the workbench root', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-workbench-market-overlay-'))
    dirs.push(home)
    const product = await writeDesktopProductPatch(home, 'desktop')
    const overlay = await preparePengbaoWorkbenchMarketOverlay(home, lease)
    const { tree, warnings } = mount([loadOverlayPatches('product', product) as unknown[][], loadOverlayPatches('overlay', overlay) as unknown[][]])
    expect(warnings.filter(warning => warning.includes('pengbao-desktop-workbenches'))).toEqual([])
    const row = tree.find(entry => entry.id === 'pengbao-desktop-workbenches')
    expect(row?.config).toMatchObject({
      root: { __jsExpr: "dshHomePath('desktop-workbenches')" },
      catalogUrl: 'http://127.0.0.1:43129/desktop-workbenches/catalog',
      marketBaseUrl: 'http://127.0.0.1:43129/desktop-workbenches/',
      marketToken: lease.capabilityToken
    })
  })

  it('rejects lease values that would break the managed overlay', () => {
    for (const bad of [
      { baseUrl: 'https://127.0.0.1:43129/desktop-workbenches', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://evil.example:43129/desktop-workbenches', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:0/desktop-workbenches', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:70000/desktop-workbenches', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:43129/desktop-workbenches\n', capabilityToken: lease.capabilityToken },
      { baseUrl: lease.baseUrl, capabilityToken: 'short' },
      { baseUrl: lease.baseUrl, capabilityToken: `${lease.capabilityToken} bad` }
    ]) {
      expect(() => pengbaoWorkbenchMarketOverlayText(bad)).toThrow(/Invalid Pengbao workbench market lease/)
    }
  })

  it('atomically writes a private 0600 overlay and removes it on teardown', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-workbench-market-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoWorkbenchMarketOverlay(home, lease)
    expect(path).toBe(join(home, 'pengbao-workbench-market.patch.yml'))
    if (process.platform !== 'win32') expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await readFile(path, 'utf8')).toBe(pengbaoWorkbenchMarketOverlayText(lease))
    await removePengbaoWorkbenchMarketOverlay(home)
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
