import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { defaultBotRuntimeSettings, preparePengbaoBotRuntimeOverlay } from '../../src/main/enterprise/bot-runtime-overlay'
import { startPengbaoGateway } from '../../src/main/enterprise/gateway'
import { preparePengbaoProviderOverlay } from '../../src/main/enterprise/provider-overlay'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject } from '../../src/main/mobile/mobile-conversation'
import { resolveBundledBotRuntime } from '../../src/main/profile/bot-runtime-bundle'
import { prepareHostPluginSourcesPatch } from '../../src/main/profile/host-plugin-sources'
import { DesktopHostProcess } from '../../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { ensureHostBundle, hostBundle } from './host-bundle-helper'

function object(value: unknown) {
  if (!isObject(value)) throw new Error('Missing object')
  return value
}

it('routes mobile calls through the real Host and private gateway, keeping approvals and other sessions local', async () => {
  await ensureHostBundle()
  const home = await mkdtemp(join(tmpdir(), 'pengbao-relay-'))
  const profile = join(home, 'profiles', 'desktop')
  await mkdir(profile, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-desktop', private: true, dependencies: {},
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app'] } }
  }))
  await writeFile(join(profile, 'cordis.patch.yml'), `- id: agent-default-model
  config:
    provider: pengbao
    model: deepseek-fixture
`)
  const upstream = vi.fn(async () => {
    const delta = (content: string, finish: string | null) => 'data: ' + JSON.stringify({
      id: 'fixture', model: 'deepseek-fixture', object: 'chat.completion.chunk', created: 1,
      choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: finish }]
    }) + '\n\n'
    return new Response(delta('relay-reply', null) + delta('', 'stop') + 'data: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' }
    })
  })
  const gateway = await startPengbaoGateway({ jwt: 'fixture-only', fetch: upstream })
  const model = await preparePengbaoProviderOverlay(home, 'desktop', {
    gatewayUrl: gateway.url, models: [{ id: 'deepseek-fixture' }]
  })
  const host = new DesktopHostProcess({
    node: createRequire(import.meta.url)('electron'), entry: hostBundle,
    runtimeDir: resolve('.'), projectDir: profile, dshHome: home, profile: 'desktop',
    environment: {
      DSH_DESKTOP_PATCH_FILE: await writeDesktopProductPatch(home),
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([model])
    },
    // The real Host must accept the optional speech lease beside the legacy account credential.
    privateHandoff: () => ({
      gatewayUrl: gateway.url, capabilityToken: gateway.capabilityToken,
      audio: { gatewayUrl: gateway.url, capabilityToken: gateway.createAudioLease().capabilityToken }
    }),
    primaryRuntime: join(home, 'unused-runtime')
  })
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('Missing server')
  const frames: Record<string, unknown>[] = []
  server.on('connection', peer => {
    peer.on('message', data => frames.push(object(JSON.parse(data.toString()))))
  })
  const relay = new AccountRelay({
    directory: join(home, 'mobile'), onChange: () => {},
    connect: url => {
      expect(url.href).toBe('wss://pengbao.ecombus.net/api/v1/desktop/relay')
      return new WebSocket('ws://127.0.0.1:' + address.port)
    }
  })
  try {
    const ready = await host.start()
    const cookie = await host.readyCookie()
    const hostCall = async (method: string, args: object) => {
      const rpcId = randomUUID()
      const response = await fetch(new URL('/api/' + method, ready.url), {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } })
      })
      expect(response.ok).toBe(true)
      const body = object(await response.json())
      return object(body.result)
    }
    // A conversation created on the desktop itself, not through the phone relay.
    const desktopCreated = await hostCall('session/create', { request: {} })
    expect(desktopCreated.ok).toBe(true)
    const desktopSessionId = object(desktopCreated.value).sessionId
    expect(desktopSessionId).toBeTypeOf('string')
    expect(await hostCall('session/prompt', {
      request: {
        sessionId: desktopSessionId, requestId: randomUUID(), mode: 'queue',
        content: [{ type: 'text', text: 'desktop hello' }]
      }
    })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream).toHaveBeenCalled(), { timeout: 10_000 })

    relay.update({ token: 'fixture-access', accountId: 'fixture-account' })
    relay.setHost({ origin: ready.url, cookie })
    await vi.waitFor(() => expect(frames[0]?.type).toBe('hello'))
    const peer = [...server.clients][0]
    if (!peer) throw new Error('Missing desktop')
    const session = randomUUID()
    let seq = 0
    const send = (frame: object) => peer.send(JSON.stringify({ session_id: session, ...frame }))
    const data = (payload: object) => send({ type: 'data', seq: ++seq, payload })
    const replies = () => frames.filter(frame => frame.type === 'data').map(frame => object(frame.payload))
    const call = async (method: string, request: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args: { request } } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    const rawCall = async (method: string, args: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    send({ type: 'ready', device_id: frames[0]?.device_id })
    send({ type: 'connect' })
    await vi.waitFor(() => expect(frames[1]?.type).toBe('accept'))
    send({ type: 'connected' })
    data({ type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } })
    await vi.waitFor(() => expect(replies()[0]).toMatchObject({ type: 'item', value: { type: 'ready', host: {} } }), { timeout: 5000 })
    for (const method of ['session/create', 'session/prompt', '$events/result', 'account/signIn', 'terminal/open']) {
      expect(await call(method, { sessionId: 'local' })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    }
    const created = await call('session/create', {})
    expect(created.ok).toBe(true)
    const sessionId = object(created.value).sessionId
    expect(sessionId).toBeTypeOf('string')
    data({ type: 'open', endpoint: 'session/follow', streamId: 'chat',
      payload: { args: { request: { address: { kind: 'session', sessionId }, assistantStream: true } } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'chat')).toMatchObject({ type: 'item' }), { timeout: 5000 })
    expect(await call('session/prompt', { sessionId, requestId: randomUUID(), mode: 'queue',
      content: [{ type: 'text', text: 'hello' }] })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 10_000 })
    await vi.waitFor(() => expect(JSON.stringify(replies()).includes('relay-reply')).toBe(true), { timeout: 10_000 })
    const listed = await call('session/list', {})
    const listedIds = (object(object(listed).value) as { items?: { sessionId?: unknown }[] }).items?.map(row => row.sessionId)
    expect(listed).toMatchObject({ ok: true })
    expect(listedIds).toContain(desktopSessionId)
    expect(listedIds).toContain(sessionId)

    // The phone opens, reads history, and writes to the desktop conversation.
    data({ type: 'open', endpoint: 'session/follow', streamId: 'desktop-chat',
      payload: { args: { request: { address: { kind: 'session', sessionId: desktopSessionId }, assistantStream: true } } } })
    await vi.waitFor(() => expect(replies().find(row => row.streamId === 'desktop-chat')).toMatchObject({ type: 'item' }), { timeout: 5000 })
    const page = await call('session/page', { address: { kind: 'session', sessionId: desktopSessionId } })
    expect(page).toMatchObject({ ok: true })
    expect(JSON.stringify(page)).toContain('desktop hello')
    expect(await call('session/prompt', { sessionId: desktopSessionId, requestId: randomUUID(), mode: 'queue',
      content: [{ type: 'text', text: 'from phone' }] })).toMatchObject({ ok: true })
    await vi.waitFor(() => expect(upstream.mock.calls.length).toBeGreaterThanOrEqual(3), { timeout: 10_000 })
    await vi.waitFor(() => expect(JSON.stringify(replies().filter(row => row.streamId === 'desktop-chat')).includes('relay-reply')).toBe(true), { timeout: 10_000 })
    const wire = JSON.stringify(replies())
    for (const sensitive of [home, cookie, gateway.capabilityToken, 'fixture-access', 'fixture-only']) {
      expect(wire.includes(sensitive)).toBe(false)
    }

    // Real Host file bytes come back as multipart; the relay returns base64 JSON
    // confined to the addressed session's workspace.
    const workspace = join(home, 'workspace')
    await mkdir(workspace, { recursive: true })
    const content = 'hello relay file'
    await writeFile(join(workspace, 'report.txt'), content)
    const fileSession = object(object(await hostCall('session/create', { request: { cwd: workspace } })).value).sessionId
    expect(fileSession).toBeTypeOf('string')
    expect(await rawCall('session/list', {})).toMatchObject({ ok: true })
    const stat = await rawCall('workspaceFiles/stat', { workspaceFileScopeId: fileSession, path: 'report.txt' })
    expect(stat).toMatchObject({ ok: true, value: { bytes: Buffer.byteLength(content) } })
    expect(String(object(stat.value).absolutePath)).toMatch(/report\.txt$/u)
    const read = await rawCall('workspaceFiles/readBytes', {
      workspaceFileScopeId: fileSession, path: 'report.txt', options: { range: { offset: 0, length: 1024 } }
    })
    expect(read).toMatchObject({
      ok: true, value: { offset: 0, eof: true, bytes: Buffer.byteLength(content) }
    })
    expect(Buffer.from(String(object(read.value).data), 'base64').toString('utf8')).toBe(content)
    expect(await rawCall('workspaceFiles/stat', { workspaceFileScopeId: fileSession, path: '/etc/passwd' }))
      .toMatchObject({ ok: false, error: { code: 'workspace-file/not-allowed' } })

    send({ type: 'data', seq, payload: {} })
    await vi.waitFor(() => expect(relay.connected).toBe(false))
    expect(frames.at(-1)).toMatchObject({ type: 'disconnect', session_id: session })
  } finally {
    relay.stop()
    server.close()
    await host.stop()
    await gateway.stop()
    await rm(home, { recursive: true, force: true })
  }
}, 120_000)

