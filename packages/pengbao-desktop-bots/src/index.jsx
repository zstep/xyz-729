import React from 'react'
import { createBotFeed } from './bot-feed.js'
import { createDesktopBotsApi } from './bot-desktop-api.js'
import { createBotRuntime } from './bot-runtime.js'
import { dictionaries, LOCALE_NS, resolveMessage } from './locales.js'
import { createBotsStore } from './store.js'
import { createBotNotifier } from './bot-notifications.js'
import { createNoticeController } from './notice-model.js'
import { BOTS_CSS, BOTS_STYLE_ID } from './styles.js'
import { BOT_SHELL_CSS, BOT_SHELL_STYLE_ID } from './shell-styles.js'
import { BotCreateWizard } from './bot-create.jsx'
import { BotMarketPage } from './bot-market.jsx'
import { BotPublishDialog, BotPublishTargetPicker, exportPackageId } from './bot-publish.jsx'
import { createBotModeService } from './bot-mode.js'
import { createImagegenBridge } from './imagegen-bridge.js'
import { attachBotSessionFilter, createBotSessionScope } from './bot-session-scope.js'
import { ModeSwitcher } from './mode-switcher.jsx'
import { ModeContent } from './bot-mode-content.jsx'
import { BotRuntimeConfigSection } from './bot-runtime-config.jsx'
import { SaveAsBotSelectionLayer } from './save-as-bot.jsx'

export const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'layout']

let hostLocale = null
let layoutService = null
let workspaceUi = null
let botsStore = null
let botsShell = null

function optionalService(ctx, name) {
  try {
    if (typeof ctx?.get === 'function') {
      const value = ctx.get(name)
      if (value !== undefined && value !== null) return value
    }
  } catch {
    // Fall through to the direct service property.
  }
  try {
    const value = ctx?.[name]
    if (value !== undefined && value !== null) return value
  } catch {
    // Service property access failed; treat it as unavailable.
  }
  return null
}

function mountStyle(id, css) {
  if (typeof document === 'undefined') return () => {}
  const existing = document.getElementById(id)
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
  style.id = id
  style.textContent = css
  document.head.appendChild(style)
  return () => {
    try {
      style.remove()
    } catch {
      // Already detached.
    }
  }
}

function sessionIdOfEntry(entry) {
  if (entry === null || typeof entry !== 'object') return ''
  if (typeof entry.sessionId === 'string' && entry.sessionId.trim() !== '') return entry.sessionId.trim()
  if (Array.isArray(entry.parts)) {
    for (const part of entry.parts) {
      if (typeof part === 'string' && part.trim() !== '') return part.trim()
      if (part !== null && typeof part === 'object' && typeof part.sessionId === 'string' && part.sessionId.trim() !== '') {
        return part.sessionId.trim()
      }
    }
  }
  return ''
}

function botsStateOf(snapshot) {
  const value = snapshot?.bots?.value
  return value !== null && typeof value === 'object' ? value : {}
}

function sessionForBotId(snapshot, botId) {
  const state = botsStateOf(snapshot)
  const bots = Array.isArray(state.bots) ? state.bots : []
  const match = bots.find(candidate => candidate && candidate.id === botId)
  return sessionIdOfEntry(match)
}

function sessionForRoomId(snapshot, roomId) {
  const state = botsStateOf(snapshot)
  const rooms = Array.isArray(state.rooms) ? state.rooms : []
  const match = rooms.find(candidate => candidate && candidate.id === roomId)
  if (match) {
    const fromEntry = sessionIdOfEntry(match)
    if (fromEntry !== '') return fromEntry
  }
  return typeof roomId === 'string' && roomId.trim() !== '' ? roomId.trim() : ''
}

async function openSessionCompat({ sessions, ui, sessionId }) {
  if (typeof sessions?.refresh === 'function') {
    try {
      await sessions.refresh()
    } catch {
      // Continue with the cached session list.
    }
  }
  if (ui && typeof ui.openSession === 'function') {
    return ui.openSession(sessionId, 'explicit-session')
  }
  return undefined
}

