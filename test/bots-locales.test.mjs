import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import * as csstree from 'css-tree'
import { describe, expect, it } from 'vitest'
import { dictionaries, errorMessage, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { BotsApiError, createDesktopBotsApi } from '../packages/pengbao-desktop-bots/src/bot-desktop-api.js'
import { createBotsStore } from '../packages/pengbao-desktop-bots/src/store.js'
import { BOTS_CSS } from '../packages/pengbao-desktop-bots/src/styles.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const srcDir = path.join(projectRoot, 'packages', 'pengbao-desktop-bots', 'src')
const jsxFiles = readdirSync(srcDir).filter(name => name.endsWith('.jsx')).sort()
const jsxSources = Object.fromEntries(
  jsxFiles.map(file => [file, readFileSync(path.join(srcDir, file), 'utf8')])
)

function translationKeysOf(source) {
  const keys = []
  const direct = /\b(?:t|tr|translate)\(\s*'([^']+)'/g
  for (const match of source.matchAll(direct)) keys.push(match[1])
  const viaHelper = /translateFor\([^,]+,[^,]+,\s*'([^']+)'/g
  for (const match of source.matchAll(viaHelper)) keys.push(match[1])
  const labelKeys = /labelKey:\s*'([^']+)'/g
  for (const match of source.matchAll(labelKeys)) keys.push(match[1])
  return keys
}

