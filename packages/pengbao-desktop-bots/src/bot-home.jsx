import React from 'react'
import { buildBotSessionMap, needsYouItems, openBotConversation } from './bot-model.js'
import { NeedsYouSheet, hostQuestionAnswer } from './bot-cards.jsx'
import {
  CreateBotFromSessionDialog,
  HistorySection,
  LinkSessionDialog
} from './bot-history.jsx'
import { BotCreateWizard } from './bot-create.jsx'
import { BotPublishDialog } from './bot-publish.jsx'
import { BotSettingsDialog } from './bot-settings.jsx'
import { CollabPanel } from './bot-collab.jsx'
import { TaskOverview } from './task-overview.jsx'
import { botCollabStatus, mainBotOf } from './collab-model.js'
import { GroupChatPage } from './group-chat.jsx'
import { CreateRoomDialog, RoomSettingsDialog } from './group-admin.jsx'
import { RoomBoardDialog } from './room-board.jsx'
import { errorMessage, resolveMessage } from './locales.js'
import { readNoticePrefs, writeNoticePrefs } from './notice-model.js'

const EMPTY_SESSION_LIST = Object.freeze({ ids: [], byId: {} })

function useActiveLocale(locale) {
  const subscribe = React.useCallback(listener => {
    if (locale && typeof locale.subscribe === 'function') {
      const unsubscribe = locale.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [locale])
  const getSnapshot = React.useCallback(() => {
    try {
      const snapshot = locale && typeof locale.getSnapshot === 'function' ? locale.getSnapshot() : null
      if (typeof snapshot === 'string') return snapshot
      if (snapshot && typeof snapshot === 'object' && typeof snapshot.active === 'string') return snapshot.active
    } catch {
      // Fall through to the default locale.
    }
    return null
  }, [locale])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function useTranslator(locale, t) {
  const active = useActiveLocale(locale)
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active, key, params)
  }, [t, active])
}

function displayError(t, error) {
  if (typeof error === 'string' && error.trim() !== '') return error
  return errorMessage(t, error)
}

function bucketErrorText(t, bucket, fallbackKey) {
  const error = bucket?.error
  if (error !== null && typeof error === 'object') return errorMessage(t, error)
  const text = typeof error === 'string' ? error.trim() : ''
  const statusNumber = Number(bucket?.errorStatus ?? bucket?.statusCode)
  const hasStatus = (bucket?.errorStatus !== undefined && bucket?.errorStatus !== null)
    || (bucket?.statusCode !== undefined && bucket?.statusCode !== null)
  const code = typeof bucket?.errorCode === 'string' && bucket.errorCode.trim() !== ''
    ? bucket.errorCode.trim()
    : undefined
  if (text !== '' || hasStatus || code !== undefined) {
    return errorMessage(t, {
      code,
      status: Number.isFinite(statusNumber) && statusNumber >= 0 ? statusNumber : 0,
      message: text,
      serverError: text !== '' ? text : undefined
    })
  }
  return t(fallbackKey)
}

function readSessionList(list) {
  if (!list || typeof list.getSnapshot !== 'function') return EMPTY_SESSION_LIST
  try {
    const snapshot = list.getSnapshot()
    if (snapshot && typeof snapshot === 'object') return snapshot
  } catch {
    // Treat an unreadable session list as empty.
  }
  return EMPTY_SESSION_LIST
}

function useSessionList(sessions) {
  const list = sessions && sessions.list
  const [snapshot, setSnapshot] = React.useState(() => readSessionList(list))
  React.useEffect(() => {
    setSnapshot(readSessionList(list))
    if (!list || typeof list.subscribe !== 'function') return undefined
    let active = true
    const update = () => {
      if (!active) return
      try {
        setSnapshot(readSessionList(list))
      } catch {
        // Ignore transient snapshot read failures.
      }
    }
    let unsubscribe
    try {
      unsubscribe = list.subscribe(update)
    } catch {
      unsubscribe = undefined
    }
    return () => {
      active = false
      if (typeof unsubscribe === 'function') unsubscribe()
    }
  }, [list])
  return snapshot
}

function sessionItemsFromSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return []
  if (Array.isArray(snapshot)) return snapshot.filter(item => item && typeof item === 'object')
  if (Array.isArray(snapshot.items)) return snapshot.items.filter(item => item && typeof item === 'object')
  const byId = snapshot.byId
  if (!byId || typeof byId !== 'object') return []
  const ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(byId)
  const items = []
  const seen = new Set()
  for (const rawId of ids) {
    if (typeof rawId !== 'string' || rawId === '' || seen.has(rawId)) continue
    const item = byId[rawId]
    if (!item || typeof item !== 'object') continue
    seen.add(rawId)
    items.push({ ...item, id: typeof item.id === 'string' && item.id !== '' ? item.id : rawId })
  }
  return items
}

function sessionTitle(item) {
  for (const key of ['title', 'displayTitle', 'name']) {
    if (typeof item?.[key] === 'string' && item[key].trim() !== '') return item[key].trim()
  }
  return typeof item?.id === 'string' ? item.id : ''
}

function sessionTime(item) {
  const value = Number(item?.updatedAt)
  return Number.isFinite(value) ? value : 0
}

function isMappedSession(botSessionMap, sessionId) {
  if (typeof sessionId !== 'string' || sessionId === '') return true
  if (botSessionMap && typeof botSessionMap.botOf === 'function') return botSessionMap.botOf(sessionId) !== undefined
  if (botSessionMap && botSessionMap.map instanceof Map) return botSessionMap.map.has(sessionId)
  return false
}

function mainBotIdOf(state, bots) {
  if (state && typeof state.mainBotId === 'string' && state.mainBotId !== '') return state.mainBotId
  if (Array.isArray(state?.mainBotIds)) {
    const first = state.mainBotIds.find(id => typeof id === 'string' && id !== '')
    if (first !== undefined) return first
  }
  const main = (Array.isArray(bots) ? bots : []).find(bot =>
    bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== ''
    && (bot.isMain === true || bot.main === true || bot.role === '主理 Bot'))
  return main ? main.id : null
}

function inboxItemsOf(inbox, depth = 0) {
  if (Array.isArray(inbox)) return inbox.filter(item => item && typeof item === 'object')
  if (!inbox || typeof inbox !== 'object' || depth > 2) return []
  if (Array.isArray(inbox.items)) return inbox.items.filter(item => item && typeof item === 'object')
  if (inbox.groups && typeof inbox.groups === 'object') {
    const collected = []
    for (const [group, list] of Object.entries(inbox.groups)) {
      if (!Array.isArray(list)) continue
      for (const item of list) {
        if (!item || typeof item !== 'object') continue
        collected.push(item.group === undefined ? { ...item, group } : item)
      }
    }
    if (collected.length > 0) return collected
  }
  if (inbox.inbox !== undefined) return inboxItemsOf(inbox.inbox, depth + 1)
  return []
}

// Approvals shown on the home page come from `work.approvals` merged with any
// approval items the live inbox reports as `decide`, so the ApprovalsSheet
// count and the CollabPanel inbox stay in sync.
function collectApprovals(work, state) {
  const list = Array.isArray(work?.approvals)
    ? work.approvals.filter(item => item && typeof item === 'object')
    : []
  const out = [...list]
  const seen = new Set(out.map(item => (typeof item.id === 'string' ? item.id : '')))
  const inbox = state?.inbox ?? state?.live?.inbox ?? null
  for (const item of inboxItemsOf(inbox)) {
    if (item.kind !== 'approval') continue
    if (item.group !== undefined && item.group !== 'decide') continue
    const id = typeof item.ref === 'string' && item.ref !== ''
      ? item.ref
      : typeof item.id === 'string' ? item.id : ''
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    const reason = item.reason ?? (typeof item.note === 'string' && item.note !== '' ? item.note : undefined)
    out.push({
      ...item,
      id,
      ...(reason === undefined ? {} : { reason })
    })
  }
  return out
}

function orderBots(bots, mainBotId) {
  const list = Array.isArray(bots) ? bots : []
  if (mainBotId === null || mainBotId === undefined) return list
  const index = list.findIndex(bot => bot.id === mainBotId)
  if (index <= 0) return list
  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)]
}

