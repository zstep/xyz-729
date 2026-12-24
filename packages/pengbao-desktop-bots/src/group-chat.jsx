// PengBao addition (2026-12): group chat page with message list, composer,
// @mention menu, local outbox and feed-driven refresh.
import React from 'react'
import {
  applyMention,
  loadRoomDraft,
  mentionCandidates,
  roomStatusOf,
  roomTitle,
  saveRoomDraft
} from './group-model.js'
import { errorMessage } from './locales.js'
import { RoomInfoDialog } from './room-info.jsx'

const ROOM_STATUS_KEYS = {
  approval: 'roomStatus.approval',
  needs_you: 'roomStatus.needs_you',
  running: 'roomStatus.running',
  waiting: 'roomStatus.waiting',
  idle: 'roomStatus.idle'
}

function botNameOf(bots, botId) {
  const list = Array.isArray(bots) ? bots : []
  const bot = list.find(candidate => candidate && typeof candidate === 'object' && candidate.id === botId)
  if (bot && typeof bot.name === 'string' && bot.name.trim() !== '') return bot.name.trim()
  return ''
}

function initialOf(name) {
  const text = typeof name === 'string' ? name.trim() : ''
  if (text === '') return '?'
  const first = Array.from(text)[0]
  return /^[a-z]$/i.test(first) ? first.toUpperCase() : first
}

function formatTime(value) {
  if (value === undefined || value === null || value === '') return ''
  const date = new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

function attachmentNames(item) {
  const names = []
  if (!item || typeof item !== 'object') return names
  for (const field of ['files', 'fileRefs', 'imageRefs']) {
    const raw = Array.isArray(item[field]) ? item[field] : []
    for (const file of raw) {
      if (typeof file === 'string' && file !== '') names.push(file)
      else if (file && typeof file === 'object' && typeof file.name === 'string' && file.name !== '') {
        names.push(file.name)
      }
    }
  }
  return names
}

// Message ids are per-session sequence numbers; across parts (sessions) the
// same seq can appear twice, so identity is the (sessionId, id) pair.
function itemKey(item) {
  if (!item || typeof item !== 'object') return ''
  if (item.outbox === true) {
    const requestId = item.requestId ?? item.id ?? ''
    return `outbox:${requestId}`
  }
  if (item.id === undefined || item.id === null) return ''
  const sessionId = typeof item.sessionId === 'string' ? item.sessionId : ''
  return `${sessionId}:${item.id}`
}

function dedupeByKey(items) {
  const seen = new Set()
  const out = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const key = itemKey(item)
    if (key !== '') {
      if (seen.has(key)) continue
      seen.add(key)
    }
    out.push(item)
  }
  return out
}

