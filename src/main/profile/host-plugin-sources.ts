import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMap, isScalar, isSeq, parseDocument } from 'yaml'
import { readEffectiveDisabledHostPlugins } from './host-plugin-selection'

const PACKAGE_SPECIFIER = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9._-]+)*$/i

interface HostPluginName {
  name: string
  start: number
  end: number
}

/** Only insertion names are host-owned sources. Config values and Profile
 * bundles must retain their own resolution base. Keep source offsets so the
 * generated patch preserves comments and !!js expressions verbatim.
 */
function hostPluginNames(source: string): HostPluginName[] {
  const document = parseDocument(source, { logLevel: 'silent' })
  if (document.errors.length > 0) throw document.errors[0]
  if (!isSeq(document.contents)) return []
  const names: HostPluginName[] = []
  for (const row of document.contents.items) {
    if (!isMap(row)) continue
    const inserted = row.get('insert', true)
    if (!isSeq(inserted)) continue
    for (const entry of inserted.items) {
      if (!isMap(entry)) continue
      const name = entry.get('name', true)
      if (!isScalar(name) || typeof name.value !== 'string' || !PACKAGE_SPECIFIER.test(name.value)) continue
      if (!name.range) throw new Error(`Missing source range for Desktop plugin ${name.value}`)
      names.push({ name: name.value, start: name.range[0], end: name.range[1] })
    }
  }
  return names
}

export function hostInsertedPluginNames(source: string, disabled: readonly string[] = []): string[] {
  const omitted = new Set(disabled)
  return hostPluginNames(source).map(({ name }) => name).filter((name) => !omitted.has(name))
}

export function withoutDisabledHostInsertions(source: string, disabled: readonly string[]): string {
  if (disabled.length === 0) return source
  const document = parseDocument(source, { logLevel: 'silent' })
  if (document.errors.length > 0) throw document.errors[0]
  if (!isSeq(document.contents)) return source
  const omitted = new Set(disabled)
  let changed = false
  document.contents.items = document.contents.items.filter((row) => {
    if (!isMap(row)) return true
    const inserted = row.get('insert', true)
    if (!isSeq(inserted)) return true
    const kept = inserted.items.filter((entry) => {
      if (!isMap(entry)) return true
      const name = entry.get('name')
      return typeof name !== 'string' || !omitted.has(name)
    })
    if (kept.length === inserted.items.length) return true
    changed = true
    inserted.items = kept
    return kept.length > 0
  })
  return changed ? String(document) : source
}

const DESKTOP_IMAGEGEN_SOURCE = /file:\/\/[^"'\s]*node_modules\/dsh-desktop-imagegen\/index\.js/g

/**
* The built-in image panel row records its install URL when the assistant
* writes it. After an app move or upgrade that URL is stale and the row is
* skipped, which removes the Pengbao model foundation UI. Rewrite only that
* row's source to this installation, leaving every other patch byte intact.
*/
export async function repairDesktopImagegenSource(dshHome: string, profile: string, hostModuleAnchor: string): Promise<void> {
  const path = join(dshHome, 'profiles', profile, 'cordis.patch.yml')
  let source: string
  try {
    source = await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
  const current = pathToFileURL(createRequire(hostModuleAnchor).resolve('dsh-desktop-imagegen')).href
  let next = source.includes('dsh-desktop-imagegen/index.js') ? source.replace(DESKTOP_IMAGEGEN_SOURCE, current) : ''
  if (next === '') {
    // Removing that row (or writing a Profile from an older template) silently
    // drops the model-foundation settings page. Restore it unless the user
    // explicitly disabled the built-in image plugin.
    const disabled = await readEffectiveDisabledHostPlugins(dshHome)
    if (disabled.includes('dsh-desktop-imagegen')) return
    if (source.trim() === '') {
      next = `- id: imagegen\n  name: ${current}\n`
    } else {
      // Append as a YAML node. Concatenating text after the template's `[]`
      // produces two documents ("[]" then "- id: …"), which Harness rejects as
      // an unreadable patch before the Host can even start.
      const document = parseDocument(source, { logLevel: 'silent' })
      if (document.errors.length > 0 || !isSeq(document.contents)) return
      document.contents.flow = false
      document.add({ id: 'imagegen', name: current })
      next = `${String(document).trimEnd()}\n`
    }
  }
  if (next === source) return
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, next, 'utf8')
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

/** Resolve Desktop insertions from this installation, even when a Profile
 * contains a market package with the same name. Loader overrides cannot
 * change a row's source after insertion; the client graph uses this URL too.
 */
export async function prepareHostPluginSourcesPatch(
  dshHome: string,
  desktopPatchPath: string,
  hostModuleAnchor: string
): Promise<string> {
  const original = await readFile(desktopPatchPath, 'utf8')
  const source = withoutDisabledHostInsertions(
    original,
    await readEffectiveDisabledHostPlugins(dshHome)
  )
  const names = hostPluginNames(source)
  if (names.length === 0 && source === original) return desktopPatchPath
  // Packaged patches live in resources, while dependencies live in app.asar.
  // Use the same installation anchor as Harness itself.
  const resolveHost = createRequire(hostModuleAnchor).resolve
  let text = source
  for (const { name, start, end } of names.reverse()) {
    let sourceUrl: string
    try {
      sourceUrl = pathToFileURL(resolveHost(name)).href
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause)
      throw new Error(`Desktop host plugin source resolution failed for ${name} from ${hostModuleAnchor}: ${detail}`, { cause })
    }
    text = text.slice(0, start) + JSON.stringify(sourceUrl) + text.slice(end)
  }
  const outputPath = join(dshHome, 'desktop-host-sources.patch.yml')
  try {
    if (await readFile(outputPath, 'utf8') === text) return outputPath
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const temporary = `${outputPath}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, text, 'utf8')
    await rename(temporary, outputPath)
  } finally {
    await rm(temporary, { force: true })
  }
  return outputPath
}
