/**
 * Verify the vendored DS-Bot UI plugin and prepare the files desktop loads.
 *
 * Unpacks `vendor/pengbao-bot/pengbao-bot-ui-<version>.tgz` into
 * `.build/pengbao-bot/ui/` (shipped as Resources/pengbao-bot/ui) and copies the
 * validated client bundle into `packages/pengbao-desktop-bot-ui/client.js`
 * atomically. The upstream manifest, LICENSE and NOTICE travel unchanged.
 */
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extract as extractTar } from 'tar'
import {
  BOT_UI_ARTIFACT,
  BOT_UI_LOCK_PLUGIN_NAME,
  BOT_UI_MANIFEST,
  BOT_UI_NOTICES,
  assertBotUiDirectory,
  validateBotUiLock
} from '../../build/bot-runtime-validation.mjs'

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const COMMIT_PATTERN = /^[0-9a-f]{40}$/u
const SHA256_PATTERN = /^[0-9a-f]{64}$/u
const ALLOWED_PACKAGE_FILES = new Set([BOT_UI_ARTIFACT, BOT_UI_MANIFEST, ...BOT_UI_NOTICES, 'README.md'])
const PUBLIC_FILES = [BOT_UI_ARTIFACT, BOT_UI_MANIFEST, ...BOT_UI_NOTICES]

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

function isPathInside(parent, candidate) {
  const nested = relative(parent, candidate)
  return nested === '' || (!nested.startsWith('..') && !nested.startsWith(sep))
}

async function hashFile(path, label) {
  let data
  try {
    data = await readFile(path)
  } catch (error) {
    throw new Error(`Missing vendored ${label}: ${path}`, { cause: error })
  }
  return sha256Hex(data)
}

