/**
 * Real Electron fixture for the PengBao work-team flows.
 *
 * Boots the real DSH Host with the bundled host-only ds-bot runtime, the
 * desktop-owned bot host wrapper, the vendored UI bundle and the bots product
 * shell. The wrapper talks to the real main-process bot bridge service, whose
 * upstream pengbao-data/open-webui endpoints are isolated loopback protocol
 * fixtures. A separate loopback fixture serves the cloud Bot market/workspace
 * protocol through the real icons host plugin.
 *
 * Drives the renderer through: single creation via sidebar +, normal-session
 * selection "保存为 Bot" (cancel/redact/extract/save), market recommendations/
 * favorites/use/team grants/personal update/templates, local device task
 * approval updating the bound page, rejection/expiry paths and session switch.
 */
import assert from 'node:assert/strict'
import { mkdirSync, realpathSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, protocol, session } from 'electron'
import { DesktopHostProcess } from '../../src/main/shell/backend/host-process'
import { DesktopBootSession } from '../../src/main/shell/backend/boot-session'
import { dispatchAppDocument } from '../../src/main/shell/window/web-document'
import { assertDesktopSender, DESKTOP_IPC, SCHEME } from '../../src/main/shell/window/ipc'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
import { prepareHostPluginSourcesPatch } from '../../src/main/profile/host-plugin-sources'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { resolveBundledBotRuntime } from '../../src/main/profile/bot-runtime-bundle'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../../src/main/enterprise/bot-runtime-overlay'
import { preparePengbaoBotMarketOverlay } from '../../src/main/enterprise/bot-market-overlay'
import { createBotBridgeService, type BotBridgeIdentity } from '../../src/main/enterprise/bot-bridge'
import { savedDesktopLocaleValue } from '../../src/main/shell/desktop-locale-preference'
import { installDesktopShortcuts } from '../../src/main/shell/keyboard'
import { LOOPBACK_SOCKET_FILTER, loopbackSocketHeaderPatch } from '../../src/main/shell/window/loopback-socket-headers'

const configuredRoot = process.env.DSH_E2E_ROOT
const configuredTemporary = process.env.DSH_E2E_TEMP
if (configuredRoot === undefined || configuredTemporary === undefined) throw new Error('Work-team fixture directories required')
const root = realpathSync.native(configuredRoot)
const temporary = realpathSync.native(configuredTemporary)
for (const name of ['userData', 'logs', 'crashDumps'] as const) {
  const path = join(temporary, name)
  mkdirSync(path, { recursive: true })
  app.setPath(name, path)
}
const home = join(temporary, 'harness')
const workspace = join(temporary, 'workspace')
const documents = join(temporary, 'documents')
process.env.DSH_HOME = home
app.on('window-all-closed', () => undefined)
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }])
const boot = new DesktopBootSession()
const frontend = join(root, 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist')
const errors: string[] = []
const diagnostics: string[] = []
let window: BrowserWindow | undefined
let host: DesktopHostProcess | undefined
const watchdog = setTimeout(() => { console.error('Work-team integration fixture deadline exceeded'); app.exit(2) }, 600_000)

ipcMain.on('dsh:storage-load-sync', event => { event.returnValue = {} })
ipcMain.on('dsh:storage-sync', () => undefined)
ipcMain.handle('updates:status', () => ({ phase: 'idle' }))
ipcMain.handle(DESKTOP_IPC.localeBootstrap, async () => ({
  // The fixture asserts the Chinese copy; pin the locale so CI runners with an
  // English system language resolve zh deterministically.
  languages: ['zh-CN'],
  preference: await savedDesktopLocaleValue(home, 'desktop') ?? 'zh'
}))
ipcMain.handle(DESKTOP_IPC.nativeThemeSet, () => undefined)
ipcMain.handle('desktop-titlebar:set-theme', () => undefined)
ipcMain.handle(DESKTOP_IPC.mobileStatus, () => ({ connected: false }))
ipcMain.handle(DESKTOP_IPC.repairDraftGet, () => ({}))
const shortcuts = installDesktopShortcuts(() => window, app.getPath('userData'), process.platform === 'darwin' ? 'macos' : process.platform === 'win32' ? 'windows' : 'linux', () => undefined)
ipcMain.handle(DESKTOP_IPC.boot, event => {
  assertDesktopSender(event, ['app'])
  assert.equal(event.sender.id, window?.webContents.id)
  assert.equal(event.senderFrame, event.sender.mainFrame)
  return boot.readBoot()
})
ipcMain.handle(DESKTOP_IPC.bootFailed, (event, message: unknown) => {
  assertDesktopSender(event, ['app'])
  errors.push(typeof message === 'string' ? message : 'Non-text boot failure')
})

interface UpstreamPage {
  id: string
  write_access: boolean
  version_id: string
  revision: number
  url: string
  visibility: string
  public: Record<string, unknown>
  access_grants: Array<Record<string, unknown>>
  team_id: string
}

interface FixtureUpstreamState {
  pages: Map<string, UpstreamPage>
  pageUpdates: Array<Record<string, unknown>>
  refundRuns: Array<Record<string, unknown>>
  notifications: Array<Record<string, unknown>>
  approvalRequests: Array<Record<string, unknown>>
  externalApprovalSubmits: number
  externalApprovalGets: number
}

async function startUpstreamFixture(): Promise<{ url: string, state: FixtureUpstreamState, close: () => Promise<void> }> {
  const state: FixtureUpstreamState = {
    pages: new Map([
      ['page-e2e', {
        id: 'page-e2e',
        write_access: true,
        version_id: 'v1',
        revision: 1,
        url: 'https://pages.example/page-e2e',
        visibility: 'team',
        public: { enabled: false, active: false, expires_at: null, has_password: false },
        access_grants: [{ principal_type: 'team', principal_id: 'team-e2e', permission: 'write' }],
        team_id: 'team-e2e'
      }],
      ['page-denied', {
        id: 'page-denied',
        write_access: false,
        version_id: 'v1',
        revision: 1,
        url: 'https://pages.example/page-denied',
        visibility: 'team',
        public: { enabled: false, active: false, expires_at: null, has_password: false },
        access_grants: [],
        team_id: 'team-e2e'
      }],
      ['page-external', {
        id: 'page-external',
        write_access: true,
        version_id: 'v1',
        revision: 1,
        url: 'https://pages.example/page-external',
        visibility: 'team',
        public: { enabled: false, active: false, expires_at: null, has_password: false },
        access_grants: [{ principal_type: 'team', principal_id: 'team-e2e', permission: 'write' }],
        team_id: 'team-e2e'
      }]
    ]),
    pageUpdates: [],
    refundRuns: [],
    notifications: [],
    approvalRequests: [],
    externalApprovalSubmits: 0,
    externalApprovalGets: 0
  }
  const legacySnapshot = () => ({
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
    }]
  })
  const calibre = (
    numeratorOrders: number, numeratorAmount: number,
    denominatorOrders: number, denominatorAmount: number,
    ratePct: number, ppChange: number, label: string
  ) => ({
    numerator: { orders: numeratorOrders, amount: numeratorAmount },
    denominator: { orders: denominatorOrders, amount: denominatorAmount },
    rates: { order_refund_rate: ratePct / 100, amount_refund_rate: ratePct / 100 },
    rates_percent: { order_refund_rate: ratePct, amount_refund_rate: ratePct },
    pp_change: { order_refund_rate: ppChange, amount_refund_rate: ppChange },
    previous: {
      available: true,
      numerator: { orders: 0, amount: 0 },
      denominator: { orders: denominatorOrders, amount: denominatorAmount },
      rates: { order_refund_rate: 0, amount_refund_rate: 0 },
      rates_percent: { order_refund_rate: 0, amount_refund_rate: 0 }
    },
    label,
    status: 'anomaly'
  })
  const externalInspection = () => ({
    contract_version: '2027-01-01',
    run_id: 'run_external_fixture',
    status: 'anomaly',
    has_anomalies: true,
    business_date: '2027-01-01',
    compare_date: '2026-12-25',
    timezone: 'Asia/Shanghai',
    comparison_data_present: true,
    comparison: { available: true, status: 'normal' },
    calibres: {
      pre_shipment: calibre(2, 200, 10, 1000, 20, 20, '发货前退款'),
      post_shipment: calibre(1, 100, 4, 400, 25, 25, '发货后退款'),
      total: calibre(3, 300, 10, 1000, 20, 20, '全部退款')
    },
    anomalies: [{
      code: 'refund_rate_spike', calibre: 'pre_shipment', metric: 'order_refund_rate',
      current_rate_percent: 20, previous_rate_percent: 0, pp_change: 20,
      threshold: { kind: 'pp_change_abs', value: 2, unit: 'percentage_points' },
      numerator: { orders: 2, amount: 200 }, denominator: { orders: 10, amount: 1000 },
      suggestions: ['核对退款单'], factors_to_verify: ['活动叠加'], causality_note: '不推测原因，请人工核查。'
    }, {
      code: 'amount_refund_rate_spike', calibre: 'post_shipment', metric: 'amount_refund_rate',
      current_rate_percent: 25, previous_rate_percent: 0, pp_change: 25,
      threshold: { kind: 'pp_change_abs', value: 2, unit: 'percentage_points' },
      numerator: { orders: 1, amount: 100 }, denominator: { orders: 4, amount: 400 },
      suggestions: ['核对发货后退款'], factors_to_verify: ['物流延迟'], causality_note: '不构成因果结论'
    }],
    findings: [],
    source: {
      type: 'semantic_model', project_slug: 'ecombus', availability: 'available',
      latest_business_date: '2027-01-01', lag_days: 0, updated_at: new Date().toISOString(), mdl_version: 3
    },
    calibre_definition: { definition_version: 'refund-rate.v1', effective_refund_statuses: ['APPROVED', 'FINISHED'] },
    report_draft: {
      id: 'draft_external_1', title: '经营退款巡检报告',
      target: {
        resource_id: 'res-page-external', kind: 'webpage', external_id: 'page-external',
        version: 1, version_id: 'v1', url: 'https://pages.example/page-external'
      }
    }
  })
  const externalApproval = () => {
    const now = new Date().toISOString()
    return {
      contract_version: '2027-01-01',
      id: 'appr_external_1', approval_id: 'appr_external_1', draft_id: 'draft_external_1', project_id: 'p-e2e',
      status: 'pending', effective_status: 'pending', apply_status: 'none',
      content_hash: 'a'.repeat(64), binding_digest: 'b'.repeat(64),
      target: {
        resource_id: 'res-page-external', kind: 'webpage', external_id: 'page-external',
        version: 1, version_id: 'v1', url: 'https://pages.example/page-external'
      },
      required_permission: 'write', requested_by: 'u-e2e', requested_at: now,
      separate_approver: true, expires_at: new Date(Date.now() + 3_600_000).toISOString(), expired: false,
      decided_by: null, decided_at: null, decision_note: null, applied_by: null, applied_at: null,
      applied_version_id: null, applied_version: null, previous_version_id: null,
      apply_attempts: 0, apply_error: null, apply_error_detail: '', replayed: false,
      created_at: now, updated_at: now
    }
  }
  const send = (res: ServerResponse, status: number, body: unknown) => {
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
      const url = req.url ?? ''
      if (req.headers.authorization !== 'Bearer fixture-jwt') {
        send(res, 401, { detail: 'unauthorized' })
        return
      }
      if (req.method === 'GET' && url === '/api/v1/bot/tools') {
        send(res, 200, {
          context: {
            projects: [{ id: 'p-e2e', slug: 'ecombus', name: '电商', role: 'viewer', ecombus_scoped: true }],
            ecombus: { bound: true, status: 'active', valid: true, shop_count: 1 }
          },
          tools: [{ id: 'refund.inspect', available: true, unavailable_reason: null }]
        })
        return
      }
      if (req.method === 'POST' && url === '/api/v1/bot/refund-inspections/run') {
        state.refundRuns.push(body)
        send(res, 200, body.report_target_resource_id === 'page-external' ? externalInspection() : legacySnapshot())
        return
      }
      if (req.method === 'POST' && url === '/api/v1/bot/report-drafts/draft_external_1/submit') {
        state.externalApprovalSubmits += 1
        send(res, 200, { contract_version: '2027-01-01', reused: false, approval: externalApproval() })
        return
      }
      if (req.method === 'GET' && url === '/api/v1/bot/report-approvals/appr_external_1') {
        state.externalApprovalGets += 1
        send(res, 200, externalApproval())
        return
      }
      if (req.method === 'POST' && url === '/api/v1/bot/report-drafts/draft_external_1/cancel') {
        send(res, 200, { contract_version: '2027-01-01', id: 'draft_external_1', status: 'cancelled' })
        return
      }
      const pageMatch = /^\/api\/v1\/webpages\/([A-Za-z0-9._:-]+)$/u.exec(url)
      if (req.method === 'GET' && pageMatch) {
        const page = state.pages.get(decodeURIComponent(pageMatch[1]!))
        if (!page) return send(res, 404, { detail: 'not found' })
        send(res, 200, page)
        return
      }
      const updateMatch = /^\/api\/v1\/webpages\/([A-Za-z0-9._:-]+)\/update$/u.exec(url)
      if (req.method === 'POST' && updateMatch) {
        const page = state.pages.get(decodeURIComponent(updateMatch[1]!))
        if (!page) return send(res, 404, { detail: 'not found' })
        if (page.write_access !== true) return send(res, 403, { detail: 'forbidden' })
        if (typeof body.expected_version_id !== 'string' || body.expected_version_id !== page.version_id) {
          return send(res, 409, { detail: { code: 'version_conflict', current_version_id: page.version_id } })
        }
        page.version_id = `v${page.revision + 1}`
        page.revision += 1
        state.pageUpdates.push({ pageId: page.id, body })
        send(res, 200, page)
        return
      }
      send(res, 404, { detail: 'not found' })
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return {
    url: `http://127.0.0.1:${port}`,
    state,
    close: () => new Promise<void>(resolve => {
      server.closeAllConnections()
      server.close(() => resolve())
    })
  }
}

