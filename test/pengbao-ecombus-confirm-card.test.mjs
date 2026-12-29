import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEcombusActionsApi, EcombusActionsClientError } from '../packages/pengbao-desktop-ecombus/src/actions-api.js'
import { createEcombusConfirmCardDefinition, EcombusConfirmCard } from '../packages/pengbao-desktop-ecombus/src/confirm-card.jsx'
import { ecombusMessage } from '../packages/pengbao-desktop-ecombus/src/locales.js'
import {
  effectiveStatus,
  fieldEntries,
  formatCountdown,
  normalizePendingAction,
  previewActionFromEvent
} from '../packages/pengbao-desktop-ecombus/src/pending-actions.js'

const t = (key, params) => ecombusMessage('zh-CN', key, params)
const PENDING_ID = 'pending_ABC_123'

function previewPayload(overrides = {}) {
  return {
    status: 'pending_confirmation',
    pending_action_id: PENDING_ID,
    action: 'trade.approve',
    title: '销售单审核通过',
    risk: 'medium',
    summary: {
      action: 'trade.approve',
      title: '销售单审核通过',
      description: '审核单个销售单',
      risk: 'medium',
      read_only: false,
      target_type: 'order',
      target_ref: 'T-100',
      shop_id: 'shop-1',
      status: 'PAID',
      verified: {
        shop_id: 'shop-1',
        shop_name: '一店',
        code: 'SO-100',
        status: 'PAID',
        remark: '请尽快发货',
        pay_amount: 128.5
      },
      params: { trade_id: 'T-100' },
      requires_confirmation: true,
      requires_approval: false
    },
    requires_confirmation: true,
    requires_approval: false,
    expires_at: '2099-01-01T00:00:00+00:00',
    ...overrides
  }
}

function toolResultEvent(payload, overrides = {}) {
  return {
    type: 'tool/result',
    surfaceOp: 'append',
    data: {
      message: {
        source: { kind: 'tool', callId: 'call-1' },
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        isError: false
      }
    },
    ...overrides
  }
}

function confirmResultFor(pending, overrides = {}) {
  return {
    pendingActionId: pending.pendingActionId,
    action: pending.action,
    title: pending.title,
    risk: pending.risk,
    summary: pending.summary,
    expiresAt: pending.expiresAt,
    requiresApproval: pending.requiresApproval,
    approved: pending.approved,
    ...overrides
  }
}

describe('ecombus pending action parsing', () => {
  it('extracts pending confirmation payloads from preview_action tool results', () => {
    const event = toolResultEvent(previewPayload())
    const parsed = previewActionFromEvent(event)
    expect(parsed).toMatchObject({
      id: 'call:call-1',
      pending: {
        pendingActionId: PENDING_ID,
        action: 'trade.approve',
        title: '销售单审核通过',
        status: 'pending',
        risk: 'medium',
        targetType: 'order',
        targetRef: 'T-100',
        requiresConfirmation: true,
        requiresApproval: false,
        expiresAt: '2099-01-01T00:00:00+00:00'
      }
    })
    expect(parsed.pending.summary.verified).toEqual({
      shop_id: 'shop-1',
      shop_name: '一店',
      code: 'SO-100',
      status: 'PAID',
      remark: '请尽快发货',
      pay_amount: 128.5
    })
    expect(parsed.pending.summary.params).toEqual({ trade_id: 'T-100' })

    expect(previewActionFromEvent(toolResultEvent(previewPayload(), {
      data: {
        message: {
          source: { kind: 'tool', callId: 'call-1' },
          content: [{ type: 'text', text: JSON.stringify(previewPayload()) }],
          isError: true
        }
      }
    }))).toBeNull()
    expect(previewActionFromEvent({ ...event, surfaceOp: 'replace' })).toBeNull()
    expect(previewActionFromEvent(toolResultEvent({ status: 'completed', action: 'order.detail', result: { code: 'SO-1' } }))).toBeNull()
    expect(previewActionFromEvent(toolResultEvent({
      status: 'pending_confirmation',
      pending_action_id: 'short',
      action: 'x',
      summary: {}
    }))).toBeNull()

    const dispatch = {
      type: 'tool/ptc-dispatch',
      data: {
        name: 'mcp__pengbao_data__preview_action',
        subCallId: 'sub-1',
        isError: false,
        content: [{ type: 'text', text: JSON.stringify(previewPayload()) }]
      }
    }
    expect(previewActionFromEvent(dispatch)?.id).toBe('dispatch:sub-1')
    expect(previewActionFromEvent({ ...dispatch, data: { ...dispatch.data, name: 'other_tool' } })).toBeNull()
  })

  it('computes expiry, countdowns and display rows without leaking sensitive keys', () => {
    expect(effectiveStatus('pending', '2020-01-01T00:00:00Z', Date.parse('2026-01-01T00:00:00Z'))).toBe('expired')
    expect(effectiveStatus('pending', '2099-01-01T00:00:00Z', Date.parse('2026-01-01T00:00:00Z'))).toBe('pending')
    expect(effectiveStatus('consumed', '2020-01-01T00:00:00Z')).toBe('consumed')
    expect(effectiveStatus('pending', undefined)).toBe('pending')
    expect(formatCountdown(65_000)).toBe('1:05')
    expect(formatCountdown(0)).toBe('0:00')

    expect(fieldEntries({
      shop_name: '一店',
      shop_id: 'shop-1',
      secret_token: 'drop',
      empty: '',
      code: 'SO-100',
      amount: 0
    })).toEqual([
      { key: 'shop_name', value: '一店' },
      { key: 'code', value: 'SO-100' },
      { key: 'amount', value: 0 }
    ])
  })

  it('anchors the card after the closing assistant answer', () => {
    const definition = createEcombusConfirmCardDefinition()
    const event = toolResultEvent(previewPayload())
    expect(definition.match(event)).toEqual({ id: 'call:call-1', role: 'start' })
    expect(definition.match(toolResultEvent({ status: 'completed' }))).toBeNull()
    const state = definition.start(null, { event })
    expect(state.pendingActionId).toBe(PENDING_ID)
    expect(definition.update({ state }, { event })).toMatchObject({ pendingActionId: PENDING_ID })
    const turn = {
      end: { seq: 10 },
      data: new Map([['turn-tail', { closing: { finalNode: { seq: 9 } } }]])
    }
    const node = definition.buildViewNode({
      key: 'card-key',
      id: 'call:call-1',
      start: { event, location: { kind: 'turn', turn } },
      state
    })
    expect(node).toMatchObject({
      key: 'card-key',
      id: 'call:call-1',
      kind: 'ecombus-confirm-card',
      target: 'chat',
      anchorSeq: 9.025,
      visibility: 'visible',
      data: { pendingActionId: PENDING_ID }
    })
  })
})

