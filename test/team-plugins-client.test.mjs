import { readFile } from 'node:fs/promises'
import { describe, expect, it, vi } from 'vitest'

let cachedClient
async function loadClient() {
  if (cachedClient) return cachedClient
  let definition
  globalThis.window = { __ModuleLoader__: { load: value => { definition = value } } }
  await import('../packages/pengbao-desktop-team-plugins/client.js')
  const React = {
    createElement: () => null,
    useState: value => [value, () => {}],
    useEffect: () => {},
    useCallback: fn => fn,
    useMemo: fn => fn(),
    useRef: value => ({ current: value }),
    useSyncExternalStore: () => null
  }
  const fakeRequire = name => {
    if (name === 'react') return React
    return {}
  }
  cachedClient = definition.factory(fakeRequire)
  return cachedClient
}

describe('team plugins client', () => {
  it('registers the 团队 plugins tab', async () => {
    const client = await loadClient()
    const register = vi.fn(() => () => {})
    const inject = vi.fn((_name, callback) => callback())
    client.apply({ effect: fn => fn(), slots: { inject, register } })
    expect(inject).toHaveBeenCalledWith('plugins.tab', expect.any(Function))
    expect(register).toHaveBeenCalledOnce()
    const entry = register.mock.calls[0][0]
    expect(entry).toMatchObject({ name: 'plugins.tab', id: 'team-plugins', order: 20 })
    expect(entry.label()).toMatch(/团队|Team/)
  })

  it('builds Grants visibility public, private and selected', async () => {
    const client = await loadClient()
    expect(client.buildVisibilityGrants('public')).toEqual([
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])
    expect(client.buildVisibilityGrants('private')).toEqual([])
    expect(client.buildVisibilityGrants('selected', { users: ['u1'], groups: ['g1', 'g1'], teams: ['t1'] })).toEqual([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'read' },
      { principal_type: 'team', principal_id: 't1', permission: 'read' }
    ])
    expect(() => client.buildVisibilityGrants('selected', {})).toThrow()
    expect(client.buildVisibilityGrants('groups', { groups: ['g1'] })).toEqual([
      { principal_type: 'group', principal_id: 'g1', permission: 'read' }
    ])
  })

  it('hides selected scope for legacy backends', async () => {
    const client = await loadClient()
    expect(client.permissionOptions({ capabilities: { accessGrants: true } }).map(option => option.value)).toEqual(['public', 'private', 'selected'])
    expect(client.permissionOptions({ groups: [] }).map(option => option.value)).toEqual(['everyone', 'groups', 'private'])
  })

  it('normalizes grants for saving', async () => {
    const client = await loadClient()
    expect(client.normalizeAccessGrantsForSave([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'write' },
      { principal_type: 'team', principal_id: '*', permission: 'read' }
    ])).toEqual([{ principal_type: 'user', principal_id: 'u1', permission: 'read' }])
    expect(client.normalizeAccessGrantsForSave([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])).toEqual([{ principal_type: 'user', principal_id: '*', permission: 'read' }])
  })

  it('summarizes visibility', async () => {
    const client = await loadClient()
    expect(client.visibilitySummary({ visibility: 'everyone' })).toMatch(/公开|Public/)
    expect(client.visibilitySummary({ visibility: 'groups' })).toMatch(/群组|groups/)
    expect(client.visibilitySummary({ visibility: 'private', mine: true })).toMatch(/仅自己|Only me|私有|Private/)
    expect(client.visibilitySummary({ accessScope: 'selected', visibility: 'private', mine: true })).toMatch(/指定|Selected/)
  })

  it('publishes web-style private access lists and public grants', async () => {
    const client = await loadClient()
    expect(client.buildPublishGrants('public')).toEqual([
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])
    expect(client.buildPublishGrants('private')).toEqual([])
    expect(client.buildPublishGrants('selected', {})).toEqual([])
    expect(client.buildPublishGrants('selected', {
      users: [{ id: 'u1', name: 'Alice' }],
      groups: ['g1', 'g1'],
      teams: ['t1']
    })).toEqual([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'read' },
      { principal_type: 'team', principal_id: 't1', permission: 'read' }
    ])
  })

  it('reads existing grants back into the web-style access selection', async () => {
    const client = await loadClient()
    expect(client.selectionFromGrants([
      { principal_type: 'user', principal_id: '*', permission: 'read' }
    ])).toEqual({ mode: 'public', users: [], groups: [], teams: [] })
    expect(client.selectionFromGrants([
      { principal_type: 'user', principal_id: 'u1', permission: 'read' },
      { principal_type: 'group', principal_id: 'g1', permission: 'read' },
      { principal_type: 'team', principal_id: 't1', permission: 'read' }
    ])).toEqual({ mode: 'private', users: ['u1'], groups: ['g1'], teams: ['t1'] })
    expect(client.selectionFromGrants([])).toEqual({ mode: 'private', users: [], groups: [], teams: [] })
    expect(client.selectionFromGrants(undefined)).toEqual({ mode: 'private', users: [], groups: [], teams: [] })
  })

  it('styles the team tab and publish modal with host light/dark design tokens', async () => {
    const source = await readFile(new URL('../packages/pengbao-desktop-team-plugins/client.js', import.meta.url), 'utf8')
    const css = /style\.textContent = `([\s\S]*?)`/.exec(source)?.[1] ?? ''
    expect(css).not.toBe('')
    expect(css).not.toMatch(/var\(--dsh-/)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).toMatch(/\.dshTpPage\{[^}]*color:var\(--dsw-alias-label-primary\)/)
    expect(css).toMatch(/\.dshTpCard\{[^}]*background:var\(--dsw-alias-bg-module-platform\)/)
    expect(css).toMatch(/\.dshTpModal\{[^}]*background:var\(--dsw-alias-bg-layer-1\)[^}]*color:var\(--dsw-alias-label-primary\)/)
    expect(css).toMatch(/\.dshTpField input:not\(\[type=checkbox\]\),\.dshTpField textarea,\.dshTpField select\{[^}]*background:var\(--dsw-alias-bg-layer-1\)[^}]*color:var\(--dsw-alias-label-primary\)/)
    expect(css).toMatch(/\.dshTpField>label\{[^}]*color:var\(--dsw-alias-label-primary\)/)
    expect(css).toContain('body[data-ds-dark-theme] .dshTpAvatarGroup')
    expect(css).toContain('var(--dsw-alias-button-primary-fill)')
    expect(css).toContain('var(--dsw-alias-state-error-primary)')
  })

  it('keeps built-in categories so the publish form works when the catalog is unavailable', async () => {
    const client = await loadClient()
    expect(client.DEFAULT_CATEGORIES.map(item => item.id)).toEqual([
      'general', 'office', 'data', 'development', 'design', 'sales', 'finance', 'hr', 'other'
    ])
  })
})
