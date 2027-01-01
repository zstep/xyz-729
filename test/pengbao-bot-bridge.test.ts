import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBotBridgeService, type BotBridgeIdentity } from '../src/main/enterprise/bot-bridge'
import { startPengbaoGateway, type PengbaoGateway } from '../src/main/enterprise/gateway'
import { fallbackBotIdentity, resolveBotIdentity } from '../src/main/enterprise/bot-identity'
import { apply as applyBotHost, parseBridgeConfig, createBotBridgeClient } from '../packages/pengbao-desktop-bot-host/index.js'

interface RecordedRequest {
  method: string
  url: string
  authorization: string
  body: unknown
}

type Handler = (request: RecordedRequest, response: ServerResponse) => void

async function fixtureServer(handler: Handler): Promise<{ url: string, close: () => Promise<void>, requests: RecordedRequest[] }> {
  const requests: RecordedRequest[] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      let body: unknown = undefined
      if (text !== '') {
        try { body = JSON.parse(text) } catch { body = text }
      }
      const recorded = {
        method: req.method ?? '',
        url: req.url ?? '',
        authorization: typeof req.headers.authorization === 'string' ? req.headers.authorization : '',
        body
      }
      requests.push(recorded)
      handler(recorded, res)
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise<void>(resolve => {
      server.closeAllConnections()
      server.close(() => resolve())
    })
  }
}

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json' })
  res.end(JSON.stringify(body))
}

function refundRun(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    contract_version: '2027-01-01',
    status: 'anomaly',
    result: {
      business_date: '2026-12-31',
      compare_date: '2026-12-24',
      timezone: 'Asia/Shanghai',
      status: 'anomaly',
      comparison_data_present: true,
      comparison: { available: true, status: 'normal' },
      calibres: {
        pre_shipment: {
          numerator: { orders: 50, amount: 5000 },
          denominator: { orders: 1000, amount: 100000 },
          previous: {
            available: true,
            numerator: { orders: 30, amount: 3000 },
            denominator: { orders: 1000, amount: 100000 }
          }
        },
        post_shipment: {
          numerator: { orders: 30, amount: 3000 },
          denominator: { orders: 900, amount: 90000 },
          previous: {
            available: true,
            numerator: { orders: 30, amount: 3000 },
            denominator: { orders: 900, amount: 90000 }
          }
        }
      },
      source: {
        availability: 'available',
        updated_at: '2027-01-01T08:00:00Z',
        data_updated_at: '2026-12-31T23:00:00Z'
      },
      ...(overrides.result as Record<string, unknown> ?? {})
    },
    ...overrides
  }
}

function page(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'page-1',
    write_access: true,
    version_id: 'ver-1',
    revision: 1,
    url: 'https://pages.example/page-1',
    visibility: 'team',
    public: { enabled: false, active: false, expires_at: null, has_password: false },
    access_grants: [{ principal_type: 'team', principal_id: 'team-1', permission: 'write' }],
    team_id: 'team-1',
    ...overrides
  }
}

const IDENTITY: BotBridgeIdentity = {
  id: 'u-1',
  name: '甲',
  teams: [{ id: 'team-1', name: '一队' }],
  isAdmin: false
}

const APPROVAL = {
  id: 'apr_1',
  taskId: 'refund-inspection',
  taskTitle: '退款巡检',
  runId: 'run_1',
  owner: 'u-1',
  action: 'webpage.update',
  pageId: 'page-1',
  requiresApproval: true,
  status: 'pending',
  createdAt: Date.parse('2027-01-01T09:00:00Z'),
  proposed: {
    title: '退款巡检巡检结果',
    summary: '退款巡检异常（阈值 ±2pp）：发货前退款率 5%（上周同日 3%，+2pp）。',
    asOf: '2027-01-01T08:00:00Z',
    thresholdPp: 2
  }
}

const CONTENT = {
  title: '退款巡检巡检结果',
  markdown: '# 退款巡检巡检结果\n\n- 结论：anomaly\n\n## 摘要\n\n退款巡检异常（阈值 ±2pp）：发货前退款率 5%（上周同日 3%，+2pp）。\n\n## 原因说明\n\n- 数据口径未提供变动原因，不推测；请人工核查。\n',
  status: 'anomaly',
  asOf: '2027-01-01T08:00:00Z',
  thresholdPp: 2
}

const cleanups: Array<() => Promise<void>> = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