export function apply(ctx) {
  hostLocale = ctx.locale
  layoutService = ctx.layout ?? null
  workspaceUi = ctx.uiWorkspace ?? null
  const t = ctx.locale.bind(LOCALE_NS)
  const translate = (key, params) => translateFor(ctx.locale, t, key, params)

  ctx.effect(() => ctx.locale.register(LOCALE_NS, dictionaries))
  ctx.effect(() => mountStyle(BOTS_STYLE_ID, BOTS_CSS))
  ctx.effect(() => mountStyle(BOT_SHELL_STYLE_ID, BOT_SHELL_CSS))

  const runtime = createBotRuntime()
  const api = createDesktopBotsApi()
  const feed = createBotFeed()
  let prefsStorage
  try {
    prefsStorage = typeof globalThis === 'undefined' ? undefined : globalThis.localStorage
  } catch {
    prefsStorage = undefined
  }

  const documentRef = typeof document === 'undefined' ? undefined : document
  const imagegen = createImagegenBridge({ documentRef })
  const sessionScope = createBotSessionScope()
  const modeService = createBotModeService(ctx, {
    documentRef,
    imagegen,
    sessionScope,
    layout: layoutService,
    uiWorkspace: workspaceUi,
    sessions: ctx.sessions,
    slots: ctx.slots,
    shortcuts: typeof ctx.get === 'function' ? ctx.get('shortcuts') : ctx.shortcuts
  })
  botsShell = modeService

  ctx.effect(() => {
    const reflect = ctx.reflect
    try {
      if (reflect && typeof reflect.provide === 'function') return reflect.provide('pengbaoBotShell', modeService)
      if (typeof ctx.provide === 'function') return ctx.provide('pengbaoBotShell', modeService)
    } catch {
      // The service is optional when another plugin already provided it.
    }
    return undefined
  }, 'pengbao-bot: shell service')

  ctx.effect(() => () => {
    try {
      modeService.dispose()
    } catch {
      // Disposal is best-effort.
    }
    if (botsShell === modeService) botsShell = null
  }, 'pengbao-bot: mode service')

  const notifier = createBotNotifier({
    windowRef: typeof window === 'undefined' ? undefined : window,
    docRef: typeof document === 'undefined' ? undefined : document,
    prefsStorage,
    feedNotices: true,
    locale: () => localeTagOf(ctx.locale),
    onOpen: ({ botId, sessionId }) => {
      try {
        let target = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId.trim() : ''
        if (target === '') {
          try {
            target = sessionForBotId(store?.getSnapshot?.(), botId)
          } catch {
            target = ''
          }
        }
        if (target !== '') modeService.enterBot({ sessionId: target })
        else modeService.enterBot()
      } catch {
        // Opening the conversation from a notification is best-effort.
      }
    }
  })
  const store = createBotsStore({ runtime, feed, api, sessions: ctx.sessions, now: Date.now, notifier })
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
      try {
        if (target.kind === 'room' && typeof target.roomId === 'string' && target.roomId !== '') {
          const sessionId = sessionForRoomId(botsStore?.getSnapshot?.(), target.roomId)
          if (sessionId !== '') modeService.enterBot({ sessionId })
          else modeService.enterBot()
          return
        }
        if (target.kind !== 'bot' || typeof target.botId !== 'string' || target.botId === '') return
        const sessionId = sessionForBotId(botsStore?.getSnapshot?.(), target.botId)
        if (sessionId !== '') modeService.enterBot({ sessionId })
        else modeService.enterBot()
      } catch {
        // Opening a target from a notification must never throw.
      }
    }
  })
  botsStore = store

  ctx.effect(() => {
    const offNoticeFeed = store.onFeedEvent((event, data) => {
      try {
        noticeController.handle(event, data)
      } catch {
        // Notice handling must never break the store.
      }
      if (event === 'revision' || event === 'hello') {
        try {
          sessionScope.refreshFromState(runtime)
        } catch {
          // The state fallback is always silent.
        }
      }
    })
    return () => {
      if (typeof offNoticeFeed === 'function') offNoticeFeed()
    }
  }, 'pengbao-bot: notice feed')

  ctx.effect(() => {
    let disposed = false
    let started = false
    const abort = typeof AbortController === 'function' ? new AbortController() : null
    const start = () => {
      if (disposed || started) return
      started = true
      store.start()
      try {
        sessionScope.refreshFromState(runtime)
      } catch {
        // The state fallback is always silent.
      }
    }
    // Prepare the first-use Workspace before Bot bootstrap can create the
    // first cwd-only Bot Session. Once a Session exists, the Host no longer
    // treats the profile as fresh and the desktop opens with no Workspace.
    const workspaces = optionalService(ctx, 'workspaces')
    let prepared = null
    if (workspaces && typeof workspaces.initializeDefault === 'function') {
      try {
        prepared = workspaces.initializeDefault(abort?.signal)
      } catch {
        prepared = null
      }
    }
    if (prepared && typeof prepared.then === 'function') {
      Promise.resolve(prepared).then(start, () => {
        // A failed default Workspace must not disable the Bot runtime; the
        // Workspace UI reports its own initialization failure.
        start()
      })
    } else {
      start()
    }
    return () => {
      disposed = true
      abort?.abort()
      store.stop()
      notifier.dispose()
      sessionScope.dispose()
      if (botsStore === store) botsStore = null
    }
  }, 'pengbao-bot: store lifecycle')

  // Compose the Bot session filter. The workbenches service owns the single
  // DSH registerSessionFilter slot; when it is absent we fall back to
  // uiWorkspace.registerSessionFilter inside a try/catch.
  ctx.effect(() => {
    let attached = null
    let fiber = null
    const attachWorkbenches = service => {
      if (attached !== null) return
      attached = attachBotSessionFilter(sessionScope, { workbenches: service })
    }
    let direct
    try {
      direct = (typeof ctx.get === 'function' ? ctx.get('desktopWorkbenches') : undefined) ?? ctx.desktopWorkbenches
    } catch {
      direct = undefined
    }
    if (direct !== undefined && direct !== null) {
      attachWorkbenches(direct)
    } else if (typeof ctx.inject === 'function') {
      try {
        fiber = ctx.inject(['desktopWorkbenches'], scoped => {
          let service
          try {
            service = scoped?.desktopWorkbenches ?? (typeof scoped?.get === 'function' ? scoped.get('desktopWorkbenches') : undefined)
          } catch {
            service = undefined
          }
          if (service !== undefined && service !== null) attachWorkbenches(service)
          else attached = attachBotSessionFilter(sessionScope, { uiWorkspace: workspaceUi })
          return () => {
            if (attached !== null) {
              attached.dispose()
              attached = null
            }
          }
        })
      } catch {
        attached = attachBotSessionFilter(sessionScope, { uiWorkspace: workspaceUi })
      }
    } else {
      attached = attachBotSessionFilter(sessionScope, { uiWorkspace: workspaceUi })
    }
    return () => {
      if (attached !== null) {
        attached.dispose()
        attached = null
      }
      try {
        if (fiber && typeof fiber.dispose === 'function') {
          const result = fiber.dispose()
          if (result && typeof result.catch === 'function') result.catch(() => {})
        }
      } catch {
        // The injected fiber may already be disposed.
      }
    }
  }, 'pengbao-bot: session scope')

  const sessionsService = ctx.sessions

  ctx.slots.inject('sidebar.session.action', () => {
    const off = ctx.slots.register({
      name: 'sidebar.session.action',
      id: 'pengbao-mode-switcher',
      order: 100,
      locale: LOCALE_NS,
      inject: () => ({ service: modeService, bridge: imagegen, translate, locale: ctx.locale })
    }, ModeSwitcher)
    return () => {
      if (typeof off === 'function') off()
    }
  })

  ctx.slots.inject('desktop.mode.content', () => {
    const off = ctx.slots.register({
      name: 'desktop.mode.content',
      locale: LOCALE_NS
    }, ModeContent)
    return () => {
      if (typeof off === 'function') off()
    }
  })

  // Normal-conversation selection entry: "保存为 Bot" hands an explicit,
  // reviewed excerpt to the same create studio without copying the session.
  ctx.slots.inject('shell.overlay', () => {
    const off = ctx.slots.register({
      name: 'shell.overlay',
      id: 'pengbao-save-as-bot',
      order: 75,
      locale: LOCALE_NS,
      inject: () => ({ service: modeService, translate })
    }, SaveAsBotSelectionLayer)
    return () => {
      if (typeof off === 'function') off()
    }
  })

  ctx.slots.inject('settings.section', () => {
    const off = ctx.slots.register({
      name: 'settings.section',
      id: 'pengbao-bot-runtime',
      order: 21,
      locale: LOCALE_NS,
      label: () => translateFor(ctx.locale, t, 'runtime.sectionTitle'),
      inject: () => ({ runtime, api, locale: ctx.locale, t })
    }, BotRuntimeConfigSection)
    return () => {
      if (typeof off === 'function') off()
    }
  })

  ctx.slots.inject('main', () => {
    const offMarket = ctx.slots.register({
      name: 'main',
      key: 'bot-market',
      locale: LOCALE_NS,
      inject: () => ({
        store,
        api,
        runtime,
        sessions: sessionsService,
        ui: workspaceUi,
        t,
        locale: ctx.locale,
        shell: modeService
      })
    }, BotMarketPanel)
    return () => {
      if (typeof offMarket === 'function') offMarket()
    }
  })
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

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function findBindingForBot(bindings, botId) {
  if (botId === '') return null
  if (Array.isArray(bindings)) {
    const match = bindings.find(item => item && typeof item === 'object' && (item.botId === botId || item.id === botId))
    return match ?? null
  }
  if (bindings && typeof bindings === 'object') {
    if (Object.prototype.hasOwnProperty.call(bindings, botId)) {
      const direct = bindings[botId]
      if (direct && typeof direct === 'object') return direct
    }
    for (const value of Object.values(bindings)) {
      if (value && typeof value === 'object' && (value.botId === botId || value.id === botId)) return value
    }
  }
  return null
}

