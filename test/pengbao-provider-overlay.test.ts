import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, describe, expect, it } from 'vitest'
import { Config } from '@deepseek-ai/dsh-llm-pi-ai'
import { streamSimple } from '@earendil-works/pi-ai/api/openai-completions'
import { PengbaoClient } from '../src/main/enterprise/client'
import {
  assertServableModels,
  MAX_REQUEST_IMAGE_BYTES,
  pengbaoProviderOverlayText,
  preparePengbaoProviderOverlay,
  removePengbaoProviderOverlay
} from '../src/main/enterprise/provider-overlay'

const REASONING_EFFORTS = { low: 'low', high: 'high', max: 'max' }
const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

describe('Pengbao provider overlay', () => {
  it('preserves user provider settings and pins Pengbao without an environment credential', () => {
    const text = pengbaoProviderOverlayText({
      gatewayUrl: 'http://127.0.0.1:43129/',
      models: [{ id: 'model-a', name: 'Model A' }, { id: 'model-b' }]
    }, { providers: { other: { api: 'openai-completions' }, pengbao: { baseURL: 'https://wrong.example' } }, keep: true })
    const row = (parse(text) as Array<{ config: Record<string, any> }>)[0]!
    expect(row.config.keep).toBe(true)
    expect(row.config.providers.other).toEqual({ api: 'openai-completions' })
    expect(row.config.providers.pengbao).toEqual({
      api: 'openai-completions', displayName: 'Pengbao', baseURL: 'http://127.0.0.1:43129/v1',
      defaultInput: ['text'], reasoning: 'high', maxRequestImageBytes: MAX_REQUEST_IMAGE_BYTES,
      models: [
        { id: 'model-a', name: 'Model A', input: ['text'], reasoningEfforts: REASONING_EFFORTS },
        { id: 'model-b', input: ['text'], reasoningEfforts: REASONING_EFFORTS }
      ]
    })
    expect(row.config.providers.pengbao).not.toHaveProperty('apiKeyEnv')
  })

  it('bounds request images so long visual workflows offload old renders', () => {
    const text = pengbaoProviderOverlayText({
      gatewayUrl: 'http://127.0.0.1:43129',
      models: [{ id: 'vision', input: ['text', 'image'] }]
    }, undefined)
    const provider = parse(text)[0].config.providers.pengbao
    // The adapter's 20 MiB default let one Word task grow to ~7 MiB per step.
    expect(MAX_REQUEST_IMAGE_BYTES).toBeLessThan(5 * 1024 * 1024)
    expect(provider.maxRequestImageBytes).toBe(MAX_REQUEST_IMAGE_BYTES)
  })

  it('pins explicit per-model input without copying upstream route settings', () => {
    const text = pengbaoProviderOverlayText({
      gatewayUrl: 'http://127.0.0.1:43129',
      models: [
        { id: 'vision', input: ['text', 'image'] },
        { id: 'text', input: ['text'] },
        { id: 'legacy' },
        { id: 'empty', input: [] }
      ]
    }, undefined)
    const provider = parse(text)[0].config.providers.pengbao
    expect(provider.defaultInput).toEqual(['text'])
    expect(provider.models).toEqual([
      { id: 'vision', input: ['text', 'image'], reasoningEfforts: REASONING_EFFORTS },
      { id: 'text', input: ['text'], reasoningEfforts: REASONING_EFFORTS },
      { id: 'legacy', input: ['text'], reasoningEfforts: REASONING_EFFORTS },
      { id: 'empty', input: ['text'], reasoningEfforts: REASONING_EFFORTS }
    ])
    expect(provider).not.toHaveProperty('apiKeyEnv')
  })

  it('declares the reasoning levels the locked pi-ai adapter exposes in the model menu', async () => {
    const text = pengbaoProviderOverlayText({
      gatewayUrl: 'http://127.0.0.1:43129',
      models: [{ id: 'deepseek-v4.1-flash-1214', name: 'deepseek-v4.1-flash' }]
    }, undefined)
    const provider = parse(text)[0].config.providers.pengbao
    const configured = Config({ providers: { pengbao: provider } }).providers.get().pengbao
    if (configured === undefined) throw new Error('expected a resolved Pengbao provider')
    const configuredModel = configured.models?.[0]
    if (configuredModel === undefined) throw new Error('expected a resolved Pengbao model')
    expect(configured.reasoning).toBe('high')
    expect(configured.models).toHaveLength(1)
    expect(configuredModel).toMatchObject({
      id: 'deepseek-v4.1-flash-1214', name: 'deepseek-v4.1-flash', input: ['text'], reasoningEfforts: REASONING_EFFORTS
    })

    // Mirror the installed adapter's catalog projection: the composer only
    // renders its effort menu when this metadata is present.
    const source = await readFile(join(import.meta.dirname, '..', 'node_modules/@deepseek-ai/dsh-llm-pi-ai/lib/index.js'), 'utf8')
    const helper = (name: string) => {
      const start = source.indexOf(`function ${name}(`)
      return source.slice(start, source.indexOf('\n}', start) + 2)
    }
    const levels = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max']
    const resolveReasoning = new Function('THINKING_LEVELS', 'invalid', `${helper('resolveModelReasoning')};return resolveModelReasoning`)(levels, (providerName: string, message: string) => {
      throw new Error(`${providerName}: ${message}`)
    }) as (provider: string, entry: { reasoningEfforts?: unknown }, base?: unknown) => { reasoning: boolean; thinkingLevelMap?: Record<string, string | null> }
    const supported = new Function('THINKING_LEVELS', `${helper('getSupportedThinkingLevels')};return getSupportedThinkingLevels`)(levels) as (model: { reasoning?: boolean; thinkingLevelMap?: Record<string, string | null> }) => string[]
    const reasoningInfo = new Function('getSupportedThinkingLevels', 'brandString', `${helper('reasoningInfo')};return reasoningInfo`)(supported, (value: string) => value) as (model: { reasoning?: boolean; thinkingLevelMap?: Record<string, string | null> }, defaultLevel?: string) => Record<string, unknown>
    const resolved = resolveReasoning('pengbao', configuredModel, undefined)
    const model = { id: configuredModel.id, provider: 'pengbao', name: configuredModel.name, input: configuredModel.input, ...resolved }
    expect(reasoningInfo(model, configured.reasoning)).toEqual({
      reasoning: {
        efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }],
        defaultEffort: 'high'
      }
    })

    const piModel: Parameters<typeof streamSimple>[0] = {
      id: configuredModel.id,
      name: configuredModel.name ?? configuredModel.id,
      provider: 'pengbao',
      api: 'openai-completions',
      baseUrl: 'http://127.0.0.1:43129/v1',
      input: ['text'],
      maxTokens: 4096,
      contextWindow: 100000,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      reasoning: resolved.reasoning,
      ...(resolved.thinkingLevelMap === undefined ? {} : { thinkingLevelMap: resolved.thinkingLevelMap })
    }
    for (const level of ['low', 'high', 'max'] as const) {
      let payload: unknown
      const context = { messages: [{ role: 'user', content: 'Hi', timestamp: 1 }] } as unknown as Parameters<typeof streamSimple>[1]
      const events = streamSimple(piModel, context, {
        apiKey: 'fixture-key',
        reasoning: level,
        onPayload(value: unknown) {
          payload = value
          throw new Error('stop before network')
        }
      })
      await events.result()
      expect(payload).toMatchObject({ reasoning_effort: level })
    }
  })

  it('pins only client-enabled text models once the catalog is tagged', () => {
    const text = pengbaoProviderOverlayText({
      gatewayUrl: 'http://127.0.0.1:43129',
      models: [
        { id: 'chat', client: { enabled: true, types: ['text'] } },
        { id: 'vision', client: { enabled: true, types: ['text', 'image'] } },
        { id: 'image', client: { enabled: true, types: ['image'] } },
        { id: 'off', client: { enabled: false, types: ['text'] } },
        { id: 'legacy' }
      ]
    }, undefined)
    const provider = parse(text)[0].config.providers.pengbao
    expect(provider.models.map((model: { id: string }) => model.id)).toEqual(['chat', 'vision'])
    expect(() => assertServableModels([
      { id: 'image', client: { enabled: true, types: ['image'] } },
      { id: 'legacy' }
    ])).toThrow('serves no models')
  })

  it('uses the later home patch config and removes its managed overlay', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-overlay-'))
    dirs.push(home)
    const profile = join(home, 'profiles', 'web')
    await mkdir(profile, { recursive: true })
    await writeFile(join(profile, 'cordis.patch.yml'), '- id: llm-pi-ai\n  config:\n    providers:\n      profile: { api: openai-completions }\n')
    await writeFile(join(home, 'cordis.patch.yml'), '- id: llm-pi-ai\n  config:\n    providers:\n      home: { api: openai-completions }\n')
    const path = await preparePengbaoProviderOverlay(home, 'web', { gatewayUrl: 'http://127.0.0.1:43129', models: [{ id: 'm' }] })
    const row = (parse(await readFile(path, 'utf8')) as Array<{ config: { providers: Record<string, unknown> } }>)[0]!
    expect(row.config.providers).toHaveProperty('home')
    expect(row.config.providers).not.toHaveProperty('profile')
    await removePengbaoProviderOverlay(home)
    await expect(readFile(path, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('fails on malformed user patches and an empty model catalog', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-overlay-'))
    dirs.push(home)
    await writeFile(join(home, 'cordis.patch.yml'), '- id: llm-pi-ai\n  config: "unterminated\n')
    await expect(preparePengbaoProviderOverlay(home, 'web', { gatewayUrl: 'http://127.0.0.1:43129', models: [{ id: 'm' }] }))
      .rejects.toThrow('does not carry a config object')
    await writeFile(join(home, 'cordis.patch.yml'), '{unterminated: "y')
    await expect(preparePengbaoProviderOverlay(home, 'web', { gatewayUrl: 'http://127.0.0.1:43129', models: [{ id: 'm' }] }))
      .rejects.toThrow('profile patch layer could not be read')
    expect(() => assertServableModels([])).toThrow('serves no models')
    expect(() => assertServableModels([{ id: 'm' }])).not.toThrow()
  })
})

