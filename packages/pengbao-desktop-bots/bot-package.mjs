import { createHash } from 'node:crypto'
import { gunzipSync, gzipSync } from 'node:zlib'

export const MAX_BOT_PACKAGE_BYTES = 8 * 1024 * 1024
export const MAX_BOT_UNPACKED_BYTES = 64 * 1024 * 1024
export const MAX_BOT_FILES = 4000
export const MAX_BOT_MANIFEST_BYTES = 1024 * 1024

export const MAX_AVATAR_BYTES = 512 * 1024
export const MAX_SKILL_BYTES = 64 * 1024
export const MAX_WORKDIR_BYTES = 8 * 1024 * 1024
const MAX_SKILLS = 50
const MAX_CONNECTORS = 30
const MAX_TASKS = 20
const MAX_WORKDIR_FILES = 200
const MAX_REQUIRED_SECRETS = 20
const MAX_SCOPES = 50

const BOT_ID_PATTERN = /^[a-z][a-z0-9._-]{2,99}$/u
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u
const SHA256_PATTERN = /^[a-f0-9]{64}$/u
// Match the backend manifest contract: skill names allow dots and underscores.
const SKILL_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/u
const NAME_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/u
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/u
const AVATAR_FILE_PATTERN = /^avatar\.(?:png|jpe?g|webp)$/iu

const MANIFEST_KEY_ORDER = Object.freeze([
  'schemaVersion',
  'id',
  'version',
  'name',
  'role',
  'description',
  'avatar',
  'identityPrompt',
  'agentPreset',
  'recommendedModel',
  'skills',
  'connectors',
  'tasks',
  'workdirInit',
  'author',
  'source',
  'minDesktopVersion',
  'license',
  'category',
  'distribution'
])
const ALLOWED_TOP_LEVEL = new Set(MANIFEST_KEY_ORDER)
const CONNECTOR_FIELDS = new Set(['id', 'kind', 'name', 'authKind', 'scopes', 'requiredSecrets', 'docsUrl'])
const SECRET_FIELDS = new Set(['name', 'label', 'required'])
const TASK_FIELDS = new Set(['key', 'title', 'prompt', 'trigger', 'enabled'])
const TRIGGER_KEYS = new Set(['at', 'every_seconds', 'daily', 'weekly', 'cron'])
const SKILL_FIELDS = new Set(['name', 'path', 'description'])
const WORKDIR_FIELDS = new Set(['path'])
const SENSITIVE_CONNECTOR_FIELDS = new Set(['value', 'secret', 'env', 'headers', 'token', 'apiKey', 'authorization'])

export class BotPackageError extends Error {
  constructor(message, status, code) {
    // Support both `(message, status, code)` and the compact `(status, code, message?)` form.
    if (typeof message === 'number') {
      const compactCode = typeof status === 'string' ? status : undefined
      const compactMessage = typeof code === 'string' ? code : undefined
      status = message
      code = compactCode ?? 'bot_package_invalid'
      message = compactMessage ?? 'Invalid Bot package.'
    } else {
      status = status === undefined ? 400 : status
      code = code === undefined ? 'bot_package_invalid' : code
    }
    super(message)
    this.name = 'BotPackageError'
    this.status = status
    this.code = code
  }
}

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const fail = (message, status = 400, code = 'bot_package_invalid') => {
  throw new BotPackageError(message, status, code)
}

function fieldText(value, label, { min = 1, max, trim = false } = {}) {
  if (typeof value !== 'string') fail(`${label} must be a string.`)
  const text = trim ? value.trim() : value
  if (text.length < min || (max !== undefined && text.length > max)) fail(`${label} length is invalid.`)
  return text
}

function safeRelativePath(value, label) {
  if (typeof value !== 'string' || value === '' || value.length > 1024) fail(`${label} path is invalid.`)
  if (value.startsWith('/') || value.includes('\\') || value.includes(':') || value.includes('\0')) {
    fail(`${label} path is invalid.`)
  }
  const parts = value.split('/')
  if (parts.some(part => part === '' || part === '.' || part === '..')) fail(`${label} path is invalid.`)
  if (parts.some(part => part === 'node_modules' || part === '.git')) fail(`${label} path is invalid.`)
  return value
}

