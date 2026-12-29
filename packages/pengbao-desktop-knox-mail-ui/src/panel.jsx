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
  const [plugin, setPlugin] = React.useState(null)
  const [pluginLoading, setPluginLoading] = React.useState(true)
  const [status, setStatus] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [toggleBusy, setToggleBusy] = React.useState(false)
  const [restartRequired, setRestartRequired] = React.useState(false)
  const [error, setError] = React.useState('')

  const enabled = plugin?.enabled !== false

  const loadStatus = React.useCallback(async () => {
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
      setPluginLoading(true)
      setError('')
      try {
        const next = await api.pluginStatus()
        if (!active) return
        setPlugin(next)
        if (next?.enabled !== false) {
          setLoading(true)
          try {
            const statusNext = await api.status()
            if (active) setStatus(statusNext)
          } catch (err) {
            if (active) setError(err?.message || t('errorGeneric'))
          } finally {
            if (active) setLoading(false)
          }
        } else if (active) {
          setStatus(null)
          setLoading(false)
        }
      } catch (err) {
        if (active) setError(err?.message || t('errorGeneric'))
      } finally {
        if (active) setPluginLoading(false)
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

  const togglePlugin = React.useCallback(async () => {
    if (toggleBusy || pluginLoading) return
    const nextEnabled = !enabled
    setToggleBusy(true)
    setError('')
    try {
      const result = await api.setEnabled(nextEnabled)
      setPlugin(prev => ({
        ...(prev ?? {}),
        enabled: nextEnabled,
        effectiveSource: nextEnabled ? 'host' : 'disabled',
        effectiveEnabled: nextEnabled,
        reason: nextEnabled ? undefined : 'host-disabled'
      }))
      setRestartRequired(result?.restartRequired !== false)
      if (!nextEnabled) {
        setStatus(null)
        setLoading(false)
      } else {
        await loadStatus()
      }
    } catch (err) {
      setError(err?.message || t('errorGeneric'))
    } finally {
      setToggleBusy(false)
    }
  }, [api, enabled, loadStatus, pluginLoading, t, toggleBusy])

  const refresh = React.useCallback(async () => {
    setPluginLoading(true)
    setError('')
    try {
      const next = await api.pluginStatus()
      setPlugin(next)
      if (next?.enabled !== false) await loadStatus()
      else {
        setStatus(null)
        setLoading(false)
      }
    } catch (err) {
      setError(err?.message || t('errorGeneric'))
    } finally {
      setPluginLoading(false)
    }
  }, [api, loadStatus, t])

  const loggedIn = status?.loggedIn === true
  const stateLabel = pluginLoading
    ? t('pluginStatusLoading')
    : toggleBusy
      ? t('pluginStatusSaving')
      : enabled ? t('pluginEnabled') : t('pluginDisabled')
  const loginStateLabel = loading ? t('loading') : loggedIn ? t('loggedIn') : t('loggedOut')

  return (
    <section className="pb-knox-mail-section" aria-labelledby="pb-knox-mail-title">
      <header>
        <h2 id="pb-knox-mail-title" className="pb-knox-mail-title">{t('sectionTitle')}</h2>
        <p className="pb-knox-mail-desc">{t('sectionDesc')}</p>
      </header>

      <div className="pb-knox-mail-card" data-plugin-switch-card>
        <div className="pb-knox-mail-switch-row">
          <div className="pb-knox-mail-switch-copy">
            <h3 className="pb-knox-mail-title">{t('pluginSwitchTitle')}</h3>
            <p className="pb-knox-mail-hint">{t('pluginSwitchDesc')}</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={t('pluginSwitchLabel')}
            className="pb-knox-mail-switch"
            data-plugin-switch
            disabled={pluginLoading || toggleBusy}
            onClick={togglePlugin}
          >
            <span className="pb-knox-mail-switch-thumb" aria-hidden="true" />
          </button>
        </div>
        <div className="pb-knox-mail-row">
          <span className="pb-knox-mail-badge" data-state={enabled ? 'online' : 'offline'} aria-live="polite">
            {pluginLoading || toggleBusy ? <span className="pb-knox-mail-spinner" aria-hidden="true" /> : null}
            {stateLabel}
          </span>
        </div>
        {restartRequired ? (
          <p className="pb-knox-mail-restart" role="status" data-restart-required>{t('pluginRestartRequired')}</p>
        ) : null}
      </div>

      {enabled ? (
        <>
          <div className="pb-knox-mail-card" data-login-card>
            <div className="pb-knox-mail-row">
              <span className="pb-knox-mail-badge" data-state={loggedIn ? 'online' : 'offline'} aria-live="polite">
                {loading || busy ? <span className="pb-knox-mail-spinner" aria-hidden="true" /> : null}
                {busy ? t('loggingIn') : loginStateLabel}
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
                onClick={loadStatus}
              >
                {t('refreshButton')}
              </button>
            </div>
          </div>

          <div className="pb-knox-mail-card">
            <h3 className="pb-knox-mail-title">{t('toolsTitle')}</h3>
            <p className="pb-knox-mail-hint">{t('toolsList')}</p>
            <p className="pb-knox-mail-hint">{t('writeApprovalNote')}</p>
          </div>
        </>
      ) : (
        <div className="pb-knox-mail-card" data-plugin-disabled-card>
          <p className="pb-knox-mail-hint" role="note">{t('pluginDisabledHint')}</p>
        </div>
      )}

      <div className="pb-knox-mail-card">
        <p className="pb-knox-mail-hint" role="note">{t('securityNote')}</p>
      </div>

      {error !== '' ? <p className="pb-knox-mail-error" role="alert">{error}</p> : null}
    </section>
  )
}
