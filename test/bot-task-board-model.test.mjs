import { describe, expect, it } from 'vitest'
import { TASK_STATES } from '../packages/pengbao-desktop-bots/src/collab-model.js'
import {
  blockedReasonOf,
  buildRoomBoard,
  buildTaskOverview,
  goalSummary,
  overviewCounts,
  overviewSourceCounts,
  taskStateOfGroupTask
} from '../packages/pengbao-desktop-bots/src/task-board-model.js'

describe('task-board-model', () => {
  it('maps_group_task_status_and_blocked_reason', () => {
    expect(taskStateOfGroupTask({ status: 'active' })).toBe('running')
    expect(taskStateOfGroupTask({ status: 'review' })).toBe('needs_you')
    expect(taskStateOfGroupTask({ status: 'blocked' })).toBe('needs_you')
    expect(taskStateOfGroupTask({ status: 'done' })).toBe('done')
    expect(taskStateOfGroupTask({ status: 'cancelled' })).toBe('cancelled')
    expect(taskStateOfGroupTask({ status: 'something-else' })).toBe('waiting_external')
    expect(taskStateOfGroupTask({})).toBe('waiting_external')
    expect(taskStateOfGroupTask(null)).toBe('waiting_external')

    expect(blockedReasonOf({ blocked: { cause: 'stopped' } })).toBe('stopped')
    expect(blockedReasonOf({ blocked: { cause: 'restarted' } })).toBe('restarted')
    expect(blockedReasonOf({ blocked: { cause: 'model_failed' } })).toBe('model_failed')
    expect(blockedReasonOf({ blocked: { by: 'system', cause: 'model_failed', code: 500, status: 502 } })).toBe('model_failed')
    expect(blockedReasonOf({ blocked: { by: 'system' } })).toBe('model_failed')
    expect(blockedReasonOf({})).toBe('')
    expect(blockedReasonOf({ blocked: null })).toBe('')
    expect(blockedReasonOf(null)).toBe('')
  })

  it('room_board_merges_tasks_todos_goal_and_works', () => {
    const bots = [
      { id: 'b1', name: '主理 Bot' },
      { id: 'b2', name: '业务 Bot' }
    ]
    const room = {
      id: 'r1',
      name: '项目组',
      admin: 'b1',
      tasks: {
        t1: { id: 't1', botId: 'b1', goal: '写方案', status: 'active', progress: '一半', startedAt: 10, updatedAt: 20 },
        t2: { id: 't2', botId: 'b2', goal: '查资料', status: 'active', progress: '', startedAt: 5, updatedAt: 15 },
        t3: { id: 't3', botId: 'b2', goal: '审阅', status: 'review', startedAt: 30, updatedAt: 40 },
        t4: { id: 't4', botId: 'b1', goal: '等审批', status: 'blocked', blocked: { cause: 'stopped', from: 'active', at: 45 }, startedAt: 40, updatedAt: 50 },
        t5: { id: 't5', botId: 'ghost', goal: '孤儿任务', status: 'done', result: '完成', startedAt: 50, updatedAt: 60 },
        t6: { id: 't6', botId: 'b2', goal: '取消任务', status: 'cancelled', reason: '不需要了', startedAt: 60, updatedAt: 70 }
      },
      todos: [
        { id: 'd1', text: '待办一', done: false },
        { id: 'd2', text: '待办二', done: true }
      ],
      goal: {
        id: 'g1',
        title: '季度目标',
        status: 'active',
        stages: [
          { id: 's1', title: '阶段一', acceptance: '跑通', status: 'active', tasks: [] },
          { id: 's2', title: '阶段二', acceptance: '上线', status: 'pending', tasks: [] }
        ]
      }
    }
    const works = [
      { id: 'w1', ref: 'W7', botId: 'b2', botName: '业务 Bot', status: 'running', state: 'active', roomId: 'r1', updatedAt: 80 },
      { id: 'w2', ref: 'W8', botId: 'b1', status: 'done', state: 'terminal', roomId: 'r2', updatedAt: 90 }
    ]

    const board = buildRoomBoard({ room, works, bots })

    expect(board.tasks.map(task => task.id)).toEqual(['t2', 't1', 't3', 't4', 't5', 't6'])
    expect(board.tasks.map(task => task.state)).toEqual([
      'running', 'running', 'needs_you', 'needs_you', 'done', 'cancelled'
    ])
    expect(board.tasks.map(task => task.botName)).toEqual([
      '业务 Bot', '主理 Bot', '业务 Bot', '主理 Bot', 'ghost', '业务 Bot'
    ])
    const t1 = board.tasks.find(task => task.id === 't1')
    expect(t1).toEqual({
      id: 't1',
      botId: 'b1',
      botName: '主理 Bot',
      goal: '写方案',
      status: 'active',
      state: 'running',
      progress: '一半',
      result: '',
      reason: '',
      blocked: null,
      notes: [],
      startedAt: 10,
      updatedAt: 20
    })
    const t4 = board.tasks.find(task => task.id === 't4')
    expect(t4.blocked).toEqual({ cause: 'stopped', from: 'active', at: 45 })
    expect(blockedReasonOf(t4)).toBe('stopped')
    const t5 = board.tasks.find(task => task.id === 't5')
    expect(t5.result).toBe('完成')
    const t6 = board.tasks.find(task => task.id === 't6')
    expect(t6.reason).toBe('不需要了')

    expect(board.openTasks.map(task => task.id)).toEqual(['t2', 't1', 't3', 't4'])
    expect(board.pastTasks.map(task => task.id)).toEqual(['t5', 't6'])
    expect(board.todos).toEqual(room.todos)
    expect(board.goal.id).toBe('g1')
    expect(board.goal.stages).toHaveLength(2)
    expect(board.goalState).toBe('running')
    expect(board.works).toEqual([works[0]])
    expect(board.past).toEqual([])
    expect(Object.keys(board.summary)).toEqual(TASK_STATES)
    expect(board.summary).toEqual({
      planned: 1,
      running: 4,
      needs_you: 2,
      waiting_external: 0,
      done: 2,
      cancelled: 1
    })
  })

  it('goal_drafting_paused_complete_stopped_states', () => {
    const table = {
      drafting: 'planned',
      active: 'running',
      paused: 'needs_you',
      complete: 'done',
      stopped: 'cancelled'
    }
    for (const [status, state] of Object.entries(table)) {
      const board = buildRoomBoard({
        room: { id: 'r1', name: '群', goal: { id: `g-${status}`, status, title: '目标' } }
      })
      expect(board.goalState).toBe(state)
    }

    expect(goalSummary(null)).toBeNull()
    expect(goalSummary({})).toBeNull()
    expect(goalSummary({ goal: null })).toBeNull()
    expect(goalSummary({ goal: [] })).toBeNull()
    expect(goalSummary({ goal: {} })).toBeNull()
    expect(goalSummary({ goal: 'bad' })).toBeNull()
    expect(goalSummary({ goal: { foo: 1 } })).toBeNull()
    expect(goalSummary({ goal: { status: 'bogus' } })).toBeNull()

    // An old goal without stages must not throw and gets every default field.
    const old = goalSummary({ goal: { id: 'g0', status: 'drafting' } })
    expect(old).toEqual({
      id: 'g0',
      title: '',
      brief: '',
      objective: '',
      acceptance: '',
      constraints: [],
      status: 'drafting',
      current: 0,
      stages: [],
      events: [],
      updatedAt: 0
    })

    const summary = goalSummary({
      goal: {
        id: 'g1',
        title: '上线日报',
        brief: '把日报自动化',
        objective: '每日自动发送',
        acceptance: '连续 7 天',
        constraints: ['只用中文', 42],
        status: 'active',
        current: 0,
        updatedAt: 1234,
        stages: [
          {
            id: 's1',
            title: '阶段一',
            acceptance: '能跑通',
            status: 'passed',
            tasks: [
              { id: 't1', botId: 'b2', task: '写脚本', status: 'done', note: '已跑通' },
              { id: 't2', botId: 'b1', task: '验收', status: 'working', result: '旧字段兼容' },
              { id: 't3', botId: 'b2', task: '汇报', status: 'reported', note: '宿主备注', result: '旧结果' }
            ]
          },
          { title: '阶段二', acceptance: '正式上线', status: 'pending', tasks: [] }
        ],
        events: [
          { kind: 'start', by: 'user', at: 100 },
          { kind: 'task', by: 'b2', at: 200, text: '写完了', stage: 's1' }
        ]
      }
    })
    expect(summary.constraints).toEqual(['只用中文'])
    expect(summary.stages[0].status).toBe('done')
    expect(summary.stages[0].tasks).toEqual([
      { id: 't1', botId: 'b2', task: '写脚本', status: 'done', result: '已跑通' },
      { id: 't2', botId: 'b1', task: '验收', status: 'working', result: '旧字段兼容' },
      { id: 't3', botId: 'b2', task: '汇报', status: 'reported', result: '宿主备注' }
    ])
    expect(summary.stages[1]).toEqual({
      id: 'stage-2',
      title: '阶段二',
      acceptance: '正式上线',
      status: 'pending',
      tasks: []
    })
    expect(summary.events).toEqual([
      { kind: 'start', by: 'user', at: 100 },
      { kind: 'task', by: 'b2', at: 200, text: '写完了' }
    ])

    const board = buildRoomBoard({
      room: {
        id: 'r1',
        goal: { id: 'g-cur', status: 'active', title: '当前' },
        pastGoals: [
          { id: 'g-old', status: 'complete', title: '旧目标' },
          null,
          { id: 'g-stop', status: 'stopped', title: '停止的目标' }
        ]
      }
    })
    expect(board.past.map(goal => goal.id)).toEqual(['g-old', 'g-stop'])
    expect(board.past.map(goal => goal.status)).toEqual(['complete', 'stopped'])
  })

  it('overview_dedupes_work_refs_and_splits_open_recent', () => {
    const bots = [
      { id: 'b1', name: '主理 Bot' },
      { id: 'b2', name: '业务 Bot' }
    ]
    const rooms = [
      {
        id: 'r1',
        name: '项目组',
        admin: 'b1',
        goal: { id: 'g1', title: '目标一', status: 'active', updatedAt: 100 },
        tasks: {
          t1: { id: 't1', botId: 'b2', goal: '跟工作七重复的任务', status: 'review', workRef: '#w7', startedAt: 1, updatedAt: 200 },
          t2: { id: 't2', botId: 'b1', goal: '已完成任务', status: 'done', result: '好了', startedAt: 2, updatedAt: 50 }
        },
        todos: [
          { id: 'd1', text: '未完成待办', done: false, createdAt: 20 },
          { id: 'd2', text: '完成待办', done: true, createdAt: 5 }
        ]
      },
      {
        id: 'r2',
        name: '运营组',
        goal: { id: 'g2', title: '目标二', status: 'complete', updatedAt: 10 },
        tasks: {
          t3: { id: 't3', botId: 'b2', goal: '进行中任务', status: 'active', startedAt: 3, updatedAt: 60 }
        },
        todos: [{ id: 'd3', text: '另一个待办', done: false, updatedAt: 30 }]
      }
    ]
    const works = [
      { id: 'w1', ref: 'W7', botId: 'b1', botName: '主理 Bot', title: '工作七旧', status: 'running', state: 'active', roomId: 'r1', updatedAt: 70 },
      { id: 'w1', ref: '#w7', botId: 'b1', botName: '主理 Bot', title: '工作七', status: 'running', state: 'active', roomId: 'r1', updatedAt: 75 },
      { id: 'w2', ref: 'W8', botId: 'b2', botName: '业务 Bot', title: '完成工作', status: 'done', state: 'terminal', roomId: 'r2', updatedAt: 90 },
      { id: 'w3', ref: 'W9', botId: 'b2', title: '没有群的工作', status: 'running', state: 'active', updatedAt: 40 }
    ]

    const overview = buildTaskOverview({ rooms, works, bots })

    expect(overview.open.map(item => item.updatedAt)).toEqual([100, 75, 60, 40, 30, 20])
    expect(overview.open.map(item => item.state)).toEqual([
      'running', 'running', 'running', 'running', 'planned', 'planned'
    ])
    expect(overview.open.map(item => item.source)).toEqual(['goal', 'work', 'task', 'work', 'todo', 'todo'])
    expect(overview.open[3]).toMatchObject({
      title: '没有群的工作',
      workRef: 'W9',
      ownerBotId: 'b2',
      ownerName: '业务 Bot',
      source: 'work'
    })
    expect(overview.open[3].roomId).toBeUndefined()

    const w7 = overview.open.filter(item => item.workRef === 'W7')
    expect(w7).toHaveLength(1)
    expect(w7[0]).toMatchObject({
      state: 'running',
      title: '工作七',
      ownerBotId: 'b1',
      ownerName: '主理 Bot',
      roomId: 'r1',
      roomName: '项目组',
      workRef: 'W7',
      source: 'work',
      updatedAt: 75
    })
    // The task tied to W7 is replaced by the work, never duplicated.
    expect(overview.open.some(item => item.source === 'task' && item.workRef === 'W7')).toBe(false)
    expect(overview.open.some(item => item.title === '跟工作七重复的任务')).toBe(false)

    const goalItem = overview.open[0]
    expect(goalItem).toMatchObject({
      state: 'running',
      title: '目标一',
      ownerBotId: 'b1',
      ownerName: '主理 Bot',
      roomId: 'r1',
      roomName: '项目组',
      source: 'goal',
      updatedAt: 100
    })
    expect(goalItem.key).toBeTruthy()

    const t3 = overview.open.find(item => item.source === 'task')
    expect(t3).toMatchObject({
      state: 'running',
      title: '进行中任务',
      ownerBotId: 'b2',
      ownerName: '业务 Bot',
      roomId: 'r2',
      roomName: '运营组',
      updatedAt: 60
    })
    const todo = overview.open.find(item => item.source === 'todo')
    expect(todo).toMatchObject({ state: 'planned', title: '另一个待办', roomId: 'r2', updatedAt: 30 })
    expect(overview.open.some(item => item.title === '完成待办')).toBe(false)

    expect(overview.recent.map(item => item.updatedAt)).toEqual([90, 50, 10])
    expect(overview.recent.map(item => item.source)).toEqual(['work', 'task', 'goal'])
    expect(overview.recent.map(item => item.state)).toEqual(['done', 'done', 'done'])
    expect(overview.recent[0]).toMatchObject({
      title: '完成工作',
      ownerBotId: 'b2',
      ownerName: '业务 Bot',
      workRef: 'W8',
      source: 'work',
      roomId: 'r2',
      roomName: '运营组'
    })
    expect(overview.recent[1]).toMatchObject({
      title: '已完成任务',
      ownerBotId: 'b1',
      ownerName: '主理 Bot',
      roomId: 'r1',
      roomName: '项目组'
    })
    expect(overview.recent[2]).toMatchObject({ title: '目标二', roomId: 'r2', roomName: '运营组' })

    const sourceCounts = overviewSourceCounts(overview)
    expect(sourceCounts.tasks).toEqual({
      planned: 2,
      running: 2,
      needs_you: 0,
      waiting_external: 0,
      done: 2,
      cancelled: 0
    })
    expect(sourceCounts.works).toEqual({
      planned: 0,
      running: 2,
      needs_you: 0,
      waiting_external: 0,
      done: 1,
      cancelled: 0
    })

    const counts = overviewCounts(overview)
    expect(Object.keys(counts)).toEqual(TASK_STATES)
    expect(counts).toEqual({
      planned: 2,
      running: 4,
      needs_you: 0,
      waiting_external: 0,
      done: 3,
      cancelled: 0
    })

    // More than 50 open and recent items are capped at 50 each.
    const manyTodos = Array.from({ length: 60 }, (_, index) => ({
      id: `td-${index}`,
      text: `待办 ${index}`,
      done: false,
      createdAt: index
    }))
    const manyDone = Array.from({ length: 60 }, (_, index) => ({
      id: `task-${index}`,
      botId: 'b1',
      goal: `完成 ${index}`,
      status: 'done',
      startedAt: index,
      updatedAt: index
    }))
    const big = buildTaskOverview({
      rooms: [{ id: 'r3', name: '大群', todos: manyTodos, tasks: manyDone }],
      bots
    })
    expect(big.open).toHaveLength(50)
    expect(big.recent).toHaveLength(50)
    expect(big.open[0].updatedAt).toBe(59)
    expect(big.recent[0].updatedAt).toBe(59)
  })

  it('overview_links_tasks_by_work_id_and_keeps_unlinked_tasks_separate', () => {
    const bots = [{ id: 'b2', name: '业务 Bot' }]
    const room = {
      id: 'r1',
      name: '项目组',
      // Host room tasks carry neither workRef nor workId by default; only the
      // explicitly linked one is deduplicated against its work.
      tasks: {
        tLinked: { id: 'tLinked', botId: 'b2', goal: '按 workId 关联', status: 'active', workId: 'w10', startedAt: 1, updatedAt: 50 },
        tFree: { id: 'tFree', botId: 'b2', goal: '宿主真实任务', status: 'active', startedAt: 2, updatedAt: 60 }
      }
    }
    const works = [
      { id: 'w10', ref: 'W10', botId: 'b2', title: '关联工作', status: 'running', state: 'active', roomId: 'r1', updatedAt: 40 },
      { id: 'w11', ref: 'W11', botId: 'b2', title: '同群同 Bot 委派', status: 'running', state: 'active', roomId: 'r1', updatedAt: 70 }
    ]
    const overview = buildTaskOverview({ rooms: [room], works, bots })
    expect(overview.open.map(item => item.updatedAt)).toEqual([70, 60, 40])
    expect(overview.open.map(item => item.source)).toEqual(['work', 'task', 'work'])
    expect(overview.open.map(item => item.title)).toEqual(['同群同 Bot 委派', '宿主真实任务', '关联工作'])
    expect(overview.open.some(item => item.title === '按 workId 关联')).toBe(false)
    expect(overview.open[2]).toMatchObject({ workRef: 'W10', source: 'work' })

    const sourceCounts = overviewSourceCounts(overview)
    expect(sourceCounts.tasks.running).toBe(1)
    expect(sourceCounts.works.running).toBe(2)
    expect(overviewCounts(overview).running).toBe(3)
  })

  it('unknown_work_status_stays_open', () => {
    const overview = buildTaskOverview({
      works: [{ id: 'w1', ref: 'W1', botId: 'b1', status: 'overdue', updatedAt: 5 }]
    })
    expect(overview.open).toHaveLength(1)
    expect(overview.open[0]).toMatchObject({ state: 'waiting_external', source: 'work' })
    expect(overview.recent).toEqual([])

    const board = buildRoomBoard({
      room: { id: 'r1', tasks: { t1: { id: 't1', botId: 'b1', goal: '未知状态', status: 'mystery' } } },
      works: [{ id: 'w1', ref: 'W1', botId: 'b1', status: 'overdue', roomId: 'r1' }],
      bots: []
    })
    expect(board.openTasks.map(task => task.id)).toEqual(['t1'])
    expect(board.tasks[0].state).toBe('waiting_external')
    expect(board.summary.waiting_external).toBe(2)
    expect(board.summary.planned).toBe(0)
  })

  it('empty_and_old_inputs_are_safe', () => {
    const emptyBoard = {
      tasks: [],
      openTasks: [],
      pastTasks: [],
      todos: [],
      summary: {
        planned: 0,
        running: 0,
        needs_you: 0,
        waiting_external: 0,
        done: 0,
        cancelled: 0
      },
      goal: null,
      goalState: null,
      works: [],
      past: []
    }
    expect(buildRoomBoard()).toEqual(emptyBoard)
    expect(buildRoomBoard({ room: {} })).toEqual(emptyBoard)
    expect(buildRoomBoard({ room: null })).toEqual(emptyBoard)
    expect(buildRoomBoard({
      room: { id: 'r1', name: '旧群', tasks: null, todos: 'bad', goal: null },
      works: 'bad',
      bots: null
    })).toEqual(emptyBoard)

    expect(buildTaskOverview()).toEqual({ open: [], recent: [] })
    expect(buildTaskOverview({ rooms: [], works: [], bots: [], inbox: null })).toEqual({ open: [], recent: [] })
    expect(buildTaskOverview({ rooms: [{}], works: [{}] })).toEqual({ open: [], recent: [] })
    expect(buildTaskOverview({ rooms: null, works: null, bots: null })).toEqual({ open: [], recent: [] })

    const zeroCounts = {
      planned: 0,
      running: 0,
      needs_you: 0,
      waiting_external: 0,
      done: 0,
      cancelled: 0
    }
    expect(overviewCounts({ open: [], recent: [] })).toEqual(zeroCounts)
    expect(overviewCounts(null)).toEqual(zeroCounts)
    expect(overviewSourceCounts({ open: [], recent: [] })).toEqual({ tasks: zeroCounts, works: zeroCounts })
    expect(overviewSourceCounts(null)).toEqual({ tasks: zeroCounts, works: zeroCounts })
  })
})