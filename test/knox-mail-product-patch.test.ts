import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { DESKTOP_SAFE_PRODUCT_PATCH, writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { projectRoot } from './patch-path'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

interface InsertEntry {
  insert?: Array<{ id?: string, name?: string, config?: Record<string, unknown> }>
}

function insertRows(entries: unknown[]): Array<{ id?: string, name?: string, config?: Record<string, unknown> }> {
  const entry = entries.find((item): item is InsertEntry =>
    typeof item === 'object' && item !== null && Array.isArray((item as InsertEntry).insert)
  )
  return entry?.insert ?? []
}

async function loadDesktopPatch(metadata: unknown = {}): Promise<unknown[]> {
  const home = await mkdtemp(join(tmpdir(), 'knox-mail-patch-'))
  roots.push(home)
  const path = await writeDesktopProductPatch(home, 'desktop', metadata)
  return loadOverlayPatches('test', path) as unknown[]
}

describe('Knox Mail product integration', () => {
  it('mounts the Knox Mail host tools and always-on settings package in the normal profile only', async () => {
    const rows = insertRows(await loadDesktopPatch({}))
    expect(rows.filter(row => row.id === 'pengbao-desktop-knox-mail')).toEqual([
      { id: 'pengbao-desktop-knox-mail', name: 'pengbao-desktop-knox-mail' }
    ])
    expect(rows.filter(row => row.id === 'pengbao-desktop-knox-mail-ui')).toEqual([
      { id: 'pengbao-desktop-knox-mail-ui', name: 'pengbao-desktop-knox-mail-ui' }
    ])
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-knox-mail')

    const declared = insertRows(await loadDesktopPatch({ dshDesktopHostPlugins: ['pengbao-desktop-knox-mail', 'pengbao-desktop-knox-mail-ui'] }))
    expect(declared.filter(row => row.id === 'pengbao-desktop-knox-mail')).toHaveLength(1)
    expect(declared.filter(row => row.id === 'pengbao-desktop-knox-mail-ui')).toHaveLength(1)
  })

  it('registers dependency, installation metadata and lockfile closure for both packages and playwright-core', async () => {
    const manifest = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      dshDesktopHostPlugins: string[]
      build: { extraMetadata: { dshDesktopHostPlugins: string[] } }
    }
    expect(manifest.dependencies['pengbao-desktop-knox-mail']).toBe('file:packages/pengbao-desktop-knox-mail')
    expect(manifest.dependencies['pengbao-desktop-knox-mail-ui']).toBe('file:packages/pengbao-desktop-knox-mail-ui')
    expect(manifest.dependencies['playwright-core']).toBe('1.64.1')
    for (const name of ['pengbao-desktop-knox-mail', 'pengbao-desktop-knox-mail-ui']) {
      expect(manifest.dshDesktopHostPlugins).toContain(name)
    }
    expect(manifest.build.extraMetadata.dshDesktopHostPlugins).toEqual(manifest.dshDesktopHostPlugins)
    const lock = JSON.parse(await readFile(join(projectRoot, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { dependencies?: Record<string, string>, link?: boolean, resolved?: string }>
    }
    for (const name of ['pengbao-desktop-knox-mail', 'pengbao-desktop-knox-mail-ui']) {
      expect(lock.packages['']?.dependencies?.[name]).toBe(`file:packages/${name}`)
      expect(lock.packages[`node_modules/${name}`]).toMatchObject({
        resolved: `packages/${name}`,
        link: true
      })
    }
    expect(lock.packages['packages/pengbao-desktop-knox-mail']?.dependencies?.['playwright-core']).toBe('1.64.1')
    expect(lock.packages['node_modules/playwright-core']?.resolved).toBeTruthy()
  })

  it('ships the rows in the static desktop patch and resolves both packages from the installation anchor', async () => {
    const staticPatch = await readFile(join(projectRoot, 'build', 'pengbao-desktop.patch.yml'), 'utf8')
    expect(staticPatch).toContain('name: pengbao-desktop-knox-mail')
    expect(staticPatch).toContain('name: pengbao-desktop-knox-mail-ui')
    const home = await mkdtemp(join(tmpdir(), 'knox-mail-sources-'))
    roots.push(home)
    const productPatch = await writeDesktopProductPatch(home, 'desktop', {})
    const resolved = await prepareHostPluginSourcesPatch(home, productPatch, join(projectRoot, 'package.json'))
    const text = await readFile(resolved, 'utf8')
    expect(text).toMatch(/pengbao-desktop-knox-mail\/index\.js/)
    expect(text).toMatch(/pengbao-desktop-knox-mail-ui\/index\.js/)
    const client = await readFile(join(projectRoot, 'packages/pengbao-desktop-knox-mail-ui/client.js'), 'utf8')
    expect(client).toContain("id: 'pengbao-desktop-knox-mail-ui'")
  })
})
