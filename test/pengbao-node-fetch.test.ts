import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { afterEach, describe, expect, it } from 'vitest'
import { nodeHttpFetch } from '../src/main/enterprise/node-http-fetch'

const servers: ReturnType<typeof createServer>[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

async function listen(handler: (req: IncomingMessage, res: ServerResponse) => void): Promise<string> {
  const server = createServer(handler)
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('not listening')
  return `http://127.0.0.1:${address.port}`
}

describe('nodeHttpFetch', () => {
  it('sends auth POSTs without browser fetch metadata and returns JSON responses', async () => {
    let seen: Record<string, string | string[] | undefined> = {}
    let seenBody = ''
    const base = await listen((req, res) => {
      seen = req.headers
      req.on('data', chunk => { seenBody += String(chunk) })
      req.on('end', () => {
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify({ token: 'jwt', method: req.method, path: req.url }))
      })
    })
    const response = await nodeHttpFetch(`${base}/api/v1/auths/signin`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: 'fixture@example.test', password: 'fixture' }), redirect: 'error'
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ token: 'jwt', method: 'POST', path: '/api/v1/auths/signin' })
    expect(seen['sec-fetch-mode']).toBeUndefined()
    expect(seen['sec-fetch-site']).toBeUndefined()
    expect(seen.origin).toBeUndefined()
    expect(seen['content-type']).toBe('application/json')
    expect(seen.accept).toBe('application/json')
    expect(seen['accept-encoding']).toBe('identity')
    expect(JSON.parse(seenBody)).toEqual({ email: 'fixture@example.test', password: 'fixture' })
  })

  it('rejects redirects and aborts in-flight requests with the signal reason', async () => {
    const base = await listen((req, res) => {
      if (req.url === '/redirect') { res.statusCode = 302; res.setHeader('location', '/elsewhere'); res.end(); return }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.write('{"partial":')
    })
    await expect(nodeHttpFetch(`${base}/redirect`, { redirect: 'error' })).rejects.toThrow('Unexpected redirect')
    const controller = new AbortController()
    const reason = new DOMException('cancelled', 'AbortError')
    const pending = nodeHttpFetch(`${base}/slow`, { signal: controller.signal })
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    const preAborted = new AbortController()
    preAborted.abort(reason)
    await expect(nodeHttpFetch(`${base}/slow`, { signal: preAborted.signal })).rejects.toBe(reason)
  })
})