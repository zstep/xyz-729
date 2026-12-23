import React from 'react'
import { createBotFeed } from './bot-feed.js'
import { createDesktopBotsApi } from './bot-desktop-api.js'
import { createBotRuntime } from './bot-runtime.js'
import { dictionaries, LOCALE_NS } from './locales.js'
import { createBotsStore } from './store.js'
import { BOTS_CSS, BOTS_STYLE_ID } from './styles.js'

export const inject = ['slots', 'locale', 'sessions', 'uiWorkspace', 'layout']

let hostLocale = null
let layoutService = null
let workspaceUi = null
let botsRuntime = null
let botsApi = null
let botsStore = null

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
  botsRuntime = runtime
  botsApi = api
  botsStore = store

  ctx.effect(() => {
    store.start()
    return () => {
      store.stop()
      if (botsStore === store) botsStore = null
    }
  })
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