describe('Pengbao model catalog client', () => {
  it.each([true, false])('preserves strict server vision declarations (wrapped: %s)', async wrapped => {
    const data = [
      { id: 'vision', name: 'Vision', info: { meta: { capabilities: { vision: true } } }, baseURL: 'https://untrusted.example', apiKey: 'not-a-real-key' },
      { id: 'text', info: { meta: { capabilities: { vision: false } } } },
      { id: 'unknown' },
      { id: 'generated-image', capabilities: { vision: true }, output: ['image'] },
      { id: 'text', info: { meta: { capabilities: { vision: true } } } }
    ]
    const client = new PengbaoClient({ fetch: async () => Response.json(wrapped ? { data } : data) })
    const models = await client.models()
    expect(models).toEqual([
      { id: 'vision', name: 'Vision', input: ['text', 'image'] },
      { id: 'text', input: ['text'] },
      { id: 'unknown', input: ['text'] },
      { id: 'generated-image', input: ['text'] }
    ])
    const overlay = pengbaoProviderOverlayText({ gatewayUrl: 'http://127.0.0.1:43129', models }, undefined)
    expect(parse(overlay)[0].config.providers.pengbao.models).toEqual(
      models.map(model => ({ ...model, reasoningEfforts: REASONING_EFFORTS }))
    )
    expect(overlay).not.toContain('untrusted.example')
    expect(overlay).not.toContain('not-a-real-key')
  })

  it.each([
    {},
    { info: null },
    { info: [] },
    { info: 'invalid' },
    { info: { meta: null } },
    { info: { meta: [] } },
    { info: { meta: 'invalid' } },
    { info: { meta: { capabilities: null } } },
    { info: { meta: { capabilities: [] } } },
    { info: { meta: { capabilities: 'invalid' } } },
    ...[false, null, 'true', 1, {}, []].map(vision => ({ info: { meta: { capabilities: { vision } } } }))
  ])('keeps absent or malformed capability metadata text-only: %j', async metadata => {
    const client = new PengbaoClient({ fetch: async () => Response.json({ data: [{ id: 'model', ...metadata }] }) })
    await expect(client.models()).resolves.toEqual([{ id: 'model', input: ['text'] }])
  })

  it('maps model listings, deduplicates IDs and uses the authenticated fixed route', async () => {
    let requested = ''
    let init: RequestInit | undefined
    const client = new PengbaoClient({ fetch: async (url, options) => {
      requested = String(url)
      init = options
      return Response.json({ data: [
        { id: 'm1', name: 'Model 1' }, { id: 'm1', name: 'duplicate' }, { id: '  ' }, null, { id: 'm2' }
      ] })
    } })
    client.setToken('private-jwt')
    await expect(client.models()).resolves.toEqual([{ id: 'm1', name: 'Model 1', input: ['text'] }, { id: 'm2', input: ['text'] }])
    expect(requested).toBe('https://pengbao.ecombus.net/api/v1/models')
    expect(init?.method).toBe('GET')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer private-jwt')
  })
})
