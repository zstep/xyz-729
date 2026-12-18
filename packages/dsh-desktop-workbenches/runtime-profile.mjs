import { join } from 'node:path'

const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

/** Active Desktop profile for package evidence; the old web shell leaves it unset. */
export function activeWorkbenchProfile(env = process.env) {
  const requested = env.DSH_DESKTOP_PROFILE
  return typeof requested === 'string' && PROFILE_NAME.test(requested) ? requested : 'web'
}

export function workbenchProfileDirectory(home, env = process.env) {
  return join(home, 'profiles', activeWorkbenchProfile(env))
}
