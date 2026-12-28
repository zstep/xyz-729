import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { PengbaoKnowledgeClient } from './knowledge'
import type { SecretStore } from './session-store'

const PLUGIN_KEY_PATTERN = /^pbk_[A-Za-z0-9_-]{20,256}$/u
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/u
export const KNOWLEDGE_PLUGIN_KEY_NAME = 'dsh-weknora'

export interface StoredKnowledgePluginKey {
  keyId: string
  keyPrefix: string
  apiKey: string
}

export interface KnowledgePluginKeyStore {
  load(): Promise<StoredKnowledgePluginKey | undefined>
  save(key: StoredKnowledgePluginKey): Promise<void>
  clear(): Promise<void>
}

interface StoredDocument {
  version: 1
  keyId: string
  keyPrefix: string
  encryptedKey: string
}

function validStoredKey(value: unknown): value is StoredKnowledgePluginKey {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.keyId === 'string' && KEY_ID_PATTERN.test(record.keyId) &&
    typeof record.keyPrefix === 'string' && record.keyPrefix.length <= 32 &&
    typeof record.apiKey === 'string' && PLUGIN_KEY_PATTERN.test(record.apiKey)
}

/** Encrypt the per-account read-only WeKnora plugin key with the OS credential store. */
export function createKnowledgePluginKeyStore(path: string, secretStore: SecretStore): KnowledgePluginKeyStore {
  return {
    async load() {
      let parsed: unknown
      try { parsed = JSON.parse(await readFile(path, 'utf8')) } catch { return undefined }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
      const record = parsed as Record<string, unknown>
      if (record.version !== 1 || typeof record.keyId !== 'string' || !KEY_ID_PATTERN.test(record.keyId) ||
        typeof record.keyPrefix !== 'string' || typeof record.encryptedKey !== 'string') return undefined
      try {
        const apiKey = secretStore.decrypt(Buffer.from(record.encryptedKey, 'base64'))
        const stored = { keyId: record.keyId, keyPrefix: record.keyPrefix, apiKey }
        return validStoredKey(stored) ? stored : undefined
      } catch {
        return undefined
      }
    },
    async save(key) {
      if (!validStoredKey(key)) throw new Error('Invalid knowledge plugin key')
      let encrypted: Buffer
      try { encrypted = secretStore.encrypt(key.apiKey) } catch { throw new Error('Unable to encrypt knowledge plugin key') }
      const temporary = `${path}.${randomUUID()}.tmp`
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        const document: StoredDocument = {
          version: 1,
          keyId: key.keyId,
          keyPrefix: key.keyPrefix,
          encryptedKey: encrypted.toString('base64')
        }
        await writeFile(temporary, `${JSON.stringify(document)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        await chmod(temporary, 0o600)
        await rename(temporary, path)
      } catch (error) {
        try { await unlink(temporary) } catch { /* Preserve the original write failure. */ }
        throw new Error('Unable to save knowledge plugin key', { cause: error })
      }
    },
    async clear() {
      try { await unlink(path) } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('Unable to clear knowledge plugin key')
      }
    }
  }
}

function report(log: ((line: string) => void) | undefined, line: string): void {
  try { log?.(line) } catch { /* Diagnostics must not affect account startup. */ }
}

/**
 * Return a live per-user read-only WeKnora plugin key. The stored key is
 * reused when the platform still lists it as active; otherwise a fresh key is
 * issued and persisted. Network failures keep the stored key so startup does
 * not require the platform to be reachable.
 */
export async function ensureKnowledgePluginKey(options: {
  store: KnowledgePluginKeyStore
  client: PengbaoKnowledgeClient
  log?: (line: string) => void
}): Promise<string | undefined> {
  const { store, client } = options
  const stored = await store.load()
  if (stored !== undefined) {
    try {
      const keys = await client.listPluginKeys()
      const match = keys.find(key => key.id === stored.keyId)
      if (match !== undefined && match.status === 'active' && (match.revoked_at ?? null) === null) {
        return stored.apiKey
      }
      await store.clear()
    } catch (error) {
      report(options.log, `[knowledge] plugin key validation deferred: ${error instanceof Error ? error.message : 'unknown error'}`)
      return stored.apiKey
    }
  }
  try {
    const created = await client.createPluginKey(KNOWLEDGE_PLUGIN_KEY_NAME)
    const apiKey = created.api_key
    if (typeof apiKey !== 'string' || !PLUGIN_KEY_PATTERN.test(apiKey) || !KEY_ID_PATTERN.test(created.id)) {
      throw new Error('platform returned an invalid plugin key')
    }
    const next: StoredKnowledgePluginKey = {
      keyId: created.id,
      keyPrefix: typeof created.key_prefix === 'string' ? created.key_prefix : apiKey.slice(0, 12),
      apiKey
    }
    await store.save(next)
    return apiKey
  } catch (error) {
    report(options.log, `[knowledge] plugin key unavailable: ${error instanceof Error ? error.message : 'unknown error'}`)
    return undefined
  }
}

/** Revoke the account's stored plugin key on sign-out/account switch and drop the file. */
export async function revokeKnowledgePluginKey(options: {
  store: KnowledgePluginKeyStore
  client: PengbaoKnowledgeClient | undefined
  log?: (line: string) => void
}): Promise<void> {
  const { store, client } = options
  let stored: StoredKnowledgePluginKey | undefined
  try { stored = await store.load() } catch { stored = undefined }
  // Local cleanup never waits on the platform; a failed revoke leaves an
  // unused key that the user can remove later.
  try { await store.clear() } catch (error) {
    report(options.log, `[knowledge] plugin key cleanup failed: ${error instanceof Error ? error.message : 'unknown error'}`)
  }
  if (stored !== undefined && client !== undefined) {
    try { await client.revokePluginKey(stored.keyId) } catch (error) {
      report(options.log, `[knowledge] plugin key revoke failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
  }
}
