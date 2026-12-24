import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import * as csstree from 'css-tree'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BOTS_CSS, BOTS_STYLE_ID } from '../packages/pengbao-desktop-bots/src/styles.js'
import { BOT_SHELL_CSS, BOT_SHELL_STYLE_ID } from '../packages/pengbao-desktop-bots/src/shell-styles.js'
import { LOCALE_NS, dictionaries, errorMessage, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { BotsApiError, createDesktopBotsApi } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'
import { createBotsStore } from '../packages/pengbao-desktop-bots/src/store.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const clientPath = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'client.js')

function placeholders(value) {
  return [...String(value).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map(match => match[1]).sort()
}

function createFakeDocument({ existing = null } = {}) {
  let node = existing
  const created = []
  const removed = []
  return {
    getElementById: vi.fn(id => (node && node.id === id ? node : null)),
    createElement: vi.fn(tag => {
      const element = {
        tagName: String(tag).toUpperCase(),
        id: '',
        textContent: '',
        remove: vi.fn(() => {
          removed.push(element)
          if (node === element) node = null
        })
      }
      created.push(element)
      return element
    }),
    head: {
      appendChild: vi.fn(element => {
        node = element
      })
    },
    created,
    removed,
    get node() {
      return node
    }
  }
}

function createSandbox(document) {
  let definition
  const fetch = vi.fn(async (url, init = {}) => {
    if (String(url) === '/api/bot/feed') return { ok: false, status: 503, body: null }
    if (String(url) === '/api/bot') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          value: { revision: 1, mainBotId: null, mainBotIds: [], bots: [], work: { bots: {}, approvals: [] } }
        })
      }
    }
    expect(init.credentials).toBe('same-origin')
    return { ok: true, status: 200, json: async () => ({}) }
  })
  vm.runInNewContext(readFileSync(clientPath, 'utf8'), {
    window: { __ModuleLoader__: { load(value) { definition = value } } },
    document,
    navigator: { language: 'zh-CN' },
    fetch,
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    URLSearchParams,
    AbortController,
    TextDecoder,
    TextEncoder
  })
  return { definition, fetch }
}

function loadClient(document) {
  const { definition, fetch } = createSandbox(document)
  expect(definition).toBeDefined()
  const required = []
  const react = { createElement: vi.fn() }
  const client = definition.factory(name => {
    required.push(name)
    if (name === 'react') return react
    throw new Error(`Unexpected require: ${name}`)
  })
  return { definition, client, required, fetch }
}

function createContext(document, { existing = null } = {}) {
  const effects = []
  const localeDispose = vi.fn()
  const locale = {
    register: vi.fn(() => localeDispose),
    getSnapshot: () => ({ active: 'zh' }),
    bind: () => key => key
  }
  const slots = {
    inject: vi.fn((_name, callback) => (typeof callback === 'function' ? callback() : () => {})),
    register: vi.fn(() => () => {})
  }
  const ctx = {
    slots,
    locale,
    sessions: { refresh: vi.fn() },
    uiWorkspace: { openSession: vi.fn() },
    layout: { selectPanel: vi.fn() },
    effect: vi.fn((setup, _description) => {
      const cleanup = setup()
      effects.push(cleanup)
      return cleanup
    })
  }
  return {
    ctx,
    effects,
    locale,
    localeDispose,
    slots,
    cleanup() {
      for (const cleanup of [...effects].reverse()) {
        if (typeof cleanup === 'function') cleanup()
      }
    }
  }
}

beforeAll(() => {
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'bot:ui:build'], {
    cwd: projectRoot,
    stdio: 'pipe',
    timeout: 120_000
  })
})