describe('bots locale dictionaries and component copy', () => {
  it('uses only keys present in zh and en dictionaries from every component', () => {
    expect(jsxFiles.length).toBeGreaterThanOrEqual(8)
    // bot-mode-content.jsx renders layout children only and owns no copy.
    const copyFiles = jsxFiles.filter(file => file !== 'bot-mode-content.jsx')
    for (const file of copyFiles) {
      const source = jsxSources[file]
      expect(source, file).toMatch(/\b(?:t|tr)\(/)
      const keys = translationKeysOf(source)
      for (const key of keys) {
        expect(Object.prototype.hasOwnProperty.call(dictionaries.zh, key), `${file}: zh ${key}`).toBe(true)
        expect(Object.prototype.hasOwnProperty.call(dictionaries.en, key), `${file}: en ${key}`).toBe(true)
        expect(dictionaries.zh[key].trim(), `${file}: zh ${key}`).not.toBe('')
        expect(dictionaries.en[key].trim(), `${file}: en ${key}`).not.toBe('')
      }
    }
  })

  it('keeps zh and en dictionaries aligned by key, placeholder and non-empty value', () => {
    const zhKeys = Object.keys(dictionaries.zh).sort()
    const enKeys = Object.keys(dictionaries.en).sort()
    expect(zhKeys).toEqual(enKeys)
    const placeholders = value => [...String(value).matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map(match => match[1]).sort()
    for (const key of zhKeys) {
      expect(typeof dictionaries.zh[key], key).toBe('string')
      expect(typeof dictionaries.en[key], key).toBe('string')
      expect(dictionaries.zh[key].trim(), key).not.toBe('')
      expect(dictionaries.en[key].trim(), key).not.toBe('')
      expect(placeholders(dictionaries.zh[key]), key).toEqual(placeholders(dictionaries.en[key]))
      expect(dictionaries.zh[key], `zh ${key}`).not.toMatch(/DS\s*Bot|DeepSeek/i)
      expect(dictionaries.en[key], `en ${key}`).not.toMatch(/DS\s*Bot|DeepSeek/i)
    }
    expect(dictionaries.zh['settings.presetDefault']).not.toMatch(/DS\s*Bot|DeepSeek/i)
    expect(dictionaries.en['settings.presetDefault']).not.toMatch(/DS\s*Bot|DeepSeek/i)
    expect(dictionaries.zh['settings.presetDefault']).toContain('鹏宝')
    expect(dictionaries.en['settings.presetDefault']).toContain('PengBao')
    expect(dictionaries.zh['create.workDirPlaceholder']).toBe('~/鹏宝 Bot/')
    expect(dictionaries.en['create.workDirPlaceholder']).toBe(dictionaries.zh['create.workDirPlaceholder'])
    expect(dictionaries.en['settings.workDirPlaceholder']).toBe(dictionaries.zh['settings.workDirPlaceholder'])
  })

  it('routes every user-visible placeholder attribute through the dictionary', () => {
    for (const file of jsxFiles) {
      expect(jsxSources[file], file).not.toMatch(/(?<![-\w])placeholder\s*=\s*["'][^"']+["']/)
    }
  })

  it('feeds aria-label and title attributes through t() rather than literals', () => {
    for (const file of jsxFiles) {
      const source = jsxSources[file]
      expect(source, file).not.toMatch(/(?<![-\w])aria-label\s*=\s*["'][^"']+["']/)
      expect(source, file).not.toMatch(/(?<![-\w])title\s*=\s*["'][^"']+["']/)
    }
  })
})

describe('resolveMessage', () => {
  it('resolves zh for Chinese locales and en for every other locale', () => {
    expect(resolveMessage('zh', 'home.title')).toBe(dictionaries.zh['home.title'])
    expect(resolveMessage('zh-CN', 'home.title')).toBe(dictionaries.zh['home.title'])
    expect(resolveMessage('zh-Hans', 'home.title')).toBe(dictionaries.zh['home.title'])
    expect(resolveMessage('en', 'home.title')).toBe(dictionaries.en['home.title'])
    expect(resolveMessage('en-US', 'home.title')).toBe(dictionaries.en['home.title'])
    expect(resolveMessage('ja', 'home.title')).toBe(dictionaries.en['home.title'])
    expect(resolveMessage('fr', 'home.title')).toBe(dictionaries.en['home.title'])
    expect(resolveMessage('fr-FR', 'home.title')).toBe(dictionaries.en['home.title'])
  })

  it('keeps Chinese and English dictionaries distinct for representative keys', () => {
    expect(dictionaries.zh['home.title']).toMatch(/[\u4e00-\u9fff]/u)
    expect(dictionaries.en['home.title']).toMatch(/[A-Za-z]/)
    expect(dictionaries.zh['nav.market']).not.toBe(dictionaries.en['nav.market'])
  })

  it('returns unknown keys unchanged and interpolates placeholders while keeping missing ones', () => {
    expect(resolveMessage('zh', 'missing.key')).toBe('missing.key')
    expect(resolveMessage('en', 'missing.key', { count: 1 })).toBe('missing.key')
    expect(resolveMessage('en', 'common.selected', { count: 3 })).toBe('3 selected')
    expect(resolveMessage('zh', 'common.selected', { count: 3 })).toBe('已选择 3 项')
    expect(resolveMessage('en', 'common.selected', {})).toBe('{count} selected')
    expect(resolveMessage('en', 'common.selected', { count: undefined })).toBe('{count} selected')
    expect(resolveMessage('zh', 'common.selected')).toBe('已选择 {count} 项')
    expect(resolveMessage('en', 'home.publisherLabel', { owner: 'Alice', extra: 'ignored' })).toBe('By Alice')
    expect(resolveMessage('en', 'home.skillsLabel', { count: 0 })).toBe('0 skills')
  })
})

describe('errorMessage', () => {
  const rpcCases = [
    ['bot/invalid', 400, 'error.invalid'],
    ['bot/not-found', 404, 'error.notFound'],
    ['bot/stale', 409, 'error.stale'],
    ['bot/refused', 403, 'error.refused'],
    ['bot/consent-required', 403, 'error.consentRequired'],
    ['bot/read-only', 403, 'error.readOnly'],
    ['bot/desktop-too-old', 409, 'error.desktopTooOld'],
    ['bot/error', 500, 'error.failed']
  ]
  const statusCases = [
    [401, 'error.relogin'],
    [403, 'error.forbidden'],
    [404, 'error.notFound'],
    [413, 'error.tooLarge'],
    [502, 'error.unavailable'],
    [503, 'error.unavailable']
  ]

  it('maps every BotRpcError code to a non-empty zh/en message', () => {
    for (const [code, status, expectedKey] of rpcCases) {
      expect(dictionaries.zh[expectedKey], expectedKey).toBeTruthy()
      expect(dictionaries.en[expectedKey], expectedKey).toBeTruthy()
      for (const locale of ['zh', 'en']) {
        const t = key => resolveMessage(locale, key)
        const message = errorMessage(t, new BotRpcError(code, 'raw server text', status))
        expect(message, `${locale} ${code}`).toBe(t(expectedKey))
        expect(message.trim(), `${locale} ${code}`).not.toBe('')
        expect(message, `${locale} ${code}`).not.toBe('raw server text')
      }
    }
  })

  it('maps BotsApiError statuses to localized messages', () => {
    for (const [status, expectedKey] of statusCases) {
      expect(dictionaries.zh[expectedKey], expectedKey).toBeTruthy()
      expect(dictionaries.en[expectedKey], expectedKey).toBeTruthy()
      for (const locale of ['zh', 'en']) {
        const t = key => resolveMessage(locale, key)
        const message = errorMessage(t, new BotsApiError('raw server text', status))
        expect(message, `${locale} ${status}`).toBe(t(expectedKey))
        expect(message.trim(), `${locale} ${status}`).not.toBe('')
      }
    }
  })

  it('prefers the server message for 409 conflicts and falls back when it is empty', () => {
    for (const locale of ['zh', 'en']) {
      const t = key => resolveMessage(locale, key)
      expect(errorMessage(t, new BotsApiError('版本已存在', 409, 'bot/conflict'))).toBe('版本已存在')
      expect(errorMessage(t, new BotsApiError('Already exists', 409))).toBe('Already exists')
      expect(errorMessage(t, new BotsApiError('   ', 409))).toBe(t('error.failed'))
    }
  })

  it('falls back to error.failed for unknown errors, statuses and empty input', () => {
    const t = key => resolveMessage('zh', key)
    expect(errorMessage(t, null)).toBe(t('error.failed'))
    expect(errorMessage(t, undefined)).toBe(t('error.failed'))
    expect(errorMessage(t, new Error('plain'))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('other', 500))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('bad request', 400))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('', 0))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotsApiError('fetch is unavailable', 0))).toBe(t('error.failed'))
    expect(errorMessage(t, new BotRpcError('bot/error', 'fetch is unavailable', 0))).toBe(t('error.failed'))
    expect(errorMessage(t, { status: 403 })).toBe(t('error.forbidden'))
    expect(errorMessage(key => resolveMessage('en', key), new BotsApiError('missing', 404)))
      .toBe(dictionaries.en['error.notFound'])
  })

  it('normalizes missing fetch and invalid API responses to empty status-0 BotsApiError', async () => {
    const t = key => resolveMessage('zh', key)
    const noFetch = createDesktopBotsApi({ fetchImpl: null })
    await expect(noFetch.catalog()).rejects.toMatchObject({ name: 'BotsApiError', status: 0, message: '' })
    try {
      await noFetch.catalog()
    } catch (error) {
      expect(errorMessage(t, error)).toBe(t('error.failed'))
    }
    const invalidResponse = createDesktopBotsApi({
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{not-json' })
    })
    await expect(invalidResponse.catalog()).rejects.toMatchObject({ name: 'BotsApiError', status: 0, message: '' })
    try {
      await invalidResponse.catalog()
    } catch (error) {
      expect(errorMessage(t, error)).toBe(t('error.failed'))
    }
  })
})

