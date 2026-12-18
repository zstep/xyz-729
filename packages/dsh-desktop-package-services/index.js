import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  createDesktopPnpmService,
  createDesktopProfilesService,
  ensurePnpmShim,
  marketProfile,
  resolveDshEntry,
  resolvePnpmEntry
} from 'dsh-desktop-market-installer'
import { createGenerationPackageBackend } from 'dsh-desktop-market-installer/generations/package-backend'

export const name = 'dsh-desktop-package-services'
export const inject = []

function dshHome() {
  return process.env.DSH_HOME || join(homedir(), '.dsh')
}

/**
 * Always-mounted host services: Plugin Manager verified installs, dshmarket's
 * profile/pnpm seam and workbench market installs all depend on these. The
 * optional market-installer settings UI and default-market provisioning stay
 * out of the default composition.
 */
export async function apply(ctx) {
  const home = dshHome()
  const binDirectory = await ensurePnpmShim(home)
  const desktopProfiles = createDesktopProfilesService(home)
  const desktopPnpm = createDesktopPnpmService({ binDirectory })
  const profileBundlePackageBackend = createGenerationPackageBackend({
    dshHome: home,
    dshEntryPath: resolveDshEntry(),
    nodeExecutablePath: process.execPath,
    pnpmEntryPath: resolvePnpmEntry(),
    profile: marketProfile()
  })
  ctx.provide('desktopProfiles', desktopProfiles)
  ctx.provide('desktopPnpm', desktopPnpm)
  ctx.provide('profileBundlePackageBackend', profileBundlePackageBackend)
  ctx.effect(() => () => desktopPnpm.dispose(), 'dsh-desktop-package-services: desktop pnpm')
}
