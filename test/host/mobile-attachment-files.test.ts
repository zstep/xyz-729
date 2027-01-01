import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject, type HostTarget } from '../../src/main/mobile/mobile-conversation'
import {
  MAX_MOBILE_ATTACHMENT_BYTES,
  MAX_MOBILE_FILE_BYTES,
  MAX_MOBILE_FRAME_BYTES,
  MAX_MOBILE_WINDOW_BYTES
} from '../../src/main/mobile/mobile-file-access'

function object(value: unknown): Record<string, unknown> {
  if (!isObject(value)) throw new Error('Missing object')
  return value
}

interface Peer {
  socket: WebSocket
  frames: Record<string, unknown>[]
}

class FakeRelay {
  readonly peers: Peer[] = []
  readonly server = new WebSocketServer({ host: '127.0.0.1', port: 0 })

  constructor() {
    this.server.on('connection', socket => {
      const peer = { socket, frames: [] as Record<string, unknown>[] }
      this.peers.push(peer)
      socket.on('message', data => {
        const frame = JSON.parse(data.toString()) as Record<string, unknown>
        peer.frames.push(frame)
        if (frame.type === 'ping') socket.send(JSON.stringify({ type: 'pong' }))
      })
    })
  }

  get current(): Peer {
    const peer = this.peers.at(-1)
    if (!peer) throw new Error('desktop has not connected')
    return peer
  }

  async next(after = 0): Promise<Peer> {
    await vi.waitFor(() => {
      if (this.peers.length <= after) throw new Error('desktop has not connected')
    }, { timeout: 5000, interval: 10 })
    const peer = this.peers[after]
    if (!peer) throw new Error('desktop has not connected')
    return peer
  }

  send(frame: object, peer = this.current): void {
    peer.socket.send(JSON.stringify(frame))
  }

  async frame(peer: Peer, predicate: (frame: Record<string, unknown>) => boolean, nth = 1): Promise<Record<string, unknown>> {
    const matches = () => peer.frames.filter(predicate)
    await vi.waitFor(() => {
      if (matches().length < nth) throw new Error('frame pending: ' + JSON.stringify(peer.frames))
    }, { timeout: 5000, interval: 10 })
    return matches()[nth - 1] ?? {}
  }

  async stop(): Promise<void> {
    for (const peer of this.peers) peer.socket.terminate()
    await new Promise<void>(resolve => this.server.close(() => resolve()))
  }
}

type HostResult =
  | { ok: true, value?: unknown }
  | { ok: false, error: { code: string, message?: string, details?: Record<string, unknown> } }

interface HostCall {
  method: string
  rpcId: unknown
  args: Record<string, unknown>
  cookie?: string
}

/** Minimal Host: records RPCs, returns JSON or Host-style multipart bytes. */
class FakeHost {
  readonly calls: HostCall[] = []
  readonly opens: Array<{ streamId: string, endpoint: string, args: unknown }> = []
  readonly sockets = new Set<WebSocket>()
  sessionList: Record<string, unknown>[] = []
  projections: (args: Record<string, unknown>) => HostResult = () => ({ ok: true, value: { asOfSeq: 1, values: {} } })
  attachment: (args: Record<string, unknown>) => HostResult = () => ({ ok: true, value: null })
  stat: (args: Record<string, unknown>) => HostResult = args => ({
    ok: true, value: { absolutePath: String(args.path), version: 'v1', bytes: 5 }
  })
  readBytes: (args: Record<string, unknown>) => HostResult = () => ({
    ok: true, value: { offset: 0, data: Buffer.from('hello').toString('base64'), eof: true, version: 'v1', bytes: 5 }
  })
  private readonly server = createServer((request, response) => {
    const chunks: Buffer[] = []
    request.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    request.on('end', () => { void this.handle(request, response, Buffer.concat(chunks).toString('utf8')) })
  })
  private readonly wss = new WebSocketServer({ noServer: true })
  origin = ''