describe('ecombus actions browser API wrapper', () => {
  const previousWindow = globalThis.window
  afterEach(() => {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  })

  it('normalizes pending, confirm and cancel bridge results', async () => {
    const request = vi.fn(async (action) => {
      if (action === 'pending.get') return { ok: true, result: previewPayload() }
      if (action === 'pending.confirm') {
        return {
          ok: true,
          result: {
            pendingActionId: PENDING_ID,
            action: 'trade.approve',
            title: '销售单审核通过',
            risk: 'medium',
            summary: previewPayload().summary,
            expiresAt: '2099-01-01T00:04:00+00:00',
            requiresApproval: false,
            approved: false
          }
        }
      }
      if (action === 'pending.cancel') return { ok: true, result: { pendingActionId: PENDING_ID, status: 'cancelled' } }
      return { ok: false, error: 'unknown action' }
    })
    globalThis.window = { dshDesktop: { ecombusActions: { request } } }
    const api = createEcombusActionsApi()

    const pending = await api.getPending(PENDING_ID)
    expect(pending).toMatchObject({ pendingActionId: PENDING_ID, status: 'pending', title: '销售单审核通过' })
    expect(request).toHaveBeenLastCalledWith('pending.get', { pendingActionId: PENDING_ID })

    const confirmed = await api.confirmPending(PENDING_ID)
    expect(confirmed).toMatchObject({ pendingActionId: PENDING_ID, title: '销售单审核通过', requiresApproval: false })
    expect(request).toHaveBeenLastCalledWith('pending.confirm', { pendingActionId: PENDING_ID })

    expect(await api.cancelPending(PENDING_ID)).toEqual({ pendingActionId: PENDING_ID, status: 'cancelled' })
    expect(request).toHaveBeenLastCalledWith('pending.cancel', { pendingActionId: PENDING_ID })

    for (const bad of ['', 'short', 'bad id', 'a'.repeat(65)]) {
      await expect(api.getPending(bad)).rejects.toBeInstanceOf(EcombusActionsClientError)
    }

    request.mockResolvedValueOnce({ ok: false, error: '该操作已过期，请让 AI 重新预检。', code: 'pending_expired', status: 410 })
    await expect(api.confirmPending(PENDING_ID)).rejects.toMatchObject({
      name: 'EcombusActionsClientError',
      message: '该操作已过期，请让 AI 重新预检。',
      code: 'pending_expired',
      status: 410
    })
    request.mockResolvedValueOnce({ ok: true, result: { pendingActionId: 'pending_OTHER_9', status: 'cancelled' } })
    await expect(api.cancelPending(PENDING_ID)).rejects.toBeInstanceOf(EcombusActionsClientError)
    globalThis.window = {}
    await expect(api.getPending(PENDING_ID)).rejects.toMatchObject({
      message: '当前环境不支持 ecombus 操作确认。'
    })
  })
})

