import { createServer, request as httpRequest, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPengbaoGateway, type PengbaoGateway, type PengbaoGatewayOptions } from '../src/main/enterprise/gateway'
import { createWorkbenchMarketProxy } from '../src/main/enterprise/workbench-market-proxy'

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
    workbenchMarketUpstreamUrl: 'https://pengbao.example/api/desktop/workbenches',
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

describe('Pengbao workbench market proxy', () => {
  it('proxies catalog, upload and audience requests with the account JWT behind a loopback lease', async () => {
    const calls: Array<{ url: string; method?: string; auth?: string; headers?: Record<string, string>; body?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({
        url: String(input), method: init?.method,
        auth: init?.headers?.Authorization ?? init?.headers?.authorization,
        headers: init?.headers as Record<string, string>,
        body: init?.body ? Buffer.from(init.body).toString('utf8') : undefined
      })
      if (String(input).endsWith('/upload')) return Response.json({ workbench: { id: 'pengbao/demo' } })
      if (String(input).endsWith('/audience')) return Response.json({ groups: [] })
      return Response.json({ schemaVersion: 2, kind: 'catalog', categories: [], workbenches: [] }, { headers: { 'x-secret': 'private-account-jwt' } })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createWorkbenchMarketLease()
    expect(lease.contractVersion).toBe(1)
    expect(lease.baseUrl).toBe(`${gateway.url}/desktop-workbenches`)
    expect(lease.capabilityToken.length).toBeGreaterThan(30)

    expect((await request(`${gateway.url}/desktop-workbenches/catalog`)).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { Authorization: `Bearer ${gateway.capabilityToken}` } })).status).toBe(401)
    expect(calls).toHaveLength(0)

    const catalog = await request(`${gateway.url}/desktop-workbenches/catalog?force=1`, {
      headers: {
        Authorization: `Bearer ${lease.capabilityToken}`,
        Accept: 'application/json',
        Cookie: 'local-secret=never-forwarded',
        'X-Untrusted': 'drop-me'
      }
    })
    expect(catalog.status).toBe(200)
    expect(JSON.parse(catalog.body)).toMatchObject({ schemaVersion: 2 })
    expect(catalog.headers['content-type']).toBe('application/json')
    expect(catalog.headers['cache-control']).toBe('no-store')
    expect(catalog.headers['x-secret']).toBeUndefined()
    expect(catalog.body).not.toContain('private-account-jwt')
    expect(calls[0]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/workbenches/catalog?force=1',
      method: 'GET', auth: 'Bearer private-account-jwt'
    })
    expect(calls[0]!.headers).not.toHaveProperty('cookie')
    expect(calls[0]!.headers).not.toHaveProperty('x-untrusted')

    const uploaded = await request(`${gateway.url}/desktop-workbenches/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${lease.capabilityToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Team helper' })
    })
    expect(uploaded.status).toBe(200)
    expect(JSON.parse(uploaded.body)).toEqual({ workbench: { id: 'pengbao/demo' } })
    expect(calls[1]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/workbenches/upload',
      method: 'POST', auth: 'Bearer private-account-jwt', body: '{"title":"Team helper"}'
    })

    const audience = await request(`${gateway.url}/desktop-workbenches/audience`, {
      headers: { Authorization: `Bearer ${lease.capabilityToken}` }
    })
    expect(audience.status).toBe(200)
    expect(JSON.parse(audience.body)).toEqual({ groups: [] })

    lease.revoke()
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, {
      headers: { Authorization: `Bearer ${lease.capabilityToken}` }
    })).status).toBe(401)
  })

  it('streams the decoded upstream body without copying a compressed content-length', async () => {
    // fetch() transparently decodes gzip bodies while leaving the upstream
    // content-length header at the compressed byte count. Forwarding that
    // length truncates larger decoded responses such as the catalog.
    const catalog = { schemaVersion: 2, kind: 'catalog', categories: [], workbenches: [], padding: '工'.repeat(4000) }
    const body = JSON.stringify(catalog)
    const fakeFetch = (async () => new Response(body, {
      headers: { 'content-type': 'application/json', 'content-length': '37' }
    })) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createWorkbenchMarketLease()
    const response = await request(`${gateway.url}/desktop-workbenches/catalog`, {
      headers: { Authorization: `Bearer ${lease.capabilityToken}` }
    })
    expect(response.status).toBe(200)
    expect(response.headers['content-length']).toBeUndefined()
    expect(response.body).toBe(body)
  })

  it('forwards client error statuses and fails closed on upstream errors, redirects and browser requests', async () => {
    const fakeFetch = vi.fn(async (input: any) => {
      if (String(input).endsWith('/audience')) return Response.json({ detail: '请重新登录' }, { status: 403 })
      if (String(input).endsWith('/broken')) return new Response('secret upstream failure', { status: 500 })
      if (String(input).endsWith('/redirect')) return new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })
      return Response.json({ schemaVersion: 2, kind: 'catalog', categories: [], workbenches: [] })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createWorkbenchMarketLease()
    const auth = { Authorization: `Bearer ${lease.capabilityToken}` }

    expect((await request(`${gateway.url}/desktop-workbenches/audience`, { headers: auth })).status).toBe(403)
    expect(JSON.parse((await request(`${gateway.url}/desktop-workbenches/audience`, { headers: auth })).body).detail).toBe('请重新登录')
    expect((await request(`${gateway.url}/desktop-workbenches/broken`, { headers: auth })).status).toBe(502)
    expect((await request(`${gateway.url}/desktop-workbenches/broken`, { headers: auth })).body).not.toContain('secret upstream failure')
    expect((await request(`${gateway.url}/desktop-workbenches/redirect`, { headers: auth })).status).toBe(502)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { ...auth, Origin: 'https://evil.example' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { ...auth, 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { ...auth, Host: 'evil.example' } })).status).toBe(403)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { method: 'DELETE', headers: auth })).status).toBe(404)
    expect((await request(`${gateway.url}/other`, { headers: auth })).status).toBe(401)
  })

  it('bounds upload bodies and refuses requests after the proxy stops', async () => {
    let proxy!: ReturnType<typeof createWorkbenchMarketProxy>
    const server = createServer((req, res) => { void proxy.handle(req, res) })
    servers.push(server)
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('not listening')
    const authority = `127.0.0.1:${address.port}`
    const fetchImpl = vi.fn(async () => Response.json({ ok: true })) as unknown as typeof fetch
    proxy = createWorkbenchMarketProxy({
      upstreamUrl: 'https://pengbao.example/api/desktop/workbenches',
      getJwt: () => 'private-account-jwt',
      fetch: fetchImpl,
      maxBodyBytes: 32,
      allowedAuthority: authority
    })
    const lease = proxy.createLease()
    const auth = { Authorization: `Bearer ${lease.capabilityToken}`, 'Content-Type': 'application/json' }
    expect((await request(`http://${authority}/desktop-workbenches/upload`, {
      method: 'POST', headers: auth, body: JSON.stringify({ value: 'x'.repeat(64) })
    })).status).toBe(413)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect((await request(`http://${authority}/desktop-workbenches/upload`, {
      method: 'POST', headers: auth, body: '{"ok":true}'
    })).status).toBe(200)
    await proxy.stop()
    expect((await request(`http://${authority}/desktop-workbenches/catalog`, { headers: auth })).status).toBe(503)
  })
})
