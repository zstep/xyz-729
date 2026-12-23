import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// react-dom detects input-event support once at import time, so expose a DOM
// before loading it.
const bootstrapDom = new JSDOM('<!doctype html><html lang="zh-CN"><body></body></html>', { url: 'http://localhost' })
globalThis.window = bootstrapDom.window
globalThis.document = bootstrapDom.window.document
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { createRoot } = await import('react-dom/client')

import { BotSettingsDialog } from '../packages/pengbao-desktop-bots/src/bot-settings.jsx'
import { BotSkillsSection, skillGroups } from '../packages/pengbao-desktop-bots/src/bot-skills.jsx'
import { BotRpcError } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

function skillsFixture(overrides = {}) {
  return {
    skills: [
      {
        name: 'okr-writer',
        description: '写 OKR',
        source: 'project',
        path: '/tmp/bot/.dsh/skills/okr-writer/SKILL.md',
        editable: true,
        enabled: true,
        templateOwned: false
      },
      {
        name: 'office',
        description: 'Office',
        source: 'provider',
        provider: 'office',
        editable: false,
        enabled: true,
        templateOwned: false
      },
      {
        name: 'shared-skill',
        description: '共享技能',
        source: 'user',
        path: '/home/user/.agents/skills/shared-skill/SKILL.md',
        editable: false,
        enabled: true,
        templateOwned: false
      }
    ],
    disabled: [],
    consent: { state: 'granted', fingerprint: 'f'.repeat(64), grantedAt: '2026-12-24T00:00:00.000Z' },
    ...overrides
  }
}

function skillRuntime(initialResult) {
  let result = initialResult
  const calls = []
  const runtime = {
    skillsList: vi.fn(async () => {
      calls.push('list')
      return result
    }),
    skillRead: vi.fn(async (botId, name) => ({
      name,
      description: '写 OKR',
      content: '# OKR 正文',
      path: '/tmp/bot/.dsh/skills/okr-writer/SKILL.md',
      references: []
    })),
    skillSave: vi.fn(async () => ({ skill: {}, overrides: [], consent: {} })),
    skillDelete: vi.fn(async (botId, name) => {
      result = {
        ...result,
        skills: result.skills.filter(skill => skill.name !== name),
        disabled: (result.disabled ?? []).filter(item => item !== name)
      }
      return { deleted: true, overrides: [], consent: result.consent }
    }),
    skillExport: vi.fn(async (botId, name) => ({
      bundle: { kind: 'pengbao-skill', schemaVersion: 1, name, description: 'd', content: 'c' }
    })),
    skillImport: vi.fn(async () => ({ skill: {}, warnings: [], consent: {} })),
    skillsConsent: vi.fn(async () => {
      result = { ...result, consent: { ...(result.consent ?? {}), state: 'granted' } }
      return { consent: result.consent, disabled: result.disabled ?? [], skills: result.skills }
    }),
    skillDisable: vi.fn(async (botId, name) => {
      calls.push('disable')
      result = {
        ...result,
        disabled: [...new Set([...(result.disabled ?? []), name])],
        skills: result.skills.map(skill => (skill.name === name ? { ...skill, enabled: false } : skill))
      }
      return { disabled: result.disabled, skills: result.skills, consent: result.consent }
    }),
    skillEnable: vi.fn(async (botId, name) => {
      calls.push('enable')
      result = {
        ...result,
        disabled: (result.disabled ?? []).filter(item => item !== name),
        skills: result.skills.map(skill => (skill.name === name ? { ...skill, enabled: true } : skill))
      }
      return { disabled: result.disabled, skills: result.skills, consent: result.consent }
    })
  }
  return { runtime, calls, setResult(next) { result = next } }
}

let dom
let root
let container
let previousWindow
let previousDocument
let previousAct

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html lang="zh-CN"><body><div id="root"></div></body></html>', { url: 'http://localhost' })
  previousWindow = globalThis.window
  previousDocument = globalThis.document
  previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  container = dom.window.document.getElementById('root')
  root = createRoot(container)
})

afterEach(async () => {
  if (root) {
    await act(async () => {
      root.unmount()
    })
    root = null
  }
  if (previousWindow !== undefined) {
    globalThis.window = previousWindow
    previousWindow = undefined
  }
  if (previousDocument !== undefined) {
    globalThis.document = previousDocument
    previousDocument = undefined
  }
  if (previousAct !== undefined) {
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct
    previousAct = undefined
  }
})

