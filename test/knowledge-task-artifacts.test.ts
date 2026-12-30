import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createTaskArtifactService,
  extractSessionArtifactPaths,
  isModelLikeItem
} from '../src/main/enterprise/task-artifacts'
import { createKnowledgeIpc } from '../src/main/shell/knowledge-ipc'
import { createPengbaoKnowledgeClient } from '../src/main/enterprise/knowledge'

const roots: string[] = []
afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

const TASK_TITLE = '将三星企业微信个人信息保护政策word转为html'

function event(seq: number, type: string, data: Record<string, unknown>, time = Date.now()) {
  return { type: 'event', event: { type, seq, time, data, surfaceOp: 'append' } }
}

function sessionRecords(imagePath: string) {
  const imagePayload = JSON.stringify({
    sha256: 'a'.repeat(64),
    asset_id: `sha256:${'a'.repeat(64)}`,
    workspace_path: imagePath,
    media_type: 'image/png',
    width: 32,
    height: 32,
    bytes: 4
  })
  return [
    event(1, 'deliverables/presented', {
      turn: 1,
      callId: 'call-present',
      files: [{ path: 'report.html', description: '企业微信个人信息保护政策报告' }]
    }),
    event(2, 'tool/call', {
      turn: 1,
      callId: 'call-write',
      name: 'write',
      arguments: JSON.stringify({ file_path: 'page.html', content: '<html><body>ok</body></html>' })
    }),
    event(3, 'tool/result', {
      turn: 1,
      message: {
        source: { callId: 'call-write' },
        isError: false,
        content: [{ type: 'tool-result', toolCallId: 'call-write', content: [{ type: 'text', text: 'Wrote page.html' }] }]
      }
    }),
    event(4, 'tool/call', { turn: 1, callId: 'call-fail', name: 'write', arguments: JSON.stringify({ file_path: 'ignored.html', content: 'x' }) }),
    event(5, 'tool/result', {
      turn: 1,
      message: { source: { callId: 'call-fail' }, isError: true, content: [{ type: 'tool-result', toolCallId: 'call-fail', content: [{ type: 'text', text: 'failed' }] }] }
    }),
    event(6, 'tool/call', { turn: 1, callId: 'call-img', name: 'image_generate', arguments: '{}' }),
    event(7, 'tool/result', {
      turn: 1,
      message: {
        source: { callId: 'call-img' },
        isError: false,
        content: [{ type: 'tool-result', toolCallId: 'call-img', content: [{ type: 'text', text: imagePayload }] }]
      }
    }),
    event(8, 'tool/call', { turn: 1, callId: 'call-bash', name: 'bash', arguments: JSON.stringify({ command: 'echo report.pdf' }) }),
    event(9, 'tool/result', {
      turn: 1,
      message: {
        source: { callId: 'call-bash' },
        isError: false,
        content: [{ type: 'tool-result', toolCallId: 'call-bash', content: [{ type: 'text', text: 'generated report.pdf' }] }]
      }
    })
  ]
}

function rpcResponse(body: Record<string, unknown>, value: unknown, status = 200): Response {
  return new Response(JSON.stringify({ rpcId: body.rpcId, result: { ok: true, value } }), {
    status,
    headers: { 'content-type': 'application/json' }
  })
}

async function setupFixture() {
  const root = await mkdtemp(join(tmpdir(), 'task-artifacts-'))
  roots.push(root)
  const workspace = join(root, 'workspace')
  await mkdir(join(workspace, '.workbuddy', 'generated-images'), { recursive: true })
  const html = '<!doctype html><html><body><h1>报告</h1></body></html>'
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47])
  const pdf = Buffer.from('%PDF-1.4\nhello')
  await writeFile(join(workspace, 'report.html'), html, 'utf8')
  await writeFile(join(workspace, 'page.html'), html, 'utf8')
  await writeFile(join(workspace, 'report.pdf'), pdf)
  await writeFile(join(workspace, '.workbuddy', 'generated-images', 'hash.png'), png)
  return { root, workspace, storagePath: join(root, 'task-artifacts.json'), html, png }
}

