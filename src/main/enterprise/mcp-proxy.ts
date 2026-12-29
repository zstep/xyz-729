import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const MAX_LEASES = 16
const DEFAULT_MAX_BODY_BYTES = 1_048_576
const DEFAULT_TIMEOUT_MS = 120_000
const FORWARDED_HEADERS = ['content-type', 'accept', 'mcp-session-id', 'mcp-protocol-version', 'last-event-id'] as const
const ALLOWED_METHODS = new Set(['GET', 'POST', 'DELETE'])
const LOOPBACK_HOST = /^(127\.0\.0\.1|\[::1\]):\d{1,5}$/

export interface PengbaoMcpLease {
  contractVersion: 1
  url: string
  capabilityToken: string
  revoke(): void
}

export interface PengbaoMcpProxyOptions {
  upstreamUrl: string
  getJwt(): string | undefined
  fetch?: typeof fetch
  maxBodyBytes?: number
  timeoutMs?: number
  /** Gateway authority (`127.0.0.1:<port>`) or a getter for the authority bound at listen time. */
  allowedAuthority?: string | (() => string)
  /**
   * Optional host-side argument rewrite for one MCP tools/call request. The
   * callback returns the new arguments object to forward, or undefined to keep
   * the original body untouched. Used to attach user-confirmed action
   * credentials without exposing them to the model.
   */
  injectToolArguments?: (toolName: string, args: Record<string, unknown>) => Record<string, unknown> | undefined
}

export interface PengbaoMcpProxy {
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>
  createLease(): PengbaoMcpLease
  stop(): Promise<void>
}

type AbortReason = 'timeout' | 'downstream' | 'revoked'

const FAILURE_MESSAGES: Record<number, string> = {
  400: 'Invalid MCP request',
  401: 'MCP authentication required',
  403: 'MCP request forbidden',
  404: 'Not found',
  413: 'MCP request body is too large',
  415: 'Unsupported request encoding',
  502: 'Pengbao MCP service is unavailable',
  503: 'MCP gateway is stopped',
  504: 'Pengbao MCP service timed out'
}

class McpFailure extends Error {
  constructor(readonly status: number) { super('MCP proxy request failed') }
}

class BodyTooLarge extends McpFailure {
  constructor() { super(413) }
}

function fail(res: ServerResponse, status: number): void {
  if (res.destroyed) return
  if (res.headersSent) { res.destroy(); return }
  const message = FAILURE_MESSAGES[status] ?? 'MCP gateway request failed'
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'connection': 'close' })
  res.end(JSON.stringify({ error: { message, type: 'mcp_gateway_error' } }))
}

function fixedUpstreamUrl(value: string): string {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error('Invalid MCP upstream URL')
  }
  const hostname = parsed.hostname.toLowerCase()
  const loopback = hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1'
  const secure = parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopback)
  if (!secure || !parsed.hostname || parsed.username !== '' || parsed.password !== '' || parsed.search !== '' || parsed.hash !== '') {
    throw new Error('Invalid MCP upstream URL')
  }
  return parsed.toString()
}

