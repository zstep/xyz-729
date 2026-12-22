import Schema from '@deepseek-ai/schemastery'
import { WebError } from '@deepseek-ai/dsh-web'

export const name = 'pengbao-desktop-web-search'
export const inject = ['web']

/** Provider ids the managed desktop overlay pins in Harness's `web` row. */
export const WEB_SEARCH_PROVIDER_ID = 'pengbao-web-search'
export const WEB_SEARCH_FETCH_PROVIDER_ID = 'pengbao-web-fetch'

export const Config = Schema.object({
  baseUrl: Schema.string().default(''),
  capabilityToken: Schema.string().default('')
})

const DESCRIPTION = {
  en: 'Uses the web search and fetch settings from Pengbao AI. No API key is needed on this device.',
  zh: '跟随鹏宝 AI 网页端的网页搜索与获取配置，无需在本机填写 API Key。'
}

const DISABLED_MESSAGE = '网页搜索与获取已在鹏宝 AI 网页端关闭，请先在网页端开启后重试。'
const AUTH_MESSAGE = '鹏宝账号登录状态已失效，请重新登录后再试。'
const UNAVAILABLE_MESSAGE = '鹏宝网页搜索服务暂时不可用，请稍后重试。'
const TIMEOUT_MESSAGE = '鹏宝网页搜索服务响应超时，请稍后重试。'
const TOO_LARGE_MESSAGE = '网页搜索请求内容过大。'
const NETWORK_MESSAGE = '无法连接鹏宝网页搜索服务，请检查网络后重试。'
const INVALID_RESPONSE_MESSAGE = '鹏宝网页搜索服务返回了无效响应。'

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Validate the desktop-managed gateway configuration without any network call.
 * The overlay writes only the loopback URL and per-launch capability token; the
 * account JWT remains in the desktop gateway process.
 */
function resolveConfig(config) {
  const baseUrl = typeof config?.baseUrl === 'string' ? config.baseUrl.trim().replace(/\/+$/u, '') : ''
  const capabilityToken = typeof config?.capabilityToken === 'string' ? config.capabilityToken : ''
  if (!baseUrl || !capabilityToken || /[\r\n]/u.test(capabilityToken)) return undefined
  let parsed
  try {
    parsed = new URL(baseUrl)
  } catch {
    return undefined
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') ||
    parsed.username !== '' || parsed.password !== '' || parsed.search !== '' || parsed.hash !== '') return undefined
  return { baseUrl, capabilityToken }
}

function abortedError(subject) {
  return new WebError(`${subject}请求已取消。`, 'WEB_ABORTED')
}

function invalidResponse() {
  return new WebError(INVALID_RESPONSE_MESSAGE, 'WEB_PROVIDER_ERROR')
}

function responseDetail(payload) {
  if (!isRecord(payload)) return ''
  for (const key of ['detail', 'message']) {
    if (typeof payload[key] === 'string' && payload[key].trim().length > 0) return payload[key].trim().slice(0, 500)
  }
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) return payload.error.trim().slice(0, 500)
  if (isRecord(payload.error) && typeof payload.error.message === 'string' && payload.error.message.trim().length > 0) {
    return payload.error.message.trim().slice(0, 500)
  }
  return ''
}

async function failureError(response, signal) {
  let payload
  try {
    payload = await response.json()
  } catch {
    if (signal?.aborted) throw abortedError('网页搜索')
    payload = undefined
  }
  if (signal?.aborted) throw abortedError('网页搜索')
  const detail = responseDetail(payload)
  if (response.status === 403) {
    return new WebError(detail || DISABLED_MESSAGE, 'WEB_DISABLED')
  }
  if (response.status === 401) {
    return new WebError(detail || AUTH_MESSAGE, 'WEB_PROVIDER_CREDENTIAL_MISSING')
  }
  if (response.status === 429) {
    return new WebError(detail || '网页搜索请求过于频繁，请稍后再试。', 'WEB_PROVIDER_ERROR')
  }
  if (response.status === 504) {
    return new WebError(TIMEOUT_MESSAGE, 'WEB_PROVIDER_ERROR')
  }
  if (response.status === 413) {
    return new WebError(detail || TOO_LARGE_MESSAGE, 'WEB_PROVIDER_ERROR')
  }
  if (response.status >= 500) {
    return new WebError(UNAVAILABLE_MESSAGE, 'WEB_PROVIDER_ERROR')
  }
  return new WebError(detail || `鹏宝网页搜索请求失败（HTTP ${response.status}）。`, 'WEB_PROVIDER_ERROR')
}

