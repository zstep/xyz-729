import { request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'

const MAX_RESPONSE_BYTES = 16 * 1024 * 1024

/**
 * Minimal fetch-compatible HTTP client for the account API.
 *
 * Node's undici fetch always adds `Sec-Fetch-Mode: cors`. The Pengbao server
 * treats that header as evidence of a browser request and rejects originless
 * auth POSTs with HTTP 403 before reading credentials. Plain node:http makes
 * the same request without browser fetch metadata, so the server classifies
 * the desktop as an API client and returns a bearer session.
 */
export function nodeHttpFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  let url: URL
  try { url = new URL(String(input)) } catch { return Promise.reject(new TypeError('Invalid URL')) }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return Promise.reject(new TypeError('Unsupported protocol'))
  if (init.signal?.aborted) return Promise.reject(init.signal.reason ?? new DOMException('The operation was aborted.', 'AbortError'))
  const method = init.method ?? 'GET'
  let body: string | undefined
  if (init.body !== undefined && init.body !== null) {
    if (typeof init.body !== 'string') return Promise.reject(new TypeError('Unsupported request body'))
    body = init.body
  }
  const headers = new Headers(init.headers)
  if (!headers.has('accept-encoding')) headers.set('Accept-Encoding', 'identity')
  if (body !== undefined && !headers.has('content-length')) headers.set('Content-Length', String(Buffer.byteLength(body)))
  const headerObject: Record<string, string> = {}
  headers.forEach((value, key) => { headerObject[key] = value })
  return new Promise<Response>((resolve, reject) => {
    let settled = false
    let request: ReturnType<typeof httpsRequest> | undefined
    const finish = (complete: () => void): void => {
      if (settled) return
      settled = true
      init.signal?.removeEventListener('abort', onAbort)
      complete()
    }
    const onAbort = (): void => {
      const reason = init.signal?.reason ?? new DOMException('The operation was aborted.', 'AbortError')
      request?.destroy()
      finish(() => reject(reason))
    }
    const requester = url.protocol === 'https:' ? httpsRequest : httpRequest
    request = requester(url, { method, headers: headerObject }, response => {
      const chunks: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > MAX_RESPONSE_BYTES) {
          request?.destroy()
          finish(() => reject(new TypeError('Response too large')))
          return
        }
        chunks.push(chunk)
      })
      response.on('error', error => finish(() => reject(error)))
      response.on('end', () => {
        const status = response.statusCode ?? 0
        if (init.redirect === 'error' && status >= 300 && status < 400) {
          finish(() => reject(new TypeError('Unexpected redirect')))
          return
        }
        const responseHeaders = new Headers()
        for (const [key, value] of Object.entries(response.headers)) {
          if (Array.isArray(value)) for (const item of value) responseHeaders.append(key, item)
          else if (value !== undefined) responseHeaders.set(key, value)
        }
        const empty = status === 204 || status === 205 || status === 304
        try {
          finish(() => resolve(new Response(empty ? null : Buffer.concat(chunks), { status, headers: responseHeaders })))
        } catch (error) {
          finish(() => reject(error))
        }
      })
    })
    request.on('error', error => finish(() => reject(error)))
    init.signal?.addEventListener('abort', onAbort, { once: true })
    if (body !== undefined) request.write(body)
    request.end()
  })
}