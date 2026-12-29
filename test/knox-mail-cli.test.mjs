import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { runCli } from '../packages/pengbao-desktop-knox-mail/lib/cli.js'
import { KnoxAuthError } from '../packages/pengbao-desktop-knox-mail/lib/errors.js'

const dirs = []
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))) })

function capture() {
  const chunks = []
  return { write(chunk) { chunks.push(String(chunk)) }, text() { return chunks.join('') } }
}

function fakeApi(overrides = {}) {
  return {
    resolveFolderId: vi.fn(async folder => {
      if (typeof folder === 'number') return folder
      const mapped = ({ inbox: 1, trash: 5, sent: 2, drafts: 3 })[String(folder).toLowerCase()]
      if (mapped !== undefined) return mapped
      const numeric = Number(folder)
      return Number.isFinite(numeric) && numeric > 0 ? numeric : 1
    }),
    listFolders: vi.fn(async () => []),
    listMails: vi.fn(async () => ({ folderId: 1, page: 1, limit: 20, totalCount: 0, listSize: 0, cursor: '', mails: [] })),
    searchMails: vi.fn(async () => ({ totalCount: 0, listSize: 0, cursor: '', mails: [], query: 'q', mode: 'keyin', folderId: 0, page: 1, limit: 20 })),
    readMail: vi.fn(async () => ({ id: '1:42', folderId: 1, mailSeq: 42, subject: 'Hello', from: { name: 'A', email: 'a@b.com' }, to: [], cc: [], bcc: [], date: '2026-12-28', read: false, flagged: false, attachments: [], bodyHtml: '<p>Hi</p>', bodyText: 'Hi', markdown: '# Hi' })),
    readMailHeaders: vi.fn(async () => ({ 'Message-ID': '<x@y>' })),
    readMailOrigin: vi.fn(async () => ({ contentHtml: '<p>origin</p>' })),
    downloadAttachment: vi.fn(async () => ({ fileName: 'file.txt', contentType: 'text/plain', bytes: Buffer.from('file-bytes'), size: 10 })),
    downloadMessage: vi.fn(async () => ({ contentType: 'message/rfc822', bytes: Buffer.from('From: a@b.com\r\n'), size: 16 })),
    sendMail: vi.fn(async () => ({ response: { mailID: 'm-1', resultStr: 'OK' } })),
    replyMail: vi.fn(async () => ({ response: { mailID: 'm-2' } })),
    forwardMail: vi.fn(async () => ({ response: { mailID: 'm-3' } })),
    saveDraft: vi.fn(async () => ({ draft: { folderId: 3, mailSeq: 9, draftYN: 'Y' }, response: { draftYN: 'Y', folderID: 3, mailSeq: 9 } })),
    moveMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 5 })),
    copyMails: vi.fn(async () => ({ ok: true, moved: 1, toFolderId: 9 })),
    deleteMails: vi.fn(async () => ({ ok: true, deleted: 1, permanent: false })),
    restoreMails: vi.fn(async () => ({ ok: true, restored: 1, toFolderId: 1 })),
    flagMails: vi.fn(async () => ({ ok: true, flagCode: 'IMPORTANT', flagOn: true, count: 1 })),
    pinMails: vi.fn(async () => ({ ok: true, count: 1 })),
    markRead: vi.fn(async () => ({ ok: true, flagCode: 'OPEN', flagOn: false, count: 1 })),
    spamMails: vi.fn(async () => ({ ok: true, blocked: 1 })),
    folderSize: vi.fn(async () => ({ size: 10 })),
    createFolder: vi.fn(async () => ({ ok: true })),
    renameFolder: vi.fn(async () => ({ ok: true })),
    removeFolder: vi.fn(async () => ({ ok: true })),
    llmSummary: vi.fn(async () => ({ summary: 'short' })),
    userInfo: vi.fn(async () => ({ resourceVOModel: { email: 'me@samsung.net' } })),
    ...overrides
  }
}

