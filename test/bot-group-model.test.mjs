import { describe, expect, it, vi } from 'vitest'
import {
  ROOM_MAX_MEMBERS,
  ROOM_MIN_MEMBERS,
  ROOM_MODES,
  applyMention,
  buildRoomSessionMap,
  draftKey,
  loadRoomDraft,
  mentionCandidates,
  orderRooms,
  roomSessionIds,
  roomStatusOf,
  roomTitle,
  saveRoomDraft
} from '../packages/pengbao-desktop-bots/src/group-model.js'

describe('group-model constants', () => {
  it('matches the backend room limits and reply modes', () => {
    expect(ROOM_MIN_MEMBERS).toBe(2)
    expect(ROOM_MAX_MEMBERS).toBe(12)
    expect(ROOM_MODES).toEqual(['admin', 'everyone'])
  })
})

describe('roomSessionIds and buildRoomSessionMap', () => {
  it('room_session_ids_cover_all_room_parts', () => {
    const room = {
      id: 'r1',
      sessionId: 's-own',
      ownParts: ['s-own-old', 's-own-old', ''],
      parts: ['s-part-1', 's-part-1', null],
      memberSessions: { b1: 's-m1', b2: 's-m2', b3: '', b4: 42 }
    }
    const ids = roomSessionIds(room)
    expect(ids).toEqual(['r1', 's-own', 's-own-old', 's-part-1', 's-m1', 's-m2'])
    expect(new Set(ids).size).toBe(ids.length)

    const result = buildRoomSessionMap({
      rooms: [
        room,
        { id: 'r2', sessionId: 's-r2', ownParts: [], parts: [], memberSessions: {} }
      ]
    })
    expect(result.map).toBeInstanceOf(Map)
    for (const id of ids) {
      expect(result.isRoomSession(id)).toBe(true)
      expect(result.roomOf(id)).toBe('r1')
      expect(result.map.get(id)).toBe('r1')
    }
    expect(result.isRoomSession('s-r2')).toBe(true)
    expect(result.roomOf('s-r2')).toBe('r2')
    expect(result.isRoomSession('unknown')).toBe(false)
    expect(result.roomOf('unknown')).toBeUndefined()
    expect(result.isRoomSession('')).toBe(false)
    expect(result.isRoomSession(undefined)).toBe(false)
    expect(buildRoomSessionMap().map.size).toBe(0)
    expect(roomSessionIds(undefined)).toEqual([])
  })
})

describe('orderRooms, roomTitle and roomStatusOf', () => {
  it('order_and_title_and_status', () => {
    const rooms = [
      { id: 'a', name: 'Beta', createdAt: 100, lastAt: 300 },
      { id: 'b', name: 'Alpha', createdAt: 100, lastAt: 300 },
      { id: 'c', name: 'Pinned Old', createdAt: 1, lastAt: 1, pinned: true },
      { id: 'd', name: 'No Time' },
      { id: 'e', name: 'Pinned New', createdAt: 5, lastAt: 500, pinned: true }
    ]
    expect(orderRooms(rooms).map(room => room.id)).toEqual(['e', 'c', 'b', 'a', 'd'])
    expect(orderRooms(rooms)).not.toBe(rooms)
    expect(orderRooms([])).toEqual([])
    expect(orderRooms()).toEqual([])

    expect(roomTitle({ id: 'r1', name: ' 项目组 ', members: ['b1', 'b2'] })).toBe('项目组')
    const names = { b1: '甲', b2: '乙', b3: '丙', b4: '丁' }
    expect(roomTitle({ id: 'r2', name: '   ', members: ['b1', 'b2', 'b3', 'b4'] }, id => names[id]))
      .toBe('甲、乙、丙')
    expect(roomTitle({ id: 'r3', name: '', members: ['b1'], mode: 'admin' }, () => undefined)).toBe('')
    expect(roomTitle(undefined)).toBe('')

    const approval = [{ id: 'a1', roomId: 'r1', tool: 'shell' }]
    const inbox = {
      items: [
        { id: 'i1', roomId: 'r1', group: 'decide', kind: 'question' },
        { id: 'i2', roomId: 'r2', group: 'fix', kind: 'blocked' },
        { id: 'i3', roomId: 'r1', group: 'suggest', kind: 'learning' }
      ]
    }
    const runningWork = { rooms: { r1: [{ botId: 'b2', tool: 'bash' }] }, waiting: {}, delegations: {} }
    const waitingWork = {
      rooms: {},
      waiting: {
        b3: {
          bots: [],
          rooms: ['r1'],
          for: [],
          waits: [{ id: 'w1', room: 'r1', name: '项目组', at: 1 }]
        }
      },
      delegations: {}
    }
    const delegatingWork = {
      rooms: {},
      waiting: {},
      delegations: {
        r1: [
          { id: 'd1', botId: 'b2', status: 'running' },
          { id: 'd2', botId: 'b3', status: 'done' }
        ]
      }
    }

    // Precedence: approval > needs_you > running > waiting > idle.
    expect(roomStatusOf('r1', runningWork, approval, inbox)).toBe('approval')
    expect(roomStatusOf('r1', runningWork, [], inbox)).toBe('needs_you')
    expect(roomStatusOf('r2', runningWork, [], inbox)).toBe('needs_you')
    expect(roomStatusOf('r1', runningWork, [], { items: [inbox.items[2]] })).toBe('running')
    expect(roomStatusOf('r1', runningWork, [], null)).toBe('running')
    expect(roomStatusOf('r1', waitingWork, [], null)).toBe('waiting')
    expect(roomStatusOf('r1', { waiting: { b3: { waits: [{ id: 'w1', room: 'r1' }] } } }, [], null))
      .toBe('waiting')
    expect(roomStatusOf('r1', delegatingWork, [], null)).toBe('waiting')
    expect(roomStatusOf('r1', { rooms: {}, waiting: {}, delegations: { r1: [{ id: 'd1', status: 'done' }] } }, [], null))
      .toBe('idle')
    expect(roomStatusOf('r1', { rooms: { r1: [] } }, [], null)).toBe('idle')
    expect(roomStatusOf('r1', {}, [], null)).toBe('idle')
    expect(roomStatusOf('r1')).toBe('idle')
  })
})

