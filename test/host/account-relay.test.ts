import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../../src/main/enterprise/bot-runtime-overlay'
import { startPengbaoGateway } from '../../src/main/enterprise/gateway'
import { preparePengbaoProviderOverlay } from '../../src/main/enterprise/provider-overlay'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject } from '../../src/main/mobile/mobile-conversation'
import { resolveBundledBotRuntime } from '../../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { ensureHostBundle, hostBundle } from './host-bundle-helper'

function object(value: unknown) {
  if (!isObject(value)) throw new Error('Missing object')
  return value
}

it('routes mobile calls through the real Host and private gateway, keeping approvals and other sessions local', async () => {
  await ensureHostBundle()
  const home = await mkdtemp(join(tmpdir(), 'pengbao-relay-'))
  const profile = join(home, 'profiles', 'desktop')
  await mkdir(profile, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-desktop', private: true, dependencies: {},
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } }
  }))
  await writeFile(join(profile, 'cordis.patch.yml'), `- id: agent-default-model
  config:
    provider: pengbao
    model: deepseek-fixture
`)
  const upstream = vi.fn(async () => {
    const delta = (content: string, finish: string | null) => 'data: ' + JSON.stringify({
      id: 'fixture', model: 'deepseek-fixture', object: 'chat.completion.chunk', created: 1,
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: finish }]
    }) + '\n\n'
    return new Response(delta('relay-reply', null) + delta('', 'stop') + 'data: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' }
    })
  })
  const gateway = await startPengbaoGateway({ jwt: 'fixture-only', fetch: upstream })
  const model = await preparePengbaoProviderOverlay(home, 'desktop', {
    gatewayUrl: gateway.url, models: [{ id: 'deepseek-fixture' }]
  })
  const host = new DesktopHostProcess({
    node: createRequire(import.meta.url)('electron'), entry: hostBundle,
    runtimeDir: resolve('.'), projectDir: profile, dshHome: home, profile: 'desktop',
    environment: {
      DSH_DESKTOP_PATCH_FILE: await writeDesktopProductPatch(home),
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([model])
    },
    // The real Host must accept the optional speech lease beside the legacy account credential.
    privateHandoff: () => ({
      gatewayUrl: gateway.url, capabilityToken: gateway.capabilityToken,
      audio: { gatewayUrl: gateway.url, capabilityToken: gateway.createAudioLease().capabilityToken }
    }),
    primaryRuntime: join(home, 'unused-runtime')
  })
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('Missing server')
  const frames: Record<string, unknown>[] = []
  server.on('connection', peer => {
    peer.on('message', data => frames.push(object(JSON.parse(data.toString()))))
  })
  const relay = new AccountRelay({
    directory: join(home, 'mobile'), onChange: () => {},
    connect: url => {
      expect(url.href).toBe('wss://pengbao.ecombus.net/api/v1/desktop/relay')
      return new WebSocket('ws://127.0.0.1:' + address.port)
    }
  })
  try {
    const ready = await host.start()
    const cookie = await host.readyCookie()
    const hostCall = async (method: string, args: object) => {
      const rpcId = randomUUID()
      const response = await fetch(new URL('/api/' + method, ready.url), {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } })
      })
      expect(response.ok).toBe(true)
      const body = object(await response.json())
      return object(body.result)
    }
    // A conversation created on the desktop itself, not through the phone relay.
    const desktopCreated = await hostCall('session/create', { request: {} })
    expect(desktopCreated.ok).toBe(true)
    const desktopSessionId = object(desktopCreated.value).sessionId
    expect(desktopSessionId).toBeTypeOf('string')
    expect(await hostCall('session/prompt', {
      request: {
        sessionId: desktopSessionId, requestId: randomUUID(), mode: 'queue',
        content: [{ type: 'text', text: 'desktop hello' }]
      }
    })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream).toHaveBeenCalled(), { timeout: 10_000 })

    relay.update({ token: 'fixture-access', accountId: 'fixture-account' })
    relay.setHost({ origin: ready.url, cookie })
    await vi.waitFor(() => expect(frames[0]?.type).toBe('hello'))
    const peer = [...server.clients][0]
    if (!peer) throw new Error('Missing desktop')
    const session = randomUUID()
    let seq = 0
    const send = (frame: object) => peer.send(JSON.stringify({ session_id: session, ...frame }))
    const data = (payload: object) => send({ type: 'data', seq: ++seq, payload })
    const replies = () => frames.filter(frame => frame.type === 'data').map(frame => object(frame.payload))
    const call = async (method: string, request: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args: { request } } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    const rawCall = async (method: string, args: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    send({ type: 'ready', device_id: frames[0]?.device_id })
    send({ type: 'connect' })
    await vi.waitFor(() => expect(frames[1]?.type).toBe('accept'))
    send({ type: 'connected' })
    data({ type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } })
    await vi.waitFor(() => expect(replies()[0]).toMatchObject({ type: 'item', value: { type: 'ready', host: {} } }), { timeout: 5000 })
    for (const method of ['session/create', 'session/prompt', '$events/result', 'account/signIn', 'terminal/open']) {
      expect(await call(method, { sessionId: 'local' })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    }
    const created = await call('session/create', {})
    expect(created.ok).toBe(true)
    const sessionId = object(created.value).sessionId
    expect(sessionId).toBeTypeOf('string')
    data({ type: 'open', endpoint: 'session/follow', streamId: 'chat',
      payload: { args: { request: { address: { kind: 'session', sessionId }, assistantStream: true } } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'chat')).toMatchObject({ type: 'item' }), { timeout: 5000 })
    expect(await call('session/prompt', { sessionId, requestId: randomUUID(), mode: 'queue',
      content: [{ type: 'text', text: 'hello' }] })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 10_000 })
    await vi.waitFor(() => expect(JSON.stringify(replies()).includes('relay-reply')).toBe(true), { timeout: 10_000 })
    const listed = await call('session/list', {})
    const listedIds = (object(object(listed).value) as { items?: { sessionId?: unknown }[] }).items?.map(row => row.sessionId)
    expect(listed).toMatchObject({ ok: true })
    expect(listedIds).toContain(desktopSessionId)
    expect(listedIds).toContain(sessionId)

    // The phone opens, reads history, and writes to the desktop conversation.
    data({ type: 'open', endpoint: 'session/follow', streamId: 'desktop-chat',
      payload: { args: { request: { address: { kind: 'session', sessionId: desktopSessionId }, assistantStream: true } } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'desktop-chat')).toMatchObject({ type: 'item' }), { timeout: 5000 })
    const page = await call('session/page', { address: { kind: 'session', sessionId: desktopSessionId } })
    expect(page).toMatchObject({ ok: true })
    expect(JSON.stringify(page)).toContain('desktop hello')
    expect(await call('session/prompt', { sessionId: desktopSessionId, requestId: randomUUID(), mode: 'queue',
      content: [{ type: 'text', text: 'from phone' }] })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream.mock.calls.length).toBeGreaterThanOrEqual(3), { timeout: 10_000 })
    await vi.waitFor(() => expect(JSON.stringify(replies().filter(row => row.streamId === 'desktop-chat')).includes('relay-reply')).toBe(true), { timeout: 10_000 })
    const wire = JSON.stringify(replies())
    for (const sensitive of [home, cookie, gateway.capabilityToken, 'fixture-access', 'fixture-only']) {
      expect(wire.includes(sensitive)).toBe(false)
    }

    // Real Host file bytes come back as multipart; the relay returns base64 JSON
    // confined to the addressed session's workspace.
    const workspace = join(home, 'workspace')
    await mkdir(workspace, { recursive: true })
    const content = 'hello relay file'
    await writeFile(join(workspace, 'report.txt'), content)
    const fileSession = object(object(await hostCall('session/create', { request: { cwd: workspace } })).value).sessionId
    expect(fileSession).toBeTypeOf('string')
    expect(await rawCall('session/list', {})).toMatchObject({ ok: true })
    const stat = await rawCall('workspaceFiles/stat', { workspaceFileScopeId: fileSession, path: 'report.txt' })
    expect(stat).toMatchObject({ ok: true, value: { bytes: Buffer.byteLength(content) } })
    expect(String(object(stat.value).absolutePath)).toMatch(/report\.txt$/u)
    const read = await rawCall('workspaceFiles/readBytes', {
      workspaceFileScopeId: fileSession, path: 'report.txt', options: { range: { offset: 0, length: 1024 } }
    })
    expect(read).toMatchObject({
      ok: true, value: { offset: 0, eof: true, bytes: Buffer.byteLength(content) }
    })
    expect(Buffer.from(String(object(read.value).data), 'base64').toString('utf8')).toBe(content)
    expect(await rawCall('workspaceFiles/stat', { workspaceFileScopeId: fileSession, path: '/etc/passwd' }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })

    send({ type: 'data', seq, payload: {} })
    await vi.waitFor(() => expect(relay.connected).toBe(false))
    expect(frames.at(-1)).toMatchObject({ type: 'disconnect', session_id: session })
  } finally {
    relay.stop()
    server.close()
    await host.stop()
    await gateway.stop()
    await rm(home, { recursive: true, force: true })
  }
}, 120_000)

