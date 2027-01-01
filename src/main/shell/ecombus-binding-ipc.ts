import type { PengbaoEcombusBindingClient } from '../enterprise/ecombus-binding'
import {
  EcombusBindingApiError,
  ecombusBusinessLabel,
  ecombusBusinessSpacing
} from '../enterprise/ecombus-binding'
import { EcombusLoginError, type EcombusLoginController } from '../enterprise/ecombus-login'
import {
  ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH,
  ECOMMBUS_BINDING_ACTIONS,
  type EcombusBindingIpcResult,
  type EcombusBusinessLine
} from '../../shared/ecombus-binding'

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

function accessTokenOf(value: unknown, businessLine: EcombusBusinessLine): string {
  const name = ecombusBusinessLabel(businessLine)
  const sp = ecombusBusinessSpacing(businessLine)
  const input = recordOf(value)
  const raw = input.accessToken ?? input.access_token
  if (typeof raw !== 'string') throw new PayloadError(`请填写${sp}${name}${sp}访问令牌。`)
  const token = raw.trim()
  if (token === '') throw new PayloadError(`请填写${sp}${name}${sp}访问令牌。`)
  if (token.length > ECOMMBUS_ACCESS_TOKEN_MAX_LENGTH) throw new PayloadError(`${name}${sp}访问令牌过长。`)
  if (/[\s\u0000-\u001f\u007f]/u.test(token)) throw new PayloadError(`${name}${sp}访问令牌格式不正确。`)
  return token
}

export interface EcombusBindingIpcOptions {
  login?: EcombusLoginController
  /** Business line handled by this handler; defaults to ecombus. */
  businessLine?: EcombusBusinessLine
}

export interface EcombusBindingIpcHandler {
  handle(action: unknown, payload: unknown): Promise<EcombusBindingIpcResult>
}

/** Validate one renderer request and forward it to the authenticated binding client. */
export function createEcombusBindingIpc(
  getClient: () => PengbaoEcombusBindingClient | undefined,
  options: EcombusBindingIpcOptions = {}
): EcombusBindingIpcHandler {
  const businessLine: EcombusBusinessLine = options.businessLine === 'utoper' ? 'utoper' : 'ecombus'
  const name = ecombusBusinessLabel(businessLine)
  const sp = ecombusBusinessSpacing(businessLine)

  async function dispatch(client: PengbaoEcombusBindingClient, action: string, payload: unknown): Promise<unknown> {
    switch (action) {
      case ECOMMBUS_BINDING_ACTIONS.get:
        emptyPayload(payload)
        return await client.getBinding()
      case ECOMMBUS_BINDING_ACTIONS.bind:
        return await client.bind(accessTokenOf(payload, businessLine))
      case ECOMMBUS_BINDING_ACTIONS.refresh:
        emptyPayload(payload)
        return await client.refreshBinding()
      case ECOMMBUS_BINDING_ACTIONS.unbind:
        emptyPayload(payload)
        return await client.unbind()
      default:
        throw new PayloadError(`不支持的${sp}${name}${sp}绑定操作。`)
    }
  }

  return {
    async handle(action: unknown, payload: unknown) {
      try {
        if (typeof action !== 'string' || action === '' || action.length > 64) {
          throw new PayloadError(`不支持的${sp}${name}${sp}绑定操作。`)
        }
        if (action === ECOMMBUS_BINDING_ACTIONS.cancelLogin) {
          emptyPayload(payload)
          return { ok: true, result: { cancelled: options.login?.cancel() === true } }
        }
        if (action === ECOMMBUS_BINDING_ACTIONS.login) {
          emptyPayload(payload)
          const login = options.login
          if (login === undefined) throw new PayloadError(`当前环境不支持${sp}${name}${sp}登录窗口。`)
          const client = getClient()
          if (client === undefined) throw new PayloadError('鹏宝账号尚未就绪，请登录后重试。')
          return { ok: true, result: await login.login() }
        }
        const client = getClient()
        if (client === undefined) throw new PayloadError('鹏宝账号尚未就绪，请登录后重试。')
        const result = await dispatch(client, action, payload)
        return { ok: true, result }
      } catch (error) {
        if (error instanceof EcombusLoginError) {
          return { ok: false, error: error.message, code: error.code }
        }
        if (error instanceof EcombusBindingApiError) {
          return { ok: false, error: error.message, ...(error.status === undefined ? {} : { status: error.status }) }
        }
        if (error instanceof PayloadError) return { ok: false, error: error.message }
        return { ok: false, error: `${name}${sp}绑定操作失败，请稍后重试。` }
      }
    }
  }
}
