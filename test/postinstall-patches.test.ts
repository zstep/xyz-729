import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { patchPath, projectRoot } from './patch-path'

const require = createRequire(import.meta.url)
const { getPatchFiles } = require('patch-package/dist/patchFs') as {
  getPatchFiles: (directory: string) => string[]
}
const { parsePatchFile } = require('patch-package/dist/patch/parse') as {
  parsePatchFile: (text: string) => Array<{
    type: string
    path: string
    hunks: unknown[]
  }>
}
const { executeEffects } = require('patch-package/dist/patch/apply') as {
  executeEffects: (effects: unknown[], options: { dryRun: boolean; cwd: string; bestEffort: boolean }) => void
}

describe('postinstall patch replay', () => {
  it('does not discover optional external plugin patches as Desktop dependencies', () => {
    const files = getPatchFiles(path.join(projectRoot, 'patches'))
    expect(files.length).toBeGreaterThan(0)
    expect(files.filter(file => file.includes('/') || file.includes('\\'))).toEqual([])
  })

  it('replays the root prepareHost hook before profile rows mount', async () => {
    // The installed package is the replayed baseline: npm ci's postinstall
    // applied the dsh patch, so the runtime and declarations must carry it.
    const runtime = await readFile(path.join(projectRoot, 'node_modules/@deepseek-ai/dsh/lib/profile-boot-CNviJeja.js'), 'utf8')
    expect(runtime).toContain('await options.prepareHost?.(hostCtx);')
    const types = await readFile(path.join(projectRoot, 'node_modules/@deepseek-ai/dsh/lib/types/profile-boot.d.ts'), 'utf8')
    expect(types).toContain('prepareHost?: (context: Context) => Promise<void> | void;')
    const text = await readFile(patchPath('@deepseek-ai/dsh'), 'utf8')
    expect(text).toContain('+			await options.prepareHost?.(hostCtx);')
    expect(text).toContain('+    prepareHost?: (context: Context) => Promise<void> | void;')
  })

  it('keeps imagegen preparation wired and its authoritative patch content in sync', async () => {
    const scripts = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8')).scripts as Record<string, string>
    expect(scripts['imagegen:prepare']).toBe('node scripts/prepare-imagegen.mjs')
    for (const name of ['dev', 'build', 'pretest', 'pretest:watch']) {
      expect(scripts[name]).toContain('npm run imagegen:prepare')
    }
    // The derived client is gitignored, so every build/test path must generate it.
    const imagegen = await readFile(patchPath('@dickpy/dsh-imagegen'), 'utf8')
    for (const marker of ['applyWithHost', 'managedParameterInvalid', 'HOST_CHANNEL_ID']) {
      expect(imagegen).toContain(marker)
    }
    const prepare = await readFile(path.join(projectRoot, 'scripts/prepare-imagegen.mjs'), 'utf8')
    expect(prepare).toContain("adapter.includes('HOST_CHANNEL_ID')")
  })
})
