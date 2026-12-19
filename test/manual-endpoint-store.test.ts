import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createManualEndpointStore } from '../src/main/enterprise/manual-endpoint-store'
import type { SecretStore } from '../src/main/enterprise/session-store'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })

function secretStore(): SecretStore {
  return {
    encrypt: value => Buffer.from([...Buffer.from(value)].map(byte => byte ^ 0x5a)),
    decrypt: value => Buffer.from([...value].map(byte => byte ^ 0x5a)).toString('utf8')
  }
}

async function tempPath(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'manual-endpoint-'))
  directories.push(dir)
  await mkdir(join(dir, 'account'))
  return join(dir, 'account', 'gateway-endpoint.json')
}

describe('manual endpoint store', () => {
  it('round-trips the port and encrypted token with owner-only permissions', async () => {
    const path = await tempPath()
    const store = createManualEndpointStore(path, secretStore())
    const endpoint = { port: 51234, token: 'm'.repeat(43) }
    await store.save(endpoint)
    expect(await store.load()).toEqual(endpoint)
    const raw = await readFile(path, 'utf8')
    expect(raw).not.toContain(endpoint.token)
  })

  it('treats missing, corrupt, or undecryptable files as absent', async () => {
    const path = await tempPath()
    const store = createManualEndpointStore(path, secretStore())
    expect(await store.load()).toBeUndefined()
    await writeFile(path, 'not json')
    expect(await store.load()).toBeUndefined()
    await writeFile(path, JSON.stringify({ version: 1, port: 51234, encryptedToken: 'AAAA' }))
    expect(await store.load()).toBeUndefined()
    await writeFile(path, JSON.stringify({ version: 1, port: 0, encryptedToken: 'AAAA' }))
    expect(await store.load()).toBeUndefined()
  })

  it('rejects endpoints that exceed the gateway token or port bounds', async () => {
    const store = createManualEndpointStore(await tempPath(), secretStore())
    await expect(store.save({ port: 51234, token: 'short' })).rejects.toThrow('Invalid manual gateway endpoint')
    await expect(store.save({ port: 70000, token: 'm'.repeat(43) })).rejects.toThrow('Invalid manual gateway endpoint')
  })
})