import { describe, expect, it, vi } from 'vitest'
import {
  apply,
  createPengbaoWebFetchProvider,
  createPengbaoWebSearchProvider,
  mapFetchResponse,
  mapSearchResponse,
  WEB_SEARCH_FETCH_PROVIDER_ID,
  WEB_SEARCH_PROVIDER_ID
} from '../packages/pengbao-desktop-web-search/index.js'

const config = {
  baseUrl: 'http://127.0.0.1:43129/desktop-web-search',
  capabilityToken: 'local-capability-token-1234567890'
}

describe('Pengbao desktop web search provider', () => {
  it('registers both providers and checks only local configuration in available/ready', async () => {
    const registered = { search: [], fetch: [] }
    const fetchImpl = vi.fn(() => { throw new Error('ready must not perform network requests') })
    apply({
      web: {
        registerSearchProvider(provider) { registered.search.push(provider) },
        registerFetchProvider(provider) { registered.fetch.push(provider) }
      }
    }, config)
    expect(registered.search.map(provider => provider.id)).toEqual([WEB_SEARCH_PROVIDER_ID])
    expect(registered.fetch.map(provider => provider.id)).toEqual([WEB_SEARCH_FETCH_PROVIDER_ID])

    const search = createPengbaoWebSearchProvider(config, fetchImpl)
    const fetch = createPengbaoWebFetchProvider(config, fetchImpl)
    expect(search.available()).toBe(true)
    expect(fetch.available()).toBe(true)
    await expect(search.ready()).resolves.toBe(true)
    await expect(fetch.ready()).resolves.toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()

    const unconfiguredSearch = createPengbaoWebSearchProvider({ baseUrl: '', capabilityToken: '' }, fetchImpl)
    const unconfiguredFetch = createPengbaoWebFetchProvider({ baseUrl: '', capabilityToken: '' }, fetchImpl)
    expect(unconfiguredSearch.available()).toBe(false)
    expect(unconfiguredFetch.available()).toBe(false)
    await expect(unconfiguredSearch.ready()).resolves.toBe(false)
    await expect(unconfiguredFetch.ready()).resolves.toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
    await expect(unconfiguredSearch.search({ query: 'x' })).rejects.toMatchObject({ code: 'WEB_PROVIDER_MISCONFIGURED' })
  })

  it('maps search and fetch requests and responses through the gateway capability token', async () => {
    const calls = []
    const fetchImpl = async (url, init) => {
      calls.push({ url: String(url), init })
      if (String(url).endsWith('/search')) {
        return Response.json({
          results: [
            { url: 'https://example.com/a', title: 'A', snippet: 'First' },
            { url: 'https://example.com/b', title: '', snippet: '' }
          ],
          truncated: true
        })
      }
      return Response.json({ url: 'https://example.com/final', content: '# Page', truncated: true })
    }
    const search = createPengbaoWebSearchProvider(config, fetchImpl)
    const fetch = createPengbaoWebFetchProvider(config, fetchImpl)

    const result = await search.search({ query: 'pengbao', maxResults: 2 })
    expect(result).toEqual({
      sources: [
        { url: 'https://example.com/a', title: 'A', snippet: 'First' },
        { url: 'https://example.com/b' }
      ],
      truncated: true
    })
    expect(calls[0].url).toBe(`${config.baseUrl}/search`)
    expect(calls[0].init).toMatchObject({
      method: 'POST',
      redirect: 'error',
      credentials: 'omit',
      headers: {
        authorization: `Bearer ${config.capabilityToken}`,
        'content-type': 'application/json',
        accept: 'application/json'
      }
    })
    expect(JSON.parse(calls[0].init.body)).toEqual({ query: 'pengbao', maxResults: 2 })

    const fetched = await fetch.fetch({ url: 'https://example.com/page' })
    expect(fetched).toEqual({
      url: 'https://example.com/final',
      statusCode: 200,
      body: { kind: 'text', content: '# Page' },
      truncated: true
    })
    expect(calls[1].url).toBe(`${config.baseUrl}/fetch`)
    expect(JSON.parse(calls[1].init.body)).toEqual({ url: 'https://example.com/page' })
  })

  it('surfaces a clear disabled error on 403 and never falls back to another provider', async () => {
    const fetchImpl = vi.fn(async () => Response.json({ detail: '网页搜索已在鹏宝 AI 网页端关闭' }, { status: 403 }))
    const search = createPengbaoWebSearchProvider(config, fetchImpl)
    const fetch = createPengbaoWebFetchProvider(config, fetchImpl)
    await expect(search.search({ query: 'x' })).rejects.toMatchObject({
      code: 'WEB_DISABLED',
      message: '网页搜索已在鹏宝 AI 网页端关闭'
    })
    await expect(fetch.fetch({ url: 'https://example.com' })).rejects.toMatchObject({
      code: 'WEB_DISABLED',
      message: '网页搜索已在鹏宝 AI 网页端关闭'
    })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('maps auth, server, malformed and aborted failures to WebError codes', async () => {
    const unauthorized = createPengbaoWebSearchProvider(config, async () => Response.json({}, { status: 401 }))
    await expect(unauthorized.search({ query: 'x' })).rejects.toMatchObject({ code: 'WEB_PROVIDER_CREDENTIAL_MISSING' })

    const unavailable = createPengbaoWebFetchProvider(config, async () => new Response('secret', { status: 502 }))
    await expect(unavailable.fetch({ url: 'https://example.com' })).rejects.toMatchObject({
      code: 'WEB_PROVIDER_ERROR',
      message: '鹏宝网页搜索服务暂时不可用，请稍后重试。'
    })

    const malformed = createPengbaoWebSearchProvider(config, async () => Response.json({ results: [{ title: 'missing url' }] }))
    await expect(malformed.search({ query: 'x' })).rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })

    const controller = new AbortController()
    controller.abort()
    const networkFetch = vi.fn(async () => Response.json({ results: [], truncated: false }))
    const aborted = createPengbaoWebFetchProvider(config, networkFetch)
    await expect(aborted.fetch({ url: 'https://example.com' }, controller.signal)).rejects.toMatchObject({ code: 'WEB_ABORTED' })
    expect(networkFetch).not.toHaveBeenCalled()

    expect(mapSearchResponse({ results: [], truncated: false })).toEqual({ sources: [], truncated: false })
    expect(mapFetchResponse({ content: 'text' }, 'https://example.com')).toEqual({
      url: 'https://example.com', statusCode: 200, body: { kind: 'text', content: 'text' }, truncated: false
    })
  })
})