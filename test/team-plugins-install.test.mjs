import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { packPluginDirectory } from '../packages/pengbao-desktop-team-plugins/pack.mjs'
import { createTeamPluginMarket } from '../packages/pengbao-desktop-team-plugins/index.js'

const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

async function fixtureBytes(name = '@team/helper', version = '1.2.3') {
  const root = await mkdtemp(join(tmpdir(), 'team-plugin-src-'))
  roots.push(root)
  await writeFile(join(root, 'package.json'), JSON.stringify({
    name, version, description: 'Team helper',
    dsh: { bundle: { patch: './cordis.patch.yml' } }
  }))
  await writeFile(join(root, 'cordis.patch.yml'), '[]\n')
  return (await packPluginDirectory(root)).bytes
}

function catalogEntry(bytes, overrides = {}) {
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return {
    id: 'pengbao/team-helper-12345678',
    source: 'pengbao',
    owner: 'Alice',
    repository: 'team-helper-12345678',
    name: '项目插件',
    packageName: '@team/helper',
    version: '1.2.3',
    distribution: {
      type: 'pengbao',
      name: '@team/helper',
      version: '1.2.3',
      url: 'download/team-helper-12345678/1.2.3',
      sha256,
      bytes: bytes.length
    },
    ...overrides
  }
}

function makeMarket(root, fetch, pluginManager, home = root) {
  return createTeamPluginMarket({
    root,
    catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
    marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
    marketToken: 'capability-token-1234567890abcdef1234567890'
  }, { fetch, pluginManager, home })
}

const installRequest = (id, extra = {}) => new Request('http://localhost/api/desktop-team-plugins/market-install', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ id, ...extra })
})