describe('locales', () => {
  it('keeps zh and en keys, placeholders and non-empty values aligned', () => {
    expect(LOCALE_NS).toBe('pengbao-desktop-bots')
    const zhKeys = Object.keys(dictionaries.zh).sort()
    const enKeys = Object.keys(dictionaries.en).sort()
    expect(zhKeys).toEqual(enKeys)
    expect(zhKeys.length).toBeGreaterThan(0)
    for (const key of zhKeys) {
      const zh = dictionaries.zh[key]
      const en = dictionaries.en[key]
      expect(typeof zh, key).toBe('string')
      expect(typeof en, key).toBe('string')
      expect(zh.trim(), key).not.toBe('')
      expect(en.trim(), key).not.toBe('')
      expect(placeholders(zh), key).toEqual(placeholders(en))
    }
    for (const key of ['nav.bots', 'nav.market', 'error.invalid', 'error.notFound', 'error.stale', 'error.refused', 'error.desktopTooOld', 'error.relogin', 'error.forbidden', 'error.tooLarge', 'error.unavailable', 'error.failed']) {
      expect(zhKeys).toContain(key)
    }
  })

  it('resolves zh, falls back to en for any other locale, interpolates params and keeps unknown keys', () => {
    expect(resolveMessage('zh', 'nav.bots')).toBe(dictionaries.zh['nav.bots'])
    expect(resolveMessage('zh-CN', 'nav.bots')).toBe(dictionaries.zh['nav.bots'])
    expect(resolveMessage('en', 'nav.bots')).toBe(dictionaries.en['nav.bots'])
    expect(resolveMessage('ja', 'nav.bots')).toBe(dictionaries.en['nav.bots'])
    expect(resolveMessage('fr-FR', 'nav.bots')).toBe(dictionaries.en['nav.bots'])
    expect(resolveMessage('en', 'missing.key')).toBe('missing.key')
    expect(resolveMessage('zh', 'greet', { name: '鹏宝', count: 2 })).toBe('greet')
    expect(resolveMessage('en', 'format.check')).toBe('format.check')
  })

  it('interpolates placeholder parameters and keeps missing placeholders intact', () => {
    expect(resolveMessage('zh', 'common.selected', { count: 3 })).toBe('已选择 3 项')
    expect(resolveMessage('en', 'common.selected', { count: 3 })).toBe('3 selected')
    expect(resolveMessage('en', 'common.selected', {})).toBe('{count} selected')
    expect(resolveMessage('zh', 'common.selected')).toBe('已选择 {count} 项')
  })

  it('maps BotRpcError codes and BotsApiError statuses to localized messages', () => {
    const t = key => resolveMessage('zh', key)
    expect(errorMessage(t, new BotRpcError('bot/invalid', 'bad', 400))).toBe(t('error.invalid'))
    expect(errorMessage(t, new BotRpcError('bot/not-found', 'missing', 404))).toBe(t('error.notFound'))
    expect(errorMessage(t, new BotRpcError('bot/stale', 'x', 200))).toBe(t('error.stale'))
    expect(errorMessage(t, new BotRpcError('bot/refused', 'x', 200))).toBe(t('error.refused'))
    expect(errorMessage(t, new BotRpcError('bot/desktop-too-old', 'x', 409))).toBe(t('error.desktopTooOld'))
    expect(errorMessage(t, new BotRpcError('bot/error', 'boom', 500))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('unauthorized', 401))).toBe(t('error.relogin'))
    expect(errorMessage(t, new BotsApiError('forbidden', 403))).toBe(t('error.forbidden'))
    expect(errorMessage(t, new BotsApiError('missing', 404))).toBe(t('error.notFound'))
    expect(errorMessage(t, new BotsApiError('版本已存在', 409, 'bot/conflict'))).toBe('版本已存在')
    expect(errorMessage(t, new BotsApiError('', 409))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('too large', 413))).toBe(t('error.tooLarge'))
    expect(errorMessage(t, new BotsApiError('bad gateway', 502))).toBe(t('error.unavailable'))
    expect(errorMessage(t, new BotsApiError('unavailable', 503))).toBe(t('error.unavailable'))
    expect(errorMessage(t, new BotsApiError('other', 500))).toBe(t('error.failed'))
    expect(errorMessage(t, new Error('plain'))).toBe(t('error.failed'))
  })
})

