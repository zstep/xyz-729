// PengBao addition (2026-12): group info dialog with member directory, group
// memory panel and group working folder.
import React from 'react'
import { botCollabStatus } from './collab-model.js'
import { roomTitle } from './group-model.js'
import { errorMessage, resolveMessage } from './locales.js'
import { BotSchedulesSection } from './schedule-panel.jsx'

const TABS = [
  { id: 'members', labelKey: 'room.tabMembers' },
  { id: 'memory', labelKey: 'room.tabMemory' },
  { id: 'directory', labelKey: 'room.tabDirectory' },
  { id: 'schedules', labelKey: 'room.tabSchedules' }
]

const STATUS_KEY_BY_STATE = {
  approval: 'roomStatus.approval',
  needs_you: 'roomStatus.needs_you',
  running: 'roomStatus.running',
  waiting: 'roomStatus.waiting',
  idle: 'roomStatus.idle'
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : ''
}

function displayText(value) {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function botListOf(bots) {
  const list = []
  const seen = new Set()
  for (const bot of Array.isArray(bots) ? bots : []) {
    if (!isObject(bot)) continue
    const id = nonEmptyString(bot.id)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    list.push(bot)
  }
  return list
}

function botNameOf(botList, botId) {
  const match = botList.find(bot => bot.id === botId)
  return match !== undefined ? nonEmptyString(match.name) : ''
}

function formatTime(value) {
  if (value === undefined || value === null || value === '') return ''
  const date = new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

function statusLabel(t, state) {
  const key = STATUS_KEY_BY_STATE[state] ?? STATUS_KEY_BY_STATE.idle
  return t(key)
}

function groupEntries(entries) {
  const groups = []
  const index = new Map()
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!isObject(entry)) continue
    const text = typeof entry.text === 'string' ? entry.text : ''
    if (text.trim() === '') continue
    const topic = nonEmptyString(entry.topic)
    let group = index.get(topic)
    if (group === undefined) {
      group = { topic, entries: [] }
      index.set(topic, group)
      groups.push(group)
    }
    group.entries.push({ ...entry, text })
  }
  return groups
}

function metaLine(entry) {
  const parts = []
  for (const value of [entry.by, entry.added, entry.source]) {
    const text = displayText(value)
    if (text !== '' && !parts.includes(text)) parts.push(text)
  }
  return parts.join(' · ')
}

function useEscapeClose(onClose) {
  React.useEffect(() => {
    if (typeof onClose !== 'function') return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    if (!doc || typeof doc.addEventListener !== 'function') return undefined
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc')) {
        if (typeof event.preventDefault === 'function') {
          try {
            event.preventDefault()
          } catch {
            // Ignore synthetic events.
          }
        }
        onClose()
      }
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => {
      doc.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose])
}

function MemberBadges({ bot, botId, adminId, t }) {
  return (
    <React.Fragment>
      {bot && bot.main === true ? (
        <span className="dshBotsBadge dshBotsRoomInfoBadge" data-member-badge="main">{t('group.mainBadge')}</span>
      ) : null}
      {botId === adminId ? (
        <span className="dshBotsBadge dshBotsRoomInfoBadge" data-member-badge="admin">{t('group.adminBadge')}</span>
      ) : null}
    </React.Fragment>
  )
}

function MemberRow({ botId, bot, adminId, status, role, t }) {
  const name = bot !== undefined ? (nonEmptyString(bot.name) || botId) : botId
  const roleText = role !== undefined ? role : (bot !== undefined ? nonEmptyString(bot.role) : '')
  return (
    <li
      className="dshBotsRoomInfoMember"
      data-member-id={botId}
      data-member-status={status ? status.state : 'idle'}
    >
      <span className="dshBotsRoomInfoMemberName">{name}</span>
      <MemberBadges bot={bot} botId={botId} adminId={adminId} t={t} />
      {roleText !== '' ? (
        <span className="dshBotsRoomInfoMemberRole">{roleText}</span>
      ) : null}
      {status ? (
        <span className="dshBotsRoomInfoMemberStatus">{statusLabel(t, status.state)}</span>
      ) : null}
    </li>
  )
}

