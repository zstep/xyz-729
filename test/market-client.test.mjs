import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const code = await readFile(new URL('../packages/pengbao-desktop-market-installer/client.js', import.meta.url), 'utf8')
const ok = value => ({ ok: true, value })
const bundle = (extra = {}) => ({ name: 'dshmarket', installed: true, availability: 'profile', enabled: true, removable: true, version: '1.88.8', ...extra })
const changed = (extra = {}) => ok({ changed: true, application: 'restart-required', stage: 'enable', target: 'dshmarket', enabled: true, ...extra })
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done }); return { promise, resolve } }
const flush = async () => { for (let index = 0; index < 16; index++) await Promise.resolve() }

function find(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(child => find(child, predicate))
  if (!node || typeof node !== 'object') return []
  return [...(predicate(node) ? [node] : []), ...find(node.props?.children, predicate)]
}
const text = node => typeof node === 'string' ? node : Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.props?.children) : ''
const button = (tree, label) => find(tree, node => node.type === 'button' && text(node) === label)[0]

function createReact(active, { useEffects = false } = {}) {
  let activeRender
  return {
    setActive(value) { activeRender = value },
    React: {
      Fragment: Symbol('Fragment'),
      createElement: (type, props, ...children) => {
        const next = { ...props, children: children.length <= 1 ? children[0] : children }
        return typeof type === 'function' ? type(next) : { type, props: next }
      },
      useState: initial => {
        if (!activeRender) return [initial, () => {}]
        const current = activeRender
        const index = current.index++
        if (!(index in current.state)) current.state[index] = initial
        return [current.state[index], value => {
          current.state[index] = typeof value === 'function' ? value(current.state[index]) : value
        }]
      },
      useEffect: effect => {
        if (useEffects && activeRender && !activeRender.mounted) {
          activeRender.mounted = true
          activeRender.effects.push(effect)
        }
      },
      useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
      useRef: initial => ({ current: initial ?? null })
    }
  }
}

function setup({ bundles = [], composed = false, language = 'en', productName, desktop = {} } = {}) {
  let exported
  let dictionaries
  let style
  let inventory = bundles
  const slots = new Map()
  const disposers = []
  const events = new Map()
  const resetEvents = new Map()
  const listen = map => (name, callback) => { map.set(name, callback); return () => map.delete(name) }
  const fetch = vi.fn(() => { throw new Error('HTTP calls are forbidden, including calls without Origin') })
  const setTimeout = vi.fn(() => { throw new Error('Polling is forbidden') })
  const manager = {
    listBundles: vi.fn(async () => ok(inventory)),
    installBundle: vi.fn(async (spec, options) => {
      inventory = [bundle({ enabled: options?.enabled !== false })]
      return changed({ stage: 'install', enabled: options?.enabled !== false })
    }),
    setBundleEnabled: vi.fn(async () => { inventory = [bundle()]; return changed() }),
    removeBundle: vi.fn(async () => { inventory = []; return changed({ stage: 'remove', enabled: false }) })
  }
  const react = createReact()
  const sandbox = {
    document: { querySelector: () => style, createElement: () => ({ dataset: {}, remove: vi.fn(() => { style = undefined }) }), head: { appendChild: item => { style = item } } },
    fetch,
    setTimeout,
    dshDesktop: desktop,
    __DSH_BOOT__: { entries: composed ? [{ id: 'dshmarket' }] : [] },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail } },
    window: {
      __DSH_PRODUCT_NAME__: productName,
      dispatchEvent: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(),
      __ModuleLoader__: { load({ factory }) { exported = factory(() => react.React) } }
    }
  }
  vm.runInNewContext(code, sandbox)
  const ctx = {
    remote: { pluginManager: manager, $on: listen(events) },
    on: listen(resetEvents),
    effect: effect => { const dispose = effect(); if (typeof dispose === 'function') disposers.push(dispose) },
    locale: { register: (_ns, value) => { dictionaries = value }, bind: () => key => dictionaries[language][key] },
    slots: {
      inject: (name, register) => {
        expect(['plugins.tab', 'settings.section', 'sidebar.panellist', 'main', 'plugins.add.actions', 'plugins.detail.section']).toContain(name)
        register()
      },
      register: (options, Component) => {
        slots.set(options.id, { options, Component, props: options.inject ? options.inject() : {} })
        return () => slots.delete(options.id)
      }
    }
  }
  exported.apply(ctx)
  const controller = slots.get('desktop-market-settings')?.props?.controller
  const mount = (id = 'desktop-market-settings') => {
    const slot = slots.get(id)
    const current = { index: 0, state: [], effects: [], mounted: false }
    return {
      render() {
        react.setActive(current)
        current.index = 0
        const tree = slot.Component(slot.props || {})
        react.setActive(undefined)
        if (!current.mounted) { current.mounted = true; for (const effect of current.effects) effect() }
        return tree
      }
    }
  }
  return {
    manager, controller, slots, dictionaries: () => dictionaries, mount, events, resetEvents, fetch, setTimeout,
    inject: exported.inject, getStyle: () => style,
    dispose: () => {
      for (const dispose of disposers.reverse()) dispose()
      expect(fetch).not.toHaveBeenCalled()
      expect(setTimeout).not.toHaveBeenCalled()
    }
  }
}

