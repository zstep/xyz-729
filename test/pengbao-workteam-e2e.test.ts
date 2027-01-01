import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../src/main/enterprise/bot-runtime-overlay'
import { resolveBundledBotRuntime } from '../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { prepareDesktopProfileForHost } from '../src/main/shell/profile-startup'
import { ensureHostBundle, hostBundle } from './host/host-bundle-helper'

const require = createRequire(import.meta.url)
const electron = require('electron') as string
const root = resolve(import.meta.dirname, '..')
const generationManifest = join(root, '.build', 'pengbao-bot', 'generation', 'manifest.json')

function record(value: unknown): Record<string, any> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Expected object: ' + JSON.stringify(value))
  }
  return value as Record<string, any>
}

type FixtureState = {
  identity: { id: string, name: string, teams: Array<{ id: string, name: string }>, isAdmin: boolean }
  snapshot: Record<string, unknown>
  pageVersion: string
  pageRevision: number
  pageUrl: string
  pageGrants: Array<{ principal_type: string, principal_id: string, permission: string }>
  pageWriteAccess: boolean
  notifications: Array<Record<string, unknown>>
  approvalRequests: Array<Record<string, unknown>>
  pageUpdates: Array<Record<string, unknown>>
  updateAvailable: boolean
  metricInspectCalls: number
  metricSnapshotCalls: number
}

function freshnessSnapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ready: true,
    asOf: new Date().toISOString(),
    scope: { date: '2026-12-31', timeZone: 'Asia/Shanghai' },
    rows: [{
      dimension: '全店',
      paidOrders: 1000,
      deliveredOrders: 900,
      beforeShipmentRefunds: 50,
      afterShipmentRefunds: 30,
      lastWeekSameDay: { paidOrders: 1000, deliveredOrders: 900, beforeShipmentRefunds: 30, afterShipmentRefunds: 30 }
    }],
    ...overrides
  }
}

