import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectLocalHtmlAssets } from '../src/main/shell/publish-html-assets'

const roots: string[] = []
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))} )

async function fixture(): Promise<{ root: string; html: string }> {
  const root = await mkdtemp(join('/tmp', 'dsh-publish-assets-'))
  roots.push(root)
  await mkdir(join(root, 'assets'), { recursive: true })
  const html = join(root, 'floating-island.html')
  await writeFile(html, '<img src="assets/hero.png"><img src="https://example.invalid/remote.png"><div style="background-image:url(assets/detail.jpg)"></div>')
  await writeFile(join(root, 'assets', 'hero.png'), Buffer.from([137, 80, 78, 71]))
  await writeFile(join(root, 'assets', 'detail.jpg'), Buffer.from([255, 216, 255]))
  return { root, html }
}

describe('publish HTML local assets', () => {
  it('collects local media references and skips remote URLs', async () => {
    const { html } = await fixture()
    const assets = await collectLocalHtmlAssets(await readFile(html, 'utf8'), html)
    expect(assets.map(asset => asset.ref).sort()).toEqual(['assets/detail.jpg', 'assets/hero.png'])
    const hero = assets.find(asset => asset.ref === 'assets/hero.png')!
    expect(hero.name).toBe('hero.png')
    expect(hero.contentType).toBe('image/png')
    expect(hero.bytes.toString('hex')).toBe('89504e47')
    const detail = assets.find(asset => asset.ref === 'assets/detail.jpg')!
    expect(detail.contentType).toBe('image/jpeg')
  })

  it('rejects a missing local image instead of publishing a broken link', async () => {
    const { html } = await fixture()
    await writeFile(html, '<img src="assets/missing.png">')
    await expect(collectLocalHtmlAssets(await readFile(html, 'utf8'), html)).rejects.toThrow('Published HTML asset')
  })

  it('collects local SVG icons', async () => {
    const { root, html } = await fixture()
    await mkdir(join(root, 'icons'), { recursive: true })
    await writeFile(join(root, 'icons', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    await writeFile(html, '<img src="icons/logo.svg">')
    const assets = await collectLocalHtmlAssets(await readFile(html, 'utf8'), html)
    expect(assets).toHaveLength(1)
    expect(assets[0]).toMatchObject({ ref: 'icons/logo.svg', name: 'logo.svg', contentType: 'image/svg+xml' })
  })

  it('ignores references outside the page directory', async () => {
    const { root, html } = await fixture()
    await writeFile(join(root, '..', 'outside.png'), Buffer.from([137, 80, 78, 71])).catch(() => undefined)
    await writeFile(html, '<img src="../outside.png">')
    const assets = await collectLocalHtmlAssets(await readFile(html, 'utf8'), html)
    expect(assets).toHaveLength(0)
  })
})