const REAL_HOST_JWT = 'fixture-account-jwt'
const REAL_HOST_IDENTITY = {
  id: 'fixture-account',
  name: '甲',
  teams: [{ id: 'team-real', name: '测试团队' }],
  isAdmin: false
} as const

function dataCalibre(overrides: {
  numeratorOrders: number
  numeratorAmount: number
  denominatorOrders: number
  denominatorAmount: number
  ratePct: number
  ppChange: number
  label: string
}) {
  return {
    numerator: { orders: overrides.numeratorOrders, amount: overrides.numeratorAmount },
    denominator: { orders: overrides.denominatorOrders, amount: overrides.denominatorAmount },
    rates: { order_refund_rate: overrides.ratePct / 100, amount_refund_rate: overrides.ratePct / 100 },
    rates_percent: { order_refund_rate: overrides.ratePct, amount_refund_rate: overrides.ratePct },
    pp_change: { order_refund_rate: overrides.ppChange, amount_refund_rate: overrides.ppChange },
    previous: {
      available: true,
      numerator: { orders: 0, amount: 0 },
      denominator: { orders: overrides.denominatorOrders, amount: overrides.denominatorAmount },
      rates: { order_refund_rate: 0, amount_refund_rate: 0 },
      rates_percent: { order_refund_rate: 0, amount_refund_rate: 0 }
    },
    label: overrides.label,
    status: 'anomaly'
  }
}