describe('desktop plugin market settings client', () => {
  it.each(['en', 'zh'])('renders latest install copy and the product name (%s)', async language => {
    const app = setup({ language, productName: 'Example 桌面' })
    await flush()
    const page = text(app.mount().render())
    expect(page).toContain(language === 'zh' ? '插件市场' : 'Plugin market')
    expect(page).toContain('dsh-market')
    expect(page).not.toContain('1.66.47')
    expect(page).not.toContain('^1.66.47')
    expect(app.slots.has('desktop-market-settings')).toBe(true)
    expect(app.inject).toContain('remote.pluginManager')
    app.dispose()
  })

  it('installs the latest market through Plugin Manager with no pinned version', async () => {
    const app = setup()
    await flush()
    const page = app.mount()
    expect(button(page.render(), 'Install plugin market').props.disabled).toBe(false)
    button(page.render(), 'Install plugin market').props.onClick()
    await flush()
    expect(app.manager.installBundle).toHaveBeenCalledExactlyOnceWith('dshmarket@latest', {
      expectedName: 'dshmarket',
      enabled: true
    })
    expect(app.controller.getSnapshot().status).toMatchObject({ phase: 'installed', enabled: true, installedVersion: '1.88.8' })
    app.dispose()
  })

  it('shows the installed version, update, uninstall and GitHub link', async () => {
    const app = setup({ composed: true, bundles: [bundle({ version: '1.88.8' })] })
    await flush()
    const page = app.mount()
    const tree = page.render()
    expect(text(tree)).toContain('Installed version · 1.88.8')
    expect(find(tree, node => node.type === 'a' && node.props?.href === 'https://github.com/dsh-market/dsh-market')).toHaveLength(1)
    expect(button(tree, 'Update to latest version')).toBeDefined()
    button(tree, 'Update to latest version').props.onClick()
    await flush()
    expect(app.manager.installBundle).toHaveBeenCalledExactlyOnceWith('dshmarket@latest', {
      expectedName: 'dshmarket',
      replace: true,
      enabled: true
    })
    app.dispose()
  })

  it.each(['1.88.8', '2.0.0-beta.1', '3.1.0'])('accepts any installed version %s without marking it mismatched', async version => {
    const app = setup({ composed: true, bundles: [bundle({ version })] })
    await flush()
    const tree = app.mount().render()
    expect(text(tree)).toContain(`Installed version · ${version}`)
    expect(text(tree)).not.toContain('avoid a downgrade')
    expect(text(tree)).not.toContain('Unable to update')
    expect(button(tree, 'Update to latest version').props.disabled).toBe(false)
    app.dispose()
  })

  it('uninstalls through ordinary Plugin Manager after confirmation', async () => {
    const app = setup({ composed: true, bundles: [bundle()] })
    await flush()
    const page = app.mount()
    button(page.render(), 'Uninstall plugin market').props.onClick()
    const confirmed = find(page.render(), node => node.type === 'button' && text(node) === 'Uninstall plugin market').at(-1)
    expect(confirmed).toBeDefined()
    confirmed.props.onClick()
    await flush()
    expect(app.manager.removeBundle).toHaveBeenCalledExactlyOnceWith('dshmarket')
    expect(text(page.render())).toContain('Plugin market uninstalled')
    app.dispose()
  })

  it('enables a disabled installed market without reinstalling it', async () => {
    const app = setup({ composed: true, bundles: [bundle({ enabled: false, version: '1.88.8' })] })
    await flush()
    const page = app.mount()
    const enable = button(page.render(), 'Enable plugin market')
    expect(enable.props.disabled).toBe(false)
    enable.props.onClick()
    await flush()
    expect(app.manager.setBundleEnabled).toHaveBeenCalledExactlyOnceWith('dshmarket', true)
    expect(app.manager.installBundle).not.toHaveBeenCalled()
    app.dispose()
  })

  it('reports failures and allows retry', async () => {
    const app = setup()
    await flush()
    app.manager.installBundle.mockResolvedValueOnce(changed({ application: 'failed', error: { code: 'operation-error', diagnostic: 'install rejected' } }))
    const page = app.mount()
    button(page.render(), 'Install plugin market').props.onClick()
    await flush()
    expect(text(page.render())).toContain('install rejected')
    expect(button(page.render(), 'Try again').props.disabled).toBe(false)
    button(page.render(), 'Try again').props.onClick()
    await flush()
    expect(app.manager.installBundle).toHaveBeenCalledTimes(2)
    app.dispose()
  })

  it('keeps zh and en dictionaries aligned and omits the install/update tab copy', () => {
    const app = setup()
    expect(Object.keys(app.dictionaries().zh).sort()).toEqual(Object.keys(app.dictionaries().en).sort())
    expect(Object.values(app.dictionaries().zh)).not.toContain('安装与更新')
    expect(Object.values(app.dictionaries().en)).not.toContain('Install and update')
    app.dispose()
  })

  it('cleans up events, style and subscriptions', () => {
    const app = setup()
    const style = app.getStyle()
    expect(style).toBeDefined()
    app.dispose()
    expect(style.remove).toHaveBeenCalledTimes(1)
    expect(app.events.size).toBe(0)
    expect(app.resetEvents.size).toBe(0)
  })
})

