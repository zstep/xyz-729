import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

const projectRoot = path.resolve(import.meta.dirname, '..')

interface Registration {
  config: { name: string; id?: string; order?: number }
  component: (props: Record<string, unknown>) => unknown
}

describe('desktop client plugin failure notice', () => {
  it('renders isolated client module failures with diagnostics and recovery actions', async () => {
    const source = await readFile(path.join(projectRoot, 'packages', 'pengbao-desktop-client-ui', 'client.js'), 'utf8')
    let definition: { factory: (require: (id: string) => unknown) => { apply(ctx: unknown): void } } | undefined
    const document = {
      documentElement: { lang: 'zh-CN' },
      getElementById: vi.fn(() => null),
      createElement: vi.fn(() => ({ id: '', dataset: {}, textContent: '', remove: vi.fn() })),
      head: { appendChild: vi.fn() }
    }
    const reload = vi.fn()
    const sandboxWindow = {
      location: { reload },
      __ModuleLoader__: { load: (value: typeof definition) => { definition = value } }
    }
    vm.runInNewContext(source, {
      document,
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      navigator: { language: 'zh-CN' },
      window: sandboxWindow
    })
    expect(definition).toBeDefined()
    const createElement = (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({
      type,
      props: { ...props, children }
    })
    const React = {
      createElement,
      useState: (initial: unknown) => [typeof initial === 'function' ? (initial as () => unknown)() : initial, vi.fn()],
      useEffect: (effect: () => unknown) => { effect() }
    }
    const plugin = definition!.factory(id => {
      if (id === 'react') return React
      if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return {}
      throw new Error(`Unexpected client dependency: ${id}`)
    })
    const listeners = new Set<() => void>()
    const snapshot = {
      syncing: false,
      failures: [
        { id: 'dsh-mobile-plugin', message: 'Error: mobile client activation failed' },
        { id: 'broken-market', message: 'TypeError: incompatible API' }
      ]
    }
    const modules = {
      entries: {
        state: {
          getSnapshot: () => snapshot,
          subscribe: (listener: () => void) => {
            listeners.add(listener)
            return () => listeners.delete(listener)
          }
        }
      }
    }
    const registrations: Registration[] = []
    const slots = {
      inject: (_name: string, callback: () => unknown) => callback(),
      register: (config: Registration['config'], component: Registration['component']) => {
        registrations.push({ config, component })
        return () => undefined
      }
    }
    plugin.apply({
      slots,
      theme: { overrideTokens: vi.fn(() => () => undefined) },
      locale: { register: () => () => undefined, bind: () => (key: string) => key },
      effect: (setup: () => (() => void) | undefined) => setup(),
      get: (name: string) => name === 'modules' ? modules : undefined
    })

    const registration = registrations.find(({ config }) => config.id === 'desktop-client-plugin-failures')
    expect(registration).toBeDefined()
    expect(registration!.config).toMatchObject({ name: 'shell.overlay', id: 'desktop-client-plugin-failures' })
    const notice = registration!.component({}) as { type: string; props: Record<string, unknown> }
    expect(notice.type).toBe('div')
    expect(notice.props).toMatchObject({ role: 'alert', className: 'dsh-client-plugin-failures' })
    const text = JSON.stringify(notice.props.children)
    expect(text).toContain('title')
    expect(text).toContain('dsh-mobile-plugin: Error: mobile client activation failed')
    expect(text).toContain('broken-market: TypeError: incompatible API')
    expect(text).toContain('description')
    expect(text).toContain('reload')
    expect(listeners.size).toBe(1)
  })

  it('renders nothing when no client module failures are reported', async () => {
    const source = await readFile(path.join(projectRoot, 'packages', 'pengbao-desktop-client-ui', 'client.js'), 'utf8')
    let definition: { factory: (require: (id: string) => unknown) => { apply(ctx: unknown): void } } | undefined
    const document = {
      documentElement: { lang: 'en-US' },
      getElementById: vi.fn(() => null),
      createElement: vi.fn(() => ({ id: '', dataset: {}, textContent: '', remove: vi.fn() })),
      head: { appendChild: vi.fn() }
    }
    vm.runInNewContext(source, {
      document,
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
      navigator: { language: 'en-US' },
      window: { location: { reload: vi.fn() }, __ModuleLoader__: { load: (value: typeof definition) => { definition = value } } }
    })
    const React = {
      createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => ({ type, props: { ...props, children } }),
      useState: (initial: unknown) => [initial, vi.fn()],
      useEffect: (effect: () => unknown) => { effect() }
    }
    const plugin = definition!.factory(id => id === 'react' ? React : {})
    const registrations: Registration[] = []
    plugin.apply({
      slots: {
        inject: (_name: string, callback: () => unknown) => callback(),
        register: (config: Registration['config'], component: Registration['component']) => {
          registrations.push({ config, component })
          return () => undefined
        }
      },
      theme: { overrideTokens: vi.fn(() => () => undefined) },
      locale: { register: () => () => undefined, bind: () => (key: string) => key },
      effect: (setup: () => (() => void) | undefined) => setup(),
      get: (name: string) => name === 'modules' ? { entries: { state: { getSnapshot: () => ({ syncing: false, failures: [] }), subscribe: () => () => undefined } } } : undefined
    })
    const registration = registrations.find(({ config }) => config.id === 'desktop-client-plugin-failures')
    expect(registration).toBeDefined()
    expect(registration!.component({})).toBeNull()
  })
})