function classifyPackagePath(path) {
  if (path === 'bot.json') return 'manifest'
  const parts = path.split('/')
  if (parts[0] === 'skills' && parts.length >= 2) return 'allowed'
  if (parts[0] === 'workdir' && parts.length >= 2) return 'allowed'
  if (parts.length === 1 && AVATAR_FILE_PATTERN.test(path)) return 'allowed'
  return 'sensitive'
}

function checkStringArray(value, label, maxLength) {
  if (!Array.isArray(value)) fail(`${label} must be an array.`)
  if (value.length > maxLength) fail(`${label} has too many entries.`)
  for (const item of value) {
    if (typeof item !== 'string') fail(`${label} entries must be strings.`)
  }
  return [...value]
}

function checkAvatar(value) {
  if (value === undefined || value === null) return null
  const path = safeRelativePath(value, 'avatar')
  if (!AVATAR_FILE_PATTERN.test(path)) fail('avatar must be a png, jpeg or webp file.')
  return path
}

function checkRecommendedModel(value) {
  if (value === undefined || value === null) return {}
  if (!isPlainObject(value)) fail('recommendedModel must be an object.')
  for (const key of Object.keys(value)) {
    if (key !== 'model' && key !== 'effort') fail(`recommendedModel contains an unsupported field: ${key}`)
    if (typeof value[key] !== 'string') fail('recommendedModel fields must be strings.')
  }
  return { ...value }
}

function checkSkills(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('skills must be an array.')
  if (value.length > MAX_SKILLS) fail('skills has too many entries.')
  const seen = new Set()
  return value.map(item => {
    if (!isPlainObject(item)) fail('skills entries must be objects.')
    for (const key of Object.keys(item)) {
      if (!SKILL_FIELDS.has(key)) fail(`skills entries contain an unsupported field: ${key}`)
    }
    const name = item.name
    if (typeof name !== 'string' || !SKILL_NAME_PATTERN.test(name)) fail('skill name is invalid.')
    if (seen.has(name)) fail('skill names must be unique.')
    seen.add(name)
    const path = item.path === undefined ? `skills/${name}/SKILL.md` : safeRelativePath(item.path, 'skill')
    const description = item.description === undefined ? '' : item.description
    if (typeof description !== 'string') fail('skill description must be a string.')
    return { name, path, description }
  })
}

function checkRequiredSecrets(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('requiredSecrets must be an array.')
  if (value.length > MAX_REQUIRED_SECRETS) fail('requiredSecrets has too many entries.')
  return value.map(secret => {
    if (!isPlainObject(secret)) fail('requiredSecrets entries must be objects.')
    for (const key of Object.keys(secret)) {
      if (!SECRET_FIELDS.has(key)) fail(`requiredSecrets entries contain an unsupported field: ${key}`)
    }
    const name = fieldText(secret.name, 'secret name', { max: 80 })
    const label = fieldText(secret.label, 'secret label', { max: 80 })
    if (typeof secret.required !== 'boolean') fail('requiredSecrets.required must be a boolean.')
    return { name, label, required: secret.required }
  })
}

function checkDocsUrl(value) {
  if (typeof value !== 'string' || value.length > 500) fail('connector docsUrl is invalid.')
  let parsed
  try {
    parsed = new URL(value)
  } catch {
    fail('connector docsUrl is invalid.')
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.hostname === '') {
    fail('connector docsUrl is invalid.')
  }
  return value
}

function checkConnectors(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('connectors must be an array.')
  if (value.length > MAX_CONNECTORS) fail('connectors has too many entries.')
  const seen = new Set()
  return value.map(item => {
    if (!isPlainObject(item)) fail('connectors entries must be objects.')
    for (const key of Object.keys(item)) {
      if (CONNECTOR_FIELDS.has(key)) continue
      if (SENSITIVE_CONNECTOR_FIELDS.has(key)) fail(`connectors must not declare secret fields: ${key}`)
      fail(`connectors entries contain an unsupported field: ${key}`)
    }
    const id = item.id
    if (typeof id !== 'string' || !NAME_ID_PATTERN.test(id)) fail('connector id is invalid.')
    if (seen.has(id)) fail('connector ids must be unique.')
    seen.add(id)
    if (item.kind !== 'connector' && item.kind !== 'mcp') fail('connector kind is invalid.')
    if (!['oauth', 'key', 'none', 'custom'].includes(item.authKind)) fail('connector authKind is invalid.')
    const name = fieldText(item.name, 'connector name', { max: 80 })
    const scopes = item.scopes === undefined || item.scopes === null
      ? []
      : checkStringArray(item.scopes, 'connector scopes', MAX_SCOPES)
    const requiredSecrets = checkRequiredSecrets(item.requiredSecrets)
    const normalized = {
      id,
      kind: item.kind,
      name,
      authKind: item.authKind,
      scopes,
      requiredSecrets
    }
    if (item.docsUrl !== undefined) normalized.docsUrl = checkDocsUrl(item.docsUrl)
    return normalized
  })
}