function hostSetup({ market, preset = [], plugins = true } = {}) {
  let exported
  let activeRender
  let inventory = []
  let releaseMarketService
  let restoreMarketService
  let controller
  const listeners = new Map()
  const entries = new Map()
  const mounted = new Map()
  const changedListeners = []
  const notify = (name) => { for (const listener of listeners.get(name) || []) listener() }
  const slotKey = (options) => `${options.name}:${options.id || options.key}`
  const slots = {
    entriesOfSlot: (name) => entries.get(name) || [],
    entries: (name) => entries.get(name) || [],
    subscribe(name, fn) {
      const list = listeners.get(name) || []
      list.push(fn)
      listeners.set(name, list)
      return () => listeners.set(name, (listeners.get(name) || []).filter((item) => item !== fn))
    },
    inject(name, register) {
      if (name === 'plugins.tab' && !plugins) return
      register()
    },
    register(options, Component) {
      const name = options.name
      const injected = typeof options.inject === 'function' ? options.inject() : undefined
      if (injected?.controller) controller = injected.controller
      const record = { options, component: Component, locale: options.locale, injected }
      const list = entries.get(name) || []
      list.push(record)
      entries.set(name, list)
      mounted.set(slotKey(options), { options, Component, injected })
      const dispose = () => {
        entries.set(name, (entries.get(name) || []).filter((item) => item !== record))
        if (mounted.get(slotKey(options))?.Component === Component) mounted.delete(slotKey(options))
        notify(name)
      }
      record.dispose = dispose
      notify(name)
      return dispose
    }
  }
  for (const options of preset) slots.register(options, () => null)
  const react = createReact()
  const sandbox = {
    document: { querySelector: () => undefined, createElement: () => ({ dataset: {} }), head: { appendChild() {} } },
    fetch: () => { throw new Error('HTTP calls are forbidden') },
    setTimeout: () => { throw new Error('Polling is forbidden') },
    __DSH_BOOT__: { entries: [{ id: 'dshmarket' }] },
    window: { __ModuleLoader__: { load({ factory }) { exported = factory(() => react.React) } } }
  }
  vm.runInNewContext(code, sandbox)
  exported.apply({
    remote: {
      pluginManager: {
        listBundles: async () => ok(inventory),
        setBundleEnabled: async () => { inventory = [bundle()]; return changed() },
        removeBundle: async () => { inventory = []; return changed({ stage: 'remove', enabled: false }) }
      },
      $on: (name, callback) => {
        if (name !== 'plugin-manager/changed') return () => {}
        changedListeners.push(callback)
        return () => {
          const index = changedListeners.indexOf(callback)
          if (index >= 0) changedListeners.splice(index, 1)
        }
      }
    },
    on: () => () => {},
    effect: (effect) => effect(),
    locale: { register() {}, bind: () => (key) => key },
    slots,
    inject(services, callback) {
      if (!services.includes('market') || !market) return
      restoreMarketService = () => callback({ market })
      releaseMarketService = callback({ market })
    }
  })
  return {
    entries,
    mounted,
    controller: () => controller,
    add(options) { return slots.register(options, () => null) },
    async setInventory(next) {
      inventory = next
      for (const callback of [...changedListeners]) await callback()
    },
    releaseMarket() {
      const release = releaseMarketService
      releaseMarketService = undefined
      if (typeof release === 'function') release()
    },
    mount(key) {
      const slot = mounted.get(key)
      const current = { index: 0, state: [] }
      return { render() {
        react.setActive(current)
        current.index = 0
        const tree = slot.Component(slot.injected || {})
        react.setActive(undefined)
        return tree
      } }
    }
  }
}

