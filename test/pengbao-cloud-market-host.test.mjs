import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BotMarketError, createBotMarketClient } from '../packages/pengbao-desktop-bots/market-client.mjs'
import { createBotWorkspaceClient } from '../packages/pengbao-desktop-bots/workspace-client.mjs'
import { createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const MARKET_BASE = 'http://127.0.0.1:4100/desktop-bots/'
const WORKSPACE_BASE = 'http://127.0.0.1:4100/bot-workspace'
const MARKET_TOKEN = 'm'.repeat(43)
const WORKSPACE_TOKEN = 'w'.repeat(43)

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('cloud bot market client', () => {
  it('speaks the additive market endpoints with fixed base paths and bearer lease', async () => {
    const calls = []
    const client = createBotMarketClient({
      marketBaseUrl: MARKET_BASE,
      marketToken: MARKET_TOKEN,
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), method: init?.method ?? 'GET', auth: init.headers.get('authorization'), body: init.body })
        return jsonResponse({ ok: true })
      }
    })
    await client.favorites()
    await client.favorite('bot-1')
    await client.unfavorite('bot-1')
    await client.reviews('bot-1')
    await client.submitReview('bot-1', { rating: 5, content: '好用' })
    await client.setRecommendation('bot-1', { rank: 1, note: '推荐' })
    await client.removeRecommendation('bot-1')
    await client.useBot('bot-1', { scope: 'team', teamId: 't1', acceptPermissions: true })
    await client.marketTemplates()
    await client.useMarketTemplate('official.pengbao', { scope: 'personal', acceptPermissions: true })
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      `GET ${MARKET_BASE}favorites`,
      `POST ${MARKET_BASE}bot-1/favorite`,
      `DELETE ${MARKET_BASE}bot-1/favorite`,
      `GET ${MARKET_BASE}bot-1/reviews`,
      `POST ${MARKET_BASE}bot-1/reviews`,
      `PUT ${MARKET_BASE}bot-1/recommendation`,
      `DELETE ${MARKET_BASE}bot-1/recommendation`,
      `POST ${MARKET_BASE}bot-1/use`,
      `GET ${MARKET_BASE}templates`,
      `POST ${MARKET_BASE}templates/official.pengbao/use`
    ])
    for (const call of calls) expect(call.auth).toBe(`Bearer ${MARKET_TOKEN}`)
  })
})

describe('cloud bot workspace client', () => {
  it('maps installs, updates, grants, tasks, approvals, notifications and adapters to /api/v1/bots paths', async () => {
    const calls = []
    const client = createBotWorkspaceClient({
      baseUrl: WORKSPACE_BASE,
      token: WORKSPACE_TOKEN,
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), method: init.method, auth: init.headers.authorization, body: init.body })
        return jsonResponse({ ok: true })
      }
    })
    expect(client.configured).toBe(true)
    await client.installs('all')
    await client.install('inst-1')
    await client.updateInstall('inst-1', { name: '新名字' })
    await client.updateCheck('inst-1')
    await client.upgrade('inst-1', { acceptNewPermissions: true, fields: ['identityPrompt'] })
    await client.dismissUpdate('inst-1', '2.0.0')
    await client.setStatus('inst-1', 'paused')
    await client.grants('inst-1')
    await client.addGrant('inst-1', { principalType: 'team', principalId: 'team-1', permission: 'run' })
    await client.removeGrant('inst-1', 'grant-1')
    await client.tasks('inst-1')
    await client.runTask('task-1', { idempotencyKey: 'k1' })
    await client.approvals('pending')
    await client.decideApproval('apr-1', { decision: 'approve' })
    await client.notifications()
    await client.markNotificationsRead({})
    await client.adapters()
    expect(calls.map(call => `${call.method} ${call.url}`)).toEqual([
      `GET ${WORKSPACE_BASE}/installs?scope=all`,
      `GET ${WORKSPACE_BASE}/installs/inst-1`,
      `PATCH ${WORKSPACE_BASE}/installs/inst-1`,
      `GET ${WORKSPACE_BASE}/installs/inst-1/update-check`,
      `POST ${WORKSPACE_BASE}/installs/inst-1/upgrade`,
      `POST ${WORKSPACE_BASE}/installs/inst-1/dismiss-update`,
      `POST ${WORKSPACE_BASE}/installs/inst-1/status`,
      `GET ${WORKSPACE_BASE}/installs/inst-1/grants`,
      `POST ${WORKSPACE_BASE}/installs/inst-1/grants`,
      `DELETE ${WORKSPACE_BASE}/installs/grant-1/grants`.replace('/installs/grant-1/grants', '/installs/inst-1/grants/grant-1'),
      `GET ${WORKSPACE_BASE}/installs/inst-1/tasks`,
      `POST ${WORKSPACE_BASE}/tasks/task-1/runs`,
      `GET ${WORKSPACE_BASE}/approvals?status=pending`,
      `POST ${WORKSPACE_BASE}/approvals/apr-1/decision`,
      `GET ${WORKSPACE_BASE}/notifications`,
      `POST ${WORKSPACE_BASE}/notifications/read`,
      `GET ${WORKSPACE_BASE}/adapters`
    ])
    for (const call of calls) expect(call.auth).toBe(`Bearer ${WORKSPACE_TOKEN}`)
    const upgrade = JSON.parse(calls.find(call => call.url.endsWith('/upgrade')).body)
    expect(upgrade).toEqual({ acceptNewPermissions: true, fields: ['identityPrompt'] })
    expect(JSON.parse(calls.find(call => call.url.endsWith('/runs')).body)).toEqual({ idempotencyKey: 'k1' })
  })

  it('fails closed when unconfigured, rejects non-loopback bases and preserves upstream error details', async () => {
    const unconfigured = createBotWorkspaceClient({ baseUrl: 'https://evil.example/bot-workspace', token: WORKSPACE_TOKEN })
    expect(unconfigured.configured).toBe(false)
    await expect(unconfigured.installs()).rejects.toMatchObject({ status: 503, code: 'workspace_unavailable' })
    const failing = createBotWorkspaceClient({
      baseUrl: WORKSPACE_BASE,
      token: WORKSPACE_TOKEN,
      fetchImpl: async () => jsonResponse({ detail: { code: 'version_conflict', message: '目标已被修改' } }, 409)
    })
    await expect(failing.upgrade('inst-1', { acceptNewPermissions: true })).rejects.toMatchObject({
      status: 409,
      message: '目标已被修改'
    })
    await expect(failing.upgrade('inst-1', { acceptNewPermissions: true })).rejects.toBeInstanceOf(BotMarketError)
  })
})