describe('ecombus confirmation card interaction', () => {
  let dom
  let root
  let container
  let createRoot
  let previousWindow
  let previousDocument
  let previousAct

  beforeEach(async () => {
    dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
    previousWindow = globalThis.window
    previousDocument = globalThis.document
    previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
    globalThis.window = dom.window
    globalThis.document = dom.window.document
    globalThis.IS_REACT_ACT_ENVIRONMENT = true
    container = dom.window.document.getElementById('root')
    if (createRoot === undefined) {
      const client = await import('react-dom/client')
      createRoot = client.createRoot
    }
    root = createRoot(container)
  })

  afterEach(async () => {
    if (root) {
      await act(async () => { root.unmount() })
      root = null
    }
    globalThis.window = previousWindow
    globalThis.document = previousDocument
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
  })

  async function flush() {
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
      await Promise.resolve()
    })
  }

  async function waitFor(predicate, attempts = 40) {
    for (let index = 0; index < attempts; index += 1) {
      await flush()
      if (predicate()) return true
    }
    return predicate()
  }

  async function click(element) {
    expect(element, 'click target').toBeTruthy()
    await act(async () => {
      element.click()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
  }

  async function renderCard(props) {
    await act(async () => {
      root.render(React.createElement(EcombusConfirmCard, props))
    })
  }

  function button(text) {
    return [...container.querySelectorAll('button')].find(element => element.textContent === text)
  }

  it('shows the action summary and asks the AI to execute after confirmation', async () => {
    const pending = normalizePendingAction(previewPayload())
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(async () => confirmResultFor(pending)),
      cancelPending: vi.fn(async () => ({ pendingActionId: PENDING_ID, status: 'cancelled' }))
    }
    const sendPrompt = vi.fn(async () => undefined)
    await renderCard({ node: { data: pending }, api, sendPrompt, t })
    await waitFor(() => container.textContent.includes('待确认'))
    expect(container.textContent).toContain('销售单审核通过')
    expect(container.textContent).toContain('中风险')
    expect(container.textContent).toContain('目标：销售单 T-100（trade.approve）')
    expect(container.textContent).toContain('目标信息')
    expect(container.textContent).toContain('店铺')
    expect(container.textContent).toContain('一店')
    expect(container.textContent).toContain('SO-100')
    expect(container.textContent).toContain('请尽快发货')
    expect(container.textContent).toContain('128.5')
    expect(container.textContent).toContain('操作参数')
    expect(container.textContent).toContain('销售单 ID')
    expect(container.textContent).toMatch(/剩余 \d+:\d{2}/)

    await click(button('确认执行'))
    await waitFor(() => container.textContent.includes('已确认，执行中'))
    expect(api.confirmPending).toHaveBeenCalledWith(PENDING_ID)
    expect(sendPrompt).toHaveBeenCalledOnce()
    expect(sendPrompt.mock.calls[0][0]).toContain(PENDING_ID)
    expect(sendPrompt.mock.calls[0][0]).toContain('销售单审核通过')
    expect(sendPrompt.mock.calls[0][0]).toContain('execute_action')
    expect(container.textContent).toContain('已确认，正在通知 AI 执行并回报结果')
    expect(button('确认执行')).toBeUndefined()
  })

  it('offers a retry when the AI could not be notified', async () => {
    const pending = normalizePendingAction(previewPayload())
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(async () => confirmResultFor(pending)),
      cancelPending: vi.fn()
    }
    const sendPrompt = vi.fn()
      .mockRejectedValueOnce(new Error('session unavailable'))
      .mockResolvedValue(undefined)
    await renderCard({ node: { data: pending }, api, sendPrompt, t })
    await waitFor(() => container.textContent.includes('待确认'))
    await click(button('确认执行'))
    await waitFor(() => container.querySelector('[role="alert"]')?.textContent.includes('无法自动通知 AI 继续执行'))
    const retry = button('重新通知 AI')
    expect(retry).toBeTruthy()
    await click(retry)
    await waitFor(() => sendPrompt.mock.calls.length === 2 && container.querySelector('[role="alert"]') === null)
    expect(container.textContent).toContain('已确认，执行中')
  })

  it('cancels the pending action and disables further actions', async () => {
    const pending = normalizePendingAction(previewPayload())
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(),
      cancelPending: vi.fn(async () => ({ pendingActionId: PENDING_ID, status: 'cancelled' }))
    }
    const sendPrompt = vi.fn()
    await renderCard({ node: { data: pending }, api, sendPrompt, t })
    await waitFor(() => container.textContent.includes('待确认'))
    await click(button('取消'))
    await waitFor(() => container.textContent.includes('已取消该操作'))
    expect(api.cancelPending).toHaveBeenCalledWith(PENDING_ID)
    expect(sendPrompt).not.toHaveBeenCalled()
    expect(container.textContent).toContain('已取消')
    expect(button('确认执行')).toBeUndefined()
    expect(button('取消')).toBeUndefined()
  })

  it('disables the card when the action has expired', async () => {
    const pending = normalizePendingAction(previewPayload({ expires_at: '2020-01-01T00:00:00+00:00' }))
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(),
      cancelPending: vi.fn()
    }
    await renderCard({ node: { data: pending }, api, t })
    await waitFor(() => container.textContent.includes('请让 AI 重新预检'))
    expect(container.textContent).toContain('已过期')
    expect(button('确认执行')).toBeUndefined()
    expect(button('取消')).toBeUndefined()
    expect(api.confirmPending).not.toHaveBeenCalled()
  })

  it('shows the server error and expired state when confirming fails', async () => {
    const pending = normalizePendingAction(previewPayload())
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(async () => {
        throw Object.assign(new Error('该操作已过期，请让 AI 重新预检。'), { code: 'pending_expired', status: 410 })
      }),
      cancelPending: vi.fn()
    }
    const sendPrompt = vi.fn()
    await renderCard({ node: { data: pending }, api, sendPrompt, t })
    await waitFor(() => container.textContent.includes('待确认'))
    await click(button('确认执行'))
    await waitFor(() => container.querySelector('[role="alert"]')?.textContent.includes('该操作已过期'))
    expect(sendPrompt).not.toHaveBeenCalled()
    expect(container.textContent).toContain('已过期')
    expect(button('确认执行')).toBeUndefined()
  })

  it('holds execution for administrator approval when required', async () => {
    const pending = normalizePendingAction(previewPayload({ requires_approval: true }))
    const api = {
      getPending: vi.fn(async () => pending),
      confirmPending: vi.fn(async () => confirmResultFor(pending, { requiresApproval: true, approved: false })),
      cancelPending: vi.fn()
    }
    const sendPrompt = vi.fn()
    await renderCard({ node: { data: pending }, api, sendPrompt, t })
    await waitFor(() => container.textContent.includes('待确认'))
    await click(button('确认执行'))
    await waitFor(() => container.textContent.includes('待管理员审批'))
    expect(container.textContent).toContain('还需要管理员二次审批')
    expect(sendPrompt).not.toHaveBeenCalled()
    expect(button('确认执行')).toBeUndefined()
  })

  it('reconciles persisted status when the conversation is reopened', async () => {
    const pending = normalizePendingAction(previewPayload())
    const consumed = { ...pending, status: 'consumed' }
    const api = {
      getPending: vi.fn(async () => consumed),
      confirmPending: vi.fn(),
      cancelPending: vi.fn()
    }
    await renderCard({ node: { data: pending }, api, t })
    await waitFor(() => container.textContent.includes('已提交执行'))
    expect(container.textContent).toContain('结果请查看对话中的后续回复')
    expect(button('确认执行')).toBeUndefined()
    expect(api.confirmPending).not.toHaveBeenCalled()
  })

  it('shows unavailable when the pending action does not belong to the account', async () => {
    const pending = normalizePendingAction(previewPayload())
    const api = {
      getPending: vi.fn(async () => {
        throw Object.assign(new Error('该待确认操作不属于当前账号。'), { code: 'pending_forbidden', status: 403 })
      }),
      confirmPending: vi.fn(),
      cancelPending: vi.fn()
    }
    await renderCard({ node: { data: pending }, api, t })
    await waitFor(() => container.textContent.includes('该待确认操作不属于当前账号'))
    expect(container.textContent).toContain('不可用')
    expect(button('确认执行')).toBeUndefined()
  })

  it('reports an unsupported environment instead of pretending to confirm', async () => {
    const pending = normalizePendingAction(previewPayload())
    await renderCard({ node: { data: pending }, sendPrompt: vi.fn(), t })
    await waitFor(() => container.textContent.includes('当前环境不支持确认操作'))
    expect(button('确认执行').disabled).toBe(true)
    expect(button('取消').disabled).toBe(true)
  })
})
