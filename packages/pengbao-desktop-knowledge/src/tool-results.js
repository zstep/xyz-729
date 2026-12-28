// Pure parsers for knowledge tool results. Kept free of React so the
// conversation citation views stay testable without a browser.

export function resultTextOf(content) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (block && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
    else if (block && typeof block === 'object') parts.push(JSON.stringify(block))
  }
  return parts.join('\n')
}

export function formatScore(score) {
  return typeof score === 'number' && Number.isFinite(score) ? score.toFixed(3) : '—'
}

export function splitCitationMarkers(text) {
  if (typeof text !== 'string' || text === '') return []
  const segments = []
  const pattern = /\[(doc|data):(\d+)\]/g
  let last = 0
  let match
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) segments.push({ type: 'text', text: text.slice(last, match.index) })
    segments.push({ type: match[1] === 'doc' ? 'doc' : 'data', index: Number(match[2]), raw: match[0] })
    last = match.index + match[0].length
  }
  if (last < text.length) segments.push({ type: 'text', text: text.slice(last) })
  return segments
}

function parseNamedDocuments(text) {
  const marker = /\n\nDocuments named "[^"]*" \(read them with \S+\):\n([\s\S]*)$/u.exec(text)
  if (!marker) return { documents: [], rest: text }
  const documents = []
  for (const line of marker[1].split('\n')) {
    const match = /^- (.*?) · knowledge_id: (\S+) · in (.*)$/u.exec(line.trim())
    if (match) documents.push({ title: match[1], knowledge_id: match[2], knowledge_base: match[3] })
  }
  return { documents, rest: text.slice(0, marker.index) }
}

export function parseWeKnoraSearch(text) {
  const source = typeof text === 'string' ? text : ''
  const { documents, rest } = parseNamedDocuments(source)
  const header = /^(\d+) passage\(s\) for "([\s\S]*)" \(searched: ([^)]*)\):/u.exec(rest)
  if (!header) {
    return {
      kind: 'weknora-search',
      count: 0,
      query: '',
      scope: '',
      passages: [],
      documents,
      empty: true,
      raw: source
    }
  }
  const count = Number(header[1])
  let body = rest.slice(header[0].length).replace(/^\s+/u, '')
  const blocks = body === '' ? [] : body.split(/\n\n(?=\[\d+\] [^\n]* · score [^\n]* · chunk -?\d+ · knowledge_id: \S+\n)/u)
  const passages = []
  for (const block of blocks) {
    const match = /^\[(\d+)\] ([\s\S]*?) · score ([^\s]+) · chunk (-?\d+) · knowledge_id: (\S+)\n?([\s\S]*)$/u.exec(block)
    if (!match) continue
    let content = match[6] ?? ''
    const truncated = /\n\(passage truncated\)\s*$/u.test(content)
    if (truncated) content = content.replace(/\n\(passage truncated\)\s*$/u, '')
    passages.push({
      rank: Number(match[1]),
      document: match[2],
      score: Number.isFinite(Number(match[3])) ? Number(match[3]) : null,
      chunk_index: Number(match[4]),
      knowledge_id: match[5],
      content: content.trim(),
      truncated
    })
  }
  return {
    kind: 'weknora-search',
    count,
    query: header[2],
    scope: header[3],
    passages,
    documents,
    empty: passages.length === 0,
    raw: source
  }
}

export function parseWeKnoraRead(text) {
  const source = typeof text === 'string' ? text : ''
  const empty = /^Document (.*) has no passage on page (\d+) \((\d+) passage\(s\) in total\)\./u.exec(source)
  if (empty) {
    return {
      kind: 'weknora-read',
      title: empty[1],
      knowledge_id: '',
      page: Number(empty[2]),
      total_chunks: Number(empty[3]),
      returned_chunks: 0,
      summary: '',
      content: '',
      has_more: false,
      truncated: false
    }
  }
  const header = /^Document ([\s\S]*), passages (\d+) of (\d+) \(page (\d+)\):/u.exec(source)
  if (!header) return { kind: 'weknora-read', title: '', knowledge_id: '', content: source, summary: '', page: 1, total_chunks: 0, returned_chunks: 0, has_more: false, truncated: false, raw: source }
  const label = header[1]
  const labelMatch = /^(.*) \(([^()]+)\)$/u.exec(label)
  const title = labelMatch ? labelMatch[1] : ''
  const knowledgeId = labelMatch ? labelMatch[2] : label
  let rest = source.slice(header[0].length).replace(/^\s+/u, '')
  let summary = ''
  const summaryMatch = /^Summary: ([\s\S]*?)(?=\n\n|$)/u.exec(rest)
  if (summaryMatch) {
    summary = summaryMatch[1]
    rest = rest.slice(summaryMatch[0].length).replace(/^\s+/u, '')
  }
  let hasMore = false
  let truncated = false
  for (let pass = 0; pass < 2; pass += 1) {
    rest = rest.replace(/\n+\(more passages available: request page \d+\)\s*$/u, () => { hasMore = true; return '' })
    rest = rest.replace(/\n+\(content truncated\)\s*$/u, () => { truncated = true; return '' })
  }
  return {
    kind: 'weknora-read',
    title,
    knowledge_id: knowledgeId,
    page: Number(header[4]),
    returned_chunks: Number(header[2]),
    total_chunks: Number(header[3]),
    summary,
    content: rest.trim(),
    has_more: hasMore,
    truncated
  }
}

