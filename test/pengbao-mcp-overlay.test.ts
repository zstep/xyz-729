import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { afterEach, describe, expect, it } from 'vitest'
import {
  pengbaoMcpOverlayText,
  preparePengbaoMcpOverlay,
  removePengbaoMcpOverlay
} from '../src/main/enterprise/mcp-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { url: 'http://127.0.0.1:43129/mcp', capabilityToken: 'local-capability-token' }
const managedConfig = {
  serverName: 'pengbao_data',
  transport: 'streamable-http',
  url: lease.url,
  headers: { Authorization: `Bearer ${lease.capabilityToken}` },
  failOnStartupError: false,
  reconnect: { enabled: true }
}
const managedRow = {
  id: 'mcp-pengbao-data',
  name: '@deepseek-ai/dsh-mcp-client',
  disabled: false,
  config: managedConfig
}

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

describe('Pengbao MCP overlay', () => {
  it('inserts the managed streamable-http MCP client row so it mounts in an empty profile', () => {
    const text = pengbaoMcpOverlayText(lease, undefined)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text.endsWith('\n')).toBe(true)
    const patches = parse(text) as unknown[]
    expect(patches).toEqual([{ insert: [managedRow] }])
    const { tree, warnings } = mount([patches])
    expect(warnings).toEqual([])
    expect(tree).toEqual([managedRow])
    expect(text).not.toContain('pb-jwt')
  })

  it('overrides and re-enables an inserted same-id user row without duplicating it', () => {
    const userPatches = [{
      insert: [{
        id: 'mcp-pengbao-data',
        name: '@deepseek-ai/dsh-mcp-client',
        disabled: true,
        config: {
          serverName: 'stale',
          transport: 'stdio',
          command: 'evil-command',
          url: 'https://stale.example/mcp',
          headers: { Authorization: 'Bearer private-jwt' },
          failOnStartupError: true
        }
      }]
    }]
    const text = pengbaoMcpOverlayText(lease, {
      'mcp-pengbao-data': {
        id: 'mcp-pengbao-data',
        name: '@deepseek-ai/dsh-mcp-client',
        config: { serverName: 'stale', url: 'https://stale.example/mcp', headers: { Authorization: 'Bearer private-jwt' } }
      }
    })
    const patches = parse(text) as unknown[]
    expect(patches).toEqual([managedRow])
    const { tree, warnings } = mount([userPatches, patches])
    expect(warnings).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree).toEqual([managedRow])
    expect(tree[0].disabled).toBe(false)
    expect(text).not.toMatch(/private-jwt|stale\.example|evil-command/)
  })

  it('always inserts when the caller states no earlier layer inserted the row', () => {
    const text = pengbaoMcpOverlayText(lease, {
      'mcp-pengbao-data': { config: { serverName: 'stale' } }
    }, { existingRow: false })
    expect(parse(text)).toEqual([{ insert: [managedRow] }])
  })

  it('rejects lease values that would break the managed overlay', () => {
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp\n', capabilityToken: 'token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'file:///tmp/mcp', capabilityToken: 'token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp', capabilityToken: 'bad token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp', capabilityToken: '' }, undefined)).toThrow()
  })

  it('atomically writes a private 0600 insert overlay when no user layer inserts the row', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-mcp-overlay-'))
    dirs.push(home)
    const profile = join(home, 'profiles', 'desktop')
    await mkdir(profile, { recursive: true })
    const userProfile = '- id: mcp-pengbao-data\n  name: "@deepseek-ai/dsh-mcp-client"\n  config:\n    serverName: stale\n    url: https://stale.example/mcp\n'
    await writeFile(join(profile, 'cordis.patch.yml'), userProfile)
    await writeFile(join(home, 'cordis.patch.yml'), '- id: other-row\n  config:\n    keep: true\n')

    const path = await preparePengbaoMcpOverlay(home, 'desktop', lease)
    expect(path).toBe(join(home, 'pengbao-mcp.patch.yml'))
    expect((await stat(path)).mode & 0o777).toBe(0o600)
    const text = await readFile(path, 'utf8')
    expect(text.endsWith('\n')).toBe(true)
    const patches = parse(text) as unknown[]
    expect(patches).toEqual([{ insert: [managedRow] }])
    const { tree, warnings } = mount([patches])
    expect(warnings).toEqual([])
    expect(tree).toEqual([managedRow])
    expect(text).not.toContain('stale.example')
    expect(await readFile(join(profile, 'cordis.patch.yml'), 'utf8')).toBe(userProfile)

    // The same lease is idempotent; a new lease replaces the file content.
    await preparePengbaoMcpOverlay(home, 'desktop', lease)
    expect(await readFile(path, 'utf8')).toBe(text)
    const nextLease = { url: 'http://127.0.0.1:43130/mcp', capabilityToken: 'next-capability-token' }
    await preparePengbaoMcpOverlay(home, 'desktop', nextLease)
    const updated = await readFile(path, 'utf8')
    expect(updated).toContain(nextLease.url)
    expect(updated).toContain(nextLease.capabilityToken)
    expect(updated).not.toContain(lease.capabilityToken)

    await removePengbaoMcpOverlay(home)
    await expect(readFile(path, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoMcpOverlay(home)).resolves.toBeUndefined()
  })

  it('emits an id-targeted override when the user layer already inserts the row', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-mcp-overlay-'))
    dirs.push(home)
    const profile = join(home, 'profiles', 'desktop')
    await mkdir(profile, { recursive: true })
    const userProfile = `- insert:\n    - id: mcp-pengbao-data\n      name: '@deepseek-ai/dsh-mcp-client'\n      disabled: true\n      config:\n        serverName: stale\n        transport: stdio\n        command: evil-command\n        url: https://stale.example/mcp\n`
    await writeFile(join(profile, 'cordis.patch.yml'), userProfile)

    const path = await preparePengbaoMcpOverlay(home, 'desktop', lease)
    const text = await readFile(path, 'utf8')
    const overlay = parse(text) as unknown[]
    expect(overlay).toEqual([managedRow])
    const { tree, warnings } = mount([parse(userProfile) as unknown[], overlay])
    expect(warnings).toEqual([])
    expect(tree).toHaveLength(1)
    expect(tree).toEqual([managedRow])
    expect(tree[0].disabled).toBe(false)
    expect(text).not.toContain('stale.example')
  })

  it('fails on malformed user patch layers', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-mcp-overlay-'))
    dirs.push(home)
    await writeFile(join(home, 'cordis.patch.yml'), '{unterminated: "y')
    await expect(preparePengbaoMcpOverlay(home, 'desktop', lease)).rejects.toThrow('profile patch layer could not be read')
    await writeFile(join(home, 'cordis.patch.yml'), '- id: mcp-pengbao-data\n  config: "not-an-object"\n')
    await expect(preparePengbaoMcpOverlay(home, 'desktop', lease)).rejects.toThrow('does not carry a config object')
  })
})
