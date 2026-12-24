// PengBao addition (2026-12): pure state helpers for the desktop phone remote panel.

import { errorMessage } from './locales.js'

export const PHONE_MODES = [
  { id: 'custom-relay', labelKey: 'phone.mode.relay' },
  { id: 'tailscale', labelKey: 'phone.mode.tailscale' },
  { id: 'ssh', labelKey: 'phone.mode.ssh' }
]

const STATUS_LABEL_KEYS = {
  online: 'phone.status.online',
  connecting: 'phone.status.connecting',
  offline: 'phone.status.offline',
  off: 'phone.status.off'
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textOf(value) {
  return typeof value === 'string' ? value : ''
}

function normalizeMode(raw) {
  if (raw === 'tailscale' || raw === 'ssh') return raw
  // PengBao never offers the official mode; legacy views that still report it
  // are shown (and saved) as a custom relay.
  return 'custom-relay'
}

function normalizePairing(raw) {
  if (!isObject(raw)) return null
  const uri = textOf(raw.uri)
  if (uri === '') return null
  const expiresAt = Number(raw.expiresAt)
  const browserUri = textOf(raw.browserUri)
  return {
    uri,
    ...(browserUri !== '' ? { browserUri } : {}),
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0
  }
}

function normalizePhones(raw) {
  const list = []
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!isObject(item)) continue
    const id = textOf(item.id)
    if (id === '') continue
    const pairedAt = Number(item.pairedAt)
    list.push({
      id,
      name: textOf(item.name),
      pairedAt: Number.isFinite(pairedAt) ? pairedAt : 0,
      kind: textOf(item.kind) || 'phone',
      connected: item.connected === true,
      revoking: item.revoking === true
    })
  }
  return list
}

function normalizeTailscale(raw) {
  const ts = isObject(raw) ? raw : {}
  const servePort = Number(ts.servePort)
  return {
    useServe: ts.useServe !== false,
    servePort: Number.isFinite(servePort) ? servePort : 8443,
    publicUrl: textOf(ts.publicUrl)
  }
}

function normalizeSsh(raw) {
  const cfg = isObject(raw) ? raw : {}
  const remotePort = Number(cfg.remotePort)
  return {
    managed: cfg.managed === true,
    target: textOf(cfg.target),
    remotePort: Number.isFinite(remotePort) ? remotePort : 8787,
    publicUrl: textOf(cfg.publicUrl)
  }
}

export function phoneStateOf(phone = {}) {
  const raw = isObject(phone) ? phone : {}
  const disabled = raw.disabled === true
  const mode = normalizeMode(raw.mode)
  const on = raw.on === true
  const status = Object.prototype.hasOwnProperty.call(STATUS_LABEL_KEYS, raw.status)
    ? raw.status
    : on ? 'offline' : 'off'
  const server = textOf(raw.server)
  const requiresRelayUrl = (mode === 'custom-relay' || mode === 'official') && server === ''
  return {
    disabled,
    mode,
    on,
    status,
    statusLabelKey: STATUS_LABEL_KEYS[status],
    server,
    customServer: textOf(raw.customServer),
    webSupported: raw.webSupported === true,
    error: textOf(raw.error),
    pairing: normalizePairing(raw.pairing),
    phones: normalizePhones(raw.phones),
    requiresRelayUrl,
    canTurnOn: !disabled && !requiresRelayUrl,
    tailscale: normalizeTailscale(raw.tailscale),
    ssh: normalizeSsh(raw.ssh),
    authRequired: raw.authRequired === true
  }
}

export function pairingExpired(pairing, now = Date.now()) {
  if (!isObject(pairing)) return true
  const expiresAt = Number(pairing.expiresAt)
  const current = Number(now)
  if (!Number.isFinite(expiresAt) || !Number.isFinite(current)) return true
  return expiresAt <= current
}

export function pairingSecondsLeft(pairing, now = Date.now()) {
  if (!isObject(pairing)) return 0
  const expiresAt = Number(pairing.expiresAt)
  const current = Number(now)
  if (!Number.isFinite(expiresAt) || !Number.isFinite(current)) return 0
  return Math.max(0, Math.ceil((expiresAt - current) / 1000))
}

