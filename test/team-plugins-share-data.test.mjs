import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stringify } from 'yaml'
import { packPluginDirectory } from '../packages/pengbao-desktop-team-plugins/pack.mjs'
import { createTeamPluginMarket } from '../packages/pengbao-desktop-team-plugins/index.js'
import {
  applyPluginShareDataToProfile,
  collectPluginShareData,
  mergePluginShareData,
  mergePluginShareDataIntoPatch,
  normalizePluginShareData
} from '../packages/pengbao-desktop-team-plugins/plugin-share-data.mjs'

const AGENCY = '@michengai/dsh-agency-agents'
const roots = []
afterEach(async () => Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))))

const expert = (slug, name, prompt = '你是专家。') => ({
  slug,
  name,
  description: `${name}简介`,
  division: 'technology',
  emoji: '🤖',
  avatar: 3,
  prompt
})

const team = (id, name, expertSlug, extra = {}) => ({
  id,
  builtin: false,
  name,
  description: `${name}简介`,
  tags: ['研发'],
  goal: `${name}目标`,
  constraints: '',
  deliveryRequirements: `${name}交付`,
  members: [
    { expertSlug, duty: '负责方案设计', instructions: '按步骤输出' },
    { expertSlug: 'builtin-product-manager', duty: '负责需求澄清', instructions: '确认范围' }
  ],
  examples: ['示例任务'],
  coordinatorMode: 'template',
  coordinatorTemplateId: 'general',
  coordinatorTemplateVersion: 1,
  coordinatorPrompt: '',
  ...extra
})

const EXPERT_A = 'custom-11111111-1111-4111-8111-111111111111'
const EXPERT_B = 'custom-22222222-2222-4222-8222-222222222222'
const EXPERT_C = 'custom-33333333-3333-4333-8333-333333333333'
const TEAM_A = 'team-custom-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const TEAM_B = 'team-custom-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TEAM_C = 'team-custom-cccccccc-cccc-4ccc-8ccc-cccccccccccc'

function shareData(overrides = {}) {
  return {
    version: 1,
    plugin: AGENCY,
    settingsNamespace: 'agency-agents',
    settings: {
      customExperts: [expert(EXPERT_A, '康比特专家')],
      customTeams: [team(TEAM_A, '康比特专家团', EXPERT_A)],
      enabled: [EXPERT_A, 'builtin-product-manager'],
      enabledTeams: [TEAM_A],
      ...overrides
    }
  }
}

function agencyPatch(config, extraRows = '') {
  const configBlock = stringify({ config }).trimEnd().split('\n').map(line => `  ${line}`).join('\n')
  return [
    '- id: imagegen',
    '  config:',
    '    model: gpt-image-1',
    ...(extraRows ? [extraRows.trimEnd()] : []),
    '- id: agency-agents',
    `  name: "${AGENCY}"`,
    configBlock,
    ''
  ].join('\n')
}

async function tempHome(prefix = 'team-share-') {
  const home = await mkdtemp(join(tmpdir(), prefix))
  roots.push(home)
  return home
}

