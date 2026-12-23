import { request as httpRequest } from 'node:http'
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
    teamPluginMarketUpstreamUrl: 'https://pengbao.example/api/desktop/plugins',
    botMarketUpstreamUrl: 'https://pengbao.example/api/desktop/bots'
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

describe('Pengbao bot market proxy', () => {
  it('bot_market_lease_proxies_catalog_and_delete', async () => {
    const calls: Array<{ url: string; method?: string; auth?: string; body?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({
        url: String(input), method: init?.method,
        auth: init?.headers?.Authorization ?? init?.headers?.authorization,
        body: init?.body ? Buffer.from(init.body).toString('utf8') : undefined
      })
      if (String(input).endsWith('/versions/1.0.0')) return Response.json({ ok: true })
      return Response.json({ schemaVersion: 1, kind: 'catalog', bots: [] })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createBotMarketLease()
    expect(lease.baseUrl).toBe(`${gateway.url}/desktop-bots`)

    const catalog = await request(`${gateway.url}/desktop-bots?force=1`, { headers: { Authorization: `Bearer ${lease.capabilityToken}` } })
    expect(catalog.status).toBe(200)
    expect(JSON.parse(catalog.body)).toMatchObject({ kind: 'catalog' })
    expect(calls[0]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/bots?force=1',
      method: 'GET', auth: 'Bearer private-account-jwt'
    })

    const removed = await request(`${gateway.url}/desktop-bots/bot-1/versions/1.0.0`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${lease.capabilityToken}` }
    })
    expect(removed.status).toBe(200)
    expect(calls[1]).toMatchObject({
      url: 'https://pengbao.example/api/desktop/bots/bot-1/versions/1.0.0',
      method: 'DELETE', auth: 'Bearer private-account-jwt'
    })
  })

  it('bot_market_proxy_auth_and_isolation', async () => {
    const fakeFetch = vi.fn(async () => Response.json({ schemaVersion: 1, kind: 'catalog', bots: [] })) as unknown as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const workbenchLease = gateway.createWorkbenchMarketLease()
    const pluginLease = gateway.createTeamPluginMarketLease()
    const botLease = gateway.createBotMarketLease()
    expect((await request(`${gateway.url}/desktop-bots`)).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-bots?force=1`)).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-bots`, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-bots`, { headers: { Authorization: `Bearer ${pluginLease.capabilityToken}` } })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-bots`, { headers: { Authorization: `Bearer ${workbenchLease.capabilityToken}` } })).status).toBe(401)
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, { headers: { Authorization: `Bearer ${botLease.capabilityToken}` } })).status).toBe(401)
    botLease.revoke()
    expect((await request(`${gateway.url}/desktop-bots`, { headers: { Authorization: `Bearer ${botLease.capabilityToken}` } })).status).toBe(401)
  })

  it('bot_market_proxy_keeps_delete_out_of_other_markets', async () => {
    const fakeFetch = vi.fn(async () => Response.json({ schemaVersion: 2, kind: 'catalog', categories: [], workbenches: [] })) as unknown as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const workbenchLease = gateway.createWorkbenchMarketLease()
    const pluginLease = gateway.createTeamPluginMarketLease()
    expect((await request(`${gateway.url}/desktop-workbenches/catalog`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${workbenchLease.capabilityToken}` }
    })).status).toBe(404)
    expect((await request(`${gateway.url}/desktop-plugins/catalog`, {
      method: 'DELETE', headers: { Authorization: `Bearer ${pluginLease.capabilityToken}` }
    })).status).toBe(404)
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('bot_market_proxy_streams_without_content_length', async () => {
    const body = JSON.stringify({ schemaVersion: 1, kind: 'catalog', bots: [], padding: '工'.repeat(4000) })
    const fakeFetch = (async () => new Response(body, { headers: { 'content-type': 'application/json', 'content-length': '37' } })) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createBotMarketLease()
    const response = await request(`${gateway.url}/desktop-bots`, { headers: { Authorization: `Bearer ${lease.capabilityToken}` } })
    expect(response.status).toBe(200)
    expect(response.headers['content-length']).toBeUndefined()
    expect(response.body).toBe(body)
  })

  it('bot_market_proxy_serves_the_base_catalog_path_without_redirecting', async () => {
    const calls: Array<{ url: string; auth?: string }> = []
    const fakeFetch = (async (input: any, init: any) => {
      calls.push({ url: String(input), auth: init?.headers?.Authorization ?? init?.headers?.authorization })
      return Response.json({ schemaVersion: 1, kind: 'bot-catalog', bots: [] })
    }) as typeof fetch
    const gateway = await gatewayWith(fakeFetch)
    const lease = gateway.createBotMarketLease()
    const headers = { Authorization: `Bearer ${lease.capabilityToken}` }

    const plain = await request(`${gateway.url}/desktop-bots`, { headers })
    expect(plain.status).toBe(200)
    expect(calls[0]).toMatchObject({ url: 'https://pengbao.example/api/desktop/bots', auth: 'Bearer private-account-jwt' })

    const forced = await request(`${gateway.url}/desktop-bots?force=1`, { headers })
    expect(forced.status).toBe(200)
    expect(calls[1]).toMatchObject({ url: 'https://pengbao.example/api/desktop/bots?force=1', auth: 'Bearer private-account-jwt' })
  })
})