import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apply as applyBotsHost, createBotsHost } from '../packages/pengbao-desktop-bots/index.js'
import { createDesktopBotsApi } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

function expectedOAuthClientId() {
  const configured = process.env.PENGBAO_OAUTH_CIMD_CLIENT_ID
  return typeof configured === 'string' && configured !== ''
    ? configured
    : 'https://pengbao.ecombus.net/oauth/client.json'
}

function expectedSettings(browser = { executablePath: '', headless: null }) {
  return {
    connectors: true,
    oauthClientId: expectedOAuthClientId(),
    browser
  }
}

async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'bots-runtime-config-'))
  roots.push(root)
  const host = createBotsHost({ root, botRoot: join(root, 'bot') })
  return { root, host }
}

function runtimeRequest(method, body, raw) {
  const init = { method }
  if (raw !== undefined) {
    init.headers = { 'content-type': 'application/json' }
    init.body = raw
  } else if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' }
    init.body = JSON.stringify(body)
  }
  return new Request('http://127.0.0.1/api/desktop-bots/runtime-config', init)
}

function expectNoStore(response) {
  expect(response.headers.get('cache-control')).toBe('no-store')
}

describe('desktop bots runtime config route', () => {
  it('returns main-process defaults without reading settings or secrets', async () => {
    const { host } = await setup()
    const response = await host.handlers.runtimeConfig()
    expectNoStore(response)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(expectedSettings())
  })

  it('persists validated browser settings atomically with mode 0600 and returns them on GET', async () => {
    const { root, host } = await setup()
    const settingsPath = join(root, 'settings.json')
    await expect(stat(settingsPath)).rejects.toMatchObject({ code: 'ENOENT' })

    const response = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {
      browser: { executablePath: CHROME, headless: false }
    }))
    expectNoStore(response)
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body).toEqual({
      settings: expectedSettings({ executablePath: CHROME, headless: false }),
      restartRequired: true
    })

    const stats = await stat(settingsPath)
    expect(stats.mode & 0o777).toBe(0o600)
    expect(JSON.parse(await readFile(settingsPath, 'utf8'))).toEqual({
      version: 1,
      browser: { executablePath: CHROME, headless: false }
    })

    const get = await host.handlers.runtimeConfig()
    expect(get.status).toBe(200)
    expect(await get.json()).toEqual(expectedSettings({ executablePath: CHROME, headless: false }))
  })

  it('rejects relative, control-character, traversal and oversized paths without touching disk', async () => {
    const { root, host } = await setup()
    const settingsPath = join(root, 'settings.json')
    const initial = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {
      browser: { executablePath: '/opt/chrome', headless: true }
    }))
    expect(initial.status).toBe(200)
    const before = await readFile(settingsPath, 'utf8')

    for (const executablePath of [
      'chrome',
      '/opt/chrome\n',
      '/opt/chrome\r',
      '/opt/chrome\u0000',
      '/opt/../chrome',
      `/opt/${'a'.repeat(1024)}`
    ]) {
      const response = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {
        browser: { executablePath, headless: false }
      }))
      expect(response.status).toBe(400)
      expectNoStore(response)
      expect(await response.json()).toMatchObject({ code: 'bot/invalid' })
      expect(await readFile(settingsPath, 'utf8')).toBe(before)
    }

    const badHeadless = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {
      browser: { executablePath: '/opt/chrome', headless: 'yes' }
    }))
    expect(badHeadless.status).toBe(400)
    expect(await badHeadless.json()).toMatchObject({ code: 'bot/invalid' })
    expect(await readFile(settingsPath, 'utf8')).toBe(before)
  })

  it('rejects malformed JSON and ignores unknown fields', async () => {
    const { root, host } = await setup()
    const settingsPath = join(root, 'settings.json')

    const invalid = await host.handlers.setRuntimeConfig(runtimeRequest('POST', undefined, '{ not json'))
    expect(invalid.status).toBe(400)
    expectNoStore(invalid)
    await expect(stat(settingsPath)).rejects.toMatchObject({ code: 'ENOENT' })

    const ignored = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {
      connectors: false,
      oauthClientId: 'https://evil.example/oauth/client.json',
      token: 'jwt-value',
      extra: true,
      browser: { executablePath: '/opt/chrome', headless: null, unknown: 'ignored' }
    }))
    expect(ignored.status).toBe(200)
    expect(await ignored.json()).toEqual({
      settings: expectedSettings({ executablePath: '/opt/chrome', headless: null }),
      restartRequired: true
    })
    expect(JSON.parse(await readFile(settingsPath, 'utf8'))).toEqual({
      version: 1,
      browser: { executablePath: '/opt/chrome', headless: null }
    })
    expect(await readFile(settingsPath, 'utf8')).not.toMatch(/evil\.example|jwt-value|connectors|unknown/)

    const empty = await host.handlers.setRuntimeConfig(runtimeRequest('POST', {}))
    expect(empty.status).toBe(200)
    expect(await empty.json()).toEqual({
      settings: expectedSettings({ executablePath: '/opt/chrome', headless: null }),
      restartRequired: true
    })
  })

  it('falls back to defaults for corrupt or unsafe settings.json and registers GET/POST routes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'bots-runtime-config-'))
    roots.push(root)
    const routes = new Map()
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
    const route = routes.get('/api/desktop-bots/runtime-config')
    expect(route).toBeDefined()
    expect(route.requestBody).toBe('buffered')
    expect([...route.methods].sort()).toEqual(['GET', 'POST'])

    const initial = await route.fetch(new Request('http://127.0.0.1/api/desktop-bots/runtime-config'))
    expect(initial.status).toBe(200)
    expect(await initial.json()).toEqual(expectedSettings())

    const saved = await route.fetch(runtimeRequest('POST', {
      browser: { executablePath: '/opt/chrome', headless: true }
    }))
    expect(saved.status).toBe(200)
    expect((await (await route.fetch(new Request('http://127.0.0.1/api/desktop-bots/runtime-config'))).json()))
      .toEqual(expectedSettings({ executablePath: '/opt/chrome', headless: true }))

    await writeFile(
      join(root, 'settings.json'),
      JSON.stringify({ browser: { executablePath: 'relative/chrome', headless: 'no' } }),
      'utf8'
    )
    const fallback = await route.fetch(new Request('http://127.0.0.1/api/desktop-bots/runtime-config'))
    expect(await fallback.json()).toEqual(expectedSettings())
  })

  it('exposes runtimeConfig and setRuntimeConfig through the desktop API', async () => {
    const calls = []
    const api = createDesktopBotsApi({
      fetchImpl: async (url, init) => {
        calls.push({ url, init })
        return Response.json({ stub: true })
      }
    })
    await expect(api.runtimeConfig()).resolves.toEqual({ stub: true })
    expect(calls[0].url).toBe('/api/desktop-bots/runtime-config')
    expect(calls[0].init).toMatchObject({ method: 'GET', credentials: 'same-origin', cache: 'no-store' })

    const patch = { browser: { executablePath: '/opt/chrome', headless: true } }
    await expect(api.setRuntimeConfig(patch)).resolves.toEqual({ stub: true })
    expect(calls[1].url).toBe('/api/desktop-bots/runtime-config')
    expect(calls[1].init.method).toBe('POST')
    expect(JSON.parse(calls[1].init.body)).toEqual(patch)
  })
})