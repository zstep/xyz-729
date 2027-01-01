import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const MAX_LEASES = 16
const DEFAULT_MAX_BODY_BYTES = 16 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 120_000
const FORWARDED_HEADERS = ['content-type', 'accept'] as const
export type PengbaoWorkbenchMarketMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

const VALID_METHODS: ReadonlySet<string> = new Set<PengbaoWorkbenchMarketMethod>(['GET', 'POST', 'PATCH', 'PUT', 'DELETE'])
const DEFAULT_ALLOWED_METHODS: readonly PengbaoWorkbenchMarketMethod[] = ['GET', 'POST']
const LOOPBACK_HOST = /^(127\.0\.0\.1|\[::1\]):\d{1,5}$/
const DEFAULT_ROUTE_PREFIX = '/desktop-workbenches'

export interface PengbaoWorkbenchMarketLease {
  contractVersion: 1
  baseUrl: string
  capabilityToken: string
  revoke(): void
}

export interface PengbaoWorkbenchMarketProxyOptions {
  upstreamUrl: string
  getJwt(): string | undefined
  fetch?: typeof fetch
  maxBodyBytes?: number
  timeoutMs?: number
  routePrefix?: string
  /** HTTP methods accepted by this proxy; a non-empty subset of GET/POST/DELETE. Defaults to GET/POST. */
  allowedMethods?: readonly PengbaoWorkbenchMarketMethod[]
  /** Gateway authority (`127.0.0.1:<port>`) or a getter for the authority bound at listen time. */
  allowedAuthority?: string | (() => string)
}

export interface PengbaoWorkbenchMarketProxy {
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>
  createLease(): PengbaoWorkbenchMarketLease
  stop(): Promise<void>
}

type AbortReason = 'timeout' | 'downstream' | 'revoked'

const FAILURE_MESSAGES: Record<number, string> = {
  400: 'Invalid workbench market request',
  401: 'Workbench market authentication required',
  403: 'Workbench market request forbidden',
  404: 'Not found',
  413: 'Workbench market request body is too large',
  415: 'Unsupported request encoding',
  502: 'Pengbao workbench market is unavailable',
  503: 'Workbench market gateway is stopped',
  504: 'Pengbao workbench market timed out'
}

class MarketFailure extends Error {
  constructor(readonly status: number) { super('Workbench market proxy request failed') }
}

class BodyTooLarge extends MarketFailure {
  constructor() { super(413) }
}

function fail(res: ServerResponse, status: number): void {
  if (res.destroyed) return
  if (res.headersSent) { res.destroy(); return }
  const message = FAILURE_MESSAGES[status] ?? 'Workbench market gateway request failed'
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'connection': 'close' })
  res.end(JSON.stringify({ error: { message, type: 'workbench_market_gateway_error' } }))
}

function fixedUpstreamUrl(value: string): string {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error('Invalid workbench market upstream URL')
  }
  const hostname = parsed.hostname.toLowerCase()
  const loopback = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
  const secure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopback)
  if (!secure || !parsed.hostname || parsed.username !== '' || parsed.password !== '' || parsed.search !== '' || parsed.hash !== '') {
    throw new Error('Invalid workbench market upstream URL')
  }
  return parsed.toString().replace(/\/+$/u, '')
}

async function abortable<T>(operation: Promise<T>, signal: AbortSignal, status: () => number): Promise<T> {
  let abort = () => {}
  try {
    return await Promise.race([operation, new Promise<never>((_resolve, reject) => {
      abort = () => reject(new MarketFailure(status()))
      signal.addEventListener('abort', abort, { once: true })
      if (signal.aborted) abort()
    })])
  } finally { signal.removeEventListener('abort', abort) }
}

async function drainRequest(req: IncomingMessage): Promise<void> {
  if (req.destroyed || req.complete) return
  req.resume()
  await new Promise<void>(resolve => {
    const finish = () => {
      clearTimeout(timer)
      req.off('end', finish)
      req.off('close', finish)
      req.off('error', finish)
      resolve()
    }
    const timer = setTimeout(finish, 5_000)
    timer.unref()
    req.once('end', finish)
    req.once('close', finish)
    req.once('error', finish)
  })
}