function requireTimeZone(value) {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 64) fail('trigger time_zone is invalid.')
  return value
}

function checkCalendarTrigger(kind, value) {
  if (!isPlainObject(value)) fail('trigger time configuration is invalid.')
  const allowed = kind === 'weekly' ? new Set(['time', 'time_zone', 'weekdays']) : new Set(['time', 'time_zone'])
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`trigger contains an unsupported field: ${key}`)
  }
  if (typeof value.time !== 'string' || !TIME_PATTERN.test(value.time)) fail('trigger time is invalid.')
  requireTimeZone(value.time_zone)
  const normalized = { time: value.time, time_zone: value.time_zone }
  if (kind === 'weekly') {
    if (!Array.isArray(value.weekdays) || value.weekdays.length < 1 || value.weekdays.length > 7) {
      fail('trigger weekdays is invalid.')
    }
    const seen = new Set()
    for (const day of value.weekdays) {
      if (!Number.isInteger(day) || day < 1 || day > 7 || seen.has(day)) fail('trigger weekdays is invalid.')
      seen.add(day)
    }
    normalized.weekdays = [...value.weekdays]
  }
  return normalized
}

function checkCronTrigger(value) {
  if (!isPlainObject(value)) fail('trigger cron is invalid.')
  for (const key of Object.keys(value)) {
    if (key !== 'expression' && key !== 'time_zone') fail(`trigger contains an unsupported field: ${key}`)
  }
  if (typeof value.expression !== 'string' || value.expression.length < 1 || value.expression.length > 200) {
    fail('trigger cron expression is invalid.')
  }
  requireTimeZone(value.time_zone)
  return { expression: value.expression, time_zone: value.time_zone }
}

function checkTrigger(value) {
  if (typeof value === 'string') {
    if (value.trim() === '' || value.length > 500) fail('trigger is invalid.')
    return value
  }
  if (!isPlainObject(value)) fail('trigger must be a string or an object.')
  const keys = Object.keys(value)
  if (keys.length !== 1 || !TRIGGER_KEYS.has(keys[0])) fail('trigger must contain exactly one trigger condition.')
  const [kind] = keys
  const condition = value[kind]
  if (kind === 'at') {
    if (typeof condition !== 'string' || condition === '' || Number.isNaN(Date.parse(condition))) {
      fail('trigger at is invalid.')
    }
    return { at: condition }
  }
  if (kind === 'every_seconds') {
    if (!Number.isInteger(condition) || condition < 60 || condition > 604800) fail('trigger every_seconds is invalid.')
    return { every_seconds: condition }
  }
  if (kind === 'daily' || kind === 'weekly') {
    return { [kind]: checkCalendarTrigger(kind, condition) }
  }
  return { cron: checkCronTrigger(condition) }
}

function checkTasks(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('tasks must be an array.')
  if (value.length > MAX_TASKS) fail('tasks has too many entries.')
  const seen = new Set()
  return value.map(item => {
    if (!isPlainObject(item)) fail('tasks entries must be objects.')
    for (const key of Object.keys(item)) {
      if (!TASK_FIELDS.has(key)) fail(`tasks entries contain an unsupported field: ${key}`)
    }
    const key = item.key
    if (typeof key !== 'string' || !NAME_ID_PATTERN.test(key)) fail('task key is invalid.')
    if (seen.has(key)) fail('task keys must be unique.')
    seen.add(key)
    const title = fieldText(item.title, 'task title', { max: 80 })
    const prompt = fieldText(item.prompt, 'task prompt', { max: 4000 })
    if (item.enabled !== undefined && typeof item.enabled !== 'boolean') fail('task enabled must be a boolean.')
    return {
      key,
      title,
      prompt,
      trigger: checkTrigger(item.trigger),
      enabled: false
    }
  })
}

