import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BotPackageError,
  readBotPackage,
  writeBotPackage
} from '../packages/pengbao-desktop-bots/bot-package.mjs'
import { createBotsHost } from '../packages/pengbao-desktop-bots/index.js'
import {
  SENSITIVE_EXCLUSIONS,
  buildPublishBody,
  sanitizeTemplatePackage
} from '../packages/pengbao-desktop-bots/publish-pack.mjs'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const MARKET_BASE = 'http://127.0.0.1:4000/desktop-bots/'
const MARKET_TOKEN = 't'.repeat(40)
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
const SKILL_TEXT = '---\nname: helper\ndescription: Helper\n---\n# Helper\n'
const NOTES_TEXT = '# Notes\n'

function base64(value) {
  return Buffer.from(value).toString('base64')
}

function baseManifest(overrides = {}) {
  return {
    schemaVersion: 1,
    id: 'demo-bot',
    version: '1.0.0',
    name: '演示 Bot',
    description: '一个演示 Bot',
    identityPrompt: 'You are a helpful demo bot.',
    avatar: 'avatar.png',
    skills: [{ name: 'helper', path: 'skills/helper/SKILL.md', description: 'Helper' }],
    workdirInit: [{ path: 'notes.md' }],
    ...overrides
  }
}

function baseTemplate(overrides = {}) {
  return {
    manifest: baseManifest(overrides.manifest),
    files: {
      'avatar.png': base64(PNG),
      'skills/helper/SKILL.md': base64(SKILL_TEXT),
      'workdir/notes.md': base64(NOTES_TEXT),
      ...overrides.files
    }
  }
}

function baseMeta(overrides = {}) {
  return {
    packageId: 'demo-bot',
    version: '1.2.3',
    scope: 'team',
    teamId: 'team-1',
    title: '演示 Bot',
    descriptionZh: '中文简介',
    descriptionEn: 'English description',
    category: 'general',
    license: 'MIT',
    ...overrides
  }
}

function caught(fn) {
  try {
    fn()
  } catch (error) {
    return error
  }
  throw new Error('Expected the call to throw.')
}

function jsonRequest(path, method, body) {
  return new Request(`http://127.0.0.1/api/desktop-bots/${path}`, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  })
}

async function hostWith(fetchImpl) {
  const root = await mkdtemp(join(tmpdir(), 'bots-publish-'))
  roots.push(root)
  const host = createBotsHost({
    root,
    botRoot: join(root, 'bot'),
    marketBaseUrl: MARKET_BASE,
    marketToken: MARKET_TOKEN
  }, { fetch: fetchImpl })
  return { root, host }
}