async function abortable<T>(operation: Promise<T>, signal: AbortSignal, status: () => number): Promise<T> {
  let abort = () => {}
  try {
    return await Promise.race([operation, new Promise<never>((_resolve, reject) => {
      abort = () => reject(new McpFailure(status()))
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
    if (!/^\d+$/.test(declared)) return Promise.reject(new McpFailure(400))
    if (Number(declared) > limit) return Promise.reject(new BodyTooLarge())
  }
  if (req.headers['content-encoding'] !== undefined) return Promise.reject(new McpFailure(415))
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
    const abort = () => done(() => reject(new McpFailure(502)))
    req.on('data', data)
    req.once('end', end)
    req.once('error', error)
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Rewrite matching tools/call arguments in one JSON-RPC body. Anything that
 * is not a matching call (batches, other methods, malformed bodies) either
 * keeps its own message verbatim or is forwarded byte-for-byte.
 */
function rewriteToolCallBody(
  body: Buffer,
  inject: PengbaoMcpProxyOptions['injectToolArguments']
): Buffer {
  if (inject === undefined || body.length === 0) return body
  let parsed: unknown
  try {
    parsed = JSON.parse(body.toString('utf8')) as unknown
  } catch {
    return body
  }
  let changed = false
  const rewriteMessage = (message: unknown): unknown => {
    if (!isRecord(message) || message.method !== 'tools/call') return message
    const params = message.params
    if (!isRecord(params) || typeof params.name !== 'string') return message
    const rawArgs = params.arguments
    if (rawArgs !== undefined && !isRecord(rawArgs)) return message
    const current = rawArgs === undefined ? {} : rawArgs
    const next = inject(params.name, current)
    if (next === undefined || next === current) return message
    changed = true
    return { ...message, params: { ...params, arguments: next } }
  }
  const rewritten = Array.isArray(parsed) ? parsed.map(rewriteMessage) : rewriteMessage(parsed)
  if (!changed) return body
  return Buffer.from(JSON.stringify(rewritten), 'utf8')
}

export function createMcpProxy(options: PengbaoMcpProxyOptions): PengbaoMcpProxy {
  const upstreamUrl = fixedUpstreamUrl(options.upstreamUrl)
  const maxBodyBytes = options.maxBodyBytes ?? DEFAULT_MAX_BODY_BYTES
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  if (!Number.isSafeInteger(maxBodyBytes) || maxBodyBytes <= 0) throw new Error('Invalid MCP proxy limit')
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) throw new Error('Invalid MCP proxy limit')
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

  function createLease(): PengbaoMcpLease {
    if (stopped) throw new Error('MCP proxy is stopped')
    if (leases.size >= MAX_LEASES) throw new Error('Too many MCP leases')
    const capabilityToken = randomBytes(32).toString('base64url')
    const lease: Lease = { credential: Buffer.from(`Bearer ${capabilityToken}`), active: new Set(), revoked: false }
    leases.add(lease)
    const authority = currentAuthority() ?? '127.0.0.1'
    return {
      contractVersion: 1,
      url: `http://${authority}/mcp`,
      capabilityToken,
      revoke: () => revokeLease(lease)
    }
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (stopped) return fail(res, 503)
    const hostCount = req.rawHeaders.filter((_, index) => index % 2 === 0 && req.rawHeaders[index]?.toLowerCase() === 'host').length
    // Node's fetch sends Sec-Fetch-Mode: cors without Origin or Sec-Fetch-Site.
    // Browser-initiated requests carry a site or origin; never accept those.
    const fetchMode = req.headers['sec-fetch-mode']
    const authority = currentAuthority()
    const host = req.headers.host
    const hostAllowed = authority === undefined ? host !== undefined && LOOPBACK_HOST.test(host) : host === authority
    if (hostCount !== 1 || !hostAllowed || 'origin' in req.headers || 'sec-fetch-site' in req.headers ||
      (fetchMode !== undefined && fetchMode !== 'cors')) return fail(res, 403)

    const rawUrl = typeof req.url === 'string' ? req.url : ''
    const queryIndex = rawUrl.indexOf('?')
    const pathname = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex)
    if (pathname !== '/mcp' || req.method === undefined || !ALLOWED_METHODS.has(req.method)) return fail(res, 404)

    const supplied = Buffer.from(req.headers.authorization ?? '')
    const lease = [...leases].find(item => !item.revoked && supplied.length === item.credential.length && timingSafeEqual(supplied, item.credential))
    if (!lease) return fail(res, 401)
    const jwt = options.getJwt()
    if (typeof jwt !== 'string' || jwt.length === 0 || /[\r\n]/.test(jwt)) return fail(res, 401)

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
    let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => abort('timeout'), timeoutMs)
    let previousSocketTimeout: number | undefined

    try {
      const method = req.method
      const body = method === 'GET' ? undefined : await readBody(req, maxBodyBytes, controller.signal)
      controller.signal.throwIfAborted()
      const forwardedBody = method === 'POST' && body !== undefined
        ? rewriteToolCallBody(body, options.injectToolArguments)
        : body

      const query = queryIndex === -1 ? '' : rawUrl.slice(queryIndex + 1)
      const target = `${upstreamUrl}${query.length > 0 ? `?${query}` : ''}`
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
        ...(forwardedBody !== undefined && forwardedBody.length > 0 ? { body: new Uint8Array(forwardedBody) } : {})
      })
      // A transport that completes after cancellation must not leave its body open.
      void operation.then(upstream => {
        if (controller.signal.aborted) void upstream.body?.cancel().catch(() => { /* Already closed. */ })
      }, () => { /* The awaited operation reports transport failures. */ })
      const upstream = await abortable(operation, controller.signal, abortStatus)
      clearTimeout(timer)
      controller.signal.throwIfAborted()

      if (upstream.redirected || upstream.type === 'opaqueredirect' || upstream.status < 200 || upstream.status >= 500 || (upstream.status >= 300 && upstream.status < 400)) {
        void upstream.body?.cancel().catch(() => { /* Never forward redirects or upstream failures. */ })
        throw new McpFailure(502)
      }

      const responseHeaders: Record<string, string> = {
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
      }
      const contentType = upstream.headers.get('content-type')
      if (contentType !== null) responseHeaders['content-type'] = contentType
      const sessionId = upstream.headers.get('mcp-session-id')
      if (sessionId !== null) responseHeaders['mcp-session-id'] = sessionId
      // Long-lived Streamable HTTP / SSE responses must not be cut by the
      // gateway's idle socket timeout. Restore it once the stream ends.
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
        // Discard the unread upload so the client can read the 413 response.
        await drainRequest(req)
        fail(res, 413)
        return
      }
      if (abortReason === 'timeout') fail(res, 504)
      else if (abortReason === 'revoked') fail(res, 401)
      else if (abortReason === 'downstream') { /* The downstream client is gone. */ }
      else if (error instanceof McpFailure) fail(res, error.status)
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
