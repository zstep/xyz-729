import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CatalogError, createPluginCatalogReader, validatePluginCatalog } from '../packages/pengbao-desktop-team-plugins/catalog.mjs'
import { createTeamPluginMarket } from '../packages/pengbao-desktop-team-plugins/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

function catalog(overrides = {}) {
  return {
    schemaVersion: 2,
    kind: 'catalog',
    source: 'pengbao',
    categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }],
    plugins: [
      {
        id: 'pengbao/team-helper-12345678',
        source: 'pengbao',
        owner: 'Alice',
        repository: 'team-helper-12345678',
        url: 'https://pengbao.ecombus.net',
        name: '项目插件',
        nameEn: '项目插件',
        packageName: '@team/helper',
        category: 'general',
        description: { zh: '简介', en: 'Description' },
        version: '1.0.0',
        license: 'Internal',
        distribution: {
          type: 'pengbao',
          name: '@team/helper',
          version: '1.0.0',
          url: 'download/team-helper-12345678/1.0.0',
          sha256: 'a'.repeat(64),
          bytes: 1024
        },
        visibility: 'everyone',
        mine: false
      }
    ],
    ...overrides
  }
}

describe('team plugin catalog', () => {
  it('validates a Pengbao plugin catalog and rejects invalid entries', () => {
    expect(validatePluginCatalog(catalog()).plugins).toHaveLength(1)
    expect(() => validatePluginCatalog(catalog({ source: 'other' }))).toThrow(CatalogError)
    const bad = catalog()
    bad.plugins[0].distribution.sha256 = 'short'
    expect(() => validatePluginCatalog(bad)).toThrow(CatalogError)
    const huge = catalog()
    huge.plugins[0].distribution.bytes = 9 * 1024 * 1024
    expect(() => validatePluginCatalog(huge)).toThrow(CatalogError)
    const badCategory = catalog()
    badCategory.plugins[0].category = 'missing'
    expect(() => validatePluginCatalog(badCategory)).toThrow(CatalogError)
  })

  it('caches successful reads and falls back to stale data', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugins-catalog-'))
    roots.push(root)
    const cachePath = join(root, 'cache.json')
    let fail = false
    const fetch = vi.fn(async () => {
      if (fail) throw new Error('offline')
      return Response.json(catalog())
    })
    const reader = createPluginCatalogReader({ url: 'http://127.0.0.1:4000/desktop-plugins/catalog', fetch, cachePath, cacheKey: 'pengbao-team-plugin-market' })
    const first = await reader({ force: true })
    expect(first.stale).toBe(false)
    const saved = JSON.parse(await readFile(cachePath, 'utf8'))
    expect(saved.url).toBe('pengbao-team-plugin-market')
    fail = true
    const second = await reader({ force: true })
    expect(second.stale).toBe(true)
    expect(second.catalog.plugins[0].id).toBe('pengbao/team-helper-12345678')
  })

  it('forwards catalog, audience, users and published through the loopback market', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugins-market-'))
    roots.push(root)
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      calls.push({ url, auth: init?.headers?.get?.('authorization') })
      if (url.endsWith('/manage')) return Response.json({ plugins: [{ id: 'pengbao/demo-12345678', packageName: '@team/demo' }] })
      if (url.includes('/users?')) return Response.json({ users: [{ id: 'u1', name: 'Alice', email: 'a@example.com' }] })
      if (url.endsWith('/audience')) return Response.json({ groups: [], teams: [], user: { id: 'u1' }, capabilities: { accessGrants: true } })
      return Response.json(catalog())
    })
    const market = createTeamPluginMarket({
      root,
      catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
      marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
      marketToken: 'capability-token-1234567890abcdef1234567890'
    }, { fetch })
    const catalogResponse = await market.handlers.catalog(new Request('http://localhost/api/desktop-team-plugins/catalog?force=1'))
    expect(catalogResponse.status).toBe(200)
    expect((await catalogResponse.json()).catalog.plugins).toHaveLength(1)
    expect(calls[0]).toEqual({ url: 'http://127.0.0.1:4000/desktop-plugins/catalog', auth: 'Bearer capability-token-1234567890abcdef1234567890' })
    const audience = await (await market.handlers.audience()).json()
    expect(audience.capabilities.accessGrants).toBe(true)
    const users = await (await market.handlers.users(new Request('http://localhost/api/desktop-team-plugins/users?query=ali'))).json()
    expect(users.users[0].name).toBe('Alice')
    const published = await (await market.handlers.published()).json()
    expect(published.plugins[0].packageName).toBe('@team/demo')
    const emptyUsers = await (await market.handlers.users(new Request('http://localhost/api/desktop-team-plugins/users?query='))).json()
    expect(emptyUsers.users[0].name).toBe('Alice')
    expect(calls.at(-1).url).toBe('http://127.0.0.1:4000/desktop-plugins/users?limit=20')
    await market.handlers.users(new Request('http://localhost/api/desktop-team-plugins/users?query=ali&limit=30'))
    expect(calls.at(-1).url).toBe('http://127.0.0.1:4000/desktop-plugins/users?limit=30&query=ali')
  })
})
