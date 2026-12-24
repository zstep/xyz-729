/**
 * Vendor the single-file DS-Bot UI client plugin from a local pengbao-bot
 * checkout.
 *
 * `pengbao-bot/pengbao-ui/dist/` is committed to the pengbao-bot repository and
 * contains only the built `pengbao-bot-ui-client.js` plus `manifest.json`. This
 * script exports exactly that directory (never `ds-bot/src/client` sources)
 * together with the upstream DS-Bot `LICENSE`/`NOTICE`/`README.md`, validates
 * the wrapper/id/forbidden markers/sha256, packs a byte-reproducible tarball
 * and writes `pengbao-bot-ui.lock.json`.
 *
 * The UI artifact may live on a commit newer than the host-only `ds-bot`
 * runtime pinned in `pengbao-bot.lock.json`. When the refs differ the UI lock
 * records the matching host revision as `hostRef` (checked to be an ancestor of
 * the UI ref); versions must always match.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { create as createTar, extract as extractTar } from 'tar'
import {
  BOT_UI_ARTIFACT,
  BOT_UI_MANIFEST,
  BOT_UI_NOTICES,
  validateBotUiClientSource,
  validateBotUiLock,
  validateBotUiManifest
} from '../../build/bot-runtime-validation.mjs'

const SOURCE_PATHS = ['pengbao-ui/dist', 'ds-bot/LICENSE', 'NOTICE', 'README.md']
const REQUIRED_SOURCE_PATHS = ['pengbao-ui/dist', 'ds-bot/LICENSE', 'NOTICE']
const DIRTY_SCOPE = ['pengbao-ui/dist', 'NOTICE', 'README.md']
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const COMMIT_PATTERN = /^[0-9a-f]{40}$/u
const REF_PATTERN = /^[0-9a-f]{7,40}$/u
const OPTIONAL_SOURCE_FILES = ['README.md']

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

function isFile(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

async function listFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const relativePath = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    const absolutePath = join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...await listFiles(absolutePath, relativePath))
    } else {
      files.push(relativePath)
    }
  }
  return files
}

function git(sourceDir, args) {
  return execFileSync('git', ['-C', sourceDir, ...args], { encoding: 'utf8' })
}

function gitSucceeds(sourceDir, args) {
  try {
    execFileSync('git', ['-C', sourceDir, ...args], { encoding: 'utf8', stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

/**
 * Reject an uncommitted pengbao-bot working tree inside the paths the UI
 * vendor exports: `pengbao-ui/dist`, root `NOTICE` and root `README.md`.
 * `ds-bot/src/client` is intentionally outside the dirty scope so UI-only work
 * in progress does not need to be committed to vendor a committed dist.
 *
 * @param {string} sourceDir pengbao-bot checkout.
 * @param {{ allowDirty?: boolean }} [options]
 */
export function assertUiSourceClean(sourceDir, { allowDirty = false } = {}) {
  const source = resolve(sourceDir)
  const status = git(source, ['status', '--porcelain', '--', ...DIRTY_SCOPE]).trim()
  if (status === '') return
  if (!allowDirty) {
    throw new Error(
      `pengbao-bot source has uncommitted changes in ${DIRTY_SCOPE.join(', ')}:\n${status}\n` +
      'Commit them, or pass --allow-dirty to vendor the committed --ref content anyway'
    )
  }
  console.warn(
    `[bot:ui:vendor] warning: pengbao-bot worktree is dirty; vendoring committed --ref content only:\n${status}`
  )
}

function resolveSourceCommit(sourceDir, ref) {
  if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) {
    throw new Error('--ref must be a 7-40 character lowercase hex commit id')
  }
  let commit
  try {
    commit = git(resolve(sourceDir), ['rev-parse', '--verify', `${ref}^{commit}`]).trim()
  } catch (error) {
    throw new Error(`Cannot resolve pengbao-bot commit ${ref}`, { cause: error })
  }
  if (!COMMIT_PATTERN.test(commit)) {
    throw new Error(`Unexpected commit id for ${ref}: ${JSON.stringify(commit)}`)
  }
  return commit
}

