import { request as httpRequest, type Server } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPengbaoGateway, type PengbaoGateway } from '../src/main/enterprise/gateway'

const gateways: PengbaoGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.stop()))
})

async function gatewayWith(fetchImpl: typeof fetch): Promise<PengbaoGateway> {
  const gateway = await startPengbaoGateway({
    jwt: 'private-account-jwt',
    fetch: fetchImpl,
    workbenchMarketUpstreamUrl: 'https://pengbao.example/api/desktop/workbenches',
    teamPluginMarketUpstreamUrl: 'https://pengbao.example/api/desktop/plugins'
  })
  gateways.push(gateway)
  return gateway
}

function request(url: string, headers: Record<string, string> = {}): Promise<{ status: number; body: string; headers: Record<string, string | string[] | undefined> }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(url, { method: 'GET', headers }, res => {
      const chunks: Buffer[] = []
      res.on('data', chunk => chunks.push(Buffer.from(chunk)))
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8'), headers: res.headers }))
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end()
  })
}

describe('Pengbao team plugin market proxy', () => {
  it('proxies catalog and users behind a loopback lease', async () => {
    const calls: Array<{ url: string; auth?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({ url: String(input), auth: init?.headers?.Authorization ?? init?.headers?.authorization })
      if (String(input).endsWith('/users?query=ali')) return Response.json({ users: [{ id: 'u1', name: 'Alice', email: 'a@example.com' }] })
      return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [], plugins: [] })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createTeamPluginMarketLease()
    expect(lease.baseUrl).toBe(`${gateway.url}/desktop-plugins`)

    const catalog = await request(`${gateway.url}/desktop-plugins/catalog?cache=1`, { Authorization: `Bearer ${lease.capabilityToken}` })
    expect(catalog.status).toBe(200)
    expect(JSON.parse(catalog.body)).toMatchObject({ schemaVersion: 2 })
    expect(calls[0]).toEqual({ url: 'https://pengbao.example/api/desktop/plugins/catalog?cache=1', auth: 'Bearer private-account-jwt' })

    const users = await request(`${gateway.url}/desktop-plugins/users?query=ali`, { Authorization: `Bearer ${lease.capabilityToken}` })
    expect(users.status).toBe(200)
    expect(JSON.parse(users.body)).toEqual({ users: [{ id: 'u1', name: 'Alice', email: 'a@example.com' }] })
  })

  it('isolates routes and authenticates leases', async () => {
    const fakeFetch = vi.fn(async () => Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [], plugins: [] })) as unknown as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const workbenchLease = gateway.createWorkbenchMarketLease()
    const pluginLease = gateway.createTeamPluginMarketLease()
    expect((await request(`${gateway.url}/desktop-plugins/catalog`)).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-plugins/catalog`, { Authorization: 'Bearer wrong' })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { Authorization: `Bearer ${pluginLease.capabilityToken}` })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-plugins/catalog`, { Authorization: `Bearer ${workbenchLease.capabilityToken}` })).status).toBe(401)
    pluginLease.revoke()
    expect((await request(`${gateway.url}/desktop-plugins/catalog`, { Authorization: `Bearer ${pluginLease.capabilityToken}` })).status).toBe(401)
  })

  it('streams the decoded upstream body without copying a compressed content-length', async () => {
    const body = JSON.stringify({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [], plugins: [], padding: '工'.repeat(4000) })
    const fakeFetch = (async () => new Response(body, { headers: { 'content-type': 'application/json', 'content-length': '37' } })) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createTeamPluginMarketLease()
    const response = await request(`${gateway.url}/desktop-plugins/catalog`, { Authorization: `Bearer ${lease.capabilityToken}` })
    expect(response.status).toBe(200)
    expect(response.headers['content-length']).toBeUndefined()
    expect(response.body).toBe(body)
  })
})