async function startBridge(
  handler: Handler,
  options: {
    identity?: () => BotBridgeIdentity | undefined
    now?: () => number
    approvalTtlMs?: number
    onNotify?: (payload: Record<string, unknown>) => void
    onApprovalRequest?: (approval: Record<string, unknown>) => void
  } = {}
) {
  const upstream = await fixtureServer(handler)
  cleanups.push(upstream.close)
  const gateway: PengbaoGateway = await startPengbaoGateway({
    jwt: 'account-jwt-token',
    botBridge: {
      getIdentity: options.identity ?? (() => IDENTITY),
      dataBaseUrl: upstream.url,
      openWebuiBaseUrl: upstream.url,
      fetch: fetch,
      ...(options.now === undefined ? {} : { now: options.now }),
      ...(options.approvalTtlMs === undefined ? {} : { approvalTtlMs: options.approvalTtlMs }),
      onNotify: options.onNotify ?? (() => undefined),
      onApprovalRequest: options.onApprovalRequest ?? (() => undefined)
    }
  })
  cleanups.push(() => gateway.stop())
  const lease = gateway.createBotBridgeLease('u-1')
  async function call(path: string, body: unknown = {}, token = lease.capabilityToken) {
    const response = await fetch(`${gateway.url}/bot-bridge/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    })
    return { status: response.status, body: await response.json() as Record<string, any> }
  }
  return { gateway, lease, call, upstream }
}

describe('desktop bot bridge gateway', () => {
  it('requires the loopback capability lease, returns the caller identity and never calls upstream with the wrong token', async () => {
    const { call, upstream } = await startBridge((request, res) => {
      json(res, 200, {})
    })
    expect((await call('identity', {}, 'wrong-token')).status).toBe(401)
    const identity = await call('identity')
    expect(identity.status).toBe(200)
    expect(identity.body).toEqual({ ok: true, value: { identity: IDENTITY } })
    expect(upstream.requests).toHaveLength(0)

    // A lease minted for another account cannot be used after an identity mismatch.
    const other = await startBridge((request, res) => json(res, 200, {}), { identity: () => ({ ...IDENTITY, id: 'u-2' }) })
    const mismatch = await other.call('identity')
    expect(mismatch.status).toBe(403)
    expect(mismatch.body.error.code).toBe('cross-user')
  })

  it('maps the authorized data service into a refund snapshot with caller JWT and preserves permission/readiness states', async () => {
    let toolsResponse: Record<string, unknown> = {
      context: {
        projects: [{ id: 'p-1', slug: 'ecombus', name: '电商', role: 'viewer', ecombus_scoped: true }],
        ecombus: { bound: true, status: 'active', valid: true, shop_count: 2 }
      },
      tools: [{ id: 'refund.inspect', available: true, unavailable_reason: null }]
    }
    let runResponse: Record<string, unknown> = refundRun()
    const { call, upstream } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') return json(res, 200, toolsResponse)
      if (request.method === 'POST' && request.url === '/api/v1/bot/refund-inspections/run') return json(res, 200, runResponse)
      json(res, 404, { detail: 'not found' })
    })
    const result = await call('data-snapshot', {
      definition: { id: 'refund-inspection', title: '退款巡检', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', thresholdPp: 2 }
    })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      ok: true,
      value: {
        ready: true,
        asOf: '2027-01-01T08:00:00Z',
        scope: { date: '2026-12-31', timeZone: 'Asia/Shanghai' },
        rows: [{
          dimension: '全店',
          paidOrders: 1000,
          deliveredOrders: 900,
          beforeShipmentRefunds: 50,
          afterShipmentRefunds: 30,
          lastWeekSameDay: { paidOrders: 1000, deliveredOrders: 900, beforeShipmentRefunds: 30, afterShipmentRefunds: 30 }
        }]
      }
    })
    expect(upstream.requests.map(request => `${request.method} ${request.url}`)).toEqual([
      'GET /api/v1/bot/tools',
      'POST /api/v1/bot/refund-inspections/run'
    ])
    for (const request of upstream.requests) expect(request.authorization).toBe('Bearer account-jwt-token')
    const runRequest = upstream.requests[1]?.body as Record<string, any>
    expect(runRequest.project).toBe('ecombus')
    expect(runRequest.thresholds.pp_change_abs).toBe(2)

    // No ecombus binding / unavailable refund tool surface as not-ready reasons instead of fake data.
    toolsResponse = {
      context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: false, valid: false } },
      tools: [{ id: 'refund.inspect', available: false, unavailable_reason: 'ecombus_binding_required' }]
    }
    const pending = await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })
    expect(pending.body.value).toEqual({ ready: false, reason: 'ecombus_binding_required' })

    // Delayed or stale comparison data is returned as not-ready, never normal.
    toolsResponse = {
      context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: true, valid: true } },
      tools: [{ id: 'refund.inspect', available: true }]
    }
    runResponse = refundRun({ status: 'data_delayed', result: { status: 'data_delayed', source: { availability: 'delayed', updated_at: '2027-01-01T08:00:00Z' } } })
    expect((await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })).body.value).toMatchObject({ ready: false, reason: 'data_delayed' })

    runResponse = refundRun({ result: { comparison_data_present: false, source: { availability: 'available', updated_at: '2027-01-01T08:00:00Z' } } })
    expect((await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })).body.value).toMatchObject({ ready: false, reason: 'comparison-data-unavailable' })

    // Multiple accessible projects without an ecombus-scoped default fail closed.
    toolsResponse = {
      context: {
        projects: [{ id: 'p-1', slug: 'a' }, { id: 'p-2', slug: 'b' }],
        ecombus: { bound: true, valid: true }
      },
      tools: [{ id: 'refund.inspect', available: true }]
    }
    const ambiguous = await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })
    expect(ambiguous.status).toBe(409)
    expect(ambiguous.body.error.code).toBe('project-ambiguous')
  })

  it('accepts the pengbao-data v1 top-level refund run response and maps calibres/source', async () => {
    const { call } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') {
        return json(res, 200, {
          contract_version: '2027-01-01',
          context: { projects: [{ id: 'p-1', slug: 'pengbao-data', name: '鹏宝数据', role: 'analyst', ecombus_scoped: true }], ecombus: { bound: true, status: 'active', valid: true, shop_count: 2 } },
          tools: [{ id: 'refund.inspect', method: 'POST', path: '/api/v1/bot/refund-inspections/run', available: true }]
        })
      }
      if (request.method === 'POST' && request.url === '/api/v1/bot/refund-inspections/run') {
        return json(res, 200, {
          contract_version: '2027-01-01',
          run_id: 'run_contract',
          status: 'anomaly',
          business_date: '2027-01-01',
          compare_date: '2026-12-25',
          timezone: 'Asia/Shanghai',
          calibres: {
            pre_shipment: {
              numerator: { orders: 50, amount: 5000 },
              denominator: { orders: 1000, amount: 100000 },
              pp_change: { order_refund_rate: 2, amount_refund_rate: 2 },
              previous: { available: true, numerator: { orders: 30, amount: 3000 }, denominator: { orders: 1000, amount: 100000 } }
            },
            post_shipment: {
              numerator: { orders: 30, amount: 3000 },
              denominator: { orders: 900, amount: 90000 },
              previous: { available: true, numerator: { orders: 30, amount: 3000 }, denominator: { orders: 900, amount: 90000 } }
            }
          },
          comparison: { available: true, status: 'normal' },
          source: { type: 'semantic_model', project_slug: 'pengbao-data', availability: 'available', updated_at: '2027-01-01T08:00:00Z', latest_business_date: '2027-01-01', lag_days: 0 },
          run: { id: 'run_contract', status: 'anomaly' }
        })
      }
      json(res, 404, { detail: { code: 'not_found', message: 'not found' } })
    })
    const result = await call('data-snapshot', {
      definition: { id: 'refund-inspection', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', thresholdPp: 2 }
    })
    expect(result.status).toBe(200)
    expect(result.body.value).toMatchObject({
      ready: true,
      asOf: '2027-01-01T08:00:00Z',
      scope: { date: '2027-01-01', timeZone: 'Asia/Shanghai' },
      rows: [{
        dimension: '全店',
        paidOrders: 1000,
        deliveredOrders: 900,
        beforeShipmentRefunds: 50,
        afterShipmentRefunds: 30,
        lastWeekSameDay: { paidOrders: 1000, deliveredOrders: 900, beforeShipmentRefunds: 30, afterShipmentRefunds: 30 }
      }]
    })
  })

  it('keeps separate paid and delivered denominators in the legacy snapshot conversion', async () => {
    let includeDeliveredDenominator = true
    const { call, upstream } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') {
        return json(res, 200, {
          contract_version: '2027-01-01',
          context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: true, valid: true } },
          tools: [{ id: 'refund.inspect', available: true }]
        })
      }
      if (request.method === 'POST' && request.url === '/api/v1/bot/refund-inspections/run') {
        return json(res, 200, {
          contract_version: '2027-01-01',
          run_id: 'run_denominators',
          status: 'anomaly',
          has_anomalies: true,
          business_date: '2027-01-01',
          compare_date: '2026-12-25',
          timezone: 'Asia/Shanghai',
          comparison: { available: true, status: 'normal' },
          calibres: {
            pre_shipment: {
              numerator: { orders: 2, amount: 200 },
              denominator: { orders: 10, amount: 1000 },
              previous: { available: true, numerator: { orders: 1, amount: 100 }, denominator: { orders: 8, amount: 800 } }
            },
            post_shipment: {
              numerator: { orders: 1, amount: 100 },
              ...(includeDeliveredDenominator ? { denominator: { orders: 4, amount: 400 } } : {}),
              previous: { available: true, numerator: { orders: 1, amount: 50 }, denominator: { orders: 3, amount: 300 } }
            }
          },
          source: { availability: 'available', updated_at: '2027-01-01T08:00:00Z' }
        })
      }
      json(res, 404, { detail: 'not found' })
    })
    const result = await call('data-snapshot', {
      definition: { id: 'refund-inspection', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', thresholdPp: 2 }
    })
    expect(result.status).toBe(200)
    expect(result.body).toEqual({
      ok: true,
      value: {
        ready: true,
        asOf: '2027-01-01T08:00:00Z',
        scope: { date: '2027-01-01', timeZone: 'Asia/Shanghai' },
        rows: [{
          dimension: '全店',
          paidOrders: 10,
          deliveredOrders: 4,
          beforeShipmentRefunds: 2,
          afterShipmentRefunds: 1,
          lastWeekSameDay: {
            paidOrders: 8,
            deliveredOrders: 3,
            beforeShipmentRefunds: 1,
            afterShipmentRefunds: 1
          }
        }]
      }
    })
    expect(upstream.requests).toHaveLength(2)
    // The conversion fails closed when the delivered denominator is absent instead of reusing paidOrders.
    includeDeliveredDenominator = false
    const missing = await call('data-snapshot', {
      definition: { id: 'refund-inspection', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', thresholdPp: 2 }
    })
    expect(missing.status).toBe(502)
    expect(missing.body.error.code).toBe('invalid-snapshot')
  })

  it('rejects non-refund evaluators on data.snapshot without calling upstream refund routes', async () => {
    const { call, upstream } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') {
        return json(res, 200, {
          context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: true, valid: true } },
          tools: [{ id: 'refund.inspect', available: true }]
        })
      }
      json(res, 200, refundRun())
    })
    for (const definition of [
      { id: 'ticket-watch', evaluator: 'metric-threshold', metrics: [{ key: 'm1', label: 'M1', unit: 'pp', threshold: 1 }] },
      { evaluator: 'metric-threshold', metrics: [] },
      { id: 'ticket-watch', evaluator: '' }
    ]) {
      const result = await call('data-snapshot', { definition, binding: {} })
      expect(result.status, JSON.stringify(definition)).toBe(422)
      expect(result.body.error).toMatchObject({ code: 'unsupported_evaluator' })
    }
    expect(upstream.requests).toHaveLength(0)

    // Explicit refund-inspection evaluator still uses the authorized refund route.
    const refund = await call('data-snapshot', {
      definition: { id: 'refund-inspection', evaluator: 'refund-inspection', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', thresholdPp: 2 }
    })
    expect(refund.status).toBe(200)
    expect(upstream.requests.map(request => `${request.method} ${request.url}`)).toEqual([
      'GET /api/v1/bot/tools',
      'POST /api/v1/bot/refund-inspections/run'
    ])
  })

  it('maps upstream authorization, quota and availability failures without echoing credentials', async () => {
    let responseStatus = 403
    let responseBody: unknown = { detail: { code: 'forbidden', message: 'caller lacks write access to the target resource' } }
    const { call } = await startBridge((request, res) => {
      if (request.url === '/api/v1/bot/tools') return json(res, 200, {
        context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: true, valid: true } },
        tools: [{ id: 'refund.inspect', available: true }]
      })
      json(res, responseStatus, responseBody)
    })
    const denied = await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })
    expect(denied.status).toBe(403)
    expect(denied.body.error.code).toBe('permission-denied')

    responseStatus = 429
    responseBody = { detail: 'quota_exceeded' }
    const quota = await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })
    expect(quota.status).toBe(429)
    expect(quota.body.error.code).toBe('quota-exceeded')

    responseStatus = 401
    responseBody = { detail: 'unauthorized' }
    const unauthorized = await call('data-snapshot', { definition: { id: 'refund-inspection' }, binding: {} })
    expect(unauthorized.status).toBe(401)
    expect(unauthorized.body.error.code).toBe('account-unauthorized')
    expect(JSON.stringify(unauthorized.body)).not.toContain('account-jwt-token')
  })

  it('binds approval to user, team, target, draft and version and updates only the same authorized webpage', async () => {
    let now = Date.parse('2027-01-01T09:05:00Z')
    let currentIdentity: BotBridgeIdentity = IDENTITY
    let livePage = page()
    let updateResponse: Record<string, unknown> = page({ version_id: 'ver-2', revision: 2 })
    let updateStatus = 200
    const notifications: Array<Record<string, unknown>> = []
    const approvalRequests: Array<Record<string, unknown>> = []
    const { call, upstream, lease } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/webpages/page-1') return json(res, 200, livePage)
      if (request.method === 'POST' && request.url === '/api/v1/webpages/page-1/update') return json(res, updateStatus, updateResponse)
      json(res, 404, { detail: 'not found' })
    }, {
      identity: () => currentIdentity,
      now: () => now,
      onNotify: payload => { notifications.push(payload) },
      onApprovalRequest: approval => { approvalRequests.push(approval) }
    })

    const recorded = await call('approval-request', APPROVAL)
    expect(recorded.status).toBe(200)
    expect(recorded.body.value).toMatchObject({ requested: true, approvalId: 'apr_1', pageId: 'page-1' })
    expect(approvalRequests).toHaveLength(1)
    expect(upstream.requests[0]?.url).toBe('/api/v1/webpages/page-1')

    // The host reports an anomaly notice for the same owner; cross-user notices are refused.
    expect((await call('notify', { kind: 'anomaly', title: '异常', message: '退款异常', taskId: 'refund-inspection', runId: 'run_1', owner: 'u-1' })).status).toBe(200)
    expect((await call('notify', { kind: 'anomaly', title: '异常', message: 'x', taskId: 'refund-inspection', runId: 'run_1', owner: 'u-2' })).status).toBe(403)
    expect(notifications).toHaveLength(1)

    // Cross-user and team/role changes cannot use the approval.
    currentIdentity = { ...IDENTITY, id: 'u-2' }
    const crossUser = await call('page-update', { taskId: 'refund-inspection', runId: 'run_1', approvalId: 'apr_1', pageId: 'page-1', content: CONTENT })
    expect(crossUser.status).toBe(403)
    expect(crossUser.body.error.code).toBe('cross-user')
    currentIdentity = { ...IDENTITY, teams: [{ id: 'team-2' }] }
    const teamChanged = await call('page-update', { taskId: 'refund-inspection', runId: 'run_1', approvalId: 'apr_1', pageId: 'page-1', content: CONTENT })
    expect(teamChanged.status).toBe(403)
    expect(teamChanged.body.error.code).toBe('identity-changed')
    currentIdentity = IDENTITY

    // Wrong task/run/page or draft content is refused before any write.
    expect((await call('page-update', { taskId: 'other', runId: 'run_1', approvalId: 'apr_1', pageId: 'page-1', content: CONTENT })).body.error.code).toBe('approval-binding-mismatch')
    expect((await call('page-update', { taskId: 'refund-inspection', runId: 'run_1', approvalId: 'apr_1', pageId: 'page-1', content: { ...CONTENT, title: 'changed' } })).body.error.code).toBe('draft-mismatch')

    // Version conflict or permission revocation at write time rejects without calling update.
    livePage = page({ version_id: 'ver-conflict' })
    const conflict = await call('page-update', { taskId: 'refund-inspection', runId: 'run_1', approvalId: 'apr_1', pageId: 'page-1', content: CONTENT })
    expect(conflict.status).toBe(409)
    expect(conflict.body.error.code).toBe('target-version-conflict')
    expect(upstream.requests.some(request => request.url.endsWith('/update'))).toBe(false)

    // A fresh approval for the revoked-permission page is refused at request time.
    livePage = page({ write_access: false })
    const fresh = { ...APPROVAL, id: 'apr_2', createdAt: Date.parse('2027-01-01T09:06:00Z'), runId: 'run_2' }
    const revoked = await call('approval-request', fresh)
    expect(revoked.status).toBe(403)
    expect(revoked.body.error.code).toBe('target_forbidden')

    // A fresh valid approval succeeds once; the same approval cannot write twice.
    livePage = page()
    const freshApproval = { ...APPROVAL, id: 'apr_3', createdAt: now, runId: 'run_3' }
    expect((await call('approval-request', freshApproval)).status).toBe(200)
    const content = { ...CONTENT }
    const updated = await call('page-update', { taskId: 'refund-inspection', runId: 'run_3', approvalId: 'apr_3', pageId: 'page-1', content })
    expect(updated.status).toBe(200)
    expect(updated.body.value).toMatchObject({ ok: true, pageId: 'page-1', version: 2, versionId: 'ver-2', url: 'https://pages.example/page-1' })
    const updateCall = upstream.requests.find(request => request.url === '/api/v1/webpages/page-1/update')
    expect(updateCall?.authorization).toBe('Bearer account-jwt-token')
    const updateBody = updateCall?.body as Record<string, unknown>
    expect(updateBody.expected_version_id).toBe('ver-1')
    expect(updateBody.title).toBe(CONTENT.title)
    expect(String(updateBody.html)).toContain('退款巡检巡检结果')
    expect(String(updateBody.html)).not.toContain('<script')
    expect(String(updateBody.commit_message)).toContain('apr_3')

    const duplicate = await call('page-update', { taskId: 'refund-inspection', runId: 'run_3', approvalId: 'apr_3', pageId: 'page-1', content })
    expect(duplicate.status).toBe(409)
    expect(duplicate.body.error.code).toBe('approval-already-applied')

    // Expired approvals are refused and become terminal.
    const expiredApproval = { ...APPROVAL, id: 'apr_4', createdAt: now, runId: 'run_4' }
    expect((await call('approval-request', expiredApproval)).status).toBe(200)
    now += 3_600_001
    const expired = await call('page-update', { taskId: 'refund-inspection', runId: 'run_4', approvalId: 'apr_4', pageId: 'page-1', content })
    expect(expired.status).toBe(409)
    expect(expired.body.error.code).toBe('approval-expired')
    expect((await call('page-update', { taskId: 'refund-inspection', runId: 'run_4', approvalId: 'apr_4', pageId: 'page-1', content })).body.error.code).toBe('approval-expired')

    // A modified permission snapshot after approval rejects the write.
    now = Date.parse('2027-01-01T09:10:00Z')
    livePage = page()
    const permApproval = { ...APPROVAL, id: 'apr_5', createdAt: now, runId: 'run_5' }
    expect((await call('approval-request', permApproval)).status).toBe(200)
    livePage = page({ access_grants: [{ principal_type: 'team', principal_id: 'team-1', permission: 'read' }] })
    const permChanged = await call('page-update', { taskId: 'refund-inspection', runId: 'run_5', approvalId: 'apr_5', pageId: 'page-1', content })
    expect(permChanged.status).toBe(409)
    expect(permChanged.body.error.code).toBe('target-permissions-changed')

    // Retryable transport failure keeps the same approval usable for the host's explicit retry.
    livePage = page()
    const retryApproval = { ...APPROVAL, id: 'apr_6', createdAt: now, runId: 'run_6' }
    expect((await call('approval-request', retryApproval)).status).toBe(200)
    updateStatus = 502
    const failed = await call('page-update', { taskId: 'refund-inspection', runId: 'run_6', approvalId: 'apr_6', pageId: 'page-1', content })
    expect(failed.status).toBe(502)
    expect(failed.body.error.code).toBe('service-unavailable')
    updateStatus = 200
    const retried = await call('page-update', { taskId: 'refund-inspection', runId: 'run_6', approvalId: 'apr_6', pageId: 'page-1', content })
    expect(retried.status).toBe(200)
    expect(retried.body.value.versionId).toBe('ver-2')

    // After the lease is revoked (account switch/teardown) every bridge call is rejected.
    lease.revoke()
    expect((await call('identity')).status).toBe(401)
  })

  it('rejects team-mismatched approvals and unknown approvals', async () => {
    const { call } = await startBridge((request, res) => {
      if (request.url === '/api/v1/webpages/page-1') return json(res, 200, page({ team_id: 'team-other' }))
      json(res, 404, {})
    }, { now: () => Date.parse('2027-01-01T09:05:00Z') })
    const team = await call('approval-request', APPROVAL)
    expect(team.status).toBe(403)
    expect(team.body.error.code).toBe('team-forbidden')
    const unknown = await call('page-update', { taskId: 'refund-inspection', runId: 'run_1', approvalId: 'apr_unknown', pageId: 'page-1', content: CONTENT })
    expect(unknown.status).toBe(403)
    expect(unknown.body.error.code).toBe('approval-not-authorized')
  })
})

describe('desktop cloud bot workspace gateway lease', () => {
  it('forwards install/update/grant/task methods to /api/v1/bots with the account JWT and rejects foreign leases', async () => {
    const upstream = await fixtureServer((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bots/installs?scope=all') {
        return json(res, 200, { installs: [{ id: 'inst-1', scope: 'personal' }] })
      }
      if (request.method === 'POST' && request.url === '/api/v1/bots/installs/inst-1/upgrade') {
        return json(res, 200, { install: { id: 'inst-1', source: { version: '2.0.0' } }, update: { latestVersion: '2.0.0' } })
      }
      if (request.method === 'DELETE' && request.url === '/api/v1/bots/installs/inst-1/grants/grant-1') {
        return json(res, 200, { deleted: 'grant-1', removed: true })
      }
      if (request.method === 'PUT' && request.url === '/api/v1/bots/tasks/task-1') {
        return json(res, 200, { task: { id: 'task-1' } })
      }
      if (request.method === 'POST' && request.url === '/api/v1/bots/approvals/apr-1/decision') {
        return json(res, 200, { approval: { id: 'apr-1', status: 'approved' } })
      }
      json(res, 404, { detail: 'not found' })
    })
    cleanups.push(upstream.close)
    const gateway = await startPengbaoGateway({
      jwt: 'account-jwt',
      botWorkspaceUpstreamUrl: `${upstream.url}/api/v1/bots`
    })
    cleanups.push(() => gateway.stop())
    const lease = gateway.createBotWorkspaceLease()
    expect(lease.baseUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/bot-workspace$/u)
    const call = async (path: string, method = 'GET', body?: unknown, token = lease.capabilityToken) => {
      const response = await fetch(`${gateway.url}/bot-workspace${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      })
      return { status: response.status, body: await response.json() as Record<string, any> }
    }
    expect((await call('/installs?scope=all')).body).toEqual({ installs: [{ id: 'inst-1', scope: 'personal' }] })
    expect((await call('/installs/inst-1/upgrade', 'POST', { acceptNewPermissions: true })).body.update.latestVersion).toBe('2.0.0')
    expect((await call('/installs/inst-1/grants/grant-1', 'DELETE')).body.removed).toBe(true)
    expect((await call('/tasks/task-1', 'PUT', { name: 'x' })).body.task.id).toBe('task-1')
    expect((await call('/approvals/apr-1/decision', 'POST', { decision: 'approve' })).body.approval.status).toBe('approved')
    expect((await call('/installs?scope=all', 'GET', undefined, 'foreign')).status).toBe(401)
    const calls = upstream.requests
    for (const request of calls) expect(request.authorization).toBe('Bearer account-jwt')
    expect(calls.map(request => `${request.method} ${request.url}`)).toEqual([
      'GET /api/v1/bots/installs?scope=all',
      'POST /api/v1/bots/installs/inst-1/upgrade',
      'DELETE /api/v1/bots/installs/inst-1/grants/grant-1',
      'PUT /api/v1/bots/tasks/task-1',
      'POST /api/v1/bots/approvals/apr-1/decision'
    ])
  })
})

