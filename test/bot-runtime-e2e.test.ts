import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generationId } from 'pengbao-desktop-market-installer/generations/registry'
import { preparePengbaoBotMarketOverlay } from '../src/main/enterprise/bot-market-overlay'
import { resolveBundledBotRuntime } from '../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { prepareDesktopProfileForHost } from '../src/main/shell/profile-startup'
import { ensureHostBundle, hostBundle } from './host/host-bundle-helper'

const require = createRequire(import.meta.url)
const electron = require('electron') as string
const { readBotPackage } = require('../packages/pengbao-desktop-bots/bot-package.mjs') as {
  readBotPackage: (bytes: Uint8Array) => {
    manifest: Record<string, unknown>
    files: Record<string, Buffer>
  }
}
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
    const marketRequests: Array<{
      method: string
      url: string
      authorization: string
      contentType: string
      body: string
    }> = []
    let marketServer: ReturnType<typeof createServer> | undefined
    async function prepareHome(
      prefix: string,
      options: { marketBaseUrl?: string; marketToken?: string } = {}
    ): Promise<{ home: string; workspace: string; patch: string; additionalPatchFiles: string[] }> {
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
      expect(notes.filter(line => /failed/iu.test(line))).toEqual([])
      expect(notes).toContain('[desktop] bot runtime generation: installed')
      const additionalPatchFiles: string[] = []
      if (options.marketBaseUrl !== undefined) {
        expect(options.marketToken).toBeDefined()
        additionalPatchFiles.push(await preparePengbaoBotMarketOverlay(home, {
          baseUrl: options.marketBaseUrl,
          capabilityToken: options.marketToken ?? ''
        }))
      }
      return { home, workspace, patch, additionalPatchFiles }
    }

    async function startHost(
      home: string,
      workspace: string,
      patch: string,
      additionalPatchFiles: string[] = []
    ) {
      const host = new DesktopHostProcess({
        node: electron,
        entry: hostBundle,
        runtimeDir: root,
        projectDir: join(home, 'profiles', 'desktop'),
        dshHome: home,
        profile: 'desktop',
        environment: {
          DSH_DESKTOP_PATCH_FILE: patch,
          ...(additionalPatchFiles.length === 0
            ? {}
            : { DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify(additionalPatchFiles) }),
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

    marketServer = createServer((request, response) => {
      const chunks: Buffer[] = []
      request.on('data', chunk => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)))
      request.on('end', () => {
        const body = Buffer.concat(chunks).toString('utf8')
        const url = request.url ?? ''
        const method = request.method ?? ''
        marketRequests.push({
          method,
          url,
          authorization: typeof request.headers.authorization === 'string' ? request.headers.authorization : '',
          contentType: typeof request.headers['content-type'] === 'string' ? request.headers['content-type'] : '',
          body
        })
        if (method === 'POST' && url === '/desktop-bots/publish') {
          const parsed = record(JSON.parse(body))
          response.writeHead(200, { 'content-type': 'application/json' })
          response.end(JSON.stringify({
            bot: {
              id: 'market-bot-1',
              packageId: parsed.packageId,
              version: parsed.version,
              title: parsed.title,
              status: 'active'
            },
            version: { version: parsed.version, latest: true }
          }))
          return
        }
        response.writeHead(404, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ detail: 'Not found' }))
      })
    })
    await new Promise<void>((resolvePromise, reject) => {
      marketServer?.once('error', reject)
      marketServer?.listen(0, '127.0.0.1', () => resolvePromise())
    })
    const marketAddress = marketServer.address()
    const marketPort = typeof marketAddress === 'object' && marketAddress !== null ? marketAddress.port : 0
    const marketBaseUrl = `http://127.0.0.1:${marketPort}/desktop-bots`
    const marketToken = 't'.repeat(40)

    try {
      // 1. Prepare account A's DSH_HOME and boot the Host through the normal startup path.
      const accountA = await prepareHome('dsh-bot-e2e-a-', { marketBaseUrl, marketToken })
      const hostA = await startHost(accountA.home, accountA.workspace, accountA.patch, accountA.additionalPatchFiles)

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
      const mainWorkDir = mainBot?.workDir
      expect(typeof mainWorkDir).toBe('string')

      // 2b. Real runtime export → Host publish route against the fake market.
      await mkdir(String(mainWorkDir), { recursive: true })
      const exportedText = '# 说明\nHello from 鹏宝\n'
      const exportedBinary = Buffer.from([0, 1, 2, 3, 255, 254])
      await writeFile(join(String(mainWorkDir), 'README.md'), exportedText)
      await writeFile(join(String(mainWorkDir), 'blob.bin'), exportedBinary)

      const exported = await botRequest(hostA.origin, hostA.cookie, {
        endpoint: 'bot-template-export',
        payload: {
          botId: mainBotId,
          packageId: 'pengbao-e2e-placeholder',
          version: '0.1.0',
          workdirFiles: ['README.md', 'blob.bin']
        }
      })
      expect(exported.ok, JSON.stringify(exported)).toBe(true)
      const exportedValue = record(exported.value)
      expect(exportedValue.kind).toBe('bot-template')
      const exportedFiles = record(exportedValue.files)
      expect(record(exportedFiles['workdir/README.md'])).toEqual({ encoding: 'utf8', data: exportedText })
      expect(record(exportedFiles['workdir/blob.bin'])).toEqual({
        encoding: 'base64',
        data: exportedBinary.toString('base64')
      })

      const publishResponse = await fetch(hostA.origin + '/api/desktop-bots/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: hostA.cookie },
        body: JSON.stringify({
          template: { manifest: exportedValue.manifest, files: exportedValue.files },
          meta: {
            packageId: 'pengbao-e2e-bot',
            version: '1.0.0',
            scope: 'team',
            teamId: 'team-e2e',
            title: '鹏宝 E2E',
            descriptionZh: '端到端发布的鹏宝 Bot',
            descriptionEn: 'E2E published PengBao Bot',
            category: 'general',
            license: 'MIT'
          }
        }),
        signal: AbortSignal.timeout(120_000)
      })
      const publishText = await publishResponse.text()
      expect(publishResponse.status, publishText).toBe(200)
      expect(record(JSON.parse(publishText)).version).toMatchObject({ version: '1.0.0', latest: true })

      const publishCall = marketRequests.find(request => request.url === '/desktop-bots/publish')
      expect(publishCall, JSON.stringify(marketRequests)).toBeDefined()
      expect(publishCall?.method).toBe('POST')
      expect(publishCall?.authorization).toBe(`Bearer ${marketToken}`)
      const forwarded = record(JSON.parse(publishCall?.body ?? '{}'))
      expect(forwarded).toMatchObject({
        packageId: 'pengbao-e2e-bot',
        version: '1.0.0',
        scope: 'team',
        teamId: 'team-e2e',
        title: '鹏宝 E2E',
        descriptionZh: '端到端发布的鹏宝 Bot',
        descriptionEn: 'E2E published PengBao Bot',
        category: 'general',
        license: 'MIT'
      })
      const packageBytes = Buffer.from(String(forwarded.package), 'base64')
      expect(forwarded.sha256).toBe(createHash('sha256').update(packageBytes).digest('hex'))
      const unpacked = readBotPackage(packageBytes)
      expect(unpacked.manifest).toMatchObject({
        id: 'pengbao-e2e-bot',
        version: '1.0.0',
        description: '端到端发布的鹏宝 Bot',
        category: 'general',
        license: 'MIT'
      })
      expect(unpacked.files['workdir/README.md']?.toString('utf8')).toBe(exportedText)
      expect(unpacked.files['workdir/blob.bin']?.equals(exportedBinary)).toBe(true)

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
      if (marketServer !== undefined) {
        marketServer.closeAllConnections()
        await new Promise<void>(resolvePromise => marketServer?.close(() => resolvePromise()))
      }
      await Promise.allSettled(temporary.map(path => rm(path, { recursive: true, force: true })))
    }
  }, 300_000)
})
