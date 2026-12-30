// Connects library/pin "添加到会话" actions to the mounted conversation composer
// without leaking state between normal sessions and Bot sessions.

export function createComposerBridge() {
  const handlers = new Map()
  const pending = []
  const listeners = new Set()

  function emit() {
    for (const listener of [...listeners]) {
      try { listener() } catch { /* ignore */ }
    }
  }

  function deliver(handler, payloads) {
    try {
      const result = handler.attach(payloads)
      if (result && typeof result.then === 'function') return result
      return Promise.resolve(result)
    } catch (error) {
      return Promise.reject(error)
    }
  }

  return {
    register(handler) {
      handlers.set(handler.id, handler)
      const queued = pending.splice(0)
      for (const entry of queued) {
        if (entry.claimed) continue
        entry.claimed = true
        void deliver(handler, entry.payloads).catch(() => {})
      }
      emit()
      return () => {
        if (handlers.get(handler.id) === handler) handlers.delete(handler.id)
        emit()
      }
    },
    async attach(payloads) {
      const list = Array.isArray(payloads) ? payloads.filter(Boolean) : []
      if (list.length === 0) return { queued: false, delivered: false }
      const active = [...handlers.values()]
      if (active.length === 1) {
        await deliver(active[0], list)
        return { queued: false, delivered: true }
      }
      if (active.length > 1) {
        const target = active[active.length - 1]
        await deliver(target, list)
        return { queued: false, delivered: true }
      }
      pending.push({ payloads: list, claimed: false })
      emit()
      return { queued: true, delivered: false }
    },
    hasMountedComposer() {
      return handlers.size > 0
    },
    pendingCount() {
      return pending.length
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }
  }
}
