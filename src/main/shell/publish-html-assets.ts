import { readFile, stat } from 'node:fs/promises'
import { dirname, extname, isAbsolute, resolve } from 'node:path'

const LOCAL_URL = /(?:src|href)=["']([^"']+)["']/gi
const CSS_URL = /url\(["']?([^"')]+)["']?\)/gi
const MEDIA_TYPES: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm'
}
const DATA_URL = /^data:/i
const REMOTE_URL = /^(?:[a-z][a-z0-9+.-]*:)?\/\//i

function dataUrl(bytes: Buffer, type: string): string {
  return `data:${type};base64,${bytes.toString('base64')}`
}

async function inlineOne(value: string, htmlPath: string): Promise<string> {
  if (!value || DATA_URL.test(value) || REMOTE_URL.test(value) || value.startsWith('#')) return value
  const clean = value.split(/[?#]/, 1)[0]
  if (!clean || isAbsolute(clean)) return value
  const base = resolve(dirname(htmlPath), clean)
  const root = resolve(dirname(htmlPath))
  if (base !== root && !base.startsWith(`${root}/`)) return value
  let type = MEDIA_TYPES[extname(base).toLowerCase()] || ''
  if (!type) return value
  try {
    const info = await stat(base)
    if (!info.isFile() || info.size > 25 * 1024 * 1024) throw new Error('invalid file')
    return dataUrl(await readFile(base), type)
  } catch {
    throw new Error(`Published HTML asset is missing or unreadable: ${clean}`)
  }
}

export async function inlineLocalHtmlAssets(html: string, htmlPath: string): Promise<string> {
  const replacements = new Map<string, Promise<string>>()
  const replace = (value: string) => {
    if (!replacements.has(value)) replacements.set(value, inlineOne(value, htmlPath))
    return replacements.get(value)!
  }
  const values = [...html.matchAll(LOCAL_URL), ...html.matchAll(CSS_URL)].map(match => match[1]).filter((value): value is string => Boolean(value))
  await Promise.all(values.map(replace))
  let result = html
  for (const [from, promise] of replacements) result = result.replaceAll(from, await promise)
  return result
}
