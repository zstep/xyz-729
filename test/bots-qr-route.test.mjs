import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply as applyBotsHost, createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const PAIRING_URI = 'dsbot://pair?v=1&server=wss%3A%2F%2Frelay.example%2Fv1%2Flink&host=h&key=k&code=c&name=n'

async function setup(deps = {}) {
  const root = await mkdtemp(join(tmpdir(), 'bots-qr-route-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    marketBaseUrl: 'http://127.0.0.1:4000/desktop-bots/',
    marketToken: 't'.repeat(40)
  }, deps)
  return { root, host }
}

function qrRequest(body, method = 'POST') {
  return new Request('http://x/api/desktop-bots/qr', {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
}

describe('desktop bots qr route', () => {
  it('renders a pairing URI as an SVG QR code', async () => {
    const { host } = await setup()
    const response = await host.handlers.qr(qrRequest({ text: PAIRING_URI }))
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(response.headers.get('cache-control')).toBe('no-store')
    const payload = await response.json()
    expect(typeof payload.svg).toBe('string')
    expect(payload.svg.startsWith('<svg')).toBe(true)
    expect(payload.svg.length).toBeGreaterThan(100)
  })

  it('uses the configured qr renderer options', async () => {
    const qrToString = vi.fn(async () => `<svg>${'x'.repeat(120)}</svg>`)
    const { host } = await setup({ qrToString })
    const response = await host.handlers.qr(qrRequest({ text: PAIRING_URI }))
    expect(response.status).toBe(200)
    expect(qrToString).toHaveBeenCalledWith(PAIRING_URI, {
      type: 'svg',
      margin: 1,
      width: 320,
      errorCorrectionLevel: 'M'
    })
    expect((await response.json()).svg.startsWith('<svg')).toBe(true)
  })

  it.each([
    ['non pairing scheme', { text: 'https://evil.example' }],
    ['newline payload', { text: 'dsbot://pair?x\nevil' }],
    ['carriage return payload', { text: 'dsbot://pair?x\revil' }],
    ['too long payload', { text: `dsbot://pair?${'a'.repeat(4097)}` }],
    ['empty payload', { text: '' }],
    ['non string text', { text: 42 }],
    ['missing text', {}],
    ['array body', ['dsbot://pair?x']]
  ])('rejects %s with bot/invalid', async (_label, body) => {
    const { host } = await setup()
    const response = await host.handlers.qr(qrRequest(body))
    expect(response.status).toBe(400)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ error: 'Invalid pairing URI', code: 'bot/invalid' })
  })

  it('rejects a request without a body as bot/invalid', async () => {
    const { host } = await setup()
    const response = await host.handlers.qr(new Request('http://x/api/desktop-bots/qr', { method: 'POST' }))
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: 'Invalid pairing URI', code: 'bot/invalid' })
  })

  it('registers POST-only route with buffered body', () => {
    const routes = new Map()
    const root = join(tmpdir(), 'bots-qr-routes-unused')
    const ctx = {
      logger: { warn: vi.fn() },
      effect: fn => fn(),
      inject: (_deps, callback) => callback({ effect: fn => fn(), pluginManager: undefined }),
      connection: {
        fetch: {
          register: route => {
            expect(routes.has(route.path), route.path).toBe(false)
            routes.set(route.path, route)
          }
        }
      }
    }
    applyBotsHost(ctx, { root, botRoot: join(root, 'bot') })
    const route = routes.get('/api/desktop-bots/qr')
    expect(route).toBeTruthy()
    expect([...route.methods]).toEqual(['POST'])
    expect(route.requestBody).toBe('buffered')
  })
})