async function startRealHostDataFixture() {
  const state = {
    approvalState: 'pending' as 'pending' | 'applied',
    inspectionMode: 'ok' as 'ok' | 'forbidden' | 'invalid',
    submittedAt: new Date().toISOString(),
    inspectionBody: undefined as Record<string, unknown> | undefined,
    requests: [] as Array<{ method: string, url: string, authorization: string, body: unknown }>
  }
  const inspection = () => {
    const now = new Date().toISOString()
    return {
      contract_version: '2027-01-01',
      run_id: 'run_data_real_1',
      status: 'anomaly',
      has_anomalies: true,
      business_date: '2027-01-01',
      compare_date: '2026-12-25',
      timezone: 'Asia/Shanghai',
      comparison_data_present: true,
      comparison: { available: true, status: 'normal' },
      calibres: {
        pre_shipment: dataCalibre({ numeratorOrders: 2, numeratorAmount: 200, denominatorOrders: 10, denominatorAmount: 1000, ratePct: 20, ppChange: 20, label: '发货前退款' }),
        post_shipment: dataCalibre({ numeratorOrders: 1, numeratorAmount: 100, denominatorOrders: 4, denominatorAmount: 400, ratePct: 25, ppChange: 25, label: '发货后退款' }),
        total: dataCalibre({ numeratorOrders: 3, numeratorAmount: 300, denominatorOrders: 10, denominatorAmount: 1000, ratePct: 20, ppChange: 20, label: '全部退款' })
      },
      anomalies: [{
        code: 'refund_rate_spike', calibre: 'pre_shipment', metric: 'order_refund_rate',
        current_rate_percent: 20, previous_rate_percent: 0, pp_change: 20,
        threshold: { kind: 'pp_change_abs', value: 3, unit: 'percentage_points' },
        numerator: { orders: 2, amount: 200 }, denominator: { orders: 10, amount: 1000 },
        suggestions: ['核对退款单'], factors_to_verify: ['活动叠加'], causality_note: '不推测原因，请人工核查。'
      }, {
        code: 'amount_refund_rate_spike', calibre: 'post_shipment', metric: 'amount_refund_rate',
        current_rate_percent: 25, previous_rate_percent: 0, pp_change: 25,
        threshold: { kind: 'pp_change_abs', value: 3, unit: 'percentage_points' },
        numerator: { orders: 1, amount: 100 }, denominator: { orders: 4, amount: 400 },
        suggestions: ['核对发货后退款'], factors_to_verify: ['物流延迟'], causality_note: '不构成因果结论'
      }],
      findings: [],
      source: {
        type: 'semantic_model', project_slug: 'ecombus', availability: 'available',
        latest_business_date: '2027-01-01', lag_days: 0, updated_at: now, mdl_version: 3
      },
      calibre_definition: { definition_version: 'refund-rate.v1', effective_refund_statuses: ['APPROVED', 'FINISHED'] },
      report_draft: {
        id: 'draft_real_1', title: '经营退款巡检报告',
        target: {
          resource_id: 'res-page-1', kind: 'webpage', external_id: 'page-1',
          version: 1, version_id: 'ver-1', url: 'https://pages.example/page-1'
        }
      }
    }
  }
  const approval = () => {
    const now = new Date().toISOString()
    const applied = state.approvalState === 'applied'
    return {
      contract_version: '2027-01-01',
      id: 'appr_real_1', approval_id: 'appr_real_1', draft_id: 'draft_real_1', project_id: 'p-real',
      status: applied ? 'approved' : 'pending',
      effective_status: applied ? 'approved' : 'pending',
      apply_status: applied ? 'applied' : 'none',
      content_hash: 'a'.repeat(64), binding_digest: 'b'.repeat(64),
      target: {
        resource_id: 'res-page-1', kind: 'webpage', external_id: 'page-1',
        version: applied ? 2 : 1, version_id: applied ? 'ver-2' : 'ver-1', url: 'https://pages.example/page-1'
      },
      required_permission: 'write', requested_by: REAL_HOST_IDENTITY.id, requested_at: state.submittedAt,
      separate_approver: true,
      expires_at: new Date(Date.now() + 3_600_000).toISOString(), expired: false,
      decided_by: applied ? 'fixture-approver' : null,
      decided_at: applied ? now : null,
      decision_note: null,
      applied_by: applied ? 'fixture-approver' : null,
      applied_at: applied ? now : null,
      applied_version_id: applied ? 'ver-2' : null,
      applied_version: applied ? 2 : null,
      previous_version_id: applied ? 'ver-1' : null,
      apply_attempts: applied ? 1 : 0,
      apply_error: null, apply_error_detail: '', replayed: false,
      created_at: state.submittedAt, updated_at: now
    }
  }
  const sendJson = (res: import('node:http').ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  const server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8')
      let body: unknown = undefined
      if (text !== '') {
        try { body = JSON.parse(text) } catch { body = text }
      }
      const url = req.url ?? ''
      const authorization = typeof req.headers.authorization === 'string' ? req.headers.authorization : ''
      state.requests.push({ method: req.method ?? '', url, authorization, body })
      if (authorization !== `Bearer ${REAL_HOST_JWT}`) return sendJson(res, 401, { detail: { code: 'unauthorized', message: 'unauthorized' } })
      if (req.method === 'GET' && url === '/api/v1/bot/tools') {
        return sendJson(res, 200, {
          contract_version: '2027-01-01',
          context: {
            projects: [{ id: 'p-real', slug: 'ecombus', name: '电商', role: 'analyst', ecombus_scoped: true }],
            ecombus: { bound: true, status: 'active', valid: true, shop_count: 2 }
          },
          tools: [{ id: 'refund.inspect', method: 'POST', path: '/api/v1/bot/refund-inspections/run', available: true }]
        })
      }
      if (req.method === 'POST' && url === '/api/v1/bot/refund-inspections/run') {
        state.inspectionBody = object(body)
        if (state.inspectionMode === 'forbidden') {
          return sendJson(res, 403, { detail: { code: 'shop_scope_forbidden', message: '越权店铺范围' } })
        }
        if (state.inspectionMode === 'invalid') {
          return sendJson(res, 200, { contract_version: '2027-01-01', status: 'normal' })
        }
        return sendJson(res, 200, inspection())
      }
      if (req.method === 'POST' && url === '/api/v1/bot/report-drafts/draft_real_1/submit') {
        state.submittedAt = new Date().toISOString()
        return sendJson(res, 200, { contract_version: '2027-01-01', reused: false, approval: approval() })
      }
      if (req.method === 'GET' && url === '/api/v1/bot/report-approvals/appr_real_1') {
        return sendJson(res, 200, approval())
      }
      if (req.method === 'POST' && url === '/api/v1/bot/report-drafts/draft_real_1/cancel') {
        return sendJson(res, 200, { contract_version: '2027-01-01', id: 'draft_real_1', status: 'cancelled' })
      }
      sendJson(res, 404, { detail: { code: 'not_found', message: 'not found' } })
    })
  })
  await new Promise<void>(resolvePromise => server.listen(0, '127.0.0.1', resolvePromise))
  const address = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${address.port}`,
    state,
    close: () => new Promise<void>(resolvePromise => {
      server.closeAllConnections()
      server.close(() => resolvePromise())
    })
  }
}

const botGenerationManifest = resolve('.build', 'pengbao-bot', 'generation', 'manifest.json')

// The focused Windows suite cannot resolve ds-bot's host peer packages from a temp profile; macOS runs this real-Host check.
it.skipIf(process.platform === 'win32' || !existsSync(botGenerationManifest))('tunnels DS Bot calls and feed through the real Host ds-bot plugin', async () => {
  await ensureHostBundle()
  const root = resolve('.')
  const bundle = resolveBundledBotRuntime(root)
  if (bundle === undefined) throw new Error('Expected the prepared bundled bot runtime')
  const home = await mkdtemp(join(tmpdir(), 'pengbao-dsbot-relay-'))
  const workspace = await mkdtemp(join(tmpdir(), 'pengbao-dsbot-relay-ws-'))
  const productPatch = await writeDesktopProductPatch(home)
  const patch = await prepareHostPluginSourcesPatch(home, productPatch, join(root, 'package.json'))
  const notes: string[] = []
  await prepareDesktopProfileForHost({
    dshHome: home, runtimeDir: root, safeMode: false, note: line => notes.push(line), botRuntime: bundle
  })
  expect(notes.filter(line => /failed/iu.test(line))).toEqual([])
  const dataFixture = await startRealHostDataFixture()
  const bridgeNotifications: Array<Record<string, unknown>> = []
  const gateway = await startPengbaoGateway({
    jwt: REAL_HOST_JWT,
    fetch,
    botBridge: {
      getIdentity: () => ({ ...REAL_HOST_IDENTITY, teams: [...REAL_HOST_IDENTITY.teams] }),
      dataBaseUrl: dataFixture.url,
      openWebuiBaseUrl: dataFixture.url,
      onNotify: payload => { bridgeNotifications.push(payload) }
    }
  })
  const bridgeLease = gateway.createBotBridgeLease(REAL_HOST_IDENTITY.id)
  const overlay = await preparePengbaoBotRuntimeOverlay(home, {
    ...defaultBotRuntimeSettings(),
    bridge: { baseUrl: bridgeLease.baseUrl, token: bridgeLease.capabilityToken }
  })
  const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }
  const host = new DesktopHostProcess({
    node: createRequire(import.meta.url)('electron'), entry: hostBundle,
    runtimeDir: root, projectDir: join(home, 'profiles', 'desktop'), dshHome: home, profile: 'desktop',
    environment: {
      DSH_DESKTOP_PATCH_FILE: patch,
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([overlay]),
      DSH_CLIENT_VERSION: packageJson.version,
      DSH_DESKTOP_PRODUCT_NAME: '鹏宝',
      PENGBAO_DESKTOP_VERSION: packageJson.version,
      PENGBAO_WORKSPACE_ROOT: workspace,
      npm_config_offline: 'true',
      npm_config_update_notifier: 'false',
      npm_config_registry: 'http://127.0.0.1:1',
      npm_config_store_dir: join(home, 'pnpm-store')
    },
    primaryRuntime: join(home, 'unused-runtime')
  })
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('Missing server')
  const frames: Record<string, unknown>[] = []
  server.on('connection', peer => {
    peer.on('message', data => frames.push(object(JSON.parse(data.toString()))))
  })
  const relay = new AccountRelay({
    directory: join(home, 'mobile'), onChange: () => {},
    connect: () => new WebSocket('ws://127.0.0.1:' + address.port)
  })
  try {
    const ready = await host.start()
    const cookie = await host.readyCookie()
    relay.update({ token: 'fixture-access', accountId: 'fixture-account' })
    relay.setHost({ origin: ready.url, cookie })
    await vi.waitFor(() => expect(frames[0]?.type).toBe('hello'))
    const peer = [...server.clients][0]
    if (!peer) throw new Error('Missing desktop')
    const session = randomUUID()
    let seq = 0
    const send = (frame: object) => peer.send(JSON.stringify({ session_id: session, ...frame }))
    const data = (payload: object) => send({ type: 'data', seq: ++seq, payload })
    const replies = () => frames.filter(frame => frame.type === 'data').map(frame => object(frame.payload))
    const call = async (method: string, args: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    const botCall = (endpoint: string, payload?: object) => call('dsBot/call', {
      endpoint, ...(payload === undefined ? {} : { payload })
    })
    const botValue = async (endpoint: string, payload?: object) => {
      const result = object(await botCall(endpoint, payload))
      expect(result.ok, JSON.stringify(result)).toBe(true)
      return object(result.value)
    }
    send({ type: 'ready', device_id: frames[0]?.device_id })
    send({ type: 'connect' })
    await vi.waitFor(() => expect(frames[1]?.type).toBe('accept'))
    send({ type: 'connected' })
    await vi.waitFor(() => expect(relay.connected).toBe(true))

    // The Bot feed can open before the Host event stream, on its own mux stream.
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'feed', payload: { args: {} } })
    const feedItems = (streamId = 'feed') => replies().filter(row => row.streamId === streamId)
    await vi.waitFor(() => expect(feedItems().some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'hello')).toBe(true), { timeout: 10_000 })

    const hello = await botValue('hello')
    expect(hello).toMatchObject({ ok: true, value: { plugin: { name: 'ds-bot' }, api: 1 } })
    expect(Array.isArray(object(hello.value).capabilities)).toBe(true)

    // The phone can read the existing collaboration views through the real Host;
    // the desktop relay guards their query shape and leaves computer-only work-team
    // endpoints refused.
    const works = await botValue('pengbao-works', { limit: 5 })
    expect(works).toMatchObject({ ok: true, value: { works: [], calls: [], waits: [] } })
    const missingWork = await botValue('pengbao-work-detail', { id: 'missing-work' })
    expect(missingWork).toMatchObject({ ok: false, error: { code: 'bot/not-found' } })
    const refusedWorkQuery = await botValue('pengbao-works', { unexpected: true })
    expect(refusedWorkQuery).toMatchObject({ ok: false, error: { code: 'bot/refused' } })

    // Real Host business task: raw pengbao-data v1 calibres, external approval and mobile evidence.
    const hostBot = async (endpoint: string, payload: Record<string, unknown> = {}) => {
      const response = await fetch(new URL('/api/bot', ready.url), {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint, payload }),
        signal: AbortSignal.timeout(120_000)
      })
      expect(response.status).toBe(200)
      return object(await response.json())
    }
    const binding = await hostBot('pengbao-biztask-binding', {
      taskId: 'refund-inspection', webpageId: 'page-1', thresholdPp: 3
    })
    expect(binding).toMatchObject({ ok: true })
    const runResponse = await hostBot('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
    expect(runResponse).toMatchObject({ ok: true })
    const runValue = object(runResponse.value)
    const runId = String(object(runValue.run).id)
    expect(runValue.run).toMatchObject({ status: 'awaiting_approval', action: { status: 'pending_approval', pageId: 'page-1' } })
    expect(runValue.approval).toMatchObject({ id: 'appr_real_1', draftId: 'draft_real_1', external: true, interactiveOnly: true })
    expect(dataFixture.state.inspectionBody).toMatchObject({
      project: 'ecombus', create_draft: true, report_target_resource_id: 'page-1', thresholds: { pp_change_abs: 3 }
    })
    expect(dataFixture.state.requests.map(request => `${request.method} ${request.url}`)).toEqual([
      'GET /api/v1/bot/tools',
      'POST /api/v1/bot/refund-inspections/run',
      'POST /api/v1/bot/report-drafts/draft_real_1/submit'
    ])
    for (const request of dataFixture.state.requests) expect(request.authorization).toBe(`Bearer ${REAL_HOST_JWT}`)
    expect(bridgeNotifications).toHaveLength(1)
    const canonicalApprovalUrl = 'https://data.ecombus.net/report-approvals?approval_id=appr_real_1&draft_id=draft_real_1'

    const worksWithTask = await botValue('pengbao-works', { limit: 20 })
    expect(worksWithTask).toMatchObject({ ok: true, value: { calls: [], waits: [] } })
    const worksList = object(worksWithTask.value).works as unknown[]
    const synthetic = worksList.map(object).find(item => item.id === `biztask:${runId}`)
    expect(synthetic, JSON.stringify(worksList)).toBeDefined()
    expect(synthetic).toMatchObject({
      id: `biztask:${runId}`, kind: 'biztask', status: 'awaiting_approval', title: '退款巡检'
    })
    const mobileTask = object(synthetic?.businessTask)
    expect(mobileTask).toMatchObject({
      taskId: 'refund-inspection', runId, status: 'awaiting_approval', title: '退款巡检'
    })
    expect(String(mobileTask.message)).toContain('退款巡检')
    const evidence = object(mobileTask.evidence)
    expect(evidence).toMatchObject({
      status: 'anomaly', dataStatus: 'anomaly', contract_version: '2027-01-01', has_anomalies: true,
      business_date: '2027-01-01', compare_date: '2026-12-25', timezone: 'Asia/Shanghai',
      source: { project_slug: 'ecombus', availability: 'available', mdl_version: 3 }
    })
    const calibres = object(evidence.calibres)
    expect(object(calibres.pre_shipment)).toMatchObject({
      numerator: { orders: 2, amount: 200 }, denominator: { orders: 10, amount: 1000 },
      rates_percent: { order_refund_rate: 20, amount_refund_rate: 20 },
      pp_change: { order_refund_rate: 20, amount_refund_rate: 20 }
    })
    // Post-shipment uses the data-returned delivered-order denominator (4), never the paid-order fallback (10).
    expect(object(calibres.post_shipment)).toMatchObject({
      numerator: { orders: 1, amount: 100 }, denominator: { orders: 4, amount: 400 },
      rates_percent: { order_refund_rate: 25, amount_refund_rate: 25 },
      pp_change: { order_refund_rate: 25, amount_refund_rate: 25 }
    })
    expect(object(calibres.total).denominator).toEqual({ orders: 10, amount: 1000 })
    const anomalies = evidence.anomalies as unknown[]
    expect(anomalies).toHaveLength(2)
    expect(object(anomalies[0])).toMatchObject({ code: 'refund_rate_spike', calibre: 'pre_shipment', pp_change: 20 })
    expect(object(anomalies[0]).basis).toBeUndefined()
    expect(mobileTask.approval).toMatchObject({
      id: 'appr_real_1', approvalId: 'appr_real_1', draftId: 'draft_real_1', service: 'pengbao-data',
      external: true, interactiveOnly: true, status: 'pending', applyStatus: 'none', url: canonicalApprovalUrl
    })
    expect(mobileTask.allowedActions).toMatchObject({
      openExternalApproval: { allowed: true, where: 'pengbao-data', url: canonicalApprovalUrl },
      approve: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: canonicalApprovalUrl },
      reject: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: canonicalApprovalUrl },
      retry: { allowed: false, reason: 'computer_only', where: 'computer' },
      cancel: { allowed: false, reason: 'computer_only', where: 'computer', availableOnComputer: true }
    })
    const mobileWire = JSON.stringify(worksWithTask)
    for (const forbidden of ['ownerId', 'fixture-account', REAL_HOST_JWT, home, 'sql_digests', 'evidence_refs', 'basis']) {
      expect(mobileWire.includes(forbidden), forbidden).toBe(false)
    }
    if (process.env.PENGBAO_MOBILE_SAMPLE_OUT) {
      await writeFile(process.env.PENGBAO_MOBILE_SAMPLE_OUT, JSON.stringify(worksWithTask.value, null, 2) + '\n', 'utf8')
    }
    const detail = await botValue('pengbao-work-detail', { id: `biztask:${runId}` })
    expect(detail).toMatchObject({ ok: true, value: { work: { id: `biztask:${runId}` }, calls: [], waits: [], inbox: [] } })
    expect(object(detail.value).businessTask).toMatchObject({
      taskId: 'refund-inspection', runId, status: 'awaiting_approval',
      approval: { id: 'appr_real_1', url: canonicalApprovalUrl }
    })
    expect(object(object(detail.value).businessTask).evidence).toEqual(evidence)
    const directDetail = await botValue('pengbao-work-detail', { id: runId })
    expect(directDetail).toMatchObject({ ok: true, value: { businessTask: { runId } } })

    // External approval changes on the trusted data page; the mobile read path refreshes it via report.getApproval.
    dataFixture.state.approvalState = 'applied'
    const refreshedWorks = await botValue('pengbao-works', { limit: 20 })
    const refreshedTask = object(object((object(refreshedWorks.value).works as unknown[])
      .map(object).find(item => item.id === `biztask:${runId}`)).businessTask)
    expect(refreshedTask.approval).toMatchObject({
      status: 'approved', applyStatus: 'applied', appliedVersion: 2, url: canonicalApprovalUrl
    })
    expect(refreshedTask.allowedActions).toMatchObject({
      approve: { allowed: false, reason: 'not_pending', where: 'pengbao-data' },
      reject: { allowed: false, reason: 'not_pending', where: 'pengbao-data' }
    })
    expect(dataFixture.state.requests.some(request => request.url === '/api/v1/bot/report-approvals/appr_real_1' && request.method === 'GET')).toBe(true)
    expect(dataFixture.state.requests.some(request => /\/(approve|reject|apply|rollback)\b/u.test(request.url) || request.url.includes('/webpages/'))).toBe(false)
    const localStillPending = await hostBot('pengbao-biztask-status', { taskId: 'refund-inspection' })
    expect(object((object(localStillPending.value).approvals as unknown[]).map(object)
      .find(item => item.id === 'appr_real_1'))).toMatchObject({ status: 'pending' })

    // Authorization/protocol failures fail closed and never fall back to the old calibre mapping.
    const runRequests = () => dataFixture.state.requests.filter(request => request.method === 'POST' && request.url === '/api/v1/bot/refund-inspections/run').length
    const approvalsBeforeFailure = (object((await hostBot('pengbao-biztask-status', { taskId: 'refund-inspection' })).value).approvals as unknown[]).length
    const beforeForbidden = runRequests()
    dataFixture.state.inspectionMode = 'forbidden'
    const forbiddenRun = await hostBot('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
    expect(forbiddenRun).toMatchObject({ ok: true })
    expect(object(forbiddenRun.value).run).toMatchObject({ status: 'failed' })
    const forbiddenRunValue = object(object(forbiddenRun.value).run)
    const forbiddenResult = object(forbiddenRunValue.result)
    expect(forbiddenResult).not.toHaveProperty('calibres')
    expect(forbiddenResult).not.toHaveProperty('stages')
    expect(String(forbiddenResult.message ?? forbiddenRunValue.error ?? '')).toContain('越权')
    expect(runRequests()).toBe(beforeForbidden + 1)
    expect(forbiddenRunValue.approvalId).toBeNull()

    const beforeInvalid = runRequests()
    dataFixture.state.inspectionMode = 'invalid'
    const invalidRun = await hostBot('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
    expect(invalidRun).toMatchObject({ ok: true })
    expect(object(invalidRun.value).run).toMatchObject({ status: 'failed' })
    expect(object(object(invalidRun.value).run).result).toMatchObject({ contractError: true })
    expect(object(object(invalidRun.value).run).result).not.toHaveProperty('calibres')
    expect(object(object(invalidRun.value).run).result).not.toHaveProperty('stages')
    expect(runRequests()).toBe(beforeInvalid + 1)
    const approvalsAfterFailure = (object((await hostBot('pengbao-biztask-status', { taskId: 'refund-inspection' })).value).approvals as unknown[])
    expect(approvalsAfterFailure).toHaveLength(approvalsBeforeFailure)
    dataFixture.state.inspectionMode = 'ok'

    // Custom metric-threshold is rejected by the real desktop snapshot bridge without refund fallback.
    const requestsBeforeMetric = dataFixture.state.requests.length
    const customSave = await hostBot('pengbao-biztask-definition-save', {
      id: 'ticket-watch', title: '工单监控', description: 'custom metric watch',
      evaluator: 'metric-threshold', trigger: { event: 'data.ready' },
      metrics: [{ key: 'm1', label: 'M1', unit: 'pp', direction: 'up', threshold: 1 }]
    })
    expect(customSave).toMatchObject({ ok: true })
    await hostBot('pengbao-biztask-binding', { taskId: 'ticket-watch' })
    const metricRun = await hostBot('pengbao-biztask-run', { taskId: 'ticket-watch', trigger: 'manual' })
    expect(metricRun).toMatchObject({ ok: true })
    const metricRunValue = object(object(metricRun.value).run)
    expect(metricRunValue).toMatchObject({ status: 'failed' })
    expect(object(metricRunValue.result)).toMatchObject({ reason: 'unsupported_evaluator', contractError: true })
    expect(dataFixture.state.requests).toHaveLength(requestsBeforeMetric)

    // Another account's run in the same store is invisible through the relay.
    const storeCandidates = [
      join(home, 'bot', 'pengbao', 'biztasks.json'),
      join(home, 'pengbao', 'biztasks.json'),
      join(home, 'profiles', 'desktop', 'pengbao', 'biztasks.json')
    ]
    const storePath = storeCandidates.find(candidate => existsSync(candidate))
    expect(storePath, storeCandidates.join(', ')).toBeDefined()
    const store = JSON.parse(await readFile(storePath!, 'utf8')) as { runs: Record<string, unknown>[] }
    store.runs.push({
      id: 'run_other_account', taskId: 'refund-inspection', taskTitle: '退款巡检', owner: 'u-other',
      trigger: 'manual', status: 'awaiting_approval', attempt: 1, createdAt: Date.now(), updatedAt: Date.now(),
      finishedAt: null, result: { status: 'anomaly', dataStatus: 'anomaly', message: '其他账号的巡检结果' },
      error: null, approvalId: 'appr_other_account', action: { type: 'webpage.update', status: 'none', pageId: null }, followUp: null
    })
    await writeFile(storePath!, JSON.stringify(store, null, 2) + '\n', 'utf8')
    const hiddenWorks = await botValue('pengbao-works', { limit: 20 })
    const hiddenIds = (object(hiddenWorks.value).works as unknown[]).map(object).map(item => item.id)
    expect(hiddenIds).toContain(`biztask:${runId}`)
    expect(hiddenIds).not.toContain('biztask:run_other_account')
    const hiddenDetail = await botValue('pengbao-work-detail', { id: 'biztask:run_other_account' })
    expect(hiddenDetail).toMatchObject({ ok: false, error: { code: 'bot/not-found' } })
    const hiddenDirect = await botValue('pengbao-work-detail', { id: 'run_other_account' })
    expect(hiddenDirect).toMatchObject({ ok: false, error: { code: 'bot/not-found' } })

    const state = await botValue('state', { avatars: 'ref' })
    const stateValue = object(state.value)
    expect(stateValue.mainBotId).toBeTypeOf('string')
    const mainBotId = stateValue.mainBotId as string
    const mainBot = (stateValue.bots as unknown[]).map(object).find(bot => bot.id === mainBotId)
    expect(mainBot?.name).toBe('鹏宝')
    expect(mainBot?.workDir).toBeUndefined()

    const chat = await botValue('chat', { botId: mainBotId })
    expect(chat).toMatchObject({ ok: true, value: { sessionId: mainBotId, items: [] } })
    const memory = await botValue('memory-view', { botId: mainBotId })
    expect(memory).toMatchObject({ ok: true, value: { botId: mainBotId, entries: [] } })

    // Writing through the tunnel reaches the same team and streams events on the feed.
    const sent = await botValue('send', { sessionId: mainBotId, text: 'from phone' })
    expect(sent).toMatchObject({ ok: true, value: true })
    await vi.waitFor(() => expect(feedItems().some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'message')).toBe(true), { timeout: 10_000 })
    const created = await botValue('create-bot', { name: 'Phone Bot' })
    expect(created).toMatchObject({ ok: true, value: { name: 'Phone Bot' } })
    expect(object(created.value).workDir).toBeUndefined()

    // Desktop-side safety rules and fail-closed endpoint allowlist.
    const always = await botValue('approval-answer', { id: 'approval-1', choice: 'always' })
    expect(always).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    const full = await botValue('computer-app-answer', { id: 'app-1', answer: 'full' })
    expect(full).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    const parentImage = await botValue('image', { botId: mainBotId, parent: 'message-1' })
    expect(parentImage).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    for (const endpoint of [
      'phone-set', 'phone-pair', 'cloud-auth-status', 'session-list', 'api-set', 'mcp-save',
      'plugins-install', 'workspace-list', 'terminal-open', 'engine-set', 'computer-stop',
      'computer-screenshot', 'pengbao-account', 'not-a-bot-endpoint', '__proto__',
      'pengbao-bot-draft', 'pengbao-bot-dry-run', 'pengbao-bot-save', 'pengbao-conversation-extract',
      'pengbao-knowledge-list', 'pengbao-knowledge-save', 'pengbao-knowledge-delete',
      'pengbao-official-templates', 'pengbao-official-template-install', 'pengbao-biztask-definitions',
      'pengbao-biztask-status', 'pengbao-biztask-definition-save', 'pengbao-biztask-binding',
      'pengbao-biztask-run', 'pengbao-biztask-approve', 'pengbao-biztask-retry', 'pengbao-biztask-cancel',
      'pengbao-biztask-tick', 'pengbao-biztask-sync'
    ]) {
      const refused = await botValue(endpoint, {})
      expect(refused, endpoint).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    }
    for (const [args, code] of [
      [{ endpoint: '' }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 42 }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'hello', payload: [] }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'hello', extra: true }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'phone-set' }, 'bot/refused']
    ] as const) {
      const result = object(await call('dsBot/call', { ...args }))
      if (code === 'bot/refused') {
        expect(result, JSON.stringify(args)).toMatchObject({ ok: true, value: { ok: false, error: { code } } })
      } else {
        expect(result, JSON.stringify(args)).toMatchObject({ ok: false, error: { code } })
      }
    }
    for (const method of ['dsBot/unknown', 'bot/call']) {
      expect(await call(method, { endpoint: 'hello' })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    }

    // Cancelling the Bot feed keeps the mux usable for a fresh feed and the Host event stream.
    data({ type: 'cancel', streamId: 'feed' })
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'feed2', payload: { args: {} } })
    await vi.waitFor(() => expect(feedItems('feed2').some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'hello')).toBe(true), { timeout: 10_000 })
    data({ type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } })
    await vi.waitFor(() => expect(feedItems('events').some(row =>
      row.type === 'item' && isObject(row.value) && row.value.type === 'ready')).toBe(true), { timeout: 10_000 })
    expect(await botValue('hello')).toMatchObject({ ok: true, value: { plugin: { name: 'ds-bot' } } })

    const wire = JSON.stringify(replies())
    for (const sensitive of [home, workspace, cookie, 'fixture-access']) {
      expect(wire.includes(sensitive)).toBe(false)
    }
  } finally {
    relay.stop()
    server.close()
    await host.stop()
    await gateway.stop()
    await dataFixture.close()
    await rm(home, { recursive: true, force: true })
    await rm(workspace, { recursive: true, force: true })
  }
}, 300_000)
