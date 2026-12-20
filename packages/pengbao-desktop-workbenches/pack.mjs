// Resolve an installed workbench package and pack its files into an npm-style
// .tgz for the internal Pengbao workbench market. No dependency on system tar:
// the archive is written with Node's zlib and a small ustar writer.

import { createHash } from 'node:crypto'
import { lstat, readFile, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { MarketInstallError, MAX_PACKAGE_BYTES } from './market-install.mjs'
import { workbenchProfileDirectory } from './runtime-profile.mjs'

const MAX_UNPACKED_BYTES = 64 * 1024 * 1024
const MAX_FILES = 4000
const SAFE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]{1,32})?(?:\+[0-9A-Za-z.-]{1,32})?$/
const IGNORED_DIRECTORIES = new Set(['node_modules', '.git'])
const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db'])

const fail = (message, status = 400) => { throw new MarketInstallError(message, status) }

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if (fallback !== undefined && error?.code === 'ENOENT') return fallback
    throw error
  }
}

/** Find the installed package directory for a workbench without trusting a client path. */
export async function resolveInstalledWorkbenchPackage(pluginName, home = process.env.DSH_HOME || join(homedir(), '.dsh')) {
  if (typeof pluginName !== 'string' || !SAFE_NAME.test(pluginName)) fail('无效的工作台包名')
  const profile = workbenchProfileDirectory(home)
  let candidate = join(profile, 'node_modules', pluginName)
  let sourceSpec
  try {
    const desired = await readJson(join(home, 'profiles', '.generations', 'desired.json'), [])
    if (Array.isArray(desired)) {
      for (const id of desired) {
        if (typeof id !== 'string' || !/^[a-zA-Z0-9._+-]{1,200}$/.test(id)) continue
        const directory = join(home, 'profiles', '.generations', 'live', id)
        try {
          const generation = await readJson(join(directory, 'generation.json'))
          if (generation?.pluginName !== pluginName || typeof generation.sourceSpec !== 'string') continue
          candidate = join(directory, 'node_modules', pluginName)
          sourceSpec = generation.sourceSpec
          break
        } catch { /* Try the next generation. */ }
      }
    }
  } catch { /* Legacy profile without a generation registry. */ }
  const directory = await realpath(candidate).catch(() => undefined)
  if (!directory) fail('找不到已安装的工作台包，请确认它仍然安装在本机。', 404)
  const manifest = await readJson(join(directory, 'package.json')).catch(() => undefined)
  if (!manifest || manifest.name !== pluginName) fail('工作台包信息与当前安装不一致。', 409)
  if (typeof manifest.version !== 'string' || !VERSION.test(manifest.version)) fail('工作台包版本号无效。')
  if (typeof manifest.dsh?.bundle?.patch !== 'string' || !manifest.dsh.bundle.patch
    || manifest.dsh?.client?.platform !== 'web' || !Array.isArray(manifest.dsh.client.inject)
    || !manifest.dsh.client.inject.includes('pengbao-desktop-workbenches')
    || typeof manifest.exports?.['./client'] !== 'string') {
    fail('这个工作台包缺少可分享的 bundle 或 client 入口声明。')
  }
  return { directory, manifest, sourceSpec }
}

function writeString(buffer, offset, length, value) {
  const bytes = Buffer.from(value, 'utf8')
  if (bytes.length > length) throw new Error('Tar field overflow')
  bytes.copy(buffer, offset)
}

function writeOctal(buffer, offset, length, value) {
  const text = value.toString(8).padStart(length - 1, '0')
  if (text.length > length - 1) throw new Error('Tar number overflow')
  buffer.write(text, offset, length - 1, 'ascii')
  buffer[offset + length - 1] = 0
}

function splitName(fullName) {
  if (Buffer.byteLength(fullName) <= 100) return { name: fullName, prefix: '' }
  // ustar prefix/name split at a slash boundary.
  for (let index = fullName.lastIndexOf('/'); index > 0; index = fullName.lastIndexOf('/', index - 1)) {
    const prefix = fullName.slice(0, index)
    const name = fullName.slice(index + 1)
    if (Buffer.byteLength(prefix) <= 155 && Buffer.byteLength(name) <= 100) return { name, prefix }
  }
  return null
}

function header(fullName, size, mode, mtime) {
  const split = splitName(fullName)
  if (!split) throw new Error('Package path is too long for the archive')
  const block = Buffer.alloc(512, 0)
  writeString(block, 0, 100, split.name)
  writeOctal(block, 100, 8, mode & 0o777)
  writeOctal(block, 108, 8, 0)
  writeOctal(block, 116, 8, 0)
  writeOctal(block, 124, 12, size)
  writeOctal(block, 136, 12, Math.floor(mtime / 1000))
  block.fill(0x20, 148, 156)
  block[156] = 0x30 // regular file
  writeString(block, 257, 6, 'ustar')
  block.write('00', 263, 2, 'ascii')
  writeString(block, 345, 155, split.prefix)
  let sum = 0
  for (const byte of block) sum += byte
  const checksum = sum.toString(8).padStart(6, '0')
  block.write(checksum, 148, 6, 'ascii')
  block[154] = 0
  block[155] = 0x20
  return block
}

async function collectFiles(directory) {
  const files = []
  let total = 0
  async function walk(relative = '', depth = 0) {
    if (depth > 30) fail('工作台目录层级过深。')
    const entries = await readdir(relative ? join(directory, relative) : directory, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue
      const path = relative ? `${relative}/${entry.name}` : entry.name
      const full = join(directory, path)
      const info = await lstat(full)
      if (info.isSymbolicLink()) fail('工作台目录包含链接文件，无法打包分享。')
      if (info.isDirectory()) {
        await walk(path, depth + 1)
      } else if (info.isFile()) {
        if (IGNORED_FILES.has(entry.name)) continue
        const content = await readFile(full)
        total += content.length
        if (files.length >= MAX_FILES) fail('工作台文件数量过多，无法打包分享。')
        if (total > MAX_UNPACKED_BYTES) fail('工作台打包后体积超过 64 MiB 限制。')
        files.push({ path: `package/${path}`, content, mode: info.mode & 0o777, mtime: info.mtimeMs })
      } else {
        fail('工作台目录包含不支持的文件类型。')
      }
    }
  }
  await walk()
  return files
}

/** Pack a workbench package directory into a deterministic npm-style tar.gz. */
export async function packWorkbenchDirectory(directory) {
  const files = await collectFiles(directory)
  if (!files.some(file => file.path === 'package/package.json')) fail('工作台包缺少 package.json。')
  const chunks = []
  for (const file of files) {
    chunks.push(header(file.path, file.content.length, file.mode || 0o644, file.mtime))
    chunks.push(file.content)
    const padding = (512 - (file.content.length % 512)) % 512
    if (padding) chunks.push(Buffer.alloc(padding, 0))
  }
  chunks.push(Buffer.alloc(1024, 0))
  const tar = Buffer.concat(chunks)
  const bytes = gzipSync(tar, { level: 9 })
  if (bytes.length > MAX_PACKAGE_BYTES) fail('工作台打包后超过 8 MiB 限制。')
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex'), files: files.length }
}

/** Pack the currently installed package for sharing to the internal market. */
export async function packInstalledWorkbench(pluginName, home) {
  const resolved = await resolveInstalledWorkbenchPackage(pluginName, home)
  const packed = await packWorkbenchDirectory(resolved.directory)
  return { ...packed, manifest: resolved.manifest }
}