const themeCssPath = path.join(
  projectRoot,
  'node_modules',
  '@deepseek-ai',
  'dsh-client-ui-theme',
  'src',
  'styles',
  'design-platform.css'
)

function readThemeVariables() {
  const ast = csstree.parse(readFileSync(themeCssPath, 'utf8'))
  const scopes = { light: new Map(), dark: new Map() }
  csstree.walk(ast, node => {
    if (node.type !== 'Rule') return
    const selector = csstree.generate(node.prelude).trim()
    const target = selector === 'body' ? scopes.light : selector === 'body[data-ds-dark-theme]' ? scopes.dark : null
    if (target === null) return
    csstree.walk(node.block, child => {
      if (child.type === 'Declaration' && child.property.startsWith('--dsw-')) {
        target.set(child.property, csstree.generate(child.value).trim())
      }
    })
  })
  return scopes
}

function resolveThemeVar(name, variables, seen = new Set()) {
  if (seen.has(name)) return undefined
  seen.add(name)
  const raw = variables.get(name)
  if (raw === undefined) return undefined
  const reference = /^var\((--[a-z0-9-]+)\)$/i.exec(raw.trim())
  if (reference !== null) return resolveThemeVar(reference[1], variables, seen)
  return raw
}

function parseRgbColor(value) {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i.exec(String(value ?? '').trim())
  if (match === null) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function relativeLuminance([red, green, blue]) {
  const channel = value => {
    const normalized = value / 255
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

function contrastRatio(foreground, background) {
  const first = relativeLuminance(foreground)
  const second = relativeLuminance(background)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

describe('BOTS_CSS', () => {
  it('scopes every rule to .dshBots or the dark theme override and uses only theme colors', () => {
    expect(BOTS_STYLE_ID).toBe('dsh-bots-style')
    expect(BOTS_CSS).not.toContain('!important')
    expect(BOTS_CSS).not.toContain('[data-slot')
    expect(BOTS_CSS).not.toContain('.dshDesktop')
    expect(BOTS_CSS).not.toMatch(/#[0-9a-f]{3,8}\b/iu)
    expect(BOTS_CSS).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/iu)

    const ast = csstree.parse(BOTS_CSS)
    const selectors = []
    const declarations = []
    const rules = []
    csstree.walk(ast, node => {
      if (node.type !== 'Rule') return
      const selectorTexts = []
      const prelude = node.prelude
      if (prelude?.type === 'SelectorList') {
        for (const selector of prelude.children) selectorTexts.push(csstree.generate(selector).trim())
      } else {
        selectorTexts.push(csstree.generate(prelude).trim())
      }
      const ruleDeclarations = new Map()
      csstree.walk(node.block, child => {
        if (child.type !== 'Declaration') return
        const property = child.property.toLowerCase()
        const value = csstree.generate(child.value).trim()
        ruleDeclarations.set(property, value)
        declarations.push({ property, value })
      })
      for (const selector of selectorTexts) {
        selectors.push(selector)
        rules.push({ selector, declarations: ruleDeclarations })
      }
    })
    expect(selectors.length).toBeGreaterThan(10)
    for (const selector of selectors) {
      const allowed = selector.startsWith('.dshBots') || selector.startsWith('body[data-ds-dark-theme] .dshBots')
      expect(allowed, selector).toBe(true)
      expect(selector).not.toContain('.dshDesktop')
      expect(selector).not.toContain('[data-slot')
    }

    const colorProperties = new Set([
      'color', 'background', 'background-color', 'border', 'border-color',
      'border-top', 'border-right', 'border-bottom', 'border-left',
      'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
      'outline', 'outline-color', 'box-shadow', 'fill', 'stroke', 'text-decoration-color', 'caret-color'
    ])
    for (const { property, value } of declarations) {
      if (!colorProperties.has(property)) continue
      let rest = value
        .replace(/var\(--dsw-[a-z0-9-]+\)/gi, '')
        .replace(/color-mix\(/gi, '')
        .replace(/\)/g, '')
        .replace(/\b(?:in|srgb|srgb-linear|oklab|oklch|transparent|currentColor|inherit|none|solid|dashed|dotted|inset|auto|hidden)\b/gi, '')
        .replace(/-?(?:\d*\.\d+|\d+)(?:px|rem|em|%|s|ms|deg)?/gi, '')
        .replace(/[\s,]/g, '')
      expect(rest, `${property}: ${value}`).toBe('')
    }

    // Every --dsw-* token referenced by the stylesheet must exist in the
    // bundled DSH theme (light or dark), so hover/background tokens cannot drift.
    const themeScopes = readThemeVariables()
    const knownTokens = new Set([...themeScopes.light.keys(), ...themeScopes.dark.keys()])
    const usedTokens = [...new Set([...BOTS_CSS.matchAll(/var\((--dsw-[a-z0-9-]+)\)/g)].map(match => match[1]))]
    expect(usedTokens.length).toBeGreaterThan(10)
    for (const token of usedTokens) {
      expect(knownTokens.has(token), token).toBe(true)
    }
    expect(usedTokens).toContain('--dsw-alias-interactive-bg-hover')
    expect(usedTokens).toContain('--dsw-alias-label-primary-foreground')

    // Primary buttons use the theme's inverse foreground token in both themes
    // (light: light text on dark fill; dark: dark text on light fill), with no
    // dark-theme override that would drop contrast.
    const primaryButtonRule = rules.find(rule => rule.selector === '.dshBotsBtnPrimary')
    expect(primaryButtonRule).toBeDefined()
    expect(primaryButtonRule.declarations.get('color')).toBe('var(--dsw-alias-label-primary-foreground)')
    expect(rules.some(rule => rule.selector === 'body[data-ds-dark-theme] .dshBotsBtnPrimary')).toBe(false)
    for (const theme of ['light', 'dark']) {
      const variables = theme === 'dark' ? new Map([...themeScopes.light, ...themeScopes.dark]) : themeScopes.light
      const fill = parseRgbColor(resolveThemeVar('--dsw-alias-button-primary-fill', variables))
      const hover = parseRgbColor(resolveThemeVar('--dsw-alias-button-primary-hover', variables))
      const text = parseRgbColor(resolveThemeVar('--dsw-alias-label-primary-foreground', variables))
      expect(fill, `${theme} fill`).not.toBeNull()
      expect(hover, `${theme} hover`).not.toBeNull()
      expect(text, `${theme} text`).not.toBeNull()
      expect(contrastRatio(fill, text), `${theme} primary contrast`).toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(hover, text), `${theme} primary hover contrast`).toBeGreaterThanOrEqual(4.5)
    }

    expect(BOTS_CSS).toContain('.dshBotsPage')
    expect(BOTS_CSS).toContain('.dshBotsCard')
    expect(BOTS_CSS).toContain('.dshBotsBadge')
    expect(BOTS_CSS).toContain('.dshBotsSkillRow')
    expect(BOTS_CSS).toContain('.dshBotsSkillConsent')
    expect(BOTS_CSS).toContain('.dshBotsBtn')
    expect(BOTS_CSS).toContain('.dshBotsBtnPrimary')
    expect(BOTS_CSS).toContain('.dshBotsModalBackdrop')
    expect(BOTS_CSS).toContain('.dshBotsModal')
    expect(BOTS_CSS).toContain('.dshBotsField')
    expect(BOTS_CSS).toContain('.dshBotsChips')
    expect(BOTS_CSS).toContain('.dshBotsList')
    expect(BOTS_CSS).toContain('.dshBotsGroup')
    expect(BOTS_CSS).toContain('.dshBotsAvatar')
    expect(BOTS_CSS).toContain('.dshBotsStatusRunning')
    expect(BOTS_CSS).toContain('.dshBotsStatusApproval')
    expect(BOTS_CSS).toContain('body[data-ds-dark-theme] .dshBotsStatusApproval')
    expect(BOTS_CSS).toContain('var(--dsw-static-amber-400)')
    expect(BOTS_CSS).toContain('outline: 2px solid var(--dsw-alias-state-business-primary)')
    expect(BOTS_CSS).toMatch(/@media\s*\(\s*hover:\s*hover\s*\)/)
    expect(BOTS_CSS).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/)
  })
})

describe('client source static audit', () => {
  const srcDir = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'src')
  const sources = readdirSync(srcDir)
    .filter(name => name.endsWith('.jsx'))
    .sort()
    .map(name => ({ name, source: readFileSync(path.join(srcDir, name), 'utf8') }))
  const forbiddenSlots = [
    'sidebar',
    'sidebar.brand.mark',
    'sidebar.brand.name',
    'sidebar.settings',
    'sidebar.primaryNavigation',
    'sidebar.workspaces'
  ]

  it('includes bot-skills.jsx in the static style, color and slot audit', () => {
    expect(sources.some(entry => entry.name === 'bot-skills.jsx')).toBe(true)
    for (const { name, source } of sources) {
      expect(source, name).not.toContain('!important')
      expect(source, name).not.toContain('[data-slot')
      expect(source, name).not.toContain('.dshDesktop')
      expect(source, name).not.toMatch(/#[0-9a-f]{3,8}\b/iu)
      expect(source, name).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/iu)
      for (const match of source.matchAll(/var\((--[a-z0-9-]+)\)/gi)) {
        expect(match[1], `${name}: ${match[1]}`).toMatch(/^--dsw-/i)
      }
      for (const slot of forbiddenSlots) {
        expect(source, `${name}: ${slot}`).not.toMatch(new RegExp(`name:\\s*['"]${slot.replaceAll('.', '\\.')}['"]`))
      }
    }
  })

  it('includes bot-connectors.jsx in the static audit and keeps secrets out of renderer storage and logging', () => {
    const entry = sources.find(item => item.name === 'bot-connectors.jsx')
    expect(entry).toBeTruthy()
    expect(entry.source).not.toMatch(/localStorage|sessionStorage/u)
    expect(entry.source).not.toMatch(/\bconsole\s*\./u)
  })

  it('includes bot-tasks.jsx in the static audit and keeps task UI free of storage or logging', () => {
    const entry = sources.find(item => item.name === 'bot-tasks.jsx')
    expect(entry).toBeTruthy()
    expect(entry.source).not.toMatch(/localStorage|sessionStorage/u)
    expect(entry.source).not.toMatch(/\bconsole\s*\./u)
    expect(entry.source).toContain('data-schedules-runtime-note')
    expect(BOTS_CSS).toContain('.dshBotsTaskRow')
    expect(BOTS_CSS).toContain('.dshBotsJobOutput')
  })

  it('includes bot-browser.jsx in the static audit and keeps browser UI free of storage or logging', () => {
    const entry = sources.find(item => item.name === 'bot-browser.jsx')
    expect(entry).toBeTruthy()
    expect(entry.source).not.toMatch(/localStorage|sessionStorage/u)
    expect(entry.source).not.toMatch(/\bconsole\s*\./u)
    expect(entry.source).toContain('data-browser-status')
    expect(entry.source).toContain('data-browser-restart-note')
    expect(BOTS_CSS).toContain('.dshBotsBrowserStatus')
    expect(BOTS_CSS).toContain('.dshBotsBrowserForm')
  })
})

describe('built client plugin', () => {
  it('builds a module-loader bundle that only requires react and exports apply/inject', () => {
    const source = readFileSync(clientPath, 'utf8')
    const requireIds = [...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/g)].map(match => match[1])
    expect(requireIds.length).toBeGreaterThan(0)
    expect(requireIds.every(id => id === 'react')).toBe(true)
    expect(source).toContain('exports.apply')

    const document = createFakeDocument()
    const { definition, client, required } = loadClient(document)
    expect(definition.id).toBe('pengbao-desktop-bots')
    expect(typeof definition.factory).toBe('function')
    expect(client.inject).toEqual(['slots', 'locale', 'sessions', 'uiWorkspace', 'layout'])
    expect(typeof client.apply).toBe('function')
    expect(required.length).toBeGreaterThan(0)
    expect(required.every(id => id === 'react')).toBe(true)
  })

  it('registers locale, styles and additive slots through effects, starts the store, and releases everything on cleanup', () => {
    const document = createFakeDocument()
    const { client } = loadClient(document)
    const { ctx, effects, locale, localeDispose, slots, cleanup } = createContext(document)
    client.apply(ctx)

    expect(locale.register).toHaveBeenCalledOnce()
    expect(locale.register).toHaveBeenCalledWith(LOCALE_NS, expect.objectContaining({ zh: expect.any(Object), en: expect.any(Object) }))
    expect(document.created).toHaveLength(2)
    const legacyStyle = document.created[0]
    expect(legacyStyle.id).toBe(BOTS_STYLE_ID)
    expect(legacyStyle.tagName).toBe('STYLE')
    expect(legacyStyle.textContent).toBe(BOTS_CSS)
    const shellStyle = document.created[1]
    expect(shellStyle.id).toBe(BOT_SHELL_STYLE_ID)
    expect(shellStyle.tagName).toBe('STYLE')
    expect(shellStyle.textContent).toBe(BOT_SHELL_CSS)
    expect(document.head.appendChild).toHaveBeenCalledWith(legacyStyle)
    expect(document.head.appendChild).toHaveBeenCalledWith(shellStyle)
    expect(document.node).toBe(shellStyle)
    expect(effects.length).toBeGreaterThanOrEqual(3)

    const registered = slots.register.mock.calls.map(([config]) => config)
    const forbidden = [
      'sidebar',
      'sidebar.brand.mark',
      'sidebar.brand.name',
      'sidebar.settings',
      'sidebar.primaryNavigation',
      'sidebar.workspaces',
      'sidebar.panellist',
      'sidebar.workspaces.collection',
      'sidebar.workspaces.session.menu.item'
    ]
    for (const config of registered) {
      expect(forbidden).not.toContain(config.name)
    }
    expect(registered).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'sidebar.session.action', id: 'pengbao-mode-switcher', order: 100, locale: LOCALE_NS }),
      expect.objectContaining({ name: 'desktop.mode.content', locale: LOCALE_NS }),
      expect.objectContaining({ name: 'main', key: 'bot-market', locale: LOCALE_NS })
    ]))
    expect(registered.filter(config => config.name === 'main').map(config => config.key)).toEqual(['bot-market'])
    const marketConfig = registered.find(config => config.name === 'main' && config.key === 'bot-market')
    expect(typeof marketConfig.inject).toBe('function')
    expect(typeof marketConfig.inject().store.getSnapshot).toBe('function')
    expect(slots.inject).toHaveBeenCalledWith('sidebar.session.action', expect.any(Function))
    expect(slots.inject).toHaveBeenCalledWith('desktop.mode.content', expect.any(Function))
    expect(slots.inject).toHaveBeenCalledWith('main', expect.any(Function))

    cleanup()
    expect(legacyStyle.remove).toHaveBeenCalledOnce()
    expect(shellStyle.remove).toHaveBeenCalledOnce()
    expect(document.node).toBeNull()
    expect(localeDispose).toHaveBeenCalledOnce()
  })

  it('does not duplicate an existing style element and removes it on cleanup', () => {
    const existing = { id: BOTS_STYLE_ID, textContent: 'existing', remove: vi.fn() }
    const document = createFakeDocument({ existing })
    const { client } = loadClient(document)
    const { ctx, cleanup } = createContext(document)
    client.apply(ctx)

    // The legacy style is reused; only the new shell style is created.
    expect(document.created).toHaveLength(1)
    expect(document.created[0].id).toBe(BOT_SHELL_STYLE_ID)
    expect(document.head.appendChild).toHaveBeenCalledWith(document.created[0])
    cleanup()
    expect(existing.remove).toHaveBeenCalledOnce()
    expect(document.created[0].remove).toHaveBeenCalledOnce()
  })
})

