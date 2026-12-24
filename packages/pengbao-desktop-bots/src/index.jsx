import React from 'react'
import { createBotFeed } from './bot-feed.js'
import { createDesktopBotsApi } from './bot-desktop-api.js'
import { createBotRuntime } from './bot-runtime.js'
import { dictionaries, LOCALE_NS, resolveMessage } from './locales.js'
import { createBotsStore } from './store.js'
import { createBotGroupNav } from './bot-group-nav.js'
import { createBotNotifier } from './bot-notifications.js'
import { createNoticeController } from './notice-model.js'
import { BOTS_CSS, BOTS_STYLE_ID } from './styles.js'
import { BotGlyph, BotsShell } from './bot-home.jsx'
import { BotCreateWizard } from './bot-create.jsx'
import { BotMarketPage } from './bot-market.jsx'
import { BotPublishDialog, BotPublishTargetPicker } from './bot-publish.jsx'
import { PhoneGlyph, PhoneRemotePanel } from './phone-panel.jsx'
import { openBotConversation } from './bot-model.js'
import {
  BotWorkspacesCollection,
  createBotMenuActionStore,
  createBotSessionMenuItems
} from './bot-sidebar.jsx'

export const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'layout']

let hostLocale = null
let layoutService = null
let workspaceUi = null
let botsRuntime = null
let botsApi = null
let botsStore = null
let botsNotifier = null
let botsMenuAction = null
let botsGroupNav = null

function mountStyles() {
  if (typeof document === 'undefined') return () => {}
  const existing = document.getElementById(BOTS_STYLE_ID)
  if (existing !== null && existing !== undefined) {
    return () => {
      try {
        existing.remove()
      } catch {
        // Already detached.
      }
    }
  }
  const style = document.createElement('style')
  style.id = BOTS_STYLE_ID
  style.textContent = BOTS_CSS
  document.head.appendChild(style)
  return () => {
    try {
      style.remove()
    } catch {
      // Already detached.
    }
  }
}

