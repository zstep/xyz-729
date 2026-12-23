/**
 * Verify the vendored host-only pengbao-bot runtime and assemble the fixed
 * generation the desktop app ships as an extra resource.
 *
 * The generation is `node_modules/ds-bot` plus its pinned runtime
 * dependencies, described by `manifest.json`. Startup validates the same
 * directory with `assertBotGenerationDirectory` before installing it into an
 * account's DSH_HOME.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { extract as extractTar } from 'tar'
import {
  assertBotGenerationDirectory,
  computeBotGenerationDigest
} from '../../build/bot-runtime-validation.mjs'

const LOCK_FIELDS = ['version', 'ref', 'tarball', 'sha256', 'lockfile', 'lockfileSha256']
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const COMMIT_PATTERN = /^[0-9a-f]{40}$/u
const SHA256_PATTERN = /^[0-9a-f]{64}$/u
const PNPM_INSTALL_ARGS = [
  'install',
  '--prod',
  '--frozen-lockfile',
  '--ignore-scripts',
  '--node-linker=hoisted',
  '--config.auto-install-peers=false'
]

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

function toPosixPath(value) {
  return value.split(sep).join('/')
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

/**
 * Read `pengbao-bot.lock.json` and verify the vendored tarball and lockfile
 * exist and still match their recorded SHA-256 digests.
 *
 * @param {{ root?: string }} [options]
 * @returns {Promise<{ lock: object, tarballPath: string, lockfilePath: string }>}
 */
