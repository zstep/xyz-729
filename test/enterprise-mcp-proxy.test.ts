import { createServer, request as httpRequest, type IncomingMessage, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPengbaoGateway, type PengbaoGateway, type PengbaoGatewayOptions } from '../src/main/enterprise/gateway'
import { createMcpProxy } from '../src/main/enterprise/mcp-proxy'

const servers: Server[] = []
const proxies: Array<{ stop(): Promise<void> }> = []
const gateways: PengbaoGateway[] = []

afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.stop()))
  await Promise.all(proxies.splice(0).map(proxy => proxy.stop()))
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

async function gatewayWith(fetchImpl: typeof fetch, options: Partial<PengbaoGatewayOptions> = {}): Promise<PengbaoGateway> {
  const gateway = await startPengbaoGateway({
    jwt: 'private-jwt',
    fetch: fetchImpl,
    mcpUpstreamUrl: 'https://data.ecombus.net/mcp',
    ...options
  })
  gateways.push(gateway)
  return gateway
}

function request(url: string, options: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<{ status: number; body: string; headers: IncomingMessage['headers'] }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: options.method ?? 'GET', headers: options.headers }, res => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(Buffer.from(chunk)))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers }))
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(options.body)
  })
}

async function directProxy(options: Omit<Parameters<typeof createMcpProxy>[0], 'allowedAuthority'>) {
  let proxy!: ReturnType<typeof createMcpProxy>
  const server = createServer((req, res) => { void proxy.handle(req, res) })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('not listening')
  const authority = `127.0.0.1:${address.port}`
  proxy = createMcpProxy({ ...options, allowedAuthority: authority })
  proxies.push(proxy)
  return { proxy, authority, url: `http://${authority}` }
}

