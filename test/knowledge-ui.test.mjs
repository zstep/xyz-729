import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { KnowledgePanel } from '../packages/pengbao-desktop-knowledge/src/knowledge-panel.jsx'
import { KnowledgeToolView } from '../packages/pengbao-desktop-knowledge/src/knowledge-tool-view.jsx'
import { createKnowledgeNavigation } from '../packages/pengbao-desktop-knowledge/src/view-store.js'
import { KNOWLEDGE_TOOL_NAMES } from '../packages/pengbao-desktop-knowledge/src/tool-results.js'
import { dictionaries, knowledgeMessage } from '../packages/pengbao-desktop-knowledge/src/locales.js'

const projectRoot = path.resolve(import.meta.dirname, '..')

function translator(active) {
  return (key, params) => knowledgeMessage(active, key, params)
}

function fakeLocale(active = 'zh-CN') {
  let current = active
  return {
    getSnapshot: () => ({ active: current }),
    setActive: next => { current = next },
    subscribe: () => () => {},
    bind: () => (key, params) => knowledgeMessage(current, key, params),
    register: (ns, dict) => { expect(ns).toBe('pengbao-desktop-knowledge'); expect(dict).toEqual(dictionaries); return () => {} }
  }
}

function resultBlock(toolName, text, args = {}) {
  return {
    kind: 'tool-result',
    name: toolName,
    isError: false,
    content: [{ type: 'text', text }],
    args: undefined,
    call: { name: toolName, argsRaw: JSON.stringify(args) }
  }
}

