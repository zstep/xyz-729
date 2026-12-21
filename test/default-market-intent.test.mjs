import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_MARKET_VERSION,
  LEGACY_MARKET_VERSION,
  prepareDefaultMarketIntent,
  readDefaultMarketIntent,
} from '../packages/pengbao-desktop-market-installer/default-market.mjs'

const homes = []
afterEach(async () => { await Promise.all(homes.splice(0).map(home => rm(home, { recursive: true, force: true }))) })

async function fixture(manifest = {}, patch = '[]\n') {
  const home = await mkdtemp(join(process.cwd(), '.tmp-default-market-'))
  homes.push(home)
  const profile = join(home, 'profiles', 'desktop')
  await mkdir(profile, { recursive: true })
  await writeFile(join(profile, 'package.json'), JSON.stringify(manifest))
  await writeFile(join(profile, 'cordis.patch.yml'), patch)
  return { home, profile }
}

async function legacyFixture(manifest = {}, patch = '[]\n') {
  const f = await fixture()
  await mkdir(join(f.home, 'profiles', 'web'), { recursive: true })
  await writeFile(join(f.home, 'profiles', 'web', 'package.json'), JSON.stringify(manifest))
  await writeFile(join(f.home, 'profiles', 'web', 'cordis.patch.yml'), patch)
  return { ...f, legacy: join(f.home, 'profiles', 'web') }
}

describe('default dsh-market intent', () => {
  it('queues a fresh desktop profile at the exact verified market version', async () => {
    const f = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } })
    const intent = await prepareDefaultMarketIntent(f.home, { fresh: true })
    expect(intent).toEqual({ version: 1, status: 'pending', versionSpec: DEFAULT_MARKET_VERSION, reason: 'fresh-profile' })
    expect(await readDefaultMarketIntent(f.profile)).toEqual(intent)
  })

  it('does not queue when market is explicitly disabled or indexes are explicitly empty', async () => {
    const disabled = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } })
    await mkdir(join(disabled.profile, '.dsh-market'), { recursive: true })
    await writeFile(join(disabled.profile, '.dsh-market', 'state.json'), JSON.stringify({ disabled: ['dshmarket'] }))
    expect((await prepareDefaultMarketIntent(disabled.home, { fresh: true })).status).toBe('skipped')

    const empty = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } }, '- id: plugin-market\n  config:\n    indexes: []\n')
    const intent = await prepareDefaultMarketIntent(empty.home, { fresh: true })
    expect(intent.status).toBe('skipped')
    expect(intent.reason).toBe('user-configured-indexes')
  })

  it('still queues the market when the user has custom discovery indexes', async () => {
    const f = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } }, '- id: plugin-market\n  config:\n    indexes: [https://company.example/index.json]\n')
    expect((await prepareDefaultMarketIntent(f.home, { fresh: true })).status).toBe('pending')
  })

  it('adopts an already declared installation and never replaces it', async () => {
    const f = await fixture({ dependencies: { dshmarket: '^1.70.0' }, dsh: { profile: { bundles: ['dshmarket'] } } })
    const intent = await prepareDefaultMarketIntent(f.home, { fresh: true })
    expect(intent).toEqual({ version: 1, status: 'adopted', versionSpec: DEFAULT_MARKET_VERSION })
  })

  it('preserves an explicit uninstall tombstone across later launches', async () => {
    const f = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } })
    await prepareDefaultMarketIntent(f.home, { fresh: true, removed: true })
    const second = await prepareDefaultMarketIntent(f.home, { fresh: true })
    expect(second.status).toBe('skipped')
    expect(second.reason).toBe('user-removed')
  })

  it('migrates a legacy web uninstall tombstone into the desktop profile', async () => {
    const f = await legacyFixture()
    const tombstone = { version: 1, status: 'skipped', versionSpec: DEFAULT_MARKET_VERSION, reason: 'user-removed' }
    await writeFile(join(f.legacy, 'desktop-default-market.json'), JSON.stringify(tombstone))
    const intent = await prepareDefaultMarketIntent(f.home, { fresh: true })
    expect(intent).toEqual(tombstone)
    expect(await readDefaultMarketIntent(f.profile)).toEqual(tombstone)
  })

  it('preserves legacy web disabled and explicit empty-index decisions', async () => {
    const disabled = await legacyFixture()
    await mkdir(join(disabled.legacy, '.dsh-market'), { recursive: true })
    await writeFile(join(disabled.legacy, '.dsh-market', 'state.json'), JSON.stringify({ disabled: ['dshmarket'] }))
    expect(await prepareDefaultMarketIntent(disabled.home, { fresh: true }))
      .toMatchObject({ status: 'skipped', reason: 'disabled' })

    const empty = await legacyFixture({}, '- id: plugin-market\n  config:\n    indexes: []\n')
    expect(await prepareDefaultMarketIntent(empty.home, { fresh: true }))
      .toMatchObject({ status: 'skipped', reason: 'user-configured-indexes' })
  })

  it('re-runs a legacy pending intent in the desktop profile while preserving its reason', async () => {
    const f = await legacyFixture()
    const pending = { version: 1, status: 'pending', versionSpec: DEFAULT_MARKET_VERSION, reason: 'fresh-profile' }
    await writeFile(join(f.legacy, 'desktop-default-market.json'), JSON.stringify(pending))
    const intent = await prepareDefaultMarketIntent(f.home, { fresh: false })
    expect(intent).toEqual(pending)
    expect(await readDefaultMarketIntent(f.profile)).toEqual(pending)
  })

  it('requires installation evidence in the active desktop profile', async () => {
    const f = await legacyFixture({ dependencies: { dshmarket: '1.66.47' }, dsh: { profile: { bundles: ['dshmarket'] } } })
    const intent = await prepareDefaultMarketIntent(f.home, { fresh: false })
    expect(intent).toEqual({ version: 1, status: 'pending', versionSpec: DEFAULT_MARKET_VERSION, reason: 'default-migration' })
    expect(JSON.parse(await readFile(join(f.profile, 'desktop-default-market.json'), 'utf8'))).toEqual(intent)
  })
  it('accepts a legacy 1.66.47 intent and preserves its tombstone', async () => {
    const f = await fixture()
    const legacy = { version: 1, status: 'skipped', versionSpec: LEGACY_MARKET_VERSION, reason: 'user-removed' }
    await writeFile(join(f.profile, 'desktop-default-market.json'), JSON.stringify(legacy))
    expect(await readDefaultMarketIntent(f.profile)).toEqual(legacy)
    expect(await prepareDefaultMarketIntent(f.home, { fresh: true })).toEqual(legacy)
  })

  it('writes new pending intents for the latest channel', async () => {
    const f = await fixture({ dependencies: {}, dsh: { profile: { bundles: [] } } })
    expect(DEFAULT_MARKET_VERSION).toBe('latest')
    expect((await prepareDefaultMarketIntent(f.home, { fresh: true })).versionSpec).toBe('latest')
  })
})