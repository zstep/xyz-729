import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DESKTOP_PRODUCT_PATCH, DESKTOP_SAFE_PRODUCT_PATCH } from '../src/main/shell/product-patch'

describe('team plugin product patch', () => {
  it('disables the experimental discover tab and mounts the team plugin market row', () => {
    expect(DESKTOP_PRODUCT_PATCH).toMatch(/id: ui-plugin-market\s+disabled: true/)
    expect(DESKTOP_PRODUCT_PATCH).not.toMatch(/id: plugin-market\s+disabled: true/)
    expect(DESKTOP_PRODUCT_PATCH).toContain('pengbao-desktop-team-plugins')
    expect(DESKTOP_PRODUCT_PATCH).toContain('pengbao-desktop-market-installer')
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-market-installer')
    expect(DESKTOP_PRODUCT_PATCH).toContain("dshHomePath('desktop-team-plugins')")
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-team-plugins')
  })

  it('declares the team plugin package dependency', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(pkg.dependencies['pengbao-desktop-team-plugins']).toBe('file:packages/pengbao-desktop-team-plugins')
  })
})