async function flush() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0))
    await Promise.resolve()
  })
}

async function waitFor(predicate, attempts = 50) {
  for (let index = 0; index < attempts; index += 1) {
    await flush()
    if (predicate()) return true
  }
  return predicate()
}

async function renderElement(element) {
  await act(async () => {
    root.render(element)
  })
}

async function renderSection({ bot = { id: 'b1' }, runtime, t = zhT, onChanged = vi.fn() } = {}) {
  await renderElement(React.createElement(BotSkillsSection, { bot, runtime, t, onChanged }))
  return { onChanged }
}

async function click(element) {
  expect(element, 'click target').toBeTruthy()
  await act(async () => {
    element.click()
    await new Promise(resolve => setTimeout(resolve, 0))
  })
}

function setNativeInputValue(element, value) {
  const proto = element.tagName === 'TEXTAREA'
    ? dom.window.HTMLTextAreaElement.prototype
    : dom.window.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
  setter.call(element, value)
  element.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}

async function changeValue(element, value) {
  expect(element, 'input target').toBeTruthy()
  await act(async () => {
    setNativeInputValue(element, value)
    await Promise.resolve()
  })
}

async function selectFile(element, file) {
  expect(element, 'file target').toBeTruthy()
  await act(async () => {
    Object.defineProperty(element, 'files', {
      value: file === null ? [] : [file],
      configurable: true
    })
    element.dispatchEvent(new dom.window.Event('change', { bubbles: true }))
    await new Promise(resolve => setTimeout(resolve, 0))
    await Promise.resolve()
  })
}

describe('skillGroups', () => {
  it('groups Bot-owned, account-shared and built-in/plugin skills by source', () => {
    const groups = skillGroups({
      skills: [
        { name: 'office', source: 'provider' },
        { name: 'shared', source: 'user' },
        { name: 'okr', source: 'project' },
        { name: 'bundled', source: 'bundled' }
      ]
    })
    expect(groups).toEqual([
      { titleKey: 'settings.skillsFromBot', skills: [{ name: 'okr', source: 'project' }] },
      { titleKey: 'settings.skillsFromAccount', skills: [{ name: 'shared', source: 'user' }] },
      {
        titleKey: 'settings.skillsBuiltIn',
        skills: [{ name: 'office', source: 'provider' }, { name: 'bundled', source: 'bundled' }]
      }
    ])
    expect(skillGroups(null)).toEqual([])
    expect(skillGroups({ skills: [] })).toEqual([])
    expect(skillGroups({ skills: 'bad' })).toEqual([])
  })
})

