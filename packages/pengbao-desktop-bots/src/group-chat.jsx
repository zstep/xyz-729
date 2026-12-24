// PengBao addition (2026-12): group chat page (minimal shell; expanded in 3B-3).
import React from 'react'
import { roomTitle } from './group-model.js'

export function GroupChatPage({ room, bots, store, runtime, t, onBack }) {
  void store
  void runtime
  const botList = Array.isArray(bots) ? bots : []
  const title = roomTitle(room, id => {
    const bot = botList.find(candidate => candidate && candidate.id === id)
    return bot && typeof bot.name === 'string' ? bot.name : undefined
  }) || (room && typeof room.id === 'string' ? room.id : '')
  return (
    <section
      className="dshBotsGroupChat"
      data-dsh-bots="group-chat"
      data-room-id={room && typeof room.id === 'string' ? room.id : ''}
    >
      <header className="dshBotsGroupChatHead">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          data-action="group-back"
          onClick={() => onBack?.()}
        >
          {t('group.back')}
        </button>
        <h2 className="dshBotsTitle">{title}</h2>
      </header>
    </section>
  )
}