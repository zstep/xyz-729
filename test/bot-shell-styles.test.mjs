import * as csstree from 'css-tree'
import { describe, expect, it } from 'vitest'
import { BOT_SHELL_CSS, BOT_SHELL_STYLE_ID } from '../packages/pengbao-desktop-bots/src/shell-styles.js'

const IMAGEGEN_TABS_RULE = '[data-dsh-imagegen-session-tabs]'

function selectorList(rule) {
  const selectors = []
  for (const node of rule.prelude.children) {
    if (node.type === 'Selector') selectors.push(csstree.generate(node).trim())
  }
  return selectors
}

function rulesOf(ast) {
  const rules = []
  csstree.walk(ast, node => {
    if (node.type === 'Rule' && node.prelude?.type === 'SelectorList') rules.push(node)
  })
  return rules
}

function selectorAllowed(selector) {
  if (selector === IMAGEGEN_TABS_RULE) return true
  if (selector.startsWith('.pb-mode-')) return true
  if (selector.startsWith('html[data-dsh-bot-active] ')) return true
  return false
}

describe('BOT_SHELL_CSS', () => {
  it('parses as valid CSS and scopes every rule to the shell switcher or Bot mode', () => {
    expect(BOT_SHELL_STYLE_ID).toBe('dsh-bots-shell-style')
    expect(BOT_SHELL_CSS.trim()).not.toBe('')
    const ast = csstree.parse(BOT_SHELL_CSS, { positions: false })
    const rules = rulesOf(ast)
    expect(rules.length).toBeGreaterThan(10)
    for (const rule of rules) {
      for (const selector of selectorList(rule)) {
        expect(selectorAllowed(selector), `selector: ${selector}`).toBe(true)
        // No bare html/body/* selectors or global element resets.
        expect(selector).not.toBe('html')
        expect(selector).not.toBe('body')
        expect(selector).not.toBe('*')
        expect(selector.startsWith('body')).toBe(false)
      }
    }
  })

  it('keeps !important limited to the precise imagegen tabs hide rule', () => {
    const ast = csstree.parse(BOT_SHELL_CSS, { positions: false })
    const important = []
    for (const rule of rulesOf(ast)) {
      csstree.walk(rule.block, {
        visit: 'Declaration',
        enter(node) {
          if (node.important === true) important.push({ rule, declaration: node })
        }
      })
    }
    expect(important).toHaveLength(1)
    expect(important[0].declaration.property).toBe('display')
    expect(important[0].declaration.value.children?.first?.name).toBe('none')
    expect(selectorList(important[0].rule)).toEqual([IMAGEGEN_TABS_RULE])
  })

  it('hides the native imagegen tabs, DSH sidebar rows and native session tree in Bot mode', () => {
    for (const snippet of [
      '[data-dsh-imagegen-session-tabs]',
      'html[data-dsh-bot-active] [data-slot-children="sidebar.session.action"]',
      'html[data-dsh-bot-active] [data-dsh-sidebar-new-session]',
      'html[data-dsh-bot-active] [data-dsh-sidebar-quick-switcher]',
      'html[data-dsh-bot-active] [class*="_quickSwitcher"]',
      'html[data-dsh-bot-active] [class*="_panelList"]',
      'html[data-dsh-bot-active] [class*="_footArea"]',
      'html[data-dsh-bot-active] [class*="_scrollFade"]',
      'html[data-dsh-bot-active] [data-slot="sidebar.workspaces"] > :not([data-pb-bot-side])',
      'html[data-dsh-bot-active] [data-sidebar-list-area]',
      'html[data-dsh-bot-active] [class*="_regionArea"]'
    ]) {
      expect(BOT_SHELL_CSS, snippet).toContain(snippet)
    }
    // The mode switcher keeps its own row visible; only the forwarded children hide.
    expect(BOT_SHELL_CSS).not.toMatch(/html\[data-dsh-bot-active\][^{]*\.pb-mode-row[^{]*\{[^}]*display:\s*none/)
  })

  it('keeps the mode switcher styles and uses only DSW theme variables', () => {
    expect(BOT_SHELL_CSS).toContain('.pb-mode-row')
    expect(BOT_SHELL_CSS).toContain('.pb-mode-tabs')
    expect(BOT_SHELL_CSS).toContain('.pb-mode-tab')
    expect(BOT_SHELL_CSS).toContain('.pb-mode-row[data-pb-mode-wide="false"]')
    expect(BOT_SHELL_CSS).not.toMatch(/#[0-9a-f]{3,8}\b/iu)
    expect(BOT_SHELL_CSS).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/iu)
    for (const match of BOT_SHELL_CSS.matchAll(/var\((--[a-z0-9-]+)\)/gi)) {
      expect(match[1]).toMatch(/^--dsw-/i)
    }
  })
})
