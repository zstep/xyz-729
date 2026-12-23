import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { BotPackageError, parseBotManifest } from './bot-package.mjs'
import { DesktopBotsError } from './session-index.mjs'

const ENTRY_SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
const GENERATION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,255}$/u
const SHA256_PATTERN = /^[a-f0-9]{64}$/u
const AVATAR_FILE_PATTERN = /^avatar\.(?:png|jpe?g|webp)$/iu
const CURRENT_FILE = 'current.json'
const MANIFEST_FILE = 'bot.json'
const SOURCES_FILE = 'sources.json'

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function invalidEntryId() {
  return new DesktopBotsError('Bot entry id is invalid.', 400, 'invalid_entryId')
}

function validateEntryId(entryId) {
  if (typeof entryId !== 'string' || entryId === '' || entryId.length > 512) throw invalidEntryId()
  const segments = entryId.split('/')
  if (segments.some(segment => segment === '' || segment.length > 255 || !ENTRY_SEGMENT_PATTERN.test(segment))) {
    throw invalidEntryId()
  }
  return segments
}

function validateGenerationId(generationId) {
  if (typeof generationId !== 'string' || !GENERATION_ID_PATTERN.test(generationId)) {
    throw new DesktopBotsError('Bot template generation id is invalid.', 400, 'invalid_generationId')
  }
  return generationId
}

function validateTemplatePath(path) {
  if (typeof path !== 'string' || path === '' || path.length > 1024) {
    throw new BotPackageError('Bot template file path is invalid.', 400, 'bot_template_invalid_path')
  }
  if (path.startsWith('/') || path.includes('\\') || path.includes(':') || path.includes('\0')) {
    throw new BotPackageError('Bot template file path is invalid.', 400, 'bot_template_invalid_path')
  }
  const parts = path.split('/')
  if (parts.some(part => part === '' || part === '.' || part === '..')) {
    throw new BotPackageError('Bot template file path is invalid.', 400, 'bot_template_invalid_path')
  }
  if (parts.some(part => part === 'node_modules' || part === '.git')) {
    throw new BotPackageError('Bot template file path is invalid.', 400, 'bot_template_invalid_path')
  }
  const allowed = (parts[0] === 'skills' && parts.length >= 2)
    || (parts[0] === 'workdir' && parts.length >= 2)
    || (parts.length === 1 && AVATAR_FILE_PATTERN.test(path))
  if (!allowed) {
    throw new BotPackageError('Bot template contains sensitive or unsupported files.', 400, 'bot_template_sensitive_file')
  }
  return parts
}

function toBufferContent(value, path) {
  if (Buffer.isBuffer(value)) return value
  if (value instanceof Uint8Array) return Buffer.from(value)
  if (typeof value === 'string') return Buffer.from(value, 'utf8')
  throw new BotPackageError(`Bot template file content is invalid: ${path}`, 400, 'bot_template_invalid_path')
}

function corruptStore() {
  return new DesktopBotsError('Stored Bot template state is invalid.', 500, 'corrupt_store')
}

function validateCurrentDocument(document) {
  if (!isPlainObject(document) || document.version !== 1) throw corruptStore()
  if (typeof document.generationId !== 'string' || !GENERATION_ID_PATTERN.test(document.generationId)) throw corruptStore()
  if (!Array.isArray(document.history)) throw corruptStore()
  for (const id of document.history) {
    if (typeof id !== 'string' || !GENERATION_ID_PATTERN.test(id)) throw corruptStore()
  }
  if (document.previousGenerationId !== undefined
    && (typeof document.previousGenerationId !== 'string' || !GENERATION_ID_PATTERN.test(document.previousGenerationId))) {
    throw corruptStore()
  }
  return document
}

async function readFileIfExists(path) {
  try {
    return await readFile(path)
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined
    throw error
  }
}

async function writeJsonAtomic(path, value) {
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, path)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function readTree(directory, files = {}, prefix = '') {
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error?.code === 'ENOENT') return files
    throw error
  }
  for (const entry of entries) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name
    if (relative === MANIFEST_FILE) continue
    const full = join(directory, entry.name)
    if (entry.isDirectory()) await readTree(full, files, relative)
    else if (entry.isFile()) files[relative] = await readFile(full)
  }
  return files
}

