import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createLibraryPinStore, pinStoragePath } from '../src/main/enterprise/library-pins'
import { createKnowledgeIpc } from '../src/main/shell/knowledge-ipc'
import { createPengbaoKnowledgeClient } from '../src/main/enterprise/knowledge'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

async function tempRoot() {
  const root = await mkdtemp(join(tmpdir(), 'library-pins-'))
  roots.push(root)
  return root
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

describe('account-scoped library pin store', () => {
  it('persists pins per account, supports pin, move-to-top, collapse and prune', async () => {
    const root = await tempRoot()
    const store = createLibraryPinStore({ storagePath: pinStoragePath(root) })
    expect(await store.list()).toEqual({ pins: [], collapsed: false })
    await store.set({ key: 'item:it-1', kind: 'item', target_id: 'it-1', resource_id: 'res-1', title: '退款手册', subtitle: '平台资料', local: false, pinned_at: '', order: 0 })
    await store.set({ key: 'artifact:ta-1', kind: 'artifact', target_id: 'ta-1', title: '报告.html', subtitle: '这台电脑', local: true, pinned_at: '', order: 0 })
    await store.set({ key: 'space:sp-1', kind: 'space', target_id: 'sp-1', title: '运营知识集', local: false, pinned_at: '', order: 0 })
    let snapshot = await store.list()
    expect(snapshot.pins.map(pin => pin.key)).toEqual(['space:sp-1', 'artifact:ta-1', 'item:it-1'])
    snapshot = await store.moveTop('item:it-1')
    expect(snapshot.pins.map(pin => pin.key)).toEqual(['item:it-1', 'space:sp-1', 'artifact:ta-1'])
    snapshot = await store.setCollapsed(true)
    expect(snapshot.collapsed).toBe(true)
    snapshot = await store.prune(['item:it-1', 'artifact:ta-1'])
    expect(snapshot.pins.map(pin => pin.key)).toEqual(['item:it-1', 'artifact:ta-1'])

    const reloaded = createLibraryPinStore({ storagePath: pinStoragePath(root) })
    const persisted = await reloaded.list()
    expect(persisted.collapsed).toBe(true)
    expect(persisted.pins.map(pin => pin.key)).toEqual(['item:it-1', 'artifact:ta-1'])

    // A different account file is isolated and starts empty.
    const otherRoot = await tempRoot()
    const other = createLibraryPinStore({ storagePath: pinStoragePath(otherRoot) })
    expect(await other.list()).toEqual({ pins: [], collapsed: false })
    await store.flush()
    await reloaded.flush()
  })

  it('rejects malformed pin entries', async () => {
    const root = await tempRoot()
    const store = createLibraryPinStore({ storagePath: pinStoragePath(root) })
    await expect(store.set({ key: '', kind: 'item', target_id: 'x', title: 'x', local: false, pinned_at: '', order: 0 })).rejects.toThrow()
  })
})

describe('V3 knowledge IPC actions', () => {
  it('handles pins locally and best-effort syncs cloud pins through platform API', async () => {
    const root = await tempRoot()
    const pins = createLibraryPinStore({ storagePath: pinStoragePath(root) })
    const client = {
      addLibraryPin: vi.fn(async () => ({})),
      updateLibraryPin: vi.fn(async () => ({})),
      removeLibraryPin: vi.fn(async () => undefined)
    }
    const ipc = createKnowledgeIpc(() => client as never, { pins })
    expect(await ipc.handle('pins.list', {})).toMatchObject({ ok: true, result: { pins: [], collapsed: false } })
    expect(await ipc.handle('pins.set', {
      pin: { key: 'item:it-1', kind: 'item', target_id: 'it-1', resource_id: 'res-1', title: '看板', subtitle: '平台资料', local: false }
    })).toMatchObject({ ok: true, result: { pins: [{ key: 'item:it-1', title: '看板' }] } })
    expect(client.addLibraryPin).toHaveBeenCalledWith({ item_id: 'it-1', resource_id: 'res-1', sort_order: 0 })
    expect(await ipc.handle('pins.set', { pin: { key: 'artifact:ta-1', kind: 'artifact', target_id: 'ta-1', title: '本地产物', local: true } })).toMatchObject({ ok: true })
    expect(client.addLibraryPin).toHaveBeenCalledTimes(1)
    expect(await ipc.handle('pins.moveTop', { key: 'artifact:ta-1' })).toMatchObject({ ok: true, result: { pins: [{ key: 'artifact:ta-1' }, { key: 'item:it-1' }] } })
    expect(await ipc.handle('pins.setCollapsed', { collapsed: true })).toMatchObject({ ok: true, result: { collapsed: true } })
    expect(await ipc.handle('pins.remove', { key: 'item:it-1' })).toMatchObject({ ok: true, result: { pins: [{ key: 'artifact:ta-1' }] } })
    expect(client.removeLibraryPin).toHaveBeenCalledWith('it-1')
    expect(await ipc.handle('pins.prune', { validKeys: [] })).toMatchObject({ ok: true, result: { pins: [] } })
    expect(await ipc.handle('pins.set', { pin: { key: '', kind: 'bad', target_id: '', title: '' } })).toMatchObject({ ok: false })
  })

  it('validates share-link payloads, defaults private/internals safely and forwards to platform', async () => {
    const client = {
      listShareLinks: vi.fn(async params => ({ links: [{ link_id: 'sl_1', visibility: 'public' }], total: 1, params })),
      createShareLink: vi.fn(async payload => ({ link_id: 'sl_2', ...payload })),
      getShareLink: vi.fn(async linkId => ({ link_id: linkId, url: 'https://data.ecombus.net/s/tok', url_available: true })),
      updateShareLink: vi.fn(async (linkId, patch) => ({ link_id: linkId, ...patch })),
      revokeShareLink: vi.fn(async () => ({ revoked: true, link: { link_id: 'sl_1', state: 'revoked' } })),
      retryShareLink: vi.fn(async () => ({ revoked: true }))
    }
    const ipc = createKnowledgeIpc(() => client as never)
    expect(await ipc.handle('shareLinks.list', { visibility: 'public', state: 'active' })).toMatchObject({ ok: true, result: { links: [{ link_id: 'sl_1' }] } })
    expect(client.listShareLinks).toHaveBeenCalledWith(expect.objectContaining({ visibility: 'public', state: 'active' }))

    const missingVisibility = await ipc.handle('shareLinks.create', { resource_type: 'document', resource_id: 'res-1' })
    expect(missingVisibility).toMatchObject({ ok: false })
    const missingPrincipal = await ipc.handle('shareLinks.create', {
      resource_type: 'document', resource_id: 'res-1', visibility: 'internal', scope_type: 'selected', principals: []
    })
    expect(missingPrincipal).toMatchObject({ ok: false })
    const pub = await ipc.handle('shareLinks.create', {
      resource_type: 'webpage',
      resource_id: 'res-1',
      visibility: 'public',
      role: 'edit',
      allow_download: false,
      password: 'secret-pass',
      expires_at: '2099-01-01T00:00:00.000Z',
      label: '公开演示'
    })
    expect(pub).toMatchObject({ ok: true, result: { link: { link_id: 'sl_2' } } })
    expect(client.createShareLink).toHaveBeenCalledWith(expect.objectContaining({
      resource_type: 'webpage',
      resource_id: 'res-1',
      visibility: 'public',
      role: 'view',
      scope_type: 'public',
      principals: [],
      allow_download: false,
      password: 'secret-pass',
      label: '公开演示'
    }))
    const internal = await ipc.handle('shareLinks.create', {
      resource_type: 'document',
      resource_id: 'res-2',
      visibility: 'internal',
      scope_type: 'selected',
      principals: [{ type: 'user', id: 'user-1', label: '同事' }, { type: 'group', id: 'group-1' }]
    })
    expect(internal.ok).toBe(true)
    expect(client.createShareLink).toHaveBeenLastCalledWith(expect.objectContaining({
      visibility: 'internal', scope_type: 'selected', principals: [{ type: 'user', id: 'user-1', label: '同事' }, { type: 'group', id: 'group-1' }]
    }))

    expect(await ipc.handle('shareLinks.update', { linkId: 'sl_2', patch: { allow_download: true, expires_at: null, clear_password: true } })).toMatchObject({ ok: true })
    expect(client.updateShareLink).toHaveBeenCalledWith('sl_2', { allow_download: true, expires_at: null, clear_password: true })
    expect(await ipc.handle('shareLinks.revoke', { linkId: 'sl_1' })).toMatchObject({ ok: true, result: { revoked: true } })
    expect(client.revokeShareLink).toHaveBeenCalledWith('sl_1')
    expect(await ipc.handle('shareLinks.retry', { linkId: 'sl_1' })).toMatchObject({ ok: true })
    expect(await ipc.handle('shareLinks.get', { linkId: 'sl_1' })).toMatchObject({ ok: true, result: { link: { link_id: 'sl_1' } } })
  })

  it('lists V3 library items with model exclusion and records views', async () => {
    const client = {
      listLibraryItems: vi.fn(async () => ({ items: [
        { id: 'it-doc', resource_type: 'document', title: '文档' },
        { id: 'it-sem', resource_type: 'semantic_model', title: '语义模型' },
        { id: 'it-voice', resource_type: 'voice_model', title: '语音模型' }
      ], total: 3, has_more: false, scope: 'mine' })),
      recordLibraryView: vi.fn(async () => undefined)
    }
    const ipc = createKnowledgeIpc(() => client as never)
    expect(await ipc.handle('library.items', { scope: 'mine', limit: 50 })).toMatchObject({
      ok: true,
      result: { items: [{ id: 'it-doc' }], total: 3 }
    })
    expect(client.listLibraryItems).toHaveBeenCalledWith(expect.objectContaining({ scope: 'mine', limit: 50 }))
    expect(await ipc.handle('library.items', { scope: 'bad' })).toMatchObject({ ok: false })
    expect(await ipc.handle('library.view.record', { item_id: 'it-doc', resource_id: 'res-1' })).toMatchObject({ ok: true, result: { recorded: true } })
    expect(client.recordLibraryView).toHaveBeenCalledWith({ item_id: 'it-doc', resource_id: 'res-1' })
  })
})

describe('V3 knowledge client compatibility', () => {
  it('falls back to legacy knowledge items on 404 and calls V3 library and share endpoints', async () => {
    const calls: Array<{ url: string, method: string, body?: string }> = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        calls.push({ url, method: init?.method ?? 'GET', body: typeof init?.body === 'string' ? init.body : undefined })
        if (url.includes('/api/v1/library/items')) return jsonResponse({ detail: 'not found' }, 404)
        if (url.includes('/api/v1/knowledge/items')) return jsonResponse({ items: [{ id: 'legacy-1', title: '旧资料' }], total: 1 })
        if (url.includes('/api/v1/library/sets') && (init?.method ?? 'GET') === 'GET') return jsonResponse({ detail: 'not found' }, 404)
        if (url.includes('/api/v1/knowledge/spaces')) return jsonResponse({ spaces: [{ id: 'sp-1', name: '知识集', kind: 'team' }] })
        if (url.includes('/revoke')) return jsonResponse({ revoked: true })
        if (url.includes('/api/v1/share-links') && (init?.method ?? 'GET') === 'GET') return jsonResponse({ links: [{ link_id: 'sl_1', visibility: 'public' }], total: 1 })
        if (url.includes('/api/v1/share-links') && init?.method === 'POST') return jsonResponse({ link_id: 'sl_2', url: 'https://data.ecombus.net/s/new' }, 201)
        if (url.includes('/api/v1/share-links/') && init?.method === 'PATCH') return jsonResponse({ link: { link_id: 'sl_2', allow_download: false } })
        return jsonResponse({})
      })
    })
    const items = await client.listLibraryItems({ scope: 'mine', limit: 20 })
    expect(items).toMatchObject({ items: [{ id: 'legacy-1' }], legacy: true })
    expect(calls[0]?.url).toContain('/api/v1/library/items?scope=mine&limit=20')
    expect(calls[1]?.url).toContain('/api/v1/knowledge/items?limit=20')

    const sets = await client.listLibrarySets()
    expect(sets).toEqual([{ id: 'sp-1', name: '知识集', kind: 'team' }])
    await client.recordLibraryView({ item_id: 'legacy-1' })

    const links = await client.listShareLinks({ resource_id: 'res-1' })
    expect(links.links).toEqual([{ link_id: 'sl_1', visibility: 'public' }])
    const created = await client.createShareLink({ resource_type: 'document', resource_id: 'res-1', visibility: 'internal' })
    expect(created.link_id).toBe('sl_2')
    const updated = await client.updateShareLink('sl_2', { allow_download: false })
    expect(updated.allow_download).toBe(false)
    expect(await client.revokeShareLink('sl_2')).toEqual({ revoked: true })
  })
  it('reads ordinary library items and raw originals via V3 endpoints with legacy fallback', async () => {
    const calls: string[] = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input)
        calls.push(url)
        if (url === 'https://example.test/api/v1/library/items/item-1') return jsonResponse({ item: { id: 'item-1', title: '网页产物', resource_type: 'webpage' } })
        if (url === 'https://example.test/api/v1/library/items/item-1/raw') return new Response('HTMLRAW', { status: 200, headers: { 'content-type': 'text/html' } })
        if (url === 'https://example.test/api/v1/library/items/legacy-1') return jsonResponse({ detail: 'not found' }, 404)
        if (url === 'https://example.test/api/v1/knowledge/items/legacy-1') return jsonResponse({ id: 'legacy-1', title: '旧条目' })
        if (url === 'https://example.test/api/v1/library/items/legacy-1/raw') return jsonResponse({ detail: 'not found' }, 404)
        if (url === 'https://example.test/api/v1/knowledge/items/legacy-1/raw') return new Response('OLDRAW', { status: 200, headers: { 'content-type': 'text/plain' } })
        if (url.startsWith('https://example.test/api/v1/library/principals')) return jsonResponse({ items: [{ type: 'user', id: 'u-1', label: '林悦' }], total: 1, has_more: false })
        return jsonResponse({})
      })
    })
    expect(await client.getItem('item-1')).toMatchObject({ id: 'item-1', title: '网页产物' })
    expect(await client.getRaw('item-1')).toMatchObject({ kind: 'text', text: 'HTMLRAW' })
    expect(await client.getItem('legacy-1')).toMatchObject({ id: 'legacy-1', title: '旧条目' })
    expect(await client.getRaw('legacy-1')).toMatchObject({ kind: 'text', text: 'OLDRAW' })
    expect(await client.searchLibraryPrincipals({ q: '林', type: 'user', limit: 10 })).toEqual({
      items: [{ type: 'user', id: 'u-1', label: '林悦' }], total: 1
    })
    expect(calls).toEqual([
      'https://example.test/api/v1/library/items/item-1',
      'https://example.test/api/v1/library/items/item-1/raw',
      'https://example.test/api/v1/library/items/legacy-1',
      'https://example.test/api/v1/knowledge/items/legacy-1',
      'https://example.test/api/v1/library/items/legacy-1/raw',
      'https://example.test/api/v1/knowledge/items/legacy-1/raw',
      'https://example.test/api/v1/library/principals?q=%E6%9E%97&type=user&limit=10'
    ])
  })

  it('merges server pins across devices, normalizes item-shaped pins and forwards whole_set references', async () => {
    const root = await tempRoot()
    const pins = createLibraryPinStore({ storagePath: pinStoragePath(root) })
    await pins.set({ key: 'artifact:ta-local', kind: 'artifact', target_id: 'ta-local', title: '本地文件', local: true, pinned_at: '', order: 0 })
    const client = {
      listLibraryPins: vi.fn(async () => ({
        pins: [
          { key: 'item:it-cloud', kind: 'item', target_id: 'it-cloud', resource_id: 'res-cloud', title: '云端固定资料', subtitle: '平台资料', local: false, pinned_at: '2026-12-30T10:00:00Z', order: 0 }
        ],
        collapsed: false
      })),
      addLibraryPin: vi.fn(async () => ({})),
      removeLibraryPin: vi.fn(async () => undefined),
      updateLibraryPin: vi.fn(async () => ({})),
      addLibrarySetReferences: vi.fn(async () => ({ set_id: 'sp-1', whole_set: true, added: [], existing: ['it-cloud'], references: [{ item_id: 'it-cloud', resource_id: 'res-cloud' }], total: 1 }))
    }
    const ipc = createKnowledgeIpc(() => client as never, { pins })
    const list = await ipc.handle('pins.list', {})
    expect(list).toMatchObject({
      ok: true,
      result: {
        pins: [
          { key: 'item:it-cloud', title: '云端固定资料' },
          { key: 'artifact:ta-local', title: '本地文件' }
        ]
      }
    })
    await ipc.handle('pins.set', { pin: { key: 'space:sp-1', kind: 'space', target_id: 'sp-1', title: '合成知识集', local: false } })
    expect(client.addLibraryPin).toHaveBeenCalledWith({ item_id: 'set:sp-1', resource_id: 'sp-1', sort_order: 0 })
    await ipc.handle('pins.moveTop', { key: 'space:sp-1' })
    expect(client.updateLibraryPin).toHaveBeenCalledWith('set:sp-1', { sort_order: 0 })
    await ipc.handle('pins.remove', { key: 'space:sp-1' })
    expect(client.removeLibraryPin).toHaveBeenCalledWith('set:sp-1')

    expect(await ipc.handle('library.set.references', { setId: 'sp-1', itemIds: [] })).toMatchObject({ ok: false })
    expect(await ipc.handle('library.set.references', { setId: 'sp-1', itemIds: [], whole_set: true })).toMatchObject({ ok: true, result: { whole_set: true, total: 1 } })
    expect(client.addLibrarySetReferences).toHaveBeenCalledWith('sp-1', [], { wholeSet: true })
  })

  it('normalizes item-shaped server pins and sends whole_set flag in client requests', async () => {
    const calls: Array<{ url: string, body?: string }> = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input)
        calls.push({ url, body: typeof init?.body === 'string' ? init.body : undefined })
        if (url === 'https://example.test/api/v1/library/pins') {
          return jsonResponse({
            pins: [
              { id: 'it-1', item_id: 'it-1', resource_id: 'res-1', title: '退款手册', source_label: '平台资料', location_label: '云端', pinned: true, pin_order: 0 },
              { id: 'set:sp-9', item_id: 'set:sp-9', kind: 'knowledge_set', resource_type: 'knowledge_set', title: '运营知识集', pin_order: 1 }
            ],
            items: [], collapsed: true
          })
        }
        return jsonResponse({ set_id: 'sp-9', whole_set: true, added: [], existing: [], references: [], total: 0 }, 201)
      })
    })
    const pins = await client.listLibraryPins()
    expect(pins.collapsed).toBe(true)
    expect(pins.pins).toEqual([
      expect.objectContaining({ key: 'item:it-1', kind: 'item', target_id: 'it-1', resource_id: 'res-1', title: '退款手册', subtitle: '云端', local: false, order: 0 }),
      expect.objectContaining({ key: 'space:sp-9', kind: 'space', target_id: 'sp-9', title: '运营知识集', order: 1 })
    ])
    await client.addLibrarySetReferences('sp-9', [], { wholeSet: true })
    expect(JSON.parse(String(calls[1]?.body))).toEqual({ item_ids: [], whole_set: true })
  })

})
