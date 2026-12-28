import React from 'react'
import {
  formatScore,
  parseKnowledgeToolResult,
  resultTextOf,
  splitCitationMarkers,
  toolCallQuery
} from './tool-results.js'

const TITLE_KEYS = {
  'weknora_search': 'tool_search',
  'weknora_read_document': 'tool_read',
  'weknora_ask': 'tool_ask',
  'weknora_list_knowledge_bases': 'tool_bases',
  'mcp__pengbao_data__search_knowledge': 'tool_search',
  'mcp__pengbao_data__ask_knowledge': 'tool_ask',
  'mcp__pengbao_data__get_knowledge_item': 'tool_item'
}

function openSource(url) {
  if (typeof url !== 'string' || !/^https?:\/\//iu.test(url)) return
  try { window.open(url, '_blank', 'noopener,noreferrer') } catch { /* External links are best-effort. */ }
}

function firstLine(text) {
  if (typeof text !== 'string') return ''
  const line = text.trim().split(/\r?\n/u)[0] || ''
  return line.length > 120 ? `${line.slice(0, 120)}…` : line
}

function friendlyToolError(text, t) {
  const raw = typeof text === 'string' ? text.trim() : ''
  const lower = raw.toLowerCase()
  if (/http 401|unauthorized|invalid api key|authentication required/.test(lower)) {
    return t('k229')
  }
  if (/http 403|forbidden/.test(lower)) {
    return t('k230')
  }
  if (/http 429|rate limit/.test(lower)) {
    return t('k231')
  }
  if (/http 502|http 503|unavailable|service unavailable/.test(lower)) {
    return t('k232')
  }
  if (/timed out|timeout/.test(lower)) {
    return t('k233')
  }
  return raw === '' ? (t('k234')) : raw
}

function parseArgs(block) {
  try {
    const raw = block?.call?.argsRaw
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    }
  } catch {
    // Fall back to the partial argument view.
  }
  const args = block?.args
  if (args && typeof args === 'object') {
    const out = {}
    try {
      for (const key of ['query', 'question', 'knowledge_id', 'item_id', 'title', 'space_id', 'knowledge_base_ids']) {
        if (typeof args.has === 'function' && args.has(key)) {
          const text = args.text?.(key)
          if (typeof text === 'string') out[key] = text
        }
      }
    } catch {
      // Ignore a partially streamed argument view.
    }
    return out
  }
  return {}
}

function ToolIcon({ kind }) {
  const paths = kind === 'ask'
    ? ['M4 5.5h16v10H9l-5 4z']
    : kind === 'read' || kind === 'item'
      ? ['M6 3h8l4 4v14H6z', 'M14 3v4h4']
      : ['M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z', 'M15.5 15.5 21 21']
  return (
    <span className="pb-knowledge-tool-icon" aria-hidden="true">
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {paths.map((path, index) => <path key={index} d={path} />)}
      </svg>
    </span>
  )
}

function MarkerText({ text, documentCitations, dataCitations, onDoc, onData }) {
  const segments = splitCitationMarkers(text)
  if (segments.length === 0) return <>{text}</>
  return segments.map((segment, index) => {
    if (segment.type === 'text') return <React.Fragment key={index}>{segment.text}</React.Fragment>
    const list = segment.type === 'doc' ? documentCitations : dataCitations
    const target = Array.isArray(list) ? list.find((entry, position) => (entry?.index ?? position + 1) === segment.index) : undefined
    return (
      <button
        key={index}
        type="button"
        className="pb-knowledge-marker"
        data-kind={segment.type}
        title={target?.title || segment.raw}
        onClick={event => {
          event.stopPropagation()
          if (segment.type === 'doc') onDoc?.(segment.index, target)
          else onData?.(segment.index, target)
        }}
      >
        {segment.raw}
      </button>
    )
  })
}