describe('knowledge client bundle contract', () => {
  it('declares the local package, registers the library panel and tool citation views', async () => {
    const manifest = JSON.parse(await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knowledge/package.json'), 'utf8'))
    expect(manifest).toMatchObject({
      name: 'pengbao-desktop-knowledge',
      private: true,
      type: 'module',
      main: './index.js',
      exports: {
        '.': './index.js',
        './client': './client.js',
        './package.json': './package.json'
      }
    })
    expect(manifest.dsh?.client?.platform).toBe('web')
    expect(manifest.dsh.client.inject).toEqual(expect.arrayContaining([
      '@deepseek-ai/dsh-client-locale',
      '@deepseek-ai/dsh-client-ui-layout',
      '@deepseek-ai/dsh-client-ui-sidebar',
      '@deepseek-ai/dsh-client-ui-tool',
      '@deepseek-ai/dsh-client-ui-conversation',
      '@deepseek-ai/dsh-api-session-controller',
      '@deepseek-ai/dsh-client-ui-input-trigger',
      '@deepseek-ai/dsh-client-ui-commands'
    ]))

    const source = await readFile(path.join(projectRoot, 'packages/pengbao-desktop-knowledge/client.js'), 'utf8')
    expect(source).toContain('window.__ModuleLoader__.load({')
    expect(source).toMatch(/id:\s*'pengbao-desktop-knowledge'/)
    const requires = [...new Set([...source.matchAll(/\brequire\(\s*["']([^"']+)["']\s*\)/gu)].map(match => match[1]))]
    expect(requires).toEqual(['react', 'react-dom'])

    let definition
    const loaderWindow = {
      __ModuleLoader__: {
        load(value) { definition = value }
      }
    }
    vm.runInNewContext(source, {
      window: loaderWindow,
      console,
      setTimeout,
      clearTimeout,
      setInterval,
      clearInterval,
      queueMicrotask
    })
    expect(definition).toMatchObject({ id: 'pengbao-desktop-knowledge' })
    expect(typeof definition.factory).toBe('function')
    const plugin = definition.factory(name => {
      if (name === 'react') return React
      if (name === 'react-dom') return { createPortal: value => value }
      throw new Error(`unexpected require ${name}`)
    })
    expect(typeof plugin.apply).toBe('function')
    expect(plugin.inject).toEqual(['slots', 'locale', 'layout', 'sessions', 'uiConversation', 'commandUi'])

    const registrations = []
    const commandRegistrations = []
    const selectPanel = vi.fn()
    const locale = fakeLocale('zh-CN')
    const commandUi = {
      register: vi.fn(contribution => {
        commandRegistrations.push(contribution)
        return () => undefined
      })
    }
    const sessions = {
      binding: vi.fn(sessionId => sessionId === 'sess-missing' ? undefined : { session: { sessionId } }),
      subagentAddress: vi.fn(sessionId => sessionId === 'sess-subagent' ? { sessionId } : undefined)
    }
    const ctx = {
      locale,
      layout: { selectPanel },
      commandUi,
      sessions,
      effect: setup => setup(),
      slots: {
        inject: (name, callback) => {
          const result = callback()
          if (result && typeof result === 'object' && Symbol.iterator in result) {
            for (const _entry of result) void _entry
          }
          return result
        },
        register: (config, component) => {
          registrations.push({ config, component })
          return () => undefined
        }
      }
    }
    plugin.apply(ctx)
    expect(registrations.map(({ config }) => config.name).sort()).toEqual([
      'main',
      'sidebar.panellist',
      'sidebar.pinned',
      'conversation.input.overlay',
      ...KNOWLEDGE_TOOL_NAMES.map(() => 'tool.call.toolview')
    ].sort())
    expect(registrations.some(({ config }) => config.name === 'conversation.input.left')).toBe(false)
    expect(commandRegistrations).toHaveLength(1)
    const command = commandRegistrations[0]
    expect(command.name).toBe('library')
    expect(command.ui).toEqual({ kind: 'action', run: expect.any(Function) })
    expect(command.label()).toBe('资料库')
    expect(command.description()).toBe('从资料库选择资料添加到当前会话')
    expect(typeof command.icon).toBe('function')
    expect(renderToStaticMarkup(React.createElement(command.icon, { size: 16 }))).toContain('<svg')
    const overlay = registrations.find(({ config }) => config.name === 'conversation.input.overlay')
    expect(overlay?.config.id).toBe('pengbao-library-picker')
    const overlayInject = overlay?.config.inject?.()
    expect(overlayInject?.picker).toBeDefined()
    expect(command.available({ sessionId: 'sess-1' })).toBe(false)
    loaderWindow.dshDesktop = { knowledge: { request: vi.fn() } }
    expect(command.available({ sessionId: 'sess-1' })).toBe(true)
    expect(command.available({ sessionId: 'sess-missing' })).toBe(false)
    expect(command.available({ sessionId: 'sess-subagent' })).toBe(false)
    expect(command.available({})).toBe(false)
    command.ui.run({ sessionId: 'sess-1' })
    expect(overlayInject?.picker?.isOpen('sess-1')).toBe(true)
    expect(overlayInject?.picker?.isOpen('sess-2')).toBe(false)
    overlayInject?.picker?.close('sess-1')
    expect(overlayInject?.picker?.isOpen('sess-1')).toBe(false)
    const overlayMarkup = renderToStaticMarkup(React.createElement(overlay.component, {
      sessionId: 'sess-1',
      inputActions: { addAttachments: () => true },
      ...overlayInject
    }))
    expect(overlayMarkup).not.toContain('pb-library-trigger')
    expect(overlayMarkup).toBe('')
    const main = registrations.find(({ config }) => config.name === 'main')
    expect(main?.config.key).toBe('knowledge')
    const panelInject = main?.config.inject?.()
    expect(panelInject?.api).toBeDefined()
    expect(panelInject?.navigation).toBeDefined()
    expect(panelInject?.pinStore).toBeDefined()
    expect(panelInject?.composerBridge).toBeDefined()
    expect(typeof panelInject?.openSession).toBe('function')
    const sidebar = registrations.find(({ config }) => config.name === 'sidebar.panellist')
    expect(sidebar?.config.id).toBe('knowledge')
    expect(sidebar?.config.label()).toBe('资料库')
    expect(renderToStaticMarkup(React.createElement(sidebar.component, { size: 16 }))).toContain('<svg')
    ctx.locale.setActive('en-US')
    expect(sidebar?.config.label()).toBe('Knowledge')
    expect(command.label()).toBe('Library')
    expect(command.description()).toBe('Choose items from the library to add to this conversation')
    const toolKeys = registrations.filter(({ config }) => config.name === 'tool.call.toolview').map(({ config }) => config.key)
    expect(toolKeys.sort()).toEqual([...KNOWLEDGE_TOOL_NAMES].sort())
  })
})

describe('knowledge navigation store', () => {
  it('routes conversation citations to the library panel and notifies subscribers', () => {
    const openPanel = vi.fn()
    const navigation = createKnowledgeNavigation({ openPanel })
    const listener = vi.fn()
    const unsubscribe = navigation.subscribe(listener)
    navigation.openItem('item-1')
    expect(openPanel).toHaveBeenCalledOnce()
    expect(listener).toHaveBeenCalledOnce()
    expect(navigation.getSnapshot()).toMatchObject({ kind: 'item', itemId: 'item-1', requestId: 1 })
    navigation.openSearch('退款口径')
    expect(navigation.getSnapshot()).toMatchObject({ kind: 'search', query: '退款口径', requestId: 2 })
    navigation.openItem('   ')
    expect(navigation.getSnapshot().requestId).toBe(2)
    unsubscribe()
  })
})

describe('knowledge conversation citation views', () => {
  const navigation = {
    openItem: vi.fn(),
    openSearch: vi.fn()
  }
  const expanded = () => ({ expanded: true, setExpanded: () => {}, toggle: () => {} })

  it('renders weknora search passages with titles, scores and snippets', () => {
    const markup = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'weknora_search',
      block: resultBlock('weknora_search', [
        '1 passage(s) for "退款口径" (searched: kb-1):',
        '',
        '[1] 退款手册 · score 0.812 · chunk 2 · knowledge_id: kid-1',
        '按付款日统计退款金额。'
      ].join('\n'), { query: '退款口径' }),
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(markup).toContain('知识库检索')
    expect(markup).toContain('退款手册')
    expect(markup).toContain('得分 0.812')
    expect(markup).toContain('按付款日统计退款金额。')
  })

  it('renders weknora ask references and weknora read documents', () => {
    const ask = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'weknora_ask',
      block: resultBlock('weknora_ask', [
        '退款率按付款日统计。',
        '',
        'Citations:',
        '[1] 退款手册 · chunk 2 · knowledge_id: kid-1',
        '',
        'WeKnora session: sess-1 (pass session_id)'
      ].join('\n'), { query: '退款率' }),
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(ask).toContain('知识库问答')
    expect(ask).toContain('退款率按付款日统计。')
    expect(ask).toContain('引用来源')
    expect(ask).toContain('退款手册')
    expect(ask).toContain('sess-1')

    const read = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'weknora_read_document',
      block: resultBlock('weknora_read_document', [
        'Document 操作手册 (kid-1), passages 1 of 3 (page 1):',
        '',
        'Summary: 摘要内容',
        '',
        '正文内容'
      ].join('\n'), { knowledge_id: 'kid-1' }),
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(read).toContain('读取知识文档')
    expect(read).toContain('操作手册')
    expect(read).toContain('摘要内容')
    expect(read).toContain('正文内容')
  })

  it('renders platform MCP ask citations with clickable [doc:n]/[data:n] markers', () => {
    const payload = JSON.stringify({
      answer: '结论见 [doc:1]，数据见 [data:1]。',
      answer_source: 'llm',
      document_citations: [{ index: 1, item_id: 'item-1', title: '退款手册', snippet: '片段说明', viewer_url: 'https://data.ecombus.net/k' }],
      data_citations: [{ index: 1, tool: 'run_sql', project: 'duckdb', summary: { row_count: 2 } }],
      tool_calls: [{ tool: 'run_sql', ok: true }]
    })
    const markup = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'mcp__pengbao_data__ask_knowledge',
      block: resultBlock('mcp__pengbao_data__ask_knowledge', payload, { question: '退款情况' }),
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(markup).toContain('知识库问答')
    expect(markup).toContain('data-kind="doc"')
    expect(markup).toContain('data-kind="data"')
    expect(markup).toContain('[doc:1]')
    expect(markup).toContain('[data:1]')
    expect(markup).toContain('退款手册')
    expect(markup).toContain('片段说明')
    expect(markup).toContain('结构化数据引用')
    expect(markup).toContain('run_sql')
    expect(markup).toContain('row_count')
  })

  it('renders MCP search hits and clear tool failures', () => {
    const payload = JSON.stringify({
      query: '退款',
      hits: [
        { title: '退款手册', snippet: '按店铺统计', score: 0.77, item_id: 'item-1', space_name: '财务空间', viewer_url: 'https://data.ecombus.net/k' }
      ],
      citations: [{ id: 'item-1', title: '退款手册' }]
    })
    const search = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'mcp__pengbao_data__search_knowledge',
      block: resultBlock('mcp__pengbao_data__search_knowledge', payload, { query: '退款' }),
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(search).toContain('知识库检索')
    expect(search).toContain('退款手册')
    expect(search).toContain('得分 0.770')
    expect(search).toContain('财务空间')

    const failed = renderToStaticMarkup(React.createElement(KnowledgeToolView, {
      toolName: 'weknora_search',
      block: {
        kind: 'tool-result',
        name: 'weknora_search',
        isError: true,
        content: [{ type: 'text', text: 'weknora_search failed with HTTP 403: forbidden' }],
        args: undefined,
        call: { name: 'weknora_search', argsRaw: '{"query":"退款"}' }
      },
      useDisclosure: expanded,
      t: translator('zh-CN'),
      navigation
    }))
    expect(failed).toContain('data-state="error"')
    expect(failed).toContain('失败')
    expect(failed).toContain('HTTP 403')
  })

  it('renders the Chinese library panel shell', () => {
    const markup = renderToStaticMarkup(React.createElement(KnowledgePanel, {
      api: {},
      navigation: createKnowledgeNavigation(),
      t: translator('zh-CN')
    }))
    expect(markup).toContain('资料库')
    expect(markup).toContain('最近')
    expect(markup).toContain('来自任务')
    expect(markup).toContain('我的资料')
    expect(markup).toContain('团队资料')
    expect(markup).toContain('分享给我')
    expect(markup).toContain('已固定')
    expect(markup).toContain('新建知识集')
    expect(markup).toContain('上传文件')
    expect(markup).toContain('检索')
    expect(markup).toContain('问答')
  })
})
