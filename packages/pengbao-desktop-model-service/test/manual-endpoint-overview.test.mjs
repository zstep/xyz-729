import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { registerPrivatePluginConfiguration } from '../private.js'
import { installPluginConfigurationRuntime } from '../plugin-configuration-runtime.js'
import { createModelServiceConnections } from '../connections.js'

const gatewayUrl = 'http://127.0.0.1:43127'
const manualKey = 'm'.repeat(43)

test('overview includes the broker manual endpoint without exposing other runtime credentials', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-plugin-manual-'))
  const profileDir = join(root, 'profile')
  await mkdir(profileDir, { recursive: true })
  registerPrivatePluginConfiguration({ contractVersion: 1, gatewayUrl, capabilityToken: 'h'.repeat(32) })
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), method: options.method })
    return new Response(JSON.stringify({ baseUrl: `${gatewayUrl}/v1`, apiKey: manualKey }), { headers: { 'content-type': 'application/json' } })
  }
  let runtime
  try {
    const rootContext = {}
    const profile = { dir: profileDir, name: 'web' }
    const ctx = {
      root: rootContext,
      get(name) { return name === 'profileContext' ? profile : undefined },
      on() { return () => {} },
      effect() {},
      logger: { warn() {} }
    }
    runtime = await installPluginConfigurationRuntime(ctx)
    ctx.settings = { writable: false, describe: () => [] }
    const service = {
      consumers: () => [],
      catalog: async () => ({
        models: [], availability: { chat: { available: false, reason: 'unavailable' }, image: { available: false, reason: 'unavailable' } },
        defaults: {}, imageSelection: 'server-only', imageCatalogStatus: 'default-only'
      })
    }
    const controller = createModelServiceConnections(ctx, service, { videoModels: async () => [] })
    const view = await controller.overview()
    assert.deepEqual(view.manual, { baseUrl: `${gatewayUrl}/v1`, apiKey: manualKey })
    assert.deepEqual(calls, [{ url: `${gatewayUrl}/v1/plugin-configuration/manual`, method: 'GET' }])
    assert.equal(JSON.stringify(view).includes('h'.repeat(32)), false)
  } finally {
    await runtime?.dispose()
    globalThis.fetch = originalFetch
    await rm(root, { recursive: true, force: true })
  }
})