function CitationCard({ number, title, onOpen, badges, meta, snippet, viewerUrl, t }) {
  return (
    <li className="pb-knowledge-citation">
      <div className="pb-knowledge-citation-head">
        {number !== undefined ? <span className="pb-knowledge-badge pb-knowledge-badge-accent">[{number}]</span> : null}
        <button type="button" className="pb-knowledge-citation-title" onClick={onOpen} disabled={typeof onOpen !== 'function'}>
          {title || (t('k235'))}
        </button>
        {badges}
        {meta ? <span className="pb-knowledge-hint">{meta}</span> : null}
        {viewerUrl ? (
          <a className="pb-knowledge-link" href={viewerUrl} target="_blank" rel="noopener noreferrer">{t('k236')}</a>
        ) : null}
      </div>
      {snippet ? <p className="pb-knowledge-snippet">{snippet}</p> : null}
    </li>
  )
}

function WeKnoraSearchBody({ parsed, navigation, t }) {
  return (
    <>
      {parsed.passages.length === 0 ? (
        <p className="pb-knowledge-hint">
          {t('k237')} {parsed.query ? `（${t('k238')}: ${parsed.query}）` : ''}
        </p>
      ) : (
        <ul className="pb-knowledge-citation-list">
          {parsed.passages.map(passage => (
            <CitationCard
              key={`${passage.rank}:${passage.knowledge_id}:${passage.chunk_index}`}
              number={passage.rank}
              title={passage.document}
              onOpen={() => navigation?.openSearch?.(passage.document)}
              badges={passage.truncated ? <span className="pb-knowledge-badge">{t('k239')}</span> : null}
              meta={`${t('k240')} ${formatScore(passage.score)} · ${t('k241')} ${passage.chunk_index}`}
              snippet={passage.content}
              t={t}
            />
          ))}
        </ul>
      )}
      {parsed.documents.length > 0 ? (
        <div>
          <h4 className="pb-knowledge-section-title">{t('k242')}</h4>
          <ul className="pb-knowledge-citation-list">
            {parsed.documents.map(document => (
              <CitationCard
                key={document.knowledge_id}
                title={document.title}
                onOpen={() => navigation?.openSearch?.(document.title)}
                meta={document.knowledge_base}
                t={t}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {parsed.scope ? <p className="pb-knowledge-hint">{t('k243')}: {parsed.scope}</p> : null}
    </>
  )
}

function WeKnoraReadBody({ parsed, navigation, t }) {
  return (
    <>
      {parsed.summary ? (
        <div>
          <h4 className="pb-knowledge-section-title">{t('k244')}</h4>
          <p className="pb-knowledge-snippet">{parsed.summary}</p>
        </div>
      ) : null}
      {parsed.content ? <pre className="pb-knowledge-pre">{parsed.content}</pre> : <p className="pb-knowledge-hint">{t('k245')}</p>}
      <div className="pb-knowledge-summary-grid">
        {parsed.title ? (
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => navigation?.openSearch?.(parsed.title)}>
            {t('k246')}
          </button>
        ) : null}
        <span>{t('k247')} {parsed.page} {t('k248')} · {parsed.returned_chunks}/{parsed.total_chunks} {t('k249')}</span>
        {parsed.has_more ? <span>{t('k250')}</span> : null}
        {parsed.truncated ? <span className="pb-knowledge-badge">{t('k251')}</span> : null}
      </div>
    </>
  )
}

function WeKnoraAskBody({ parsed, navigation, t }) {
  return (
    <>
      <div className="pb-knowledge-answer-text">{parsed.answer || (t('k252'))}</div>
      {parsed.references.length > 0 ? (
        <div>
          <h4 className="pb-knowledge-section-title">{t('k253')}</h4>
          <ul className="pb-knowledge-citation-list">
            {parsed.references.map(reference => (
              <CitationCard
                key={`${reference.index}:${reference.knowledge_id}`}
                number={reference.index}
                title={reference.document}
                onOpen={() => navigation?.openSearch?.(reference.document)}
                meta={`${t('k254')} ${reference.chunk_index}`}
                t={t}
              />
            ))}
          </ul>
        </div>
      ) : <p className="pb-knowledge-hint">{t('k255')}</p>}
      <div className="pb-knowledge-summary-grid">
        {parsed.tools.length > 0 ? <span>{t('k256')}: {parsed.tools.join(', ')}</span> : null}
        {parsed.session_id ? <span>{t('k257')}: {parsed.session_id}</span> : null}
      </div>
    </>
  )
}

function BasesBody({ parsed, t }) {
  if (parsed.items.length === 0) return <p className="pb-knowledge-hint">{t('k258')}</p>
  return (
    <ul className="pb-knowledge-citation-list">
      {parsed.items.map(item => (
        <li key={item.id} className="pb-knowledge-citation">
          <div className="pb-knowledge-citation-head">
            <span style={{ fontWeight: 600, fontSize: 13 }}>{item.name || item.id}</span>
            <span className="pb-knowledge-hint">{item.id}</span>
          </div>
          {item.description ? <p className="pb-knowledge-snippet">{item.description}</p> : null}
        </li>
      ))}
    </ul>
  )
}

function McpSearchBody({ parsed, navigation, t }) {
  return (
    <>
      {parsed.hits.length === 0 && parsed.citations.length === 0 ? (
        <p className="pb-knowledge-hint">{t('k259')}</p>
      ) : null}
      {parsed.hits.length > 0 ? (
        <ul className="pb-knowledge-citation-list">
          {parsed.hits.map((hit, index) => (
            <CitationCard
              key={`${hit.item_id || hit.knowledge_id || index}:${index}`}
              number={index + 1}
              title={hit.title}
              onOpen={() => {
                if (hit.item_id) navigation?.openItem?.(hit.item_id)
                else navigation?.openSearch?.(hit.title)
              }}
              badges={hit.citation_type === 'semantic_model' ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('k260')}</span> : null}
              meta={[hit.space_name, hit.score !== null ? `${t('k261')} ${formatScore(hit.score)}` : ''].filter(Boolean).join(' · ')}
              snippet={hit.snippet}
              viewerUrl={hit.viewer_url}
              t={t}
            />
          ))}
        </ul>
      ) : null}
      {parsed.hits.length === 0 && parsed.citations.length > 0 ? (
        <ul className="pb-knowledge-citation-list">
          {parsed.citations.map(citation => (
            <CitationCard
              key={`${citation.item_id || citation.title}`}
              number={citation.index}
              title={citation.title}
              onOpen={() => { if (citation.item_id) navigation?.openItem?.(citation.item_id); else navigation?.openSearch?.(citation.title) }}
              meta={citation.space_name}
              snippet={citation.snippet}
              viewerUrl={citation.viewer_url}
              t={t}
            />
          ))}
        </ul>
      ) : null}
      {parsed.query ? <p className="pb-knowledge-hint">{t('k262')}: {parsed.query}</p> : null}
    </>
  )
}

function McpAskBody({ parsed, navigation, t }) {
  const [highlightData, setHighlightData] = React.useState(null)
  const docs = parsed.document_citations || []
  const data = parsed.data_citations || []
  return (
    <>
      {parsed.answer_source === 'retrieval_only' ? (
        <p className="pb-knowledge-hint">{t('k263')}</p>
      ) : null}
      <div className="pb-knowledge-answer-text">
        <MarkerText
          text={parsed.answer || (t('k264'))}
          documentCitations={docs}
          dataCitations={data}
          onDoc={(index, citation) => {
            if (citation?.item_id) navigation?.openItem?.(citation.item_id)
            else if (citation?.viewer_url) openSource(citation.viewer_url)
            else {
              const exp = docs.find((entry, position) => (entry.index ?? position + 1) === index)
              if (exp?.title) navigation?.openSearch?.(exp.title)
            }
          }}
          onData={index => setHighlightData(index)}
        />
      </div>
      {docs.length > 0 ? (
        <div>
          <h4 className="pb-knowledge-section-title">{t('k265')}</h4>
          <ul className="pb-knowledge-citation-list">
            {docs.map((citation, index) => (
              <CitationCard
                key={`${citation.item_id || citation.title}:${citation.index ?? index + 1}`}
                number={citation.index ?? index + 1}
                title={citation.title}
                onOpen={() => { if (citation.item_id) navigation?.openItem?.(citation.item_id); else navigation?.openSearch?.(citation.title) }}
                badges={citation.citation_type === 'semantic_model' ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('k266')}</span> : null}
                meta={citation.space_name}
                snippet={citation.snippet}
                viewerUrl={citation.viewer_url}
                t={t}
              />
            ))}
          </ul>
        </div>
      ) : null}
      {data.length > 0 ? (
        <div>
          <h4 className="pb-knowledge-section-title">
            {t('k267')}
            {highlightData !== null ? <span className="pb-knowledge-badge" style={{ marginLeft: 8 }}>[data:{highlightData}]</span> : null}
          </h4>
          <ul className="pb-knowledge-citation-list">
            {data.map((citation, index) => (
              <li key={`${citation.tool || 'data'}:${citation.index ?? index + 1}`} className="pb-knowledge-citation">
                <div className="pb-knowledge-citation-head">
                  <span className="pb-knowledge-badge pb-knowledge-badge-warn">[data:{citation.index ?? index + 1}]</span>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{citation.tool || (t('k268'))}</span>
                  {citation.project ? <span className="pb-knowledge-hint">{t('k269')} {citation.project}</span> : null}
                </div>
                {citation.summary && Object.keys(citation.summary).length > 0 ? <pre className="pb-knowledge-pre">{JSON.stringify(citation.summary, null, 2)}</pre> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {parsed.tool_calls.length > 0 ? (
        <details>
          <summary className="pb-knowledge-section-title">{t('tool_calls', { count: parsed.tool_calls.length })}</summary>
          <pre className="pb-knowledge-pre">{JSON.stringify(parsed.tool_calls, null, 2)}</pre>
        </details>
      ) : null}
    </>
  )
}

function McpItemBody({ parsed, navigation, t }) {
  return (
    <>
      <div className="pb-knowledge-summary-grid">
        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => navigation?.openItem?.(parsed.id)} disabled={!parsed.id}>
          {t('k270')}
        </button>
        {parsed.space_name ? <span>{parsed.space_name}</span> : null}
        {parsed.status ? <span className="pb-knowledge-badge">{parsed.status}</span> : null}
        {parsed.viewer_url ? <a className="pb-knowledge-link" href={parsed.viewer_url} target="_blank" rel="noopener noreferrer">{t('k271')}</a> : null}
      </div>
      {parsed.description ? <p className="pb-knowledge-snippet">{parsed.description}</p> : null}
      {parsed.content ? <pre className="pb-knowledge-pre">{parsed.content}</pre> : null}
    </>
  )
}

export function KnowledgeToolView({ toolName, block, useDisclosure, inspect, navigation, t }) {
    const disclosure = typeof useDisclosure === 'function' ? useDisclosure() : null
  const [localExpanded, setLocalExpanded] = React.useState(false)
  const expanded = disclosure ? disclosure.expanded : localExpanded
  const toggle = disclosure ? disclosure.toggle : () => setLocalExpanded(value => !value)
  const args = parseArgs(block)
  const isResult = !!block && typeof block === 'object' && block.kind === 'tool-result'
  const isError = isResult && block.isError === true
  const text = isResult ? resultTextOf(block.content) : ''
  const errorDetail = isError ? (text.trim() || (block.error ? `${block.error.name}: ${block.error.code}` : (t('k272')))) : ''
  const errorMessage = isError ? friendlyToolError(errorDetail, t) : ''
  const parsed = isResult && !isError ? parseKnowledgeToolResult(toolName, text) : null
  const title = t(TITLE_KEYS[toolName] || 'tool_item')
  const iconKind = toolName === 'weknora_ask' || toolName === 'mcp__pengbao_data__ask_knowledge'
    ? 'ask'
    : toolName === 'weknora_read_document' || toolName === 'mcp__pengbao_data__get_knowledge_item'
      ? 'read'
      : 'search'
  const query = toolCallQuery(toolName, args)
  let summary = query
  if (parsed) {
    if (parsed.kind === 'weknora-search') summary = parsed.query || query
    else if (parsed.kind === 'weknora-ask') summary = firstLine(parsed.answer) || query
    else if (parsed.kind === 'weknora-read') summary = parsed.title || query
    else if (parsed.kind === 'mcp-search') summary = parsed.query || query
    else if (parsed.kind === 'mcp-ask') summary = parsed.question || query
    else if (parsed.kind === 'mcp-item') summary = parsed.title || query
  }
  if (isError) summary = errorMessage
  let stateText = t('k273')
  if (!isResult) stateText = t('k274')
  if (isError) stateText = t('k275')
  if (parsed?.kind === 'weknora-search') stateText = parsed.empty ? (t('k276')) : `${parsed.passages.length} ${t('k277')}`
  if (parsed?.kind === 'mcp-search') stateText = parsed.hits.length > 0 ? `${parsed.hits.length} ${t('k278')}` : (t('k279'))
  if (parsed?.kind === 'weknora-ask' && parsed.references.length > 0) stateText = `${parsed.references.length} ${t('k280')}`
  if (parsed?.kind === 'mcp-ask') stateText = `${parsed.document_citations.length + parsed.data_citations.length} ${t('k281')}`

  const body = (() => {
    if (!isResult) {
      return <p className="pb-knowledge-hint">{t('k282')}</p>
    }
    if (isError) {
      return (
        <>
          <div className="pb-knowledge-tool-error">{errorMessage}</div>
          {errorMessage !== errorDetail ? <pre className="pb-knowledge-pre">{errorDetail.slice(0, 1000)}</pre> : null}
        </>
      )
    }
    if (!parsed) {
      return text.trim() !== ''
        ? <pre className="pb-knowledge-pre">{text}</pre>
        : <p className="pb-knowledge-hint">{t('k283')}</p>
    }
    switch (parsed.kind) {
      case 'weknora-search': return <WeKnoraSearchBody parsed={parsed} navigation={navigation} t={t} />
      case 'weknora-read': return <WeKnoraReadBody parsed={parsed} navigation={navigation} t={t} />
      case 'weknora-ask': return <WeKnoraAskBody parsed={parsed} navigation={navigation} t={t} />
      case 'weknora-bases': return <BasesBody parsed={parsed} t={t} />
      case 'mcp-search': return <McpSearchBody parsed={parsed} navigation={navigation} t={t} />
      case 'mcp-ask': return <McpAskBody parsed={parsed} navigation={navigation} t={t} />
      case 'mcp-item': return <McpItemBody parsed={parsed} navigation={navigation} t={t} />
      default: return <pre className="pb-knowledge-pre">{text}</pre>
    }
  })()

  return (
    <div className="pb-knowledge-tool-card" data-state={isError ? 'error' : 'ok'} data-knowledge-tool={toolName}>
      <button type="button" className="pb-knowledge-tool-head" aria-expanded={expanded} onClick={toggle}>
        <ToolIcon kind={iconKind} />
        <span className="pb-knowledge-tool-title">{title}</span>
        <span className="pb-knowledge-tool-summary">{summary || (t('k284'))}</span>
        <span className="pb-knowledge-tool-state">
          {!isResult ? <span className="pb-knowledge-spinner" aria-hidden="true" /> : null}
          {stateText}
        </span>
        <span className="pb-knowledge-tool-chevron" aria-hidden="true">▶</span>
      </button>
      {expanded ? (
        <div className="pb-knowledge-tool-body">
          {body}
          {typeof inspect === 'function' ? (
            <div className="pb-knowledge-summary-grid">
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={inspect}>{t('k285')}</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
