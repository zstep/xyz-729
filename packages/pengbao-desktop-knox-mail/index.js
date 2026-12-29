import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { openBrowserKnoxClient } from './lib/browser.js'
import { normalizeUserInfoPayload } from './lib/knox-api.js'
import { toLosslessJson } from './lib/lossless-json.js'
import { resolveProfileDir } from './lib/profile.js'

export const name = 'pengbao-desktop-knox-mail'
export const inject = ['tools']

export const KNOX_WRITE_TOOL_NAMES = Object.freeze([
  'send_mail',
  'reply_mail',
  'forward_mail',
  'draft_mail',
  'move_mail',
  'copy_mail',
  'delete_mail',
  'mark_read',
  'flag_mail',
  'spam_mail'
])

export const KNOX_TOOL_NAMES = Object.freeze([
  'list_folders',
  'list_mails',
  'search_mails',
  'read_mail',
  'list_attachments',
  'download_attachment',
  'send_mail',
  'reply_mail',
  'forward_mail',
  'draft_mail',
  'move_mail',
  'copy_mail',
  'delete_mail',
  'mark_read',
  'flag_mail',
  'spam_mail'
])

const READ_ONLY_APPROVAL_NOTE = 'Read-only Knox Mail operations run without approval.'

function safeFileName(value) {
  const base = basename(String(value ?? 'attachment'))
  const cleaned = base.replace(/[<>:"/\\|?*\u0000-\u001f]/gu, '_').replace(/[. ]+$/u, '').trim()
  return cleaned === '' || cleaned === '.' || cleaned === '..' ? 'attachment' : cleaned
}

function outputSchema() {
  return {
    schema: { type: 'json' },
    render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }]
  }
}

function present(title, args) {
  return { card: 'generic', kind: 'execute', title, rawInput: args }
}

function pickIds(args) {
  if (Array.isArray(args.ids) && args.ids.length > 0) return args.ids
  if (Number.isFinite(args.mail_seq)) return [{ folderId: undefined, mailSeq: args.mail_seq, folderHint: args.folder ?? 'INBOX' }]
  throw new Error('Provide ids (["folderID:mailSeq", ...]) or folder + mail_seq.')
}

function text(value, fallback = '') {
  return typeof value === 'string' ? value : value === undefined || value === null ? fallback : String(value)
}

async function resolveArgsIds(api, args) {
  const items = pickIds(args)
  const out = []
  for (const item of items) {
    if (typeof item === 'string') {
      const index = item.lastIndexOf(':')
      if (index <= 0) throw new Error(`Invalid mail id "${item}". Use folderID:mailSeq.`)
      const folder = item.slice(0, index)
      const seq = Number(item.slice(index + 1))
      if (!Number.isFinite(seq)) throw new Error(`Invalid mail id "${item}". Use folderID:mailSeq.`)
      out.push({ folderId: await api.resolveFolderId(folder), mailSeq: seq })
    } else if (item && typeof item === 'object') {
      const folder = item.folderId ?? item.folderID ?? args.folder ?? 'INBOX'
      const seq = Number(item.mailSeq ?? item.seq)
      if (!Number.isFinite(seq)) throw new Error('Invalid mail id entry; mailSeq is required.')
      out.push({ folderId: await api.resolveFolderId(folder), mailSeq: seq })
    }
  }
  if (out.length === 0) throw new Error('Provide at least one mail id.')
  return out
}

function stripListResult(result) {
  return {
    folderId: result.folderId,
    page: result.page,
    limit: result.limit,
    totalCount: result.totalCount,
    listSize: result.listSize,
    cursor: result.cursor,
    ...(result.query === undefined ? {} : { query: result.query, mode: result.mode }),
    mails: result.mails
  }
}

async function readForTool(api, args, includeHtml) {
  const folderId = await api.resolveFolderId(args.folder ?? args.folder_id ?? 'INBOX')
  const mail = await api.readMail({
    folder: folderId,
    mailSeq: args.mail_seq ?? args.seq,
    markdown: args.markdown !== false
  })
  const result = {
    id: mail.id,
    folderId: mail.folderId,
    mailSeq: mail.mailSeq,
    subject: mail.subject,
    from: mail.from,
    to: mail.to,
    cc: mail.cc,
    bcc: mail.bcc,
    date: mail.date,
    read: mail.read,
    flagged: mail.flagged,
    docSecuType: mail.docSecuType,
    attachments: mail.attachments,
    bodyText: mail.bodyText,
    markdown: mail.markdown
  }
  if (includeHtml === true) result.bodyHtml = mail.bodyHtml
  return { mail, result }
}

