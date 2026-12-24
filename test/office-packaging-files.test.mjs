import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { officeLaunchPaths, resolvePrimaryRuntime } from '../src/main/shell/office-launch'
import { stageOfficeBusinessSkills } from '../scripts/office-runtime/prepare.mjs'

const require = createRequire(import.meta.url)
const { doMergeConfigs } = require('app-builder-lib/out/util/config/config')
const { getMainFileMatchers, getNodeModuleFileMatcher, getFileMatchers, copyFiles } = require('app-builder-lib/out/fileMatcher')
const { computeFileSets } = require('app-builder-lib/out/util/appFileCopier')
const { packagedLayout } = require('../scripts/verify/packaged-layout.cjs')
const { assets } = require('../build/office-wasm-cache.cjs')

const repoRoot = resolve(import.meta.dirname, '..')
const BUSINESS_SKILLS = [
  'gov-doc-writing',
  'meeting-recap',
  'work-report-writer',
  'research-writer',
  'saas-metrics-coach',
  'dataset-health-audit',
  'data-viz-gen'
]
const OFFICE_SKILL_SOURCE = join(repoRoot, 'node_modules/@deepseek-ai/dsh-skill-office/assets/office/SKILL.md')

function frontmatterName(markdown) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u.exec(markdown)
  expect(frontmatter, 'SKILL.md must declare YAML frontmatter').not.toBeNull()
  const line = /^name:\s*(.+?)\s*$/mu.exec(frontmatter[1])
  expect(line, 'SKILL.md frontmatter must declare a name').not.toBeNull()
  return line[1].replace(/^(['"])(.*)\1$/u, '$2')
}

function extraResourceMatchers(config, projectDir, resources, platform) {
  return getFileMatchers(config, 'extraResources', resources, {
    macroExpander: value => value,
    customBuildOptions: config[platform] ?? {},
    globalOutDir: join(projectDir, config.directories.output),
    defaultSrc: projectDir
  })
}

it.each([
  ['release', require('../package.json').build],
  ['development', require('../electron-builder.dev.cjs')]
])('keeps Office staging out of the %s ASAR and excludes raw WASM only on Windows', async (_, build) => {
  const root = await mkdtemp(join(tmpdir(), 'office-packaging-'))
  try {
    const config = doMergeConfigs([structuredClone(build)])
    const info = { projectDir: root, config, buildResourcesDir: config.directories.buildResources, debugLogger: { isEnabled: false } }
    const app = join(root, config.directories.output, 'app')
    const cache = join(root, 'build/office-wasm-cache.cjs')
    const python = join(root, '.build/office-runtime/primary-runtime/dependencies/python/DLLs/_asyncio.pyd')
    const main = join(root, 'out/main/index.js')
    for (const file of [cache, python, main]) {
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, 'fixture')
    }

    // Exercise the pinned builder's normalization and directory walk, including implicit **/* patterns.
    for (const platform of ['win', 'mac', 'linux']) {
      const options = config[platform]
      const matchers = getMainFileMatchers(root, app, value => value, options, { info }, dirname(app), false)
      const sets = await computeFileSets(matchers, null, { info }, false)
      const files = sets.flatMap(set => set.files)
      expect(files).not.toContain(python)
      expect(files.filter(file => file === main)).toHaveLength(1)
      expect(files.includes(cache)).toBe(platform === 'win')

      const filter = getNodeModuleFileMatcher(root, app, value => value, options, info).createFilter()
      const includes = file => filter(join(root, 'node_modules/@deepseek-ai/libreoffice-kit-wasm', file), { isDirectory: () => false })
      expect(includes('prebuilds.json')).toBe(true)
      for (const name of assets) expect(includes('assets/' + name)).toBe(platform !== 'win')
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('packages the assembled Office runtime resources declared by the release extraResources', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-packaging-resources-'))
  try {
    const config = doMergeConfigs([structuredClone(require('../electron-builder.release.cjs'))])
    const runtime = join(root, '.build/office-runtime')
    await stageOfficeBusinessSkills(repoRoot, runtime)

    const sourceRoot = join(repoRoot, 'packages/pengbao-desktop-office/sources')
    const catalog = JSON.parse(await readFile(join(sourceRoot, 'catalog.json'), 'utf8'))
    expect(catalog).toHaveLength(7)
    await mkdir(join(runtime, 'templates'), { recursive: true })
    await writeFile(join(runtime, 'templates/catalog.json'), JSON.stringify(catalog))
    for (const item of catalog) {
      const directory = join(runtime, 'templates', item.id)
      await mkdir(directory, { recursive: true })
      await writeFile(join(directory, 'design.md'), item.id)
      await writeFile(join(directory, item.sampleFile), item.id)
      await expect(access(join(sourceRoot, item.source, 'design.md'))).resolves.toBeUndefined()
    }
    const primaryRuntime = join(runtime, 'primary-runtime/runtime.json')
    await mkdir(dirname(primaryRuntime), { recursive: true })
    await writeFile(primaryRuntime, JSON.stringify({ platform: process.platform, arch: process.arch }))

    const resources = join(root, 'dist/resources')
    const matchers = extraResourceMatchers(config, root, resources, 'linux')
    const matcher = matchers.find(entry => entry.from === runtime)
    expect(matcher?.to).toBe(join(resources, 'office-runtime'))
    const helpers = matchers.find(entry => entry.from === join(root, 'build/office-cli.mjs'))
    expect(helpers?.to).toBe(join(resources, 'office-cli.mjs'))

    await copyFiles([matcher])
    const packaged = join(resources, 'office-runtime')
    expect((await readdir(join(packaged, 'business-skills'))).sort()).toEqual([...BUSINESS_SKILLS].sort())
    for (const name of BUSINESS_SKILLS) {
      const markdown = await readFile(join(packaged, 'business-skills', name, 'SKILL.md'), 'utf8')
      expect(frontmatterName(markdown), name).toBe(name)
    }
    expect(JSON.parse(await readFile(join(packaged, 'templates/catalog.json'), 'utf8')).map(item => item.id))
      .toEqual(catalog.map(item => item.id))
    for (const item of catalog) {
      await expect(access(join(packaged, 'templates', item.id, 'design.md'))).resolves.toBeUndefined()
      await expect(access(join(packaged, 'templates', item.id, item.sampleFile))).resolves.toBeUndefined()
    }
    await expect(access(join(packaged, 'primary-runtime/runtime.json'))).resolves.toBeUndefined()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('ships the official office skill from the packaged application files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'office-packaging-skill-'))
  try {
    const config = doMergeConfigs([structuredClone(require('../electron-builder.release.cjs'))])
    const info = { projectDir: root, config, buildResourcesDir: config.directories.buildResources, debugLogger: { isEnabled: false } }
    const app = join(root, config.directories.output, 'app')
    const main = join(root, 'out/main/index.js')
    const office = join(root, 'node_modules/@deepseek-ai/dsh-skill-office/assets/office/SKILL.md')
    await writeFile(join(root, 'package.json'), '{}')
    await mkdir(dirname(main), { recursive: true })
    await writeFile(main, 'fixture')
    const markdown = await readFile(OFFICE_SKILL_SOURCE, 'utf8')
    expect(frontmatterName(markdown)).toBe('office')
    await mkdir(dirname(office), { recursive: true })
    await writeFile(office, markdown)

    for (const platform of ['win', 'mac', 'linux']) {
      const options = config[platform]
      const [mainMatcher] = getMainFileMatchers(root, app, value => value, options, { info }, dirname(app), false)
      expect(mainMatcher.patterns, platform).toContain('node_modules/**/*')
      const filter = getNodeModuleFileMatcher(root, app, value => value, options, info).createFilter()
      expect(filter(office, { isDirectory: () => false }), platform).toBe(true)
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it.each([
  ['darwin', 'mac'],
  ['win32', 'win'],
  ['linux', 'linux']
])('resolves packaged Office resources and launch paths under the %s layout', (platform, configKey) => {
  const config = doMergeConfigs([structuredClone(require('../electron-builder.release.cjs'))])
  const out = join(repoRoot, 'dist-fixture')
  const { resources } = packagedLayout({
    appOutDir: out,
    electronPlatformName: platform,
    packager: { appInfo: { productFilename: 'Pengbao AI' }, executableName: 'pengbao-desktop' }
  })
  const primaryRuntime = resolvePrimaryRuntime(repoRoot, resources, true, join(repoRoot, 'dev-runtime/primary-runtime'))
  expect(primaryRuntime).toBe(join(resources, 'office-runtime/primary-runtime'))
  expect(officeLaunchPaths(primaryRuntime)).toEqual({
    resources: join(resources, 'office-runtime'),
    cli: join(resources, 'office-cli.mjs')
  })
  const matcher = extraResourceMatchers(config, repoRoot, resources, configKey)
    .find(entry => entry.from === join(repoRoot, '.build/office-runtime'))
  expect(matcher?.to).toBe(join(resources, 'office-runtime'))
})