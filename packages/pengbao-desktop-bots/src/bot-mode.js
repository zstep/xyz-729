// Shell mode service for the unified 会话 / 生图 / Bot switcher.
// Pure JS (no React) so it can be injected as `pengbaoBotShell` and tested
// with a fake document/layout.

import {
  closeImagegenView,
  createImagegenBridge,
  isImagegenActive,
  openImagegenView
} from './imagegen-bridge.js'
import { createBotSessionScope, normalizeBotSessionIds } from './bot-session-scope.js'
import { cloneCreateSeed, normalizeCreateSeed } from './create-seed.js'

export const SHELL_MODES = Object.freeze(['session', 'imagegen', 'bot'])
export const MODE_STORAGE_KEY = 'pengbao:shell:mode'
export const LEGACY_MODE_STORAGE_KEY = 'pengbao:desktop-mode'
// Each mode family remembers its own last visible conversation so switching
// between 会话 (including imagegen) and Bot never shows the other side's chat.
export const BOT_SESSION_STORAGE_KEY = 'pengbao:shell:bot-session'
export const NON_BOT_SESSION_STORAGE_KEY = 'pengbao:shell:session'
export const BOT_ACTIVE_ATTR = 'data-dsh-bot-active'
export const MODE_ATTR = 'data-dsh-mode'

const ACTIVE_ATTR = 'data-dsh-imagegen-active'

function nonEmptyString(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function resolveDocument(options) {
  if (options.documentRef !== undefined) return options.documentRef
  if (options.document !== undefined) return options.document
  try {
    return typeof document === 'undefined' ? undefined : document
  } catch {
    return undefined
  }
}

function resolveWindow(options, doc) {
  if (options.windowRef !== undefined) return options.windowRef
  if (options.window !== undefined) return options.window
  try {
    return typeof window === 'undefined' ? doc?.defaultView : window
  } catch {
    return doc?.defaultView
  }
}

function resolveStorage(options, win) {
  if (options.storage !== undefined) return options.storage
  if (options.settings && options.settings.storage !== undefined) return options.settings.storage
  try {
    if (win?.localStorage) return win.localStorage
  } catch {
    // Fall through to the global storage.
  }
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage
  } catch {
    return undefined
  }
}

function readStoredMode(storage) {
  if (!storage || typeof storage.getItem !== 'function') return 'session'
  for (const key of [MODE_STORAGE_KEY, LEGACY_MODE_STORAGE_KEY]) {
    try {
      const raw = storage.getItem(key)
      if (SHELL_MODES.includes(raw)) return raw
    } catch {
      // Ignore unreadable storage and keep the default.
    }
  }
  return 'session'
}

function writeStoredMode(storage, mode) {
  if (!storage || typeof storage.setItem !== 'function') return
  try {
    storage.setItem(MODE_STORAGE_KEY, mode)
  } catch {
    // Persistence is best-effort.
  }
}

function readStoredSessionId(storage, key) {
  if (!storage || typeof storage.getItem !== 'function') return undefined
  try {
    return nonEmptyString(storage.getItem(key))
  } catch {
    return undefined
  }
}

function writeStoredSessionId(storage, key, id) {
  if (!storage) return
  try {
    if (id === undefined) {
      if (typeof storage.removeItem === 'function') storage.removeItem(key)
      else if (typeof storage.setItem === 'function') storage.setItem(key, '')
      return
    }
    if (typeof storage.setItem === 'function') storage.setItem(key, id)
  } catch {
    // Persistence is best-effort.
  }
}

function applyDocumentMode(doc, mode) {
  const html = doc?.documentElement
  if (!html) return
  const active = mode === 'bot'
  try {
    if (typeof html.toggleAttribute === 'function') {
      html.toggleAttribute(BOT_ACTIVE_ATTR, active)
    } else if (active && typeof html.setAttribute === 'function') {
      html.setAttribute(BOT_ACTIVE_ATTR, '')
    } else if (!active && typeof html.removeAttribute === 'function') {
      html.removeAttribute(BOT_ACTIVE_ATTR)
    }
    if (typeof html.setAttribute === 'function') html.setAttribute(MODE_ATTR, mode)
  } catch {
    // DOM attribute sync must never break the service.
  }
}

