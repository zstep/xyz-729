import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { generationId } from 'pengbao-desktop-market-installer/generations/registry'
import { preparePengbaoBotMarketOverlay } from '../src/main/enterprise/bot-market-overlay'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../src/main/enterprise/bot-runtime-overlay'
import { resolveBundledBotRuntime } from '../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../src/main/shell/backend/host-process'
import { officeLaunchPaths, resolvePrimaryRuntime } from '../src/main/shell/office-launch'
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
interface BotRuntimeClient {
  state(options?: { avatars?: string }): Promise<unknown>
  skillsList(botId: string): Promise<unknown>
  skillRead(botId: string, name: string): Promise<unknown>
  skillSave(botId: string, skill: { name: string; description: string; content: string }): Promise<unknown>
  skillDelete(botId: string, name: string): Promise<unknown>
  connectors(): Promise<unknown>
  connectorAdd(payload: Record<string, unknown>): Promise<unknown>
  schedules(): Promise<unknown>
  scheduleCreate(payload: Record<string, unknown>): Promise<unknown>
  scheduleDelete(payload: { id: string; sessionId: string }): Promise<unknown>
  browserStatus(): Promise<unknown>
}
const { createBotRuntime } = require('../packages/pengbao-desktop-bots/src/bot-runtime.js') as {
  createBotRuntime: (options: { fetchImpl: typeof fetch; baseUrl: string }) => BotRuntimeClient
}
const root = resolve(import.meta.dirname, '..')
const generationManifest = join(root, '.build', 'pengbao-bot', 'generation', 'manifest.json')
const officePaths = officeLaunchPaths(resolvePrimaryRuntime(root, join(root, 'out'), false))
const officeEnvironment =
  officePaths !== undefined &&
  existsSync(join(officePaths.resources, 'business-skills')) &&
  existsSync(officePaths.cli)
    ? {
        DSH_DESKTOP_OFFICE_RESOURCES: officePaths.resources,
        DSH_DESKTOP_OFFICE_CLI: officePaths.cli
      }
    : {}

/** The desktop renderer's typed runtime client, authenticated with the Host owner cookie. */
function botRuntimeFor(origin: string, cookie: string): BotRuntimeClient {
  const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, {
      ...init,
      headers: { ...(init?.headers as Record<string, string> | undefined), cookie },
      signal: AbortSignal.timeout(120_000)
    })) as typeof fetch
  return createBotRuntime({ fetchImpl, baseUrl: origin + '/api/bot' })
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError('Expected a JSON object: ' + JSON.stringify(value))
  }
  return value as Record<string, unknown>
}

function rowsOf(value: unknown, field: string): Record<string, unknown>[] {
  const items = record(value)[field]
  expect(Array.isArray(items)).toBe(true)
  return (items as unknown[]).map(record)
}

function parseBootGraph(html: string): { entries?: Array<{ id?: string }> } {
  const match = /globalThis\["__DSH_BOOT__"\]\s*=\s*(.*?)<\/script>/su.exec(html)
  if (match?.[1] === undefined) throw new Error('Index HTML did not include the __DSH_BOOT__ graph')
  return record(JSON.parse(match[1])) as { entries?: Array<{ id?: string }> }
}