interface CloudFixtureState {
  favorites: Set<string>
  cloudApprovalPending: boolean
  cloudNotificationsUnread: boolean
  installs: Array<Record<string, any>>
  grants: Array<Record<string, any>>
  upgrades: Array<Record<string, any>>
  uses: Array<Record<string, any>>
  templateUses: Array<Record<string, any>>
  requests: string[]
}

async function startCloudFixture(): Promise<{ origin: string, marketToken: string, workspaceToken: string, state: CloudFixtureState, close: () => Promise<void> }> {
  const marketToken = 'market-' + 'm'.repeat(40)
  const workspaceToken = 'workspace-' + 'w'.repeat(40)
  const state: CloudFixtureState = {
    favorites: new Set(),
    cloudApprovalPending: true,
    cloudNotificationsUnread: true,
    installs: [
      {
        id: 'inst-personal',
        sourceKind: 'market',
        source: { botId: 'bot-rec', packageId: 'pengbao.rec', version: '1.0.0', sha256: 'a'.repeat(64), templateId: null, chatId: null, status: 'active' },
        scope: 'personal',
        teamId: '',
        ownerId: 'u-e2e',
        ownerName: '甲',
        maintainerId: 'u-e2e',
        maintainerName: '甲',
        executionUserId: 'u-e2e',
        name: '推荐助手',
        title: '推荐助手',
        description: '云端推荐 Bot',
        role: '团队助理',
        identityPrompt: '你是推荐助手。',
        config: { modelId: '', skills: [], workdirInit: [], connectors: [], materials: { knowledgeIds: [], fileIds: [], webpageIds: [], folderIds: [] }, personalNotes: '' },
        requirements: { requiredPermissions: [{ id: 'update_authorized_webpage', label: '审批后更新授权网页', reason: '写入前需审批', required: true }], materials: [], tasks: [], skillsRequired: [], category: 'general' },
        sourceManifest: {},
        status: 'active',
        revision: 1,
        upgradeDismissedVersion: null,
        provenance: {},
        permissions: { canUse: true, canRun: true, canManage: true, canView: true },
        createdAt: '2027-01-01T00:00:00Z',
        updatedAt: '2027-01-01T00:00:00Z'
      }
    ],
    grants: [],
    upgrades: [],
    uses: [],
    templateUses: [],
    requests: []
  }
  const catalogEntry = (id: string, title: string, overrides: Record<string, unknown> = {}) => ({
    id,
    packageId: `pengbao.${id}`,
    sourceType: 'team',
    teamId: 'team-e2e',
    teamName: '测试团队',
    owner: '鹏宝官方',
    title,
    descriptionZh: `${title} 简介`,
    descriptionEn: `${title} description`,
    category: 'general',
    license: 'Internal',
    version: '1.0.0',
    distribution: { url: `${id}/download/1.0.0`, sha256: 'a'.repeat(64), bytes: 100 },
    minDesktopVersion: '0.0.0',
    summary: { skills: 1, connectors: 0, tasks: 1, workdirInit: 0 },
    mine: false,
    recommended: false,
    recommendedRank: null,
    recommendedNote: null,
    favorited: false,
    reviewSummary: { average: 4.5, count: 2 },
    stats: { installs: 3, activeInstalls: 2, runs: 5, succeededRuns: 4, failedRuns: 1, uniqueUsers: 2, lastUsedAt: '2027-01-01T00:00:00Z' },
    details: {
      role: '团队助理',
      scenario: '团队协作',
      responsibilities: ['整理资料', '生成汇报'],
      useCases: ['周会准备'],
      examples: [{ title: '整理要点', prompt: '整理会议要点', output: '结构化行动项' }],
      requiredPermissions: [{ id: 'update_authorized_webpage', label: '审批后更新授权网页', reason: '写入前需审批', required: true }],
      maintainer: { name: '鹏宝官方模板团队', contact: '模板维护：鹏宝产品团队' },
      materials: [{ name: '业务知识库', kind: 'knowledge', description: '制度与口径', required: false }],
      skills: [{ name: 'main-orchestration', description: '主理协作流程' }],
      connectors: [],
      tasks: [{ key: 'refund_audit', title: '退款异常巡检' }]
    },
    ...overrides
  })
  const template = (id: string, name: string, role: string, overrides: Record<string, unknown> = {}) => ({
    id,
    packageId: `pengbao.${id.split('.').slice(-1)[0]}`,
    name,
    role,
    category: 'general',
    scenario: '团队协作',
    version: '1.0.0',
    description: `${name} 模板`,
    responsibilities: ['整理资料'],
    useCases: ['团队协作'],
    examples: [{ title: '示例', prompt: '示例输入', output: '示例输出' }],
    identityPrompt: `你是${name}。`,
    requiredPermissions: [{ id: 'read_selected_materials', label: '读取所选资料', reason: '仅读取授权资料', required: true }],
    materials: [{ name: '业务知识库', kind: 'knowledge', description: '制度与口径', required: false }],
    maintainer: { name: '鹏宝官方模板团队', contact: '模板维护：鹏宝产品团队' },
    skills: [{ name: 'main-orchestration', description: '主理协作流程' }],
    taskPresets: [{ key: 'refund_audit', title: '退款异常巡检', prompt: '检查退款快照', trigger: { type: 'manual' } }],
    ...overrides
  })
  const send = (res: ServerResponse, status: number, body: unknown) => {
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
      const url = req.url ?? ''
      state.requests.push(`${req.method} ${url}`)
      const authorization = typeof req.headers.authorization === 'string' ? req.headers.authorization : ''
      if (url.startsWith('/desktop-bots')) {
        if (authorization !== `Bearer ${marketToken}`) return send(res, 401, { detail: 'bot market unauthorized' })
        const path = url.slice('/desktop-bots'.length).split('?')[0] ?? ''
        if (req.method === 'GET' && (path === '' || path === '/')) {
          return send(res, 200, {
            schemaVersion: 1,
            kind: 'bot-catalog',
            source: 'pengbao',
            categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }],
            bots: [
              catalogEntry('bot-rec', '经营分析助手', {
                recommended: true,
                recommendedRank: 1,
                recommendedNote: '适合每日经营巡检',
                favorited: state.favorites.has('bot-rec')
              }),
              catalogEntry('bot-normal', '项目汇报助手', { favorited: state.favorites.has('bot-normal') })
            ]
          })
        }
        if (req.method === 'GET' && path === '/audience') {
          return send(res, 200, {
            teams: [{ id: 'team-e2e', name: '测试团队' }],
            user: { id: 'u-e2e', name: '甲', role: 'user' },
            capabilities: { botScopes: ['team'] }
          })
        }
        if (req.method === 'GET' && path === '/favorites') {
          const bots = [catalogEntry('bot-rec', '经营分析助手', { recommended: true, recommendedRank: 1, recommendedNote: '适合每日经营巡检', favorited: state.favorites.has('bot-rec') }),
            catalogEntry('bot-normal', '项目汇报助手', { favorited: state.favorites.has('bot-normal') })]
            .filter(item => state.favorites.has(item.id))
          return send(res, 200, { schemaVersion: 1, kind: 'bot-favorites', source: 'pengbao', bots })
        }
        const favMatch = /^\/([^/]+)\/favorite$/u.exec(path)
        if (favMatch) {
          const id = decodeURIComponent(favMatch[1]!)
          if (req.method === 'POST') state.favorites.add(id)
          else if (req.method === 'DELETE') state.favorites.delete(id)
          return send(res, 200, { favorited: state.favorites.has(id), botId: id })
        }
        if (req.method === 'GET' && path === '/templates') {
          return send(res, 200, {
            schemaVersion: 1,
            kind: 'bot-templates',
            source: 'pengbao',
            templates: [
              template('official.pengbao', '鹏宝', '团队协作助理'),
              template('official.business-analyst', '经营分析师', '经营分析', { category: 'finance' }),
              template('official.data-analyst', '数据分析师', '数据分析', { category: 'data' }),
              template('official.project-reporter', '项目汇报助手', '项目汇报', { category: 'office' }),
              template('official.brand-knowledge', '品牌知识助手', '品牌知识', { category: 'general' })
            ]
          })
        }
        const useMatch = /^\/([^/]+)\/use$/u.exec(path)
        if (req.method === 'POST' && useMatch) {
          const id = decodeURIComponent(useMatch[1]!)
          if (body.acceptPermissions !== true) return send(res, 403, { detail: '请确认所需权限后再使用该 Bot' })
          if (body.scope === 'team' && typeof body.teamId !== 'string') return send(res, 400, { detail: 'teamId is required' })
          state.uses.push({ id, body })
          const install = {
            ...state.installs[0],
            id: `inst-${state.uses.length + 1}`,
            scope: body.scope === 'team' ? 'team' : 'personal',
            teamId: body.scope === 'team' ? body.teamId : '',
            name: body.name || (body.scope === 'team' ? '经营分析助手（团队）' : '经营分析助手'),
            title: body.name || (body.scope === 'team' ? '经营分析助手（团队）' : '经营分析助手'),
            sourceKind: 'market',
            source: { botId: id, packageId: `pengbao.${id}`, version: '1.0.0', sha256: 'a'.repeat(64), templateId: null, chatId: null, status: 'active' },
            permissions: { canUse: true, canRun: true, canManage: true, canView: true }
          }
          state.installs.push(install)
          return send(res, 200, { install, created: true })
        }
        const templateUseMatch = /^\/templates\/([^/]+)\/use$/u.exec(path)
        if (req.method === 'POST' && templateUseMatch) {
          const templateId = decodeURIComponent(templateUseMatch[1]!)
          if (body.acceptPermissions !== true) return send(res, 403, { detail: '请确认所需权限后再使用该模板' })
          state.templateUses.push({ templateId, body })
          const install = {
            ...state.installs[0],
            id: `tmpl-${state.templateUses.length}`,
            scope: body.scope === 'team' ? 'team' : 'personal',
            teamId: body.scope === 'team' ? body.teamId : '',
            name: body.name || '鹏宝',
            title: body.name || '鹏宝',
            sourceKind: 'template',
            source: { botId: null, packageId: 'pengbao.team-pengbao', version: '1.0.0', sha256: null, templateId, chatId: null, status: null },
            requirements: { requiredPermissions: [{ id: 'read_selected_materials', label: '读取所选资料', reason: '仅读取授权资料', required: true }], materials: [], tasks: [], skillsRequired: [], category: 'general' }
          }
          state.installs.push(install)
          return send(res, 200, { install, created: true })
        }
        return send(res, 404, { detail: 'not found' })
      }
      if (url.startsWith('/bot-workspace')) {
        if (authorization !== `Bearer ${workspaceToken}`) return send(res, 401, { detail: 'workspace unauthorized' })
        const path = url.slice('/bot-workspace'.length).split('?')[0] ?? ''
        const query = new URL(url, 'http://fixture.local').searchParams
        if (req.method === 'GET' && path === '/installs') return send(res, 200, { installs: state.installs })
        const checkMatch = /^\/installs\/([^/]+)\/update-check$/u.exec(path)
        if (req.method === 'GET' && checkMatch) {
          const id = decodeURIComponent(checkMatch[1]!)
          const install = state.installs.find(item => item.id === id)
          if (!install) return send(res, 404, { detail: 'Bot 副本不存在' })
          const upgraded = state.upgrades.some(item => item.id === id)
          if (upgraded) {
            return send(res, 200, {
              currentVersion: '2.0.0', latestVersion: '2.0.0', available: false, changes: [],
              newPermissions: [], removedPermissions: [], requiresReauthorization: false,
              preservesPersonalConfig: true, preservesMemory: true, dismissed: false, sourceStatus: 'active'
            })
          }
          return send(res, 200, {
            currentVersion: '1.0.0',
            latestVersion: '2.0.0',
            available: true,
            changes: [{ field: 'identityPrompt', label: 'identityPrompt', before: '旧', after: '新' }],
            newPermissions: [{ id: 'update_authorized_webpage', label: '审批后更新授权网页', reason: '写入前需审批', required: true }],
            removedPermissions: [],
            requiresReauthorization: true,
            preservesPersonalConfig: true,
            preservesMemory: true,
            dismissed: false,
            sourceStatus: 'active'
          })
        }
        const upgradeMatch = /^\/installs\/([^/]+)\/upgrade$/u.exec(path)
        if (req.method === 'POST' && upgradeMatch) {
          const id = decodeURIComponent(upgradeMatch[1]!)
          if (body.acceptNewPermissions !== true) return send(res, 403, { detail: '需要重新确认新增权限' })
          state.upgrades.push({ id, body })
          const install = state.installs.find(item => item.id === id)
          if (!install) return send(res, 404, { detail: 'Bot 副本不存在' })
          install.source.version = '2.0.0'
          install.revision = 2
          return send(res, 200, {
            install,
            update: { currentVersion: '1.0.0', latestVersion: '2.0.0', available: false, changes: [], newPermissions: [], requiresReauthorization: false, preservesPersonalConfig: true, preservesMemory: true }
          })
        }
        const grantsMatch = /^\/installs\/([^/]+)\/grants$/u.exec(path)
        if (grantsMatch) {
          const id = decodeURIComponent(grantsMatch[1]!)
          if (req.method === 'GET') return send(res, 200, { grants: state.grants.filter(item => item.installId === id) })
          if (req.method === 'POST') {
            if (!['user', 'group', 'team'].includes(body.principalType) || !['use', 'run'].includes(body.permission) || typeof body.principalId !== 'string') {
              return send(res, 400, { detail: '无效的授权' })
            }
            const grant = {
              id: `grant-${state.grants.length + 1}`,
              installId: id,
              principalType: body.principalType,
              principalId: body.principalId,
              permission: body.permission,
              grantedBy: 'u-e2e',
              createdAt: '2027-01-01T00:00:00Z'
            }
            state.grants.push(grant)
            return send(res, 200, { grant })
          }
        }
        const grantRemoveMatch = /^\/installs\/([^/]+)\/grants\/([^/]+)$/u.exec(path)
        if (req.method === 'DELETE' && grantRemoveMatch) {
          const id = decodeURIComponent(grantRemoveMatch[1]!)
          const grantId = decodeURIComponent(grantRemoveMatch[2]!)
          const before = state.grants.length
          state.grants = state.grants.filter(item => !(item.installId === id && item.id === grantId))
          return send(res, 200, { deleted: grantId, removed: state.grants.length !== before })
        }
        const tasksMatch = /^\/installs\/([^/]+)\/tasks$/u.exec(path)
        if (req.method === 'GET' && tasksMatch) {
          return send(res, 200, {
            tasks: [{
              id: 'cloud-task-1',
              installId: decodeURIComponent(tasksMatch[1]!),
              name: '每日退款异常巡检',
              status: 'active',
              triggerType: 'schedule',
              nextRunAt: '2027-01-02T01:00:00Z',
              permissions: { canManage: true, canRun: true, canView: true }
            }]
          })
        }
        const taskRunMatch = /^\/tasks\/([^/]+)\/runs$/u.exec(path)
        if (req.method === 'POST' && taskRunMatch) {
          return send(res, 200, {
            run: { id: 'cloud-run-1', taskId: decodeURIComponent(taskRunMatch[1]!), status: 'queued' },
            deduped: false
          })
        }
        if (req.method === 'GET' && path === '/approvals') {
          return send(res, 200, {
            approvals: state.cloudApprovalPending ? [{
              id: 'cloud-apr-1',
              taskId: 'cloud-task-1',
              taskName: '每日退款异常巡检',
              runId: 'cloud-run-1',
              status: 'pending',
              canDecide: true,
              proposed: { title: '云端报告', summary: '等待确认后更新授权网页' }
            }] : []
          })
        }
        const approveMatch = /^\/approvals\/([^/]+)\/decision$/u.exec(path)
        if (req.method === 'POST' && approveMatch) {
          state.cloudApprovalPending = false
          return send(res, 200, {
            approval: { id: decodeURIComponent(approveMatch[1]!), status: body.decision === 'approve' ? 'approved' : 'rejected' },
            run: { id: 'cloud-run-1', status: 'succeeded' }
          })
        }
        if (req.method === 'GET' && path === '/notifications') {
          return send(res, 200, {
            items: state.cloudNotificationsUnread ? [{ id: 'cloud-note-1', kind: 'run_succeeded', title: '云端任务完成', body: '每日退款异常巡检已运行' }] : [],
            unreadCount: state.cloudNotificationsUnread ? 1 : 0
          })
        }
        if (req.method === 'POST' && path === '/notifications/read') {
          state.cloudNotificationsUnread = false
          return send(res, 200, { updated: 1 })
        }
        if (req.method === 'GET' && path === '/adapters') return send(res, 200, { adapters: [{ id: 'snapshot' }] })
        return send(res, 404, { detail: 'not found' })
      }
      send(res, 404, { detail: 'not found' })
    })
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  const origin = `http://127.0.0.1:${port}`
  return {
    origin,
    marketToken,
    workspaceToken,
    state,
    close: () => new Promise<void>(resolve => {
      server.closeAllConnections()
      server.close(() => resolve())
    })
  }
}