describe('composed market integration and settings ownership', () => {
  it('shows the market on the Plugins page when the installed market provides no Plugins tab', async () => {
    const render = vi.fn((props) => ({ type: 'market', props }))
    const host = hostSetup({ market: { render } })
    await flush()
    expect(host.entries.get('settings.section').filter(entry => entry.options.id === 'desktop-market-settings')).toHaveLength(1)
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(true)
    expect(host.mounted.get('plugins.tab:desktop-market').options.label()).toBe('nav')
    const tree = host.mounted.get('plugins.tab:desktop-market').Component({ renderFactorySlot: vi.fn() })
    expect(text(tree)).toBe('')
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ surface: 'plugins' }))
    expect([...host.mounted.keys()]).not.toContain('plugins.tab:desktop-market-management')
  })

  it('does not duplicate a Plugins tab the installed market owns', async () => {
    const host = hostSetup({
      market: { render: () => ({ type: 'market' }), settingsVisible: () => false },
      preset: [{ name: 'plugins.tab', id: 'dsh-market', locale: 'dsh-market' }]
    })
    await flush()
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(false)
    expect(host.entries.get('plugins.tab').filter(entry => entry.options.id === 'dsh-market')).toHaveLength(1)
    expect(host.mounted.has('settings.section:desktop-market-settings')).toBe(true)
  })

  it('keeps the desktop settings item even when the market hides its own settings entry', async () => {
    const host = hostSetup({ market: { render: () => null, settingsVisible: () => false } })
    await flush()
    expect(host.mounted.has('settings.section:desktop-market-settings')).toBe(true)
    expect(host.entries.get('settings.section').map(entry => entry.options.id)).toEqual(['desktop-market-settings'])
  })

  it('removes the fallback Plugins tab when the installed market is disabled or uninstalled', async () => {
    const host = hostSetup({ market: { render: () => ({ type: 'market' }) } })
    await flush()
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(true)
    await host.setInventory([bundle({ enabled: false })])
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(false)
    await host.setInventory([bundle({ enabled: true })])
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(true)
    await host.setInventory([])
    expect(host.mounted.has('plugins.tab:desktop-market')).toBe(false)
  })
})
