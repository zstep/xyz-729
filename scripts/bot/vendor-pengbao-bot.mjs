/**
 * Vendor the host-only `ds-bot` runtime from a local pengbao-bot checkout.
 *
 * Produces a sanitized tarball (no client surface), a pnpm lockfile pinning the
 * 16 runtime dependencies, and `pengbao-bot.lock.json` with the exact commit,
 * version and SHA-256 digests the desktop build verifies before installing.
 *
 * The package content is always exported from the requested git commit, never
 * from uncommitted working-tree changes.
 */
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, statSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { create as createTar, extract as extractTar } from 'tar'
import { validateHostOnlyBotPackage } from '../../build/bot-runtime-validation.mjs'

export const HOST_COPY = [
  'index.js',
  'plugin.js',
  'link.js',
  'code-mode.js',
  'web-fetch.js',
  'web-search.js',
  'src/host',
  'src/shared',
  'src/deep-view',
  'src/office',
  'assets',
  'pengbao',
  'LICENSE'
]

/**
 * Paths that belong to the DS Bot browser/client surface and must never ship.
 * `link.js` is a Node-side bundle used by the host (phone link), so it stays.
 */
const FORBIDDEN_SURFACE = ['client.js', 'office.js', 'src/client', 'test', 'dev']

/** Static relative imports/requires whose target must exist inside the package. */
const RELATIVE_IMPORT = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"](\.\.?\/[^'"]+)['"]/gu

const SOURCE_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/u
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const COMMIT_PATTERN = /^[0-9a-f]{40}$/u
const REF_PATTERN = /^[0-9a-f]{7,40}$/u
const PNPM_RUNTIME_ARGS = [
  'install',
  '--prod',
  '--ignore-scripts',
  '--config.auto-install-peers=false',
  '--node-linker=hoisted'
]
const DIRTY_SCOPE = ['ds-bot', 'NOTICE', 'README.md']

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

async function copyNotices(notices, packageDir) {
  let entries
  if (typeof notices === 'string') {
    entries = {
      NOTICE: join(notices, 'NOTICE'),
      'README.md': join(notices, 'README.md')
    }
  } else if (notices && typeof notices === 'object' && !Array.isArray(notices)) {
    entries = notices
  } else {
    throw new Error('sanitizeHostPackage requires `notices` (a pengbao-bot root or a destination-to-source map)')
  }
  for (const [name, sourcePath] of Object.entries(entries)) {
    if (typeof sourcePath !== 'string' || sourcePath === '') {
      throw new Error(`Notice entry ${name} needs a source path`)
    }
    const destination = resolve(packageDir, name)
    if (!isPathInside(resolve(packageDir), destination)) {
      throw new Error(`Notice entry ${name} escapes the package directory`)
    }
    if (!existsSync(sourcePath)) {
      throw new Error(`Missing notice file ${name}: ${sourcePath}`)
    }
    await mkdir(dirname(destination), { recursive: true })
    await cp(sourcePath, destination)
  }
}

/**
 * Resolve every static relative import in the copied host files and require
 * the target to exist inside the sanitized package. A drift such as a host
 * module importing an excluded `office.js` or a file missing from HOST_COPY
 * fails vendoring instead of producing a package that breaks at boot.
 */
async function validateHostImports(packageDir) {
  const packageRoot = resolve(packageDir)
  const files = await listFiles(packageRoot)
  for (const file of files) {
    if (!SOURCE_EXTENSIONS.test(file)) continue
    const absoluteFile = join(packageRoot, file)
    const content = await readFile(absoluteFile, 'utf8')
    for (const match of content.matchAll(RELATIVE_IMPORT)) {
      const specifier = match[1]
      const line = content.slice(0, match.index).split('\n').length
      const specifierPath = specifier.split(/[?#]/u)[0]
      const target = resolve(dirname(absoluteFile), specifierPath)
      if (!isPathInside(packageRoot, target)) {
        throw new Error(
          `Host file ${file}:${line} imports ${specifier}, which escapes the sanitized package`
        )
      }
      const targetRelative = toPosixPath(relative(packageRoot, target))
      const excluded = FORBIDDEN_SURFACE.find(
        entry => targetRelative === entry || targetRelative.startsWith(`${entry}/`)
      )
      if (excluded !== undefined) {
        throw new Error(
          `Host file ${file}:${line} imports excluded ds-bot surface path ${specifier} (${targetRelative})`
        )
      }
      const candidates = [target]
      if (!/\.[^/]+$/u.test(target)) {
        candidates.push(
          `${target}.js`,
          `${target}.mjs`,
          `${target}.cjs`,
          `${target}.json`,
          join(target, 'index.js')
        )
      }
      if (!candidates.some(candidate => isPathInside(packageRoot, candidate) && isFile(candidate))) {
        throw new Error(
          `Host file ${file}:${line} imports missing relative module ${specifier}; add it to HOST_COPY or remove the import`
        )
      }
    }
  }
}

/**
 * Copy the host-only subset of a ds-bot package into `<outDir>/package`, strip
 * the client declarations from its manifest, reject host imports that leave
 * the package or target excluded/missing files, and pack the result as
 * `pengbao-bot-host-<version>.tgz`.
 *
 * @param {{ sourceDir: string, outDir: string, notices: string | Record<string, string> }} options
 * @returns {Promise<{ version: string, sha256: string, files: string[] }>}
 */
export async function sanitizeHostPackage({ sourceDir, outDir, notices }) {
  if (typeof sourceDir !== 'string' || sourceDir === '') throw new Error('sourceDir is required')
  if (typeof outDir !== 'string' || outDir === '') throw new Error('outDir is required')

  for (const forbidden of FORBIDDEN_SURFACE) {
    if (HOST_COPY.includes(forbidden) || HOST_COPY.some(entry => entry.startsWith(`${forbidden}/`))) {
      throw new Error(`HOST_COPY must not include the client surface path ${forbidden}`)
    }
  }

  const source = resolve(sourceDir)
  const destinationRoot = resolve(outDir)
  const packageDir = join(destinationRoot, 'package')
  await rm(packageDir, { recursive: true, force: true })
  await mkdir(packageDir, { recursive: true })

  const manifestSource = join(source, 'package.json')
  if (!existsSync(manifestSource)) {
    throw new Error(`Missing ds-bot package.json: ${manifestSource}`)
  }
  const manifest = JSON.parse(await readFile(manifestSource, 'utf8'))
  if (manifest?.name !== 'ds-bot') {
    throw new Error(`Expected ds-bot package, got name ${JSON.stringify(manifest?.name)}`)
  }
  if (typeof manifest.version !== 'string' || !VERSION_PATTERN.test(manifest.version)) {
    throw new Error(`Invalid ds-bot version: ${JSON.stringify(manifest.version)}`)
  }

  for (const entry of HOST_COPY) {
    const from = join(source, entry)
    if (!existsSync(from)) {
      throw new Error(`Expected ds-bot host path is missing: ${entry}`)
    }
    const to = join(packageDir, entry)
    await mkdir(dirname(to), { recursive: true })
    await cp(from, to, { recursive: true, dereference: true })
  }

  await copyNotices(notices, packageDir)

  if (manifest.dsh && typeof manifest.dsh === 'object') {
    delete manifest.dsh.client
  }
  if (manifest.exports && typeof manifest.exports === 'object') {
    delete manifest.exports['./client']
  }
  await writeFile(join(packageDir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  for (const forbidden of FORBIDDEN_SURFACE) {
    if (existsSync(join(packageDir, forbidden))) {
      throw new Error(`Sanitized host package still contains client surface path ${forbidden}`)
    }
  }
  await validateHostImports(packageDir)
  for (const required of ['LICENSE', 'NOTICE']) {
    if (!existsSync(join(packageDir, required))) {
      throw new Error(`Sanitized host package is missing ${required}`)
    }
  }
  validateHostOnlyBotPackage(packageDir)

  const version = manifest.version
  const tarballName = `pengbao-bot-host-${version}.tgz`
  const tarballPath = join(destinationRoot, tarballName)
  await rm(tarballPath, { force: true })
  const files = (await listFiles(packageDir)).sort()
  // node-tar 7 has no `sort` option (and expands directory arguments in
  // directory order), so pass every file explicitly in sorted order to keep
  // the archive byte-for-byte reproducible. `sort: 'path'` is kept for
  // forward compatibility if the bundled tar gains the option.
  await createTar({
    cwd: destinationRoot,
    file: tarballPath,
    gzip: { level: 9 },
    portable: true,
    noMtime: true,
    sort: 'path'
  }, files.map(file => `package/${file}`))

  const tarball = await readFile(tarballPath)
  const sha256 = sha256Hex(tarball)
  return { version, sha256, files }
}

function runPnpm({ root, cwd, args }) {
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

function git(sourceDir, args) {
  return execFileSync('git', ['-C', sourceDir, ...args], { encoding: 'utf8' })
}

/**
 * Reject an uncommitted pengbao-bot working tree unless `allowDirty` is set.
 * The dirty check covers everything the vendored package can take from the
 * source: `ds-bot/`, root `NOTICE` and root `README.md`.
 *
 * @param {string} sourceDir pengbao-bot checkout.
 * @param {{ allowDirty?: boolean }} [options]
 */
export function assertSourceClean(sourceDir, { allowDirty = false } = {}) {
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
    `[bot:vendor] warning: pengbao-bot worktree is dirty; vendoring committed --ref content only:\n${status}`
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
 * Export `ds-bot`, `NOTICE` and `README.md` from an exact git commit into
 * `destination`, ignoring any uncommitted or newer working-tree content.
 *
 * @param {{ sourceDir: string, ref: string, destination: string }} options
 * @returns {Promise<{ commit: string, root: string }>}
 */
export async function materializeGitSource({ sourceDir, ref, destination }) {
  const source = resolve(sourceDir)
  const commit = resolveSourceCommit(source, ref)
  const root = resolve(destination)
  await mkdir(root, { recursive: true })
  const archivePath = join(root, '.source.tar')
  try {
    execFileSync('git', [
      '-C', source,
      'archive',
      '--format=tar',
      '-o', archivePath,
      commit,
      '--',
      ...DIRTY_SCOPE
    ], { encoding: 'utf8' })
    await extractTar({ file: archivePath, cwd: root, strict: true, preservePaths: false })
  } finally {
    await rm(archivePath, { force: true })
  }
  for (const required of ['ds-bot/package.json', 'NOTICE', 'README.md']) {
    if (!existsSync(join(root, required))) {
      throw new Error(`pengbao-bot commit ${commit} is missing ${required}`)
    }
  }
  return { commit, root }
}

/**
 * Remove older `pengbao-bot-host-<version>.tgz` archives from the vendored
 * directory after a version bump.
 *
 * @param {string} vendorDir directory holding the vendored tarballs.
 * @param {string} keepName tarball file name to keep.
 * @returns {Promise<string[]>} removed file names.
 */
export async function pruneStaleBotTarballs(vendorDir, keepName) {
  const entries = await readdir(vendorDir, { withFileTypes: true })
  const removed = []
  for (const entry of entries) {
    if (!entry.isFile() || entry.name === keepName) continue
    if (!/^pengbao-bot-host-.+\.tgz$/u.test(entry.name)) continue
    await rm(join(vendorDir, entry.name), { force: true })
    removed.push(entry.name)
  }
  return removed.sort()
}

function parseCliArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--allow-dirty') {
      options.allowDirty = true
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
  const { source, ref, root = process.cwd(), allowDirty = false } = parseCliArgs(argv)
  if (typeof source !== 'string' || source === '') {
    throw new Error(
      'Usage: node scripts/bot/vendor-pengbao-bot.mjs --source <pengbao-bot dir> --ref <prod commit> [--allow-dirty]'
    )
  }
  if (typeof ref !== 'string' || !REF_PATTERN.test(ref)) {
    throw new Error('--ref must be a 7-40 character lowercase hex commit id')
  }
  const sourceDir = resolve(source)
  const repoRoot = resolve(root)
  assertSourceClean(sourceDir, { allowDirty })

  const workspace = await mkdtemp(join(tmpdir(), 'pengbao-bot-vendor-'))
  try {
    const materialized = await materializeGitSource({
      sourceDir,
      ref,
      destination: join(workspace, 'source')
    })
    const { commit } = materialized
    const stageDir = join(workspace, 'stage')
    const sanitized = await sanitizeHostPackage({
      sourceDir: join(materialized.root, 'ds-bot'),
      outDir: stageDir,
      notices: {
        NOTICE: join(materialized.root, 'NOTICE'),
        'README.md': join(materialized.root, 'README.md')
      }
    })
    const { version } = sanitized
    const tarballName = `pengbao-bot-host-${version}.tgz`

    // Generate the lockfile in a throwaway layout that mirrors the repository's
    // build workspace, so the recorded `file:` specifier stays relative and the
    // frozen install works from any checkout path.
    const lockRoot = join(workspace, 'repo')
    const lockVendorDir = join(lockRoot, 'vendor', 'pengbao-bot')
    const lockWorkDir = join(lockRoot, '.build', 'pengbao-bot', 'work')
    await mkdir(lockVendorDir, { recursive: true })
    await mkdir(lockWorkDir, { recursive: true })
    await cp(join(stageDir, tarballName), join(lockVendorDir, tarballName))
    const specifier = `file:${toPosixPath(relative(lockWorkDir, join(lockVendorDir, tarballName)))}`
    await writeFile(join(lockWorkDir, 'package.json'), `${JSON.stringify({
      name: 'pengbao-bot-work',
      private: true,
      dependencies: { 'ds-bot': specifier }
    }, null, 2)}\n`)
    await runPnpm({
      root: repoRoot,
      cwd: lockWorkDir,
      args: [...PNPM_RUNTIME_ARGS, '--lockfile-only']
    })
    const lockfile = await readFile(join(lockWorkDir, 'pnpm-lock.yaml'), 'utf8')

    const vendorDir = join(repoRoot, 'vendor', 'pengbao-bot')
    await mkdir(vendorDir, { recursive: true })
    const tarballPath = join(vendorDir, tarballName)
    const lockfilePath = join(vendorDir, 'pnpm-lock.yaml')
    await cp(join(stageDir, tarballName), tarballPath)
    await writeFile(lockfilePath, lockfile)
    const removed = await pruneStaleBotTarballs(vendorDir, tarballName)

    const lock = {
      pluginName: 'ds-bot',
      version,
      ref: commit,
      tarball: `vendor/pengbao-bot/${tarballName}`,
      sha256: sha256Hex(await readFile(tarballPath)),
      lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
      lockfileSha256: sha256Hex(lockfile)
    }
    await writeFile(join(repoRoot, 'pengbao-bot.lock.json'), `${JSON.stringify(lock, null, 2)}\n`)
    console.log(`[bot:vendor] ds-bot ${version} from ${commit}`)
    console.log(`[bot:vendor] tarball: ${lock.tarball} sha256=${lock.sha256}`)
    console.log(`[bot:vendor] lockfile: ${lock.lockfile} sha256=${lock.lockfileSha256}`)
    if (removed.length > 0) {
      console.log(`[bot:vendor] removed stale tarballs: ${removed.join(', ')}`)
    }
    console.log(`[bot:vendor] wrote pengbao-bot.lock.json (${sanitized.files.length} package files)`)
  } finally {
    await rm(workspace, { recursive: true, force: true })
  }
}

const isMain = process.argv[1] !== undefined
  && pathToFileURL(resolve(process.argv[1])).href === import.meta.url
if (isMain) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`[bot:vendor] ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
}