function checkWorkdirInit(value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) fail('workdirInit must be an array.')
  if (value.length > MAX_WORKDIR_FILES) fail('workdirInit has too many entries.')
  const seen = new Set()
  return value.map(item => {
    if (!isPlainObject(item)) fail('workdirInit entries must be objects.')
    for (const key of Object.keys(item)) {
      if (!WORKDIR_FIELDS.has(key)) fail(`workdirInit entries contain an unsupported field: ${key}`)
    }
    const path = safeRelativePath(item.path, 'workdirInit')
    if (seen.has(path)) fail('workdirInit paths must be unique.')
    seen.add(path)
    return { path }
  })
}

function checkOptionalObjects(value, label) {
  if (value === undefined) return undefined
  if (!isPlainObject(value)) fail(`${label} must be an object.`)
  return structuredClone(value)
}

function checkDistribution(value, required) {
  if (value === undefined || value === null) {
    if (required) fail('distribution is required.')
    return undefined
  }
  if (!isPlainObject(value)) fail('distribution must be an object.')
  for (const key of Object.keys(value)) {
    if (key !== 'sha256' && key !== 'bytes') fail(`distribution contains an unsupported field: ${key}`)
  }
  if (typeof value.sha256 !== 'string' || !SHA256_PATTERN.test(value.sha256)) fail('distribution.sha256 is invalid.')
  if (!Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > MAX_BOT_PACKAGE_BYTES) {
    fail('distribution.bytes is invalid.')
  }
  return { sha256: value.sha256, bytes: value.bytes }
}

export function parseBotManifest(value, { requireDistribution = false } = {}) {
  if (!isPlainObject(value)) fail('bot.json must be an object.')
  for (const key of Object.keys(value)) {
    if (!ALLOWED_TOP_LEVEL.has(key)) fail(`bot.json contains an unsupported field: ${key}`)
  }
  if (typeof value.schemaVersion !== 'number' || !Number.isInteger(value.schemaVersion) || value.schemaVersion !== 1) {
    fail('schemaVersion must be 1.')
  }
  if (typeof value.id !== 'string' || !BOT_ID_PATTERN.test(value.id)) fail('id is invalid.')
  if (typeof value.version !== 'string' || !SEMVER_PATTERN.test(value.version)) fail('version is invalid.')
  const name = fieldText(value.name, 'name', { min: 1, max: 40, trim: true })
  const description = fieldText(value.description, 'description', { max: 2000 })
  const identityPrompt = fieldText(value.identityPrompt, 'identityPrompt', { max: 20000 })

  const role = value.role === undefined ? '' : value.role
  if (typeof role !== 'string' || role.length > 24) fail('role is invalid.')
  const agentPreset = value.agentPreset === undefined ? null : value.agentPreset
  if (agentPreset !== null && (typeof agentPreset !== 'string' || agentPreset.length > 100)) {
    fail('agentPreset is invalid.')
  }
  const minDesktopVersion = value.minDesktopVersion === undefined ? '0.0.0' : value.minDesktopVersion
  if (typeof minDesktopVersion !== 'string' || !SEMVER_PATTERN.test(minDesktopVersion)) {
    fail('minDesktopVersion is invalid.')
  }
  const license = value.license === undefined ? 'Internal' : fieldText(value.license, 'license', { max: 64 })
  const category = value.category === undefined ? 'other' : fieldText(value.category, 'category', { max: 32 })
  const author = checkOptionalObjects(value.author, 'author')
  const source = checkOptionalObjects(value.source, 'source')
  const distribution = checkDistribution(value.distribution, requireDistribution)

  const normalized = {
    schemaVersion: 1,
    id: value.id,
    version: value.version,
    name,
    role,
    description,
    avatar: checkAvatar(value.avatar),
    identityPrompt,
    agentPreset,
    recommendedModel: checkRecommendedModel(value.recommendedModel),
    skills: checkSkills(value.skills),
    connectors: checkConnectors(value.connectors),
    tasks: checkTasks(value.tasks),
    workdirInit: checkWorkdirInit(value.workdirInit),
    ...(author !== undefined ? { author } : {}),
    ...(source !== undefined ? { source } : {}),
    minDesktopVersion,
    license,
    category,
    ...(distribution !== undefined ? { distribution } : {})
  }
  return normalized
}

