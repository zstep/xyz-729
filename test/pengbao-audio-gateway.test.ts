import { createServer, request as httpRequest, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { websiteAudio } from '../src/main/enterprise/audio'
import { startPengbaoGateway, type PengbaoGateway, type PengbaoGatewayOptions } from '../src/main/enterprise/gateway'

const ORIGIN = 'https://pengbao.ecombus.net'
const WAV = Buffer.concat([
  Buffer.from('RIFF', 'ascii'), Buffer.from([36, 0, 0, 0]), Buffer.from('WAVEfmt ', 'ascii'),
  Buffer.alloc(24), Buffer.alloc(3200)
])

function upstream(handler: (req: IncomingMessage, res: ServerResponse) => void) {
  const server = createServer(handler)
  servers.push(server)
  return new Promise<string>(resolve => server.listen(0, '127.0.0.1', () => {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('not listening')
    resolve(`http://127.0.0.1:${address.port}`)
  }))
}

const servers: Server[] = []
const gateways: PengbaoGateway[] = []
afterEach(async () => {
  await Promise.all(gateways.splice(0).map(gateway => gateway.stop()))
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

function bodyOf(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const parts: Buffer[] = []
    req.on('data', chunk => { parts.push(Buffer.from(chunk)) })
    req.on('end', () => resolve(Buffer.concat(parts)))
    req.on('error', reject)
  })
}

function call(gateway: PengbaoGateway, token: string, body: string): Promise<{ status: number, body: Buffer, type: string | undefined }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(`${gateway.url}/v1/desktop/audio`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }
    }, res => {
      const parts: Buffer[] = []
      res.on('data', chunk => { parts.push(Buffer.from(chunk)) })
      res.on('end', () => resolve({
        status: res.statusCode ?? 0, body: Buffer.concat(parts), type: res.headers['content-type']
      }))
      res.on('error', reject)
    })
    req.on('error', reject)
    req.end(body)
  })
}