describe('bot publish packing', () => {
  it('sanitize_packs_only_allowed_template_files', () => {
    const packed = sanitizeTemplatePackage({
      template: baseTemplate(),
      meta: baseMeta(),
      desktopVersion: '0.16.0'
    })
    expect(Buffer.isBuffer(packed.bytes)).toBe(true)
    expect(packed.sha256).toBe(createHash('sha256').update(packed.bytes).digest('hex'))
    expect(packed.excluded).toEqual(SENSITIVE_EXCLUSIONS)
    expect(SENSITIVE_EXCLUSIONS).toEqual([
      'secrets',
      'memory',
      'sessions',
      'browser-profiles',
      'local-changes',
      'installed-plugins'
    ])
    expect(packed.filesCount).toBe(4)
    expect(packed.manifest.version).toBe('1.2.3')
    expect(packed.files['avatar.png']).toBeInstanceOf(Buffer)
    expect(packed.files['avatar.png'].equals(PNG)).toBe(true)
    expect(packed.files['skills/helper/SKILL.md'].toString('utf8')).toBe(SKILL_TEXT)
    expect(packed.files['workdir/notes.md'].toString('utf8')).toBe(NOTES_TEXT)

    const sensitiveFiles = [
      { path: 'memory/a.md', expectedCode: 'bot_template_sensitive_file' },
      { path: 'secrets.json', expectedCode: 'bot_template_sensitive_file' },
      { path: 'sessions/s.json', expectedCode: 'bot_template_sensitive_file' },
      { path: 'browser-profiles/x', expectedCode: 'bot_template_sensitive_file' },
      { path: 'local-changes/diff.patch', expectedCode: 'bot_template_sensitive_file' },
      { path: 'installed-plugins/p/plugin.js', expectedCode: 'bot_template_sensitive_file' }
    ]
    for (const { path, expectedCode } of sensitiveFiles) {
      const error = caught(() => sanitizeTemplatePackage({
        template: baseTemplate({ files: { [path]: base64('leaked') } }),
        meta: baseMeta(),
        desktopVersion: '0.16.0'
      }))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
      expect(error.code).toBe(expectedCode)
    }

    const badPaths = [
      '../evil.md',
      'skills/../../evil.md',
      '/etc/passwd',
      'workdir/node_modules/x.js',
      'skills/.git/config',
      'skills\\evil.md',
      'workdir/a\0b'
    ]
    for (const path of badPaths) {
      const error = caught(() => sanitizeTemplatePackage({
        template: baseTemplate({ files: { [path]: base64('leaked') } }),
        meta: baseMeta(),
        desktopVersion: '0.16.0'
      }))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }
  })

  it('sanitize_rejects_connector_secrets_and_bad_meta', () => {
    const connector = {
      id: 'weather',
      kind: 'connector',
      name: 'Weather',
      authKind: 'key',
      requiredSecrets: [{ name: 'api_key', label: 'API Key', required: true }]
    }
    const secretError = caught(() => sanitizeTemplatePackage({
      template: baseTemplate({
        manifest: { connectors: [{ ...connector, value: 'leaked' }] }
      }),
      meta: baseMeta(),
      desktopVersion: '0.16.0'
    }))
    expect(secretError).toBeInstanceOf(BotPackageError)
    expect(secretError.status).toBe(400)

    const badMetas = [
      baseMeta({ scope: 'team', teamId: '' }),
      baseMeta({ scope: 'team', teamId: undefined }),
      baseMeta({ scope: 'public' }),
      baseMeta({ packageId: 'Bad_Bot' }),
      baseMeta({ packageId: 'ab' }),
      baseMeta({ packageId: '../demo' }),
      baseMeta({ version: 'v1.2.3' }),
      baseMeta({ title: '' }),
      baseMeta({ title: '   ' }),
      baseMeta({ title: 'x'.repeat(81) }),
      baseMeta({ descriptionZh: '' }),
      baseMeta({ descriptionZh: 'x'.repeat(2001) }),
      baseMeta({ descriptionEn: 'x'.repeat(2001) }),
      baseMeta({ descriptionEn: 42 })
    ]
    for (const meta of badMetas) {
      const error = caught(() => sanitizeTemplatePackage({
        template: baseTemplate(),
        meta,
        desktopVersion: '0.16.0'
      }))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(400)
    }

    // Defaults for optional meta fields.
    const defaults = sanitizeTemplatePackage({
      template: baseTemplate(),
      meta: baseMeta({ scope: 'enterprise', teamId: undefined, descriptionEn: undefined, category: undefined, license: undefined }),
      desktopVersion: '0.16.0'
    })
    const publishBody = buildPublishBody({
      ...baseMeta({ scope: 'enterprise', teamId: undefined, descriptionEn: undefined, category: undefined, license: undefined })
    }, defaults)
    expect(publishBody).toMatchObject({
      packageId: 'demo-bot',
      version: '1.2.3',
      scope: 'enterprise',
      title: '演示 Bot',
      descriptionZh: '中文简介',
      descriptionEn: '中文简介',
      category: 'other',
      license: 'Internal'
    })
    expect(publishBody.teamId).toBeUndefined()

    // Desktop version gate uses the manifest minDesktopVersion.
    const tooOld = caught(() => sanitizeTemplatePackage({
      template: baseTemplate({ manifest: { minDesktopVersion: '0.20.0' } }),
      meta: baseMeta(),
      desktopVersion: '0.16.0'
    }))
    expect(tooOld).toBeInstanceOf(BotPackageError)
    expect(tooOld.status).toBe(409)
    expect(tooOld.code).toBe('bot/desktop-too-old')
  })

  it('sanitize_enforces_shared_limits_and_strict_semver', async () => {
    const prefix = '---\nname: helper\ndescription: Helper\n---\n'
    const exactSkill = Buffer.concat([
      Buffer.from(prefix, 'utf8'),
      Buffer.alloc(64 * 1024 - Buffer.byteLength(prefix), 'x')
    ])
    expect(exactSkill.length).toBe(64 * 1024)
    const atLimit = sanitizeTemplatePackage({
      template: baseTemplate({ files: { 'skills/helper/SKILL.md': exactSkill.toString('base64') } }),
      meta: baseMeta(),
      desktopVersion: '0.16.0'
    })
    expect(atLimit.files['skills/helper/SKILL.md'].length).toBe(64 * 1024)

    const oversizedSkill = Buffer.concat([exactSkill, Buffer.from('x')])
    for (const path of ['skills/helper/SKILL.md', 'skills/helper/extra.md']) {
      const error = caught(() => sanitizeTemplatePackage({
        template: baseTemplate({ files: { [path]: oversizedSkill.toString('base64') } }),
        meta: baseMeta(),
        desktopVersion: '0.16.0'
      }))
      expect(error).toBeInstanceOf(BotPackageError)
      expect(error.status).toBe(413)
      expect(error.code).toBe('bot_package_too_large')
    }

    // Pattern-valid but non-strict SemVer prereleases must map to 400, not a
    // TypeError from `semver.lt`.
    const badDesktop = caught(() => sanitizeTemplatePackage({
      template: baseTemplate(),
      meta: baseMeta(),
      desktopVersion: '1.0.0-01'
    }))
    expect(badDesktop).toBeInstanceOf(BotPackageError)
    expect(badDesktop.status).toBe(400)
    expect(badDesktop.code).toBe('bot/invalid')

    for (const desktopVersion of ['0.16.0', undefined]) {
      const badManifest = caught(() => sanitizeTemplatePackage({
        template: baseTemplate({ manifest: { minDesktopVersion: '1.0.0-01' } }),
        meta: baseMeta(),
        desktopVersion
      }))
      expect(badManifest).toBeInstanceOf(BotPackageError)
      expect(badManifest.status).toBe(400)
      expect(badManifest.code).toBe('bot/invalid')
    }

    // The host maps the invalid desktop version to 400 without calling upstream.
    const fetchImpl = vi.fn()
    const { host } = await hostWith(fetchImpl)
    const previous = process.env.DSH_CLIENT_VERSION
    try {
      process.env.DSH_CLIENT_VERSION = '1.0.0-01'
      const response = await host.handlers.publish(jsonRequest('publish', 'POST', {
        template: baseTemplate(),
        meta: baseMeta()
      }))
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ code: 'bot/invalid' })
      expect(fetchImpl).not.toHaveBeenCalled()
    } finally {
      if (previous === undefined) delete process.env.DSH_CLIENT_VERSION
      else process.env.DSH_CLIENT_VERSION = previous
    }
  })

  it('expands_exported_files_and_computes_sha', () => {
    // Files may be Buffers, base64 strings, or the runtime export's `{ encoding, data }` objects.
    const template = baseTemplate()
    template.files['workdir/notes.md'] = Buffer.from(NOTES_TEXT)
    template.files['skills/helper/SKILL.md'] = { encoding: 'utf8', data: SKILL_TEXT }
    template.files['avatar.png'] = { encoding: 'base64', data: PNG.toString('base64') }
    const meta = baseMeta({ version: '2.0.0' })
    const packed = sanitizeTemplatePackage({ template, meta, desktopVersion: '0.16.0' })

    const readBack = readBotPackage(packed.bytes)
    expect(readBack.manifest.id).toBe('demo-bot')
    expect(readBack.manifest.version).toBe(meta.version)
    expect(readBack.manifest.license).toBe('MIT')
    expect(readBack.files['avatar.png'].equals(PNG)).toBe(true)
    expect(readBack.files['skills/helper/SKILL.md'].toString('utf8')).toBe(SKILL_TEXT)
    expect(readBack.files['workdir/notes.md'].toString('utf8')).toBe(NOTES_TEXT)

    // The same bytes also round-trip through writeBotPackage.
    const rewritten = writeBotPackage({ manifest: readBack.manifest, files: readBack.files })
    expect(readBotPackage(rewritten.bytes).manifest.version).toBe(meta.version)

    const body = buildPublishBody(meta, packed)
    expect(body.sha256).toBe(packed.sha256)
    expect(body.sha256).toBe(createHash('sha256').update(packed.bytes).digest('hex'))
    expect(Buffer.from(body.package, 'base64').equals(packed.bytes)).toBe(true)
    expect(body).toMatchObject({
      packageId: 'demo-bot',
      version: '2.0.0',
      scope: 'team',
      teamId: 'team-1',
      title: '演示 Bot',
      descriptionZh: '中文简介',
      descriptionEn: 'English description',
      category: 'general',
      license: 'MIT'
    })
  })

  it('publish_forward_and_error_mapping', async () => {
    const calls = []
    let reply = () => Response.json({
      bot: { id: 'bot-1', packageId: 'demo-bot', version: '1.2.3', status: 'active' },
      version: { version: '1.2.3', latest: true }
    })
    const fetchImpl = vi.fn(async (url, init) => {
      calls.push({
        url: String(url),
        method: init?.method ?? 'GET',
        auth: new Headers(init?.headers).get('authorization'),
        contentType: new Headers(init?.headers).get('content-type'),
        body: typeof init?.body === 'string' ? init.body : undefined
      })
      return reply(String(url), init)
    })
    const { host } = await hostWith(fetchImpl)

    const response = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: baseTemplate(),
      meta: baseMeta()
    }))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({
      bot: { id: 'bot-1', packageId: 'demo-bot', version: '1.2.3', status: 'active' },
      version: { version: '1.2.3', latest: true }
    })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      url: `${MARKET_BASE}publish`,
      method: 'POST',
      auth: `Bearer ${MARKET_TOKEN}`,
      contentType: 'application/json'
    })
    const forwarded = JSON.parse(calls[0].body)
    expect(forwarded).toMatchObject({
      sha256: createHash('sha256').update(Buffer.from(forwarded.package, 'base64')).digest('hex'),
      packageId: 'demo-bot',
      version: '1.2.3',
      scope: 'team',
      teamId: 'team-1',
      title: '演示 Bot',
      descriptionZh: '中文简介',
      descriptionEn: 'English description',
      category: 'general',
      license: 'MIT'
    })
    const unpacked = readBotPackage(Buffer.from(forwarded.package, 'base64'))
    expect(unpacked.manifest.id).toBe('demo-bot')
    expect(unpacked.manifest.version).toBe('1.2.3')
    expect(unpacked.files['avatar.png'].equals(PNG)).toBe(true)

    // Upstream detail + status pass through.
    reply = () => Response.json({ detail: '版本已存在' }, { status: 409 })
    const conflict = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: baseTemplate(),
      meta: baseMeta()
    }))
    expect(conflict.status).toBe(409)
    expect(conflict.headers.get('cache-control')).toBe('no-store')
    expect(await conflict.json()).toEqual({ error: '版本已存在' })

    // 401 maps to the shared relogin copy.
    reply = () => Response.json({ detail: 'unauthorized' }, { status: 401 })
    const unauthorized = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: baseTemplate(),
      meta: baseMeta()
    }))
    expect(unauthorized.status).toBe(401)
    expect((await unauthorized.json()).error).toContain('请重新登录鹏宝账号后再试')

    // Sensitive template files are rejected before any upstream call.
    const before = calls.length
    const sensitive = await host.handlers.publish(jsonRequest('publish', 'POST', {
      template: baseTemplate({ files: { 'memory/a.md': base64('leaked') } }),
      meta: baseMeta()
    }))
    expect(sensitive.status).toBe(400)
    expect((await sensitive.json()).code).toBe('bot_template_sensitive_file')
    expect(calls).toHaveLength(before)
  })

  it('withdraw_status_delete_version_routes', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, init) => {
      const target = String(url)
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      calls.push({
        url: target,
        method: init?.method ?? 'GET',
        auth: new Headers(init?.headers).get('authorization'),
        body
      })
      if (target.endsWith('/withdraw')) return Response.json({ bot: { id: 'abc', status: 'withdrawn' } })
      if (target.endsWith('/status')) return Response.json({ bot: { id: 'abc', status: body?.status ?? 'active' } })
      if (target.includes('/versions/')) return Response.json({ deleted: '1.2.3' })
      return Response.json({ detail: 'Not Found' }, { status: 404 })
    })
    const { host } = await hostWith(fetchImpl)

    const withdrawn = await host.handlers.withdraw(jsonRequest('withdraw', 'POST', { id: 'abc', reason: '不再维护' }))
    expect(withdrawn.status).toBe(200)
    expect(withdrawn.headers.get('cache-control')).toBe('no-store')
    expect(await withdrawn.json()).toEqual({ bot: { id: 'abc', status: 'withdrawn' } })
    expect(calls[0]).toMatchObject({
      url: `${MARKET_BASE}abc/withdraw`,
      method: 'POST',
      auth: `Bearer ${MARKET_TOKEN}`,
      body: { reason: '不再维护' }
    })

    const withdrawnNoReason = await host.handlers.withdraw(jsonRequest('withdraw', 'POST', { id: 'abc' }))
    expect(withdrawnNoReason.status).toBe(200)
    expect(calls[1]).toMatchObject({ url: `${MARKET_BASE}abc/withdraw`, method: 'POST', body: {} })

    const delisted = await host.handlers.setStatus(jsonRequest('status', 'POST', {
      id: 'abc',
      status: 'delisted',
      reason: '违规'
    }))
    expect(delisted.status).toBe(200)
    expect(await delisted.json()).toEqual({ bot: { id: 'abc', status: 'delisted' } })
    expect(calls[2]).toMatchObject({
      url: `${MARKET_BASE}abc/status`,
      method: 'POST',
      auth: `Bearer ${MARKET_TOKEN}`,
      body: { status: 'delisted', reason: '违规' }
    })

    const active = await host.handlers.setStatus(jsonRequest('status', 'POST', { id: 'abc', status: 'active' }))
    expect(active.status).toBe(200)
    expect(calls[3]).toMatchObject({ url: `${MARKET_BASE}abc/status`, method: 'POST', body: { status: 'active' } })

    const deleted = await host.handlers.deleteVersion(jsonRequest('delete-version', 'POST', {
      id: 'abc',
      version: '1.2.3'
    }))
    expect(deleted.status).toBe(200)
    expect(await deleted.json()).toEqual({ deleted: '1.2.3' })
    expect(calls[4]).toMatchObject({
      url: `${MARKET_BASE}abc/versions/1.2.3`,
      method: 'DELETE',
      auth: `Bearer ${MARKET_TOKEN}`
    })

    const before = calls.length
    const badRequests = [
      host.handlers.withdraw(jsonRequest('withdraw', 'POST', { id: '../bad' })),
      host.handlers.withdraw(jsonRequest('withdraw', 'POST', { id: 'abc', reason: 'x'.repeat(501) })),
      host.handlers.setStatus(jsonRequest('status', 'POST', { id: 'abc', status: 'withdrawn' })),
      host.handlers.setStatus(jsonRequest('status', 'POST', { id: 'abc' })),
      host.handlers.deleteVersion(jsonRequest('delete-version', 'POST', { id: 'abc', version: 'v1' })),
      host.handlers.deleteVersion(jsonRequest('delete-version', 'POST', { id: 'abc' }))
    ]
    for (const response of await Promise.all(badRequests)) {
      expect(response.status).toBe(400)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(typeof (await response.json()).error).toBe('string')
    }
    expect(calls).toHaveLength(before)
  })
})
