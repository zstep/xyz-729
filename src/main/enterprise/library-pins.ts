import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { LibraryPin, LibraryPinsResponse } from '../../shared/knowledge'

const MAX_PINS = 100
const PIN_KINDS = new Set(['artifact', 'item', 'space'])

interface StoredPinState {
  version: 1
  collapsed: boolean
  pins: LibraryPin[]
}

export interface LibraryPinStoreOptions {
  storagePath: string
  now?(): number
  log?(line: string): void
}

export interface LibraryPinStore {
  list(): Promise<LibraryPinsResponse>
  set(pin: LibraryPin): Promise<LibraryPinsResponse>
  remove(key: string): Promise<LibraryPinsResponse>
  moveTop(key: string): Promise<LibraryPinsResponse>
  setCollapsed(collapsed: boolean): Promise<LibraryPinsResponse>
  prune(validKeys: readonly string[]): Promise<LibraryPinsResponse>
  flush(): Promise<void>
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function normalizeText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '' || /[\u0000-\u001f\u007f]/u.test(trimmed)) return undefined
  return trimmed.slice(0, max)
}

function sanitizePin(value: unknown): LibraryPin | undefined {
  const record = asRecord(value)
  if (record === undefined) return undefined
  const kind = typeof record.kind === 'string' && PIN_KINDS.has(record.kind) ? record.kind as LibraryPin['kind'] : undefined
  const targetId = normalizeText(record.target_id, 191)
  const key = normalizeText(record.key, 255)
  const title = normalizeText(record.title, 255)
  if (kind === undefined || targetId === undefined || key === undefined || title === undefined) return undefined
  const subtitle = normalizeText(record.subtitle, 255)
  const resourceId = normalizeText(record.resource_id, 191)
  return {
    key,
    kind,
    target_id: targetId,
    title,
    local: record.local === true,
    pinned_at: typeof record.pinned_at === 'string' ? record.pinned_at : new Date(0).toISOString(),
    order: typeof record.order === 'number' && Number.isFinite(record.order) ? record.order : 0,
    ...(subtitle === undefined ? {} : { subtitle }),
    ...(resourceId === undefined ? {} : { resource_id: resourceId })
  }
}

function normalizePin(raw: LibraryPin): LibraryPin | undefined {
  return sanitizePin(raw)
}

export function createLibraryPinStore(options: LibraryPinStoreOptions): LibraryPinStore {
  const now = options.now ?? (() => Date.now())
  const log = options.log ?? (() => {})
  let state: StoredPinState = { version: 1, collapsed: false, pins: [] }
  let loaded: Promise<void> | undefined
  let persistChain: Promise<void> = Promise.resolve()
  let dirty = false

  function ensureLoaded(): Promise<void> {
    loaded ??= (async () => {
      try {
        const parsed = asRecord(JSON.parse(await readFile(options.storagePath, 'utf8')))
        if (parsed?.version !== 1) return
        const pins: LibraryPin[] = []
        const seen = new Set<string>()
        if (Array.isArray(parsed.pins)) {
          for (const entry of parsed.pins.slice(0, MAX_PINS)) {
            const pin = sanitizePin(entry)
            if (pin === undefined || seen.has(pin.key)) continue
            seen.add(pin.key)
            pins.push(pin)
          }
        }
        pins.sort((a, b) => a.order - b.order)
        state = { version: 1, collapsed: parsed.collapsed === true, pins }
      } catch {
        state = { version: 1, collapsed: false, pins: [] }
      }
    })()
    return loaded
  }

  function persist(): Promise<void> {
    dirty = false
    const snapshot = JSON.stringify(state)
    persistChain = persistChain.catch(() => {}).then(async () => {
      const path = options.storagePath
      const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        await writeFile(temporary, `${snapshot}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        await chmod(temporary, 0o600)
        await rename(temporary, path)
      } catch (error) {
        try { await unlink(temporary) } catch { /* Preserve the original write failure. */ }
        log(`[library-pins] persist failed: ${error instanceof Error ? error.message : 'unknown error'}`)
      }
    })
    return persistChain
  }

  function snapshot(): LibraryPinsResponse {
    return { pins: state.pins.map(pin => ({ ...pin })), collapsed: state.collapsed }
  }

  function reindex(): void {
    state.pins = state.pins.map((pin, index) => ({ ...pin, order: index }))
  }

  return {
    async list() {
      await ensureLoaded()
      return snapshot()
    },
    async set(pin) {
      await ensureLoaded()
      const normalized = normalizePin(pin)
      if (normalized === undefined) throw new Error('固定项信息不完整。')
      const existingIndex = state.pins.findIndex(entry => entry.key === normalized.key)
      const entry: LibraryPin = {
        ...normalized,
        pinned_at: existingIndex === -1 ? new Date(now()).toISOString() : state.pins[existingIndex]!.pinned_at
      }
      if (existingIndex === -1) {
        state.pins = [entry, ...state.pins].slice(0, MAX_PINS)
      } else {
        state.pins = state.pins.map((item, index) => index === existingIndex ? entry : item)
      }
      reindex()
      dirty = true
      await persist()
      return snapshot()
    },
    async remove(key) {
      await ensureLoaded()
      if (typeof key !== 'string' || key === '') return snapshot()
      const before = state.pins.length
      state.pins = state.pins.filter(pin => pin.key !== key)
      if (state.pins.length !== before) {
        reindex()
        dirty = true
        await persist()
      }
      return snapshot()
    },
    async moveTop(key) {
      await ensureLoaded()
      const index = state.pins.findIndex(pin => pin.key === key)
      if (index <= 0) return snapshot()
      const [entry] = state.pins.splice(index, 1)
      state.pins = [entry!, ...state.pins]
      reindex()
      dirty = true
      await persist()
      return snapshot()
    },
    async setCollapsed(collapsed) {
      await ensureLoaded()
      const next = collapsed === true
      if (state.collapsed !== next) {
        state.collapsed = next
        dirty = true
        await persist()
      }
      return snapshot()
    },
    async prune(validKeys) {
      await ensureLoaded()
      const valid = new Set(Array.isArray(validKeys) ? validKeys.filter(key => typeof key === 'string') : [])
      const before = state.pins.length
      state.pins = state.pins.filter(pin => valid.has(pin.key))
      if (state.pins.length !== before) {
        reindex()
        dirty = true
        await persist()
      }
      return snapshot()
    },
    async flush() {
      await ensureLoaded()
      if (dirty) await persist()
      await persistChain.catch(() => {})
    }
  }
}

export function artifactPinKey(artifactId: string): string {
  return `artifact:${artifactId}`
}

export function itemPinKey(itemId: string): string {
  return `item:${itemId}`
}

export function spacePinKey(spaceId: string): string {
  return `space:${spaceId}`
}

export function pinStoragePath(accountRoot: string): string {
  return join(accountRoot, 'library-pins.json')
}
