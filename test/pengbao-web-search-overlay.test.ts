import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { afterEach, describe, expect, it } from 'vitest'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import {
  pengbaoWebSearchOverlayText,
  preparePengbaoWebSearchOverlay,
  removePengbaoWebSearchOverlay,
  WEB_SEARCH_FETCH_PROVIDER_ID,
  WEB_SEARCH_OVERLAY_NAME,
  WEB_SEARCH_PROVIDER_ID,
  WEB_SEARCH_PROVIDER_ROW_ID
} from '../src/main/enterprise/web-search-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { baseUrl: 'http://127.0.0.1:43129/desktop-web-search', capabilityToken: 'local-capability-token-1234567890' }
const root = process.cwd()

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

describe('Pengbao web search overlay', () => {
  it('pins the web service providers and gives the plugin only the loopback URL and capability token', () => {
    const text = pengbaoWebSearchOverlayText(lease)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text.endsWith('\n')).toBe(true)
    expect(text).not.toContain('private-jwt')
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches).toEqual([
      { id: 'web', config: { searchProvider: WEB_SEARCH_PROVIDER_ID, fetchProvider: WEB_SEARCH_FETCH_PROVIDER_ID } },
      { id: WEB_SEARCH_PROVIDER_ROW_ID, config: { baseUrl: lease.baseUrl, capabilityToken: lease.capabilityToken } }
    ])
  })

  it('applies after the base web composition and desktop product patch without warnings', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-web-search-overlay-'))
    dirs.push(home)
    const product = await writeDesktopProductPatch(home, 'desktop')
    const overlay = await preparePengbaoWebSearchOverlay(home, lease)
    const base = loadOverlayPatches('base', join(root, 'node_modules/@deepseek-ai/dsh-base/cordis.patch.yml'))
    const webApp = loadOverlayPatches('web', join(root, 'node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml'))
    const { tree, warnings } = mount([
      base as unknown[][], webApp as unknown[][], loadOverlayPatches('product', product) as unknown[][],
      loadOverlayPatches('overlay', overlay) as unknown[][]
    ])
    expect(warnings.filter(warning => warning.includes('"web"') || warning.includes(WEB_SEARCH_PROVIDER_ROW_ID))).toEqual([])
    expect(tree.find(entry => entry.id === 'web')?.config).toEqual({
      searchProvider: WEB_SEARCH_PROVIDER_ID,
      fetchProvider: WEB_SEARCH_FETCH_PROVIDER_ID
    })
    expect(tree.find(entry => entry.id === WEB_SEARCH_PROVIDER_ROW_ID)).toMatchObject({
      name: 'pengbao-desktop-web-search',
      config: { baseUrl: lease.baseUrl, capabilityToken: lease.capabilityToken }
    })
    // The built-in providers stay mounted as a manual fallback.
    expect(tree.find(entry => entry.id === 'web-deepseek-api')).toBeDefined()
    expect(tree.find(entry => entry.id === 'web-search-deepseek')).toBeDefined()
    expect(tree.find(entry => entry.id === 'web-fetch-http')).toBeDefined()
    expect(tree.find(entry => entry.id === 'web-fetch-http')?.disabled).not.toBe(true)
  })

  it('atomically writes a private 0600 overlay, is idempotent, and removes it on teardown', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-web-search-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoWebSearchOverlay(home, lease)
    expect(path).toBe(join(home, WEB_SEARCH_OVERLAY_NAME))
    if (process.platform !== 'win32') expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await readFile(path, 'utf8')).toBe(pengbaoWebSearchOverlayText(lease))
    expect(await preparePengbaoWebSearchOverlay(home, lease)).toBe(path)
    const nextLease = { baseUrl: 'http://127.0.0.1:43130/desktop-web-search', capabilityToken: 'next-capability-token-1234567890' }
    await preparePengbaoWebSearchOverlay(home, nextLease)
    const updated = await readFile(path, 'utf8')
    expect(updated).toContain(nextLease.baseUrl)
    expect(updated).toContain(nextLease.capabilityToken)
    expect(updated).not.toContain(lease.capabilityToken)
    await removePengbaoWebSearchOverlay(home)
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoWebSearchOverlay(home)).resolves.toBeUndefined()
  })

  it('rejects lease values that would break the managed overlay', () => {
    for (const bad of [
      { baseUrl: 'https://127.0.0.1:43129/desktop-web-search', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://evil.example:43129/desktop-web-search', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:0/desktop-web-search', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:70000/desktop-web-search', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:43129/desktop-web-search\n', capabilityToken: lease.capabilityToken },
      { baseUrl: 'http://127.0.0.1:43129/desktop-workbenches', capabilityToken: lease.capabilityToken },
      { baseUrl: lease.baseUrl, capabilityToken: 'short' },
      { baseUrl: lease.baseUrl, capabilityToken: `${lease.capabilityToken} bad` }
    ]) {
      expect(() => pengbaoWebSearchOverlayText(bad)).toThrow(/Invalid Pengbao web search lease/)
    }
  })
})