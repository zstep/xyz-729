import { join } from 'node:path'
import { cleanProfiles, prepareProfileWithLease } from '../profile/profile-maintenance'
import { prepareGenerationsForLaunch } from '../profile/generation-launch'
import { ensureStoreDirPinned } from '../profile/profile-store'

export interface DesktopProfileStartupOptions {
  dshHome: string
  runtimeDir: string
  safeMode: boolean
  note: (line: string) => void
}

/** Shared cold-start/retry/restart preparation, called with Host stopped. */
export async function prepareDesktopProfileForHost(options: DesktopProfileStartupOptions): Promise<void> {
  if (options.safeMode) return
await cleanProfiles({
    dshHome: options.dshHome,
    bundledNodeModulesPath: join(options.runtimeDir, 'node_modules'),
    note: options.note
  })
  await prepareProfileWithLease({
    dshHome: options.dshHome, bundledNodeModulesPath: join(options.runtimeDir, 'node_modules'), note: options.note
  }, 'desktop', async () => {
    // pnpm refuses every operation — install, update, removal and repair alike —
    // when the store it would use differs from the one `node_modules` was
    // linked from (ERR_PNPM_UNEXPECTED_STORE). State the recorded store before
    // any package command can run, while the Profile is still stopped.
    const pinned = await ensureStoreDirPinned(options.dshHome, 'desktop')
    if (pinned !== undefined) options.note(`[desktop] pinned Profile pnpm store: ${pinned}`)
    await prepareGenerationsForLaunch(options.dshHome, options.note, 'desktop')
  })
}