describe('desktop bot bridge pengbao-data v1 endpoints', () => {
  it('proxies the pengbao-data v1 raw inspection and report approval routes with the caller token', async () => {
    const tools = {
      contract_version: '2027-01-01',
      context: {
        projects: [{ id: 'p-1', slug: 'ecombus', name: '电商', role: 'analyst', ecombus_scoped: true }],
        ecombus: { bound: true, status: 'active', valid: true, shop_count: 2 }
      },
      tools: [{ id: 'refund.inspect', method: 'POST', path: '/api/v1/bot/refund-inspections/run', available: true }]
    }
    const rawInspection = {
      contract_version: '2027-01-01', run_id: 'run_raw_1', status: 'anomaly', has_anomalies: true,
      business_date: '2027-01-01', compare_date: '2026-12-25', timezone: 'Asia/Shanghai',
      calibres: { pre_shipment: {}, post_shipment: {}, total: {} },
      anomalies: [{ code: 'refund_rate_spike', calibre: 'pre_shipment' }],
      findings: [], source: { type: 'semantic_model', availability: 'available', updated_at: '2027-01-01T08:00:00Z' },
      report_draft: { id: 'draft_1', target: { resource_id: 'res-1', version_id: 'ver-1', url: 'https://pages.example/page-1' } }
    }
    const submitResponse = {
      contract_version: '2027-01-01', reused: false,
      approval: { id: 'appr_1', approval_id: 'appr_1', draft_id: 'draft_1', status: 'pending', effective_status: 'pending' }
    }
    const approvalGet = {
      contract_version: '2027-01-01', id: 'appr_1', approval_id: 'appr_1', draft_id: 'draft_1',
      status: 'approved', effective_status: 'approved', apply_status: 'applied',
      applied_version_id: 'ver-2', target: { version_id: 'ver-1' }
    }
    const cancelResponse = { contract_version: '2027-01-01', cancelled: true }
    let submitStatus = 200
    let submitBody: unknown = submitResponse
    const { call, upstream } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') return json(res, 200, tools)
      if (request.method === 'POST' && request.url === '/api/v1/bot/refund-inspections/run') return json(res, 200, rawInspection)
      if (request.method === 'POST' && request.url === '/api/v1/bot/report-drafts/draft_1/submit') {
        return json(res, submitStatus, submitBody)
      }
      if (request.method === 'GET' && request.url === '/api/v1/bot/report-approvals/appr_1') return json(res, 200, approvalGet)
      if (request.method === 'POST' && request.url === '/api/v1/bot/report-drafts/draft_1/cancel') return json(res, 200, cancelResponse)
      json(res, 404, { detail: { code: 'not_found', message: 'not found' } })
    })

    const inspected = await call('data-inspect', {
      definition: { id: 'refund-inspection', evaluator: 'refund-inspection', thresholds: { default: 2 } },
      binding: { taskId: 'refund-inspection', webpageId: 'page-1', thresholdPp: 3 },
      dryRun: false
    })
    expect(inspected.status).toBe(200)
    expect(inspected.body).toEqual({ ok: true, value: rawInspection })
    expect(upstream.requests.map(request => `${request.method} ${request.url}`)).toEqual([
      'GET /api/v1/bot/tools', 'POST /api/v1/bot/refund-inspections/run'
    ])
    expect(upstream.requests[1]?.authorization).toBe('Bearer account-jwt-token')
    expect(upstream.requests[1]?.body).toEqual({
      project: 'ecombus',
      source: { type: 'semantic_model' },
      thresholds: { pp_change_abs: 3, calibre_pp_change_abs: { pre_shipment: 3, post_shipment: 3, total: 3 } },
      create_draft: true,
      report_target_resource_id: 'page-1',
      evidence_limit: 20
    })

    // Dry runs never create a draft or bind a report target.
    const dry = await call('data-inspect', {
      definition: { id: 'refund-inspection', evaluator: 'refund-inspection' },
      binding: { taskId: 'refund-inspection', webpageId: 'page-1', thresholdPp: 2 },
      dryRun: true
    })
    expect(dry.status).toBe(200)
    expect((upstream.requests.at(-1)?.body as Record<string, any>).create_draft).toBe(false)
    expect((upstream.requests.at(-1)?.body as Record<string, any>).report_target_resource_id).toBeNull()

    // Unknown evaluators and malformed targets fail closed before calling upstream.
    const beforeInvalid = upstream.requests.length
    expect((await call('data-inspect', {
      definition: { id: 'custom', evaluator: 'metric-threshold' }, binding: {}, dryRun: false
    })).body.error.code).toBe('unsupported_evaluator')
    expect((await call('data-inspect', {
      definition: { id: 'refund-inspection' }, binding: { webpageId: '../escape' }, dryRun: false
    })).body.error.code).toBe('invalid_arguments')
    expect(upstream.requests).toHaveLength(beforeInvalid)

    // Submit forwards only contract fields and returns the raw response for the runtime to validate.
    const submitted = await call('report-submit', { draftId: 'draft_1', expiresInSeconds: 900, note: ' 请核对 ' })
    expect(submitted.status).toBe(200)
    expect(submitted.body).toEqual({ ok: true, value: submitResponse })
    const submitRequest = upstream.requests.at(-1)
    expect(`${submitRequest?.method} ${submitRequest?.url}`).toBe('POST /api/v1/bot/report-drafts/draft_1/submit')
    expect(submitRequest?.authorization).toBe('Bearer account-jwt-token')
    expect(submitRequest?.body).toEqual({ expires_in_seconds: 900, note: '请核对' })
    for (const invalid of [
      { draftId: 'draft_1', extra: true },
      { draftId: '../draft_1' },
      { draftId: 'draft_1', expiresInSeconds: 59 },
      { draftId: 'draft_1', expiresInSeconds: 86_401 },
      { draftId: 'draft_1', note: 'x'.repeat(1001) }
    ]) {
      expect((await call('report-submit', invalid)).body.error.code, JSON.stringify(invalid)).toBe('invalid_arguments')
    }

    submitStatus = 409
    submitBody = { detail: { code: 'content_mismatch', message: '草稿内容已变化' } }
    const conflict = await call('report-submit', { draftId: 'draft_1' })
    expect(conflict.status).toBe(409)
    expect(conflict.body.error).toMatchObject({
      code: 'content_mismatch', message: '草稿内容已变化', details: { upstreamCode: 'content_mismatch' }
    })
    submitStatus = 410
    submitBody = { detail: { code: 'approval_expired', message: '审批已过期' } }
    const expired = await call('report-submit', { draftId: 'draft_1' })
    expect(expired.status).toBe(410)
    expect(expired.body.error).toMatchObject({ code: 'approval_expired', message: '审批已过期' })
    submitStatus = 403
    submitBody = { detail: { code: 'separate_approver_required', message: '需要独立审批人' } }
    const separate = await call('report-submit', { draftId: 'draft_1' })
    expect(separate.status).toBe(403)
    expect(separate.body.error).toMatchObject({
      code: 'permission-denied', message: '需要独立审批人', details: { upstreamCode: 'separate_approver_required' }
    })

    // Readback and cancel are raw GET/POST proxies; no local approve/reject route exists.
    const fetched = await call('report-get', { approvalId: 'appr_1' })
    expect(fetched.status).toBe(200)
    expect(fetched.body).toEqual({ ok: true, value: approvalGet })
    const getRequest = upstream.requests.at(-1)
    expect(`${getRequest?.method} ${getRequest?.url}`).toBe('GET /api/v1/bot/report-approvals/appr_1')
    expect(getRequest?.authorization).toBe('Bearer account-jwt-token')
    expect((await call('report-get', { approvalId: 'appr_1', extra: true })).body.error.code).toBe('invalid_arguments')
    expect((await call('report-get', { approvalId: 'bad/id' })).body.error.code).toBe('invalid_arguments')

    const cancelled = await call('report-cancel', { draftId: 'draft_1' })
    expect(cancelled.status).toBe(200)
    expect(cancelled.body).toEqual({ ok: true, value: cancelResponse })
    const cancelRequest = upstream.requests.at(-1)
    expect(`${cancelRequest?.method} ${cancelRequest?.url}`).toBe('POST /api/v1/bot/report-drafts/draft_1/cancel')
    expect(cancelRequest?.authorization).toBe('Bearer account-jwt-token')
    expect((await call('report-cancel', { draftId: 'draft_1', extra: true })).body.error.code).toBe('invalid_arguments')

    expect((await call('report-decide', { approvalId: 'appr_1', decision: 'approve' })).status).toBe(404)
    expect(upstream.requests.some(request => request.url.includes('/approve') || request.url.includes('/reject'))).toBe(false)
  })

  it('maps pending pengbao-data binding failures on data-inspect instead of returning fake data', async () => {
    const { call } = await startBridge((request, res) => {
      if (request.method === 'GET' && request.url === '/api/v1/bot/tools') {
        return json(res, 200, {
          context: { projects: [{ id: 'p-1', slug: 'ecombus', ecombus_scoped: true }], ecombus: { bound: false, valid: false } },
          tools: [{ id: 'refund.inspect', available: false, unavailable_reason: 'ecombus_binding_required' }]
        })
      }
      json(res, 500, { detail: 'unexpected upstream call' })
    })
    const result = await call('data-inspect', { definition: { id: 'refund-inspection' }, binding: {}, dryRun: false })
    expect(result.status).toBe(403)
    expect(result.body.error.code).toBe('ecombus_binding_required')
  })
})

