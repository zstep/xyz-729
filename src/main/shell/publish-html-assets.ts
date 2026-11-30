import { readFile, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, resolve, sep } from 'node:path'
import { PUBLISH_ASSET_LIMITS } from '../../shared/publish-assets'

const LOCAL_URL = /(?:src|href)=["']([^"']+)["']|url\(["']?([^"')]+)["']?\)/gi
const MEDIA_TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm'
}
const DATA_URL = /^data:/i
const REMOTE_URL = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i

export type LocalHtmlAsset = { ref: string; name: string; contentType: string; bytes: Buffer }

async function localAsset(ref: string, htmlPath: string): Promise<LocalHtmlAsset | undefined> {
  if (!ref || DATA_URL.test(ref) || REMOTE_URL.test(ref) || ref.startsWith('#') || ref.startsWith('/')) return undefined
  const clean = ref.split(/[?#]/, 1)[0]
  if (!clean || isAbsolute(clean)) return undefined
  const base = resolve(dirname(htmlPath), clean)
  const root = resolve(dirname(htmlPath))
  if (base !== root && !base.startsWith(`${root}${sep}`)) return undefined
  const type = MEDIA_TYPES[extname(base).toLowerCase()]
  if (!type) return undefined
  try {
    const info = await stat(base)
    if (!info.isFile() || info.size > PUBLISH_ASSET_LIMITS.maxAssetBytes) throw new Error('invalid file')
    return { ref, name: basename(base), contentType: type, bytes: await readFile(base) }
  } catch {
    throw new Error(`Published HTML asset is missing or unreadable: ${clean}`)
  }
}

/**
 * Files referenced by relative paths in the page. Publishing uploads each one
 * through the account API and rewrites the reference to its file route, so the
 * page never embeds megabytes of base64 or points at a missing local asset.
 */
export async function collectLocalHtmlAssets(html: string, htmlPath: string): Promise<LocalHtmlAsset[]> {
  const refs = [...html.matchAll(LOCAL_URL)].map(match => match[1] ?? match[2]).filter((value): value is string => Boolean(value))
  const assets: LocalHtmlAsset[] = []
  let total = 0
  for (const ref of new Set(refs)) {
    const asset = await localAsset(ref, htmlPath)
    if (!asset) continue
    total += asset.bytes.length
    if (total > PUBLISH_ASSET_LIMITS.maxTotalBytes || assets.length === PUBLISH_ASSET_LIMITS.maxAssets) throw new Error('Published HTML has too many or too large assets')
    assets.push(asset)
  }
  return assets
}
