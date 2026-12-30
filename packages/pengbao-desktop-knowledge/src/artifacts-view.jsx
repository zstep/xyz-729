import React from 'react'

const KIND_ICON_PATHS = {
  image: ['M4 5h16v14H4z', 'M4 16l5-5 4 4 3-3 4 4', 'M9 9.5a1.5 1.5 0 1 0 0-.01'],
  webpage: ['M4 5.5h16v13H4z', 'M4 9h16', 'M8 7h.01', 'M11 7h.01'],
  html: ['M4 5.5h16v13H4z', 'M4 9h16', 'M8 7h.01', 'M11 7h.01'],
  pdf: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M8.5 14h7', 'M8.5 17h4'],
  report: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M8.5 13h7', 'M8.5 16.5h7'],
  document: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M8.5 13h7', 'M8.5 16.5h5'],
  file: ['M6 3h8l4 4v14H6z', 'M14 3v4h4'],
  folder: ['M3 6.5h6l2 2h10v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z'],
  cloud: ['M7 18h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 8.5 4.8 4.8 0 0 0 7 18z'],
  monitor: ['M4 5h16v11H4z', 'M9 20h6', 'M12 16v4'],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
  share: ['M15 6a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M7 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M19 18a2 2 0 1 0-4 0 2 2 0 0 0 4 0z', 'M13.5 7.5 7.5 11M10.5 13 15 16.5'],
  external: ['M14 4h6v6', 'M20 4 11 13', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  link: ['M10 13a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.3', 'M14 11a4 4 0 0 0-5.7 0L6 13.3a4 4 0 0 0 5.7 5.7L13 17.7'],
  plus: ['M12 5v14', 'M5 12h14'],
  pin: ['M9 3h6l1 7 4 5H4l4-5z', 'M12 15v7'],
  upload: ['M12 16V4', 'M7 9l5-5 5 5', 'M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3'],
  dots: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  info: ['M12 11v6', 'M12 7h.01', 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z'],
  lock: ['M5 10h14v11H5z', 'M8 10V7a4 4 0 0 1 8 0v3', 'M12 15v2'],
  chat: ['M4 5.5h16v10H9l-5 4z'],
  back: ['M15 5l-7 7 7 7'],
  close: ['m6 6 12 12', 'M6 18 18 6'],
  check: ['m5 12 4 4 10-10'],
  alert: ['M12 4 2.5 20h19z', 'M12 10v4', 'M12 17h.01']
}

export function ArtifactIcon({ name, size = 15 }) {
  const paths = KIND_ICON_PATHS[name] || KIND_ICON_PATHS.file
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )
}

export function kindLabelOf(kind, t) {
  switch (kind) {
    case 'image': return t('type_image')
    case 'webpage':
    case 'html': return t('type_webpage')
    case 'pdf': return t('type_pdf')
    case 'report': return t('type_report')
    case 'document': return t('type_document')
    case 'note': return t('type_note')
    case 'analysis': return t('type_analysis')
    case 'dashboard': return t('type_dashboard')
    case 'file': return t('type_file')
    default: return t('type_other')
  }
}

function sourceLabelOf(source, t) {
  switch (source) {
    case 'source_artifact': return t('source_artifact')
    case 'source_upload': return t('source_upload')
    case 'source_generated': return t('source_generated')
    default: return t('source_platform')
  }
}

function errorMessageOf(error, t) {
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return t('error_generic')
}

function decodeHtmlPreview(text) {
  if (typeof text !== 'string') return ''
  return text.length > 2 * 1024 * 1024 ? text.slice(0, 2 * 1024 * 1024) : text
}

function isHtmlText(text, contentType) {
  if (typeof contentType === 'string' && /text\/html|application\/xhtml/iu.test(contentType)) return true
  return typeof text === 'string' && /^\s*(?:<!doctype\s+html|<html[\s>])/iu.test(text)
}

function viewerUrlOf(item) {
  if (!item || typeof item !== 'object') return ''
  const metadata = item.metadata && typeof item.metadata === 'object' ? item.metadata : {}
  const candidate = metadata.embed_url || metadata.viewer_url || item.viewer_url || ''
  return typeof candidate === 'string' ? candidate : ''
}

export function Spinner() {
  return <span className="pb-knowledge-spinner" aria-hidden="true" />
}

export function PanelModal({ title, onClose, extraWide = false, busy = false, children, t }) {
  const dialogRef = React.useRef(null)
  React.useEffect(() => {
    const node = dialogRef.current
    if (!node) return
    const focusable = node.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')
    if (focusable && typeof focusable.focus === 'function') focusable.focus()
    else node.focus?.()
  }, [])
  React.useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        if (!busy) onClose?.()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const fields = [...dialogRef.current.querySelectorAll('input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')]
      if (fields.length === 0) return
      const first = fields[0]
      const last = fields[fields.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, busy])
  return (
    <div
      className="pb-knowledge-modal-backdrop"
      role="presentation"
      onClick={event => { if (!busy && event.target === event.currentTarget) onClose?.() }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`pb-knowledge-modal${extraWide ? ' pb-knowledge-modal-preview' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        <div className="pb-knowledge-modal-head">
          <h3 className="pb-knowledge-modal-title">{title}</h3>
          <button type="button" className="pb-knowledge-modal-close" aria-label={t('k21')} disabled={busy} onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Render one binary/text preview without touching the network. */
export function PreviewBody({ kind, contentType, text, base64, viewerUrl, title, t, pages }) {
  const [zoom, setZoom] = React.useState(1)
  const [page, setPage] = React.useState(1)
  React.useEffect(() => { setZoom(1); setPage(1) }, [kind, base64, text, viewerUrl])
  const totalPages = typeof pages === 'number' && Number.isInteger(pages) && pages > 0 ? pages : 1
  if (kind === 'html' || (typeof text === 'string' && isHtmlText(text, contentType))) {
    if (typeof text === 'string' && text !== '') {
      return (
        <div className="pb-knowledge-preview-live">
          <p className="pb-knowledge-hint">{t('preview_html_hint')}</p>
          <iframe className="pb-knowledge-preview-frame" title={title || t('preview_title')} sandbox="allow-scripts allow-popups" referrerPolicy="no-referrer" srcDoc={decodeHtmlPreview(text)} />
        </div>
      )
    }
  }
  if (kind === 'image') {
    if (typeof base64 === 'string' && base64 !== '') {
      return (
        <div className="pb-preview-zoomable">
          <div className="pb-preview-tools" role="toolbar" aria-label={t('preview_zoom_tools')}>
            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_zoom_out')} onClick={() => setZoom(value => Math.max(0.25, Number((value - 0.25).toFixed(2))))}>−</button>
            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" title={t('preview_zoom_reset')} onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_zoom_in')} onClick={() => setZoom(value => Math.min(4, Number((value + 0.25).toFixed(2))))}>+</button>
          </div>
          <div className="pb-preview-image-stage">
            <img className="pb-knowledge-preview-image" style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: 'none' }} alt={title || t('preview_title')} src={`data:${contentType || 'image/png'};base64,${base64}`} />
          </div>
        </div>
      )
    }
    if (typeof text === 'string' && /svg/iu.test(contentType || '')) {
      return <iframe className="pb-knowledge-preview-frame" title={title || t('preview_title')} sandbox="" srcDoc={text} />
    }
  }
  if (kind === 'pdf' && typeof base64 === 'string' && base64 !== '') {
    const src = `data:application/pdf;base64,${base64}#page=${page}&zoom=${Math.round(zoom * 100)}`
    return (
      <div className="pb-preview-zoomable">
        <div className="pb-preview-tools" role="toolbar" aria-label={t('preview_pdf_tools')}>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_prev_page')} disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))}>‹</button>
          <span className="pb-preview-page" aria-live="polite">{page} / {totalPages}</span>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_next_page')} disabled={page >= totalPages} onClick={() => setPage(value => Math.min(totalPages, value + 1))}>›</button>
          <span className="pb-preview-tools-gap" />
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_zoom_out')} onClick={() => setZoom(value => Math.max(0.5, Number((value - 0.25).toFixed(2))))}>−</button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" title={t('preview_zoom_reset')} onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" aria-label={t('preview_zoom_in')} onClick={() => setZoom(value => Math.min(3, Number((value + 0.25).toFixed(2))))}>+</button>
        </div>
        <iframe className="pb-knowledge-preview-frame pb-knowledge-preview-pdf" title={title || t('preview_title')} src={src} />
      </div>
    )
  }
  if (viewerUrl && ['webpage', 'dashboard'].includes(kind)) {
    return (
      <div className="pb-knowledge-preview-live">
        <iframe
          className="pb-knowledge-preview-frame"
          title={title || t('preview_title')}
          src={viewerUrl}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          referrerPolicy="no-referrer"
        />
      </div>
    )
  }
  if (typeof text === 'string' && text !== '') {
    return <pre className="pb-knowledge-pre pb-knowledge-preview-text">{text}</pre>
  }
  if (viewerUrl) {
    return (
      <div className="pb-knowledge-preview-live">
        <iframe
          className="pb-knowledge-preview-frame"
          title={title || t('preview_title')}
          src={viewerUrl}
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          referrerPolicy="no-referrer"
        />
      </div>
    )
  }
  return <p className="pb-knowledge-hint">{t('preview_unavailable')}</p>
}

export function ItemPreviewSection({ item, raw, rawLoading, rawError, t }) {
  if (rawLoading) return <div className="pb-knowledge-empty"><Spinner /> {t('preview_loading')}</div>
  if (rawError) {
    return (
      <div className="pb-knowledge-error" role="alert">
        {rawError}
        {viewerUrlOf(item) ? (
          <a className="pb-knowledge-link" style={{ marginLeft: 8 }} href={viewerUrlOf(item)} target="_blank" rel="noopener noreferrer">{t('preview_open_platform')}</a>
        ) : null}
      </div>
    )
  }
  if (raw) {
    if (raw.kind === 'binary') {
      if (/^image\//iu.test(raw.contentType || '') || raw.contentType === 'image/svg+xml') {
        return <PreviewBody kind="image" contentType={raw.contentType} base64={raw.base64} title={item?.title} t={t} />
      }
      if (raw.contentType === 'application/pdf' || /pdf/iu.test(raw.contentType || '')) {
        return <PreviewBody kind="pdf" contentType="application/pdf" base64={raw.base64} pages={raw.pages} title={item?.title} t={t} />
      }
      return <p className="pb-knowledge-hint">{t('preview_unavailable')}</p>
    }
    if (isHtmlText(raw.text, raw.contentType)) {
      return <PreviewBody kind="html" contentType="text/html" text={raw.text} title={item?.title} t={t} />
    }
    const viewer = viewerUrlOf(item)
    if (viewer && (item?.resource_type === 'webpage' || String(item?.resource_type || '').startsWith('dashboard'))) {
      return <PreviewBody kind={String(item?.resource_type || '').startsWith('dashboard') ? 'dashboard' : 'webpage'} viewerUrl={viewer} title={item?.title} t={t} />
    }
    return <pre className="pb-knowledge-pre pb-knowledge-preview-text">{raw.text || ''}</pre>
  }
  const viewer = viewerUrlOf(item)
  if (item?.content) {
    if (isHtmlText(item.content, '')) return <PreviewBody kind="html" contentType="text/html" text={item.content} title={item?.title} t={t} />
    return <pre className="pb-knowledge-pre">{item.content}</pre>
  }
  if (Array.isArray(item?.chunks) && item.chunks.length > 0) {
    return (
      <div className="pb-knowledge-list">
        {item.chunks.map((chunk, index) => (
          <pre key={index} className="pb-knowledge-pre">{typeof chunk?.content === 'string' ? chunk.content : JSON.stringify(chunk, null, 2)}</pre>
        ))}
      </div>
    )
  }
  if (viewer) {
    const kind = typeof item?.resource_type === 'string' && item.resource_type.startsWith('dashboard') ? 'dashboard' : 'webpage'
    return <PreviewBody kind={kind} viewerUrl={viewer} title={item?.title} t={t} />
  }
  return <p className="pb-knowledge-hint">{t('k158')}</p>
}

export function SyncBadge({ row, t }) {
  if (row.syncState === 'cloud') return null
  if (row.localAvailable === false && row.storage !== 'cloud' && row.location !== 'cloud' && row.syncState !== 'local') {
    return <span className="pb-knowledge-badge pb-knowledge-badge-danger">{t('artifact_missing')}</span>
  }
  switch (row.syncState) {
    case 'synced':
      return <span className="pb-knowledge-badge pb-knowledge-badge-success" title={row.syncError || undefined}>{t('sync_synced')}</span>
    case 'outdated':
      return <span className="pb-knowledge-badge pb-knowledge-badge-warn" title={row.syncError || undefined}>{t('sync_outdated')}</span>
    case 'local':
      return <span className="pb-knowledge-badge" title={row.syncError || undefined}>{t('sync_local')}</span>
    case 'syncing':
      return <span className="pb-knowledge-badge pb-knowledge-badge-warn" title={row.syncError || undefined}>{t('sync_syncing')}</span>
    case 'pending':
      return <span className="pb-knowledge-badge pb-knowledge-badge-warn" title={row.syncError || undefined}>{t('sync_pending')}</span>
    case 'failed':
      return <span className="pb-knowledge-badge pb-knowledge-badge-danger" title={row.syncError || undefined}>{t('sync_failed')}</span>
    case 'unsupported':
      return <span className="pb-knowledge-badge pb-knowledge-badge-danger" title={row.syncError || undefined}>{t('sync_unsupported')}</span>
    default:
      return null
  }
}

function StorageCell({ row, t }) {
  const location = row.location || row.storage || 'cloud'
  const isLocal = location === 'local' || location === 'device'
  const label = row.locationLabel || (row.locationLabelKey ? t(row.locationLabelKey) : (isLocal ? t('storage_local') : t('storage_cloud')))
  return (
    <span className="pb-knowledge-storage-cell">
      <span className="pb-knowledge-storage-glyph" aria-hidden="true"><ArtifactIcon name={isLocal ? 'monitor' : location === 'team' || location === 'project' || location === 'personal' ? 'folder' : 'cloud'} size={13} /></span>
      <span>{label}</span>
      {row.hasLocalOriginal && location === 'cloud' ? <span className="pb-knowledge-badge">{t('artifact_local_original')}</span> : null}
      <SyncBadge row={row} t={t} />
    </span>
  )
}

export function TaskArtifactGroups({
  groups,
  t,
  formatTime,
  onOpenRow,
  onOpenDetail,
  onShare,
  onRetrySync,
  busyId,
  showShare = true
}) {
  return (
    <div className="pb-knowledge-task-groups">
      {groups.map(group => (
        <section key={group.task_id} className="pb-knowledge-task-group" data-task-id={group.task_id}>
          <header className="pb-knowledge-task-head">
            <span className="pb-knowledge-task-glyph" aria-hidden="true"><ArtifactIcon name="folder" size={16} /></span>
            <div className="pb-knowledge-task-head-text">
              <h3 className="pb-knowledge-task-title">{group.task_title}</h3>
              <div className="pb-knowledge-task-meta">
                <span>{t('task_count', { count: group.rows.length })}</span>
                <span>{t('task_updated', { time: formatTime(group.updated_at, t) })}</span>
              </div>
            </div>
          </header>
          <div className="pb-knowledge-table" role="table" aria-label={group.task_title}>
            <div className="pb-knowledge-table-head" role="row">
              <span role="columnheader">{t('col_name')}</span>
              <span role="columnheader">{t('col_source')}</span>
              <span role="columnheader">{t('col_storage')}</span>
              <span role="columnheader">{t('col_updated')}</span>
              <span role="columnheader" className="pb-knowledge-table-head-actions">{t('artifact_detail')}</span>
            </div>
            {group.rows.map(row => {
              const previewable = row.artifact && row.localAvailable
              return (
                <div
                  key={row.key}
                  className="pb-knowledge-table-row pb-knowledge-artifact-row"
                  role="row"
                  data-artifact-id={row.artifact?.artifact_id}
                  data-knowledge-item-id={row.remoteItem?.id}
                  data-artifact-kind={row.kind}
                  data-task-id={row.taskId}
                >
                  <div className="pb-knowledge-table-cell pb-knowledge-name-cell" role="cell">
                    <span className="pb-knowledge-artifact-glyph" aria-hidden="true"><ArtifactIcon name={row.kind === 'html' ? 'webpage' : row.kind} size={16} /></span>
                    <div className="pb-knowledge-name-text">
                      <button
                        type="button"
                        className="pb-knowledge-item-title pb-knowledge-artifact-title"
                        onClick={() => onOpenRow(row)}
                      >
                        {row.title || row.filename}
                      </button>
                      <div className="pb-knowledge-name-sub">
                        <span className="pb-knowledge-badge pb-knowledge-badge-accent">{kindLabelOf(row.kind, t)}</span>
                        {row.filename && row.filename !== row.title ? <span className="pb-knowledge-hint">{row.filename}</span> : null}
                        {row.description ? <span className="pb-knowledge-hint">{row.description}</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="pb-knowledge-table-cell" role="cell">
                    <span className="pb-knowledge-badge">{t('source_artifact')}</span>
                  </div>
                  <div className="pb-knowledge-table-cell" role="cell">
                    <StorageCell row={row} t={t} />
                  </div>
                  <div className="pb-knowledge-table-cell pb-knowledge-time-cell" role="cell">
                    {formatTime(row.updatedAt, t)}
                  </div>
                  <div className="pb-knowledge-table-cell pb-knowledge-row-actions" role="cell">
                    <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => onOpenRow(row)}>
                      <ArtifactIcon name="external" size={12} /> {t('artifact_preview')}
                    </button>
                    {row.remoteItem ? (
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => onOpenDetail(row.remoteItem.id)}>
                        {t('artifact_detail')}
                      </button>
                    ) : null}
                    {showShare && row.artifact ? (
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => onShare(row)}>
                        <ArtifactIcon name="share" size={12} /> {t('artifact_share')}
                      </button>
                    ) : null}
                    {row.artifact && ['pending', 'failed'].includes(row.syncState) && onRetrySync ? (
                      <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={busyId === row.artifact.artifact_id} onClick={() => onRetrySync(row)}>
                        {busyId === row.artifact.artifact_id ? <Spinner /> : <ArtifactIcon name="refresh" size={12} />} {t('artifact_retry')}
                      </button>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}

export function LibraryItemRows({ rows, t, formatTime, onOpen, onReindex, onDelete, busy, typeLabel, statusLabel, statusTone, canManageItem }) {
  return (
    <div className="pb-knowledge-table" role="table" aria-label={t('nav_recent')}>
      <div className="pb-knowledge-table-head" role="row">
        <span role="columnheader">{t('col_name')}</span>
        <span role="columnheader">{t('col_source')}</span>
        <span role="columnheader">{t('col_storage')}</span>
        <span role="columnheader">{t('col_updated')}</span>
        <span role="columnheader" className="pb-knowledge-table-head-actions">{t('artifact_detail')}</span>
      </div>
      {rows.map(row => {
        const item = row.item
        const tone = statusTone ? statusTone(item.status) : ''
        const badgeClass = tone === 'success' ? ' pb-knowledge-badge-success' : tone === 'danger' ? ' pb-knowledge-badge-danger' : tone === 'warn' ? ' pb-knowledge-badge-warn' : ''
        return (
          <article key={row.key || item.id} className="pb-knowledge-table-row pb-knowledge-item" data-knowledge-item-id={item.id} role="row">
            <div className="pb-knowledge-table-cell pb-knowledge-name-cell" role="cell">
              <span className="pb-knowledge-artifact-glyph" aria-hidden="true"><ArtifactIcon name={row.kind === 'html' ? 'webpage' : row.kind} size={16} /></span>
              <div className="pb-knowledge-name-text">
                <div className="pb-knowledge-item-title-row">
                  <button type="button" className="pb-knowledge-item-title" onClick={() => onOpen(item)}>{item.title || t('k102')}</button>
                  <span className="pb-knowledge-badge pb-knowledge-badge-accent">{kindLabelOf(row.kind, t) || (typeLabel ? typeLabel(item.resource_type, t) : '')}</span>
                  {item.status && statusLabel ? <span className={`pb-knowledge-badge${badgeClass}`}>{statusLabel(item.status, t)}</span> : null}
                  {canManageItem && !canManageItem(item) ? <span className="pb-knowledge-badge">{t('k104')}</span> : null}
                </div>
                {item.description ? <p className="pb-knowledge-item-desc">{item.description}</p> : null}
                <div className="pb-knowledge-item-meta">
                  {item.space_name ? <span>{item.space_name}</span> : null}
                  {item.last_viewed_at ? <span>{t('k106')} {formatTime(item.last_viewed_at, t)}</span> : null}
                  {item.error ? <span className="pb-knowledge-tool-error">{item.error}</span> : null}
                  {item.viewer_url ? <a className="pb-knowledge-link" href={item.viewer_url} target="_blank" rel="noopener noreferrer">{t('k107')}</a> : null}
                </div>
              </div>
            </div>
            <div className="pb-knowledge-table-cell" role="cell">
              <span className="pb-knowledge-badge">{sourceLabelOf(row.source, t)}</span>
            </div>
            <div className="pb-knowledge-table-cell" role="cell">
              <StorageCell row={row} t={t} />
            </div>
            <div className="pb-knowledge-table-cell pb-knowledge-time-cell" role="cell">
              {formatTime(row.updatedAt, t)}
            </div>
            <div className="pb-knowledge-table-cell pb-knowledge-row-actions" role="cell">
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => onOpen(item)}>{t('k108')}</button>
              {canManageItem && canManageItem(item) && onReindex ? (
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={busy === `reindex:${item.id}`} onClick={() => onReindex(item)}>
                  {busy === `reindex:${item.id}` ? <Spinner /> : <ArtifactIcon name="refresh" size={12} />} {t('k109')}
                </button>
              ) : null}
              {canManageItem && canManageItem(item) && onDelete ? (
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" disabled={busy === `delete:${item.id}`} onClick={() => onDelete(item)}>
                  {busy === `delete:${item.id}` ? <Spinner /> : null} {t('k110')}
                </button>
              ) : null}
            </div>
          </article>
        )
      })}
    </div>
  )
}

export function UploadConfirmModal({ artifact, mode = 'upload', t, onClose, onConfirm }) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const title = mode === 'update' ? t('upload_update_title') : mode === 'share' ? t('upload_before_share_title') : t('upload_title')
  const confirmLabel = mode === 'update' ? t('upload_update_confirm') : mode === 'share' ? t('upload_share_confirm') : t('upload_confirm')
  const note = mode === 'update' ? t('upload_update_note') : t('upload_note')
  async function confirm() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await onConfirm?.()
    } catch (confirmError) {
      setError(errorMessageOf(confirmError, t))
    } finally {
      setBusy(false)
    }
  }
  return (
    <PanelModal title={title} onClose={onClose} busy={busy} t={t}>
      <div className="pb-knowledge-form">
        <div className="pb-upload-file">
          <span className="pb-knowledge-artifact-glyph" aria-hidden="true"><ArtifactIcon name={artifact?.artifact_kind === 'html' ? 'webpage' : artifact?.artifact_kind || 'file'} size={16} /></span>
          <div className="pb-knowledge-name-text">
            <strong>{artifact?.filename || artifact?.title || t('k102')}</strong>
            <span className="pb-knowledge-hint">{artifact?.task_title || ''}</span>
          </div>
        </div>
        <dl className="pb-knowledge-detail-grid">
          <div><dt>{t('upload_destination')}</dt><dd>{t('upload_destination_value')}</dd></div>
          <div><dt>{t('upload_visibility')}</dt><dd>{t('visibility_private')}</dd></div>
          <div><dt>{t('col_storage')}</dt><dd>{t('storage_cloud')}</dd></div>
        </dl>
        <p className="pb-knowledge-hint">{note}{mode === 'share' ? ` ${t('upload_share_suffix')}` : ''}</p>
        <p className="pb-knowledge-hint">{t('upload_confirm_hint')}</p>
        {error ? <div className="pb-knowledge-error" role="alert">{error}</div> : null}
        <div className="pb-knowledge-modal-actions">
          <button type="button" className="pb-knowledge-btn" disabled={busy} onClick={onClose}>{t('k178')}</button>
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={busy} onClick={() => { void confirm() }}>
            {busy ? <Spinner /> : null} {confirmLabel}
          </button>
        </div>
      </div>
    </PanelModal>
  )
}

export function LibraryRows({
  rows,
  t,
  formatTime,
  pinnedKeys = new Set(),
  getMenuActions,
  onOpenRow,
  onTogglePin
}) {
  const [menuKey, setMenuKey] = React.useState('')
  const rootRef = React.useRef(null)
  React.useEffect(() => {
    if (menuKey === '') return undefined
    const onPointer = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setMenuKey('')
    }
    const onKey = event => { if (event.key === 'Escape') setMenuKey('') }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuKey])
  return (
    <div ref={rootRef} className="pb-knowledge-table pb-library-rows" role="table" aria-label={t('panel_label')}>
      <div className="pb-knowledge-table-head" role="row">
        <span role="columnheader">{t('col_name')}</span>
        <span role="columnheader">{t('col_source')}</span>
        <span role="columnheader">{t('col_storage')}</span>
        <span role="columnheader">{t('col_updated')}</span>
        <span role="columnheader" className="pb-knowledge-table-head-actions">{t('col_actions')}</span>
      </div>
      {rows.map(row => {
        const pinned = pinnedKeys.has(row.pinKey)
        const menuOpen = menuKey === row.key
        const sourceLabel = row.sourceLabel || (row.sourceLabelKey ? t(row.sourceLabelKey) : t('source_platform'))
        const actions = typeof getMenuActions === 'function' ? getMenuActions(row) : []
        return (
          <article
            key={row.key}
            className="pb-knowledge-table-row pb-knowledge-item pb-library-row"
            data-knowledge-row-key={row.key}
            data-knowledge-item-id={row.type === 'item' ? row.item?.id : undefined}
            data-artifact-id={row.artifact?.artifact_id}
            data-set-id={row.type === 'set' ? row.setId : undefined}
            data-pin-key={row.pinKey}
            role="row"
          >
            <div className="pb-knowledge-table-cell pb-knowledge-name-cell" role="cell">
              <span className="pb-knowledge-artifact-glyph" aria-hidden="true"><ArtifactIcon name={row.kind === 'set' ? 'folder' : row.kind === 'html' ? 'webpage' : row.kind} size={16} /></span>
              <div className="pb-knowledge-name-text">
                <div className="pb-knowledge-item-title-row">
                  <button type="button" className="pb-knowledge-item-title" onClick={() => onOpenRow(row)}>{row.title || t('k102')}</button>
                  <span className="pb-knowledge-badge pb-knowledge-badge-accent">{row.kind === 'set' ? t('source_knowledge_set') : kindLabelOf(row.kind, t)}</span>
                  {row.canManage === false ? <span className="pb-knowledge-badge">{t('k104')}</span> : null}
                  {row.taskTitle && row.type !== 'set' ? <span className="pb-knowledge-hint">{row.taskTitle}</span> : null}
                </div>
                {row.description ? <p className="pb-knowledge-item-desc">{row.description}</p> : null}
                {row.filename && row.filename !== row.title ? <span className="pb-knowledge-hint">{row.filename}</span> : null}
                {row.syncError ? <span className="pb-knowledge-tool-error">{row.syncError}</span> : null}
              </div>
            </div>
            <div className="pb-knowledge-table-cell" role="cell">
              <span className="pb-knowledge-badge">{sourceLabel}</span>
              {row.ownerName ? <span className="pb-knowledge-hint pb-library-owner">{row.ownerName}</span> : null}
            </div>
            <div className="pb-knowledge-table-cell" role="cell">
              <StorageCell row={row} t={t} />
            </div>
            <div className="pb-knowledge-table-cell pb-knowledge-time-cell" role="cell">
              {formatTime(row.lastViewedAt && row.source === 'recent' ? row.lastViewedAt : (row.updatedAt || row.lastViewedAt), t)}
            </div>
            <div className="pb-knowledge-table-cell pb-knowledge-row-actions" role="cell">
              <button
                type="button"
                className={`pb-knowledge-btn pb-knowledge-btn-small pb-top-pin${pinned ? ' marked' : ''}`}
                aria-label={pinned ? t('pin_unpin') : t('pin_add_sidebar')}
                title={pinned ? t('pin_unpin') : t('pin_add_sidebar')}
                disabled={!onTogglePin}
                onClick={() => onTogglePin?.(row)}
              >
                <ArtifactIcon name="pin" size={12} />
              </button>
              <button
                type="button"
                className="pb-knowledge-btn pb-knowledge-btn-small pb-row-more"
                aria-label={`${row.title} ${t('row_menu')}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuKey(current => current === row.key ? '' : row.key)}
              >
                ⋯
              </button>
              {menuOpen ? (
                <div className="pb-row-menu" role="menu" aria-label={`${row.title} ${t('row_menu')}`}>
                  {actions.map(action => (
                    action.separator ? <hr key={action.id} /> : (
                      <button
                        key={action.id}
                        type="button"
                        role="menuitem"
                        className={action.danger ? 'danger' : undefined}
                        disabled={action.disabled === true}
                        onClick={() => { setMenuKey(''); action.onClick?.() }}
                      >
                        {action.icon ? <ArtifactIcon name={action.icon} size={13} /> : null}
                        <span>{action.label}</span>
                      </button>
                    )
                  ))}
                </div>
              ) : null}
            </div>
          </article>
        )
      })}
    </div>
  )
}

export function ArtifactPreviewModal({ api, row, t, onClose, onOpenDetail, onRetrySync, pinned = false, onTogglePin, onUpload, onShare }) {
  const [state, setState] = React.useState({ loading: true, error: '', preview: null, source: 'local' })
  const [actionError, setActionError] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const artifact = row?.artifact || null
  const remoteItem = row?.remoteItem || null

  React.useEffect(() => {
    let cancelled = false
    setActionError('')
    setState({ loading: true, error: '', preview: null, source: 'local' })
    async function load() {
      let localError = ''
      if (artifact && row.localAvailable && api && typeof api.readTaskArtifact === 'function') {
        try {
          const preview = await api.readTaskArtifact(artifact.artifact_id)
          if (!cancelled && preview) {
            setState({ loading: false, error: '', preview, source: 'local' })
            return
          }
        } catch (error) {
          localError = errorMessageOf(error, t)
        }
      } else if (artifact && !row.localAvailable) {
        localError = t('artifact_missing')
      }
      if (remoteItem && api && typeof api.getRaw === 'function') {
        try {
          const raw = await api.getRaw(remoteItem.id)
          if (!cancelled && raw) {
            setState({ loading: false, error: '', preview: { ...raw, filename: remoteItem.title, contentType: raw.contentType }, source: 'remote' })
            return
          }
        } catch (error) {
          if (!cancelled) {
            setState({ loading: false, error: localError || errorMessageOf(error, t), preview: null, source: 'remote' })
            return
          }
        }
      }
      if (!cancelled) {
        setState({ loading: false, error: localError || t('artifact_preview_error_fallback'), preview: null, source: 'local' })
      }
    }
    void load()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.key, artifact?.artifact_id, remoteItem?.id, api])

  async function openExternal() {
    if (!artifact || !api || typeof api.openTaskArtifact !== 'function') return
    setActionError('')
    try { await api.openTaskArtifact(artifact.artifact_id) }
    catch (error) { setActionError(errorMessageOf(error, t)) }
  }

  async function retrySync() {
    if (!onRetrySync || !row || !artifact) return
    setBusy(true)
    setActionError('')
    try { await onRetrySync(row) }
    finally { setBusy(false) }
  }

  function previewKind(preview) {
    if (!preview) return 'binary'
    if (preview.kind === 'html') return 'html'
    if (preview.kind === 'image') return 'image'
    if (preview.kind === 'pdf') return 'pdf'
    if (preview.kind === 'text' || preview.kind === 'json') {
      return isHtmlText(preview.text, preview.contentType) ? 'html' : 'text'
    }
    if (preview.kind === 'binary') {
      if (/^image\//iu.test(preview.contentType || '')) return 'image'
      if (preview.contentType === 'application/pdf') return 'pdf'
      return 'binary'
    }
    return 'binary'
  }
  const kind = previewKind(state.preview)
  const viewer = viewerUrlOf(remoteItem)
  const title = artifact?.filename || remoteItem?.title || t('preview_title')

  return (
    <PanelModal title={title} onClose={onClose} extraWide t={t}>
      <div className="pb-knowledge-preview-meta">
        <span className="pb-knowledge-badge pb-knowledge-badge-accent">{kindLabelOf(row.kind, t)}</span>
        <span className="pb-knowledge-badge">{t('source_artifact')}</span>
        <StorageCell row={row} t={t} />
        <span className="pb-knowledge-hint">{t('artifact_updated_at', { time: row.updatedAt ? new Date(row.updatedAt).toLocaleString(t('k1'), { hour12: false }) : '—' })}</span>
        {row.taskTitle ? <span className="pb-knowledge-hint">{row.taskTitle}</span> : null}
        {onTogglePin ? (
          <button
            type="button"
            className={`pb-knowledge-btn pb-knowledge-btn-small pb-top-pin${pinned ? ' marked' : ''}`}
            aria-label={pinned ? t('pin_unpin') : t('pin_add_sidebar')}
            title={pinned ? t('pin_unpin') : t('pin_add_sidebar')}
            onClick={onTogglePin}
          >
            <ArtifactIcon name="pin" size={13} /> {pinned ? t('pin_unpin') : t('pin_add_sidebar')}
          </button>
        ) : null}
      </div>
      {row.artifact && row.artifact.sync_error ? <p className="pb-knowledge-hint">{row.artifact.sync_error}</p> : null}
      {row.remoteItem && row.remoteItem.description ? <p className="pb-knowledge-hint">{row.remoteItem.description}</p> : null}
      {actionError ? <div className="pb-knowledge-error" role="alert">{actionError}</div> : null}
      {state.loading ? <div className="pb-knowledge-empty"><Spinner /> {t('preview_loading')}</div> : null}
      {!state.loading && state.error ? (
        <div className="pb-knowledge-error" role="alert">
          {state.error}
          {remoteItem && onOpenDetail ? (
            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" style={{ marginLeft: 8 }} onClick={() => onOpenDetail(remoteItem.id)}>
              {t('preview_cloud_file')}
            </button>
          ) : null}
        </div>
      ) : null}
      {!state.loading && !state.error && state.preview ? (
        <div className="pb-knowledge-preview-body" data-preview-kind={kind} data-preview-source={state.source}>
          <PreviewBody
            kind={kind}
            contentType={state.preview.contentType}
            text={state.preview.text}
            base64={state.preview.base64}
            viewerUrl={state.source === 'remote' ? viewer : ''}
            title={title}
            t={t}
            pages={state.preview.pages}
          />
        </div>
      ) : null}
      <div className="pb-knowledge-modal-actions">
        {artifact && ['local', 'failed'].includes(row.syncState) && onUpload ? (
          <button type="button" className="pb-knowledge-btn" onClick={() => onUpload(row)}>
            <ArtifactIcon name="cloud" size={13} /> {t('upload_title')}
          </button>
        ) : null}
        {artifact && row.syncState === 'outdated' && onUpload ? (
          <button type="button" className="pb-knowledge-btn" onClick={() => onUpload(row)}>
            <ArtifactIcon name="cloud" size={13} /> {t('upload_update_title')}
          </button>
        ) : null}
        {artifact && (row.remoteItem || artifact.remote_item_id) && onShare ? (
          <button type="button" className="pb-knowledge-btn" onClick={() => onShare(row)}>
            <ArtifactIcon name="share" size={13} /> {t('artifact_share')}
          </button>
        ) : null}
        {artifact && row.localAvailable && api && typeof api.openTaskArtifact === 'function' ? (
          <button type="button" className="pb-knowledge-btn" onClick={() => { void openExternal() }}>
            <ArtifactIcon name="external" size={13} /> {t('preview_open_external')}
          </button>
        ) : null}
        {remoteItem && viewer ? (
          <a className="pb-knowledge-btn" href={viewer} target="_blank" rel="noopener noreferrer">
            <ArtifactIcon name="external" size={13} /> {t('preview_open_platform')}
          </a>
        ) : null}
        {remoteItem && onOpenDetail ? (
          <button type="button" className="pb-knowledge-btn" onClick={() => onOpenDetail(remoteItem.id)}>{t('preview_cloud_file')}</button>
        ) : null}
        {artifact && ['pending', 'failed'].includes(row.syncState) && onRetrySync ? (
          <button type="button" className="pb-knowledge-btn" disabled={busy} onClick={() => { void retrySync() }}>
            {busy ? <Spinner /> : <ArtifactIcon name="refresh" size={13} />} {t('sync_retry')}
          </button>
        ) : null}
        <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" onClick={onClose}>{t('k165')}</button>
      </div>
    </PanelModal>
  )
}

export function ArtifactShareModal({ api, row, t, onClose, onSaved }) {
  const artifact = row?.artifact || null
  const remoteItem = row?.remoteItem || null
  const metadata = remoteItem?.metadata && typeof remoteItem.metadata === 'object' ? remoteItem.metadata : {}
  const artifactId = artifact?.artifact_id || (typeof metadata.artifact_id === 'string' ? metadata.artifact_id : '')
  const [visibility, setVisibility] = React.useState(artifact?.visibility || row?.visibility || 'private')
  const [shares, setShares] = React.useState(() => {
    const source = artifact?.shares || row?.shares || []
    return Array.isArray(source) ? source.map(entry => ({ share_type: entry.share_type || 'user', target_id: entry.target_id || '', ...(entry.label ? { label: entry.label } : {}) })) : []
  })
  const [draft, setDraft] = React.useState({ share_type: 'user', target_id: '', label: '' })
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')

  function addShare(event) {
    event.preventDefault()
    const targetId = draft.target_id.trim()
    if (draft.share_type !== 'link' && targetId === '') {
      setError(t('k50'))
      return
    }
    setError('')
    setShares(prev => [...prev, {
      share_type: draft.share_type,
      target_id: targetId,
      ...(draft.label.trim() === '' ? {} : { label: draft.label.trim() })
    }])
    setDraft({ share_type: draft.share_type, target_id: '', label: '' })
  }

  function removeShare(index) {
    setShares(prev => prev.filter((_, position) => position !== index))
  }

  async function save(event) {
    event.preventDefault()
    if (!artifactId) {
      setError(t('error_generic'))
      return
    }
    if (!api || typeof api.updateTaskArtifactSharing !== 'function') {
      setError(t('error_generic'))
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await api.updateTaskArtifactSharing(artifactId, { visibility, shares })
      onSaved?.(result || null)
      onClose?.()
    } catch (saveError) {
      setError(errorMessageOf(saveError, t))
    } finally {
      setSaving(false)
    }
  }

  const pendingCloud = !artifact || artifact.sync_state !== 'synced'

  return (
    <PanelModal title={t('artifact_share_title')} onClose={onClose} busy={saving} t={t}>
      <form className="pb-knowledge-form" onSubmit={save}>
        <p className="pb-knowledge-hint">{t('artifact_share_subtitle')}</p>
        <div className="pb-knowledge-field">
          <label htmlFor="pbk-artifact-visibility">{t('visibility_label')}</label>
          <select id="pbk-artifact-visibility" className="pb-knowledge-select" value={visibility} onChange={event => setVisibility(event.target.value)}>
            <option value="private">{t('visibility_private')}</option>
            <option value="shared">{t('visibility_shared')}</option>
            <option value="public">{t('visibility_public')}</option>
          </select>
        </div>
        {pendingCloud ? <p className="pb-knowledge-hint">{t('share_pending_note')}</p> : null}
        <div className="pb-knowledge-field">
          <span className="pb-knowledge-field-label">{t('artifact_share')}</span>
          {shares.length === 0 ? <p className="pb-knowledge-hint">{t('share_grants_empty')}</p> : (
            <ul className="pb-knowledge-citation-list">
              {shares.map((share, index) => (
                <li key={`${share.share_type}:${share.target_id}:${index}`} className="pb-knowledge-citation">
                  <div className="pb-knowledge-citation-head">
                    <span className="pb-knowledge-badge pb-knowledge-badge-accent">{share.share_type === 'user' ? t('share_user') : share.share_type === 'team' ? t('share_team') : share.share_type === 'organization' ? t('share_organization') : t('k19')}</span>
                    <span>{share.target_id || '—'}</span>
                    {share.label ? <span className="pb-knowledge-hint">{share.label}</span> : null}
                    <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" onClick={() => removeShare(index)}>{t('share_remove')}</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="pb-knowledge-share-draft">
            <select className="pb-knowledge-select" aria-label={t('k203')} value={draft.share_type} onChange={event => setDraft(prev => ({ ...prev, share_type: event.target.value }))}>
              <option value="user">{t('share_user')}</option>
              <option value="team">{t('share_team')}</option>
              <option value="organization">{t('share_organization')}</option>
              <option value="link">{t('k19')}</option>
            </select>
            <input
              className="pb-knowledge-input"
              aria-label={t('k209')}
              placeholder={t('share_target_placeholder')}
              maxLength={191}
              disabled={draft.share_type === 'link'}
              value={draft.target_id}
              onChange={event => setDraft(prev => ({ ...prev, target_id: event.target.value }))}
            />
            <input
              className="pb-knowledge-input"
              aria-label={t('k211')}
              placeholder={t('share_label_placeholder')}
              maxLength={255}
              value={draft.label}
              onChange={event => setDraft(prev => ({ ...prev, label: event.target.value }))}
            />
            <button type="button" className="pb-knowledge-btn" onClick={addShare}><ArtifactIcon name="plus" size={13} /> {t('share_add')}</button>
          </div>
        </div>
        <p className="pb-knowledge-hint">{t('share_colleague_note')}</p>
        {error ? <div className="pb-knowledge-error" role="alert">{error}</div> : null}
        <div className="pb-knowledge-modal-actions">
          <button type="button" className="pb-knowledge-btn" onClick={onClose} disabled={saving}>{t('k178')}</button>
          <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={saving}>{saving ? <Spinner /> : null} {t('share_save')}</button>
        </div>
      </form>
    </PanelModal>
  )
}

export function ConnectorsView({ t }) {
  const connectors = [
    { id: 'tencent-docs', nameKey: 'connect_tencent_docs', descKey: 'connect_tencent_docs_desc', glyph: '文' },
    { id: 'feishu-docs', nameKey: 'connect_feishu_docs', descKey: 'connect_feishu_docs_desc', glyph: '飞' },
    { id: 'enterprise-drive', nameKey: 'connect_enterprise_drive', descKey: 'connect_enterprise_drive_desc', glyph: '盘' }
  ]
  return (
    <section className="pb-knowledge-connect" data-knowledge-connect>
      <div className="pb-knowledge-space-head">
        <h2 className="pb-knowledge-space-title">{t('connect_title')}</h2>
        <p className="pb-knowledge-space-desc">{t('connect_subtitle')}</p>
      </div>
      <div className="pb-knowledge-connector-grid">
        {connectors.map(connector => (
          <article key={connector.id} className="pb-knowledge-connector-card" data-connector-id={connector.id}>
            <span className="pb-knowledge-connector-glyph" aria-hidden="true">{connector.glyph}</span>
            <div className="pb-knowledge-connector-main">
              <div className="pb-knowledge-connector-title-row">
                <h3 className="pb-knowledge-connector-title">{t(connector.nameKey)}</h3>
                <span className="pb-knowledge-badge pb-knowledge-badge-warn">{t('connect_coming_soon')}</span>
              </div>
              <p className="pb-knowledge-connector-desc">{t(connector.descKey)}</p>
            </div>
            <button type="button" className="pb-knowledge-btn" disabled title={t('connect_placeholder_note')}>
              <ArtifactIcon name="link" size={13} /> {t('connect_connect')}
            </button>
          </article>
        ))}
      </div>
      <p className="pb-knowledge-hint">{t('connect_placeholder_note')}</p>
    </section>
  )
}