// Resolve the existing market publication (if any) for a local Bot so the
// publish dialog can bump its version and reuse its audience/package id.
function existingPublishEntryForBot(bot, { bindings, entries } = {}) {
  const botId = firstString(bot?.id)
  if (botId === '') return null
  const list = Array.isArray(entries) ? entries.filter(item => item && typeof item === 'object') : []
  const binding = findBindingForBot(bindings, botId)
  const packageIds = []
  const addPackageId = value => {
    const id = firstString(value)
    if (id !== '' && !packageIds.includes(id)) packageIds.push(id)
  }
  addPackageId(binding?.packageId)
  addPackageId(bot?.packageId)
  addPackageId(exportPackageId(botId, null))
  const bindingEntryId = firstString(binding?.entryId)
  const linked = list.find(item => (
    packageIds.includes(firstString(item.packageId))
    || (bindingEntryId !== '' && firstString(item.id, item.entryId) === bindingEntryId)
  )) ?? null
  if (linked !== null && linked.mine !== true) {
    // The bound entry belongs to someone else; publishing this Bot must create
    // its own entry instead of pushing a version to another publisher's Bot.
    return null
  }
  if (linked === null && binding === null) return null
  const merged = { ...(binding ?? {}), ...(linked ?? {}) }
  if (firstString(merged.title, merged.name) === '') {
    const fallbackName = firstString(bot?.name)
    if (fallbackName !== '') merged.title = fallbackName
  }
  return merged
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
  return sessionId
}

