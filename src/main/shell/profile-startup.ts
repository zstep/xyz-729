import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cleanProfiles, prepareProfileWithLease } from '../profile/profile-maintenance'
import { reclaimReusedProfileUseLock } from '../profile/profile-use-lock'
import { prepareGenerationsForLaunch } from '../profile/generation-launch'
import { ensureFixedBotGeneration, type BotRuntimeBundle } from '../profile/bot-runtime-bundle'
import { alignRecordedPnpm, ensureStoreDirPinned } from '../profile/profile-store'
import { SAFE_MODE_PROFILE } from '../../shared/safe-mode-profile'

/** The pnpm the Host receives as its package manager, if this build ships one. */
async function bundledPnpmVersion(runtimeDir: string): Promise<string | undefined> {
  try {
    const raw = JSON.parse(await readFile(join(runtimeDir, 'node_modules', 'pnpm', 'package.json'), 'utf8')) as { version?: unknown }
    return typeof raw.version === 'string' && /^\d+\./u.test(raw.version) ? raw.version : undefined
  } catch {
    return undefined
  }
}

export interface DesktopProfileStartupOptions {
  dshHome: string
  runtimeDir: string
  safeMode: boolean
  note: (line: string) => void
  botRuntime?: BotRuntimeBundle
}

/** Shared cold-start/retry/restart preparation, called with Host stopped. */
export async function prepareDesktopProfileForHost(options: DesktopProfileStartupOptions): Promise<void> {
  if (options.safeMode) {
    await reclaimReusedProfileUseLock(join(options.dshHome, 'profiles', SAFE_MODE_PROFILE))
    return
  }
await cleanProfiles({
    dshHome: options.dshHome,
    bundledNodeModulesPath: join(options.runtimeDir, 'node_modules'),
    note: options.note
  })
  await prepareProfileWithLease({
    dshHome: options.dshHome, bundledNodeModulesPath: join(options.runtimeDir, 'node_modules'), note: options.note
  }, 'desktop', async () => {
    // A Profile last written by another pnpm major records that major in
    // `node_modules/.modules.yaml`; the bundled pnpm then treats the tree as
    // foreign and aborts or purges it. Restate the metadata for the bundled
    // runtime first, then state the store it should use.
    const pnpmVersion = await bundledPnpmVersion(options.runtimeDir)
    if (pnpmVersion !== undefined) {
      const aligned = await alignRecordedPnpm(options.dshHome, 'desktop', pnpmVersion)
      if (aligned !== undefined) options.note(`[desktop] aligned Profile pnpm metadata: ${aligned.from} -> ${aligned.to}`)
    }
    // pnpm refuses every operation — install, update, removal and repair alike —
    // when the store it would use differs from the one `node_modules` was
    // linked from (ERR_PNPM_UNEXPECTED_STORE). State the recorded store before
    // any package command can run, while the Profile is still stopped.
    const pinned = await ensureStoreDirPinned(options.dshHome, 'desktop')
    if (pinned !== undefined) options.note(`[desktop] pinned Profile pnpm store: ${pinned}`)
    const outcome = await ensureFixedBotGeneration(options.dshHome, options.botRuntime, options.note)
    // A failure already logged its error detail; keep one line instead of two.
    if (outcome !== 'current' && outcome !== 'failed') {
      options.note(`[desktop] bot runtime generation: ${outcome}`)
    }
    await prepareGenerationsForLaunch(options.dshHome, options.note, 'desktop')
  })
}
