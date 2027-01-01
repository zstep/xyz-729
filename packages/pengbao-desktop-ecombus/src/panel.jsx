import React from 'react'

function EcombusIcon({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="33" height="33" rx="9" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11.5 18.2a6.5 6.5 0 1 1 6.5 6.5h-1.3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="22.8" cy="18.2" r="1.7" fill="currentColor" />
    </svg>
  )
}

function errorText(error, fallback) {
  if (error instanceof Error && typeof error.message === 'string' && error.message.trim() !== '') return error.message
  return fallback
}

function loginErrorText(error, t) {
  const code = error !== null && typeof error === 'object' ? error.code : undefined
  if (code === 'LOGIN_CANCELLED') return t('webLoginCancelled')
  if (code === 'LOGIN_WINDOW_CLOSED') return t('webLoginWindowClosed')
  if (code === 'LOGIN_TIMEOUT') return t('webLoginTimeout')
  if (code === 'LOGIN_FAILED') return t('webLoginFailed')
  if (code === 'LOGIN_ACCOUNT_UNAVAILABLE') return t('accountUnavailable')
  return errorText(error, t('webLoginFailedFallback'))
}

function Modal({ title, onClose, busy = false, labelledBy, children, closeLabel }) {
  const dialogRef = React.useRef(null)
  React.useEffect(() => {
    const node = dialogRef.current
    if (!node) return
    const focusable = node.querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])') ??
      node.querySelector('button:not([disabled]),a[href]')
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
      className="pb-ecombus-modal-backdrop"
      role="presentation"
      onClick={event => { if (!busy && event.target === event.currentTarget) onClose?.() }}
    >
      <div ref={dialogRef} tabIndex={-1} className="pb-ecombus-modal" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <div className="pb-ecombus-modal-head">
          <h3 id={labelledBy} className="pb-ecombus-modal-title">{title}</h3>
          <button type="button" className="pb-ecombus-modal-close" aria-label={closeLabel} disabled={busy} onClick={onClose}>×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function BindDialog({ api, t, onClose, onBound }) {
  const [token, setToken] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')
  const titleId = React.useId()
  const hintId = React.useId()

  async function submit(event) {
    event.preventDefault()
    if (submitting) return
    if (token.trim() === '') {
      setError(t('tokenRequired'))
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const state = await api.bind(token)
      onBound(state)
    } catch (cause) {
      setError(errorText(cause, t('bindFailed')))
      setSubmitting(false)
    }
  }

  return (
    <Modal title={t('connectTitle')} onClose={onClose} busy={submitting} labelledBy={titleId} closeLabel={t('close')}>
      <form className="pb-ecombus-form" onSubmit={submit}>
        <p id={hintId} className="pb-ecombus-hint">{t('connectHint')}</p>
        <div className="pb-ecombus-field">
          <label htmlFor={`${titleId}-token`}>{t('tokenLabel')}</label>
          <input
            id={`${titleId}-token`}
            className="pb-ecombus-input"
            type="password"
            name="accessToken"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t('tokenPlaceholder')}
            aria-describedby={hintId}
            aria-invalid={error !== '' ? true : undefined}
            disabled={submitting}
            value={token}
            onChange={event => { setToken(event.target.value) }}
          />
        </div>
        {error !== '' ? <div className="pb-ecombus-error" role="alert">{error}</div> : null}
        <div className="pb-ecombus-modal-actions">
          <button type="button" className="pb-ecombus-btn" disabled={submitting} onClick={onClose}>{t('cancel')}</button>
          <button type="submit" className="pb-ecombus-btn pb-ecombus-btn-primary" disabled={submitting || token.trim() === ''}>
            {submitting ? t('connecting') : t('connectAction')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function UnbindDialog({ api, t, onClose, onUnbound }) {
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')
  const titleId = React.useId()

  async function confirm() {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      const state = await api.unbind()
      onUnbound(state)
    } catch (cause) {
      setError(errorText(cause, t('unbindFailed')))
      setSubmitting(false)
    }
  }

  return (
    <Modal title={t('unbindTitle')} onClose={onClose} busy={submitting} labelledBy={titleId} closeLabel={t('close')}>
      <p className="pb-ecombus-hint">{t('unbindBody')}</p>
      {error !== '' ? <div className="pb-ecombus-error" role="alert">{error}</div> : null}
      <div className="pb-ecombus-modal-actions">
        <button type="button" className="pb-ecombus-btn" disabled={submitting} onClick={onClose}>{t('cancel')}</button>
        <button type="button" className="pb-ecombus-btn pb-ecombus-btn-danger" disabled={submitting} onClick={confirm}>
          {submitting ? t('unbinding') : t('unbindConfirm')}
        </button>
      </div>
    </Modal>
  )
}

function ShopList({ shops, t }) {
  if (!Array.isArray(shops) || shops.length === 0) return <>{t('shopsEmpty')}</>
  return (
    <span className="pb-ecombus-shops">
      {shops.map(shop => (shop.name ? `${shop.name}（${shop.id}）` : shop.id)).join('、')}
    </span>
  )
}

export function EcombusConnectorPanel({ api, t, provider = 'ecombus' }) {
  const [loading, setLoading] = React.useState(true)
  const [binding, setBinding] = React.useState(null)
  const [loadError, setLoadError] = React.useState('')
  const [action, setAction] = React.useState(null)
  const [loggingIn, setLoggingIn] = React.useState(false)
  const [actionError, setActionError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [modal, setModal] = React.useState(null)
  const aliveRef = React.useRef(true)

  React.useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const load = React.useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const state = await api.getBinding()
      if (!aliveRef.current) return
      setBinding(state)
      setLoading(false)
    } catch (cause) {
      if (!aliveRef.current) return
      setLoadError(errorText(cause, t('loadFailed')))
      setLoading(false)
    }
  }, [api, t])

  React.useEffect(() => { void load() }, [load])

  async function refresh() {
    if (action !== null) return
    setAction('refresh')
    setActionError('')
    setNotice('')
    try {
      const state = await api.refreshBinding()
      if (!aliveRef.current) return
      setBinding(state)
      setNotice(t('refreshedNotice'))
    } catch (cause) {
      if (!aliveRef.current) return
      setActionError(errorText(cause, t('refreshFailed')))
      // A failed refresh can still leave the server-side binding invalid;
      // reconcile the shown status without hiding the refresh failure.
      try {
        const latest = await api.getBinding()
        if (aliveRef.current) setBinding(latest)
      } catch {
        // Keep the last binding state and the refresh error.
      }
    } finally {
      if (aliveRef.current) setAction(null)
    }
  }

  async function startLogin() {
    if (loading || action !== null || loggingIn) return
    setLoggingIn(true)
    setActionError('')
    setNotice('')
    try {
      const state = await api.login()
      if (!aliveRef.current) return
      setBinding(state)
      setModal(null)
      setNotice(t('connectedNotice'))
    } catch (cause) {
      if (!aliveRef.current) return
      setActionError(loginErrorText(cause, t))
    } finally {
      if (aliveRef.current) setLoggingIn(false)
    }
  }

  async function cancelLogin() {
    if (!loggingIn) return
    try {
      await api.cancelLogin()
    } catch (cause) {
      if (aliveRef.current) setActionError(loginErrorText(cause, t))
    }
  }

  function onBound(state) {
    setBinding(state)
    setModal(null)
    setActionError('')
    setNotice(t('connectedNotice'))
  }

  function onUnbound(state) {
    setBinding(state)
    setModal(null)
    setActionError('')
    setNotice(t('unboundNotice'))
  }

  const phase = binding === null ? 'unbound' : binding.phase === 'bound' && binding.bound ? 'bound' : binding.phase === 'expired' ? 'expired' : 'unbound'
  const statusLabel = phase === 'bound' ? t('statusConnected') : phase === 'expired' ? t('statusExpired') : t('statusDisconnected')
  const badgeClass = phase === 'bound'
    ? 'pb-ecombus-badge pb-ecombus-badge-bound'
    : phase === 'expired' ? 'pb-ecombus-badge pb-ecombus-badge-expired' : 'pb-ecombus-badge'
  const busy = action !== null || loading || loggingIn

  return (
    <div className="pb-ecombus-page" data-connector-page={provider}>
      <div className="pb-ecombus-head">
        <span className="pb-ecombus-icon" aria-hidden="true"><EcombusIcon /></span>
        <div className="pb-ecombus-head-main">
          <h3 className="pb-ecombus-title">{t('title')}</h3>
          <p className="pb-ecombus-description">{t('description')}</p>
        </div>
      </div>

      <div className="pb-ecombus-card">
        {loading
          ? <p className="pb-ecombus-hint" aria-live="polite">{t('statusLoading')}</p>
          : null}
        {!loading && loadError !== ''
          ? (
            <div className="pb-ecombus-error" role="alert">
              <span>{loadError}</span>
              <button type="button" className="pb-ecombus-btn" onClick={() => { void load() }}>{t('retry')}</button>
            </div>
          )
          : null}
        {!loading && loadError === '' && binding !== null
          ? (
            <>
              <div className="pb-ecombus-status-row">
                <span className="pb-ecombus-status-text" aria-live="polite">{statusLabel}</span>
                <span className={badgeClass}>{statusLabel}</span>
              </div>
              {phase === 'bound'
                ? (
                  <>
                    <dl className="pb-ecombus-details">
                      {binding.ecombusUsername ? (
                        <div>
                          <dt>{t('boundAccount')}</dt>
                          <dd>{binding.ecombusUsername}</dd>
                        </div>
                      ) : null}
                      {binding.ecombusUserId ? (
                        <div>
                          <dt>{t('boundUserId')}</dt>
                          <dd>{binding.ecombusUserId}</dd>
                        </div>
                      ) : null}
                      {binding.orgName || binding.orgId ? (
                        <div>
                          <dt>{t('boundOrg')}</dt>
                          <dd>{binding.orgName && binding.orgId ? `${binding.orgName}（${binding.orgId}）` : (binding.orgName || binding.orgId)}</dd>
                        </div>
                      ) : null}
                      <div>
                        <dt>{t('boundShops')}</dt>
                        <dd><ShopList shops={binding.shops} t={t} /></dd>
                      </div>
                      {binding.updatedAt ? (
                        <div>
                          <dt>{t('updatedAt')}</dt>
                          <dd>{binding.updatedAt}</dd>
                        </div>
                      ) : null}
                      {binding.lastSyncedAt ? (
                        <div>
                          <dt>{t('lastSyncedAt')}</dt>
                          <dd>{binding.lastSyncedAt}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <div className="pb-ecombus-actions">
                      <button type="button" className="pb-ecombus-btn" disabled={busy} onClick={() => { void refresh() }}>
                        {action === 'refresh' ? t('refreshing') : t('refresh')}
                      </button>
                      <button type="button" className="pb-ecombus-btn" disabled={busy} onClick={() => { void startLogin() }}>
                        {loggingIn ? t('reconnecting') : t('reconnect')}
                      </button>
                      <button type="button" className="pb-ecombus-btn pb-ecombus-btn-danger" disabled={busy} onClick={() => { setModal('unbind') }}>
                        {t('unbind')}
                      </button>
                    </div>
                    {loggingIn
                      ? (
                        <>
                          <p className="pb-ecombus-hint" aria-live="polite">{t('webLoginWaiting')}</p>
                          <div className="pb-ecombus-actions">
                            <button type="button" className="pb-ecombus-btn" onClick={() => { void cancelLogin() }}>
                              {t('webLoginCancel')}
                            </button>
                          </div>
                        </>
                      )
                      : null}
                  </>
                )
                : (
                  <>
                    <p className="pb-ecombus-hint">{phase === 'expired' ? t('expiredHint') : t('disconnectedHint')}</p>
                    <p className="pb-ecombus-hint">{t('webLoginHint')}</p>
                    {loggingIn ? <p className="pb-ecombus-hint" aria-live="polite">{t('webLoginWaiting')}</p> : null}
                    <div className="pb-ecombus-actions">
                      <button type="button" className="pb-ecombus-btn pb-ecombus-btn-primary" disabled={busy} onClick={() => { void startLogin() }}>
                        {loggingIn ? t('connecting') : t('connect')}
                      </button>
                      {loggingIn
                        ? (
                          <button type="button" className="pb-ecombus-btn" onClick={() => { void cancelLogin() }}>
                            {t('webLoginCancel')}
                          </button>
                        )
                        : null}
                      <button type="button" className="pb-ecombus-btn" disabled={busy} onClick={() => { setModal('bind') }}>
                        {t('manualTokenAction')}
                      </button>
                    </div>
                  </>
                )}
              {actionError !== '' ? <div className="pb-ecombus-error" role="alert">{actionError}</div> : null}
              {notice !== '' ? <p className="pb-ecombus-notice" aria-live="polite">{notice}</p> : null}
            </>
          )
          : null}
      </div>

      {modal === 'bind'
        ? <BindDialog api={api} t={t} onClose={() => { setModal(null) }} onBound={onBound} />
        : null}
      {modal === 'unbind'
        ? <UnbindDialog api={api} t={t} onClose={() => { setModal(null) }} onUnbound={onUnbound} />
        : null}
    </div>
  )
}
