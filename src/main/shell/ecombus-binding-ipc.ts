import type { PengbaoEcombusBindingClient } from '../enterprise/ecombus-binding'
import { EcombusBindingApiError } from '../enterprise/ecombus-binding'
import { ECOMMBUS_BINDING_ACTIONS, type EcombusBindingIpcResult } from '../../shared/ecombus-binding'

const MAX_ACCESS_TOKEN_LENGTH = 8_192

class PayloadError extends Error {}

function recordOf(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new PayloadError('请求参数格式不正确。')
  }
  return value as Record<string, unknown>
}

function emptyPayload(value: unknown): void {
  if (value === undefined || value === null) return
  const record = recordOf(value)
  if (Object.keys(record).length > 0) throw new PayloadError('请求参数格式不正确。')
}

function accessTokenOf(value: unknown): string {
  const input = recordOf(value)
  const raw = input.accessToken ?? input.access_token
  if (typeof raw !== 'string') throw new PayloadError('请填写 ecombus 访问令牌。')
  const token = raw.trim()
  if (token === '') throw new PayloadError('请填写 ecombus 访问令牌。')
  if (token.length > MAX_ACCESS_TOKEN_LENGTH) throw new PayloadError('ecombus 访问令牌过长。')
  if (/[\s\u0000-\u001f\u007f]/u.test(token)) throw new PayloadError('ecombus 访问令牌格式不正确。')
  return token
}

export interface EcombusBindingIpcHandler {
  handle(action: unknown, payload: unknown): Promise<EcombusBindingIpcResult>
}

/** Validate one renderer request and forward it to the authenticated binding client. */
export function createEcombusBindingIpc(getClient: () => PengbaoEcombusBindingClient | undefined): EcombusBindingIpcHandler {
  async function dispatch(client: PengbaoEcombusBindingClient, action: string, payload: unknown): Promise<unknown> {
    switch (action) {
      case ECOMMBUS_BINDING_ACTIONS.get:
        emptyPayload(payload)
        return await client.getBinding()
      case ECOMMBUS_BINDING_ACTIONS.bind:
        return await client.bind(accessTokenOf(payload))
      case ECOMMBUS_BINDING_ACTIONS.refresh:
        emptyPayload(payload)
        return await client.refreshBinding()
      case ECOMMBUS_BINDING_ACTIONS.unbind:
        emptyPayload(payload)
        return await client.unbind()
      default:
        throw new PayloadError('不支持的 ecombus 绑定操作。')
    }
  }

  return {
    async handle(action: unknown, payload: unknown) {
      try {
        if (typeof action !== 'string' || action === '' || action.length > 64) {
          throw new PayloadError('不支持的 ecombus 绑定操作。')
        }
        const client = getClient()
        if (client === undefined) throw new PayloadError('鹏宝账号尚未就绪，请登录后重试。')
        const result = await dispatch(client, action, payload)
        return { ok: true, result }
      } catch (error) {
        if (error instanceof EcombusBindingApiError) {
          return { ok: false, error: error.message, ...(error.status === undefined ? {} : { status: error.status }) }
        }
        if (error instanceof PayloadError) return { ok: false, error: error.message }
        return { ok: false, error: 'ecombus 绑定操作失败，请稍后重试。' }
      }
    }
  }
}
