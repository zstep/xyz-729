import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, parseDocument } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { afterEach, describe, expect, it } from 'vitest'
import {
  BOT_MARKET_OVERLAY_NAME,
  pengbaoBotMarketOverlayText,
  preparePengbaoBotMarketOverlay,
  removePengbaoBotMarketOverlay
} from '../src/main/enterprise/bot-market-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { baseUrl: 'http://127.0.0.1:43129/desktop-bots', capabilityToken: 'local-capability-token-1234567890' }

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

describe('Pengbao bot market overlay', () => {
  it('targets the desktop bots row with loopback config only', () => {
    const text = pengbaoBotMarketOverlayText(lease)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text).not.toContain('jwt')
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches).toHaveLength(1)
    expect(patches[0]).toMatchObject({
      id: 'pengbao-desktop-bots',
      config: {
        catalogUrl: 'http://127.0.0.1:43129/desktop-bots',
        marketBaseUrl: 'http://127.0.0.1:43129/desktop-bots/',
        marketToken: lease.capabilityToken
      }
    })
    expect(patches[0].config.root).toBe("dshHomePath('desktop-bots')")
    expect(patches[0].config.botRoot).toBe("dshHomePath('bot')")
    const document = parseDocument(text, { logLevel: 'silent' })
    const config = (document.contents as any).items[0].get('config', true) as any
    expect(config.get('root', true).tag).toBe('tag:yaml.org,2002:js')
    expect(config.get('botRoot', true).tag).toBe('tag:yaml.org,2002:js')
    expect('name' in patches[0]).toBe(false)

    const packaged = { id: 'pengbao-desktop-bots', name: 'file:///Applications/Pengbao%20AI.app/Contents/Resources/app.asar/node_modules/pengbao-desktop-bots/index.js', config: { root: { __jsExpr: "dshHomePath('desktop-bots')" }, botRoot: { __jsExpr: "dshHomePath('bot')" } } }
    const { tree, warnings } = mount([[{ insert: [packaged] }], patches])
    expect(warnings).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree[0].name).toBe(packaged.name)
    expect(tree[0].config).toMatchObject({
      root: "dshHomePath('desktop-bots')",
      botRoot: "dshHomePath('bot')",
      catalogUrl: 'http://127.0.0.1:43129/desktop-bots',
      marketBaseUrl: 'http://127.0.0.1:43129/desktop-bots/',
      marketToken: lease.capabilityToken
    })
  })

  it('carries the loopback cloud workspace lease alongside the bot market lease', () => {
    const workspace = { baseUrl: 'http://127.0.0.1:43129/bot-workspace', capabilityToken: 'w'.repeat(43) }
    const text = pengbaoBotMarketOverlayText(lease, workspace)
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches[0].config).toMatchObject({
      catalogUrl: lease.baseUrl,
      marketBaseUrl: `${lease.baseUrl}/`,
      marketToken: lease.capabilityToken,
      workspaceBaseUrl: workspace.baseUrl,
      workspaceToken: workspace.capabilityToken
    })
    expect(text).not.toContain('jwt')
    expect(() => pengbaoBotMarketOverlayText(lease, { baseUrl: 'https://evil.example/bot-workspace', capabilityToken: workspace.capabilityToken })).toThrow()
    expect(() => pengbaoBotMarketOverlayText(lease, { baseUrl: 'http://127.0.0.1:43129/desktop-bots', capabilityToken: workspace.capabilityToken })).toThrow()
    expect(() => pengbaoBotMarketOverlayText(lease, { baseUrl: workspace.baseUrl, capabilityToken: 'short' })).toThrow()
  })

  it('writes a mode 0600 overlay and is idempotent', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-bot-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoBotMarketOverlay(home, lease)
    expect(path).toBe(join(home, BOT_MARKET_OVERLAY_NAME))
    expect(await readFile(path, 'utf8')).toBe(pengbaoBotMarketOverlayText(lease))
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    expect(await preparePengbaoBotMarketOverlay(home, lease)).toBe(path)
  })

  it('rejects invalid leases and removes the overlay', async () => {
    expect(() => pengbaoBotMarketOverlayText({ baseUrl: 'https://evil.example/desktop-bots', capabilityToken: lease.capabilityToken })).toThrow()
    expect(() => pengbaoBotMarketOverlayText({ baseUrl: 'http://127.0.0.1:4000/desktop-workbenches', capabilityToken: lease.capabilityToken })).toThrow()
    expect(() => pengbaoBotMarketOverlayText({ baseUrl: lease.baseUrl, capabilityToken: 'short' })).toThrow()
    const home = await mkdtemp(join(tmpdir(), 'pengbao-bot-overlay-'))
    dirs.push(home)
    const path = await preparePengbaoBotMarketOverlay(home, lease)
    await removePengbaoBotMarketOverlay(home)
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoBotMarketOverlay(home)).resolves.toBeUndefined()
  })
})
