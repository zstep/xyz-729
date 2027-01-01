import { BOT_MARKET_TIMEOUT_MS, MAX_BOT_PACKAGE_BYTES, normalizeBotCatalogUrl } from './constants.mjs'

const VALID_MANAGE_SCOPES = Object.freeze(['mine', 'all'])
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

export class BotMarketError extends Error {
  constructor(message, status = 502, code) {
    super(message)
    this.name = 'BotMarketError'
    this.status = status
    if (code !== undefined) this.code = code
  }
}

function normalizeStatus(status) {
  return status >= 500 && status !== 503 ? 502 : status
}

function requireSegment(value, label) {
  if (typeof value !== 'string' || value.trim() === '' || value === '.' || value === '..') {
    throw new BotMarketError(`${label} is required.`, 400)
  }
  return value
}

function detailFrom(data, status) {
  if (typeof data?.detail === 'string' && data.detail.trim() !== '') return data.detail.trim()
  if (Array.isArray(data?.detail)) {
    const messages = data.detail
      .map(item => (typeof item?.msg === 'string' ? item.msg.trim() : typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
    if (messages.length > 0) return messages.join('; ').slice(0, 400)
    return `The Bot market rejected the request (HTTP ${status}).`
  }
  if (typeof data?.error === 'string' && data.error.trim() !== '') return data.error.trim()
  if (typeof data?.error?.message === 'string' && data.error.message.trim() !== '') return data.error.message.trim()
  return `The Bot market request failed with HTTP ${status}.`
}

export function createBotMarketClient({
  marketBaseUrl,
  marketToken,
  fetchImpl = globalThis.fetch,
  timeoutMs = BOT_MARKET_TIMEOUT_MS
} = {}) {
  const rawBase = typeof marketBaseUrl === 'string' ? marketBaseUrl.trim() : ''
  const base = rawBase === '' ? '' : (rawBase.endsWith('/') ? rawBase : `${rawBase}/`)
  const baseRoot = base.replace(/\/+$/u, '')
  const token = typeof marketToken === 'string' ? marketToken : ''
  const configured = base !== ''
  const requestTimeoutMs = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : BOT_MARKET_TIMEOUT_MS

  let parsedBase = null
  if (configured) {
    try { parsedBase = new URL(base) } catch { parsedBase = null }
  }
  const basePath = parsedBase ? parsedBase.pathname : ''
  const baseRootPath = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath

  // Normalize before comparing so `../` paths cannot escape the configured base.
  const shouldAuthorize = target => {
    if (!token || !parsedBase) return false
    let parsed
    try {
      parsed = new URL(target, base)
    } catch {
      return false
    }
    if (parsed.origin !== parsedBase.origin || parsed.username !== '' || parsed.password !== '') return false
    return parsed.pathname === baseRootPath || parsed.pathname.startsWith(basePath)
  }

  const marketFetch = async (url, init = {}) => {
    const target = typeof url === 'string' ? url : url instanceof URL ? url.href : String(url)
    const headers = new Headers(init.headers)
    if (shouldAuthorize(target)) headers.set('authorization', `Bearer ${token}`)
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort(new Error('Bot market request timed out.'))
    }, requestTimeoutMs)
    const external = init.signal
    const relayAbort = () => controller.abort(external?.reason)
    if (external) {
      if (external.aborted) relayAbort()
      else external.addEventListener('abort', relayAbort, { once: true })
    }
    let rejectAbort
    const abortPromise = new Promise((_resolve, reject) => { rejectAbort = reject })
    const onAbort = () => rejectAbort(
      controller.signal.reason instanceof Error ? controller.signal.reason : new Error('Bot market request aborted.')
    )
    controller.signal.addEventListener('abort', onAbort, { once: true })
    if (controller.signal.aborted) onAbort()
    try {
      // Race against the signal so a fetch implementation that ignores AbortSignal
      // still cannot outlive the market timeout.
      return await Promise.race([
        fetchImpl(target, {
          ...init,
          redirect: 'error',
          credentials: 'omit',
          headers,
          signal: controller.signal
        }),
        abortPromise
      ])
    } catch (error) {
      if (timedOut) throw new BotMarketError('The Bot market request timed out.', 502)
      throw error
    } finally {
      clearTimeout(timer)
      controller.signal.removeEventListener('abort', onAbort)
      if (external) external.removeEventListener('abort', relayAbort)
    }
  }

  const callMarket = async (url, init) => {
    try {
      return await marketFetch(url, init)
    } catch (error) {
      if (error instanceof BotMarketError) throw error
      throw new BotMarketError('Could not reach the Bot market.', 502)
    }
  }

  const requireConfigured = () => {
    if (!configured) throw new BotMarketError('The Bot market is not configured.', 503)
  }

  const errorFromResponse = async response => {
    let data = null
    try { data = await response.json() } catch { data = null }
    throw new BotMarketError(detailFrom(data, response.status), normalizeStatus(response.status))
  }

  const requestJson = async (path, init = {}) => {
    requireConfigured()
    const response = await callMarket(`${base}${path}`, init)
    if (!response.ok) await errorFromResponse(response)
    let data
    try { data = await response.json() } catch { data = null }
    if (!isObject(data)) throw new BotMarketError('The Bot market returned an invalid response.', 502)
    return data
  }

  const jsonRequest = (method, body) => ({
    method,
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify(body)
  })

  // Returns the raw fetch Response so the catalog reader can reuse the loopback
  // market transport (auth + redirect policy). Also supports `{ force }` / `{ cache }`.
  const fetchCatalog = async (options = {}, rawInit) => {
    requireConfigured()
    if (typeof options === 'string' || options instanceof URL) {
      return callMarket(String(options), rawInit)
    }
    const { url, init, force = false, cache = false, cachedOnly = false, signal } = options
    const requested = typeof url === 'string' && url !== '' ? url : baseRoot
    let target = normalizeBotCatalogUrl(requested) || baseRoot
    const query = new URLSearchParams()
    if (force) query.set('force', '1')
    else if (cache || cachedOnly) query.set('cache', '1')
    if (query.size) {
      try {
        const parsed = new URL(target)
        for (const [key, value] of query) parsed.searchParams.set(key, value)
        target = parsed.href
      } catch {
        target = `${target}${target.includes('?') ? '&' : '?'}${query.toString()}`
      }
    }
    const headers = new Headers(init?.headers)
    if (!headers.has('accept')) headers.set('accept', 'application/json')
    return callMarket(target, { signal, ...init, headers })
  }

  const streamedPath = (id, version, action) => (
    `${encodeURIComponent(requireSegment(id, 'Bot id'))}/${action}/${encodeURIComponent(requireSegment(version, 'Bot version'))}`
  )

  return {
    configured,
    fetchCatalog,
    async audience() {
      return requestJson('audience')
    },
    async manage(scope = 'mine') {
      if (!VALID_MANAGE_SCOPES.includes(scope)) {
        throw new BotMarketError('scope must be mine or all.', 400)
      }
      return requestJson(`manage?scope=${encodeURIComponent(scope)}`)
    },
    async versions(id) {
      return requestJson(`${encodeURIComponent(requireSegment(id, 'Bot id'))}/versions`)
    },
    async icon(id, version) {
      requireConfigured()
      const response = await callMarket(`${base}${streamedPath(id, version, 'icon')}`, {
        headers: { accept: 'image/png,image/jpeg,image/webp' }
      })
      if (!response.ok) await errorFromResponse(response)
      return response
    },
    async download(id, version) {
      requireConfigured()
      const response = await callMarket(`${base}${streamedPath(id, version, 'download')}`, {
        headers: { accept: 'application/gzip,application/octet-stream' }
      })
      if (!response.ok) await errorFromResponse(response)
      const declared = Number(response.headers.get('content-length'))
      if (Number.isFinite(declared) && declared > MAX_BOT_PACKAGE_BYTES) {
        await response.body?.cancel().catch(() => { /* Already consumed. */ })
        throw new BotMarketError('The Bot package is too large.', 502)
      }
      const bytes = Buffer.from(await response.arrayBuffer())
      if (bytes.byteLength > MAX_BOT_PACKAGE_BYTES) {
        throw new BotMarketError('The Bot package is too large.', 502)
      }
      return bytes
    },
    async publish(body) {
      return requestJson('publish', jsonRequest('POST', body))
    },
    async withdraw(id, reason) {
      const payload = reason === undefined || reason === null ? {} : { reason }
      return requestJson(`${encodeURIComponent(requireSegment(id, 'Bot id'))}/withdraw`, jsonRequest('POST', payload))
    },
    async setStatus(id, status, reason) {
      const payload = reason === undefined || reason === null ? { status } : { status, reason }
      return requestJson(`${encodeURIComponent(requireSegment(id, 'Bot id'))}/status`, jsonRequest('POST', payload))
    },
    async deleteVersion(id, version) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/versions/${encodeURIComponent(requireSegment(version, 'Bot version'))}`,
        { method: 'DELETE', headers: { accept: 'application/json' } }
      )
    },
    async favorites() {
      return requestJson('favorites')
    },
    async favorite(id) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/favorite`,
        { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: '{}' }
      )
    },
    async unfavorite(id) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/favorite`,
        { method: 'DELETE', headers: { accept: 'application/json' } }
      )
    },
    async reviews(id) {
      return requestJson(`${encodeURIComponent(requireSegment(id, 'Bot id'))}/reviews`)
    },
    async submitReview(id, body) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/reviews`,
        jsonRequest('POST', body)
      )
    },
    async setRecommendation(id, body) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/recommendation`,
        jsonRequest('PUT', body)
      )
    },
    async removeRecommendation(id) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/recommendation`,
        { method: 'DELETE', headers: { accept: 'application/json' } }
      )
    },
    async useBot(id, body) {
      return requestJson(
        `${encodeURIComponent(requireSegment(id, 'Bot id'))}/use`,
        jsonRequest('POST', body)
      )
    },
    async marketTemplates() {
      return requestJson('templates')
    },
    async useMarketTemplate(templateId, body) {
      return requestJson(
        `templates/${encodeURIComponent(requireSegment(templateId, 'Template id'))}/use`,
        jsonRequest('POST', body)
      )
    }
  }
}
