// PengBao addition (2026-12): read-only external IM channel status; see ds-bot/pengbao/README.md
import React from 'react'
import { resolveMessage } from './locales.js'

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function pickText(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

/**
 * Normalizes `state.im.connections` into a small read-only view. Only
 * id/platform/label/status are exposed (never tokens or group ids).
 */
export function externalChannelsOf(state = {}) {
  const connections = isObject(state) && isObject(state.im) ? state.im.connections : undefined
  if (!Array.isArray(connections)) return []
  const items = []
  for (const connection of connections) {
    if (!isObject(connection)) continue
    const platform = pickText(connection.platform, connection.kind, connection.id) || 'im'
    const status = pickText(connection.status, connection.state) || 'unknown'
    const label = pickText(connection.name, connection.label) || platform
    const id = pickText(connection.id) || platform
    items.push({
      id,
      platform,
      label,
      status,
      connected: status === 'connected' || status === 'online'
    })
  }
  return items
}

function statusKeyOf(item) {
  if (item.connected) return 'channels.statusConnected'
  if (item.status === 'unknown') return 'channels.statusUnknown'
  return 'channels.statusDisconnected'
}

/**
 * Read-only list of external IM channels known to the runtime. Renders
 * nothing when no channel is connected so the settings dialog stays quiet.
 */
export function ExternalChannelsSection({ state = {}, t } = {}) {
  const items = externalChannelsOf(state)
  if (items.length === 0) return null
  function tr(key, params) {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage('en', key, params)
  }
  return (
    <section
      className="dshBotsSection dshBotsChannels"
      data-dsh-bots="channels"
      data-settings-section="channels"
    >
      <div className="dshBotsSectionHead">
        <h4 className="dshBotsSectionTitle">{tr('channels.title')}</h4>
      </div>
      <ul className="dshBotsList">
        {items.map((item, index) => (
          <li
            key={`${item.id}-${index}`}
            className="dshBotsChannelsItem"
            data-channel-id={item.id}
            data-channel-platform={item.platform}
            data-channel-status={item.status}
            data-channel-connected={item.connected ? 'true' : 'false'}
          >
            <span className="dshBotsChannelsName">{item.label}</span>
            <span className="dshBotsCardMeta" data-channel-platform-label>{item.platform}</span>
            <span className="dshBotsBadge" data-channel-badge>{tr(statusKeyOf(item))}</span>
          </li>
        ))}
      </ul>
      <p className="dshBotsHint" data-channels-manage-hint>{tr('channels.manageHint')}</p>
    </section>
  )
}