describe('mentionCandidates and applyMention', () => {
  it('mentions_only_room_members', () => {
    const admin = { id: 'b1', name: '项目经理' }
    const business = { id: 'b2', name: '业务 Bot' }
    const outsider = { id: 'b3', name: '业务外援' }
    const bots = [admin, business, outsider]
    const room = { id: 'r1', members: ['b2', 'b1'], admin: 'b1', mode: 'admin' }

    expect(mentionCandidates(room, bots, '业')).toEqual([business])
    expect(mentionCandidates(room, bots, '业')).not.toContainEqual(outsider)
    expect(mentionCandidates(room, bots, '')).toEqual([admin, business])
    expect(mentionCandidates(room, bots, 'BOT')).toEqual([business])
    expect(mentionCandidates(room, bots, '外援')).toEqual([])
    expect(mentionCandidates({ ...room, admin: 'b3' }, bots, '')).toEqual([business, admin])
    expect(mentionCandidates(room, [], '')).toEqual([])

    expect(applyMention('你好', 2, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('你好 ', 3, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('打个招呼', 0, '业务 Bot')).toEqual({ text: '@业务 Bot 打个招呼', caret: 8 })
    expect(applyMention('你好世界', 2, '业务 Bot')).toEqual({ text: '你好 @业务 Bot 世界', caret: 11 })
    expect(applyMention('你好@', 3, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('你好 @', 4, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('@', 1, '业务 Bot')).toEqual({ text: '@业务 Bot ', caret: 8 })
    expect(applyMention('你好', 99, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('你好', -5, '业务 Bot')).toEqual({ text: '你好 @业务 Bot ', caret: 11 })
    expect(applyMention('', 0, '业务 Bot')).toEqual({ text: '@业务 Bot ', caret: 8 })
  })
})

describe('room drafts', () => {
  function memoryStorage() {
    const values = new Map()
    return {
      values,
      getItem: key => (values.has(key) ? values.get(key) : null),
      setItem: (key, value) => { values.set(key, String(value)) }
    }
  }

  it('drafts_roundtrip_and_safe_storage', () => {
    expect(draftKey('r1')).toBe('pengbao.bot.draft.room.r1')
    const storage = memoryStorage()
    expect(saveRoomDraft(storage, 'r1', '草稿一')).toBe(true)
    expect(saveRoomDraft(storage, 'r2', '草稿二')).toBe(true)
    expect(loadRoomDraft(storage, 'r1')).toBe('草稿一')
    expect(loadRoomDraft(storage, 'r2')).toBe('草稿二')
    expect(loadRoomDraft(storage, 'missing')).toBe('')
    expect(storage.values.get(draftKey('r1'))).toBe('草稿一')

    const broken = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('denied') }
    }
    expect(loadRoomDraft(broken, 'r1')).toBe('')
    expect(saveRoomDraft(broken, 'r1', 'x')).toBe(false)
    expect(loadRoomDraft(null, 'r1')).toBe('')
    expect(saveRoomDraft(null, 'r1', 'x')).toBe(false)

    const fallback = memoryStorage()
    vi.stubGlobal('localStorage', fallback)
    try {
      expect(saveRoomDraft(undefined, 'r3', '默认')).toBe(true)
      expect(loadRoomDraft(undefined, 'r3')).toBe('默认')
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('legacy room compatibility', () => {
  it('old_state_without_todos_goal_tasks_is_safe', () => {
    const room = { id: 'r-old', name: '旧群', members: ['b1', 'b2'], admin: 'b1', mode: 'admin' }
    expect(roomStatusOf(room.id, {}, [], null)).toBe('idle')
    expect(roomStatusOf(room.id, undefined, undefined, undefined)).toBe('idle')
    expect(roomStatusOf(room.id, { rooms: null, waiting: null, delegations: null }, null, null)).toBe('idle')
    expect(roomTitle(room, id => ({ b1: '甲', b2: '乙' }[id]))).toBe('旧群')
    expect(orderRooms([room])).toEqual([room])
    expect(roomSessionIds(room)).toEqual(['r-old'])
    expect(mentionCandidates(room, [{ id: 'b1', name: '甲' }, { id: 'b2', name: '乙' }], '')).toHaveLength(2)
  })
})
