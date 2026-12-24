// PengBao addition (2026-12): home task overview aggregating open / recent
// goals, group tasks, shared to-dos and delegated works into six states.

import React from 'react'
import { TASK_STATES } from './collab-model.js'
import { buildTaskOverview, overviewCounts, overviewSourceCounts } from './task-board-model.js'
import { errorMessage, resolveMessage } from './locales.js'

const STATE_LABEL_KEYS = {
  planned: 'collab.planned',
  running: 'collab.running',
  needs_you: 'collab.needsYou',
  waiting_external: 'collab.waiting',
  done: 'collab.done',
  cancelled: 'collab.cancelled'
}

const EMPTY_LIST = Object.freeze([])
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

function formatRelativeTime(value, now, t) {
  const stamp = Number(value)
  if (!Number.isFinite(stamp) || stamp <= 0) return ''
  const current = Number.isFinite(Number(now)) ? Number(now) : Date.now()
  const diff = Math.max(0, current - stamp)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return t('collab.timeJustNow')
  if (diff < hour) return t('collab.timeMinutes', { count: Math.floor(diff / minute) })
  if (diff < day) return t('collab.timeHours', { count: Math.floor(diff / hour) })
  return t('collab.timeDays', { count: Math.floor(diff / day) })
}

function worksErrorTextOf(works, t) {
  const bucket = works && typeof works === 'object' ? works : {}
  const code = typeof bucket.errorCode === 'string' && bucket.errorCode !== '' ? bucket.errorCode : undefined
  const statusNumber = Number(bucket.errorStatus)
  const message = typeof bucket.error === 'string' ? bucket.error.trim() : ''
  if (code !== undefined || (bucket.errorStatus !== undefined && bucket.errorStatus !== null) || message !== '') {
    return errorMessage(t, {
      code,
      status: Number.isFinite(statusNumber) && statusNumber >= 0 ? statusNumber : 0,
      message,
      serverError: message !== '' ? message : undefined
    })
  }
  return t('tasks.loadFailed')
}

function sourceTextOf(item) {
  const ref = typeof item.workRef === 'string' && item.workRef !== '' ? `#${item.workRef}` : ''
  const roomBot = [item.roomName, item.ownerName]
    .filter(value => typeof value === 'string' && value.trim() !== '')
    .join(' · ')
  if (item.source === 'work') {
    if (roomBot !== '') return ref !== '' ? `${ref} · ${roomBot}` : roomBot
    return ref
  }
  return roomBot !== '' ? roomBot : ref
}

function OverviewRow({ item, t, now, onOpenRoom, onOpenBot }) {
  const state = Object.prototype.hasOwnProperty.call(STATE_LABEL_KEYS, item.state)
    ? item.state
    : 'waiting_external'
  const title = typeof item.title === 'string' && item.title.trim() !== ''
    ? item.title.trim()
    : t('tasks.untitled')
  const source = sourceTextOf(item)
  const time = formatRelativeTime(item.updatedAt, now, t)
  const roomId = typeof item.roomId === 'string' ? item.roomId : ''
  const ownerBotId = typeof item.ownerBotId === 'string' ? item.ownerBotId : ''
  const canOpenRoom = roomId !== '' && typeof onOpenRoom === 'function'
  const canOpenBot = !canOpenRoom
    && item.source === 'work'
    && ownerBotId !== ''
    && typeof onOpenBot === 'function'

  const content = (
    <>
      <span className={`dshBotsBadge dshBotsCollabState dshBotsCollabState-${state}`} data-task-state={state}>
        {t(STATE_LABEL_KEYS[state])}
      </span>
      <span className="dshBotsTaskOverviewTitle">{title}</span>
      {source !== '' ? <span className="dshBotsTaskOverviewSource">{source}</span> : null}
      {time !== '' ? <span className="dshBotsTaskOverviewTime">{time}</span> : null}
    </>
  )

  return (
    <li
      className="dshBotsTaskOverviewItem"
      data-task-row={item.key}
      data-task-source={item.source}
      data-task-state={state}
    >
      {canOpenRoom ? (
        <button
          type="button"
          className="dshBotsTaskOverviewRow"
          data-task-open="room"
          onClick={() => onOpenRoom(roomId)}
        >
          {content}
        </button>
      ) : canOpenBot ? (
        <button
          type="button"
          className="dshBotsTaskOverviewRow"
          data-task-open="bot"
          onClick={() => onOpenBot(ownerBotId)}
        >
          {content}
        </button>
      ) : (
        <div className="dshBotsTaskOverviewRow dshBotsTaskOverviewRowStatic">{content}</div>
      )}
    </li>
  )
}