function bindingForBot(bindings, botId) {
  if (!bindings || typeof bindings !== 'object' || typeof botId !== 'string') return null
  const binding = bindings[botId]
  return binding && typeof binding === 'object' ? binding : null
}

function resolveCreatedBotSession(store, bot) {
  const id = bot && typeof bot.id === 'string' ? bot.id.trim() : ''
  let sessionId = bot && typeof bot.sessionId === 'string' && bot.sessionId.trim() !== ''
    ? bot.sessionId.trim()
    : ''
  let latest = bot
  if (id !== '') {
    try {
      const snapshot = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null
      const list = snapshot && snapshot.bots && snapshot.bots.value && Array.isArray(snapshot.bots.value.bots)
        ? snapshot.bots.value.bots
        : []
      const match = list.find(candidate => candidate && typeof candidate === 'object' && candidate.id === id)
      if (match) {
        latest = match
        if (sessionId === '' && typeof match.sessionId === 'string' && match.sessionId.trim() !== '') {
          sessionId = match.sessionId.trim()
        }
      }
    } catch {
      // Fall through to the session map lookup.
    }
    if (sessionId === '') {
      try {
        const mapResult = store && typeof store.botSessionMap === 'function' ? store.botSessionMap() : null
        const entries = mapResult instanceof Map
          ? mapResult
          : mapResult && mapResult.map instanceof Map
            ? mapResult.map
            : null
        if (entries) {
          for (const [candidateSessionId, candidateBotId] of entries.entries()) {
            if (candidateBotId === id && typeof candidateSessionId === 'string' && candidateSessionId.trim() !== '') {
              sessionId = candidateSessionId.trim()
              break
            }
          }
        }
      } catch {
        // Leave the session unresolved; the caller shows a visible notice.
      }
    }
  }
  return { bot: latest, sessionId }
}

function hasBindingForPackage(bindings, packageId) {
  if (!bindings || typeof bindings !== 'object' || typeof packageId !== 'string' || packageId === '') return false
  return Object.values(bindings).some(binding =>
    binding !== null && typeof binding === 'object' && binding.packageId === packageId)
}

function avatarDataUrl(value) {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.startsWith('data:') ? value : `data:image/png;base64,${value}`
  }
  if (value && typeof value === 'object') {
    for (const key of ['dataUrl', 'dataURL', 'url', 'src', 'image']) {
      if (typeof value[key] === 'string' && value[key] !== '') {
        return value[key].startsWith('data:') ? value[key] : `data:image/png;base64,${value[key]}`
      }
    }
    for (const key of ['base64', 'data']) {
      if (typeof value[key] === 'string' && value[key] !== '') {
        const mime = typeof value.mime === 'string' && value.mime !== ''
          ? value.mime
          : typeof value.contentType === 'string' && value.contentType !== ''
            ? value.contentType
            : 'image/png'
        return `data:${mime};base64,${value[key]}`
      }
    }
    if (value.avatar && typeof value.avatar === 'object') return avatarDataUrl(value.avatar)
  }
  return null
}

function botInitial(name) {
  const text = typeof name === 'string' ? name.trim() : ''
  if (text === '') return '?'
  const first = Array.from(text)[0]
  return /^[a-z]$/i.test(first) ? first.toUpperCase() : first
}