async function startFixtureBridge(token: string): Promise<{ url: string, state: FixtureState, close: () => Promise<void> }> {
  const state: FixtureState = {
    identity: { id: 'u-e2e', name: '甲', teams: [{ id: 'team-1', name: '一队' }], isAdmin: false },
    snapshot: freshnessSnapshot(),
    pageVersion: 'ver-1',
    pageRevision: 1,
    pageUrl: 'https://pages.example/page-1',
    pageGrants: [{ principal_type: 'team', principal_id: 'team-1', permission: 'write' }],
    pageWriteAccess: true,
    notifications: [],
    approvalRequests: [],
    pageUpdates: [],
    updateAvailable: true,
    metricInspectCalls: 0,
    metricSnapshotCalls: 0
  }
  function send(res: ServerResponse, body: unknown, status = 200) {
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: Record<string, any> = {}
      try { body = raw === '' ? {} : JSON.parse(raw) } catch { body = {} }
      if (req.headers.authorization !== `Bearer ${token}`) {
        send(res, { ok: false, error: { code: 'unauthorized', message: 'unauthorized' } }, 401)
        return
      }
      const url = req.url ?? ''
      if (url === '/bot-bridge/identity') {
        send(res, { ok: true, value: { identity: state.identity } })
        return
      }
      if (url === '/bot-bridge/data-snapshot') {
        if (body.definition?.evaluator === 'metric-threshold') {
          state.metricSnapshotCalls += 1
          send(res, {
            ok: true,
            value: {
              ready: true,
              asOf: new Date().toISOString(),
              rows: [{ current: { m1: 10 }, previous: { m1: 5 } }]
            }
          })
          return
        }
        send(res, { ok: true, value: state.snapshot })
        return
      }
      if (url === '/bot-bridge/data-inspect') {
        if (body.definition?.evaluator === 'metric-threshold') {
          state.metricInspectCalls += 1
          send(res, { ok: false, error: { code: 'unsupported_evaluator', message: '数智桥接当前仅支持退款巡检业务任务' } }, 422)
          return
        }
        send(res, { ok: true, value: state.snapshot })
        return
      }
      if (url === '/bot-bridge/notify') {
        state.notifications.push(body)
        send(res, { ok: true, value: { sent: true } })
        return
      }
      if (url === '/bot-bridge/approval-request') {
        state.approvalRequests.push(body)
        send(res, { ok: true, value: { requested: true, approvalId: body.id, pageId: body.pageId, expiresAt: Date.now() + 3_600_000 } })
        return
      }
      if (url === '/bot-bridge/page-update') {
        if (!state.updateAvailable) {
          send(res, { ok: false, error: { code: 'service-unavailable', message: '模拟网页服务不可用' } }, 503)
          return
        }
        if (!state.pageWriteAccess) {
          send(res, { ok: false, error: { code: 'target-forbidden', message: '无权写入绑定网页' } }, 403)
          return
        }
        const expected = body.content?.expectedVersion
        void expected
        const approval = state.approvalRequests.find(item => item.id === body.approvalId)
        if (!approval) {
          send(res, { ok: false, error: { code: 'approval-not-authorized', message: '未知审批' } }, 403)
          return
        }
        if (state.pageVersion !== 'ver-1') {
          send(res, { ok: false, error: { code: 'target-version-conflict', message: '网页版本已变化' } }, 409)
          return
        }
        state.pageVersion = 'ver-2'
        state.pageRevision = 2
        state.pageUpdates.push(body)
        send(res, { ok: true, value: { ok: true, pageId: body.pageId, version: 2, versionId: 'ver-2', url: state.pageUrl } })
        return
      }
      send(res, { ok: false, error: { code: 'not-found', message: 'unknown bridge endpoint' } }, 404)
    })
  })
  await new Promise<void>(resolvePromise => server.listen(0, '127.0.0.1', () => resolvePromise()))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}/bot-bridge`,
    state,
    close: () => new Promise<void>(resolvePromise => {
      server.closeAllConnections()
      server.close(() => resolvePromise())
    })
  }
}

describe.skipIf(!existsSync(generationManifest))('work-team runtime through the real Host wrapper', () => {
  it('loads work-team endpoints, injects bridges and completes creation/template/task approval flows', async () => {
    await ensureHostBundle()
    const bundle = resolveBundledBotRuntime(root)
    if (bundle === undefined) throw new Error('Expected the prepared bundled bot runtime')
    const temporary: string[] = []
    const hosts: DesktopHostProcess[] = []
    const bridgeToken = 'bridge-e2e-token-' + 'x'.repeat(32)
    const fixture = await startFixtureBridge(bridgeToken)
    const closed = await startFixtureBridge(bridgeToken)
    await closed.close()

    async function prepareHome(prefix: string, bridgeBaseUrl: string): Promise<{ home: string, workspace: string, patch: string, additionalPatchFiles: string[] }> {
      const home = await mkdtemp(join(tmpdir(), prefix))
      const workspace = await mkdtemp(join(tmpdir(), prefix + 'workspace-'))
      temporary.push(home, workspace)
      const productPatch = await writeDesktopProductPatch(home)
      const patch = await prepareHostPluginSourcesPatch(home, productPatch, join(root, 'package.json'))
      await prepareDesktopProfileForHost({
        dshHome: home,
        runtimeDir: root,
        safeMode: false,
        note: () => undefined,
        botRuntime: bundle
      })
      const runtimeOverlay = await preparePengbaoBotRuntimeOverlay(home, {
        ...defaultBotRuntimeSettings(),
        bridge: { baseUrl: bridgeBaseUrl, token: bridgeToken }
      })
      return { home, workspace, patch, additionalPatchFiles: [runtimeOverlay] }
    }

    async function startHost(prepared: { home: string, workspace: string, patch: string, additionalPatchFiles: string[] }) {
      const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }
      const host = new DesktopHostProcess({
        node: electron,
        entry: hostBundle,
        runtimeDir: root,
        projectDir: join(prepared.home, 'profiles', 'desktop'),
        dshHome: prepared.home,
        profile: 'desktop',
        environment: {
          DSH_DESKTOP_PATCH_FILE: prepared.patch,
          DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify(prepared.additionalPatchFiles),
          DSH_CLIENT_VERSION: packageJson.version,
          DSH_DESKTOP_PRODUCT_NAME: '鹏宝',
          PENGBAO_DESKTOP_VERSION: packageJson.version,
          PENGBAO_WORKSPACE_ROOT: prepared.workspace,
          npm_config_offline: 'true',
          npm_config_update_notifier: 'false',
          npm_config_registry: 'http://127.0.0.1:1',
          npm_config_store_dir: join(prepared.home, 'pnpm-store')
        },
        primaryRuntime: join(prepared.home, 'unused-runtime')
      })
      hosts.push(host)
      const ready = await host.start()
      const cookie = await host.readyCookie()
      return { origin: new URL(ready.url).origin, cookie }
    }

    async function bot(origin: string, cookie: string, endpoint: string, payload: Record<string, unknown> = {}) {
      const response = await fetch(origin + '/api/bot', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ endpoint, payload }),
        signal: AbortSignal.timeout(120_000)
      })
      expect(response.status).toBe(200)
      const json = record(await response.json())
      return json
    }
    async function okValue(origin: string, cookie: string, endpoint: string, payload: Record<string, unknown> = {}) {
      const result = await bot(origin, cookie, endpoint, payload)
      expect(result.ok, `${endpoint}: ${JSON.stringify(result)}`).toBe(true)
      return record(result.value)
    }

    try {
      const prepared = await prepareHome('dsh-workteam-e2e-', fixture.url)
      await mkdir(prepared.workspace, { recursive: true })
      const { origin, cookie } = await startHost(prepared)

      // Identity from the desktop bridge becomes the runtime owner identity.
      await okValue(origin, cookie, 'state', { since: -1, models: '', locale: 'zh', avatars: 'ref' })
      const account = await okValue(origin, cookie, 'pengbao-account')
      expect(account.account).toMatchObject({ id: 'u-e2e', name: '甲', teams: [{ id: 'team-1', name: '一队' }], isAdmin: false })

      // Creation studio endpoints over the real Host.
      const draft = await okValue(origin, cookie, 'pengbao-bot-draft', { sentence: '每天帮我巡检退款，异常时提醒我' })
      expect(record(draft.draft).name).toBeTruthy()
      expect(draft.capabilities).toMatchObject({ knowledge: true, conversationExtract: true })
      const dryRun = await okValue(origin, cookie, 'pengbao-bot-dry-run', { draft: record(draft.draft), sample: { id: 's1', input: '检查昨天退款' } })
      expect(dryRun).toMatchObject({ readOnly: true, created: false, persisted: false })
      expect(record((dryRun.plan as unknown[])[0])).toMatchObject({ simulated: true })
      const extracted = await okValue(origin, cookie, 'pengbao-conversation-extract', {
        sessionId: 'sess-1',
        name: '规则助手',
        selections: [{ id: 'm1', messageId: 'msg-1', role: 'user', text: '以后所有报告必须列出来源和口径，不要臆测' }]
      })
      expect(record(extracted.draft)).toMatchObject({ source: 'conversation' })
      expect(extracted.copiedSession).toBe(false)
      expect(JSON.stringify(extracted)).not.toContain('whole chat')
      const saved = await okValue(origin, cookie, 'pengbao-bot-save', {
        confirm: true,
        draft: { ...record(extracted.draft), knowledge: [{ title: '我的退款口径', scope: 'personal', kind: 'note', ref: '口径说明' }] }
      })
      expect(record(saved.bot).name).toBe('规则助手')
      expect((saved.knowledge as unknown[]).length).toBe(1)
      await expect(bot(origin, cookie, 'pengbao-bot-save', { confirm: false, draft: record(extracted.draft) })).resolves.toMatchObject({ ok: false, error: { code: 'bot/invalid' } })

      // Scoped knowledge permissions use the bridge identity teams.
      const teamItem = record(await okValue(origin, cookie, 'pengbao-knowledge-save', { scope: 'team', teamId: 'team-1', kind: 'url', title: '团队规范', ref: 'https://example.test/spec' }))
      expect(record(teamItem.item)).toMatchObject({ scope: 'team', localOnly: false })
      const listed = await okValue(origin, cookie, 'pengbao-knowledge-list', { scope: 'team' })
      expect((listed.items as unknown[]).length).toBe(1)
      await expect(bot(origin, cookie, 'pengbao-knowledge-save', { scope: 'team', teamId: 'team-other', kind: 'note', title: '越权', ref: 'x' })).resolves.toMatchObject({ ok: false, error: { code: 'bot/refused' } })

      // Official templates: five entries; main reuses the existing main Bot; install is idempotent.
      const templates = await okValue(origin, cookie, 'pengbao-official-templates', {})
      expect((templates.templates as unknown[]).length).toBe(5)
      const expectedTemplates: Record<string, { packageId: string, name: string, category: string, hash: string }> = {
        main: { packageId: 'pengbao.main', name: '主理鹏宝', category: 'general', hash: '352645f6d60080eed2c2ed7e653b200f958ed97b7b776c57133be7bc903e616d' },
        'business-analysis': { packageId: 'pengbao.business-analysis', name: '经营分析', category: 'finance', hash: 'a5da2021d7a7f0287cc9c794754174ae6fc3824b898d86a1e4bfcb7115c0dd96' },
        'data-analysis': { packageId: 'pengbao.data-analysis', name: '数据分析', category: 'data', hash: 'cce5072660747823cdf58afdf0c74735025cbe54cbbe347418f27dfe70327b8a' },
        'project-report': { packageId: 'pengbao.project-report', name: '项目汇报', category: 'office', hash: '2fd81d9cac803655397bec9738a0c669f2eb1bbe8886ba41f0f656f8169bbd4b' },
        'brand-knowledge': { packageId: 'pengbao.brand-knowledge', name: '品牌知识', category: 'general', hash: '0066f45695ef687a603194a13d767854dc75a8f7e0f25cc9c68f683c28c3f1b4' }
      }
      for (const template of templates.templates as unknown[]) {
        const item = record(template)
        expect(expectedTemplates[String(item.key)]).toBeDefined()
        expect(item).toMatchObject(expectedTemplates[String(item.key)]!)
      }
      const mainInstall = await okValue(origin, cookie, 'pengbao-official-template-install', { key: 'main' })
      expect(mainInstall).toMatchObject({ created: false, alreadyInstalled: true, reason: 'main-bot-exists' })
      const installed = await okValue(origin, cookie, 'pengbao-official-template-install', { key: 'business-analysis' })
      expect(installed).toMatchObject({ created: true, alreadyInstalled: false, packageId: 'pengbao.business-analysis' })
      const again = await okValue(origin, cookie, 'pengbao-official-template-install', { key: 'business-analysis' })
      expect(again).toMatchObject({ created: false, alreadyInstalled: true, botId: installed.botId })

      // Same-name unbound Bot is refused before touching the template.
      const conflictBot = await okValue(origin, cookie, 'create-bot', { name: '品牌知识', role: '自定义', instructions: '冲突测试 Bot' })
      const conflict = await bot(origin, cookie, 'pengbao-official-template-install', { key: 'brand-knowledge' })
      expect(conflict).toMatchObject({ ok: false, error: { code: 'bot/refused', details: { existingBotId: conflictBot.id, key: 'brand-knowledge' } } })
      await okValue(origin, cookie, 'delete-bot', { id: conflictBot.id })
      for (const [key, name] of [['brand-knowledge', '品牌知识'], ['data-analysis', '数据分析'], ['project-report', '项目汇报']] as const) {
        const result = await okValue(origin, cookie, 'pengbao-official-template-install', { key })
        expect(result).toMatchObject({ created: true, alreadyInstalled: false, packageId: expectedTemplates[key]!.packageId })
        expect(result.botId).toBeTruthy()
        const duplicate = await okValue(origin, cookie, 'pengbao-official-template-install', { id: expectedTemplates[key]!.packageId })
        expect(duplicate).toMatchObject({ created: false, alreadyInstalled: true, botId: result.botId })
        void name
      }
      const templatesAfter = await okValue(origin, cookie, 'pengbao-official-templates', {})
      expect((templatesAfter.templates as unknown[]).find(item => record(item).key === 'business-analysis')).toMatchObject({ state: 'installed', botId: installed.botId })
      expect((templatesAfter.templates as unknown[]).find(item => record(item).key === 'main')).toMatchObject({ state: 'present' })
      for (const key of ['data-analysis', 'project-report', 'brand-knowledge']) {
        expect((templatesAfter.templates as unknown[]).find(item => record(item).key === key)).toMatchObject({ state: 'installed' })
      }
      const finalState = await okValue(origin, cookie, 'state', { since: -1, models: '', locale: 'zh', avatars: 'ref' })
      const botNames = (finalState.bots as unknown[]).map(item => record(item).name)
      for (const name of ['鹏宝', '经营分析', '数据分析', '项目汇报', '品牌知识']) {
        expect(botNames.filter(candidate => candidate === name)).toHaveLength(1)
      }

      // Business task runtime consumes injected bridges and updates only the bound page after approval.
      const definitions = await okValue(origin, cookie, 'pengbao-biztask-definitions', {})
      expect(definitions.capabilities).toMatchObject({ localOnly: true, cloudFallback: false })
      expect(record(definitions.capabilities).bridges).toEqual({ data: true, page: true, notify: true, approval: true })
      await okValue(origin, cookie, 'pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-1', thresholdPp: 2 })
      const dry = await okValue(origin, cookie, 'pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual', dryRun: true })
      expect(dry).toMatchObject({ dryRun: true, status: 'anomaly', wouldRequestApproval: true })
      expect(fixture.state.pageUpdates).toHaveLength(0)
      expect(fixture.state.approvalRequests).toHaveLength(0)

      const runResult = await okValue(origin, cookie, 'pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      expect(record(runResult.run)).toMatchObject({ status: 'awaiting_approval' })
      expect(record(record(runResult.run).action)).toMatchObject({ status: 'pending_approval', pageId: 'page-1' })
      const approvalId = String(record(runResult.approval).id)
      expect(fixture.state.approvalRequests).toHaveLength(1)
      expect(fixture.state.notifications).toHaveLength(1)
      expect(fixture.state.pageUpdates).toHaveLength(0)
      const statusPending = await okValue(origin, cookie, 'pengbao-biztask-status', {})
      expect((statusPending.pendingApprovals as unknown[]).length).toBe(1)

      const approved = await okValue(origin, cookie, 'pengbao-biztask-approve', { approvalId, decision: 'approve' })
      expect(approved).toMatchObject({ written: true })
      expect(record(approved.run)).toMatchObject({ status: 'done' })
      expect(record(record(approved.run).action)).toMatchObject({ status: 'written', pageId: 'page-1', receipt: { ok: true, pageId: 'page-1', version: 2 } })
      expect(fixture.state.pageUpdates).toHaveLength(1)
      expect(fixture.state.pageUpdates[0]).toMatchObject({
        taskId: 'refund-inspection',
        runId: record(runResult.run).id,
        approvalId,
        pageId: 'page-1'
      })
      expect(String(record(fixture.state.pageUpdates[0]).content?.markdown)).toContain('退款巡检')
      const repeatApprove = await bot(origin, cookie, 'pengbao-biztask-approve', { approvalId, decision: 'approve' })
      expect(repeatApprove).toMatchObject({ ok: false, error: { code: 'bot/stale' } })
      expect(fixture.state.pageUpdates).toHaveLength(1)

      // Re-running after the page version changed refuses to overwrite via the host bridge.
      fixture.state.pageVersion = 'ver-conflict'
      const secondRun = await okValue(origin, cookie, 'pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      const secondApproval = String(record(secondRun.approval).id)
      const blocked = await okValue(origin, cookie, 'pengbao-biztask-approve', { approvalId: secondApproval, decision: 'approve' })
      expect(blocked).toMatchObject({ written: false })
      expect(record(record(blocked.run).action)).toMatchObject({ status: 'failed', error: '网页版本已变化' })
      expect(fixture.state.pageUpdates).toHaveLength(1)

      // An unreachable bridge never fakes success: the task run reports failure through the real adapter.
      const offlinePrepared = await prepareHome('dsh-workteam-offline-', closed.url)
      const offline = await startHost(offlinePrepared)
      await okValue(offline.origin, offline.cookie, 'pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-offline' })
      const offlineDefinitions = await okValue(offline.origin, offline.cookie, 'pengbao-biztask-definitions', {})
      // The wrapper cannot fetch identity while the bridge is down, but still injects the configured bridge so calls fail closed.
      expect(record(record(offlineDefinitions.capabilities).bridges).data).toBe(true)
      const offlineRun = await okValue(offline.origin, offline.cookie, 'pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      expect(record(offlineRun.run)).toMatchObject({ status: 'failed' })
      expect(String(record(offlineRun.run).error)).toContain('unreachable')

      // Custom metric-threshold definitions route to data.snapshot and never fabricate inspect data.
      const customDefinition = await okValue(origin, cookie, 'pengbao-biztask-definition-save', {
        id: 'custom-watch',
        title: '自定义监控',
        description: 'custom metric watch',
        evaluator: 'metric-threshold',
        trigger: { event: 'data.ready' },
        metrics: [{ key: 'm1', label: 'M1', unit: 'pp', direction: 'up', threshold: 1 }]
      })
      expect(record(customDefinition.definition)).toMatchObject({ id: 'custom-watch', evaluator: 'metric-threshold' })
      await okValue(origin, cookie, 'pengbao-biztask-binding', { taskId: 'custom-watch' })
      const customRun = await okValue(origin, cookie, 'pengbao-biztask-run', { taskId: 'custom-watch', trigger: 'manual' })
      expect(record(customRun.run)).toMatchObject({ status: 'anomaly', taskId: 'custom-watch' })
      expect(fixture.state.metricInspectCalls).toBe(0)
      expect(fixture.state.metricSnapshotCalls).toBe(1)
    } finally {
      await Promise.allSettled(hosts.map(host => host.stop()))
      await fixture.close()
      await Promise.allSettled(temporary.map(path => rm(path, { recursive: true, force: true })))
    }
  }, 300_000)
})
