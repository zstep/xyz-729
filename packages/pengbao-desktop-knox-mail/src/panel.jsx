import React from 'react'

function formatTime(value) {
  if (typeof value !== 'string' || value.trim() === '') return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  try {
    return date.toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
  } catch {
    return value
  }
}

export function KnoxMailSettingsSection({ api, t }) {
  const [status, setStatus] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')

  const load = React.useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const next = await api.status()
      setStatus(next)
    } catch (err) {
      setError(err?.message || t('errorGeneric'))
    } finally {
      setLoading(false)
    }
  }, [api, t])

  React.useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const next = await api.status()
        if (active) setStatus(next)
      } catch (err) {
        if (active) setError(err?.message || t('errorGeneric'))
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [api, t])

  const login = React.useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const next = await api.login()
      setStatus(next)
    } catch (err) {
      setError(err?.message || t('errorGeneric'))
    } finally {
      setBusy(false)
    }
  }, [api, t])

  const loggedIn = status?.loggedIn === true
  const stateLabel = loading ? t('loading') : loggedIn ? t('loggedIn') : t('loggedOut')

  return (
    <section className="pb-knox-mail-section" aria-labelledby="pb-knox-mail-title">
      <header>
        <h2 id="pb-knox-mail-title" className="pb-knox-mail-title">{t('sectionTitle')}</h2>
        <p className="pb-knox-mail-desc">{t('sectionDesc')}</p>
      </header>

      <div className="pb-knox-mail-card">
        <div className="pb-knox-mail-row">
          <span className="pb-knox-mail-badge" data-state={loggedIn ? 'online' : 'offline'} aria-live="polite">
            {loading || busy ? <span className="pb-knox-mail-spinner" aria-hidden="true" /> : null}
            {busy ? t('loggingIn') : stateLabel}
          </span>
          {status?.profilePath ? (
            <span className="pb-knox-mail-hint">{status.profilePath}</span>
          ) : null}
        </div>

        {loggedIn ? (
          <dl className="pb-knox-mail-meta">
            <dt>{t('account')}</dt>
            <dd>{status?.email || t('resultEmailUnknown')}</dd>
            <dt>{t('displayName')}</dt>
            <dd>{status?.name || '—'}</dd>
            <dt>{t('profilePath')}</dt>
            <dd>{status?.profilePath || '—'}</dd>
            <dt>{t('checkedAt')}</dt>
            <dd>{formatTime(status?.checkedAt)}</dd>
          </dl>
        ) : (
          <p className="pb-knox-mail-hint" role="note">{status?.hint || t('notLoggedInHint')}</p>
        )}

        {!loggedIn && !loading ? (
          <p className="pb-knox-mail-hint">{t('loginHint')}</p>
        ) : null}
        {busy ? (
          <p className="pb-knox-mail-hint" role="status">{t('loginProgressHint')}</p>
        ) : null}

        <div className="pb-knox-mail-actions">
          <button
            type="button"
            className="pb-knox-mail-button"
            data-variant="primary"
            disabled={busy}
            onClick={login}
          >
            {busy ? t('loggingIn') : t('loginButton')}
          </button>
          <button
            type="button"
            className="pb-knox-mail-button"
            disabled={busy || loading}
            onClick={load}
          >
            {t('refreshButton')}
          </button>
        </div>

        {error !== '' ? <p className="pb-knox-mail-error" role="alert">{error}</p> : null}
      </div>

      <div className="pb-knox-mail-card">
        <h3 className="pb-knox-mail-title">{t('toolsTitle')}</h3>
        <p className="pb-knox-mail-hint">{t('toolsList')}</p>
        <p className="pb-knox-mail-hint">{t('writeApprovalNote')}</p>
        <p className="pb-knox-mail-hint" role="note">{t('securityNote')}</p>
      </div>
    </section>
  )
}
