// Central DOM contract for the imagegen plugin (1.11.0 / VisioWork) and the
// shell-side bridge used by the mode switcher. Keep every selector here so a
// version difference only requires changing one file.

export const IMAGEGEN_SELECTORS = Object.freeze({
  tabs: '[data-dsh-imagegen-session-tabs]',
  tabImage: '[data-dsh-imagegen-tab="image"]',
  tabSession: '[data-dsh-imagegen-tab="session"]',
  view: '[data-dsh-imagegen-view]'
})

export const IMAGEGEN_ACTIVE_ATTR = 'data-dsh-imagegen-active'

function safeDocument(documentRef) {
  if (documentRef !== undefined && documentRef !== null) return documentRef
  try {
    return typeof document === 'undefined' ? undefined : document
  } catch {
    return undefined
  }
}

function querySelector(documentRef, selector) {
  const doc = safeDocument(documentRef)
  if (!doc || typeof doc.querySelector !== 'function') return null
  try {
    return doc.querySelector(selector)
  } catch {
    return null
  }
}

export function isImagegenActive(documentRef) {
  const doc = safeDocument(documentRef)
  const html = doc?.documentElement
  if (!html || typeof html.hasAttribute !== 'function') return false
  try {
    return html.hasAttribute(IMAGEGEN_ACTIVE_ATTR)
  } catch {
    return false
  }
}

export function hasImagegenTabs(documentRef) {
  return querySelector(documentRef, IMAGEGEN_SELECTORS.tabs) !== null
}

export function isImagegenAvailable(documentRef) {
  return hasImagegenTabs(documentRef) || isImagegenActive(documentRef)
}

export function imagegenTabElement(documentRef, kind) {
  const selector = kind === 'session' ? IMAGEGEN_SELECTORS.tabSession : IMAGEGEN_SELECTORS.tabImage
  return querySelector(documentRef, selector)
}

export function clickImagegenTab(documentRef, kind) {
  const element = imagegenTabElement(documentRef, kind)
  if (element === null || typeof element.click !== 'function') return false
  try {
    element.click()
    return true
  } catch {
    return false
  }
}

export function openImagegenView(documentRef) {
  return clickImagegenTab(documentRef, 'image')
}

export function closeImagegenView(documentRef) {
  return clickImagegenTab(documentRef, 'session')
}

/**
 * Availability/active probe for the mode switcher and mode service.
 * Uses a MutationObserver when the host provides one and falls back to a
 * tolerant interval poll otherwise. Polling only runs while the probe is
 * active and is always cleared by destroy().
 */
export function createImagegenBridge(options = {}) {
  const opts = options !== null && typeof options === 'object' ? options : {}
  const doc = safeDocument(opts.documentRef ?? opts.document)
  const win = opts.windowRef ?? doc?.defaultView
  const MutationObserverCtor = opts.MutationObserver ?? win?.MutationObserver ?? globalThis.MutationObserver
  const setIntervalRef = opts.setInterval ?? globalThis.setInterval
  const clearIntervalRef = opts.clearInterval ?? globalThis.clearInterval
  const intervalMs = Number.isFinite(opts.intervalMs) && opts.intervalMs > 0 ? opts.intervalMs : 1000
  const listeners = new Set()
  let available = false
  let started = false
  let observer = null
  let pollTimer = null
  let observing = false

  const read = () => {
    try {
      return isImagegenAvailable(doc)
    } catch {
      return false
    }
  }

  const notify = () => {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // A subscriber failure must never break probing.
      }
    }
  }

  const refresh = () => {
    const next = read()
    if (next === available) return false
    available = next
    notify()
    return true
  }

  const onDocumentChange = () => {
    refresh()
  }

  const start = () => {
    if (started) return
    started = true
    available = read()
    const html = doc?.documentElement
    if (typeof MutationObserverCtor === 'function' && (html || doc?.body)) {
      try {
        observer = new MutationObserverCtor(() => refresh())
        if (html && typeof observer.observe === 'function') {
          observer.observe(html, { attributes: true, attributeFilter: [IMAGEGEN_ACTIVE_ATTR] })
          observing = true
        }
        const root = doc.body ?? html
        if (root && typeof observer.observe === 'function') {
          observer.observe(root, { childList: true, subtree: true })
          observing = true
        }
        if (!observing) observer = null
      } catch {
        observer = null
        observing = false
      }
    }
    if (typeof doc?.addEventListener === 'function') {
      try {
        doc.addEventListener('dsh-panel-activate', onDocumentChange)
      } catch {
        // Listener registration is best-effort.
      }
    }
    if (!observing && typeof setIntervalRef === 'function' && typeof clearIntervalRef === 'function' && typeof doc?.querySelector === 'function') {
      try {
        pollTimer = setIntervalRef(() => refresh(), intervalMs)
      } catch {
        pollTimer = null
      }
    }
  }

  const destroy = () => {
    if (!started) return
    started = false
    if (observer !== null) {
      try {
        observer.disconnect()
      } catch {
        // Already disconnected.
      }
      observer = null
    }
    observing = false
    if (pollTimer !== null) {
      try {
        clearIntervalRef(pollTimer)
      } catch {
        // Already cleared.
      }
      pollTimer = null
    }
    if (typeof doc?.removeEventListener === 'function') {
      try {
        doc.removeEventListener('dsh-panel-activate', onDocumentChange)
      } catch {
        // Already removed.
      }
    }
  }

  return {
    selectors: IMAGEGEN_SELECTORS,
    start,
    destroy,
    refresh,
    isActive() {
      return isImagegenActive(doc)
    },
    hasTabs() {
      return hasImagegenTabs(doc)
    },
    isAvailable() {
      return isImagegenAvailable(doc)
    },
    getSnapshot() {
      // The snapshot must stay stable between store notifications; refresh on
      // explicit reads keeps the component in sync with synchronous DOM changes.
      const next = read()
      available = next
      return available
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return () => {}
      listeners.add(listener)
      start()
      return () => {
        listeners.delete(listener)
      }
    },
    click(kind) {
      const clicked = clickImagegenTab(doc, kind === 'session' ? 'session' : 'image')
      if (clicked) refresh()
      return clicked
    },
    open() {
      if (isImagegenActive(doc)) return true
      const clicked = clickImagegenTab(doc, 'image')
      if (clicked) refresh()
      return clicked
    },
    close() {
      if (!isImagegenActive(doc)) return true
      const clicked = clickImagegenTab(doc, 'session')
      if (clicked) refresh()
      return clicked
    },
    waitForInactive(timeoutMs = 300) {
      if (!isImagegenActive(doc)) return Promise.resolve(true)
      const limit = Number.isFinite(timeoutMs) && timeoutMs >= 0 ? timeoutMs : 300
      const interval = opts.pollMs ?? 30
      const deadline = Date.now() + limit
      return new Promise(resolve => {
        const tick = () => {
          if (!isImagegenActive(doc)) {
            refresh()
            resolve(true)
            return
          }
          if (Date.now() >= deadline) {
            resolve(false)
            return
          }
          clickImagegenTab(doc, 'session')
          setTimeout(tick, interval)
        }
        tick()
      })
    }
  }
}
