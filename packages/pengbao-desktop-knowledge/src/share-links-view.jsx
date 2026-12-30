import React from 'react'
import { ArtifactIcon, PanelModal, Spinner } from './artifacts-view.jsx'

function errorText(error, t) {
  if (error && typeof error === 'object' && typeof error.message === 'string' && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  return t('error_generic')
}

function toLocalInput(value) {
  if (typeof value !== 'string' || value === '') return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = number => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function stateKey(link) {
  if (link.state) return link.state
  if (!link.enabled) return 'disabled'
  return 'active'
}

function stateLabel(link, t) {
  switch (stateKey(link)) {
    case 'revoked': return t('share_state_revoked')
    case 'expired': return t('share_state_expired')
    case 'disabled': return t('share_state_disabled')
    default: return t('share_state_active')
  }
}

function syncLabel(link, t) {
  switch (link.sync_state) {
    case 'revoke_pending': return t('share_sync_revoke_pending')
    case 'revoke_failed': return t('share_sync_revoke_failed')
    case 'pending': return t('share_sync_pending')
    case 'orphaned': return t('share_sync_orphaned')
    default: return ''
  }
}

function principalTypeLabel(type, t) {
  switch (type) {
    case 'user': return t('share_principal_type_user')
    case 'team': return t('share_principal_type_team')
    case 'group': return t('share_principal_type_group')
    case 'organization': return t('share_principal_type_organization')
    case 'project_members': return t('share_principal_type_project_members')
    default: return type
  }
}

function principalSummary(link, t) {
  const list = Array.isArray(link.principals) ? link.principals : []
  if (link.visibility === 'public') return t('share_visibility_public')
  if (list.length === 0) {
    if (link.scope_type === 'organization') return t('share_scope_organization')
    if (link.scope_type === 'project_members') return t('share_scope_project_members')
    return '—'
  }
  return list.map(entry => `${principalTypeLabel(entry.type, t)}：${entry.name || entry.label || entry.id}`).join('、')
}

function emptyDraft() {
  return {
    visibility: 'internal',
    scope_type: 'selected',
    role: 'view',
    allow_download: true,
    password: '',
    expires_at: '',
    label: '',
    principals: []
  }
}

export function PrincipalEditor({ principals, onChange, t, api }) {
  const [draft, setDraft] = React.useState({ type: 'user', id: '', label: '' })
  const [error, setError] = React.useState('')
  const [suggestions, setSuggestions] = React.useState([])
  const [searching, setSearching] = React.useState(false)

  React.useEffect(() => {
    const query = draft.id.trim()
    if (!api || typeof api.searchLibraryPrincipals !== 'function' || query === '') {
      setSuggestions([])
      setSearching(false)
      return undefined
    }
    let cancelled = false
    setSearching(true)
    const timer = setTimeout(() => {
      void api.searchLibraryPrincipals({ q: query, type: draft.type, limit: 10 }).then(result => {
        if (cancelled) return
        setSuggestions(Array.isArray(result?.items) ? result.items : [])
        setSearching(false)
      }, () => {
        if (cancelled) return
        setSuggestions([])
        setSearching(false)
      })
    }, 220)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [api, draft.id, draft.type])

  function add(principalOverride) {
    const chosen = principalOverride || { type: draft.type, id: draft.id.trim(), label: draft.label.trim() }
    const id = typeof chosen.id === 'string' ? chosen.id.trim() : ''
    if (id === '') { setError(t('share_principal_required')); return }
    setError('')
    onChange([...principals, { type: chosen.type || draft.type, id, ...(chosen.label ? { label: chosen.label } : {}) }])
    setDraft(prev => ({ ...prev, id: '', label: '' }))
    setSuggestions([])
  }

  return (
    <div className="pb-share-principals">
      {principals.length === 0 ? <p className="pb-knowledge-hint">{t('share_principals_empty')}</p> : (
        <ul className="pb-knowledge-citation-list">
          {principals.map((principal, index) => (
            <li key={`${principal.type}:${principal.id}:${index}`} className="pb-knowledge-citation">
              <div className="pb-knowledge-citation-head">
                <span className="pb-knowledge-badge pb-knowledge-badge-accent">{principalTypeLabel(principal.type, t)}</span>
                <span>{principal.label || principal.id}</span>
                {principal.label ? <span className="pb-knowledge-hint">{principal.id}</span> : null}
                <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" onClick={() => onChange(principals.filter((_, position) => position !== index))}>{t('share_remove_principal')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="pb-share-principal-row">
        <select className="pb-knowledge-select" aria-label={t('share_principal_type')} value={draft.type} onChange={event => setDraft(prev => ({ ...prev, type: event.target.value, id: '', label: '' }))}>
          <option value="user">{t('share_principal_type_user')}</option>
          <option value="team">{t('share_principal_type_team')}</option>
          <option value="group">{t('share_principal_type_group')}</option>
          <option value="organization">{t('share_principal_type_organization')}</option>
          <option value="project_members">{t('share_principal_type_project_members')}</option>
        </select>
        <input className="pb-knowledge-input" aria-label={t('share_principal_id')} placeholder={t('share_principal_id')} maxLength={255} value={draft.id} onChange={event => setDraft(prev => ({ ...prev, id: event.target.value }))} />
        <input className="pb-knowledge-input" aria-label={t('share_principal_label')} placeholder={t('share_principal_label')} maxLength={255} value={draft.label} onChange={event => setDraft(prev => ({ ...prev, label: event.target.value }))} />
        <button type="button" className="pb-knowledge-btn" onClick={() => add()}><ArtifactIcon name="plus" size={13} /> {t('share_add_principal')}</button>
      </div>
      {searching ? <p className="pb-knowledge-hint">{t('share_principal_searching')}</p> : null}
      {suggestions.length > 0 ? (
        <div className="pb-share-principal-suggestions" role="listbox" aria-label={t('share_principals')}>
          {suggestions.map(suggestion => {
            const key = `${suggestion.type}:${suggestion.id}`
            return (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected="false"
                className="pb-share-principal-suggestion"
                onClick={() => add({ type: suggestion.type, id: suggestion.id, label: suggestion.label || suggestion.subtitle || suggestion.id })}
              >
                <span className="pb-knowledge-badge pb-knowledge-badge-accent">{principalTypeLabel(suggestion.type, t)}</span>
                <span>{suggestion.label || suggestion.id}</span>
                <span className="pb-knowledge-hint">{suggestion.subtitle || suggestion.id}</span>
              </button>
            )
          })}
        </div>
      ) : null}
      {error ? <div className="pb-knowledge-error" role="alert">{error}</div> : null}
    </div>
  )
}

function ShareFields({ value, onChange, t, editing = false, allowVisibility = true, api }) {
  const isPublic = value.visibility === 'public'
  return (
    <div className="pb-share-fields">
      {allowVisibility ? (
        <div className="pb-knowledge-field">
          <label htmlFor="pbk-share-visibility">{t('share_visibility')}</label>
          <select
            id="pbk-share-visibility"
            className="pb-knowledge-select"
            value={value.visibility}
            onChange={event => {
              const visibility = event.target.value
              onChange({
                ...value,
                visibility,
                ...(visibility === 'public' ? { role: 'view', scope_type: 'public', principals: [] } : {})
              })
            }}
          >
            <option value="internal">{t('share_visibility_internal')}</option>
            <option value="public">{t('share_visibility_public')}</option>
          </select>
        </div>
      ) : null}
      {!isPublic ? (
        <>
          <div className="pb-knowledge-field">
            <label htmlFor="pbk-share-scope">{t('share_scope')}</label>
            <select
              id="pbk-share-scope"
              className="pb-knowledge-select"
              value={value.scope_type || 'selected'}
              onChange={event => onChange({ ...value, scope_type: event.target.value })}
            >
              <option value="selected">{t('share_scope_selected')}</option>
              <option value="organization">{t('share_scope_organization')}</option>
              <option value="project_members">{t('share_scope_project_members')}</option>
            </select>
          </div>
          {value.scope_type === 'selected' ? (
            <div className="pb-knowledge-field">
              <span className="pb-knowledge-field-label">{t('share_principals')}</span>
              <PrincipalEditor api={api} principals={value.principals || []} onChange={principals => onChange({ ...value, principals })} t={t} />
            </div>
          ) : null}
          <div className="pb-knowledge-field">
            <label htmlFor="pbk-share-role">{t('share_role')}</label>
            <select id="pbk-share-role" className="pb-knowledge-select" value={value.role || 'view'} onChange={event => onChange({ ...value, role: event.target.value })}>
              <option value="view">{t('share_role_view')}</option>
              <option value="edit">{t('share_role_edit')}</option>
              <option value="manage">{t('share_role_manage')}</option>
            </select>
          </div>
        </>
      ) : null}
      <label className="pb-share-check">
        <input type="checkbox" checked={value.allow_download !== false} onChange={event => onChange({ ...value, allow_download: event.target.checked })} />
        <span>{t('share_allow_download')}</span>
      </label>
      <div className="pb-knowledge-field-row">
        <div className="pb-knowledge-field">
          <label htmlFor="pbk-share-expires">{t('share_expires')}</label>
          <input id="pbk-share-expires" type="datetime-local" className="pb-knowledge-input" value={value.expires_at || ''} onChange={event => onChange({ ...value, expires_at: event.target.value })} />
        </div>
        <div className="pb-knowledge-field">
          <label htmlFor="pbk-share-password">{t('share_password')}</label>
          <input
            id="pbk-share-password"
            type="password"
            autoComplete="new-password"
            maxLength={256}
            className="pb-knowledge-input"
            placeholder={editing ? t('share_password_keep') : ''}
            value={value.password || ''}
            onChange={event => onChange({ ...value, password: event.target.value })}
          />
        </div>
      </div>
      {editing && value.has_password ? (
        <label className="pb-share-check">
          <input type="checkbox" checked={value.clear_password === true} onChange={event => onChange({ ...value, clear_password: event.target.checked })} />
          <span>{t('share_clear_password')}</span>
        </label>
      ) : null}
      <div className="pb-knowledge-field">
        <label htmlFor="pbk-share-label">{t('share_label')}</label>
        <input id="pbk-share-label" className="pb-knowledge-input" maxLength={255} value={value.label || ''} onChange={event => onChange({ ...value, label: event.target.value })} />
      </div>
      {editing ? (
        <label className="pb-share-check">
          <input type="checkbox" checked={value.enabled !== false} onChange={event => onChange({ ...value, enabled: event.target.checked })} />
          <span>{t('share_enabled')}</span>
        </label>
      ) : null}
    </div>
  )
}

export function ShareLinksModal({ api, t, target = null, mode = 'resource', onClose, onChanged }) {
  const [links, setLinks] = React.useState([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [busy, setBusy] = React.useState('')
  const [draft, setDraft] = React.useState(emptyDraft)
  const [editing, setEditing] = React.useState(null)
  const [editValue, setEditValue] = React.useState(null)
  const [filters, setFilters] = React.useState({ q: '', visibility: '', state: '' })

  const loadLinks = React.useCallback(async () => {
    if (!api || typeof api.listShareLinks !== 'function') {
      setError(t('share_unsupported'))
      return
    }
    setLoading(true)
    setError('')
    try {
      const params = { limit: 100 }
      if (target) {
        if (target.resourceId) params.resource_id = target.resourceId
        if (target.itemId) params.item_id = target.itemId
      } else {
        if (filters.q.trim() !== '') params.q = filters.q.trim()
        if (filters.visibility) params.visibility = filters.visibility
        if (filters.state) params.state = filters.state
      }
      const result = await api.listShareLinks(params)
      setLinks(Array.isArray(result?.links) ? result.links : [])
    } catch (loadError) {
      setError(errorText(loadError, t))
      setLinks([])
    } finally {
      setLoading(false)
    }
  }, [api, filters, target, t])

  React.useEffect(() => { void loadLinks() }, [loadLinks])

  function flash(message) {
    setNotice(message)
    setTimeout(() => setNotice(current => current === message ? '' : current), 3500)
  }

  async function createShare(event) {
    event.preventDefault()
    if (busy) return
    if (!api || typeof api.createShareLink !== 'function') { setError(t('share_unsupported')); return }
    const resourceId = target?.resourceId || target?.itemId || ''
    const resourceType = target?.resourceType || 'document'
    if (!resourceId) { setError(t('share_missing_resource')); return }
    if (draft.scope_type === 'selected' && draft.visibility !== 'public' && (!draft.principals || draft.principals.length === 0)) {
      setError(t('share_principals_required'))
      return
    }
    const payload = {
      resource_type: resourceType,
      resource_id: resourceId,
      visibility: draft.visibility,
      role: draft.visibility === 'public' ? 'view' : draft.role,
      scope_type: draft.visibility === 'public' ? 'public' : draft.scope_type,
      principals: draft.visibility === 'public' ? [] : draft.principals,
      allow_download: draft.allow_download !== false,
      label: draft.label.trim()
    }
    if (draft.password.trim() !== '') payload.password = draft.password
    if (draft.expires_at) {
      const date = new Date(draft.expires_at)
      if (!Number.isNaN(date.getTime())) payload.expires_at = date.toISOString()
    }
    setBusy('create')
    setError('')
    try {
      const created = await api.createShareLink(payload)
      setDraft(emptyDraft())
      await loadLinks()
      onChanged?.()
      flash(t('share_created'))
      if (created?.url && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try { await navigator.clipboard.writeText(created.url); flash(t('share_created_copied')) } catch { /* keep created notice */ }
      }
    } catch (createError) {
      setError(errorText(createError, t))
    } finally {
      setBusy('')
    }
  }

  async function copyLink(link) {
    const url = link.url || link.share_url || ''
    if (!url || link.url_available === false || link.token_available === false) {
      setError(t('share_url_unavailable'))
      return
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) await navigator.clipboard.writeText(url)
      else throw new Error('unsupported')
      flash(t('share_copied'))
    } catch {
      flash(t('share_copy_failed'))
    }
  }

  function startEdit(link) {
    const linkId = link.link_id || link.id
    setEditing(linkId)
    setEditValue({
      visibility: link.visibility || 'internal',
      scope_type: link.scope_type || 'selected',
      role: link.role || 'view',
      allow_download: link.allow_download !== false,
      expires_at: toLocalInput(link.expires_at),
      password: '',
      clear_password: false,
      label: link.label || '',
      principals: Array.isArray(link.principals) ? link.principals.map(entry => ({ ...entry })) : [],
      enabled: link.enabled !== false,
      has_password: link.has_password === true
    })
  }

  async function saveEdit(link) {
    const linkId = link.link_id || link.id
    if (!linkId || busy || !editValue) return
    if (editValue.scope_type === 'selected' && editValue.visibility !== 'public' && (!editValue.principals || editValue.principals.length === 0)) {
      setError(t('share_principals_required'))
      return
    }
    const patch = {
      visibility: editValue.visibility,
      role: editValue.visibility === 'public' ? 'view' : editValue.role,
      scope_type: editValue.visibility === 'public' ? 'public' : editValue.scope_type,
      principals: editValue.visibility === 'public' ? [] : editValue.principals,
      allow_download: editValue.allow_download !== false,
      label: editValue.label || '',
      enabled: editValue.enabled !== false,
      expires_at: editValue.expires_at ? new Date(editValue.expires_at).toISOString() : null
    }
    if (editValue.password) patch.password = editValue.password
    if (editValue.clear_password && !editValue.password) patch.clear_password = true
    setBusy(`edit:${linkId}`)
    setError('')
    try {
      await api.updateShareLink(linkId, patch)
      setEditing(null)
      setEditValue(null)
      await loadLinks()
      onChanged?.()
      flash(t('share_updated'))
    } catch (updateError) {
      setError(errorText(updateError, t))
    } finally {
      setBusy('')
    }
  }

  async function revokeLink(link) {
    const linkId = link.link_id || link.id
    if (!linkId || busy) return
    const confirmed = typeof window.confirm === 'function' ? window.confirm(t('share_revoke_confirm')) : true
    if (!confirmed) return
    setBusy(`revoke:${linkId}`)
    setError('')
    try {
      const result = await api.revokeShareLink(linkId)
      if (result && result.revoked === false) {
        flash(result.sync_state === 'revoke_failed' ? t('share_revoke_failed') : t('share_revoke_pending'))
      } else {
        flash(t('share_revoked'))
      }
      await loadLinks()
      onChanged?.()
    } catch (revokeError) {
      setError(errorText(revokeError, t))
    } finally {
      setBusy('')
    }
  }

  async function retryLink(link) {
    const linkId = link.link_id || link.id
    if (!linkId || busy) return
    setBusy(`retry:${linkId}`)
    setError('')
    try {
      const result = await api.retryShareLink(linkId)
      flash(result && result.revoked === false ? t('share_revoke_failed') : t('share_revoked'))
      await loadLinks()
      onChanged?.()
    } catch (retryError) {
      setError(errorText(retryError, t))
    } finally {
      setBusy('')
    }
  }

  const title = mode === 'all' ? t('share_all_title') : t('share_links_title')

  function renderLink(link, index) {
    const linkId = link.link_id || link.id || `link-${index}`
    const state = stateKey(link)
    const sync = syncLabel(link, t)
    const url = link.url || link.share_url || ''
    const urlAvailable = Boolean(url) && link.url_available !== false && link.token_available !== false
    const editingThis = editing === linkId
    const publicLink = link.visibility === 'public'
    return (
      <article key={linkId} className="pb-share-link-card" data-share-link-id={linkId} data-share-state={state}>
        <div className="pb-share-link-head">
          <div className="pb-share-link-title">
            <span className={`pb-knowledge-badge ${publicLink ? 'pb-knowledge-badge-warn' : 'pb-knowledge-badge-accent'}`}>
              {publicLink ? t('share_visibility_public_short') : t('share_visibility_internal_short')}
            </span>
            <span className="pb-share-link-name">{mode === 'all' ? (link.resource_name || link.resource_id || linkId) : (link.label || link.resource_name || linkId)}</span>
            <span className={`pb-knowledge-badge${state === 'active' ? ' pb-knowledge-badge-success' : state === 'revoked' ? ' pb-knowledge-badge-danger' : ' pb-knowledge-badge-warn'}`}>{stateLabel(link, t)}</span>
            {sync ? <span className="pb-knowledge-badge pb-knowledge-badge-warn">{sync}</span> : null}
          </div>
          <div className="pb-share-link-actions">
            <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={!urlAvailable} title={urlAvailable ? url : t('share_url_unavailable')} onClick={() => { void copyLink(link) }}>
              <ArtifactIcon name="link" size={12} /> {t('share_copy')}
            </button>
            {urlAvailable ? <a className="pb-knowledge-btn pb-knowledge-btn-small" href={url} target="_blank" rel="noopener noreferrer"><ArtifactIcon name="external" size={12} /> {t('share_open')}</a> : null}
            {link.can_edit !== false && state !== 'revoked' ? (
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" onClick={() => editingThis ? (setEditing(null), setEditValue(null)) : startEdit(link)}>{t('share_edit')}</button>
            ) : null}
            {link.can_revoke !== false && state !== 'revoked' ? (
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small pb-knowledge-btn-danger" disabled={busy === `revoke:${linkId}`} onClick={() => { void revokeLink(link) }}>
                {busy === `revoke:${linkId}` ? <Spinner /> : null} {t('share_revoke')}
              </button>
            ) : null}
            {['revoke_pending', 'revoke_failed', 'pending'].includes(link.sync_state) ? (
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-small" disabled={busy === `retry:${linkId}`} onClick={() => { void retryLink(link) }}>
                {busy === `retry:${linkId}` ? <Spinner /> : null} {t('share_retry')}
              </button>
            ) : null}
          </div>
        </div>
        <div className="pb-share-link-meta">
          <span className="pb-share-url" title={urlAvailable ? url : link.url_masked || ''}>{urlAvailable ? url : (link.url_masked || t('share_url_unavailable'))}</span>
          <span>{principalSummary(link, t)}</span>
          {!publicLink ? <span>{t('share_role')}：{link.role === 'edit' ? t('share_role_edit') : link.role === 'manage' ? t('share_role_manage') : t('share_role_view')}</span> : null}
          <span>{link.allow_download === false ? t('share_download_forbidden') : t('share_allow_download')}</span>
          {link.has_password ? <span className="pb-knowledge-badge">{t('share_password_protected')}</span> : null}
          {link.expires_at ? <span>{t('share_expires_at', { time: toLocalInput(link.expires_at).replace('T', ' ') })}</span> : null}
          {typeof link.access_count === 'number' ? <span>{t('share_access_count', { count: link.access_count })}</span> : null}
          {mode === 'all' && link.owner_name ? <span>{t('share_owner')}：{link.owner_name}</span> : null}
          {mode === 'all' && link.source ? <span>{t('share_source')}：{link.source}</span> : null}
          {link.legacy_route ? <span>{t('share_legacy_route')}：{link.legacy_route}</span> : null}
        </div>
        {link.revoke_error ? <div className="pb-knowledge-error" role="alert">{link.revoke_error}</div> : null}
        {editingThis && editValue ? (
          <div className="pb-share-edit">
            <ShareFields api={api} value={editValue} onChange={setEditValue} t={t} editing />
            <div className="pb-knowledge-modal-actions">
              <button type="button" className="pb-knowledge-btn" disabled={busy === `edit:${linkId}`} onClick={() => { setEditing(null); setEditValue(null) }}>{t('k178')}</button>
              <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={busy === `edit:${linkId}`} onClick={() => { void saveEdit(link) }}>
                {busy === `edit:${linkId}` ? <Spinner /> : null} {t('share_save_edit')}
              </button>
            </div>
          </div>
        ) : null}
      </article>
    )
  }

  return (
    <PanelModal title={title} onClose={onClose} extraWide busy={busy !== ''} t={t}>
      <div className="pb-share-modal">
        {mode === 'all' && !target ? <p className="pb-knowledge-hint">{t('share_all_subtitle')}</p> : null}
        {target ? (
          <p className="pb-knowledge-hint">{target.title ? `${target.title} · ` : ''}{t('share_resource_default_private')}</p>
        ) : null}
        {notice ? <div className="pb-knowledge-notice" role="status">{notice}</div> : null}
        {error ? <div className="pb-knowledge-error" role="alert">{error}</div> : null}

        {mode !== 'all' && target ? (
          <form className="pb-share-create" onSubmit={createShare}>
            <h4 className="pb-knowledge-section-title">{t('share_create_title')}</h4>
            <ShareFields api={api} value={draft} onChange={setDraft} t={t} />
            <div className="pb-knowledge-modal-actions">
              <button type="submit" className="pb-knowledge-btn pb-knowledge-btn-primary" disabled={busy === 'create'}>
                {busy === 'create' ? <Spinner /> : null} {t('share_create')}
              </button>
            </div>
          </form>
        ) : null}

        {mode === 'all' && !target ? (
          <div className="pb-share-filters">
            <input className="pb-knowledge-input pb-knowledge-grow" type="search" aria-label={t('share_filter_search')} placeholder={t('share_filter_search')} value={filters.q} onChange={event => setFilters(prev => ({ ...prev, q: event.target.value }))} />
            <select className="pb-knowledge-select" aria-label={t('share_filter_visibility')} value={filters.visibility} onChange={event => setFilters(prev => ({ ...prev, visibility: event.target.value }))}>
              <option value="">{t('share_filter_all')}</option>
              <option value="public">{t('share_public_short')}</option>
              <option value="internal">{t('share_internal_short')}</option>
            </select>
            <select className="pb-knowledge-select" aria-label={t('share_filter_state')} value={filters.state} onChange={event => setFilters(prev => ({ ...prev, state: event.target.value }))}>
              <option value="">{t('share_filter_all')}</option>
              <option value="active">{t('share_state_active')}</option>
              <option value="revoked">{t('share_state_revoked')}</option>
              <option value="expired">{t('share_state_expired')}</option>
              <option value="disabled">{t('share_state_disabled')}</option>
            </select>
            <button type="button" className="pb-knowledge-btn" onClick={() => { void loadLinks() }}><ArtifactIcon name="refresh" size={13} /> {t('k57')}</button>
          </div>
        ) : null}

        {loading ? <div className="pb-knowledge-empty"><Spinner /> {t('k216')}</div> : null}
        {!loading && links.length === 0 && !error ? <p className="pb-knowledge-hint">{t('share_no_links')}</p> : null}
        {!loading && links.length > 0 ? (
          <div className="pb-share-link-list">
            {links.map((link, index) => renderLink(link, index))}
          </div>
        ) : null}
        <div className="pb-knowledge-modal-actions">
          <button type="button" className="pb-knowledge-btn pb-knowledge-btn-primary" onClick={onClose}>{t('k165')}</button>
        </div>
      </div>
    </PanelModal>
  )
}

export default ShareLinksModal