describe('desktop bots host cloud routes', () => {
  it('validates payloads and delegates to the market/workspace clients', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-cloud-host-'))
    roots.push(root)
    const marketClient = {
      favorites: vi.fn(async () => ({ bots: [] })),
      favorite: vi.fn(async id => ({ favorited: true, botId: id })),
      unfavorite: vi.fn(async id => ({ favorited: false, botId: id })),
      reviews: vi.fn(async id => ({ reviews: [], summary: { average: 0, count: 0 } })),
      submitReview: vi.fn(async (id, body) => ({ review: { id, ...body } })),
      setRecommendation: vi.fn(async (id, body) => ({ recommendation: { botId: id, ...body } })),
      removeRecommendation: vi.fn(async id => ({ botId: id, removed: true })),
      useBot: vi.fn(async (id, body) => ({ install: { id: 'inst-1', name: body.name ?? id }, created: true })),
      marketTemplates: vi.fn(async () => ({ templates: [] })),
      useMarketTemplate: vi.fn(async (id, body) => ({ install: { id: 'tmpl-1' }, created: true }))
    }
    const workspaceClient = {
      installs: vi.fn(async scope => ({ installs: [{ id: 'inst-1', scope }] })),
      install: vi.fn(async id => ({ install: { id } })),
      updateInstall: vi.fn(async (id, patch) => ({ install: { id, ...patch } })),
      updateCheck: vi.fn(async id => ({ currentVersion: '1.0.0', latestVersion: '2.0.0', available: true, changes: [], newPermissions: [] })),
      upgrade: vi.fn(async (id, body) => ({ install: { id, source: { version: '2.0.0' } }, update: { latestVersion: '2.0.0' }, body })),
      dismissUpdate: vi.fn(async (id, version) => ({ install: { id, upgradeDismissedVersion: version } })),
      setStatus: vi.fn(async (id, status) => ({ install: { id, status } })),
      grants: vi.fn(async id => ({ grants: [{ id: 'grant-1', installId: id }] })),
      addGrant: vi.fn(async (id, body) => ({ grant: { id: 'grant-2', installId: id, ...body } })),
      removeGrant: vi.fn(async (id, grantId) => ({ deleted: grantId, removed: true })),
      tasks: vi.fn(async installId => ({ tasks: [{ id: 'task-1', installId }] })),
      runTask: vi.fn(async (taskId, body) => ({ run: { id: 'run-1', taskId }, deduped: false, body })),
      approvals: vi.fn(async status => ({ approvals: [{ id: 'apr-1', status }] })),
      decideApproval: vi.fn(async (approvalId, body) => ({ approval: { id: approvalId, status: body.decision === 'approve' ? 'approved' : 'rejected' } })),
      notifications: vi.fn(async () => ({ items: [], unreadCount: 0 })),
      markNotificationsRead: vi.fn(async body => ({ updated: 1, body })),
      adapters: vi.fn(async () => ({ adapters: [] }))
    }
    const host = createBotsHost({
      root,
      botRoot: join(root, 'bot'),
      catalogUrl: MARKET_BASE,
      marketBaseUrl: MARKET_BASE,
      marketToken: MARKET_TOKEN,
      workspaceBaseUrl: WORKSPACE_BASE,
      workspaceToken: WORKSPACE_TOKEN
    }, { marketClient, workspaceClient })
    const call = async (name, body, { method = 'POST', url = 'http://127.0.0.1/api/desktop-bots/x' } = {}) => {
      const request = new Request(url, {
        method,
        headers: body === undefined ? undefined : { 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
      })
      const response = await host.handlers[name](request)
      return { status: response.status, body: await response.json() }
    }
    expect((await call('favorites', undefined, { method: 'GET' })).body).toEqual({ bots: [] })
    expect((await call('favorite', { id: 'bot-1', favorite: true })).body).toEqual({ favorited: true, botId: 'bot-1' })
    expect((await call('favorite', { id: 'bot-1', favorite: false })).body).toEqual({ favorited: false, botId: 'bot-1' })
    expect((await call('reviews', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/x?id=bot-1' })).body).toMatchObject({ reviews: [] })
    expect((await call('submitReview', { id: 'bot-1', rating: 5, content: 'ok' })).status).toBe(200)
    expect((await call('recommendation', { id: 'bot-1', recommended: true, rank: 1, note: '推荐' })).status).toBe(200)
    expect((await call('recommendation', { id: 'bot-1', recommended: false })).status).toBe(200)
    expect((await call('useBot', { id: 'bot-1', scope: 'team', teamId: 'team-1', acceptPermissions: true })).body.install).toMatchObject({ id: 'inst-1' })
    expect((await call('useBot', { id: 'bot-1', scope: 'team', acceptPermissions: true })).status).toBe(400)
    expect((await call('useTemplate', { templateId: 'official.pengbao', scope: 'personal', acceptPermissions: true })).status).toBe(200)
    expect((await call('workspaceInstalls', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/workspace/installs?scope=team' })).body.installs[0].scope).toBe('team')
    expect((await call('workspaceUpdateCheck', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/workspace/update-check?id=inst-1' })).body.available).toBe(true)
    expect((await call('workspaceUpgrade', { id: 'inst-1', acceptNewPermissions: true, fields: ['identityPrompt'] })).status).toBe(200)
    expect((await call('workspaceGrants', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/workspace/grants?id=inst-1' })).body.grants).toHaveLength(1)
    expect((await call('workspaceGrant', { id: 'inst-1', principalType: 'user', principalId: 'u-2', permission: 'run' })).body.grant).toMatchObject({ principalId: 'u-2' })
    expect((await call('workspaceGrantRemove', { id: 'inst-1', grantId: 'grant-2' })).body).toMatchObject({ removed: true })
    expect((await call('workspaceTasks', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/workspace/tasks?id=inst-1' })).body.tasks).toHaveLength(1)
    expect((await call('workspaceTaskRun', { taskId: 'task-1', idempotencyKey: 'k1' })).body.run.id).toBe('run-1')
    expect((await call('workspaceApprovals', undefined, { method: 'GET', url: 'http://127.0.0.1/api/desktop-bots/workspace/approvals?status=pending' })).body.approvals[0].status).toBe('pending')
    expect((await call('workspaceApprovalDecision', { approvalId: 'apr-1', decision: 'approve' })).body.approval.status).toBe('approved')
    expect((await call('workspaceAdapters', undefined, { method: 'GET' })).body.adapters).toEqual([])
    // Invalid payloads fail closed with bot/invalid.
    expect((await call('workspaceGrant', { id: 'inst-1', principalType: 'bad', principalId: 'x', permission: 'use' })).status).toBe(400)
    expect((await call('workspaceUpgrade', { id: 'inst-1', fields: [123] })).status).toBe(400)
    expect((await call('workspaceStatus', { id: 'inst-1', status: 'deleted' })).status).toBe(400)
  })
})
