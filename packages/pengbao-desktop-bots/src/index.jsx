import React from 'react'
import { createBotFeed } from './bot-feed.js'
import { createDesktopBotsApi } from './bot-desktop-api.js'
import { createBotRuntime } from './bot-runtime.js'
import { dictionaries, LOCALE_NS } from './locales.js'
import { createBotsStore } from './store.js'
import { BOTS_CSS, BOTS_STYLE_ID } from './styles.js'
import { BotGlyph, BotsShell } from './bot-home.jsx'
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
let botsMenuAction = null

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

  ctx.effect(() => ctx.locale.register(LOCALE_NS, dictionaries))
  ctx.effect(() => mountStyles())

  const runtime = createBotRuntime()
  const api = createDesktopBotsApi()
  const feed = createBotFeed()
  const store = createBotsStore({ runtime, feed, api, sessions: ctx.sessions, now: Date.now })
  const menuActionStore = createBotMenuActionStore()
  botsRuntime = runtime
  botsApi = api
  botsStore = store
  botsMenuAction = menuActionStore

  ctx.effect(() => {
    store.start()
    return () => {
      store.stop()
      if (botsStore === store) botsStore = null
    }
  })

  const t = ctx.locale.bind(LOCALE_NS)
  const sessionsService = ctx.sessions
  let navReady = false
  let mainReady = false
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
    navReady = true
    selectHomePanel()
    return () => {
      navReady = false
      if (typeof offBots === 'function') offBots()
      if (typeof offMarket === 'function') offMarket()
    }
  })

  ctx.slots.inject('main', () => {
    const offHome = ctx.slots.register({
      name: 'main',
      key: 'bots',
      locale: LOCALE_NS,
      inject: () => ({ store, api, runtime, sessions: sessionsService, ui: workspaceUi, t })
    }, BotHomePanel)
    const offMarket = ctx.slots.register({
      name: 'main',
      key: 'bot-market',
      locale: LOCALE_NS,
      inject: () => ({ t })
    }, BotMarketPlaceholder)
    mainReady = true
    selectHomePanel()
    return () => {
      mainReady = false
      if (typeof offHome === 'function') offHome()
      if (typeof offMarket === 'function') offMarket()
    }
  })

  ctx.slots.inject('sidebar.workspaces.collection', () => {
    const offCollection = ctx.slots.register({
      name: 'sidebar.workspaces.collection',
      id: 'desktop-bots-collection',
      locale: LOCALE_NS,
      inject: () => ({ store, sessions: sessionsService, ui: workspaceUi, t, locale: ctx.locale })
    }, BotWorkspacesCollection)
    return () => {
      if (typeof offCollection === 'function') offCollection()
    }
  })

  ctx.slots.inject('sidebar.workspaces.session.menu.item', () => {
    const items = createBotSessionMenuItems({
      store,
      onAction: (action, detail) => {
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
    />
  )
}

export function BotMarketGlyph(ownerProps) {
  return <BotGlyph {...ownerProps} variant="market" />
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