function clearDocumentMode(doc) {
  const html = doc?.documentElement
  if (!html) return
  try {
    if (typeof html.removeAttribute === 'function') {
      html.removeAttribute(BOT_ACTIVE_ATTR)
      html.removeAttribute(MODE_ATTR)
    }
  } catch {
    // Already detached.
  }
}

function dispatchPanelActivate(doc, detail) {
  if (!doc || typeof doc.dispatchEvent !== 'function') return
  let event
  try {
    const Ctor = doc.defaultView?.CustomEvent ?? globalThis.CustomEvent
    event = typeof Ctor === 'function'
      ? new Ctor('dsh-panel-activate', { detail })
      : { type: 'dsh-panel-activate', detail }
  } catch {
    event = { type: 'dsh-panel-activate', detail }
  }
  try {
    doc.dispatchEvent(event)
  } catch {
    // Events are advisory for sibling panel plugins.
  }
}

function querySelector(doc, selector) {
  if (!doc || typeof doc.querySelector !== 'function') return null
  try {
    return doc.querySelector(selector)
  } catch {
    return null
  }
}

function clickSectionInSettings(doc, slots, sectionId) {
  const dialog = querySelector(doc, '[data-shortcut-modal="settings"]')
    ?? querySelector(doc, 'div[role="dialog"][aria-modal="true"]')
  if (!dialog || typeof dialog.querySelectorAll !== 'function') return false
  let label = ''
  try {
    const entries = typeof slots?.entries === 'function' ? slots.entries('settings.section') : []
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (entry?.options?.id !== sectionId) continue
      const raw = entry.options.label
      const resolved = typeof raw === 'function' ? raw() : raw
      if (typeof resolved === 'string') label = resolved
      break
    }
  } catch {
    label = ''
  }
  const buttons = [...dialog.querySelectorAll('button')]
  const match = buttons.find(button => {
    const text = (button.textContent ?? '').trim()
    if (label !== '' && text === label) return true
    const marked = button.getAttribute?.('data-section-id') ?? button.getAttribute?.('aria-current')
    return marked === sectionId
  })
  if (match && typeof match.click === 'function') {
    try {
      match.click()
      return true
    } catch {
      return false
    }
  }
  return false
}

/**
 * Open DSH settings, optionally selecting a section by id. Prefers the
 * registered `settings.open` shortcut command (same path as the Cmd+, menu
 * item) and falls back to clicking the sidebar settings trigger.
 */
export function openDshSettings({ documentRef, shortcuts = null, slots = null, sectionId, schedule } = {}) {
  const doc = documentRef ?? resolveDocument({}, null)
  let opened = false
  try {
    const registry = shortcuts?.registry
    if (registry && typeof registry.invoke === 'function') {
      const catalog = shortcuts?.catalog?.getSnapshot?.()
      const registered = !Array.isArray(catalog) || catalog.some(row => row?.id === 'settings.open')
      if (registered) {
        registry.invoke('settings.open', { modal: null })
        opened = true
      }
    }
  } catch {
    opened = false
  }
  if (!opened) {
    const trigger = querySelector(doc, '[data-dsh-sidebar-settings] button[aria-haspopup="dialog"]')
      ?? querySelector(doc, '[data-dsh-sidebar-settings] button')
      ?? querySelector(doc, 'button[aria-haspopup="dialog"][aria-label]')
    if (trigger && typeof trigger.click === 'function') {
      try {
        trigger.click()
        opened = true
      } catch {
        opened = false
      }
    }
  }
  const section = nonEmptyString(sectionId)
  if (section !== undefined) {
    const run = () => clickSectionInSettings(doc, slots, section)
    if (typeof schedule === 'function') {
      schedule(run)
    } else if (typeof setTimeout === 'function') {
      setTimeout(() => {
        try {
          run()
        } catch {
          // Section selection is best-effort.
        }
      }, 0)
    }
  }
  return opened
}

/**
 * Create the shell mode service exposed to the UI plugin as `pengbaoBotShell`.
 */