describe('desktop bot host bridge client', () => {
  it('accepts only the loopback bot bridge and speaks the gateway protocol', async () => {
    expect(parseBridgeConfig(undefined)).toBeNull()
    expect(() => parseBridgeConfig({ baseUrl: 'https://evil.example/bot-bridge', token: 'b'.repeat(43) })).toThrow()
    expect(() => parseBridgeConfig({ baseUrl: 'http://127.0.0.1:43129/other', token: 'b'.repeat(43) })).toThrow()
    expect(() => parseBridgeConfig({ baseUrl: 'http://127.0.0.1:43129/bot-bridge', token: 'short' })).toThrow()

    const token = 'b'.repeat(43)
    let seen: Record<string, unknown> | undefined
    const client = createBotBridgeClient(
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token },
      {
        fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
          const headers = init?.headers as Record<string, string>
          seen = {
            url: String(url),
            method: init?.method,
            authorization: headers.authorization,
            body: JSON.parse(String(init?.body ?? '{}'))
          }
          return new Response(JSON.stringify({ ok: true, value: { snapshot: { ready: true } } }), { status: 200 })
        }) as typeof fetch
      }
    )
    expect(client).not.toBeNull()
    const value = await client?.bridges.data.snapshot({ definition: { id: 'refund-inspection' }, binding: null })
    expect(value).toEqual({ snapshot: { ready: true } })
    expect(seen).toMatchObject({
      url: 'http://127.0.0.1:43129/bot-bridge/data-snapshot',
      method: 'POST',
      authorization: `Bearer ${token}`,
      body: { definition: { id: 'refund-inspection' }, binding: null }
    })

    const failing = createBotBridgeClient(
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token },
      {
        fetchImpl: (async () => new Response(JSON.stringify({ ok: false, error: { code: 'permission-denied', message: '无权访问' } }), { status: 403 })) as typeof fetch
      }
    )
    await expect(failing?.bridges.page.update({ pageId: 'page-1' })).rejects.toMatchObject({ message: '无权访问', code: 'permission-denied' })
  })

  it('exposes data.inspect and report readback/cancel methods without external decision forwarding', async () => {
    const token = 'b'.repeat(43)
    const seen: Array<{ url: string, method?: string, body?: unknown }> = []
    const okClient = createBotBridgeClient(
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token },
      {
        fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
          seen.push({ url: String(url), method: init?.method, body: JSON.parse(String(init?.body ?? '{}')) })
          return new Response(JSON.stringify({ ok: true, value: { ok: true } }), { status: 200 })
        }) as typeof fetch
      }
    )
    expect(okClient).not.toBeNull()
    expect(Object.keys(okClient!.bridges.report).sort()).toEqual(['cancelDraft', 'getApproval', 'submitApproval'])
    await okClient!.bridges.data.inspect({ definition: { id: 'refund-inspection' }, dryRun: true })
    await okClient!.bridges.report.submitApproval({ draftId: 'draft_1', note: '核对' })
    await okClient!.bridges.report.getApproval({ approvalId: 'appr_1' })
    await okClient!.bridges.report.cancelDraft({ draftId: 'draft_1' })
    expect(seen.map(call => `${call.method} ${call.url}`)).toEqual([
      'POST http://127.0.0.1:43129/bot-bridge/data-inspect',
      'POST http://127.0.0.1:43129/bot-bridge/report-submit',
      'POST http://127.0.0.1:43129/bot-bridge/report-get',
      'POST http://127.0.0.1:43129/bot-bridge/report-cancel'
    ])

    const failing = createBotBridgeClient(
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token },
      {
        fetchImpl: (async () => new Response(JSON.stringify({
          ok: false,
          error: { code: 'content_mismatch', message: '草稿内容已变化', details: { upstreamCode: 'content_mismatch' } }
        }), { status: 409 })) as typeof fetch
      }
    )
    await expect(failing?.bridges.report.submitApproval({ draftId: 'draft_1' })).rejects.toMatchObject({
      message: '草稿内容已变化',
      code: 'content_mismatch',
      status: 409,
      httpStatus: 409,
      upstreamCode: 'content_mismatch',
      details: { upstreamCode: 'content_mismatch' }
    })
  })

  it('keeps a bare Profile bootable when the bundled ds-bot runtime is not projected', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-bot-host-missing-'))
    const profile = join(home, 'profiles', 'desktop')
    await mkdir(profile, { recursive: true })
    await writeFile(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop', private: true, dependencies: {} }))
    const warnings: string[] = []
    const ctx = {
      get: (name: string) => name === 'profileContext' ? { dir: profile } : undefined,
      logger: { warn: (message: string) => warnings.push(message) }
    }
    try {
      await expect(applyBotHost(ctx, {})).resolves.toBeUndefined()
      expect(warnings.join('\n')).toContain('vendored ds-bot runtime is unavailable')
    } finally {
      await rm(home, { recursive: true, force: true })
    }
  })
})

describe('desktop bot identity resolution', () => {
  it('uses the authenticated audience teams and falls back to the verified user on failure', async () => {
    const fallback = fallbackBotIdentity({ id: 'u-1', name: '甲', email: 'a@example.test', role: 'user' })
    expect(fallback).toEqual({ id: 'u-1', name: '甲', teams: [], isAdmin: false })

    const resolved = await resolveBotIdentity(
      { id: 'u-1', name: '甲', role: 'user' },
      'token',
      {
        baseUrl: 'https://example.test',
        fetch: (async () => new Response(JSON.stringify({
          teams: [{ id: 'team-1', name: '一队' }, { id: '' }, null],
          user: { id: 'u-1', name: '甲甲', role: 'admin' }
        }), { status: 200 })) as typeof fetch
      }
    )
    expect(resolved).toEqual({ id: 'u-1', name: '甲甲', teams: [{ id: 'team-1', name: '一队' }], isAdmin: true })

    const offline = await resolveBotIdentity(
      { id: 'u-1', name: '甲', role: 'user' },
      'token',
      { baseUrl: 'https://example.test', fetch: (async () => { throw new Error('offline') }) as typeof fetch }
    )
    expect(offline).toEqual(fallback)
  })
})