/**
 * Export `pengbao-ui/dist`, `ds-bot/LICENSE`, `NOTICE` and (when present)
 * `README.md` from an exact git commit. `ds-bot/src/client` sources are never
 * exported.
 *
 * @param {{ sourceDir: string, ref: string, destination: string }} options
 * @returns {Promise<{ commit: string, root: string }>}
 */
export async function materializeBotUiGitSource({ sourceDir, ref, destination }) {
  const source = resolve(sourceDir)
  const commit = resolveSourceCommit(source, ref)
  const root = resolve(destination)
  await mkdir(root, { recursive: true })
  for (const required of REQUIRED_SOURCE_PATHS) {
    if (!gitSucceeds(source, ['cat-file', '-e', `${commit}:${required}`])) {
      throw new Error(`pengbao-bot commit ${commit} is missing ${required}`)
    }
  }
  const paths = SOURCE_PATHS.filter(path => gitSucceeds(source, ['cat-file', '-e', `${commit}:${path}`]))
  const archivePath = join(root, '.source.tar')
  try {
    execFileSync('git', [
      '-C', source,
      'archive',
      '--format=tar',
      '-o',
      archivePath,
      commit,
      '--',
      ...paths
    ], { encoding: 'utf8' })
    await extractTar({ file: archivePath, cwd: root, strict: true, preservePaths: false })
  } finally {
    await rm(archivePath, { force: true })
  }
  for (const required of [
    `pengbao-ui/dist/${BOT_UI_MANIFEST}`,
    `pengbao-ui/dist/${BOT_UI_ARTIFACT}`,
    'ds-bot/LICENSE',
    'NOTICE'
  ]) {
    if (!isFile(join(root, required))) {
      throw new Error(`pengbao-bot commit ${commit} is missing ${required}`)
    }
  }
  return { commit, root }
}

/**
 * Validate an exported pengbao-bot UI source tree and pack it as a
 * reproducible `pengbao-bot-ui-<version>.tgz` in `<outDir>`.
 *
 * Tarball layout:
 *   package/pengbao-bot-ui-client.js
 *   package/manifest.json
 *   package/LICENSE
 *   package/NOTICE
 *   package/README.md (when the source commit has one)
 *
 * @param {{ sourceDir: string, outDir: string }} options `sourceDir` is the
 *   materialized pengbao-bot root (containing `pengbao-ui/dist`).
 * @returns {Promise<{ version: string, sha256: string, artifactSha256: string, files: string[] }>}
 */