function makeRequestId() {
  try {
    const crypto = globalThis.crypto
    if (crypto && typeof crypto.randomUUID === 'function') {
      const id = crypto.randomUUID()
      if (typeof id === 'string' && id !== '') return id
    }
  } catch {
    // Fall back to a timestamp-based identifier.
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function mentionStateOf(value, caret) {
  const end = typeof caret === 'number' && caret >= 0 && caret <= value.length ? caret : value.length
  const before = value.slice(0, end)
  const match = /(^|\s)@([^\s@]*)$/.exec(before)
  if (match === null) return null
  const query = match[2]
  return { start: end - query.length - 1, end, query }
}

function MessageTime({ value }) {
  const text = formatTime(value)
  if (text === '') return null
  const date = new Date(typeof value === 'number' ? value : String(value))
  const iso = Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  return <time className="dshBotsMsgTime" dateTime={iso}>{text}</time>
}

function UserRow({ item, t, onRetry }) {
  const files = attachmentNames(item)
  const failed = item.failed === true
  const pending = item.pending === true
  const messageId = item.id !== undefined && item.id !== null ? String(item.id) : String(item.requestId ?? '')
  return (
    <li
      className="dshBotsMsgRow dshBotsMsgRowUser"
      data-msg-kind="user"
      data-msg-id={messageId}
      data-msg-key={itemKey(item)}
    >
      <div className="dshBotsMsgBubble dshBotsMsgBubbleUser">
        {typeof item.text === 'string' && item.text !== ''
          ? <div className="dshBotsMsgText">{item.text}</div>
          : null}
        {files.length > 0 ? (
          <div className="dshBotsMsgFiles">
            {files.map((name, index) => (
              <span key={`${name}-${index}`} className="dshBotsMsgFile" data-msg-file>{name}</span>
            ))}
          </div>
        ) : null}
        {failed ? (
          <div className="dshBotsMsgStatus">
            <span className="dshBotsMsgFailed">{t('group.sendFailed')}</span>
            {item.error ? <span className="dshBotsMsgError">{errorMessage(t, item.error)}</span> : null}
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="retry-send"
              onClick={() => { void Promise.resolve(onRetry?.(item)).catch(() => {}) }}
            >
              {t('group.resend')}
            </button>
          </div>
        ) : pending ? (
          <div className="dshBotsMsgStatus">
            <span className="dshBotsMsgSending">{t('group.sending')}</span>
          </div>
        ) : null}
      </div>
      <MessageTime value={item.time} />
    </li>
  )
}

function BotRow({ item, bots, t }) {
  const list = Array.isArray(bots) ? bots : []
  const bot = list.find(candidate => candidate && typeof candidate === 'object' && candidate.id === item.botId)
    ?? list.find(candidate => candidate && typeof candidate === 'object' && candidate.sessionId === item.botId)
  const botName = bot && typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name.trim() : ''
  const itemName = typeof item.name === 'string' && item.name.trim() !== '' ? item.name.trim() : ''
  const name = botName || itemName || t('group.unknownMember')
  const itemColor = typeof item.color === 'string' && item.color.trim() !== '' ? item.color.trim() : ''
  const botColor = bot && typeof bot.color === 'string' && bot.color.trim() !== '' ? bot.color.trim() : ''
  const color = itemColor || botColor || undefined
  const files = attachmentNames(item)
  const messageId = item.id !== undefined && item.id !== null ? String(item.id) : String(item.botId ?? '')
  return (
    <li
      className="dshBotsMsgRow dshBotsMsgRowBot"
      data-msg-kind="bot"
      data-msg-id={messageId}
      data-msg-key={itemKey(item)}
      data-bot-id={typeof item.botId === 'string' ? item.botId : ''}
      data-bot-name={name}
    >
      <span
        className="dshBotsMsgAvatar"
        style={color !== undefined ? { background: color } : undefined}
        aria-hidden="true"
      >
        {initialOf(name)}
      </span>
      <div className="dshBotsMsgBubble dshBotsMsgBubbleBot">
        <div className="dshBotsMsgMeta">
          <span className="dshBotsMsgName">{name}</span>
          <MessageTime value={item.time} />
        </div>
        {typeof item.text === 'string' && item.text !== ''
          ? <div className="dshBotsMsgText">{item.text}</div>
          : null}
        {files.length > 0 ? (
          <div className="dshBotsMsgFiles">
            {files.map((fileName, index) => (
              <span key={`${fileName}-${index}`} className="dshBotsMsgFile" data-msg-file>{fileName}</span>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  )
}

function EventRow({ item }) {
  const messageId = item.id !== undefined && item.id !== null ? String(item.id) : String(item.event ?? '')
  return (
    <li
      className="dshBotsMsgRow dshBotsMsgRowEvent"
      data-msg-kind="event"
      data-event={typeof item.event === 'string' ? item.event : ''}
      data-msg-id={messageId}
      data-msg-key={itemKey(item)}
    >
      {typeof item.text === 'string' && item.text !== ''
        ? <span className="dshBotsMsgEventText">{item.text}</span>
        : null}
    </li>
  )
}

export function RoomMessageList({ items, bots, t, onRetry }) {
  const list = Array.isArray(items) ? items.filter(item => item && typeof item === 'object') : []
  const serverRequestIds = new Set()
  for (const item of list) {
    if (item.outbox === true) continue
    if (typeof item.requestId === 'string' && item.requestId !== '') serverRequestIds.add(item.requestId)
  }
  const seenKeys = new Set()
  const rows = []
  for (const item of list) {
    if (item.outbox === true && typeof item.requestId === 'string' && serverRequestIds.has(item.requestId)) continue
    const key = itemKey(item)
    if (key !== '') {
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
    }
    rows.push(item)
  }
  return (
    <ul className="dshBotsRoomMessages" data-role="room-messages">
      {rows.map((item, index) => {
        const key = itemKey(item) !== ''
          ? itemKey(item)
          : `${item.kind ?? 'row'}-${item.requestId ?? index}`
        if (item.kind === 'user') return <UserRow key={key} item={item} t={t} onRetry={onRetry} />
        if (item.kind === 'event') return <EventRow key={key} item={item} />
        if (item.kind === 'bot') return <BotRow key={key} item={item} bots={bots} t={t} />
        return null
      })}
    </ul>
  )
}

export function RoomComposer({ room, bots, t, disabled, onSend, draftStorage, resetToken }) {
  const roomId = room && typeof room.id === 'string' ? room.id : ''
  const [text, setText] = React.useState(() => loadRoomDraft(draftStorage, roomId))
  const [mention, setMention] = React.useState(null)
  const [mentionIndex, setMentionIndex] = React.useState(0)
  const [sending, setSending] = React.useState(false)
  const textareaRef = React.useRef(null)
  const draftTimerRef = React.useRef(null)
  const pendingCaretRef = React.useRef(null)
  const roomIdRef = React.useRef(roomId)
  const draftStorageRef = React.useRef(draftStorage)
  const textRef = React.useRef(text)
  const initialToken = resetToken && typeof resetToken === 'object' ? resetToken.token : resetToken
  const lastResetRef = React.useRef(initialToken)

  textRef.current = text

  function flushPendingDraft() {
    if (draftTimerRef.current === null) return
    clearTimeout(draftTimerRef.current)
    draftTimerRef.current = null
    if (roomIdRef.current !== '') {
      saveRoomDraft(draftStorageRef.current, roomIdRef.current, textRef.current)
    }
  }

  React.useEffect(() => {
    roomIdRef.current = roomId
    draftStorageRef.current = draftStorage
    setText(loadRoomDraft(draftStorage, roomId))
    setMention(null)
    setMentionIndex(0)
    return () => {
      flushPendingDraft()
    }
  }, [roomId, draftStorage])

  React.useEffect(() => {
    if (resetToken === undefined || resetToken === null) return
    const token = typeof resetToken === 'object' ? resetToken.token : resetToken
    const sentText = resetToken && typeof resetToken === 'object' && typeof resetToken.text === 'string'
      ? resetToken.text.trim()
      : null
    if (lastResetRef.current === token) return
    lastResetRef.current = token
    if (sentText !== null && sentText !== '' && textRef.current.trim() !== sentText) return
    textRef.current = ''
    setText('')
    setMention(null)
    saveRoomDraft(draftStorage, roomId, '')
  }, [resetToken, draftStorage, roomId])

  React.useEffect(() => {
    if (pendingCaretRef.current === null || textareaRef.current === null) return
    const caret = pendingCaretRef.current
    pendingCaretRef.current = null
    try {
      textareaRef.current.setSelectionRange(caret, caret)
    } catch {
      // Selection updates are best-effort in non-browser hosts.
    }
  }, [text])

  function scheduleDraftSave(value) {
    if (draftTimerRef.current !== null) clearTimeout(draftTimerRef.current)
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null
      saveRoomDraft(draftStorageRef.current, roomIdRef.current, value)
    }, 200)
  }

  function handleChange(event) {
    const next = event.target.value
    const rawCaret = event.target.selectionStart
    const caret = typeof rawCaret === 'number' && rawCaret >= 0 && rawCaret <= next.length
      ? rawCaret
      : next.length
    textRef.current = next
    setText(next)
    setMention(mentionStateOf(next, caret))
    setMentionIndex(0)
    scheduleDraftSave(next)
  }

  function selectMention(bot) {
    const target = bot && typeof bot === 'object' ? bot : null
    if (target === null) return
    const name = typeof target.name === 'string' && target.name.trim() !== '' ? target.name.trim() : target.id
    if (typeof name !== 'string' || name === '') return
    const start = mention !== null && typeof mention.start === 'number'
      ? Math.max(0, Math.min(text.length, mention.start))
      : text.length
    const end = mention !== null && typeof mention.end === 'number'
      ? Math.max(start, Math.min(text.length, mention.end))
      : start
    const base = text.slice(0, start) + text.slice(end)
    const result = applyMention(base, start, name)
    pendingCaretRef.current = result.caret
    textRef.current = result.text
    setText(result.text)
    setMention(null)
    setMentionIndex(0)
    scheduleDraftSave(result.text)
  }

  async function submit() {
    const value = text.trim()
    if (value === '' || disabled === true || sending) return
    if (typeof onSend !== 'function') return
    saveRoomDraft(draftStorage, roomId, value)
    if (draftTimerRef.current !== null) {
      clearTimeout(draftTimerRef.current)
      draftTimerRef.current = null
    }
    const requestId = makeRequestId()
    setSending(true)
    try {
      await onSend({ text: value, requestId })
      textRef.current = ''
      setText('')
      setMention(null)
      saveRoomDraft(draftStorageRef.current, roomIdRef.current, '')
    } catch {
      // Keep the draft so the user can retry or edit the message.
    } finally {
      setSending(false)
    }
  }

  const candidates = mention !== null ? mentionCandidates(room, bots, mention.query) : []
  const showMentions = mention !== null && candidates.length > 0
  const activeMentionIndex = candidates.length > 0 ? Math.min(mentionIndex, candidates.length - 1) : 0
  const isDisabled = disabled === true || sending

  function handleKeyDown(event) {
    const native = event.nativeEvent
    const composing = event.isComposing === true
      || (native && native.isComposing === true)
      || (native && native.keyCode === 229)
    if (showMentions && !composing) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        setMentionIndex(index => (index + 1) % candidates.length)
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        setMentionIndex(index => (index - 1 + candidates.length) % candidates.length)
        return
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        selectMention(candidates[activeMentionIndex] ?? candidates[0])
        return
      }
    }
    if (event.key !== 'Enter' || event.shiftKey) return
    if (composing) return
    event.preventDefault()
    void submit()
  }

  return (
    <div className="dshBotsRoomComposer" data-role="room-composer-area">
      {showMentions ? (
        <div className="dshBotsMentionMenu" role="listbox" data-mention-menu aria-label={t('group.mentionLabel')}>
          {candidates.map((bot, index) => {
            const botName = typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name.trim() : bot.id
            return (
              <button
                key={bot.id}
                type="button"
                className="dshBotsMentionItem"
                role="option"
                aria-selected={index === activeMentionIndex}
                data-mention-id={bot.id}
                data-mention-active={index === activeMentionIndex ? 'true' : undefined}
                onClick={() => selectMention(bot)}
              >
                {botName}
              </button>
            )
          })}
        </div>
      ) : null}
      <div className="dshBotsRoomComposerRow">
        <textarea
          ref={textareaRef}
          className="dshBotsRoomComposerInput"
          data-role="room-composer"
          value={text}
          disabled={isDisabled}
          placeholder={t('group.composerPlaceholder')}
          aria-label={t('group.composerPlaceholder')}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnPrimary"
          data-action="room-send"
          disabled={isDisabled || text.trim() === ''}
          onClick={() => { void submit() }}
        >
          {t('group.send')}
        </button>
      </div>
    </div>
  )
}

export function GroupChatPage({
  room,
  bots,
  store,
  runtime,
  t,
  onBack,
  onOpenSettings,
  onOpenRoomBoard,
  now,
  draftStorage
}) {
  void now
  const roomId = room && typeof room.id === 'string' ? room.id : ''
  const botList = Array.isArray(bots) ? bots : []
  const title = roomTitle(room, id => {
    const name = botNameOf(botList, id)
    return name !== '' ? name : undefined
  }) || roomId

  const subscribeStore = React.useCallback(listener => {
    if (store && typeof store.subscribe === 'function') {
      const unsubscribe = store.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [store])
  const getStoreSnapshot = React.useCallback(() => {
    if (store && typeof store.getSnapshot === 'function') {
      try {
        const snapshot = store.getSnapshot()
        return snapshot && typeof snapshot === 'object' ? snapshot : null
      } catch {
        return null
      }
    }
    return null
  }, [store])
  const storeSnapshot = React.useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot)

  const state = storeSnapshot?.bots?.value ?? null
  const work = state && state.work && typeof state.work === 'object' ? state.work : {}
  const approvals = Array.isArray(work.approvals) ? work.approvals : []
  const inbox = state?.live?.inbox ?? state?.inbox ?? null
  const roomStatus = roomStatusOf(roomId, work, approvals, inbox)

  const [items, setItems] = React.useState([])
  const [cursor, setCursor] = React.useState(null)
  const [running, setRunning] = React.useState(false)
  const [speaking, setSpeaking] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState(null)
  const [loadMoreError, setLoadMoreError] = React.useState(null)
  const [loadingEarlier, setLoadingEarlier] = React.useState(false)
  const [outbox, setOutbox] = React.useState([])
  const [actionError, setActionError] = React.useState(null)
  const [resetToken, setResetToken] = React.useState({ token: 0, text: '' })
  const [infoOpen, setInfoOpen] = React.useState(false)
  const mountedRef = React.useRef(false)
  const refreshTimerRef = React.useRef(null)

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
    }
  }, [])

  const applyHead = React.useCallback((page, updateCursor) => {
    const incoming = Array.isArray(page?.items) ? page.items.filter(item => item && typeof item === 'object') : []
    const incomingKeys = new Set(incoming.map(item => itemKey(item)).filter(key => key !== ''))
    setItems(prev => {
      const older = prev.filter(item => {
        const key = itemKey(item)
        return key === '' || !incomingKeys.has(key)
      })
      return dedupeByKey([...older, ...incoming])
    })
    if (updateCursor) {
      setCursor(page && page.cursor !== undefined && page.cursor !== null ? page.cursor : null)
    }
    if (page && Object.prototype.hasOwnProperty.call(page, 'running')) setRunning(page.running === true)
    if (page && Object.prototype.hasOwnProperty.call(page, 'speaking')) {
      setSpeaking(typeof page.speaking === 'string' && page.speaking !== '' ? page.speaking : null)
    }
  }, [])

  const refreshHead = React.useCallback(async () => {
    if (!runtime || typeof runtime.roomChat !== 'function') return
    try {
      const page = await runtime.roomChat({ roomId })
      if (!mountedRef.current) return
      applyHead(page, false)
      setLoadError(null)
    } catch (error) {
      if (!mountedRef.current) return
      setLoadError(error)
    }
  }, [runtime, roomId, applyHead])

  React.useEffect(() => {
    setItems([])
    setCursor(null)
    setRunning(false)
    setSpeaking(null)
    setOutbox([])
    setLoadError(null)
    setLoadMoreError(null)
    setActionError(null)
    if (!runtime || typeof runtime.roomChat !== 'function') {
      setLoading(false)
      return undefined
    }
    let cancelled = false
    setLoading(true)
    Promise.resolve()
      .then(() => runtime.roomChat({ roomId }))
      .then(page => {
        if (cancelled || !mountedRef.current) return
        applyHead(page, true)
        setLoadError(null)
        setLoading(false)
      })
      .catch(error => {
        if (cancelled || !mountedRef.current) return
        setLoadError(error)
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [runtime, roomId, applyHead])

  const scheduleRefresh = React.useCallback(() => {
    if (refreshTimerRef.current !== null) clearTimeout(refreshTimerRef.current)
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null
      if (!mountedRef.current) return
      void refreshHead()
    }, 200)
  }, [refreshHead])

  React.useEffect(() => {
    if (!store || typeof store.onFeedEvent !== 'function') return undefined
    const unsubscribe = store.onFeedEvent((event, data) => {
      if (!mountedRef.current) return
      if (event !== 'room' && event !== 'live' && event !== 'revision') return
      if (data && typeof data === 'object' && typeof data.roomId === 'string' && data.roomId !== roomId) return
      scheduleRefresh()
    })
    return () => {
      if (refreshTimerRef.current !== null) {
        clearTimeout(refreshTimerRef.current)
        refreshTimerRef.current = null
      }
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [store, roomId, scheduleRefresh])

  const reloadInitial = React.useCallback(async () => {
    if (!runtime || typeof runtime.roomChat !== 'function') return
    setLoading(true)
    setLoadError(null)
    try {
      const page = await runtime.roomChat({ roomId })
      if (!mountedRef.current) return
      applyHead(page, true)
    } catch (error) {
      if (!mountedRef.current) return
      setLoadError(error)
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [runtime, roomId, applyHead])

  const loadEarlier = React.useCallback(async () => {
    if (loadingEarlier || cursor === null || cursor === undefined || cursor === '') return
    if (!runtime || typeof runtime.roomChat !== 'function') return
    setLoadingEarlier(true)
    setLoadMoreError(null)
    try {
      const page = await runtime.roomChat({ roomId, cursor })
      if (!mountedRef.current) return
      const incoming = Array.isArray(page?.items) ? page.items.filter(item => item && typeof item === 'object') : []
      setItems(prev => dedupeByKey([...incoming, ...prev]))
      setCursor(page && page.cursor !== undefined && page.cursor !== null && page.cursor !== '' ? page.cursor : null)
      if (page && Object.prototype.hasOwnProperty.call(page, 'running')) setRunning(page.running === true)
      if (page && Object.prototype.hasOwnProperty.call(page, 'speaking')) {
        setSpeaking(typeof page.speaking === 'string' && page.speaking !== '' ? page.speaking : null)
      }
    } catch (error) {
      if (!mountedRef.current) return
      setLoadMoreError(error)
    } finally {
      if (mountedRef.current) setLoadingEarlier(false)
    }
  }, [loadingEarlier, cursor, runtime, roomId])

  const sendMessage = React.useCallback(async ({ text, requestId }) => {
    setOutbox(prev => {
      const exists = prev.some(item => item.requestId === requestId)
      if (exists) {
        return prev.map(item => item.requestId === requestId
          ? { ...item, pending: true, failed: false, error: undefined }
          : item)
      }
      return [...prev, { id: requestId, kind: 'user', pending: true, text, requestId, outbox: true, time: Date.now() }]
    })
    try {
      if (!runtime || typeof runtime.send !== 'function') {
        throw new Error('send is unavailable')
      }
      await runtime.send({ sessionId: room?.sessionId, text, requestId })
    } catch (error) {
      setOutbox(prev => prev.map(item => item.requestId === requestId
        ? { ...item, pending: true, failed: true, error }
        : item))
      throw error
    }
    setOutbox(prev => prev.filter(item => item.requestId !== requestId))
    if (mountedRef.current) {
      setResetToken(prev => ({ token: prev.token + 1, text }))
      await refreshHead()
    }
  }, [runtime, room?.sessionId, roomId, refreshHead])

  const retrySend = React.useCallback(item => {
    const requestId = typeof item?.requestId === 'string' && item.requestId !== ''
      ? item.requestId
      : (typeof item?.id === 'string' && item.id !== '' ? item.id : '')
    const text = typeof item?.text === 'string' ? item.text : ''
    if (requestId === '' || text.trim() === '') return Promise.resolve()
    return sendMessage({ text, requestId }).catch(() => {})
  }, [sendMessage])

  const workEntries = Array.isArray(work?.rooms?.[roomId])
    ? work.rooms[roomId].filter(entry => entry && typeof entry === 'object')
    : []
  const speakingId = typeof speaking === 'string' && speaking !== ''
    ? speaking
    : (workEntries[0] && typeof workEntries[0].botId === 'string' && workEntries[0].botId !== ''
        ? workEntries[0].botId
        : null)
  const progressEntry = speakingId !== null
    ? (workEntries.find(entry => entry.botId === speakingId) ?? workEntries[0] ?? null)
    : null
  const progressDetail = progressEntry
    ? (typeof progressEntry.tool === 'string' && progressEntry.tool !== ''
        ? progressEntry.tool
        : typeof progressEntry.said === 'string' && progressEntry.said !== ''
          ? progressEntry.said
          : '')
    : ''
  const isRunning = running === true || workEntries.length > 0 || speakingId !== null
  const speakingName = speakingId !== null
    ? (botNameOf(botList, speakingId) || t('group.unknownMember'))
    : ''
  const adminName = room && typeof room.admin === 'string' && room.admin !== ''
    ? (botNameOf(botList, room.admin) || t('group.unknownMember'))
    : ''
  const memberCount = room && Array.isArray(room.members) ? room.members.length : 0
  const modeLabel = room && room.mode === 'everyone' ? t('group.modeEveryone') : t('group.modeAdmin')
  const statusLabel = t(ROOM_STATUS_KEYS[roomStatus] ?? ROOM_STATUS_KEYS.idle)

  const displayItems = React.useMemo(() => {
    const serverRequestIds = new Set()
    for (const item of items) {
      if (!item || item.outbox === true) continue
      if (typeof item.requestId === 'string' && item.requestId !== '') serverRequestIds.add(item.requestId)
    }
    const pending = outbox.filter(item => !serverRequestIds.has(item.requestId))
    return [...items, ...pending]
  }, [items, outbox])

  async function stopRoom() {
    if (!runtime || typeof runtime.stopRoomWork !== 'function') return
    try {
      await runtime.stopRoomWork(roomId)
      if (mountedRef.current) setActionError(null)
    } catch (error) {
      if (mountedRef.current) setActionError(error)
    }
  }

  async function stopMember(botId) {
    if (!runtime || typeof runtime.stopMemberWork !== 'function') return
    try {
      await runtime.stopMemberWork({ roomId, botId })
      if (mountedRef.current) setActionError(null)
    } catch (error) {
      if (mountedRef.current) setActionError(error)
    }
  }

  let body
  if (loading && displayItems.length === 0) {
    body = <div className="dshBotsLoading">{t('common.loading')}</div>
  } else if (loadError && items.length === 0 && displayItems.length === 0) {
    body = (
      <div className="dshBotsEmpty">
        <p className="dshBotsError" role="alert">{errorMessage(t, loadError)}</p>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          data-action="retry-load"
          onClick={() => { void reloadInitial() }}
        >
          {t('common.retry')}
        </button>
      </div>
    )
  } else {
    body = (
      <React.Fragment>
        {loadError ? (
          <div className="dshBotsRow">
            <p className="dshBotsError" role="alert">{errorMessage(t, loadError)}</p>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="retry-load"
              onClick={() => { void reloadInitial() }}
            >
              {t('common.retry')}
            </button>
          </div>
        ) : null}
        {cursor !== null && cursor !== undefined && cursor !== '' ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall dshBotsLoadEarlier"
            data-action="load-earlier"
            disabled={loadingEarlier}
            onClick={() => { void loadEarlier() }}
          >
            {t('group.loadEarlier')}
          </button>
        ) : null}
        {loadMoreError ? <p className="dshBotsError" role="alert">{errorMessage(t, loadMoreError)}</p> : null}
        {displayItems.length === 0 ? (
          <div className="dshBotsEmpty">{t('group.empty')}</div>
        ) : (
          <RoomMessageList items={displayItems} bots={botList} t={t} onRetry={retrySend} />
        )}
      </React.Fragment>
    )
  }

  return (
    <section
      className="dshBotsGroupChat"
      data-dsh-bots="group-chat"
      data-room-id={roomId}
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
        <span className="dshBotsAvatar dshBotsGroupChatAvatar" aria-hidden="true">
          <span>{initialOf(title)}</span>
        </span>
        <h2 className="dshBotsTitle">{title}</h2>
        <span className="dshBotsGroupMeta" data-room-members={memberCount}>
          {t('group.members', { count: memberCount })}
        </span>
        {adminName !== '' ? (
          <span className="dshBotsGroupMeta" data-room-admin={room?.admin ?? ''}>
            {t('group.adminName', { name: adminName })}
          </span>
        ) : null}
        <span className="dshBotsBadge dshBotsRoomBadge" data-room-mode={room?.mode === 'everyone' ? 'everyone' : 'admin'}>
          {modeLabel}
        </span>
        <span
          className={`dshBotsBadge dshBotsRoomStatusBadge dshBotsRoomStatus_${roomStatus}`}
          data-room-status={roomStatus}
        >
          {statusLabel}
        </span>
        {speakingId !== null ? (
          <span className="dshBotsGroupProgress" data-room-progress={speakingId}>
            {t('group.replying', { name: speakingName })}
            {progressDetail !== '' ? ` · ${progressDetail}` : ''}
          </span>
        ) : null}
        <div className="dshBotsGroupChatActions">
          {isRunning ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
              data-action="stop-room"
              onClick={() => { void stopRoom() }}
            >
              {t('group.stopRoom')}
            </button>
          ) : null}
          {isRunning && speakingId !== null ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
              data-action="stop-member"
              data-bot-id={speakingId}
              onClick={() => { void stopMember(speakingId) }}
            >
              {t('group.stopMember', { name: speakingName })}
            </button>
          ) : null}
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="room-info"
            onClick={() => setInfoOpen(true)}
          >
            {t('group.info')}
          </button>
          {typeof onOpenSettings === 'function' ? (
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="room-settings"
              onClick={() => onOpenSettings(room)}
            >
              {t('group.settings')}
            </button>
          ) : null}
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="room-board"
            onClick={() => onOpenRoomBoard?.(room)}
          >
            {t('group.board')}
          </button>
        </div>
      </header>
      {actionError ? <p className="dshBotsError" role="alert">{errorMessage(t, actionError)}</p> : null}
      <div className="dshBotsGroupChatBody">
        {body}
      </div>
      <RoomComposer
        room={room}
        bots={botList}
        t={t}
        disabled={false}
        onSend={sendMessage}
        draftStorage={draftStorage}
        resetToken={resetToken}
      />
      {infoOpen ? (
        <RoomInfoDialog
          room={room}
          bots={botList}
          runtime={runtime}
          store={store}
          t={t}
          now={now}
          onClose={() => setInfoOpen(false)}
        />
      ) : null}
    </section>
  )
}