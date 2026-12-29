import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { assertBotGenerationDirectory } from '../../../build/bot-runtime-validation.mjs'
import {
  generationId,
  listGenerations,
  pruneMissingDesiredGenerations,
  readDesired,
  registryLayout,
  resolveEnabledGenerations,
  withRegistryLock,
  writeDesired,
  writeGenerationMeta
} from 'pengbao-desktop-market-installer/generations/registry'
import { readDisabledPlugins } from 'pengbao-desktop-market-installer/plugin-state'
import { enableProfilePlugin } from './plugin-disable'

export const BUNDLED_BOT_PLUGIN = 'ds-bot' as const
export const BUNDLED_BOT_MARKER = 'bundled-bot.json'

export interface BotRuntimeBundle {
  generationDirectory: string
  pluginName: 'ds-bot'
  version: string
  digest: string
}

export type FixedBotGenerationOutcome =
  | 'missing'
  | 'disabled'
  | 'current'
  | 'installed'
  | 'failed'

interface BundledBotMarker {
  version: string
  generationId: string
}

/**
 * Locate the host-only bot generation shipped with this build. Packaged builds
 * read it from `extraResources`; development reads the prepared `.build` tree.
 * An absent manifest means this build does not bundle a bot runtime.
 */
export function resolveBundledBotRuntime(
  runtimeDir: string,
  options: { resourcesPath?: string } = {}
): BotRuntimeBundle | undefined {
  const generationDirectory =
    options.resourcesPath !== undefined
      ? join(options.resourcesPath, 'pengbao-bot', 'generation')
      : join(runtimeDir, '.build', 'pengbao-bot', 'generation')
  let text: string
  try {
    text = readFileSync(join(generationDirectory, 'manifest.json'), 'utf8')
  } catch {
    return undefined
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
  const manifest = parsed as { pluginName?: unknown; version?: unknown; digest?: unknown }
  if (
    manifest.pluginName !== BUNDLED_BOT_PLUGIN ||
    typeof manifest.version !== 'string' ||
    manifest.version === '' ||
    typeof manifest.digest !== 'string' ||
    manifest.digest === ''
  ) {
    return undefined
  }
  return {
    generationDirectory,
    pluginName: BUNDLED_BOT_PLUGIN,
    version: manifest.version,
    digest: manifest.digest
  }
}

async function readBundledBotMarker(root: string): Promise<BundledBotMarker | undefined> {
  try {
    const parsed: unknown = JSON.parse(await readFile(join(root, BUNDLED_BOT_MARKER), 'utf8'))
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
    const marker = parsed as { version?: unknown; generationId?: unknown }
    if (typeof marker.version !== 'string' || typeof marker.generationId !== 'string') return undefined
    return { version: marker.version, generationId: marker.generationId }
  } catch {
    return undefined
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Replace the marker atomically so a crash cannot erase the user's disable intent. */
async function writeBundledBotMarker(root: string, marker: BundledBotMarker): Promise<void> {
  const path = join(root, BUNDLED_BOT_MARKER)
  const temporary = `${path}.${process.pid}.${Date.now()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(marker, undefined, 2)}\n`, 'utf8')
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

/**
 * The bundled bot host is a Desktop-owned component: a version installed from
 * the market before it shipped inside the app (or a plugin switch left behind
 * by an old install) must not keep the fixed generation out of the Profile's
 * bundle list. The supported user-disable switch stays `desired.json`, which
 * `ensureFixedBotGeneration` checks before reaching here.
 */
async function enableBundledBotPlugin(
  dshHome: string,
  note: (line: string) => void
): Promise<void> {
  const profileDirectory = join(dshHome, 'profiles', 'desktop')
  try {
    const disabled = await readDisabledPlugins(profileDirectory)
    const result = await enableProfilePlugin(dshHome, BUNDLED_BOT_PLUGIN, 'desktop')
    if (!result.ok) {
      note(`[desktop] bundled bot runtime package switch could not be cleared: ${result.detail ?? 'unknown error'}`)
      return
    }
    if (disabled.includes(BUNDLED_BOT_PLUGIN)) {
      note('[desktop] re-enabled bundled bot runtime (cleared stale package switch)')
    }
  } catch (error) {
    // A broken market state must not fail the generation install; projection
    // reads the same file defensively and reports the real startup fault.
    note(`[desktop] bundled bot runtime package switch could not be cleared: ${errorText(error)}`)
  }
}

/**
 * Install the bundled host-only bot generation into one account's DSH_HOME
 * and point `desired` at it. Runs under the registry lock while Host is
 * stopped; projection and bundle sync happen afterwards at launch.
 */
export async function ensureFixedBotGeneration(
  dshHome: string,
  bundle: BotRuntimeBundle | undefined,
  note: (line: string) => void
): Promise<FixedBotGenerationOutcome> {
  if (bundle === undefined) {
    note('[desktop] bundled bot runtime is not available')
    return 'missing'
  }
  try {
    return await withRegistryLock(
      dshHome,
      async (): Promise<FixedBotGenerationOutcome> => {
        const layout = registryLayout(dshHome)
        const id = generationId(bundle.pluginName, bundle.version, bundle.digest)
        const marker = await readBundledBotMarker(layout.root)
        // `resolveEnabledGenerations` refuses a desired pointer that references a
        // missing or unreadable generation. Prune missing entries first the way
        // launch does, so unrelated lost bytes cannot skip this install, and keep
        // the pre-prune list to tell a lost bundled generation from a user disable.
        const desiredBeforePrune = await readDesired(dshHome)
        const missing = await pruneMissingDesiredGenerations(dshHome)
        if (missing.length > 0) {
          note(`[desktop] removed missing generation references: ${missing.join(', ')}`)
        }
        const missingIds = new Set(missing)
        const desired = desiredBeforePrune.filter((existing) => !missingIds.has(existing))
        const markerWasDesired =
          marker !== undefined && desiredBeforePrune.includes(marker.generationId)
        const enabled = await resolveEnabledGenerations(dshHome)
        if (
          !enabled.has(bundle.pluginName) &&
          marker?.version === bundle.version &&
          !markerWasDesired
        ) {
          // The user removed the bot from desired at this version; leave it off.
          // If its desired entry survived until pruning, the bytes were lost
          // rather than disabled and the bundle is reinstalled below.
          return 'disabled'
        }
        const liveDir = join(layout.generations, id)
        if (
          existsSync(join(liveDir, 'node_modules', BUNDLED_BOT_PLUGIN)) &&
          desired.includes(id)
        ) {
          await enableBundledBotPlugin(dshHome, note)
          return 'current'
        }

        let staging: string | undefined
        let desiredWritten = false
        try {
          const validated = assertBotGenerationDirectory(bundle.generationDirectory)
          if (
            validated.pluginName !== bundle.pluginName ||
            validated.version !== bundle.version ||
            validated.digest !== bundle.digest
          ) {
            throw new Error('Bundled bot generation does not match its manifest')
          }
          await mkdir(layout.staging, { recursive: true })
          await mkdir(layout.generations, { recursive: true })
          staging = join(layout.staging, randomUUID())
          await cp(bundle.generationDirectory, staging, { recursive: true, dereference: true })
          await writeGenerationMeta(staging, {
            pluginName: bundle.pluginName,
            version: bundle.version,
            sourceSpec: `bundled:${bundle.digest}`
          })
          if (existsSync(liveDir)) await rm(liveDir, { recursive: true, force: true })
          await rename(staging, liveDir)
          staging = undefined
          const generations = await listGenerations(dshHome)
          const samePlugin = new Set(
            generations
              .filter(
                (generation) =>
                  generation.pluginName === BUNDLED_BOT_PLUGIN && generation.id !== id
              )
              .map((generation) => generation.id)
          )
          await writeDesired(dshHome, [
            ...desired.filter((existing) => existing !== id && !samePlugin.has(existing)),
            id
          ])
          desiredWritten = true
          await writeBundledBotMarker(layout.root, {
            version: bundle.version,
            generationId: id
          })
          await enableBundledBotPlugin(dshHome, note)
          return 'installed'
        } catch (error) {
          if (staging !== undefined) {
            await rm(staging, { recursive: true, force: true }).catch(() => undefined)
          }
          if (desiredWritten) {
            await writeDesired(dshHome, desired).catch(() => undefined)
          }
          note(`[desktop] bot runtime generation failed: ${errorText(error)}`)
          return 'failed'
        }
      },
      { timeoutMs: 1000 }
    )
  } catch (error) {
    note(`[desktop] bot runtime generation failed: ${errorText(error)}`)
    return 'failed'
  }
}
