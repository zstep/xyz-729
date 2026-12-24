import { describe, expect, it, vi } from 'vitest'
import { apply, inject } from '../packages/pengbao-desktop-bots/src/index.jsx'
import { ModeContent } from '../packages/pengbao-desktop-bots/src/bot-mode-content.jsx'
import { LOCALE_NS, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function flattenChildren(node) {
  if (Array.isArray(node)) return node.flatMap(flattenChildren)
  if (!node || typeof node !== 'object') return [node]
  return [node, ...flattenChildren(node.props?.children)]
}

function createContext() {
  const registered = []
  const effects = []
  const slots = {
    inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
    register: vi.fn((config, component) => {
      registered.push({ config, component })
      return () => {}
    })
  }
  const locale = {
    register: vi.fn(() => () => {}),
    bind: () => (key, params) => resolveMessage('zh', key, params),
    getSnapshot: () => ({ active: 'zh' }),
    subscribe: () => () => {}
  }
  const ctx = {
    slots,
    locale,
    sessions: { refresh: vi.fn(), list: { getSnapshot: () => ({ ids: [], byId: {} }), subscribe: () => () => {} } },
    uiWorkspace: { openSession: vi.fn(), startSession: vi.fn() },
    layout: { selectPanel: vi.fn() },
    effect: vi.fn(setup => {
      const cleanup = setup()
      effects.push(cleanup)
      return cleanup
    })
  }
  return {
    ctx,
    slots,
    registered,
    cleanup() {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  }
}

describe('desktop.mode.content wrapper', () => {
  it('renders work and resizeHandle exactly once without touching columns', () => {
    const work = { type: 'work-sentinel', props: { className: 'centerCol' } }
    const resizeHandle = { type: 'handle-sentinel', props: { 'data-side': 'rightbar' } }
    const element = ModeContent({
      work,
      resizeHandle,
      columns: 'minmax(400px, 1fr) minmax(0px, 400px)'
    })
    expect(element.type).toBe('div')
    expect(element.props['data-pengbao-mode-content']).toBe('')
    expect(element.props.style).toEqual({ display: 'contents' })
    const flattened = flattenChildren(element)
    expect(flattened.filter(node => node === work)).toHaveLength(1)
    expect(flattened.filter(node => node === resizeHandle)).toHaveLength(1)
    expect(JSON.stringify(element)).not.toContain('minmax(400px')
  })

  it('is registered as the single desktop.mode.content occupant and nowhere else duplicates it', () => {
    const { ctx, registered, cleanup } = createContext()
    try {
      apply(ctx)
      const contents = registered.filter(({ config }) => config.name === 'desktop.mode.content')
      expect(contents).toHaveLength(1)
      expect(contents[0].config).toMatchObject({ name: 'desktop.mode.content', locale: LOCALE_NS })
      expect(contents[0].config.priority).toBeUndefined()
      expect(contents[0].component).toBe(ModeContent)
      expect(registered.filter(({ config }) => config.name === 'main').map(({ config }) => config.key)).toEqual(['bot-market'])
      expect(registered.filter(({ config }) => config.name === 'sidebar.panellist')).toEqual([])
      expect(registered.filter(({ config }) => config.name === 'sidebar.workspaces.collection')).toEqual([])
      expect(registered.filter(({ config }) => config.name === 'sidebar.workspaces.session.menu.item')).toEqual([])
      expect(inject).toEqual(['slots', 'locale', 'sessions', 'uiWorkspace', 'layout'])
    } finally {
      cleanup()
    }
  })
})
