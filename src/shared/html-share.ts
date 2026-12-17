export const SHARE_HTML_BYTES = 5 * 1024 * 1024
export const SHARE_ASSET_BYTES = 25 * 1024 * 1024
export const SHARE_TOTAL_ASSET_BYTES = 48 * 1024 * 1024
export const SHARE_ASSET_COUNT = 128

export const SHARE_CONTENT_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.css': 'text/css',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
})

export const SHARE_PASSWORD_BYTES = 72

export interface HtmlShareBundle {
  html: string
  assets: { id: string; contentType: string; bytes: Uint8Array }[]
  password?: string
}

/** The renderer may supply content, but never filesystem paths to the publisher. */
export function assertHtmlShareBundle(value: unknown): asserts value is HtmlShareBundle {
  const bundle = value as Partial<HtmlShareBundle> | null
  if (!bundle || typeof bundle.html !== 'string' || !bundle.html.trim() ||
      Buffer.byteLength(bundle.html) > SHARE_HTML_BYTES || !Array.isArray(bundle.assets) ||
      bundle.assets.length > SHARE_ASSET_COUNT) throw new Error('Invalid HTML share bundle')
  if (bundle.password !== undefined) {
    if (typeof bundle.password !== 'string') throw new Error('Invalid HTML share password')
    if (Buffer.byteLength(bundle.password) > SHARE_PASSWORD_BYTES) throw new Error('HTML share password is too long')
  }
  const ids = new Set<string>()
  let total = 0
  for (const asset of bundle.assets) {
    if (!asset || typeof asset.id !== 'string' || !/^a(?:0|[1-9][0-9]{0,2})$/.test(asset.id) || ids.has(asset.id) ||
        !Object.values(SHARE_CONTENT_TYPES).includes(asset.contentType) || !(asset.bytes instanceof Uint8Array) ||
        asset.bytes.byteLength === 0 || asset.bytes.byteLength > SHARE_ASSET_BYTES) throw new Error('Invalid HTML share attachment')
    ids.add(asset.id)
    total += asset.bytes.byteLength
    if (total > SHARE_TOTAL_ASSET_BYTES) throw new Error('HTML share attachments exceed the total size limit')
  }
}
