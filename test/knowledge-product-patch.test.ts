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
  const home = await mkdtemp(join(tmpdir(), 'knowledge-patch-load-'))
  roots.push(home)
  const path = await writeDesktopProductPatch(home, 'desktop', metadata)
  return loadOverlayPatches('test', path) as unknown[]
}

describe('knowledge library product patch', () => {
  it('enables weknora with the Pengbao read-only adapter and no agent id', async () => {
    const rows = insertRows(await loadDesktopPatch({}))
    const weknora = rows.find(row => row.id === 'weknora')
    expect(weknora).toEqual({
      id: 'weknora',
      name: '@wxg-prc-cpg/dsh-weknora',
      config: {
        baseUrl: 'https://data.ecombus.net/weknora',
        apiKey: { __jsExpr: 'process.env.WEKNORA_API_KEY' },
        knowledgeBaseIds: [],
        maxResults: 8,
        maxChunkChars: 1200,
        requestTimeoutMs: 30000,
        chatTimeoutMs: 300000,
        resourceUrls: 'handle',
        toolPrefix: 'weknora',
        tools: {
          listKnowledgeBases: true,
          search: true,
          readDocument: true,
          ask: true
        }
      }
    })
    expect(weknora?.config).not.toHaveProperty('agentId')
    expect(rows.filter(row => row.id === 'weknora')).toHaveLength(1)
    expect(rows.filter(row => row.id === 'pengbao-desktop-knowledge')).toEqual([
      { id: 'pengbao-desktop-knowledge', name: 'pengbao-desktop-knowledge' }
    ])
  })

  it('keeps the knowledge rows out of Safe Mode and out of duplicates when declared', async () => {
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('weknora')
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-knowledge')
    const rows = insertRows(await loadDesktopPatch({ dshDesktopHostPlugins: ['pengbao-desktop-knowledge'] }))
    expect(rows.filter(row => row.id === 'pengbao-desktop-knowledge')).toHaveLength(1)
    expect(rows.filter(row => row.id === 'weknora')).toHaveLength(1)
  })

  it('resolves the bundled weknora and knowledge plugin entries from the installation', async () => {
    const home = await mkdtemp(join(tmpdir(), 'knowledge-patch-sources-'))
    roots.push(home)
    const productPatch = await writeDesktopProductPatch(home, 'desktop', {})
    const resolved = await prepareHostPluginSourcesPatch(home, productPatch, join(projectRoot, 'package.json'))
    const text = await readFile(resolved, 'utf8')
    expect(text).toMatch(/dsh-weknora\/dist\/index\.js/)
    expect(text).toMatch(/pengbao-desktop-knowledge\/index\.js/)
    expect(text).not.toContain('name: "@wxg-prc-cpg/dsh-weknora"')
  })
})