/** Read one account's bindings sidecar the same way the bots store does. */
async function readSidecarBindings(home: string): Promise<Record<string, unknown>> {
  try {
    const document = record(JSON.parse(await readFile(join(home, 'desktop-bots', 'bot-sources.json'), 'utf8')))
    if (document.version !== 1) throw new Error('Unexpected bindings sidecar schema')
    return record(document.bindings)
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
      // The desktop main process always composes the managed bot runtime overlay
      // (connectors + OAuth client metadata + browser channel selection).
      additionalPatchFiles.push(await preparePengbaoBotRuntimeOverlay(home, defaultBotRuntimeSettings()))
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
          ...officeEnvironment,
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

      // 2a. Collaboration surfaces: read-only work views work on a fresh home and are
      // owner-authenticated like every other /api/bot endpoint.
      const works = await botRequest(hostA.origin, hostA.cookie, {
        endpoint: 'pengbao-works',
        payload: {}
      })
      expect(works.ok, JSON.stringify(works)).toBe(true)
      expect(record(works.value)).toEqual({ works: [], calls: [], waits: [] })
      const missingWork = await botRequest(hostA.origin, hostA.cookie, {
        endpoint: 'pengbao-work-detail',
        payload: { id: 'W1' }
      })
      expect(missingWork.ok).toBe(false)
      expect(record(missingWork.error).code).toBe('bot/not-found')
      for (const endpoint of ['pengbao-works', 'pengbao-work-detail']) {
        const anonymousCollab = await fetch(hostA.origin + '/api/bot', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint, payload: {} }),
          signal: AbortSignal.timeout(60_000)
        })
        expect(anonymousCollab.status).toBe(401)
        await anonymousCollab.body?.cancel()
      }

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

      // 2c. Phone relay policy: PengBao never defaults to dsbot.app, refuses pairing
      // until a self-hosted Relay is configured, and does not start a connection.
      const phoneInitial = record(stateValue.phone)
      expect(phoneInitial.on).toBe(false)
      expect(phoneInitial.disabled).not.toBe(true)
      expect(typeof phoneInitial.server).toBe('string')
      if (phoneInitial.server !== '') expect(String(phoneInitial.server)).not.toContain('dsbot.app')
      const pairWithoutRelay = await botRequest(hostA.origin, hostA.cookie, {
        endpoint: 'phone-pair',
        payload: {}
      })
      expect(pairWithoutRelay.ok).toBe(false)
      expect(String(record(pairWithoutRelay.error).message)).toMatch(/Relay|Turn on/)
      const setWithoutRelay = await botRequest(hostA.origin, hostA.cookie, {
        endpoint: 'phone-set',
        payload: { on: true }
      })
      expect(setWithoutRelay.ok, JSON.stringify(setWithoutRelay)).toBe(true)
      const stateAfterPhoneSet = await botRequest(hostA.origin, hostA.cookie, { endpoint: 'state' })
      expect(stateAfterPhoneSet.ok, JSON.stringify(stateAfterPhoneSet)).toBe(true)
      const phoneAfterSet = record(record(stateAfterPhoneSet.value).phone)
      expect(phoneAfterSet.status).toBe('off')
      expect(String(phoneAfterSet.error ?? '')).toContain('Relay Server')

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
      const anonymousBindings = await fetch(hostA.origin + '/api/desktop-bots/bindings', {
        signal: AbortSignal.timeout(60_000)
      })
      expect(anonymousBindings.status).toBe(401)
      await anonymousBindings.body?.cancel()

      // 3b. Phase 2 surfaces over the real Host, driven through the desktop runtime client.
      const mainBotIdText = String(mainBotId)
      const runtimeA = botRuntimeFor(hostA.origin, hostA.cookie)
      const runtimeOverlayA = join(accountA.home, 'pengbao-bot-runtime.patch.yml')
      expect(existsSync(runtimeOverlayA)).toBe(true)
      const runtimeOverlayText = await readFile(runtimeOverlayA, 'utf8')
      expect(runtimeOverlayText).toContain('connectors: true')
      expect(runtimeOverlayText).toContain("oauthClientId: '")
      expect(runtimeOverlayText).not.toContain('dsbot.app')
      expect(runtimeOverlayText).toContain('browser: false')
      expect(runtimeOverlayText).toContain("browserPlugin: 'bot-browser'")

      // Browser status reflects the desktop runtime overlay and never fails the Host when
      // no system browser is installed (the slot degrades to builtin:readonly).
      const browserStatus = record(await runtimeA.browserStatus())
      expect(typeof browserStatus.available).toBe('boolean')
      expect(browserStatus.profileRoot).toBe(join(accountA.home, 'bot', 'browser-profiles'))
      expect(typeof browserStatus.guidanceKey).toBe('string')
      expect(browserStatus.fallback).toBe(browserStatus.activePlugin === 'builtin:readonly')
      if (browserStatus.available === true) {
        expect(browserStatus.activePlugin).toBe('builtin:bot-browser')
        expect(browserStatus.source).not.toBe('none')
      } else {
        expect(browserStatus.activePlugin).toBe('builtin:readonly')
        expect(browserStatus.source).toBe('none')
      }

      const statePhase2 = record(await runtimeA.state({ avatars: 'ref' }))
      expect(statePhase2.browser).toBe(false)
      expect(Object.hasOwn(statePhase2, 'questions')).toBe(true)
      expect(statePhase2.questions).not.toBeNull()
      expect(typeof statePhase2.questions).toBe('object')
      expect(Array.isArray(statePhase2.questions)).toBe(false)
      expect(Array.isArray(statePhase2.secrets)).toBe(true)

      // Schedules are served by the Host's dsh-schedule service.
      const schedulesA = record(await runtimeA.schedules())
      expect(schedulesA.available).toBe(true)
      expect(Array.isArray(schedulesA.tasks)).toBe(true)

      // Skills include the Host's Office provider skill (and the desktop business skills
      // when the office payload is prepared) but never ds-bot's host-less office-tools
      // provider, and the Bot can create a new project skill.
      const skillsA = record(await runtimeA.skillsList(mainBotIdText))
      const skillsBefore = rowsOf(skillsA, 'skills')
      const officeSkill = skillsBefore.find(skill => skill.name === 'office')
      expect(officeSkill).toBeDefined()
      expect(officeSkill?.source).toBe('provider')
      expect(skillsBefore.some(skill => skill.name === 'office-tools')).toBe(false)
      if (Object.keys(officeEnvironment).length > 0) {
        // The desktop office plugin registers the bundled business skills on the Host.
        const providerNames = skillsBefore
          .filter(skill => skill.source === 'provider')
          .map(skill => String(skill.name))
        expect(providerNames).toEqual(expect.arrayContaining(['gov-doc-writing', 'data-viz-gen']))
      }

      const newSkill = {
        name: 'e2e-new-skill',
        description: 'Skill created by the end-to-end test',
        content: 'Follow the end-to-end checklist.'
      }
      const savedSkill = record(await runtimeA.skillSave(mainBotIdText, newSkill))
      expect(record(savedSkill.skill)).toMatchObject({
        name: newSkill.name,
        description: newSkill.description,
        source: 'project',
        editable: true,
        enabled: true
      })
      const readSkill = record(await runtimeA.skillRead(mainBotIdText, newSkill.name))
      expect(readSkill.content).toBe(newSkill.content)
      const skillsAfter = rowsOf(record(await runtimeA.skillsList(mainBotIdText)), 'skills')
      expect(skillsAfter.find(skill => skill.name === newSkill.name)).toMatchObject({
        source: 'project',
        enabled: true
      })

      // Connectors: the catalog view carries OAuth connector configuration, the custom
      // connector is added with its header stored only as a secret reference, and no
      // plaintext secret value leaks into state, the view or the response.
      const connectorSecret = 'e2e-connector-secret-value'
      const connectorName = 'E2E Local MCP'
      const addResult = await runtimeA.connectorAdd({
        name: connectorName,
        url: 'http://127.0.0.1:1/mcp',
        headers: { Authorization: `Bearer ${connectorSecret}` }
      })
      expect(JSON.stringify(addResult)).not.toContain(connectorSecret)
      const connectorsView = record(await runtimeA.connectors())
      const connectorRows = rowsOf(connectorsView, 'connectors')
      expect(connectorRows.length).toBeGreaterThanOrEqual(30)
      const github = connectorRows.find(row => row.id === 'github')
      expect(github).toMatchObject({ name: 'GitHub', category: 'dev' })
      const githubAuth = record(github?.auth)
      expect(githubAuth.kind).toBe('oauth')
      expect(typeof record(githubAuth.client).id).toBe('string')
      const customConnector = connectorRows.find(row => row.custom === true)
      expect(customConnector?.name).toBe(connectorName)
      const customConnectorId = String(customConnector?.id)
      expect(customConnectorId).not.toBe('')
      expect(JSON.stringify(connectorsView)).not.toContain(connectorSecret)

      const stateAfterConnector = record(await runtimeA.state({ avatars: 'ref' }))
      const secretRows = rowsOf(stateAfterConnector, 'secrets')
      const connectorSecretMeta = secretRows.find(secret =>
        typeof secret.name === 'string' && secret.name.startsWith(`CONNECTOR_${customConnectorId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_HEAD_`)
      )
      expect(connectorSecretMeta).toBeDefined()
      expect(Object.hasOwn(record(connectorSecretMeta), 'value')).toBe(false)
      expect(JSON.stringify(stateAfterConnector.secrets)).not.toContain(connectorSecret)
      expect(JSON.stringify(stateAfterConnector)).not.toContain(connectorSecret)
      expect(JSON.stringify(record(stateAfterConnector.connectors))).not.toContain(connectorSecret)

      const secretsFileA = join(accountA.home, 'bot', 'secrets.json')
      expect((await stat(secretsFileA)).mode & 0o077).toBe(0)
      expect(await readFile(secretsFileA, 'utf8')).toContain(connectorSecret)
      expect(await readFile(join(accountA.home, 'bot', 'state.json'), 'utf8')).not.toContain(connectorSecret)

      // Create a schedule in account A so the account isolation checks can prove it never
      // appears for account B.
      const scheduleTitle = 'E2E 定时任务'
      const scheduledA = await runtimeA.scheduleCreate({
        target: mainBotId,
        title: scheduleTitle,
        prompt: 'Report the end-to-end status.',
        when: { kind: 'daily', time: '09:00', timeZone: 'Asia/Shanghai' }
      })
      const createdTask = rowsOf(scheduledA, 'tasks').find(task => task.title === scheduleTitle)
      expect(createdTask).toBeDefined()
      expect(createdTask?.botId).toBe(mainBotId)
      expect(typeof createdTask?.id).toBe('string')
      expect(typeof createdTask?.sessionId).toBe('string')
      const createdTaskId = String(createdTask?.id)
      const createdTaskSessionId = String(createdTask?.sessionId)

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

      const bindingsA = join(accountA.home, 'desktop-bots', 'bot-sources.json')
      const bindingsB = join(accountB.home, 'desktop-bots', 'bot-sources.json')
      expect(existsSync(bindingsA)).toBe(false)
      expect(existsSync(bindingsB)).toBe(false)
      expect(await readSidecarBindings(accountA.home)).toEqual({})
      expect(await readSidecarBindings(accountB.home)).toEqual({})

      await mkdir(dirname(bindingsA), { recursive: true })
      await writeFile(bindingsA, JSON.stringify({
        version: 1,
        bindings: {
          'bot-a': {
            entryId: 'pengbao/demo-bot-12345678',
            packageId: 'demo-bot',
            version: '1.2.3',
            sha256: 'a'.repeat(64),
            scope: 'enterprise',
            teamId: '',
            generationId: '1.2.3-aaaaaaaaaaaa',
            updatedAt: Date.now()
          }
        }
      }))
      expect(existsSync(bindingsA)).toBe(true)
      expect(existsSync(bindingsB)).toBe(false)
      expect(await readSidecarBindings(accountA.home)).toMatchObject({
        'bot-a': { entryId: 'pengbao/demo-bot-12345678', packageId: 'demo-bot' }
      })
      expect(await readSidecarBindings(accountB.home)).toEqual({})

      // The authenticated sidecar route sees each account's own bindings through the wrapped Host handler.
      const bindingsApiA = await getJson(hostA.origin, '/api/desktop-bots/bindings', hostA.cookie)
      expect(bindingsApiA).toMatchObject({
        bindings: {
          'bot-a': { entryId: 'pengbao/demo-bot-12345678', packageId: 'demo-bot' }
        }
      })
      const bindingsApiB = await getJson(hostB.origin, '/api/desktop-bots/bindings', hostB.cookie)
      expect(bindingsApiB).toEqual({ bindings: {} })

      const healthB = await getJson(hostB.origin, '/api/desktop-bots/health', hostB.cookie)
      expect(healthB.ok).toBe(true)

      // 4b. Phase 2 data stays per account: account B never sees account A's skill,
      // connector or schedule.
      const runtimeB = botRuntimeFor(hostB.origin, hostB.cookie)
      const stateB = record(await runtimeB.state({ avatars: 'ref' }))
      const mainBotBId = String(stateB.mainBotId)
      expect(mainBotBId).not.toBe(mainBotId)
      expect(stateB.questions).not.toBeNull()
      expect(typeof stateB.questions).toBe('object')
      expect(Array.isArray(stateB.questions)).toBe(false)

      const skillsB = rowsOf(record(await runtimeB.skillsList(mainBotBId)), 'skills')
      expect(skillsB.some(skill => skill.name === newSkill.name)).toBe(false)
      expect(skillsB.some(skill => skill.name === 'office')).toBe(true)
      await expect(runtimeB.skillRead(mainBotBId, newSkill.name)).rejects.toMatchObject({ code: 'bot/not-found' })
      await expect(runtimeB.skillDelete(mainBotBId, newSkill.name)).rejects.toMatchObject({ code: 'bot/not-found' })

      const scheduleRowsB = rowsOf(record(await runtimeB.schedules()), 'tasks')
      expect(scheduleRowsB.some(task => task.id === createdTaskId || task.title === scheduleTitle)).toBe(false)
      await expect(runtimeB.scheduleDelete({
        id: createdTaskId,
        sessionId: createdTaskSessionId
      })).rejects.toMatchObject({ code: 'bot/invalid' })

      const connectorsB = rowsOf(record(await runtimeB.connectors()), 'connectors')
      expect(connectorsB.some(row => row.id === customConnectorId || row.custom === true)).toBe(false)
      expect(rowsOf(stateB, 'secrets').some(secret =>
        typeof secret.name === 'string' && secret.name.startsWith(`CONNECTOR_${customConnectorId.toUpperCase().replace(/[^A-Z0-9]/g, '_')}_HEAD_`)
      )).toBe(false)
      expect(existsSync(join(accountB.home, 'bot', 'secrets.json'))).toBe(false)
      expect(JSON.stringify(stateB)).not.toContain(connectorSecret)

      // Account A still owns its data and can remove the schedule again.
      expect(rowsOf(record(await runtimeA.schedules()), 'tasks').some(task => task.id === createdTaskId)).toBe(true)
      const afterDeleteA = await runtimeA.scheduleDelete({ id: createdTaskId, sessionId: createdTaskSessionId })
      expect(rowsOf(afterDeleteA, 'tasks').some(task => task.id === createdTaskId)).toBe(false)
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