export async function verifyVendoredBotLock({ root = process.cwd() } = {}) {
  const repoRoot = resolve(root)
  const lockPath = join(repoRoot, 'pengbao-bot.lock.json')
  let raw
  try {
    raw = await readFile(lockPath, 'utf8')
  } catch (error) {
    throw new Error(`Missing pengbao-bot.lock.json: ${lockPath}`, { cause: error })
  }
  let lock
  try {
    lock = JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid JSON in pengbao-bot.lock.json: ${lockPath}`, { cause: error })
  }
  if (lock?.pluginName !== 'ds-bot') {
    throw new Error(`Expected pengbao-bot.lock.json pluginName "ds-bot", got ${JSON.stringify(lock?.pluginName)}`)
  }
  for (const field of LOCK_FIELDS) {
    if (typeof lock[field] !== 'string' || lock[field].trim() === '') {
      throw new Error(`pengbao-bot.lock.json is missing ${field}`)
    }
  }
  if (!VERSION_PATTERN.test(lock.version)) {
    throw new Error(`pengbao-bot.lock.json version is invalid: ${JSON.stringify(lock.version)}`)
  }
  if (!COMMIT_PATTERN.test(lock.ref)) {
    throw new Error(`pengbao-bot.lock.json ref must be a 40-character lowercase hex commit: ${JSON.stringify(lock.ref)}`)
  }
  if (!SHA256_PATTERN.test(lock.sha256)) {
    throw new Error(`pengbao-bot.lock.json sha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(lock.sha256)}`)
  }
  if (!SHA256_PATTERN.test(lock.lockfileSha256)) {
    throw new Error(`pengbao-bot.lock.json lockfileSha256 must be a 64-character lowercase hex sha256: ${JSON.stringify(lock.lockfileSha256)}`)
  }
  if (isAbsolute(lock.tarball) || isAbsolute(lock.lockfile)) {
    throw new Error('pengbao-bot.lock.json paths must be repository-relative')
  }
  const tarballPath = resolve(repoRoot, lock.tarball)
  const lockfilePath = resolve(repoRoot, lock.lockfile)
  if (!isPathInside(repoRoot, tarballPath) || !isPathInside(repoRoot, lockfilePath)) {
    throw new Error('pengbao-bot.lock.json paths must stay inside the repository')
  }
  const tarballSha256 = await hashFile(tarballPath, 'bot tarball')
  if (tarballSha256 !== lock.sha256) {
    throw new Error(`Vendored bot tarball sha256 mismatch: expected ${lock.sha256}, got ${tarballSha256}`)
  }
  const lockfileSha256 = await hashFile(lockfilePath, 'bot lockfile')
  if (lockfileSha256 !== lock.lockfileSha256) {
    throw new Error(`Vendored bot lockfile sha256 mismatch: expected ${lock.lockfileSha256}, got ${lockfileSha256}`)
  }
  return { lock, tarballPath, lockfilePath }
}

function defaultRunPnpm({ root, cwd, args }) {
  const pnpmEntry = join(root, 'node_modules', 'pnpm', 'bin', 'pnpm.cjs')
  if (!existsSync(pnpmEntry)) {
    throw new Error(`Repository pnpm entry not found: ${pnpmEntry}`)
  }
  return new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [pnpmEntry, ...args], {
      cwd,
      stdio: 'inherit',
      env: process.env
    })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`pnpm ${args.join(' ')} failed (${signal ?? `exit ${code}`})`))
    })
  })
}

/**
 * Unpack the vendored tarball, install its pinned runtime dependencies and
 * build `<outDir>` with `node_modules` and `manifest.json`.
 *
 * @param {{ root?: string, outDir?: string, runPnpm?: (input: { root: string, cwd: string, args: string[] }) => Promise<void> }} [options]
 * @returns {Promise<{ pluginName: string, version: string, digest: string }>}
 */
export async function assembleBotGeneration({
  root = process.cwd(),
  outDir = join(root, '.build', 'pengbao-bot', 'generation'),
  runPnpm = defaultRunPnpm
} = {}) {
  const repoRoot = resolve(root)
  const generationDir = resolve(outDir)
  const { lock, tarballPath, lockfilePath } = await verifyVendoredBotLock({ root: repoRoot })

  const buildRoot = join(repoRoot, '.build', 'pengbao-bot')
  const workDir = join(buildRoot, 'work')
  await rm(workDir, { recursive: true, force: true })
  try {
    await mkdir(workDir, { recursive: true })
    await extractTar({ file: tarballPath, cwd: workDir, strict: true, preservePaths: false })
    if (!existsSync(join(workDir, 'package', 'package.json'))) {
      throw new Error(`Vendored bot tarball did not unpack a package: ${tarballPath}`)
    }

    // Keep the specifier relative to the build workspace so the committed
    // lockfile matches `--frozen-lockfile` from any checkout absolute path.
    const specifier = `file:${toPosixPath(relative(workDir, tarballPath))}`
    await writeFile(join(workDir, 'package.json'), `${JSON.stringify({
      name: 'pengbao-bot-work',
      private: true,
      dependencies: { 'ds-bot': specifier }
    }, null, 2)}\n`)
    await cp(lockfilePath, join(workDir, 'pnpm-lock.yaml'))

    await runPnpm({ root: repoRoot, cwd: workDir, args: [...PNPM_INSTALL_ARGS] })

    const installedModules = join(workDir, 'node_modules')
    if (!existsSync(join(installedModules, 'ds-bot', 'package.json'))) {
      throw new Error('pnpm install did not produce node_modules/ds-bot for the bot generation')
    }
    // ds-bot's CLI bins are intentionally not vendored, so pnpm's `.bin` links
    // dangle; the Host never spawns them.
    await rm(join(installedModules, '.bin'), { recursive: true, force: true })

    await rm(generationDir, { recursive: true, force: true })
    await mkdir(dirname(generationDir), { recursive: true })
    await cp(installedModules, join(generationDir, 'node_modules'), {
      recursive: true,
      dereference: true
    })

    const manifestBody = {
      pluginName: lock.pluginName,
      version: lock.version,
      ref: lock.ref,
      tarballSha256: lock.sha256,
      lockfileSha256: lock.lockfileSha256
    }
    const manifest = {
      ...manifestBody,
      digest: computeBotGenerationDigest(manifestBody)
    }
    await writeFile(join(generationDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

    return assertBotGenerationDirectory(generationDir)
  } finally {
    // The unpacked work tree duplicates the generation (and must not linger
    // after a failed install); keep only generation/ so electron-builder's
    // extraResources does not ship two copies.
    await rm(workDir, { recursive: true, force: true })
  }
}

async function main() {
  const summary = await assembleBotGeneration()
  const generationDir = join(process.cwd(), '.build', 'pengbao-bot', 'generation')
  console.log(`[bot:prepare] generation: ${generationDir}`)
  console.log(`[bot:prepare] ds-bot ${summary.version} digest=${summary.digest}`)
}

const isMain = process.argv[1] !== undefined
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main().catch(error => {
    console.error(`[bot:prepare] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}