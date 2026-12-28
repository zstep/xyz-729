import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createPengbaoKnowledgeClient,
  KnowledgeApiError,
  knowledgeErrorMessage
} from '../src/main/enterprise/knowledge'
import {
  createKnowledgePluginKeyStore,
  ensureKnowledgePluginKey,
  revokeKnowledgePluginKey
} from '../src/main/enterprise/knowledge-plugin-key'
import { createKnowledgeIpc } from '../src/main/shell/knowledge-ipc'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
}

function fakeSecretStore() {
  return {
    encrypt(value: string) { return Buffer.from(`enc:${value}`, 'utf8') },
    decrypt(value: Buffer) {
      const text = value.toString('utf8')
      if (!text.startsWith('enc:')) throw new Error('bad ciphertext')
      return text.slice(4)
    }
  }
}

describe('Pengbao knowledge client', () => {
  it('sends the current user bearer token and updates it after refresh', async () => {
    const calls: Array<{ url: string, auth: string | null, method: string }> = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test/',
      token: 'token-one',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers)
        calls.push({ url: String(input), auth: headers.get('authorization'), method: init?.method ?? 'GET' })
        return jsonResponse({ spaces: [{ id: 'sp-1', name: '空间', kind: 'personal' }] })
      })
    })
    const spaces = await client.listSpaces({ kind: 'personal', q: 'a b' })
    expect(spaces).toEqual([{ id: 'sp-1', name: '空间', kind: 'personal' }])
    expect(calls[0]).toEqual({
      url: 'https://example.test/api/v1/knowledge/spaces?kind=personal&q=a+b',
      auth: 'Bearer token-one',
      method: 'GET'
    })
    client.updateToken('token-two')
    await client.listSpaces()
    expect(calls[1]?.auth).toBe('Bearer token-two')

    const defaultOriginCalls: string[] = []
    const defaultClient = createPengbaoKnowledgeClient({
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL) => {
        defaultOriginCalls.push(String(input))
        return jsonResponse({ spaces: [] })
      })
    })
    await defaultClient.listSpaces()
    await defaultClient.listProjects()
    expect(defaultOriginCalls).toEqual([
      'https://data.ecombus.net/api/v1/knowledge/spaces',
      'https://data.ecombus.net/api/v1/projects'
    ])
  })

  it('maps errors to clear messages without echoing credentials', async () => {
    expect(knowledgeErrorMessage(401, '') ).toBe('鹏宝账号登录已失效，请重新登录后再试。')
    expect(knowledgeErrorMessage(403, JSON.stringify({ detail: 'forbidden' }))).toBe('forbidden')
    expect(knowledgeErrorMessage(422, JSON.stringify({ detail: { code: 'invalid_arguments', message: 'name is required' } })))
      .toContain('name is required')
    expect(knowledgeErrorMessage(502, 'Bearer secret-token pbk_abcdef')).not.toContain('secret-token')
    expect(knowledgeErrorMessage(502, 'Bearer secret-token pbk_abcdef')).not.toContain('pbk_abcdef')
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async () => jsonResponse({ detail: 'forbidden' }, 403))
    })
    await expect(client.listSpaces()).rejects.toMatchObject({ name: 'KnowledgeApiError', status: 403, message: 'forbidden' })
    await expect(createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: '   ',
      fetch: vi.fn()
    }).listSpaces()).rejects.toBeInstanceOf(KnowledgeApiError)
  })

  it('creates notes, uploads multipart files and reads raw content', async () => {
    const calls: Array<{ url: string, init?: RequestInit }> = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), init })
        if (String(input).includes('/raw')) {
          return new Response('PDFDATA', { status: 200, headers: { 'content-type': 'application/pdf' } })
        }
        return jsonResponse({ id: 'item-1', title: '标题', status: 'indexing' })
      })
    })
    await client.createItem('space-1', { title: '标题', content: '正文', resource_type: 'note' })
    expect(calls[0]?.url).toBe('https://example.test/api/v1/knowledge/spaces/space-1/items')
    expect(calls[0]?.init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({ title: '标题', content: '正文' })

    await client.uploadFile('space-1', {
      filename: '报告.pdf',
      contentType: 'application/pdf',
      title: '报告',
      description: '季度报告',
      bytes: new Uint8Array([1, 2, 3])
    })
    expect(calls[1]?.url).toBe('https://example.test/api/v1/knowledge/spaces/space-1/upload')
    const form = calls[1]?.init?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('title')).toBe('报告')
    expect(form.get('description')).toBe('季度报告')
    expect(form.get('file')).toBeInstanceOf(Blob)

    const raw = await client.getRaw('item-1')
    expect(raw).toEqual({
      item_id: 'item-1',
      contentType: 'application/pdf',
      kind: 'binary',
      base64: Buffer.from('PDFDATA').toString('base64'),
      size: 7
    })
  })

  it('issues, validates and revokes read-only plugin keys', async () => {
    const calls: string[] = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${String(input)}`)
        if (String(input).endsWith('/plugin-keys') && init?.method === 'POST') {
          return jsonResponse({ id: 'key-1', api_key: `pbk_${'a'.repeat(32)}`, key_prefix: `pbk_${'a'.repeat(7)}` }, 201)
        }
        if (String(input).endsWith('/plugin-keys') && (init?.method ?? 'GET') === 'GET') {
          return jsonResponse({ keys: [{ id: 'key-1', status: 'active' }] })
        }
        return new Response(null, { status: 204 })
      })
    })
    expect(await client.listPluginKeys()).toEqual([{ id: 'key-1', status: 'active' }])
    const created = await client.createPluginKey('dsh-weknora')
    expect(created.api_key).toMatch(/^pbk_/)
    await client.revokePluginKey('key-1')
    expect(calls).toEqual([
      'GET https://example.test/api/v1/knowledge/plugin-keys',
      'POST https://example.test/api/v1/knowledge/plugin-keys',
      'DELETE https://example.test/api/v1/knowledge/plugin-keys/key-1'
    ])
  })
})

describe('per-account knowledge plugin key lifecycle', () => {
  it('persists the key encrypted and ignores corrupt files', async () => {
    const root = await mkdtemp(join(tmpdir(), 'knowledge-key-store-'))
    roots.push(root)
    const path = join(root, 'knowledge-plugin-key.json')
    const store = createKnowledgePluginKeyStore(path, fakeSecretStore())
    expect(await store.load()).toBeUndefined()
    const stored = { keyId: 'key-1', keyPrefix: 'pbk_abcdef', apiKey: `pbk_${'b'.repeat(32)}` }
    await store.save(stored)
    expect(await store.load()).toEqual(stored)
    await writeFile(path, '{broken', 'utf8')
    expect(await store.load()).toBeUndefined()
    await store.clear()
    expect(await store.load()).toBeUndefined()
  })

  it('reuses an active stored key and rotates a revoked one', async () => {
    const root = await mkdtemp(join(tmpdir(), 'knowledge-key-lifecycle-'))
    roots.push(root)
    const store = createKnowledgePluginKeyStore(join(root, 'key.json'), fakeSecretStore())
    const key = { keyId: 'key-1', keyPrefix: 'pbk_old', apiKey: `pbk_${'c'.repeat(32)}` }
    await store.save(key)
    const reused = {
      listPluginKeys: vi.fn(async () => [{ id: 'key-1', status: 'active' }]),
      createPluginKey: vi.fn()
    }
    expect(await ensureKnowledgePluginKey({ store, client: reused as never })).toBe(key.apiKey)
    expect(reused.createPluginKey).not.toHaveBeenCalled()

    const rotated = {
      listPluginKeys: vi.fn(async () => [{ id: 'key-1', status: 'revoked', revoked_at: '2026-01-01T00:00:00Z' }]),
      createPluginKey: vi.fn(async () => ({ id: 'key-2', key_prefix: 'pbk_new', api_key: `pbk_${'d'.repeat(32)}` }))
    }
    expect(await ensureKnowledgePluginKey({ store, client: rotated as never })).toBe(`pbk_${'d'.repeat(32)}`)
    expect(rotated.createPluginKey).toHaveBeenCalledWith('dsh-weknora')
    expect(await store.load()).toMatchObject({ keyId: 'key-2' })
  })

  it('keeps the stored key when validation is offline and handles revoke failures', async () => {
    const root = await mkdtemp(join(tmpdir(), 'knowledge-key-offline-'))
    roots.push(root)
    const store = createKnowledgePluginKeyStore(join(root, 'key.json'), fakeSecretStore())
    const key = { keyId: 'key-3', keyPrefix: 'pbk_old', apiKey: `pbk_${'e'.repeat(32)}` }
    await store.save(key)
    const offline = {
      listPluginKeys: vi.fn(async () => { throw new KnowledgeApiError('无法连接鹏宝知识库服务，请检查网络后重试。') }),
      createPluginKey: vi.fn()
    }
    expect(await ensureKnowledgePluginKey({ store, client: offline as never })).toBe(key.apiKey)

    const revoke = vi.fn(async () => { throw new KnowledgeApiError('network') })
    await revokeKnowledgePluginKey({ store, client: { revokePluginKey: revoke } as never })
    expect(revoke).toHaveBeenCalledWith('key-3')
    expect(await store.load()).toBeUndefined()
  })
})

describe('knowledge IPC validation', () => {
  it('validates payloads before forwarding allowed actions', async () => {
    const client = {
      listSpaces: vi.fn(async () => [{ id: 'sp-1' }]),
      createSpace: vi.fn(async (payload: unknown) => ({ id: 'sp-2', payload })),
      createItem: vi.fn(async (spaceId: string, payload: unknown) => ({ id: 'it-1', spaceId, payload })),
      uploadFile: vi.fn(async (spaceId: string, payload: { bytes: Uint8Array }) => ({ id: 'it-2', spaceId, bytes: [...payload.bytes] })),
      deleteItem: vi.fn(async () => undefined),
      listProjects: vi.fn(async () => [{ id: 'p-1', name: '项目', slug: 'p1' }]),
      search: vi.fn(async (payload: unknown) => ({ hits: [payload] }))
    }
    const ipc = createKnowledgeIpc(() => client as never)
    expect(await ipc.handle('spaces.list', { kind: 'personal' })).toEqual({ ok: true, result: { spaces: [{ id: 'sp-1' }] } })
    expect(await ipc.handle('projects.list', {})).toEqual({ ok: true, result: { projects: [{ id: 'p-1', name: '项目', slug: 'p1' }] } })

    const missingProject = await ipc.handle('spaces.create', { name: '空间', kind: 'project' })
    expect(missingProject).toMatchObject({ ok: false })
    const created = await ipc.handle('spaces.create', { name: '空间', kind: 'team', team_id: 'sales' })
    expect(created.ok).toBe(true)
    expect(client.createSpace).toHaveBeenCalledWith({ name: '空间', kind: 'team', description: '', team_id: 'sales' })

    const missingTitle = await ipc.handle('items.create', { spaceId: 'sp-1', content: '正文' })
    expect(missingTitle).toMatchObject({ ok: false })
    const item = await ipc.handle('items.create', { spaceId: 'sp-1', title: '标题', content: '正文', resource_type: 'note' })
    expect(item).toMatchObject({ ok: true, result: { item: { id: 'it-1', spaceId: 'sp-1' } } })

    const badUpload = await ipc.handle('items.upload', { spaceId: 'sp-1', filename: 'a.pdf', dataBase64: '***' })
    expect(badUpload).toMatchObject({ ok: false })
    const uploaded = await ipc.handle('items.upload', {
      spaceId: 'sp-1',
      filename: 'a.pdf',
      contentType: 'application/pdf',
      dataBase64: Buffer.from([1, 2, 3]).toString('base64')
    })
    expect(uploaded).toMatchObject({ ok: true, result: { item: { id: 'it-2', spaceId: 'sp-1', bytes: [1, 2, 3] } } })

    await ipc.handle('items.delete', { itemId: 'it-1' })
    expect(client.deleteItem).toHaveBeenCalledWith('it-1')

    const invalidSearch = await ipc.handle('search', { query: '   ' })
    expect(invalidSearch).toMatchObject({ ok: false })
    const search = await ipc.handle('search', { query: '退款', mode: 'hybrid', space_ids: ['sp-1'], limit: 5 })
    expect(search.ok).toBe(true)

    expect(await ipc.handle('unknown.action', {})).toMatchObject({ ok: false })
    expect(await createKnowledgeIpc(() => undefined).handle('spaces.list', {})).toMatchObject({ ok: false })
  })
})