const botGenerationManifest = resolve('.build', 'pengbao-bot', 'generation', 'manifest.json')

// The focused Windows suite cannot resolve ds-bot's host peer packages from a temp profile; macOS runs this real-Host check.
it.skipIf(process.platform === 'win32' || !existsSync(botGenerationManifest))('tunnels DS Bot calls and feed through the real Host ds-bot plugin', async () => {
  await ensureHostBundle()
  const root = resolve('.')
  const bundle = resolveBundledBotRuntime(root)
  if (bundle === undefined) throw new Error('Expected the prepared bundled bot runtime')
  const home = await mkdtemp(join(tmpdir(), 'pengbao-dsbot-relay-'))
  const workspace = await mkdtemp(join(tmpdir(), 'pengbao-dsbot-relay-ws-'))
  const productPatch = await writeDesktopProductPatch(home)
  const patch = await prepareHostPluginSourcesPatch(home, productPatch, join(root, 'package.json'))
  const notes: string[] = []
  await prepareDesktopProfileForHost({
    dshHome: home, runtimeDir: root, safeMode: false, note: line => notes.push(line), botRuntime: bundle
  })
  expect(notes.filter(line => /failed/iu.test(line))).toEqual([])
  const overlay = await preparePengbaoBotRuntimeOverlay(home, defaultBotRuntimeSettings())
  const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { version: string }
  const host = new DesktopHostProcess({
    node: createRequire(import.meta.url)('electron'), entry: hostBundle,
    runtimeDir: root, projectDir: join(home, 'profiles', 'desktop'), dshHome: home, profile: 'desktop',
    environment: {
      DSH_DESKTOP_PATCH_FILE: patch,
      DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify([overlay]),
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
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const address = server.address()
  if (typeof address !== 'object' || !address) throw new Error('Missing server')
  const frames: Record<string, unknown>[] = []
  server.on('connection', peer => {
    peer.on('message', data => frames.push(object(JSON.parse(data.toString()))))
  })
  const relay = new AccountRelay({
    directory: join(home, 'mobile'), onChange: () => {},
    connect: () => new WebSocket('ws://127.0.0.1:' + address.port)
  })
  try {
    const ready = await host.start()
    const cookie = await host.readyCookie()
    relay.update({ token: 'fixture-access', accountId: 'fixture-account' })
    relay.setHost({ origin: ready.url, cookie })
    await vi.waitFor(() => expect(frames[0]?.type).toBe('hello'))
    const peer = [...server.clients][0]
    if (!peer) throw new Error('Missing desktop')
    const session = randomUUID()
    let seq = 0
    const send = (frame: object) => peer.send(JSON.stringify({ session_id: session, ...frame }))
    const data = (payload: object) => send({ type: 'data', seq: ++seq, payload })
    const replies = () => frames.filter(frame => frame.type === 'data').map(frame => object(frame.payload))
    const call = async (method: string, args: object) => {
      const rpcId = randomUUID()
      data({ type: 'client-request', method, rpcId, payload: { args } })
      const response = () => replies().find(row => row.rpcId === rpcId)
      await vi.waitFor(() => expect(response()).toBeDefined(), { timeout: 10_000 })
      return object(response()?.result)
    }
    const botCall = (endpoint: string, payload?: object) => call('dsBot/call', {
      endpoint, ...(payload === undefined ? {} : { payload })
    })
    const botValue = async (endpoint: string, payload?: object) => {
      const result = object(await botCall(endpoint, payload))
      expect(result.ok, JSON.stringify(result)).toBe(true)
      return object(result.value)
    }
    send({ type: 'ready', device_id: frames[0]?.device_id })
    send({ type: 'connect' })
    await vi.waitFor(() => expect(frames[1]?.type).toBe('accept'))
    send({ type: 'connected' })
    await vi.waitFor(() => expect(relay.connected).toBe(true))

    // The Bot feed can open before the Host event stream, on its own mux stream.
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'feed', payload: { args: {} } })
    const feedItems = (streamId = 'feed') => replies().filter(row => row.streamId === streamId)
    await vi.waitFor(() => expect(feedItems().some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'hello')).toBe(true), { timeout: 10_000 })

    const hello = await botValue('hello')
    expect(hello).toMatchObject({ ok: true, value: { plugin: { name: 'ds-bot' }, api: 1 } })
    expect(Array.isArray(object(hello.value).capabilities)).toBe(true)

    const state = await botValue('state', { avatars: 'ref' })
    const stateValue = object(state.value)
    expect(stateValue.mainBotId).toBeTypeOf('string')
    const mainBotId = stateValue.mainBotId as string
    const mainBot = (stateValue.bots as unknown[]).map(object).find(bot => bot.id === mainBotId)
    expect(mainBot?.name).toBe('鹏宝')
    expect(mainBot?.workDir).toBeUndefined()

    const chat = await botValue('chat', { botId: mainBotId })
    expect(chat).toMatchObject({ ok: true, value: { sessionId: mainBotId, items: [] } })
    const memory = await botValue('memory-view', { botId: mainBotId })
    expect(memory).toMatchObject({ ok: true, value: { botId: mainBotId, entries: [] } })

    // Writing through the tunnel reaches the same team and streams events on the feed.
    const sent = await botValue('send', { sessionId: mainBotId, text: 'from phone' })
    expect(sent).toMatchObject({ ok: true, value: true })
    await vi.waitFor(() => expect(feedItems().some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'message')).toBe(true), { timeout: 10_000 })
    const created = await botValue('create-bot', { name: 'Phone Bot' })
    expect(created).toMatchObject({ ok: true, value: { name: 'Phone Bot' } })
    expect(object(created.value).workDir).toBeUndefined()

    // Desktop-side safety rules and fail-closed endpoint allowlist.
    const always = await botValue('approval-answer', { id: 'approval-1', choice: 'always' })
    expect(always).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    const full = await botValue('computer-app-answer', { id: 'app-1', answer: 'full' })
    expect(full).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    const parentImage = await botValue('image', { botId: mainBotId, parent: 'message-1' })
    expect(parentImage).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    for (const endpoint of [
      'phone-set', 'phone-pair', 'cloud-auth-status', 'session-list', 'api-set', 'mcp-save',
      'plugins-install', 'workspace-list', 'terminal-open', 'engine-set', 'computer-stop',
      'computer-screenshot', 'pengbao-account', 'not-a-bot-endpoint', '__proto__'
    ]) {
      const refused = await botValue(endpoint, {})
      expect(refused, endpoint).toMatchObject({ ok: false, error: { code: 'bot/refused' } })
    }
    for (const [args, code] of [
      [{ endpoint: '' }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 42 }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'hello', payload: [] }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'hello', extra: true }, 'METHOD_NOT_ALLOWED'],
      [{ endpoint: 'phone-set' }, 'bot/refused']
    ] as const) {
      const result = object(await call('dsBot/call', { ...args }))
      if (code === 'bot/refused') {
        expect(result, JSON.stringify(args)).toMatchObject({ ok: true, value: { ok: false, error: { code } } })
      } else {
        expect(result, JSON.stringify(args)).toMatchObject({ ok: false, error: { code } })
      }
    }
    for (const method of ['dsBot/unknown', 'bot/call']) {
      expect(await call(method, { endpoint: 'hello' })).toMatchObject({ ok: false, error: { code: 'METHOD_NOT_ALLOWED' } })
    }

    // Cancelling the Bot feed keeps the mux usable for a fresh feed and the Host event stream.
    data({ type: 'cancel', streamId: 'feed' })
    data({ type: 'open', endpoint: 'dsBot/feed', streamId: 'feed2', payload: { args: {} } })
    await vi.waitFor(() => expect(feedItems('feed2').some(row =>
      row.type === 'item' && isObject(row.value) && row.value.event === 'hello')).toBe(true), { timeout: 10_000 })
    data({ type: 'open', endpoint: '$events', streamId: 'events', payload: { args: {} } })
    await vi.waitFor(() => expect(feedItems('events').some(row =>
      row.type === 'item' && isObject(row.value) && row.value.type === 'ready')).toBe(true), { timeout: 10_000 })
    expect(await botValue('hello')).toMatchObject({ ok: true, value: { plugin: { name: 'ds-bot' } } })

    const wire = JSON.stringify(replies())
    for (const sensitive of [home, workspace, cookie, 'fixture-access']) {
      expect(wire.includes(sensitive)).toBe(false)
    }
  } finally {
    relay.stop()
    server.close()
    await host.stop()
    await rm(home, { recursive: true, force: true })
    await rm(workspace, { recursive: true, force: true })
  }
}, 180_000)