function canonicalManifest(manifest) {
  const ordered = {}
  for (const key of MANIFEST_KEY_ORDER) {
    if (Object.hasOwn(manifest, key) && manifest[key] !== undefined) ordered[key] = manifest[key]
  }
  return ordered
}

function frontmatterNameMatches(text, expected) {
  if (!text.startsWith('---\n')) return false
  const end = text.indexOf('\n---', 4)
  if (end === -1) return false
  const block = text.slice(4, end)
  for (const line of block.split('\n')) {
    const separator = line.indexOf(':')
    if (separator === -1) continue
    if (line.slice(0, separator).trim() === 'name') {
      return line.slice(separator + 1).trim() === expected
    }
  }
  return false
}

function decodeUtf8(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    fail('SKILL.md is not valid UTF-8.')
  }
}

function validatePackageReferences(manifest, files) {
  if (manifest.avatar !== null) {
    const avatar = files[manifest.avatar]
    if (!avatar) fail('The avatar file is missing.')
    if (avatar.length > MAX_AVATAR_BYTES) fail('The avatar file is too large.', 413)
  }
  for (const skill of manifest.skills) {
    const file = files[skill.path]
    if (!file) fail(`The skill file is missing: ${skill.path}`)
    if (file.length > MAX_SKILL_BYTES) fail('The skill file is too large.', 413)
    const text = decodeUtf8(file)
    if (!frontmatterNameMatches(text, skill.name)) fail(`SKILL.md frontmatter name does not match ${skill.name}.`)
  }
  let workdirBytes = 0
  for (const item of manifest.workdirInit) {
    const file = files[`workdir/${item.path}`]
    if (!file) fail(`The workdirInit file is missing: ${item.path}`)
    workdirBytes += file.length
    if (workdirBytes > MAX_WORKDIR_BYTES) fail('workdirInit files are too large.', 413)
  }
}

function parseTarText(header, start, length) {
  return header.subarray(start, start + length).toString('utf8').replace(/\0[\s\S]*$/u, '')
}

function parseTarOctal(header, start, length) {
  const raw = header.subarray(start, start + length)
  if (raw[0] & 0x80) fail('The Bot package contains an unsupported tar number.')
  const text = raw.toString('ascii').replace(/\0[\s\S]*$/u, '').trim()
  if (text === '') return 0
  if (!/^[0-7]+$/u.test(text)) fail('The Bot package header is invalid.')
  const value = Number.parseInt(text, 8)
  if (!Number.isSafeInteger(value) || value < 0) fail('The Bot package header is invalid.')
  return value
}

function verifyTarChecksum(header) {
  const storedText = header.subarray(148, 156).toString('ascii').replace(/\0[\s\S]*$/u, '').trim()
  if (!/^[0-7]+$/u.test(storedText)) fail('The Bot package header checksum is invalid.')
  const stored = Number.parseInt(storedText, 8)
  let sum = 0
  for (let index = 0; index < 512; index += 1) {
    sum += index >= 148 && index < 156 ? 0x20 : header[index]
  }
  if (sum !== stored) fail('The Bot package header checksum is invalid.')
}

function validateArchivePath(name, isDirectory) {
  let normalized = name
  if (isDirectory) normalized = normalized.replace(/\/+$/u, '')
  if (normalized === '' || normalized.startsWith('/') || normalized.includes('\\')
    || normalized.includes(':') || normalized.includes('\0')) {
    fail('The Bot package contains an invalid path.')
  }
  const parts = normalized.split('/')
  if (parts.some(part => part === '' || part === '.' || part === '..')) {
    fail('The Bot package contains an invalid path.')
  }
  if (parts[0] !== 'package') fail('The Bot package must be rooted at package/.')
  if (parts.some(part => part === 'node_modules' || part === '.git')) {
    fail('The Bot package must not contain node_modules or .git.')
  }
  return { normalized, parts }
}

