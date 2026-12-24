import React from 'react'

function useMode(service) {
  const subscribe = React.useCallback(listener => {
    try {
      const off = service?.subscribe?.(listener)
      return typeof off === 'function' ? off : () => {}
    } catch {
      return () => {}
    }
  }, [service])
  const getSnapshot = React.useCallback(() => {
    try {
      const value = service?.getMode?.()
      return value === 'bot' || value === 'imagegen' ? value : 'session'
    } catch {
      return 'session'
    }
  }, [service])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useImagegenAvailable(bridge) {
  const subscribe = React.useCallback(listener => {
    try {
      const off = bridge?.subscribe?.(listener)
      return typeof off === 'function' ? off : () => {}
    } catch {
      return () => {}
    }
  }, [bridge])
  const getSnapshot = React.useCallback(() => {
    try {
      return bridge?.getSnapshot?.() === true
    } catch {
      return false
    }
  }, [bridge])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useLocaleSignal(locale) {
  const subscribe = React.useCallback(listener => {
    try {
      const off = locale?.subscribe?.(listener)
      return typeof off === 'function' ? off : () => {}
    } catch {
      return () => {}
    }
  }, [locale])
  const getSnapshot = React.useCallback(() => {
    try {
      const snapshot = locale?.getSnapshot?.()
      if (typeof snapshot === 'string') return snapshot
      if (snapshot && typeof snapshot === 'object') return `${snapshot.active ?? ''}:${snapshot.revision ?? ''}`
    } catch {
      // Ignore locale snapshot failures.
    }
    return ''
  }, [locale])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function ModeIcon({ kind }) {
  if (kind === 'imagegen') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
        <circle cx="5.6" cy="5.8" r="1" />
        <path d="M2.5 12.5l3.6-3.4 2.4 2.2 3-3 2 2.4" />
      </svg>
    )
  }
  if (kind === 'bot') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4.5" width="10" height="8" rx="2" />
        <path d="M8 2.5v2" />
        <circle cx="6" cy="8.5" r="0.8" fill="currentColor" stroke="none" />
        <circle cx="10" cy="8.5" r="0.8" fill="currentColor" stroke="none" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3h11v8H7l-3 2.4V11H2.5z" />
    </svg>
  )
}

/**
 * HOC occupant for `sidebar.session.action`: renders the unified
 * 会话 / 生图 / Bot segment control and forwards the host's children (the DSH
 * new-session button) into the slot-children container. Bot mode hides the
 * forwarded children with CSS so the imagegen plugin's host button can stay
 * mounted without remount warnings.
 */
export function ModeSwitcher(props) {
  const { wide, children, service, bridge, translate, t, locale } = props ?? {}
  const mode = useMode(service)
  const imagegenAvailable = useImagegenAvailable(bridge)
  const localeSignal = useLocaleSignal(locale)
  void localeSignal
  const isWide = wide !== false
  const showImagegen = imagegenAvailable || mode === 'imagegen'

  const tr = React.useCallback((key, params) => {
    for (const candidate of [translate, t]) {
      if (typeof candidate !== 'function') continue
      try {
        const value = candidate(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the next translator or the key itself.
      }
    }
    return key
  }, [translate, t])

  const select = React.useCallback(kind => {
    try {
      if (kind === 'bot') service?.enterBot?.()
      else if (kind === 'imagegen') service?.enterImagegen?.()
      else service?.enterSession?.()
    } catch {
      // Mode switching must never throw from a click handler.
    }
  }, [service])

  const tabs = [
    { key: 'session', label: tr('mode.session') },
    ...(showImagegen ? [{ key: 'imagegen', label: tr('mode.imagegen') }] : []),
    { key: 'bot', label: tr('mode.bot') }
  ]

  return (
    <div
      className="pb-mode-row"
      data-pengbao-mode-row=""
      data-pb-mode-row=""
      data-mode={mode}
      data-pb-mode-wide={isWide ? 'true' : 'false'}
    >
      <div
        className="pb-mode-tabs pb-mode-switch"
        role="tablist"
        aria-label={tr('mode.switch')}
      >
        {tabs.map(tab => {
          const selected = mode === tab.key
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              className="pb-mode-tab"
              data-pb-mode-tab={tab.key}
              aria-selected={selected}
              aria-label={tab.label}
              title={isWide ? undefined : tab.label}
              onClick={() => select(tab.key)}
            >
              <span className="pb-mode-glyph" aria-hidden="true">
                <ModeIcon kind={tab.key} />
              </span>
              <span className="pb-mode-text">{tab.label}</span>
            </button>
          )
        })}
      </div>
      <div className="pb-mode-children" data-slot-children="sidebar.session.action">
        {children}
      </div>
    </div>
  )
}

export default ModeSwitcher
