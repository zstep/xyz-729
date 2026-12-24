import { describe, expect, it, vi } from 'vitest'
import {
  NOTICE_PREFS_KEY,
  createNoticeController,
  noticeKindOf,
  noticeTarget,
  readNoticePrefs,
  writeNoticePrefs
} from '../packages/pengbao-desktop-bots/src/notice-model.js'

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value))
    },
    removeItem: key => {
      map.delete(key)
    },
    raw: () => Object.fromEntries(map)
  }
}

const identityT = key => key

function makeController(overrides = {}) {
  const calls = []
  const opened = []
  const storage = overrides.storage ?? memoryStorage()
  const state = overrides.state ?? {
    rooms: [{ id: 'r1', name: '项目组' }],
    bots: [{ id: 'b1', name: '业务 Bot' }]
  }
  const visibility = overrides.visibility ?? (() => 'hidden')
  const controller = createNoticeController({
    notify: options => {
      calls.push(options)
    },
    prefsStorage: storage,
    t: overrides.t ?? identityT,
    getState: () => (typeof state === 'function' ? state() : state),
    onOpenTarget: target => {
      opened.push(target)
    },
    visibility,
    ...(overrides.controller ?? {})
  })
  return { controller, calls, opened, storage, state }
}

describe('notice prefs', () => {
  it('uses the documented localStorage key and defaults to enabled with updates', () => {
    expect(NOTICE_PREFS_KEY).toBe('pengbao.bot.notify')
    expect(readNoticePrefs(memoryStorage())).toEqual({ enabled: true, includeUpdates: true })
    expect(readNoticePrefs(undefined)).toEqual({ enabled: true, includeUpdates: true })
  })

  it('round-trips prefs and tolerates corrupt JSON or throwing storage', () => {
    const storage = memoryStorage()
    expect(writeNoticePrefs(storage, { enabled: false, includeUpdates: false })).toBe(true)
    expect(readNoticePrefs(storage)).toEqual({ enabled: false, includeUpdates: false })
    expect(writeNoticePrefs(storage, { enabled: true })).toBe(true)
    expect(readNoticePrefs(storage)).toEqual({ enabled: true, includeUpdates: true })

    const corrupt = memoryStorage({ [NOTICE_PREFS_KEY]: '{not-json' })
    expect(readNoticePrefs(corrupt)).toEqual({ enabled: true, includeUpdates: true })
    const wrongTypes = memoryStorage({ [NOTICE_PREFS_KEY]: JSON.stringify({ enabled: 'no', includeUpdates: 1 }) })
    expect(readNoticePrefs(wrongTypes)).toEqual({ enabled: true, includeUpdates: true })

    const bad = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      }
    }
    expect(readNoticePrefs(bad)).toEqual({ enabled: true, includeUpdates: true })
    expect(writeNoticePrefs(bad, { enabled: false, includeUpdates: true })).toBe(false)
    expect(writeNoticePrefs(null, { enabled: false })).toBe(false)
  })
})

describe('noticeKindOf', () => {
  it('classifies urgent and update notice kinds', () => {
    const urgent = [
      'approval', 'question', 'view', 'secret', 'connector', 'handoff', 'learning',
      'mail', 'computer', 'goal', 'blocked', 'paused', 'alert'
    ]
    for (const kind of urgent) {
      expect(noticeKindOf({ kind }), kind).toBe('urgent')
    }
    for (const kind of ['group', 'done', 'message']) {
      expect(noticeKindOf({ kind }), kind).toBe('update')
    }
    expect(noticeKindOf(null)).toBe('urgent')
  })
})

describe('noticeTarget', () => {
  const state = {
    rooms: [{ id: 'r1', name: '项目组' }],
    bots: [{ id: 'b1', name: '业务 Bot' }]
  }

  it('resolves existing rooms first, then bots, else null', () => {
    expect(noticeTarget({ roomId: 'r1', botId: 'b1' }, state)).toEqual({ kind: 'room', roomId: 'r1' })
    expect(noticeTarget({ botId: 'b1' }, state)).toEqual({ kind: 'bot', botId: 'b1' })
    expect(noticeTarget({ roomId: 'missing' }, state)).toBeNull()
    expect(noticeTarget({ roomId: 'missing', botId: 'b1' }, state)).toEqual({ kind: 'bot', botId: 'b1' })
    expect(noticeTarget({ botId: 'missing' }, state)).toBeNull()
    expect(noticeTarget(null, state)).toBeNull()
    expect(noticeTarget({ roomId: 'r1' }, undefined)).toBeNull()
  })
})

