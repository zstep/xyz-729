import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generationId } from 'pengbao-desktop-market-installer/generations/registry'
import { resolveBundledBotRuntime } from '../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { prepareDesktopProfileForHost } from '../src/main/shell/profile-startup'
import { ensureHostBundle, hostBundle } from './host/host-bundle-helper'

const require = createRequire(import.meta.url)
const electron = require('electron') as string
const root = resolve(import.meta.dirname, '..')
const generationManifest = join(root, '.build', 'pengbao-bot', 'generation', 'manifest.json')

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Expected a JSON object: ' + JSON.stringify(value))
  }
  return value as Record<string, unknown>
}

function parseBootGraph(html: string): { entries?: Array<{ id?: string }> } {
  const match = /globalThis\["__DSH_BOOT__"\]\s*=\s*(.*?)<\/script>/su.exec(html)
  if (match?.[1] === undefined) throw new Error('Index HTML did not include the __DSH_BOOT__ graph')
  return record(JSON.parse(match[1])) as { entries?: Array<{ id?: string }> }
}

/** Read one account's sessions sidecar the same way the bots store does. */
async function readSidecarSessions(home: string): Promise<Record<string, unknown>> {
  try {
    const document = record(JSON.parse(await readFile(join(home, 'desktop-bots', 'sessions.json'), 'utf8')))
    if (document.version !== 1) throw new Error('Unexpected sessions sidecar schema')
    return record(document.sessions)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

describe.skipIf(!existsSync(generationManifest))('bot runtime end-to-end', () => {
  it('boots the Host with the bundled host-only bot across isolated accounts', async () => {
    await ensureHostBundle()
    const lock = JSON.parse(await readFile(join(root, 'pengbao-bot.lock.json'), 'utf8')) as {
      pluginName: 'ds-bot'
      version: string
      ref: string
    }
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }
    const bundle = resolveBundledBotRuntime(root)
    if (bundle === undefined) throw new Error('Expected the prepared bundled bot runtime')
    const expectedGeneration = generationId(bundle.pluginName, bundle.version, bundle.digest)

    const temporary: string[] = []
    const hosts: DesktopHostProcess[] = []
    async function prepareHome(prefix: string): Promise<{ home: string; workspace: string; patch: string }> {
      const home = await mkdtemp(join(tmpdir(), prefix))
      // Bot workspaces must live outside DSH_HOME: ds-bot refuses a workspace holding Harness data.
      const workspace = await mkdtemp(join(tmpdir(), prefix + 'workspace-'))
      temporary.push(home, workspace)
      const notes: string[] = []
      const productPatch = await writeDesktopProductPatch(home)
      const patch = await prepareHostPluginSourcesPatch(home, productPatch, join(root, 'package.json'))
      await prepareDesktopProfileForHost({
        dshHome: home,
        runtimeDir: root,
        safeMode: false,
        note: line => notes.push(line),
        botRuntime: bundle
      })
      return { home, workspace, patch }
    }

    async function startHost(home: string, workspace: string, patch: string) {
      const host = new DesktopHostProcess({
        node: electron,
        entry: hostBundle,
        runtimeDir: root,
        projectDir: join(home, 'profiles', 'desktop'),
        dshHome: home,
        profile: 'desktop',
        environment: {
          DSH_DESKTOP_PATCH_FILE: patch,
          DSH_CLIENT_VERSION: packageJson.version,
          DSH_DESKTOP_PRODUCT_NAME: '鹏宝',
          PENGBAO_DESKTOP_VERSION: packageJson.version,
          PENGBAO_WORKSPACE_ROOT: workspace,
          npm_config_offline: 'true',
          npm_config_update_notifier: 'false',
          npm_config_registry: 'http://127.0.0.1:1',
          npm_config_store_dir: join(home, 'pnpm-store')
        },
        primaryRuntime: join(home, 'unused-runtime')
      })
      hosts.push(host)
      const ready = await host.start()
      const origin = new URL(ready.url).origin
      expect(new URL(ready.url).hostname).toBe('127.0.0.1')
      const cookie = await host.readyCookie()
      return { host, origin, cookie }
    }

    async function botRequest(origin: string, cookie: string, body: Record<string, unknown>) {
      const response = await fetch(origin + '/api/bot', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000)
      })
      expect(response.status).toBe(200)
      return record(await response.json())
    }

    async function getJson(origin: string, path: string, cookie: string) {
      const response = await fetch(origin + path, {
        headers: { cookie },
        signal: AbortSignal.timeout(60_000)
      })
      const text = await response.text()
      expect(response.status, text).toBe(200)
      return record(JSON.parse(text))
    }

    try {
      // 1. Prepare account A's DSH_HOME and boot the Host through the normal startup path.
      const accountA = await prepareHome('dsh-bot-e2e-a-')
      const hostA = await startHost(accountA.home, accountA.workspace, accountA.patch)

      // 2. Owner-cookie handshake: hello and state over the real /api/bot route.
      const hello = await botRequest(hostA.origin, hostA.cookie, { endpoint: 'hello' })
      expect(hello.ok).toBe(true)
      const helloValue = record(hello.value)
      expect(record(helloValue.plugin)).toEqual({ name: 'ds-bot', version: lock.version })

      const state = await botRequest(hostA.origin, hostA.cookie, { endpoint: 'state' })
      expect(state.ok, JSON.stringify(state)).toBe(true)
      const stateValue = record(state.value)
      const mainBotId = stateValue.mainBotId
      expect(typeof mainBotId).toBe('string')
      const bots = stateValue.bots
      expect(Array.isArray(bots)).toBe(true)
      const mainBot = (bots as unknown[]).map(record).find(bot => bot.id === mainBotId)
      expect(mainBot).toBeDefined()
      expect(mainBot?.name).toBe('鹏宝')
      expect(mainBot?.role).toBe('主理 Bot')

      // 3. Host-only gate: the client boot graph excludes ds-bot but includes the bots host plugin.
      const indexResponse = await fetch(hostA.origin + '/', {
        headers: { cookie: hostA.cookie },
        signal: AbortSignal.timeout(60_000)
      })
      expect(indexResponse.status).toBe(200)
      const boot = parseBootGraph(await indexResponse.text())
      const entryIds = (boot.entries ?? []).map(entry => entry.id)
      expect(entryIds).not.toContain('ds-bot')
      expect(entryIds).toContain('pengbao-desktop-bots')

      const healthResponse = await fetch(hostA.origin + '/api/desktop-bots/health', {
        headers: { cookie: hostA.cookie },
        signal: AbortSignal.timeout(60_000)
      })
      expect(healthResponse.status).toBe(200)
      expect(record(await healthResponse.json()).ok).toBe(true)

      const anonymousBot = await fetch(hostA.origin + '/api/bot', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint: 'hello' }),
        signal: AbortSignal.timeout(60_000)
      })
      expect(anonymousBot.status).toBe(401)
      await anonymousBot.body?.cancel()
      const anonymousSessions = await fetch(hostA.origin + '/api/desktop-bots/sessions', {
        signal: AbortSignal.timeout(60_000)
      })
      expect(anonymousSessions.status).toBe(401)
      await anonymousSessions.body?.cancel()

      // 4. A second account gets its own DSH_HOME; files and API state never cross accounts.
      const accountB = await prepareHome('dsh-bot-e2e-b-')
      const hostB = await startHost(accountB.home, accountB.workspace, accountB.patch)

      const desiredA = join(accountA.home, 'profiles', '.generations', 'desired.json')
      const desiredB = join(accountB.home, 'profiles', '.generations', 'desired.json')
      expect(existsSync(desiredA)).toBe(true)
      expect(existsSync(desiredB)).toBe(true)
      expect(JSON.parse(await readFile(desiredA, 'utf8'))).toEqual([expectedGeneration])
      expect(JSON.parse(await readFile(desiredB, 'utf8'))).toEqual([expectedGeneration])
      expect(await realpath(desiredA)).not.toBe(await realpath(desiredB))

      const liveA = await realpath(join(accountA.home, 'profiles', '.generations', 'live', expectedGeneration))
      const liveB = await realpath(join(accountB.home, 'profiles', '.generations', 'live', expectedGeneration))
      expect(liveA).not.toBe(liveB)
      expect(liveA.startsWith(await realpath(accountA.home))).toBe(true)
      expect(liveB.startsWith(await realpath(accountB.home))).toBe(true)

      const sessionsA = join(accountA.home, 'desktop-bots', 'sessions.json')
      const sessionsB = join(accountB.home, 'desktop-bots', 'sessions.json')
      expect(existsSync(sessionsA)).toBe(false)
      expect(existsSync(sessionsB)).toBe(false)
      expect(await readSidecarSessions(accountA.home)).toEqual({})
      expect(await readSidecarSessions(accountB.home)).toEqual({})

      await mkdir(dirname(sessionsA), { recursive: true })
      await writeFile(sessionsA, JSON.stringify({
        version: 1,
        sessions: {
          'session-a': { botId: 'bot-a', source: 'bot-link', assignedAt: new Date().toISOString() }
        }
      }))
      expect(existsSync(sessionsA)).toBe(true)
      expect(existsSync(sessionsB)).toBe(false)
      expect(await readSidecarSessions(accountA.home)).toMatchObject({
        'session-a': { botId: 'bot-a', source: 'bot-link' }
      })
      expect(await readSidecarSessions(accountB.home)).toEqual({})

      // The authenticated sidecar route sees each account's own mapping through the wrapped Host handler.
      const sessionsApiA = await getJson(hostA.origin, '/api/desktop-bots/sessions', hostA.cookie)
      expect(sessionsApiA).toMatchObject({
        sessions: {
          'session-a': { botId: 'bot-a', source: 'bot-link', assignedAt: expect.any(String) }
        }
      })
      const sessionsApiB = await getJson(hostB.origin, '/api/desktop-bots/sessions', hostB.cookie)
      expect(sessionsApiB).toEqual({ sessions: {} })

      const healthB = await getJson(hostB.origin, '/api/desktop-bots/health', hostB.cookie)
      expect(healthB.ok).toBe(true)
    } finally {
      await Promise.allSettled(hosts.map(host => host.stop()))
      await Promise.allSettled(temporary.map(path => rm(path, { recursive: true, force: true })))
    }
  }, 300_000)
})
