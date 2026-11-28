import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { inlineLocalHtmlAssets } from '../src/main/shell/publish-html-assets'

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
  it('inlines local image references while preserving remote URLs', async () => {
    const { html } = await fixture()
    const result = await inlineLocalHtmlAssets(await readFile(html, 'utf8'), html)
    expect(result).toContain('data:image/png;base64,iVBORw==')
    expect(result).toContain('data:image/jpeg;base64,/9j/')
    expect(result).toContain('https://example.invalid/remote.png')
    expect(result).not.toContain('assets/hero.png')
    expect(result).not.toContain('assets/detail.jpg')
  })

  it('rejects a missing local image instead of publishing a broken link', async () => {
    const { html } = await fixture()
    await writeFile(html, '<img src="assets/missing.png">')
    await expect(inlineLocalHtmlAssets(await readFile(html, 'utf8'), html)).rejects.toThrow('Published HTML asset')
  })
})