  constructor() {
    this.server.on('upgrade', (request, socket, head) => {
      const path = new URL(request.url ?? '', 'http://localhost').pathname
      if (path !== '/api/remote.mux') { socket.destroy(); return }
      this.wss.handleUpgrade(request, socket, head, peer => this.wss.emit('connection', peer, request))
    })
    this.wss.on('connection', peer => {
      this.sockets.add(peer)
      peer.on('close', () => this.sockets.delete(peer))
      peer.on('message', data => {
        const frame = JSON.parse(data.toString()) as Record<string, unknown>
        if (frame.type === 'open' && typeof frame.endpoint === 'string') {
          const args = isObject(frame.payload) ? frame.payload.args : undefined
          this.opens.push({ streamId: String(frame.streamId), endpoint: frame.endpoint, args })
        }
      })
    })
  }

  private async handle(
    request: import('node:http').IncomingMessage,
    response: import('node:http').ServerResponse,
    text: string
  ): Promise<void> {
    const path = new URL(request.url ?? '', 'http://localhost').pathname
    if (request.method !== 'POST' || !path.startsWith('/api/')) {
      response.writeHead(404)
      response.end()
      return
    }
    const method = path.slice('/api/'.length)
    let body: unknown
    try { body = JSON.parse(text) } catch { response.writeHead(400); response.end(); return }
    if (!isObject(body)) { response.writeHead(400); response.end(); return }
    const args = isObject(body.payload) && isObject(body.payload.args) ? body.payload.args : {}
    this.calls.push({
      method, rpcId: body.rpcId, args,
      ...(typeof request.headers.cookie === 'string' ? { cookie: request.headers.cookie } : {})
    })
    let result: HostResult
    switch (method) {
      case 'session/list':
        result = { ok: true, value: { items: this.sessionList } }
        break
      case 'session/projections':
        result = this.projections(args)
        break
      case 'session/attachment':
        result = this.attachment(args)
        break
      case 'workspaceFiles/stat':
        result = this.stat(args)
        break
      case 'workspaceFiles/readBytes':
        result = this.readBytes(args)
        break
      default:
        result = { ok: true, value: null }
    }
    if (response.destroyed) return
    const value = result.ok ? result.value : undefined
    if (result.ok && isObject(value) && value.data instanceof Uint8Array) {
      const boundary = 'pengbao-test-boundary'
      const metadata = JSON.stringify({
        type: 'server-response',
        rpcId: body.rpcId,
        result: { ok: true, value: { ...value, data: null } },
        attachments: [{ path: ['data'], codec: 'bytes', part: 'bytes-0' }]
      })
      response.writeHead(200, { 'content-type': `multipart/form-data; boundary=${boundary}` })
      response.write(`--${boundary}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n${metadata}\r\n`)
      response.write(`--${boundary}\r\nContent-Disposition: form-data; name="bytes-0"; filename="bytes.bin"\r\nContent-Type: application/octet-stream\r\n\r\n`)
      response.write(Buffer.from(value.data))
      response.end(`\r\n--${boundary}--\r\n`)
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ type: 'server-response', rpcId: body.rpcId, result }))
  }

  async start(): Promise<HostTarget> {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject)
      this.server.listen(0, '127.0.0.1', () => resolve())
    })
    const address = this.server.address()
    if (typeof address !== 'object' || !address) throw new Error('missing host address')
    this.origin = `http://127.0.0.1:${address.port}`
    return { origin: this.origin, cookie: 'host-cookie' }
  }

  send(frame: object): void {
    for (const peer of this.sockets) peer.send(JSON.stringify(frame))
  }

  async stop(): Promise<void> {
    for (const peer of this.sockets) peer.terminate()
    this.wss.close()
    await new Promise<void>(resolve => this.server.close(() => resolve()))
  }
}

const cleanups: Array<() => Promise<void> | void> = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

const digest = 'a'.repeat(64)
const otherDigest = 'b'.repeat(64)
const imageRef = {
  attachmentId: `sha256:${digest}`,
  mediaType: 'image/png',
  bytes: 3,
  width: 1,
  height: 1,
  name: 'pixel.png'
}