export function parseWeKnoraAsk(text) {
  const source = typeof text === 'string' ? text : ''
  let rest = source
  let sessionId = ''
  const sessionMatch = /\n\nWeKnora session: ([^\s(]+)/u.exec(rest)
  if (sessionMatch) {
    sessionId = sessionMatch[1]
    rest = rest.slice(0, sessionMatch.index)
  }
  let tools = []
  const toolsMatch = /\n\nWeKnora tools used: ([^\n]+)/u.exec(rest)
  if (toolsMatch) {
    tools = toolsMatch[1].split(',').map(value => value.trim()).filter(Boolean)
    rest = rest.slice(0, toolsMatch.index)
  }
  let references = []
  const citationsMatch = /\n\nCitations:\n([\s\S]*)$/u.exec(rest)
  if (citationsMatch) {
    for (const line of citationsMatch[1].split('\n')) {
      const match = /^\[(\d+)\] ([\s\S]*?) · chunk (-?\d+) · knowledge_id: (\S+)$/u.exec(line.trim())
      if (match) {
        references.push({
          index: Number(match[1]),
          document: match[2],
          chunk_index: Number(match[3]),
          knowledge_id: match[4]
        })
      }
    }
    rest = rest.slice(0, citationsMatch.index)
  }
  return {
    kind: 'weknora-ask',
    answer: rest.trim(),
    references,
    tools,
    session_id: sessionId,
    raw: source
  }
}

export function parseWeKnoraKnowledgeBases(text) {
  const source = typeof text === 'string' ? text : ''
  const items = []
  for (const line of source.split('\n')) {
    const match = /^- (.*?) \(id: (\S+)\)(?: — (.*))?$/u.exec(line.trim())
    if (match) items.push({ name: match[1], id: match[2], description: match[3] ?? '' })
  }
  return { kind: 'weknora-bases', items }
}

function recordOf(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

function arrayOf(value) {
  return Array.isArray(value) ? value : []
}

function parseJsonPayload(text) {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  if (trimmed === '' || (!trimmed.startsWith('{') && !trimmed.startsWith('[') && !trimmed.startsWith('"'))) return null
  try {
    let parsed = JSON.parse(trimmed)
    if (typeof parsed === 'string') {
      try { parsed = JSON.parse(parsed) } catch { return parsed }
    }
    const record = recordOf(parsed)
    if (record && 'result' in record && recordOf(record.result) && !('hits' in record) && !('answer' in record) && !('content' in record)) {
      return record.result
    }
    return parsed
  } catch {
    return null
  }
}

function normalizeHits(record) {
  const raw = arrayOf(record.hits).length > 0 ? record.hits : arrayOf(record.results)
  return raw.map(hit => {
    const item = recordOf(hit) ?? {}
    return {
      title: typeof item.title === 'string' ? item.title : '',
      snippet: typeof item.snippet === 'string'
        ? item.snippet
        : typeof item.content === 'string' ? item.content : '',
      score: typeof item.score === 'number' && Number.isFinite(item.score) ? item.score : null,
      item_id: typeof item.item_id === 'string' ? item.item_id : '',
      knowledge_id: typeof item.knowledge_id === 'string' ? item.knowledge_id : '',
      space_name: typeof item.space_name === 'string' ? item.space_name : '',
      citation_type: typeof item.citation_type === 'string' ? item.citation_type : 'document',
      resource_type: typeof item.resource_type === 'string' ? item.resource_type : '',
      viewer_url: typeof item.viewer_url === 'string' ? item.viewer_url : '',
      source_url: typeof item.source_url === 'string' ? item.source_url : '',
      updated_at: typeof item.updated_at === 'string' ? item.updated_at : ''
    }
  })
}

function normalizeCitations(value) {
  return arrayOf(value).map((entry, position) => {
    const item = recordOf(entry) ?? {}
    return {
      index: typeof item.index === 'number' ? item.index : position + 1,
      item_id: typeof item.item_id === 'string' ? item.item_id : (typeof item.id === 'string' ? item.id : ''),
      title: typeof item.title === 'string' ? item.title : '',
      snippet: typeof item.snippet === 'string' ? item.snippet : '',
      space_name: typeof item.space_name === 'string' ? item.space_name : '',
      citation_type: typeof item.citation_type === 'string' ? item.citation_type : 'document',
      resource_type: typeof item.resource_type === 'string' ? item.resource_type : '',
      viewer_url: typeof item.viewer_url === 'string' ? item.viewer_url : '',
      source_url: typeof item.source_url === 'string' ? item.source_url : ''
    }
  })
}

function normalizeDataCitations(value) {
  return arrayOf(value).map((entry, position) => {
    const item = recordOf(entry) ?? {}
    return {
      index: typeof item.index === 'number' ? item.index : position + 1,
      tool: typeof item.tool === 'string' ? item.tool : '',
      project: typeof item.project === 'string' ? item.project : '',
      summary: recordOf(item.summary) ?? {},
      arguments: recordOf(item.arguments) ?? {}
    }
  })
}

export function parseMcpSearchResult(text) {
  const parsed = parseJsonPayload(text)
  const record = recordOf(parsed)
  if (!record) {
    return { kind: 'mcp-search', query: '', hits: [], citations: [], raw: typeof text === 'string' ? text : '' }
  }
  return {
    kind: 'mcp-search',
    query: typeof record.query === 'string' ? record.query : '',
    total: typeof record.total === 'number' ? record.total : arrayOf(record.hits).length,
    hits: normalizeHits(record),
    citations: normalizeCitations(record.citations),
    raw: ''
  }
}

export function parseMcpAskResult(text) {
  const parsed = parseJsonPayload(text)
  const record = recordOf(parsed)
  if (!record) {
    return {
      kind: 'mcp-ask',
      answer: typeof text === 'string' ? text : '',
      answer_source: '',
      document_citations: [],
      data_citations: [],
      tool_calls: [],
      raw: true
    }
  }
  const rawAnswer = record.answer
  const answer = typeof rawAnswer === 'string' ? rawAnswer : ''
  const documentCitations = normalizeCitations(record.document_citations ?? record.citations)
  const thisAnswer = {
    kind: 'mcp-ask',
    question: typeof record.question === 'string' ? record.question : '',
    answer,
    answer_source: typeof record.answer_source === 'string' ? record.answer_source : '',
    document_citations: documentCitations,
    data_citations: normalizeDataCitations(record.data_citations),
    tool_calls: arrayOf(record.tool_calls).map(entry => {
      const item = recordOf(entry) ?? {}
      return {
        tool: typeof item.tool === 'string' ? item.tool : '',
        ok: item.ok !== false,
        error: typeof item.error === 'string' ? item.error : ''
      }
    }),
    raw: false
  }
  return thisAnswer
}

export function parseMcpItemResult(text) {
  const parsed = parseJsonPayload(text)
  const record = recordOf(parsed)
  if (!record) return null
  const item = recordOf(record.item) ?? record
  const title = typeof item.title === 'string' ? item.title : ''
  if (title === '' && typeof item.id !== 'string') return null
  return {
    kind: 'mcp-item',
    title,
    id: typeof item.id === 'string' ? item.id : '',
    status: typeof item.status === 'string' ? item.status : '',
    resource_type: typeof item.resource_type === 'string' ? item.resource_type : '',
    space_name: typeof item.space_name === 'string' ? item.space_name : '',
    description: typeof item.description === 'string' ? item.description : '',
    viewer_url: typeof item.viewer_url === 'string' ? item.viewer_url : '',
    content: typeof item.content === 'string' ? item.content : ''
  }
}

export function toolKindOf(toolName) {
  if (toolName === 'weknora_search') return 'weknora-search'
  if (toolName === 'weknora_read_document') return 'weknora-read'
  if (toolName === 'weknora_ask') return 'weknora-ask'
  if (toolName === 'weknora_list_knowledge_bases') return 'weknora-bases'
  if (toolName === 'mcp__pengbao_data__search_knowledge') return 'mcp-search'
  if (toolName === 'mcp__pengbao_data__ask_knowledge') return 'mcp-ask'
  if (toolName === 'mcp__pengbao_data__get_knowledge_item') return 'mcp-item'
  return null
}

export const KNOWLEDGE_TOOL_NAMES = [
  'weknora_search',
  'weknora_read_document',
  'weknora_ask',
  'weknora_list_knowledge_bases',
  'mcp__pengbao_data__search_knowledge',
  'mcp__pengbao_data__ask_knowledge',
  'mcp__pengbao_data__get_knowledge_item'
]

export function parseKnowledgeToolResult(toolName, text) {
  switch (toolName) {
    case 'weknora_search': return parseWeKnoraSearch(text)
    case 'weknora_read_document': return parseWeKnoraRead(text)
    case 'weknora_ask': return parseWeKnoraAsk(text)
    case 'weknora_list_knowledge_bases': return parseWeKnoraKnowledgeBases(text)
    case 'mcp__pengbao_data__search_knowledge': return parseMcpSearchResult(text)
    case 'mcp__pengbao_data__ask_knowledge': return parseMcpAskResult(text)
    case 'mcp__pengbao_data__get_knowledge_item': return parseMcpItemResult(text)
    default: return null
  }
}

export function toolCallQuery(toolName, args) {
  const record = recordOf(args) ?? {}
  if (toolName === 'weknora_read_document') {
    return typeof record.knowledge_id === 'string' ? record.knowledge_id : ''
  }
  if (typeof record.query === 'string') return record.query
  if (typeof record.question === 'string') return record.question
  if (typeof record.item_id === 'string') return record.item_id
  return ''
}
