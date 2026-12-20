import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_CATALOG_URL, createCatalogReader, validatePublishedCatalog } from '../packages/pengbao-desktop-workbenches/catalog.mjs'

function catalog() {
  return {
    schemaVersion: 2,
    kind: 'catalog',
    categories: [{ id: 'productivity', name: { zh: '效率' } }],
    workbenches: [{
      id: 'owner/repository', owner: 'owner', repository: 'repository', url: 'https://github.com/owner/repository',
      name: '项目助手', category: 'productivity', description: { zh: '整理项目资料。', en: 'Organize project materials.' },
      version: '1.0.0', sourceCommit: 'a'.repeat(40), license: 'MIT',
      distribution: { type: 'github-source', url: 'https://github.com/owner/repository', commit: 'a'.repeat(40), version: '1.0.0' },
      screenshots: [{ url: 'https://raw.githubusercontent.com/owner/repository/main/overview.webp', alt: '项目助手截图 1', width: 1280, height: 720, bytes: 100, sha256: 'b'.repeat(64) }],
      probe: { status: 'ok' }
    }]
  }
}

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

describe('Awesome workbench published catalog', () => {
  it('does not configure an external market by default', () => {
    expect(DEFAULT_CATALOG_URL).toBe('disabled://workbench-market')
  })

  it('uses the published repository identity as the workbench identity', () => {
    const value = validatePublishedCatalog(catalog())
    expect(value.workbenches[0]).toMatchObject({ id: 'owner/repository', url: 'https://github.com/owner/repository' })
  })

  it('rejects unsupported schemas and repository identity mismatches', () => {
    expect(() => validatePublishedCatalog({ ...catalog(), schemaVersion: 1 })).toThrow('Unsupported workbench catalog')
    const mismatch = catalog()
    mismatch.workbenches[0].id = 'other/repository'
    expect(() => validatePublishedCatalog(mismatch)).toThrow('identity')
    const duplicateRepository = catalog()
    duplicateRepository.workbenches.push({ ...duplicateRepository.workbenches[0] })
    expect(() => validatePublishedCatalog(duplicateRepository)).toThrow('Invalid workbench catalog entry')
  })

  it('accepts internal Pengbao entries with archive distributions and empty screenshots', () => {
    const value = {
      ...catalog(),
      source: 'pengbao',
      workbenches: [{
        id: 'pengbao/team-helper-12345678', source: 'pengbao', owner: '张三', author: '张三',
        repository: 'team-helper-12345678', url: 'https://pengbao.ecombus.net', name: '团队助手',
        category: 'productivity', description: { zh: '团队共享工作台。', en: 'Shared team workbench.' },
        version: '1.2.0', license: 'Internal',
        distribution: { type: 'pengbao', name: '@team/helper', version: '1.2.0', url: 'download/team-helper-12345678/1.2.0', sha256: 'c'.repeat(64), bytes: 2048 },
        screenshots: [], visibility: 'groups', mine: true
      }]
    }
    expect(validatePublishedCatalog(value).workbenches[0]).toMatchObject({ id: 'pengbao/team-helper-12345678', source: 'pengbao', visibility: 'groups', mine: true })
  })

  it('rejects malformed internal Pengbao entries', () => {
    const internal = (patch = {}) => ({
      ...catalog(),
      workbenches: [{
        id: 'pengbao/team-helper-12345678', source: 'pengbao', owner: '张三', repository: 'team-helper-12345678',
        url: 'https://pengbao.ecombus.net', name: '团队助手', category: 'productivity',
        description: { zh: '共享。', en: 'Shared.' }, version: '1.2.0', license: 'Internal',
        distribution: { type: 'pengbao', name: '@team/helper', version: '1.2.0', url: 'download/team-helper-12345678/1.2.0', sha256: 'c'.repeat(64), bytes: 2048 },
        screenshots: [], ...patch
      }]
    })
    expect(() => validatePublishedCatalog(internal({ id: 'pengbao/other-12345678' }))).toThrow('identity')
    expect(() => validatePublishedCatalog(internal({ source: 'other' }))).toThrow('Invalid workbench catalog entry')
    expect(() => validatePublishedCatalog(internal({ distribution: { type: 'pengbao', name: '@team/helper', version: '1.2.0', url: 'https://evil.example/w.tgz', sha256: 'c'.repeat(64), bytes: 2048 } }))).toThrow('distribution')
    expect(() => validatePublishedCatalog(internal({ distribution: { type: 'pengbao', name: '@team/helper', version: '1.2.0', url: 'download/team-helper-12345678/1.2.0', sha256: 'bad', bytes: 2048 } }))).toThrow('distribution')
    expect(() => validatePublishedCatalog(internal({ distribution: { type: 'pengbao', name: '@team/helper', version: '1.2.0', url: 'download/team-helper-12345678/1.2.0', sha256: 'c'.repeat(64), bytes: 9 * 1024 * 1024 } }))).toThrow('distribution')
    expect(() => validatePublishedCatalog(internal({ screenshots: [{ url: 'http://evil.example/a.png' }] }))).toThrow('screenshot')
  })

  it('still requires external market screenshots', () => {
    const value = catalog()
    value.workbenches[0].screenshots = []
    expect(() => validatePublishedCatalog(value)).toThrow('Invalid workbench catalog entry')
  })

  it('validates unique legacy identities used for stored-state migration', () => {
    const value = catalog()
    value.workbenches[0].workbenchId = 'wb-owner-repository'
    value.workbenches[0].legacyWorkbenchIds = ['project-helper']
    expect(validatePublishedCatalog(value).workbenches[0]).toMatchObject({
      workbenchId: 'wb-owner-repository', legacyWorkbenchIds: ['project-helper']
    })

    const duplicate = catalog()
    duplicate.workbenches[0].legacyWorkbenchIds = ['project-helper']
    duplicate.workbenches.push({ ...duplicate.workbenches[0], id: 'other/repository', owner: 'other', url: 'https://github.com/other/repository' })
    expect(() => validatePublishedCatalog(duplicate)).toThrow('legacy identity')
  })

  it('caches successful reads and serves the last good catalog after a refresh failure', async () => {
    let time = 0
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(catalog()))
      .mockRejectedValueOnce(new Error('offline'))
    const read = createCatalogReader({ fetch, now: () => time })
    await expect(read()).resolves.toMatchObject({ stale: false })
    time = 16 * 60 * 1000
    await expect(read()).resolves.toMatchObject({ stale: true })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('keeps normal reads within the TTL cached while force refresh bypasses it', async () => {
    let time = 0
    const first = catalog()
    const second = catalog()
    second.workbenches[0].name = '刷新后的项目助手'
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(first))
      .mockResolvedValueOnce(Response.json(second))
    const read = createCatalogReader({ fetch, now: () => time })

    await expect(read()).resolves.toMatchObject({ stale: false, catalog: { workbenches: [{ name: '项目助手' }] } })
    time = 10 * 60 * 1000
    await expect(read()).resolves.toMatchObject({ catalog: { workbenches: [{ name: '项目助手' }] } })
    expect(fetch).toHaveBeenCalledTimes(1)
    await expect(read({ force: true })).resolves.toMatchObject({ stale: false, catalog: { workbenches: [{ name: '刷新后的项目助手' }] } })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('shares one pending request across concurrent force refreshes', async () => {
    const response = deferred()
    const fetch = vi.fn(() => response.promise)
    const read = createCatalogReader({ fetch })

    const first = read({ force: true })
    const second = read({ force: true })
    expect(fetch).toHaveBeenCalledTimes(1)
    response.resolve(Response.json(catalog()))
    await expect(Promise.all([first, second])).resolves.toEqual([
      expect.objectContaining({ stale: false }),
      expect.objectContaining({ stale: false })
    ])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('allows a slow catalog request for 30 seconds before aborting it', async () => {
    vi.useFakeTimers()
    try {
      let signal
      const fetch = vi.fn((_, options) => {
        signal = options.signal
        return new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        })
      })
      const read = createCatalogReader({ fetch })
      const result = read()
      const rejection = expect(result).rejects.toThrow('Workbench catalog request timed out.')

      await vi.advanceTimersByTimeAsync(10_000)
      expect(signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(19_999)
      expect(signal.aborted).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      expect(signal.aborted).toBe(true)
      await rejection
    } finally {
      vi.useRealTimers()
    }
  })

  it('serves the last good catalog as stale when a forced refresh fails inside the TTL', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(catalog()))
      .mockRejectedValueOnce(new Error('offline'))
    const read = createCatalogReader({ fetch })

    const good = await read()
    const fallback = await read({ force: true })
    expect(fallback).toMatchObject({ stale: true, catalog: good.catalog })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