function harnessFetch(workspace: string, records: unknown[], calls: string[]) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    calls.push(`${url.pathname}:${JSON.stringify((body.payload as { args?: unknown })?.args)}`)
    if (url.pathname === '/api/session/list') {
      return rpcResponse(body, {
        items: [{
          sessionId: 'sess-1',
          updatedAt: 1_700_000_000_000,
          running: false,
          blank: false,
          cwd: workspace,
          projections: { kind: 'cached', asOfSeq: 9, values: { title: TASK_TITLE } }
        }]
      })
    }
    if (url.pathname === '/api/session/page') {
      return rpcResponse(body, { records, hasMore: false })
    }
    return new Response('not found', { status: 404 })
  }) as unknown as typeof fetch
}

describe('task artifact extraction and filtering', () => {
  it('extracts declared deliverables, fs writes and JSON result paths while skipping failed calls', async () => {
    const { workspace } = await setupFixture()
    const paths = extractSessionArtifactPaths(sessionRecords('.workbuddy/generated-images/hash.png'), workspace)
    expect(paths.map(entry => entry.path).sort()).toEqual([
      resolve(workspace, '.workbuddy/generated-images/hash.png'),
      resolve(workspace, 'page.html'),
      resolve(workspace, 'report.html'),
      resolve(workspace, 'report.pdf')
    ].sort())
    expect(paths.find(entry => entry.path.endsWith('report.html'))?.description).toBe('企业微信个人信息保护政策报告')
    expect(paths.some(entry => entry.path.endsWith('ignored.html'))).toBe(false)
  })

  it('filters semantic, voice and audio model records without hiding normal library items', () => {
    expect(isModelLikeItem({ resource_type: 'semantic_model' })).toBe(true)
    expect(isModelLikeItem({ resource_type: 'voice_model' })).toBe(true)
    expect(isModelLikeItem({ resource_type: 'audio-model' })).toBe(true)
    expect(isModelLikeItem({ resource_type: 'document', citation_type: 'semantic_model' })).toBe(true)
    expect(isModelLikeItem({ resource_type: 'document', metadata: { asset_kind: 'voice_model' } })).toBe(true)
    expect(isModelLikeItem({ resource_type: 'document', title: '退款手册' })).toBe(false)
    expect(isModelLikeItem({ resource_type: 'note' })).toBe(false)
  })
})

