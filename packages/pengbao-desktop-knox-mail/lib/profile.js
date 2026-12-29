import { homedir } from 'node:os'
import { isAbsolute, join, resolve } from 'node:path'
import { DEFAULT_PROFILE_RELATIVE } from './constants.js'

export function defaultProfileDir(env = process.env, home = homedir()) {
  const base = env.USERPROFILE || env.HOME || env.HOMEPATH || home
  return join(base, ...DEFAULT_PROFILE_RELATIVE)
}

export function resolveProfileDir(options = {}) {
  const env = options.env ?? process.env
  const configured = options.profileDir ?? env.KNOX_MAIL_PROFILE_DIR
  if (typeof configured === 'string' && configured.trim() !== '') {
    const raw = configured.trim()
    if (raw === '~' || raw.startsWith('~/') || raw.startsWith('~\\')) {
      const home = env.USERPROFILE || env.HOME || homedir()
      return resolve(home, raw.slice(2))
    }
    return isAbsolute(raw) ? resolve(raw) : resolve(options.cwd ?? process.cwd(), raw)
  }
  return defaultProfileDir(env)
}