describe('createNoticeController', () => {
  it('notifies once for an urgent notice and dedupes by seq', () => {
    const { controller, calls, opened } = makeController()
    const notice = { seq: 1, kind: 'approval', botId: 'b1', text: '需要你批准 bash' }
    expect(controller.handle('notice', notice)).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      tag: 'pengbao-bot-notice-1',
      body: '需要你批准 bash'
    })
    expect(typeof calls[0].onClick).toBe('function')
    expect(calls[0].title).toBe('业务 Bot')

    expect(controller.handle('notice', notice)).toBe(false)
    expect(calls).toHaveLength(1)

    expect(controller.handle('notice', { seq: 2, kind: 'approval', botId: 'b1', text: '再批准一个' })).toBe(true)
    expect(calls).toHaveLength(2)
    expect(calls[1].tag).toBe('pengbao-bot-notice-2')
    expect(opened).toEqual([])
  })

  it('ignores non-notice events, invalid seq values and truncates body to 180 chars', () => {
    const { controller, calls } = makeController()
    expect(controller.handle('revision', { seq: 1, kind: 'approval' })).toBe(false)
    expect(controller.handle('notice', { seq: 0, kind: 'approval', botId: 'b1' })).toBe(false)
    expect(controller.handle('notice', { seq: -3, kind: 'approval', botId: 'b1' })).toBe(false)
    expect(controller.handle('notice', { seq: 1.5, kind: 'approval', botId: 'b1' })).toBe(false)
    expect(controller.handle('notice', { seq: '2', kind: 'approval', botId: 'b1' })).toBe(false)
    expect(controller.handle('notice', null)).toBe(false)
    expect(calls).toHaveLength(0)

    const longText = '字'.repeat(250)
    expect(controller.handle('notice', { seq: 3, kind: 'approval', botId: 'b1', text: longText })).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].body).toHaveLength(180)
    expect(calls[0].body).toBe(longText.slice(0, 180))
  })

  it('uses the localized kind title when no bot or room name is known', () => {
    const t = key => `T:${key}`
    const { controller, calls } = makeController({ t, state: {} })
    expect(controller.handle('notice', { seq: 1, kind: 'question', text: '选哪个？' })).toBe(true)
    expect(calls[0].title).toBe('T:notify.title.question')
  })

  it('notifies updates only while hidden and when enabled with includeUpdates', () => {
    let visibilityValue = 'visible'
    const storage = memoryStorage()
    const { controller, calls } = makeController({
      storage,
      visibility: () => visibilityValue
    })

    expect(controller.handle('notice', { seq: 1, kind: 'group', botId: 'b1', text: '大家好' })).toBe(false)
    expect(calls).toHaveLength(0)

    visibilityValue = 'hidden'
    expect(controller.handle('notice', { seq: 2, kind: 'group', botId: 'b1', text: '大家好' })).toBe(true)
    expect(calls).toHaveLength(1)

    // An update with neither botId nor roomId cannot be opened later; skip it.
    const noTargetSeq = controller.handle('notice', { seq: 3, kind: 'group', text: '无目标' })
    expect(noTargetSeq).toBe(false)
    expect(calls).toHaveLength(1)

    writeNoticePrefs(storage, { enabled: true, includeUpdates: false })
    expect(controller.handle('notice', { seq: 4, kind: 'group', botId: 'b1', text: '不弹' })).toBe(false)
    expect(calls).toHaveLength(1)

    writeNoticePrefs(storage, { enabled: false, includeUpdates: true })
    expect(controller.handle('notice', { seq: 5, kind: 'approval', botId: 'b1', text: '审批也不弹' })).toBe(false)
    expect(calls).toHaveLength(1)
  })

  it('notifies urgent notices even while the window is visible', () => {
    const { controller, calls } = makeController({ visibility: () => 'visible' })
    expect(controller.handle('notice', { seq: 1, kind: 'approval', botId: 'b1', text: '需要批准' })).toBe(true)
    expect(calls).toHaveLength(1)
  })

  it('resets dedupe when the feed boot changes and ignores repeated hellos', () => {
    const { controller, calls } = makeController()
    expect(controller.handle('hello', { boot: 'B1' })).toBe(false)
    expect(controller.handle('notice', { seq: 5, kind: 'approval', botId: 'b1', text: '一' })).toBe(true)
    expect(calls).toHaveLength(1)

    expect(controller.handle('hello', { boot: 'B1' })).toBe(false)
    expect(controller.handle('notice', { seq: 5, kind: 'approval', botId: 'b1', text: '一' })).toBe(false)
    expect(calls).toHaveLength(1)

    expect(controller.handle('hello', { boot: 'B2' })).toBe(false)
    expect(controller.handle('notice', { seq: 5, kind: 'approval', botId: 'b1', text: '二' })).toBe(true)
    expect(calls).toHaveLength(2)

    expect(controller.handle('hello', { value: { boot: 'B3' } })).toBe(false)
    expect(controller.handle('notice', { seq: 5, kind: 'approval', botId: 'b1', text: '三' })).toBe(true)
    expect(calls).toHaveLength(3)
  })

  it('re-notifies from seq 1 after a boot change reaches the controller from the feed', () => {
    const { controller, calls } = makeController()
    expect(controller.handle('hello', { boot: 'B1' })).toBe(false)
    for (const seq of [1, 2, 3]) {
      expect(controller.handle('notice', { seq, kind: 'approval', botId: 'b1', text: `一-${seq}` })).toBe(true)
    }
    expect(calls).toHaveLength(3)

    // Same boot repeats stay deduped.
    expect(controller.handle('hello', { boot: 'B1' })).toBe(false)
    expect(controller.handle('notice', { seq: 1, kind: 'approval', botId: 'b1', text: '重复' })).toBe(false)
    expect(calls).toHaveLength(3)

    // A restarted host gets a new boot and restarts seq at 1.
    expect(controller.handle('hello', { boot: 'B2' })).toBe(false)
    expect(controller.handle('notice', { seq: 1, kind: 'approval', botId: 'b1', text: '二-1' })).toBe(true)
    expect(controller.handle('notice', { seq: 2, kind: 'approval', botId: 'b1', text: '二-2' })).toBe(true)
    expect(calls).toHaveLength(5)
    expect(calls[3].body).toBe('二-1')
  })

  it('opens the room or bot target when the notification is clicked', () => {
    const { controller, calls, opened } = makeController()
    expect(controller.handle('notice', { seq: 1, kind: 'approval', roomId: 'r1', text: '群里等你' })).toBe(true)
    calls[0].onClick()
    expect(opened).toEqual([{ kind: 'room', roomId: 'r1' }])

    expect(controller.handle('notice', { seq: 2, kind: 'approval', botId: 'b1', text: '单聊等你' })).toBe(true)
    calls[1].onClick()
    expect(opened).toEqual([{ kind: 'room', roomId: 'r1' }, { kind: 'bot', botId: 'b1' }])

    expect(controller.handle('notice', { seq: 3, kind: 'approval', roomId: 'ghost', botId: 'ghost', text: '无目标' })).toBe(true)
    expect(() => calls[2].onClick()).not.toThrow()
    expect(opened).toEqual([
      { kind: 'room', roomId: 'r1' },
      { kind: 'bot', botId: 'b1' },
      null
    ])
  })

  it('swallows notify failures without breaking the caller', () => {
    const notify = vi.fn(() => {
      throw new Error('bridge down')
    })
    const controller = createNoticeController({
      notify,
      prefsStorage: memoryStorage(),
      t: identityT,
      getState: () => ({ rooms: [], bots: [] }),
      onOpenTarget: () => {}
    })
    expect(controller.handle('notice', { seq: 1, kind: 'approval', text: 'x' })).toBe(false)
    expect(notify).toHaveBeenCalledOnce()
  })
})