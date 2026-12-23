import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export const MAX_SESSION_ENTRIES = 10000
export const MAX_BOT_BINDINGS = 5000
export const SESSION_SOURCES = Object.freeze(['bot-link', 'history-create', 'guide', 'import'])

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,255}$/u
const ENTRY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,255}$/u
const PACKAGE_ID_PATTERN = /^[a-z][a-z0-9._-]{2,99}$/u
const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u
const SHA256_PATTERN = /^[a-f0-9]{64}$/u
const SCOPES = Object.freeze(['enterprise', 'team'])
const SESSIONS_FILE = 'sessions.json'
const ONBOARDING_FILE = 'onboarding.json'
const BINDINGS_FILE = 'bot-sources.json'

export class DesktopBotsError extends Error {
  constructor(message, status = 400, code) {
    super(message)
    this.name = 'DesktopBotsError'
    this.status = status
    if (code !== undefined) this.code = code
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function corruptStore(message) {
  return new DesktopBotsError(message, 500, 'corrupt_store')
}

function requireId(value, label, pattern = ID_PATTERN, code = `invalid_${label}`) {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new DesktopBotsError(`${label} is invalid.`, 400, code)
  }
}

function requireSource(source) {
  if (typeof source !== 'string' || !SESSION_SOURCES.includes(source)) {
    throw new DesktopBotsError('source is invalid.', 400, 'invalid_source')
  }
}

function normalizeBinding(input) {
  if (!isPlainObject(input)) throw new DesktopBotsError('Binding is invalid.', 400, 'invalid_binding')
  const { entryId, packageId, version, sha256, scope, teamId, teamName, generationId } = input
  if (typeof entryId !== 'string' || !ENTRY_ID_PATTERN.test(entryId)) {
    throw new DesktopBotsError('Binding entryId is invalid.', 400, 'invalid_binding')
  }
  if (typeof packageId !== 'string' || !PACKAGE_ID_PATTERN.test(packageId)) {
    throw new DesktopBotsError('Binding packageId is invalid.', 400, 'invalid_binding')
  }
  if (typeof version !== 'string' || !SEMVER_PATTERN.test(version)) {
    throw new DesktopBotsError('Binding version is invalid.', 400, 'invalid_binding')
  }
  if (typeof sha256 !== 'string' || !SHA256_PATTERN.test(sha256)) {
    throw new DesktopBotsError('Binding sha256 is invalid.', 400, 'invalid_binding')
  }
  if (typeof scope !== 'string' || !SCOPES.includes(scope)) {
    throw new DesktopBotsError('Binding scope is invalid.', 400, 'invalid_binding')
  }
  if (typeof teamId !== 'string') {
    throw new DesktopBotsError('Binding teamId is invalid.', 400, 'invalid_binding')
  }
  if (teamId !== '') {
    if (!ID_PATTERN.test(teamId)) throw new DesktopBotsError('Binding teamId is invalid.', 400, 'invalid_binding')
  } else if (scope === 'team') {
    throw new DesktopBotsError('Binding teamId is required for team scope.', 400, 'invalid_binding')
  }
  if (teamName !== undefined && (typeof teamName !== 'string' || teamName.length > 200 || /[\u0000-\u001f\u007f]/u.test(teamName))) {
    throw new DesktopBotsError('Binding teamName is invalid.', 400, 'invalid_binding')
  }
  if (typeof generationId !== 'string' || !ID_PATTERN.test(generationId)) {
    throw new DesktopBotsError('Binding generationId is invalid.', 400, 'invalid_binding')
  }
  return {
    entryId,
    packageId,
    version,
    sha256,
    scope,
    teamId,
    ...(teamName !== undefined ? { teamName } : {}),
    generationId
  }
}

function validateSessionsDocument(document) {
  if (!isPlainObject(document) || document.version !== 1 || !isPlainObject(document.sessions)) {
    throw corruptStore('Stored Bot sessions are invalid.')
  }
  const sessions = {}
  for (const [sessionId, entry] of Object.entries(document.sessions)) {
    if (!ID_PATTERN.test(sessionId) || !isPlainObject(entry)) throw corruptStore('Stored Bot sessions are invalid.')
    if (typeof entry.botId !== 'string' || !ID_PATTERN.test(entry.botId)) throw corruptStore('Stored Bot sessions are invalid.')
    if (typeof entry.source !== 'string' || !SESSION_SOURCES.includes(entry.source)) throw corruptStore('Stored Bot sessions are invalid.')
    sessions[sessionId] = { botId: entry.botId, source: entry.source, assignedAt: entry.assignedAt }
  }
  return sessions
}

function validateOnboardingDocument(document) {
  if (!isPlainObject(document) || document.version !== 1 || typeof document.guideSeen !== 'boolean') {
    throw corruptStore('Stored Bot onboarding state is invalid.')
  }
  return { guideSeen: document.guideSeen }
}

function validateBindingsDocument(document) {
  if (!isPlainObject(document) || document.version !== 1 || !isPlainObject(document.bindings)) {
    throw corruptStore('Stored Bot sources are invalid.')
  }
  const bindings = {}
  for (const [botId, stored] of Object.entries(document.bindings)) {
    if (!ID_PATTERN.test(botId) || !isPlainObject(stored)) throw corruptStore('Stored Bot sources are invalid.')
    if (typeof stored.updatedAt !== 'number' || !Number.isFinite(stored.updatedAt)) {
      throw corruptStore('Stored Bot sources are invalid.')
    }
    let normalized
    try {
      normalized = normalizeBinding(stored)
    } catch {
      throw corruptStore('Stored Bot sources are invalid.')
    }
    bindings[botId] = { ...normalized, updatedAt: stored.updatedAt }
  }
  return bindings
}

export function createDesktopBotsStore(root, options = {}) {
  if (typeof root !== 'string' || root === '') throw new DesktopBotsError('A store root is required.', 400, 'invalid_root')
  const limits = {
    sessions: Number.isInteger(options?.limits?.sessions) && options.limits.sessions > 0
      ? options.limits.sessions
      : MAX_SESSION_ENTRIES,
    bindings: Number.isInteger(options?.limits?.bindings) && options.limits.bindings > 0
      ? options.limits.bindings
      : MAX_BOT_BINDINGS
  }
  const sessionsPath = join(root, SESSIONS_FILE)
  const onboardingPath = join(root, ONBOARDING_FILE)
  const bindingsPath = join(root, BINDINGS_FILE)
  let queue = Promise.resolve()

  const enqueue = task => {
    const next = queue.then(task, task)
    queue = next.then(() => undefined, () => undefined)
    return next
  }

  const readJson = async (path, missingMessage) => {
    let text
    try {
      text = await readFile(path, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return undefined
      throw new DesktopBotsError(missingMessage, 500, 'store_read_failed')
    }
    try {
      return JSON.parse(text)
    } catch {
      throw corruptStore(missingMessage)
    }
  }

  const writeJson = async (path, value) => {
    await mkdir(root, { recursive: true, mode: 0o700 })
    const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
    try {
      await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, path)
    } finally {
      await rm(temporary, { force: true })
    }
  }

  const readSessions = async () => {
    const document = await readJson(sessionsPath, 'Stored Bot sessions are invalid.')
    if (document === undefined) return {}
    return validateSessionsDocument(document)
  }

  const readOnboarding = async () => {
    const document = await readJson(onboardingPath, 'Stored Bot onboarding state is invalid.')
    if (document === undefined) return { guideSeen: false }
    return validateOnboardingDocument(document)
  }

  const readBindings = async () => {
    const document = await readJson(bindingsPath, 'Stored Bot sources are invalid.')
    if (document === undefined) return {}
    return validateBindingsDocument(document)
  }

  const assignSession = async input => {
    if (!isPlainObject(input)) throw new DesktopBotsError('Session assignment is invalid.', 400, 'invalid_payload')
    const { sessionId, botId, source } = input
    requireId(sessionId, 'sessionId')
    requireId(botId, 'botId')
    requireSource(source)
    return enqueue(async () => {
      const sessions = await readSessions()
      if (!Object.hasOwn(sessions, sessionId) && Object.keys(sessions).length >= limits.sessions) {
        throw new DesktopBotsError('Too many Bot sessions.', 413, 'session_limit')
      }
      sessions[sessionId] = { botId, source, assignedAt: new Date().toISOString() }
      await writeJson(sessionsPath, { version: 1, sessions })
      return { ...sessions }
    })
  }

  const removeSessions = async input => {
    if (!isPlainObject(input)) throw new DesktopBotsError('Session removal is invalid.', 400, 'invalid_payload')
    const { sessionId, botId } = input
    if (sessionId === undefined && botId === undefined) {
      throw new DesktopBotsError('sessionId or botId is required.', 400, 'invalid_payload')
    }
    if (sessionId !== undefined) requireId(sessionId, 'sessionId')
    if (botId !== undefined) requireId(botId, 'botId')
    return enqueue(async () => {
      const sessions = await readSessions()
      let changed = false
      if (sessionId !== undefined) {
        if (Object.hasOwn(sessions, sessionId) && (botId === undefined || sessions[sessionId].botId === botId)) {
          delete sessions[sessionId]
          changed = true
        }
      } else {
        for (const [id, entry] of Object.entries(sessions)) {
          if (entry.botId === botId) {
            delete sessions[id]
            changed = true
          }
        }
      }
      if (changed) await writeJson(sessionsPath, { version: 1, sessions })
      return { ...sessions }
    })
  }

  const pruneSessions = async keepIds => {
    if (!Array.isArray(keepIds)) throw new DesktopBotsError('keepIds must be an array.', 400, 'invalid_payload')
    for (const id of keepIds) requireId(id, 'keepIds')
    const keep = new Set(keepIds)
    return enqueue(async () => {
      const sessions = await readSessions()
      let changed = false
      for (const id of Object.keys(sessions)) {
        if (!keep.has(id)) {
          delete sessions[id]
          changed = true
        }
      }
      if (changed) await writeJson(sessionsPath, { version: 1, sessions })
      return { ...sessions }
    })
  }

  const markGuideSeen = async (seen = true) => {
    if (typeof seen !== 'boolean') throw new DesktopBotsError('guideSeen must be a boolean.', 400, 'invalid_payload')
    return enqueue(async () => {
      await writeJson(onboardingPath, { version: 1, guideSeen: seen })
      return { guideSeen: seen }
    })
  }

  const bindBot = async (botId, binding) => {
    requireId(botId, 'botId')
    const normalized = normalizeBinding(binding)
    return enqueue(async () => {
      const bindings = await readBindings()
      if (!Object.hasOwn(bindings, botId) && Object.keys(bindings).length >= limits.bindings) {
        throw new DesktopBotsError('Too many Bot source bindings.', 413, 'binding_limit')
      }
      bindings[botId] = { ...normalized, updatedAt: Date.now() }
      await writeJson(bindingsPath, { version: 1, bindings })
      return { ...bindings }
    })
  }

  const unbindBot = async botId => {
    requireId(botId, 'botId')
    return enqueue(async () => {
      const bindings = await readBindings()
      if (Object.hasOwn(bindings, botId)) {
        delete bindings[botId]
        await writeJson(bindingsPath, { version: 1, bindings })
      }
      return { ...bindings }
    })
  }

  return {
    readSessions,
    assignSession,
    removeSessions,
    pruneSessions,
    readOnboarding,
    markGuideSeen,
    readBindings,
    bindBot,
    unbindBot
  }
}
