import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DESKTOP_PRODUCT_PATCH, DESKTOP_SAFE_PRODUCT_PATCH } from '../src/main/shell/product-patch'

describe('desktop web search product patch', () => {
  it('mounts the web search provider only in the normal desktop composition', () => {
    expect(DESKTOP_PRODUCT_PATCH).toContain('id: pengbao-desktop-web-search')
    expect(DESKTOP_PRODUCT_PATCH).toContain('name: pengbao-desktop-web-search')
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-web-search')
    // Built-in DeepSeek providers remain enabled as a manual fallback.
    expect(DESKTOP_PRODUCT_PATCH).not.toMatch(/id: web-deepseek-api\s+disabled: true/)
    expect(DESKTOP_PRODUCT_PATCH).not.toMatch(/id: web-search-deepseek\s+disabled: true/)
    expect(DESKTOP_PRODUCT_PATCH).not.toMatch(/id: web-fetch-http\s+disabled: true/)
  })

  it('declares the web search package dependency and ships it from local sources', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(pkg.dependencies['pengbao-desktop-web-search']).toBe('file:packages/pengbao-desktop-web-search')
    const plugin = JSON.parse(readFileSync(new URL('../packages/pengbao-desktop-web-search/package.json', import.meta.url), 'utf8'))
    expect(plugin.name).toBe('pengbao-desktop-web-search')
  })
})