describe('plugin share data collection', () => {
  it('collects only custom experts/teams from the agency settings row', async () => {
    const home = await tempHome()
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    await writeFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), agencyPatch({
      entryLocation: 'sidebar',
      customExperts: [expert(EXPERT_A, '康比特专家'), { ...expert(EXPERT_B, '已删除专家'), deleted: true }],
      customTeams: [team(TEAM_A, '康比特专家团', EXPERT_A), team(TEAM_B, '未启用团', EXPERT_A)],
      enabled: [EXPERT_A, 'builtin-writer', 'custom-not-existing'],
      enabledTeams: [TEAM_A, 'team-builtin-1'],
      secret: 'must-not-leak'
    }))
    const data = await collectPluginShareData(AGENCY, home)
    expect(data).toMatchObject({
      version: 1,
      plugin: AGENCY,
      settingsNamespace: 'agency-agents'
    })
    expect(data.settings.customExperts.map(item => item.slug)).toEqual([EXPERT_A])
    expect(data.settings.customTeams.map(item => item.id)).toEqual([TEAM_A, TEAM_B])
    expect(data.settings.enabledTeams).toEqual([TEAM_A])
    expect(data.settings.enabled).toEqual([EXPERT_A, 'builtin-product-manager'])
    expect(JSON.stringify(data)).not.toContain('must-not-leak')
    expect(JSON.stringify(data)).not.toContain('已删除专家')

    expect(await collectPluginShareData('@team/helper', home)).toBeUndefined()
    expect(await collectPluginShareData(AGENCY, await tempHome())).toBeUndefined()
  })

  it('prefers a home-level patch row when present', async () => {
    const home = await tempHome()
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    await writeFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), agencyPatch({ customTeams: [team(TEAM_A, '配置目录团', EXPERT_A)], customExperts: [expert(EXPERT_A, '专家A')] }))
    await writeFile(join(home, 'cordis.patch.yml'), agencyPatch({ customTeams: [team(TEAM_B, '根目录团', EXPERT_B)], customExperts: [expert(EXPERT_B, '专家B')] }))
    const data = await collectPluginShareData(AGENCY, home)
    expect(data.settings.customTeams.map(item => item.id)).toEqual([TEAM_B])
    expect(data.settings.customExperts.map(item => item.slug)).toEqual([EXPERT_B])
  })
})

describe('plugin share data merge', () => {
  it('updates same-id teams, keeps local same-name teams, and adds new shared teams', () => {
    const existing = {
      entryLocation: 'sidebar',
      customExperts: [expert(EXPERT_A, '康比特专家', '旧提示'), expert(EXPERT_B, '本地同名专家')],
      customTeams: [
        team(TEAM_A, '康比特专家团', EXPERT_A, { description: '旧简介' }),
        team(TEAM_B, '同名专家团', EXPERT_B)
      ],
      enabled: ['local-builtin', EXPERT_B],
      enabledTeams: [TEAM_B]
    }
    const incoming = shareData({
      customExperts: [expert(EXPERT_A, '康比特专家'), expert(EXPERT_C, '本地同名专家')],
      customTeams: [
        team(TEAM_A, '康比特专家团', EXPERT_A, { description: '新简介' }),
        team('team-custom-dddddddd-dddd-4ddd-8ddd-dddddddddddd', '同名专家团', EXPERT_A, { description: '共享版' }),
        team(TEAM_C, '新共享团', EXPERT_C)
      ],
      enabled: [EXPERT_A, EXPERT_C],
      enabledTeams: [TEAM_A, TEAM_C]
    })
    const merged = mergePluginShareData(existing, incoming)
    expect(merged.summary).toMatchObject({ expertsAdded: 0, expertsUpdated: 1, teamsAdded: 0, teamsUpdated: 1, teamsSkipped: 2 })
    expect(merged.summary.skippedNames).toEqual(['同名专家团', '新共享团'])
    expect(merged.config.entryLocation).toBe('sidebar')
    expect(merged.config.customExperts.map(item => item.slug)).toEqual([EXPERT_A, EXPERT_B])
    expect(merged.config.customTeams.find(item => item.id === TEAM_A).description).toBe('新简介')
    expect(merged.config.customTeams.find(item => item.id === TEAM_B).name).toBe('同名专家团')
    expect(merged.config.enabled).toEqual(['local-builtin', EXPERT_B, EXPERT_A, 'builtin-product-manager'])
    expect(merged.config.enabledTeams).toEqual([TEAM_B, TEAM_A])

    const added = mergePluginShareData({
      customTeams: [team(TEAM_B, '本地占位团', EXPERT_B)],
      customExperts: [expert(EXPERT_B, '本地专家')],
      enabled: [EXPERT_B],
      enabledTeams: [TEAM_B]
    }, shareData())
    expect(added.summary).toMatchObject({ expertsAdded: 1, teamsAdded: 1, teamsUpdated: 0, teamsSkipped: 0 })
    expect(added.config.customTeams.map(item => item.id)).toEqual([TEAM_B, TEAM_A])
    expect(added.config.enabledTeams).toEqual([TEAM_B, TEAM_A])
    expect(added.config.enabled).toEqual([EXPERT_B, EXPERT_A, 'builtin-product-manager'])
  })

  it('is idempotent when shared data is applied twice', () => {
    const first = mergePluginShareData({}, shareData())
    expect(first.changed).toBe(true)
    const second = mergePluginShareData(first.config, shareData())
    expect(second.changed).toBe(false)
    expect(second.summary).toEqual({ expertsAdded: 0, expertsUpdated: 0, teamsAdded: 0, teamsUpdated: 0, teamsSkipped: 0, skippedNames: [] })
  })

  it('rejects malformed or unsupported payloads', () => {
    expect(mergePluginShareData({}, { ...shareData(), version: 2 }).changed).toBe(false)
    expect(mergePluginShareData({}, { ...shareData(), plugin: '@team/helper' }).changed).toBe(false)
    expect(mergePluginShareData({}, shareData({ customTeams: [{ id: TEAM_A, builtin: true }], customExperts: [] })).changed).toBe(false)
    expect(mergePluginShareData({}, shareData({ customExperts: [expert('bad-slug', 'x')], customTeams: [] })).changed).toBe(false)
    expect(normalizePluginShareData(shareData(), '@team/helper')).toBeUndefined()
  })
})