describe('desktop bots api', () => {
  it('calls the host routes with JSON bodies, same-origin credentials and maps errors', async () => {
    const calls = []
    const fetchImpl = vi.fn(async (url, init = {}) => {
      calls.push({ url, init, body: init.body === undefined ? undefined : JSON.parse(init.body) })
      if (url.startsWith('/api/desktop-bots/publish')) {
        return { ok: false, status: 409, statusText: 'Conflict', text: async () => JSON.stringify({ error: '版本已存在', code: 'bot/conflict' }) }
      }
      if (url.startsWith('/api/desktop-bots/download')) {
        return { ok: true, status: 200, json: async () => ({ entryId: 'e1', generationId: 'g1', manifest: { id: 'demo' }, files: {}, source: { entryId: 'e1' } }) }
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) }
    })
    const api = createDesktopBotsApi({ fetchImpl })
    expect(api.iconUrl('a b/c', '1.0.0+build')).toBe('/api/desktop-bots/icon?id=a%20b%2Fc&version=1.0.0%2Bbuild')
    await api.catalog()
    await api.catalog({ force: true })
    await api.catalog({ cache: true })
    await api.manage('all')
    await api.versions('entry 1')
    await api.download({ id: 'e1', version: '1.2.3' })
    await api.assignSession({ sessionId: 's1', botId: 'b1', source: 'guide' })
    await api.removeSessions({ sessionId: 's1' })
    await api.pruneSessions(['s1', 's2'])
    await api.setGuideSeen(true)
    await api.bindBot('b1', { entryId: 'e1' })
    await api.unbindBot('b1')
    await api.withdraw({ id: 'e1', reason: 'fix' })
    await api.setStatus({ id: 'e1', status: 'delisted' })
    await api.deleteVersion({ id: 'e1', version: '1.0.0' })

    expect(calls.map(call => [call.url, call.init.method ?? 'GET'])).toEqual([
      ['/api/desktop-bots/catalog', 'GET'],
      ['/api/desktop-bots/catalog?force=1', 'GET'],
      ['/api/desktop-bots/catalog?cache=1', 'GET'],
      ['/api/desktop-bots/manage?scope=all', 'GET'],
      ['/api/desktop-bots/versions?id=entry+1', 'GET'],
      ['/api/desktop-bots/download', 'POST'],
      ['/api/desktop-bots/sessions', 'POST'],
      ['/api/desktop-bots/sessions?sessionId=s1', 'DELETE'],
      ['/api/desktop-bots/sessions/prune', 'POST'],
      ['/api/desktop-bots/onboarding', 'POST'],
      ['/api/desktop-bots/bindings', 'POST'],
      ['/api/desktop-bots/bindings/unbind', 'POST'],
      ['/api/desktop-bots/withdraw', 'POST'],
      ['/api/desktop-bots/status', 'POST'],
      ['/api/desktop-bots/delete-version', 'POST']
    ])
    for (const call of calls) {
      expect(call.init.credentials).toBe('same-origin')
      expect(call.init.cache).toBe('no-store')
      if (call.init.method === 'POST') expect(call.init.headers).toMatchObject({ 'content-type': 'application/json' })
    }
    expect(calls[5].body).toEqual({ id: 'e1', version: '1.2.3' })
    expect(calls[6].body).toEqual({ sessionId: 's1', botId: 'b1', source: 'guide' })
    expect(calls[8].body).toEqual({ keep: ['s1', 's2'] })
    expect(calls[9].body).toEqual({ guideSeen: true })
    expect(calls[10].body).toEqual({ botId: 'b1', binding: { entryId: 'e1' } })
    expect(calls[12].body).toEqual({ id: 'e1', reason: 'fix' })
    expect(calls[13].body).toEqual({ id: 'e1', status: 'delisted' })
    expect(calls[14].body).toEqual({ id: 'e1', version: '1.0.0' })

    const download = await api.download({ id: 'e1' })
    expect(download).toMatchObject({ entryId: 'e1', generationId: 'g1' })
    await expect(api.publish({ template: { manifest: {} }, meta: { version: '1.0.0' } })).rejects.toMatchObject({
      name: 'BotsApiError',
      status: 409,
      message: '版本已存在',
      code: 'bot/conflict'
    })
    try {
      await api.publish({ template: {}, meta: {} })
    } catch (error) {
      expect(errorMessage(key => resolveMessage('zh', key), error)).toBe('版本已存在')
    }
  })
})

