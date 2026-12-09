import { parse, serialize, type DefaultTreeAdapterTypes as Tree } from 'parse5'
import { parse as parseCss, walk as walkCss, type CssNode } from 'css-tree'
import { SHARE_ASSET_BYTES, SHARE_ASSET_COUNT, SHARE_CONTENT_TYPES, SHARE_HTML_BYTES,
  SHARE_TOTAL_ASSET_BYTES, type HtmlShareBundle } from '../../shared/html-share'

export type ShareWorkspaceRead = (path: string, baseFile?: string) => Promise<{
  absolutePath: string; data: Uint8Array
}>

const encode = new TextEncoder()
const decode = new TextDecoder('utf-8', { fatal: true })
const whitespace = /[\t\n\f\r ]/

// WHATWG srcset tokenization: commas inside a URL (notably data URLs) are
// not separators. Preserve the candidate's descriptors and whitespace.
async function rewriteSrcset(text: string, rewrite: (url: string) => Promise<string>): Promise<string> {
  let index = 0, copied = 0, output = ''
  while (index < text.length) {
    while (index < text.length && (text[index] === ',' || whitespace.test(text[index]!))) index++
    const start = index
    while (index < text.length && !whitespace.test(text[index]!)) index++
    if (index === start) break
    let end = index
    while (end > start && text[end - 1] === ',') end--
    output += text.slice(copied, start) + await rewrite(text.slice(start, end))
    copied = end
    if (end === index) {
      let parentheses = 0
      while (index < text.length) {
        const char = text[index++]!
        if (char === '(') parentheses++
        if (char === ')' && parentheses) parentheses--
        if (char === ',' && !parentheses) break
      }
    }
  }
  return output + text.slice(copied)
}

