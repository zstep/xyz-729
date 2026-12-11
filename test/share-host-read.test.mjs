import { describe, expect, it, vi } from 'vitest'
import { WorkspaceFiles } from '@deepseek-ai/dsh-api-workspace-files'

describe('Host share dependency reads', () => {
  it('refuses an out-of-directory canonical target before reading bytes', async () => {
    const readBytes = vi.fn(async () => new Uint8Array([1]))
    const target = { targetKey: '/outside/image.webp' }
    const service = {
      // Alpha delegates base confinement to relativePath: it must refuse traversal.
      relativePath: async (_scope, base, path) => {
        if (String(path).includes('..')) throw new Error('outside the base directory')
        return base === '/workspace/outputs/page.html' ? '/workspace/outputs/assets/image.webp' : String(path)
      },
      locateFile: async (_scope, path) => ({
        target: path.endsWith('page.html') ? { targetKey: '/workspace/outputs/page.html' } : target,
        info: { size: 1 }
      }),
      statOf: () => ({}),
      config: { maxFileBytes: 32 },
      ctx: { fs: { processPath: value => value.targetKey, readBytes } }
    }
    await expect(WorkspaceFiles.prototype.readBytes.call(service, {}, '../outside/image.webp', {
      baseFile: '/workspace/outputs/page.html', confineToBase: true
    }, undefined)).rejects.toThrow(/outside/i)
    expect(readBytes).not.toHaveBeenCalled()
  })
})
