import { constants } from 'node:fs'
import { createHash } from 'node:crypto'
import { lstat, mkdir, open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { ImageError, MAX_IMAGE_BYTES } from './provider.js'

async function loadSharp() {
  try {
    return (await import('sharp')).default
  } catch {
    throw new ImageError('RUNTIME', 'The image processing runtime is unavailable.', 500)
  }
}

export async function workspaceFor(ctx, exec) {
  const session = exec.agent?.session
  if (!session?.header.cwd) throw new ImageError('WORKSPACE', 'Choose a workspace for the generated image.')
  const policy = ctx.sandboxPolicy.resolve({ session })
  if (!['workspace-write', 'danger-full-access'].includes(policy.mode)) throw new ImageError('POLICY', 'Image generation requires workspace write permission.')
  const root = await realpath(session.header.cwd)
  if (root !== await realpath(policy.workspaceRoot) || !(await lstat(root)).isDirectory()) throw new ImageError('WORKSPACE', 'The session workspace does not match its write policy.')
  exec.signal?.throwIfAborted()
  return root
}

/** A predictable subdirectory, checked before the paid request and again before commit. */
export async function assetDirectory(root, create = false) {
  let directory = root
  for (const part of ['.workbuddy', 'generated-images']) {
    directory = path.join(directory, part)
    try {
      const info = await lstat(directory)
      if (info.isSymbolicLink() || !info.isDirectory() || await realpath(directory) !== directory) throw new ImageError('ASSET_PATH', 'The generated image directory must be a regular workspace directory.')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      if (!create) continue
      try { await mkdir(directory, { mode: 0o700 }) } catch (error) { if (error.code !== 'EEXIST') throw error }
      const info = await lstat(directory)
      if (!info.isDirectory() || info.isSymbolicLink() || await realpath(directory) !== directory) throw new ImageError('ASSET_PATH', 'The generated image directory must be a regular workspace directory.')
    }
  }
  return directory
}

/**
 * Read one generated PNG by its content hash. The caller never supplies a path:
 * the file must already exist in this workspace's generated-image directory and
 * its bytes must still match the returned reference.
 */
export async function readGeneratedWorkspaceImage(root, sha, signal) {
  if (typeof sha !== 'string' || !/^[a-f0-9]{64}$/.test(sha)) throw new ImageError('IMAGE', 'Invalid source image reference.', 400)
  signal?.throwIfAborted()
  const directory = await assetDirectory(root, false)
  const target = path.join(directory, `${sha}.png`)
  let file
  try { file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK) } catch {
    throw new ImageError('IMAGE', 'The source image is unavailable.', 404)
  }
  try {
    const info = await file.stat()
    if (!info.isFile() || info.size <= 0 || info.size > MAX_IMAGE_BYTES || await realpath(target) !== target) {
      throw new ImageError('IMAGE', 'The source image is unavailable.', 404)
    }
    const data = Buffer.alloc(info.size)
    let offset = 0
    while (offset < data.length) {
      signal?.throwIfAborted()
      const { bytesRead } = await file.read(data, offset, data.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    signal?.throwIfAborted()
    if (offset !== data.length || createHash('sha256').update(data).digest('hex') !== sha
      || data.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
      throw new ImageError('IMAGE', 'The source image has changed.', 404)
    }
    return { data, sha256: sha, workspacePath: `.workbuddy/generated-images/${sha}.png` }
  } finally { await file.close() }
}

const MAX_PNG_DOWNSCALE_ATTEMPTS = 6

export async function normalizeImage(raw) {
  const sharp = await loadSharp()
  try {
    const options = { limitInputPixels: 64_000_000, failOn: 'warning', animated: false }
    const image = sharp(raw, options)
    const meta = await image.metadata()
    if (!['png', 'jpeg', 'webp'].includes(meta.format) || (meta.pages ?? 1) > 1 || meta.width > 8192 || meta.height > 8192) throw new Error('unsupported image')
    // The Office asset preserves alpha and full resolution when it fits; attachment
    // storage may independently compress the preview. Never label a normalized
    // WebP as PNG. A detailed 4K image can exceed the asset budget as lossless PNG
    // even when the provider's compressed source fit, so fall back to stronger
    // lossless compression and then proportional downscaling instead of failing.
    const normalized = () => sharp(raw, options).rotate().toColourspace('srgb')
    const encoded = await image.rotate().toColourspace('srgb').png().toBuffer({ resolveWithObject: true })
    if (encoded.data.length <= MAX_IMAGE_BYTES) return { data: encoded.data, width: encoded.info.width, height: encoded.info.height }
    const compact = await normalized().png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer({ resolveWithObject: true })
    if (compact.data.length <= MAX_IMAGE_BYTES) return { data: compact.data, width: compact.info.width, height: compact.info.height }
    const smallest = compact.data.length <= encoded.data.length ? compact : encoded
    const baseWidth = smallest.info.width
    const baseHeight = smallest.info.height
    let scale = Math.min(0.95, Math.sqrt((MAX_IMAGE_BYTES * 0.95) / smallest.data.length))
    for (let attempt = 0; attempt < MAX_PNG_DOWNSCALE_ATTEMPTS; attempt++) {
      const width = Math.max(1, Math.floor(baseWidth * scale))
      const height = Math.max(1, Math.floor(baseHeight * scale))
      const resized = await normalized().resize({ width, height, fit: 'fill' }).png().toBuffer({ resolveWithObject: true })
      if (resized.data.length <= MAX_IMAGE_BYTES) return { data: resized.data, width: resized.info.width, height: resized.info.height }
      // PNG size scales roughly with pixel count; keep a margin and guarantee
      // forward progress even if the estimate was optimistic.
      scale *= Math.min(0.95, Math.sqrt((MAX_IMAGE_BYTES * 0.95) / resized.data.length))
    }
    throw new ImageError('TOO_LARGE', 'The normalized image exceeds 20 MB.')
  } catch (error) {
    if (error instanceof ImageError) throw error
    throw new ImageError('IMAGE', 'The provider returned an unsupported or damaged image.', 502)
  }
}
