import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import React from 'react'
import { describe, expect, it, vi } from 'vitest'
import { dictionaries, knowledgeMessage } from '../packages/pengbao-desktop-knowledge/src/locales.js'

const projectRoot = path.resolve(import.meta.dirname, '..')
const t = (key, params) => knowledgeMessage('zh-CN', key, params)

async function loadPlugin(request) {
  const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knowledge/client.js'), 'utf8')
  let definition
  const window = {
    __ModuleLoader__: { load(value) { definition = value } },
    dshDesktop: { knowledge: { request } }
  }
  vm.runInNewContext(source, { window, console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask })
  return definition.factory(name => {
    if (name === 'react') return React
    if (name === 'react-dom') return { createPortal: value => value }
    throw new Error(`unexpected require ${name}`)
  })
}

function createContext(inputTriggers) {
  const locale = {
    getSnapshot: () => ({ active: 'zh-CN' }),
    setActive: () => {},
    subscribe: () => () => {},
    bind: () => t,
    register: (ns, dict) => { expect(ns).toBe('pengbao-desktop-knowledge'); expect(dict).toEqual(dictionaries); return () => {} }
  }
  return {
    locale,
    layout: { selectPanel: vi.fn() },
    sessions: { using: vi.fn() },
    uiConversation: {},
    get: name => name === 'inputTriggers' ? inputTriggers : undefined,
    effect: setup => setup(),
    slots: {
      inject: (_name, callback) => {
        const result = callback()
        if (result && typeof result === 'object' && Symbol.iterator in result) for (const _entry of result) void _entry
        return result
      },
      register: () => () => undefined
    }
  }
}

describe('desktop library conversation reference codec', () => {
  it('registers a library trigger source and revalidates item/set references at send time', async () => {
    const source = { registerSource: vi.fn(value => { source.registered = value; return () => {} }) }
    const request = vi.fn(async (action, payload) => {
      if (action === 'items.get') {
        if (payload.itemId === 'it-1') return { ok: true, result: { item: { id: 'it-1', item_id: 'it-1', title: '退款手册', resource_type: 'document' } } }
        return { ok: false, error: '没有权限访问该资料。', status: 403 }
      }
      if (action === 'library.sets') return { ok: true, result: { sets: [{ id: 'sp-1', name: '运营知识集' }] } }
      return { ok: true, result: {} }
    })
    const plugin = await loadPlugin(request)
    plugin.apply(createContext(source))
    expect(source.registerSource).toHaveBeenCalledOnce()
    const trigger = source.registered
    expect(trigger).toMatchObject({ trigger: '@', name: 'library' })
    expect(trigger.codec.clipboardText('it-1')).toBe('@library/it-1')
    expect(trigger.codec.clipboardText('set:sp-1')).toBe('@library/set/sp-1')

    const itemText = await trigger.codec.serialize('it-1', new AbortController().signal)
    expect(itemText).toBe('[资料库引用 pengbao_item:it-1] 退款手册')
    expect(itemText).not.toMatch(/https?:\/\/|\/Users\/|token|Bearer/iu)
    expect(request).toHaveBeenCalledWith('items.get', { itemId: 'it-1' })

    await expect(trigger.codec.serialize('it-revoked', new AbortController().signal)).rejects.toThrow('引用的资料已失效或当前账号无权限访问')
    const setText = await trigger.codec.serialize('set:sp-1', new AbortController().signal)
    expect(setText).toBe('[资料库知识集 pengbao_set:sp-1] 运营知识集')
    await expect(trigger.codec.serialize('set:sp-unknown', new AbortController().signal)).rejects.toThrow('引用的资料已失效或当前账号无权限访问')
  })
})