describe('website-configured speech', () => {
  it('sends recordings and text only to the website, which picks the model, voice and credentials', async () => {
    const seen: { path: string, authorization: string | undefined, body: string }[] = []
    const mp3 = Buffer.from('ID3 fixture speech')
    const local = await upstream((req, res) => {
      void bodyOf(req).then(raw => {
        seen.push({ path: req.url ?? '', authorization: req.headers.authorization, body: raw.toString('utf8') })
        if (req.url === '/api/config') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ audio: { stt: { engine: 'whisper-local' }, tts: { engine: 'openai', voice: 'local-tone' } } }))
        } else if (req.url === '/api/v1/audio/transcriptions') {
          expect(req.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/u)
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ text: '本机联调语音样例' }))
        } else {
          res.writeHead(200, { 'content-type': 'audio/mpeg' })
          res.end(mp3)
        }
      })
    })
    const fetcher: typeof fetch = (input, init) => {
      const request = new Request(input, init)
      // Native clients must not be treated as browsers; no cookie or model field travels with the request.
      expect(request.credentials).toBe('omit')
      expect(request.headers.has('origin')).toBe(false)
      expect(request.headers.has('cookie')).toBe(false)
      expect(request.headers.has('x-webui-client')).toBe(false)
      return fetch(request.url.replace(ORIGIN, local), request)
    }
    const speech = (input: unknown) => websiteAudio(input, 'account-jwt', new AbortController().signal, fetcher)

    await expect(speech({ wav: WAV.toString('base64') })).resolves.toEqual({ text: '本机联调语音样例' })
    const upload = seen.find(call => call.path === '/api/v1/audio/transcriptions')
    expect(upload?.authorization).toBe('Bearer account-jwt')
    expect(upload?.body).toContain('filename="recording.wav"')
    expect(upload?.body).toContain('Content-Type: audio/wav')

    const spoken = await speech({ text: '要读的文本' })
    expect(spoken).toEqual({ audio: mp3 })
    const tts = seen.find(call => call.path === '/api/v1/audio/speech')
    expect(JSON.parse(tts?.body ?? '{}')).toEqual({ input: '要读的文本', voice: 'local-tone' })
    expect(seen.map(call => call.path)).toEqual([
      '/api/v1/audio/transcriptions', '/api/config', '/api/v1/audio/speech'
    ])
  })

  it('refuses malformed input and does not fall back when the website has no voice', async () => {
    const paths: string[] = []
    let tts: Record<string, unknown> = { engine: 'openai', voice: 'local-tone' }
    let speechType = 'audio/mpeg'
    const local = await upstream((req, res) => {
      void bodyOf(req).then(raw => {
        paths.push(req.url ?? '')
        if (req.url === '/api/config') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ audio: { tts } }))
        } else {
          const form = raw.toString()
          if (form.includes('recording.wav')) {
            res.writeHead(200, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ id: 'no text field' }))
          } else {
            res.writeHead(200, { 'content-type': speechType })
            res.end(Buffer.from('fixture'))
          }
        }
      })
    })
    const fetcher: typeof fetch = (input, init) => {
      const request = new Request(input, init)
      return fetch(request.url.replace(ORIGIN, local), request)
    }
    const speech = (input: unknown) => websiteAudio(input, 'account-jwt', new AbortController().signal, fetcher)
    for (const invalid of [
      'not base64 object', { wav: Buffer.from('RIFFxxxxWAVE').toString('base64') }, { wav: Buffer.alloc(20).toString('base64') },
      { wav: WAV.toString('base64'), model: 'other' }, { wav: WAV.subarray(0, 4).toString('base64') + WAV.subarray(4).toString('base64'), text: 'x' },
      { text: ' ' }, { text: 'a'.repeat(4097) }, { text: 'hello', voice: 'custom' }
    ]) await expect(speech(invalid)).rejects.toThrow()
    // Malformed requests never leave the desktop.
    expect(paths).toEqual([])

    for (const missing of [{}, { engine: '', voice: 'v' }, { engine: 'e' }, { engine: 'e', voice: 5 }]) {
      tts = missing
      paths.length = 0
      await expect(speech({ text: 'hello' })).rejects.toThrow('Voice unavailable')
      expect(paths).toEqual(['/api/config'])
    }
    tts = { engine: 'openai', voice: 'v' }
    speechType = 'application/json'
    await expect(speech({ text: 'hello' })).rejects.toThrow('Invalid speech')
    speechType = 'audio/mpeg'
    const unavailable = await upstream((_req, res) => { res.writeHead(503); res.end() })
    const failing: typeof fetch = (input, init) => fetch(new Request(input, init).url.replace(ORIGIN, unavailable))
    await expect(websiteAudio({ text: 'hello' }, 'account-jwt', new AbortController().signal, failing)).rejects.toThrow('Audio service unavailable')
  })
})

