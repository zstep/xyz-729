import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it, vi } from 'vitest'
import { MobileConversation } from '../src/main/mobile/mobile-conversation'

type Dict = Record<string, unknown>
interface RelayCall { method: string, args: Dict }

function isDict(value: unknown): value is Dict {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function startRelay(handler: (args: Dict) => unknown | Promise<unknown>) {
  const calls: RelayCall[] = []
  const server = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/api/dsBot/call') {
      response.statusCode = 404
      response.end()
      return
    }
    let raw = ''
    for await (const chunk of request) raw += String(chunk)
    const body = JSON.parse(raw) as { rpcId: string, method: string, payload: { args: Dict } }
    calls.push({ method: body.method, args: body.payload.args })
    const value = await handler(body.payload.args)
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({
      type: 'server-response', rpcId: body.rpcId, result: { ok: true, value }
    }))
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const waiters = new Map<string, (frame: Dict) => void>()
  const conversation = new MobileConversation({ origin, cookie: 'session=fixture' }, frame => {
    const record = frame as Dict
    const rpcId = typeof record.rpcId === 'string' ? record.rpcId : undefined
    if (!rpcId) return 0
    const resolve = waiters.get(rpcId)
    if (resolve) {
      waiters.delete(rpcId)
      resolve(record)
    }
    return 0
  }, () => {})
  let sequence = 0
  const call = (args: Dict): Promise<Dict> => new Promise((resolve, reject) => {
    const rpcId = `rpc-${++sequence}`
    const timer = setTimeout(() => {
      waiters.delete(rpcId)
      reject(new Error('Relay call timed out'))
    }, 5000)
    timer.unref?.()
    waiters.set(rpcId, frame => {
      clearTimeout(timer)
      resolve(frame)
    })
    conversation.receive({ type: 'client-request', rpcId, method: 'dsBot/call', payload: { args } })
  })
  const bot = async (endpoint: string, payload?: Dict): Promise<Dict> => {
    const frame = await call({ endpoint, ...(payload === undefined ? {} : { payload }) })
    if (!isDict(frame.result)) throw new Error('Missing relay result')
    return frame.result
  }
  const botEnvelope = async (endpoint: string, payload?: Dict): Promise<Dict> => {
    const result = await bot(endpoint, payload)
    expect(result.ok, JSON.stringify(result)).toBe(true)
    if (!isDict(result.value)) throw new Error('Missing bot envelope')
    return result.value
  }
  const close = async (): Promise<void> => {
    conversation.close()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
  return { calls, bot, botEnvelope, close }
}

const FORBIDDEN_LITERALS = [
  '/Users/alice', 'C:\\Users\\alice', 'Bearer abcdef1234567890', 'api_key=sk-testsecret123',
  'sk-testsecret123', 'secretToken', 'buyer_name', 'bob@example.com', 'evil.example',
  '<script>', 'raw-secret', 'extra-secret', 'unknown-secret', 'top-secret'
]

