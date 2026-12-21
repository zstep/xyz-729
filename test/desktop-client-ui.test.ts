import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const projectRoot = path.resolve(import.meta.dirname, '..')

interface Registration {
  config: {
    name: string
    id?: string
    order?: number
    inject?: () => Record<string, unknown>
  }
  component: (props: Record<string, unknown>) => unknown
}

describe('DSH Desktop client slot occupants', () => {
  it('registers one occupant per brand seat and keeps the official name mark-free', async () => {
    const source = await readFile(
      path.join(projectRoot, 'packages', 'pengbao-desktop-client-ui', 'client.js'),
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
    const sandboxWindow = {
      dshDesktop: {
        getRepairDraft: vi.fn(),
        openRepairAgent: vi.fn(),
        openInFinder: vi.fn(async () => undefined)
      },
      confirm: vi.fn(() => true),
      alert: vi.fn(),
      __ModuleLoader__: {
        load: (value: typeof definition) => {
          definition = value
        }
      }
    }
    vm.runInNewContext(source, {
      document,
      navigator: { language: 'en-US' },
      window: sandboxWindow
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
    const deleteSession = vi.fn(async () => undefined)
    plugin.apply({
      slots,
      theme: { overrideTokens },
      locale: { register: () => () => undefined, bind: () => (key: string) => key },
      effect: (setup: () => (() => void) | undefined) => { disposeStyle = setup() },
      get: (name: string) => {
        if (name === 'uiWorkspace') return { deleteSession }
        if (name === 'sessions') return {
          list: { getSnapshot: () => ({ byId: { one: { cwd: 'D:\\工作区\\项目' } } }) }
        }
        return undefined
      }
    })
    expect(overrideTokens).toHaveBeenCalledWith('pengbao-desktop-client-ui', expect.objectContaining({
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
      'sidebar.workspaces.session.menu.item'
    ])
expect(source).not.toContain('desktop-unread-session')
    const sessionMenus = registrations.filter(({ config }) => config.name === 'sidebar.workspaces.session.menu.item')
    expect(sessionMenus.map(({ config }) => config.id)).toEqual([
      'desktop-delete-session',
      'desktop-open-session-folder'
    ])
    const useMenuOpenState = () => [false, vi.fn()] as const
    const deletion = sessionMenus[0]
    const folder = sessionMenus[1]
    if (!deletion || !folder) throw new Error('Expected the delete and open-folder session menus')
    const deletionNode = deletion.component({
      ...deletion.config.inject?.(),
      sessionId: 'one',
      displayTitle: '标题',
      useMenuOpenState
    }) as { props: { onSelect: () => void } }
    deletionNode.props.onSelect()
    expect(sandboxWindow.confirm).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(deleteSession).toHaveBeenCalledWith('one'))
    const folderNode = folder.component({
      ...folder.config.inject?.(),
      sessionId: 'one',
      useMenuOpenState
    }) as { props: { onSelect: () => void } }
    folderNode.props.onSelect()
    await vi.waitFor(() => expect(sandboxWindow.dshDesktop.openInFinder).toHaveBeenCalledWith('D:\\工作区\\项目'))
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
    expect(image.props).toMatchObject({ src: 'pengbao-desktop://desktop/pengbao-b2-mark.png', width: 24, height: 24 })

    const heroMark = registrations.find(
      ({ config }) => config.name === 'conversation.hero.brand.mark'
    )!.component({ size: 48 }) as { type: unknown; props: Record<string, unknown> }
    const hero = (heroMark.type as (props: { size: number }) => { type: unknown; props: Record<string, unknown> })({ size: 48 })
    expect(hero.type).toBe('img')
    expect(hero.props.width).toBe(48)
  })

  function fakeDocument(lang = 'en') {
    const created: any[] = []
    const bodyChildren: any[] = []
    const createNode = (tag: string) => {
      const el: any = {
        tagName: tag.toUpperCase(),
        className: '',
        textContent: '',
        value: '',
        disabled: false,
        type: '',
        placeholder: '',
        autocomplete: '',
        style: {} as Record<string, string>,
        children: [] as any[],
        attributes: {} as Record<string, string>,
        listeners: new Map<string, Array<(event: any) => void>>(),
        append(...items: any[]) { this.children.push(...items) },
        setAttribute(name: string, value: string) { this.attributes[name] = value },
        addEventListener(type: string, fn: (event: any) => void) {
          const list = this.listeners.get(type) ?? []
          list.push(fn)
          this.listeners.set(type, list)
        },
        fire(type: string, event: any = {}) {
          for (const fn of this.listeners.get(type) ?? []) fn(event)
        },
        showModal() { this.open = true },
        close() { this.open = false },
        remove() { this.removed = true },
        focus() { this.focused = true },
        select() { this.selected = true }
      }
      created.push(el)
      return el
    }
    return {
      documentElement: { lang },
      createElement: vi.fn((tag: string) => createNode(tag)),
      body: { append: vi.fn((node: any) => bodyChildren.push(node)) },
      created,
      bodyChildren
    }
  }

  function descendants(node: any): any[] {
    return [node, ...(node.children ?? []).flatMap((child: any) => descendants(child))]
  }

  function fillAndSubmit(dialog: any, password: string) {
    const input = descendants(dialog).find(node => node.tagName === 'INPUT')
    const form = descendants(dialog).find(node => node.tagName === 'FORM')
    input.value = password
    input.fire('input')
    form.fire('submit', { preventDefault: () => {} })
  }

  function linkDialogs(document: any) {
    return document.bodyChildren.filter((node: any) => String(node.className).includes('dsh-share-link-dialog') && !node.removed)
  }

  function fakeStorage(initial: Record<string, string> = {}) {
    const store = new Map(Object.entries(initial))
    return {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value) },
      removeItem: (key: string) => { store.delete(key) },
      store
    }
  }

  it('shares through the same session-scoped reader from the toolbar and file menu', async () => {
    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-client-ui/client.js'), 'utf8')
    let factory: any, menu: any, toolbar: any
    const published: unknown[] = []
    const clipboard = vi.fn(async () => {})
    const document = fakeDocument()
    const localStorage = fakeStorage()
    vm.runInNewContext(source, {
      document,
      localStorage,
      navigator: { clipboard: { writeText: clipboard } },
      window: {
        __ModuleLoader__: { load: (definition: any) => { factory = definition.factory } },
        dshDesktop: {
          publishHtmlWorkspace: async (file: string, read: (path: string, base?: string) => Promise<unknown>, password?: string) => {
            published.push([file, await read(file), await read('assets/hero.webp', '/workspace/page.html'), password])
            return { url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789', expires_at: null, has_password: !!password }
          },
          setPublishedPassword: vi.fn(async (_token: string, password: string | null) => ({ has_password: password !== null }))
        }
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
    expect(toolbar.config.inject('session-one').setPassword).toBeTypeOf('function')
    const toolbarAction = toolbar.component({ absolutePath: '/workspace/page.html', ...toolbar.config.inject('session-one') })
    toolbarAction.type(toolbarAction.props).children[0].props.onClick()
    fillAndSubmit(document.bodyChildren.at(-1), 'secret')
    await vi.waitFor(() => expect(clipboard).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(linkDialogs(document)).toHaveLength(1))
    expect(descendants(linkDialogs(document)[0]).find(node => node.tagName === 'INPUT')?.value)
      .toBe('https://link.pengbao.ecombus.net/p/abcdef0123456789')

    const item = menu.resolve({ sessionId: 'session-one', path: '/workspace/page.html' })[0]
    const running = item.run()
    fillAndSubmit(document.bodyChildren.at(-1), 'secret')
    await running
    await vi.waitFor(() => expect(clipboard).toHaveBeenCalledTimes(2))
    await vi.waitFor(() => expect(linkDialogs(document)).toHaveLength(2))

    expect(published).toHaveLength(2)
    expect(published[0]).toEqual(published[1])
    expect(published[0]).toMatchObject({ 3: 'secret' })
    expect(localStorage.store.get('pb:desktop-published-html:/workspace/page.html')).toBe(JSON.stringify({
      url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789',
      has_password: true
    }))
    expect(readBytes.mock.calls.filter(([, file]) => file === 'assets/hero.webp')).toEqual([
      ['session-one', 'assets/hero.webp', { baseFile: '/workspace/page.html', confineToBase: true }],
      ['session-one', 'assets/hero.webp', { baseFile: '/workspace/page.html', confineToBase: true }]
    ])
  })

  it('manages the password of an already-published HTML file', async () => {
    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-client-ui/client.js'), 'utf8')
    let factory: any, toolbar: any
    const setPublishedPassword = vi.fn(async (_token: string, password: string | null) => ({ has_password: password !== null }))
    const clipboard = vi.fn(async () => {})
    const document = fakeDocument()
    const localStorage = fakeStorage({
      'pb:desktop-published-html:/workspace/page.html': JSON.stringify({
        url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789',
        has_password: true
      })
    })
    vm.runInNewContext(source, {
      document,
      localStorage,
      navigator: { clipboard: { writeText: clipboard } },
      window: {
        __ModuleLoader__: { load: (definition: any) => { factory = definition.factory } },
        dshDesktop: {
          publishHtmlWorkspace: vi.fn(),
          setPublishedPassword
        }
      }
    })
    const React = { Fragment: Symbol(), useState: (v: unknown) => [v, vi.fn()], createElement: (type: any, props: any, ...children: any[]) => ({ type, props, children }) }
    const plugin = factory((id: string) => id === 'react' ? React : {})
    const remote = { workspaceFiles: { readBytes: vi.fn() } }
    const ctx = {
      remote, locale: { register: () => {}, bind: () => (key: string) => key }, effect: () => {},
      slots: { inject: (_: string, register: () => unknown) => register(), register: (config: any, component: any) => {
        if (config.id === 'desktop-publish-html-preview') toolbar = { config, component }
      } },
      inject: (_: string[], use: (child: any) => void) => use({ remote, effect: (fn: () => void) => fn(), contextMenus: { register: () => {}, notify: () => {} } })
    }
    plugin.apply(ctx)
    const toolbarAction = toolbar.component({ absolutePath: '/workspace/page.html', ...toolbar.config.inject('session-one') })
    const rendered = toolbarAction.type(toolbarAction.props)
    expect(rendered.children.filter(Boolean)).toHaveLength(2)
    rendered.children[1].props.onClick()
    const removeDialog = document.bodyChildren.at(-1)
    descendants(removeDialog).find(node => node.tagName === 'BUTTON' && node.textContent === 'Remove password').fire('click')
    await vi.waitFor(() => expect(setPublishedPassword).toHaveBeenCalledWith('abcdef0123456789', null))
    expect(localStorage.store.get('pb:desktop-published-html:/workspace/page.html')).toBe(JSON.stringify({
      url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789',
      has_password: false
    }))
    await vi.waitFor(() => expect(linkDialogs(document)).toHaveLength(1))
    expect(clipboard).toHaveBeenCalledWith('https://link.pengbao.ecombus.net/p/abcdef0123456789')
    expect(descendants(linkDialogs(document)[0]).find(node => node.tagName === 'H2')?.textContent).toBe('Link password removed')

    rendered.children[1].props.onClick()
    fillAndSubmit(document.bodyChildren.at(-1), 'new-secret')
    await vi.waitFor(() => expect(setPublishedPassword).toHaveBeenCalledWith('abcdef0123456789', 'new-secret'))
    await vi.waitFor(() => expect(linkDialogs(document)).toHaveLength(2))
    expect(clipboard).toHaveBeenCalledTimes(2)
    expect(descendants(linkDialogs(document)[1]).find(node => node.tagName === 'H2')?.textContent).toBe('Link password set')
  })

  it('shows the published address and uses the selection fallback when clipboard access is denied', async () => {
    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-client-ui/client.js'), 'utf8')
    let factory: any, toolbar: any
    const clipboard = vi.fn(async () => { throw new Error('clipboard denied') })
    const execCommand = vi.fn(() => true)
    const document = Object.assign(fakeDocument('en'), { execCommand })
    const localStorage = fakeStorage()
    vm.runInNewContext(source, {
      document,
      localStorage,
      navigator: { clipboard: { writeText: clipboard } },
      window: {
        __ModuleLoader__: { load: (definition: any) => { factory = definition.factory } },
        dshDesktop: {
          publishHtmlWorkspace: async (_file: string, _read: unknown, password?: string) => ({
            url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789', expires_at: null, has_password: !!password
          }),
          setPublishedPassword: vi.fn(async () => ({ has_password: true }))
        }
      }
    })
    const React = { Fragment: Symbol(), useState: (v: unknown) => [v, vi.fn()], createElement: (type: any, props: any, ...children: any[]) => ({ type, props, children }) }
    const plugin = factory((id: string) => id === 'react' ? React : {})
    const remote = { workspaceFiles: { readBytes: vi.fn() } }
    const ctx = {
      remote, locale: { register: () => {}, bind: () => (key: string) => key }, effect: () => {},
      slots: { inject: (_: string, register: () => unknown) => register(), register: (config: any, component: any) => {
        if (config.id === 'desktop-publish-html-preview') toolbar = { config, component }
      } },
      inject: (_: string[], use: (child: any) => void) => use({ remote, effect: (fn: () => void) => fn(), contextMenus: { register: () => {}, notify: () => {} } })
    }
    plugin.apply(ctx)
    const toolbarAction = toolbar.component({ absolutePath: '/workspace/page.html', ...toolbar.config.inject('session-one') })
    toolbarAction.type(toolbarAction.props).children[0].props.onClick()
    fillAndSubmit(document.bodyChildren.at(-1), 'secret')
    await vi.waitFor(() => expect(clipboard).toHaveBeenCalledWith('https://link.pengbao.ecombus.net/p/abcdef0123456789'))
    await vi.waitFor(() => expect(linkDialogs(document)).toHaveLength(1))
    expect(execCommand).toHaveBeenCalledWith('copy')
    const dialog = linkDialogs(document)[0]
    expect(descendants(dialog).find(node => node.tagName === 'INPUT')?.value)
      .toBe('https://link.pengbao.ecombus.net/p/abcdef0123456789')
    expect(descendants(dialog).find(node => node.attributes.role === 'status')?.textContent).toBe('Link copied')
    expect(localStorage.store.get('pb:desktop-published-html:/workspace/page.html')).toBe(JSON.stringify({
      url: 'https://link.pengbao.ecombus.net/p/abcdef0123456789',
      has_password: true
    }))
  })
})
