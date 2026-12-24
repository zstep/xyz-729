import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { displayFeedVersion, isPengbaoPublicVersion, updaterVersionForApp } from '../src/main/update/pengbao-feed-version'
import { parseUpdaterVersion } from '../src/main/update/upstream-api'

const require = createRequire(import.meta.url)
const { DEFAULT_UPDATE_FEED, updateFeedUrl, writeAppUpdateConfig } = require('../scripts/release/app-update-config.cjs') as {
  DEFAULT_UPDATE_FEED: string
  updateFeedUrl: (context: unknown) => string
  writeAppUpdateConfig: (context: unknown, resourcesDir: string) => void
}

it('encodes Pengbao revisions into electron-updater SemVer precedence order', () => {
  expect(updaterVersionForApp('0.15.1+pengbao.9')).toBe('0.15.1-pengbao.9')
  expect(updaterVersionForApp('0.15.1+pengbao.10')).toBe('0.15.1-pengbao.10')
  expect(updaterVersionForApp('0.15.1.10')).toBe('0.15.1-pengbao.10')
  expect(updaterVersionForApp('0.15.1')).toBe('0.15.1-pengbao.0')
  expect(() => updaterVersionForApp('invalid')).toThrow('Invalid Pengbao application version')

  expect(displayFeedVersion('0.15.1-pengbao.10')).toBe('0.15.1.10')
  expect(displayFeedVersion('0.15.1-pengbao.0')).toBe('0.15.1')
  expect(displayFeedVersion('0.15.1+pengbao.10')).toBe('0.15.1.10')
  expect(displayFeedVersion('0.15.1-rc.1')).toBe('0.15.1-rc.1')
  expect(isPengbaoPublicVersion('0.15.1.10')).toBe(true)
  expect(isPengbaoPublicVersion('0.15.1-rc.1')).toBe(false)

  const current = parseUpdaterVersion(updaterVersionForApp('0.15.1+pengbao.9'))
  const nextRevision = parseUpdaterVersion('0.15.1-pengbao.10')
  const nextVersion = parseUpdaterVersion('0.15.2-pengbao.1')
  if (!current || !nextRevision || !nextVersion) throw new Error('Expected valid SemVer fixtures')
  expect(current.version).toBe('0.15.1-pengbao.9')
  expect(nextRevision.compare(current)).toBe(1)
  expect(nextVersion.compare(parseUpdaterVersion('0.15.1-pengbao.99') ?? current)).toBe(1)
})

it('writes the product generic feed into app-update.yml', () => {
  expect(DEFAULT_UPDATE_FEED).toBe('https://pengbao.ecombus.net/api/desktop/downloads/')
  const root = mkdtempSync(join(tmpdir(), 'pengbao-app-update-config-'))
  try {
    const feed = 'https://pengbao.ecombus.net/api/desktop/downloads/'
    expect(updateFeedUrl({
      packager: { config: { publish: null, extraMetadata: { dshDesktopUpdates: { feedUrl: feed, strategy: 'feed' } } } }
    })).toBe(feed)
    expect(updateFeedUrl({
      packager: { config: { publish: null }, projectDir: root }
    })).toBe(DEFAULT_UPDATE_FEED)
    writeFileSync(join(root, 'package.json'), JSON.stringify({
      dshDesktopUpdates: { updatesBaseUrl: 'https://updates.example/product', strategy: 'feed' }
    }))
    expect(updateFeedUrl({ packager: { config: { publish: null }, projectDir: root } })).toBe('https://updates.example/product/latest/')
    const resources = join(root, 'resources')
    writeFileSync(join(root, 'package.json'), JSON.stringify({
      dshDesktopUpdates: { updatesBaseUrl: feed, feedUrl: feed, strategy: 'feed' }
    }))
    mkdirSync(resources)
    writeAppUpdateConfig({
      packager: { config: { publish: null }, projectDir: root, appInfo: { updaterCacheDirName: 'pengbao-desktop-updater' } }
    }, resources)
    const yaml = readFileSync(join(resources, 'app-update.yml'), 'utf8')
    expect(yaml).toContain(`url: ${feed}`)
    expect(yaml).toContain('updaterCacheDirName: pengbao-desktop-updater')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})