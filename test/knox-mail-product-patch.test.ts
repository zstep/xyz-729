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

describe('Knox mail product integration', () => {
  it('mounts the knox mail host plugin once in the normal profile and keeps it out of Safe Mode', async () => {
    const rows = insertRows(await loadDesktopPatch({}))
    expect(rows.filter(row => row.id === 'pengbao-desktop-knox-mail')).toEqual([
      { id: 'pengbao-desktop-knox-mail', name: 'pengbao-desktop-knox-mail' }
    ])
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-knox-mail')

    const declared = insertRows(await loadDesktopPatch({ dshDesktopHostPlugins: ['pengbao-desktop-knox-mail'] }))
    expect(declared.filter(row => row.id === 'pengbao-desktop-knox-mail')).toHaveLength(1)
  })

  it('registers dependency, installation metadata and lockfile closure for the plugin and playwright-core', async () => {
    const manifest = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      dshDesktopHostPlugins: string[]
      build: { extraMetadata: { dshDesktopHostPlugins: string[] } }
    }
    expect(manifest.dependencies['pengbao-desktop-knox-mail']).toBe('file:packages/pengbao-desktop-knox-mail')
    expect(manifest.dependencies['playwright-core']).toBe('1.64.1')
    expect(manifest.dshDesktopHostPlugins).toContain('pengbao-desktop-knox-mail')
    expect(manifest.build.extraMetadata.dshDesktopHostPlugins).toEqual(manifest.dshDesktopHostPlugins)
    const lock = JSON.parse(await readFile(join(projectRoot, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { dependencies?: Record<string, string>, link?: boolean, resolved?: string }>
    }
    expect(lock.packages['']?.dependencies?.['pengbao-desktop-knox-mail']).toBe('file:packages/pengbao-desktop-knox-mail')
    expect(lock.packages['node_modules/pengbao-desktop-knox-mail']).toMatchObject({
      resolved: 'packages/pengbao-desktop-knox-mail',
      link: true
    })
    expect(lock.packages['packages/pengbao-desktop-knox-mail']?.dependencies?.['playwright-core']).toBe('1.64.1')
    expect(lock.packages['node_modules/playwright-core']?.resolved).toBeTruthy()
  })

  it('ships the row in the static desktop patch and resolves the plugin from the installation anchor', async () => {
    const staticPatch = await readFile(join(projectRoot, 'build', 'pengbao-desktop.patch.yml'), 'utf8')
    expect(staticPatch).toContain('name: pengbao-desktop-knox-mail')
    const home = await mkdtemp(join(tmpdir(), 'knox-mail-sources-'))
    roots.push(home)
    const productPatch = await writeDesktopProductPatch(home, 'desktop', {})
    const resolved = await prepareHostPluginSourcesPatch(home, productPatch, join(projectRoot, 'package.json'))
    const text = await readFile(resolved, 'utf8')
    expect(text).toMatch(/pengbao-desktop-knox-mail\/index\.js/)
    const client = await readFile(join(projectRoot, 'packages/pengbao-desktop-knox-mail/client.js'), 'utf8')
    expect(client).toContain("id: 'pengbao-desktop-knox-mail'")
  })
})