export function TaskOverview({
  store,
  bots,
  rooms,
  t: tProp,
  onOpenRoom,
  onOpenBot,
  onNewGroup,
  now
}) {
  const t = translatorOf(tProp)
  const subscribe = React.useCallback(listener => subscribeStore(store, listener), [store])
  const getSnapshot = React.useCallback(() => readSnapshot(store), [store])
  const snapshot = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [recentOpen, setRecentOpen] = React.useState(false)

  const state = snapshot.bots && typeof snapshot.bots === 'object' ? snapshot.bots.value : null
  const baseState = state && typeof state === 'object' ? state : EMPTY_SNAPSHOT
  const botsList = Array.isArray(bots) ? bots : Array.isArray(baseState.bots) ? baseState.bots : EMPTY_LIST
  const roomsList = Array.isArray(rooms) ? rooms : Array.isArray(baseState.rooms) ? baseState.rooms : EMPTY_LIST
  const worksBucket = snapshot.works && typeof snapshot.works === 'object' ? snapshot.works : null
  const workItems = Array.isArray(worksBucket?.items) ? worksBucket.items : EMPTY_LIST
  const inboxSource = baseState.inbox ?? baseState.live?.inbox ?? null

  const overview = React.useMemo(
    () => buildTaskOverview({ rooms: roomsList, works: workItems, bots: botsList, inbox: inboxSource }),
    [roomsList, workItems, botsList, inboxSource]
  )
  const counts = React.useMemo(() => overviewCounts(overview), [overview])
  const countsList = TASK_STATES.filter(taskState => counts[taskState] > 0)
  const sourceCounts = React.useMemo(() => overviewSourceCounts(overview), [overview])
  const sourceGroups = [
    { id: 'tasks', labelKey: 'tasks.sourceTasks', bucket: sourceCounts.tasks },
    { id: 'works', labelKey: 'tasks.sourceWorks', bucket: sourceCounts.works }
  ].map(group => ({
    ...group,
    states: TASK_STATES.filter(taskState => group.bucket[taskState] > 0)
  })).filter(group => group.states.length > 0)

  const worksStatus = typeof worksBucket?.status === 'string' ? worksBucket.status : 'idle'
  const worksError = worksStatus === 'error' ? worksErrorTextOf(worksBucket, t) : ''
  const retryWorks = React.useCallback(() => {
    if (store && typeof store.refreshWorks === 'function') return store.refreshWorks()
    return undefined
  }, [store])

  const tooFewBots = botsList.length < 2
  const handleNewGroup = React.useCallback(() => {
    if (tooFewBots) return
    if (typeof onNewGroup === 'function') onNewGroup()
  }, [tooFewBots, onNewGroup])

  const isEmpty = overview.open.length === 0 && overview.recent.length === 0 && worksStatus !== 'error'

  return (
    <section className="dshBotsSection dshBotsTasks" data-dsh-bots="tasks">
      <div className="dshBotsSectionHead">
        <h3 className="dshBotsSectionTitle">{t('tasks.title')}</h3>
        {countsList.length > 0 ? (
          <div className="dshBotsTaskOverviewCounts" data-task-counts>
            {countsList.map(taskState => (
              <span
                key={taskState}
                className={`dshBotsBadge dshBotsCollabState dshBotsCollabState-${taskState}`}
                data-task-count={taskState}
              >
                {`${t(STATE_LABEL_KEYS[taskState])} ${counts[taskState]}`}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      {sourceGroups.length > 0 ? (
        <div className="dshBotsTaskOverviewSourceCounts" data-task-source-counts>
          {sourceGroups.map(group => (
            <div
              key={group.id}
              className="dshBotsTaskOverviewSourceGroup"
              data-task-source-group={group.id}
            >
              <span className="dshBotsTaskOverviewSourceLabel">{t(group.labelKey)}</span>
              {group.states.map(taskState => (
                <span
                  key={taskState}
                  className={`dshBotsBadge dshBotsCollabState dshBotsCollabState-${taskState}`}
                  data-task-source-count={`${group.id}:${taskState}`}
                >
                  {`${t(STATE_LABEL_KEYS[taskState])} ${group.bucket[taskState]}`}
                </span>
              ))}
            </div>
          ))}
        </div>
      ) : null}
      {worksStatus === 'error' ? (
        <div className="dshBotsTaskOverviewError" data-task-overview-error>
          <p className="dshBotsError" role="alert">{worksError}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-task-overview-retry
            onClick={() => { void Promise.resolve(retryWorks()).catch(() => {}) }}
          >
            {t('common.retry')}
          </button>
        </div>
      ) : null}
      {overview.open.length > 0 ? (
        <ul className="dshBotsTaskOverviewList" data-task-overview="open" aria-label={t('tasks.open')}>
          {overview.open.map(item => (
            <OverviewRow
              key={item.key}
              item={item}
              t={t}
              now={now}
              onOpenRoom={onOpenRoom}
              onOpenBot={onOpenBot}
            />
          ))}
        </ul>
      ) : null}
      {overview.recent.length > 0 ? (
        <div className="dshBotsTaskOverviewRecent" data-task-overview="recent">
          <div className="dshBotsTaskOverviewRecentHead">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-task-recent-toggle
              aria-expanded={recentOpen ? 'true' : 'false'}
              onClick={() => setRecentOpen(open => !open)}
            >
              {t('tasks.recent')}
            </button>
            <span className="dshBotsBadge" data-task-recent-count>{overview.recent.length}</span>
          </div>
          {recentOpen ? (
            <ul className="dshBotsTaskOverviewList" data-task-recent-list aria-label={t('tasks.recent')}>
              {overview.recent.map(item => (
                <OverviewRow
                  key={item.key}
                  item={item}
                  t={t}
                  now={now}
                  onOpenRoom={onOpenRoom}
                  onOpenBot={onOpenBot}
                />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {isEmpty ? (
        <div className="dshBotsEmpty dshBotsTaskOverviewEmpty" data-task-overview-empty>
          <p className="dshBotsHint">{t('tasks.empty')}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary"
            data-action="new-group-goal"
            disabled={tooFewBots}
            onClick={handleNewGroup}
          >
            {t('tasks.newGroupGoal')}
          </button>
          {tooFewBots ? (
            <p className="dshBotsHint" data-task-new-group-hint>{t('tasks.needTwoBots')}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}