describe('private desktop speech route', () => {
  const forward = (local: string, decode?: PengbaoGatewayOptions['decodeSpeech']) => ({
    fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      return fetch(request.url.replace(ORIGIN, local), request)
    }) satisfies PengbaoGatewayOptions['fetch'],
    ...(decode === undefined ? {} : { decodeSpeech: decode })
  })

  it('lets only a speech lease reach the website and returns text or workspace-decoded PCM', async () => {
    const mp3 = Buffer.from('ID3 fixture speech')
    const authorizations: (string | undefined)[] = []
    const local = await upstream((req, res) => {
      authorizations.push(req.headers.authorization)
      void bodyOf(req).then(raw => {
        if (req.url === '/api/config') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ audio: { tts: { engine: 'openai', voice: 'local-tone' } } }))
        } else if (req.url === '/api/v1/audio/transcriptions') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ text: '转写结果' }))
        } else {
          res.writeHead(200, { 'content-type': 'audio/mpeg' })
          res.end(mp3)
        }
      })
    })
    const decode = vi.fn(async (audio: Buffer) => Buffer.from([0, 0, 1, 0]))
    const gateway = await startPengbaoGateway({ jwt: 'account-jwt', ...forward(local, decode) })
    gateways.push(gateway)
    const lease = gateway.createAudioLease()

    const transcript = await call(gateway, lease.capabilityToken, JSON.stringify({ wav: WAV.toString('base64') }))
    expect(transcript).toMatchObject({ status: 200, type: 'application/json' })
    expect(JSON.parse(transcript.body.toString())).toEqual({ text: '转写结果' })

    const spoken = await call(gateway, lease.capabilityToken, JSON.stringify({ text: '朗读' }))
    expect(spoken.status).toBe(200)
    expect(spoken.type).toBe('application/octet-stream')
    expect(spoken.body).toEqual(Buffer.from([0, 0, 1, 0]))
    expect(decode).toHaveBeenCalledExactlyOnceWith(mp3)
    expect(authorizations).toEqual(['Bearer account-jwt', 'Bearer account-jwt', 'Bearer account-jwt'])
    expect(authorizations.join()).not.toContain(lease.capabilityToken)

    // A speech lease carries no chat, model or image capability, and no other credential reaches this route.
    for (const path of ['/v1/chat/completions', '/v1/models', '/v1/images/generations']) {
      const result = await new Promise<{ status: number }>((resolve, reject) => {
        const req = httpRequest(`${gateway.url}${path}`, {
          method: path === '/v1/models' ? 'GET' : 'POST', headers: { Authorization: `Bearer ${lease.capabilityToken}` }
        }, res => { res.resume(); res.on('end', () => resolve({ status: res.statusCode ?? 0 })); res.on('error', reject) })
        req.on('error', reject)
        req.end('{}')
      })
      expect(result.status).toBeGreaterThanOrEqual(401)
    }
    const other = await new Promise<{ status: number }>((resolve, reject) => {
      const req = httpRequest(`${gateway.url}/v1/desktop/audio`, {
        method: 'POST', headers: { Authorization: `Bearer ${gateway.capabilityToken}` }
      }, res => { res.resume(); res.on('end', () => resolve({ status: res.statusCode ?? 0 })); res.on('error', reject) })
      req.on('error', reject)
      req.end('{}')
    })
    expect(other.status).toBe(404)
    expect(authorizations).toHaveLength(3)

    lease.revoke()
    expect((await call(gateway, lease.capabilityToken, JSON.stringify({ text: '朗读' }))).status).toBe(401)
  })

  it('fails closed when speech cannot be decoded or the website rejects the request', async () => {
    const local = await upstream((req, res) => {
      void bodyOf(req).then(raw => {
        if (req.url === '/api/config') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ audio: { tts: { engine: 'openai', voice: 'local-tone' } } }))
        } else {
          res.writeHead(req.url === '/api/v1/audio/transcriptions' ? 403 : 200, {
            'content-type': req.url === '/api/v1/audio/transcriptions' ? 'application/json' : 'audio/mpeg'
          })
          res.end(req.url === '/api/v1/audio/transcriptions' ? '{"detail":"forbidden"}' : Buffer.from('fixture'))
        }
      })
    })
    const gateway = await startPengbaoGateway({ jwt: 'account-jwt', ...forward(local) })
    gateways.push(gateway)
    const lease = gateway.createAudioLease()
    const denied = await call(gateway, lease.capabilityToken, JSON.stringify({ wav: WAV.toString('base64') }))
    expect(denied.status).toBeGreaterThanOrEqual(400)
    expect(denied.body.toString()).not.toContain('forbidden')
    const undecoded = await call(gateway, lease.capabilityToken, JSON.stringify({ text: '朗读' }))
    expect(undecoded.status).toBe(503)
    expect(undecoded.body.toString()).not.toMatch(/fixture|account-jwt/u)
    const malformed = await call(gateway, lease.capabilityToken, JSON.stringify({ text: '朗读', model: 'other' }))
    expect(malformed.status).toBeGreaterThanOrEqual(400)
    const oversized = await call(gateway, lease.capabilityToken, JSON.stringify({ wav: 'A'.repeat(14 * 1024 * 1024 + 4096) }))
    expect(oversized.status).toBe(413)
  })
})
