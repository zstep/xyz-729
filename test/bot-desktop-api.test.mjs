import { describe, expect, it, vi } from 'vitest'
import { BotsApiError, createDesktopBotsApi } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'

describe('desktop bots api qr', () => {
  it('posts the pairing text to the qr route and returns the svg', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url, init, body: init.body === undefined ? undefined : JSON.parse(init.body) })
      return { ok: true, status: 200, json: async () => ({ svg: '<svg>qr</svg>' }) }
    })
    const api = createDesktopBotsApi({ fetchImpl })
    const text = 'dsbot://pair?v=1&server=wss%3A%2F%2Frelay.example%2Fv1%2Flink'
    await expect(api.qr(text)).resolves.toEqual({ svg: '<svg>qr</svg>' })
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/desktop-bots/qr')
    expect(calls[0].init.method).toBe('POST')
    expect(calls[0].init.credentials).toBe('same-origin')
    expect(calls[0].init.cache).toBe('no-store')
    expect(calls[0].init.headers).toMatchObject({ 'content-type': 'application/json' })
    expect(calls[0].body).toEqual({ text })
  })

  it('throws BotsApiError with status and code on non-2xx responses', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: 'Invalid pairing URI', code: 'bot/invalid' })
    }))
    const api = createDesktopBotsApi({ fetchImpl })
    await expect(api.qr('https://evil.example')).rejects.toMatchObject({
      name: 'BotsApiError',
      status: 400,
      message: 'Invalid pairing URI',
      code: 'bot/invalid'
    })
    const error = await api.qr('https://evil.example').catch(caught => caught)
    expect(error).toBeInstanceOf(BotsApiError)
  })
})
