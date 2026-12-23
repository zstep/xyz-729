/**
 * Vendor the host-only `ds-bot` runtime from a local pengbao-bot checkout.
 *
 * Produces a sanitized tarball (no client surface), a pnpm lockfile pinning the
 * 16 runtime dependencies, and `pengbao-bot.lock.json` with the exact commit,
 * version and SHA-256 digests the desktop build verifies before installing.
 */
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { create as createTar } from 'tar'
import { validateHostOnlyBotPackage } from '../../build/bot-runtime-validation.mjs'

export const HOST_COPY = [
  'index.js',
  'plugin.js',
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

/** Paths that belong to the DS Bot browser/client surface and must never ship. */
const FORBIDDEN_SURFACE = ['client.js', 'link.js', 'office.js', 'src/client', 'test', 'dev']

/** Relative imports into the client half of ds-bot that a host module must not keep. */
const CLIENT_IMPORT = /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]\.\.?\/client\//u

const SOURCE_EXTENSIONS = /\.(?:[cm]?[jt]sx?)$/u
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/u
const PNPM_RUNTIME_ARGS = [
  'install',
  '--prod',
  '--ignore-scripts',
  '--config.auto-install-peers=false',
  '--node-linker=hoisted'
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

async function rejectClientImports(packageDir) {
  const files = await listFiles(packageDir)
  for (const file of files) {
    if (!SOURCE_EXTENSIONS.test(file)) continue
    const content = await readFile(join(packageDir, file), 'utf8')
    const match = CLIENT_IMPORT.exec(content)
    if (match !== null) {
      const line = content.slice(0, match.index).split('\n').length
      throw new Error(
        `Host file ${file}:${line} imports the ds-bot client surface (${match[0].trim()}); add an explicit host copy allowlist entry or remove the import`
      )
    }
  }
}

/**
 * Copy the host-only subset of a ds-bot package into `<outDir>/package`, strip
 * the client declarations from its manifest, reject host imports of client
 * files and pack the result as `pengbao-bot-host-<version>.tgz`.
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
  await rejectClientImports(packageDir)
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
  await createTar({
    cwd: destinationRoot,
    file: tarballPath,
    gzip: { level: 9 },
    portable: true,
    noMtime: true
  }, ['package'])

  const tarball = await readFile(tarballPath)
  const sha256 = sha256Hex(tarball)
  const files = (await listFiles(packageDir)).sort()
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

function parseCliArgs(argv) {
  const options = {}
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    if (argument === '--source' || argument === '--ref' || argument === '--root') {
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
  const { source, ref, root = process.cwd() } = parseCliArgs(argv)
  if (typeof source !== 'string' || source === '') {
    throw new Error('Usage: node scripts/bot/vendor-pengbao-bot.mjs --source <pengbao-bot dir> --ref <prod commit>')
  }
  if (typeof ref !== 'string' || !/^[0-9a-f]{7,40}$/u.test(ref)) {
    throw new Error('--ref must be a 7-40 character lowercase hex commit id')
  }
  const sourceDir = resolve(source)
  const repoRoot = resolve(root)
  const head = execFileSync('git', ['-C', sourceDir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (!head.startsWith(ref)) {
    throw new Error(`pengbao-bot HEAD ${head} does not match --ref ${ref}`)
  }
  const dsBotDir = join(sourceDir, 'ds-bot')
  const sourceManifest = JSON.parse(await readFile(join(dsBotDir, 'package.json'), 'utf8'))
  if (sourceManifest?.name !== 'ds-bot' || typeof sourceManifest.version !== 'string') {
    throw new Error('pengbao-bot/ds-bot/package.json must declare name "ds-bot" and a version')
  }
  const dirty = execFileSync('git', ['-C', sourceDir, 'status', '--porcelain', '--', 'ds-bot'], { encoding: 'utf8' }).trim()
  if (dirty !== '') {
    console.warn('[bot:vendor] warning: ds-bot has uncommitted changes; the tarball includes the working tree, not ref ' + head)
  }

  const workspace = await mkdtemp(join(tmpdir(), 'pengbao-bot-vendor-'))
  try {
    const stageDir = join(workspace, 'stage')
    const sanitized = await sanitizeHostPackage({
      sourceDir: dsBotDir,
      outDir: stageDir,
      notices: {
        NOTICE: join(sourceDir, 'NOTICE'),
        'README.md': join(sourceDir, 'README.md')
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

    const lock = {
      pluginName: 'ds-bot',
      version,
      ref: head,
      tarball: `vendor/pengbao-bot/${tarballName}`,
      sha256: sha256Hex(await readFile(tarballPath)),
      lockfile: 'vendor/pengbao-bot/pnpm-lock.yaml',
      lockfileSha256: sha256Hex(lockfile)
    }
    await writeFile(join(repoRoot, 'pengbao-bot.lock.json'), `${JSON.stringify(lock, null, 2)}\n`)
    console.log(`[bot:vendor] ds-bot ${version} from ${head}`)
    console.log(`[bot:vendor] tarball: ${lock.tarball} sha256=${lock.sha256}`)
    console.log(`[bot:vendor] lockfile: ${lock.lockfile} sha256=${lock.lockfileSha256}`)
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