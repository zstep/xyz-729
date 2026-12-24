// PengBao addition (2026-12): desktop phone remote panel (pairing QR, paired
// devices, connection mode and relay test).

import React from 'react'
import {
  PHONE_MODES,
  browserPairingUrl,
  formatCountdown,
  pairingExpired,
  pairingSecondsLeft,
  phoneErrorText,
  phoneSetPayload,
  phoneStateOf
} from './phone-model.js'
import { resolveMessage } from './locales.js'

const EMPTY_SNAPSHOT = Object.freeze({})

function translatorOf(t) {
  if (typeof t === 'function') return t
  return (key, params) => resolveMessage('zh', key, params)
}

function subscribeStore(store, listener) {
  if (!store || typeof store.subscribe !== 'function') return () => {}
  try {
    const unsubscribe = store.subscribe(listener)
    return typeof unsubscribe === 'function' ? unsubscribe : () => {}
  } catch {
    return () => {}
  }
}

function readSnapshot(store) {
  try {
    const snapshot = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null
    return snapshot && typeof snapshot === 'object' ? snapshot : EMPTY_SNAPSHOT
  } catch {
    return EMPTY_SNAPSHOT
  }
}

function readNow(now) {
  if (typeof now === 'function') {
    const value = Number(now())
    if (Number.isFinite(value)) return value
  }
  if (typeof now === 'number' && Number.isFinite(now)) return now
  return Date.now()
}

function svgDataUrl(svg) {
  const text = typeof svg === 'string' ? svg : ''
  let base64 = ''
  const btoaImpl = typeof globalThis.btoa === 'function' ? globalThis.btoa.bind(globalThis) : null
  if (btoaImpl !== null && text !== '') {
    const bytes = new TextEncoder().encode(text)
    let binary = ''
    const chunk = 0x8000
    for (let index = 0; index < bytes.length; index += chunk) {
      binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
    }
    base64 = btoaImpl(binary)
  }
  return `data:image/svg+xml;base64,${base64}`
}

async function copyText(text) {
  try {
    const nav = typeof globalThis.navigator !== 'undefined'
      ? globalThis.navigator
      : globalThis.window && globalThis.window.navigator
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(String(text ?? ''))
      return true
    }
  } catch {
    // Fall through to the visible copy failure hint.
  }
  return false
}

function relayValueOf(phone) {
  if (phone.customServer !== '') return phone.customServer
  return phone.mode === 'custom-relay' ? phone.server : ''
}

function portValue(raw) {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return ''
  const number = Number(trimmed)
  return Number.isInteger(number) ? number : trimmed
}

