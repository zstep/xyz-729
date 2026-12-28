import { describe, expect, it } from 'vitest'
import {
  formatScore,
  parseKnowledgeToolResult,
  parseMcpAskResult,
  parseMcpSearchResult,
  parseWeKnoraAsk,
  parseWeKnoraRead,
  parseWeKnoraSearch,
  resultTextOf,
  splitCitationMarkers,
  toolCallQuery,
  toolKindOf
} from '../packages/pengbao-desktop-knowledge/src/tool-results.js'

describe('knowledge tool result parsers', () => {
  it('joins result text blocks and splits [doc:n]/[data:n] markers', () => {
    expect(resultTextOf([
      { type: 'text', text: 'hello ' },
      { type: 'image', attachment: { id: 'a' } },
      { type: 'text', text: 'world' }
    ])).toContain('hello')
    expect(splitCitationMarkers('答案见 [doc:1] 与 [data:2]。')).toEqual([
      { type: 'text', text: '答案见 ' },
      { type: 'doc', index: 1, raw: '[doc:1]' },
      { type: 'text', text: ' 与 ' },
      { type: 'data', index: 2, raw: '[data:2]' },
      { type: 'text', text: '。' }
    ])
    expect(formatScore(0.12345)).toBe('0.123')
    expect(formatScore(undefined)).toBe('—')
  })

  it('parses weknora search passages, scores and named documents', () => {
    const text = [
      '2 passage(s) for "退款口径" (searched: kb-1, kb-2):',
      '',
      '[1] 退款手册 · score 0.812 · chunk 3 · knowledge_id: kid-1',
      '第一行内容',
      '第二行内容',
      '',
      '[2] 结算规则 · score 0.400 · chunk 0 · knowledge_id: kid-2',
      '片段内容',
      '(passage truncated)',
      '',
      'Documents named "退款口径" (read them with weknora_read_document):',
      '- 退款口径说明 · knowledge_id: kid-3 · in 财务库'
    ].join('\n')
    const parsed = parseWeKnoraSearch(text)
    expect(parsed.kind).toBe('weknora-search')
    expect(parsed.query).toBe('退款口径')
    expect(parsed.scope).toBe('kb-1, kb-2')
    expect(parsed.passages).toEqual([
      {
        rank: 1,
        document: '退款手册',
        score: 0.812,
        chunk_index: 3,
        knowledge_id: 'kid-1',
        content: '第一行内容\n第二行内容',
        truncated: false
      },
      {
        rank: 2,
        document: '结算规则',
        score: 0.4,
        chunk_index: 0,
        knowledge_id: 'kid-2',
        content: '片段内容',
        truncated: true
      }
    ])
    expect(parsed.documents).toEqual([
      { title: '退款口径说明', knowledge_id: 'kid-3', knowledge_base: '财务库' }
    ])
  })

  it('handles empty weknora search and named-only matches', () => {
    expect(parseWeKnoraSearch('Nothing in WeKnora matched "x" (searched: kb). Try again.').empty).toBe(true)
    const namedOnly = parseWeKnoraSearch([
      'No passage matched "退款", but its name matches document(s).',
      '',
      'Documents named "退款" (read them with weknora_read_document):',
      '- 退款文档 · knowledge_id: kid-9 · in 财务库'
    ].join('\n'))
    expect(namedOnly.empty).toBe(true)
    expect(namedOnly.documents).toHaveLength(1)
  })

  it('parses weknora read document pages with summary and pagination flags', () => {
    const parsed = parseWeKnoraRead([
      'Document 操作手册 (kid-1), passages 2 of 5 (page 1):',
      '',
      'Summary: 这是一份摘要。',
      '',
      '正文第一段',
      '',
      '正文第二段',
      '(more passages available: request page 2)',
      '(content truncated)'
    ].join('\n'))
    expect(parsed).toMatchObject({
      kind: 'weknora-read',
      title: '操作手册',
      knowledge_id: 'kid-1',
      page: 1,
      returned_chunks: 2,
      total_chunks: 5,
      summary: '这是一份摘要。',
      content: '正文第一段\n\n正文第二段',
      has_more: true,
      truncated: true
    })
    expect(parseWeKnoraRead('Document 手册 (kid-1) has no passage on page 2 (1 passage(s) in total).')).toMatchObject({
      returned_chunks: 0,
      total_chunks: 1,
      page: 2
    })
  })

  it('parses weknora ask answers, citations, tools and session', () => {
    const parsed = parseWeKnoraAsk([
      '退款率按付款日统计。',
      '',
      'Citations:',
      '[1] 退款手册 · chunk 2 · knowledge_id: kid-1',
      '[2] 结算规则 · chunk 0 · knowledge_id: kid-2',
      '',
      'WeKnora tools used: hybrid_search, rerank',
      '',
      'WeKnora session: sess-1 (pass session_id to ask a follow-up in context)'
    ].join('\n'))
    expect(parsed.kind).toBe('weknora-ask')
    expect(parsed.answer).toBe('退款率按付款日统计。')
    expect(parsed.references).toEqual([
      { index: 1, document: '退款手册', chunk_index: 2, knowledge_id: 'kid-1' },
      { index: 2, document: '结算规则', chunk_index: 0, knowledge_id: 'kid-2' }
    ])
    expect(parsed.tools).toEqual(['hybrid_search', 'rerank'])
    expect(parsed.session_id).toBe('sess-1')
  })

  it('parses weknora knowledge base listing', () => {
    const parsed = parseKnowledgeToolResult('weknora_list_knowledge_bases', [
      '2 knowledge base(s):',
      '- 财务库 (id: kb-1) — 财务文档',
      '- 技术库 (id: kb-2)'
    ].join('\n'))
    expect(parsed).toEqual({
      kind: 'weknora-bases',
      items: [
        { name: '财务库', id: 'kb-1', description: '财务文档' },
        { name: '技术库', id: 'kb-2', description: '' }
      ]
    })
  })

  it('parses platform MCP search and ask JSON payloads', () => {
    const search = parseMcpSearchResult(JSON.stringify({
      query: '退款',
      hits: [
        { title: '退款手册', snippet: '按店铺统计', score: 0.77, item_id: 'item-1', space_name: '财务空间', citation_type: 'document', viewer_url: 'https://data.ecombus.net/x' },
        { title: '语义模型', snippet: '口径', score: 0.3, item_id: 'item-2', citation_type: 'semantic_model' }
      ],
      citations: [{ id: 'item-1', title: '退款手册', snippet: '按店铺统计', score: 0.77 }],
      total: 2
    }))
    expect(search.kind).toBe('mcp-search')
    expect(search.query).toBe('退款')
    expect(search.hits).toHaveLength(2)
    expect(search.hits[0]).toMatchObject({ title: '退款手册', item_id: 'item-1', score: 0.77 })
    expect(search.hits[1].citation_type).toBe('semantic_model')
    expect(search.citations[0]).toMatchObject({ item_id: 'item-1', title: '退款手册' })

    const ask = parseMcpAskResult(JSON.stringify({
      answer: '结论 [doc:1]，数据 [data:1]。',
      answer_source: 'llm',
      document_citations: [{ index: 1, item_id: 'item-1', title: '退款手册', snippet: '片段', viewer_url: 'https://data.ecombus.net/knowledge?item=item-1' }],
      data_citations: [{ index: 1, tool: 'run_sql', project: 'duckdb', summary: { columns: ['n'], row_count: 1 } }],
      tool_calls: [{ tool: 'run_sql', ok: true, error: null }]
    }))
    expect(ask.kind).toBe('mcp-ask')
    expect(ask.answer).toContain('[doc:1]')
    expect(ask.document_citations[0]).toMatchObject({ index: 1, item_id: 'item-1', title: '退款手册' })
    expect(ask.data_citations[0]).toMatchObject({ index: 1, tool: 'run_sql', project: 'duckdb' })
    expect(ask.tool_calls[0]).toEqual({ tool: 'run_sql', ok: true, error: '' })

    // FastMCP may wrap the payload in a result envelope or a stringified JSON body.
    const wrapped = parseMcpAskResult(JSON.stringify({ result: { answer: 'ok', document_citations: [] } }))
    expect(wrapped.answer).toBe('ok')
    const fallback = parseMcpAskResult('not json at all')
    expect(fallback).toMatchObject({ raw: true, answer: 'not json at all' })
  })

  it('falls back gracefully for unknown tools and extracts tool call queries', () => {
    expect(toolKindOf('weknora_search')).toBe('weknora-search')
    expect(toolKindOf('mcp__pengbao_data__ask_knowledge')).toBe('mcp-ask')
    expect(toolKindOf('bash')).toBeNull()
    expect(toolCallQuery('weknora_search', { query: ' 退款 ' })).toBe(' 退款 ')
    expect(toolCallQuery('weknora_ask', { question: '怎么退款' })).toBe('怎么退款')
    expect(toolCallQuery('weknora_read_document', { knowledge_id: 'kid' })).toBe('kid')
    expect(parseKnowledgeToolResult('unknown_tool', 'x')).toBeNull()
  })
})
