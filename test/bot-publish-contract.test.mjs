import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readBotPackage } from '../packages/pengbao-desktop-bots/bot-package.mjs'
import { createBotsHost } from '../packages/pengbao-desktop-bots/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const MARKET_BASE = 'http://127.0.0.1:4000/desktop-bots/'
const MARKET_TOKEN = 't'.repeat(40)

function jsonRequest(path, method, body) {
  return new Request(`http://127.0.0.1/api/desktop-bots/${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
}

/** The shape the fixed runtime's `bot-template-export` returns. */
function runtimeExport() {
  return {
    schemaVersion: 1,
    kind: 'bot-template',
    manifest: {
      schemaVersion: 1,
      id: 'placeholder-bot',
      version: '0.1.0',
      name: '销售助手',
      role: '销售助手',
      description: '预览占位描述',
      identityPrompt: '你是销售助手。',
      agentPreset: null,
      recommendedModel: {},
      skills: [{ name: 'lead', path: 'skills/lead/SKILL.md', description: 'Lead' }],
      connectors: [],
      tasks: [],
      workdirInit: [{ path: 'README.md' }, { path: 'data.bin' }],
      minDesktopVersion: '0.0.0',
      license: 'Internal',
      category: 'other'
    },
    files: {
      'skills/lead/SKILL.md': {
        encoding: 'utf8',
        data: '---\nname: lead\ndescription: Lead\n---\n# Lead\n'
      },
      'workdir/README.md': { encoding: 'utf8', data: '# 销售说明\n你好，世界\n' },
      'workdir/data.bin': { encoding: 'base64', data: Buffer.from([0, 1, 2, 3, 255, 254]).toString('base64') }
    },
    warnings: [],
    excluded: ['secrets', 'memory', 'sessions', 'browser-profiles', 'state', 'chat-tails']
  }
}

function publishMeta(overrides = {}) {
  return {
    packageId: 'sales-helper',
    version: '1.2.0',
    scope: 'team',
    teamId: 'team-1',
    title: '销售助手',
    descriptionZh: '面向销售团队的助手',
    descriptionEn: 'Sales helper',
    category: 'sales',
    license: 'Apache-2.0',
    ...overrides
  }
}

async function hostWith(fetchImpl) {
  const root = await mkdtemp(join(tmpdir(), 'bots-publish-contract-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    marketBaseUrl: MARKET_BASE,
    marketToken: MARKET_TOKEN
  }, { fetch: fetchImpl })
  return { root, host }
}

describe('runtime export to host publish contract', () => {
  it('publishes runtime {encoding, data} files and roundtrips the package', async () => {
    const exported = runtimeExport()
    const meta = publishMeta()
    const calls = []
    const fetchImpl = vi.fn(async (url, init) => {
      calls.push({
        url: String(url),
        method: init?.method,
        auth: new Headers(init?.headers).get('authorization'),
        body: init?.body
      })
      return Response.json({
        bot: { id: 'bot-1', packageId: meta.packageId, version: meta.version, status: 'active' },
        version: { version: meta.version, latest: true }
      })
    })
    const { host } = await hostWith(fetchImpl)

    const response = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: { manifest: exported.manifest, files: exported.files },
      meta
    }))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      bot: { id: 'bot-1', packageId: 'sales-helper', version: '1.2.0', status: 'active' },
      version: { version: '1.2.0', latest: true }
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      url: `${MARKET_BASE}publish`,
      method: 'POST',
      auth: `Bearer ${MARKET_TOKEN}`
    })
    const forwarded = JSON.parse(calls[0].body)
    expect(forwarded).toMatchObject({
      packageId: 'sales-helper',
      version: '1.2.0',
      scope: 'team',
      teamId: 'team-1',
      title: '销售助手',
      descriptionZh: '面向销售团队的助手',
      descriptionEn: 'Sales helper',
      category: 'sales',
      license: 'Apache-2.0'
    })
    const bytes = Buffer.from(forwarded.package, 'base64')
    expect(forwarded.sha256).toBe(createHash('sha256').update(bytes).digest('hex'))

    const unpacked = readBotPackage(bytes)
    expect(unpacked.manifest).toMatchObject({
      id: 'sales-helper',
      version: '1.2.0',
      name: '销售助手',
      description: '面向销售团队的助手',
      category: 'sales',
      license: 'Apache-2.0'
    })
    expect(unpacked.manifest.id).not.toBe(exported.manifest.id)
    expect(unpacked.manifest.version).not.toBe(exported.manifest.version)
    expect(unpacked.files['skills/lead/SKILL.md'].toString('utf8')).toBe(exported.files['skills/lead/SKILL.md'].data)
    expect(unpacked.files['workdir/README.md'].toString('utf8')).toBe(exported.files['workdir/README.md'].data)
    expect(unpacked.files['workdir/data.bin'].equals(Buffer.from([0, 1, 2, 3, 255, 254]))).toBe(true)
  })

  it('rejects invalid encoding and oversized utf8 runtime files', async () => {
    const exported = runtimeExport()
    const fetchImpl = vi.fn(async () => Response.json({ bot: {}, version: {} }))
    const { host } = await hostWith(fetchImpl)

    const invalidEncoding = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: {
        manifest: exported.manifest,
        files: { ...exported.files, 'workdir/README.md': { encoding: 'latin1', data: 'x' } }
      },
      meta: publishMeta()
    }))
    expect(invalidEncoding.status).toBe(400)
    expect(await invalidEncoding.json()).toMatchObject({ code: 'bot_package_invalid' })

    const oversized = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: {
        manifest: exported.manifest,
        files: {
          ...exported.files,
          'skills/lead/SKILL.md': { encoding: 'utf8', data: 'a'.repeat(64 * 1024 + 1) }
        }
      },
      meta: publishMeta()
    }))
    expect(oversized.status).toBe(413)
    expect(await oversized.json()).toMatchObject({ code: 'bot_package_too_large' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