export function RoomInfoDialog({ room, bots, runtime, t, onClose, now, store }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const base = isObject(room) ? room : {}
  const roomId = nonEmptyString(base.id)
  const botList = botListOf(bots)
  const adminId = nonEmptyString(base.admin)
  const title = roomTitle(base, id => {
    const name = botNameOf(botList, id)
    return name !== '' ? name : undefined
  }) || roomId
  const notice = nonEmptyString(base.notice)
  const workDir = nonEmptyString(base.workDir)
  const mode = base.mode === 'everyone' ? 'everyone' : 'admin'
  const createdAtText = formatTime(base.createdAt)
  const members = []
  const seenMembers = new Set()
  for (const raw of Array.isArray(base.members) ? base.members : []) {
    const id = nonEmptyString(raw)
    if (id === '' || seenMembers.has(id)) continue
    seenMembers.add(id)
    members.push(id)
  }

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
  const stateValue = storeSnapshot?.bots?.value && isObject(storeSnapshot.bots.value)
    ? storeSnapshot.bots.value
    : {}
  const work = isObject(stateValue.work) ? stateValue.work : {}
  const approvals = Array.isArray(work.approvals) ? work.approvals : []
  const inbox = stateValue.live?.inbox ?? stateValue.inbox ?? null
  const works = Array.isArray(storeSnapshot?.works?.items)
    ? storeSnapshot.works.items
    : (Array.isArray(stateValue.works?.items) ? stateValue.works.items : [])
  const collabState = { work, approvals, inbox, works, bots: botList }

  const [tab, setTab] = React.useState('members')
  const [view, setView] = React.useState(null)
  const [loading, setLoading] = React.useState(false)
  const [loadError, setLoadError] = React.useState(null)
  const [actionError, setActionError] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const [addText, setAddText] = React.useState('')
  const [askText, setAskText] = React.useState('')
  const [askNotice, setAskNotice] = React.useState(false)
  const mountedRef = React.useRef(false)

  useEscapeClose(onClose)

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadMemory = React.useCallback(async () => {
    if (roomId === '' || !runtime || typeof runtime.memoryView !== 'function') return
    setLoading(true)
    setLoadError(null)
    try {
      const next = await runtime.memoryView({ roomId })
      if (!mountedRef.current) return
      setView(isObject(next) ? next : null)
    } catch (error) {
      if (!mountedRef.current) return
      setLoadError(error)
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [runtime, roomId])

  React.useEffect(() => {
    setView(null)
    setLoadError(null)
    setActionError(null)
    setAskNotice(false)
    setAddText('')
    setAskText('')
    void loadMemory()
  }, [loadMemory])

  async function handleAdd() {
    const text = addText.trim()
    if (text === '' || busy) return
    if (!runtime || typeof runtime.memoryAdd !== 'function') return
    setBusy(true)
    setActionError(null)
    try {
      const next = await runtime.memoryAdd({ roomId, text })
      if (!mountedRef.current) return
      if (isObject(next)) setView(next)
      setAddText('')
    } catch (error) {
      if (mountedRef.current) setActionError(error)
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  async function handleForget(entry) {
    if (busy) return
    if (!runtime || typeof runtime.memoryForget !== 'function') return
    const topic = nonEmptyString(entry.topic)
    setBusy(true)
    setActionError(null)
    try {
      const next = await runtime.memoryForget({
        roomId,
        text: entry.text,
        ...(topic !== '' ? { topic } : {})
      })
      if (!mountedRef.current) return
      if (isObject(next)) setView(next)
    } catch (error) {
      if (mountedRef.current) setActionError(error)
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  async function handleAsk() {
    const text = askText.trim()
    if (text === '' || busy) return
    if (!runtime || typeof runtime.memoryAsk !== 'function') return
    setBusy(true)
    setActionError(null)
    setAskNotice(false)
    try {
      const result = await runtime.memoryAsk({ roomId, text })
      if (!mountedRef.current) return
      setAskNotice(true)
      setAskText('')
      if (isObject(result) && isObject(result.view)) setView(result.view)
      else await loadMemory()
    } catch (error) {
      if (mountedRef.current) setActionError(error)
    } finally {
      if (mountedRef.current) setBusy(false)
    }
  }

  const entries = Array.isArray(view?.entries) ? view.entries : []
  const summaryText = isObject(view?.summary) ? nonEmptyString(view.summary.text) : ''
  const groups = groupEntries(entries)

  let panel
  if (tab === 'members') {
    panel = (
      <ul className="dshBotsRoomInfoMembers" data-room-info-panel="members">
        {members.length === 0 ? (
          <li className="dshBotsHint">{tr('room.membersEmpty')}</li>
        ) : members.map(id => {
          const bot = botList.find(candidate => candidate.id === id)
          return (
            <MemberRow
              key={id}
              botId={id}
              bot={bot}
              adminId={adminId}
              status={botCollabStatus(id, collabState)}
              t={tr}
            />
          )
        })}
      </ul>
    )
  } else if (tab === 'schedules') {
    panel = (
      <div className="dshBotsRoomInfoSchedules" data-room-info-panel="schedules">
        <BotSchedulesSection
          target={{ kind: 'room', roomId, name: title }}
          runtime={runtime}
          t={tr}
          now={now}
          fallbackSessionId={nonEmptyString(base.sessionId)}
          onChanged={() => {
            if (store && typeof store.refreshBots === 'function') {
              try {
                const refresh = store.refreshBots()
                if (refresh && typeof refresh.catch === 'function') refresh.catch(() => {})
              } catch {
                // Refreshing the Bot list after a schedule change is best effort.
              }
            }
          }}
        />
      </div>
    )
  } else if (tab === 'directory') {
    panel = (
      <div className="dshBotsRoomInfoDirectory" data-room-info-panel="directory">
        <div className="dshBotsField">
          <label>{tr('room.directoryMembers')}</label>
          <ul className="dshBotsRoomInfoMembers">
            {members.length === 0 ? (
              <li className="dshBotsHint">{tr('room.membersEmpty')}</li>
            ) : members.map(id => {
              const bot = botList.find(candidate => candidate.id === id)
              return (
                <MemberRow
                  key={id}
                  botId={id}
                  bot={bot}
                  adminId={adminId}
                  t={tr}
                />
              )
            })}
          </ul>
        </div>
        <div className="dshBotsField">
          <label>{tr('room.folder.title')}</label>
          {workDir !== '' ? (
            <span className="dshBotsRoomInfoFolderPath" data-room-workdir>{workDir}</span>
          ) : (
            <span className="dshBotsHint" data-room-workdir>{tr('room.folder.unset')}</span>
          )}
          <p className="dshBotsHint">{tr('room.folder.readonly')}</p>
        </div>
      </div>
    )
  } else {
    let memoryBody
    if (loadError) {
      memoryBody = (
        <div className="dshBotsRoomInfoMemoryError">
          <p className="dshBotsError" role="alert">{errorMessage(tr, loadError)}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="memory-retry"
            onClick={() => { void loadMemory() }}
          >
            {tr('common.retry')}
          </button>
        </div>
      )
    } else if (loading && view === null) {
      memoryBody = <div className="dshBotsLoading">{tr('common.loading')}</div>
    } else if (view === null && !loading) {
      memoryBody = <div className="dshBotsEmpty">{tr('room.memory.empty')}</div>
    } else {
      memoryBody = (
        <React.Fragment>
          {summaryText !== '' ? (
            <div className="dshBotsMemorySummary" data-memory-summary>
              <h4 className="dshBotsMemorySummaryTitle">{tr('room.memory.summary')}</h4>
              <p className="dshBotsMemorySummaryText">{summaryText}</p>
            </div>
          ) : null}
          {groups.length === 0 ? (
            <div className="dshBotsEmpty">{tr('room.memory.empty')}</div>
          ) : groups.map(group => (
            <div key={group.topic || '__untopic'} className="dshBotsMemoryGroup" data-memory-topic={group.topic}>
              <h4 className="dshBotsMemoryTopic">
                {group.topic !== '' ? group.topic : tr('room.memory.untopic')}
              </h4>
              <ul className="dshBotsMemoryList">
                {group.entries.map((entry, index) => {
                  const expired = entry.expired === true
                  const meta = metaLine(entry)
                  return (
                    <li
                      key={`${entry.text}-${index}`}
                      className={`dshBotsMemoryEntry${expired ? ' dshBotsMemoryEntryExpired' : ''}`}
                      data-memory-entry
                      data-memory-expired={expired ? 'true' : 'false'}
                    >
                      <div className="dshBotsMemoryText">{entry.text}</div>
                      {meta !== '' ? <div className="dshBotsMemoryMeta">{meta}</div> : null}
                      {expired ? <span className="dshBotsMemoryExpiredTag">{tr('room.memory.expired')}</span> : null}
                      <button
                        type="button"
                        className="dshBotsBtn dshBotsBtnSmall"
                        data-action="memory-delete"
                        disabled={busy}
                        onClick={() => { void handleForget(entry) }}
                      >
                        {tr('room.memory.delete')}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </React.Fragment>
      )
    }
    panel = (
      <div className="dshBotsRoomInfoMemory" data-room-info-panel="memory">
        {actionError ? <p className="dshBotsError" role="alert">{errorMessage(tr, actionError)}</p> : null}
        {askNotice ? (
          <p className="dshBotsHint" role="status" data-memory-asked>{tr('room.memory.asked')}</p>
        ) : null}
        {memoryBody}
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-memory-add">{tr('room.memory.addLabel')}</label>
          <div className="dshBotsMemoryRow">
            <input
              id="dsh-bots-memory-add"
              type="text"
              data-field="memory-add"
              value={addText}
              placeholder={tr('room.memory.addPlaceholder')}
              disabled={busy}
              onChange={event => setAddText(event.target.value)}
            />
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="memory-add"
              disabled={busy || addText.trim() === ''}
              onClick={() => { void handleAdd() }}
            >
              {tr('room.memory.add')}
            </button>
          </div>
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-memory-ask">{tr('room.memory.askLabel')}</label>
          <div className="dshBotsMemoryRow">
            <input
              id="dsh-bots-memory-ask"
              type="text"
              data-field="memory-ask"
              value={askText}
              placeholder={tr('room.memory.askPlaceholder')}
              disabled={busy}
              onChange={event => setAskText(event.target.value)}
            />
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-action="memory-ask"
              disabled={busy || askText.trim() === ''}
              onClick={() => { void handleAsk() }}
            >
              {tr('room.memory.ask')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="dshBotsModalBackdrop"
      data-dsh-bots="room-info"
      data-dialog="room-info"
      role="presentation"
    >
      <div
        className="dshBotsModal dshBotsModalRoomInfo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-room-info-title"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-room-info-title" className="dshBotsModalTitle" data-room-info-title>{title}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="close-room-info"
            onClick={onClose}
          >
            {tr('common.close')}
          </button>
        </div>
        <div className="dshBotsRoomInfoMeta">
          <span
            className="dshBotsBadge dshBotsRoomInfoBadge"
            data-room-mode={mode}
          >
            {mode === 'everyone' ? tr('group.modeEveryone') : tr('group.modeAdmin')}
          </span>
          {adminId !== '' ? (
            <span className="dshBotsGroupMeta" data-room-admin={adminId}>
              {tr('group.adminName', { name: botNameOf(botList, adminId) || adminId })}
            </span>
          ) : null}
          {createdAtText !== '' ? (
            <span className="dshBotsGroupMeta" data-room-created>
              {tr('room.createdAt', { time: createdAtText })}
            </span>
          ) : null}
        </div>
        {notice !== '' ? (
          <p className="dshBotsRoomInfoNotice" data-room-notice>{notice}</p>
        ) : null}
        <div className="dshBotsRoomInfoTabs" role="tablist" aria-label={tr('room.tabsLabel')}>
          {TABS.map(item => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                className={`dshBotsRoomInfoTab${active ? ' dshBotsRoomInfoTabActive' : ''}`}
                data-room-info-tab={item.id}
                aria-selected={active}
                aria-controls="dsh-bots-room-info-panel"
                onClick={() => setTab(item.id)}
              >
                {tr(item.labelKey)}
              </button>
            )
          })}
        </div>
        <div id="dsh-bots-room-info-panel" className="dshBotsRoomInfoBody" role="tabpanel">
          {panel}
        </div>
      </div>
    </div>
  )
}