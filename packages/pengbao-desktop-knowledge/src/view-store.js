/** Cross-view navigation between conversation citations and the library panel. */
export function createKnowledgeNavigation({ openPanel } = {}) {
  let snapshot = { requestId: 0, kind: 'items', itemId: '', artifactId: '', query: '', spaceId: '', tab: '' }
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
      update({ kind: 'item', itemId: itemId.trim(), artifactId: '', query: '', spaceId: '', tab: '' })
    },
    openSearch(query) {
      update({ kind: 'search', query: typeof query === 'string' ? query.trim() : '', itemId: '', artifactId: '', spaceId: '', tab: '' })
    },
    openItems(spaceId) {
      update({ kind: 'items', spaceId: typeof spaceId === 'string' ? spaceId : '', itemId: '', artifactId: '', query: '', tab: 'team' })
    },
    openArtifact(artifactId) {
      if (typeof artifactId !== 'string' || artifactId.trim() === '') return
      update({ kind: 'artifact', artifactId: artifactId.trim(), itemId: '', query: '', spaceId: '', tab: '' })
    },
    openPinned() {
      update({ kind: 'pinned', itemId: '', artifactId: '', query: '', spaceId: '', tab: 'pinned' })
    },
    openTab(tab) {
      update({ kind: 'items', tab: typeof tab === 'string' ? tab : 'recent', itemId: '', artifactId: '', query: '', spaceId: '' })
    }
  }
}
