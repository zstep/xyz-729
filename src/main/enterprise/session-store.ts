import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export interface SecretStore {
  encrypt(value: string): Buffer
  decrypt(value: Buffer): string
}
export interface StoredSession {
  token: string
  expiresAt?: number
  refreshToken?: string
  refreshExpiresAt?: number
}

export interface SessionStore {
  load(server: string): Promise<StoredSession | undefined>
  save(server: string, session: StoredSession): Promise<void>
  clear(server: string): Promise<void>
}
interface StoredSessionFile { version: 1; server: string; encryptedToken: string }

function validOptionalTime(value: unknown): value is number | undefined {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value) && value > 0)
}

function validSession(value: unknown): value is StoredSession {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.token === 'string' && record.token.length > 0 &&
    validOptionalTime(record.expiresAt) &&
    (record.refreshToken === undefined || (typeof record.refreshToken === 'string' && record.refreshToken.length > 0)) &&
    validOptionalTime(record.refreshExpiresAt)
}

function parseCredential(plain: string): StoredSession | undefined {
  try {
    const parsed: unknown = JSON.parse(plain)
    if (validSession(parsed)) {
      return {
        token: parsed.token,
        ...(parsed.expiresAt === undefined ? {} : { expiresAt: parsed.expiresAt }),
        ...(parsed.refreshToken === undefined ? {} : { refreshToken: parsed.refreshToken }),
        ...(parsed.refreshExpiresAt === undefined ? {} : { refreshExpiresAt: parsed.refreshExpiresAt })
      }
    }
  } catch { /* Legacy files store the raw token string. */ }
  // Compatibility with sessions saved before bearer refresh tokens existed.
  return plain.length > 0 ? { token: plain } : undefined
}

function canonicalServer(server: string): string {
  const url = new URL(server)
  if (url.protocol !== 'https:') throw new Error('Session server must use HTTPS')
  url.pathname = url.pathname.replace(/\/$/, '')
  return url.href
}
function isStored(value: unknown): value is StoredSessionFile {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return record.version === 1 && typeof record.server === 'string' && typeof record.encryptedToken === 'string'
}

export function createFileSessionStore(path: string, secretStore: SecretStore): SessionStore {
  return {
    async load(server) {
      let parsed: unknown
      try { parsed = JSON.parse(await readFile(path, 'utf8')) } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
        throw new Error('Unable to read Pengbao session')
      }
      if (!isStored(parsed) || parsed.server !== canonicalServer(server)) return undefined
      let plain: string
      try { plain = secretStore.decrypt(Buffer.from(parsed.encryptedToken, 'base64')) } catch { throw new Error('Unable to decrypt Pengbao session') }
      return parseCredential(plain)
    },
    async save(server, session) {
      const canonical = canonicalServer(server)
      if (!validSession(session)) throw new Error('Invalid Pengbao session')
      let encrypted: Buffer
      try { encrypted = secretStore.encrypt(JSON.stringify(session)) } catch { throw new Error('Unable to encrypt Pengbao session') }
      const temporary = `${path}.${randomUUID()}.tmp`
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        const document = JSON.stringify({ version: 1, server: canonical, encryptedToken: encrypted.toString('base64') }) + '\n'
        await writeFile(temporary, document, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        await chmod(temporary, 0o600)
        await rename(temporary, path)
      } catch (error) {
        try { await unlink(temporary) } catch { /* Preserve the original write failure. */ }
        throw new Error('Unable to save Pengbao session')
      }
    },
    async clear(server) {
      // Check the binding before deleting so one server cannot erase another server's token.
      const canonical = canonicalServer(server)
      let parsed: unknown
      try {
        const document = await readFile(path, 'utf8')
        try { parsed = JSON.parse(document) } catch { parsed = undefined }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
        throw new Error('Unable to clear Pengbao session')
      }
      // A corrupt credential file cannot be bound to another server. Remove it
      // rather than leaving an unreadable token that blocks local logout forever.
      if (typeof parsed === 'object' && parsed !== null && 'server' in parsed &&
        typeof parsed.server === 'string' && parsed.server !== canonical) return
      try { await unlink(path) } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('Unable to clear Pengbao session')
      }
    }
  }
}