export function apply(ctx) {
  hostLocale = ctx.locale
  layoutService = ctx.layout ?? null
  workspaceUi = ctx.uiWorkspace ?? null
  const t = ctx.locale.bind(LOCALE_NS)

  ctx.effect(() => ctx.locale.register(LOCALE_NS, dictionaries))
  ctx.effect(() => mountStyles())

  const runtime = createBotRuntime()
  const api = createDesktopBotsApi()
  const feed = createBotFeed()
  let prefsStorage
  try {
    prefsStorage = typeof globalThis === 'undefined' ? undefined : globalThis.localStorage
  } catch {
    prefsStorage = undefined
  }
  const notifier = createBotNotifier({
    windowRef: typeof window === 'undefined' ? undefined : window,
    docRef: typeof document === 'undefined' ? undefined : document,
    prefsStorage,
    feedNotices: true,
    locale: () => localeTagOf(ctx.locale),
    onOpen: ({ botId, sessionId }) => {
      let bot = null
      try {
        const snapshot = store?.getSnapshot?.()
        const list = Array.isArray(snapshot?.bots?.value?.bots) ? snapshot.bots.value.bots : []
        const match = list.find(candidate => candidate && candidate.id === botId)
        if (match) bot = { ...match }
      } catch {
        // Fall back to the ids carried by the notification.
      }
      if (bot === null) bot = { id: botId }
      if ((typeof bot.sessionId !== 'string' || bot.sessionId === '') && typeof sessionId === 'string' && sessionId !== '') {
        bot.sessionId = sessionId
      }
      if (typeof bot.sessionId !== 'string' || bot.sessionId === '') return
      try {
        const opening = openBotConversation({ bot, ui: workspaceUi, sessions: ctx.sessions })
        if (opening && typeof opening.catch === 'function') opening.catch(() => {})
      } catch {
        // Opening the conversation from a notification is best-effort.
      }
    }
  })
  const store = createBotsStore({ runtime, feed, api, sessions: ctx.sessions, now: Date.now, notifier })
  const menuActionStore = createBotMenuActionStore()
  const groupNav = createBotGroupNav()
  const openRoom = roomId => {
    groupNav.open(roomId)
    try {
      if (layoutService && typeof layoutService.selectPanel === 'function') layoutService.selectPanel('bots')
    } catch {
      // The bots panel is already selected or unavailable.
    }
  }
  const desktopNotify = ({ title, body, tag, onClick } = {}) => {
    let ctor = null
    try {
      if (typeof window !== 'undefined' && window && typeof window.Notification === 'function') {
        ctor = window.Notification
      } else if (typeof globalThis !== 'undefined' && typeof globalThis.Notification === 'function') {
        ctor = globalThis.Notification
      }
    } catch {
      ctor = null
    }
    if (typeof ctor !== 'function') return null
    try {
      const permission = ctor.permission
      if (typeof permission === 'string' && permission !== '' && permission !== 'granted') return null
      const instance = new ctor(typeof title === 'string' ? title : '', {
        body: typeof body === 'string' ? body : '',
        tag: typeof tag === 'string' ? tag : ''
      })
      if (instance && typeof instance === 'object') {
        instance.onclick = () => {
          try {
            if (typeof instance.close === 'function') instance.close()
          } catch {
            // Closing is best-effort.
          }
          try {
            if (typeof onClick === 'function') onClick()
          } catch {
            // Click handling must never break the notification bridge.
          }
        }
      }
      return instance
    } catch {
      return null
    }
  }
  const noticeController = createNoticeController({
    notify: desktopNotify,
    prefsStorage,
    t: (key, params) => {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
      return resolveMessage(localeTagOf(ctx.locale) || 'en', key, params)
    },
    getState: () => botsStore?.getSnapshot()?.bots?.value ?? {},
    onOpenTarget: target => {
      if (target === null || typeof target !== 'object') return
      if (target.kind === 'room' && typeof target.roomId === 'string' && target.roomId !== '') {
        try {
          groupNav.open(target.roomId)
        } catch {
          // Navigation is best-effort from a notification click.
        }
        try {
          if (layoutService && typeof layoutService.selectPanel === 'function') layoutService.selectPanel('bots')
        } catch {
          // The bots panel is already selected or unavailable.
        }
        return
      }
      if (target.kind !== 'bot' || typeof target.botId !== 'string' || target.botId === '') return
      let bot = null
      try {
        const snapshot = botsStore?.getSnapshot?.()
        const list = Array.isArray(snapshot?.bots?.value?.bots) ? snapshot.bots.value.bots : []
        const match = list.find(candidate => candidate && candidate.id === target.botId)
        if (match) bot = match
      } catch {
        bot = null
      }
      if (bot === null) return
      try {
        const opening = openBotConversation({ bot, ui: workspaceUi, sessions: ctx.sessions })
        if (opening && typeof opening.catch === 'function') opening.catch(() => {})
      } catch {
        // Opening the conversation from a notification is best-effort.
      }
    }
  })
  botsRuntime = runtime
  botsApi = api
  botsStore = store
  botsNotifier = notifier
  botsMenuAction = menuActionStore
  botsGroupNav = groupNav

  ctx.effect(() => {
    const offNoticeFeed = store.onFeedEvent((event, data) => {
      try {
        noticeController.handle(event, data)
      } catch {
        // Notice handling must never break the store.
      }
    })
    return () => {
      if (typeof offNoticeFeed === 'function') offNoticeFeed()
    }
  })

  ctx.effect(() => {
    store.start()
    return () => {
      store.stop()
      notifier.dispose()
      if (botsStore === store) botsStore = null
      if (botsNotifier === notifier) botsNotifier = null
      if (botsGroupNav === groupNav) botsGroupNav = null
    }
  })

  const sessionsService = ctx.sessions
  let navReady = false
  let mainReady = false
  let phoneReady = false
  let homeSelected = false
  const selectHomePanel = () => {
    if (homeSelected || !navReady || !mainReady) return
    homeSelected = true
    queueMicrotask(() => {
      try {
        if (layoutService && typeof layoutService.selectPanel === 'function') layoutService.selectPanel('bots')
      } catch {
        // The layout may not accept the selection yet.
      }
    })
  }

  ctx.slots.inject('sidebar.panellist', () => {
    const offBots = ctx.slots.register({
      name: 'sidebar.panellist',
      id: 'bots',
      order: -20,
      label: () => t('nav.bots'),
      locale: LOCALE_NS
    }, BotGlyph)
    const offMarket = ctx.slots.register({
      name: 'sidebar.panellist',
      id: 'bot-market',
      order: -19,
      label: () => t('nav.market'),
      locale: LOCALE_NS
    }, BotMarketGlyph)
    const offPhone = ctx.slots.register({
      name: 'sidebar.panellist',
      id: 'bot-phone',
      order: -18,
      label: () => t('nav.phone'),
      locale: LOCALE_NS
    }, PhoneGlyph)
    navReady = true
    selectHomePanel()
    return () => {
      navReady = false
      if (typeof offBots === 'function') offBots()
      if (typeof offMarket === 'function') offMarket()
      if (typeof offPhone === 'function') offPhone()
    }
  })

  ctx.slots.inject('main', () => {
    const offHome = ctx.slots.register({
      name: 'main',
      key: 'bots',
      locale: LOCALE_NS,
      inject: () => ({ store, api, runtime, sessions: sessionsService, ui: workspaceUi, t, groupNav })
    }, BotHomePanel)
    const offMarket = ctx.slots.register({
      name: 'main',
      key: 'bot-market',
      locale: LOCALE_NS,
      inject: () => ({ store, api, runtime, sessions: sessionsService, ui: workspaceUi, t, locale: ctx.locale })
    }, BotMarketPanel)
    const offPhone = ctx.slots.register({
      name: 'main',
      key: 'bot-phone',
      locale: LOCALE_NS,
      inject: () => ({ store, runtime, api, t })
    }, PhoneRemotePanel)
    phoneReady = true
    mainReady = true
    selectHomePanel()
    return () => {
      phoneReady = false
      mainReady = false
      if (typeof offHome === 'function') offHome()
      if (typeof offMarket === 'function') offMarket()
      if (typeof offPhone === 'function') offPhone()
    }
  })

  ctx.slots.inject('sidebar.workspaces.collection', () => {
    const offCollection = ctx.slots.register({
      name: 'sidebar.workspaces.collection',
      id: 'desktop-bots-collection',
      locale: LOCALE_NS,
      inject: () => ({ store, sessions: sessionsService, ui: workspaceUi, t, locale: ctx.locale, onOpenRoom: openRoom })
    }, BotWorkspacesCollection)
    return () => {
      if (typeof offCollection === 'function') offCollection()
    }
  })

  ctx.slots.inject('sidebar.workspaces.session.menu.item', () => {
    const items = createBotSessionMenuItems({
      store,
      onAction: (action, detail) => {
        const sessionId = detail && typeof detail === 'object' && typeof detail.sessionId === 'string'
          ? detail.sessionId.trim()
          : ''
        if (sessionId === '') {
          menuActionStore.clear()
          return
        }
        try {
          if (layoutService && typeof layoutService.selectPanel === 'function') {
            layoutService.selectPanel('bots')
          }
        } catch {
          // The bots panel is already selected or unavailable.
        }
        menuActionStore.dispatch(action, detail)
      }
    })
    const disposers = items.map(item => ctx.slots.register({
      name: 'sidebar.workspaces.session.menu.item',
      id: item.id,
      order: item.order,
      locale: LOCALE_NS,
      inject: () => ({ locale: ctx.locale })
    }, item.component))
    return () => {
      for (const dispose of disposers) {
        if (typeof dispose === 'function') dispose()
      }
    }
  })
}

