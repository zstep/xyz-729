import { loadOverlayPatches } from '@deepseek-ai/dsh-app-boot'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import {
  buildDesktopProductPatch,
  DESKTOP_SAFE_PRODUCT_PATCH,
  writeDesktopProductPatch
} from '../../src/main/shell/product-patch'

const declared = {
  dshDesktopHostPlugins: ['pengbao-desktop-enterprise', '@example/desktop-plugin', 'pengbao-desktop-enterprise']
}

interface OverlayInsertEntry {
  insert?: Array<{ id?: string, name?: string, config?: Record<string, unknown> }>
}

function insertRows(entries: unknown[]): Array<{ id?: string, name?: string, config?: Record<string, unknown> }> {
  const entry = entries.find((item): item is OverlayInsertEntry =>
    typeof item === 'object' && item !== null && Array.isArray((item as OverlayInsertEntry).insert)
  )
  return entry?.insert ?? []
}

describe('explicit Desktop product plugin selection', () => {
  it('disables official remote connection in both modes and removes account services', () => {
    const normal = parse(buildDesktopProductPatch({})) as Array<{ id?: string, disabled?: boolean }>
    const safe = parse(DESKTOP_SAFE_PRODUCT_PATCH) as Array<{ id?: string, disabled?: boolean }>
    expect(normal).toContainEqual({ id: 'remote-connection', disabled: true })
    expect(safe).toContainEqual({ id: 'remote-connection', disabled: true })
    for (const id of ['deepseek-chat-import', 'deepseek-account', 'llm-deepseek-account']) {
      for (const entries of [normal, safe]) expect(entries).toContainEqual({ id, disabled: true })
    }
  })

  it('disables URL token authentication in normal and Safe Mode composition', () => {
    for (const source of [buildDesktopProductPatch({}), DESKTOP_SAFE_PRODUCT_PATCH]) {
      expect(parse(source)).toContainEqual({ id: 'authentication-token', disabled: true })
      expect(parse(source)).toContainEqual({ id: 'remote-connection', disabled: true })
    }
  })

  it.each([
    undefined,
    null,
    {},
    [],
    { dependencies: { 'pengbao-desktop-enterprise': '*' } }
  ])('does not activate enterprise from incidental dependencies: %j', metadata => {
    const parsed = parse(buildDesktopProductPatch(metadata), { logLevel: 'silent' }) as unknown[]
    expect(insertRows(parsed).some(row => row.name === 'pengbao-desktop-enterprise')).toBe(false)
  })

  it('mounts each declared host plugin once and produces valid YAML for scoped packages', async () => {
    const home = await mkdtemp(join(tmpdir(), 'desktop-product-selection-'))
    try {
      const file = await writeDesktopProductPatch(home, 'desktop', {
        dshDesktopHostPlugins: [...declared.dshDesktopHostPlugins, '@valid/scoped-plugin~1.0']
      })
      const entries = loadOverlayPatches('test', file)
      const rows = insertRows(entries)
      expect(rows.filter(row => row.name === 'pengbao-desktop-enterprise')).toEqual([
        { id: 'pengbao-desktop-enterprise', name: 'pengbao-desktop-enterprise' }
      ])
      expect(rows.filter(row => row.name === '@example/desktop-plugin')).toEqual([
        { id: '@example/desktop-plugin', name: '@example/desktop-plugin' }
      ])
      expect(rows.filter(row => row.name === '@valid/scoped-plugin~1.0')).toEqual([
        { id: '@valid/scoped-plugin~1.0', name: '@valid/scoped-plugin~1.0' }
      ])
      expect(rows.find(row => row.id === 'pengbao-desktop-workbenches')).toEqual({
        id: 'pengbao-desktop-workbenches',
        name: 'pengbao-desktop-workbenches',
        config: {
          root: { __jsExpr: "dshHomePath('desktop-workbenches')" }
        }
      })
      expect(rows.find(row => row.id === 'pengbao-desktop-bots')).toEqual({
        id: 'pengbao-desktop-bots',
        name: 'pengbao-desktop-bots',
        config: {
          root: { __jsExpr: "dshHomePath('desktop-bots')" },
          botRoot: { __jsExpr: "dshHomePath('bot')" }
        }
      })
      expect(rows.find(row => row.id === 'dsh-ppt-composer')).toEqual({
        id: 'dsh-ppt-composer',
        name: 'dsh-ppt-composer',
        config: { root: { __jsExpr: "dshHomePath('kimi-ppt')" } }
      })
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })

  it('mounts the vendored Bot UI plugin only in the normal profile', () => {
    const normal = insertRows(parse(buildDesktopProductPatch({}), { logLevel: 'silent' }) as unknown[])
    expect(normal.filter(row => row.id === 'pengbao-desktop-bot-ui')).toEqual([
      { id: 'pengbao-desktop-bot-ui', name: 'pengbao-desktop-bot-ui' }
    ])
    const safe = insertRows(parse(DESKTOP_SAFE_PRODUCT_PATCH, { logLevel: 'silent' }) as unknown[])
    expect(safe.some(row => row.name === 'pengbao-desktop-bot-ui')).toBe(false)
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-bot-ui')
  })

  it('mounts the desktop bots host once even when declared as an installation plugin', () => {
    const rows = insertRows(parse(buildDesktopProductPatch({
      dshDesktopHostPlugins: ['pengbao-desktop-bots']
    }), { logLevel: 'silent' }) as unknown[])
    const bots = rows.filter(row => row.id === 'pengbao-desktop-bots')
    expect(bots).toHaveLength(1)
    expect(bots[0]).toMatchObject({ id: 'pengbao-desktop-bots', name: 'pengbao-desktop-bots' })
  })

  it.each([
    'pengbao-desktop-enterprise',
    123,
    [123],
    [null],
    [{}],
    ['../escape'],
    ['UPPER'],
    ['@bad/name\n- id: evil']
  ])('fails closed on malformed dshDesktopHostPlugins declaration %j', async invalid => {
    const home = await mkdtemp(join(tmpdir(), 'desktop-product-selection-'))
    try {
      const metadata = { dshDesktopHostPlugins: invalid }
      expect(() => buildDesktopProductPatch(metadata)).toThrow('bare package names')
      await expect(writeDesktopProductPatch(home, 'desktop', metadata)).rejects.toThrow('bare package names')
      const safe = await writeDesktopProductPatch(home, 'safe', metadata)
      expect(insertRows(loadOverlayPatches('test', safe)).map(row => row.name)).toEqual(['pengbao-desktop-client-ui'])
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })

  it('writes the declared normal profile, keeps Safe Mode independent, and supports HMR disable', async () => {
    const home = await mkdtemp(join(tmpdir(), 'desktop-product-selection-'))
    try {
      expect(DESKTOP_SAFE_PRODUCT_PATCH.endsWith('\n')).toBe(true)
      expect(insertRows(parse(DESKTOP_SAFE_PRODUCT_PATCH) as unknown[]).map(row => row.name)).toEqual([
        'pengbao-desktop-client-ui'
      ])
      const normal = await writeDesktopProductPatch(home, 'desktop', declared, { skipBlockingHmr: true })
      const normalEntries = loadOverlayPatches('test', normal)
      expect(insertRows(normalEntries).some(row => row.name === 'pengbao-desktop-enterprise')).toBe(true)
      expect(normalEntries.find(entry => (entry as { id?: string }).id === 'hmr')).toEqual({
        id: 'hmr',
        disabled: true
      })

      expect(insertRows(normalEntries).some(row => row.name === 'pengbao-desktop-bots')).toBe(true)

      const safe = await writeDesktopProductPatch(home, 'safe', declared)
      const safeEntries = loadOverlayPatches('test', safe)
      expect(insertRows(safeEntries).map(row => row.name)).toEqual(['pengbao-desktop-client-ui'])
      expect(insertRows(safeEntries).some(row => row.name === 'pengbao-desktop-bots')).toBe(false)
      expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-bots')
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })
})
