import { createHash } from 'node:crypto'
import semver from 'semver'
import {
  BotPackageError,
  MAX_AVATAR_BYTES,
  MAX_BOT_FILES,
  MAX_BOT_UNPACKED_BYTES,
  MAX_SKILL_BYTES,
  MAX_WORKDIR_BYTES,
  parseBotManifest,
  writeBotPackage
} from './bot-package.mjs'
import { PACKAGE_ID_PATTERN, SEMVER_PATTERN, SHA256_PATTERN } from './constants.mjs'

export const SENSITIVE_EXCLUSIONS = Object.freeze([
  'secrets',
  'memory',
  'sessions',
  'browser-profiles',
  'local-changes',
  'installed-plugins'
])

// Package limits come from the market contract and are shared with
// `readBotPackage` via `bot-package.mjs` so packing and validation cannot drift.
// Skills total matches the runtime template export budget.
const MAX_SKILLS_TOTAL_BYTES = 8 * 1024 * 1024
const MAX_FILE_PATH_LENGTH = 1024
const AVATAR_FILE_PATTERN = /^avatar\.(?:png|jpe?g|webp)$/iu
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const fail = (message, code) => {
  throw new BotPackageError(message, 400, code)
}
const failTooLarge = message => {
  throw new BotPackageError(message, 413, 'bot_package_too_large')
}

function validateTemplatePath(rawPath) {
  if (typeof rawPath !== 'string' || rawPath === '' || rawPath.length > MAX_FILE_PATH_LENGTH) {
    fail('Bot template file path is invalid.')
  }
  if (rawPath.startsWith('/') || rawPath.includes('\\') || rawPath.includes(':') || rawPath.includes('\0')) {
    fail('Bot template file path is invalid.')
  }
  const parts = rawPath.split('/')
  if (parts.some(part => part === '' || part === '.' || part === '..' || part === 'node_modules' || part === '.git')) {
    fail('Bot template file path is invalid.')
  }
  if (parts.length === 1 && AVATAR_FILE_PATTERN.test(rawPath)) return 'avatar'
  if (parts[0] === 'skills' && parts.length >= 2) return 'skill'
  if (parts[0] === 'workdir' && parts.length >= 2) return 'workdir'
  fail('Bot template contains sensitive or unsupported files.', 'bot_template_sensitive_file')
}

function maxBytesForKind(kind) {
  if (kind === 'avatar') return MAX_AVATAR_BYTES
  if (kind === 'skill') return MAX_SKILL_BYTES
  return MAX_WORKDIR_BYTES
}

function decodeBase64Content(value, path, maxBytes) {
  // Bound the base64 text before decoding so a huge string cannot allocate first.
  if (value.length > Math.ceil((maxBytes * 4) / 3) + 4) {
    failTooLarge(`Bot template file is too large: ${path}`)
  }
  if (!BASE64_PATTERN.test(value)) fail(`Bot template file content is invalid: ${path}`)
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length > maxBytes) failTooLarge(`Bot template file is too large: ${path}`)
  return bytes
}

function decodeFileContent(value, path, kind) {
  const maxBytes = maxBytesForKind(kind)
  if (Buffer.isBuffer(value)) {
    const bytes = Buffer.from(value)
    if (bytes.length > maxBytes) failTooLarge(`Bot template file is too large: ${path}`)
    return bytes
  }
  if (value instanceof Uint8Array) {
    const bytes = Buffer.from(value)
    if (bytes.length > maxBytes) failTooLarge(`Bot template file is too large: ${path}`)
    return bytes
  }
  if (typeof value === 'string') return decodeBase64Content(value, path, maxBytes)
  if (isObject(value)) {
    // The fixed runtime's template export encodes each file as `{ encoding, data }`.
    if (value.encoding !== 'utf8' && value.encoding !== 'base64') {
      fail(`Bot template file content is invalid: ${path}`)
    }
    if (typeof value.data !== 'string') fail(`Bot template file content is invalid: ${path}`)
    if (value.encoding === 'base64') return decodeBase64Content(value.data, path, maxBytes)
    if (Buffer.byteLength(value.data, 'utf8') > maxBytes) {
      failTooLarge(`Bot template file is too large: ${path}`)
    }
    const bytes = Buffer.from(value.data, 'utf8')
    if (bytes.length > maxBytes) failTooLarge(`Bot template file is too large: ${path}`)
    return bytes
  }
  fail(`Bot template file content is invalid: ${path}`)
}