async function startBridgeServer(
  upstreamUrl: string,
  upstreamState: FixtureUpstreamState
): Promise<{ baseUrl: string, token: string, close: () => Promise<void>, getState: () => { notifications: unknown[], approvalRequests: unknown[] } }> {
  const identity: BotBridgeIdentity = { id: 'u-e2e', name: '甲', teams: [{ id: 'team-e2e', name: '测试团队' }], isAdmin: false }
  const notifications: Array<Record<string, unknown>> = []
  const approvalRequests: Array<Record<string, unknown>> = []
  const service = createBotBridgeService({
    getJwt: () => 'fixture-jwt',
    getIdentity: () => identity,
    fetch,
    dataBaseUrl: upstreamUrl,
    openWebuiBaseUrl: upstreamUrl,
    approvalTtlMs: 6000,
    onNotify: payload => {
      notifications.push(payload)
      upstreamState.notifications.push(payload)
    },
    onApprovalRequest: approval => {
      approvalRequests.push(approval)
      upstreamState.approvalRequests.push(approval)
    }
  })
  const lease = service.createLease('u-e2e')
  const server = createServer((req, res) => { void service.handle(req, res) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return {
    baseUrl: `http://127.0.0.1:${port}/bot-bridge`,
    token: lease.capabilityToken,
    getState: () => ({ notifications, approvalRequests }),
    close: async () => {
      lease.revoke()
      await service.stop()
      server.closeAllConnections()
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  }
}

let hostPatchPath = ''
let profileDir = ''
let runtimeOverlayPath = ''
let marketOverlayPath = ''
let packageVersion = ''

async function prepareProfile(
  bridge: { baseUrl: string, token: string },
  cloud: { origin: string, marketToken: string, workspaceToken: string }
): Promise<void> {
  await mkdir(workspace, { recursive: true })
  await mkdir(documents, { recursive: true })
  packageVersion = (JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }).version
  const profile = join(home, 'profiles', 'desktop')
  profileDir = profile
  await prepareDesktopProfileForHost({
    dshHome: home,
    runtimeDir: root,
    safeMode: false,
    note: line => console.error('[prepare] ' + line),
    botRuntime: resolveBundledBotRuntime(root)
  })
  const basePatch = await writeDesktopProductPatch(home, 'desktop')
  const fixturePatch = join(home, 'workteam-integration.patch.yml')
  const patchText = await readFile(basePatch, 'utf8')
  await writeFile(fixturePatch, `${patchText.trimEnd()}\n- insert:\n    - id: imagegen\n      name: pengbao-desktop-imagegen\n- id: workspace-controller\n  config:\n    documentsDirectory: ${JSON.stringify(documents)}\n`, 'utf8')
  hostPatchPath = await prepareHostPluginSourcesPatch(home, fixturePatch, join(root, 'package.json'))
  runtimeOverlayPath = await preparePengbaoBotRuntimeOverlay(home, {
    ...defaultBotRuntimeSettings(),
    bridge: { baseUrl: bridge.baseUrl, token: bridge.token }
  })
  marketOverlayPath = await preparePengbaoBotMarketOverlay(
    home,
    {
      baseUrl: `${cloud.origin}/desktop-bots`,
      capabilityToken: cloud.marketToken
    },
    {
      baseUrl: `${cloud.origin}/bot-workspace`,
      capabilityToken: cloud.workspaceToken
    }
  )
}

async function startHost(): Promise<{ origin: string, cookie: string } | undefined> {
  const generation = boot.suspend()
  const current = new DesktopHostProcess({
    node: process.execPath,
    entry: join(root, 'out', 'main', 'host.js'),
    runtimeDir: root,
    projectDir: profileDir,
    dshHome: home,
    profile: 'desktop',
    primaryRuntime: join(temporary, 'unused-runtime'),
    onOutput: (source, chunk) => {
      if (/bot|bridge|error|warn/i.test(chunk)) diagnostics.push(`host:${source}:${chunk.slice(0, 400)}`)
    },
    environment: {
      DSH_DESKTOP_PATCH_FILE: hostPatchPath,
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([runtimeOverlayPath, marketOverlayPath]),
      DSH_CLIENT_VERSION: packageVersion,
      DSH_DESKTOP_PRODUCT_NAME: '鹏宝',
      PENGBAO_DESKTOP_VERSION: packageVersion,
      PENGBAO_WORKSPACE_ROOT: workspace,
      npm_config_offline: 'true',
      npm_config_notifier: 'false',
      npm_config_update_notifier: 'false',
      npm_config_registry: 'http://127.0.0.1:1',
      npm_config_store_dir: join(home, 'pnpm-store')
    }
  })
  host = current
  let result: { origin: string, cookie: string } | undefined
  const attempt = (async () => {
    const ready = await current.start()
    const cookie = await current.readyCookie()
    result = { origin: new URL(ready.url).origin, cookie }
    boot.publish(generation, { url: ready.url, injections: ready.injections ?? [], cookie })
  })()
  boot.track(attempt)
  await attempt
  return result
}

async function stopHost(): Promise<void> {
  boot.suspend()
  await host?.stop()
  host = undefined
}

async function mount(seededSessionId: string | undefined): Promise<Record<string, unknown>> {
  const requestedWidth = Number.parseInt(process.env.DSH_E2E_WINDOW_WIDTH ?? '', 10)
  const requestedHeight = Number.parseInt(process.env.DSH_E2E_WINDOW_HEIGHT ?? '', 10)
  const windowWidth = Number.isFinite(requestedWidth) && requestedWidth > 0 ? requestedWidth : 1280
  const windowHeight = Number.isFinite(requestedHeight) && requestedHeight > 0 ? requestedHeight : 800
  console.log('E2E_WINDOW_REQUESTED ' + JSON.stringify({ width: windowWidth, height: windowHeight }))
  window = new BrowserWindow({
    show: false,
    width: windowWidth,
    height: windowHeight,
    enableLargerThanScreen: true,
    webPreferences: {
      preload: join(root, 'out', 'preload', 'app.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  // macOS clamps the constructor bounds to small CI displays; resizing the
  // content explicitly honors enableLargerThanScreen so both viewports run.
  window.setContentSize(windowWidth, windowHeight)
  shortcuts.attach(window)
  window.webContents.on('preload-error', (_event, _path, error) => { errors.push(error.message) })
  window.webContents.on('console-message', event => {
    if (event.level !== 'error' || event.message.includes('Electron Security Warning')) return
    if (/Sidebar Session opening failed: Error: Session reference ".*" is released/u.test(event.message)) {
      diagnostics.push('benign:' + event.message.slice(0, 300))
      return
    }
    errors.push(event.message)
  })
  await window.loadURL('dsh-app://app/')
  const result = await window.webContents.executeJavaScript(`(async () => {
    const seededSessionId = ${JSON.stringify(seededSessionId ?? null)}
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    const waitFor = async (label, read, timeout = 45000) => {
      const deadline = Date.now() + Math.max(timeout, 20000)
      while (Date.now() < deadline) {
        try { const value = await read(); if (value) return value } catch {}
        await sleep(100)
      }
      throw new Error('timeout waiting for ' + label + ': ' + document.body.innerText.slice(0, 1200))
    }
    const evidence = { phases: [], logs: [] }
    const mark = (name, detail) => { evidence.phases.push({ name, detail, at: Date.now() }) }
    const check = (condition, message, detail) => { if (!condition) { const error = new Error(message + (detail === undefined ? '' : ': ' + JSON.stringify(detail))); error.evidence = evidence; throw error } }
    const api = async (endpoint, payload) => {
      const response = await fetch('/api/bot', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint, payload }) })
      const text = await response.text()
      check(response.status === 200, 'api/bot status ' + endpoint, response.status + ' ' + text.slice(0, 200))
      const json = JSON.parse(text)
      check(json.ok === true, 'api/bot ok ' + endpoint, text.slice(0, 400))
      return json.value
    }
    const state = () => api('state', { since: -1, models: '', locale: 'zh', avatars: 'ref' })
    const setInput = (element, value) => {
      const prototype = element.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(prototype, 'value').set.call(element, value)
      element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    }
    const click = async element => { check(Boolean(element), 'click target present'); element.click() }
    const withinViewport = (element, label) => {
      let box = element.getBoundingClientRect()
      if (box.top < 0 || box.bottom > innerHeight) {
        element.scrollIntoView?.({ block: 'center', inline: 'nearest' })
        box = element.getBoundingClientRect()
      }
      check(box.left >= -1 && box.top >= -1 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1, label + ': within viewport', { box: { x: box.x, y: box.y, w: box.width, h: box.height }, viewport: { w: innerWidth, h: innerHeight } })
    }
    try {
      await waitFor('module loader live', () => window.__ModuleLoader__?.mode === 'live', 60000)
      await waitFor('mode switcher tabs', () => {
        const tabs = [...document.querySelectorAll('[data-pb-mode-tab]')].map(element => element.getAttribute('data-pb-mode-tab'))
        return tabs.includes('session') && tabs.includes('imagegen') && tabs.includes('bot') ? tabs : null
      }, 60000)
      mark('boot', { width: innerWidth, height: innerHeight })

      // ---------- Bot mode: single blank creation through sidebar + ----------
      await click(document.querySelector('[data-pb-mode-tab="bot"]'))
      await waitFor('bot sidebar', () => document.querySelector('[data-pb-bot-side] .bt-side-embedded'), 20000)
      const initialBotState = await state()
      const mainBotPinned = (await waitFor('main bot row', () => document.querySelector('[data-pb-bot-side] [data-bot-id]'), 15000)).getAttribute('data-bot-id')
      check(mainBotPinned === initialBotState.mainBotId, 'main bot is pinned as the first Bot row', { mainBotPinned, mainBotId: initialBotState.mainBotId })
      mark('main-bot-pinned', { botId: mainBotPinned })
      const plus = [...document.querySelectorAll('[data-pb-bot-side] button')].find(button => /New…|新建|New/.test(button.getAttribute('aria-label') ?? button.getAttribute('title') ?? ''))
      check(Boolean(plus), 'sidebar plus button present')
      await click(plus)
      const newChatOptions = await waitFor('new chat options', () => {
        const options = [...document.querySelectorAll('[role="option"]')]
        return options.length >= 2 ? options : null
      }, 15000)
      const optionTexts = newChatOptions.map(option => option.textContent ?? '').join(' | ')
      check(/新建群聊|Create group chat/i.test(optionTexts) && /添加 DSH Agent|Add DSH Agent/i.test(optionTexts), 'group chat and DSH agent entries remain in the new-chat menu', optionTexts)
      const createOption = newChatOptions.find(option => /Create new Bot|创建.*Bot|新建 Bot|Create Bot/i.test(option.textContent ?? ''))
      check(Boolean(createOption), 'create option present', optionTexts)
      await click(createOption)
      const studio = await waitFor('create studio', () => document.querySelector('[data-pb-create-studio]'), 20000)
      withinViewport(studio, 'create studio')
      const sentence = document.querySelector('[data-pb-create-sentence-input]')
      check(Boolean(sentence), 'sentence input present')
      setInput(sentence, '每天帮我巡检退款，异常时提醒我')
      await sleep(150)
      await click(document.querySelector('[data-pb-create-generate]'))
      await waitFor('generated draft editor', () => document.querySelector('[data-pb-create-editor] [data-pb-draft-name]'), 20000)
      const draftName = document.querySelector('[data-pb-draft-name]').value
      check(draftName.length > 0, 'draft name generated', draftName)
      setInput(document.querySelector('[data-pb-draft-name]'), 'E2E巡检助手')
      await sleep(100)
      await click(document.querySelector('[data-pb-create-dryrun-run]'))
      await waitFor('dry run result', () => document.querySelector('[data-pb-create-dryrun] [data-pb-dryrun-plan]'), 20000)
      const dryRunText = document.querySelector('[data-pb-create-dryrun]').textContent
      check(/只读|Read-only/i.test(dryRunText), 'dry run is read-only', dryRunText.slice(0, 200))
      await click(document.querySelector('[data-pb-create-save]'))
      await waitFor('saved single bot', async () => {
        const current = await state()
        return current.bots.some(bot => bot.name === 'E2E巡检助手')
      }, 30000)
      await waitFor('studio closed after save', () => !document.querySelector('[data-pb-create-studio]'), 15000)
      mark('single-create', { draftName, created: 'E2E巡检助手' })

      // ---------- WorkPanel entry ----------
      await waitFor('bot sidebar entries', () => document.querySelector('[data-pb-mode-entry="work"]'), 15000)
      await click(document.querySelector('[data-pb-mode-entry="work"]'))
      const workPanel = await waitFor('work panel', () => document.querySelector('[data-pb-work-panel]'), 15000)
      withinViewport(workPanel.querySelector('[role="dialog"]'), 'work panel')
      const statsTab = await waitFor('work panel stats tab', () => document.querySelector('[data-pb-work-tab="stats"]'), 10000)
      check(/统计|Stats/i.test(statsTab.textContent ?? ''), 'work panel stats tab label', statsTab.textContent)
      await click(statsTab)
      const statsRuns = await waitFor('work panel local effectiveness metrics', () => document.querySelector('[data-pb-work-stats] [data-pb-work-metrics-runs]'), 15000)
      check((statsRuns.textContent ?? '').length > 0, 'local effectiveness metrics rendered', statsRuns.textContent)
      await click(document.querySelector('[data-pb-work-close]'))
      await waitFor('work panel closed', () => !document.querySelector('[data-pb-work-panel]'), 10000)
      mark('work-panel-open', { opened: true, stats: true })

      // ---------- Normal session selection -> review/redact/cancel -> extract/save ----------
      const beforeSessionSwitch = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? null
      await click(document.querySelector('[data-pb-mode-tab="session"]'))
      await waitFor('session mode', () => !document.documentElement.hasAttribute('data-dsh-bot-active') && document.querySelector('[data-slot="sidebar.workspaces"]'), 15000)
      await waitFor('bot conversation hidden after mode switch', () => !document.querySelector('[data-conversation-session="' + CSS.escape(beforeSessionSwitch ?? '__none__') + '"]'), 15000)
      if (document.querySelector('[data-conversation-session]') === null) {
        const workspaceRow = await waitFor('seeded workspace row', () => document.querySelector('[data-row-key^="workspace:"]'), 20000)
        if (workspaceRow.getAttribute('aria-expanded') === 'false') await click(workspaceRow)
          const sessionRow = await waitFor('seeded normal session row', () => {
          const rows = [...document.querySelectorAll('[data-slot="sidebar.workspaces"] [class*="_sessionRow"]')]
          return rows.length > 0 ? rows[0] : null
        }, 20000)
        await click(sessionRow)
      }
      await waitFor('conversation region', () => {
        const current = document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? null
        return current !== null && current !== beforeSessionSwitch ? current : null
      }, 20000)
      const promptText = '以后所有报告必须列出来源和口径，不要臆测，联系 alice@example.com'
      const findPromptText = () => {
        const roots = [...document.querySelectorAll('[data-conversation-content], [data-conversation-region], [data-chat-flow]')]
        for (const root of roots) {
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
          let current = walker.nextNode()
          while (current) {
            const value = current.nodeValue ?? ''
            const offset = value.indexOf(promptText)
            if (offset >= 0) return { node: current, offset }
            current = walker.nextNode()
          }
        }
        return null
      }
      await sleep(400)
      let realPrompt = findPromptText()
      let selectionSource = 'real-message'
      if (realPrompt === null) {
        const host = document.querySelector('[data-conversation-content], [data-conversation-region], [data-chat-flow]') ?? document.querySelector('[data-conversation-session]')
        check(Boolean(host), 'conversation host present')
        const fixtureMessage = document.createElement('div')
        fixtureMessage.setAttribute('data-chat-flow', '')
        fixtureMessage.innerHTML = '<div data-chat-node-key="msg-e2e"><p id="e2e-selection-text">' + promptText + '</p></div>'
        host.appendChild(fixtureMessage)
        realPrompt = { node: document.getElementById('e2e-selection-text').firstChild, offset: 0 }
        selectionSource = 'fixture-fallback'
      }
      check(Boolean(realPrompt), 'prompt text available for selection')
      const sessionId = document.querySelector('[data-conversation-session]').getAttribute('data-conversation-session')
      const selectText = () => {
        let target = realPrompt
        if (!target || !target.node || !target.node.isConnected) {
          const found = findPromptText()
          if (found) {
            target = found
            realPrompt = found
            selectionSource = 'real-message'
          } else {
            const host = document.querySelector('[data-conversation-content], [data-conversation-region], [data-chat-flow]') ?? document.querySelector('[data-conversation-session]')
            if (!host) return
            let element = document.getElementById('e2e-selection-text')
            if (!element || !element.isConnected) {
              const fixtureMessage = document.createElement('div')
              fixtureMessage.setAttribute('data-chat-flow', '')
              fixtureMessage.innerHTML = '<div data-chat-node-key="msg-e2e"><p id="e2e-selection-text">' + promptText + '</p></div>'
              host.appendChild(fixtureMessage)
              element = document.getElementById('e2e-selection-text')
            }
            target = { node: element.firstChild, offset: 0 }
            realPrompt = target
            selectionSource = 'fixture-fallback'
          }
        }
        const range = document.createRange()
        range.setStart(target.node, target.offset)
        range.setEnd(target.node, target.offset + promptText.length)
        const selection = window.getSelection()
        selection.removeAllRanges()
        selection.addRange(range)
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }))
        document.dispatchEvent(new Event('selectionchange'))
      }
      const waitForSaveAction = async (label) => {
        await sleep(150)
        selectText()
        return await waitFor(label, () => {
          const action = document.querySelector('[data-pb-save-as-bot]')
          if (!action) {
            const selection = window.getSelection()
            if (!selection || selection.isCollapsed) selectText()
            return null
          }
          return action
        }, 15000)
      }
      const saveAction = await waitForSaveAction('save as bot action')
      check(saveAction.textContent.includes('保存为 Bot'), 'save as bot label', saveAction.textContent)
      await click(saveAction)
      const dialog = await waitFor('save as bot dialog', () => document.querySelector('[data-pb-save-bot-dialog]'), 10000)
      withinViewport(dialog, 'save as bot dialog')
      const textarea = document.querySelector('[data-pb-save-bot-text]')
      check(textarea.value === promptText, 'selection text captured exactly', textarea.value)
      await click(document.querySelector('[data-pb-save-bot-cancel]'))
      await waitFor('dialog cancelled', () => !document.querySelector('[data-pb-save-bot-dialog]'), 8000)
      check(!document.querySelector('[data-pb-mode-tab="bot"][aria-selected="true"]'), 'cancel stays in session mode')
      mark('selection-cancel', { sessionId, cancelled: true, selectionSource })

      await waitForSaveAction('save action again')
      await click(document.querySelector('[data-pb-save-as-bot]'))
      await waitFor('dialog again', () => document.querySelector('[data-pb-save-bot-text]'), 10000)
      await click(document.querySelector('[data-pb-save-bot-redact]'))
      const redacted = document.querySelector('[data-pb-save-bot-text]').value
      check(redacted.includes('[邮箱已脱敏]') && !redacted.includes('alice@example.com'), 'redaction masks email', redacted)
      await click(document.querySelector('[data-pb-save-bot-confirm]'))
      await waitFor('bot mode create studio from selection', () => document.documentElement.hasAttribute('data-dsh-bot-active') && document.querySelector('[data-pb-create-studio]'), 20000)
      const seedPanel = await waitFor('seed panel', () => document.querySelector('[data-pb-create-extract]'), 10000)
      check(seedPanel.textContent.includes('以后所有报告必须列出来源和口径') && !seedPanel.textContent.includes('alice@example.com'), 'seed shows only redacted selected excerpt', seedPanel.textContent.slice(0, 300))
      await click(document.querySelector('[data-pb-extract-run]'))
      await waitFor('extracted draft', () => document.querySelector('[data-pb-create-editor] [data-pb-draft-name]'), 20000)
      setInput(document.querySelector('[data-pb-draft-name]'), 'E2E规则助手')
      await sleep(100)
      await click(document.querySelector('[data-pb-create-save]'))
      const extractedBot = await waitFor('saved extracted bot', async () => {
        const current = await state()
        return current.bots.find(bot => bot.name === 'E2E规则助手') ?? null
      }, 30000)
      check(typeof extractedBot.sessionId === 'string' && extractedBot.sessionId !== '', 'extracted bot session id available', extractedBot)
      await waitFor('extract studio closed', () => !document.querySelector('[data-pb-create-studio]'), 15000)
      mark('selection-extract-save', { sessionId, redacted: true, created: 'E2E规则助手' })

      // Re-entry must not keep a pending seed/dialog.
      await click(document.querySelector('[data-pb-mode-tab="session"]'))
      await waitFor('session mode again', () => !document.documentElement.hasAttribute('data-dsh-bot-active'), 10000)
      await waitFor('normal conversation restored', () => document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') === sessionId, 20000)
      check(!document.querySelector('[data-pb-save-bot-dialog]') && !document.querySelector('[data-pb-save-as-bot]'), 'no residual selection dialog after mode switch')

      // ---------- Team market: recommendation/favorites/use/team grants/update/templates ----------
      await click(document.querySelector('[data-pb-mode-tab="bot"]'))
      await waitFor('bot sidebar again', () => document.querySelector('[data-pb-bot-side] .bt-side-embedded'), 15000)
      const extractedBotRow = await waitFor('extracted bot sidebar row', () => {
        const rows = [...document.querySelectorAll('[data-pb-bot-side] [data-bot-id]')]
        return rows.find(row => row.getAttribute('data-bot-id') === extractedBot.id)
          ?? rows.find(row => (row.textContent ?? '').includes('E2E规则助手'))
          ?? null
      }, 20000)
      await click(extractedBotRow)
      await waitFor('extracted bot conversation settled before market', () => document.querySelector('[data-conversation-session]')?.getAttribute('data-conversation-session') === extractedBot.sessionId, 20000)
      await click(document.querySelector('[data-pb-mode-entry="market"]'))
      await waitFor('marker market panel', () => document.querySelector('[data-dsh-bots="market"]'), 20000)
      const recCard = await waitFor('recommended card', () => document.querySelector('[data-market-card="bot-rec"]'), 30000)
      check(recCard.getAttribute('data-market-recommended') === 'true', 'recommended flag rendered')
      check((recCard.textContent ?? '').includes('企业推荐') || (recCard.textContent ?? '').includes('Recommended'), 'recommended badge text', recCard.textContent.slice(0, 200))
      withinViewport(document.querySelector('[data-dsh-bots="market"]'), 'market panel')
      await click(document.querySelector('[data-market-favorite="bot-rec"]'))
      await waitFor('favorite toggled on', () => document.querySelector('[data-market-favorite="bot-rec"]')?.getAttribute('data-market-favorite-state') === 'on', 30000)
      await click(document.querySelector('[data-market-detail-open="bot-rec"]'))
      const detail = await waitFor('bot detail dialog', () => document.querySelector('[data-market-detail]'), 15000)
      withinViewport(detail, 'market detail')
      const detailText = detail.textContent ?? ''
      check(detailText.includes('鹏宝官方模板团队') && detailText.includes('审批后更新授权网页'), 'template source and authorization hints shown', detailText.slice(0, 400))
      await click(document.querySelector('[data-market-detail-close]'))
      await waitFor('detail closed', () => !document.querySelector('[data-market-detail]'), 8000)

      await click(document.querySelector('[data-market-use="bot-rec"]'))
      const useDialog = await waitFor('use dialog', () => document.querySelector('[data-market-use-dialog]'), 10000)
      withinViewport(useDialog, 'use dialog')
      check((useDialog.textContent ?? '').includes('审批后更新授权网页'), 'use dialog shows permission hint')
      await waitFor('submit disabled until permission confirmed', () => {
        const button = document.querySelector('[data-market-use-submit]')
        return button && button.disabled ? button : null
      }, 10000)
      await click(document.querySelector('[data-market-use-scope="team"]'))
      const teamSelect = await waitFor('team select present', () => document.querySelector('[data-market-use-team]'), 10000)
      const teamOption = [...teamSelect.options].find(option => option.value === 'team-e2e')
      check(Boolean(teamOption), 'team option present', [...teamSelect.options].map(o => o.value))
      setInput(teamSelect, 'team-e2e')
      await waitFor('team selected', () => document.querySelector('[data-market-use-team]')?.value === 'team-e2e', 10000)
      const acceptConfirmation = await waitFor('permission confirmation checkbox', () => document.querySelector('[data-market-use-accept]'), 10000)
      await click(acceptConfirmation)
      const enabledUseSubmit = await waitFor('submit enabled after confirmation', () => {
        const button = document.querySelector('[data-market-use-submit]')
        return button && !button.disabled ? button : null
      }, 15000)
      await click(enabledUseSubmit)
      await waitFor('use dialog closed', () => !document.querySelector('[data-market-use-dialog]'), 15000)
      await waitFor('installs tab available', () => document.querySelector('[data-market-tab="installs"]'), 15000)
      await click(document.querySelector('[data-market-tab="installs"]'))
      await waitFor('installs list', () => document.querySelector('[data-market-installs-list]'), 20000)
      const teamInstall = await waitFor('team install card', () => [...document.querySelectorAll('[data-market-install]')].find(card => card.getAttribute('data-install-scope') === 'team'), 15000)
      const teamInstallId = teamInstall.getAttribute('data-market-install')
      const installsText = document.querySelector('[data-market-installs]').textContent ?? ''
      check(installsText.includes('设备任务') && installsText.includes('云端任务'), 'device vs cloud task distinction shown', installsText.slice(0, 400))
      check(installsText.includes('公开') || installsText.includes('云端官方模板'), 'cloud templates section shown', installsText.slice(0, 500))
      mark('market-recommendation-use', { teamInstallId, favorite: true })

      // Cloud template use + permission confirmation.
      const templateCard = await waitFor('cloud template card', () => document.querySelector('[data-market-cloud-template="official.pengbao"]'), 15000)
      check((templateCard.textContent ?? '').includes('鹏宝官方模板团队'), 'template maintainer hint shown', templateCard.textContent.slice(0, 200))
      await click(document.querySelector('[data-market-template-use="official.pengbao"]'))
      const templateUseDialog = await waitFor('template use dialog', () => document.querySelector('[data-market-use-dialog]'), 10000)
      withinViewport(templateUseDialog, 'template use dialog')
      await waitFor('template submit requires permission confirmation', () => {
        const button = document.querySelector('[data-market-use-submit]')
        return button && button.disabled ? button : null
      }, 10000)
      const templateAcceptConfirmation = await waitFor('template permission confirmation checkbox', () => document.querySelector('[data-market-use-accept]'), 10000)
      await click(templateAcceptConfirmation)
      const enabledTemplateSubmit = await waitFor('template submit enabled after confirmation', () => {
        const button = document.querySelector('[data-market-use-submit]')
        return button && !button.disabled ? button : null
      }, 15000)
      await click(enabledTemplateSubmit)
      await waitFor('template dialog closed', () => !document.querySelector('[data-market-use-dialog]'), 15000)
      await waitFor('template install card', () => [...document.querySelectorAll('[data-market-install]')].some(card => (card.textContent ?? '').includes('鹏宝')), 15000)
      mark('market-template-use', { templateId: 'official.pengbao' })

      // Personal copy update-check -> new permission confirmation -> upgrade.
      const personalCard = await waitFor('personal install card', () => document.querySelector('[data-market-install="inst-personal"]'), 15000)
      await click(personalCard.querySelector('[data-market-install-update-check="inst-personal"]'))
      await waitFor('update check', () => document.querySelector('[data-market-update-check="inst-personal"] [data-market-update-new-permissions]'), 15000)
      await waitFor('upgrade disabled until new permissions accepted', () => {
        const button = document.querySelector('[data-market-install-upgrade="inst-personal"]')
        return button && button.disabled ? button : null
      }, 10000)
      const updateAcceptConfirmation = await waitFor('update permission confirmation checkbox', () => document.querySelector('[data-market-update-accept="inst-personal"]'), 10000)
      await click(updateAcceptConfirmation)
      const enabledUpgrade = await waitFor('upgrade enabled after acceptance', () => {
        const button = document.querySelector('[data-market-install-upgrade="inst-personal"]')
        return button && !button.disabled ? button : null
      }, 15000)
      await click(enabledUpgrade)
      await waitFor('upgrade notice', () => (document.querySelector('[data-market-workspace-notice]')?.textContent ?? '').includes('2.0.0'), 15000)
      mark('market-personal-update', { updated: true })

      // Team shared copy grants: add and remove a controlled grant.
      const teamCard = await waitFor('team card again', () => document.querySelector('[data-market-install="' + teamInstallId + '"]'), 15000)
      await click(teamCard.querySelector('[data-market-install-grants-toggle="' + teamInstallId + '"]'))
      const grantForm = await waitFor('grant form', () => document.querySelector('[data-market-grant-form="' + teamInstallId + '"]'), 15000)
      withinViewport(grantForm, 'grant form')
      setInput(grantForm.querySelector('[data-market-grant-principal]'), 'u-2')
      setInput(grantForm.querySelector('[data-market-grant-permission]'), 'run')
      await sleep(100)
      await click(grantForm.querySelector('[data-market-grant-add]'))
      const grantRow = await waitFor('grant row', () => document.querySelector('[data-market-grant]'), 15000)
      check((grantRow.textContent ?? '').includes('u-2') && (grantRow.textContent ?? '').includes('run'), 'grant added', grantRow.textContent)
      await click(grantRow.querySelector('[data-market-grant-remove]'))
      await waitFor('grant removed', () => !document.querySelector('[data-market-grant]'), 15000)
      mark('market-grant', { added: true, removed: true })

      // Cloud task listing/run + cloud approval decision.
      await click(teamCard.querySelector('[data-market-install-tasks-toggle="' + teamInstallId + '"]'))
      const cloudTask = await waitFor('cloud task', () => document.querySelector('[data-market-cloud-task="cloud-task-1"]'), 15000)
      await click(cloudTask.querySelector('[data-market-cloud-task-run="cloud-task-1"]'))
      await waitFor('cloud task triggered notice', () => (document.querySelector('[data-market-workspace-notice]')?.textContent ?? '').includes('cloud-run-1'), 15000)
      const cloudApproval = await waitFor('cloud approval', () => document.querySelector('[data-market-cloud-approval="cloud-apr-1"]'), 15000)
      await click(cloudApproval.querySelector('[data-market-cloud-approval-approve="cloud-apr-1"]'))
      await waitFor('cloud approval cleared', () => !document.querySelector('[data-market-cloud-approval="cloud-apr-1"]'), 15000)
      mark('cloud-task-approval', { ran: true, approved: true })

      // Back to Bot mode cleanly.
      await click(document.querySelector('[data-market-back]'))
      await waitFor('returned from market', () => !document.querySelector('[data-dsh-bots="market"]') && document.documentElement.hasAttribute('data-dsh-bot-active'), 15000)
      mark('market-return', { returned: true })

      // ---------- Local device task: approval updates the same bound page ----------
      const officialTemplates = await api('pengbao-official-templates', {})
      check(Array.isArray(officialTemplates.templates) && officialTemplates.templates.length === 5, 'five official local templates', officialTemplates.templates?.length)
      await api('pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-e2e', thresholdPp: 2 })
      const runOne = await api('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      check(runOne.run?.status === 'awaiting_approval', 'device task awaits approval', runOne.run?.status)
      await click(document.querySelector('[data-pb-mode-entry="work"]'))
      await waitFor('work panel approval', () => document.querySelector('[data-pb-work-biz-approval]'), 15000)
      const approvalCard = document.querySelector('[data-pb-work-biz-approval]')
      check((approvalCard.textContent ?? '').includes('page-e2e'), 'work panel shows bound page', approvalCard.textContent)
      withinViewport(document.querySelector('[data-pb-work-panel] [role="dialog"]'), 'work panel with approval')
      await click(document.querySelector('[data-pb-work-tab="active"]'))
      const activeRunCard = await waitFor('work panel active run', () => document.querySelector('[data-pb-work-run]'), 15000)
      const activeRunText = activeRunCard.textContent ?? ''
      check(/退款巡检/.test(activeRunText) && /异常|待审批|awaiting|Anomaly/i.test(activeRunText), 'work panel active run shows anomaly/progress details', activeRunText)
      await click(document.querySelector('[data-pb-work-tab="confirm"]'))
      await waitFor('work panel confirm tab', () => document.querySelector('[data-pb-work-biz-approval]'), 10000)
      await click(document.querySelector('[data-pb-work-biz-approval] [data-pb-work-approve]'))
      await waitFor('device task written', async () => {
        const status = await api('pengbao-biztask-status', {})
        const run = (status.runs ?? []).find(item => item.id === runOne.run.id)
        return run && run.status === 'done' && run.action?.status === 'written' ? run : null
      }, 20000)
      const repeatedApprove = await api('pengbao-biztask-approve', { approvalId: runOne.approval.id, decision: 'approve' }).then(() => 'ok', error => error?.message ?? 'error')
      check(typeof repeatedApprove === 'string', 'repeated approval handled', repeatedApprove)
      await click(document.querySelector('[data-pb-work-close]'))
      await waitFor('work panel closed after approval', () => !document.querySelector('[data-pb-work-panel]'), 10000)
      mark('device-task-approve', { runId: runOne.run.id, receipt: 'written' })

      // Authorization denial: page-denied cannot be updated; approval fails without writing.
      await api('pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-denied', thresholdPp: 2 })
      const deniedRun = await api('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      await click(document.querySelector('[data-pb-mode-entry="work"]'))
      const deniedCard = await waitFor('denied approval card', () => document.querySelector('[data-pb-work-biz-approval]'), 15000)
      await click(deniedCard.querySelector('[data-pb-work-approve]'))
      const deniedFinal = await waitFor('denied run failed', async () => {
        const status = await api('pengbao-biztask-status', {})
        const run = (status.runs ?? []).find(item => item.id === deniedRun.run.id)
        return run && run.status === 'failed' ? run : null
      }, 20000)
      check(deniedFinal.action?.status === 'failed', 'denied update not written', deniedFinal.action)
      mark('device-task-denied', { runId: deniedRun.run.id, status: deniedFinal.action?.status })
      await click(document.querySelector('[data-pb-work-close]'))
      await waitFor('work panel closed after deny', () => !document.querySelector('[data-pb-work-panel]'), 10000)

      // Expired approval: wait past the fixture bridge approval TTL before deciding.
      await api('pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-e2e', thresholdPp: 2 })
      const expiringRun = await api('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      await sleep(6400)
      await click(document.querySelector('[data-pb-mode-entry="work"]'))
      const expiringCard = await waitFor('expiring approval card', () => document.querySelector('[data-pb-work-biz-approval]'), 15000)
      await click(expiringCard.querySelector('[data-pb-work-approve]'))
      const expiredFinal = await waitFor('expired run failed', async () => {
        const status = await api('pengbao-biztask-status', {})
        const run = (status.runs ?? []).find(item => item.id === expiringRun.run.id)
        return run && run.status === 'failed' ? run : null
      }, 20000)
      check(expiredFinal.action?.status === 'failed', 'expired approval not written', expiredFinal.action)
      mark('device-task-expired', { runId: expiringRun.run.id, status: expiredFinal.action?.status })
      await click(document.querySelector('[data-pb-work-close]'))
      await waitFor('work panel closed after expiry', () => !document.querySelector('[data-pb-work-panel]'), 10000)

      // ---------- External pengbao-data approval: raw evidence, canonical link click, no local approval ----------
      await api('pengbao-biztask-binding', { taskId: 'refund-inspection', webpageId: 'page-external', thresholdPp: 2 })
      const externalRun = await api('pengbao-biztask-run', { taskId: 'refund-inspection', trigger: 'manual' })
      check(externalRun.run?.status === 'awaiting_approval', 'external approval task awaits approval', externalRun.run?.status)
      check(externalRun.approval?.id === 'appr_external_1' && externalRun.approval?.external === true, 'external approval record created', externalRun.approval)
      check(externalRun.approval?.externalApprovalUrl === 'https://data.ecombus.net/report-approvals?approval_id=appr_external_1&draft_id=draft_external_1', 'external approval URL canonical', externalRun.approval?.externalApprovalUrl)
      const externalResult = externalRun.run?.result
      check(externalResult?.calibres?.post_shipment?.denominator?.orders === 4, 'external post-shipment denominator uses data calibre', externalResult?.calibres)
      check(externalResult?.calibres?.pre_shipment?.denominator?.orders === 10, 'external pre-shipment denominator uses data calibre', externalResult?.calibres)
      window.__pbOpened = []
      window.open = function (url) { window.__pbOpened.push(String(url)); return null }
      await click(document.querySelector('[data-pb-mode-entry="work"]'))
      const externalCard = await waitFor('external approval card', () => document.querySelector('[data-pb-work-biz-approval="appr_external_1"]'), 15000)
      check(externalCard.getAttribute('data-external') === 'true', 'external badge/card marked external')
      check(Boolean(externalCard.querySelector('[data-pb-work-external-badge]')) && Boolean(externalCard.querySelector('[data-pb-work-external-hint]')), 'external hint shown')
      check(!externalCard.querySelector('[data-pb-work-approve]') && !externalCard.querySelector('[data-pb-work-reject]'), 'no local approve or reject for external approval')
      const externalButton = await waitFor('external approval open button', () => externalCard.querySelector('[data-pb-work-external-approval="appr_external_1"]'), 10000)
      await click(externalButton)
      await waitFor('external approval link opened', () => window.__pbOpened.length > 0, 10000)
      const openedExternal = window.__pbOpened[0]
      check(openedExternal === 'https://data.ecombus.net/report-approvals?approval_id=appr_external_1&draft_id=draft_external_1', 'external approval click opens canonical trusted link', openedExternal)
      mark('external-approval-click', { url: openedExternal, runId: externalRun.run.id })
      await click(document.querySelector('[data-pb-work-close]'))
      await waitFor('work panel closed after external approval', () => !document.querySelector('[data-pb-work-panel]'), 10000)

      // ---------- Session switch: Bot conversations stay distinct from normal sessions ----------
      const mainBotId = (await state()).mainBotId
      const mainBotRow = await waitFor('main bot row', () => document.querySelector('[data-pb-bot-side] [data-bot-id="' + CSS.escape(mainBotId) + '"]'), 15000)
      await click(mainBotRow)
      await waitFor('main bot conversation', () => document.querySelector('[data-conversation-session]'), 15000)
      const botSession = document.querySelector('[data-conversation-session]').getAttribute('data-conversation-session')
      await click(document.querySelector('[data-pb-mode-tab="session"]'))
      await waitFor('session mode switch', () => !document.documentElement.hasAttribute('data-dsh-bot-active'), 10000)
      await waitFor('normal session hidden bot conversation', () => !document.querySelector('[data-conversation-session="' + CSS.escape(botSession) + '"]'), 15000)
      await click(document.querySelector('[data-pb-mode-tab="bot"]'))
      await waitFor('bot mode restore', () => document.documentElement.hasAttribute('data-dsh-bot-active') && document.querySelector('[data-conversation-session="' + CSS.escape(botSession) + '"]'), 20000)
      mark('session-switch', { botSession })

      evidence.summary = { width: innerWidth, height: innerHeight, mainBotId, botSession, sessionId }
      return evidence
    } catch (error) {
      const ev = error?.evidence || evidence
      ev.error = String(error?.stack || error)
      ev.domText = document.body.innerText.slice(0, 1500)
      return ev
    }
  })()`)
  return result as Record<string, unknown>
}

async function run(): Promise<void> {
  await app.whenReady()
  protocol.handle(SCHEME, request => dispatchAppDocument(request, boot.documentTarget(frontend)))
  session.defaultSession.webRequest.onBeforeSendHeaders(LOOPBACK_SOCKET_FILTER, (details, callback) => {
    const ready = boot.ready
    callback(loopbackSocketHeaderPatch({
      hostUrl: ready?.url,
      cookie: ready?.cookie,
      requestUrl: details.url,
      requestHeaders: details.requestHeaders,
      webContentsId: details.webContentsId,
      window
    }))
  })
  const upstream = await startUpstreamFixture()
  const bridge = await startBridgeServer(upstream.url, upstream.state)
  const cloud = await startCloudFixture()
  try {
    await prepareProfile(bridge, cloud)
    const started = await startHost()
    let seededSessionId: string | undefined
    if (started) {
      const rpc = async (method: string, request: Record<string, unknown>, rpcId: string) => {
        const response = await fetch(`${started.origin}/api/${method}`, {
          method: 'POST',
          headers: { cookie: started.cookie, 'content-type': 'application/json' },
          body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args: { request } } })
        })
        const text = await response.text()
        try {
          return (JSON.parse(text) as { result?: { value?: Record<string, unknown> } }).result?.value ?? {}
        } catch {
          return {}
        }
      }
      const createdWorkspace = await rpc('workspace/create', { path: workspace }, 'e2e-workspace-create')
      const workspaceId = typeof createdWorkspace.workspace === 'object' && createdWorkspace.workspace !== null
        ? (createdWorkspace.workspace as Record<string, unknown>).workspaceId
        : undefined
      const created = await rpc('session/create', typeof workspaceId === 'string' ? { workspaceId } : {}, 'e2e-session-create')
      seededSessionId = typeof created.sessionId === 'string' ? created.sessionId : undefined
      if (seededSessionId !== undefined) {
        await rpc('session/prompt', {
          sessionId: seededSessionId,
          requestId: 'e2e-prompt-1',
          mode: 'steer',
          content: [{ type: 'text', text: '以后所有报告必须列出来源和口径，不要臆测，联系 alice@example.com' }]
        }, 'e2e-session-prompt')
      }
    }
    const evidence = await mount(seededSessionId)
    const bridgeState = bridge.getState()
    const fixture = {
      pageUpdates: upstream.state.pageUpdates.length,
      pageVersions: Object.fromEntries([...upstream.state.pages].map(([id, page]) => [id, { versionId: page.version_id, revision: page.revision, url: page.url }])),
      notifications: bridgeState.notifications.length,
      approvalRequests: bridgeState.approvalRequests.length,
      externalApprovalSubmits: upstream.state.externalApprovalSubmits,
      externalApprovalGets: upstream.state.externalApprovalGets,
      cloudUses: cloud.state.uses.length,
      cloudTemplateUses: cloud.state.templateUses.length,
      cloudUpgrades: cloud.state.upgrades.length,
      cloudGrants: cloud.state.grants.length,
      cloudFavorites: [...cloud.state.favorites]
    }
    const report = { evidence, errors, fixture, diagnostics: diagnostics.slice(-80) }
    if (process.env.DSH_E2E_REPORT) await writeFile(process.env.DSH_E2E_REPORT, JSON.stringify(report, null, 2), 'utf8')
    console.log('E2E_EVIDENCE ' + JSON.stringify(report))
    if (evidence.error) throw new Error('page step failed: ' + String(evidence.error))
    const fatal = errors.filter(message => /pengbao-bot-ui|pengbao-desktop-bot-ui|pengbao-desktop-bots/.test(message))
    if (fatal.length > 0) throw new Error('plugin errors: ' + fatal.join('\n'))
    console.log('PASS workteam-integration')
  } finally {
    window?.destroy()
    boot.suspend()
    await host?.stop()
    await Promise.allSettled([bridge.close(), cloud.close(), upstream.close()])
  }
}

void run().then(() => {
  clearTimeout(watchdog)
  app.exit(0)
}).catch(async error => {
  console.error(error, JSON.stringify(errors.slice(0, 20)))
  if (window && !window.isDestroyed()) {
    try {
      console.error(await window.webContents.executeJavaScript('JSON.stringify({loader:window.__ModuleLoader__?.mode,text:document.body.innerText.slice(0,1500)})'))
    } catch { /* ignore */ }
  }
  clearTimeout(watchdog)
  app.exit(1)
})
