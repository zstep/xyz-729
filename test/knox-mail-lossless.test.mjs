import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { SystemPrompt } from '@deepseek-ai/dsh-system-prompt'
import { ToolRuntime } from '@deepseek-ai/dsh-tools'
import { SessionId } from '@deepseek-ai/dsh-session'
import { isJsonValue, snapshotJsonValue } from '@deepseek-ai/dsh-util-values'
import * as nativeExecutor from '@deepseek-ai/dsh-tool-registry-native'
import { createKnoxMailHost, KNOX_TOOL_NAMES } from '../packages/pengbao-desktop-knox-mail/index.js'
import { toLosslessJson } from '../packages/pengbao-desktop-knox-mail/lib/lossless-json.js'

const cleanups = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

function nastyFixture() {
  const circular = { label: 'loop' }
  circular.self = circular
  const sparse = [1, , 3]
  const classInstance = new (class Sample {
    constructor() {
      this.value = 'class'
      this.missing = undefined
    }
  })()
  const withThrower = { safe: 'ok' }
  Object.defineProperty(withThrower, 'broken', {
    enumerable: true,
    get() {
      throw new Error('getter failed')
    }
  })
  return {
    keep: 'ok',
    omitted: undefined,
    nan: NaN,
    inf: Infinity,
    ninf: -Infinity,
    negZero: -0,
    big: 123n,
    fn: () => 'x',
    sym: Symbol('s'),
    date: new Date('2026-12-29T00:00:00.000Z'),
    sparse,
    classInstance,
    circular,
    map: new Map([['k', 'v']]),
    set: new Set(['a', undefined]),
    error: new Error('boom'),
    withThrower,
    nested: { arr: [undefined, () => 1, 2n] }
  }
}

function fakeApi() {
  const nasty = nastyFixture()
  return {
    resolveFolderId: vi.fn(async folder => {
      if (folder === 'TRASH') return 5
      if (folder === 'INBOX') return 1
      return Number(folder) || 1
    }),
    listFolders: vi.fn(async () => [{
      id: 1,
      name: 'Inbox',
      parentId: 0,
      totalCount: 5,
      unreadCount: 2,
      size: NaN,
      extra: undefined
    }]),
    listMails: vi.fn(async () => ({
      folderId: 1,
      page: 1,
      limit: 5,
      totalCount: 1,
      listSize: 1,
      cursor: '',
      mails: [{
        id: '1:42',
        subject: 'Hi',
        from: { name: 'A', email: 'a@b.com' },
        threadId: undefined,
        weird: nasty.nan,
        big: nasty.big,
        nested: nasty.nested,
        sparse: nasty.sparse,
        classInstance: nasty.classInstance,
        circular: nasty.circular
      }]
    })),
    searchMails: vi.fn(async () => ({
      folderId: 0,
      page: 1,
      limit: 5,
      totalCount: 1,
      listSize: 1,
      cursor: '',
      query: 'x',
      mode: 'keyin',
      mails: [{ id: '2:9', subject: 'Match', omitted: undefined, amount: Infinity }]
    })),
    readMail: vi.fn(async () => ({
      id: '1:42',
      folderId: 1,
      mailSeq: 42,
      subject: 'Hello',
      from: { name: 'A', email: 'a@b.com' },
      to: undefined,
      cc: [],
      bcc: [],
      date: '2026-12-28',
      read: false,
      flagged: false,
      docSecuType: undefined,
      attachments: [{ index: 0, fileName: 'file.txt', fileSize: 4, attachType: undefined, fileType: undefined, meta: nasty.map }],
      bodyHtml: '<p>Hi</p>',
      bodyText: 'Hi',
      markdown: '# Hi'
    })),
    downloadAttachment: vi.fn(async () => ({ fileName: 'file.txt', contentType: 'text/plain', bytes: Buffer.from('data'), size: 4 })),
    sendMail: vi.fn(async () => ({ response: { mailID: 'm1', extra: undefined, weird: NaN, nested: nasty.set, circular: nasty.circular } })),
    replyMail: vi.fn(async () => ({ response: { mailID: 'm2', omitted: undefined, inf: Infinity } })),
    forwardMail: vi.fn(async () => ({ response: { mailID: 'm3', sparse: nasty.sparse } })),
    saveDraft: vi.fn(async () => ({
      draft: { folderId: 3, mailSeq: 8, draftYN: 'Y', nested: nasty.classInstance, omitted: undefined },
      response: {}
    })),
    moveMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 5, extra: undefined, weird: NaN })),
    copyMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 5, weird: Infinity })),
    deleteMails: vi.fn(async () => ({ ok: true, deleted: 1, permanent: false, extra: undefined })),
    markRead: vi.fn(async () => ({ ok: true, flagCode: 'OPEN', flagOn: true, count: 1, weird: -Infinity })),
    flagMails: vi.fn(async () => ({ ok: true, flagCode: 'IMPORTANT', flagOn: true, count: 1, big: 1n })),
    spamMails: vi.fn(async () => ({ ok: true, blocked: 1, omitted: undefined, date: nasty.date })),
    userInfo: vi.fn(async () => ({ resourceVOModel: { email: 'me@samsung.net' } }))
  }
}