export function createBotModeService(ctx = {}, options = {}) {
  const settings = options?.settings && typeof options.settings === 'object' ? options.settings : {}
  const opt = { ...settings, ...(options && typeof options === 'object' ? options : {}) }
  const doc = resolveDocument(opt)
  const win = resolveWindow(opt, doc)
  const storage = resolveStorage(opt, win)
  const layout = opt.layout ?? ctx?.layout ?? null
  const uiWorkspace = opt.uiWorkspace ?? ctx?.uiWorkspace ?? null
  const sessions = opt.sessions ?? ctx?.sessions ?? null
  const slots = opt.slots ?? ctx?.slots ?? null
  const shortcuts = opt.shortcuts ?? (typeof ctx?.get === 'function' ? ctx.get('shortcuts') : ctx?.shortcuts) ?? null
  const scope = opt.sessionScope ?? createBotSessionScope()
  const ownsScope = opt.sessionScope === undefined
  const imagegen = opt.imagegen ?? createImagegenBridge({ documentRef: doc, windowRef: win })
  const MutationObserverCtor = opt.MutationObserver
    ?? doc?.defaultView?.MutationObserver
    ?? globalThis.MutationObserver
  const timers = new Set()
  const modeListeners = new Set()
  const capabilityListeners = new Set()
  const publishRequestListeners = new Set()
  let uiHandlers = null
  let pendingDetails = null
  let createSeed = null
  let botLandingBlockedUntil = 0
  let capabilitiesOpen = false
  let publishRequest = null
  let publishToken = 0
  let observer = null
  let imagegenCloseToken = 0
  let restoreTimer = null
  let disposed = false

  const scheduleTimer = (fn, delay) => {
    if (typeof setTimeout !== 'function') return null
    let handle = null
    handle = setTimeout(() => {
      timers.delete(handle)
      if (!disposed) {
        try {
          fn()
        } catch {
          // Background retries must stay silent.
        }
      }
    }, delay)
    timers.add(handle)
    return handle
  }

  const setMode = next => {
    if (!SHELL_MODES.includes(next)) return false
    const changed = mode !== next
    mode = next
    writeStoredMode(storage, mode)
    applyDocumentMode(doc, mode)
    if (changed) {
      for (const listener of [...modeListeners]) {
        try {
          listener()
        } catch {
          // Mode subscribers are isolated.
        }
      }
    }
    return changed
  }

  let mode = readStoredMode(storage)
  let botSessionId = readStoredSessionId(storage, BOT_SESSION_STORAGE_KEY)
  let nonBotSessionId = readStoredSessionId(storage, NON_BOT_SESSION_STORAGE_KEY)
  // Remember ids we opened as Bot sessions ourselves even before the UI plugin
  // publishes its `botSessionIds` set.
  const knownBotIds = new Set()
  if (botSessionId !== undefined) knownBotIds.add(botSessionId)
  const isBotSession = id => {
    if (id === undefined) return false
    if (knownBotIds.has(id)) return true
    try {
      if (typeof scope?.has === 'function' && scope.has(id)) return true
    } catch {
      // Unreadable scope falls back to only locally remembered Bot ids.
    }
    try {
      const ids = typeof scope?.getIds === 'function' ? scope.getIds() : null
      if (ids && typeof ids.has === 'function' && ids.has(id)) return true
    } catch {
      // Ignore unreadable scope snapshots.
    }
    return false
  }
  const rememberBotSession = id => {
    const next = nonEmptyString(id)
    if (next !== undefined) knownBotIds.add(next)
    if (next === botSessionId) return
    botSessionId = next
    writeStoredSessionId(storage, BOT_SESSION_STORAGE_KEY, next)
  }
  const rememberNonBotSession = id => {
    const next = nonEmptyString(id)
    if (next === nonBotSessionId) return
    nonBotSessionId = next
    writeStoredSessionId(storage, NON_BOT_SESSION_STORAGE_KEY, next)
  }
  if (mode === 'imagegen' && !imagegen.isActive()) {
    // Re-open a persisted imagegen view once its tabs exist; if the plugin is
    // not mounted at all, fall back to the session mode after the probe window.
    if (imagegen.isAvailable()) {
      try {
        imagegen.open()
      } catch {
        // Ignore restore failures; the fallback timer handles absence.
      }
    } else {
      restoreTimer = scheduleTimer(() => {
        restoreTimer = null
        if (mode !== 'imagegen' || imagegen.isActive()) return
        if (imagegen.isAvailable()) {
          try {
            imagegen.open()
          } catch {
            // The imagegen plugin may still be mounting.
          }
          return
        }
        setMode('session')
      }, 2000)
    }
  }
  applyDocumentMode(doc, mode)

  const selectPanel = panelId => {
    try {
      if (layout && typeof layout.selectPanel === 'function') {
        layout.selectPanel(panelId)
        return true
      }
    } catch {
      // A missing panel key must not break mode switching.
    }
    return false
  }

  const currentSessionId = () => {
    try {
      const snapshot = sessions?.list?.getSnapshot?.()
      const byId = snapshot?.byId
      if (byId && typeof byId === 'object') {
        for (const id of Object.keys(byId)) {
          if ((byId[id]?.retainedBy?.mainView ?? 0) > 0) return id
        }
      }
    } catch {
      // Treat an unreadable session list as "no current session".
    }
    return undefined
  }

  // DSH loads the client session list asynchronously after startup. A Bot row
  // click can land before it arrives; `uiWorkspace.openSession` then throws
  // "sessions.retain: unknown session". Keep the target and open it once the
  // list lands (or a short poll observes it) instead of dropping the click.
  let pendingOpen = null
  const clearPendingOpen = () => {
    if (pendingOpen === null) return
    const current = pendingOpen
    pendingOpen = null
    if (current.timer !== null) {
      try {
        clearTimeout(current.timer)
      } catch {
        // Already cleared.
      }
      timers.delete(current.timer)
    }
  }
  const openSessionNow = id => {
    if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') return false
    try {
      const result = uiWorkspace.openSession(id, 'explicit-session')
      if (result && typeof result.catch === 'function') result.catch(() => {})
      return true
    } catch {
      // Unknown session or a transient host error; the caller may retry.
      return false
    }
  }
  const scheduleOpenRetry = id => {
    clearPendingOpen()
    if (disposed) return
    const targetMode = mode
    const startedAt = Date.now()
    const state = { id, mode: targetMode, timer: null }
    pendingOpen = state
    try {
      const refreshed = sessions?.refresh?.()
      if (refreshed && typeof refreshed.catch === 'function') refreshed.catch(() => {})
    } catch {
      // DSH also refreshes the list after a reconnect; polling covers it.
    }
    // Poll outside the session-list notification: opening a session from a
    // list subscriber re-enters DSH's replaceMain while it is publishing.
    const poll = () => {
      if (pendingOpen !== state) return
      const modeFamilyChanged = (state.mode === 'bot') !== (mode === 'bot')
      if (disposed || modeFamilyChanged || Date.now() - startedAt > 15_000) {
        clearPendingOpen()
        return
      }
      if (openSessionNow(id)) {
        clearPendingOpen()
        return
      }
      state.timer = scheduleTimer(poll, 120)
    }
    state.timer = scheduleTimer(poll, 120)
  }
  const openSession = (sessionId, { skipIfCurrent = false } = {}) => {
    const id = nonEmptyString(sessionId)
    if (id === undefined) return false
    if (skipIfCurrent && currentSessionId() === id) {
      clearPendingOpen()
      return true
    }
    if (pendingOpen !== null && pendingOpen.id !== id) clearPendingOpen()
    if (openSessionNow(id)) {
      clearPendingOpen()
      return true
    }
    if (pendingOpen === null || pendingOpen.id !== id) scheduleOpenRetry(id)
    return false
  }

  const sessionListSnapshot = () => {
    try {
      return sessions?.list?.getSnapshot?.()
    } catch {
      return undefined
    }
  }
  const sessionListState = () => {
    const snapshot = sessionListSnapshot()
    const byId = snapshot?.byId
    if (!byId || typeof byId !== 'object') return 'unavailable'
    const phase = snapshot.phase
    if (phase === 'pending' || phase === 'loading') return 'pending'
    return 'ready'
  }
  const sessionExistsInList = id => {
    const snapshot = sessionListSnapshot()
    const byId = snapshot?.byId
    return Boolean(byId && typeof byId === 'object' && Object.prototype.hasOwnProperty.call(byId, id))
  }
  const clearMain = () => {
    if (!uiWorkspace || typeof uiWorkspace.clearMain !== 'function') return false
    try {
      uiWorkspace.clearMain()
      return true
    } catch {
      return false
    }
  }
  const botIdsPublished = () => {
    try {
      if (typeof scope?.isUiPublished === 'function' && scope.isUiPublished()) return true
      const ids = typeof scope?.getIds === 'function' ? scope.getIds() : null
      return Boolean(ids && typeof ids.size === 'number' && ids.size > 0)
    } catch {
      return false
    }
  }

  // Bring the centre conversation in line with the current mode: Bot mode
  // shows the remembered Bot session (or nothing), 会话/imagegen show the
  // remembered non-Bot session (or nothing) and never a Bot session.
  const reconcileConversation = () => {
    if (disposed) return false
    if (pendingOpen !== null) return false
    if (sessionListState() !== 'ready') return false
    const current = currentSessionId()
    if (mode === 'bot') {
      const target = botSessionId
      if (target !== undefined && sessionExistsInList(target)) {
        if (current !== target) openSession(target, { skipIfCurrent: true })
        return true
      }
      if (current !== undefined) {
        clearMain()
        return true
      }
      return false
    }
    if (current !== undefined && isBotSession(current)) {
      const target = nonBotSessionId
      if (target !== undefined && target !== current && !isBotSession(target) && sessionExistsInList(target)) {
        openSession(target, { skipIfCurrent: true })
        return true
      }
      clearMain()
      return true
    }
    // Only track a 会话 session once DSH's Bot session ids are known, so a
    // Bot session restored by DSH at startup is never mistaken for memory.
    if (current !== undefined && botIdsPublished()) rememberNonBotSession(current)
    return false
  }

  let reconcileTimer = null
  const scheduleReconcile = () => {
    if (disposed || reconcileTimer !== null) return
    reconcileTimer = scheduleTimer(() => {
      reconcileTimer = null
      reconcileConversation()
    }, 0)
  }

  let internalSwitch = 0
  const withInternalSwitch = fn => {
    internalSwitch += 1
    try {
      return fn()
    } finally {
      internalSwitch -= 1
    }
  }

  const switchMode = (next, { explicitBotSessionId, currentBefore } = {}) => {
    if (!SHELL_MODES.includes(next)) return false
    const previous = mode
    const previousCurrent = currentBefore === undefined ? currentSessionId() : currentBefore
    if (previous === next) {
      if (next === 'bot' && explicitBotSessionId !== undefined) {
        rememberBotSession(explicitBotSessionId)
        openSession(explicitBotSessionId, { skipIfCurrent: true })
      }
      return false
    }
    if (next === 'bot') {
      if (previousCurrent !== undefined && !isBotSession(previousCurrent)) {
        rememberNonBotSession(previousCurrent)
      }
      clearPendingOpen()
      setMode('bot')
      if (explicitBotSessionId !== undefined) {
        rememberBotSession(explicitBotSessionId)
        openSession(explicitBotSessionId, { skipIfCurrent: true })
      } else {
        reconcileConversation()
      }
      return true
    }
    if (previous === 'bot') {
      if (previousCurrent !== undefined && isBotSession(previousCurrent)) {
        rememberBotSession(previousCurrent)
      }
      clearPendingOpen()
      // The DS-Bot sidebar arms a short landing timer when the main view is
      // cleared; ignore that stale landing while another mode is active.
      botLandingBlockedUntil = Date.now() + 2000
      setMode(next)
      // Let plugins unmount Bot-only surfaces (including the DS-Bot sidebar
      // whose landing timer would otherwise reopen the Main Bot) before the
      // centre conversation is reconciled for the next mode.
      scheduleTimer(() => {
        if (!disposed && mode === next) reconcileConversation()
      }, 0)
      return true
    }
    setMode(next)
    return true
  }

  const closeImagegenFor = targetMode => {
    let active = false
    try {
      active = imagegen.isActive?.() === true
    } catch {
      active = isImagegenActive(doc)
    }
    if (!active) return true
    try {
      imagegen.close?.()
    } catch {
      closeImagegenView(doc)
    }
    const token = ++imagegenCloseToken
    const startedAt = Date.now()
    const retry = () => {
      if (disposed || token !== imagegenCloseToken || mode !== targetMode) return
      let stillActive = false
      try {
        stillActive = imagegen.isActive?.() === true
      } catch {
        stillActive = isImagegenActive(doc)
      }
      if (!stillActive) return
      if (Date.now() - startedAt > 300) return
      try {
        imagegen.close?.()
      } catch {
        closeImagegenView(doc)
      }
      scheduleTimer(retry, 40)
    }
    scheduleTimer(retry, 40)
    return true
  }

  const requestDetails = (id, tab) => {
    const detailId = nonEmptyString(id)
    if (detailId === undefined) return false
    const targetTab = tab === undefined ? null : tab
    if (uiHandlers && typeof uiHandlers.showDetails === 'function') {
      try {
        uiHandlers.showDetails(detailId, targetTab)
        return true
      } catch {
        return false
      }
    }
    pendingDetails = { id: detailId, tab: targetTab }
    return false
  }

  const enterBot = opts => {
    const input = opts !== null && typeof opts === 'object' ? opts : {}
    const currentBefore = currentSessionId()
    createSeed = null
    return withInternalSwitch(() => {
      closeImagegenFor('bot')
      selectPanel(null)
      const sessionId = nonEmptyString(input.sessionId)
      switchMode('bot', { explicitBotSessionId: sessionId, currentBefore })
      dispatchPanelActivate(doc, 'pengbao-bot')
      const details = nonEmptyString(input.details)
      if (details !== undefined) requestDetails(details, input.tab)
      return undefined
    })
  }

  const enterSession = () => {
    const currentBefore = currentSessionId()
    createSeed = null
    return withInternalSwitch(() => {
      clearPendingOpen()
      closeImagegenFor('session')
      selectPanel(null)
      switchMode('session', { currentBefore })
      return undefined
    })
  }

  const enterImagegen = () => {
    const currentBefore = currentSessionId()
    createSeed = null
    return withInternalSwitch(() => {
      let active = false
      let available = false
      try {
        active = imagegen.isActive?.() === true
        available = active || imagegen.isAvailable?.() === true
      } catch {
        active = isImagegenActive(doc)
        available = active
      }
      if (!active && !available) return false
      selectPanel(null)
      let opened = active
      if (!opened) {
        try {
          opened = imagegen.open?.() === true
        } catch {
          opened = openImagegenView(doc)
        }
      }
      if (!opened) return false
      switchMode('imagegen', { currentBefore })
      return true
    })
  }

  const openBotSession = (target, opts) => {
    const id = nonEmptyString(target)
    if (id === undefined) return false
    if (mode !== 'bot' && Date.now() < botLandingBlockedUntil) return false
    const input = opts !== null && typeof opts === 'object' ? opts : {}
    enterBot({ sessionId: id })
    if (input.details === true) {
      requestDetails(nonEmptyString(input.detailsId) ?? id, input.tab ?? null)
    }
    return true
  }

  const openMarket = () => {
    const currentBefore = currentSessionId()
    createSeed = null
    return withInternalSwitch(() => {
      closeImagegenFor('bot')
      switchMode('bot', { currentBefore })
      return selectPanel('bot-market')
    })
  }

  const notifyPublishRequest = () => {
    const current = publishRequest === null ? null : { ...publishRequest }
    for (const listener of [...publishRequestListeners]) {
      try {
        listener(current)
      } catch {
        // Publish request subscribers are isolated.
      }
    }
  }

  // Ask the Bot market panel to open its publish dialog for `botId` (or the
  // target picker when no Bot is given). The request lives in the service, not
  // in a component, so switching to a freshly-mounted market panel consumes it.
  const openPublish = target => {
    const botId = nonEmptyString(target)
    const currentBefore = currentSessionId()
    createSeed = null
    let selected = false
    withInternalSwitch(() => {
      closeImagegenFor('bot')
      switchMode('bot', { currentBefore })
      publishToken += 1
      publishRequest = { botId, token: publishToken }
      selected = selectPanel('bot-market')
    })
    notifyPublishRequest()
    return selected
  }

  const consumePublishRequest = token => {
    if (publishRequest === null) return null
    if (token !== undefined && token !== null && token !== publishRequest.token) return null
    const request = { ...publishRequest }
    publishRequest = null
    return request
  }

  const openCapabilities = open => {
    const next = open !== false
    const changed = capabilitiesOpen !== next
    capabilitiesOpen = next
    if (changed) {
      for (const listener of [...capabilityListeners]) {
        try {
          listener()
        } catch {
          // Capability subscribers are isolated.
        }
      }
    }
    return capabilitiesOpen
  }

  const registerUi = handlers => {
    const source = handlers !== null && typeof handlers === 'object' ? handlers : {}
    const normalized = {
      showDetails: typeof source.showDetails === 'function' ? source.showDetails : undefined,
      closeDetails: typeof source.closeDetails === 'function' ? source.closeDetails : undefined,
      openCreateStudio: typeof source.openCreateStudio === 'function' ? source.openCreateStudio : undefined,
      openWorkPanel: typeof source.openWorkPanel === 'function' ? source.openWorkPanel : undefined
    }
    uiHandlers = normalized
    if (pendingDetails !== null && normalized.showDetails) {
      const pending = pendingDetails
      pendingDetails = null
      try {
        normalized.showDetails(pending.id, pending.tab)
      } catch {
        // Pending detail requests are best-effort.
      }
    }
    return () => {
      if (uiHandlers === normalized) uiHandlers = null
    }
  }

  // Open the work-team create studio in Bot mode. `seed` is a one-time,
  // explicitly selected excerpt draft from a normal conversation (or null for
  // a blank start); it is validated here and never persisted. When the UI has
  // registered `openCreateStudio` it receives the seed directly; otherwise the
  // seed remains in memory for the create studio's `getCreateSeed` fallback.
  const openCreateStudio = seed => {
    const normalized = seed === null || seed === undefined ? null : normalizeCreateSeed(seed)
    if (seed !== null && seed !== undefined && normalized === null) return false
    createSeed = null
    const currentBefore = currentSessionId()
    let opened = false
    withInternalSwitch(() => {
      closeImagegenFor('bot')
      selectPanel(null)
      switchMode('bot', { currentBefore })
      if (uiHandlers && typeof uiHandlers.openCreateStudio === 'function') {
        try {
          uiHandlers.openCreateStudio(normalized)
          opened = true
        } catch {
          opened = false
        }
      }
      if (!opened) {
        createSeed = normalized
        dispatchPanelActivate(doc, 'pengbao-bot')
      }
    })
    return opened
  }

  const openWorkPanel = () => {
    const currentBefore = currentSessionId()
    createSeed = null
    let opened = false
    withInternalSwitch(() => {
      closeImagegenFor('bot')
      selectPanel(null)
      switchMode('bot', { currentBefore })
      dispatchPanelActivate(doc, 'pengbao-bot')
      if (uiHandlers && typeof uiHandlers.openWorkPanel === 'function') {
        try {
          uiHandlers.openWorkPanel()
          opened = true
        } catch {
          opened = false
        }
      }
    })
    return opened
  }

  const getCreateSeed = () => cloneCreateSeed(createSeed)

  const clearCreateSeed = () => {
    createSeed = null
  }

  const openSettings = sectionId => openDshSettings({ documentRef: doc, shortcuts, slots, sectionId })

  // Keep the highlighted mode in sync when imagegen is opened/closed from its
  // own UI (or another panel activation event arrives).
  const onImagegenAttributeChange = () => {
    if (internalSwitch > 0) return
    const active = isImagegenActive(doc)
    if (active && mode !== 'imagegen') switchMode('imagegen')
    else if (!active && mode === 'imagegen') switchMode('session')
  }
  const onPanelActivate = event => {
    if (internalSwitch > 0) return
    const detail = event?.detail
    if (detail === 'imagegen') {
      if (mode !== 'imagegen') switchMode('imagegen')
      return
    }
    if (detail === 'pengbao-bot') {
      if (mode !== 'bot') switchMode('bot')
      return
    }
    if (mode === 'imagegen') switchMode('session')
  }

  const html = doc?.documentElement
  if (typeof MutationObserverCtor === 'function' && html && typeof html.hasAttribute === 'function') {
    try {
      observer = new MutationObserverCtor(() => onImagegenAttributeChange())
      if (typeof observer.observe === 'function') {
        observer.observe(html, { attributes: true, attributeFilter: [ACTIVE_ATTR] })
      }
    } catch {
      observer = null
    }
  }
  if (typeof doc?.addEventListener === 'function') {
    try {
      doc.addEventListener('dsh-panel-activate', onPanelActivate)
    } catch {
      // Listener registration is best-effort.
    }
  }
  if (typeof imagegen.start === 'function') {
    try {
      imagegen.start()
    } catch {
      // Probing is best-effort.
    }
  }

  // The DSH session list and the UI-published Bot session ids both arrive
  // asynchronously after startup. Reconcile the centre conversation whenever
  // either lands, so a persisted Bot mode opens the remembered Bot session
  // (or clears the main view instead of showing a 会话 session).
  let unsubscribeSessions = null
  if (typeof sessions?.list?.subscribe === 'function') {
    try {
      unsubscribeSessions = sessions.list.subscribe(() => scheduleReconcile())
    } catch {
      unsubscribeSessions = null
    }
  }
  let unsubscribeScope = null
  if (typeof scope?.subscribe === 'function') {
    try {
      unsubscribeScope = scope.subscribe(() => scheduleReconcile())
    } catch {
      unsubscribeScope = null
    }
  }
  reconcileConversation()
  scheduleReconcile()

  const service = {
    // Serialized surface from phase4 plan §2.1.3.
    getMode: () => mode,
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {}
      modeListeners.add(listener)
      return () => {
        modeListeners.delete(listener)
      }
    },
    enterBot,
    registerUi,
    openCreateStudio,
    openWorkPanel,
    getCreateSeed,
    clearCreateSeed,
    enterSession,
    enterImagegen,
    openBotSession,
    openMarket,
    openPublish,
    getPublishRequest: () => (publishRequest === null ? null : { ...publishRequest }),
    subscribePublishRequest(listener) {
      if (typeof listener !== 'function') return () => {}
      publishRequestListeners.add(listener)
      return () => {
        publishRequestListeners.delete(listener)
      }
    },
    consumePublishRequest,
    clearPublishRequest(token) {
      return consumePublishRequest(token) !== null
    },
    openCapabilities,
    getCapabilitiesOpen: () => capabilitiesOpen,
    subscribeCapabilities(listener) {
      if (typeof listener !== 'function') return () => {}
      capabilityListeners.add(listener)
      return () => {
        capabilityListeners.delete(listener)
      }
    },
    setBotSessionIds(ids) {
      return scope.setIds(normalizeBotSessionIds(ids), { source: 'ui' })
    },
    getBotSessionIds: () => scope.getIds(),
    openSettings,
    // Minimal, backwards-compatible helpers for the UI seats.
    getPanel: () => {
      try {
        return layout?.panelInfo?.getSnapshot?.()?.activePanelId ?? null
      } catch {
        return null
      }
    },
    getActivePanelId() {
      return service.getPanel()
    },
    showDetails: (id, tab) => requestDetails(id, tab),
    closeDetails() {
      if (uiHandlers && typeof uiHandlers.closeDetails === 'function') {
        try {
          uiHandlers.closeDetails()
          return true
        } catch {
          return false
        }
      }
      return false
    },
    isBotMode: () => mode === 'bot',
    dispose() {
      if (disposed) return
      disposed = true
      clearPendingOpen()
      reconcileTimer = null
      imagegenCloseToken += 1
      for (const handle of timers) {
        try {
          clearTimeout(handle)
        } catch {
          // Ignore stale timer handles.
        }
      }
      timers.clear()
      if (restoreTimer !== null) {
        try {
          clearTimeout(restoreTimer)
        } catch {
          // Already cleared.
        }
        restoreTimer = null
      }
      if (observer !== null) {
        try {
          observer.disconnect()
        } catch {
          // Already disconnected.
        }
        observer = null
      }
      if (typeof unsubscribeSessions === 'function') {
        try {
          unsubscribeSessions()
        } catch {
          // Already unsubscribed.
        }
        unsubscribeSessions = null
      }
      if (typeof unsubscribeScope === 'function') {
        try {
          unsubscribeScope()
        } catch {
          // Already unsubscribed.
        }
        unsubscribeScope = null
      }
      if (typeof doc?.removeEventListener === 'function') {
        try {
          doc.removeEventListener('dsh-panel-activate', onPanelActivate)
        } catch {
          // Already removed.
        }
      }
      if (typeof imagegen.destroy === 'function') {
        try {
          imagegen.destroy()
        } catch {
          // Already destroyed.
        }
      }
      clearDocumentMode(doc)
      modeListeners.clear()
      capabilityListeners.clear()
      publishRequestListeners.clear()
      publishRequest = null
      uiHandlers = null
      pendingDetails = null
      createSeed = null
      if (ownsScope) scope.dispose()
    },
    // Exposed for tests and the shell wiring.
    scope,
    imagegen
  }
  return service
}

export const createModeService = createBotModeService
