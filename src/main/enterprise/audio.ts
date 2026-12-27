import { PENGBAO_PRODUCT } from './config'

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Invalid audio data')
  return value as Record<string, unknown>
}

async function read(response: Response, limit: number): Promise<Buffer> {
  if (!response.ok || !response.body || response.redirected) {
    await response.body?.cancel()
    throw new Error('Audio service unavailable')
  }
  const chunks: Buffer[] = []
  let total = 0
  const reader = response.body.getReader()
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) return Buffer.concat(chunks)
      total += part.value.length
      if (total > limit) throw new Error('Audio response too large')
      chunks.push(Buffer.from(part.value))
    }
  } finally {
    await reader.cancel()
  }
}

/** Fixed first-party routes. Only the website chooses models, voice and provider credentials. */
export async function websiteAudio(
  input: unknown, jwt: string, signal: AbortSignal, fetcher: typeof fetch
): Promise<{ text: string } | { audio: Buffer }> {
  const request = record(input)
  const call = (path: string, body?: string | FormData) => fetcher(PENGBAO_PRODUCT.serverUrl + path, {
    method: body === undefined ? 'GET' : 'POST', redirect: 'error', credentials: 'omit', signal, body,
    headers: { authorization: 'Bearer ' + jwt, ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}) }
  })
  if (typeof request.wav === 'string' && Object.keys(request).length === 1) {
    const audio = Buffer.from(request.wav, 'base64')
    if (audio.length < 44 || audio.length > 10 * 1024 * 1024 ||
      audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') {
      throw new Error('Invalid recording')
    }
    const form = new FormData()
    form.append('file', new Blob([audio], { type: 'audio/wav' }), 'recording.wav')
    const result = await read(await call('/api/v1/audio/transcriptions', form), 1024 * 1024)
    const { text } = record(JSON.parse(result.toString()))
    if (typeof text !== 'string') throw new Error('Invalid transcript')
    return { text }
  }
  if (typeof request.text !== 'string' || !request.text.trim() || request.text.length > 4096 ||
    Object.keys(request).length !== 1) throw new Error('Invalid speech request')
  const config = record(JSON.parse((await read(await call('/api/config'), 2 * 1024 * 1024)).toString()))
  const { engine, voice } = record(record(config.audio).tts)
  if (typeof engine !== 'string' || !engine || typeof voice !== 'string' || !voice) throw new Error('Voice unavailable')
  const response = await call('/api/v1/audio/speech', JSON.stringify({ input: request.text, voice }))
  const audio = await read(response, 8 * 1024 * 1024)
  if (!audio.length || !response.headers.get('content-type')?.startsWith('audio/')) throw new Error('Invalid speech')
  return { audio }
}