async function run(argv, api, extra = {}) {
  const stdout = capture()
  const stderr = capture()
  const dir = await mkdtemp(join(tmpdir(), 'knox-cli-'))
  dirs.push(dir)
  const close = vi.fn(async () => {})
  const code = await runCli(argv, {
    stdout, stderr,
    env: {},
    cwd: dir,
    createClient: api ? async () => ({ api, close }) : undefined,
    ...extra
  })
  return { code, stdout: stdout.text(), stderr: stderr.text(), close, dir }
}

describe('knox-mail CLI', () => {
  it('prints usage and version without opening a browser', async () => {
    const help = await run(['--help'], null)
    expect(help.code).toBe(0)
    expect(help.stdout).toContain('Knox Mail CLI')
    expect(help.stdout).toContain('auth login')
    expect(help.stdout).toContain('https://www.samsung.net/')
    expect(help.stdout).toContain('--login-url')
    const version = await run(['--version'], null)
    expect(version.stdout.trim()).toBe('knox-mail 0.1.0')
  })

  it('delegates auth status/login to the browser auth helpers and emits JSON', async () => {
    const status = vi.fn(async () => ({ loggedIn: true, email: 'me@samsung.net', profilePath: '/tmp/p' }))
    const login = vi.fn(async () => ({ loggedIn: true, email: 'me@samsung.net', profilePath: '/tmp/p' }))
    const statusRun = await run(['auth', 'status', '--json'], null, { readAuthStatus: status })
    expect(status).toHaveBeenCalledOnce()
    expect(JSON.parse(statusRun.stdout)).toEqual({ ok: true, loggedIn: true, email: 'me@samsung.net', profilePath: '/tmp/p' })

    const loginRun = await run(['auth', 'login', '--json', '--timeout', '120'], null, { loginToKnox: login })
    expect(login).toHaveBeenCalledOnce()
    expect(login.mock.calls[0][0]).toMatchObject({ timeoutMs: 120000, loginUrl: 'https://www.samsung.net/' })
    expect(JSON.parse(loginRun.stdout)).toMatchObject({ ok: true, loggedIn: true })

    const customRun = await run(['auth', 'login', '--json', '--login-url', 'https://login.example.test/sso'], null, { loginToKnox: login })
    expect(login).toHaveBeenCalledTimes(2)
    expect(login.mock.calls[1][0]).toMatchObject({ loginUrl: 'https://login.example.test/sso' })
    expect(JSON.parse(customRun.stdout)).toMatchObject({ ok: true, loggedIn: true })
  })

  it('lists folders and mails and searches', async () => {
    const api = fakeApi({
      listFolders: vi.fn(async () => [{ id: 1, name: 'Inbox', parentId: 0, totalCount: 2, unreadCount: 1, size: 10 }]),
      listMails: vi.fn(async () => ({
        folderId: 1, page: 1, limit: 10, totalCount: 1, listSize: 1, cursor: '',
        mails: [{ id: '1:42', subject: 'Hello', from: { name: 'A', email: 'a@b.com' }, read: false, hasAttachments: false, flagged: false, date: '2026-12-28' }]
      }))
    })
    const folders = await run(['folders', '--json'], api)
    expect(folders.code).toBe(0)
    expect(JSON.parse(folders.stdout).folders[0]).toMatchObject({ id: 1, name: 'Inbox', unreadCount: 1 })
    expect(folders.close).toHaveBeenCalled()

    const list = await run(['list', '--folder', 'INBOX', '--limit', '10', '--unread', '--json'], api)
    expect(api.listMails).toHaveBeenCalledWith(expect.objectContaining({ folder: 'INBOX', limit: '10', unread: true }))
    expect(JSON.parse(list.stdout).mails[0].id).toBe('1:42')

    const search = await run(['search', 'quarterly', 'report', '--mode', 'detail', '--field', 'subject', '--json'], api)
    expect(api.searchMails).toHaveBeenCalledWith(expect.objectContaining({ query: 'quarterly report', mode: 'detail', field: 'subject' }))
    expect(JSON.parse(search.stdout).ok).toBe(true)
  })

  it('reads mail text/html/origin/headers and optionally marks read', async () => {
    const api = fakeApi()
    const read = await run(['read', '1:42', '--json'], api)
    expect(JSON.parse(read.stdout).mail.markdown).toBe('# Hi')
    const textRun = await run(['read', '1:42', '--text'], api)
    expect(textRun.stdout).toContain('主题: Hello')
    expect(textRun.stdout).toContain('# Hi')
    const htmlRun = await run(['read', '1:42', '--html', '--mark-read'], api)
    expect(htmlRun.stdout).toContain('<p>Hi</p>')
    expect(api.markRead).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 42 }], true)
    const headers = await run(['read', '1:42', '--headers', '--json'], api)
    expect(JSON.parse(headers.stdout).headers).toEqual({ 'Message-ID': '<x@y>' })
    const origin = await run(['read', '1:42', '--origin', '--json'], api)
    expect(JSON.parse(origin.stdout).origin.contentHtml).toBe('<p>origin</p>')
  })

  it('lists and downloads attachments to a chosen output path', async () => {
    const api = fakeApi({
      readMail: vi.fn(async () => ({ id: '1:42', folderId: 1, mailSeq: 42, attachments: [{ index: 0, fileName: 'file.txt', fileSize: 10 }] }))
    })
    const list = await run(['attachments', 'list', '1:42', '--json'], api)
    expect(JSON.parse(list.stdout).attachments[0].fileName).toBe('file.txt')
    const outDir = await mkdtemp(join(tmpdir(), 'knox-download-'))
    dirs.push(outDir)
    const outFile = join(outDir, 'saved.txt')
    const download = await run(['attachments', 'download', '1:42', '--attachment', '0', '--out', outFile, '--json'], api)
    expect(download.code).toBe(0)
    expect(JSON.parse(download.stdout)).toMatchObject({ ok: true, fileName: 'file.txt', size: 10 })
    expect(await readFile(outFile, 'utf8')).toBe('file-bytes')
    expect(api.downloadAttachment).toHaveBeenCalledWith({ folder: '1', mailSeq: 42, attachment: '0' })

    const rawFile = join(outDir, 'message.eml')
    const raw = await run(['raw', '1:42', '--format', 'eml', '--out', rawFile, '--json'], api)
    expect(raw.code).toBe(0)
    expect(JSON.parse(raw.stdout)).toMatchObject({ ok: true, format: 'eml', path: rawFile })
    expect(api.downloadMessage).toHaveBeenCalledWith({ folder: '1', mailSeq: 42, format: 'eml' })
    expect(await readFile(rawFile, 'utf8')).toContain('From: a@b.com')
  })

  it('sends, replies, forwards and saves drafts with parsed options', async () => {
    const api = fakeApi()
    const send = await run(['send', '--to', 'a@b.com', '--cc', 'c@d.com', '--subject', 'Hi', '--body', 'line', '--attach', '/tmp/a.txt', '--attach', '/tmp/b.txt', '--json'], api)
    expect(send.code).toBe(0)
    expect(api.sendMail).toHaveBeenCalledWith({
      to: 'a@b.com', cc: 'c@d.com', bcc: undefined, subject: 'Hi', body: 'line', html: false,
      attachments: ['/tmp/a.txt', '/tmp/b.txt']
    })
    expect(JSON.parse(send.stdout)).toMatchObject({ ok: true, mailID: 'm-1' })

    const reply = await run(['reply', 'INBOX:42', '--all', '--body-file', '-', '--json'], api, { stdin: (async function* () { yield 'reply body' })() })
    expect(reply.code).toBe(0)
    expect(api.replyMail).toHaveBeenCalledWith(expect.objectContaining({ folder: 'INBOX', mailSeq: 42, body: 'reply body', replyAll: true }))
    expect(JSON.parse(reply.stdout)).toMatchObject({ ok: true, mailID: 'm-2' })

    const forward = await run(['forward', '1:42', '--to', 'x@y.com', '--json'], api)
    expect(forward.code).toBe(0)
    expect(api.forwardMail).toHaveBeenCalledWith(expect.objectContaining({ folder: '1', mailSeq: 42, to: 'x@y.com' }))

    const draft = await run(['draft', '--to', 'x@y.com', '--subject', 'S', '--body', 'B', '--json'], api)
    expect(draft.code).toBe(0)
    expect(JSON.parse(draft.stdout)).toMatchObject({ ok: true, draft: { folderId: 3, mailSeq: 9 } })

    const dir = await mkdtemp(join(tmpdir(), 'knox-body-'))
    dirs.push(dir)
    const bodyFile = join(dir, 'body.txt')
    await writeFile(bodyFile, 'from file', 'utf8')
    const sendFile = await run(['send', '--to', 'a@b.com', '--subject', 'S', '--body-file', bodyFile, '--json'], api)
    expect(sendFile.code).toBe(0)
    expect(api.sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ body: 'from file' }))
  })

  it('runs mailbox mutations with folder/id resolution', async () => {
    const api = fakeApi()
    await run(['move', '1:2', '1:3', '--to', 'TRASH', '--json'], api)
    expect(api.resolveFolderId).toHaveBeenCalledWith('1')
    expect(api.moveMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }, { folderId: 1, mailSeq: 3 }], 'TRASH')
    await run(['copy', '1:2', '--to', '101', '--json'], api)
    expect(api.copyMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], '101')
    await run(['delete', '1:2', '--json'], api)
    expect(api.deleteMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], { permanent: false })
    await run(['delete', '1:2', '--permanent', '--json'], api)
    expect(api.deleteMails).toHaveBeenLastCalledWith([{ folderId: 1, mailSeq: 2 }], { permanent: true })
    await run(['mark', 'unread', '1:2', '--json'], api)
    expect(api.markRead).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], false)
    await run(['flag', '1:2', '--off', '--json'], api)
    expect(api.flagMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], { flagCode: 'IMPORTANT', flagOn: false })
    await run(['pin', '1:2', '--on', '--json'], api)
    expect(api.pinMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], true)
    await run(['spam', '1:2', '--report', '--json'], api)
    expect(api.spamMails).toHaveBeenCalledWith([{ folderId: 1, mailSeq: 2 }], { report: true })
    await run(['restore', '5:2', '--to', 'INBOX', '--json'], api)
    expect(api.restoreMails).toHaveBeenCalledWith([{ folderId: 5, mailSeq: 2 }], { sourceFolder: 'TRASH', toFolder: 'INBOX' })
  })

  it('prints machine-readable auth errors and clear argument errors', async () => {
    const api = fakeApi({ listMails: vi.fn(async () => { throw new KnoxAuthError() }) })
    const failed = await run(['list', '--json'], api)
    expect(failed.code).toBe(1)
    const parsed = JSON.parse(failed.stdout)
    expect(parsed.ok).toBe(false)
    expect(parsed.error.code).toBe('KNOX_AUTH_REQUIRED')
    expect(parsed.error.message).toContain('knox-mail auth login')

    const bad = await run(['send', '--subject', 'x', '--body', 'y', '--json'], api)
    expect(bad.code).toBe(1)
    expect(JSON.parse(bad.stdout).error.code).toBe('INVALID_ARGUMENT')
    const unknown = await run(['does-not-exist'], api)
    expect(unknown.code).toBe(1)
    expect(unknown.stderr).toContain('未知命令')
  })

  it('rejects unsupported short flags without a browser', async () => {
    const res = await run(['-x'], null)
    expect(res.code).toBe(1)
    expect(JSON.parse(JSON.stringify({ message: res.stderr }))).toBeTruthy()
  })
})
