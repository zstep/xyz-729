// Shared account-scoped pinned shortcuts store used by the library panel and sidebar group.

function normalizeSnapshot(value) {
  if (!value || typeof value !== 'object') return { pins: [], collapsed: false }
  return {
    pins: Array.isArray(value.pins) ? value.pins : [],
    collapsed: value.collapsed === true
  }
}

export function createLibraryPinStore(api) {
  let snapshot = { pins: [], collapsed: false, loaded: false, loading: false, error: '' }
  let loadTask = null
  const listeners = new Set()

  function emit() {
    for (const listener of [...listeners]) {
      try { listener() } catch { /* A broken subscriber must not block others. */ }
    }
  }

  function setState(next) {
    snapshot = { ...snapshot, ...next }
    emit()
  }

  function supported() {
    return Boolean(api && typeof api.listPins === 'function')
  }

  async function load(force = false) {
    if (!supported()) {
      setState({ loaded: true, loading: false, error: '' })
      return snapshot
    }
    if (loadTask && !force) return loadTask
    setState({ loading: true, error: '' })
    loadTask = (async () => {
      try {
        const result = normalizeSnapshot(await api.listPins())
        setState({ ...result, loaded: true, loading: false, error: '' })
      } catch (error) {
        setState({ loaded: true, loading: false, error: error instanceof Error ? error.message : String(error || '') })
      } finally {
        loadTask = null
      }
      return snapshot
    })()
    return loadTask
  }

  async function mutate(action) {
    if (!supported()) return snapshot
    try {
      const result = normalizeSnapshot(await action())
      setState({ ...result, loaded: true, loading: false, error: '' })
    } catch (error) {
      setState({ error: error instanceof Error ? error.message : String(error || '') })
    }
    return snapshot
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    load,
    supported,
    async pin(target) {
      if (!target?.key || !supported()) return snapshot
      await load()
      return mutate(() => api.setPin({
        key: target.key,
        kind: target.kind,
        target_id: target.target_id,
        title: target.title,
        ...(target.subtitle ? { subtitle: target.subtitle } : {}),
        ...(target.resource_id ? { resource_id: target.resource_id } : {}),
        local: target.local === true
      }))
    },
    async unpin(key) {
      if (!key || !supported()) return snapshot
      return mutate(() => api.removePin(key))
    },
    async toggle(target) {
      const current = await load()
      if (current.pins.some(pin => pin.key === target?.key)) return this.unpin(target.key)
      return this.pin(target)
    },
    async moveTop(key) {
      if (!key || !supported()) return snapshot
      return mutate(() => api.movePinTop(key))
    },
    async setCollapsed(collapsed) {
      if (!supported()) {
        setState({ collapsed: collapsed === true })
        return snapshot
      }
      return mutate(() => api.setPinsCollapsed(collapsed === true))
    },
    async prune(validKeys) {
      if (!supported()) return snapshot
      return mutate(() => api.prunePins(validKeys))
    },
    async refresh() {
      return load(true)
    }
  }
}

export function pinKeyForArtifact(artifactId) {
  return `artifact:${artifactId}`
}

export function pinKeyForItem(itemId) {
  return `item:${itemId}`
}

export function pinKeyForSpace(spaceId) {
  return `space:${spaceId}`
}