export function PhoneGlyph({ size = 18, active = false }) {
  const classes = ['dshBotsNavIcon', active ? 'dshBotsNavIconActive' : '']
    .filter(Boolean)
    .join(' ')
  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 2 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      data-variant="phone"
    >
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M10.5 5.5h3" />
      <circle cx="12" cy="18.2" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function PhoneRemotePanel({ store, runtime, api, t: tProp, now }) {
  const t = translatorOf(tProp)
  const subscribe = React.useCallback(listener => subscribeStore(store, listener), [store])
  const getSnapshot = React.useCallback(() => readSnapshot(store), [store])
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  const botsBucket = snapshot.bots && typeof snapshot.bots === 'object' ? snapshot.bots : null
  const state = botsBucket && botsBucket.value && typeof botsBucket.value === 'object' ? botsBucket.value : EMPTY_SNAPSHOT
  const phone = phoneStateOf(state.phone ?? (state.live && typeof state.live === 'object' ? state.live.phone : undefined))

  const [, setTick] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [pairing, setPairing] = React.useState(null)
  const [pairingServer, setPairingServer] = React.useState('')
  const [qrSrc, setQrSrc] = React.useState('')
  const [pairingError, setPairingError] = React.useState('')
  const [copyNotice, setCopyNotice] = React.useState('')
  const [testResult, setTestResult] = React.useState(null)
  const [confirmId, setConfirmId] = React.useState(null)

  const [relayDraft, setRelayDraft] = React.useState(() => relayValueOf(phone))
  const [tailscaleDraft, setTailscaleDraft] = React.useState(() => ({
    useServe: phone.tailscale.useServe !== false,
    servePort: phone.tailscale.servePort ?? '',
    publicUrl: phone.tailscale.publicUrl ?? ''
  }))
  const [sshDraft, setSshDraft] = React.useState(() => ({
    managed: phone.ssh.managed === true,
    target: phone.ssh.target ?? '',
    remotePort: phone.ssh.remotePort ?? '',
    publicUrl: phone.ssh.publicUrl ?? ''
  }))

  React.useEffect(() => {
    setRelayDraft(relayValueOf(phone))
  }, [phone.customServer, phone.server, phone.mode])

  React.useEffect(() => {
    setTailscaleDraft({
      useServe: phone.tailscale.useServe !== false,
      servePort: phone.tailscale.servePort ?? '',
      publicUrl: phone.tailscale.publicUrl ?? ''
    })
  }, [phone.tailscale.useServe, phone.tailscale.servePort, phone.tailscale.publicUrl])

  React.useEffect(() => {
    setSshDraft({
      managed: phone.ssh.managed === true,
      target: phone.ssh.target ?? '',
      remotePort: phone.ssh.remotePort ?? '',
      publicUrl: phone.ssh.publicUrl ?? ''
    })
  }, [phone.ssh.managed, phone.ssh.target, phone.ssh.remotePort, phone.ssh.publicUrl])

  const currentNow = readNow(now)
  const expired = pairing !== null && pairingExpired(pairing, currentNow)

  React.useEffect(() => {
    if (pairing === null || expired) return undefined
    const timer = setInterval(() => {
      setTick(value => value + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [pairing, expired])

  const refresh = React.useCallback(async () => {
    if (store && typeof store.refreshBots === 'function') {
      try {
        await store.refreshBots()
      } catch {
        // The visible phone state stays what the host last returned.
      }
    }
  }, [store])

  const runAction = React.useCallback(async task => {
    setError('')
    setBusy(true)
    try {
      await task()
    } catch (failure) {
      setError(phoneErrorText(t, failure))
    } finally {
      setBusy(false)
    }
  }, [t])

  const handleToggle = React.useCallback(() => runAction(async () => {
    const nextOn = !phone.on
    await runtime.phoneSet({ on: nextOn })
    if (!nextOn) {
      setPairing(null)
      setPairingServer('')
      setQrSrc('')
    }
    await refresh()
  }), [runAction, runtime, phone.on, refresh])

  const handleSaveRelay = React.useCallback(() => runAction(async () => {
    const server = relayDraft.trim()
    await runtime.phoneSet({ mode: 'custom-relay', server })
    await refresh()
  }), [runAction, runtime, relayDraft, refresh])

  const handleTest = React.useCallback(async () => {
    setError('')
    setTestResult(null)
    const target = relayDraft.trim()
    setBusy(true)
    try {
      const result = await runtime.phoneTest(target === '' ? undefined : target)
      if (result && result.ok === true) {
        const latency = Number(result.latencyMs)
        const message = Number.isFinite(latency) && latency > 0
          ? t('phone.testOkLatency', { ms: latency })
          : t('phone.testOk')
        setTestResult({ ok: true, message })
      } else {
        const message = result && typeof result.error === 'string' && result.error.trim() !== ''
          ? result.error.trim()
          : t('phone.testFailed')
        setTestResult({ ok: false, message })
      }
    } catch (failure) {
      setTestResult({ ok: false, message: phoneErrorText(t, failure) })
    } finally {
      setBusy(false)
    }
  }, [runtime, relayDraft, t])

  const handleMode = React.useCallback(mode => runAction(async () => {
    if (mode === phone.mode) return
    const next = { mode }
    if (mode === 'custom-relay') next.server = relayDraft.trim()
    if (mode === 'tailscale') {
      next.tailscale = {
        useServe: tailscaleDraft.useServe === true,
        servePort: portValue(tailscaleDraft.servePort),
        publicUrl: String(tailscaleDraft.publicUrl ?? '').trim()
      }
    }
    if (mode === 'ssh') {
      next.ssh = {
        managed: sshDraft.managed === true,
        target: String(sshDraft.target ?? '').trim(),
        remotePort: portValue(sshDraft.remotePort),
        publicUrl: String(sshDraft.publicUrl ?? '').trim()
      }
    }
    const patch = phoneSetPayload(next, phone)
    await runtime.phoneSet(patch)
    await refresh()
  }), [runAction, runtime, phone, relayDraft, tailscaleDraft, sshDraft, refresh])

  const handleSaveTailscale = React.useCallback(() => runAction(async () => {
    await runtime.phoneSet({
      mode: 'tailscale',
      tailscale: {
        useServe: tailscaleDraft.useServe === true,
        servePort: portValue(tailscaleDraft.servePort),
        publicUrl: String(tailscaleDraft.publicUrl ?? '').trim()
      }
    })
    await refresh()
  }), [runAction, runtime, tailscaleDraft, refresh])

  const handleSaveSsh = React.useCallback(() => runAction(async () => {
    await runtime.phoneSet({
      mode: 'ssh',
      ssh: {
        managed: sshDraft.managed === true,
        target: String(sshDraft.target ?? '').trim(),
        remotePort: portValue(sshDraft.remotePort),
        publicUrl: String(sshDraft.publicUrl ?? '').trim()
      }
    })
    await refresh()
  }), [runAction, runtime, sshDraft, refresh])

  const handlePair = React.useCallback(async () => {
    setError('')
    setPairingError('')
    setCopyNotice('')
    setBusy(true)
    try {
      const view = await runtime.phonePair()
      const parsed = phoneStateOf(view && typeof view === 'object' ? view : {})
      setPairing(parsed.pairing)
      setPairingServer(parsed.server || phone.server || relayDraft.trim())
      setQrSrc('')
      if (parsed.pairing !== null && api && typeof api.qr === 'function') {
        try {
          const rendered = await api.qr(parsed.pairing.uri)
          setQrSrc(svgDataUrl(rendered && typeof rendered.svg === 'string' ? rendered.svg : ''))
        } catch (failure) {
          setPairingError(phoneErrorText(t, failure))
        }
      }
      await refresh()
    } catch (failure) {
      setPairingError(phoneErrorText(t, failure))
    } finally {
      setBusy(false)
    }
  }, [runtime, api, refresh, t, phone.server, relayDraft])

  const handleCancelPair = React.useCallback(async () => {
    setError('')
    setPairingError('')
    setCopyNotice('')
    setBusy(true)
    try {
      await runtime.phonePairCancel()
      setPairing(null)
      setPairingServer('')
      setQrSrc('')
      await refresh()
    } catch (failure) {
      setError(phoneErrorText(t, failure))
    } finally {
      setBusy(false)
    }
  }, [runtime, refresh, t])

  const handleCopy = React.useCallback(async value => {
    const ok = await copyText(value)
    setCopyNotice(ok ? t('phone.copied') : t('phone.copyFailed'))
  }, [t])

  const handleRemove = React.useCallback(id => runAction(async () => {
    await runtime.phoneRemove({ id })
    setConfirmId(null)
    await refresh()
  }), [runAction, runtime, refresh])

  if (phone.disabled) {
    return (
      <section className="dshBotsPage dshBotsPhone" data-dsh-bots="phone">
        <header className="dshBotsPhoneHead">
          <h2 className="dshBotsTitle">{t('phone.title')}</h2>
        </header>
        <div className="dshBotsCard dshBotsPhoneDisabled" data-phone-disabled>
          <p className="dshBotsHint">{t('phone.disabled')}</p>
        </div>
      </section>
    )
  }

  const toggleDisabled = busy || (phone.requiresRelayUrl && !phone.on)
  const canPair = phone.on && phone.status === 'online' && !phone.requiresRelayUrl
  const pairDisabled = busy || !canPair
  const pairHint = !phone.on
    ? t('phone.pairNeedOn')
    : phone.requiresRelayUrl
      ? t('phone.needRelay')
      : phone.status !== 'online'
        ? t('phone.pairNeedOnline')
        : ''
  const statusKey = phone.requiresRelayUrl ? 'phone.status.unconfigured' : phone.statusLabelKey
  const browserLink = pairing !== null && pairing.browserUri
    ? (browserPairingUrl(pairingServer || phone.server || relayDraft.trim(), pairing.browserUri) || pairing.browserUri)
    : ''
  const statusValue = phone.requiresRelayUrl ? 'unconfigured' : phone.status

  return (
    <section className="dshBotsPage dshBotsPhone" data-dsh-bots="phone">
      <header className="dshBotsPhoneHead">
        <h2 className="dshBotsTitle">{t('phone.title')}</h2>
        <span className="dshBotsBadge dshBotsPhoneStatus" data-phone-status={statusValue}>
          {t(statusKey)}
        </span>
      </header>
      <p className="dshBotsPhoneNote" data-phone-note>{t('phone.securityNote', { host: 'dsbot.app' })}</p>
      {phone.authRequired ? (
        <p className="dshBotsHint" data-phone-auth-required>{t('phone.authRequired')}</p>
      ) : null}
      {phone.error !== '' ? (
        <p className="dshBotsError" role="alert" data-phone-host-error>{phone.error}</p>
      ) : null}
      {error !== '' ? (
        <p className="dshBotsError" role="alert" data-phone-error>{error}</p>
      ) : null}

      <div className="dshBotsCard dshBotsPhoneSection" data-phone-section="toggle">
        <div className="dshBotsPhoneRow">
          <button
            type="button"
            role="switch"
            aria-checked={phone.on ? 'true' : 'false'}
            className="dshBotsBtn dshBotsBtnPrimary"
            data-action="phone-toggle"
            disabled={toggleDisabled}
            onClick={() => { void handleToggle() }}
          >
            {t('phone.toggle')}
          </button>
          <span className="dshBotsHint" data-phone-toggle-state>
            {phone.on ? t('phone.toggleOn') : t('phone.toggleOff')}
          </span>
        </div>
        {phone.requiresRelayUrl ? (
          <React.Fragment>
            <p className="dshBotsHint" data-phone-need-relay>{t('phone.needRelay')}</p>
            <p className="dshBotsHint" data-phone-need-relay-admin>{t('phone.needRelayAdmin')}</p>
          </React.Fragment>
        ) : null}
      </div>

      <div className="dshBotsCard dshBotsPhoneSection" data-phone-section="mode">
        <h3 className="dshBotsSectionTitle">{t('phone.sectionMode')}</h3>
        <div className="dshBotsPhoneModes">
          {PHONE_MODES.map(mode => (
            <button
              key={mode.id}
              type="button"
              className="dshBotsPhoneModeBtn"
              data-action={`phone-mode-${mode.id}`}
              aria-pressed={phone.mode === mode.id ? 'true' : 'false'}
              disabled={busy}
              onClick={() => { void handleMode(mode.id) }}
            >
              {t(mode.labelKey)}
            </button>
          ))}
        </div>
        {phone.mode === 'custom-relay' ? (
          <React.Fragment>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-relay">{t('phone.relayUrl')}</label>
              <input
                id="dsh-bots-phone-relay"
                data-role="phone-relay-input"
                type="url"
                value={relayDraft}
                placeholder={t('phone.relayPlaceholder')}
                onChange={event => setRelayDraft(event.target.value)}
              />
            </div>
            <div className="dshBotsPhoneRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary"
                data-action="phone-save-relay"
                disabled={busy}
                onClick={() => { void handleSaveRelay() }}
              >
                {t('common.save')}
              </button>
              <button
                type="button"
                className="dshBotsBtn"
                data-action="phone-test"
                disabled={busy}
                onClick={() => { void handleTest() }}
              >
                {t('phone.testConnection')}
              </button>
            </div>
            {testResult !== null ? (
              <p
                className={testResult.ok ? 'dshBotsHint' : 'dshBotsError'}
                role={testResult.ok ? undefined : 'alert'}
                data-phone-test-result={testResult.ok ? 'ok' : 'error'}
              >
                {testResult.message}
              </p>
            ) : null}
          </React.Fragment>
        ) : null}
        {phone.mode === 'tailscale' ? (
          <React.Fragment>
            <div className="dshBotsField">
              <label className="dshBotsBoardCheck">
                <input
                  type="checkbox"
                  data-role="phone-tailscale-use-serve"
                  checked={tailscaleDraft.useServe}
                  onChange={event => setTailscaleDraft(prev => ({ ...prev, useServe: event.target.checked }))}
                />
                <span>{t('phone.tailscaleServe')}</span>
              </label>
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-tailscale-port">{t('phone.servePort')}</label>
              <input
                id="dsh-bots-phone-tailscale-port"
                data-role="phone-tailscale-port"
                type="number"
                min="1"
                max="65535"
                value={tailscaleDraft.servePort}
                onChange={event => setTailscaleDraft(prev => ({ ...prev, servePort: event.target.value }))}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-tailscale-url">{t('phone.publicUrl')}</label>
              <input
                id="dsh-bots-phone-tailscale-url"
                data-role="phone-tailscale-public-url"
                type="url"
                value={tailscaleDraft.publicUrl}
                placeholder={t('phone.relayPlaceholder')}
                onChange={event => setTailscaleDraft(prev => ({ ...prev, publicUrl: event.target.value }))}
              />
            </div>
            <div className="dshBotsPhoneRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary"
                data-action="phone-save-tailscale"
                disabled={busy}
                onClick={() => { void handleSaveTailscale() }}
              >
                {t('common.save')}
              </button>
            </div>
          </React.Fragment>
        ) : null}
        {phone.mode === 'ssh' ? (
          <React.Fragment>
            <div className="dshBotsField">
              <label className="dshBotsBoardCheck">
                <input
                  type="checkbox"
                  data-role="phone-ssh-managed"
                  checked={sshDraft.managed}
                  onChange={event => setSshDraft(prev => ({ ...prev, managed: event.target.checked }))}
                />
                <span>{t('phone.sshManaged')}</span>
              </label>
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-ssh-target">{t('phone.sshTarget')}</label>
              <input
                id="dsh-bots-phone-ssh-target"
                data-role="phone-ssh-target"
                type="text"
                value={sshDraft.target}
                placeholder={t('phone.sshTargetPlaceholder')}
                onChange={event => setSshDraft(prev => ({ ...prev, target: event.target.value }))}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-ssh-port">{t('phone.remotePort')}</label>
              <input
                id="dsh-bots-phone-ssh-port"
                data-role="phone-ssh-remote-port"
                type="number"
                min="1024"
                max="65535"
                value={sshDraft.remotePort}
                onChange={event => setSshDraft(prev => ({ ...prev, remotePort: event.target.value }))}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-phone-ssh-url">{t('phone.publicUrl')}</label>
              <input
                id="dsh-bots-phone-ssh-url"
                data-role="phone-ssh-public-url"
                type="url"
                value={sshDraft.publicUrl}
                placeholder={t('phone.relayPlaceholder')}
                onChange={event => setSshDraft(prev => ({ ...prev, publicUrl: event.target.value }))}
              />
            </div>
            <div className="dshBotsPhoneRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary"
                data-action="phone-save-ssh"
                disabled={busy}
                onClick={() => { void handleSaveSsh() }}
              >
                {t('common.save')}
              </button>
            </div>
          </React.Fragment>
        ) : null}
      </div>

      <div className="dshBotsCard dshBotsPhoneSection" data-phone-section="pair">
        <h3 className="dshBotsSectionTitle">{t('phone.sectionPair')}</h3>
        {pairing === null || expired ? (
          <div className="dshBotsPhoneRow">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-action="phone-pair"
              disabled={pairDisabled}
              onClick={() => { void handlePair() }}
            >
              {expired ? t('phone.regeneratePair') : t('phone.showPair')}
            </button>
            {pairDisabled && pairHint !== '' ? (
              <span className="dshBotsHint" data-phone-pair-hint>{pairHint}</span>
            ) : null}
          </div>
        ) : null}
        {pairing !== null ? (
          <div className="dshBotsPhonePair" data-phone-pairing>
            {expired ? (
              <p className="dshBotsHint" data-phone-pair-expired>{t('phone.pairExpired')}</p>
            ) : (
              <React.Fragment>
                {qrSrc !== '' ? (
                  <img
                    className="dshBotsPhoneQr"
                    data-role="pair-qr"
                    src={qrSrc}
                    alt={t('phone.pairQrAlt')}
                    width={220}
                    height={220}
                  />
                ) : null}
                <p className="dshBotsPhoneCountdown" data-role="pair-countdown">
                  {formatCountdown(pairingSecondsLeft(pairing, currentNow))}
                </p>
              </React.Fragment>
            )}
            {pairingError !== '' ? (
              <p className="dshBotsError" role="alert" data-phone-pair-error>{pairingError}</p>
            ) : null}
            <div className="dshBotsPhoneRow">
              <button
                type="button"
                className="dshBotsBtn"
                data-action="phone-copy-uri"
                disabled={expired}
                onClick={() => { void handleCopy(pairing.uri) }}
              >
                {t('phone.copyUri')}
              </button>
              {browserLink !== '' ? (
                <button
                  type="button"
                  className="dshBotsBtn"
                  data-action="phone-copy-browser"
                  disabled={expired}
                  onClick={() => { void handleCopy(browserLink) }}
                >
                  {t('phone.copyBrowser')}
                </button>
              ) : null}
              {browserLink !== '' && !expired ? (
                <a
                  className="dshBotsBtn dshBotsPhoneLink"
                  data-action="phone-open-browser"
                  href={browserLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('phone.openBrowser')}
                </a>
              ) : null}
              <button
                type="button"
                className="dshBotsBtn"
                data-action="phone-pair-cancel"
                disabled={busy}
                onClick={() => { void handleCancelPair() }}
              >
                {t('phone.cancelPair')}
              </button>
            </div>
            {browserLink !== '' && !expired ? (
              <p className="dshBotsHint" data-phone-browser-hint>{t('phone.browserHint')}</p>
            ) : null}
            {copyNotice !== '' ? (
              <p className="dshBotsHint" data-phone-copy-notice>{copyNotice}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="dshBotsCard dshBotsPhoneSection" data-phone-section="devices">
        <h3 className="dshBotsSectionTitle">{t('phone.sectionDevices')}</h3>
        {phone.phones.length === 0 ? (
          <p className="dshBotsHint" data-phone-empty>{t('phone.empty')}</p>
        ) : (
          <ul className="dshBotsList" data-phone-list>
            {phone.phones.map(device => (
              <li key={device.id} className="dshBotsListItem" data-phone-device={device.id}>
                <div className="dshBotsPhoneDeviceMain">
                  <span className="dshBotsPhoneDeviceName">
                    {device.name !== '' ? device.name : t('phone.unnamed')}
                  </span>
                  {device.kind !== '' ? <span className="dshBotsBadge">{device.kind}</span> : null}
                  <span className="dshBotsBadge">
                    {device.connected ? t('phone.connected') : t('phone.disconnected')}
                  </span>
                  {device.revoking ? (
                    <span className="dshBotsBadge" data-phone-revoking>{t('phone.revoking')}</span>
                  ) : null}
                </div>
                {confirmId === device.id ? (
                  <div className="dshBotsPhoneRow">
                    <span className="dshBotsHint">{t('phone.removeConfirm')}</span>
                    <button
                      type="button"
                      className="dshBotsBtn"
                      data-action="phone-remove-confirm"
                      disabled={busy}
                      onClick={() => { void handleRemove(device.id) }}
                    >
                      {t('phone.removeConfirmAction')}
                    </button>
                    <button
                      type="button"
                      className="dshBotsBtn"
                      data-action="phone-remove-cancel"
                      disabled={busy}
                      onClick={() => setConfirmId(null)}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="dshBotsBtn"
                    data-action="phone-remove"
                    disabled={busy}
                    onClick={() => setConfirmId(device.id)}
                  >
                    {t('phone.remove')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}