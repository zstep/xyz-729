import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, it, vi } from 'vitest'
import WebSocket, { WebSocketServer } from 'ws'
import { startPengbaoGateway } from '../../src/main/enterprise/gateway'
import { preparePengbaoProviderOverlay } from '../../src/main/enterprise/provider-overlay'
import { AccountRelay } from '../../src/main/mobile/account-relay'
import { isObject } from '../../src/main/mobile/mobile-conversation'
import { DesktopHostProcess } from '../../src/main/shell/backend/host-process'
import { writeDesktopProductPatch } from '../../src/main/shell/product-patch'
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