export function BotHomePanel(ownerProps) {
  return (
    <BotsShell
      {...ownerProps}
      locale={currentHostLocale()}
      layout={currentLayout()}
      menuActionStore={currentBotsMenuAction()}
      groupNav={ownerProps.groupNav ?? currentBotsGroupNav()}
    />
  )
}

export function BotMarketGlyph(ownerProps) {
  return <BotGlyph {...ownerProps} variant="market" />
}

function localeTagOf(locale) {
  if (typeof locale === 'string' && locale.trim() !== '') return locale.trim()
  if (locale && typeof locale === 'object') {
    try {
      if (typeof locale.getSnapshot === 'function') {
        const snapshot = locale.getSnapshot()
        if (typeof snapshot === 'string' && snapshot.trim() !== '') return snapshot.trim()
        if (snapshot && typeof snapshot === 'object' && typeof snapshot.active === 'string' && snapshot.active.trim() !== '') {
          return snapshot.active.trim()
        }
      }
    } catch {
      // Fall through to the other locale shapes.
    }
    if (typeof locale.active === 'string' && locale.active.trim() !== '') return locale.active.trim()
  }
  return ''
}

function translateFor(locale, t, key, params) {
  if (typeof t === 'function') {
    try {
      const value = t(key, params)
      if (typeof value === 'string' && value !== '' && value !== key) return value
    } catch {
      // Fall through to the bundled dictionaries.
    }
  }
  return resolveMessage(localeTagOf(locale) || 'en', key, params)
}

