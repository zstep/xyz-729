import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { DESKTOP_SAFE_PRODUCT_PATCH, writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { patchPath, projectRoot } from './patch-path'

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
  const home = await mkdtemp(join(tmpdir(), 'ecombus-patch-load-'))
  roots.push(home)
  const path = await writeDesktopProductPatch(home, 'desktop', metadata)
  return loadOverlayPatches('test', path) as unknown[]
}

describe('ecombus connector product patch', () => {
  it('mounts the ecombus connector plugin in normal mode only and once', async () => {
    const rows = insertRows(await loadDesktopPatch({}))
    expect(rows.filter(row => row.id === 'pengbao-desktop-ecombus')).toEqual([
      { id: 'pengbao-desktop-ecombus', name: 'pengbao-desktop-ecombus' }
    ])
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-ecombus')
    const declared = insertRows(await loadDesktopPatch({ dshDesktopHostPlugins: ['pengbao-desktop-ecombus'] }))
    expect(declared.filter(row => row.id === 'pengbao-desktop-ecombus')).toHaveLength(1)
  })

  it('resolves the bundled ecombus plugin entry from the installation', async () => {
    const home = await mkdtemp(join(tmpdir(), 'ecombus-patch-sources-'))
    roots.push(home)
    const productPatch = await writeDesktopProductPatch(home, 'desktop', {})
    const resolved = await prepareHostPluginSourcesPatch(home, productPatch, join(projectRoot, 'package.json'))
    const text = await readFile(resolved, 'utf8')
    expect(text).toMatch(/pengbao-desktop-ecombus\/index\.js/)
  })

  it('ships the connector row in the static profile patch and package closure inputs', async () => {
    const patch = await readFile(join(projectRoot, 'build/pengbao-desktop.patch.yml'), 'utf8')
    expect(patch).toContain('id: pengbao-desktop-ecombus')
    expect(patch).toContain('name: pengbao-desktop-ecombus')
    const manifest = JSON.parse(await readFile(join(projectRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      dshDesktopHostPlugins: string[]
      build: { extraMetadata: { dshDesktopHostPlugins: string[] } }
    }
    expect(manifest.dependencies['pengbao-desktop-ecombus']).toBe('file:packages/pengbao-desktop-ecombus')
    expect(manifest.dshDesktopHostPlugins).toContain('pengbao-desktop-ecombus')
    expect(manifest.build.extraMetadata.dshDesktopHostPlugins).toContain('pengbao-desktop-ecombus')
  })

  it('adds ecombus to the connectors tab patch and registers the connector slot', async () => {
    const patch = await readFile(patchPath('@deepseek-ai/dsh-client-ui-connectors'), 'utf8')
    expect(patch).toContain('pengbao-desktop-ecombus')
    expect(patch).toContain('connectors.connector')
    expect(patch).toContain('ecombus.title')
    expect(patch).toContain('ecombus.description')
    expect(patch).toContain('id:`utoper`,packageName:`pengbao-desktop-ecombus`')
    expect(patch).toContain('"utoper":ecombus_default$1')
    expect(patch).toContain('utoper.title')
    expect(patch).toContain('utoper.description')
    expect(patch).toContain('新业务数据')
    const hostPlugin = await readFile(join(projectRoot, 'packages/pengbao-desktop-ecombus/index.js'), 'utf8')
    expect(hostPlugin).toContain("export const name = 'pengbao-desktop-ecombus'")
  })
})
