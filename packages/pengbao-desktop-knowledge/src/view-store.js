/** Cross-view navigation between conversation citations and the library panel. */
export function createKnowledgeNavigation({ openPanel } = {}) {
  let snapshot = { requestId: 0, kind: 'items', itemId: '', query: '', spaceId: '' }
  const listeners = new Set()

  function emit() {
    for (const listener of [...listeners]) {
      try { listener() } catch { /* One broken subscriber must not block navigation. */ }
    }
  }

  function update(next) {
    snapshot = { ...snapshot, ...next, requestId: snapshot.requestId + 1 }
    try { openPanel?.() } catch { /* The panel may already be selected. */ }
    emit()
  }

  return {
    getSnapshot() { return snapshot },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    openItem(itemId) {
      if (typeof itemId !== 'string' || itemId.trim() === '') return
      update({ kind: 'item', itemId: itemId.trim(), query: '', spaceId: '' })
    },
    openSearch(query) {
      update({ kind: 'search', query: typeof query === 'string' ? query.trim() : '', itemId: '', spaceId: '' })
    },
    openItems(spaceId) {
      update({ kind: 'items', spaceId: typeof spaceId === 'string' ? spaceId : '', itemId: '', query: '' })
    }
  }
}