/**
 * Market panel shell: renders the market page and hosts the shared create
 * wizard. In Bot mode it is opened through `shell.openMarket()` which selects
 * the `bot-market` main panel.
 */
export function BotMarketShell({ store, api, runtime, sessions, ui, locale, t, layout, shell }) {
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
        if (shell && typeof shell.openBotSession === 'function') {
          shell.openBotSession(sessionId)
          return
        }
        await openSessionCompat({ sessions, ui, sessionId })
        return
      } catch {
        // Fall through to the visible notice.
      }
    }
    setNotice(translateFor(locale, t, 'create.botNotFound'))
    try {
      if (shell && typeof shell.enterBot === 'function') shell.enterBot()
      else layout?.selectPanel?.(null)
    } catch {
      // Returning to Bot mode is best-effort in this host.
    }
  }, [locale, t, store, ui, sessions, layout, shell])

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

  // Consume `shell.openPublish(botId?)` requests. The pending request lives in
  // the shell service, so a request issued before this panel mounts is still
  // picked up once it is activated.
  const botsRef = React.useRef(bots)
  botsRef.current = bots
  const publishContextRef = React.useRef({ bindings: null, entries: null })
  publishContextRef.current = {
    bindings: snapshot?.desktop?.bindings,
    entries: snapshot?.catalog?.entries
  }
  const handleOpenPublishRef = React.useRef(handleOpenPublish)
  handleOpenPublishRef.current = handleOpenPublish

  React.useEffect(() => {
    const canRead = shell && typeof shell.getPublishRequest === 'function'
    const canSubscribe = shell && typeof shell.subscribePublishRequest === 'function'
    if (!canRead && !canSubscribe) return undefined
    let active = true
    let seenToken = null
    const consume = request => {
      if (!active || request === null || typeof request !== 'object') return
      const token = request.token === undefined || request.token === null ? null : request.token
      if (token !== null && token === seenToken) return
      if (token !== null) seenToken = token
      let pending = request
      if (shell && typeof shell.consumePublishRequest === 'function') {
        const consumed = shell.consumePublishRequest(token ?? undefined)
        if (consumed === null) return
        pending = consumed
      } else if (shell && typeof shell.clearPublishRequest === 'function') {
        shell.clearPublishRequest(token ?? undefined)
      }
      const botId = firstString(pending.botId)
      const roster = Array.isArray(botsRef.current) ? botsRef.current : []
      const bot = botId === ''
        ? null
        : roster.find(candidate => candidate && candidate.id === botId) ?? null
      const existing = botId === ''
        ? null
        : existingPublishEntryForBot(bot ?? { id: botId }, publishContextRef.current)
      handleOpenPublishRef.current(bot, existing)
    }
    const off = canSubscribe
      ? shell.subscribePublishRequest(request => consume(request))
      : () => {}
    if (canRead) {
      const pending = shell.getPublishRequest()
      if (pending !== null) consume(pending)
    }
    return () => {
      active = false
      if (typeof off === 'function') off()
    }
  }, [shell])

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
      if (shell && typeof shell.enterBot === 'function') shell.enterBot()
      else layout?.selectPanel?.(null)
    } catch {
      // Returning to Bot mode is best-effort in this host.
    }
  }, [layout, shell])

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
      shell={ownerProps.shell ?? currentBotShell()}
    />
  )
}

export function currentBotsStore() {
  return botsStore
}

export function currentHostLocale() {
  return hostLocale
}

export function currentLayout() {
  return layoutService
}

export function currentBotShell() {
  return botsShell
}
