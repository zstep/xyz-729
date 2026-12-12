import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  alignRecordedPnpm,
  configuredStoreDir,
  ensureStoreDirPinned,
  inspectStoreConsistency,
  pinStoreDir,
  recordedPackageManager,
  recordedStoreDir,
  storeDirSetting,
  storeVersionSuffix
} from '../src/main/profile/profile-store'

const NPMRC = 'package-import-method=clone-or-copy\nchild-concurrency=1\n'

describe('the profile’s pnpm store', () => {
  const homes: string[] = []

  async function profileHome(options: { recorded?: string; npmrc?: string } = {}): Promise<{
    home: string
    profile: string
  }> {
    const home = await mkdtemp(join(tmpdir(), 'dsh-store-'))
    homes.push(home)
    const profile = join(home, 'profiles', 'web')
    await mkdir(join(profile, 'node_modules'), { recursive: true })
    await writeFile(join(profile, 'package.json'), '{}', 'utf8')
    if (options.recorded !== undefined) {
      await writeFile(
        join(profile, 'node_modules', '.modules.yaml'),
        `  "nodeLinker": "hoisted",\n  "storeDir": "${options.recorded}",\n  "virtualStoreDir": ".pnpm",\n`,
        'utf8'
      )
    }
    if (options.npmrc !== undefined) await writeFile(join(profile, '.npmrc'), options.npmrc, 'utf8')
    return { home, profile }
  }

  afterEach(async () => {
    await Promise.all(homes.splice(0).map((path) => rm(path, { recursive: true, force: true })))
  })

  it('reads what pnpm recorded and what the config pins', async () => {
    const { profile } = await profileHome({ recorded: '/p/web/.pnpm-store/v10' })
    await expect(recordedStoreDir(profile)).resolves.toBe('/p/web/.pnpm-store/v10')
    expect(configuredStoreDir(`${NPMRC}store-dir=/p/web/.pnpm-store\n`)).toBe('/p/web/.pnpm-store')
    expect(configuredStoreDir(NPMRC)).toBeUndefined()
  })

  it('unescapes the Windows path a quoted .modules.yaml records', async () => {
    const home = await mkdtemp(join(tmpdir(), 'dsh-store-win-'))
    homes.push(home)
    const profile = join(home, 'profiles', 'web')
    await mkdir(join(profile, 'node_modules'), { recursive: true })
    await writeFile(join(profile, 'package.json'), '{}', 'utf8')
    // pnpm writes YAML, so a real Windows store is escaped: C:\\Users\\…
    await writeFile(
      join(profile, 'node_modules', '.modules.yaml'),
      '  "storeDir": "C:\\\\Users\\\\fixture\\\\AppData\\\\Local\\\\pnpm\\\\store\\\\v11",\n',
      'utf8'
    )
    await expect(recordedStoreDir(profile)).resolves.toBe('C:\\Users\\fixture\\AppData\\Local\\pnpm\\store\\v11')
    // The .npmrc pin must not carry the YAML escape into pnpm's path.
    await expect(ensureStoreDirPinned(home)).resolves.toBe('C:\\Users\\fixture\\AppData\\Local\\pnpm\\store')
    expect(await readFile(join(profile, '.npmrc'), 'utf8'))
      .toBe('store-dir=C:\\Users\\fixture\\AppData\\Local\\pnpm\\store\n')
  })

  it('pins the directory above the store’s version segment', () => {
    // pnpm records …/v10 but the setting names its parent.
    expect(storeDirSetting('/p/web/.pnpm-store/v10')).toBe('/p/web/.pnpm-store')
    expect(storeDirSetting('/p/web/.pnpm-store')).toBe('/p/web/.pnpm-store')
  })

  it('adds, replaces, or leaves the pin alone', () => {
    expect(pinStoreDir(NPMRC, '/store')).toBe(`${NPMRC}store-dir=/store\n`)
    expect(pinStoreDir(`${NPMRC}store-dir=/old\n`, '/store')).toBe(`${NPMRC}store-dir=/store\n`)
    // Already correct: the file is not rewritten on every launch.
    expect(pinStoreDir(`${NPMRC}store-dir=/store\n`, '/store')).toBeUndefined()
    expect(pinStoreDir('', '/store')).toBe('store-dir=/store\n')
    expect(pinStoreDir('registry=https://example.test/\r\n', '/store')).toBe(
      'registry=https://example.test/\r\nstore-dir=/store\r\n'
    )
  })

  it('states the recorded store in the profile’s config', async () => {
    const { home, profile } = await profileHome({
      recorded: '/p/web/.pnpm-store/v10',
      npmrc: NPMRC
    })

    await expect(ensureStoreDirPinned(home)).resolves.toBe('/p/web/.pnpm-store')
    expect(await readFile(join(profile, '.npmrc'), 'utf8')).toBe(
      `${NPMRC}store-dir=/p/web/.pnpm-store\n`
    )
    // Second launch has nothing left to do.
    await expect(ensureStoreDirPinned(home)).resolves.toBeUndefined()
  })

  it('pins the named Profile and leaves the legacy web Profile alone', async () => {
    const { home, profile } = await profileHome({ npmrc: NPMRC })
    const desktop = join(home, 'profiles', 'desktop')
    await mkdir(join(desktop, 'node_modules'), { recursive: true })
    await writeFile(join(desktop, 'package.json'), '{}', 'utf8')
    await writeFile(join(desktop, '.npmrc'), NPMRC, 'utf8')
    await writeFile(
      join(desktop, 'node_modules', '.modules.yaml'),
      `  "nodeLinker": "hoisted",\n  "storeDir": "${join('/p/desktop', '.pnpm-store')}/v11",\n`,
      'utf8'
    )

    await expect(ensureStoreDirPinned(home, 'desktop')).resolves.toBe(join('/p/desktop', '.pnpm-store'))
    expect(await readFile(join(desktop, '.npmrc'), 'utf8'))
      .toBe(`${NPMRC}store-dir=${join('/p/desktop', '.pnpm-store')}\n`)
    // The production shell only runs `desktop`; webbing that name must not pin `web`.
    expect(await readFile(join(profile, '.npmrc'), 'utf8')).toBe(NPMRC)
  })

  it('restates metadata written by another pnpm major for the bundled runtime', async () => {
    // A Profile last written by the user's global pnpm 11 records that version
    // and a v11 store. The bundled pnpm 10 then aborts or purges the tree.
    const { home, profile } = await profileHome()
    await writeFile(
      join(profile, 'node_modules', '.modules.yaml'),
      '  "packageManager": "pnpm@11.0.9",\n  "storeDir": "C:\\\\Users\\\\fixture\\\\pnpm-store\\\\v11",\n  "virtualStoreDir": ".pnpm",\n',
      'utf8'
    )
    expect(recordedPackageManager(await readFile(join(profile, 'node_modules', '.modules.yaml'), 'utf8'))).toBe('11.0.9')

    await expect(alignRecordedPnpm(home, 'web', '10.34.5')).resolves.toEqual({ from: 'pnpm@11.0.9', to: 'pnpm@10.34.5' })
    expect(await readFile(join(profile, 'node_modules', '.modules.yaml'), 'utf8')).toBe(
      '  "packageManager": "pnpm@10.34.5",\n  "storeDir": "C:\\\\Users\\\\fixture\\\\pnpm-store\\\\v10",\n  "virtualStoreDir": ".pnpm",\n'
    )
    // The pin still names the directory above the aligned version segment.
    await expect(ensureStoreDirPinned(home)).resolves.toBe('C:\\Users\\fixture\\pnpm-store')
    // A second launch must not rewrite the file again.
    await expect(alignRecordedPnpm(home, 'web', '10.34.5')).resolves.toBeUndefined()
  })

  it('leaves metadata from the same major or an older layout alone', async () => {
    const same = await profileHome()
    await writeFile(join(same.profile, 'node_modules', '.modules.yaml'),
      '  "packageManager": "pnpm@10.20.0",\n  "storeDir": "/p/store/v10",\n', 'utf8')
    await expect(alignRecordedPnpm(same.home, 'web', '10.34.5')).resolves.toBeUndefined()

    // pnpm 9's v3 layout is not the v10+ tree; renaming it would lie about the shape.
    const legacy = await profileHome({ recorded: '/p/store/v3' })
    await writeFile(join(legacy.profile, 'node_modules', '.modules.yaml'),
      '  "packageManager": "pnpm@9.15.0",\n  "storeDir": "/p/store/v3",\n', 'utf8')
    await expect(alignRecordedPnpm(legacy.home, 'web', '10.34.5')).resolves.toBeUndefined()
    expect(storeVersionSuffix(10)).toBe('v10')
    expect(storeVersionSuffix(9)).toBe('v3')

    const absent = await profileHome({ npmrc: NPMRC })
    await expect(alignRecordedPnpm(absent.home, 'web', '10.34.5')).resolves.toBeUndefined()
  })

  it('has nothing to state for a profile that never installed anything', async () => {
    const { home } = await profileHome({ npmrc: NPMRC })
    await expect(ensureStoreDirPinned(home)).resolves.toBeUndefined()
    await expect(inspectStoreConsistency(home)).resolves.toBeUndefined()
  })

  it('names the mismatch that makes every pnpm operation fail', async () => {
    // ERR_PNPM_UNEXPECTED_STORE refuses installs, uninstalls, updates and
    // repairs alike, and the UI can only say "unable to change plugins".
    const unpinned = await profileHome({ recorded: '/p/web/.pnpm-store/v10', npmrc: NPMRC })
    await expect(inspectStoreConsistency(unpinned.home)).resolves.toContain('no .npmrc pins')

    const wrong = await profileHome({
      recorded: '/p/web/.pnpm-store/v10',
      npmrc: `${NPMRC}store-dir=/elsewhere\n`
    })
    await expect(inspectStoreConsistency(wrong.home)).resolves.toContain('/elsewhere')

    const pinned = await profileHome({
      recorded: '/p/web/.pnpm-store/v10',
      npmrc: `${NPMRC}store-dir=/p/web/.pnpm-store\n`
    })
    await expect(inspectStoreConsistency(pinned.home)).resolves.toBeUndefined()
  })
})