export function readBotPackage(tgz) {
  if (!Buffer.isBuffer(tgz) && !(tgz instanceof Uint8Array)) fail('The Bot package must be a Buffer.')
  const archive = Buffer.isBuffer(tgz) ? tgz : Buffer.from(tgz)
  if (archive.length === 0) fail('The Bot package is empty.')
  if (archive.length > MAX_BOT_PACKAGE_BYTES) fail('The Bot package is larger than 8 MiB.', 413)

  // Bound decompression to the unpacked file budget plus tar header/padding
  // overhead for the maximum member count.
  const maxTarBytes = MAX_BOT_UNPACKED_BYTES + MAX_BOT_FILES * 1024 + 4096
  let tar
  try {
    tar = gunzipSync(archive, { maxOutputLength: maxTarBytes })
  } catch (error) {
    if (error?.code === 'ERR_BUFFER_TOO_LARGE') fail('The Bot package unpacks larger than 64 MiB.', 413)
    fail('The Bot package is not a valid .tgz file.')
  }

  const records = new Map()
  let memberCount = 0
  let totalBytes = 0
  let offset = 0
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every(byte => byte === 0)) break
    verifyTarChecksum(header)
    memberCount += 1
    if (memberCount > MAX_BOT_FILES) fail('The Bot package has too many members.', 413)

    const rawName = parseTarText(header, 0, 100)
    const prefix = parseTarText(header, 345, 155)
    const fullName = prefix ? `${prefix}/${rawName}` : rawName
    const type = parseTarText(header, 156, 1) || '0'
    const size = parseTarOctal(header, 124, 12)
    if (type === '1' || type === '2' || type === '3' || type === '4' || type === '6') {
      fail('The Bot package must not contain links or special files.')
    }
    if (type !== '0' && type !== '7' && type !== '5') {
      fail('The Bot package contains an unsupported member type.')
    }
    const dataStart = offset + 512
    if (dataStart + size > tar.length) fail('The Bot package is truncated.')
    const isDirectory = type === '5'
    const { normalized } = validateArchivePath(fullName, isDirectory)
    const nextOffset = dataStart + Math.ceil(size / 512) * 512
    if (isDirectory) {
      if (normalized !== 'package') {
        const relativeDir = normalized.slice('package/'.length)
        const allowedDir = relativeDir === 'skills' || relativeDir === 'workdir'
          || relativeDir.startsWith('skills/') || relativeDir.startsWith('workdir/')
        if (!allowedDir) {
          fail('The Bot package contains sensitive or unsupported files.', 400, 'bot_package_sensitive_file')
        }
      }
      offset = nextOffset
      continue
    }
    if (normalized === 'package') fail('The Bot package contains an invalid file path.')
    const relative = normalized.slice('package/'.length)
    if (records.has(relative)) fail('The Bot package contains duplicate files.')
    totalBytes += size
    if (totalBytes > MAX_BOT_UNPACKED_BYTES) fail('The Bot package unpacks larger than 64 MiB.', 413)
    records.set(relative, { size, start: dataStart })
    offset = nextOffset
  }

  const manifestRecord = records.get('bot.json')
  if (!manifestRecord) fail('The Bot package does not contain package/bot.json.')
  if (manifestRecord.size > MAX_BOT_MANIFEST_BYTES) fail('bot.json is too large.')
  let rawManifest
  try {
    rawManifest = JSON.parse(tar.subarray(manifestRecord.start, manifestRecord.start + manifestRecord.size).toString('utf8'))
  } catch {
    fail('bot.json is not valid JSON.')
  }
  const manifest = parseBotManifest(rawManifest)

  for (const relative of records.keys()) {
    if (classifyPackagePath(relative) !== 'manifest' && classifyPackagePath(relative) !== 'allowed') {
      fail('The Bot package contains sensitive or unsupported files.', 400, 'bot_package_sensitive_file')
    }
  }

  const files = {}
  for (const [relative, record] of records) {
    if (relative === 'bot.json') continue
    files[relative] = Buffer.from(tar.subarray(record.start, record.start + record.size))
  }
  validatePackageReferences(manifest, files)
  return { manifest, files }
}

function writeString(buffer, offset, length, value) {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > length) throw new BotPackageError('The Bot package path is too long for the archive.', 400)
  bytes.copy(buffer, offset)
}

function writeOctal(buffer, offset, length, value) {
  const text = value.toString(8).padStart(length - 1, '0')
  if (text.length > length - 1) throw new BotPackageError('The Bot package archive value overflowed.', 400)
  buffer.write(text, offset, length - 1, 'ascii')
  buffer[offset + length - 1] = 0
}