async function isDirectory(path) {
  try {
    return (await stat(path)).isDirectory()
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false
    throw error
  }
}

export function createTemplateStore({ botRoot } = {}) {
  if (typeof botRoot !== 'string' || botRoot === '') {
    throw new DesktopBotsError('A Bot template root is required.', 400, 'invalid_root')
  }
  const templatesRoot = join(botRoot, 'templates')
  let queue = Promise.resolve()

  const enqueue = task => {
    const next = queue.then(task, task)
    queue = next.then(() => undefined, () => undefined)
    return next
  }

  const entryDirectory = entryId => join(templatesRoot, ...validateEntryId(entryId))
  const generationDirectory = (entryId, generationId) => (
    join(entryDirectory(entryId), 'generations', validateGenerationId(generationId))
  )
  const currentPath = entryId => join(entryDirectory(entryId), CURRENT_FILE)
  const sourcesPath = entryId => join(entryDirectory(entryId), SOURCES_FILE)

  const readCurrentDocument = async entryId => {
    const raw = await readFileIfExists(currentPath(entryId))
    if (raw === undefined) return null
    let document
    try {
      document = JSON.parse(raw.toString('utf8'))
    } catch {
      throw corruptStore()
    }
    return validateCurrentDocument(document)
  }

  const readSources = async entryId => {
    const raw = await readFileIfExists(sourcesPath(entryId))
    if (raw === undefined) return {}
    let document
    try {
      document = JSON.parse(raw.toString('utf8'))
    } catch {
      throw corruptStore()
    }
    if (!isPlainObject(document)) throw corruptStore()
    for (const [generationId, source] of Object.entries(document)) {
      if (!GENERATION_ID_PATTERN.test(generationId) || !isPlainObject(source)) throw corruptStore()
    }
    return document
  }

  const readGeneration = async (entryId, generationId) => {
    const directory = generationDirectory(entryId, generationId)
    const manifestRaw = await readFileIfExists(join(directory, MANIFEST_FILE))
    if (manifestRaw === undefined) {
      throw new DesktopBotsError('The Bot template generation was not found.', 404, 'bot_template_not_found')
    }
    let rawManifest
    try {
      rawManifest = JSON.parse(manifestRaw.toString('utf8'))
    } catch {
      throw corruptStore()
    }
    const manifest = parseBotManifest(rawManifest)
    const files = await readTree(directory)
    const sources = await readSources(entryId)
    const source = Object.hasOwn(sources, generationId) ? sources[generationId] : undefined
    return {
      manifest,
      files,
      generationId,
      ...(source !== undefined ? { source } : {})
    }
  }

  const installTemplate = async ({ entryId, manifest, files, source, sha256 } = {}) => {
    validateEntryId(entryId)
    const normalized = parseBotManifest(manifest)
    if (typeof sha256 !== 'string' || !SHA256_PATTERN.test(sha256)) {
      throw new BotPackageError('Bot package sha256 is invalid.', 400, 'bot_package_invalid')
    }
    if (!isPlainObject(files)) {
      throw new BotPackageError('Bot template files must be an object.', 400, 'bot_template_invalid_path')
    }
    const prepared = []
    for (const [rawPath, value] of Object.entries(files)) {
      if (rawPath === MANIFEST_FILE) continue
      const parts = validateTemplatePath(rawPath)
      prepared.push({ parts, content: toBufferContent(value, rawPath) })
    }
    const generationId = `${normalized.version}-${sha256.slice(0, 12)}`
    validateGenerationId(generationId)
    const entryDir = entryDirectory(entryId)
    const generationsDir = join(entryDir, 'generations')
    const finalDir = join(generationsDir, generationId)
    const stagingDir = join(generationsDir, `.staging-${randomUUID()}`)

    return enqueue(async () => {
      await mkdir(generationsDir, { recursive: true, mode: 0o700 })
      let staged = false
      try {
        await mkdir(stagingDir, { mode: 0o700 })
        staged = true
        await writeFile(
          join(stagingDir, MANIFEST_FILE),
          `${JSON.stringify(normalized, null, 2)}\n`,
          { encoding: 'utf8', mode: 0o600 }
        )
        for (const file of prepared) {
          const target = join(stagingDir, ...file.parts)
          await mkdir(join(target, '..'), { recursive: true, mode: 0o700 })
          await writeFile(target, file.content, { mode: 0o600 })
        }
        try {
          await rename(stagingDir, finalDir)
          staged = false
        } catch (error) {
          if (error?.code === 'EEXIST' || error?.code === 'ENOTEMPTY') {
            // Generations are immutable; keep the existing copy for the same id.
            staged = true
          } else {
            throw error
          }
        }
        if (source !== undefined) {
          const sources = await readSources(entryId)
          if (!Object.hasOwn(sources, generationId)) {
            await writeJsonAtomic(sourcesPath(entryId), { ...sources, [generationId]: source })
          }
        }
        const current = await readCurrentDocument(entryId)
        let next
        if (current && current.generationId === generationId) {
          next = current
        } else {
          const history = current
            ? [...current.history, current.generationId].filter(id => id !== generationId)
            : []
          next = {
            version: 1,
            generationId,
            ...(history.length > 0 ? { previousGenerationId: history[history.length - 1] } : {}),
            history
          }
        }
        if (!current || next !== current) await writeJsonAtomic(currentPath(entryId), next)
        return {
          generationId,
          generation: {
            generationId,
            manifest: normalized,
            files,
            ...(source !== undefined ? { source } : {})
          }
        }
      } finally {
        if (staged) await rm(stagingDir, { recursive: true, force: true }).catch(() => { /* Best effort. */ })
      }
    })
  }

  const switchToPrevious = async entryId => {
    validateEntryId(entryId)
    return enqueue(async () => {
      const current = await readCurrentDocument(entryId)
      if (!current || current.history.length === 0) {
        throw new DesktopBotsError('No previous Bot template generation is available.', 400, 'bot_no_previous_template')
      }
      const target = current.history[current.history.length - 1]
      const generation = await readGeneration(entryId, target)
      const history = [...current.history.slice(0, -1), current.generationId]
      const next = {
        version: 1,
        generationId: target,
        previousGenerationId: current.generationId,
        history
      }
      await writeJsonAtomic(currentPath(entryId), next)
      return {
        generationId: target,
        manifest: generation.manifest,
        files: generation.files,
        ...(generation.source !== undefined ? { source: generation.source } : {})
      }
    })
  }

  const current = async entryId => readCurrentDocument(entryId)

  const previous = async entryId => {
    const document = await readCurrentDocument(entryId)
    if (!document || document.previousGenerationId === undefined) return null
    return { generationId: document.previousGenerationId }
  }

  const listTemplates = async () => {
    const results = []
    const walk = async (directory, entryId) => {
      let entries
      try {
        entries = await readdir(directory, { withFileTypes: true })
      } catch (error) {
        if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return
        throw error
      }
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue
        const full = join(directory, entry.name)
        const candidateId = entryId ? `${entryId}/${entry.name}` : entry.name
        const hasCurrent = (await readFileIfExists(join(full, CURRENT_FILE))) !== undefined
        const hasGenerations = await isDirectory(join(full, 'generations'))
        if (hasCurrent || hasGenerations) {
          const document = await readCurrentDocument(candidateId)
          let generations = []
          try {
            const generationEntries = await readdir(join(full, 'generations'), { withFileTypes: true })
            generations = generationEntries
              .filter(item => item.isDirectory() && !item.name.startsWith('.'))
              .map(item => item.name)
              .sort()
          } catch (error) {
            if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') throw error
          }
          results.push({
            entryId: candidateId,
            current: document ? document.generationId : null,
            previous: document?.previousGenerationId ?? null,
            generations
          })
        } else {
          await walk(full, candidateId)
        }
      }
    }
    await walk(templatesRoot, '')
    results.sort((left, right) => left.entryId.localeCompare(right.entryId))
    return results
  }

  return {
    listTemplates,
    current,
    previous,
    readGeneration,
    installTemplate,
    switchToPrevious
  }
}