function sessionIdForBot(store, bot) {
  let sessionId = typeof bot?.sessionId === 'string' && bot.sessionId.trim() !== '' ? bot.sessionId.trim() : ''
  const id = typeof bot?.id === 'string' ? bot.id.trim() : ''
  if (id === '') return sessionId
  try {
    const snapshot = store && typeof store.getSnapshot === 'function' ? store.getSnapshot() : null
    const list = snapshot?.bots?.value?.bots
    const match = Array.isArray(list) ? list.find(candidate => candidate && candidate.id === id) : null
    if (match && typeof match.sessionId === 'string' && match.sessionId.trim() !== '') {
      sessionId = match.sessionId.trim()
    }
  } catch {
    // Fall through to the session map lookup.
  }
  if (sessionId !== '') return sessionId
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
          return candidateSessionId.trim()
        }
      }
    }
  } catch {
    // Leave the session unresolved; the caller shows a visible notice.
  }
  return ''
}

/**
 * Market panel shell: renders the market page and hosts the shared create
 * wizard so creating from the market uses the same flow as the home panel.
 * Task 15 plugs the publish dialog into `handleOpenPublish`.
 */
export function BotMarketShell({ store, api, runtime, sessions, ui, locale, t, layout }) {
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
  const snapshot = React.useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot)
  const bots = React.useMemo(() => {
    const state = snapshot?.bots?.value ?? null
    return Array.isArray(state?.bots)
      ? state.bots.filter(bot => bot && typeof bot === 'object' && typeof bot.id === 'string' && bot.id !== '')
      : []
  }, [snapshot])
  const [createState, setCreateState] = React.useState({ open: false, mode: 'blank', entry: null })
  const [notice, setNotice] = React.useState('')
  const [publishPicker, setPublishPicker] = React.useState({ open: false, existing: null })
  const [publishDialog, setPublishDialog] = React.useState({ open: false, bot: null, existing: null })
  const [publishRevision, setPublishRevision] = React.useState(0)

  const openCreate = React.useCallback((mode, entry) => {
    const nextMode = mode === 'market' ? 'market' : 'blank'
    setPublishPicker({ open: false, existing: null })
    setPublishDialog(prev => ({ ...prev, open: false }))
    setNotice('')
    setCreateState({ open: true, mode: nextMode, entry: entry ?? null })
  }, [])

  const closeCreate = React.useCallback(() => {
    setCreateState(prev => ({ ...prev, open: false }))
  }, [])

  const handleWizardCreated = React.useCallback(async (bot, options) => {
    setCreateState(prev => ({ ...prev, open: false }))
    if (options && options.credentialsHint === true) {
      setNotice(translateFor(locale, t, 'create.credentialsHint'))
    }
    const sessionId = sessionIdForBot(store, bot)
    if (sessionId !== '') {
      try {
        await openBotConversation({
          bot: { ...(bot && typeof bot === 'object' ? bot : {}), sessionId },
          ui,
          sessions
        })
        return
      } catch {
        // Fall through to the visible notice.
      }
    }
    setNotice(translateFor(locale, t, 'create.botNotFound'))
    try {
      layout?.selectPanel?.('bots')
    } catch {
      // The home panel is already available in the panel list.
    }
  }, [locale, t, store, ui, sessions, layout])

  const handleOpenPublish = React.useCallback((bot, existing) => {
    const candidate = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : null
    const entry = candidate && candidate.entry && typeof candidate.entry === 'object' && !Array.isArray(candidate.entry)
      ? candidate.entry
      : candidate
    setNotice('')
    if (bot && typeof bot === 'object' && !Array.isArray(bot)) {
      setPublishPicker({ open: false, existing: null })
      setPublishDialog({ open: true, bot, existing: entry })
      return
    }
    setPublishDialog(prev => ({ ...prev, open: false }))
    setPublishPicker({ open: true, existing: entry })
  }, [])

  const closePublishPicker = React.useCallback(() => {
    setPublishPicker({ open: false, existing: null })
  }, [])

  const handlePublishTarget = React.useCallback(bot => {
    const entry = publishPicker.existing
    setPublishPicker({ open: false, existing: null })
    setPublishDialog({ open: true, bot, existing: entry })
  }, [publishPicker.existing])

  const closePublishDialog = React.useCallback(() => {
    setPublishDialog(prev => ({ ...prev, open: false }))
  }, [])

  const handlePublished = React.useCallback(async result => {
    setPublishDialog(prev => ({ ...prev, open: false }))
    const version = typeof result?.version === 'string' ? result.version : ''
    const scope = result?.scope === 'enterprise' ? 'enterprise' : 'team'
    const scopeLabel = translateFor(
      locale,
      t,
      scope === 'enterprise' ? 'publish.publishedScopeEnterprise' : 'publish.publishedScopeTeam'
    )
    setNotice(translateFor(locale, t, 'publish.published', { version, scope: scopeLabel }))
    setPublishRevision(prev => prev + 1)
    try {
      if (store && typeof store.refreshCatalog === 'function') await store.refreshCatalog({ force: true })
    } catch {
      // Catalog refresh is best-effort; the publication already succeeded.
    }
  }, [locale, t, store])

  const handleTabChange = React.useCallback(() => {
    setNotice('')
    setPublishPicker({ open: false, existing: null })
    setPublishDialog(prev => ({ ...prev, open: false }))
  }, [])

  const handleDismissNotice = React.useCallback(() => {
    setNotice('')
  }, [])

  const handleBackHome = React.useCallback(() => {
    try {
      layout?.selectPanel?.('bots')
    } catch {
      // The home panel is not selectable in this host.
    }
  }, [layout])

  const activeNotice = notice

  return (
    <React.Fragment>
      <BotMarketPage
        store={store}
        api={api}
        sessions={sessions}
        ui={ui}
        locale={locale}
        t={t}
        notice={activeNotice}
        onOpenCreate={openCreate}
        onOpenPublish={handleOpenPublish}
        onTabChange={handleTabChange}
        onDismissNotice={handleDismissNotice}
        onBackHome={handleBackHome}
        publishRevision={publishRevision}
      />
      <BotCreateWizard
        open={createState.open}
        mode={createState.mode}
        entry={createState.entry}
        bots={bots}
        catalog={snapshot?.catalog ?? null}
        store={store}
        runtime={runtime}
        api={api}
        ui={ui}
        locale={locale}
        t={t}
        onClose={closeCreate}
        onCreated={handleWizardCreated}
      />
      <BotPublishTargetPicker
        open={publishPicker.open}
        bots={bots}
        existing={publishPicker.existing}
        locale={locale}
        t={t}
        onClose={closePublishPicker}
        onSelect={handlePublishTarget}
      />
      <BotPublishDialog
        open={publishDialog.open}
        bot={publishDialog.bot}
        existing={publishDialog.existing}
        bots={bots}
        runtime={runtime}
        api={api}
        locale={locale}
        t={t}
        categories={snapshot?.catalog?.categories ?? null}
        onClose={closePublishDialog}
        onPublished={handlePublished}
      />
    </React.Fragment>
  )
}