describe('Pengbao MCP proxy through the gateway', () => {
  it('proxies POST, GET and DELETE /mcp with the account JWT and lease capability token', async () => {
    const calls: Array<{ url: string; method?: string; auth?: string; headers?: Record<string, string>; body?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({
        url: String(input),
        method: init?.method,
        auth: init?.headers?.Authorization ?? init?.headers?.authorization,
        headers: init?.headers as Record<string, string>,
        body: init?.body ? Buffer.from(init.body).toString('utf8') : undefined
      })
      return new Response('event: message\ndata: {"ok":true}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 'session-1', 'x-secret': 'private-jwt' }
      })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createMcpLease()
    expect(lease.contractVersion).toBe(1)
    expect(lease.url).toBe(`${gateway.url}/mcp`)

    expect((await request(`${gateway.url}/mcp`, { method: 'POST', body: '{}' })).status).toBe(401)
    expect((await request(`${gateway.url}/mcp`, {
      method: 'POST', headers: { Authorization: 'Bearer wrong-token' }, body: '{}'
    })).status).toBe(401)
    // The legacy account chat capability token is not an MCP lease.
    expect((await request(`${gateway.url}/mcp`, {
      method: 'POST', headers: { Authorization: `Bearer ${gateway.capabilityToken}` }, body: '{}'
    })).status).toBe(401)
    expect(calls).toHaveLength(0)

    const posted = await request(`${gateway.url}/mcp?session=abc`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${lease.capabilityToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        'Mcp-Session-Id': 'client-session',
        'Mcp-Protocol-Version': '2026-07-28',
        'Last-Event-Id': '7',
        Cookie: 'local-secret=never-forwarded',
        'X-Untrusted': 'drop-me'
      },
      body: '{"jsonrpc":"2.0","id":1,"method":"initialize"}'
    })
    expect(posted.status).toBe(200)
    expect(posted.body).toBe('event: message\ndata: {"ok":true}\n\n')
    expect(posted.headers['content-type']).toBe('text/event-stream')
    expect(posted.headers['mcp-session-id']).toBe('session-1')
    expect(posted.headers['cache-control']).toBe('no-store')
    expect(posted.headers['x-secret']).toBeUndefined()
    expect(posted.body).not.toContain('private-jwt')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      url: 'https://data.ecombus.net/mcp?session=abc',
      method: 'POST',
      auth: 'Bearer private-jwt',
      body: '{"jsonrpc":"2.0","id":1,"method":"initialize"}'
    })
    expect(calls[0]!.headers).toMatchObject({
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-session-id': 'client-session',
      'mcp-protocol-version': '2026-07-28',
      'last-event-id': '7'
    })
    expect(calls[0]!.headers).not.toHaveProperty('cookie')
    expect(calls[0]!.headers).not.toHaveProperty('x-untrusted')
    expect(calls[0]!.headers).not.toHaveProperty('host')

    const got = await request(`${gateway.url}/mcp`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${lease.capabilityToken}`, Accept: 'text/event-stream' }
    })
    expect(got.status).toBe(200)
    expect(got.body).toContain('event: message')
    expect(calls[1]).toMatchObject({ url: 'https://data.ecombus.net/mcp', method: 'GET', auth: 'Bearer private-jwt' })

    const deleted = await request(`${gateway.url}/mcp`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${lease.capabilityToken}`, 'Mcp-Session-Id': 'client-session' }
    })
    expect(deleted.status).toBe(200)
    expect(calls[2]).toMatchObject({ url: 'https://data.ecombus.net/mcp', method: 'DELETE', auth: 'Bearer private-jwt' })

    lease.revoke()
    expect((await request(`${gateway.url}/mcp`, {
      method: 'POST', headers: { Authorization: `Bearer ${lease.capabilityToken}` }, body: '{}'
    })).status).toBe(401)
  })

  it('streams SSE responses without buffering', async () => {
    const encoder = new TextEncoder()
    let streamController!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({ start(controller) { streamController = controller } })
    const fakeFetch = (async () => new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 'sse-session' }
    })) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createMcpLease()

    const chunks: string[] = []
    let ended = false
    let firstResolve!: () => void
    const first = new Promise<void>(resolve => { firstResolve = resolve })
    const done = new Promise<void>((resolve, reject) => {
      const req = httpRequest(`${gateway.url}/mcp`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${lease.capabilityToken}`, Accept: 'text/event-stream' }
      }, res => {
        expect(res.statusCode).toBe(200)
        expect(res.headers['content-type']).toBe('text/event-stream')
        expect(res.headers['mcp-session-id']).toBe('sse-session')
        expect(res.headers['cache-control']).toBe('no-store')
        res.on('data', chunk => { chunks.push(Buffer.from(chunk).toString('utf8')); firstResolve() })
        res.on('end', () => { ended = true; resolve() })
        res.on('error', reject)
      })
      req.on('error', reject)
      req.end()
    })

    streamController.enqueue(encoder.encode('event: first\ndata: 1\n\n'))
    await Promise.race([
      first,
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('first SSE event was buffered')), 2000))
    ])
    expect(ended).toBe(false)
    streamController.enqueue(encoder.encode('event: second\ndata: 2\n\n'))
    streamController.close()
    await done
    expect(chunks.join('')).toBe('event: first\ndata: 1\n\nevent: second\ndata: 2\n\n')
  })

  it('keeps long-lived SSE streams open past the gateway idle socket timeout', async () => {
    const encoder = new TextEncoder()
    let streamController!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({ start(controller) { streamController = controller } })
    const gateway = await gatewayWith((async () => new Response(stream, {
      status: 200, headers: { 'content-type': 'text/event-stream' }
    })) as typeof fetch, { timeoutMs: 80 })
    const lease = gateway.createMcpLease()
    const chunks: string[] = []
    let firstResolve!: () => void
    const first = new Promise<void>(resolve => { firstResolve = resolve })
    const done = new Promise<void>((resolve, reject) => {
      const req = httpRequest(`${gateway.url}/mcp`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${lease.capabilityToken}`, Accept: 'text/event-stream' }
      }, res => {
        expect(res.statusCode).toBe(200)
        res.on('data', chunk => { chunks.push(Buffer.from(chunk).toString('utf8')); firstResolve() })
        res.on('end', resolve)
        res.on('error', reject)
      })
      req.on('error', reject)
      req.end()
    })
    streamController.enqueue(encoder.encode('event: first\ndata: 1\n\n'))
    await Promise.race([
      first,
      new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('first SSE event was buffered')), 2000))
    ])
    // Longer than the 80ms gateway socket timeout; the stream must stay open.
    await new Promise(resolve => setTimeout(resolve, 150))
    streamController.enqueue(encoder.encode('event: second\ndata: 2\n\n'))
    streamController.close()
    await done
    expect(chunks.join('')).toBe('event: first\ndata: 1\n\nevent: second\ndata: 2\n\n')
  })

  it('rejects browser headers, bad hosts, non-/mcp paths and oversized bodies', async () => {
    const fakeFetch = vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }))
    const gateway = await gatewayWith(fakeFetch as unknown as typeof fetch, { maxBodyBytes: 64 })
    const lease = gateway.createMcpLease()
    const auth = { Authorization: `Bearer ${lease.capabilityToken}` }

    for (const headers of [
      { Origin: 'https://evil.test' },
      { Origin: '' },
      { 'Sec-Fetch-Site': 'same-origin' },
      { 'Sec-Fetch-Mode': 'no-cors' },
      { Host: 'evil.test' },
      { Host: `localhost:${gateway.port}` }
    ] as Record<string, string>[]) {
      expect((await request(`${gateway.url}/mcp`, {
        method: 'POST', headers: { ...auth, 'content-type': 'application/json', ...headers }, body: '{}'
      })).status).toBe(403)
    }

    // Other gateway routes never reach the MCP proxy.
    expect((await request(`${gateway.url}/mcp/other`, {
      method: 'POST', headers: { Authorization: `Bearer ${gateway.capabilityToken}` }, body: '{}'
    })).status).toBe(404)
    expect((await request(`${gateway.url}/v1/models`, { headers: auth })).status).toBe(401)

    // Unsupported methods on /mcp are rejected by the MCP proxy with 404
    // instead of falling through to account-grant authentication (401).
    for (const method of ['PUT', 'PATCH', 'OPTIONS', 'HEAD']) {
      for (const headers of [auth, { Authorization: `Bearer ${gateway.capabilityToken}` }, {}]) {
        expect((await request(`${gateway.url}/mcp`, {
          method, headers, ...(method === 'HEAD' ? {} : { body: '{}' })
        })).status).toBe(404)
      }
    }
    expect((await request(`${gateway.url}/mcp?x=1`, { method: 'PUT', headers: auth, body: '{}' })).status).toBe(404)
    expect(fakeFetch).not.toHaveBeenCalled()

    const oversized = await request(`${gateway.url}/mcp`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ payload: 'x'.repeat(128) })
    })
    expect(oversized.status).toBe(413)
    expect(JSON.parse(oversized.body)).toEqual({ error: { message: expect.any(String), type: 'mcp_gateway_error' } })
    expect(fakeFetch).not.toHaveBeenCalled()

    const declaredOversized = await request(`${gateway.url}/mcp`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json', 'Content-Length': '1000' },
      body: '{}'
    })
    expect(declaredOversized.status).toBe(413)
    expect(fakeFetch).not.toHaveBeenCalled()

    expect((await request(`${gateway.url}/mcp`, {
      method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: '{}'
    })).status).toBe(200)
    expect(fakeFetch).toHaveBeenCalledOnce()
  })

  it('maps upstream failures to fixed 502 JSON without leaking the JWT or upstream bodies', async () => {
    let authSeen = ''
    const gateway = await gatewayWith((async (_url: any, init: any) => {
      authSeen = init?.headers?.Authorization
      return new Response('INTERNAL private-jwt upstream detail', {
        status: 500,
        headers: { 'content-type': 'text/plain', 'mcp-session-id': 'leak' }
      })
    }) as typeof fetch)
    const lease = gateway.createMcpLease()
    const response = await request(`${gateway.url}/mcp`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lease.capabilityToken}`, 'content-type': 'application/json' },
      body: '{}'
    })
    expect(response.status).toBe(502)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.headers['mcp-session-id']).toBeUndefined()
    expect(JSON.parse(response.body)).toEqual({ error: { message: expect.any(String), type: 'mcp_gateway_error' } })
    expect(response.body).not.toMatch(/private-jwt|INTERNAL|upstream detail/)
    expect(authSeen).toBe('Bearer private-jwt')

    const transportFailure = await gatewayWith((async () => { throw new Error('private-jwt socket failed') }) as typeof fetch)
    const secondLease = transportFailure.createMcpLease()
    const failed = await request(`${transportFailure.url}/mcp`, {
      method: 'GET', headers: { Authorization: `Bearer ${secondLease.capabilityToken}` }
    })
    expect(failed.status).toBe(502)
    expect(failed.body).not.toContain('private-jwt')
    expect(JSON.parse(failed.body)).toEqual({ error: { message: expect.any(String), type: 'mcp_gateway_error' } })
  })

  it('aborts the upstream request when the downstream client disconnects', async () => {
    const encoder = new TextEncoder()
    let upstreamSignal: AbortSignal | undefined
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(': ping\n\n')) }
    })
    const gateway = await gatewayWith((async (_url: any, init: any) => {
      upstreamSignal = init?.signal
      return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
    }) as typeof fetch)
    const lease = gateway.createMcpLease()

    await new Promise<void>((resolve, reject) => {
      const req = httpRequest(`${gateway.url}/mcp`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${lease.capabilityToken}` }
      }, res => {
        res.once('data', () => {
          res.destroy()
          req.destroy()
          resolve()
        })
        res.on('error', () => { /* Expected after a deliberate client disconnect. */ })
        res.resume()
      })
      req.on('error', () => { /* Expected after a deliberate client disconnect. */ })
      req.end()
    })
    await vi.waitFor(() => expect(upstreamSignal?.aborted).toBe(true), { timeout: 2000 })
  })
})

