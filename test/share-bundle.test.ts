import { describe, expect, it } from 'vitest'
import * as share from '../src/main/shell/publish-html-assets'

const collect = Reflect.get(share, 'collectHtmlShareBundle') as typeof share.collectHtmlShareBundle
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function fixture(html: string, files: Record<string, string | Uint8Array> = {}, root = '/workspace/outputs') {
  const reads: string[] = []
  const source = `${root}/page.html`
  return { source, reads, read: async (path: string, baseFile?: string) => {
    const key = baseFile ? path : 'page.html'
    reads.push(key)
    const value = key === 'page.html' ? html : files[key]
    if (value === undefined) throw new Error('missing')
    return { absolutePath: `${root}/${key}`, data: typeof value === 'string' ? encoder.encode(value) : value }
  } }
}

describe('desktop share bundle', () => {
  it('includes picture and srcset candidates, retaining descriptors and the fallback', async () => {
    const f = fixture(`<picture><source srcset='assets/hero-3840.webp'><img src = "assets/fallback.jpg" srcset="assets/mobile.jpg 960w, assets/fallback.jpg 1920w"></picture>`, {
      'assets/hero-3840.webp': 'webp', 'assets/fallback.jpg': 'jpeg', 'assets/mobile.jpg': 'mobile'
    })
    const bundle = await collect(f.source, f.read)
    expect(bundle.html).toContain('srcset="pengbao-share-asset:a0"')
    expect(bundle.html).toContain('src="pengbao-share-asset:a1"')
    expect(bundle.html).toContain('srcset="pengbao-share-asset:a2 960w, pengbao-share-asset:a1 1920w"')
    expect(bundle.assets.map(asset => [asset.contentType, decoder.decode(asset.bytes)])).toEqual([
      ['image/webp', 'webp'], ['image/jpeg', 'jpeg'], ['image/jpeg', 'mobile']
    ])
  })

  it('resolves stylesheet imports and CSS images beside their stylesheet', async () => {
    const f = fixture(`<link rel="stylesheet" href="styles/lqip.css"><div style="background: url('image.png')"></div>`, {
      'styles/lqip.css': `@import 'nested/hero.css' screen;`,
      'styles/nested/hero.css': `.hero{background:url(../hero.webp)}`,
      'styles/hero.webp': 'webp', 'image.png': 'png'
    })
    const b = await collect(f.source, f.read)
    expect(decoder.decode(b.assets[0]!.bytes)).toContain('pengbao-share-asset:a1')
    expect(decoder.decode(b.assets[1]!.bytes)).toContain('pengbao-share-asset:a2')
    expect(b.html).toContain('pengbao-share-asset:a3')
    expect(f.reads).toEqual(['page.html', 'styles/lqip.css', 'styles/nested/hero.css', 'styles/hero.webp', 'image.png'])
  })

  it('keeps data and external URLs while sending an 11 MiB download as separate bytes', async () => {
    const f = fixture(`<img srcset="data:image/png;base64,AAAA 1x, https://example.invalid/remote.png 2x"><a href="4k.png" download>Download</a>`, { '4k.png': new Uint8Array(11 * 1024 * 1024) })
    const b = await collect(f.source, f.read)
    expect(b.html).toContain('data:image/png;base64,AAAA 1x, https://example.invalid/remote.png 2x')
    expect(b.html).toContain('href="pengbao-share-asset:a0?download=1"')
    expect(b.assets[0]?.bytes.byteLength).toBe(11 * 1024 * 1024)
    expect(b.html.length).toBeLessThan(1024)
  })

  it.each(['../other.webp', '%2e%2e/other.webp', 'file:///private/other.webp', 'missing.webp'])('refuses unsafe or missing dependencies: %s', async source => {
    const f = fixture(`<img src="${source}">`)
    await expect(collect(f.source, f.read)).rejects.toThrow()
    if (source !== 'missing.webp') expect(f.reads).toEqual(['page.html'])
  })

  it('refuses an asset resolved outside the document directory', async () => {
    const f = fixture(`<img src="assets/link.webp">`)
    await expect(collect(f.source, (path, base) => base
      ? Promise.resolve({ absolutePath: '/private/link.webp', data: encoder.encode('private') })
      : f.read(path))).rejects.toThrow()
  })

  it('rejects recursive stylesheets and over-budget bundles', async () => {
    const cycle = fixture('<link rel="stylesheet" href="loop.css">', { 'loop.css': '@import "loop.css";' })
    await expect(collect(cycle.source, cycle.read)).rejects.toThrow(/circular/i)
    const large = new Uint8Array(25 * 1024 * 1024)
    const f = fixture('<img src="a.webp"><img src="b.webp">', { 'a.webp': large, 'b.webp': large })
    await expect(collect(f.source, f.read)).rejects.toThrow(/total size/i)
  })

  it('uses Host-resolved Windows paths for containment', async () => {
    const b = await collect('C:\\Workspace\\page.html', async (_path, base) => base
      ? { absolutePath: 'c:\\workspace\\assets\\hero.webp', data: encoder.encode('webp') }
      : { absolutePath: 'C:\\Workspace\\page.html', data: encoder.encode('<img src=assets/hero.webp>') })
    expect(b.assets[0]?.contentType).toBe('image/webp')
  })
})
