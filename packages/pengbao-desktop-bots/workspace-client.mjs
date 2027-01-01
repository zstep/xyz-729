import { BOT_MARKET_TIMEOUT_MS } from './constants.mjs'
import { BotMarketError } from './market-client.mjs'

const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/u
const LOOPBACK_BASE = /^http:\/\/127\.0\.0\.1:(\d{1,5})\/bot-workspace\/?$/u

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function requireSegment(value, label) {
  if (typeof value !== 'string' || !SAFE_SEGMENT.test(value.trim()) || value.trim() === '.' || value.trim() === '..') {
    throw new BotMarketError(`${label} is required.`, 400, 'bot/invalid')
  }
  return value.trim()
}

function errorDetail(data, status) {
  if (typeof data?.detail === 'string' && data.detail.trim() !== '') return data.detail.trim()
  if (isObject(data?.detail) && typeof data.detail.message === 'string' && data.detail.message.trim() !== '') return data.detail.message.trim()
  if (Array.isArray(data?.detail)) {
    const messages = data.detail
      .map(item => (typeof item?.msg === 'string' ? item.msg.trim() : typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
    if (messages.length > 0) return messages.join('; ').slice(0, 400)
  }
  if (typeof data?.error === 'string' && data.error.trim() !== '') return data.error.trim()
  if (typeof data?.error?.message === 'string' && data.error.message.trim() !== '') return data.error.message.trim()
  return `The cloud Bot workspace request failed with HTTP ${status}.`
}

export function createBotWorkspaceClient({
  baseUrl,
  token,
  fetchImpl = globalThis.fetch,
  timeoutMs = BOT_MARKET_TIMEOUT_MS
} = {}) {
  const rawBase = typeof baseUrl === 'string' ? baseUrl.trim().replace(/\/+$/u, '') : ''
  const credential = typeof token === 'string' ? token : ''
  const configured = rawBase !== '' && credential !== '' && LOOPBACK_BASE.test(rawBase)
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : BOT_MARKET_TIMEOUT_MS

  async function request(path, { method = 'GET', query, body } = {}) {
    if (!configured) throw new BotMarketError('The cloud Bot workspace is not configured.', 503, 'workspace_unavailable')
    if (typeof fetchImpl !== 'function') throw new BotMarketError('The cloud Bot workspace is unavailable.', 503)
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null || value === '') continue
      params.set(key, String(value))
    }
    const search = params.toString()
    const target = `${rawBase}${path}${search === '' ? '' : `?${search}`}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('Cloud Bot workspace timed out.')), requestTimeoutMs)
    try {
      const response = await fetchImpl(target, {
        method,
        redirect: 'error',
        credentials: 'omit',
        headers: {
          authorization: `Bearer ${credential}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: controller.signal
      })
      let data = null
      try { data = await response.json() } catch { data = null }
      if (!response.ok) {
        const status = response.status >= 500 && response.status !== 503 ? 502 : response.status
        throw new BotMarketError(errorDetail(data, response.status), status)
      }
      if (!isObject(data)) throw new BotMarketError('The cloud Bot workspace returned an invalid response.', 502)
      return data
    } catch (error) {
      if (error instanceof BotMarketError) throw error
      if (controller.signal.aborted) throw new BotMarketError('Cloud Bot workspace request timed out.', 504)
      throw new BotMarketError('Could not reach the cloud Bot workspace.', 502)
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    configured,
    request,
    installs(scope = 'all') {
      return request('/installs', { query: { scope } })
    },
    install(id) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}`)
    },
    updateInstall(id, patch) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}`, { method: 'PATCH', body: patch })
    },
    updateCheck(id) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/update-check`)
    },
    upgrade(id, body) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/upgrade`, { method: 'POST', body })
    },
    dismissUpdate(id, version) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/dismiss-update`, {
        method: 'POST',
        body: { version }
      })
    },
    setStatus(id, status, reason) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/status`, {
        method: 'POST',
        body: reason === undefined ? { status } : { status, reason }
      })
    },
    grants(id) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/grants`)
    },
    addGrant(id, body) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/grants`, { method: 'POST', body })
    },
    removeGrant(id, grantId) {
      return request(`/installs/${encodeURIComponent(requireSegment(id, 'Install id'))}/grants/${encodeURIComponent(requireSegment(grantId, 'Grant id'))}`, { method: 'DELETE' })
    },
    tasks(installId) {
      return request(`/installs/${encodeURIComponent(requireSegment(installId, 'Install id'))}/tasks`)
    },
    runTask(taskId, body) {
      return request(`/tasks/${encodeURIComponent(requireSegment(taskId, 'Task id'))}/runs`, { method: 'POST', body })
    },
    approvals(status = 'pending') {
      return request('/approvals', { query: { status } })
    },
    decideApproval(approvalId, body) {
      return request(`/approvals/${encodeURIComponent(requireSegment(approvalId, 'Approval id'))}/decision`, { method: 'POST', body })
    },
    notifications() {
      return request('/notifications')
    },
    markNotificationsRead(body) {
      return request('/notifications/read', { method: 'POST', body })
    },
    adapters() {
      return request('/adapters')
    }
  }
}
