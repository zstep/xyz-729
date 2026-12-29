import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'
import { resolveHostPluginState } from '../src/main/profile/host-plugin-selection'
import { readDisabledHostPlugins, setHostPluginEnabled } from '../src/main/profile/host-plugin-state'
import { prepareHostPluginSourcesPatch } from '../src/main/profile/host-plugin-sources'
import { writeDesktopProductPatch } from '../src/main/shell/product-patch'
import { projectRoot } from './patch-path'

const YAML_TAGS = [{ tag: 'tag:yaml.org,2002:js', resolve: (value: string) => value }]

const KNOX_HOST = 'pengbao-desktop-knox-mail'
const KNOX_UI = 'pengbao-desktop-knox-mail-ui'
const homes: string[] = []

afterEach(async () => {
  await Promise.all(homes.splice(0).map(home => rm(home, { recursive: true, force: true })))
})

async function homeFixture(): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), 'knox-mail-toggle-'))
  homes.push(home)
  return home
}

describe('Knox Mail host plugin toggle', () => {
  it('reads and writes desktop-host-plugins.json for pengbao-desktop-knox-mail', async () => {
    const home = await homeFixture()
    expect(await resolveHostPluginState(home, KNOX_HOST)).toEqual({
      enabled: true,
      effectiveSource: 'host',
      effectiveEnabled: true
    })
    expect(await readDisabledHostPlugins(home)).toEqual([])

    await setHostPluginEnabled(home, KNOX_HOST, false)
    expect(await readDisabledHostPlugins(home)).toEqual([KNOX_HOST])
    expect(JSON.parse(await readFile(join(home, 'desktop-host-plugins.json'), 'utf8'))).toEqual({
      version: 1,
      disabled: [KNOX_HOST]
    })
    expect(await resolveHostPluginState(home, KNOX_HOST)).toEqual({
      enabled: false,
      effectiveSource: 'disabled',
      effectiveEnabled: false,
      reason: 'host-disabled'
    })

    await setHostPluginEnabled(home, KNOX_HOST, true)
    expect(await readDisabledHostPlugins(home)).toEqual([])
    expect(await resolveHostPluginState(home, KNOX_HOST)).toEqual({
      enabled: true,
      effectiveSource: 'host',
      effectiveEnabled: true
    })
  })

  it('omits the disabled host tools row while keeping the settings package mounted', async () => {
    const home = await homeFixture()
    const desktopPatch = await writeDesktopProductPatch(home, 'desktop', {})
    const enabledOutput = await readFile(
      await prepareHostPluginSourcesPatch(home, desktopPatch, join(projectRoot, 'package.json')),
      'utf8'
    )
    type Row = { insert?: Array<{ name?: string }> }
    const enabledNames = (parseYaml(enabledOutput, { customTags: YAML_TAGS }) as Row[]).flatMap(row => row.insert ?? []).map(row => row.name ?? '')
    expect(enabledNames.some(name => /pengbao-desktop-knox-mail\/index\.js$/u.test(name))).toBe(true)
    expect(enabledNames.some(name => /pengbao-desktop-knox-mail-ui\/index\.js$/u.test(name))).toBe(true)

    await setHostPluginEnabled(home, KNOX_HOST, false)
    const disabledOutput = await readFile(
      await prepareHostPluginSourcesPatch(home, desktopPatch, join(projectRoot, 'package.json')),
      'utf8'
    )
    const disabledNames = (parseYaml(disabledOutput, { customTags: YAML_TAGS }) as Row[]).flatMap(row => row.insert ?? []).map(row => row.name ?? '')
    expect(disabledNames.some(name => /pengbao-desktop-knox-mail\/index\.js$/u.test(name))).toBe(false)
    expect(disabledNames.some(name => /pengbao-desktop-knox-mail-ui\/index\.js$/u.test(name))).toBe(true)
    // The static product patch still carries the row; only the effective host patch omits it.
    expect(await readFile(desktopPatch, 'utf8')).toContain(KNOX_HOST)
    expect(await readFile(desktopPatch, 'utf8')).toContain(KNOX_UI)
  })
})
