import { createServer, request as httpRequest, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPengbaoGateway, type PengbaoGateway, type PengbaoGatewayOptions } from '../src/main/enterprise/gateway'
import { createWebSearchProxy } from '../src/main/enterprise/web-search-proxy'

const servers: Server[] = []
const gateways: PengbaoGateway[] = []

afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.stop()))
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

async function gatewayWith(fetchImpl: typeof fetch, options: Partial<PengbaoGatewayOptions> = {}): Promise<PengbaoGateway> {
  const gateway = await startPengbaoGateway({
    jwt: 'private-account-jwt',
    fetch: fetchImpl,
    webSearchUpstreamUrl: 'https://pengbao.example/api/desktop/web-search',
    ...options
  })
  gateways.push(gateway)
  return gateway
}

function request(url: string, options: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<{ status: number; body: string; headers: Record<string, string | string[] | undefined> }> {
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

describe('Pengbao web search proxy', () => {
  it('proxies status, search and fetch with the account JWT behind a loopback lease', async () => {
    const calls: Array<{ url: string; method?: string; auth?: string; headers?: Record<string, string>; body?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({
        url: String(input), method: init?.method,
        auth: init?.headers?.Authorization ?? init?.headers?.authorization,
        headers: init?.headers as Record<string, string>,
        body: init?.body ? Buffer.from(init.body).toString('utf8') : undefined
      })
      if (String(input).includes('/status')) {
        return Response.json({ enabled: true, engine: 'tavily', available: true, resultCount: 5, fetchEngine: 'jina' }, { headers: { 'x-secret': 'private-account-jwt' } })
      }
      if (String(input).endsWith('/search')) {
        return Response.json({ results: [{ url: 'https://example.com', title: 'Example', snippet: 'Snippet' }], truncated: false })
      }
      return Response.json({ url: 'https://example.com/page', content: 'Page text', truncated: true })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createWebSearchLease()
    expect(lease.contractVersion).toBe(1)
    expect(lease.baseUrl).toBe(`${gateway.url}/desktop-web-search`)
    expect(lease.capabilityToken.length).toBeGreaterThan(30)

    expect((await request(`${gateway.url}/desktop-web-search/status`)).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: { Authorization: `Bearer ${gateway.capabilityToken}` } })).status).toBe(401)
    expect(calls).toHaveLength(0)

    const auth = { Authorization: `Bearer ${lease.capabilityToken}` }
    const status = await request(`${gateway.url}/desktop-web-search/status?probe=1`, {
      headers: { ...auth, Accept: 'application/json', Cookie: 'local-secret=never-forwarded', 'X-Untrusted': 'drop-me' }
    })
    expect(status.status).toBe(200)
    expect(JSON.parse(status.body)).toEqual({ enabled: true, engine: 'tavily', available: true, resultCount: 5, fetchEngine: 'jina' })
    expect(status.headers['content-type']).toBe('application/json')
    expect(status.headers['cache-control']).toBe('no-store')
    expect(status.headers['x-secret']).toBeUndefined()
    expect(status.body).not.toContain('private-account-jwt')
    expect(calls[0]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/web-search/status?probe=1',
      method: 'GET', auth: 'Bearer private-account-jwt'
    })
    expect(calls[0]!.headers).not.toHaveProperty('cookie')
    expect(calls[0]!.headers).not.toHaveProperty('x-untrusted')

    const searched = await request(`${gateway.url}/desktop-web-search/search`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'pengbao', maxResults: 3 })
    })
    expect(searched.status).toBe(200)
    expect(JSON.parse(searched.body)).toEqual({ results: [{ url: 'https://example.com', title: 'Example', snippet: 'Snippet' }], truncated: false })
    expect(calls[1]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/web-search/search',
      method: 'POST', auth: 'Bearer private-account-jwt', body: '{"query":"pengbao","maxResults":3}'
    })

    const fetched = await request(`${gateway.url}/desktop-web-search/fetch`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/page' })
    })
    expect(fetched.status).toBe(200)
    expect(JSON.parse(fetched.body)).toEqual({ url: 'https://example.com/page', content: 'Page text', truncated: true })
    expect(calls[2]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/web-search/fetch',
      method: 'POST', auth: 'Bearer private-account-jwt', body: '{"url":"https://example.com/page"}'
    })

    lease.revoke()
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: auth })).status).toBe(401)
  })

  it('forwards upstream disabled and client responses and fails closed on upstream errors, redirects and browser requests', async () => {
    const fakeFetch = vi.fn(async (input: any) => {
      if (String(input).endsWith('/search')) return Response.json({ detail: '网页搜索已在网页端关闭' }, { status: 403 })
      if (String(input).endsWith('/fetch')) return new Response('secret upstream failure', { status: 500 })
      if (String(input).endsWith('/status')) return new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })
      return Response.json({ enabled: false }, { status: 200 })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createWebSearchLease()
    const auth = { Authorization: `Bearer ${lease.capabilityToken}`, 'Content-Type': 'application/json' }

    const disabled = await request(`${gateway.url}/desktop-web-search/search`, {
      method: 'POST', headers: auth, body: JSON.stringify({ query: 'x' })
    })
    expect(disabled.status).toBe(403)
    expect(JSON.parse(disabled.body).detail).toBe('网页搜索已在网页端关闭')

    const failed = await request(`${gateway.url}/desktop-web-search/fetch`, {
      method: 'POST', headers: auth, body: JSON.stringify({ url: 'https://example.com' })
    })
    expect(failed.status).toBe(502)
    expect(failed.body).not.toContain('secret upstream failure')

    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: auth })).status).toBe(502)
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: { ...auth, Origin: 'https://evil.example' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: { ...auth, 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-web-search/status`, { headers: { ...auth, Host: 'evil.example' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-web-search/search`, { method: 'DELETE', headers: auth })).status).toBe(404)
    expect((await request(`${gateway.url}/other`, { headers: auth })).status).toBe(401)
  })

  it('bounds request bodies and refuses requests after the proxy stops', async () => {
    let proxy!: ReturnType<typeof createWebSearchProxy>
    const server = createServer((req, res) => { void proxy.handle(req, res) })
    servers.push(server)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('not listening')
    const authority = `127.0.0.1:${address.port}`
    const fetchImpl = vi.fn(async () => Response.json({ results: [], truncated: false })) as unknown as typeof fetch
    proxy = createWebSearchProxy({
      upstreamUrl: 'https://pengbao.example/api/desktop/web-search',
      getJwt: () => 'private-account-jwt',
      fetch: fetchImpl,
      maxBodyBytes: 32,
      allowedAuthority: authority
    })
    const lease = proxy.createLease()
    const auth = { Authorization: `Bearer ${lease.capabilityToken}`, 'Content-Type': 'application/json' }
    expect((await request(`http://${authority}/desktop-web-search/search`, {
      method: 'POST', headers: auth, body: JSON.stringify({ query: 'x'.repeat(64) })
    })).status).toBe(413)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect((await request(`http://${authority}/desktop-web-search/search`, {
      method: 'POST', headers: auth, body: '{"query":"ok"}'
    })).status).toBe(200)
    await proxy.stop()
    expect((await request(`http://${authority}/desktop-web-search/status`, { headers: auth })).status).toBe(503)
  })
})