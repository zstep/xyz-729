import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  createDesktopPnpmService,
  createDesktopProfilesService,
  ensurePnpmShim,
  marketProfile,
  resolveDshEntry,
  resolvePnpmEntry
} from 'pengbao-desktop-market-installer'
import { createGenerationPackageBackend } from 'pengbao-desktop-market-installer/generations/package-backend'

export const name = 'pengbao-desktop-package-services'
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
function hasPackageServices(ctx) {
  // Include services provided by a sibling plugin whose apply is still
  // settling; strict `get` hides them until that fiber becomes active.
  return typeof ctx.get === 'function' && ['desktopProfiles', 'desktopPnpm', 'profileBundlePackageBackend']
    .some(name => ctx.get(name, false) !== undefined)
}

export async function apply(ctx) {
  // The optional market-installer bundle provides the same host services when
  // it is explicitly mounted. Never register a second provider; whichever
  // plugin mounts first owns them and both share the same implementation.
  if (hasPackageServices(ctx)) return
  const home = dshHome()
  const binDirectory = await ensurePnpmShim(home)
  if (hasPackageServices(ctx)) return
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
  ctx.effect(() => () => desktopPnpm.dispose(), 'pengbao-desktop-package-services: desktop pnpm')
}
