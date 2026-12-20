import { createHash } from 'node:crypto'
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { MAX_PACKAGE_BYTES, resolveInstalledPluginPackage } from './pack.mjs'

const MAX_UNPACKED_BYTES = 64 * 1024 * 1024
const MAX_MANIFEST_BYTES = 1024 * 1024
const DOWNLOAD_TIMEOUT_MS = 120_000
const INSTALLS_FILE = 'market-installs.json'

export class MarketInstallError extends Error {
  constructor(message, status = 400, code, params) {
    super(message)
    this.name = 'MarketInstallError'
    this.status = status
    this.code = code
    this.params = params
  }
}

const fail = (message, status = 400, code, params) => { throw new MarketInstallError(message, status, code, params) }

export function readPackedManifest(tgz) {
  let tar
  try { tar = gunzipSync(tgz, { maxOutputLength: MAX_UNPACKED_BYTES }) } catch { fail('The plugin package is not a valid .tgz file.', 502) }
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every(byte => byte === 0)) break
    const text = (start, length) => header.subarray(start, start + length).toString('utf8').replace(/\0[\s\S]*$/u, '')
    const size = Number.parseInt(text(124, 12).trim() || '0', 8)
    if (!Number.isSafeInteger(size) || size < 0) break
    const prefix = text(345, 155)
    const name = prefix ? `${prefix}/${text(0, 100)}` : text(0, 100)
    const type = text(156, 1)
    if ((type === '0' || type === '') && name.startsWith('package/') && name.split('/').slice(1).join('/') === 'package.json' && !name.includes('..')) {
      if (size > MAX_MANIFEST_BYTES) fail('package.json in the plugin package is too large.', 502)
      try { return JSON.parse(tar.subarray(offset + 512, offset + 512 + size).toString('utf8')) } catch { fail('package.json in the plugin package is not valid JSON.', 502) }
    }
    offset += 512 + Math.ceil(size / 512) * 512
  }
  fail('The plugin package does not contain package/package.json.', 502)
}

export async function resolvePluginInstallTarget(entry, { fetchImpl, marketBaseUrl, temporaryRoot = tmpdir() } = {}) {
  const distribution = entry.distribution
  if (distribution?.type !== 'pengbao') fail('Installing this plugin distribution is not supported.', 502)
  if (typeof marketBaseUrl !== 'string' || marketBaseUrl === '') fail('The Pengbao plugin market is not configured.', 503)
  let base
  try { base = new URL(marketBaseUrl) } catch { fail('The Pengbao plugin market URL is invalid.', 502) }
  if ((base.protocol !== 'https:' && base.protocol !== 'http:') || base.username || base.password) fail('The Pengbao plugin market URL is invalid.', 502)
  let address
  try { address = new URL(distribution.url, base) } catch { fail('The Pengbao plugin download URL is invalid.', 502) }
  if (address.origin !== base.origin || !address.pathname.startsWith(base.pathname) || address.username || address.password) fail('The Pengbao plugin download URL is invalid.', 502)
  if (!/^[a-f0-9]{64}$/.test(distribution.sha256 || '') || !Number.isSafeInteger(distribution.bytes)
    || distribution.bytes <= 0 || distribution.bytes > MAX_PACKAGE_BYTES) {
    fail('The Pengbao plugin index entry has an invalid package checksum.', 502)
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(new DOMException('Download budget exhausted.', 'TimeoutError')), DOWNLOAD_TIMEOUT_MS)
  let bytes
  try {
    const response = await fetchImpl(address.href, { redirect: 'error', signal: controller.signal })
    if (!response.ok) fail(`Downloading the plugin package returned HTTP ${response.status}.`, 502)
    const declared = Number(response.headers.get('content-length'))
    if (Number.isFinite(declared) && declared > MAX_PACKAGE_BYTES) fail('The plugin package is larger than 8 MiB.', 502)
    const reader = response.body?.getReader()
    if (!reader) fail('The plugin package download is empty.', 502)
    const chunks = []
    let length = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.length
      if (length > MAX_PACKAGE_BYTES) fail('The plugin package is larger than 8 MiB.', 502)
      chunks.push(value)
    }
    bytes = Buffer.concat(chunks, length)
  } catch (error) {
    if (error instanceof MarketInstallError) throw error
    fail('Could not download the plugin package.', 502)
  } finally { clearTimeout(timeout) }
  if (bytes.length !== distribution.bytes) fail('The downloaded plugin package size does not match the market entry.', 502)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (digest !== distribution.sha256) fail('The downloaded plugin package does not match the SHA-256 listed in the market.', 502)
  const manifest = readPackedManifest(bytes)
  if (manifest?.name !== distribution.name || manifest?.version !== distribution.version) {
    fail('The plugin package identity does not match the market entry.', 502)
  }
  const directory = await mkdtemp(join(temporaryRoot, 'dsh-team-plugin-'))
  const file = join(directory, 'plugin.tgz')
  await writeFile(file, bytes)
  return { pluginSpec: `file:${file}`, expectedPluginName: distribution.name, expectedVersion: distribution.version, cleanup: () => rm(directory, { recursive: true, force: true }) }
}

export async function fingerprintPluginDirectory(directory) {
  const hash = createHash('sha256')
  const walk = async (relative = '') => {
    const entries = await readdir(join(directory, relative), { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const path = relative ? `${relative}/${entry.name}` : entry.name
      const info = await lstat(join(directory, path))
      if (info.isSymbolicLink()) continue
      if (info.isDirectory()) await walk(path)
      else if (info.isFile()) {
        hash.update(path)
        hash.update('\0')
        hash.update(await readFile(join(directory, path)))
        hash.update('\0')
      }
    }
  }
  await walk()
  return hash.digest('hex')
}

export async function fingerprintInstalledPlugin(pluginName, home) {
  try {
    const resolved = await resolveInstalledPluginPackage(pluginName, home)
    return await fingerprintPluginDirectory(resolved.directory)
  } catch {
    return undefined
  }
}

export function createPluginInstallStore(root) {
  const path = join(root, INSTALLS_FILE)
  let queue = Promise.resolve()
  const read = async () => {
    try {
      const saved = JSON.parse(await readFile(path, 'utf8'))
      return saved?.version === 1 && saved.installs && typeof saved.installs === 'object' ? saved.installs : {}
    } catch (error) {
      if (error?.code === 'ENOENT') return {}
      throw new MarketInstallError('Stored team plugin installs are invalid.', 500)
    }
  }
  const update = change => {
    const task = queue.then(async () => {
      const installs = await read()
      if (!change(installs)) return installs
      await mkdir(root, { recursive: true })
      const temporary = `${path}.${process.pid}.${Date.now()}.tmp`
      await writeFile(temporary, `${JSON.stringify({ version: 1, installs }, null, 2)}\n`)
      await rename(temporary, path)
      return installs
    })
    queue = task.catch(() => {})
    return task
  }
  return {
    read,
    record: (id, install) => update(installs => { installs[id] = install; return true }),
    forget: id => update(installs => {
      if (installs[id] === undefined) return false
      delete installs[id]
      return true
    })
  }
}
