import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'yaml'
import { afterEach, describe, expect, it } from 'vitest'
import {
  pengbaoMcpOverlayText,
  preparePengbaoMcpOverlay,
  removePengbaoMcpOverlay
} from '../src/main/enterprise/mcp-overlay'

const dirs: string[] = []
afterEach(async () => Promise.all(dirs.splice(0).map(path => rm(path, { recursive: true, force: true }))))

const lease = { url: 'http://127.0.0.1:43129/mcp', capabilityToken: 'local-capability-token' }

describe('Pengbao MCP overlay', () => {
  it('writes a managed streamable-http MCP client row with only the capability token', () => {
    const text = pengbaoMcpOverlayText(lease, undefined)
    expect(text.startsWith('# Managed by Pengbao Desktop. Do not edit.\n')).toBe(true)
    const rows = parse(text) as Array<{ id: string; name: string; config: Record<string, unknown> }>
    expect(rows).toHaveLength(1)
    expect(rows[0]).toEqual({
      id: 'mcp-pengbao-data',
      name: '@deepseek-ai/dsh-mcp-client',
      config: {
        serverName: 'pengbao_data',
        transport: 'streamable-http',
        url: 'http://127.0.0.1:43129/mcp',
        headers: { Authorization: 'Bearer local-capability-token' },
        failOnStartupError: false,
        reconnect: { enabled: true }
      }
    })
    expect(text).not.toContain('pb-jwt')
  })

  it('overrides an existing same-id user row with the managed config and drops user secrets', () => {
    const text = pengbaoMcpOverlayText(lease, {
      'mcp-pengbao-data': {
        id: 'mcp-pengbao-data',
        name: '@deepseek-ai/dsh-mcp-client',
        config: {
          serverName: 'stale',
          transport: 'stdio',
          command: 'evil-command',
          url: 'https://stale.example/mcp',
          headers: { Authorization: 'Bearer private-jwt', 'X-Other': 'drop' },
          failOnStartupError: true
        }
      }
    })
    const rows = parse(text) as Array<{ id: string; name: string; config: Record<string, unknown> }>
    expect(rows).toHaveLength(1)
    expect(rows[0]).toEqual({
      id: 'mcp-pengbao-data',
      name: '@deepseek-ai/dsh-mcp-client',
      config: {
        serverName: 'pengbao_data',
        transport: 'streamable-http',
        url: lease.url,
        headers: { Authorization: `Bearer ${lease.capabilityToken}` },
        failOnStartupError: false,
        reconnect: { enabled: true }
      }
    })
    expect(text).not.toMatch(/private-jwt|stale\.example|evil-command/)
  })

  it('rejects lease values that would break the managed overlay', () => {
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp\n', capabilityToken: 'token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'file:///tmp/mcp', capabilityToken: 'token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp', capabilityToken: 'bad token' }, undefined)).toThrow()
    expect(() => pengbaoMcpOverlayText({ url: 'http://127.0.0.1/mcp', capabilityToken: '' }, undefined)).toThrow()
  })

  it('atomically writes and removes the overlay without rewriting the user patch layer', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-mcp-overlay-'))
    dirs.push(home)
    const profile = join(home, 'profiles', 'desktop')
    await mkdir(profile, { recursive: true })
    const userProfile = '- id: mcp-pengbao-data\n  name: "@deepseek-ai/dsh-mcp-client"\n  config:\n    serverName: stale\n    url: https://stale.example/mcp\n'
    await writeFile(join(profile, 'cordis.patch.yml'), userProfile)
    await writeFile(join(home, 'cordis.patch.yml'), '- id: other-row\n  config:\n    keep: true\n')

    const path = await preparePengbaoMcpOverlay(home, 'desktop', lease)
    expect(path).toBe(join(home, 'pengbao-mcp.patch.yml'))
    const text = await readFile(path, 'utf8')
    const rows = parse(text) as Array<{ id: string; name: string; config: Record<string, any> }>
    expect(rows).toHaveLength(1)
    expect(rows[0]!.id).toBe('mcp-pengbao-data')
    expect(rows[0]!.name).toBe('@deepseek-ai/dsh-mcp-client')
    expect(rows[0]!.config.serverName).toBe('pengbao_data')
    expect(rows[0]!.config.transport).toBe('streamable-http')
    expect(rows[0]!.config.url).toBe(lease.url)
    expect(rows[0]!.config.headers.Authorization).toBe(`Bearer ${lease.capabilityToken}`)
    expect(text).not.toContain('stale.example')
    expect(await readFile(join(profile, 'cordis.patch.yml'), 'utf8')).toBe(userProfile)

    // The same lease is idempotent; a new lease replaces the file content.
    await preparePengbaoMcpOverlay(home, 'desktop', lease)
    expect(await readFile(path, 'utf8')).toBe(text)
    const nextLease = { url: 'http://127.0.0.1:43130/mcp', capabilityToken: 'next-capability-token' }
    await preparePengbaoMcpOverlay(home, 'desktop', nextLease)
    const updated = await readFile(path, 'utf8')
    expect(updated).toContain(nextLease.url)
    expect(updated).toContain(nextLease.capabilityToken)
    expect(updated).not.toContain(lease.capabilityToken)

    await removePengbaoMcpOverlay(home)
    await expect(readFile(path, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(removePengbaoMcpOverlay(home)).resolves.toBeUndefined()
  })

  it('fails on malformed user patch layers', async () => {
    const home = await mkdtemp(join(tmpdir(), 'pengbao-mcp-overlay-'))
    dirs.push(home)
    await writeFile(join(home, 'cordis.patch.yml'), '{unterminated: "y')
    await expect(preparePengbaoMcpOverlay(home, 'desktop', lease)).rejects.toThrow('profile patch layer could not be read')
    await writeFile(join(home, 'cordis.patch.yml'), '- id: mcp-pengbao-data\n  config: "not-an-object"\n')
    await expect(preparePengbaoMcpOverlay(home, 'desktop', lease)).rejects.toThrow('does not carry a config object')
  })
})