async function setup() {
  const host = new FakeHost()
  const target = await host.start()
  cleanups.push(() => host.stop())
  const relay = new FakeRelay()
  await once(relay.server, 'listening')
  const address = relay.server.address()
  if (typeof address !== 'object' || !address) throw new Error('missing relay')
  const root = await mkdtemp(join(tmpdir(), 'pengbao-mobile-files-'))
  const dshHome = join(root, 'harness')
  const workspace = join(root, 'workspace')
  await mkdir(join(workspace, 'docs'), { recursive: true })
  const account = new AccountRelay({
    directory: join(root, 'mobile'), onChange: () => {},
    connect: url => {
      expect(url.href).toBe('wss://pengbao.ecombus.net/api/v1/desktop/relay')
      return new WebSocket(`ws://127.0.0.1:${address.port}`)
    }
  })
  cleanups.push(async () => {
    account.stop()
    await relay.stop()
    await rm(root, { recursive: true, force: true })
  })
  account.update({ token: 'access-token', accountId: 'account-a' })
  account.setHost({ ...target, home: dshHome })
  const peer = await relay.next()
  const hello = await relay.frame(peer, frame => frame.type === 'hello')
  relay.send({ type: 'ready', device_id: hello.device_id })
  const session = randomUUID()
  relay.send({ type: 'connect', session_id: session })
  await relay.frame(peer, frame => frame.type === 'accept' && frame.session_id === session)
  relay.send({ type: 'connected', session_id: session })
  await vi.waitFor(() => expect(account.connected).toBe(true))
  let seq = 0
  const data = (payload: object) => relay.send({ type: 'data', session_id: session, seq: ++seq, payload })
  const replies = () => peer.frames.filter(frame => frame.type === 'data').map(frame => object(frame.payload))
  const frames = () => peer.frames.filter(frame => frame.type === 'data')
  const request = async (method: string, args: object, rpcId = randomUUID()) => {
    data({ type: 'client-request', method, rpcId, payload: { args } })
    await vi.waitFor(() => expect(replies().find(row => row.rpcId === rpcId)).toBeDefined(), { timeout: 5000 })
    return object(replies().find(row => row.rpcId === rpcId))
  }
  const result = async (method: string, args: object) => object(object(await request(method, args)).result)
  const items = (streamId: string) => replies()
    .filter(row => row.streamId === streamId && row.type === 'item')
    .map(row => object(row.value))
  const openEvents = async () => {
    data({ type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } })
    await vi.waitFor(() => expect(host.opens.some(open => open.streamId === 'events')).toBe(true))
    host.send({ type: 'item', streamId: 'events', value: { type: 'ready', clientId: 'client-1', host: { home: '/secret/os-home' } } })
    await vi.waitFor(() => expect(items('events').some(value => value.type === 'ready')).toBe(true))
  }
  const openFollow = async (streamId: string, sessionId: string) => {
    data({
      type: 'open', endpoint: 'session/follow', streamId,
      payload: { args: { request: { address: { kind: 'session', sessionId }, assistantStream: true } } }
    })
    await vi.waitFor(() => expect(host.opens.some(open => open.streamId === streamId)).toBe(true))
  }
  host.sessionList = [
    { sessionId: 's-main', updatedAt: 1, cwd: workspace, projections: { values: {} } },
    { sessionId: 's-other', updatedAt: 1, cwd: join(root, 'other-workspace'), projections: { values: {} } },
    { sessionId: 's-sub', origin: 'subagent', parentSessionId: 's-main', cwd: workspace }
  ]
  return {
    host, relay, account, peer, session, data, replies, frames, request, result, items,
    openEvents, openFollow, root, dshHome, workspace
  }
}