describe('mobile work-team relay projection', () => {
  it('forwards pengbao-works and sanitizes businessTask to minimal authorized evidence', async () => {
    const relay = await startRelay(args => {
      expect(args).toEqual({ endpoint: 'pengbao-works', payload: { limit: 100, activeOnly: true } })
      return {
        ok: true,
        value: {
          extra: 'drop-me',
          works: [{
            id: 'work_1', ref: 'W-1', botId: 'bot_1', botName: '鹏宝', kind: 'biztask',
            status: 'awaiting_approval', state: 'active', roomId: 'room_1', roomName: '运营群',
            title: '退款巡检', summary: '异常，本机 /Users/alice/secret.txt 不应泄露',
            secretField: 'drop-me', createdAt: 1798800000000, updatedAt: 1798800001000,
            businessTask: {
              taskId: 'refund-inspection', runId: 'run_ab12', status: 'awaiting_approval',
              title: '退款巡检 /Users/alice/report.xlsx',
              message: 'Bearer abcdef1234567890 异常 api_key=sk-testsecret123',
              error: 'failed at C:\\Users\\alice\\secret.txt',
              raw: 'raw-secret',
              evidence: {
                status: 'anomaly', anomaly: true, thresholdPp: 2, asOf: '2027-01-01T08:00:00Z',
                rows: 100, quiet: false, stale: false,
                stages: {
                  beforeShipment: {
                    label: '发货前', currentRatePct: 5, lastWeekRatePct: 3, deltaPp: 2,
                    currentRefunds: 5, lastWeekRefunds: 3, anomaly: true, direction: 'up', evil: 'drop-me'
                  }
                },
                totals: { currentOrders: 100, secretToken: 'secretToken' },
                dataDefinitions: [{ key: 'pre_shipment', label: '发货前', formula: '退款单/支付单', unit: '%', extra: 'drop-me' }],
                attribution: { status: 'unknown', note: '未提供变动原因', items: [{ stage: 'beforeShipment', text: '需人工核查 /Users/alice/note.txt' }] },
                calibres: {
                  pre_shipment: {
                    label: '发货前', status: 'anomaly',
                    rates_percent: { order_refund_rate: 5, amount_refund_rate: 4 },
                    previous: { available: true, rates_percent: { order_refund_rate: 3, amount_refund_rate: 2 } },
                    pp_change: { order_refund_rate: 2, amount_refund_rate: 2 },
                    numerator: { orders: 5, amount: 50 }, denominator: { orders: 100, amount: 1000 }, extra: 'drop-me'
                  }
                },
                anomalies: [{
                  code: 'refund_rate_spike', level: 'anomaly', calibre: 'pre_shipment', metric: 'order_refund_rate',
                  current_rate_percent: 5, previous_rate_percent: 3, pp_change: 2,
                  threshold: { kind: 'pp', value: 2, unit: 'percentage_points' },
                  basis: {
                    metrics: {
                      current_rate_percent: 5, previous_rate_percent: 3, pp_change: 2,
                      threshold: { kind: 'pp', value: 2, unit: 'percentage_points' },
                      numerator: { orders: 5 }, denominator: { orders: 100 }
                    },
                    source: { project_slug: 'ops', mdl_version: 3 },
                    records: [
                      { order_id: 'o1', refund_amount: 12, password: 'drop-me', path: '/Users/alice/x', buyer_name: 'Alice', email: 'bob@example.com' },
                      { order_id: 'o2', refund_amount: 8, localPath: 'C:\\Users\\alice\\x', token: 'secretToken' }
                    ],
                    records_available: true, records_error: null
                  },
                  suggestions: ['核对退款单'], factors_to_verify: ['活动叠加'], causality_note: '不推测', extra: 'drop-me'
                }],
                findings: [{
                  code: 'data_delayed', level: 'data_quality', calibre: 'post_shipment', business_date: '2027-01-01',
                  basis: {
                    business_date: '2027-01-01', latest_business_date: '2026-12-31', lag_days: 1,
                    zero_denominator_calibres: ['post_shipment'],
                    source: { project_slug: 'ops', lag_days: 1 }
                  },
                  suggestions: ['等待数据后复检'], extra: 'drop-me'
                }],
                source: {
                  project_slug: 'ops', type: 'mdl', mdl_version: 3,
                  business_date: '2027-01-01', compare_date: '2026-12-25',
                  latest_business_date: '2026-12-31', lag_days: 1, availability: 'ready',
                  updated_at: '2027-01-01T08:00:00Z', evil: 'drop-me',
                  citation: { label: '来源', url: 'https://data.example/x?token=secretToken' },
                  report_draft: { id: 'draft_1', secret: 'drop-me' }
                },
                reportDraftId: 'draft_1', report_draft: { id: 'draft_1', secret: 'drop-me' }, zero_denominator_calibres: ['post_shipment'], unknown: 'unknown-secret'
              },
              followUp: {
                scheduledFor: 1798886400000, done: false, runId: 'run_next',
                reviewStatus: 'pending', reviewedAt: 1798886500000, extra: 'drop-me'
              },
              approval: {
                id: 'apr_ab12', approvalId: 'apr_ab12', taskId: 'refund-inspection', runId: 'run_ab12',
                action: 'webpage.update', pageId: 'page-ops', status: 'pending',
                proposed: {
                  title: '巡检结果', summary: '发货前异常', asOf: '2027-01-01T08:00:00Z', thresholdPp: 2,
                  html: '<script>alert(1)</script>', secret: 'drop-me'
                },
                reason: '请核对 /Users/alice/file', url: 'https://evil.example/phish?approval_id=apr_ab12',
                createdAt: 1798800000000, expiresAt: 1798803600000, requiresApproval: true, extra: 'drop-me'
              },
              allowedActions: {
                approve: { allowed: true, endpoint: 'approval-answer' },
                reject: 'approval-answer',
                retry: { allowed: true, endpoint: 'pengbao-biztask-retry' },
                cancel: 'cancel-work',
                open: true,
                spam: true,
                'bad key': true
              },
              extra: 'drop-me'
            }
          }],
          calls: [{
            id: 'call_1', parentWorkId: 'work_1', childWorkId: 'work_child',
            callerBotId: 'bot_1', callerName: '鹏宝', calleeBotId: 'bot_2', calleeName: '助手',
            roomId: 'room_1', status: 'settled', deliveryStatus: 'delivered',
            resultSummary: '完成 /Users/alice/out.csv', error: 'C:\\Users\\alice\\err.log',
            createdAt: 1798800000000, updatedAt: 1798800001000, extra: 'drop-me'
          }],
          waits: [{
            id: 'wait_1', workId: 'work_1', kind: 'approval', targetId: 'approval:apr_ab12',
            targetWorkId: null, status: 'open', createdAt: 1798800000000, extra: 'drop-me'
          }]
        }
      }
    })
    try {
      const envelope = await relay.botEnvelope('pengbao-works', { limit: 100, activeOnly: true })
      expect(envelope.ok).toBe(true)
      const value = envelope.value as Dict
      expect(value).not.toHaveProperty('extra')
      const works = value.works as Dict[]
      expect(works).toHaveLength(1)
      const work = works[0]!
      expect(work).toMatchObject({
        id: 'work_1', ref: 'W-1', botId: 'bot_1', botName: '鹏宝', kind: 'biztask',
        status: 'awaiting_approval', state: 'active', roomId: 'room_1', roomName: '运营群'
      })
      expect(work).not.toHaveProperty('secretField')
      expect(String(work.summary)).toContain('[redacted]')
      const task = work.businessTask as Dict
      expect(task).toMatchObject({
        taskId: 'refund-inspection', runId: 'run_ab12', status: 'awaiting_approval'
      })
      expect(task).not.toHaveProperty('raw')
      expect(task).not.toHaveProperty('extra')
      expect(String(task.title)).toContain('[redacted]')
      expect(String(task.message)).toContain('[redacted]')
      expect(String(task.error)).toContain('[redacted]')

      const evidence = task.evidence as Dict
      expect(evidence).toMatchObject({
        status: 'anomaly', anomaly: true, thresholdPp: 2, asOf: '2027-01-01T08:00:00Z',
        rows: 100, quiet: false, stale: false, reportDraftId: 'draft_1', report_draft: { id: 'draft_1' },
        zero_denominator_calibres: ['post_shipment']
      })
      expect(evidence).not.toHaveProperty('unknown')
      expect(evidence.totals).toEqual({ currentOrders: 100 })
      expect(evidence.stages).toEqual({
        beforeShipment: {
          label: '发货前', currentRatePct: 5, lastWeekRatePct: 3, deltaPp: 2,
          currentRefunds: 5, lastWeekRefunds: 3, anomaly: true, direction: 'up'
        }
      })
      expect(evidence.dataDefinitions).toEqual([
        { key: 'pre_shipment', label: '发货前', formula: '退款单/支付单', unit: '%' }
      ])
      expect(evidence.attribution).toMatchObject({ status: 'unknown', note: '未提供变动原因' })
      expect(JSON.stringify((evidence.attribution as Dict).items)).toContain('[redacted]')
      expect((evidence.calibres as Dict).pre_shipment).toEqual({
        label: '发货前', status: 'anomaly',
        rates_percent: { order_refund_rate: 5, amount_refund_rate: 4 },
        previous: { available: true, rates_percent: { order_refund_rate: 3, amount_refund_rate: 2 } },
        pp_change: { order_refund_rate: 2, amount_refund_rate: 2 },
        numerator: { orders: 5, amount: 50 }, denominator: { orders: 100, amount: 1000 }
      })
      const anomaly = ((evidence.anomalies as Dict[])[0]) as Dict
      expect(anomaly).toMatchObject({ code: 'refund_rate_spike', current_rate_percent: 5, pp_change: 2 })
      expect(anomaly.suggestions).toEqual(['核对退款单'])
      expect(anomaly.factors_to_verify).toEqual(['活动叠加'])
      expect((anomaly.basis as Dict).records).toEqual([
        { order_id: 'o1', refund_amount: 12 },
        { order_id: 'o2', refund_amount: 8 }
      ])
      expect((evidence.findings as Dict[])[0]).toMatchObject({
        code: 'data_delayed', calibre: 'post_shipment', business_date: '2027-01-01',
        basis: {
          business_date: '2027-01-01', latest_business_date: '2026-12-31', lag_days: 1,
          zero_denominator_calibres: ['post_shipment'],
          source: { project_slug: 'ops', lag_days: 1 }
        }
      })
      expect(evidence.source).toEqual({
        project_slug: 'ops', type: 'mdl', mdl_version: 3,
        business_date: '2027-01-01', compare_date: '2026-12-25',
        latest_business_date: '2026-12-31', lag_days: 1, availability: 'ready',
        updated_at: '2027-01-01T08:00:00Z',
        citation: { label: '来源', url: 'https://data.example/x' },
        report_draft: { id: 'draft_1' }
      })
      expect(task.followUp).toEqual({
        scheduledFor: 1798886400000, done: false, runId: 'run_next',
        reviewStatus: 'pending', reviewedAt: 1798886500000
      })
      expect(task.approval).toMatchObject({
        id: 'apr_ab12', approvalId: 'apr_ab12', taskId: 'refund-inspection', runId: 'run_ab12',
        action: 'webpage.update', pageId: 'page-ops', status: 'pending',
        requiresApproval: true, createdAt: 1798800000000, expiresAt: 1798803600000,
        proposed: { title: '巡检结果', summary: '发货前异常', asOf: '2027-01-01T08:00:00Z', thresholdPp: 2 }
      })
      expect(task.approval).not.toHaveProperty('url')
      expect(task.approval).not.toHaveProperty('extra')
      expect((task.approval as Dict).proposed).not.toHaveProperty('html')
      expect(String((task.approval as Dict).reason)).toContain('[redacted]')
      expect(task.allowedActions).toEqual({
        approve: { allowed: true, endpoint: 'approval-answer' },
        reject: { allowed: true, endpoint: 'approval-answer' },
        retry: { allowed: false, reason: 'computer_only', where: 'computer' },
        cancel: { allowed: true, endpoint: 'cancel-work' },
        open: { allowed: true }
      })

      const calls = value.calls as Dict[]
      expect(calls[0]).not.toHaveProperty('extra')
      expect(String(calls[0]!.resultSummary)).toContain('[redacted]')
      expect(String(calls[0]!.error)).toContain('[redacted]')
      const waits = value.waits as Dict[]
      expect(waits[0]).not.toHaveProperty('extra')
      expect(waits[0]).toMatchObject({ id: 'wait_1', workId: 'work_1', kind: 'approval', status: 'open' })

      const wire = JSON.stringify(envelope)
      for (const forbidden of FORBIDDEN_LITERALS) expect(wire, forbidden).not.toContain(forbidden)
    } finally {
      await relay.close()
    }
  })

  it('keeps only trusted report-approval URLs and drops external/expired decisions', async () => {
    const relay = await startRelay(() => ({
      ok: true,
      value: {
        works: [{
          id: 'work_ext', status: 'awaiting_approval',
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_ext', status: 'awaiting_approval',
            approval: {
              id: 'apr_ext', approvalId: 'apr_ext', draftId: 'draft_ext', service: 'pengbao-data',
              action: 'report.approve', status: 'pending', external: true, interactiveOnly: true,
              url: 'https://user:pass@evil.example/report-approvals?approval_id=other&approval_id=apr_ext&draft_id=draft_ext#frag'
            },
            allowedActions: {
              view: { allowed: true },
              openExternalApproval: {
                allowed: true, where: 'pengbao-data',
                url: 'http://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext'
              },
              approve: {
                allowed: false, reason: 'interactive_only', where: 'pengbao-data',
                url: 'https://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext&extra=1'
              },
              reject: { allowed: true, endpoint: 'approval-answer' },
              open: true,
              refresh: true,
              retry: { allowed: true, endpoint: 'resume-work' },
              rerun: { allowed: true, endpoint: 'send' },
              cancel: { allowed: false, reason: 'computer_only', where: 'computer', availableOnComputer: true }
            }
          }
        }, {
          id: 'work_bad_url', status: 'awaiting_approval',
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_bad_url', status: 'awaiting_approval',
            approval: {
              id: 'apr_bad', approvalId: 'apr_bad', draftId: 'draft_bad', service: 'pengbao-data',
              action: 'report.approve', status: 'pending', external: true,
              url: 'https://evil.example/login?approval_id=apr_bad&draft_id=wrong'
            },
            allowedActions: { approve: true, reject: true, open: true }
          }
        }, {
          id: 'work_expired', status: 'failed',
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_expired', status: 'failed',
            approval: { id: 'apr_expired', status: 'expired' },
            allowedActions: { approve: 'approval-answer', reject: 'approval-answer', retry: true }
          }
        }, {
          id: 'work_no_ids',
          businessTask: { status: 'running', title: 'must be omitted' }
        }]
      }
    }))
    try {
      const envelope = await relay.botEnvelope('pengbao-works', { limit: 10 })
      const works = (envelope.value as Dict).works as Dict[]
      const externalTask = works[0]!.businessTask as Dict
      expect((externalTask.approval as Dict).url).toBe(
        'https://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext'
      )
      expect(externalTask.allowedActions).toEqual({
        view: { allowed: true },
        openExternalApproval: {
          allowed: true, where: 'pengbao-data',
          url: 'https://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext'
        },
        approve: {
          allowed: false, reason: 'interactive_only', where: 'pengbao-data',
          url: 'https://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext'
        },
        reject: {
          allowed: false, reason: 'interactive_only', where: 'pengbao-data',
          url: 'https://data.ecombus.net/report-approvals?approval_id=apr_ext&draft_id=draft_ext'
        },
        open: { allowed: true },
        refresh: { allowed: true },
        retry: { allowed: true, endpoint: 'resume-work' },
        rerun: { allowed: false, reason: 'computer_only', where: 'computer' },
        cancel: { allowed: false, reason: 'computer_only', where: 'computer', availableOnComputer: true }
      })
      expect(JSON.stringify(envelope)).not.toContain('redirect')
      const badUrlTask = works[1]!.businessTask as Dict
      const badExpected = 'https://data.ecombus.net/report-approvals?approval_id=apr_bad&draft_id=draft_bad'
      expect((badUrlTask.approval as Dict).url).toBe(badExpected)
      expect(badUrlTask.allowedActions).toEqual({
        approve: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: badExpected },
        reject: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: badExpected },
        open: { allowed: true }
      })
      const expiredTask = works[2]!.businessTask as Dict
      expect(expiredTask.allowedActions).toMatchObject({
        approve: { allowed: false, reason: 'not_pending', where: 'computer' },
        reject: { allowed: false, reason: 'not_pending', where: 'computer' },
        retry: { allowed: false, reason: 'computer_only', where: 'computer' }
      })
      expect(works[3]).not.toHaveProperty('businessTask')
      expect(JSON.stringify(envelope)).not.toContain('evil.example')
      expect(JSON.stringify(envelope)).not.toContain('secretToken')
      expect(JSON.stringify(envelope)).not.toContain('user:pass')
      expect(JSON.stringify(envelope)).not.toContain('approval_id=other')
      expect(JSON.stringify(envelope)).not.toContain('extra=1')
    } finally {
      await relay.close()
    }
  })

  it('rebuilds external approval links from verified ids and rejects forged or incomplete links', async () => {
    const relay = await startRelay(() => ({
      ok: true,
      value: {
        works: [{
          id: 'biztask:run_canonical', status: 'awaiting_approval',
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_canonical', status: 'awaiting_approval',
            approval: {
              id: 'apr_canon', approvalId: 'apr_canon', draftId: 'draft_canon', service: 'pengbao-data',
              external: true, interactiveOnly: true, status: 'pending',
              url: 'https://evil.example/report-approvals?approval_id=other&approval_id=apr_canon&draft_id=draft_canon#fragment'
            },
            allowedActions: {
              openExternalApproval: {
                allowed: true, where: 'pengbao-data',
                url: 'http://data.ecombus.net/report-approvals?approval_id=apr_canon&draft_id=draft_canon'
              },
              approve: {
                allowed: true, endpoint: 'approval-answer', where: 'pengbao-data',
                url: 'https://user:pass@data.ecombus.net/report-approvals?approval_id=apr_canon&draft_id=draft_canon'
              },
              reject: { allowed: false, reason: 'interactive_only', where: 'pengbao-data' }
            }
          }
        }, {
          id: 'biztask:run_no_draft', status: 'awaiting_approval',
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_no_draft', status: 'awaiting_approval',
            approval: {
              id: 'apr_no_draft', approvalId: 'apr_no_draft', service: 'pengbao-data',
              external: true, interactiveOnly: true, status: 'pending',
              url: 'https://data.ecombus.net/report-approvals?approval_id=apr_no_draft'
            },
            allowedActions: {
              openExternalApproval: {
                allowed: true, where: 'pengbao-data',
                url: 'https://data.ecombus.net/report-approvals?approval_id=apr_no_draft'
              },
              approve: { allowed: true, endpoint: 'approval-answer' }
            }
          }
        }]
      }
    }))
    try {
      const envelope = await relay.botEnvelope('pengbao-works', { limit: 10 })
      const works = (envelope.value as Dict).works as Dict[]
      const canonical = 'https://data.ecombus.net/report-approvals?approval_id=apr_canon&draft_id=draft_canon'
      const task = works[0]!.businessTask as Dict
      expect((task.approval as Dict).url).toBe(canonical)
      expect(task.allowedActions).toEqual({
        openExternalApproval: { allowed: true, where: 'pengbao-data', url: canonical },
        approve: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: canonical },
        reject: { allowed: false, reason: 'interactive_only', where: 'pengbao-data', url: canonical }
      })
      const noDraftTask = works[1]!.businessTask as Dict
      expect(noDraftTask.approval).not.toHaveProperty('url')
      expect(noDraftTask.allowedActions).toEqual({
        openExternalApproval: { allowed: false, reason: 'interactive_only', where: 'pengbao-data' },
        approve: { allowed: false, reason: 'interactive_only', where: 'pengbao-data' }
      })
      const wire = JSON.stringify(envelope)
      for (const forbidden of ['evil.example', 'http://data.ecombus.net', 'user:pass', 'approval_id=other', 'fragment']) {
        expect(wire, forbidden).not.toContain(forbidden)
      }
    } finally {
      await relay.close()
    }
  })

  it('sanitizes pengbao-work-detail and notices businessTask payloads', async () => {
    const relay = await startRelay(args => {
      if (args.endpoint === 'notices') {
        return {
          ok: true,
          value: {
            boot: 'boot_1', seq: 7, reset: false,
            notices: [{
              seq: 7, kind: 'approval', title: '退款巡检通知', text: '请处理 /Users/alice/task.txt',
              secret: 'top-secret',
              businessTask: {
                taskId: 'refund-inspection', runId: 'run_notice', status: 'awaiting_approval',
                message: '查看 /Users/alice/note.txt', extra: 'drop-me',
                allowedActions: { approve: 'approval-answer', retry: 'pengbao-biztask-retry' }
              }
            }]
          }
        }
      }
      return {
        ok: true,
        value: {
          secretTop: 'top-secret',
          work: {
            id: 'work_1', botName: '鹏宝', title: '退款巡检', status: 'awaiting_approval',
            businessTask: {
              taskId: 'refund-inspection', runId: 'run_1', status: 'awaiting_approval',
              title: '含 /Users/alice/secret.txt', evidence: { status: 'anomaly', thresholdPp: 2, evil: 'drop-me' }
            }
          },
          calls: [],
          waits: [],
          inbox: [{
            seq: 1, kind: 'approval', bodyPreview: 'C:\\Users\\alice\\preview.txt', secret: 'drop-me',
            businessTask: {
              taskId: 'refund-inspection', runId: 'run_inbox', status: 'awaiting_approval',
              message: '含 /Users/alice/inbox.txt', raw: 'raw-secret'
            }
          }],
          businessTask: {
            taskId: 'refund-inspection', runId: 'run_2', status: 'awaiting_approval',
            message: '顶层 /Users/alice/top.txt', extra: 'drop-me'
          }
        }
      }
    })
    try {
      const detailEnvelope = await relay.botEnvelope('pengbao-work-detail', { id: 'work_1' })
      const detail = detailEnvelope.value as Dict
      expect(detail).not.toHaveProperty('secretTop')
      const work = detail.work as Dict
      expect((work.businessTask as Dict).evidence).toEqual({ status: 'anomaly', thresholdPp: 2 })
      expect(String((work.businessTask as Dict).title)).toContain('[redacted]')
      const inbox = detail.inbox as Dict[]
      expect(inbox[0]).not.toHaveProperty('secret')
      expect(String(inbox[0]!.bodyPreview)).toContain('[redacted]')
      expect((inbox[0]!.businessTask as Dict)).toMatchObject({
        taskId: 'refund-inspection', runId: 'run_inbox', status: 'awaiting_approval'
      })
      expect(inbox[0]!.businessTask).not.toHaveProperty('raw')
      expect(String((inbox[0]!.businessTask as Dict).message)).toContain('[redacted]')
      const topTask = detail.businessTask as Dict
      expect(topTask).not.toHaveProperty('extra')
      expect(String(topTask.message)).toContain('[redacted]')
      expect(JSON.stringify(detailEnvelope)).not.toContain('/Users/alice')
      expect(JSON.stringify(detailEnvelope)).not.toContain('C:\\Users\\alice')
      expect(JSON.stringify(detailEnvelope)).not.toContain('top-secret')
      expect(JSON.stringify(detailEnvelope)).not.toContain('raw-secret')

      const noticesEnvelope = await relay.botEnvelope('notices', {})
      expect(noticesEnvelope).toMatchObject({ ok: true, value: { boot: 'boot_1', seq: 7, reset: false } })
      const notices = (noticesEnvelope.value as Dict).notices as Dict[]
      expect(notices[0]).not.toHaveProperty('secret')
      expect(String(notices[0]!.text)).toContain('[redacted]')
      const noticeTask = notices[0]!.businessTask as Dict
      expect(noticeTask).not.toHaveProperty('extra')
      expect(String(noticeTask.message)).toContain('[redacted]')
      expect(noticeTask.allowedActions).toEqual({
        approve: { allowed: true, endpoint: 'approval-answer' },
        retry: { allowed: false, reason: 'computer_only', where: 'computer' }
      })
    } finally {
      await relay.close()
    }
  })

  it('guards work queries and approval payloads before any Host call', async () => {
    const relay = await startRelay(args => {
      if (args.endpoint === 'pengbao-work-detail') return { ok: false, error: { code: 'bot/not-found', message: 'Unknown work', details: {} } }
      if (args.endpoint === 'approval-answer') return { ok: true, value: true }
      return { ok: true, value: { works: [], calls: [], waits: [] } }
    })
    try {
      const list = await relay.botEnvelope('pengbao-works', { limit: 200, activeOnly: true, roomId: 'room_1', botId: 'bot_1' })
      expect(list).toMatchObject({ ok: true, value: { works: [], calls: [], waits: [] } })
      expect(relay.calls).toHaveLength(1)
      for (const payload of [
        { secret: true }, { limit: 0 }, { limit: 201 }, { limit: 1.5 }, { limit: '5' },
        { activeOnly: 'yes' }, { roomId: '' }, { roomId: 42 }
      ]) {
        const refusal = await relay.botEnvelope('pengbao-works', payload as Dict)
        expect(refusal, JSON.stringify(payload)).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
      }
      expect(relay.calls).toHaveLength(1)

      const missing = await relay.botEnvelope('pengbao-work-detail', { id: 'work_missing' })
      expect(missing).toMatchObject({ ok: false, error: { code: 'bot/not-found' } })
      expect(relay.calls).toHaveLength(2)
      for (const payload of [{}, { id: '' }, { id: 3 }, { id: 'work_1', extra: true }, { id: ' padded ' }]) {
        const refusal = await relay.botEnvelope('pengbao-work-detail', payload as Dict)
        expect(refusal, JSON.stringify(payload)).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
      }
      expect(relay.calls).toHaveLength(2)

      const always = await relay.botEnvelope('approval-answer', { id: 'apr_1', choice: 'always' })
      expect(always).toMatchObject({ ok: false, error: { code: 'bot/refused', message: 'Always allow is available on the computer' } })
      for (const payload of [
        { id: 'apr_1', choice: 'allow', always: true },
        { id: '', choice: 'allow' },
        { id: 'apr_1', choice: 'maybe' }
      ]) {
        const refusal = await relay.botEnvelope('approval-answer', payload as Dict)
        expect(refusal, JSON.stringify(payload)).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
      }
      expect(relay.calls).toHaveLength(2)
      const allowed = await relay.botEnvelope('approval-answer', { id: 'apr_1', choice: 'allow' })
      expect(allowed).toMatchObject({ ok: true, value: true })
      expect(relay.calls).toHaveLength(3)
    } finally {
      await relay.close()
    }
  })

  it('rejects duplicate in-flight approval answers and releases after settle', async () => {
    let release: (() => void) | undefined
    let hostCalls = 0
    const relay = await startRelay(async args => {
      if (args.endpoint === 'approval-answer') {
        hostCalls += 1
        await new Promise<void>(resolve => { release = resolve })
        return { ok: true, value: true }
      }
      return { ok: true, value: {} }
    })
    try {
      const first = relay.bot('approval-answer', { id: 'apr_1', choice: 'allow' })
      await vi.waitFor(() => expect(hostCalls).toBe(1))
      const duplicate = await relay.botEnvelope('approval-answer', { id: 'apr_1', choice: 'allow' })
      expect(duplicate).toMatchObject({ ok: false, error: { code: 'bot/stale' } })
      expect(hostCalls).toBe(1)
      release?.()
      const settled = await first
      expect(settled).toMatchObject({ ok: true })
      const next = relay.botEnvelope('approval-answer', { id: 'apr_1', choice: 'reject' })
      await vi.waitFor(() => expect(hostCalls).toBe(2))
      release?.()
      await expect(next).resolves.toMatchObject({ ok: true, value: true })
    } finally {
      release?.()
      await relay.close()
    }
  })
})
