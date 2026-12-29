import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  apply,
  createKnoxMailHost,
  inject,
  KNOX_TOOL_NAMES,
  KNOX_WRITE_TOOL_NAMES,
  name as pluginName
} from '../packages/pengbao-desktop-knox-mail/index.js'

const dirs = []
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })

function fakeApi() {
  return {
    resolveFolderId: vi.fn(async folder => {
      if (folder === 'TRASH') return 5
      if (folder === 'INBOX') return 1
      return Number(folder) || 1
    }),
    listFolders: vi.fn(async () => [{ id: 1, name: 'Inbox', parentId: 0, totalCount: 5, unreadCount: 2, size: 100 }]),
    listMails: vi.fn(async () => ({ folderId: 1, page: 1, limit: 5, totalCount: 1, listSize: 1, cursor: '', mails: [{ id: '1:42', subject: 'Hi' }] })),
    searchMails: vi.fn(async () => ({ folderId: 0, page: 1, limit: 5, totalCount: 0, listSize: 0, cursor: '', query: 'x', mode: 'keyin', mails: [] })),
    readMail: vi.fn(async () => ({
      id: '1:42', folderId: 1, mailSeq: 42, subject: 'Hello', from: { name: 'A', email: 'a@b.com' },
      to: [], cc: [], bcc: [], date: '2026-12-28', read: false, flagged: false, attachments: [{ index: 0, fileName: 'file.txt', fileSize: 4 }],
      bodyHtml: '<p>Hi</p>', bodyText: 'Hi', markdown: '# Hi'
    })),
    downloadAttachment: vi.fn(async () => ({ fileName: 'file.txt', contentType: 'text/plain', bytes: Buffer.from('data'), size: 4 })),
    sendMail: vi.fn(async () => ({ response: { mailID: 'm1' } })),
    replyMail: vi.fn(async () => ({ response: { mailID: 'm2' } })),
    forwardMail: vi.fn(async () => ({ response: { mailID: 'm3' } })),
    saveDraft: vi.fn(async () => ({ draft: { folderId: 3, mailSeq: 8, draftYN: 'Y' }, response: {} })),
    moveMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 5 })),
    copyMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 5 })),
    deleteMails: vi.fn(async () => ({ ok: true, deleted: 1, permanent: false })),
    markRead: vi.fn(async () => ({ ok: true, flagCode: 'OPEN', flagOn: true, count: 1 })),
    flagMails: vi.fn(async () => ({ ok: true, flagCode: 'IMPORTANT', flagOn: true, count: 1 })),
    spamMails: vi.fn(async () => ({ ok: true, blocked: 1 })),
    userInfo: vi.fn(async () => ({ resourceVOModel: { email: 'me@samsung.net' } }))
  }
}

function createHost(api = fakeApi()) {
  const host = createKnoxMailHost({ profileDir: join(tmpdir(), 'knox-host-test'), createClient: async () => ({ api, close: vi.fn(async () => {}) }) })
  return { host, api }
}

