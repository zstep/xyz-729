import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import { readPackedManifest } from '../packages/pengbao-desktop-workbenches/market-install.mjs'
import { packInstalledWorkbench, packWorkbenchDirectory, resolveInstalledWorkbenchPackage } from '../packages/pengbao-desktop-workbenches/pack.mjs'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const manifest = {
  name: '@team/project-helper',
  version: '1.2.3',
  description: 'Team helper',
  dsh: {
    bundle: { patch: './cordis.patch.yml' },
    client: { platform: 'web', inject: ['pengbao-desktop-workbenches'] }
  },
  exports: { './client': './client.js' }
}

async function packageDir(pluginName = manifest.name) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-workbench-pack-'))
  roots.push(root)
  const home = join(root, 'home')
  const profile = join(home, 'profiles', 'web')
  const directory = join(profile, 'node_modules', pluginName)
  await mkdir(directory, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({ dependencies: { [pluginName]: 'file:/development/project-helper' } }))
  await writeFile(join(directory, 'package.json'), JSON.stringify({ ...manifest, name: pluginName }))
  await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
  await writeFile(join(directory, 'client.js'), 'export const marker = "team workbench client"\n')
  await mkdir(join(directory, 'nested'), { recursive: true })
  await writeFile(join(directory, 'nested', 'readme.txt'), 'nested content')
  await mkdir(join(directory, 'node_modules', 'ignored'), { recursive: true })
  await writeFile(join(directory, 'node_modules', 'ignored', 'index.js'), 'ignored')
  return { root, home, directory }
}

describe('workbench package packing', () => {
  it('packs the installed package into a readable npm-style tgz', async () => {
    const { home, directory } = await packageDir()
    const packed = await packInstalledWorkbench('@team/project-helper', home)
    expect(packed.manifest.name).toBe('@team/project-helper')
    expect(packed.sha256).toBe(createHash('sha256').update(packed.bytes).digest('hex'))
    expect(readPackedManifest(packed.bytes)).toMatchObject({ name: '@team/project-helper', version: '1.2.3' })
    const tar = gunzipSync(packed.bytes)
    expect(tar.toString('utf8')).toContain('package/package.json')
    expect(tar.toString('utf8')).toContain('package/client.js')
    expect(tar.toString('utf8')).toContain('package/nested/readme.txt')
    expect(tar.toString('utf8')).not.toContain('package/node_modules')
    expect(await resolveInstalledWorkbenchPackage('@team/project-helper', home)).toMatchObject({ directory: await realpath(directory), manifest: { version: '1.2.3' } })
  })

  it('prefers the active generation package directory over the profile link', async () => {
    const { home } = await packageDir()
    const generation = join(home, 'profiles', '.generations', 'live', 'gen-1')
    const directory = join(generation, 'node_modules', '@team/project-helper')
    await mkdir(directory, { recursive: true })
    await writeFile(join(home, 'profiles', '.generations', 'desired.json'), JSON.stringify(['gen-1']))
    await writeFile(join(generation, 'generation.json'), JSON.stringify({ pluginName: '@team/project-helper', sourceSpec: 'file:/staging/team.tgz' }))
    await writeFile(join(directory, 'package.json'), JSON.stringify({ ...manifest, version: '2.0.0' }))
    await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
    await writeFile(join(directory, 'client.js'), 'generation client')
    const packed = await packInstalledWorkbench('@team/project-helper', home)
    expect(packed.manifest.version).toBe('2.0.0')
    expect(gunzipSync(packed.bytes).toString('utf8')).toContain('generation client')
  })

  it('rejects missing packages, unsafe names, invalid manifests and symlinks', async () => {
    const { home, directory, root } = await packageDir()
    await expect(resolveInstalledWorkbenchPackage('../escape', home)).rejects.toMatchObject({ status: 400 })
    await expect(resolveInstalledWorkbenchPackage('@team/missing', home)).rejects.toMatchObject({ status: 404 })
    await writeFile(join(directory, 'package.json'), JSON.stringify({ ...manifest, dsh: { client: { platform: 'web', inject: ['other'] } } }))
    await expect(resolveInstalledWorkbenchPackage('@team/project-helper', home)).rejects.toThrow(/bundle.*client/)
    const badRoot = join(root, 'bad')
    await mkdir(badRoot, { recursive: true })
    await writeFile(join(badRoot, 'readme.txt'), 'not a package')
    await expect(packWorkbenchDirectory(badRoot)).rejects.toThrow(/缺少 package.json/)
    expect(existsSync(directory)).toBe(true)
  })
})
