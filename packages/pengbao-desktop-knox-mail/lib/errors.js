export class KnoxMailError extends Error {
  constructor(code, message, options = {}) {
    super(message ?? code)
    this.name = 'KnoxMailError'
    this.code = code
    if (options.cause !== undefined) this.cause = options.cause
    if (options.status !== undefined) this.status = options.status
    if (options.upstreamCode !== undefined) this.upstreamCode = options.upstreamCode
    if (options.hint !== undefined) this.hint = options.hint
    if (options.needsLogin !== undefined) this.needsLogin = options.needsLogin
  }
}

export class KnoxAuthError extends KnoxMailError {
  constructor(message = 'Samsung Knox Portal 登录已失效或尚未登录，请先运行 `knox-mail auth login` 完成登录。', options = {}) {
    super('KNOX_AUTH_REQUIRED', message, { needsLogin: true, hint: '运行 `knox-mail auth login`（或在桌面端设置页点击“打开登录窗口”）重新登录。', ...options })
    this.name = 'KnoxAuthError'
  }
}

export class KnoxApiError extends KnoxMailError {
  constructor(message, options = {}) {
    super('KNOX_API_ERROR', message, options)
    this.name = 'KnoxApiError'
  }
}

const AUTH_ERROR_CODES = new Set(['CO401', 'CO403', 'CO404', 'CO405', 'CO406', 'CO415', 'EM607', 'EM701'])

/** Error codes/messages that mean the browser session has no valid Knox login. */
export function isAuthFailure(status, body) {
  if (status === 401 || status === 403) return true
  if (!body || typeof body !== 'object') return false
  const code = typeof body.errorCode === 'string' ? body.errorCode : typeof body.code === 'string' ? body.code : ''
  if (AUTH_ERROR_CODES.has(code)) return true
  if (typeof body.errorMessage === 'string' && /usertoken is null/i.test(body.errorMessage)) return true
  if (typeof body.message === 'string' && /usertoken is null|login required|session expired/i.test(body.message)) return true
  return false
}

export function errorCodeOf(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined
  if (typeof body.errorCode === 'string' && body.errorCode !== '') return body.errorCode
  if (typeof body.code === 'string' && body.code !== '') return body.code
  return undefined
}

export function errorMessageOf(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined
  for (const key of ['errorMessage', 'message', 'error_description', 'detail']) {
    const value = body[key]
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return undefined
}

export function safeDetail(value) {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b(?:Bearer\s+[A-Za-z0-9._~+/=-]+|KNOX_[A-Z0-9_]+=[^;\s]+|EP[0-9A-Z_]*=[^;\s]+)\b/gi, '[redacted]')
    .trim()
  if (text === '') return undefined
  return text.length > 240 ? `${text.slice(0, 240)}...` : text
}