function formatTime(value, active) {
  if (value === undefined || value === null || value === '') return ''
  const date = value instanceof Date ? value : new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(/^zh/i.test(String(active ?? '')) ? 'zh-CN' : 'en', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

function botCardStatusOf(botId, { work, approvals, inbox, works, bots, pendingNeedsYou }) {
  const collab = botCollabStatus(botId, { work, approvals, inbox, works, bots })
  if (collab.state === 'approval') {
    return { status: 'approval', ...(collab.detail !== '' ? { tool: collab.detail } : {}) }
  }
  if (collab.state === 'needs_you' || pendingNeedsYou === true) {
    return { status: 'needs_you', ...(collab.detail !== '' ? { detail: collab.detail } : {}) }
  }
  const live = work !== null && typeof work === 'object' && work.bots !== null && typeof work.bots === 'object'
    ? work.bots[botId]
    : undefined
  if (collab.state === 'running' || (live !== undefined && live !== null)) {
    const status = { status: 'running' }
    const tool = typeof live?.tool === 'string' && live.tool !== ''
      ? live.tool
      : typeof collab.detail === 'string' && collab.detail !== ''
        ? collab.detail
        : ''
    const said = typeof live?.said === 'string' && live.said !== '' ? live.said : ''
    if (tool !== '') status.tool = tool
    if (said !== '') status.said = said
    return status
  }
  if (collab.state === 'waiting') {
    return {
      status: 'waiting',
      ...(Array.isArray(collab.waitingFor) && collab.waitingFor.length > 0
        ? { waitingFor: collab.waitingFor }
        : {})
    }
  }
  return { status: 'idle' }
}

function statusText(t, status) {
  if (status?.status === 'approval') return t('status.approval')
  if (status?.status === 'needs_you') return t('status.needsYou')
  if (status?.status === 'waiting') return t('status.waiting')
  if (status?.status === 'running') {
    const detail = typeof status.tool === 'string' && status.tool !== ''
      ? status.tool
      : typeof status.said === 'string' && status.said !== ''
        ? status.said
        : ''
    return detail === '' ? t('status.running') : t('status.runningDetail', { detail })
  }
  return t('status.idle')
}

function statusClassOf(status) {
  if (status?.status === 'approval' || status?.status === 'needs_you') return 'dshBotsStatus dshBotsStatusApproval'
  if (status?.status === 'waiting') return 'dshBotsStatus dshBotsStatusWaiting'
  if (status?.status === 'running') return 'dshBotsStatus dshBotsStatusRunning'
  return 'dshBotsStatus dshBotsStatusIdle'
}

function catalogDescription(entry, active) {
  const isZh = /^zh/i.test(String(active ?? ''))
  if (isZh) {
    if (typeof entry.descriptionZh === 'string' && entry.descriptionZh.trim() !== '') return entry.descriptionZh
    return typeof entry.descriptionEn === 'string' ? entry.descriptionEn : ''
  }
  if (typeof entry.descriptionEn === 'string' && entry.descriptionEn.trim() !== '') return entry.descriptionEn
  return typeof entry.descriptionZh === 'string' ? entry.descriptionZh : ''
}

export function BotGlyph({ size = 18, active = false, variant = 'bot', className }) {
  const classes = ['dshBotsNavIcon', active ? 'dshBotsNavIconActive' : '', typeof className === 'string' ? className : '']
    .filter(Boolean)
    .join(' ')
  const market = variant === 'market'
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
      data-variant={market ? 'market' : 'bot'}
    >
      {market ? (
        <>
          <path d="M4.5 9.5 5.8 6a2 2 0 0 1 1.9-1.3h8.6A2 2 0 0 1 18.2 6l1.3 3.5" />
          <rect x="4" y="9.5" width="16" height="9.5" rx="3" />
          <circle cx="9" cy="14" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="14" r="1" fill="currentColor" stroke="none" />
          <path d="M9.5 16.8h5" />
        </>
      ) : (
        <>
          <rect x="4" y="8" width="16" height="11" rx="3.5" />
          <path d="M12 8V4.5" />
          <circle cx="12" cy="3.4" r="1" />
          <circle cx="9" cy="13" r="1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="13" r="1" fill="currentColor" stroke="none" />
          <path d="M9.5 16.2h5" />
        </>
      )}
    </svg>
  )
}

function BotAvatar({ bot, runtime }) {
  const avatar = bot && bot.avatar && typeof bot.avatar === 'object' ? bot.avatar : null
  const direct = avatar && typeof avatar.image === 'string' && avatar.image !== ''
    ? avatarDataUrl(avatar.image)
    : null
  const ref = avatar
    ? (typeof avatar.ref === 'string' && avatar.ref !== ''
        ? avatar.ref
        : typeof avatar.imageRef === 'string' && avatar.imageRef !== ''
          ? avatar.imageRef
          : '')
    : ''
  const [source, setSource] = React.useState(null)
  React.useEffect(() => {
    if (direct !== null && direct !== '') {
      setSource(direct)
      return undefined
    }
    if (ref === '' || !runtime || typeof runtime.avatar !== 'function') {
      setSource(null)
      return undefined
    }
    let cancelled = false
    setSource(null)
    Promise.resolve()
      .then(() => runtime.avatar(bot.id))
      .then(result => {
        if (cancelled) return
        setSource(avatarDataUrl(result))
      })
      .catch(() => {
        if (!cancelled) setSource(null)
      })
    return () => {
      cancelled = true
    }
  }, [direct, ref, bot?.id, runtime])
  if (typeof source === 'string' && source !== '') {
    return (
      <span className="dshBotsAvatar" aria-hidden="true">
        <img src={source} alt="" />
      </span>
    )
  }
  return (
    <span className="dshBotsAvatar dshBotsAvatarFallback" aria-hidden="true">
      <span>{botInitial(bot?.name)}</span>
    </span>
  )
}

function BotCard({
  bot,
  mainBotId,
  status,
  binding,
  needsYouCount,
  runtime,
  sessions,
  ui,
  locale,
  t,
  onOpenSettings,
  onOpenPublish,
  onOpenNeedsYou
}) {
  const active = useActiveLocale(locale)
  const isMain = mainBotId !== null && mainBotId !== undefined && bot.id === mainBotId
  const preview = typeof bot.preview === 'string' && bot.preview.trim() !== '' ? bot.preview.trim() : ''
  const lastAt = bot.lastAt !== undefined && bot.lastAt !== null ? formatTime(bot.lastAt, active) : ''
  async function handleOpen() {
    try {
      await openBotConversation({ bot, ui, sessions })
    } catch {
      // Keep the card interactive so the user can retry.
    }
  }
  return (
    <div
      className={`dshBotsCard${isMain ? ' dshBotsCardMain' : ''}`}
      data-bot-card={bot.id}
      data-main-bot={isMain ? 'true' : undefined}
    >
      <div className="dshBotsCardHead">
        <BotAvatar bot={bot} runtime={runtime} />
        <div>
          <div className="dshBotsRow">
            <h4 className="dshBotsCardTitle">{typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name : bot.id}</h4>
            {isMain ? <span className="dshBotsBadge dshBotsBadgeMain">{t('home.mainBadge')}</span> : null}
            <span className={statusClassOf(status)} data-bot-status={status?.status ?? 'idle'}>{statusText(t, status)}</span>
          </div>
          {typeof bot.role === 'string' && bot.role.trim() !== '' ? <p className="dshBotsCardMeta">{bot.role}</p> : null}
          {binding !== null ? (
            <div className="dshBotsRow">
              <span className="dshBotsBadge dshBotsBadgeSource">
                {t('home.marketVersion', { version: typeof binding.version === 'string' ? binding.version : '' })}
              </span>
            </div>
          ) : null}
        </div>
      </div>
      {preview !== '' ? <p className="dshBotsCardDesc">{preview}</p> : null}
      {lastAt !== '' ? <p className="dshBotsCardMeta">{t('home.lastAt', { time: lastAt })}</p> : null}
      <div className="dshBotsCardActions">
        <button type="button" className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall" onClick={() => { void handleOpen() }}>
          {t('home.open')}
        </button>
        <button type="button" className="dshBotsBtn dshBotsBtnSmall" onClick={() => onOpenSettings?.(bot)}>
          {t('home.settings')}
        </button>
        <button type="button" className="dshBotsBtn dshBotsBtnSmall" onClick={() => onOpenPublish?.(bot)}>
          {t('home.share')}
        </button>
        {needsYouCount > 0 ? (
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
            data-needs-you={needsYouCount}
            onClick={() => onOpenNeedsYou?.()}
          >
            {t('home.needsYou', { count: needsYouCount })}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function CatalogCard({ entry, created, active, onOpenCreate, t }) {
  const title = typeof entry.title === 'string' && entry.title.trim() !== ''
    ? entry.title
    : typeof entry.packageId === 'string' && entry.packageId !== ''
      ? entry.packageId
      : entry.id
  const owner = typeof entry.owner === 'string' ? entry.owner : ''
  const version = typeof entry.version === 'string' ? entry.version : ''
  const skills = Number.isFinite(Number(entry.summary?.skills)) ? Number(entry.summary.skills) : 0
  const connectors = Number.isFinite(Number(entry.summary?.connectors)) ? Number(entry.summary.connectors) : 0
  const description = catalogDescription(entry, active)
  const meta = [
    t('home.publisherLabel', { owner }),
    t('home.versionLabel', { version }),
    t('home.skillsLabel', { count: skills }),
    t('home.connectorsLabel', { count: connectors })
  ].join(' · ')
  return (
    <div className="dshBotsCard" data-catalog-card={entry.id ?? entry.packageId}>
      <div className="dshBotsRow">
        <h4 className="dshBotsCardTitle">{title}</h4>
        {created ? <span className="dshBotsBadge dshBotsBadgeMain">{t('home.created')}</span> : null}
      </div>
      <p className="dshBotsCardDesc">{description}</p>
      <p className="dshBotsCardMeta">{meta}</p>
      <div className="dshBotsCardActions">
        <button type="button" className="dshBotsBtn dshBotsBtnSmall" onClick={() => onOpenCreate?.('market', entry)}>
          {t('home.view')}
        </button>
        <button type="button" className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall" onClick={() => onOpenCreate?.('market', entry)}>
          {t('home.create')}
        </button>
      </div>
    </div>
  )
}

function CatalogSection({
  sourceType,
  title,
  entries,
  catalog,
  bindings,
  onOpenCreate,
  onRetry,
  locale,
  t
}) {
  const active = useActiveLocale(locale)
  const status = catalog?.status ?? 'idle'
  const error = bucketErrorText(t, catalog, 'home.catalogFailed')
  const list = Array.isArray(entries) ? entries : []
  let body
  if (list.length > 0) {
    body = (
      <div className="dshBotsGrid">
        {list.map(entry => (
          <CatalogCard
            key={entry.id ?? entry.packageId}
            entry={entry}
            created={hasBindingForPackage(bindings, entry.packageId)}
            active={active}
            onOpenCreate={onOpenCreate}
            t={t}
          />
        ))}
      </div>
    )
  } else if (status === 'loading' || status === 'idle') {
    body = <div className="dshBotsLoading">{t('common.loading')}</div>
  } else if (status === 'error') {
    body = (
      <div className="dshBotsEmpty">
        <p className="dshBotsError" role="alert">{error}</p>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          onClick={() => { void Promise.resolve(onRetry?.()).catch(() => {}) }}
        >
          {t('common.retry')}
        </button>
      </div>
    )
  } else {
    body = (
      <div className="dshBotsEmpty">
        {sourceType === 'enterprise' ? t('home.emptyEnterprise') : t('home.emptyTeam')}
      </div>
    )
  }
  return (
    <section className="dshBotsSection" data-dsh-bots-section={sourceType}>
      <div className="dshBotsSectionHead">
        <h3 className="dshBotsSectionTitle">{title}</h3>
      </div>
      {body}
    </section>
  )
}

function GuideCard({ snapshot, store, runtime, sessions, t, error, onError }) {
  const listSnapshot = useSessionList(sessions)
  const [selected, setSelected] = React.useState(() => new Set())
  const [busy, setBusy] = React.useState(false)
  const bots = Array.isArray(snapshot.bots?.value?.bots) ? snapshot.bots.value.bots : []
  const mainBotId = mainBotIdOf(snapshot.bots?.value ?? null, bots)
  const botSessionMap = React.useMemo(() => (
    typeof store.botSessionMap === 'function'
      ? store.botSessionMap()
      : buildBotSessionMap({ bots, mappings: snapshot.desktop?.sessions ?? {} })
  ), [store, snapshot.bots?.value, snapshot.desktop?.sessions])
  const items = React.useMemo(() => sessionItemsFromSnapshot(listSnapshot)
    .filter(item => item && item.blank !== true && typeof item.id === 'string' && item.id !== '' && !isMappedSession(botSessionMap, item.id))
    .sort((left, right) => sessionTime(right) - sessionTime(left))
    .slice(0, 5), [listSnapshot, botSessionMap])
  const selectedIds = items.filter(item => selected.has(item.id)).map(item => item.id)

  function toggle(sessionId) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(sessionId)) next.delete(sessionId)
      else next.add(sessionId)
      return next
    })
  }

  async function handleAssign() {
    if (busy || mainBotId === null || selectedIds.length === 0) return
    setBusy(true)
    onError?.('')
    let failed = 0
    let lastMessage = ''
    for (const sessionId of selectedIds) {
      try {
        await runtime.linkSession({ botId: mainBotId, sessionId, makeCurrent: false })
        await store.assignSession({ sessionId, botId: mainBotId, source: 'guide' })
      } catch (failure) {
        failed += 1
        lastMessage = displayError(t, failure)
      }
    }
    try {
      await store.setGuideSeen(true)
    } catch (failure) {
      if (failed === 0) {
        failed = 1
        lastMessage = displayError(t, failure)
      }
    }
    setBusy(false)
    if (failed > 0) {
      onError?.(t('guide.partialError', { count: failed, message: lastMessage }))
    } else {
      setSelected(new Set())
    }
  }

  async function handleDismiss() {
    if (busy) return
    setBusy(true)
    onError?.('')
    try {
      await store.setGuideSeen(true)
    } catch (failure) {
      onError?.(displayError(t, failure))
    }
    setBusy(false)
  }

  return (
    <section className="dshBotsCard" data-dsh-bots="guide" aria-label={t('guide.title')}>
      <h3 className="dshBotsCardTitle">{t('guide.title')}</h3>
      <p className="dshBotsCardDesc">{t('guide.description')}</p>
      {mainBotId === null ? <p className="dshBotsHint">{t('guide.noMain')}</p> : null}
      {items.length === 0 ? (
        <p className="dshBotsHint">{t('guide.none')}</p>
      ) : (
        <ul className="dshBotsList">
          {items.map(item => {
            const title = sessionTitle(item)
            return (
              <li key={item.id}>
                <label className="dshBotsListItem">
                  <input
                    type="checkbox"
                    checked={selected.has(item.id)}
                    onChange={() => toggle(item.id)}
                    aria-label={t('guide.selectLabel', { title })}
                  />
                  <span>{title}</span>
                </label>
              </li>
            )
          })}
        </ul>
      )}
      {typeof error === 'string' && error !== '' ? <p className="dshBotsError" role="alert">{error}</p> : null}
      <div className="dshBotsCardActions">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnPrimary"
          disabled={busy || mainBotId === null || selectedIds.length === 0}
          onClick={() => { void handleAssign() }}
        >
          {busy ? t('guide.working') : t('guide.assign')}
        </button>
        <button type="button" className="dshBotsBtn" disabled={busy} onClick={() => { void handleDismiss() }}>
          {t('guide.dismiss')}
        </button>
      </div>
    </section>
  )
}

export function ApprovalsSheet({ approvals, bots, onAnswer, onClose, t, locale }) {
  const translate = useTranslator(locale, t)
  const [pending, setPending] = React.useState(null)
  const [errors, setErrors] = React.useState({})
  const list = Array.isArray(approvals)
    ? approvals.filter(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id !== '')
    : []
  const botList = Array.isArray(bots) ? bots : []
  const groups = []
  const byBot = new Map()
  for (const item of list) {
    const botId = typeof item.botId === 'string' ? item.botId : ''
    let group = byBot.get(botId)
    if (group === undefined) {
      const bot = botList.find(candidate => candidate && candidate.id === botId)
      group = {
        botId,
        name: bot && typeof bot.name === 'string' && bot.name.trim() !== '' ? bot.name : translate('approval.unknownBot'),
        items: []
      }
      byBot.set(botId, group)
      groups.push(group)
    }
    group.items.push(item)
  }

  async function handleAnswer(item, choice) {
    if (pending !== null) return
    setPending({ id: item.id, choice })
    setErrors(prev => {
      if (prev[item.id] === undefined) return prev
      const next = { ...prev }
      delete next[item.id]
      return next
    })
    try {
      await onAnswer?.({ id: item.id, choice })
    } catch (failure) {
      const message = failure && typeof failure === 'object' && failure.code === 'bot/refused'
        ? translate('approval.alwaysRefused')
        : displayError(translate, failure)
      setErrors(prev => ({ ...prev, [item.id]: message }))
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="approvals" role="presentation">
      <div className="dshBotsModal" role="dialog" aria-modal="true" aria-labelledby="dsh-bots-approvals-title">
        <div className="dshBotsModalHead">
          <h3
            id="dsh-bots-approvals-title"
            className="dshBotsModalTitle"
            data-approval-count={list.length}
          >
            {translate('approval.titleCount', { count: list.length })}
          </h3>
          <button type="button" className="dshBotsBtn dshBotsBtnSmall" onClick={() => onClose?.()}>
            {translate('common.close')}
          </button>
        </div>
        <div className="dshBotsModalBody">
          {groups.map(group => (
            <div key={group.botId !== '' ? group.botId : 'unknown'} className="dshBotsGroup">
              <div className="dshBotsGroupTitle">{group.name}</div>
              <ul className="dshBotsList">
                {group.items.map(item => {
                  const busy = pending !== null && pending.id === item.id
                  return (
                    <li key={item.id} className="dshBotsGroup" data-approval-id={item.id}>
                      <div className="dshBotsRow">
                        {item.tool ? <span className="dshBotsBadge">{translate('approval.toolLabel', { tool: item.tool })}</span> : null}
                        {item.reason ? <span className="dshBotsCardMeta">{translate('approval.reasonLabel', { reason: item.reason })}</span> : null}
                      </div>
                      <div className="dshBotsCardActions">
                        <button
                          type="button"
                          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnPrimary"
                          disabled={busy}
                          onClick={() => { void handleAnswer(item, 'allow') }}
                        >
                          {translate('approval.allow')}
                        </button>
                        <button
                          type="button"
                          className="dshBotsBtn dshBotsBtnSmall"
                          disabled={busy}
                          onClick={() => { void handleAnswer(item, 'always') }}
                        >
                          {translate('approval.always')}
                        </button>
                        <button
                          type="button"
                          className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                          disabled={busy}
                          onClick={() => { void handleAnswer(item, 'reject') }}
                        >
                          {translate('approval.reject')}
                        </button>
                      </div>
                      {errors[item.id] ? <p className="dshBotsError" role="alert">{errors[item.id]}</p> : null}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function noticePrefsStorage(explicit) {
  if (explicit !== undefined) return explicit
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage
  } catch {
    // Storage access can be denied; prefs fall back to the defaults.
  }
  return undefined
}

export function NotificationToggle({ prefsStorage, t }) {
  const storage = noticePrefsStorage(prefsStorage)
  const [prefs, setPrefs] = React.useState(() => readNoticePrefs(storage))
  const label = prefs.enabled ? t('notify.toggleOn') : t('notify.toggleOff')
  const toggle = () => {
    const next = { ...prefs, enabled: !prefs.enabled }
    writeNoticePrefs(storage, next)
    setPrefs(next)
  }
  return (
    <button
      type="button"
      className="dshBotsBtn"
      data-action="toggle-notifications"
      aria-pressed={prefs.enabled}
      onClick={toggle}
    >
      {label}
    </button>
  )
}

/**
 * Bot home panel.
 *
 * Beyond the brief's `{ store, api, sessions, ui, locale, onOpenCreate,
 * onOpenSettings, onOpenPublish, onOpenMarket }`, the slot injects `runtime`
 * (guide `linkSession`, avatar loading and approval answers) and `t` (the
 * namespaced translator); both are optional so tests can pass either.
 */
export function BotHomePage({
  store,
  api,
  runtime,
  sessions,
  ui,
  locale,
  t: tProp,
  onOpenCreate,
  onOpenSettings,
  onOpenPublish,
  onOpenMarket,
  historySlot,
  pendingMenuAction,
  onClearMenuAction,
  now,
  onCreateFromSession,
  onLinkSession,
  onOpenSession,
  onOpenRoom,
  prefsStorage,
  notice
}) {
  void pendingMenuAction
  void onClearMenuAction
  const snapshot = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const t = useTranslator(locale, tProp)
  const [needsYouOpen, setNeedsYouOpen] = React.useState(false)
  const [createRoomOpen, setCreateRoomOpen] = React.useState(false)
  const [guideError, setGuideError] = React.useState('')
  const state = snapshot.bots?.value ?? null
  const bots = Array.isArray(state?.bots)
    ? state.bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
    : []
  const mainBotId = mainBotIdOf(state, bots)
  const ordered = orderBots(bots, mainBotId)
  const work = state && state.work && typeof state.work === 'object' ? state.work : {}
  const approvals = collectApprovals(work, state)
  const mainBot = mainBotOf(bots, mainBotId)
  const mainBotReady = mainBot !== undefined
    && typeof mainBot.sessionId === 'string'
    && mainBot.sessionId.trim() !== ''
  const needsYou = needsYouItems({
    approvals,
    questions: state?.questions && typeof state.questions === 'object' ? state.questions : {},
    views: state?.views && typeof state.views === 'object' ? state.views : {},
    inbox: state?.live?.inbox ?? state?.inbox ?? null,
    bots: ordered
  })
  const needsYouForBot = botId => needsYou.filter(item => item.botId === botId).length
  const bindings = snapshot.desktop?.bindings && typeof snapshot.desktop.bindings === 'object' ? snapshot.desktop.bindings : {}
  const desktopStatus = snapshot.desktop?.status
  const onboardingReady = desktopStatus === undefined || desktopStatus === 'ready'
  const showGuide = snapshot.desktop?.onboarding?.guideSeen === false && onboardingReady
  const botsStatus = snapshot.bots?.status ?? 'idle'
  const botsError = bucketErrorText(t, snapshot.bots, 'home.loadFailed')
  const catalog = snapshot.catalog ?? {}
  const entries = Array.isArray(catalog.entries) ? catalog.entries : []
  const enterpriseEntries = entries.filter(entry => entry && entry.sourceType === 'enterprise')
  const teamEntries = entries.filter(entry => entry && entry.sourceType === 'team')
  const historyContent = typeof historySlot === 'function' ? historySlot() : historySlot

  React.useEffect(() => {
    if (needsYouOpen && needsYou.length === 0) setNeedsYouOpen(false)
  }, [needsYouOpen, needsYou.length])

  const retryCatalog = React.useCallback(() => {
    if (typeof store.refreshCatalog === 'function') return store.refreshCatalog({ force: true })
    return undefined
  }, [store])
  const retryBots = React.useCallback(() => {
    if (typeof store.refreshBots === 'function') return store.refreshBots()
    return undefined
  }, [store])
  const refreshBots = React.useCallback(async () => {
    if (typeof store.refreshBots === 'function') await store.refreshBots()
  }, [store])
  const handleAnswer = React.useCallback(async args => {
    if (typeof store.answerApproval === 'function') return store.answerApproval(args)
    const result = await runtime?.answerApproval?.(args)
    await refreshBots()
    return result
  }, [store, runtime, refreshBots])
  const handleAnswerQuestion = React.useCallback(async ({ sessionId, questionId, answer }) => {
    const adapted = hostQuestionAnswer(answer, questionId)
    const empty = adapted === null || typeof adapted !== 'object'
      || ((Array.isArray(adapted.selected) ? adapted.selected.length : 0) === 0
        && !(typeof adapted.custom === 'string' && adapted.custom.trim() !== ''))
    let result
    if (empty && typeof runtime?.dismissQuestion === 'function') {
      result = await runtime.dismissQuestion(sessionId)
    } else {
      result = await runtime?.answerQuestion?.({ sessionId, questionId, answer: adapted })
    }
    await refreshBots()
    return result
  }, [runtime, refreshBots])
  const handleAnswerView = React.useCallback(async ({ sessionId, viewId, action, values }) => {
    const result = await runtime?.viewReply?.({ sessionId, viewId, action, values: values ?? {} })
    await refreshBots()
    return result
  }, [runtime, refreshBots])
  const handleDismiss = React.useCallback(async ({ kind, sessionId }) => {
    const result = kind === 'question'
      ? await runtime?.dismissQuestion?.(sessionId)
      : await runtime?.dismissView?.(sessionId)
    await refreshBots()
    return result
  }, [runtime, refreshBots])
  const handleTalkToMain = React.useCallback(async () => {
    if (!mainBotReady) return
    try {
      await openBotConversation({ bot: mainBot, ui, sessions })
    } catch {
      // Keep the primary entry interactive so the user can retry.
    }
  }, [mainBot, mainBotReady, ui, sessions])
  const handleOpenBot = React.useCallback(async target => {
    const botId = typeof target === 'string'
      ? target
      : typeof target?.id === 'string'
        ? target.id
        : typeof target?.botId === 'string'
          ? target.botId
          : ''
    const sessionId = typeof target === 'string' || target === null || typeof target !== 'object'
      ? ''
      : typeof target.sessionId === 'string'
        ? target.sessionId
        : ''
    const bot = ordered.find(candidate =>
      (botId !== '' && candidate.id === botId)
      || (sessionId !== '' && candidate.sessionId === sessionId)
    ) ?? (target && typeof target === 'object' ? target : null)
    if (!bot) return
    try {
      await openBotConversation({ bot, ui, sessions })
    } catch {
      // Keep the work row interactive so the user can retry.
    }
  }, [ordered, ui, sessions])
  const rooms = Array.isArray(state?.rooms) ? state.rooms : []
  const openCreateRoom = React.useCallback(() => {
    if (bots.length < 2) return
    setCreateRoomOpen(true)
  }, [bots.length])
  const closeCreateRoom = React.useCallback(() => setCreateRoomOpen(false), [])
  const handleCreateRoom = React.useCallback(async draft => {
    if (!runtime || typeof runtime.createRoom !== 'function') throw new Error(t('error.failed'))
    const created = await runtime.createRoom(draft)
    const roomId = typeof created?.id === 'string'
      ? created.id
      : typeof created?.roomId === 'string'
        ? created.roomId
        : ''
    // The host's create-room endpoint currently forwards only members/name/
    // admin/avatar; apply mode and notice afterwards via update-room.
    const mode = draft && typeof draft.mode === 'string' && draft.mode !== '' && draft.mode !== 'admin'
      ? draft.mode
      : ''
    const notice = draft && typeof draft.notice === 'string' ? draft.notice.trim() : ''
    if (roomId !== '' && (mode !== '' || notice !== '')) {
      if (typeof runtime.updateRoom !== 'function') {
        throw new Error(t('group.createSettingsFailed', { message: t('error.failed') }))
      }
      try {
        await runtime.updateRoom({
          id: roomId,
          ...(mode !== '' ? { mode } : {}),
          ...(notice !== '' ? { notice } : {})
        })
      } catch (failure) {
        try {
          if (store && typeof store.refreshBots === 'function') await store.refreshBots()
        } catch {
          // The room already exists; refreshing the list is best-effort.
        }
        throw new Error(t('group.createSettingsFailed', { message: errorMessage(t, failure) }))
      }
    }
    try {
      if (store && typeof store.refreshBots === 'function') await store.refreshBots()
    } catch {
      // The room already exists; refreshing the list is best-effort.
    }
    setCreateRoomOpen(false)
    if (roomId !== '' && typeof onOpenRoom === 'function') onOpenRoom(roomId)
    return created
  }, [runtime, store, onOpenRoom, t])

  let myBotsBody
  if (ordered.length > 0) {
    const inboxForStatus = state?.inbox ?? state?.live?.inbox ?? null
    const workItemsForStatus = Array.isArray(snapshot.works?.items) ? snapshot.works.items : []
    myBotsBody = (
      <div className="dshBotsGrid">
        {ordered.map(bot => {
          const pendingCount = needsYouForBot(bot.id)
          const status = botCardStatusOf(bot.id, {
            work,
            approvals,
            inbox: inboxForStatus,
            works: workItemsForStatus,
            bots: ordered,
            pendingNeedsYou: pendingCount > 0
          })
          return (
            <BotCard
              key={bot.id}
              bot={bot}
              mainBotId={mainBotId}
              status={status}
              binding={bindingForBot(bindings, bot.id)}
              needsYouCount={pendingCount}
              runtime={runtime}
              sessions={sessions}
              ui={ui}
              locale={locale}
              t={t}
              onOpenSettings={onOpenSettings}
              onOpenPublish={onOpenPublish}
              onOpenNeedsYou={() => setNeedsYouOpen(true)}
            />
          )
        })}
      </div>
    )
  } else if (botsStatus === 'loading' || botsStatus === 'idle') {
    myBotsBody = <div className="dshBotsLoading">{t('common.loading')}</div>
  } else if (botsStatus === 'error') {
    myBotsBody = (
      <div className="dshBotsEmpty">
        <p className="dshBotsError" role="alert">{botsError}</p>
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          onClick={() => { void Promise.resolve(retryBots()).catch(() => {}) }}
        >
          {t('common.retry')}
        </button>
      </div>
    )
  } else {
    myBotsBody = <div className="dshBotsEmpty">{t('home.myBotsEmpty')}</div>
  }

  return (
    <div className="dshBotsPage" data-dsh-bots="home">
      <header className="dshBotsHeader">
        <div>
          <h2 className="dshBotsTitle">{t('home.title')}</h2>
          <p className="dshBotsSubtitle">{t('home.subtitle')}</p>
        </div>
        <div className="dshBotsRow">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary"
            data-action="talk-to-main"
            disabled={!mainBotReady}
            onClick={() => { void handleTalkToMain() }}
          >
            {t('home.talkToMain')}
          </button>
          <button
            type="button"
            className="dshBotsBtn"
            data-action="new-group"
            disabled={bots.length < 2}
            onClick={openCreateRoom}
          >
            {t('home.newGroup')}
          </button>
          <button type="button" className="dshBotsBtn dshBotsBtnPrimary" onClick={() => onOpenCreate?.('blank')}>
            {t('home.newBot')}
          </button>
          <button type="button" className="dshBotsBtn" onClick={() => onOpenMarket?.()}>
            {t('home.market')}
          </button>
          <NotificationToggle prefsStorage={prefsStorage} t={t} />
        </div>
      </header>
      {!mainBotReady ? (
        <p className="dshBotsHint" role="status" data-talk-main-unavailable>
          {t('home.talkMainUnavailable')}
        </p>
      ) : null}
      {bots.length < 2 ? (
        <p className="dshBotsHint" role="status" data-new-group-hint>
          {t('home.newGroupHint')}
        </p>
      ) : null}
      {typeof notice === 'string' && notice !== '' ? (
        <p className="dshBotsHint" role="status" data-bot-create-notice>{notice}</p>
      ) : null}
      {showGuide ? (
        <GuideCard
          snapshot={snapshot}
          store={store}
          runtime={runtime}
          sessions={sessions}
          t={t}
          error={guideError}
          onError={setGuideError}
        />
      ) : null}
      {!showGuide && guideError !== '' ? <p className="dshBotsError" role="alert">{guideError}</p> : null}
      <section className="dshBotsSection" data-dsh-bots-section="my-bots">
        <div className="dshBotsSectionHead">
          <h3 className="dshBotsSectionTitle">{t('home.myBots')}</h3>
        </div>
        {myBotsBody}
      </section>
      <CollabPanel
        store={store}
        runtime={runtime}
        bots={ordered}
        rooms={rooms}
        approvals={approvals}
        t={t}
        now={now}
        onOpenBot={handleOpenBot}
        onOpenRoom={onOpenRoom}
      />
      <TaskOverview
        store={store}
        bots={ordered}
        rooms={rooms}
        t={t}
        now={now}
        onOpenRoom={onOpenRoom}
        onOpenBot={handleOpenBot}
        onNewGroup={openCreateRoom}
      />
      <CatalogSection
        sourceType="enterprise"
        title={t('home.enterpriseBots')}
        entries={enterpriseEntries}
        catalog={catalog}
        bindings={bindings}
        onOpenCreate={onOpenCreate}
        onRetry={retryCatalog}
        locale={locale}
        t={t}
      />
      <CatalogSection
        sourceType="team"
        title={t('home.teamBots')}
        entries={teamEntries}
        catalog={catalog}
        bindings={bindings}
        onOpenCreate={onOpenCreate}
        onRetry={retryCatalog}
        locale={locale}
        t={t}
      />
      <section className="dshBotsSection" data-dsh-bots-section="history">
        <div className="dshBotsSectionHead">
          <h3 className="dshBotsSectionTitle">{t('home.history')}</h3>
        </div>
        {historyContent !== undefined && historyContent !== null ? (
          historyContent
        ) : (
          <HistorySection
            store={store}
            sessions={sessions}
            runtime={runtime}
            api={api}
            ui={ui}
            t={t}
            locale={locale}
            now={now}
            onCreateFromSession={onCreateFromSession}
            onLinkSession={onLinkSession}
            onOpenSession={onOpenSession}
          />
        )}
      </section>
      <section className="dshBotsSection" data-dsh-bots-section="temp-chat">
        <div className="dshBotsRow">
          <button type="button" className="dshBotsBtn" onClick={() => ui?.startSession?.()}>
            {t('home.tempChat')}
          </button>
          <span className="dshBotsHint">{t('home.tempHint')}</span>
        </div>
      </section>
      {needsYouOpen ? (
        <NeedsYouSheet
          items={needsYou}
          bots={ordered}
          onAnswerApproval={handleAnswer}
          onAnswerQuestion={handleAnswerQuestion}
          onAnswerView={handleAnswerView}
          onDismiss={handleDismiss}
          onOpenBot={botId => {
            setNeedsYouOpen(false)
            const bot = ordered.find(candidate => candidate.id === botId)
            if (bot) onOpenSettings?.(bot)
          }}
          onOpenSettings={botId => {
            setNeedsYouOpen(false)
            const bot = ordered.find(candidate => candidate.id === botId)
            if (bot) onOpenSettings?.(bot)
          }}
          onClose={() => setNeedsYouOpen(false)}
          t={t}
          locale={locale}
        />
      ) : null}
      {createRoomOpen ? (
        <CreateRoomDialog
          bots={bots}
          mainBotId={mainBotId}
          t={t}
          onClose={closeCreateRoom}
          onCreate={handleCreateRoom}
        />
      ) : null}
    </div>
  )
}

export function BotsShell(props = {}) {
  const {
    store,
    api,
    runtime,
    sessions,
    ui,
    locale,
    t,
    layout,
    onOpenCreate,
    onOpenSettings,
    onOpenPublish,
    onOpenMarket,
    historySlot,
    menuActionStore,
    onOpenRoom,
    onOpenRoomBoard,
    groupNav,
    now
  } = props
  const subscribeMenuAction = React.useCallback(listener => {
    if (menuActionStore && typeof menuActionStore.subscribe === 'function') {
      const unsubscribe = menuActionStore.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [menuActionStore])
  const getMenuActionSnapshot = React.useCallback(() => {
    if (menuActionStore && typeof menuActionStore.getSnapshot === 'function') return menuActionStore.getSnapshot()
    return null
  }, [menuActionStore])
  const pendingMenuAction = React.useSyncExternalStore(
    subscribeMenuAction,
    getMenuActionSnapshot,
    getMenuActionSnapshot
  )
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
  const shellBots = React.useMemo(() => {
    const state = storeSnapshot?.bots?.value ?? null
    const rawBots = Array.isArray(state?.bots)
      ? state.bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
      : []
    const mainBotId = mainBotIdOf(state, rawBots)
    return orderBots(rawBots, mainBotId)
  }, [storeSnapshot])
  const subscribeGroupNav = React.useCallback(listener => {
    if (groupNav && typeof groupNav.subscribe === 'function') {
      const unsubscribe = groupNav.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [groupNav])
  const getGroupNavSnapshot = React.useCallback(() => {
    if (groupNav && typeof groupNav.getSnapshot === 'function') return groupNav.getSnapshot()
    return null
  }, [groupNav])
  const groupNavSnapshot = React.useSyncExternalStore(
    subscribeGroupNav,
    getGroupNavSnapshot,
    getGroupNavSnapshot
  )
  const activeRoomId = typeof groupNavSnapshot?.roomId === 'string' && groupNavSnapshot.roomId !== ''
    ? groupNavSnapshot.roomId
    : null
  const activeRoom = React.useMemo(() => {
    if (activeRoomId === null) return null
    const rawRooms = storeSnapshot?.bots?.value?.rooms
    const list = Array.isArray(rawRooms) ? rawRooms : []
    return list.find(room => room && typeof room === 'object' && room.id === activeRoomId) ?? null
  }, [activeRoomId, storeSnapshot])
  const handleOpenRoom = React.useCallback(roomId => {
    if (typeof roomId !== 'string' || roomId === '') return
    if (groupNav && typeof groupNav.open === 'function') {
      groupNav.open(roomId)
      return
    }
    if (typeof onOpenRoom === 'function') onOpenRoom(roomId)
  }, [groupNav, onOpenRoom])
  const closeRoom = React.useCallback(() => {
    if (groupNav && typeof groupNav.close === 'function') groupNav.close()
  }, [groupNav])
  const clearMenuAction = React.useCallback(() => {
    if (menuActionStore && typeof menuActionStore.clear === 'function') menuActionStore.clear()
  }, [menuActionStore])
  const tr = useTranslator(locale, t)
  const [historyDialog, setHistoryDialog] = React.useState(null)
  const [createState, setCreateState] = React.useState({ open: false, mode: 'blank', entry: null })
  const [createNotice, setCreateNotice] = React.useState('')
  const [publishState, setPublishState] = React.useState({ open: false, bot: null, existing: null })
  const [publishNotice, setPublishNotice] = React.useState('')
  const [settingsState, setSettingsState] = React.useState({ open: false, bot: null })
  const [roomSettingsState, setRoomSettingsState] = React.useState(null)
  const [roomBoardState, setRoomBoardState] = React.useState(null)

  const openRoomBoard = React.useCallback(room => {
    const candidate = room && typeof room === 'object' && typeof room.id === 'string' && room.id !== ''
      ? room
      : activeRoom
    if (!candidate || typeof candidate.id !== 'string' || candidate.id === '') return
    setRoomBoardState(candidate)
    if (typeof onOpenRoomBoard === 'function') onOpenRoomBoard(candidate)
  }, [activeRoom, onOpenRoomBoard])

  const closeRoomBoard = React.useCallback(() => {
    setRoomBoardState(null)
  }, [])

  const handleRoomBoardChanged = React.useCallback(async () => {
    if (!store || typeof store.refreshBots !== 'function') return
    try {
      await store.refreshBots()
    } catch {
      // The mutation succeeded; refreshing the list is best-effort.
    }
  }, [store])

  const openRoomSettings = React.useCallback(room => {
    const candidate = room && typeof room === 'object' && typeof room.id === 'string' && room.id !== ''
      ? room
      : activeRoom
    if (!candidate || typeof candidate.id !== 'string' || candidate.id === '') return
    setRoomSettingsState(candidate)
  }, [activeRoom])

  const closeRoomSettings = React.useCallback(() => {
    setRoomSettingsState(null)
  }, [])

  const handleRoomSettingsSave = React.useCallback(async patch => {
    if (!runtime || typeof runtime.updateRoom !== 'function') throw new Error(tr('error.failed'))
    await runtime.updateRoom(patch)
    try {
      if (store && typeof store.refreshBots === 'function') await store.refreshBots()
    } catch {
      // The update succeeded; refreshing the list is best-effort.
    }
    setRoomSettingsState(null)
  }, [runtime, store, tr])

  const handleRoomSettingsDelete = React.useCallback(async roomId => {
    if (!runtime || typeof runtime.deleteRoom !== 'function') throw new Error(tr('error.failed'))
    await runtime.deleteRoom(roomId)
    try {
      if (store && typeof store.refreshBots === 'function') await store.refreshBots()
    } catch {
      // The group was deleted; refreshing the list is best-effort.
    }
    setRoomSettingsState(null)
    closeRoom()
  }, [runtime, store, tr, closeRoom])

  const settingsRoom = React.useMemo(() => {
    if (roomSettingsState === null) return null
    const rawRooms = storeSnapshot?.bots?.value?.rooms
    const list = Array.isArray(rawRooms) ? rawRooms : []
    return list.find(candidate =>
      candidate && typeof candidate === 'object' && candidate.id === roomSettingsState.id
    ) ?? roomSettingsState
  }, [roomSettingsState, storeSnapshot])

  const roomBoard = React.useMemo(() => {
    if (roomBoardState === null) return null
    const rawRooms = storeSnapshot?.bots?.value?.rooms
    const list = Array.isArray(rawRooms) ? rawRooms : []
    return list.find(candidate =>
      candidate && typeof candidate === 'object' && candidate.id === roomBoardState.id
    ) ?? roomBoardState
  }, [roomBoardState, storeSnapshot])

  const openCreate = React.useCallback((mode, entry) => {
    const nextMode = mode === 'market' ? 'market' : 'blank'
    setCreateNotice('')
    setPublishNotice('')
    setPublishState(prev => ({ ...prev, open: false }))
    setCreateState({ open: true, mode: nextMode, entry: entry ?? null })
    if (typeof onOpenCreate === 'function') onOpenCreate(nextMode, entry)
  }, [onOpenCreate])

  const closeCreate = React.useCallback(() => {
    setCreateState(prev => ({ ...prev, open: false }))
  }, [])

  const handleWizardCreated = React.useCallback(async (bot, options) => {
    setCreateState(prev => ({ ...prev, open: false }))
    if (options && options.credentialsHint === true) {
      setCreateNotice(tr('create.credentialsHint'))
    }
    const resolved = resolveCreatedBotSession(store, bot)
    if (resolved.sessionId !== '') {
      try {
        await openBotConversation({
          bot: { ...(resolved.bot && typeof resolved.bot === 'object' ? resolved.bot : {}), sessionId: resolved.sessionId },
          ui,
          sessions
        })
      } catch {
        setCreateNotice(tr('create.botNotFound'))
      }
      return
    }
    setCreateNotice(tr('create.botNotFound'))
    try {
      layout?.selectPanel?.('bots')
    } catch {
      // The home panel is already selected.
    }
  }, [tr, store, ui, sessions, layout])

  React.useEffect(() => {
    if (pendingMenuAction === null || pendingMenuAction === undefined) return
    const sessionId = pendingMenuAction.sessionId
    if (typeof sessionId !== 'string' || sessionId.trim() === '') {
      clearMenuAction()
      return
    }
    const kind = pendingMenuAction.kind === 'link-session' ? 'link-session' : 'create-from-session'
    setHistoryDialog({ kind, sessionId, displayTitle: pendingMenuAction.displayTitle })
  }, [pendingMenuAction, clearMenuAction])

  const closeHistoryDialog = React.useCallback(() => {
    setHistoryDialog(null)
    clearMenuAction()
  }, [clearMenuAction])

  const openHistoryDialog = React.useCallback((kind, sessionId, displayTitle) => {
    if (typeof sessionId !== 'string' || sessionId === '') return
    setHistoryDialog({ kind, sessionId, displayTitle })
  }, [])

  const handleCreateFromSession = React.useCallback((sessionId, displayTitle) => {
    openHistoryDialog('create-from-session', sessionId, displayTitle)
  }, [openHistoryDialog])

  const handleLinkSession = React.useCallback((sessionId, displayTitle) => {
    openHistoryDialog('link-session', sessionId, displayTitle)
  }, [openHistoryDialog])

  const handleOpenSession = React.useCallback(async sessionId => {
    if (typeof sessionId !== 'string' || sessionId === '') return
    try {
      if (typeof sessions?.refresh === 'function') await sessions.refresh()
      if (typeof ui?.openSession === 'function') ui.openSession(sessionId, 'explicit-session')
    } catch {
      // Keep the history row interactive.
    }
  }, [sessions, ui])

  const handleCreateDone = React.useCallback(async linkedSessionId => {
    closeHistoryDialog()
    if (typeof linkedSessionId === 'string' && linkedSessionId !== '') {
      try {
        await openBotConversation({ bot: { sessionId: linkedSessionId }, ui, sessions })
      } catch {
        // The conversation remains available in history.
      }
      return
    }
    try {
      layout?.selectPanel?.('bots')
    } catch {
      // The home panel is already selected.
    }
  }, [closeHistoryDialog, ui, sessions, layout])

  const handleLinkDone = React.useCallback(async botId => {
    const bot = shellBots.find(candidate => candidate.id === botId)
    closeHistoryDialog()
    if (bot && typeof bot.sessionId === 'string' && bot.sessionId !== '') {
      try {
        await openBotConversation({ bot, ui, sessions })
      } catch {
        // The Bot conversation remains available from the home panel.
      }
      return
    }
    try {
      layout?.selectPanel?.('bots')
    } catch {
      // The home panel is already selected.
    }
  }, [shellBots, closeHistoryDialog, ui, sessions, layout])

  const openMarket = React.useCallback(() => {
    if (typeof onOpenMarket === 'function') {
      onOpenMarket()
      return
    }
    try {
      layout?.selectPanel?.('bot-market')
    } catch {
      // The market panel is not registered yet.
    }
  }, [layout, onOpenMarket])

  const openPublishDialog = React.useCallback((bot, existing) => {
    const candidate = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : null
    const entry = candidate && candidate.entry && typeof candidate.entry === 'object' && !Array.isArray(candidate.entry)
      ? candidate.entry
      : candidate
    setCreateNotice('')
    setPublishState({
      open: true,
      bot: bot && typeof bot === 'object' && !Array.isArray(bot) ? bot : null,
      existing: entry
    })
    if (typeof onOpenPublish === 'function') onOpenPublish(bot, existing)
  }, [onOpenPublish])

  const closePublishDialog = React.useCallback(() => {
    setPublishState(prev => ({ ...prev, open: false }))
  }, [])

  const handlePublished = React.useCallback(async result => {
    setPublishState(prev => ({ ...prev, open: false }))
    const version = typeof result?.version === 'string' ? result.version : ''
    const scope = result?.scope === 'enterprise' ? 'enterprise' : 'team'
    const scopeLabel = tr(
      scope === 'enterprise' ? 'publish.publishedScopeEnterprise' : 'publish.publishedScopeTeam'
    )
    setPublishNotice(tr('publish.published', { version, scope: scopeLabel }))
    try {
      if (store && typeof store.refreshCatalog === 'function') await store.refreshCatalog({ force: true })
    } catch {
      // Catalog refresh is best-effort; the publication already succeeded.
    }
  }, [tr, store])

  const settingsBot = React.useMemo(() => {
    if (!settingsState.bot || typeof settingsState.bot !== 'object') return null
    const id = typeof settingsState.bot.id === 'string' ? settingsState.bot.id : ''
    return shellBots.find(candidate => candidate.id === id) ?? settingsState.bot
  }, [settingsState.bot, shellBots])

  const openSettingsDialog = React.useCallback(bot => {
    const candidate = bot && typeof bot === 'object' && !Array.isArray(bot) ? bot : null
    setSettingsState({ open: true, bot: candidate })
    if (typeof onOpenSettings === 'function') onOpenSettings(bot)
  }, [onOpenSettings])

  const closeSettingsDialog = React.useCallback(() => {
    setSettingsState(prev => ({ ...prev, open: false }))
  }, [])

  const handleSettingsChanged = React.useCallback(async (updated, options) => {
    if (options && options.deleted === true) {
      setSettingsState({ open: false, bot: null })
    } else if (updated && typeof updated === 'object' && !Array.isArray(updated)) {
      setSettingsState(prev => ({ ...prev, bot: { ...(prev.bot ?? {}), ...updated } }))
    }
    try {
      if (store && typeof store.refreshBots === 'function') await store.refreshBots()
    } catch {
      // Bot refresh is best-effort after a settings mutation.
    }
    try {
      if (store && typeof store.refreshDesktop === 'function') await store.refreshDesktop()
    } catch {
      // Binding/template refresh is best-effort after a settings mutation.
    }
  }, [store])

  const handleSettingsPublish = React.useCallback(bot => {
    setSettingsState(prev => ({ ...prev, open: false }))
    openPublishDialog(bot)
  }, [openPublishDialog])

  const shellNotice = [publishNotice, createNotice]
    .filter(text => typeof text === 'string' && text.trim() !== '')
    .join(' ')
  return (
    <React.Fragment>
      {activeRoom !== null ? (
        <GroupChatPage
          room={activeRoom}
          bots={shellBots}
          store={store}
          runtime={runtime}
          t={tr}
          now={now}
          onBack={closeRoom}
          onOpenSettings={openRoomSettings}
          onOpenRoomBoard={openRoomBoard}
        />
      ) : (
        <BotHomePage
          store={store}
          api={api}
          runtime={runtime}
          sessions={sessions}
          ui={ui}
          locale={locale}
          t={t}
          now={now}
          notice={shellNotice}
          onOpenCreate={openCreate}
          onOpenSettings={openSettingsDialog}
          onOpenPublish={openPublishDialog}
          onOpenMarket={openMarket}
          historySlot={historySlot}
          pendingMenuAction={pendingMenuAction}
          onClearMenuAction={clearMenuAction}
          onCreateFromSession={handleCreateFromSession}
          onLinkSession={handleLinkSession}
          onOpenSession={handleOpenSession}
          onOpenRoom={handleOpenRoom}
        />
      )}
      <BotCreateWizard
        open={createState.open}
        mode={createState.mode}
        entry={createState.entry}
        bots={shellBots}
        catalog={storeSnapshot?.catalog ?? null}
        store={store}
        runtime={runtime}
        api={api}
        ui={ui}
        locale={locale}
        t={tr}
        onClose={closeCreate}
        onCreated={handleWizardCreated}
      />
      <BotPublishDialog
        open={publishState.open}
        bot={publishState.bot}
        existing={publishState.existing}
        bots={shellBots}
        runtime={runtime}
        api={api}
        locale={locale}
        t={tr}
        categories={storeSnapshot?.catalog?.categories ?? null}
        onClose={closePublishDialog}
        onPublished={handlePublished}
      />
      <BotSettingsDialog
        open={settingsState.open}
        bot={settingsBot}
        bots={shellBots}
        store={store}
        runtime={runtime}
        api={api}
        ui={ui}
        locale={locale}
        t={tr}
        onClose={closeSettingsDialog}
        onChanged={handleSettingsChanged}
        onOpenPublish={handleSettingsPublish}
      />
      {historyDialog !== null && historyDialog.kind === 'create-from-session' ? (
        <CreateBotFromSessionDialog
          open
          sessionId={historyDialog.sessionId}
          displayTitle={historyDialog.displayTitle}
          bots={shellBots}
          store={store}
          runtime={runtime}
          api={api}
          ui={ui}
          locale={locale}
          t={t}
          onClose={closeHistoryDialog}
          onDone={handleCreateDone}
        />
      ) : null}
      {historyDialog !== null && historyDialog.kind === 'link-session' ? (
        <LinkSessionDialog
          open
          sessionId={historyDialog.sessionId}
          displayTitle={historyDialog.displayTitle}
          bots={shellBots}
          store={store}
          runtime={runtime}
          api={api}
          locale={locale}
          t={t}
          onClose={closeHistoryDialog}
          onDone={handleLinkDone}
        />
      ) : null}
      {settingsRoom !== null ? (
        <RoomSettingsDialog
          room={settingsRoom}
          bots={shellBots}
          t={tr}
          onClose={closeRoomSettings}
          onSave={handleRoomSettingsSave}
          onDelete={handleRoomSettingsDelete}
        />
      ) : null}
      {roomBoard !== null ? (
        <RoomBoardDialog
          room={roomBoard}
          bots={shellBots}
          works={storeSnapshot?.works?.items ?? []}
          state={storeSnapshot?.bots?.value ?? null}
          runtime={runtime}
          t={tr}
          onClose={closeRoomBoard}
          onChanged={handleRoomBoardChanged}
        />
      ) : null}
    </React.Fragment>
  )
}
