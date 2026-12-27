import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { SpeechProvider } from '@deepseek-ai/dsh-experimental-speech-to-text/types'
import type { SynthesisProvider } from '@deepseek-ai/dsh-text-to-speech/types'
import { afterEach, describe, expect, it } from 'vitest'
import { registerDesktopSpeech } from '../../src/host/upstream-api'

type Recorded = { path: string, authorization: string | undefined, body: unknown, status: number, type: string, reply: Buffer }

const servers: Server[] = []
afterEach(async () => {
  await Promise.all(servers.splice(0).map(server => new Promise<void>(resolve => {
    server.close(() => resolve())
    server.closeAllConnections()
  })))
})

async function gateway(reply: { status?: number, type?: string, body: Buffer } = { type: 'application/json', body: Buffer.from('{"text":"你好"}') }) {
  const recorded: Recorded[] = []
  const server = createServer((req, res) => {
    const parts: Buffer[] = []
    req.on('data', chunk => { parts.push(Buffer.from(chunk)) })
    req.on('end', () => {
      const raw = Buffer.concat(parts).toString()
      recorded.push({ path: req.url ?? '', authorization: req.headers.authorization, status: reply.status ?? 200, type: reply.type ?? '', body: raw ? JSON.parse(raw) : undefined, reply: reply.body })
      res.writeHead(reply.status ?? 200, { 'content-type': reply.type ?? 'application/octet-stream' })
      res.end(reply.body)
    })
  })
  servers.push(server)
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('not listening')
  return { url: `http://127.0.0.1:${address.port}`, recorded }
}

/** Minimal stand-in for the Harness services: registration is observed, nothing else runs. */
function services() {
  const registered: { speech?: SpeechProvider, synthesis?: SynthesisProvider } = {}
  const ctx = {
    inject(names: string[], available: (scope: Record<string, unknown>) => void) {
      for (const name of names) {
        available({
          [name]: { register: (provider: SpeechProvider | SynthesisProvider) => {
            if (name === 'speechToText') registered.speech = provider as SpeechProvider
            else registered.synthesis = provider as SynthesisProvider
            return async () => {}
          } },
          effect: (start: () => unknown) => { start() }
        })
      }
    }
  } as unknown as Parameters<typeof registerDesktopSpeech>[0]
  return { registered, ctx }
}

describe('desktop speech providers', () => {
  it('register under the Pengbao id and call only the private speech lease', async () => {
    const target = await gateway()
    const { ctx, registered } = services()
    registerDesktopSpeech(ctx, { gatewayUrl: target.url, capabilityToken: 'speech-lease' })
    expect(registered.speech?.info).toMatchObject({ id: 'pengbao', location: 'cloud', languages: ['auto'] })
    expect(registered.synthesis?.info).toMatchObject({ id: 'pengbao', location: 'cloud', audio: { encoding: 'pcm-s16le', sampleRate: 24000 } })
    expect(registered.speech?.info.name).not.toMatch(/deepseek/iu)

    const transcript = await registered.speech?.transcribe({ audio: new Uint8Array(Buffer.alloc(3200 + 44)), language: 'auto' }, new AbortController().signal)
    expect(transcript).toMatchObject({ text: '你好', audioSeconds: 0.1 })
    expect(target.recorded).toHaveLength(1)
    expect(target.recorded[0]).toMatchObject({ path: '/v1/desktop/audio', authorization: 'Bearer speech-lease' })
    expect(Object.keys(target.recorded[0]?.body as object)).toEqual(['wav'])
    expect(JSON.stringify(target.recorded[0]?.body)).not.toContain('speech-lease')

    const pcm = Buffer.from([0, 1, 2, 3])
    const speaking = await gateway({ type: 'audio/mpeg', body: pcm })
    const second = services()
    registerDesktopSpeech(second.ctx, { gatewayUrl: speaking.url, capabilityToken: 'speech-lease' })
    expect(second.registered.synthesis?.info.voices).toEqual(['Pengbao AI'])
    const chunks: Uint8Array[] = []
    for await (const chunk of second.registered.synthesis?.synthesize({ text: '你好', voice: 'Pengbao AI' }, new AbortController().signal) ?? []) chunks.push(chunk)
    expect(Buffer.concat(chunks)).toEqual(pcm)
    expect(speaking.recorded[0]).toMatchObject({ path: '/v1/desktop/audio', authorization: 'Bearer speech-lease', body: { text: '你好' } })
  })

  it('fail without a transcript, with unusable audio, or when the lease is refused', async () => {
    const transcript = await registeredFor(await gateway({ body: Buffer.from('{"id":"no text"}') }))
    await expect(transcript.speech?.transcribe({ audio: new Uint8Array(Buffer.alloc(64)), language: 'auto' }, new AbortController().signal)).rejects.toThrow('Invalid transcript')
    for (const body of [Buffer.alloc(0), Buffer.from([1])]) {
      const refused = await registeredFor(await gateway({ body }))
      await expect(collect(refused.synthesis)).rejects.toThrow('Invalid speech')
    }
    for (const status of [401, 403, 429, 500]) {
      const failed = await registeredFor(await gateway({ status, type: 'application/json', body: Buffer.from('{"error":"private upstream detail"}') }))
      await expect(failed.speech?.transcribe({ audio: new Uint8Array(Buffer.alloc(64)), language: 'auto' }, new AbortController().signal)).rejects.toThrow(/^Pengbao speech unavailable$/u)
      await expect(collect(failed.synthesis)).rejects.toThrow(/^Pengbao speech unavailable$/u)
    }
  })
})

async function collect(provider?: SynthesisProvider): Promise<Uint8Array[]> {
  const chunks: Uint8Array[] = []
  for await (const chunk of provider?.synthesize({ text: '你好', voice: 'Pengbao AI' }, new AbortController().signal) ?? []) chunks.push(chunk)
  return chunks
}

async function registeredFor(target: { url: string }) {
  const { ctx, registered } = services()
  registerDesktopSpeech(ctx, { gatewayUrl: target.url, capabilityToken: 'speech-lease' })
  return registered
}