function splitArchiveName(fullName) {
  if (Buffer.byteLength(fullName) <= 100) return { name: fullName, prefix: '' }
  for (let index = fullName.lastIndexOf('/'); index > 0; index = fullName.lastIndexOf('/', index - 1)) {
    const prefix = fullName.slice(0, index)
    const name = fullName.slice(index + 1)
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100) return { name, prefix }
  }
  return null
}

function archiveHeader(fullName, size) {
  const split = splitArchiveName(fullName)
  if (!split) throw new BotPackageError('The Bot package path is too long for the archive.', 400)
  const block = Buffer.alloc(512, 0)
  writeString(block, 0, 100, split.name)
  writeOctal(block, 100, 8, 0o644)
  writeOctal(block, 108, 8, 0)
  writeOctal(block, 116, 8, 0)
  writeOctal(block, 124, 12, size)
  writeOctal(block, 136, 12, 0)
  block.fill(0x20, 148, 156)
  block[156] = 0x30
  writeString(block, 257, 6, 'ustar')
  block.write('00', 263, 2, 'ascii')
  writeString(block, 345, 155, split.prefix)
  let sum = 0
  for (const byte of block) sum += byte
  block.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii')
  block[154] = 0
  block[155] = 0x20
  return block
}

function toBufferContent(value, path) {
  if (Buffer.isBuffer(value)) return value
  if (value instanceof Uint8Array) return Buffer.from(value)
  if (typeof value === 'string') return Buffer.from(value, 'utf8')
  throw new BotPackageError(`Bot package file content is invalid: ${path}`)
}

export function writeBotPackage({ manifest, files } = {}) {
  const normalized = parseBotManifest(manifest)
  if (!isPlainObject(files)) fail('Bot package files must be an object.')
  const entries = []
  let totalBytes = 0
  for (const [rawPath, value] of Object.entries(files)) {
    const path = safeRelativePath(rawPath, 'file')
    if (path === 'bot.json') fail('files must not contain bot.json.')
    if (classifyPackagePath(path) !== 'allowed') {
      fail('The Bot package contains sensitive or unsupported files.', 400, 'bot_package_sensitive_file')
    }
    const content = toBufferContent(value, path)
    totalBytes += content.length
    entries.push({ path, content })
  }
  entries.sort((left, right) => left.path.localeCompare(right.path))
  const fileMap = Object.fromEntries(entries.map(entry => [entry.path, entry.content]))
  if (normalized.avatar !== null && !fileMap[normalized.avatar]) fail('The avatar file is missing.')
  for (const skill of normalized.skills) {
    if (!fileMap[skill.path]) fail(`The skill file is missing: ${skill.path}`)
  }
  for (const item of normalized.workdirInit) {
    if (!fileMap[`workdir/${item.path}`]) fail(`The workdirInit file is missing: ${item.path}`)
  }

  const manifestBytes = Buffer.from(JSON.stringify(canonicalManifest(normalized)), 'utf8')
  if (manifestBytes.length > MAX_BOT_MANIFEST_BYTES) fail('bot.json is too large.')
  const allEntries = [{ path: 'bot.json', content: manifestBytes }, ...entries]
  if (allEntries.length > MAX_BOT_FILES) fail('The Bot package has too many members.', 413)
  const archiveBytes = allEntries.reduce((sum, entry) => sum + entry.content.length, 0)
  if (archiveBytes > MAX_BOT_UNPACKED_BYTES) fail('The Bot package unpacks larger than 64 MiB.', 413)

  const chunks = []
  for (const entry of allEntries) {
    chunks.push(archiveHeader(`package/${entry.path}`, entry.content.length))
    if (entry.content.length > 0) {
      chunks.push(entry.content)
      const padding = (512 - (entry.content.length % 512)) % 512
      if (padding > 0) chunks.push(Buffer.alloc(padding, 0))
    }
  }
  chunks.push(Buffer.alloc(1024, 0))
  const bytes = gzipSync(Buffer.concat(chunks), { level: 9 })
  if (bytes.length > MAX_BOT_PACKAGE_BYTES) fail('The Bot package is larger than 8 MiB.', 413)
  return {
    bytes,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    filesCount: allEntries.length
  }
}