export async function sanitizeBotUiPackage({ sourceDir, outDir }) {
  if (typeof sourceDir !== 'string' || sourceDir === '') throw new Error('sourceDir is required')
  if (typeof outDir !== 'string' || outDir === '') throw new Error('outDir is required')
  const source = resolve(sourceDir)
  const destinationRoot = resolve(outDir)
  const packageDir = join(destinationRoot, 'package')
  await rm(packageDir, { recursive: true, force: true })
  await mkdir(packageDir, { recursive: true })

  const distDir = join(source, 'pengbao-ui', 'dist')
  const manifestPath = join(distDir, BOT_UI_MANIFEST)
  if (!isFile(manifestPath)) throw new Error(`Missing bot UI manifest: ${manifestPath}`)
  let manifest
  try {
    manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  } catch (error) {
    throw new Error(`Invalid JSON in bot UI manifest: ${manifestPath}`, { cause: error })
  }
  validateBotUiManifest(manifest, 'pengbao-ui/dist/manifest.json')

  const artifactPath = join(distDir, BOT_UI_ARTIFACT)
  if (!isFile(artifactPath)) throw new Error(`Missing bot UI artifact: ${artifactPath}`)
  const artifact = await readFile(artifactPath)
  const validated = validateBotUiClientSource(artifact, {
    expectedBytes: manifest.bytes,
    expectedSha256: manifest.sha256,
    label: `pengbao-ui/dist/${BOT_UI_ARTIFACT}`
  })
  for (const external of validated.externals) {
    if (!manifest.externals.includes(external)) {
      throw new Error(`pengbao-ui/dist/manifest.json does not declare required external ${JSON.stringify(external)}`)
    }
  }

  await cp(artifactPath, join(packageDir, BOT_UI_ARTIFACT))
  await cp(manifestPath, join(packageDir, BOT_UI_MANIFEST))
  const notices = {
    LICENSE: join(source, 'ds-bot', 'LICENSE'),
    NOTICE: join(source, 'NOTICE')
  }
  for (const optional of OPTIONAL_SOURCE_FILES) {
    const candidate = join(source, optional)
    if (isFile(candidate)) notices[optional] = candidate
  }
  for (const [name, path] of Object.entries(notices)) {
    if (!isFile(path)) throw new Error(`Missing bot UI notice file ${name}: ${path}`)
    await cp(path, join(packageDir, name))
  }
  for (const required of [BOT_UI_ARTIFACT, BOT_UI_MANIFEST, ...BOT_UI_NOTICES]) {
    if (!isFile(join(packageDir, required))) {
      throw new Error(`Staged bot UI package is missing ${required}`)
    }
  }

  const version = manifest.version
  const tarballName = `pengbao-bot-ui-${version}.tgz`
  const tarballPath = join(destinationRoot, tarballName)
  await rm(tarballPath, { force: true })
  const files = (await listFiles(packageDir)).sort()
  // Pass every file explicitly in sorted order: node-tar 7 has no `sort`
  // option and directory expansion follows filesystem order, which would make
  // the archive non-reproducible. `sort: 'path'` stays for forward compatibility.
  await createTar({
    cwd: destinationRoot,
    file: tarballPath,
    gzip: { level: 9 },
    portable: true,
    noMtime: true,
    sort: 'path'
  }, files.map(file => `package/${file}`))
  const sha256 = sha256Hex(await readFile(tarballPath))
  return { version, sha256, artifactSha256: validated.sha256, files, tarballName, manifest }
}

/**
 * Remove older `pengbao-bot-ui-<version>.tgz` archives after a version bump.
 *
 * @param {string} vendorDir
 * @param {string} keepName
 * @returns {Promise<string[]>}
 */
export async function pruneStaleBotUiTarballs(vendorDir, keepName) {
  const entries = await readdir(vendorDir, { withFileTypes: true })
  const removed = []
  for (const entry of entries) {
    if (!entry.isFile() || entry.name === keepName) continue
    if (!/^pengbao-bot-ui-.+\.tgz$/u.test(entry.name)) continue
    await rm(join(vendorDir, entry.name), { force: true })
    removed.push(entry.name)
  }
  return removed.sort()
}

function readHostLock(root) {
  const hostLockPath = join(root, 'pengbao-bot.lock.json')
  let raw
  try {
    raw = readFileSync(hostLockPath, 'utf8')
  } catch (error) {
    throw new Error(`Missing host pengbao-bot.lock.json: ${hostLockPath}`, { cause: error })
  }
  let hostLock
  try {
    hostLock = JSON.parse(raw)
  } catch (error) {
    throw new Error(`Invalid JSON in pengbao-bot.lock.json: ${hostLockPath}`, { cause: error })
  }
  if (hostLock?.pluginName !== 'ds-bot') {
    throw new Error(`Expected pengbao-bot.lock.json pluginName "ds-bot", got ${JSON.stringify(hostLock?.pluginName)}`)
  }
  if (typeof hostLock.version !== 'string' || !VERSION_PATTERN.test(hostLock.version)) {
    throw new Error(`pengbao-bot.lock.json version is invalid: ${JSON.stringify(hostLock.version)}`)
  }
  if (typeof hostLock.ref !== 'string' || !COMMIT_PATTERN.test(hostLock.ref)) {
    throw new Error(`pengbao-bot.lock.json ref must be a 40-character lowercase hex commit: ${JSON.stringify(hostLock.ref)}`)
  }
  return hostLock
}