export function formatCountdown(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const minutes = Math.floor(total / 60)
  const rest = String(total % 60).padStart(2, '0')
  return `${minutes}:${rest}`
}

function sameValue(left, right) {
  try {
    return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
  } catch {
    return false
  }
}

function tailscalePayload(raw) {
  const ts = isObject(raw) ? raw : {}
  const payload = {}
  if (ts.useServe !== undefined) payload.useServe = ts.useServe === true
  if (ts.servePort !== undefined) payload.servePort = ts.servePort
  if (ts.publicUrl !== undefined) payload.publicUrl = textOf(ts.publicUrl)
  return payload
}

function sshPayload(raw) {
  const cfg = isObject(raw) ? raw : {}
  const payload = {}
  if (cfg.managed !== undefined) payload.managed = cfg.managed === true
  if (cfg.target !== undefined) payload.target = textOf(cfg.target)
  if (cfg.remotePort !== undefined) payload.remotePort = cfg.remotePort
  if (cfg.publicUrl !== undefined) payload.publicUrl = textOf(cfg.publicUrl)
  return payload
}

export function phoneSetPayload(next = {}, prev = {}) {
  const n = isObject(next) ? next : {}
  const p = isObject(prev) ? prev : {}
  const patch = {}

  const prevOn = p.on === true
  if (n.on !== undefined && (n.on === true) !== prevOn) patch.on = n.on === true

  const prevMode = normalizeMode(p.mode)
  const nextMode = n.mode === undefined ? prevMode : normalizeMode(n.mode)
  const modeChanged = nextMode !== prevMode

  if (nextMode === 'custom-relay') {
    const prevServer = textOf(p.server) || textOf(p.customServer)
    const hasNextServer = n.server !== undefined
    const nextServer = hasNextServer ? textOf(n.server) : prevServer
    if (modeChanged || (hasNextServer && nextServer !== prevServer)) {
      patch.mode = 'custom-relay'
      patch.server = nextServer
    }
  } else if (nextMode === 'tailscale') {
    const hasNext = isObject(n.tailscale)
    const previous = tailscalePayload(p.tailscale)
    const candidate = hasNext ? tailscalePayload(n.tailscale) : previous
    if (modeChanged || (hasNext && !sameValue(candidate, previous))) {
      patch.mode = 'tailscale'
      if (hasNext) patch.tailscale = candidate
    }
  } else if (nextMode === 'ssh') {
    const hasNext = isObject(n.ssh)
    const previous = sshPayload(p.ssh)
    const candidate = hasNext ? sshPayload(n.ssh) : previous
    if (modeChanged || (hasNext && !sameValue(candidate, previous))) {
      patch.mode = 'ssh'
      if (hasNext) patch.ssh = candidate
    }
  }

  return patch
}

// Port of the web client's browserPairingUrl: the browser has no dsbot: handler,
// so the pairing URI is carried in the Relay web page fragment instead.
export function browserPairingUrl(server, browserUri) {
  const uri = textOf(browserUri).trim()
  if (uri === '') return ''
  let url
  try {
    url = new URL(textOf(server).trim())
  } catch {
    return ''
  }
  if (url.protocol !== 'ws:' && url.protocol !== 'wss:') return ''
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:'
  url.pathname = `${url.pathname.replace(/\/v1\/link\/?$/, '').replace(/\/+$/, '')}/web/`
  url.search = ''
  url.hash = `pair=${encodeURIComponent(uri)}`
  return url.href
}

export function phoneErrorText(t, error) {
  const code = isObject(error) && typeof error.code === 'string' ? error.code : ''
  const isRpc = code.startsWith('bot/') || (isObject(error) && error.name === 'BotRpcError')
  if (!isRpc) return t('phone.error.network')
  if (code === 'bot/refused') {
    const message = typeof error.message === 'string' ? error.message.trim() : ''
    if (message !== '' && message !== code && message !== 'bot/error') return message
    return errorMessage(t, error)
  }
  if (code === 'bot/error' && Number(error.status) === 0) return t('phone.error.network')
  return errorMessage(t, error)
}