function normalizeMeta(meta) {
  if (!isObject(meta)) fail('Bot publish metadata is invalid.')
  const packageId = typeof meta.packageId === 'string' ? meta.packageId.trim() : ''
  if (!PACKAGE_ID_PATTERN.test(packageId)) fail('packageId is invalid.')
  const version = typeof meta.version === 'string' ? meta.version.trim() : ''
  if (!SEMVER_PATTERN.test(version)) fail('version must be a valid SemVer.')
  const scope = meta.scope
  if (scope !== 'enterprise' && scope !== 'team') fail('scope must be enterprise or team.')
  let teamId
  if (scope === 'team') {
    teamId = typeof meta.teamId === 'string' ? meta.teamId.trim() : ''
    if (teamId === '') fail('teamId is required for team scope.')
    if (teamId.length > 256) fail('teamId is invalid.')
  }
  const title = typeof meta.title === 'string' ? meta.title.trim() : ''
  if (title.length < 1 || title.length > 80) fail('title must be 1-80 characters.')
  const descriptionZh = typeof meta.descriptionZh === 'string' ? meta.descriptionZh.trim() : ''
  if (descriptionZh.length < 1 || descriptionZh.length > 2000) {
    fail('descriptionZh must be 1-2000 characters.')
  }
  let descriptionEn = descriptionZh
  if (meta.descriptionEn !== undefined && meta.descriptionEn !== null) {
    if (typeof meta.descriptionEn !== 'string') fail('descriptionEn must be a string.')
    const trimmed = meta.descriptionEn.trim()
    if (trimmed !== '') descriptionEn = trimmed
  }
  if (descriptionEn.length > 2000) fail('descriptionEn must be at most 2000 characters.')
  let category = 'other'
  if (meta.category !== undefined && meta.category !== null) {
    if (typeof meta.category !== 'string') fail('category must be a string.')
    const trimmed = meta.category.trim()
    if (trimmed !== '') {
      if (trimmed.length > 32) fail('category is too long.')
      category = trimmed
    }
  }
  let license = 'Internal'
  if (meta.license !== undefined && meta.license !== null) {
    if (typeof meta.license !== 'string') fail('license must be a string.')
    const trimmed = meta.license.trim()
    if (trimmed !== '') license = trimmed.slice(0, 64)
  }
  return {
    packageId,
    version,
    scope,
    ...(scope === 'team' ? { teamId } : {}),
    title,
    descriptionZh,
    descriptionEn,
    category,
    license
  }
}

export function sanitizeTemplatePackage({ template, meta, desktopVersion } = {}) {
  if (!isObject(template)) fail('Bot template is invalid.')
  if (!isObject(template.files)) fail('Bot template files are invalid.')
  const parsed = parseBotManifest(template.manifest)
  const normalized = normalizeMeta(meta)

  const manifest = {
    ...parsed,
    id: normalized.packageId,
    version: normalized.version,
    description: normalized.descriptionZh,
    category: normalized.category,
    license: normalized.license
  }

  // The manifest pattern accepts some prerelease spellings (for example
  // `1.0.0-01`) that `semver.lt` rejects with a TypeError; verify both sides
  // with `semver.valid()` before comparing.
  if (!semver.valid(manifest.minDesktopVersion)) {
    fail('minDesktopVersion is invalid.', 'bot/invalid')
  }
  if (desktopVersion !== undefined && desktopVersion !== null && desktopVersion !== '') {
    if (typeof desktopVersion !== 'string' || !SEMVER_PATTERN.test(desktopVersion)
      || !semver.valid(desktopVersion)) {
      fail('desktopVersion is invalid.', 'bot/invalid')
    }
    if (semver.lt(desktopVersion, manifest.minDesktopVersion)) {
      throw new BotPackageError('The Bot requires a newer desktop version.', 409, 'bot/desktop-too-old')
    }
  }

  const entries = Object.entries(template.files)
  if (entries.length > MAX_BOT_FILES) failTooLarge('The Bot template has too many files.')
  const files = {}
  let totalBytes = 0
  let skillsBytes = 0
  let workdirBytes = 0
  for (const [rawPath, value] of entries) {
    const kind = validateTemplatePath(rawPath)
    const content = decodeFileContent(value, rawPath, kind)
    totalBytes += content.length
    if (totalBytes > MAX_BOT_UNPACKED_BYTES) failTooLarge('The Bot template is too large.')
    if (kind === 'skill') {
      skillsBytes += content.length
      if (skillsBytes > MAX_SKILLS_TOTAL_BYTES) failTooLarge('Bot template skill files are too large.')
    } else if (kind === 'workdir') {
      workdirBytes += content.length
      if (workdirBytes > MAX_WORKDIR_BYTES) failTooLarge('Bot template workdir files are too large.')
    }
    files[rawPath] = content
  }

  const packed = writeBotPackage({ manifest, files })
  return {
    manifest,
    files,
    bytes: packed.bytes,
    sha256: packed.sha256,
    filesCount: packed.filesCount,
    excluded: [...SENSITIVE_EXCLUSIONS]
  }
}

export function buildPublishBody(meta, packed) {
  const normalized = normalizeMeta(meta)
  if (!isObject(packed)) fail('Packed Bot package is invalid.')
  const raw = packed.bytes
  if (!Buffer.isBuffer(raw) && !(raw instanceof Uint8Array)) fail('Packed Bot package is invalid.')
  const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw)
  if (bytes.length === 0) fail('Packed Bot package is empty.')
  const sha256 = typeof packed.sha256 === 'string' && SHA256_PATTERN.test(packed.sha256)
    ? packed.sha256
    : createHash('sha256').update(bytes).digest('hex')
  return {
    package: bytes.toString('base64'),
    sha256,
    packageId: normalized.packageId,
    version: normalized.version,
    scope: normalized.scope,
    ...(normalized.scope === 'team' ? { teamId: normalized.teamId } : {}),
    title: normalized.title,
    descriptionZh: normalized.descriptionZh,
    descriptionEn: normalized.descriptionEn,
    category: normalized.category,
    license: normalized.license
  }
}
