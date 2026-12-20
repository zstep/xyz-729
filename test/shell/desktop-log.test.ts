import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { installDesktopLogFile } from '../../src/main/shell/desktop-log'

const roots: string[] = []
const stops: Array<() => void> = []

afterEach(async () => {
  for (const stop of stops.splice(0)) stop()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

it('mirrors console output into the account harness log and stops on uninstall', async () => {
  const root = await mkdtemp(join(tmpdir(), 'pengbao-desktop-log-'))
  roots.push(root)
  const path = join(root, 'accounts', 'fixture', 'logs', 'harness.log')
  const stop = installDesktopLogFile(path)
  stops.push(stop)
  console.error('[desktop] fixture stage (+12ms)')
  const deadline = Date.now() + 3_000
  let text = ''
  while (Date.now() < deadline) {
    text = await readFile(path, 'utf8').catch(() => '')
    if (text.includes('[desktop] fixture stage (+12ms)')) break
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  expect(text).toContain('[error] [desktop] fixture stage (+12ms)')
  stop()
  stops.splice(stops.indexOf(stop), 1)
  console.error('after stop')
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(await readFile(path, 'utf8')).not.toContain('after stop')
})