describe('team plugin installation', () => {
  it('downloads, verifies and installs the expected version with a recorded fingerprint', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugin-install-'))
    roots.push(root)
    const bytes = await fixtureBytes()
    const entry = catalogEntry(bytes)
    const fetch = vi.fn(async url => {
      if (String(url).includes('/catalog')) return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }], plugins: [{ ...entry, category: 'general', description: { zh: '简介', en: 'x' }, license: 'MIT', version: '1.2.3', url: 'https://pengbao.ecombus.net', nameEn: '项目插件' }] })
      return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
    })
    const installBundle = vi.fn(async (spec, options) => ({ bundle: options.expectedName, stage: 'enable', application: 'applied' }))
    const pluginManager = { listBundles: async () => [], installBundle, removeBundle: vi.fn() }
    const market = makeMarket(root, fetch, pluginManager)
    const response = await market.handlers.install(installRequest('pengbao/team-helper-12345678'))
    expect(response.status).toBe(200)
    expect(installBundle).toHaveBeenCalledOnce()
    expect(installBundle.mock.calls[0][0]).toMatch(/^file:/)
    expect(installBundle.mock.calls[0][1]).toMatchObject({ expectedName: '@team/helper', expectedVersion: '1.2.3', replace: false })
    const saved = JSON.parse(await readFile(join(root, 'market-installs.json'), 'utf8'))
    expect(saved.installs['pengbao/team-helper-12345678'].pluginName).toBe('@team/helper')
  })

  it('rejects a bad hash, size or manifest identity before installing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugin-install-'))
    roots.push(root)
    const bytes = await fixtureBytes()
    const baseEntry = catalogEntry(bytes)
    for (const mutate of [
      entry => ({ ...entry, distribution: { ...entry.distribution, sha256: 'b'.repeat(64) } }),
      entry => ({ ...entry, distribution: { ...entry.distribution, bytes: bytes.length + 1 } }),
      entry => ({ ...entry, distribution: { ...entry.distribution, name: '@team/other' } })
    ]) {
      const entry = mutate(baseEntry)
      const fetch = vi.fn(async url => {
        if (String(url).includes('/catalog')) return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }], plugins: [{ ...entry, category: 'general', description: { zh: '简介', en: 'x' }, license: 'MIT', url: 'https://pengbao.ecombus.net', nameEn: '项目插件' }] })
        return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
      })
      const installBundle = vi.fn()
      const market = makeMarket(root, fetch, { listBundles: async () => [], installBundle })
      const response = await market.handlers.install(installRequest(entry.id))
      expect(response.status).toBe(502)
      expect(installBundle).not.toHaveBeenCalled()
    }
  })

  it('requires confirmation for existing foreign and locally modified installs', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugin-install-'))
    roots.push(root)
    const home = join(root, 'home')
    const directory = join(home, 'profiles', 'web', 'node_modules', '@team', 'helper')
    await mkdir(directory, { recursive: true })
    await writeFile(join(directory, 'package.json'), JSON.stringify({ name: '@team/helper', version: '1.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }))
    await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
    const bytes = await fixtureBytes()
    const entry = catalogEntry(bytes)
    const fetch = vi.fn(async url => {
      if (String(url).includes('/catalog')) return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }], plugins: [{ ...entry, category: 'general', description: { zh: '简介', en: 'x' }, license: 'MIT', url: 'https://pengbao.ecombus.net', nameEn: '项目插件' }] })
      return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
    })
    let installCalls = 0
    const pluginManager = {
      listBundles: async () => [{ name: '@team/helper', installed: true }],
      installBundle: vi.fn(async () => { installCalls++; return { bundle: '@team/helper', stage: 'enable', application: 'applied' } })
    }
    const market = makeMarket(root, fetch, pluginManager, home)
    const first = await market.handlers.install(installRequest(entry.id))
    expect(first.status).toBe(409)
    expect((await first.json()).code).toBe('confirmation_required')
    expect(installCalls).toBe(0)
    const confirmed = await market.handlers.install(installRequest(entry.id, { confirmedReplacement: true }))
    expect(confirmed.status).toBe(200)
    expect(installCalls).toBe(1)
    // Change the installed source after recording a fingerprint; update needs confirmation.
    await writeFile(join(directory, 'cordis.patch.yml'), '[] # modified\n')
    const modified = await market.handlers.install(installRequest(entry.id))
    expect(modified.status).toBe(409)
    expect((await modified.json()).params.updateRisk).toBe('modified')
  })

  it('only uninstalls recorded packages', async () => {
    const root = await mkdtemp(join(tmpdir(), 'team-plugin-install-'))
    roots.push(root)
    const bytes = await fixtureBytes()
    const entry = catalogEntry(bytes)
    const fetch = vi.fn(async url => {
      if (String(url).includes('/catalog')) return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }], plugins: [{ ...entry, category: 'general', description: { zh: '简介', en: 'x' }, license: 'MIT', url: 'https://pengbao.ecombus.net', nameEn: '项目插件' }] })
      return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
    })
    const removeBundle = vi.fn(async () => ({ target: '@team/helper', stage: 'remove', application: 'applied' }))
    let installed = false
    const pluginManager = { listBundles: async () => installed ? [{ name: '@team/helper', installed: true }] : [], installBundle: vi.fn(async () => { installed = true; return { bundle: '@team/helper', stage: 'enable', application: 'applied' } }), removeBundle }
    const market = makeMarket(root, fetch, pluginManager)
    const uninstall = (extra = {}) => market.handlers.uninstall(new Request('http://localhost/api/desktop-team-plugins/market-uninstall', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'pengbao/team-helper-12345678', ...extra })
    }))
    expect((await uninstall()).status).toBe(404)
    expect((await market.handlers.install(installRequest(entry.id))).status).toBe(200)
    expect((await uninstall()).status).toBe(200)
    installed = false
    expect(removeBundle).toHaveBeenCalledWith('@team/helper')
    const saved = JSON.parse(await readFile(join(root, 'market-installs.json'), 'utf8'))
    expect(saved.installs['pengbao/team-helper-12345678']).toBeUndefined()
    // Record exists but bundle already gone: forget and report applied.
    await writeFile(join(root, 'market-installs.json'), JSON.stringify({ version: 1, installs: { 'pengbao/team-helper-12345678': { pluginName: '@team/helper' } } }))
    pluginManager.listBundles = async () => []
    const gone = await uninstall()
    expect(gone.status).toBe(200)
  })
})