export function BotMarketPanel(ownerProps) {
  return (
    <BotMarketShell
      {...ownerProps}
      locale={currentHostLocale()}
      layout={currentLayout()}
    />
  )
}

export function BotMarketPlaceholder({ t }) {
  const text = typeof t === 'function' ? t : key => key
  return (
    <div className="dshBotsPage" data-dsh-bots="market">
      <h2 className="dshBotsTitle">{text('home.market')}</h2>
      <p className="dshBotsHint">{text('home.marketPlaceholder')}</p>
    </div>
  )
}

// Placeholder shell kept for the panels Task 10/11/14 register through public slots.
export function BotsRoot({ children }) {
  return (
    <div className="dshBotsPage" data-dsh-bots="root">
      {children}
    </div>
  )
}

export function currentBotsStore() {
  return botsStore
}

export function currentBotsNotifier() {
  return botsNotifier
}

export function currentBotsRuntime() {
  return botsRuntime
}

export function currentBotsApi() {
  return botsApi
}

export function currentHostLocale() {
  return hostLocale
}

export function currentLayout() {
  return layoutService
}

export function currentWorkspaceUi() {
  return workspaceUi
}

export function currentBotsMenuAction() {
  return botsMenuAction
}

export function currentBotsGroupNav() {
  return botsGroupNav
}