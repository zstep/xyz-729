import { describe, expect, it } from 'vitest'
import { PENGBAO_PRODUCT, pengbaoRelayUrl } from '../src/main/enterprise/config'

describe('pengbao relay configuration', () => {
  it('prefers a custom ws or wss relay url from the environment', () => {
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'wss://link.example/v1/link' }))
      .toBe('wss://link.example/v1/link')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: '  wss://link.example/v1/link  ' }))
      .toBe('wss://link.example/v1/link')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'ws://127.0.0.1:8787/v1/link' }))
      .toBe('ws://127.0.0.1:8787/v1/link')
  })

  it('returns an empty string when no relay is configured', () => {
    expect(pengbaoRelayUrl({})).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: '' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: '   ' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: undefined })).toBe('')
  })

  it('rejects non-websocket schemes, invalid urls and dsbot.app hosts', () => {
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'https://link.example/v1/link' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'http://link.example/v1/link' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'not a url' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'wss://' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'wss://relay.dsbot.app/v1/link' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'wss://a.dsbot.app/v1/link' })).toBe('')
    expect(pengbaoRelayUrl({ PENGBAO_RELAY_URL: 'wss://dsbot.app/v1/link' })).toBe('')
  })

  it('never ships a dsbot.app relay url as the product default', () => {
    expect(typeof PENGBAO_PRODUCT.relayUrl).toBe('string')
    expect(PENGBAO_PRODUCT.relayUrl).not.toContain('dsbot.app')
    expect(pengbaoRelayUrl({})).toBe('')
  })
})