describe('plugin share data profile patches', () => {
  it('updates the existing settings row and preserves unrelated rows', () => {
    const patch = `# header comment\n${agencyPatch({ entryLocation: 'sidebar', customTeams: [], customExperts: [] }, '- id: locale\n  config:\n    language: zh\n')}`
    const result = mergePluginShareDataIntoPatch(patch, shareData())
    expect(result.changed).toBe(true)
    expect(result.text).toContain('# header comment')
    expect(result.text).toContain('- id: imagegen')
    expect(result.text).toContain('model: gpt-image-1')
    expect(result.text).toContain('- id: locale')
    expect(result.text).toContain('康比特专家团')
    expect(result.text).toContain('entryLocation: sidebar')
    const again = mergePluginShareDataIntoPatch(result.text, shareData())
    expect(again.changed).toBe(false)
    expect(again.text).toBe(result.text)
  })

  it('appends a settings row when absent and writes the profile patch', async () => {
    const home = await tempHome()
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    const path = join(home, 'profiles', 'web', 'cordis.patch.yml')
    await writeFile(path, '- id: locale\n  config:\n    language: zh\n')
    const applied = await applyPluginShareDataToProfile(shareData(), home)
    expect(applied.changed).toBe(true)
    expect(applied.summary).toMatchObject({ expertsAdded: 1, teamsAdded: 1 })
    const written = await readFile(path, 'utf8')
    expect(written).toContain('- id: agency-agents')
    expect(written).toContain('name: "@michengai/dsh-agency-agents"')
    expect(written).toContain('康比特专家')
    const again = await applyPluginShareDataToProfile(shareData(), home)
    expect(again.changed).toBe(false)
  })

  it('merges into a home-level settings row when one exists', async () => {
    const home = await tempHome()
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    await writeFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), '- id: locale\n  config:\n    language: zh\n')
    await writeFile(join(home, 'cordis.patch.yml'), agencyPatch({ customTeams: [], customExperts: [] }))
    await applyPluginShareDataToProfile(shareData(), home)
    expect(await readFile(join(home, 'cordis.patch.yml'), 'utf8')).toContain('康比特专家团')
    expect(await readFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), 'utf8')).not.toContain('agency-agents')
  })
})