async function runtimeFixture(api) {
  const workspace = await mkdtemp(join(tmpdir(), 'knox-lossless-'))
  cleanups.push(() => rm(workspace, { recursive: true, force: true }))
  const root = new Context()
  const runtime = root.plugin({
    name: 'knox-lossless-fixture',
    apply(c) {
      new SystemPrompt(c, { personaPrefix: { get: () => '' }, personaSuffix: { get: () => '' } })
      new ToolRuntime(c)
      nativeExecutor.apply(c, {})
    }
  })
  await runtime
  cleanups.push(() => runtime.dispose())
  const host = createKnoxMailHost({
    profileDir: join(workspace, 'profile'),
    createClient: async () => ({ api, close: async () => {} })
  })
  for (const tool of Object.values(host.tools)) root.tools.register(tool)
  const agent = { session: { id: SessionId(randomUUID()), header: { cwd: workspace } } }
  return { ctx: root, agent }
}

async function executeTool(ctx, agent, name, args) {
  const batch = await ctx.tools.execute({
    agent,
    signal: new AbortController().signal,
    calls: [{ type: 'tool-call', id: `call-${name}`, name, arguments: JSON.stringify(args) }]
  })
  expect(batch.results).toHaveLength(1)
  return batch.results[0].result
}

describe('Knox host tool lossless JSON boundary', () => {
  it('sanitizes nested undefined/NaN/bigint/class/circular values into lossless JSON', () => {
    const clean = toLosslessJson(nastyFixture())
    expect(isJsonValue(clean)).toBe(true)
    expect(snapshotJsonValue(clean)).not.toBeUndefined()
    expect('omitted' in clean).toBe(false)
    expect(clean.nan).toBeNull()
    expect(clean.inf).toBeNull()
    expect(clean.ninf).toBeNull()
    expect(clean.negZero).toBe(0)
    expect(clean.big).toBe('123')
    expect('fn' in clean).toBe(false)
    expect('sym' in clean).toBe(false)
    expect(clean.date).toBe('2026-12-29T00:00:00.000Z')
    expect(clean.sparse).toEqual([1, null, 3])
    expect(clean.classInstance).toEqual({ value: 'class' })
    expect(clean.circular).toEqual({ label: 'loop', self: '[Circular]' })
    expect(clean.map).toEqual({ k: 'v' })
    expect(clean.set).toEqual(['a', null])
    expect(clean.error).toBe('Error: boom')
    expect(clean.withThrower).toEqual({ safe: 'ok' })
    expect(clean.nested).toEqual({ arr: [null, null, '2'] })
  })

  it('accepts every host tool result through the real DSH ToolRuntime lossless path', async () => {
    const api = fakeApi()
    const { ctx, agent } = await runtimeFixture(api)
    const calls = [
      ['list_folders', {}],
      ['list_mails', { folder: 'INBOX', limit: 5, unread: true }],
      ['search_mails', { query: 'x', limit: 5 }],
      ['read_mail', { folder: 'INBOX', mail_seq: 42, include_html: true }],
      ['list_attachments', { folder: 'INBOX', mail_seq: 42 }],
      ['download_attachment', { folder: 'INBOX', mail_seq: 42, attachment: '0' }],
      ['send_mail', { to: 'a@b.com', subject: 'Hello', body: 'Body' }],
      ['reply_mail', { folder: 'INBOX', mail_seq: 42, body: 'Reply' }],
      ['forward_mail', { folder: 'INBOX', mail_seq: 42, to: 'x@y.com' }],
      ['draft_mail', { to: 'x@y.com', subject: 'Draft', body: 'Body' }],
      ['move_mail', { folder: 'INBOX', mail_seq: 42, target_folder: 'TRASH' }],
      ['copy_mail', { folder: 'INBOX', mail_seq: 42, target_folder: '5' }],
      ['delete_mail', { folder: 'INBOX', mail_seq: 42 }],
      ['mark_read', { folder: 'INBOX', mail_seq: 42, read: false }],
      ['flag_mail', { folder: 'INBOX', mail_seq: 42, flagged: true }],
      ['spam_mail', { folder: 'INBOX', mail_seq: 42, report: true }]
    ]
    expect(calls.map(call => call[0]).sort()).toEqual([...KNOX_TOOL_NAMES].sort())
    const values = {}
    for (const [name, args] of calls) {
      const result = await executeTool(ctx, agent, name, args)
      const serialized = JSON.stringify(result)
      expect(result.isError, `${name}: ${serialized}`).toBeFalsy()
      expect(serialized, name).not.toContain('not lossless JSON')
      const text = result.content?.[0]?.text
      expect(typeof text, name).toBe('string')
      const parsed = JSON.parse(text)
      expect(isJsonValue(parsed), name).toBe(true)
      expect(snapshotJsonValue(parsed), name).not.toBeUndefined()
      values[name] = parsed
    }
    expect(values.list_mails.mails[0]).toMatchObject({
      id: '1:42',
      weird: null,
      big: '123',
      nested: { arr: [null, null, '2'] },
      sparse: [1, null, 3],
      classInstance: { value: 'class' },
      circular: { label: 'loop', self: '[Circular]' }
    })
    expect('threadId' in values.list_mails.mails[0]).toBe(false)
    expect(values.list_folders[0].size).toBeNull()
    expect(values.list_attachments.attachments).toEqual([{ index: 0, fileName: 'file.txt', fileSize: 4 }])
    expect(values.send_mail.response).toMatchObject({ mailID: 'm1', weird: null, nested: ['a', null], circular: { label: 'loop', self: '[Circular]' } })
    expect('extra' in values.send_mail.response).toBe(false)
  })
})