describe('local task artifact service (V3 local archive)', () => {
  it('archives locally without any network upload, then uploads only on explicit confirmation', async () => {
    const { root, workspace, storagePath, html, png } = await setupFixture()
    const records = sessionRecords('.workbuddy/generated-images/hash.png')
    const calls: string[] = []
    const ingestTaskArtifact = vi.fn(async (payload: Record<string, unknown>) => ({
      item: {
        id: `item-${String(payload.artifact_id)}`,
        item_id: `item-${String(payload.artifact_id)}`,
        space_id: 'space-1',
        resource_id: `res-${String(payload.artifact_id)}`,
        viewer_url: `https://data.ecombus.net/knowledge/preview/${String(payload.artifact_id)}`
      }
    }))
    const updateTaskArtifactSharing = vi.fn(async () => ({ item_id: 'updated' }))
    const client = { ingestTaskArtifact, updateTaskArtifactSharing }
    const openPath = vi.fn(async () => '')
    const revealPath = vi.fn()
    const service = createTaskArtifactService({
      storagePath,
      harnessUrl: () => 'http://127.0.0.1:4999',
      harnessCookie: () => 'dsh-auth=test',
      getClient: () => client as never,
      fetch: harnessFetch(workspace, records, calls),
      openPath,
      revealPath
    })

    // Starting the service and refreshing local sessions must never upload anything.
    service.start()
    const first = await service.list({ refresh: true })
    expect(ingestTaskArtifact).not.toHaveBeenCalled()
    expect(first.tasks).toHaveLength(1)
    expect(first.tasks[0]?.task_title).toBe(TASK_TITLE)
    expect(first.artifacts.map(item => item.filename).sort()).toEqual(['hash.png', 'page.html', 'report.html', 'report.pdf'].sort())
    const report = first.artifacts.find(item => item.filename === 'report.html')
    expect(report).toMatchObject({
      source: 'artifact',
      artifact_kind: 'html',
      resource_type: 'webpage',
      visibility: 'private',
      storage: 'local',
      sync_state: 'local'
    })
    expect(report?.sync_hint).toContain('本机归档')
    expect(first.artifacts.every(item => item.sync_state === 'local')).toBe(true)
    expect(calls.some(call => call.startsWith('/api/session/list'))).toBe(true)
    expect(calls.some(call => call.startsWith('/api/session/page'))).toBe(true)

    // Sharing a local-only artifact is rejected until explicit upload.
    await expect(service.updateSharing(report!.artifact_id, {
      visibility: 'shared',
      shares: [{ share_type: 'user', target_id: 'colleague-1' }]
    })).rejects.toMatchObject({ status: 428 })

    // Explicit confirmed upload sends V3 contract fields.
    const reportId = report!.artifact_id
    const uploaded = await service.upload(reportId)
    expect(ingestTaskArtifact).toHaveBeenCalledTimes(1)
    expect(ingestTaskArtifact).toHaveBeenCalledWith(expect.objectContaining({
      artifact_id: reportId,
      upload_confirmed: true,
      client: 'desktop',
      storage_location: 'cloud',
      artifact_name: 'report.html',
      visibility: 'private',
      shares: [],
      source: 'artifact',
      metadata: expect.objectContaining({ source: 'task_artifact', task_id: 'sess-1', task_title: TASK_TITLE })
    }))
    const reportAfter = uploaded.artifacts.find(item => item.artifact_id === reportId)
    expect(reportAfter).toMatchObject({
      sync_state: 'synced',
      storage: 'cloud',
      remote_item_id: `item-${reportId}`,
      remote_resource_id: `res-${reportId}`
    })
    expect(uploaded.artifacts.filter(item => item.sync_state === 'local').length).toBe(3)

    // Editing the local original marks the cloud version outdated without auto-uploading.
    await writeFile(resolve(workspace, 'report.html'), `${html}<!-- v2 -->`, 'utf8')
    const refreshed = await service.refresh()
    expect(ingestTaskArtifact).toHaveBeenCalledTimes(1)
    expect(refreshed.artifacts.find(item => item.artifact_id === reportId)).toMatchObject({ sync_state: 'outdated', storage: 'cloud' })
    const updated = await service.upload(reportId)
    expect(ingestTaskArtifact).toHaveBeenCalledTimes(2)
    expect(ingestTaskArtifact.mock.calls[1]?.[0]).toMatchObject({ artifact_id: reportId, upload_confirmed: true, artifact_name: 'report.html' })
    expect(updated.artifacts.find(item => item.artifact_id === reportId)).toMatchObject({ sync_state: 'synced' })

    // Sharing is an explicit platform update and is persisted.
    const shared = await service.updateSharing(reportId, {
      visibility: 'shared',
      shares: [{ share_type: 'user', target_id: 'colleague-1', label: '同事' }]
    })
    expect(updateTaskArtifactSharing).toHaveBeenCalledWith(reportId, expect.objectContaining({
      visibility: 'shared',
      shares: [{ share_type: 'user', target_id: 'colleague-1', label: '同事' }]
    }))
    const sharedRow = shared.artifacts.find(item => item.artifact_id === reportId)
    expect(sharedRow).toMatchObject({ visibility: 'shared', sharing_dirty: false })
    expect(sharedRow?.shares).toEqual([{ share_type: 'user', target_id: 'colleague-1', label: '同事' }])

    const htmlPreview = await service.readArtifact(reportId)
    expect(htmlPreview).toMatchObject({ kind: 'html', contentType: 'text/html' })
    expect(htmlPreview.text).toContain('<!-- v2 -->')
    const imageRow = updated.artifacts.find(item => item.filename === 'hash.png')!
    const imagePreview = await service.readArtifact(imageRow.artifact_id)
    expect(imagePreview).toMatchObject({ kind: 'image', contentType: 'image/png' })
    expect(Buffer.from(imagePreview.base64 || '', 'base64').equals(png)).toBe(true)
    const attachment = await service.readAttachment(reportId)
    expect(attachment).toMatchObject({ filename: 'report.html', mime_type: 'text/html' })
    expect(Buffer.from(attachment.data_base64, 'base64').toString('utf8')).toContain('<!-- v2 -->')
    expect(await service.openArtifact(reportId)).toEqual({ opened: true })
    expect(openPath).toHaveBeenCalledWith(resolve(workspace, 'report.html'))
    expect(await service.revealArtifact(reportId)).toEqual({ revealed: true })
    expect(revealPath).toHaveBeenCalledWith(resolve(workspace, 'report.html'))
    await expect(service.readArtifact('ta_missing')).rejects.toThrow('未找到该任务产物')

    const ledger = JSON.parse(await readFile(storagePath, 'utf8')) as { artifacts: Record<string, { sync_state: string, uploaded_fingerprint?: string }> }
    expect(Object.keys(ledger.artifacts).length).toBe(4)
    expect(ledger.artifacts[reportId]?.sync_state).toBe('synced')
    expect(typeof ledger.artifacts[reportId]?.uploaded_fingerprint).toBe('string')

    const reloadedService = createTaskArtifactService({
      storagePath,
      harnessUrl: () => undefined,
      harnessCookie: () => undefined,
      getClient: () => undefined
    })
    const reloaded = await reloadedService.list()
    expect(reloaded.artifacts).toHaveLength(4)
    expect(reloaded.artifacts.find(item => item.artifact_id === reportId)).toMatchObject({ sync_state: 'synced', visibility: 'shared', storage: 'cloud' })
    expect(reloaded.sync_available).toBe(false)
    expect(root).toBeTruthy()
    await service.stop()
  })

  it('migrates legacy auto-upload queues to local without sending any data', async () => {
    const { workspace, storagePath } = await setupFixture()
    const htmlPath = resolve(workspace, 'report.html')
    const stats = await import('node:fs/promises').then(fs => fs.stat(htmlPath))
    const legacy = {
      version: 1,
      sessions: {},
      artifacts: {
        ta_legacy: {
          artifact_id: 'ta_legacy',
          task_id: 'sess-1',
          session_id: 'sess-1',
          task_title: '旧任务',
          path: htmlPath,
          filename: 'report.html',
          title: 'report.html',
          resource_type: 'webpage',
          artifact_kind: 'html',
          mime_type: 'text/html',
          size: stats.size,
          fingerprint: `${stats.size}:${Math.trunc(stats.mtimeMs)}`,
          created_at: '2026-12-20T10:00:00Z',
          updated_at: '2026-12-20T10:00:00Z',
          source: 'artifact',
          sync_state: 'pending',
          sync_error: '平台任务产物接口尚未上线，已加入本地待同步队列',
          attempts: 3,
          visibility: 'private',
          shares: [],
          sharing_dirty: false,
          local_available: true,
          last_seen_at: '2026-12-20T10:00:00Z',
          session_updated_at: '2026-12-20T10:00:00Z'
        }
      }
    }
    await writeFile(storagePath, JSON.stringify(legacy), 'utf8')
    const ingestTaskArtifact = vi.fn(async () => ({ item: { id: 'it-1' } }))
    const calls: string[] = []
    const service = createTaskArtifactService({
      storagePath,
      harnessUrl: () => 'http://127.0.0.1:4999',
      harnessCookie: () => 'dsh-auth=test',
      getClient: () => ({ ingestTaskArtifact }) as never,
      fetch: harnessFetch(workspace, [], calls)
    })
    const snapshot = await service.list({ refresh: true })
    expect(ingestTaskArtifact).not.toHaveBeenCalled()
    expect(snapshot.artifacts.find(item => item.artifact_id === 'ta_legacy')).toMatchObject({ sync_state: 'local', storage: 'local' })
  })

  it('keeps failed explicit uploads retryable and reports missing local files', async () => {
    const { workspace, storagePath } = await setupFixture()
    const missingPath = join(workspace, 'removed.pdf')
    const records = [
      event(1, 'deliverables/presented', { turn: 1, callId: 'call-present', files: [{ path: 'removed.pdf' }] }),
      event(2, 'deliverables/presented', { turn: 1, callId: 'call-present-2', files: [{ path: 'report.html' }] })
    ]
    await writeFile(missingPath, '%PDF-1.4')
    const ingestTaskArtifact = vi.fn(async () => { throw Object.assign(new Error('网络错误'), { status: 503 }) })
    const service = createTaskArtifactService({
      storagePath,
      harnessUrl: () => 'http://127.0.0.1:4999',
      harnessCookie: () => 'dsh-auth=test',
      getClient: () => ({ ingestTaskArtifact }) as never,
      fetch: harnessFetch(workspace, records, [])
    })
    const first = await service.list({ refresh: true })
    expect(ingestTaskArtifact).not.toHaveBeenCalled()
    const localArtifact = first.artifacts.find(item => item.filename === 'removed.pdf')!
    expect(localArtifact.sync_state).toBe('local')
    await expect(service.upload(localArtifact.artifact_id)).rejects.toThrow('网络错误')
    expect(ingestTaskArtifact).toHaveBeenCalledTimes(1)
    const afterFailure = await service.list()
    expect(afterFailure.artifacts.find(item => item.artifact_id === localArtifact.artifact_id)).toMatchObject({ sync_state: 'failed', sync_error: '网络错误' })
    // Refreshing again must not retry automatically.
    await service.refresh()
    expect(ingestTaskArtifact).toHaveBeenCalledTimes(1)
    await rm(missingPath)
    const refreshed = await service.refresh()
    expect(refreshed.artifacts.find(item => item.filename === 'removed.pdf')?.local_available).toBe(false)
    expect(refreshed.summary.missing).toBe(1)
  })
})