async function rewriteCss(text: string, context: 'stylesheet' | 'declarationList', rewrite: (url: string) => Promise<string>) {
  const refs = new Set<CssNode>()
  walkCss(parseCss(text, { positions: true, parseCustomProperty: true, context }), node => {
    if (node.type === 'Url') refs.add(node)
    if (node.type === 'Atrule' && node.name?.toLowerCase() === 'import') {
      const target = node.prelude?.children?.first
      if (target?.type === 'String') refs.add(target)
    }
    if (node.type === 'Function' && /^(?:-webkit-)?image-set$/i.test(node.name ?? '')) {
      node.children?.forEach(child => { if (child.type === 'String') refs.add(child) })
    }
    if (node.type === 'Raw' && node.loc && /\b(?:url\s*\(|@import\b|image-set\s*\()/i.test(text.slice(node.loc.start.offset, node.loc.end.offset))) {
      throw new Error('Could not parse a stylesheet dependency')
    }
  })
  let output = '', copied = 0
  for (const ref of [...refs].sort((a, b) => a.loc!.start.offset - b.loc!.start.offset)) {
    if (!ref.loc || typeof ref.value !== 'string') continue
    const next = await rewrite(ref.value)
    if (next === ref.value) continue
    output += text.slice(copied, ref.loc.start.offset) + (ref.type === 'Url' ? `url("${next}")` : `"${next}"`)
    copied = ref.loc.end.offset
  }
  return output + text.slice(copied)
}

function pathKey(path: string): string {
  if (path.startsWith('/') && !path.startsWith('//')) return path
  const windows = path.replaceAll('\\', '/')
  if (/^(?:[A-Za-z]:\/|\/\/[^/]+\/[^/]+\/)/.test(windows)) return windows.toLowerCase()
  throw new Error('Missing absolute workspace file path')
}

/** Read via the session Host, never via the native publisher. For a dependency
 * the adapter must authorize the read using the canonical main document path
 * as base, and must return the canonical path actually read. */
export async function collectHtmlShareBundle(path: string, read: ShareWorkspaceRead): Promise<HtmlShareBundle> {
  const source = await read(path)
  if (!source.data.byteLength || source.data.byteLength > SHARE_HTML_BYTES) throw new Error('HTML share page exceeds the size limit or is empty')
  const main = pathKey(source.absolutePath)
  const root = main.slice(0, main.lastIndexOf('/') + 1)
  const doc = parse(decode.decode(source.data), { scriptingEnabled: false })
  const assets: HtmlShareBundle['assets'] = []
  const seen = new Map<string, string>()
  const activeCss = new Set<string>()
  let totalBytes = 0

  async function rewrite(value: string, parent: string): Promise<string> {
    const url = value.trim()
    if (!url || /^(?:https?:|\/\/|data:|#)/i.test(url)) return value
    const raw = url.split(/[?#]/, 1)[0]!
    let local: string
    try { local = decodeURIComponent(raw) } catch { throw new Error('Invalid encoded HTML dependency') }
    if (!local || /^[/\\]|^[a-z][a-z0-9+.-]*:/i.test(local) || /[\\:%\x00-\x1f\x7f]/.test(local)) {
      throw new Error('HTML dependency must be a relative workspace path')
    }
    const segments = parent.split('/').slice(0, -1).filter(Boolean)
    for (const segment of local.split('/')) {
      if (!segment || segment === '.') continue
      if (segment === '..') {
        if (!segments.length) throw new Error('HTML dependency is outside the document directory')
        segments.pop()
      } else {
        // Windows can normalize trailing dots and spaces into different names.
        if (/[. ]$/.test(segment)) throw new Error('Invalid workspace dependency name')
        segments.push(segment)
      }
    }
    const relative = segments.join('/')
    const ext = /\.[a-z0-9]+$/i.exec(relative)?.[0]?.toLowerCase() ?? ''
    const contentType = SHARE_CONTENT_TYPES[ext]
    if (!contentType) throw new Error(`Unsupported HTML dependency: ${relative}`)
    const fragment = url.includes('#') ? url.slice(url.indexOf('#')) : ''
    if (fragment && !/^#[\w.%~!$&()*+,;=:@/?-]*$/.test(fragment)) throw new Error('Invalid HTML dependency fragment')
    if (activeCss.has(relative)) throw new Error('Circular HTML stylesheet dependency')
    const cached = seen.get(relative)
    if (cached) return `pengbao-share-asset:${cached}${fragment}`
    if (assets.length >= SHARE_ASSET_COUNT) throw new Error('Too many HTML share dependencies')
    let resource
    try { resource = await read(relative, source.absolutePath) }
    catch { throw new Error(`HTML dependency is missing or unavailable: ${relative}`) }
    const actual = pathKey(resource.absolutePath)
    if (!actual.startsWith(root) || actual === root) throw new Error('HTML dependency is outside the document directory')
    if (!resource.data.byteLength || resource.data.byteLength > SHARE_ASSET_BYTES) throw new Error(`HTML dependency exceeds the size limit or is empty: ${relative}`)
    totalBytes += resource.data.byteLength
    if (totalBytes > SHARE_TOTAL_ASSET_BYTES) throw new Error('HTML share attachments exceed the total size limit')
    const id = `a${assets.length}`
    const row = { id, contentType, bytes: resource.data }
    assets.push(row)
    seen.set(relative, id)
    if (contentType === 'text/css') {
      activeCss.add(relative)
      const rewritten = encode.encode(await rewriteCss(decode.decode(row.bytes), 'stylesheet', next => rewrite(next, relative)))
      activeCss.delete(relative)
      totalBytes += rewritten.byteLength - row.bytes.byteLength
      if (rewritten.byteLength > SHARE_ASSET_BYTES || totalBytes > SHARE_TOTAL_ASSET_BYTES) throw new Error('HTML stylesheet exceeds the size limit')
      row.bytes = rewritten
    }
    return `pengbao-share-asset:${id}${fragment}`
  }

  const fromDocument = (value: string) => rewrite(value, '')
  const nodes: Tree.Node[] = [doc]
  while (nodes.length) {
    const node = nodes.pop()!
    if ('attrs' in node) {
      const tag = node.tagName
      if (tag === 'base' && node.attrs.some(attr => attr.name === 'href')) throw new Error('Local HTML sharing does not support base href')
      const attr = (key: string) => node.attrs.find(item => item.name === key)
      const href = attr('href')
      const rel = attr('rel')?.value.toLowerCase().split(/\s+/) ?? []
      if (href && ((tag === 'link' && rel.some(r => ['stylesheet', 'icon', 'preload', 'apple-touch-icon', 'modulepreload', 'manifest'].includes(r))) ||
          (tag === 'a' && (attr('download') || /\.(?:png|jpe?g|webp|gif|avif|ico)(?:[?#]|$)/i.test(href.value))) || tag === 'image' || tag === 'use')) {
        const rewritten = await fromDocument(href.value)
        if (tag === 'a' && attr('download') && rewritten.startsWith('pengbao-share-asset:')) {
          // The share page has an opaque origin. Chromium ignores the HTML
          // download attribute there unless the resource sends an attachment.
          const hash = rewritten.indexOf('#')
          const end = hash === -1 ? rewritten.length : hash
          href.value = `${rewritten.slice(0, end)}?download=1${rewritten.slice(end)}`
        } else href.value = rewritten
      }
      for (const item of node.attrs) {
        if (['src', 'poster', 'background'].includes(item.name) || (tag === 'object' && item.name === 'data')) item.value = await fromDocument(item.value)
        else if (['srcset', 'imagesrcset'].includes(item.name)) item.value = await rewriteSrcset(item.value, fromDocument)
        else if (item.name === 'style') item.value = await rewriteCss(item.value, 'declarationList', fromDocument)
      }
      if (tag === 'style') for (const child of node.childNodes) {
        if ('value' in child && child.nodeName === '#text') child.value = await rewriteCss(child.value, 'stylesheet', fromDocument)
      }
      if (tag === 'template' && 'content' in node) nodes.push(node.content as Tree.DocumentFragment)
    }
    if ('childNodes' in node) for (let i = node.childNodes.length - 1; i >= 0; i--) nodes.push(node.childNodes[i]!)
  }
  const html = serialize(doc)
  if (encode.encode(html).byteLength > SHARE_HTML_BYTES) throw new Error('HTML share page exceeds the size limit')
  return { html, assets }
}