describe('bots store', () => {
  it('loads bots, desktop state and catalog on start, wires feed events and refreshes on approvals', async () => {
    vi.useFakeTimers()
    try {
      const stateValue = {
        revision: 1,
        mainBotId: 'b1',
        bots: [{ id: 'b1', sessionId: 'own', parts: [] }],
        work: { bots: { b1: { tool: 'bash' } }, approvals: [] }
      }
      const runtime = {
        state: vi.fn(async () => stateValue),
        answerApproval: vi.fn(async () => ({ ok: true }))
      }
      let feedStatus = 'idle'
      const feed = {
        start: vi.fn(() => { feedStatus = 'streaming' }),
        stop: vi.fn(() => { feedStatus = 'idle' }),
        status: () => feedStatus
      }
      const api = {
        catalog: vi.fn(async () => ({ catalog: { bots: [{ id: 'e1' }], categories: [{ id: 'general' }] }, stale: true })),
        sessions: vi.fn(async () => ({ sessions: { s1: { botId: 'b1', source: 'guide' } } })),
        onboarding: vi.fn(async () => ({ guideSeen: false })),
        bindings: vi.fn(async () => ({ bindings: { b1: { entryId: 'e1' } } })),
        templates: vi.fn(async () => ({ templates: [{ entryId: 'e1' }] })),
        assignSession: vi.fn(async () => ({ sessions: { s1: { botId: 'b1' }, s2: { botId: 'b1' } } })),
        setGuideSeen: vi.fn(async () => ({ guideSeen: true }))
      }
      const store = createBotsStore({ runtime, feed, api, sessions: {}, now: () => 1000 })
      const snapshots = []
      const unsubscribe = store.subscribe(() => snapshots.push(store.getSnapshot()))
      await store.start()

      expect(feed.start).toHaveBeenCalledOnce()
      expect(runtime.state).toHaveBeenCalledWith({ avatars: 'ref' })
      expect(store.getSnapshot().bots).toMatchObject({ status: 'ready', value: stateValue })
      expect(store.getSnapshot().catalog).toEqual({
        status: 'ready',
        entries: [{ id: 'e1' }],
        categories: [{ id: 'general' }],
        stale: true
      })
      expect(store.getSnapshot().desktop).toEqual({
        status: 'ready',
        sessions: { s1: { botId: 'b1', source: 'guide' } },
        onboarding: { guideSeen: false },
        bindings: { b1: { entryId: 'e1' } },
        templates: [{ entryId: 'e1' }]
      })
      expect(store.getSnapshot().feedStatus).toBe('streaming')
      expect(store.botSessionMap().botOf('s1')).toBe('b1')
      expect(store.botStatus('b1')).toEqual({ status: 'running', tool: 'bash' })
      expect(snapshots.length).toBeGreaterThan(0)

      store.handleFeedEvent()
      await vi.advanceTimersByTimeAsync(149)
      expect(runtime.state).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      await Promise.resolve()
      await Promise.resolve()
      expect(runtime.state).toHaveBeenCalledTimes(2)

      await store.answerApproval({ id: 'a1', choice: 'allow' })
      expect(runtime.answerApproval).toHaveBeenCalledWith({ id: 'a1', choice: 'allow' })
      expect(runtime.state).toHaveBeenCalledTimes(3)

      await store.assignSession({ sessionId: 's2', botId: 'b1', source: 'guide' })
      expect(store.getSnapshot().desktop.sessions.s2).toEqual({ botId: 'b1' })
      await store.setGuideSeen(true)
      expect(store.getSnapshot().desktop.onboarding.guideSeen).toBe(true)

      store.stop()
      expect(feed.stop).toHaveBeenCalledOnce()
      unsubscribe()
    } finally {
      vi.useRealTimers()
    }
  })
})