describe('createMcpProxy direct behavior', () => {
  it('returns 404 for non-/mcp targets and 401 when the JWT is unavailable', async () => {
    const fakeFetch = vi.fn(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }))
    const { proxy, url } = await directProxy({
      upstreamUrl: 'https://data.ecombus.net/mcp',
      getJwt: () => 'private-jwt',
      fetch: fakeFetch as unknown as typeof fetch
    })
    const lease = proxy.createLease()
    expect(lease.url).toBe(`${url}/mcp`)
    for (const [method, path] of [['POST', '/mcp/other'], ['GET', '/mcp/other'], ['GET', '/v1/models'], ['POST', '/v1/chat/completions'], ['PUT', '/mcp'], ['OPTIONS', '/mcp']] as const) {
      expect((await request(`${url}${path}`, {
        method, headers: { Authorization: `Bearer ${lease.capabilityToken}` }, ...(method === 'POST' || method === 'PUT' ? { body: '{}' } : {})
      })).status).toBe(404)
    }
    expect(fakeFetch).not.toHaveBeenCalled()

    const noJwt = await directProxy({
      upstreamUrl: 'https://data.ecombus.net/mcp',
      getJwt: () => undefined,
      fetch: fakeFetch as unknown as typeof fetch
    })
    const jwtlessLease = noJwt.proxy.createLease()
    expect((await request(`${noJwt.url}/mcp`, {
      method: 'POST', headers: { Authorization: `Bearer ${jwtlessLease.capabilityToken}` }, body: '{}'
    })).status).toBe(401)
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('caps active leases at 16, revokes leases on stop and aborts active requests', async () => {
    const encoder = new TextEncoder()
    let upstreamSignal: AbortSignal | undefined
    const stream = new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(encoder.encode(': ping\n\n')) }
    })
    const { proxy, url } = await directProxy({
      upstreamUrl: 'https://data.ecombus.net/mcp',
      getJwt: () => 'private-jwt',
      fetch: (async (_input: any, init: any) => {
        upstreamSignal = init?.signal
        return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
      }) as typeof fetch
    })
    const leases = Array.from({ length: 16 }, () => proxy.createLease())
    expect(() => proxy.createLease()).toThrow()
    leases[0]!.revoke()
    const replacement = proxy.createLease()
    expect(replacement.contractVersion).toBe(1)

    await new Promise<void>((resolve, reject) => {
      const req = httpRequest(`${url}/mcp`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${replacement.capabilityToken}` }
      }, res => {
        res.once('data', () => resolve())
        res.on('error', () => { /* Expected when the proxy stops. */ })
        res.resume()
      })
      req.on('error', () => { /* Expected when the proxy stops. */ })
      req.end()
    })
    const stopping = proxy.stop()
    await vi.waitFor(() => expect(upstreamSignal?.aborted).toBe(true), { timeout: 2000 })
    await stopping
    expect(() => proxy.createLease()).toThrow()
    expect((await request(`${url}/mcp`, {
      method: 'GET', headers: { Authorization: `Bearer ${replacement.capabilityToken}` }
    })).status).toBe(503)
  })

  it('times out an unresponsive upstream with a fixed 504 JSON error', async () => {
    const { proxy, url } = await directProxy({
      upstreamUrl: 'https://data.ecombus.net/mcp',
      getJwt: () => 'private-jwt',
      timeoutMs: 50,
      fetch: (async (_input: any, init: any) => new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
      })) as typeof fetch
    })
    const lease = proxy.createLease()
    const response = await request(`${url}/mcp`, {
      method: 'GET', headers: { Authorization: `Bearer ${lease.capabilityToken}` }
    })
    expect(response.status).toBe(504)
    expect(JSON.parse(response.body)).toEqual({ error: { message: expect.any(String), type: 'mcp_gateway_error' } })
  })

  it('rejects a non-fixed or non-absolute upstream URL at startup', () => {
    const base = { getJwt: () => 'private-jwt', fetch: vi.fn() as unknown as typeof fetch }
    for (const upstreamUrl of ['/mcp', 'data.ecombus.net/mcp', 'ftp://data.ecombus.net/mcp', 'https://user:pass@data.ecombus.net/mcp', 'https://data.ecombus.net/mcp?x=1', 'http://data.ecombus.net/mcp']) {
      expect(() => createMcpProxy({ ...base, upstreamUrl })).toThrow()
    }
    expect(() => createMcpProxy({ ...base, upstreamUrl: 'https://data.ecombus.net/mcp' })).not.toThrow()
  })
})
