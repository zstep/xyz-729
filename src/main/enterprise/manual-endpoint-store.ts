import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { SecretStore } from './session-store'

export interface ManualGatewayEndpoint {
  readonly port: number
  readonly token: string
}

export interface ManualEndpointStore {
  load(): Promise<ManualGatewayEndpoint | undefined>
  save(endpoint: ManualGatewayEndpoint): Promise<void>
}

const TOKEN = /^[A-Za-z0-9_-]{32,512}$/

function validPort(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 65535
}

function validEndpoint(value: unknown): value is ManualGatewayEndpoint {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const item = value as Record<string, unknown>
  return validPort(item.port) && typeof item.token === 'string' && TOKEN.test(item.token)
}

/**
 * Per-account manual gateway endpoint. The token is encrypted at rest with the
 * OS credential store; a corrupt or undecryptable file is treated as absent so
 * a fresh endpoint can be generated without blocking sign-in.
 */
export function createManualEndpointStore(path: string, secretStore: SecretStore): ManualEndpointStore {
  return {
    async load() {
      let parsed: unknown
      try { parsed = JSON.parse(await readFile(path, 'utf8')) } catch { return undefined }
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined
      const record = parsed as Record<string, unknown>
      if (record.version !== 1 || !validPort(record.port) || typeof record.encryptedToken !== 'string') return undefined
      try {
        const token = secretStore.decrypt(Buffer.from(record.encryptedToken, 'base64'))
        return TOKEN.test(token) ? { port: record.port, token } : undefined
      } catch {
        return undefined
      }
    },
    async save(endpoint) {
      if (!validEndpoint(endpoint)) throw new Error('Invalid manual gateway endpoint')
      let encrypted: Buffer
      try { encrypted = secretStore.encrypt(endpoint.token) } catch { throw new Error('Unable to encrypt manual gateway endpoint') }
      const temporary = `${path}.${randomUUID()}.tmp`
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        const document = JSON.stringify({ version: 1, port: endpoint.port, encryptedToken: encrypted.toString('base64') }) + '\n'
        await writeFile(temporary, document, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        await chmod(temporary, 0o600)
        await rename(temporary, path)
      } catch (error) {
        try { await unlink(temporary) } catch { /* Preserve the original write failure. */ }
        throw new Error('Unable to save manual gateway endpoint', { cause: error })
      }
    }
  }
}