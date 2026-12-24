import { describe, expect, it, vi } from 'vitest'
import {
  PHONE_MODES,
  browserPairingUrl,
  formatCountdown,
  pairingExpired,
  pairingSecondsLeft,
  phoneErrorText,
  phoneSetPayload,
  phoneStateOf
} from '../packages/pengbao-desktop-bots/src/phone-model.js'
import { BotRpcError, createBotRuntime } from '../packages/pengbao-desktop-bots/src/bot-runtime.js'
import { dictionaries, resolveMessage } from '../packages/pengbao-desktop-bots/src/locales.js'

function zhT(key, params) {
  return resolveMessage('zh', key, params)
}

describe('phone model', () => {
  it('exposes the three self-hosted modes without official', () => {
    expect(PHONE_MODES.map(mode => mode.id)).toEqual(['custom-relay', 'tailscale', 'ssh'])
    expect(PHONE_MODES.some(mode => mode.id === 'official')).toBe(false)
    for (const mode of PHONE_MODES) {
      expect(typeof mode.labelKey).toBe('string')
      expect(dictionaries.zh[mode.labelKey], `zh ${mode.labelKey}`).toBeTruthy()
      expect(dictionaries.en[mode.labelKey], `en ${mode.labelKey}`).toBeTruthy()
    }
    expect(PHONE_MODES.map(mode => mode.labelKey)).toEqual([
      'phone.mode.relay',
      'phone.mode.tailscale',
      'phone.mode.ssh'
    ])
  })

  it('normalizes mode, disabled, relay requirement, status, pairing and phones', () => {
    const official = phoneStateOf({
      mode: 'official',
      server: '',
      on: false,
      status: 'off',
      webSupported: true
    })
    expect(official.mode).toBe('custom-relay')
    expect(official.requiresRelayUrl).toBe(true)
    expect(official.canTurnOn).toBe(false)
    expect(official.status).toBe('off')
    expect(official.statusLabelKey).toBe('phone.status.off')
    expect(official.webSupported).toBe(true)
    expect(official.pairing).toBeNull()
    expect(official.phones).toEqual([])
    expect(official.disabled).toBe(false)
    expect(official.error).toBe('')
    expect(official.authRequired).toBe(false)

    const configured = phoneStateOf({
      mode: 'custom-relay',
      server: 'wss://relay.example/v1/link',
      customServer: 'wss://relay.example/v1/link',
      on: true,
      status: 'online',
      webSupported: true,
      error: 'waiting for relay',
      authRequired: true,
      pairing: {
        uri: 'dsbot://pair?code=abc',
        browserUri: 'dsbot://pair?code=abc&device=browser',
        expiresAt: 5000
      },
      phones: [
        { id: 'd1', name: '我的手机', pairedAt: 100, kind: 'phone', connected: true },
        { id: 'd2', name: '浏览器', connected: false, revoking: true },
        { name: 'missing id' }
      ]
    })
    expect(configured.mode).toBe('custom-relay')
    expect(configured.requiresRelayUrl).toBe(false)
    expect(configured.canTurnOn).toBe(true)
    expect(configured.status).toBe('online')
    expect(configured.statusLabelKey).toBe('phone.status.online')
    expect(configured.error).toBe('waiting for relay')
    expect(configured.authRequired).toBe(true)
    expect(configured.pairing).toEqual({
      uri: 'dsbot://pair?code=abc',
      browserUri: 'dsbot://pair?code=abc&device=browser',
      expiresAt: 5000
    })
    expect(configured.phones).toEqual([
      { id: 'd1', name: '我的手机', pairedAt: 100, kind: 'phone', connected: true, revoking: false },
      { id: 'd2', name: '浏览器', pairedAt: 0, kind: 'phone', connected: false, revoking: true }
    ])

    const disabled = phoneStateOf({ disabled: true, mode: 'off', server: '', status: 'off' })
    expect(disabled.disabled).toBe(true)
    expect(disabled.mode).toBe('custom-relay')
    expect(disabled.canTurnOn).toBe(false)
    expect(disabled.on).toBe(false)

    expect(phoneStateOf({ status: 'connecting' }).statusLabelKey).toBe('phone.status.connecting')
    expect(phoneStateOf({ status: 'offline', on: true }).statusLabelKey).toBe('phone.status.offline')
    expect(phoneStateOf({ status: 'bogus', on: true }).status).toBe('offline')
    expect(phoneStateOf({ status: 'bogus', on: false }).status).toBe('off')
    expect(phoneStateOf({ pairing: { uri: '' } }).pairing).toBeNull()
    expect(phoneStateOf({ pairing: null }).pairing).toBeNull()

    const tailscale = phoneStateOf({
      mode: 'tailscale',
      on: true,
      status: 'connecting',
      tailscale: { useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' },
      ssh: { managed: true, target: 'u@host', remotePort: 8787, publicUrl: '' }
    })
    expect(tailscale.mode).toBe('tailscale')
    expect(tailscale.requiresRelayUrl).toBe(false)
    expect(tailscale.canTurnOn).toBe(true)
    expect(tailscale.tailscale).toEqual({ useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' })
    expect(tailscale.ssh).toMatchObject({ managed: true, target: 'u@host', remotePort: 8787, publicUrl: '' })
  })

  it('builds the relay web pairing link from server and browserUri', () => {
    const browserUri = 'dsbot://pair?code=abc&device=browser'
    const encoded = encodeURIComponent(browserUri)
    expect(browserPairingUrl('wss://relay.example/v1/link', browserUri))
      .toBe(`https://relay.example/web/#pair=${encoded}`)
    expect(browserPairingUrl('wss://relay.example:8787/base/v1/link/', browserUri))
      .toBe(`https://relay.example:8787/base/web/#pair=${encoded}`)
    expect(browserPairingUrl('wss://relay.example', browserUri))
      .toBe(`https://relay.example/web/#pair=${encoded}`)
    expect(browserPairingUrl('ws://localhost:8787/v1/link', browserUri))
      .toBe(`http://localhost:8787/web/#pair=${encoded}`)
    expect(browserPairingUrl('https://relay.example/v1/link', browserUri)).toBe('')
    expect(browserPairingUrl('', browserUri)).toBe('')
    expect(browserPairingUrl('not a url', browserUri)).toBe('')
    expect(browserPairingUrl('wss://relay.example/v1/link', '')).toBe('')
  })

  it('computes pairing countdown, expiry and formatting', () => {
    const now = 1_000_000
    const pairing = { uri: 'dsbot://pair?code=abc', expiresAt: now + 120_000 }
    expect(pairingSecondsLeft(pairing, now)).toBe(120)
    expect(pairingSecondsLeft(pairing, now + 61_000)).toBe(59)
    expect(pairingSecondsLeft(pairing, now + 120_000)).toBe(0)
    expect(pairingSecondsLeft(pairing, now + 121_000)).toBe(0)
    expect(pairingSecondsLeft(null, now)).toBe(0)
    expect(pairingExpired(pairing, now)).toBe(false)
    expect(pairingExpired(pairing, now + 119_999)).toBe(false)
    expect(pairingExpired(pairing, now + 120_000)).toBe(true)
    expect(pairingExpired(pairing, now + 200_000)).toBe(true)
    expect(pairingExpired(null, now)).toBe(true)
    expect(formatCountdown(120)).toBe('2:00')
    expect(formatCountdown(59)).toBe('0:59')
    expect(formatCountdown(9)).toBe('0:09')
    expect(formatCountdown(0)).toBe('0:00')
    expect(formatCountdown(-5)).toBe('0:00')
  })

  it('builds minimal phone-set patches from changed fields only', () => {
    expect(phoneSetPayload({ on: true }, { on: false })).toEqual({ on: true })
    expect(phoneSetPayload({ on: false }, { on: false })).toEqual({})
    expect(phoneSetPayload(
      { on: true },
      { on: false, mode: 'custom-relay', server: 'wss://relay.example/v1/link' }
    )).toEqual({ on: true })

    expect(phoneSetPayload(
      { mode: 'custom-relay', server: 'wss://relay.example/v1/link' },
      { mode: 'custom-relay', server: '' }
    )).toEqual({ mode: 'custom-relay', server: 'wss://relay.example/v1/link' })
    expect(phoneSetPayload(
      { mode: 'custom-relay', server: 'wss://relay.example/v1/link' },
      { mode: 'custom-relay', server: 'wss://relay.example/v1/link' }
    )).toEqual({})

    expect(phoneSetPayload(
      {
        mode: 'tailscale',
        tailscale: { useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' }
      },
      { mode: 'custom-relay', server: 'wss://relay.example/v1/link' }
    )).toEqual({
      mode: 'tailscale',
      tailscale: { useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' }
    })
    expect(phoneSetPayload(
      {
        mode: 'tailscale',
        tailscale: { useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' }
      },
      {
        mode: 'tailscale',
        tailscale: { useServe: true, servePort: 8443, publicUrl: 'wss://ts.example/v1/link' }
      }
    )).toEqual({})
    expect(phoneSetPayload(
      {
        mode: 'ssh',
        ssh: { managed: true, target: 'u@host', remotePort: 8787, publicUrl: 'wss://ssh.example/v1/link' }
      },
      { mode: 'tailscale', tailscale: { useServe: true } }
    )).toEqual({
      mode: 'ssh',
      ssh: { managed: true, target: 'u@host', remotePort: 8787, publicUrl: 'wss://ssh.example/v1/link' }
    })
    expect(phoneSetPayload(
      { mode: 'official', server: 'wss://relay.example/v1/link' },
      { mode: 'custom-relay', server: 'wss://other.example/v1/link' }
    )).toEqual({ mode: 'custom-relay', server: 'wss://relay.example/v1/link' })
  })

  it('maps phone errors with server refusal messages and network failures', () => {
    expect(phoneErrorText(
      zhT,
      new BotRpcError('bot/refused', 'DS Bot Cloud Relay is not available in PengBao', 200)
    )).toBe('DS Bot Cloud Relay is not available in PengBao')
    expect(phoneErrorText(zhT, new BotRpcError('bot/refused', '', 200))).toBe(zhT('error.refused'))
    expect(phoneErrorText(zhT, new BotRpcError('bot/invalid', 'raw server text', 400))).toBe(zhT('error.invalid'))
    expect(phoneErrorText(zhT, new BotRpcError('bot/stale', 'raw server text', 409))).toBe(zhT('error.stale'))
    expect(phoneErrorText(zhT, new BotRpcError('bot/error', 'boom', 500))).toBe(zhT('error.failed'))
    expect(phoneErrorText(zhT, new BotRpcError('bot/error', 'fetch is unavailable', 0))).toBe(zhT('phone.error.network'))
    expect(phoneErrorText(zhT, new TypeError('Failed to fetch'))).toBe(zhT('phone.error.network'))
    expect(phoneErrorText(zhT, new Error('Failed to fetch'))).toBe(zhT('phone.error.network'))
  })
})

describe('phone runtime endpoints', () => {
  function createRuntimeRecorder() {
    const calls = []
    const fetchImpl = vi.fn(async (_url, init = {}) => {
      const body = init.body ? JSON.parse(init.body) : undefined
      calls.push(body)
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, value: { phone: true } })
      }
    })
    return { runtime: createBotRuntime({ fetchImpl }), calls }
  }

  it('posts phone endpoints with the expected payloads', async () => {
    const { runtime, calls } = createRuntimeRecorder()
    await runtime.phoneSet({ on: true })
    await runtime.phonePair()
    await runtime.phonePairCancel()
    await runtime.phoneRemove({ id: 'd1' })
    await runtime.phoneProbe()
    await runtime.phoneTest()
    await runtime.phoneTest('wss://relay.example/v1/link')
    expect(calls).toEqual([
      { endpoint: 'phone-set', payload: { on: true } },
      { endpoint: 'phone-pair', payload: {} },
      { endpoint: 'phone-pair-cancel', payload: {} },
      { endpoint: 'phone-remove', payload: { id: 'd1' } },
      { endpoint: 'phone-probe', payload: {} },
      { endpoint: 'phone-test', payload: {} },
      { endpoint: 'phone-test', payload: { server: 'wss://relay.example/v1/link' } }
    ])
  })
})
