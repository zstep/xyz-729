// PengBao addition (2026-12): lightweight store for the active group chat view.

function noop() {}

export function createBotGroupNav() {
  let snapshot = { roomId: null, version: 0 }
  const listeners = new Set()

  function notify() {
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Subscriber failures must not break navigation.
      }
    }
  }

  function set(roomId) {
    snapshot = { roomId, version: snapshot.version + 1 }
    notify()
  }

  return {
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      if (typeof listener !== 'function') return noop
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    open(roomId) {
      const next = typeof roomId === 'string' ? roomId.trim() : ''
      if (next === '') {
        if (snapshot.roomId !== null) set(null)
        return
      }
      if (next === snapshot.roomId) return
      set(next)
    },
    close() {
      if (snapshot.roomId === null) return
      set(null)
    }
  }
}