describe('team plugin market shared data flow', () => {
  it('uploads pluginData for allowlisted plugins and an empty object for others', async () => {
    const home = await tempHome()
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    await writeFile(join(home, 'profiles', 'web', 'cordis.patch.yml'), agencyPatch({ customExperts: [expert(EXPERT_A, '康比特专家')], customTeams: [team(TEAM_A, '康比特专家团', EXPERT_A)] }))
    const directory = join(home, 'profiles', 'web', 'node_modules', AGENCY)
    await mkdir(join(directory, 'lib'), { recursive: true })
    await writeFile(join(directory, 'package.json'), JSON.stringify({
      name: AGENCY, version: '1.6.1', description: 'Agency Agents',
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { platform: 'web' } },
      exports: { './client': { default: './lib/client.js' } }
    }))
    await writeFile(join(directory, 'cordis.patch.yml'), '[]\n')
    await writeFile(join(directory, 'lib', 'client.js'), 'export const plugin = true\n')
    const calls = []
    const fetch = vi.fn(async (url, init) => {
      calls.push({ url, init })
      return Response.json({ plugin: { id: 'pengbao/x', name: 'Agency Agents' } })
    })
    const market = createTeamPluginMarket({
      root: home,
      catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
      marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
      marketToken: 'capability-token-1234567890abcdef1234567890'
    }, { home, pluginManager: { listBundles: async () => [] }, fetch })
    const upload = pluginName => market.handlers.upload(new Request('http://localhost/api/desktop-team-plugins/upload', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pluginName, title: 'Agency Agents', descriptionZh: '简介' })
    }))
    expect((await upload(AGENCY)).status).toBe(200)
    const body = JSON.parse(calls[0].init.body)
    expect(body.pluginData.settings.customTeams[0].name).toBe('康比特专家团')
    expect(body.pluginData.settings.customExperts[0].name).toBe('康比特专家')

    const otherDir = join(home, 'profiles', 'web', 'node_modules', '@team', 'helper')
    await mkdir(otherDir, { recursive: true })
    await writeFile(join(otherDir, 'package.json'), JSON.stringify({ name: '@team/helper', version: '1.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }))
    await writeFile(join(otherDir, 'cordis.patch.yml'), '[]\n')
    expect((await upload('@team/helper')).status).toBe(200)
    expect(JSON.parse(calls[1].init.body).pluginData).toEqual({})
  })

  it('applies catalog pluginData after a successful install without overwriting local teams', async () => {
    const home = await tempHome()
    const source = await tempHome('team-plugin-src-')
    await writeFile(join(source, 'package.json'), JSON.stringify({
      name: AGENCY, version: '1.6.1', description: 'Agency Agents',
      dsh: { bundle: { patch: './cordis.patch.yml' } }
    }))
    await writeFile(join(source, 'cordis.patch.yml'), '[]\n')
    const bytes = (await packPluginDirectory(source)).bytes
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    await mkdir(join(home, 'profiles', 'web'), { recursive: true })
    const patchPath = join(home, 'profiles', 'web', 'cordis.patch.yml')
    await writeFile(patchPath, agencyPatch({
      customExperts: [expert(EXPERT_B, '本地专家')],
      customTeams: [team(TEAM_B, '本地专家团', EXPERT_B)]
    }))
    const entry = {
      id: 'pengbao/michengai-dsh-agency-agents-12345678',
      source: 'pengbao', owner: 'Alice', repository: 'michengai-dsh-agency-agents-12345678',
      name: 'Agency Agents', nameEn: 'Agency Agents', packageName: AGENCY, version: '1.6.1',
      category: 'general', description: { zh: '简介', en: 'x' }, license: 'MIT', url: 'https://pengbao.ecombus.net',
      distribution: {
        type: 'pengbao', name: AGENCY, version: '1.6.1',
        url: 'download/michengai-dsh-agency-agents-12345678/1.6.1',
        sha256, bytes: bytes.length
      },
      pluginData: shareData()
    }
    const fetch = vi.fn(async url => {
      if (String(url).includes('/catalog')) return Response.json({ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories: [{ id: 'general', name: { zh: '通用', en: 'General' } }], plugins: [entry] })
      return new Response(bytes, { headers: { 'content-length': String(bytes.length) } })
    })
    const installBundle = vi.fn(async () => ({ bundle: AGENCY, stage: 'enable', application: 'applied' }))
    const market = createTeamPluginMarket({
      root: home,
      catalogUrl: 'http://127.0.0.1:4000/desktop-plugins/catalog',
      marketBaseUrl: 'http://127.0.0.1:4000/desktop-plugins/',
      marketToken: 'capability-token-1234567890abcdef1234567890'
    }, { home, pluginManager: { listBundles: async () => [], installBundle }, fetch })
    const response = await market.handlers.install(new Request('http://localhost/api/desktop-team-plugins/market-install', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: entry.id })
    }))
    expect(response.status).toBe(200)
    const written = await readFile(patchPath, 'utf8')
    expect(written).toContain('本地专家团')
    expect(written).toContain('康比特专家团')
    expect(written).toContain('康比特专家')
    expect(written).not.toContain('本地同名专家')
  })
})
