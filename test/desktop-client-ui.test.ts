import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const projectRoot = path.resolve(import.meta.dirname, '..')

interface Registration {
  config: { name: string; id?: string; order?: number }
  component: (props: Record<string, unknown>) => unknown
}

describe('DSH Desktop client slot occupants', () => {
  it('registers one occupant per brand seat and keeps the official name mark-free', async () => {
    const source = await readFile(
      path.join(projectRoot, 'packages', 'dsh-desktop-client-ui', 'client.js'),
      'utf8'
    )
    expect(source).not.toMatch(/Bisheng|enterprise\.work|dshEnterprise|desktop\.chatWork|remote\.skills|SharedCollection|WorkResource/)
    let definition: {
      factory: (require: (id: string) => unknown) => {
        apply: (ctx: unknown) => void
        inject: string[]
      }
    } | undefined
    const appended: Array<{ textContent?: string }> = []
    const removeStyle = vi.fn()
    let disposeStyle: (() => void) | undefined
    const document = {
      documentElement: { lang: 'en-US' },
      getElementById: vi.fn(() => null),
      createElement: vi.fn(() => ({ id: '', dataset: {}, textContent: '', remove: removeStyle })),
      head: { appendChild: (node: { textContent?: string }) => appended.push(node) }
    }
    vm.runInNewContext(source, {
      document,
      navigator: { language: 'en-US' },
      window: {
        dshDesktop: { getRepairDraft: vi.fn(), openRepairAgent: vi.fn() },
        __ModuleLoader__: {
          load: (value: typeof definition) => {
            definition = value
          }
        }
      }
    })

    expect(definition).toBeDefined()
    const createElement = (
      type: unknown,
      props: Record<string, unknown> | null,
      ...children: unknown[]
    ): { type: unknown; props: Record<string, unknown> } => ({
      type,
      props: { ...props, children }
    })
    const BrandWordmark = vi.fn()
    const plugin = definition!.factory((id) => {
      if (id === 'react') {
        return {
          createElement,
          useEffect: (effect: () => void | (() => void)) => effect(),
          useState: (initial: unknown) => [initial, vi.fn()]
        }
      }
      if (id === '@deepseek-ai/dsh-client-ui-primitives/client') {
        return { BrandWordmark }
      }
      throw new Error(`Unexpected client dependency: ${id}`)
    })

    const registrations: Registration[] = []
    const slots = {
      inject: (_name: string, callback: () => unknown): unknown => {
        const result = callback()
        if (result && typeof result === 'object' && Symbol.iterator in result) {
          for (const _entry of result as Iterable<unknown>) void _entry
        }
        return result
      },
      register: (
        config: Registration['config'],
        component: Registration['component']
      ): (() => void) => {
        registrations.push({ config, component })
        return () => undefined
      }
    }
    const overrideTokens = vi.fn(() => () => undefined)
    plugin.apply({ slots, theme: { overrideTokens }, locale: { register: () => () => undefined, bind: () => (key: string) => key }, effect: (setup: () => (() => void) | undefined) => { disposeStyle = setup() } })
    expect(overrideTokens).toHaveBeenCalledWith('dsh-desktop-client-ui', expect.objectContaining({
      '--dsw-alias-bg-base': { light: 'var(--dsw-static-neutral-bluish-00)', dark: 'var(--dsw-static-neutral-bluish-900)' }
    }))

    expect(plugin.inject).toEqual(['locale', 'slots', 'remote.session', 'remote.workspaceFiles', 'sessions', 'uiWorkspace', 'configForms', 'sidebarRight', 'sidebarRightTabs', 'theme'])
    expect(registrations.map(({ config }) => config.name)).toEqual([
      'conversation.input.dock',
      'settings.launcher.action',
      'sidebar.brand.mark',
      'sidebar.brand.name',
      'conversation.hero.brand.mark',
      'sidebar.right.tab.document.actions',
      'sidebar.workspaces.session.menu.item',
      'sidebar.workspaces.session.menu.item',
      'sidebar.workspaces.session.menu.item'
    ])
    // Desktop toolbar styles have an owned lifetime; branding stays in currentColor.
    expect(appended).toHaveLength(1)
    expect(appended[0]?.textContent).toContain("[data-dsh-preset-search]")
    expect(appended[0]?.textContent).toContain("[data-dsh-market-nav-icon] span[class*=\"navIcon\"]")
    expect(appended[0]?.textContent).toContain("[data-dsh-better-sidebar-settings-nav] span[class*=\"navIcon\"]")
    const tooltipCss = appended[0]?.textContent ?? ''
    expect(tooltipCss).toContain('body:not([data-ds-dark-theme])')
    expect(tooltipCss).toContain('--dsw-alias-tooltip-bg: var(--dsw-static-neutral-bluish-00)')
    expect(tooltipCss).toContain('--dsw-alias-tooltip-label: var(--dsw-alias-label-primary)')
    expect(tooltipCss).toContain('--dsw-alias-tooltip-key-bg: color-mix(in srgb, var(--dsw-alias-tooltip-bg), black 8%)')
    expect(tooltipCss).toContain('[role="tooltip"][data-side]')
    expect(tooltipCss).toContain('border: 1px solid var(--dsw-alias-border-l2)')
    expect(tooltipCss).not.toContain('body[data-ds-dark-theme]')
    disposeStyle?.()
    expect(removeStyle).toHaveBeenCalledOnce()

    const sidebarName = registrations.find(
      ({ config }) => config.name === 'sidebar.brand.name'
    )!.component({}) as { type: unknown; props: Record<string, unknown> }
    expect(sidebarName.type).toBe('span')
    expect(sidebarName.props.children).toEqual(['Pengbao AI'])
    expect(sidebarName.props.style).toEqual({ fontWeight: 650 })

    const sidebarMark = registrations.find(
      ({ config }) => config.name === 'sidebar.brand.mark'
    )!.component({ size: 24 }) as { type: unknown; props: Record<string, unknown> }
    const renderMark = sidebarMark.type as (props: Record<string, unknown>) => { type: unknown; props: Record<string, unknown> }
    const image = renderMark(sidebarMark.props)
    expect(image.type).toBe('img')
    expect(image.props).toMatchObject({ src: 'dsh-desktop://desktop/pengbao-b2-mark.png', width: 24, height: 24 })

    const heroMark = registrations.find(
      ({ config }) => config.name === 'conversation.hero.brand.mark'
    )!.component({ size: 48 }) as { type: unknown; props: Record<string, unknown> }
    const hero = (heroMark.type as (props: { size: number }) => { type: unknown; props: Record<string, unknown> })({ size: 48 })
    expect(hero.type).toBe('img')
    expect(hero.props.width).toBe(48)
  })

  it('shares through the same session-scoped reader from the toolbar and file menu', async () => {
    const source = await readFile(path.join(projectRoot, 'packages/dsh-desktop-client-ui/client.js'), 'utf8')
    let factory: any, menu: any, toolbar: any
    const published: unknown[] = []
    const clipboard = vi.fn(async () => {})
    vm.runInNewContext(source, {
      document: { documentElement: { lang: 'en' } },
      navigator: { clipboard: { writeText: clipboard } },
      window: {
        __ModuleLoader__: { load: (definition: any) => { factory = definition.factory } },
        dshDesktop: { publishHtmlWorkspace: async (file: string, read: (path: string, base?: string) => Promise<unknown>) => {
          published.push([file, await read(file), await read('assets/hero.webp', '/workspace/page.html')])
          return { url: 'https://example.invalid/p/share' }
        } }
      }
    })
    const readBytes = vi.fn(async (_session, file, options) => ({ ok: true, value: {
      absolutePath: options.baseFile ? `/workspace/${file}` : '/workspace/page.html',
      data: [1, 2, 3], offset: 0, eof: true
    } }))
    const React = { Fragment: Symbol(), useState: (v: unknown) => [v, vi.fn()], createElement: (type: any, props: any, ...children: any[]) => ({ type, props, children }) }
    const plugin = factory((id: string) => id === 'react' ? React : {})
    const remote = { workspaceFiles: { readBytes } }
    const ctx = {
      remote, locale: { register: () => {}, bind: () => (key: string) => key }, effect: () => {},
      slots: { inject: (_: string, register: () => unknown) => register(), register: (config: any, component: any) => {
        if (config.id === 'desktop-publish-html-preview') toolbar = { config, component }
      } },
      inject: (_: string[], use: (child: any) => void) => use({ remote, effect: (fn: () => void) => fn(),
        contextMenus: { register: (value: any) => { menu = value }, notify: () => {} } })
    }
    plugin.apply(ctx)
    const toolbarAction = toolbar.component({ absolutePath: '/workspace/page.html', ...toolbar.config.inject('session-one') })
    toolbarAction.type(toolbarAction.props).children[0].props.onClick()
    await menu.resolve({ sessionId: 'session-one', path: '/workspace/page.html' })[0].run()
    await vi.waitFor(() => expect(clipboard).toHaveBeenCalledTimes(2))
    expect(published).toHaveLength(2)
    expect(published[0]).toEqual(published[1])
    expect(readBytes.mock.calls.filter(([, file]) => file === 'assets/hero.webp')).toEqual([
      ['session-one', 'assets/hero.webp', { baseFile: '/workspace/page.html', confineToBase: true }],
      ['session-one', 'assets/hero.webp', { baseFile: '/workspace/page.html', confineToBase: true }]
    ])
  })
})