describe('BotSkillsSection', () => {
  it('renders grouped skills and shows edit/export/delete plus a toggle only for editable Bot skills', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))

    expect(runtime.skillsList).toHaveBeenCalledWith('b1')
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.skillsFromBot'))
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.skillsFromAccount'))
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.skillsBuiltIn'))

    const groups = [...container.querySelectorAll('[data-skill-group]')].map(node => node.getAttribute('data-skill-group'))
    expect(groups).toEqual([
      'settings.skillsFromBot',
      'settings.skillsFromAccount',
      'settings.skillsBuiltIn'
    ])

    const okr = container.querySelector('[data-settings-skill="okr-writer"]')
    expect(okr.getAttribute('data-skill-source')).toBe('project')
    expect(okr.querySelector('[data-skill-toggle]')).toBeTruthy()
    expect(okr.querySelector('[data-skill-edit]')).toBeTruthy()
    expect(okr.querySelector('[data-skill-export]')).toBeTruthy()
    expect(okr.querySelector('[data-skill-delete]')).toBeTruthy()

    const office = container.querySelector('[data-settings-skill="office"]')
    expect(office.getAttribute('data-skill-source')).toBe('provider')
    expect(office.querySelector('[data-skill-toggle]')).toBeNull()
    expect(office.querySelector('[data-skill-edit]')).toBeNull()
    expect(office.querySelector('[data-skill-export]')).toBeNull()
    expect(office.querySelector('[data-skill-delete]')).toBeNull()
    expect(office.textContent).toContain(resolveMessage('zh', 'settings.skillReadOnly'))

    const shared = container.querySelector('[data-settings-skill="shared-skill"]')
    expect(shared.getAttribute('data-skill-source')).toBe('user')
    expect(shared.querySelector('[data-skill-toggle]')).toBeNull()
  })

  it('disables and re-enables a Bot skill through the toggle and reloads the list', async () => {
    const { runtime, calls } = skillRuntime(skillsFixture())
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]'))
    await waitFor(() => runtime.skillsList.mock.calls.length >= 2)
    expect(runtime.skillDisable).toHaveBeenCalledWith('b1', 'okr-writer')
    expect(calls).toEqual(['list', 'disable', 'list'])
    await waitFor(() => (
      container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]')?.getAttribute('data-skill-enabled') === 'false'
    ))
    expect(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillDisabled'))

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]'))
    await waitFor(() => runtime.skillsList.mock.calls.length >= 3)
    expect(runtime.skillEnable).toHaveBeenCalledWith('b1', 'okr-writer')
    expect(calls).toEqual(['list', 'disable', 'list', 'enable', 'list'])
    await waitFor(() => (
      container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]')?.getAttribute('data-skill-enabled') === 'true'
    ))
    expect(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillEnabled'))
  })

  it('guards against re-entrant toggle requests while a mutation is in flight', async () => {
    const { runtime, calls, setResult } = skillRuntime(skillsFixture())
    let release
    runtime.skillDisable.mockImplementationOnce((botId, name) => {
      calls.push('disable')
      return new Promise(resolve => {
        release = () => {
          setResult(skillsFixture({
            skills: skillsFixture().skills.map(skill => (skill.name === name ? { ...skill, enabled: false } : skill)),
            disabled: [name]
          }))
          resolve({})
        }
      })
    })
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))

    await act(async () => {
      const toggle = container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]')
      toggle.click()
      toggle.click()
      await Promise.resolve()
    })
    expect(runtime.skillDisable).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]').disabled).toBe(true)

    await act(async () => {
      release()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    await waitFor(() => runtime.skillsList.mock.calls.length >= 2)
    expect(runtime.skillDisable).toHaveBeenCalledTimes(1)
    expect(calls).toEqual(['list', 'disable', 'list'])
    expect(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]').disabled).toBe(false)
    expect(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]').getAttribute('data-skill-enabled'))
      .toBe('false')
  })

  it('keeps state clean and maps read-only failures when disabling fails', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    runtime.skillDisable.mockRejectedValueOnce(new BotRpcError('bot/read-only', 'read only', 403))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]'))
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.readOnly'))
    ))
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)
    expect(runtime.skillEnable).not.toHaveBeenCalled()
    const toggle = container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]')
    expect(toggle.disabled).toBe(false)
    expect(toggle.getAttribute('data-skill-enabled')).toBe('true')
  })

  it('maps consent-required enable failures to a specific message and keeps state clean', async () => {
    const { runtime } = skillRuntime(skillsFixture({
      skills: [{
        name: 'okr-writer',
        description: '写 OKR',
        source: 'project',
        editable: true,
        enabled: false,
        templateOwned: false
      }],
      disabled: ['okr-writer'],
      consent: { state: 'granted', fingerprint: 'f'.repeat(64) }
    }))
    runtime.skillEnable.mockRejectedValueOnce(new BotRpcError('bot/consent-required', 'changed', 403))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]'))
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.consentRequired'))
    ))
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)
    expect(runtime.skillDisable).not.toHaveBeenCalled()
    const toggle = container.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]')
    expect(toggle.disabled).toBe(false)
    expect(toggle.getAttribute('data-skill-enabled')).toBe('false')
  })

  it('creates a new skill through the editor, saves it and reloads the list', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-new]'))

    await click(container.querySelector('[data-skill-new]'))
    await waitFor(() => container.querySelector('[data-skill-editor="new"]'))
    await changeValue(container.querySelector('[data-skill-field="name"]'), 'weekly-report')
    await changeValue(container.querySelector('[data-skill-field="description"]'), '生成周报')
    await changeValue(container.querySelector('[data-skill-field="content"]'), '# 周报\n正文')
    expect(container.querySelector('[data-skill-field="name"]').readOnly).toBe(false)

    await click(container.querySelector('[data-skill-save]'))
    await waitFor(() => runtime.skillSave.mock.calls.length === 1)
    expect(runtime.skillSave).toHaveBeenCalledWith('b1', {
      name: 'weekly-report',
      description: '生成周报',
      content: '# 周报\n正文'
    })
    await waitFor(() => container.querySelector('[data-skill-editor]') === null)
    await waitFor(() => runtime.skillsList.mock.calls.length >= 2)
    expect(onChanged).toHaveBeenCalled()
  })

  it('imports a .json skill bundle and rejects invalid JSON without calling the runtime', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-import]'))

    const bundle = { kind: 'pengbao-skill', schemaVersion: 1, name: 'imp', description: 'd', content: 'c' }
    const validFile = new dom.window.File([JSON.stringify(bundle)], 'imp.botskill.json', { type: 'application/json' })
    await selectFile(container.querySelector('[data-skill-import]'), validFile)
    await waitFor(() => runtime.skillImport.mock.calls.length === 1)
    expect(runtime.skillImport).toHaveBeenCalledWith('b1', bundle)
    await waitFor(() => runtime.skillsList.mock.calls.length >= 2)

    const listings = runtime.skillsList.mock.calls.length
    const invalidFile = new dom.window.File(['{not json'], 'bad.botskill.json', { type: 'application/json' })
    await selectFile(container.querySelector('[data-skill-import]'), invalidFile)
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'settings.skillImportInvalid'))
    ))
    expect(runtime.skillImport).toHaveBeenCalledTimes(1)
    expect(runtime.skillsList).toHaveBeenCalledTimes(listings)
  })

  it('lists only drifted template skills in the consent card, locks their toggle and re-enables after confirmation', async () => {
    const { runtime } = skillRuntime(skillsFixture({
      skills: [
        {
          name: 'demo-skill',
          description: '模板技能',
          source: 'project',
          editable: true,
          enabled: false,
          templateOwned: true
        },
        {
          name: 'manual-skill',
          description: '手动停用的技能',
          source: 'project',
          editable: true,
          enabled: false,
          templateOwned: false
        }
      ],
      disabled: ['demo-skill', 'manual-skill'],
      consent: { state: 'required', fingerprint: 'a'.repeat(64) }
    }))
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-consent-card]'))

    const card = container.querySelector('[data-skill-consent-card]')
    expect(card.textContent).toContain(resolveMessage('zh', 'settings.skillConsentTitle'))
    expect(card.textContent).toContain(resolveMessage('zh', 'settings.skillConsentHint'))
    expect(card.querySelectorAll('[data-skill-consent-item]')).toHaveLength(1)
    expect(card.querySelector('[data-skill-consent-item="demo-skill"]')).toBeTruthy()
    expect(card.querySelector('[data-skill-consent-item="manual-skill"]')).toBeNull()
    expect(card.textContent).not.toContain('manual-skill')

    const driftedToggle = container.querySelector('[data-settings-skill="demo-skill"] [data-skill-toggle]')
    expect(driftedToggle.disabled).toBe(true)
    expect(driftedToggle.getAttribute('data-skill-drift-locked')).toBe('true')
    expect(container.querySelector('[data-settings-skill="demo-skill"] [data-skill-drift-locked-hint]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillDriftLocked'))
    await click(driftedToggle)
    expect(runtime.skillEnable).not.toHaveBeenCalled()

    const manualToggle = container.querySelector('[data-settings-skill="manual-skill"] [data-skill-toggle]')
    expect(manualToggle.disabled).toBe(false)
    expect(manualToggle.getAttribute('data-skill-drift-locked')).toBe('false')

    await click(card.querySelector('[data-skill-consent-confirm]'))
    await waitFor(() => runtime.skillsConsent.mock.calls.length === 1)
    expect(runtime.skillsConsent).toHaveBeenCalledWith('b1')
    await waitFor(() => runtime.skillsList.mock.calls.length >= 2)
    await waitFor(() => container.querySelector('[data-skill-consent-card]') === null)
    await waitFor(() => (
      (container.querySelector('[data-skill-notice]')?.textContent ?? '').includes(resolveMessage('zh', 'settings.skillConsentSaved'))
    ))
    expect(onChanged).toHaveBeenCalled()
  })

  it('keeps the consent card and shows an error when confirmation fails', async () => {
    const { runtime } = skillRuntime(skillsFixture({
      skills: [{
        name: 'demo-skill',
        description: '模板技能',
        source: 'project',
        editable: true,
        enabled: false,
        templateOwned: true
      }],
      disabled: ['demo-skill'],
      consent: { state: 'required', fingerprint: 'a'.repeat(64) }
    }))
    runtime.skillsConsent.mockRejectedValueOnce(new BotRpcError('bot/read-only', 'read only', 403))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-consent-card]'))

    await click(container.querySelector('[data-skill-consent-confirm]'))
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.readOnly'))
    ))
    expect(container.querySelector('[data-skill-consent-card]')).toBeTruthy()
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-skill-consent-confirm]').disabled).toBe(false)
  })

  it('validates skill name, description and content size before saving', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-new]'))
    await click(container.querySelector('[data-skill-new]'))
    await waitFor(() => container.querySelector('[data-skill-editor="new"]'))

    await click(container.querySelector('[data-skill-save]'))
    expect(runtime.skillSave).not.toHaveBeenCalled()
    expect(container.querySelector('[data-skill-field-error="name"]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillNameInvalid'))
    expect(container.querySelector('[data-skill-field-error="description"]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillDescriptionInvalid'))

    await changeValue(container.querySelector('[data-skill-field="name"]'), 'Bad Name')
    await changeValue(container.querySelector('[data-skill-field="description"]'), '生成周报')
    await changeValue(container.querySelector('[data-skill-field="content"]'), 'x'.repeat(64 * 1024 + 1))
    await click(container.querySelector('[data-skill-save]'))
    expect(runtime.skillSave).not.toHaveBeenCalled()
    expect(container.querySelector('[data-skill-field-error="name"]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillNameInvalid'))
    expect(container.querySelector('[data-skill-field-error="description"]')).toBeNull()
    expect(container.querySelector('[data-skill-field-error="content"]').textContent)
      .toContain(resolveMessage('zh', 'settings.skillContentTooLarge'))

    await changeValue(container.querySelector('[data-skill-field="name"]'), 'weekly-report')
    await changeValue(container.querySelector('[data-skill-field="content"]'), '# 周报')
    await click(container.querySelector('[data-skill-save]'))
    await waitFor(() => runtime.skillSave.mock.calls.length === 1)
    expect(runtime.skillSave).toHaveBeenCalledWith('b1', {
      name: 'weekly-report',
      description: '生成周报',
      content: '# 周报'
    })
  })

  it('keeps the editor open and shows the error when saving fails', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    runtime.skillSave.mockRejectedValueOnce(new BotRpcError('bot/read-only', 'read only', 403))
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-skill-new]'))
    await click(container.querySelector('[data-skill-new]'))
    await waitFor(() => container.querySelector('[data-skill-editor="new"]'))
    await changeValue(container.querySelector('[data-skill-field="name"]'), 'weekly-report')
    await changeValue(container.querySelector('[data-skill-field="description"]'), '生成周报')
    await changeValue(container.querySelector('[data-skill-field="content"]'), '# 周报')

    await click(container.querySelector('[data-skill-save]'))
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.readOnly'))
    ))
    expect(container.querySelector('[data-skill-editor="new"]')).toBeTruthy()
    expect(container.querySelector('[data-skill-save]').disabled).toBe(false)
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('keeps the delete confirmation and shows an error when deletion fails', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    runtime.skillDelete.mockRejectedValueOnce(new BotRpcError('bot/not-found', 'gone', 404))
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))
    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-delete]'))
    await waitFor(() => container.querySelector('[data-skill-delete-confirm]'))

    await click(container.querySelector('[data-skill-delete-confirm]'))
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.notFound'))
    ))
    expect(container.querySelector('[data-settings-skill="okr-writer"]')).toBeTruthy()
    expect(container.querySelector('[data-skill-delete-confirm]').disabled).toBe(false)
    expect(runtime.skillsList).toHaveBeenCalledTimes(1)
  })

  it('edits an existing skill with a read-only name and confirms deletion before removing it', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    const { onChanged } = await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-edit]'))
    await waitFor(() => container.querySelector('[data-skill-editor="edit"]'))
    expect(runtime.skillRead).toHaveBeenCalledWith('b1', 'okr-writer')
    const nameInput = container.querySelector('[data-skill-field="name"]')
    expect(nameInput.value).toBe('okr-writer')
    expect(nameInput.readOnly).toBe(true)
    expect(container.querySelector('[data-skill-field="description"]').value).toBe('写 OKR')
    expect(container.querySelector('[data-skill-field="content"]').value).toBe('# OKR 正文')

    await changeValue(container.querySelector('[data-skill-field="content"]'), '# 新版')
    await click(container.querySelector('[data-skill-save]'))
    await waitFor(() => runtime.skillSave.mock.calls.length === 1)
    expect(runtime.skillSave).toHaveBeenCalledWith('b1', {
      name: 'okr-writer',
      description: '写 OKR',
      content: '# 新版'
    })
    await waitFor(() => container.querySelector('[data-skill-editor]') === null)
    expect(onChanged).toHaveBeenCalled()

    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-delete]'))
    await waitFor(() => container.querySelector('[data-skill-delete-confirm]'))
    expect(runtime.skillDelete).not.toHaveBeenCalled()
    expect(container.textContent).toContain(resolveMessage('zh', 'settings.skillDeleteConfirm', { name: 'okr-writer' }))
    await click(container.querySelector('[data-skill-delete-confirm]'))
    await waitFor(() => runtime.skillDelete.mock.calls.length === 1)
    expect(runtime.skillDelete).toHaveBeenCalledWith('b1', 'okr-writer')
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]') === null)
  })

  it('exports a Bot skill through runtime.skillExport', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    await renderSection({ runtime })
    await waitFor(() => container.querySelector('[data-settings-skill="okr-writer"]'))
    await click(container.querySelector('[data-settings-skill="okr-writer"] [data-skill-export]'))
    await waitFor(() => runtime.skillExport.mock.calls.length === 1)
    expect(runtime.skillExport).toHaveBeenCalledWith('b1', 'okr-writer')
  })

  it('shows localized errors from the runtime', async () => {
    const { runtime } = skillRuntime(skillsFixture())
    runtime.skillsList.mockRejectedValueOnce(new BotRpcError('bot/refused', 'nope', 403))
    await renderSection({ runtime })
    await waitFor(() => (
      (container.querySelector('[data-skill-error]')?.textContent ?? '').includes(resolveMessage('zh', 'error.refused'))
    ))
  })

  it('renders inside the Bot settings dialog skills section and refreshes the store after changes', async () => {
    const bot = {
      id: 'b1',
      name: '销售助手',
      role: '销售',
      instructions: '',
      workDir: '/tmp/bot',
      model: '',
      effort: '',
      agentPreset: '',
      sessionId: 'session-b1'
    }
    const snapshot = {
      bots: {
        status: 'ready',
        value: { revision: 1, mainBotId: null, mainBotIds: [], bots: [bot], work: { bots: {}, approvals: [] }, models: [] }
      },
      catalog: { status: 'ready', entries: [], categories: [], stale: false },
      desktop: { status: 'ready', sessions: {}, onboarding: { guideSeen: true }, bindings: {}, templates: [] },
      feedStatus: 'streaming'
    }
    const store = {
      getSnapshot: () => snapshot,
      subscribe: () => () => {},
      refreshBots: vi.fn(async () => {}),
      refreshCatalog: vi.fn(async () => {}),
      refreshDesktop: vi.fn(async () => {})
    }
    const api = {
      templates: vi.fn(async () => ({ templates: [] })),
      plugins: vi.fn(async () => ({ plugins: [] }))
    }
    const { runtime } = skillRuntime(skillsFixture())
    await renderElement(React.createElement(BotSettingsDialog, {
      open: true,
      bot,
      bots: [bot],
      store,
      runtime,
      api,
      ui: { pickDirectory: vi.fn() },
      t: zhT,
      onClose: vi.fn(),
      onChanged: vi.fn(),
      onOpenPublish: vi.fn()
    }))

    await waitFor(() => container.querySelector('[data-settings-section="skills"] [data-settings-skill="okr-writer"]'))
    const section = container.querySelector('[data-settings-section="skills"]')
    expect(runtime.skillsList).toHaveBeenCalledWith('b1')
    expect(section.textContent).toContain(resolveMessage('zh', 'settings.skillsSection'))

    await click(section.querySelector('[data-settings-skill="okr-writer"] [data-skill-toggle]'))
    await waitFor(() => store.refreshBots.mock.calls.length >= 1)
    expect(store.refreshDesktop).toHaveBeenCalled()
  })
})