async function requestJson(config, path, body, signal, fetchImpl, subject) {
  const resolved = resolveConfig(config)
  if (!resolved) {
    throw new WebError('鹏宝网页搜索尚未配置，请重新登录鹏宝账号后再试。', 'WEB_PROVIDER_MISCONFIGURED')
  }
  if (signal?.aborted) throw abortedError(subject)
  let response
  try {
    response = await fetchImpl(`${resolved.baseUrl}${path}`, {
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      headers: {
        authorization: `Bearer ${resolved.capabilityToken}`,
        'content-type': 'application/json',
        accept: 'application/json'
      },
      body: JSON.stringify(body),
      ...(signal === undefined ? {} : { signal })
    })
  } catch (error) {
    if (signal?.aborted) throw abortedError(subject)
    throw new WebError(NETWORK_MESSAGE, 'WEB_PROVIDER_ERROR', { cause: error })
  }
  if (!response.ok) throw await failureError(response, signal)
  try {
    return await response.json()
  } catch (error) {
    if (signal?.aborted) throw abortedError(subject)
    throw new WebError(INVALID_RESPONSE_MESSAGE, 'WEB_PROVIDER_ERROR', { cause: error })
  }
}

/**
 * Project the desktop web-search service payload into Harness's
 * `WebSearchResult`. Malformed upstream rows fail closed instead of producing
 * fabricated source entries.
 */
export function mapSearchResponse(payload) {
  if (!isRecord(payload) || !Array.isArray(payload.results)) throw invalidResponse()
  if (payload.truncated !== undefined && typeof payload.truncated !== 'boolean') throw invalidResponse()
  const sources = payload.results.map((item) => {
    if (!isRecord(item) || typeof item.url !== 'string' || item.url.length === 0) throw invalidResponse()
    if (item.title !== undefined && typeof item.title !== 'string') throw invalidResponse()
    if (item.snippet !== undefined && typeof item.snippet !== 'string') throw invalidResponse()
    return {
      url: item.url,
      ...(typeof item.title === 'string' && item.title.length > 0 ? { title: item.title } : {}),
      ...(typeof item.snippet === 'string' && item.snippet.length > 0 ? { snippet: item.snippet } : {})
    }
  })
  return { sources, truncated: payload.truncated === true }
}

/**
 * Project the desktop web-fetch service payload into Harness's
 * `WebFetchResult`. The website loader returns extracted content, so it is
 * represented as the `text` body kind with a successful HTTP 200 status.
 */
export function mapFetchResponse(payload, requestUrl) {
  if (!isRecord(payload) || typeof payload.content !== 'string') throw invalidResponse()
  if (payload.url !== undefined && typeof payload.url !== 'string') throw invalidResponse()
  if (payload.truncated !== undefined && typeof payload.truncated !== 'boolean') throw invalidResponse()
  return {
    url: typeof payload.url === 'string' && payload.url.length > 0 ? payload.url : requestUrl,
    statusCode: 200,
    body: { kind: 'text', content: payload.content },
    truncated: payload.truncated === true
  }
}

/** Create the search provider backed by the desktop gateway. */
export function createPengbaoWebSearchProvider(config, fetchImpl = globalThis.fetch) {
  const available = () => resolveConfig(config) !== undefined
  return {
    id: WEB_SEARCH_PROVIDER_ID,
    title: 'Pengbao AI',
    description: DESCRIPTION,
    available,
    // Local configuration only: never makes a network request.
    ready: async () => available(),
    async search(request, signal) {
      if (typeof request?.query !== 'string' || request.query.trim().length === 0) {
        throw new WebError('搜索关键词不能为空。', 'WEB_PROVIDER_ERROR')
      }
      if (request.maxResults !== undefined && (!Number.isInteger(request.maxResults) || request.maxResults < 1)) {
        throw new WebError('搜索返回数量无效。', 'WEB_PROVIDER_ERROR')
      }
      const body = {
        query: request.query,
        ...(request.maxResults === undefined ? {} : { maxResults: request.maxResults })
      }
      const payload = await requestJson(config, '/search', body, signal, fetchImpl, '网页搜索')
      return mapSearchResponse(payload)
    }
  }
}

/** Create the fetch provider backed by the desktop gateway. */
export function createPengbaoWebFetchProvider(config, fetchImpl = globalThis.fetch) {
  const available = () => resolveConfig(config) !== undefined
  return {
    id: WEB_SEARCH_FETCH_PROVIDER_ID,
    title: 'Pengbao AI',
    description: DESCRIPTION,
    available,
    // Local configuration only: never makes a network request.
    ready: async () => available(),
    async fetch(request, signal) {
      if (typeof request?.url !== 'string' || request.url.trim().length === 0) {
        throw new WebError('网页地址不能为空。', 'WEB_PROVIDER_ERROR')
      }
      const payload = await requestJson(config, '/fetch', { url: request.url }, signal, fetchImpl, '网页获取')
      return mapFetchResponse(payload, request.url)
    }
  }
}

/** Register both providers in Harness's `ctx.web` registry. */
export function apply(ctx, config) {
  ctx.web.registerSearchProvider(createPengbaoWebSearchProvider(config))
  ctx.web.registerFetchProvider(createPengbaoWebFetchProvider(config))
}