describe('Knox mail host plugin', () => {
  it('exports plugin metadata and the full read/write tool set', () => {
    expect(pluginName).toBe('pengbao-desktop-knox-mail')
    expect(inject).toEqual(['tools'])
    const { host } = createHost()
    expect(Object.keys(host.tools).sort()).toEqual([...KNOX_TOOL_NAMES].sort())
    for (const name of ['send_mail', 'reply_mail', 'delete_mail', 'move_mail', 'copy_mail', 'mark_read', 'flag_mail', 'draft_mail']) {
      expect(KNOX_WRITE_TOOL_NAMES).toContain(name)
    }
    expect(KNOX_WRITE_TOOL_NAMES).not.toContain('list_mails')
    expect(KNOX_WRITE_TOOL_NAMES).not.toContain('download_attachment')
  })

  it('executes read tools and exposes structured results', async () => {
    const { host, api } = createHost()
    const folders = await host.tools.list_folders.execute({}, {})
    expect(folders).toEqual([{ id: 1, name: 'Inbox', parentId: 0, totalCount: 5, unreadCount: 2, size: 100 }])

    const list = await host.tools.list_mails.execute({ folder: 'INBOX', limit: 5, unread: true }, {})
    expect(api.listMails).toHaveBeenCalledWith(expect.objectContaining({ folder: 'INBOX', limit: 5, unread: true }))
    expect(list).toMatchObject({ folderId: 1, totalCount: 1, mails: [{ id: '1:42' }] })

    const search = await host.tools.search_mails.execute({ query: 'x', mode: 'keyin' }, {})
    expect(api.searchMails).toHaveBeenCalledWith(expect.objectContaining({ query: 'x', mode: 'keyin' }))
    expect(search.query).toBe('x')

    const mail = await host.tools.read_mail.execute({ folder: 'INBOX', mail_seq: 42, include_html: true }, {})
    expect(mail).toMatchObject({ id: '1:42', subject: 'Hello', markdown: '# Hi', bodyText: 'Hi', bodyHtml: '<p>Hi</p>' })
    expect(mail.attachments[0].fileName).toBe('file.txt')

    const attachments = await host.tools.list_attachments.execute({ folder: 'INBOX', mail_seq: 42 }, {})
    expect(attachments.attachments).toEqual([{ index: 0, fileName: 'file.txt', fileSize: 4, attachType: undefined, fileType: undefined }])
  })

  it('downloads attachments inside the workspace and rejects path escape', async () => {
    const { host, api } = createHost()
    const workspace = await mkdtemp(join(tmpdir(), 'knox-workspace-'))
    dirs.push(workspace)
    const exec = { agent: { session: { header: { cwd: workspace } } } }
    const result = await host.tools.download_attachment.execute({ folder: 'INBOX', mail_seq: 42, attachment: '0' }, exec)
    expect(result.mailId).toBe('1:42')
    expect(result.path.startsWith(workspace)).toBe(true)
    expect(await readFile(result.path, 'utf8')).toBe('data')
    expect(api.downloadAttachment).toHaveBeenCalledWith(expect.objectContaining({ folder: 1, mailSeq: 42, attachment: 0 }))

    await expect(host.tools.download_attachment.execute({ folder: 'INBOX', mail_seq: 42, attachment: '0', output_path: '../escape.txt' }, exec))
      .rejects.toThrow(/output_path must stay inside the current workspace/u)
    const custom = await host.tools.download_attachment.execute({ folder: 'INBOX', mail_seq: 42, attachment: '0', output_path: 'attachments/out.txt' }, exec)
    expect(custom.path).toBe(join(workspace, 'attachments', 'out.txt'))
    expect(await readFile(custom.path, 'utf8')).toBe('data')
  })

  it('routes write tools with resolved ids and passes full compose options', async () => {
    const { host, api } = createHost()
    const moved = await host.tools.move_mail.execute({ folder: 'INBOX', mail_seq: 42, target_folder: 'TRASH' }, {})
    expect(api.moveMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], 'TRASH')
    expect(moved).toEqual({ ok: true, moved: 1, toFolderId: 5 })

    await host.tools.copy_mail.execute({ ids: ['1:42', '1:43'], target_folder: '5' }, {})
    expect(api.copyMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }, { folderId: 1, mailSeq: 43 }], '5')

    await host.tools.delete_mail.execute({ folder: 'INBOX', mail_seq: 42, permanent: true }, {})
    expect(api.deleteMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], { permanent: true })

    await host.tools.mark_read.execute({ ids: ['1:42'], read: false }, {})
    expect(api.markRead).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], false)

    await host.tools.flag_mail.execute({ ids: ['1:42'], flagged: true }, {})
    expect(api.flagMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], { flagCode: 'IMPORTANT', flagOn: true })

    await host.tools.spam_mail.execute({ ids: ['1:42'], report: true }, {})
    expect(api.spamMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], { report: true })

    const sent = await host.tools.send_mail.execute({
      to: 'a@samsung.net', cc: 'b@samsung.net', subject: 'Hello', body: 'Body', html: false, attachments: ['/tmp/a.txt']
    }, {})
    expect(api.sendMail).toHaveBeenCalledWith({
      to: 'a@samsung.net', cc: 'b@samsung.net', bcc: undefined, subject: 'Hello', body: 'Body', html: false, attachments: ['/tmp/a.txt']
    })
    expect(sent).toMatchObject({ ok: true, mailId: 'm1' })

    await host.tools.reply_mail.execute({ folder: 'INBOX', mail_seq: 42, body: 'Reply', reply_all: true }, {})
    expect(api.replyMail).toHaveBeenCalledWith(expect.objectContaining({
      folder: 'INBOX', mailSeq: 42, body: 'Reply', replyAll: true, myEmail: 'me@samsung.net'
    }))
    await host.tools.forward_mail.execute({ folder: 'INBOX', mail_seq: 42, to: 'x@samsung.net' }, {})
    expect(api.forwardMail).toHaveBeenCalledWith(expect.objectContaining({ folder: 'INBOX', mailSeq: 42, to: 'x@samsung.net' }))
    const draft = await host.tools.draft_mail.execute({ to: 'x@samsung.net', subject: 'Draft', body: 'Body' }, {})
    expect(draft).toEqual({ ok: true, draft: { folderId: 3, mailSeq: 8, draftYN: 'Y' } })
  })

  it('asks for approval on every write tool and allows read-only tools', async () => {
    const registered = []
    let preExecute
    const info = vi.fn()
    const ctx = {
      logger: { info },
      tools: { register: tool => { registered.push(tool); return () => {} } },
      on: (event, handler) => { if (event === 'tools/pre-execute') preExecute = handler; return () => {} }
    }
    apply(ctx, {})
    expect(registered.map(tool => tool.name).sort()).toEqual([...KNOX_TOOL_NAMES].sort())
    expect(typeof preExecute).toBe('function')
    expect(info).toHaveBeenCalled()

    for (const name of KNOX_WRITE_TOOL_NAMES) {
      const decision = await preExecute({ name }, async () => ({ kind: 'allow' }))
      expect(decision.kind, name).toBe('ask')
      expect(decision.displayReason.zh).toContain(name)
      expect(decision.reason).toContain(name)
    }
    const allow = { kind: 'allow' }
    expect(await preExecute({ name: 'list_mails' }, async () => allow)).toBe(allow)
    const deny = { kind: 'deny', reason: 'policy' }
    expect(await preExecute({ name: 'send_mail' }, async () => deny)).toBe(deny)
  })
})
