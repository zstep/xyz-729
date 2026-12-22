import { createHash } from 'node:crypto'
import { lstat, readFile, readdir, realpath } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { workbenchProfileDirectory } from '../pengbao-desktop-workbenches/runtime-profile.mjs'

export const MAX_PACKAGE_BYTES = 8 * 1024 * 1024
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024
const MAX_FILES = 4000
const SAFE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]{1,32})?(?:\+[0-9A-Za-z.-]{1,32})?$/
const IGNORED_DIRECTORIES = new Set(['node_modules', '.git'])
const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db'])

const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }) }

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'))
}

const CLIENT_EXPORT_CONDITIONS = ['browser', 'import', 'default', 'require']

function resolveExportTarget(value) {
  if (typeof value === 'string') {
    const target = value.trim()
    return target || undefined
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  for (const condition of CLIENT_EXPORT_CONDITIONS) {
    if (!Object.hasOwn(value, condition)) continue
    const resolved = resolveExportTarget(value[condition])
    if (resolved) return resolved
  }
  for (const [condition, child] of Object.entries(value)) {
    if (condition === 'types' || CLIENT_EXPORT_CONDITIONS.includes(condition)) continue
    const resolved = resolveExportTarget(child)
    if (resolved) return resolved
  }
  return undefined
}

function clientExportPath(exportsField) {
  if (!exportsField || typeof exportsField !== 'object' || Array.isArray(exportsField)) return undefined
  return resolveExportTarget(exportsField['./client'])
}

function assertPluginManifest(manifest, pluginName) {
  if (!manifest || typeof manifest !== 'object') fail('插件包信息无效。')
  if (manifest.name !== pluginName || typeof manifest.name !== 'string' || !SAFE_NAME.test(manifest.name)) fail('插件包名称与当前安装不一致。')
  if (typeof manifest.version !== 'string' || !VERSION.test(manifest.version)) fail('插件包版本号无效。')
  const patch = manifest.dsh?.bundle?.patch
  if (typeof patch !== 'string' || !patch) fail('这个插件不是可发布的 bundle 插件（缺少 dsh.bundle.patch）。')
  const clientPath = clientExportPath(manifest.exports)
  if (manifest.dsh?.client !== undefined) {
    if (manifest.dsh.client?.platform !== 'web' || !clientPath) {
      fail('这个插件的 client 入口声明无效。')
    }
  }
  return { patchPath: patch, clientPath }
}

function resolveRelativeFile(directory, relative) {
  const normalized = relative.replace(/^\.\//, '').replace(/^\/+/, '')
  if (!normalized || normalized.split('/').includes('..')) return undefined
  return join(directory, normalized)
}

export async function resolveInstalledPluginPackage(pluginName, home = process.env.DSH_HOME || join(homedir(), '.dsh')) {
  if (typeof pluginName !== 'string' || !SAFE_NAME.test(pluginName)) fail('无效的插件包名')
  const profile = workbenchProfileDirectory(home)
  let candidate = join(profile, 'node_modules', pluginName)
  let sourceSpec
  try {
    const desired = await readJson(join(home, 'profiles', '.generations', 'desired.json'))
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
  if (!directory) fail('找不到已安装的插件，请确认它仍然安装在本机。', 404)
  const manifest = await readJson(join(directory, 'package.json')).catch(() => undefined)
  if (!manifest || manifest.name !== pluginName) fail('插件包信息与当前安装不一致。', 409)
  const { patchPath, clientPath } = assertPluginManifest(manifest, pluginName)
  const patchFile = resolveRelativeFile(directory, patchPath)
  if (!patchFile || !await readFile(patchFile).catch(() => undefined)) fail('插件包声明的 bundle 入口文件不存在。')
  if (clientPath) {
    const clientFile = resolveRelativeFile(directory, clientPath)
    if (!clientFile || !await readFile(clientFile).catch(() => undefined)) fail('插件包声明的 client 入口文件不存在。')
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

async function collectFiles(directory) {
  const files = []
  let total = 0
  async function walk(relative = '', depth = 0) {
    if (depth > 30) fail('插件目录层级过深。')
    const entries = await readdir(relative ? join(directory, relative) : directory, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue
      const path = relative ? `${relative}/${entry.name}` : entry.name
      const full = join(directory, path)
      const info = await lstat(full)
      if (info.isSymbolicLink()) fail('插件目录包含链接文件，无法打包分享。')
      if (info.isDirectory()) await walk(path, depth + 1)
      else if (info.isFile()) {
        if (IGNORED_FILES.has(entry.name)) continue
        const content = await readFile(full)
        total += content.length
        if (files.length >= MAX_FILES) fail('插件文件数量过多，无法打包分享。')
        if (total > MAX_UNPACKED_BYTES) fail('插件打包后体积超过 64 MiB 限制。')
        files.push({ path: `package/${path}`, content, mode: info.mode & 0o777, mtime: info.mtimeMs })
      } else fail('插件目录包含不支持的文件类型。')
    }
  }
  await walk()
  return files
}

export async function packPluginDirectory(directory) {
  const files = await collectFiles(directory)
  if (!files.some(file => file.path === 'package/package.json')) fail('插件包缺少 package.json。')
  const chunks = []
  for (const file of files) {
    chunks.push(header(file.path, file.content.length, file.mode || 0o644, file.mtime))
    chunks.push(file.content)
    const padding = (512 - (file.content.length % 512)) % 512
    if (padding) chunks.push(Buffer.alloc(padding, 0))
  }
  chunks.push(Buffer.alloc(1024, 0))
  const bytes = gzipSync(Buffer.concat(chunks), { level: 9 })
  if (bytes.length > MAX_PACKAGE_BYTES) fail('插件打包后超过 8 MiB 限制。')
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex'), files: files.length }
}

export async function packInstalledPlugin(pluginName, home) {
  const resolved = await resolveInstalledPluginPackage(pluginName, home)
  const packed = await packPluginDirectory(resolved.directory)
  return { ...packed, manifest: resolved.manifest }
}
