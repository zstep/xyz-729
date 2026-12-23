import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import { forwardWebRequest } from '../src/main/shell/window/web-document'

type Handler = (request: IncomingMessage, response: ServerResponse) => void

async function withServer(handler: Handler, run: (baseUrl: string) => Promise<void>): Promise<void> {
  const server = createServer(handler)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  try {
    await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
}

describe('forwardWebRequest streaming', () => {
  it('streams SSE frames before the upstream response ends without content-length headers', async () => {
    let upstreamEnded = false
    await withServer((request, response) => {
      if (request.url !== '/api/bot/feed') {
        response.writeHead(404).end()
        return
      }
      response.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-cache',
        connection: 'keep-alive'
      })
      response.write('event: hello\ndata: {}\n\n')
      setTimeout(() => {
        upstreamEnded = true
        response.write('event: revision\ndata: {"revision":1}\n\n')
        response.end()
      }, 200)
    }, async baseUrl => {
      const response = await forwardWebRequest(
        new Request('dsh-app://app/api/bot/feed', { headers: { accept: 'text/event-stream' } }),
        baseUrl,
        'k=v'
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('text/event-stream')
      expect(response.headers.get('content-length')).toBeNull()
      expect(response.headers.get('content-encoding')).toBeNull()
      expect(response.body).not.toBeNull()

      const reader = response.body!.getReader()
      const decoder = new TextDecoder()
      const first = await reader.read()
      expect(first.done).toBe(false)
      const firstText = decoder.decode(first.value, { stream: true })
      expect(firstText).toContain('event: hello')
      expect(upstreamEnded).toBe(false)

      let rest = ''
      while (true) {
        const next = await reader.read()
        if (next.done) break
        rest += decoder.decode(next.value, { stream: true })
      }
      rest += decoder.decode()
      expect(rest).toContain('event: revision')
    })
  })

  it('forwards a 2 MiB JSON response byte for byte without a content-length header', async () => {
    const body = JSON.stringify({ data: 'x'.repeat(2 * 1024 * 1024) })
    await withServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(body)
    }, async baseUrl => {
      const response = await forwardWebRequest(
        new Request('dsh-app://app/api/desktop-bots/download', { method: 'POST' }),
        baseUrl,
        'k=v'
      )
      expect(response.status).toBe(200)
      expect(response.headers.get('content-length')).toBeNull()
      expect(response.headers.get('content-encoding')).toBeNull()
      const received = Buffer.from(await response.arrayBuffer())
      expect(received.byteLength).toBe(Buffer.byteLength(body))
      expect(received.equals(Buffer.from(body))).toBe(true)
    })
  })

  it('rejects a foreign origin before contacting the host', async () => {
    let hits = 0
    await withServer((_request, response) => {
      hits += 1
      response.writeHead(200).end('nope')
    }, async baseUrl => {
      const foreign = await forwardWebRequest(
        new Request('dsh-app://app/api/bot/feed', { headers: { origin: 'https://evil.example' } }),
        baseUrl,
        'k=v'
      )
      expect(foreign.status).toBe(403)
      const opaque = await forwardWebRequest(
        new Request('dsh-app://app/api/bot/feed', { headers: { origin: 'null' } }),
        baseUrl,
        'k=v'
      )
      expect(opaque.status).toBe(403)
      expect(hits).toBe(0)
    })
  })
})