function parseJsonFile(raw, label, path) {
  try {
    return JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid JSON in ${label}: ${path}`, { cause: error })
  }
}

/**
 * Read `pengbao-bot-ui.lock.json`, verify the shape, cross-check it against
 * `pengbao-bot.lock.json` (matching version; UI ref equal to host ref or with
 * `hostRef` naming the host lock ref) and verify the vendored tarball digest.
 *
 * @param {{ root?: string }} [options]
 * @returns {Promise<{ lock: object, hostLock: object, tarballPath: string }>}
 */
export async function verifyVendoredBotUiLock({ root = process.cwd() } = {}) {
  const repoRoot = resolve(root)
  const lockPath = join(repoRoot, 'pengbao-bot-ui.lock.json')
  let raw
  try {
    raw = await readFile(lockPath, 'utf8')
  } catch (error) {
    throw new Error(`Missing pengbao-bot-ui.lock.json: ${lockPath}`, { cause: error })
  }
  const lock = parseJsonFile(raw, 'pengbao-bot-ui.lock.json', lockPath)
  validateBotUiLock(lock)

  const hostLockPath = join(repoRoot, 'pengbao-bot.lock.json')
  let hostRaw
  try {
    hostRaw = await readFile(hostLockPath, 'utf8')
  } catch (error) {
    throw new Error(`Missing pengbao-bot.lock.json: ${hostLockPath}`, { cause: error })
  }
  const hostLock = parseJsonFile(hostRaw, 'pengbao-bot.lock.json', hostLockPath)
  if (hostLock?.pluginName !== 'ds-bot') {
    throw new Error(`Expected pengbao-bot.lock.json pluginName "ds-bot", got ${JSON.stringify(hostLock?.pluginName)}`)
  }
  if (typeof hostLock.version !== 'string' || !VERSION_PATTERN.test(hostLock.version)) {
    throw new Error(`pengbao-bot.lock.json version is invalid: ${JSON.stringify(hostLock.version)}`)
  }
  if (typeof hostLock.ref !== 'string' || !COMMIT_PATTERN.test(hostLock.ref)) {
    throw new Error(`pengbao-bot.lock.json ref must be a 40-character lowercase hex commit: ${JSON.stringify(hostLock.ref)}`)
  }
  validateBotUiLock(lock, { hostLock })

  if (lock.pluginName !== BOT_UI_LOCK_PLUGIN_NAME) {
    throw new Error(`Expected UI lock pluginName ${JSON.stringify(BOT_UI_LOCK_PLUGIN_NAME)}`)
  }
  if (isAbsolute(lock.tarball)) {
    throw new Error('pengbao-bot-ui.lock.json tarball must be repository-relative')
  }
  const tarballPath = resolve(repoRoot, lock.tarball)
  if (!isPathInside(repoRoot, tarballPath)) {
    throw new Error('pengbao-bot-ui.lock.json tarball must stay inside the repository')
  }
  const tarballSha256 = await hashFile(tarballPath, 'bot UI tarball')
  if (tarballSha256 !== lock.sha256) {
    throw new Error(`Vendored bot UI tarball sha256 mismatch: expected ${lock.sha256}, got ${tarballSha256}`)
  }
  return { lock, hostLock, tarballPath }
}

async function listExtractedFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const relativePath = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    const absolutePath = join(directory, entry.name)
    if (entry.isDirectory()) files.push(...await listExtractedFiles(absolutePath, relativePath))
    else if (entry.isFile()) files.push(relativePath)
    else throw new Error(`Vendored bot UI tarball contains a non-regular entry: ${relativePath}`)
  }
  return files
}

/**
 * Unpack, validate and publish the vendored UI plugin.
 *
 * @param {{ root?: string, outDir?: string, clientPath?: string }} [options]
 * @returns {Promise<{ pluginName: string, version: string, artifactSha256: string, bytes: number, uiDir: string, clientPath: string }>}
 */
export async function assembleBotUi({
  root = process.cwd(),
  outDir,
  clientPath
} = {}) {
  const repoRoot = resolve(root)
  const uiDir = resolve(outDir ?? join(repoRoot, '.build', 'pengbao-bot', 'ui'))
  const clientTarget = resolve(clientPath ?? join(repoRoot, 'packages', 'pengbao-desktop-bot-ui', 'client.js'))
  const { lock, tarballPath } = await verifyVendoredBotUiLock({ root: repoRoot })

  const buildRoot = join(repoRoot, '.build', 'pengbao-bot')
  await mkdir(buildRoot, { recursive: true })
  const workDir = await mkdtemp(join(buildRoot, 'ui-work-'))
  try {
    await extractTar({ file: tarballPath, cwd: workDir, strict: true, preservePaths: false })
    const packageDir = join(workDir, 'package')
    const files = await listExtractedFiles(packageDir)
    for (const file of files) {
      if (!ALLOWED_PACKAGE_FILES.has(file)) {
        throw new Error(`Vendored bot UI tarball contains unexpected file: ${file}`)
      }
    }
    for (const required of PUBLIC_FILES) {
      if (!files.includes(required)) {
        throw new Error(`Vendored bot UI tarball is missing ${required}`)
      }
    }
    const validated = assertBotUiDirectory(packageDir, lock)

    // Clear first so a stale manifest or notice cannot survive a bad unpack.
    await rm(uiDir, { recursive: true, force: true })
    await mkdir(uiDir, { recursive: true })
    for (const file of [...PUBLIC_FILES, ...(files.includes('README.md') ? ['README.md'] : [])]) {
      await cp(join(packageDir, file), join(uiDir, file))
    }
    assertBotUiDirectory(uiDir, lock)

    await mkdir(dirname(clientTarget), { recursive: true })
    const temporary = `${clientTarget}.tmp-${process.pid}`
    try {
      await writeFile(temporary, await readFile(join(packageDir, BOT_UI_ARTIFACT)))
      await rename(temporary, clientTarget)
    } finally {
      await rm(temporary, { force: true })
    }
    return {
      pluginName: validated.pluginName,
      version: validated.version,
      artifactSha256: validated.artifactSha256,
      bytes: validated.bytes,
      uiDir,
      clientPath: clientTarget
    }
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

async function main() {
  const summary = await assembleBotUi()
  console.log(`[bot:ui:prepare] ui: ${summary.uiDir}`)
  console.log(`[bot:ui:prepare] client: ${summary.clientPath}`)
  console.log(`[bot:ui:prepare] ${summary.pluginName} ${summary.version} sha256=${summary.artifactSha256} (${summary.bytes} bytes)`)
}

const isMain = process.argv[1] !== undefined
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main().catch(error => {
    console.error(`[bot:ui:prepare] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