async function resolveDownloadTarget(exec, fileName, outputPath) {
  const workspace = exec?.agent?.session?.header?.cwd
  const root = typeof workspace === 'string' && workspace.trim() !== '' ? resolve(workspace) : resolve(tmpdir(), 'pengbao-knox-mail')
  if (outputPath === undefined || outputPath === null || String(outputPath).trim() === '') {
    return join(root, 'knox-mail-attachments', safeFileName(fileName))
  }
  const raw = String(outputPath).trim()
  const target = isAbsolute(raw) ? resolve(raw) : resolve(root, raw)
  const rel = relative(root, target)
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
    throw new Error('output_path must stay inside the current workspace (or omit it to use the default attachment directory).')
  }
  return target
}

/** Build the host tool implementations over an injection-friendly client factory. */
export function createKnoxMailHost(options = {}) {
  const profileDir = resolveProfileDir({ profileDir: options.profileDir, env: options.env })
  const createClient = options.createClient ?? (async () => {
    const opened = await openBrowserKnoxClient({
      profileDir,
      headless: true,
      env: options.env,
      channel: options.channel,
      executablePath: options.executablePath,
      lockWaitMs: 15_000
    })
    return { api: opened.api, close: () => opened.close() }
  })

  let queue = Promise.resolve()
  function withApi(fn) {
    const run = async () => {
      const client = await createClient()
      try {
        return await fn(client.api)
      } finally {
        await client.close?.()
      }
    }
    const next = queue.then(run, run)
    queue = next.then(() => undefined, () => undefined)
    return next
  }

  const tools = {}

  tools.list_folders = defineTool({
    name: 'list_folders',
    description: 'List Knox Mail folders with ids, names and message counts. Read-only; uses the dedicated desktop Knox mail login profile.',
    parameters: {},
    output: outputSchema(),
    timeoutMs: 60_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('List Knox mail folders', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const folders = await withApi(api => api.listFolders())
      return folders.map(folder => ({
        id: folder.id,
        name: folder.name,
        parentId: folder.parentId,
        totalCount: folder.totalCount,
        unreadCount: folder.unreadCount,
        size: folder.size
      }))
    }
  })

  tools.list_mails = defineTool({
    name: 'list_mails',
    description: 'List recent mails in a Knox Mail folder (default INBOX). Read-only. Use search_mails to search; use read_mail for full content.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id (INBOX, SENT, DRAFTS, SPAM, TRASH or a custom folder). Default INBOX.' },
      limit: { type: 'integer', description: 'Maximum mails per page (1-100, default 20).' },
      page: { type: 'integer', description: 'Page number starting at 1.' },
      unread: { type: 'boolean', description: 'Only return unread mails.' },
      sort: { type: 'string', enum: ['date', 'subject', 'sender'], description: 'Sort field (default date).' },
      order: { type: 'string', enum: ['desc', 'asc'], description: 'Sort order (default desc).' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('List Knox mails', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const result = await withApi(api => api.listMails({
        folder: args.folder ?? 'INBOX',
        limit: args.limit,
        page: args.page,
        unread: args.unread === true,
        sort: args.sort,
        order: args.order
      }))
      return stripListResult(result)
    }
  })

  tools.search_mails = defineTool({
    name: 'search_mails',
    description: 'Search Knox Mail mails by keyword. Read-only. Returns matching mail summaries; follow with read_mail for content.',
    parameters: {
      query: { type: 'string', required: true, description: 'Search keyword(s).' },
      folder: { type: 'string', description: 'Optional folder name or id; omit to search across folders.' },
      limit: { type: 'integer', description: 'Maximum mails per page (1-100, default 20).' },
      page: { type: 'integer', description: 'Page number starting at 1.' },
      mode: { type: 'string', enum: ['keyin', 'simple', 'detail'], description: 'Search mode; keyin matches the webmail quick search.' },
      field: { type: 'string', enum: ['all', 'subject', 'from', 'to', 'content'], description: 'Optional field filter for simple/detail modes.' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Search Knox mails', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const result = await withApi(api => api.searchMails({
        query: args.query,
        folder: args.folder,
        limit: args.limit,
        page: args.page,
        mode: args.mode,
        field: args.field
      }))
      return stripListResult(result)
    }
  })

  tools.read_mail = defineTool({
    name: 'read_mail',
    description: 'Read one Knox Mail mail by folder and mail_seq: headers, text/markdown body and attachment list. Read-only; does not mark the mail as read unless separately requested with mark_read.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id (default INBOX).' },
      mail_seq: { type: 'integer', required: true, description: 'Mail sequence number (mailSeq) from list_mails/search_mails.' },
      include_html: { type: 'boolean', description: 'Include the original HTML body (may be large).' },
      markdown: { type: 'boolean', description: 'Request markdown conversion from the server (default true).' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Read Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const { result } = await withApi(api => readForTool(api, args, args.include_html === true))
      return result
    }
  })

  tools.list_attachments = defineTool({
    name: 'list_attachments',
    description: 'List attachments of one Knox Mail mail. Read-only.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id (default INBOX).' },
      mail_seq: { type: 'integer', required: true, description: 'Mail sequence number (mailSeq).' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('List Knox mail attachments', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const { mail } = await withApi(api => readForTool(api, args, false))
      return {
        id: mail.id,
        attachments: mail.attachments.map(item => ({
          index: item.index,
          fileName: item.fileName,
          fileSize: item.fileSize,
          ...(item.attachType === undefined || item.attachType === null ? {} : { attachType: item.attachType }),
          ...(item.fileType === undefined || item.fileType === null ? {} : { fileType: item.fileType })
        }))
      }
    }
  })

  tools.download_attachment = defineTool({
    name: 'download_attachment',
    description: 'Download one attachment from a Knox Mail mail into the current workspace (or the default attachment directory). Read-only for the mailbox; writes the file locally.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id (default INBOX).' },
      mail_seq: { type: 'integer', required: true, description: 'Mail sequence number (mailSeq).' },
      attachment: { type: 'string', required: true, description: 'Attachment index (from list_attachments/read_mail) or exact file name.' },
      output_path: { type: 'string', description: 'Optional destination path inside the current workspace; omit to save under knox-mail-attachments/<folder>-<seq>/.' }
    },
    output: outputSchema(),
    timeoutMs: 180_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Download Knox mail attachment', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      const result = await withApi(async api => {
        const folderId = await api.resolveFolderId(args.folder ?? 'INBOX')
        const mail = await api.readMail({ folder: folderId, mailSeq: args.mail_seq, markdown: false })
        const selector = /^\d+$/u.test(String(args.attachment)) ? Number(args.attachment) : String(args.attachment)
        const downloaded = await api.downloadAttachment({ folder: folderId, mailSeq: args.mail_seq, attachment: selector, mail })
        return { mail, downloaded }
      })
      const target = await resolveDownloadTarget(exec, result.downloaded.fileName, args.output_path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, result.downloaded.bytes)
      return {
        fileName: result.downloaded.fileName,
        size: result.downloaded.size,
        contentType: result.downloaded.contentType,
        path: target,
        mailId: result.mail.id
      }
    }
  })

  tools.send_mail = defineTool({
    name: 'send_mail',
    description: 'Send a new company email through Knox Mail. WRITE operation: requires user approval. Confirm recipients, subject, body and attachments before calling.',
    parameters: {
      to: { type: 'string', required: true, description: 'To recipients, comma or semicolon separated.' },
      cc: { type: 'string', description: 'CC recipients.' },
      bcc: { type: 'string', description: 'BCC recipients.' },
      subject: { type: 'string', description: 'Subject.' },
      body: { type: 'string', required: true, description: 'Mail body. Plain text by default; HTML when html=true.' },
      html: { type: 'boolean', description: 'Treat body as HTML.' },
      attachments: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of local files to attach.' }
    },
    output: outputSchema(),
    timeoutMs: 240_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Send Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const sent = await api.sendMail({
          to: args.to, cc: args.cc, bcc: args.bcc, subject: args.subject ?? '',
          body: args.body ?? '', html: args.html === true, attachments: args.attachments ?? []
        })
        return { ok: true, mailId: sent.response?.mailID ?? sent.response?.mailId ?? sent.response?.resultStr ?? null, response: sent.response }
      })
    }
  })

  tools.reply_mail = defineTool({
    name: 'reply_mail',
    description: 'Reply to a Knox Mail mail. WRITE operation: requires user approval. Defaults to the original sender; reply_all includes original recipients.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id of the original mail (default INBOX).' },
      mail_seq: { type: 'integer', required: true, description: 'Original mail sequence number.' },
      body: { type: 'string', required: true, description: 'Reply body. Plain text by default; HTML when html=true.' },
      reply_all: { type: 'boolean', description: 'Reply to all original recipients.' },
      to: { type: 'string', description: 'Optional explicit To override.' },
      cc: { type: 'string', description: 'Optional explicit CC override.' },
      subject: { type: 'string', description: 'Optional explicit subject override.' },
      html: { type: 'boolean', description: 'Treat body as HTML.' },
      attachments: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of local files to attach.' }
    },
    output: outputSchema(),
    timeoutMs: 240_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Reply to Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        let myEmail
        if (args.reply_all === true) {
          try {
            const info = normalizeUserInfoPayload(await api.userInfo())
            myEmail = info.email
          } catch {
            myEmail = undefined
          }
        }
        const sent = await api.replyMail({
          folder: args.folder ?? 'INBOX',
          mailSeq: args.mail_seq,
          body: args.body ?? '',
          replyAll: args.reply_all === true,
          to: args.to, cc: args.cc, subject: args.subject,
          html: args.html === true, attachments: args.attachments ?? [],
          myEmail
        })
        return { ok: true, mailId: sent.response?.mailID ?? sent.response?.mailId ?? sent.response?.resultStr ?? null, response: sent.response }
      })
    }
  })

  tools.forward_mail = defineTool({
    name: 'forward_mail',
    description: 'Forward a Knox Mail mail to new recipients. WRITE operation: requires user approval.',
    parameters: {
      folder: { type: 'string', description: 'Folder name or numeric id of the original mail (default INBOX).' },
      mail_seq: { type: 'integer', required: true, description: 'Original mail sequence number.' },
      to: { type: 'string', required: true, description: 'Recipients to forward to.' },
      cc: { type: 'string', description: 'CC recipients.' },
      body: { type: 'string', description: 'Optional note prepended or replacing the forwarded body; omit to use the compose editor default.' },
      html: { type: 'boolean', description: 'Treat body as HTML.' },
      attachments: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of additional local files to attach.' }
    },
    output: outputSchema(),
    timeoutMs: 240_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Forward Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const sent = await api.forwardMail({
          folder: args.folder ?? 'INBOX',
          mailSeq: args.mail_seq,
          to: args.to, cc: args.cc, body: args.body,
          html: args.html === true, attachments: args.attachments ?? []
        })
        return { ok: true, mailId: sent.response?.mailID ?? sent.response?.mailId ?? sent.response?.resultStr ?? null, response: sent.response }
      })
    }
  })

  tools.draft_mail = defineTool({
    name: 'draft_mail',
    description: 'Save a draft in Knox Mail Drafts (or update an existing draft with draft_seq). WRITE operation: requires user approval; does not send.',
    parameters: {
      to: { type: 'string', description: 'To recipients.' },
      cc: { type: 'string', description: 'CC recipients.' },
      bcc: { type: 'string', description: 'BCC recipients.' },
      subject: { type: 'string', description: 'Subject.' },
      body: { type: 'string', description: 'Body. Plain text by default; HTML when html=true.' },
      html: { type: 'boolean', description: 'Treat body as HTML.' },
      attachments: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of local files to attach.' },
      draft_seq: { type: 'integer', description: 'Existing draft mailSeq to update.' }
    },
    output: outputSchema(),
    timeoutMs: 240_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Save Knox mail draft', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const saved = await api.saveDraft({
          to: args.to, cc: args.cc, bcc: args.bcc, subject: args.subject ?? '',
          body: args.body ?? '', html: args.html === true,
          attachments: args.attachments ?? [], draftSeq: args.draft_seq
        })
        return { ok: true, draft: saved.draft ?? null }
      })
    }
  })

  tools.move_mail = defineTool({
    name: 'move_mail',
    description: 'Move Knox Mail mails to another folder. WRITE operation: requires user approval. Provide ids (["folderID:mailSeq"]) or folder + mail_seq.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      target_folder: { type: 'string', required: true, description: 'Destination folder name or id.' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Move Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.moveMails(ids, args.target_folder)
      })
    }
  })

  tools.copy_mail = defineTool({
    name: 'copy_mail',
    description: 'Copy Knox Mail mails to another folder. WRITE operation: requires user approval.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      target_folder: { type: 'string', required: true, description: 'Destination folder name or id.' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Copy Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.copyMails(ids, args.target_folder)
      })
    }
  })

  tools.delete_mail = defineTool({
    name: 'delete_mail',
    description: 'Delete Knox Mail mails. WRITE operation: requires user approval. By default moves mails to Trash; set permanent=true only when the user explicitly asks to permanently delete.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      permanent: { type: 'boolean', description: 'Permanently delete instead of moving to Trash (default false).' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Delete Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.deleteMails(ids, { permanent: args.permanent === true })
      })
    }
  })

  tools.mark_read = defineTool({
    name: 'mark_read',
    description: 'Mark Knox Mail mails as read or unread. WRITE operation: requires user approval.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      read: { type: 'boolean', description: 'true to mark read (default), false to mark unread.' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Mark Knox mail read state', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.markRead(ids, args.read !== false)
      })
    }
  })

  tools.flag_mail = defineTool({
    name: 'flag_mail',
    description: 'Flag or unflag Knox Mail mails (important by default). WRITE operation: requires user approval.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      flagged: { type: 'boolean', description: 'true to add flag (default), false to remove.' },
      flag_code: { type: 'string', description: 'Flag code; default IMPORTANT.' }
    },
    output: outputSchema(),
    timeoutMs: 90_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Flag Knox mail', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.flagMails(ids, { flagCode: args.flag_code ?? 'IMPORTANT', flagOn: args.flagged !== false })
      })
    }
  })

  tools.spam_mail = defineTool({
    name: 'spam_mail',
    description: 'Report Knox Mail mails as spam and block their sender. WRITE operation: requires user approval.',
    parameters: {
      ids: { type: 'array', items: { type: 'string' }, description: 'Mail ids as folderID:mailSeq.' },
      folder: { type: 'string', description: 'Source folder when mail_seq is used (default INBOX).' },
      mail_seq: { type: 'integer', description: 'Single mail sequence number.' },
      report: { type: 'boolean', description: 'Also report as spam to the mail service (default false).' }
    },
    output: outputSchema(),
    timeoutMs: 120_000,
    isConcurrencySafe: () => false,
    presentCall: args => present('Mark Knox mail as spam', args),
    async execute(args, exec) {
      exec?.signal?.throwIfAborted?.()
      return await withApi(async api => {
        const ids = await resolveArgsIds(api, args)
        return await api.spamMails(ids, { report: args.report === true })
      })
    }
  })

  // DSH's tool runtime rejects non-lossless JSON (undefined properties, sparse
  // arrays, NaN, class instances, ...). Normalize every tool's result once at
  // this boundary so API payload quirks cannot fail model-facing tool calls.
  for (const [toolName, tool] of Object.entries(tools)) {
    tools[toolName] = {
      ...tool,
      async execute(args, exec) {
        return toLosslessJson(await tool.execute(args, exec))
      }
    }
  }

  return { tools, withApi, profileDir }
}

export function apply(ctx, config = {}) {
  const host = createKnoxMailHost({
    profileDir: config && typeof config.profileDir === 'string' ? config.profileDir : undefined
  })
  for (const tool of Object.values(host.tools)) ctx.tools.register(tool)

  // Ask the user before any mailbox-mutating tool; read-only tools run directly.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    if (!decision || decision.kind !== 'allow') return decision
    if (!KNOX_WRITE_TOOL_NAMES.includes(exec.name)) return decision
    return {
      kind: 'ask',
      reason: `Knox Mail write operation: ${exec.name}`,
      displayReason: {
        en: `Allow ${exec.name} to modify Knox Mail?`,
        zh: `是否允许 ${exec.name} 修改 Knox Mail？`
      }
    }
  })

  ctx.logger?.info?.(`knox-mail: registered ${Object.keys(host.tools).length} tools; ${READ_ONLY_APPROVAL_NOTE} profile=${host.profileDir}`)
}
