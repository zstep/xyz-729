/**
 * Contract for assets published with an HTML page. The renderer reads the
 * referenced workspace files and forwards them as base64 so the main process
 * can upload each one through the authenticated account API. The published
 * HTML then references `/api/v1/files/{id}/content`, which the server copies
 * into the public page bundle.
 */

export const PUBLISH_ASSET_LIMITS = {
  maxAssets: 64,
  maxAssetBytes: 25 * 1024 * 1024,
  maxTotalBytes: 100 * 1024 * 1024,
  maxRefLength: 2048,
  maxNameLength: 128
} as const

export const PUBLISH_ASSET_CONTENT_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/svg+xml',
  'audio/mpeg',
  'audio/wav',
  'video/mp4',
  'video/webm'
] as const

export type PublishAssetInput = {
  /** Exact reference string as it appears in the HTML. */
  ref: string
  /** Original file name; only the extension matters for storage. */
  name: string
  contentType: string
  /** Base64 encoding of the asset bytes. */
  data: string
}

const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/

export function isPublishAssetContentType(value: unknown): value is string {
  return typeof value === 'string' && (PUBLISH_ASSET_CONTENT_TYPES as readonly string[]).includes(value)
}

function decodeBase64(value: string): Buffer | undefined {
  if (!value || value.length % 4 !== 0 || !BASE64.test(value)) return undefined
  const bytes = Buffer.from(value, 'base64')
  return bytes.length > 0 && bytes.toString('base64') === value ? bytes : undefined
}

/** Validate renderer-supplied assets before any upload or network request. */
export function parsePublishAssetInputs(value: unknown): PublishAssetInput[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > PUBLISH_ASSET_LIMITS.maxAssets) throw new Error('Invalid published assets')
  let total = 0
  const seen = new Set<string>()
  const assets: PublishAssetInput[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') throw new Error('Invalid published assets')
    const row = item as Record<string, unknown>
    const ref = row.ref
    const name = row.name
    const contentType = row.contentType
    const data = row.data
    if (typeof ref !== 'string' || !ref || ref.length > PUBLISH_ASSET_LIMITS.maxRefLength || seen.has(ref)) throw new Error('Invalid published assets')
    if (typeof name !== 'string' || !name || name.length > PUBLISH_ASSET_LIMITS.maxNameLength || /[\p{C}\p{Zl}\p{Zp}]/u.test(name)) throw new Error('Invalid published assets')
    if (!isPublishAssetContentType(contentType)) throw new Error('Invalid published assets')
    if (typeof data !== 'string' || data.length > Math.ceil(PUBLISH_ASSET_LIMITS.maxAssetBytes * 4 / 3)) throw new Error('Invalid published assets')
    const bytes = decodeBase64(data)
    if (!bytes || bytes.length > PUBLISH_ASSET_LIMITS.maxAssetBytes) throw new Error('Invalid published assets')
    total += bytes.length
    if (total > PUBLISH_ASSET_LIMITS.maxTotalBytes) throw new Error('Invalid published assets')
    seen.add(ref)
    assets.push({ ref, name, contentType, data })
  }
  return assets
}
