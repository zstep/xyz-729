import {
  ECOMMBUS_PENDING_ID_RE,
  EcombusActionConfirmationStore,
  EcombusActionsApiError,
  type PengbaoEcombusActionsClient
} from '../enterprise/ecombus-actions'
import {
  ECOMMBUS_ACTION_REQUESTS,
  type EcombusActionsIpcResult
} from '../../shared/ecombus-actions'

class PayloadError extends Error {}

function recordOf(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new PayloadError('请求参数格式不正确。')
  }
  return value as Record<string, unknown>
}

function pendingActionIdOf(value: unknown): string {
  const input = recordOf(value ?? {})
  for (const key of Object.keys(input)) {
    if (key !== 'pendingActionId' && key !== 'pending_action_id') {
      throw new PayloadError('请求参数格式不正确。')
    }
  }
  const raw = input.pendingActionId ?? input.pending_action_id
  if (typeof raw !== 'string') throw new PayloadError('待确认操作编号格式不正确。')
  const pendingActionId = raw.trim()
  if (!ECOMMBUS_PENDING_ID_RE.test(pendingActionId)) {
    throw new PayloadError('待确认操作编号格式不正确。')
  }
  return pendingActionId
}

export interface EcombusActionsIpcOptions {
  getClient: () => PengbaoEcombusActionsClient | undefined
  confirmations: EcombusActionConfirmationStore
}

export interface EcombusActionsIpcHandler {
  handle(action: unknown, payload: unknown): Promise<EcombusActionsIpcResult>
}

/**
 * Validate one renderer request and forward it through the authenticated
 * actions client. Confirmation credentials stay in the Main-process store and
 * are never returned to the renderer.
 */
export function createEcombusActionsIpc(options: EcombusActionsIpcOptions): EcombusActionsIpcHandler {
  const { getClient, confirmations } = options

  return {
    async handle(action, payload) {
      try {
        if (typeof action !== 'string' || action === '' || action.length > 64) {
          throw new PayloadError('不支持的 ecombus 操作确认请求。')
        }
        const client = getClient()
        if (client === undefined) throw new PayloadError('鹏宝账号尚未就绪，请登录后重试。')
        switch (action) {
          case ECOMMBUS_ACTION_REQUESTS.getPending: {
            const pendingActionId = pendingActionIdOf(payload)
            return { ok: true, result: await client.getPending(pendingActionId) }
          }
          case ECOMMBUS_ACTION_REQUESTS.confirm: {
            const pendingActionId = pendingActionIdOf(payload)
            const outcome = await client.confirmPending(pendingActionId)
            confirmations.remember(pendingActionId, outcome.confirmationToken, outcome.result.expiresAt)
            return { ok: true, result: outcome.result }
          }
          case ECOMMBUS_ACTION_REQUESTS.cancel: {
            const pendingActionId = pendingActionIdOf(payload)
            return { ok: true, result: await client.cancelPending(pendingActionId) }
          }
          default:
            throw new PayloadError('不支持的 ecombus 操作确认请求。')
        }
      } catch (error) {
        if (error instanceof EcombusActionsApiError) {
          return {
            ok: false,
            error: error.message,
            ...(error.code === undefined ? {} : { code: error.code }),
            ...(error.status === undefined ? {} : { status: error.status })
          }
        }
        if (error instanceof PayloadError) return { ok: false, error: error.message }
        return { ok: false, error: 'ecombus 操作确认失败，请稍后重试。' }
      }
    }
  }
}
