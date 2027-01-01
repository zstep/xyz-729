import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { applyEntryPatches } from '@deepseek-ai/cordis-plugin-include'
import { afterEach, describe, expect, it } from 'vitest'
import {
  BOT_RUNTIME_OVERLAY_NAME,
  defaultBotRuntimeSettings,
  pengbaoBotRuntimeOverlayText,
  preparePengbaoBotRuntimeOverlay,
  readBotRuntimeSettings,
  removePengbaoBotRuntimeOverlay
} from '../src/main/enterprise/bot-runtime-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

async function tempHome(): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), 'pengbao-bot-runtime-'))
  dirs.push(home)
  return home
}

describe('Pengbao bot runtime overlay', () => {
  it('composes the bot runtime patch with connectors and the default OAuth client id', () => {
    const settings = defaultBotRuntimeSettings({})
    expect(settings).toEqual({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      browser: { executablePath: '', headless: null }
    })
    const text = pengbaoBotRuntimeOverlayText(settings)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    expect(text).toContain('id: pengbao-desktop-bot-host')
    expect(text).toContain('codeMode:\n      enabled: false')
    expect(text).toContain('browser: false')
    expect(text).toContain('browserPlugin: \'bot-browser\'')
    expect(text).not.toContain('browserHeadless')
    expect(text).not.toContain('browserExecutablePath')
    expect(text).toContain('enabled: true')
    expect(text).toContain('connectors: true')
    expect(text).toContain("oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json'")
    expect(text).toContain("dataApprovalUrl: 'https://data.ecombus.net/report-approvals'")
    expect(text).not.toMatch(/jwt|bearer|token/i)

    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches).toHaveLength(1)
    expect(patches[0]).toEqual({
      id: 'pengbao-desktop-bot-host',
      config: {
        codeMode: { enabled: false },
        browser: false,
        browserPlugin: 'bot-browser',
        pengbao: {
          enabled: true,
          connectors: true,
          oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
          dataApprovalUrl: 'https://data.ecombus.net/report-approvals'
        }
      }
    })

    // The overlay replaces the whole config of the desktop host wrapper row.
    const wrapperRow = {
      id: 'pengbao-desktop-bot-host',
      name: 'pengbao-desktop-bot-host',
      config: { codeMode: { enabled: false }, pengbao: { enabled: true, connectors: true } }
    }
    const tree = applyEntryPatches([], [{ insert: [wrapperRow] }] as any, () => {}).data as any[]
    const merged = applyEntryPatches(tree, patches as any, () => {}).data as any[]
    expect(merged).toHaveLength(1)
    expect(merged[0].name).toBe('pengbao-desktop-bot-host')
    expect(merged[0].config).toEqual(patches[0].config)
  })

  it('carries the loopback work-team bridge lease without exposing the account JWT', () => {
    const token = 'b'.repeat(43)
    const text = pengbaoBotRuntimeOverlayText({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      bridge: { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token }
    })
    expect(text).toContain("baseUrl: 'http://127.0.0.1:43129/bot-bridge'")
    expect(text).toContain(`token: '${token}'`)
    expect(text).not.toMatch(/jwt|bearer/i)
    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches[0].config.bridge).toEqual({ baseUrl: 'http://127.0.0.1:43129/bot-bridge', token })
  })

  it('rejects non-loopback bridge URLs and short bridge tokens', () => {
    for (const bridge of [
      { baseUrl: 'https://evil.example/bot-bridge', token: 'b'.repeat(43) },
      { baseUrl: 'http://127.0.0.1:4000/other', token: 'b'.repeat(43) },
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge', token: 'short' },
      { baseUrl: 'http://127.0.0.1:43129/bot-bridge\n- id: evil', token: 'b'.repeat(43) }
    ]) {
      expect(() => pengbaoBotRuntimeOverlayText({
        connectors: true,
        oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
        bridge
      })).toThrow()
    }
  })

  it('accepts an env OAuth client id and loopback http client ids', () => {
    expect(defaultBotRuntimeSettings({ PENGBAO_OAUTH_CIMD_CLIENT_ID: 'https://login.example/client.json' }).oauthClientId)
      .toBe('https://login.example/client.json')
    expect(() => pengbaoBotRuntimeOverlayText({
      connectors: true,
      oauthClientId: 'http://127.0.0.1:8080/oauth/client.json'
    })).not.toThrow()
  })

  it('rejects unsafe OAuth client ids and non-boolean connectors', () => {
    for (const oauthClientId of [
      'https://pengbao.ecombus.net/oauth/client.json\n- id: evil',
      'https://pengbao.ecombus.net/oauth/client.json ',
      'https://pengbao.ecombus.net/oauth client.json',
      'javascript:alert(1)',
      'http://evil.example/client.json',
      'https://dsbot.app/oauth/client.json',
      'https://DSBOT.app/oauth/client.json',
      'https://api.dsbot.app/oauth/client.json',
      '',
      'https://pengbao.ecombus.net/\u0000'
    ]) {
      expect(() => pengbaoBotRuntimeOverlayText({ connectors: true, oauthClientId })).toThrow()
    }
    for (const connectors of ['true', 1, null, undefined]) {
      expect(() => pengbaoBotRuntimeOverlayText({ connectors, oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json' } as any)).toThrow()
    }
  })

  it('writes a mode 0600 overlay atomically and is idempotent', async () => {
    const home = await tempHome()
    const settings = defaultBotRuntimeSettings({})
    const path = await preparePengbaoBotRuntimeOverlay(home, settings)
    expect(path).toBe(join(home, BOT_RUNTIME_OVERLAY_NAME))
    expect(BOT_RUNTIME_OVERLAY_NAME).toBe('pengbao-bot-runtime.patch.yml')
    expect(await readFile(path, 'utf8')).toBe(pengbaoBotRuntimeOverlayText(settings))
    expect((await stat(path)).mode & 0o777).toBe(0o600)

    const before = await stat(path)
    const old = new Date(Date.now() - 60_000)
    await utimes(path, old, old)
    expect(await preparePengbaoBotRuntimeOverlay(home, settings)).toBe(path)
    expect(await readFile(path, 'utf8')).toBe(pengbaoBotRuntimeOverlayText(settings))
    const after = await stat(path)
    expect(after.mtimeMs).toBeLessThan(before.mtimeMs)
  })

  it('removes the overlay and is idempotent when missing', async () => {
    const home = await tempHome()
    const path = await preparePengbaoBotRuntimeOverlay(home, defaultBotRuntimeSettings({}))
    await removePengbaoBotRuntimeOverlay(home)
    await expect(stat(path)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoBotRuntimeOverlay(home)).resolves.toBeUndefined()
  })

  it('reads only browser settings from settings.json and falls back to defaults', async () => {
    const home = await tempHome()
    expect(await readBotRuntimeSettings(home, {})).toEqual(defaultBotRuntimeSettings({}))

    const botsDir = join(home, 'desktop-bots')
    await mkdir(botsDir, { recursive: true })
    const settingsPath = join(botsDir, 'settings.json')
    await writeFile(settingsPath, JSON.stringify({
      browser: {
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        headless: false
      },
      connectors: false,
      oauthClientId: 'https://evil.example/oauth/client.json',
      token: 'jwt-value',
      jwt: 'jwt-value'
    }), 'utf8')
    const loaded = await readBotRuntimeSettings(home, {})
    expect(loaded).toEqual({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      browser: {
        executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        headless: false
      }
    })
    expect(pengbaoBotRuntimeOverlayText(loaded)).not.toMatch(/evil\.example|jwt-value/)

    await writeFile(settingsPath, '{ not json', 'utf8')
    expect(await readBotRuntimeSettings(home, { PENGBAO_OAUTH_CIMD_CLIENT_ID: 'https://login.example/client.json' }))
      .toEqual(defaultBotRuntimeSettings({ PENGBAO_OAUTH_CIMD_CLIENT_ID: 'https://login.example/client.json' }))
  })

  it('emits browser runtime settings and omits headless when it follows the platform default', () => {
    const text = pengbaoBotRuntimeOverlayText({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      browser: { executablePath: '/opt/chrome', headless: false }
    })
    expect(text).toContain('browser: false')
    expect(text).toContain("browserPlugin: 'bot-browser'")
    expect(text).toContain('browserHeadless: false')
    expect(text).toContain("browserExecutablePath: '/opt/chrome'")

    const patches = parse(text, { logLevel: 'silent' }) as any[]
    expect(patches[0].config).toMatchObject({
      browser: false,
      browserPlugin: 'bot-browser',
      browserHeadless: false,
      browserExecutablePath: '/opt/chrome'
    })

    const headlessTrue = pengbaoBotRuntimeOverlayText({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      browser: { executablePath: '', headless: true }
    })
    expect(headlessTrue).toContain('browserHeadless: true')
    expect(headlessTrue).not.toContain('browserExecutablePath')

    const platformDefault = pengbaoBotRuntimeOverlayText({
      connectors: true,
      oauthClientId: 'https://pengbao.ecombus.net/oauth/client.json',
      browser: { executablePath: '', headless: null }
    })
    expect(platformDefault).not.toContain('browserHeadless')
    expect(platformDefault).not.toContain('browserExecutablePath')
  })

  it('falls back to default browser settings for unsafe executable paths and headless values', async () => {
    const home = await tempHome()
    const botsDir = join(home, 'desktop-bots')
    await mkdir(botsDir, { recursive: true })
    const settingsPath = join(botsDir, 'settings.json')

    for (const executablePath of [
      'chrome',
      '/opt/chrome\n- id: evil',
      '/opt/chrome\r\n',
      '/opt/chrome\u0000',
      '/opt/../chrome',
      `/opt/${'a'.repeat(1024)}`
    ]) {
      await writeFile(settingsPath, JSON.stringify({
        browser: { executablePath, headless: false }
      }), 'utf8')
      const loaded = await readBotRuntimeSettings(home, {})
      expect(loaded.browser).toEqual({ executablePath: '', headless: false })
      const text = pengbaoBotRuntimeOverlayText(loaded)
      expect(text).not.toContain('browserExecutablePath')
      expect(text).toContain('browserHeadless: false')
    }

    await writeFile(settingsPath, JSON.stringify({
      browser: { executablePath: '/opt/chrome', headless: 'yes' }
    }), 'utf8')
    expect((await readBotRuntimeSettings(home, {})).browser).toEqual({
      executablePath: '/opt/chrome',
      headless: null
    })

    await writeFile(settingsPath, JSON.stringify({
      browser: { executablePath: '/opt/chrome', headless: false }
    }), 'utf8')
    expect((await readBotRuntimeSettings(home, {})).browser).toEqual({
      executablePath: '/opt/chrome',
      headless: false
    })
  })

  it('wires the overlay into app.ts preparation and cleanup', async () => {
    const app = await readFile(join(process.cwd(), 'src/main/shell/app.ts'), 'utf8')
    expect(app).toContain('preparePengbaoBotRuntimeOverlay(')
    expect(app).toContain('removePengbaoBotRuntimeOverlay(')
  })
})
