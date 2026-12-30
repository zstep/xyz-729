import React from 'react'

function PinIcon({ size = 15, filled = false }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} fillOpacity={filled ? 0.22 : undefined} stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 3h6l1 7 4 5H4l4-5z" />
      <path d="M12 15v7" />
    </svg>
  )
}

function KindIcon({ kind, size = 15 }) {
  if (kind === 'artifact') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" />
      </svg>
    )
  }
  if (kind === 'space') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5.5h16v13H4z" /><path d="M4 9h16" /><path d="M8 7h.01" /><path d="M11 7h.01" />
    </svg>
  )
}

function MenuIcon({ name, size = 15 }) {
  const paths = {
    open: ['M9 5l7 7-7 7'],
    chat: ['M4 5.5h16v10H9l-5 4z'],
    top: ['M12 20V6', 'M6 12l6-6 6 6'],
    unpin: ['M9 3h6l1 7 4 5H4l4-5z', 'M4 21 20 5']
  }[name] || ['M9 5l7 7-7 7']
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((path, index) => <path key={index} d={path} />)}
    </svg>
  )
}

const EMPTY_PIN_SNAPSHOT = { pins: [], collapsed: false }

function usePinSnapshot(pinStore) {
  const subscribe = React.useCallback(listener => {
    try { return pinStore?.subscribe ? pinStore.subscribe(listener) : () => {} } catch { return () => {} }
  }, [pinStore])
  const getSnapshot = React.useCallback(() => {
    try { return pinStore?.getSnapshot ? pinStore.getSnapshot() : EMPTY_PIN_SNAPSHOT } catch { return EMPTY_PIN_SNAPSHOT }
  }, [pinStore])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function SidebarPinnedGroup({ wide = true, pinStore, t, navigation, composerBridge }) {
  const snapshot = usePinSnapshot(pinStore)
  const [menuKey, setMenuKey] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const rootRef = React.useRef(null)

  React.useEffect(() => {
    if (pinStore && typeof pinStore.load === 'function') void pinStore.load()
  }, [pinStore])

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

  const pins = Array.isArray(snapshot.pins) ? snapshot.pins : []
  if (pins.length === 0) return null

  function openPin(pin) {
    setMenuKey('')
    if (pin.kind === 'artifact') navigation?.openArtifact?.(pin.target_id)
    else if (pin.kind === 'space') navigation?.openItems?.(pin.target_id)
    else navigation?.openItem?.(pin.target_id)
  }

  async function attachPin(pin) {
    setMenuKey('')
    try {
      const payload = pin.kind === 'artifact'
        ? { type: 'artifact', artifactId: pin.target_id, title: pin.title }
        : pin.kind === 'space'
          ? { type: 'set', id: pin.target_id, title: pin.title }
          : { type: 'item', itemId: pin.target_id, resourceId: pin.resource_id, title: pin.title }
      const result = await composerBridge?.attach?.([payload])
      setNotice(result?.queued ? t('pin_queued') : t('pin_added'))
      setTimeout(() => setNotice(''), 2500)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : t('error_generic'))
    }
  }

  async function setCollapsed(next) {
    if (pinStore && typeof pinStore.setCollapsed === 'function') await pinStore.setCollapsed(next)
  }

  return (
    <div ref={rootRef} className="pb-pin-group" data-pengbao-pinned="" data-wide={wide ? 'true' : 'false'}>
      <button
        type="button"
        className="pb-pin-head"
        aria-expanded={!snapshot.collapsed}
        aria-label={snapshot.collapsed ? t('pin_expand') : t('pin_collapse')}
        onClick={() => { void setCollapsed(!snapshot.collapsed) }}
      >
        <PinIcon size={14} filled />
        <span className="pb-pin-head-label">{t('nav_pinned')}</span>
        <span className="pb-pin-chevron" aria-hidden="true">{snapshot.collapsed ? '▸' : '▾'}</span>
      </button>
      {!snapshot.collapsed ? (
        <div className="pb-pin-list" role="list" aria-label={t('nav_pinned')}>
          {pins.map(pin => (
            <div key={pin.key} className="pb-pin-row" role="listitem" data-pin-key={pin.key}>
              <button
                type="button"
                className="pb-pin-open"
                title={`${pin.title}${pin.subtitle ? ` · ${pin.subtitle}` : ''}`}
                onClick={() => openPin(pin)}
              >
                <span className="pb-pin-glyph" aria-hidden="true"><KindIcon kind={pin.kind} /></span>
                <span className="pb-pin-title">{pin.title}</span>
              </button>
              <button
                type="button"
                className="pb-pin-more"
                aria-label={`${t('pin_menu')} · ${pin.title}`}
                aria-haspopup="menu"
                aria-expanded={menuKey === pin.key}
                onClick={() => setMenuKey(current => current === pin.key ? '' : pin.key)}
              >
                ⋯
              </button>
              {menuKey === pin.key ? (
                <div className="pb-pin-menu" role="menu" aria-label={`${t('pin_menu')} · ${pin.title}`}>
                  <button type="button" role="menuitem" onClick={() => openPin(pin)}><MenuIcon name="open" /> {t('pin_open')}</button>
                  <button type="button" role="menuitem" onClick={() => { void attachPin(pin) }}><MenuIcon name="chat" /> {t('pin_add_conversation')}</button>
                  <button type="button" role="menuitem" onClick={() => { setMenuKey(''); void pinStore?.moveTop?.(pin.key) }}><MenuIcon name="top" /> {t('pin_move_top')}</button>
                  <button type="button" role="menuitem" onClick={() => { setMenuKey(''); void pinStore?.unpin?.(pin.key) }}><MenuIcon name="unpin" /> {t('pin_unpin')}</button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {notice ? <div className="pb-pin-notice" role="status" aria-live="polite">{notice}</div> : null}
    </div>
  )
}

export default SidebarPinnedGroup
