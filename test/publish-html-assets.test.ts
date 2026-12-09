import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { collectHtmlShareBundle } from '../src/main/shell/publish-html-assets'

it('bundles real files with CSS image sets without altering non-dependency text', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dsh-publish-assets-'))
  try {
    const html = join(root, 'page.html')
    await mkdir(join(root, 'assets'))
    await writeFile(html, '<p>assets/hero.webp</p><style>.card { background: image-set("assets/hero.webp" 1x, url(assets/hero.webp) 2x); }</style>')
    const bytes = Buffer.from([0, 255, 13, 10])
    await writeFile(join(root, 'assets', 'hero.webp'), bytes)
    const bundle = await collectHtmlShareBundle(html, async (path, base) => {
      const absolutePath = await realpath(base ? resolve(dirname(base), path) : path)
      return { absolutePath, data: await readFile(absolutePath) }
    })
    expect(bundle.html).toContain('<p>assets/hero.webp</p>')
    expect(bundle.html).toContain('image-set("pengbao-share-asset:a0" 1x, url("pengbao-share-asset:a0") 2x)')
    expect(bundle.assets).toEqual([{ id: 'a0', contentType: 'image/webp', bytes }])
  } finally { await rm(root, { recursive: true, force: true }) }
})
