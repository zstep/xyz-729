const MAX_BOT_PACKAGE_BYTES = 8 * 1024 * 1024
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

export function createBotMarketClient({ marketBaseUrl, marketToken, fetchImpl = globalThis.fetch } = {}) {
  const base = typeof marketBaseUrl === 'string' && marketBaseUrl.trim() !== ''
    ? (marketBaseUrl.endsWith('/') ? marketBaseUrl : `${marketBaseUrl}/`)
    : ''
  const token = typeof marketToken === 'string' ? marketToken : ''
  const configured = base !== ''

  // Attach the per-launch capability token only to the configured market base.
  const marketFetch = (url, init = {}) => {
    const target = typeof url === 'string' ? url : url instanceof URL ? url.href : String(url)
    const headers = new Headers(init.headers)
    if (token && base && target.startsWith(base)) headers.set('authorization', `Bearer ${token}`)
    return fetchImpl(target, {
      ...init,
      redirect: 'error',
      credentials: 'omit',
      headers
    })
  }

  const requireConfigured = () => {
    if (!configured) throw new BotMarketError('The Bot market is not configured.', 503)
  }

  const errorFromResponse = async response => {
    let data = null
    try { data = await response.json() } catch { data = null }
    const detail = typeof data?.detail === 'string' ? data.detail.trim()
      : typeof data?.error === 'string' ? data.error.trim()
        : typeof data?.error?.message === 'string' ? data.error.message.trim()
          : ''
    throw new BotMarketError(
      detail || `The Bot market request failed with HTTP ${response.status}.`,
      normalizeStatus(response.status)
    )
  }

  const requestJson = async (path, init = {}) => {
    requireConfigured()
    let response
    try {
      response = await marketFetch(`${base}${path}`, init)
    } catch {
      throw new BotMarketError('Could not reach the Bot market.', 502)
    }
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
      try {
        return await marketFetch(String(options), rawInit)
      } catch {
        throw new BotMarketError('Could not reach the Bot market.', 502)
      }
    }
    const { url, init, force = false, cache = false, cachedOnly = false, signal } = options
    let target = typeof url === 'string' && url !== '' ? url : `${base}catalog`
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
    try {
      return await marketFetch(target, { signal, ...init, headers })
    } catch {
      throw new BotMarketError('Could not reach the Bot market.', 502)
    }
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
      let response
      try {
        response = await marketFetch(`${base}${streamedPath(id, version, 'icon')}`, {
          headers: { accept: 'image/png,image/jpeg,image/webp' }
        })
      } catch {
        throw new BotMarketError('Could not reach the Bot market.', 502)
      }
      if (!response.ok) await errorFromResponse(response)
      return response
    },
    async download(id, version) {
      requireConfigured()
      let response
      try {
        response = await marketFetch(`${base}${streamedPath(id, version, 'download')}`, {
          headers: { accept: 'application/gzip,application/octet-stream' }
        })
      } catch {
        throw new BotMarketError('Could not reach the Bot market.', 502)
      }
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
    }
  }
}
