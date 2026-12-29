/** Browser-side wrapper around the desktop ecombus action confirmation IPC bridge. */

import {
  normalizeCancelResult,
  normalizeConfirmResult,
  normalizePendingAction,
  normalizePendingId
} from './pending-actions.js'

export class EcombusActionsClientError extends Error {
  constructor(message, code, status) {
    super(typeof message === 'string' && message !== '' ? message : 'ecombus 操作确认请求失败，请稍后重试。')
    this.name = 'EcombusActionsClientError'
    this.code = typeof code === 'string' && code !== '' ? code : undefined
    this.status = typeof status === 'number' ? status : undefined
  }
}

function bridgeRequest() {
  const bridge = typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.ecombusActions
  if (!bridge || typeof bridge.request !== 'function') return null
  return bridge.request
}

function requirePendingId(value) {
  const pendingActionId = normalizePendingId(value)
  if (pendingActionId === undefined) throw new EcombusActionsClientError('待确认操作编号格式不正确。')
  return pendingActionId
}

export function createEcombusActionsApi() {
  async function request(action, payload) {
    const invoke = bridgeRequest()
    if (invoke === null) throw new EcombusActionsClientError('当前环境不支持 ecombus 操作确认。')
    let response
    try {
      response = await invoke(action, payload ?? {})
    } catch (error) {
      throw new EcombusActionsClientError(
        error instanceof Error ? error.message : 'ecombus 操作确认请求失败，请稍后重试。'
      )
    }
    if (!response || response.ok !== true) {
      throw new EcombusActionsClientError(response && response.error, response && response.code, response && response.status)
    }
    return response.result
  }

  return {
    async getPending(pendingActionId) {
      const id = requirePendingId(pendingActionId)
      const result = await request('pending.get', { pendingActionId: id })
      const normalized = normalizePendingAction(result, 'pending')
      if (!normalized || normalized.pendingActionId !== id) {
        throw new EcombusActionsClientError('服务端返回了无法识别的待确认操作。')
      }
      return normalized
    },
    async confirmPending(pendingActionId) {
      const id = requirePendingId(pendingActionId)
      const result = await request('pending.confirm', { pendingActionId: id })
      const normalized = normalizeConfirmResult(result)
      if (!normalized || normalized.pendingActionId !== id) {
        throw new EcombusActionsClientError('服务端返回了无法识别的确认结果。')
      }
      return normalized
    },
    async cancelPending(pendingActionId) {
      const id = requirePendingId(pendingActionId)
      const result = await request('pending.cancel', { pendingActionId: id })
      const normalized = normalizeCancelResult(result, id)
      if (!normalized) throw new EcombusActionsClientError('服务端返回了无法识别的取消结果。')
      return normalized
    }
  }
}