function assertUiRefAtOrAfterHostRef({ sourceDir, ref, hostRef }) {
  if (ref === hostRef) return
  if (!gitSucceeds(sourceDir, ['merge-base', '--is-ancestor', hostRef, ref])) {
    throw new Error(
      `--ref ${ref} must be the host ref ${hostRef} or a descendant of it; ` +
      're-run `npm run bot:vendor` first if the host-only ds-bot runtime moved'
    )
  }
}

function assertManifestSourceRef({ sourceDir, commit, manifest }) {
  const sourceRef = manifest.sourceRef
  if (typeof sourceRef !== 'string' || !COMMIT_PATTERN.test(sourceRef)) {
    throw new Error(
      `pengbao-ui/dist/manifest.json sourceRef ${JSON.stringify(sourceRef)} must be a clean 40-character source commit; ` +
      'rebuild the dist from committed sources with `node pengbao-ui/build.mjs`'
    )
  }
  if (sourceRef !== commit && !gitSucceeds(sourceDir, ['merge-base', '--is-ancestor', sourceRef, commit])) {
    throw new Error(
      `pengbao-ui/dist/manifest.json sourceRef ${sourceRef} is not an ancestor of --ref ${commit}; ` +
      'the dist bundle must be built from a commit contained in the vendored ref'
    )
  }
}

function buildBotUiLock({ version, ref, hostRef, tarball, sha256, artifactSha256 }) {
  return {
    pluginName: 'pengbao-bot-ui',
    version,
    ref,
    hostRef,
    tarball,
    sha256,
    artifact: BOT_UI_ARTIFACT,
    artifactSha256,
    manifest: BOT_UI_MANIFEST
  }
}

/**
 * Vendor the UI plugin into `root` (repository root) and write the lock.
 * With `check: true` the script recomputes the artifact and compares it with
 * the checked-in lock/tarball instead of writing.
 *
 * @param {{ sourceDir: string, ref: string, root?: string, allowDirty?: boolean, check?: boolean }} options
 */
