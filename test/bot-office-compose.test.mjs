import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../packages/pengbao-desktop-office/lib/templates.js', () => ({ createTemplateLibrary: vi.fn(async () => ({})) }))
vi.mock('../packages/pengbao-desktop-office/lib/modes.js', () => ({ registerOfficeContext: vi.fn(), registerOfficeRoutes: vi.fn() }))
vi.mock('../packages/pengbao-desktop-office/lib/template-tool.js', () => ({ templateTool: vi.fn(() => ({ name: 'template' })) }))
vi.mock('../packages/pengbao-desktop-office/lib/docx-workflow.js', () => ({ createDocxWorkflow: vi.fn(() => ({})), docxWriteTool: vi.fn(() => ({ name: 'write' })), registerDocxDelivery: vi.fn() }))
import { composeOffice } from '../packages/pengbao-desktop-office/index.js'
import { registerBusinessSkills } from '../packages/pengbao-desktop-office/lib/business-skills.js'

const BUSINESS_PROVIDER = 'pengbao-desktop-office-business'
const BUSINESS_SKILLS = [
  'data-viz-gen',
  'dataset-health-audit',
  'gov-doc-writing',
  'meeting-recap',
  'research-writer',
  'saas-metrics-coach',
  'work-report-writer'
]

function captureBusinessProvider(root) {
  const registerProvider = vi.fn()
  registerBusinessSkills({ skills: { registerProvider } }, root)
  expect(registerProvider).toHaveBeenCalledTimes(1)
  const create = registerProvider.mock.calls[0][0]
  expect(typeof create).toBe('function')
  return create({ signal: new AbortController().signal, invalidate: vi.fn() })
}

function fixture() {
  const modes = { state: vi.fn() }
  const runtime = { officeSkills: { name: 'adapted-skills' }, workspaceDependencies: { name: 'adapted-runtime', resolvePrimaryRuntime: vi.fn() } }
  const routes = {}
  const scoped = { officeModes: { native: true }, tools: { register: vi.fn() }, inject: vi.fn((deps, callback) => callback(routes)) }
  const ctx = {
    skills: { registerProvider: vi.fn() },
    plugin: vi.fn(),
    logger: { warn: vi.fn() },
    inject: vi.fn((deps, callback) => callback(scoped))
  }
  return { modes, runtime, routes, scoped, ctx }
}

const payload = resolve('/payload')
const primaryRuntime = join(payload, 'primary-runtime')
const cli = join(payload, 'cli.mjs')

describe('Bot Office skill composition', () => {
  it('registers the seven business skills as bundled model- and user-invocable provider skills', async () => {
    const provider = captureBusinessProvider(join(payload, 'business-skills'))
    expect(provider.name).toBe(BUSINESS_PROVIDER)

    const candidates = await provider.list()
    expect(Array.isArray(candidates)).toBe(true)
    expect(candidates.map(candidate => candidate.name).sort()).toEqual(BUSINESS_SKILLS)
    for (const candidate of candidates) {
      expect(candidate).toMatchObject({
        provider: BUSINESS_PROVIDER,
        source: 'bundled',
        invocation: { modelInvocable: true, userInvocable: true },
        resourceBase: { kind: 'directory', path: join(payload, 'business-skills', candidate.name) },
        locator: join(payload, 'business-skills', candidate.name, 'SKILL.md')
      })
      expect(typeof candidate.description).toBe('string')
      expect(candidate.description.length).toBeGreaterThan(0)
    }
  })

  it('reads a business skill body without frontmatter and appends the Desktop delivery guidance', async () => {
    const provider = captureBusinessProvider()
    const skill = await provider.get({ name: 'gov-doc-writing' })
    expect(skill).toMatchObject({
      name: 'gov-doc-writing',
      provider: BUSINESS_PROVIDER,
      source: 'bundled',
      invocation: { modelInvocable: true, userInvocable: true }
    })
    expect(skill.content).not.toMatch(/^---\r?\n/u)
    expect(skill.content).toContain('公文写作技能')
    expect(skill.content).toContain('Desktop 文件交付')
    expect(skill.content).toContain('office_template_write')
    expect(skill.content).toContain('skill(name="office")')
    expect(await provider.get({ name: 'missing-skill' })).toBeUndefined()
  })

  it('composeOffice registers business skills under resources/business-skills and official office assets under resources/office-skills', async () => {
    const { modes, runtime, ctx, scoped, routes } = fixture()
    await composeOffice(ctx, { resources: payload, cli }, modes, runtime)

    expect(runtime.workspaceDependencies.resolvePrimaryRuntime).toHaveBeenCalledWith(primaryRuntime)
    expect(ctx.plugin).toHaveBeenNthCalledWith(1, runtime.workspaceDependencies, { source: primaryRuntime })
    expect(ctx.plugin).toHaveBeenNthCalledWith(2, runtime.officeSkills, expect.objectContaining({
      assetRoot: join(payload, 'office-skills'),
      node: process.execPath,
      cli
    }))

    // Business skills are registered on the caller scope from the installation resources root.
    expect(ctx.skills.registerProvider).toHaveBeenCalledTimes(1)
    const provider = ctx.skills.registerProvider.mock.calls[0][0]({ signal: new AbortController().signal, invalidate: vi.fn() })
    expect(provider.name).toBe(BUSINESS_PROVIDER)
    const candidates = await provider.list()
    expect(candidates.map(candidate => candidate.name).sort()).toEqual(BUSINESS_SKILLS)
    for (const candidate of candidates) {
      expect(candidate.resourceBase).toEqual({
        kind: 'directory',
        path: join(payload, 'business-skills', candidate.name)
      })
      expect(candidate.locator).toBe(join(payload, 'business-skills', candidate.name, 'SKILL.md'))
    }
    expect(scoped.tools.register).toHaveBeenCalledTimes(2)
    expect(routes).toBeDefined()
  })
})