describe('knowledge IPC task artifact actions', () => {
  it('exposes local artifact actions without a platform client and validates payloads', async () => {
    const artifacts = {
      list: vi.fn(async () => ({ tasks: [], artifacts: [], summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 }, sync_available: true })),
      readArtifact: vi.fn(async () => ({ artifact_id: 'ta_1', filename: 'a.html', contentType: 'text/html', kind: 'html', text: '<html></html>', size: 13 })),
      openArtifact: vi.fn(async () => ({ opened: true })),
      sync: vi.fn(async () => ({ tasks: [], artifacts: [], summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 }, sync_available: true })),
      updateSharing: vi.fn(async () => ({ tasks: [], artifacts: [], summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 }, sync_available: true })),
      start: vi.fn(),
      stop: vi.fn(async () => undefined),
      refresh: vi.fn(),
      listForTest: vi.fn()
    }
    const ipc = createKnowledgeIpc(() => undefined, { artifacts: artifacts as never })
    expect(await ipc.handle('artifacts.list', { refresh: true })).toMatchObject({ ok: true })
    expect(artifacts.list).toHaveBeenCalledWith({ refresh: true })
    expect(await ipc.handle('artifacts.read', {})).toMatchObject({ ok: false })
    expect(await ipc.handle('artifacts.read', { artifactId: 'ta_1' })).toMatchObject({ ok: true, result: { preview: { kind: 'html' } } })
    expect(await ipc.handle('artifacts.share', { artifactId: 'ta_1', visibility: 'invalid', shares: [] })).toMatchObject({ ok: false })
    expect(await ipc.handle('artifacts.share', { artifactId: 'ta_1', visibility: 'shared', shares: [{ share_type: 'user', target_id: '' }] })).toMatchObject({ ok: false })
    expect(await ipc.handle('artifacts.share', {
      artifactId: 'ta_1',
      visibility: 'shared',
      shares: [{ share_type: 'team', target_id: 'sales', label: '销售团队' }]
    })).toMatchObject({ ok: true })
    expect(artifacts.updateSharing).toHaveBeenCalledWith('ta_1', {
      visibility: 'shared',
      shares: [{ share_type: 'team', target_id: 'sales', label: '销售团队' }]
    })
    expect(await createKnowledgeIpc(() => undefined).handle('artifacts.list', {})).toMatchObject({
      ok: true,
      result: { tasks: [], artifacts: [], sync_available: false }
    })
  })

  it('removes semantic/voice/audio model items from platform item lists', async () => {
    const client = {
      listItems: vi.fn(async () => ({
        items: [
          { id: 'it-doc', resource_type: 'document', title: '政策文档' },
          { id: 'it-sem', resource_type: 'semantic_model', title: '语义模型' },
          { id: 'it-voice', resource_type: 'voice_model', title: '语音模型' },
          { id: 'it-audio', resource_type: 'audio_model', title: '音频模型' }
        ],
        total: 4
      }))
    }
    const ipc = createKnowledgeIpc(() => client as never)
    const result = await ipc.handle('items.list', { limit: 50 })
    expect(result).toMatchObject({ ok: true, result: { total: 1, items: [{ id: 'it-doc' }] } })
  })
})