describe('bots component static audit', () => {
  it('never uses !important, forbidden desktop selectors or protected slot registrations', () => {
    for (const file of jsxFiles) {
      const source = jsxSources[file]
      expect(source, file).not.toContain('!important')
      expect(source, file).not.toContain('sidebar.brand.')
      expect(source, file).not.toContain('sidebar.settings')
      expect(source, file).not.toMatch(/name:\s*['"]sidebar['"]/)
      expect(source, file).not.toMatch(/name:\s*['"]sidebar\.(?:brand\.mark|brand\.name|settings|primaryNavigation|workspaces)['"]/)
      expect(source, file).not.toContain('[data-slot=')
      expect(source, file).not.toContain('.dshDesktop')
    }
  })

  it('marks every modal as a labelled accessible dialog', () => {
    const modalFiles = jsxFiles.filter(file => jsxSources[file].includes('dshBotsModalBackdrop'))
    expect(modalFiles.length).toBeGreaterThanOrEqual(6)
    for (const file of modalFiles) {
      const source = jsxSources[file]
      expect(source, file).toMatch(/role="dialog"/)
      expect(source, file).toContain('aria-modal="true"')
      expect(source, file).toMatch(/aria-labelledby="[^"]+"/)
    }
    for (const file of jsxFiles) {
      const source = jsxSources[file]
      const modalCount = (source.match(/className="dshBotsModal"/g) ?? []).length
      const dialogCount = (source.match(/role="dialog"/g) ?? []).length
      expect(dialogCount, file).toBeGreaterThanOrEqual(modalCount)
    }
  })

  it('labels icon-only status indicators and truncated names accessibly', () => {
    const sidebar = jsxSources['bot-sidebar.jsx']
    expect(sidebar).toMatch(/role="img"/)
    expect(sidebar).toContain('aria-label={label}')
    expect(sidebar).toContain('title={label}')
    const history = jsxSources['bot-history.jsx']
    expect(history).toContain("aria-label={tr('history.search')}")
    const home = jsxSources['bot-home.jsx']
    expect(home).toContain("aria-label={t('guide.selectLabel', { title })}")
    expect(home).toContain('aria-hidden="true"')
  })
})

describe('catalog error mapping through the real store', () => {
  function storeWithCatalog(error) {
    return createBotsStore({
      runtime: {},
      api: {
        catalog: async () => {
          throw error
        }
      },
      sessions: {}
    })
  }

  it('retains status and code so 401/403 catalog failures map to readable messages', async () => {
    for (const [status, key] of [[401, 'error.relogin'], [403, 'error.forbidden'], [404, 'error.notFound'], [413, 'error.tooLarge'], [502, 'error.unavailable'], [503, 'error.unavailable']]) {
      const store = storeWithCatalog(new BotsApiError('raw', status))
      await store.refreshCatalog()
      const catalog = store.getSnapshot().catalog
      expect(catalog.status).toBe('error')
      expect(catalog.errorStatus).toBe(status)
      expect(typeof catalog.error).toBe('string')
      const mapped = errorMessage(
        k => resolveMessage('zh', k),
        { status: catalog.errorStatus, code: catalog.errorCode, message: catalog.error, serverError: catalog.error }
      )
      expect(mapped).toBe(dictionaries.zh[key])
    }
  })

  it('maps status 0 / network catalog failures to error.failed while keeping the store details', async () => {
    const store = storeWithCatalog(new Error('network down'))
    await store.refreshCatalog()
    const catalog = store.getSnapshot().catalog
    expect(catalog.status).toBe('error')
    expect(catalog.errorStatus).toBe(0)
    const mapped = errorMessage(
      k => resolveMessage('zh', k),
      { status: catalog.errorStatus, code: catalog.errorCode, message: catalog.error, serverError: catalog.error }
    )
    expect(mapped).toBe(dictionaries.zh['error.failed'])
  })

  it('keeps the server message for 409 conflicts and clears stale details on a successful retry', async () => {
    let attempt = 0
    const store = createBotsStore({
      runtime: {},
      api: {
        catalog: async () => {
          attempt += 1
          if (attempt === 1) throw new BotsApiError('版本已存在', 409, 'bot/conflict')
          return { catalog: { bots: [], categories: [] }, stale: false }
        }
      },
      sessions: {}
    })
    await store.refreshCatalog()
    expect(store.getSnapshot().catalog).toMatchObject({
      status: 'error',
      error: '版本已存在',
      errorStatus: 409,
      errorCode: 'bot/conflict'
    })
    await store.refreshCatalog()
    expect(store.getSnapshot().catalog).toEqual({
      status: 'ready',
      entries: [],
      categories: [],
      stale: false
    })
  })
})

describe('bot list error mapping through the real store', () => {
  function storeWithStateError(error) {
    return createBotsStore({
      runtime: {
        state: async () => {
          throw error
        }
      },
      sessions: {}
    })
  }

  it('retains status and code so 401, desktop-too-old and network bot list failures localize', async () => {
    const cases = [
      [new BotsApiError('unauthorized', 401), 401, undefined, 'error.relogin'],
      [new BotRpcError('bot/desktop-too-old', 'too old', 0), 0, 'bot/desktop-too-old', 'error.desktopTooOld'],
      [new Error('network down'), 0, undefined, 'error.failed']
    ]
    for (const [error, status, code, key] of cases) {
      const store = storeWithStateError(error)
      await store.refreshBots()
      const bots = store.getSnapshot().bots
      expect(bots.status).toBe('error')
      expect(bots.errorStatus).toBe(status)
      expect(bots.errorCode).toBe(code)
      const mapped = errorMessage(
        k => resolveMessage('zh', k),
        { status: bots.errorStatus, code: bots.errorCode, message: bots.error, serverError: bots.error }
      )
      expect(mapped, key).toBe(dictionaries.zh[key])
      expect(mapped).not.toBe(error.message)
    }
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

function readBotRules() {
  const ast = csstree.parse(BOTS_CSS)
  const rules = []
  csstree.walk(ast, node => {
    if (node.type !== 'Rule') return
    const declarations = {}
    csstree.walk(node.block, child => {
      if (child.type !== 'Declaration') return
      declarations[child.property.toLowerCase()] = csstree.generate(child.value).trim()
    })
    const prelude = node.prelude
    if (prelude?.type === 'SelectorList') {
      for (const selector of prelude.children) {
        rules.push({ selector: csstree.generate(selector).trim(), declarations })
      }
    } else {
      rules.push({ selector: csstree.generate(prelude).trim(), declarations })
    }
  })
  return rules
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

function parseColor(value) {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)$/i.exec(String(value ?? '').trim())
  if (match === null) return null
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] === undefined ? 1 : Number(match[4])]
}

function evalColor(value, variables) {
  const text = String(value ?? '').trim()
  if (text === '' || text === 'transparent') return [0, 0, 0, 0]
  if (/^var\(--dsw-[a-z0-9-]+\)$/i.test(text)) {
    return parseColor(resolveThemeVar(text.slice(4, -1), variables))
  }
  const mix = /^color-mix\(\s*in\s+srgb\s*,\s*(.+?)\s+(\d+(?:\.\d+)?)%\s*,\s*(.+?)(?:\s+(\d+(?:\.\d+)?)%)?\s*\)$/i.exec(text)
  if (mix !== null) {
    const first = evalColor(mix[1], variables)
    const second = evalColor(mix[3], variables)
    let firstWeight = Number(mix[2])
    let secondWeight = mix[4] === undefined ? 100 - firstWeight : Number(mix[4])
    if (first === null || second === null) return null
    if (first[3] === 0 && second[3] === 0) return [0, 0, 0, 0]
    if (second[3] === 0) return [first[0], first[1], first[2], (firstWeight / 100)]
    if (first[3] === 0) return [second[0], second[1], second[2], (secondWeight / 100)]
    const total = firstWeight + secondWeight
    return [
      (first[0] * firstWeight + second[0] * secondWeight) / total,
      (first[1] * firstWeight + second[1] * secondWeight) / total,
      (first[2] * firstWeight + second[2] * secondWeight) / total,
      1
    ]
  }
  return parseColor(text)
}

function composite(foreground, background) {
  const alpha = foreground[3]
  return [
    foreground[0] * alpha + background[0] * (1 - alpha),
    foreground[1] * alpha + background[1] * (1 - alpha),
    foreground[2] * alpha + background[2] * (1 - alpha),
    1
  ]
}

function relativeLuminance([red, green, blue]) {
  const channel = value => {
    const normalized = value / 255
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue)
}

function contrastRatio(first, second) {
  const a = relativeLuminance(first)
  const b = relativeLuminance(second)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function effectiveDeclarations(rules, selector, theme) {
  const result = {}
  const darkPrefix = 'body[data-ds-dark-theme] '
  for (const rule of rules) {
    const dark = rule.selector.startsWith(darkPrefix)
    if (dark && theme !== 'dark') continue
    const plain = dark ? rule.selector.slice(darkPrefix.length) : rule.selector
    if (plain !== selector) continue
    Object.assign(result, rule.declarations)
  }
  return result
}

describe('BOTS_CSS light and dark contrast', () => {
  const themeScopes = readThemeVariables()
  const rules = readBotRules()
  const targets = [
    '.dshBotsStatusRunning',
    '.dshBotsStatusApproval',
    '.dshBotsBadgeMain',
    '.dshBotsBadgeApproval',
    '.dshBotsChipActive',
    '.dshBotsError',
    '.dshBotsBtnDanger',
    '.dshBotsCardMeta',
    '.dshBotsStatusIdle',
    '.dshBotsField input::placeholder',
    '.dshBotsField textarea::placeholder',
    '.dshBotsHint',
    '.dshBotsSidebarSectionTitle',
    '.dshBotsSidebarBucketTitle',
    '.dshBotsSidebarEmpty',
    '.dshBotsSidebarLoading',
    '.dshBotsEmpty',
    '.dshBotsLoading',
    '.dshBotsHistorySearchInput::placeholder',
    '.dshBotsHistoryTime',
    '.dshBotsHistoryEmpty',
    '.dshBotsHistoryLoading',
    '.dshBotsField>label',
    '.dshBotsField input:not([type=checkbox])',
    '.dshBotsField textarea',
    '.dshBotsField select'
  ]
  const surfaceTokens = [
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-layer-3'
  ]

  it('keeps status, badge, danger, tertiary and descendant text at AA contrast on every surface in both themes', () => {
    for (const theme of ['light', 'dark']) {
      const variables = theme === 'dark' ? new Map([...themeScopes.light, ...themeScopes.dark]) : themeScopes.light
      const surfaces = surfaceTokens.map(token => parseColor(resolveThemeVar(token, variables)))
      for (const [index, surface] of surfaces.entries()) {
        expect(surface, `${theme} ${surfaceTokens[index]}`).not.toBeNull()
      }
      for (const selector of targets) {
        const declarations = effectiveDeclarations(rules, selector, theme)
        expect(declarations.color, `${theme} ${selector} color`).toBeDefined()
        const foreground = evalColor(declarations.color, variables)
        expect(foreground, `${theme} ${selector} foreground`).not.toBeNull()
        const backgroundValue = declarations.background ?? declarations['background-color'] ?? 'transparent'
        const layered = evalColor(backgroundValue, variables)
        expect(layered, `${theme} ${selector} background`).not.toBeNull()
        for (const [index, surface] of surfaces.entries()) {
          const background = composite(layered, surface)
          const ratio = contrastRatio(foreground, background)
          expect(
            ratio,
            `${theme} ${selector} on ${surfaceTokens[index]} contrast ${ratio.toFixed(2)}`
          ).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })
})
