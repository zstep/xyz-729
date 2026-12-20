import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packPluginDirectory, resolveInstalledPluginPackage } from '../packages/pengbao-desktop-team-plugins/pack.mjs'
import { createTeamPluginMarket } from '../packages/pengbao-desktop-team-plugins/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const manifest = {
  name: '@team/helper',
  version: '1.2.3',
  description: 'Team helper',
  license: 'MIT',
  dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web' } },
  exports: { './client': './client.js' }
}

async function pluginDir(name = manifest.name, overrides = {}) {
  const home = await mkdtemp(join(tmpdir(), 'team-plugins-home-'))
  roots.push(home)
  const directory = join(home, 'profiles', 'web', 'node_modules', name)
  await mkdir(join(directory, 'nested'), { recursive: true })
  await mkdir(join(directory, 'node_modules', 'ignored'), { recursive: true })
  const value = { ...manifest, ...overrides, name }
  await writeFile(join(directory, 'package.json'), JSON.stringify(value))
  await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
  await writeFile(join(directory, 'client.js'), 'export const plugin = true\n')
  await writeFile(join(directory, 'nested', 'readme.txt'), 'nested')
  await writeFile(join(directory, 'node_modules', 'ignored', 'index.js'), 'ignored')
  return { home, directory }
}

describe('team plugin packing', () => {
  it('packs plugin directories deterministically without node_modules', async () => {
    const { directory } = await pluginDir()
    const first = await packPluginDirectory(directory)
    const second = await packPluginDirectory(directory)
    expect(first.sha256).toBe(second.sha256)
    const tar = gunzipSync(first.bytes).toString('utf8')
    expect(tar).toContain('package/package.json')
    expect(tar).toContain('package/client.js')
    expect(tar).toContain('package/nested/readme.txt')
    expect(tar).not.toContain('package/node_modules')
  })

  it('rejects symlinks and oversized packages', async () => {
    const { directory } = await pluginDir()
    const { symlink } = await import('node:fs/promises')
    await symlink('/etc/passwd', join(directory, 'link'))
    await expect(packPluginDirectory(directory)).rejects.toThrow()
    const huge = await pluginDir()
    const { randomBytes } = await import('node:crypto')
    await writeFile(join(huge.directory, 'big.bin'), randomBytes(9 * 1024 * 1024))
    await expect(packPluginDirectory(huge.directory)).rejects.toThrow()
  })

  it('resolves host-only plugins and rejects missing declared entries', async () => {
    const hostOnly = await pluginDir('@team/host', { dsh: { bundle: { patch: './cordis.patch.yml' } }, exports: undefined })
    expect((await resolveInstalledPluginPackage('@team/host', hostOnly.home)).manifest.name).toBe('@team/host')
    const missing = await pluginDir('@team/missing')
    await rm(join(missing.directory, 'cordis.patch.yml'))
    await expect(resolveInstalledPluginPackage('@team/missing', missing.home)).rejects.toThrow()
  })
})

describe('team plugin installed and upload routes', () => {
  it('lists only third-party installed profile bundles', async () => {
    const { home } = await pluginDir()
    await pluginDir('dshmarket')
    const pluginManager = {
      listBundles: async () => [
        { name: '@deepseek-ai/dsh-base', installed: true },
        { name: 'dshmarket', installed: true },
        { name: '@team/helper', installed: true },
        { name: 'pengbao-desktop-workbenches', installed: true },
        { name: '@team/not-installed', installed: false }
      ]
    }
    const market = createTeamPluginMarket({
      root: home,
      catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
      marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
      marketToken: 'capability-token-1234567890abcdef1234567890'
    }, { home, pluginManager, fetch: vi.fn() })
    const response = await market.handlers.installed()
    const data = await response.json()
    expect(data.plugins.map(item => item.name)).toEqual(['@team/helper'])
  })

  it('packs and uploads the selected plugin with grants forwarded', async () => {
    const { home } = await pluginDir()
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      calls.push({ url, init })
      return Response.json({ plugin: { id: 'pengbao/helper-12345678', name: '项目插件' } })
    })
    const pluginManager = { listBundles: async () => [] }
    const market = createTeamPluginMarket({
      root: home,
      catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
      marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
      marketToken: 'capability-token-1234567890abcdef1234567890'
    }, { home, pluginManager, fetch })
    const grants = [{ principal_type: 'team', principal_id: 't1', permission: 'read' }]
    const response = await market.handlers.upload(new Request('http://localhost/api/desktop-team-plugins/upload', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        pluginName: '@team/helper', title: '项目插件', descriptionZh: '简介', descriptionEn: 'Description', category: 'general', license: 'MIT', accessGrants: grants
      })
    }))
    expect(response.status).toBe(200)
    expect(calls[0].url).toBe('http://127.0.0.1:4000/desktop-plugins/upload')
    expect(calls[0].init.headers.get('authorization')).toBe('Bearer capability-token-1234567890abcdef1234567890')
    const body = JSON.parse(calls[0].init.body)
    expect(body.accessGrants).toEqual(grants)
    expect(Buffer.from(body.package, 'base64').subarray(0, 2)).toEqual(Buffer.from([0x1f, 0x8b]))
    expect(body.title).toBe('项目插件')

    const missing = await market.handlers.upload(new Request('http://localhost/api/desktop-team-plugins/upload', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pluginName: '', title: 'x', descriptionZh: 'y' })
    }))
    expect(missing.status).toBe(400)
    const noTitle = await market.handlers.upload(new Request('http://localhost/api/desktop-team-plugins/upload', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pluginName: '@team/helper', title: '', descriptionZh: 'y' })
    }))
    expect(noTitle.status).toBe(400)
  })
})
