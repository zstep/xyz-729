import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, mkdir, mkdtemp, readFile, readlink, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import * as botRuntimeValidation from '../../build/bot-runtime-validation.mjs'
import {
  BUNDLED_BOT_MARKER,
  ensureFixedBotGeneration,
  resolveBundledBotRuntime,
  type BotRuntimeBundle
} from '../../src/main/profile/bot-runtime-bundle'
import { prepareGenerationsForLaunch } from '../../src/main/profile/generation-launch'
import {
  generationId,
  readDesired,
  registryLayout,
  writeDesired
} from '../../packages/pengbao-desktop-market-installer/generations/registry'
import { readDisabledPlugins } from '../../packages/pengbao-desktop-market-installer/plugin-state'

// The shared list is the single source of truth validated at install time.
const REQUIRED_DEPENDENCIES = (botRuntimeValidation as unknown as {
  REQUIRED_GENERATION_DEPENDENCIES: readonly string[]
}).REQUIRED_GENERATION_DEPENDENCIES

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

describe('bundled bot runtime generation', () => {
  const roots: string[] = []
  const silent = (): void => undefined

  async function tempDir(prefix: string): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), prefix))
    roots.push(dir)
    return dir
  }

  async function fakeBundle(root: string, version = '0.4.15'): Promise<BotRuntimeBundle> {
    const generationDirectory = join(root, 'generation')
    const pluginDir = join(generationDirectory, 'node_modules', 'ds-bot')
    await mkdir(join(pluginDir, 'pengbao'), { recursive: true })
    await mkdir(pluginDir, { recursive: true })
    await writeFile(
      join(pluginDir, 'package.json'),
      JSON.stringify({
        name: 'ds-bot',
        version,
        type: 'module',
        main: 'index.js',
        exports: { '.': './index.js' },
        dsh: { bundle: { patch: './pengbao/cordis.patch.yml' } }
      })
    )
    await writeFile(join(pluginDir, 'index.js'), 'export const name = "ds-bot"\n')
    await writeFile(join(pluginDir, 'pengbao', 'cordis.patch.yml'), '- insert: []\n')
    for (const dependency of REQUIRED_DEPENDENCIES) {
      const dependencyDir = join(generationDirectory, 'node_modules', ...dependency.split('/'))
      await mkdir(dependencyDir, { recursive: true })
      await writeFile(
        join(dependencyDir, 'package.json'),
        JSON.stringify({ name: dependency, version: '1.0.0' })
      )
    }
    const body = {
      pluginName: 'ds-bot',
      version,
      ref: 'a'.repeat(40),
      tarballSha256: 'b'.repeat(64),
      lockfileSha256: 'c'.repeat(64)
    }
    const digest = sha256(JSON.stringify(body))
    await writeFile(
      join(generationDirectory, 'manifest.json'),
      JSON.stringify({ ...body, digest }, undefined, 2)
    )
    return { generationDirectory, pluginName: 'ds-bot', version, digest }
  }

  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
  })

  it('installs_and_projects_fixed_generation_into_profile_bundles', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const id = generationId('ds-bot', bundle.version, bundle.digest)

    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    await prepareGenerationsForLaunch(home, silent, 'desktop')

    const live = join(registryLayout(home).generations, id, 'node_modules', 'ds-bot')
    const link = join(home, 'profiles', 'desktop', 'node_modules', 'ds-bot')
    expect((await lstat(link)).isSymbolicLink()).toBe(true)
    expect(await realpath(link)).toBe(await realpath(live))
    expect(await readlink(link)).toContain(join('live', id))

    const manifest = JSON.parse(
      await readFile(join(home, 'profiles', 'desktop', 'package.json'), 'utf8')
    )
    expect(manifest.dependencies['ds-bot']).toBe('0.4.15')
    expect(manifest.dsh.profile.bundles).toContain('ds-bot')
    expect(await readDesired(home)).toEqual([id])
  })

  it('is_idempotent_and_respects_user_disable', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const id = generationId('ds-bot', bundle.version, bundle.digest)

    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('current')
    expect(await readDesired(home)).toEqual([id])

    // Dropping the plugin from desired is how the user disables it.
    await writeDesired(home, [])
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('disabled')
    expect(await readDesired(home)).toEqual([])
  })

  it('clears a stale market package switch when installing the bundled bot runtime', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const profileDir = join(home, 'profiles', 'desktop')
    await mkdir(join(profileDir, '.dsh-market'), { recursive: true })
    await writeFile(
      join(profileDir, '.dsh-market', 'state.json'),
      JSON.stringify({ disabled: ['ds-bot', 'kip-follow-tracker'], groups: { keep: true } })
    )
    const notes: string[] = []

    expect(await ensureFixedBotGeneration(home, bundle, line => notes.push(line))).toBe('installed')
    expect(await readDisabledPlugins(profileDir)).toEqual(['kip-follow-tracker'])
    expect(JSON.parse(await readFile(join(profileDir, '.dsh-market', 'state.json'), 'utf8')))
      .toMatchObject({ groups: { keep: true } })
    expect(notes).toContain('[desktop] re-enabled bundled bot runtime (cleared stale package switch)')

    await prepareGenerationsForLaunch(home, silent, 'desktop')
    const manifest = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8'))
    expect(manifest.dsh.profile.bundles).toContain('ds-bot')
  })

  it('repairs an already-current bundled bot runtime switched off in the market', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const profileDir = join(home, 'profiles', 'desktop')
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    await prepareGenerationsForLaunch(home, silent, 'desktop')

    // A plugin-manager toggle records the shared package switch, and the next
    // launch projection drops the generation from the composed bundle list.
    await mkdir(join(profileDir, '.dsh-market'), { recursive: true })
    await writeFile(
      join(profileDir, '.dsh-market', 'state.json'),
      JSON.stringify({ disabled: ['ds-bot'], groups: {} })
    )
    await prepareGenerationsForLaunch(home, silent, 'desktop')
    const broken = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8'))
    expect(broken.dsh.profile.bundles).not.toContain('ds-bot')

    const notes: string[] = []
    expect(await ensureFixedBotGeneration(home, bundle, line => notes.push(line))).toBe('current')
    expect(await readDisabledPlugins(profileDir)).toEqual([])
    expect(notes).toContain('[desktop] re-enabled bundled bot runtime (cleared stale package switch)')

    await prepareGenerationsForLaunch(home, silent, 'desktop')
    const repaired = JSON.parse(await readFile(join(profileDir, 'package.json'), 'utf8'))
    expect(repaired.dsh.profile.bundles).toContain('ds-bot')
  })

  it('keeps a desired.json removal disabled instead of clearing its package switch', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const profileDir = join(home, 'profiles', 'desktop')
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    await writeDesired(home, [])
    await mkdir(join(profileDir, '.dsh-market'), { recursive: true })
    await writeFile(
      join(profileDir, '.dsh-market', 'state.json'),
      JSON.stringify({ disabled: ['ds-bot'], groups: {} })
    )

    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('disabled')
    expect(await readDisabledPlugins(profileDir)).toEqual(['ds-bot'])
  })

  it('upgrade_replaces_previous_generation_in_desired', async () => {
    const home = await tempDir('bot-bundle-home-')
    const first = await fakeBundle(await tempDir('bot-bundle-v1-'), '0.4.14')
    const second = await fakeBundle(await tempDir('bot-bundle-v2-'), '0.4.15')
    const firstId = generationId('ds-bot', first.version, first.digest)
    const secondId = generationId('ds-bot', second.version, second.digest)

    expect(await ensureFixedBotGeneration(home, first, silent)).toBe('installed')
    expect(await ensureFixedBotGeneration(home, second, silent)).toBe('installed')

    expect(await readDesired(home)).toEqual([secondId])
    expect(existsSync(join(registryLayout(home).generations, firstId))).toBe(true)

    await prepareGenerationsForLaunch(home, silent, 'desktop')
    const live = join(registryLayout(home).generations, secondId, 'node_modules', 'ds-bot')
    const link = join(home, 'profiles', 'desktop', 'node_modules', 'ds-bot')
    expect((await lstat(link)).isSymbolicLink()).toBe(true)
    expect(await realpath(link)).toBe(await realpath(live))
    const manifest = JSON.parse(
      await readFile(join(home, 'profiles', 'desktop', 'package.json'), 'utf8')
    )
    expect(manifest.dependencies['ds-bot']).toBe('0.4.15')
    expect(manifest.dsh.profile.bundles).toContain('ds-bot')
    expect(manifest.dsh.desktop.generationProjection.plugins['ds-bot'].generationId).toBe(secondId)
    // Launch projection sweeps the superseded generation in the same launch.
    expect(existsSync(join(registryLayout(home).generations, firstId))).toBe(false)
  })

  it('reinstalls_when_bundled_generation_bytes_are_lost', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))
    const id = generationId('ds-bot', bundle.version, bundle.digest)
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    await prepareGenerationsForLaunch(home, silent, 'desktop')

    // Disk cleanup or quarantine removed the live bytes behind desired.
    await rm(join(registryLayout(home).generations, id), { recursive: true, force: true })
    // A different missing entry in desired must not block the bot repair.
    await writeDesired(home, [id, 'orphan+1.0.0+aaaaaaaaaaaa'])

    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('installed')
    expect(await readDesired(home)).toEqual([id])

    await prepareGenerationsForLaunch(home, silent, 'desktop')
    const live = join(registryLayout(home).generations, id, 'node_modules', 'ds-bot')
    const link = join(home, 'profiles', 'desktop', 'node_modules', 'ds-bot')
    expect(await realpath(link)).toBe(await realpath(live))
    const manifest = JSON.parse(
      await readFile(join(home, 'profiles', 'desktop', 'package.json'), 'utf8')
    )
    expect(manifest.dependencies['ds-bot']).toBe('0.4.15')
    expect(manifest.dsh.profile.bundles).toContain('ds-bot')
    expect(manifest.dsh.desktop.generationProjection.plugins['ds-bot'].generationId).toBe(id)
    // The repaired install is not mistaken for a user disable on the next launch.
    expect(await ensureFixedBotGeneration(home, bundle, silent)).toBe('current')
  })

  it('rejects_non_host_only_bundle_without_touching_desired', async () => {
    const home = await tempDir('bot-bundle-home-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-bad-'))
    const packagePath = join(bundle.generationDirectory, 'node_modules', 'ds-bot', 'package.json')
    const manifest = JSON.parse(await readFile(packagePath, 'utf8'))
    manifest.dsh.client = { platform: 'web' }
    await writeFile(packagePath, JSON.stringify(manifest))
    const notes: string[] = []

    expect(await ensureFixedBotGeneration(home, bundle, line => notes.push(line))).toBe('failed')

    expect(await readDesired(home)).toEqual([])
    expect(existsSync(registryLayout(home).desiredPointer)).toBe(false)
    expect(existsSync(join(registryLayout(home).root, BUNDLED_BOT_MARKER))).toBe(false)
    expect(notes.some((line) => /client/iu.test(line))).toBe(true)
  })

  it('missing_and_isolated_accounts', async () => {
    const homeA = await tempDir('bot-bundle-home-a-')
    const homeB = await tempDir('bot-bundle-home-b-')
    const bundle = await fakeBundle(await tempDir('bot-bundle-src-'))

    expect(await ensureFixedBotGeneration(homeA, undefined, silent)).toBe('missing')
    expect(existsSync(registryLayout(homeA).desiredPointer)).toBe(false)

    expect(await ensureFixedBotGeneration(homeB, bundle, silent)).toBe('installed')
    const desiredB = await readDesired(homeB)
    expect(desiredB).toHaveLength(1)
    expect(await readDesired(homeA)).toEqual([])
    await expect(lstat(registryLayout(homeA).generations)).rejects.toMatchObject({ code: 'ENOENT' })
    expect(existsSync(join(registryLayout(homeA).generations, desiredB[0]!))).toBe(false)
  })

  it('resolves_packaged_and_development_generation_paths', async () => {
    const runtimeDir = await tempDir('bot-runtime-')
    const resourcesPath = await tempDir('bot-resources-')
    const devBundle = await fakeBundle(join(runtimeDir, '.build', 'pengbao-bot'))
    const packagedBundle = await fakeBundle(join(resourcesPath, 'pengbao-bot'))

    expect(resolveBundledBotRuntime(runtimeDir)).toEqual(devBundle)
    expect(resolveBundledBotRuntime(runtimeDir, { resourcesPath })).toEqual(packagedBundle)
    expect(resolveBundledBotRuntime(await tempDir('bot-runtime-empty-'))).toBeUndefined()
    expect(
      resolveBundledBotRuntime(await tempDir('bot-runtime-empty-'), { resourcesPath: await tempDir('bot-resources-empty-') })
    ).toBeUndefined()
  })
})
