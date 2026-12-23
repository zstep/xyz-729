import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareDesktopProfileForHost } from '../../src/main/shell/profile-startup'
import { DesktopBackendController } from '../../src/main/shell/backend/backend-controller'

const deps = vi.hoisted(() => ({ repair: vi.fn(), project: vi.fn(), lease: vi.fn(), pin: vi.fn(), align: vi.fn(), reclaim: vi.fn(), bot: vi.fn() }))
vi.mock('../../src/main/profile/profile-maintenance', () => ({ cleanProfiles: deps.repair, prepareProfileWithLease: deps.lease }))
vi.mock('../../src/main/profile/profile-use-lock', () => ({ reclaimReusedProfileUseLock: deps.reclaim }))
vi.mock('../../src/main/profile/generation-launch', () => ({ prepareGenerationsForLaunch: deps.project }))
vi.mock('../../src/main/profile/profile-store', () => ({ ensureStoreDirPinned: deps.pin, alignRecordedPnpm: deps.align }))
vi.mock('../../src/main/profile/bot-runtime-bundle', () => ({ ensureFixedBotGeneration: deps.bot }))

const options = () => ({
  dshHome: '/fixture/home', runtimeDir: '/fixture/installation', safeMode: false, note: vi.fn()
})

describe('desktop Profile startup', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    deps.repair.mockResolvedValue([])
    deps.lease.mockImplementation(async (_options: unknown, _name: string, run: () => Promise<void>) => run())
    deps.project.mockResolvedValue(undefined)
    deps.pin.mockResolvedValue(undefined)
    deps.align.mockResolvedValue(undefined)
    deps.reclaim.mockResolvedValue(false)
    deps.bot.mockResolvedValue('current')
  })

  it('skips normal Profile repair and generation preparation entirely in Safe Mode', async () => {
    await prepareDesktopProfileForHost({ ...options(), safeMode: true })
    expect(deps.reclaim).toHaveBeenCalledExactlyOnceWith(join('/fixture/home', 'profiles', 'desktop-safe-mode'))
expect(deps.repair).not.toHaveBeenCalled()
    expect(deps.lease).not.toHaveBeenCalled()
    expect(deps.pin).not.toHaveBeenCalled()
    expect(deps.bot).not.toHaveBeenCalled()
    expect(deps.project).not.toHaveBeenCalled()
  })

  it.each([{ removed: [] }, { removed: ['@deepseek-ai/dsh-schedule'] }])('prepares generations after repair returns $removed without an installer callback', async ({ removed }) => {
    deps.repair.mockResolvedValue(removed)
    const input = options()
    await prepareDesktopProfileForHost(input)
    expect(deps.repair).toHaveBeenCalledExactlyOnceWith({
      dshHome: input.dshHome,
      bundledNodeModulesPath: join(input.runtimeDir, 'node_modules'),
      note: input.note
    })
    expect(deps.project).toHaveBeenCalledExactlyOnceWith(input.dshHome, input.note, 'desktop')
    expect(deps.repair.mock.invocationCallOrder[0]).toBeLessThan(deps.project.mock.invocationCallOrder[0] ?? 0)
  })

  it('waits for removal to finish before preparing generations', async () => {
    let finishRepair: ((removed: string[]) => void) | undefined
    deps.repair.mockImplementation(() => new Promise<string[]>(resolve => { finishRepair = resolve }))
    const preparation = prepareDesktopProfileForHost(options())
    expect(deps.repair).toHaveBeenCalledTimes(1)
    expect(deps.project).not.toHaveBeenCalled()
    if (finishRepair === undefined) throw new Error('Repair did not start')
    finishRepair(['@deepseek-ai/dsh-schedule'])
    await preparation
    expect(deps.project).toHaveBeenCalledTimes(1)
  })

  it('installs the bundled bot generation before projecting generations', async () => {
    const order: string[] = []
    deps.bot.mockImplementation(async () => { order.push('bot'); return 'installed' })
    deps.project.mockImplementation(async () => { order.push('project') })
    const botRuntime = {
      generationDirectory: '/fixture/generation',
      pluginName: 'ds-bot' as const,
      version: '0.4.15',
      digest: 'a'.repeat(64)
    }
    const input = { ...options(), botRuntime }
    await prepareDesktopProfileForHost(input)
    expect(deps.bot).toHaveBeenCalledExactlyOnceWith(input.dshHome, botRuntime, input.note)
    expect(order).toEqual(['bot', 'project'])
    expect(input.note).toHaveBeenCalledWith('[desktop] bot runtime generation: installed')
  })

  it('does not repeat the generation outcome when the bot runtime fails', async () => {
    deps.bot.mockResolvedValue('failed')
    const input = options()
    await prepareDesktopProfileForHost(input)
    expect(deps.project).toHaveBeenCalledTimes(1)
    expect(input.note).not.toHaveBeenCalledWith('[desktop] bot runtime generation: failed')
  })

  it('blocks Host creation and generation sweep on repair failure, then retries through the same preparation', async () => {
    const input = options()
    const failure = new Error('core shadow removal failed')
    deps.repair.mockRejectedValueOnce(failure).mockResolvedValue([])
    const host = { start: vi.fn().mockResolvedValue(undefined), stop: vi.fn().mockResolvedValue(undefined) }
    const create = vi.fn(() => host)
    const backend = new DesktopBackendController(create, () => {})
    await expect(backend.start(() => prepareDesktopProfileForHost(input))).rejects.toThrow(failure)
    expect(create).not.toHaveBeenCalled()
    expect(deps.project).not.toHaveBeenCalled()
    await backend.start(() => prepareDesktopProfileForHost(input))
    expect(create).toHaveBeenCalledTimes(1)
    expect(deps.repair).toHaveBeenCalledTimes(2)
    await backend.stop()
    await backend.start(() => prepareDesktopProfileForHost(input))
    expect(deps.repair).toHaveBeenCalledTimes(3)
    await backend.stop()
  })

  it('states the recorded pnpm store for the desktop Profile before projecting', async () => {
    const order: string[] = []
    deps.pin.mockImplementation(async () => {
      order.push('pin')
      return '/p/store'
    })
    deps.project.mockImplementation(async () => { order.push('project') })
    const input = options()
    await prepareDesktopProfileForHost(input)
    // node_modules records the store it was linked from; an unpinned .npmrc
    // makes every later pnpm operation fail with ERR_PNPM_UNEXPECTED_STORE.
    expect(deps.pin).toHaveBeenCalledExactlyOnceWith(input.dshHome, 'desktop')
    expect(order).toEqual(['pin', 'project'])
    expect(input.note).toHaveBeenCalledWith('[desktop] pinned Profile pnpm store: /p/store')
  })

  it('aligns Profile pnpm metadata to the bundled runtime before pinning the store', async () => {
    const runtimeDir = await mkdtemp(join(tmpdir(), 'dsh-runtime-'))
    try {
      await mkdir(join(runtimeDir, 'node_modules', 'pnpm'), { recursive: true })
      await writeFile(join(runtimeDir, 'node_modules', 'pnpm', 'package.json'), JSON.stringify({ name: 'pnpm', version: '10.34.5' }))
      const order: string[] = []
      deps.align.mockImplementation(async () => { order.push('align'); return { from: 'pnpm@11.0.9', to: 'pnpm@10.34.5' } })
      deps.pin.mockImplementation(async () => { order.push('pin'); return undefined })
      deps.project.mockImplementation(async () => { order.push('project') })
      const input = { ...options(), runtimeDir }
      await prepareDesktopProfileForHost(input)
      // A tree whose recorded packageManager/storeDir belong to pnpm 11 makes
      // every later Profile operation fail under the bundled pnpm 10.
      expect(deps.align).toHaveBeenCalledExactlyOnceWith(input.dshHome, 'desktop', '10.34.5')
      expect(order).toEqual(['align', 'pin', 'project'])
      expect(input.note).toHaveBeenCalledWith('[desktop] aligned Profile pnpm metadata: pnpm@11.0.9 -> pnpm@10.34.5')
    } finally {
      await rm(runtimeDir, { recursive: true, force: true })
    }
  })

  it('leaves Profile metadata alone when the build ships no pnpm', async () => {
    await prepareDesktopProfileForHost(options())
    expect(deps.align).not.toHaveBeenCalled()
    expect(deps.pin).toHaveBeenCalledTimes(1)
  })

it('preserves generation preparation failures and does not create a Host', async () => {
    const failure = new Error('generation projection failed')
    deps.project.mockRejectedValue(failure)
    const create = vi.fn()
    const backend = new DesktopBackendController(create, () => {})
    await expect(backend.start(() => prepareDesktopProfileForHost(options()))).rejects.toThrow(failure)
    expect(deps.repair).toHaveBeenCalledTimes(1)
    expect(create).not.toHaveBeenCalled()
  })
})