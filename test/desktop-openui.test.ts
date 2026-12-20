import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DESKTOP_PRODUCT_PATCH, DESKTOP_SAFE_PRODUCT_PATCH } from '../src/main/shell/product-patch'
// The Host plugin is plain ESM JavaScript without TypeScript declarations.
// @ts-expect-error TS7016
import { apply, openuiTool } from '../packages/pengbao-desktop-openui/index.js'
import { projectRoot } from './patch-path'

describe('desktop OpenUI integration', () => {
  it('declares a local Host + client plugin and mounts it outside Safe Mode', async () => {
    const manifest = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>
      build: { extraMetadata?: { dshDesktopHostPlugins?: unknown } }
    }
    expect(manifest.dependencies['pengbao-desktop-openui']).toBe('file:packages/pengbao-desktop-openui')

    const plugin = JSON.parse(await readFile(path.join(projectRoot, 'packages/pengbao-desktop-openui/package.json'), 'utf8')) as {
      name: string
      exports: Record<string, string>
      dsh: { client: { platform: string, inject: string[] } }
    }
    expect(plugin.name).toBe('pengbao-desktop-openui')
    expect(plugin.exports['./client']).toBe('./client.js')
    expect(plugin.dsh.client.platform).toBe('web')
    expect(plugin.dsh.client.inject).toContain('@deepseek-ai/dsh-client-ui-tool')

    expect(DESKTOP_PRODUCT_PATCH).toContain('pengbao-desktop-openui')
    expect(DESKTOP_SAFE_PRODUCT_PATCH).not.toContain('pengbao-desktop-openui')

    const patch = await readFile(path.join(projectRoot, 'build/pengbao-desktop.patch.yml'), 'utf8')
    expect(patch).toContain('pengbao-desktop-openui')
  })

  it('registers render_openui with OpenUI syntax guidance and validates input', async () => {
    const tool = openuiTool()
    expect(tool.name).toBe('render_openui')
    expect(tool.description).toContain('OpenUI Lang Syntax')
    expect(tool.description).toContain('FollowUpBlock')
    const schema = tool.parameters as { required?: string[], properties?: Record<string, unknown> }
    expect(schema.required).toContain('openui_lang_code')
    expect(schema.properties).toHaveProperty('title')
    expect(tool.guidance).toBeUndefined()

    const result = await tool.execute({ openui_lang_code: 'root = Card([])', title: ' Demo ' }, {})
    expect(result).toEqual({ status: 'rendered', title: 'Demo' })

    await expect(tool.execute({ openui_lang_code: '   ' }, {})).rejects.toThrow('openui_lang_code')
    await expect(tool.execute({ openui_lang_code: 'x'.repeat(64 * 1024 + 1) }, {})).rejects.toThrow('64 KiB')
  })

  it('registers render_openui without adding an unsupported prompt section', () => {
    const registered: unknown[] = []
    apply({ tools: { register: (tool: unknown) => registered.push(tool) } })
    expect(registered).toHaveLength(1)
    expect((registered[0] as { name: string }).name).toBe('render_openui')
    expect((registered[0] as { guidance?: unknown }).guidance).toBeUndefined()
  })

  it('ships a prebuilt client bundle that registers the tool view', async () => {
    const bundle = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-openui/client.js'), 'utf8')
    expect(bundle).toContain("id: 'pengbao-desktop-openui'")
    expect(bundle).toContain('conversation.chat.node')
    expect(bundle).toContain('openui-card')
    expect(bundle).toContain('render_openui')
    expect(bundle).toContain('instanceof Date')
    expect(bundle).toContain('__ModuleLoader__')
  })
})