function readBody(req: IncomingMessage, limit: number, signal: AbortSignal): Promise<Buffer> {
  const declared = req.headers['content-length']
  if (declared !== undefined) {
    if (!/^\d+$/u.test(declared)) return Promise.reject(new MarketFailure(400))
    if (Number(declared) > limit) return Promise.reject(new BodyTooLarge())
  }
  if (req.headers['content-encoding'] !== undefined) return Promise.reject(new MarketFailure(415))
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let settled = false
    const cleanup = () => {
      req.off('data', data)
      req.off('end', end)
      req.off('error', error)
      signal.removeEventListener('abort', abort)
    }
    const done = (finish: () => void) => {
      if (settled) return
      settled = true
      cleanup()
      finish()
    }
    const data = (part: Buffer) => {
      size += part.length
      if (size > limit) { req.pause(); done(() => reject(new BodyTooLarge())); return }
      chunks.push(part)
    }
    const end = () => done(() => resolve(Buffer.concat(chunks, size)))
    const error = (reason: unknown) => done(() => reject(reason))
    const abort = () => done(() => reject(new MarketFailure(502)))
    req.on('data', data)
    req.once('end', end)
    req.once('error', error)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
}

export function createWorkbenchMarketProxy(options: PengbaoWorkbenchMarketProxyOptions): PengbaoWorkbenchMarketProxy {
  const routePrefix = options.routePrefix ?? DEFAULT_ROUTE_PREFIX
  if (!/^\/[a-z0-9-]+$/u.test(routePrefix)) throw new Error('Invalid workbench market route prefix')
  const requestedMethods = options.allowedMethods ?? DEFAULT_ALLOWED_METHODS
  if (!Array.isArray(requestedMethods) || requestedMethods.length === 0 || requestedMethods.some(method => !VALID_METHODS.has(method))) {
    throw new Error('Invalid workbench market allowed methods')
  }
  const allowedMethods = new Set<string>(requestedMethods)
  const upstreamUrl = fixedUpstreamUrl(options.upstreamUrl)
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) throw new Error('Invalid workbench market proxy limit')
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) throw new Error('Invalid workbench market proxy limit')
  const upstreamFetch = options.fetch ?? fetch

  type Lease = {
    credential: Buffer
    active: Set<() => void>
    revoked: boolean
  }
  const leases = new Set<Lease>()
  let stopped = false

  function currentAuthority(): string | undefined {
    const value = typeof options.allowedAuthority === 'function' ? options.allowedAuthority() : options.allowedAuthority
    return typeof value === 'string' && value.length > 0 ? value : undefined
  }

  function revokeLease(lease: Lease): void {
    if (lease.revoked) return
    lease.revoked = true
    lease.credential.fill(0)
    leases.delete(lease)
    for (const abortOperation of lease.active) abortOperation()
  }

  function createLease(): PengbaoWorkbenchMarketLease {
    if (stopped) throw new Error('Workbench market proxy is stopped')
    if (leases.size >= MAX_LEASES) throw new Error('Too many workbench market leases')
    const capabilityToken = randomBytes(32).toString('base64url')
    const lease: Lease = { credential: Buffer.from(`Bearer ${capabilityToken}`), active: new Set(), revoked: false }
    leases.add(lease)
    const authority = currentAuthority() ?? '127.0.0.1'
    return {
      contractVersion: 1,
      baseUrl: `http://${authority}${routePrefix}`,
      capabilityToken,
      revoke: () => revokeLease(lease)
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (stopped) return fail(res, 503)
    const hostCount = req.rawHeaders.filter((_, index) => index % 2 === 0 && req.rawHeaders[index]?.toLowerCase() === 'host').length
    const fetchMode = req.headers['sec-fetch-mode']
    const authority = currentAuthority()
    const host = req.headers.host
    const hostAllowed = authority === undefined ? host !== undefined && LOOPBACK_HOST.test(host) : host === authority
    if (hostCount !== 1 || !hostAllowed || 'origin' in req.headers || 'sec-fetch-site' in req.headers ||
      (fetchMode !== undefined && fetchMode !== 'cors')) return fail(res, 403)

    const rawUrl = typeof req.url === 'string' ? req.url : ''
    const queryIndex = rawUrl.indexOf('?')
    const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
    // The bare route prefix is a valid market base path (for example the bot
    // catalog is `GET /desktop-bots?force=1`, not `/desktop-bots/catalog`).
    if ((pathname !== routePrefix && !pathname.startsWith(`${routePrefix}/`)) ||
      req.method === undefined || !allowedMethods.has(req.method)) return fail(res, 404)

    const supplied = Buffer.from(req.headers.authorization ?? '')
    const lease = [...leases].find(item => !item.revoked && supplied.length === item.credential.length && timingSafeEqual(supplied, item.credential))
    if (!lease) return fail(res, 401)
    const jwt = options.getJwt()
    if (typeof jwt !== 'string' || jwt.length === 0 || /[\r\n]/u.test(jwt)) return fail(res, 401)

    const controller = new AbortController()
    let abortReason: AbortReason | undefined
    const abort = (reason: AbortReason) => {
      if (controller.signal.aborted) return
      abortReason = reason
      controller.abort()
    }
    const abortStatus = () => abortReason === 'timeout' ? 504 : abortReason === 'revoked' ? 401 : 502
    const abortOperation = () => abort('revoked')
    lease.active.add(abortOperation)
    const close = () => { if (!res.writableFinished) abort('downstream') }
    req.once('aborted', close)
    res.once('close', close)
    const timer = setTimeout(() => abort('timeout'), timeoutMs)
    let previousSocketTimeout: number | undefined

    try {
      const method = req.method
      const body = method === 'GET' ? undefined : await readBody(req, maxBodyBytes, controller.signal)
      controller.signal.throwIfAborted()

      const subpath = pathname.slice(routePrefix.length)
      const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex + 1)
      const target = `${upstreamUrl}${subpath}${query.length > 0 ? `?${query}` : ''}`
      const headers: Record<string, string> = {}
      for (const name of FORWARDED_HEADERS) {
        const value = req.headers[name]
        if (typeof value === 'string' && value.length > 0) headers[name] = value
      }
      headers.Authorization = `Bearer ${jwt}`

      const operation = upstreamFetch(target, {
        method,
        redirect: 'error',
        credentials: 'omit',
        signal: controller.signal,
        headers,
        ...(body !== undefined && body.length > 0 ? { body: new Uint8Array(body) } : {})
      })
      void operation.then(upstream => {
        if (controller.signal.aborted) void upstream.body?.cancel().catch(() => { /* Already closed. */ })
      }, () => { /* The awaited operation reports transport failures. */ })
      const upstream = await abortable(operation, controller.signal, abortStatus)
      clearTimeout(timer)
      controller.signal.throwIfAborted()

      if (upstream.redirected || upstream.type === 'opaqueredirect' || upstream.status < 200 || upstream.status >= 500 ||
        (upstream.status >= 300 && upstream.status < 400)) {
        void upstream.body?.cancel().catch(() => { /* Never forward redirects or upstream failures. */ })
        throw new MarketFailure(502)
      }

      const responseHeaders: Record<string, string> = {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      }
      // fetch() decodes compressed bodies but keeps the compressed
      // content-length header. Forwarding it would truncate the decoded stream
      // (for example a gzip catalog response), so let Node frame the length.
      for (const name of ['content-type', 'content-disposition'] as const) {
        const value = upstream.headers.get(name)
        if (value !== null) responseHeaders[name] = value
      }
      const socket = req.socket
      if (socket && socket.timeout !== undefined) {
        previousSocketTimeout = socket.timeout
        socket.setTimeout(0)
      }
      socket?.setNoDelay?.(true)
      res.writeHead(upstream.status, responseHeaders)
      res.flushHeaders()

      if (!upstream.body) {
        res.end()
        return
      }
      const nodeBody = Readable.fromWeb(upstream.body as unknown as Parameters<typeof Readable.fromWeb>[0])
      const destroyStream = () => { nodeBody.destroy(new Error('aborted')) }
      controller.signal.addEventListener('abort', destroyStream, { once: true })
      try {
        await pipeline(nodeBody, res)
      } finally {
        controller.signal.removeEventListener('abort', destroyStream)
      }
    } catch (error) {
      if (res.headersSent) {
        if (!res.destroyed) res.destroy()
        return
      }
      if (error instanceof BodyTooLarge) {
        await drainRequest(req)
        fail(res, 413)
        return
      }
      if (abortReason === 'timeout') fail(res, 504)
      else if (abortReason === 'revoked') fail(res, 401)
      else if (abortReason === 'downstream') { /* The downstream client is gone. */ }
      else if (error instanceof MarketFailure) fail(res, error.status)
      else fail(res, 502)
    } finally {
      clearTimeout(timer)
      if (previousSocketTimeout !== undefined && !req.socket.destroyed) req.socket.setTimeout(previousSocketTimeout)
      req.off('aborted', close)
      res.off('close', close)
      lease.active.delete(abortOperation)
    }
  }

  async function stop(): Promise<void> {
    stopped = true
    for (const lease of [...leases]) revokeLease(lease)
  }

  return { handle, createLease, stop }
}