describe('mobile attachment and file access over the account relay', () => {
  it('forwards a visible session attachment and keeps the Host reference exact', async () => {
    const ctx = await setup()
    const { host, result } = ctx
    await ctx.openEvents()
    expect(await result('session/list', {})).toMatchObject({ ok: true })
    host.attachment = args => {
      expect(args).toEqual({ request: { sessionId: 's-main', attachment: imageRef } })
      return { ok: true, value: { attachment: imageRef, data: Buffer.from([1, 2, 3]).toString('base64') } }
    }
    const response = await result('session/attachment', {
      request: { sessionId: 's-main', attachment: imageRef }
    })
    expect(response).toEqual({
      ok: true,
      value: { attachment: imageRef, data: Buffer.from([1, 2, 3]).toString('base64') }
    })
    expect(host.calls.find(call => call.method === 'session/attachment')).toMatchObject({ cookie: 'host-cookie' })
  })

  it('forwards the legacy attachmentId fallback shape for older Hosts', async () => {
    const ctx = await setup()
    const { host, result } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const id = `sha256:${digest}`
    host.attachment = args => {
      expect(args).toEqual({ request: { sessionId: 's-main', attachmentId: id } })
      return { ok: true, value: { attachment: { ...imageRef, attachmentId: id }, data: 'AQID' } }
    }
    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachmentId: id }
    })).toMatchObject({ ok: true, value: { data: 'AQID' } })
  })

  it('rejects malformed, unknown and subagent attachment requests before calling the Host', async () => {
    const ctx = await setup()
    const { host, result } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const invalid: object[] = [
      { request: { sessionId: 's-main', attachment: imageRef }, extra: true },
      { request: { sessionId: 's-main', attachmentId: 'sha256:' + digest, attachment: imageRef } },
      { request: { sessionId: 's-main' } },
      { request: { sessionId: 's-main', attachmentId: '../etc/passwd' } },
      { request: { sessionId: 's-main', attachment: { ...imageRef, attachmentId: '../../etc/passwd' } } },
      { request: { sessionId: 's-main', attachment: { ...imageRef, surprise: true } } },
      { request: { sessionId: 's-unknown', attachment: imageRef } },
      { request: { sessionId: 's-sub', attachment: imageRef } },
      { request: { sessionId: 's-main', attachment: { ...imageRef, bytes: -1 } } }
    ]
    for (const args of invalid) {
      expect(await result('session/attachment', args), JSON.stringify(args)).toMatchObject({
        ok: false, error: { code: 'METHOD_NOT_ALLOWED' }
      })
    }
    expect(host.calls.filter(call => call.method === 'session/attachment')).toHaveLength(0)
    expect(await result('session/list', {})).toMatchObject({ ok: true })
  })

  it('enforces attachment size limits before and after the Host response without dropping the link', async () => {
    const ctx = await setup()
    const { host, result, frames } = ctx
    await ctx.openEvents()
    await result('session/list', {})

    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachment: { ...imageRef, bytes: MAX_MOBILE_ATTACHMENT_BYTES + 1 } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })
    expect(host.calls.filter(call => call.method === 'session/attachment')).toHaveLength(0)

    host.attachment = () => ({
      ok: true,
      value: { attachment: imageRef, data: Buffer.alloc(MAX_MOBILE_ATTACHMENT_BYTES + 1, 7).toString('base64') }
    })
    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachment: imageRef }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })

    const exact = Buffer.alloc(MAX_MOBILE_ATTACHMENT_BYTES, 9)
    host.attachment = () => ({ ok: true, value: { attachment: imageRef, data: exact.toString('base64') } })
    const accepted = await result('session/attachment', {
      request: { sessionId: 's-main', attachment: imageRef }
    })
    expect(accepted.ok).toBe(true)
    expect(Buffer.from(String(object(accepted.value).data), 'base64').byteLength).toBe(MAX_MOBILE_ATTACHMENT_BYTES)
    expect(frames().every(frame => Buffer.byteLength(JSON.stringify(frame)) <= MAX_MOBILE_FRAME_BYTES)).toBe(true)
    expect(ctx.account.connected).toBe(true)
  })

  it('passes Host attachment failures through with their code', async () => {
    const ctx = await setup()
    const { host, result } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    host.attachment = () => ({
      ok: false, error: { code: 'session/attachment-invalid', message: 'Attachment object is missing.', details: { reason: 'ATTACHMENT_NOT_FOUND' } }
    })
    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachment: imageRef }
    })).toEqual({
      ok: false, error: { code: 'session/attachment-invalid', message: 'Attachment object is missing.', details: { reason: 'ATTACHMENT_NOT_FOUND' } }
    })
  })

  it('limits attachments to those visible in the addressed session once history is delivered', async () => {
    const ctx = await setup()
    const { host, result, items, openFollow } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    await openFollow('chat', 's-main')
    host.send({
      type: 'item', streamId: 'chat',
      value: {
        type: 'snapshot', cursor: 1, hasMore: false,
        records: [{
          type: 'event',
          event: {
            type: 'user/message', seq: 0, time: 1,
            data: { id: 'm1', role: 'user', content: [{ type: 'image', attachment: imageRef }], source: { kind: 'user' } }
          }
        }]
      }
    })
    await vi.waitFor(() => expect(items('chat').some(value => value.type === 'snapshot')).toBe(true))
    host.attachment = () => ({ ok: true, value: { attachment: imageRef, data: 'AQID' } })
    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachment: imageRef }
    })).toMatchObject({ ok: true, value: { data: 'AQID' } })
    const callsAfterAllowed = host.calls.filter(call => call.method === 'session/attachment').length
    expect(await result('session/attachment', {
      request: { sessionId: 's-main', attachment: { ...imageRef, attachmentId: `sha256:${otherDigest}` } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
    expect(await result('session/attachment', {
      request: { sessionId: 's-other', attachment: imageRef }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
    expect(host.calls.filter(call => call.method === 'session/attachment')).toHaveLength(callsAfterAllowed)
  })

  it('serves workspace stat and readBytes with normalized paths and a clamped window', async () => {
    const ctx = await setup()
    const { host, result, workspace } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const report = join(workspace, 'docs', 'report.pdf')
    host.stat = args => {
      expect(args).toEqual({ workspaceFileScopeId: 's-main', path: report })
      return { ok: true, value: { absolutePath: report, version: 'v1', bytes: 5 } }
    }
    expect(await result('workspaceFiles/stat', {
      workspaceFileScopeId: 's-main', path: 'docs/report.pdf'
    })).toEqual({
      ok: true,
      value: { absolutePath: report, version: 'v1', bytes: 5 }
    })

    host.readBytes = args => {
      expect(args).toEqual({
        workspaceFileScopeId: 's-main', path: report,
        options: { range: { offset: 0, length: MAX_MOBILE_WINDOW_BYTES } }
      })
      return {
        ok: true,
        value: { offset: 0, data: Buffer.from('hello').toString('base64'), eof: true, absolutePath: report, version: 'v1', bytes: 5 }
      }
    }
    expect(await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main',
      path: report,
      options: { range: { offset: 0, length: 1024 * 1024 } }
    })).toEqual({
      ok: true,
      value: { offset: 0, data: Buffer.from('hello').toString('base64'), eof: true, absolutePath: report, version: 'v1', bytes: 5 }
    })
  })

  it('decodes Host multipart readBytes into base64 within the 1 MiB frame budget', async () => {
    const ctx = await setup()
    const { host, result, frames, workspace } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const big = join(workspace, 'big.bin')
    const bytes = new Uint8Array(MAX_MOBILE_WINDOW_BYTES).fill(0x61)
    host.readBytes = args => {
      const range = object(object(args.options).range)
      expect(args).toEqual({
        workspaceFileScopeId: 's-main', path: big,
        options: { range: { offset: 0, length: MAX_MOBILE_WINDOW_BYTES } }
      })
      expect(range.offset).toBe(0)
      return {
        ok: true,
        value: { offset: 0, data: bytes, eof: false, absolutePath: big, version: 'v2', bytes: bytes.byteLength * 2 }
      }
    }
    const response = await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main',
      path: 'big.bin',
      options: { range: { offset: 0, length: 1024 * 1024 } }
    })
    expect(response).toMatchObject({
      ok: true,
      value: { offset: 0, eof: false, absolutePath: big, version: 'v2', bytes: bytes.byteLength * 2 }
    })
    const value = object(response.value)
    expect(typeof value.data).toBe('string')
    expect(Buffer.from(String(value.data), 'base64').equals(Buffer.from(bytes))).toBe(true)
    expect(frames().every(frame => Buffer.byteLength(JSON.stringify(frame)) <= MAX_MOBILE_FRAME_BYTES)).toBe(true)
    expect(ctx.account.connected).toBe(true)
  })

  it('refuses traversal, foreign paths, sibling workspaces and symlink escapes before returning bytes', async () => {
    const ctx = await setup()
    const { host, result, workspace, root, dshHome } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const outside = [
      '../../etc/passwd',
      'docs/../../outside.txt',
      '/etc/passwd',
      join(root, 'other-workspace', 'secret.txt'),
      'docs\\..\\..\\secret.txt',
      'docs/with\0nul',
      'a'.repeat(4097),
      'C:\\Windows\\win.ini'
    ]
    for (const method of ['workspaceFiles/stat', 'workspaceFiles/readBytes'] as const) {
      for (const path of outside) {
        expect(await result(method, {
          workspaceFileScopeId: 's-main', path,
          ...(method === 'workspaceFiles/readBytes' ? { options: { range: { offset: 0, length: 32 } } } : {})
        }), `${method} ${path}`).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
      }
    }
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-unknown', path: 'docs/report.pdf' }))
      .toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-sub', path: 'docs/report.pdf' }))
      .toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    expect(await result('workspaceFiles/stat', {
      workspaceFileScopeId: 's-main', path: join(dshHome, 'attachments', 'v1', 'files', '..', 'objects', 'ab', digest)
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
    expect(host.calls.filter(call => call.method.startsWith('workspaceFiles/'))).toHaveLength(0)

    // A Host-resolved symlink target outside the workspace must not leak bytes.
    const link = join(workspace, 'docs', 'link.txt')
    host.stat = () => ({ ok: true, value: { absolutePath: '/etc/passwd', version: 'v1', bytes: 10 } })
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: link }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
    host.readBytes = () => ({
      ok: true,
      value: { offset: 0, data: Buffer.from('root:x:0:0').toString('base64'), eof: true, absolutePath: '/etc/passwd', version: 'v1', bytes: 10 }
    })
    expect(await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main', path: link, options: { range: { offset: 0, length: 10 } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
  })

  it('serves attachments under DSH_HOME, advertises the configured home and confines lookups to it', async () => {
    const ctx = await setup()
    const { host, result, items, dshHome, root } = ctx
    await ctx.openEvents()
    expect(items('events')[0]).toEqual({ type: 'ready', clientId: 'client-1', host: { home: dshHome } })
    expect(JSON.stringify(items('events')[0])).not.toContain('/secret/os-home')
    await result('session/list', {})

    const attachmentPath = join(dshHome, 'attachments', 'v1', 'files', digest.slice(0, 2), digest, 'report.txt')
    host.stat = args => {
      expect(args.path).toBe(attachmentPath)
      return { ok: true, value: { absolutePath: attachmentPath, version: 'v1', bytes: 12 } }
    }
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: attachmentPath }))
      .toMatchObject({ ok: true, value: { absolutePath: attachmentPath, version: 'v1', bytes: 12 } })

    const objectPath = join(dshHome, 'attachments', 'v1', 'objects', digest.slice(0, 2), digest)
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: objectPath }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
    expect(await result('workspaceFiles/stat', {
      workspaceFileScopeId: 's-main', path: join(root, 'harness', 'credentials.json')
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })

    // Once history is delivered, attachment paths must name a file attachment seen in that session.
    await ctx.openFollow('chat', 's-main')
    host.send({
      type: 'item', streamId: 'chat',
      value: {
        type: 'snapshot', cursor: 1, hasMore: false,
        records: [{
          type: 'event',
          event: {
            type: 'user/message', seq: 0, time: 1,
            data: {
              id: 'm1', role: 'user',
              content: [{ type: 'file', attachment: { attachmentId: `sha256:${digest}`, name: 'report.txt', bytes: 12 } }],
              source: { kind: 'user' }
            }
          }
        }]
      }
    })
    await vi.waitFor(() => expect(items('chat').some(value => value.type === 'snapshot')).toBe(true))
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: attachmentPath }))
      .toMatchObject({ ok: true, value: { absolutePath: attachmentPath } })
    const otherPath = join(dshHome, 'attachments', 'v1', 'files', otherDigest.slice(0, 2), otherDigest, 'report.txt')
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: otherPath }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })
  })

  it('caps file sizes and offsets and passes Host workspace errors through', async () => {
    const ctx = await setup()
    const { host, result, workspace } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const report = join(workspace, 'docs', 'report.pdf')
    host.stat = () => ({ ok: true, value: { absolutePath: report, version: 'v1', bytes: MAX_MOBILE_FILE_BYTES + 1 } })
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: 'docs/report.pdf' }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })

    host.stat = () => ({ ok: false, error: { code: 'workspace-file/not-found', message: 'no entry', details: {} } })
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: 'docs/missing.pdf' }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-found' } })

    const before = host.calls.filter(call => call.method === 'workspaceFiles/readBytes').length
    expect(await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main', path: 'docs/report.pdf',
      options: { range: { offset: MAX_MOBILE_FILE_BYTES + 1, length: 10 } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })
    expect(host.calls.filter(call => call.method === 'workspaceFiles/readBytes')).toHaveLength(before)

    host.readBytes = () => ({
      ok: true,
      value: { offset: 0, data: Buffer.alloc(MAX_MOBILE_WINDOW_BYTES + 1).toString('base64'), eof: true, absolutePath: report, version: 'v1' }
    })
    expect(await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main', path: 'docs/report.pdf', options: { range: { offset: 0, length: 1024 } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })

    host.readBytes = () => ({
      ok: true,
      value: { offset: 0, data: new Uint8Array(MAX_MOBILE_WINDOW_BYTES + 1), eof: true, absolutePath: report, version: 'v1' }
    })
    expect(await result('workspaceFiles/readBytes', {
      workspaceFileScopeId: 's-main', path: 'docs/report.pdf', options: { range: { offset: 0, length: 1024 } }
    })).toMatchObject({ ok: false, error: { code: 'workspace-file/too-large' } })
    expect(ctx.account.connected).toBe(true)
  })

  it('resolves a session root through projections when the list item has no cwd', async () => {
    const ctx = await setup()
    const { host, result, workspace } = ctx
    await ctx.openEvents()
    host.sessionList = [{ sessionId: 's-main', updatedAt: 1, projections: { values: {} } }]
    await result('session/list', {})
    host.projections = args => {
      expect(args).toEqual({ request: { sessionId: 's-main' } })
      return { ok: true, value: { asOfSeq: 1, values: { workingDirectory: workspace } } }
    }
    const report = join(workspace, 'docs', 'report.pdf')
    host.stat = args => {
      expect(args).toEqual({ workspaceFileScopeId: 's-main', path: report })
      return { ok: true, value: { absolutePath: report, version: 'v1', bytes: 5 } }
    }
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: 'docs/report.pdf' }))
      .toMatchObject({ ok: true, value: { absolutePath: report } })
    expect(host.calls.map(call => call.method)).toEqual(['session/list', 'session/projections', 'workspaceFiles/stat'])
  })

  it('accepts the realpath spelling of a symlinked workspace root', async () => {
    const ctx = await setup()
    const { host, result, workspace } = ctx
    await ctx.openEvents()
    await result('session/list', {})
    const resolved = await realpath(workspace)
    const report = join(resolved, 'docs', 'report.pdf')
    host.stat = () => ({ ok: true, value: { absolutePath: report, version: 'v1', bytes: 5 } })
    expect(await result('workspaceFiles/stat', { workspaceFileScopeId: 's-main', path: 'docs/report.pdf' }))
      .toMatchObject({ ok: true, value: { absolutePath: report } })
  })
})