describe('platform task artifact client contract', () => {
  it('uploads multipart task artifact fields and patches sharing', async () => {
    const calls: Array<{ url: string, method: string, body: unknown }> = []
    const client = createPengbaoKnowledgeClient({
      baseUrl: 'https://example.test',
      token: 'token',
      fetch: vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        calls.push({ url: String(input), method: init?.method ?? 'GET', body: init?.body })
        return new Response(JSON.stringify({ item: { id: 'it-1', item_id: 'it-1', space_id: 'sp-1', viewer_url: 'https://data.ecombus.net/k/item' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' }
        })
      })
    })
    const result = await client.ingestTaskArtifact({
      artifact_id: 'ta_123',
      task_id: 'sess-1',
      task_title: TASK_TITLE,
      filename: 'report.html',
      title: 'report.html',
      description: '报告说明',
      resource_type: 'webpage',
      artifact_kind: 'html',
      mime_type: 'text/html',
      source: 'artifact',
      visibility: 'private',
      shares: [{ share_type: 'user', target_id: 'colleague-1', label: '同事' }],
      sha256: 'b'.repeat(64),
      size: 4,
      created_at: '2026-12-30T09:00:00Z',
      updated_at: '2026-12-30T09:10:00Z',
      event_seq: 7,
      metadata: { source: 'task_artifact', task_id: 'sess-1' },
      bytes: new Uint8Array([1, 2, 3, 4])
    })
    expect(result.item?.id).toBe('it-1')
    expect(calls[0]).toMatchObject({ url: 'https://example.test/api/v1/knowledge/task-artifacts', method: 'POST' })
    const form = calls[0]?.body as FormData
    expect(form).toBeInstanceOf(FormData)
    expect(form.get('artifact_id')).toBe('ta_123')
    expect(form.get('task_id')).toBe('sess-1')
    expect(form.get('task_title')).toBe(TASK_TITLE)
    expect(form.get('resource_type')).toBe('webpage')
    expect(form.get('artifact_kind')).toBe('html')
    expect(form.get('visibility')).toBe('private')
    expect(JSON.parse(String(form.get('shares')))).toEqual([{ share_type: 'user', target_id: 'colleague-1', label: '同事' }])
    expect(JSON.parse(String(form.get('metadata')))).toEqual({ source: 'task_artifact', task_id: 'sess-1' })
    expect(form.get('event_seq')).toBe('7')
    expect(form.get('upload_confirmed')).toBe('true')
    expect(form.get('client')).toBe('desktop')
    expect(form.get('storage_location')).toBe('cloud')
    expect(form.get('file')).toBeInstanceOf(Blob)

    await client.updateTaskArtifactSharing('ta_123', {
      visibility: 'shared',
      shares: [{ share_type: 'team', target_id: 'sales' }],
      item_id: 'it-1'
    })
    expect(calls[1]).toMatchObject({
      url: 'https://example.test/api/v1/knowledge/task-artifacts/ta_123',
      method: 'PATCH'
    })
    expect(JSON.parse(String(calls[1]?.body))).toEqual({
      visibility: 'shared',
      shares: [{ share_type: 'team', target_id: 'sales' }],
      item_id: 'it-1'
    })
  })
})