export async function vendorBotUi({
  sourceDir,
  ref,
  root = process.cwd(),
  allowDirty = false,
  check = false
}) {
  if (typeof sourceDir !== 'string' || sourceDir === '') {
    throw new Error('Usage: node scripts/bot/vendor-pengbao-bot-ui.mjs --source <pengbao-bot dir> --ref <commit> [--allow-dirty] [--check]')
  }
  if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) {
    throw new Error('--ref must be a 7-40 character lowercase hex commit id')
  }
  const source = resolve(sourceDir)
  const repoRoot = resolve(root)
  const hostLock = readHostLock(repoRoot)
  assertUiSourceClean(source, { allowDirty })

  const workspace = await mkdtemp(join(tmpdir(), 'pengbao-bot-ui-vendor-'))
  try {
    const materialized = await materializeBotUiGitSource({
      sourceDir: source,
      ref,
      destination: join(workspace, 'source')
    })
    const { commit } = materialized
    assertUiRefAtOrAfterHostRef({ sourceDir: source, ref: commit, hostRef: hostLock.ref })

    const stageDir = join(workspace, 'stage')
    const sanitized = await sanitizeBotUiPackage({
      sourceDir: materialized.root,
      outDir: stageDir
    })
    assertManifestSourceRef({ sourceDir: source, commit, manifest: sanitized.manifest })
    const { version, sha256, artifactSha256 } = sanitized
    if (version !== hostLock.version) {
      throw new Error(
        `Bot UI version ${version} does not match host bot version ${hostLock.version}; ` +
        'bump and re-vendor both artifacts together'
      )
    }
    const tarballName = `pengbao-bot-ui-${version}.tgz`
    const tarballRelative = `vendor/pengbao-bot/${tarballName}`
    const lock = buildBotUiLock({
      version,
      ref: commit,
      hostRef: hostLock.ref,
      tarball: tarballRelative,
      sha256,
      artifactSha256
    })
    validateBotUiLock(lock, { hostLock })

    if (check) {
      const lockPath = join(repoRoot, 'pengbao-bot-ui.lock.json')
      let current
      try {
        current = JSON.parse(await readFile(lockPath, 'utf8'))
      } catch (error) {
        throw new Error(`Cannot read ${lockPath} for --check: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
      }
      validateBotUiLock(current)
      const fields = ['pluginName', 'version', 'ref', 'hostRef', 'tarball', 'sha256', 'artifact', 'artifactSha256', 'manifest']
      for (const field of fields) {
        if (current[field] !== lock[field]) {
          throw new Error(`--check failed: pengbao-bot-ui.lock.json ${field} is ${JSON.stringify(current[field])}, expected ${JSON.stringify(lock[field])}`)
        }
      }
      const tarballPath = join(repoRoot, tarballRelative)
      if (!existsSync(tarballPath)) {
        throw new Error(`--check failed: missing vendored UI tarball ${tarballPath}`)
      }
      const currentSha = sha256Hex(await readFile(tarballPath))
      if (currentSha !== lock.sha256) {
        throw new Error(`--check failed: vendored UI tarball sha256 is ${currentSha}, expected ${lock.sha256}`)
      }
      console.log(`[bot:ui:vendor] up to date: pengbao-bot-ui ${version} from ${commit}`)
      return { check: true, lock }
    }

    const vendorDir = join(repoRoot, 'vendor', 'pengbao-bot')
    await mkdir(vendorDir, { recursive: true })
    const tarballPath = join(vendorDir, tarballName)
    await cp(join(stageDir, tarballName), tarballPath)
    const removed = await pruneStaleBotUiTarballs(vendorDir, tarballName)
    await writeFile(join(repoRoot, 'pengbao-bot-ui.lock.json'), `${JSON.stringify(lock, null, 2)}\n`)
    console.log(`[bot:ui:vendor] pengbao-bot-ui ${version} from ${commit} (host ${hostLock.ref})`)
    console.log(`[bot:ui:vendor] tarball: ${lock.tarball} sha256=${lock.sha256}`)
    console.log(`[bot:ui:vendor] artifact: ${BOT_UI_ARTIFACT} sha256=${lock.artifactSha256}`)
    if (removed.length > 0) {
      console.log(`[bot:ui:vendor] removed stale tarballs: ${removed.join(', ')}`)
    }
    console.log(`[bot:ui:vendor] wrote pengbao-bot-ui.lock.json (${sanitized.files.length} package files)`)
    return { check: false, lock, tarballPath }
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}

function parseCliArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--allow-dirty') {
      options.allowDirty = true
    } else if (argument === '--check') {
      options.check = true
    } else if (argument === '--source' || argument === '--ref' || argument === '--root') {
      const value = argv[index + 1]
      if (value === undefined) throw new Error(`Missing value for ${argument}`)
      options[argument.slice(2)] = value
      index++
    } else if (argument.startsWith('--source=') || argument.startsWith('--ref=') || argument.startsWith('--root=')) {
      const [key, ...rest] = argument.slice(2).split('=')
      options[key] = rest.join('=')
    } else {
      throw new Error(`Unknown argument: ${argument}`)
    }
  }
  return options
}

async function main(argv) {
  const { source, ref, root = process.cwd(), allowDirty = false, check = false } = parseCliArgs(argv)
  await vendorBotUi({ sourceDir: source, ref, root, allowDirty, check })
}

const isMain = process.argv[1] !== undefined
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`[bot:ui:vendor] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}
