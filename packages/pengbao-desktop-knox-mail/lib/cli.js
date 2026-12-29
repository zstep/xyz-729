import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { loginToKnox, openBrowserKnoxClient, readAuthStatus, resolveLoginUrl } from './browser.js'
import { KNOX_LOGIN_URL } from './constants.js'
import {
  formatAttachmentList,
  formatAuthStatus,
  formatFolders,
  formatMailDetail,
  formatMailList
} from './format.js'
import { KnoxMailError } from './errors.js'
import { resolveProfileDir } from './profile.js'

const VERSION = '0.1.0'

const BOOLEAN_FLAGS = new Set([
  'json', 'help', 'version', 'html', 'unread', 'asc', 'attachments', 'important',
  'all', 'permanent', 'report', 'headed', 'mark-read', 'on', 'off', 'dry-run',
  'include-subfolders', 'no-markdown', 'text', 'headers', 'origin'
])

const MULTI_FLAGS = new Set(['attach'])

function camelize(name) {
  return name.replace(/-([a-z])/g, (_, char) => char.toUpperCase())
}

function parseArgv(argv) {
  const options = {}
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (token === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    if (token.startsWith('--')) {
      const eq = token.indexOf('=')
      const rawKey = eq === -1 ? token.slice(2) : token.slice(2, eq)
      const key = camelize(rawKey)
      if (BOOLEAN_FLAGS.has(rawKey)) {
        if (eq === -1) options[key] = true
        else {
          const value = token.slice(eq + 1).toLowerCase()
          options[key] = !(value === 'false' || value === '0' || value === 'no')
        }
        continue
      }
      let value
      if (eq !== -1) {
        value = token.slice(eq + 1)
      } else {
        value = argv[++i]
        if (value === undefined) throw new KnoxMailError('INVALID_ARGUMENT', `选项 --${rawKey} 需要一个值。`)
      }
      if (MULTI_FLAGS.has(rawKey)) {
        if (!Array.isArray(options[key])) options[key] = []
        options[key].push(value)
      } else if ((rawKey === 'to' || rawKey === 'cc' || rawKey === 'bcc') && options[key] !== undefined) {
        options[key] = `${options[key]},${value}`
      } else {
        options[key] = value
      }
      continue
    }
    if (token.startsWith('-') && token !== '-') {
      throw new KnoxMailError('INVALID_ARGUMENT', `不支持的短选项：${token}。请使用 --help 查看用法。`)
    }
    positional.push(token)
  }
  return { options, positional }
}

const USAGE = `Knox Mail CLI（Samsung Knox Portal，独立持久化浏览器 profile）

用法：
  knox-mail [全局选项] <命令> [选项]

全局选项：
  --json                  输出机器可读 JSON
  --profile-dir <目录>    独立浏览器配置目录（默认 ~/.pengbao/knox-mail/profile，或环境变量 KNOX_MAIL_PROFILE_DIR）
  --channel <名称>        浏览器通道（默认 msedge，可设为 chrome 或 chromium）
  --executable <路径>     指定浏览器可执行文件
  --headed                日常命令也显示浏览器窗口（调试用）
  --timeout <秒>          auth login 等待登录的超时时间（默认 300）
  --login-url <地址>      登录入口地址（默认 ${KNOX_LOGIN_URL}，或环境变量 KNOX_MAIL_LOGIN_URL）
  --help                  显示帮助

认证：
  auth login              打开有头浏览器到 ${KNOX_LOGIN_URL} 完成三星 SSO（含 2FA），成功后保存 profile 并退出
  auth status             检查登录状态与账号信息

邮箱：
  folders [list]          列出文件夹
  folders create --name <名称> [--parent <文件夹>]
  folders rename <文件夹> --name <新名称>
  folders remove <文件夹>
  folders size <文件夹>
  list [--folder INBOX] [--limit 20] [--page 1] [--unread] [--attachments] [--important]
       [--sort date|subject|sender] [--asc]
  search <关键词> [--folder <文件夹>] [--limit 20] [--page 1] [--mode keyin|simple|detail] [--field subject|from|to|content]
  read <folderID:mailSeq> [--html] [--text] [--origin] [--headers] [--mark-read]
  raw <folderID:mailSeq> --format eml|mhtml --out <路径>
  attachments list <folderID:mailSeq>
  attachments download <folderID:mailSeq> --attachment <序号或文件名> --out <路径>
  summary <folderID:mailSeq> [--length short|long]

写操作（请确认后再执行）：
  send --to <地址> [--cc ...] [--bcc ...] [--subject 主题] (--body 正文 | --body-file 文件)
       [--html] [--attach 文件]... [--dry-run]
  reply <folderID:mailSeq> [--all] (--body 正文 | --body-file 文件) [--html] [--attach 文件]... [--to ...]
  forward <folderID:mailSeq> --to <地址> [--body ...] [--attach 文件]...
  draft [--to ...] [--subject 主题] [--body ... | --body-file 文件] [--attach 文件]... [--draft-seq N]
  mark read <ids...> | mark unread <ids...>
  flag <ids...> [--on|--off] [--code IMPORTANT]
  pin <ids...> [--on|--off]
  move <ids...> --to <目标文件夹>
  copy <ids...> --to <目标文件夹>
  delete <ids...> [--permanent]
  restore <ids...> [--from TRASH] [--to INBOX]
  spam <ids...> [--report]

邮件标识格式：folderID:mailSeq（例如 1:12345，文件夹 1=收件箱）。

安全提示：本工具使用独立浏览器 profile，不读取或复制用户日常浏览器的 Cookie；
内部非公开接口可能随公司系统调整而变化。请遵守公司信息安全与合规要求。
`

function out(stdout, text) {
  stdout.write(`${text}\n`)
}

function jsonOut(stdout, value) {
  stdout.write(`${JSON.stringify(value, null, 2)}\n`)
}

function parseFolderSeq(spec, options) {
  if (typeof spec === 'string' && spec.includes(':')) {
    const index = spec.lastIndexOf(':')
    const folder = spec.slice(0, index)
    const seq = Number(spec.slice(index + 1))
    if (!Number.isFinite(seq)) throw new KnoxMailError('INVALID_ARGUMENT', `邮件标识格式不正确：${spec}。应为 folderID:mailSeq。`)
    return { folder, mailSeq: seq }
  }
  if (options.folder !== undefined && options.id !== undefined) {
    const seq = Number(options.id)
    if (!Number.isFinite(seq)) throw new KnoxMailError('INVALID_ARGUMENT', `--id 必须是数字：${options.id}`)
    return { folder: options.folder, mailSeq: seq }
  }
  throw new KnoxMailError('INVALID_ARGUMENT', '请提供邮件标识 folderID:mailSeq，或同时提供 --folder 与 --id。')
}

async function parseIds(api, specs, options) {
  const result = []
  if (Array.isArray(specs) && specs.length > 0) {
    for (const spec of specs) {
      const parsed = parseFolderSeq(spec, options)
      const folderId = await api.resolveFolderId(parsed.folder)
      result.push({ folderId, mailSeq: parsed.mailSeq })
    }
    return result
  }
  if (options.folder !== undefined && options.id !== undefined) {
    const parsed = parseFolderSeq(undefined, options)
    const folderId = await api.resolveFolderId(parsed.folder)
    return [{ folderId, mailSeq: parsed.mailSeq }]
  }
  throw new KnoxMailError('INVALID_ARGUMENT', '请提供至少一个邮件标识（folderID:mailSeq）。')
}

async function readBodyOption(options, stdin) {
  if (options.body !== undefined && options.bodyFile !== undefined) {
    throw new KnoxMailError('INVALID_ARGUMENT', '--body 与 --body-file 不能同时使用。')
  }
  if (options.bodyFile !== undefined) {
    if (options.bodyFile === '-') {
      const chunks = []
      for await (const chunk of stdin ?? process.stdin) chunks.push(Buffer.from(chunk))
      return Buffer.concat(chunks).toString('utf8')
    }
    return await readFile(options.bodyFile, 'utf8')
  }
  return options.body
}

function requireBody(options, stdin, allowEmpty = false) {
  if (options.body === undefined && options.bodyFile === undefined) {
    if (allowEmpty) return ''
    throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --body 或 --body-file 提供邮件正文。')
  }
  return readBodyOption(options, stdin)
}

function parseBoolOption(options, defaultOn) {
  if (options.on === true) return true
  if (options.off === true) return false
  return defaultOn
}

function attachOptions(options) {
  if (options.attach === undefined) return []
  return Array.isArray(options.attach) ? options.attach : [options.attach]
}

async function writeOutputFile(path, bytes) {
  const absolute = resolve(path)
  await mkdir(dirname(absolute), { recursive: true })
  await writeFile(absolute, bytes)
  return absolute
}

/** Programmatic entry point; dependencies allow tests to run without a real browser. */
export async function runCli(argv, deps = {}) {
  const stdout = deps.stdout ?? process.stdout
  const stderr = deps.stderr ?? process.stderr
  const env = deps.env ?? process.env
  const cwd = deps.cwd ?? process.cwd()
  const stdin = deps.stdin
  const jsonModeRequested = argv.includes('--json')
  const browserDeps = {
    loginToKnox: deps.loginToKnox ?? loginToKnox,
    readAuthStatus: deps.readAuthStatus ?? readAuthStatus,
    openBrowserKnoxClient: deps.openBrowserKnoxClient ?? openBrowserKnoxClient
  }

  let parsedArgs
  try {
    parsedArgs = parseArgv(argv)
  } catch (error) {
    const code = error?.code ?? 'KNOX_ERROR'
    const message = error?.message ?? String(error)
    if (jsonModeRequested) jsonOut(stdout, { ok: false, error: { code, message } })
    else stderr.write(`错误：${message}\n`)
    return 1
  }
  const { options, positional } = parsedArgs
  const json = options.json === true
  if (options.version) {
    out(stdout, `knox-mail ${VERSION}`)
    return 0
  }
  if (options.help || positional.length === 0) {
    stdout.write(USAGE)
    return 0
  }

  const profileDir = resolveProfileDir({ profileDir: options.profileDir, env })
  const browserOptions = {
    profileDir,
    channel: options.channel,
    executablePath: options.executable,
    loginUrl: options.loginUrl,
    headless: options.headed !== true,
    env,
    cwd
  }
  const command = positional[0]
  const sub = positional[1]

  async function withApi(fn) {
    if (typeof deps.createClient === 'function') {
      const client = await deps.createClient({ ...browserOptions, profileDir })
      try {
        return await fn(client.api, client)
      } finally {
        await client.close?.()
      }
    }
    const opened = await browserDeps.openBrowserKnoxClient({ ...browserOptions, profileDir })
    try {
      return await fn(opened.api, opened)
    } finally {
      await opened.close()
    }
  }

  try {
    let result
    switch (command) {
      case 'auth': {
        if (sub === 'login') {
          const timeoutMs = options.timeout !== undefined ? Math.max(10, Number(options.timeout)) * 1000 : undefined
          const loginUrl = resolveLoginUrl({ loginUrl: options.loginUrl, env })
          if (!json) {
            stderr.write(`请在打开的浏览器窗口（${loginUrl}）中完成三星公司 SSO 登录（含二次验证）；检测到登录成功后窗口会自动关闭。\n`)
          }
          result = await browserDeps.loginToKnox({
            ...browserOptions,
            loginUrl,
            timeoutMs,
            onProgress: info => {
              if (!json) {
                const left = Math.max(0, Math.ceil((info.remainingMs ?? 0) / 1000))
                stderr.write(`等待登录中…剩余 ${left} 秒（请在 ${loginUrl} 完成登录，请勿关闭登录窗口）\n`)
              }
            }
          })
          if (json) jsonOut(stdout, { ok: true, ...result })
          else out(stdout, formatAuthStatus(result))
          return 0
        }
        if (sub === 'status') {
          result = await browserDeps.readAuthStatus({ ...browserOptions })
          if (json) jsonOut(stdout, { ok: true, ...result })
          else out(stdout, formatAuthStatus(result))
          return 0
        }
        throw new KnoxMailError('INVALID_ARGUMENT', '用法：knox-mail auth login | auth status')
      }

      case 'folders': {
        if (sub === undefined || sub === 'list') {
          result = await withApi(api => api.listFolders())
          if (json) jsonOut(stdout, { ok: true, folders: result })
          else out(stdout, formatFolders(result))
          return 0
        }
        result = await withApi(async api => {
          if (sub === 'create') {
            if (options.name === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --name 指定文件夹名称。')
            return await api.createFolder({ name: options.name, parent: options.parent })
          }
          if (sub === 'rename') {
            if (positional[2] === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请指定要重命名的文件夹。')
            if (options.name === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --name 指定新名称。')
            return await api.renameFolder({ folder: positional[2], name: options.name })
          }
          if (sub === 'remove') {
            if (positional[2] === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请指定要删除的文件夹。')
            return await api.removeFolder({ folder: positional[2] })
          }
          if (sub === 'size') {
            return await api.folderSize({ folder: positional[2] ?? options.folder ?? 'INBOX' })
          }
          throw new KnoxMailError('INVALID_ARGUMENT', `未知 folders 子命令：${sub}`)
        })
        if (json) jsonOut(stdout, { ok: true, result })
        else out(stdout, `操作完成：${JSON.stringify(result.response ?? result)}`)
        return 0
      }

      case 'list': {
        result = await withApi(api => api.listMails({
          folder: options.folder ?? 'INBOX',
          limit: options.limit,
          page: options.page,
          unread: options.unread === true,
          attachmentsOnly: options.attachments === true,
          importantOnly: options.important === true,
          sort: options.sort,
          order: options.asc === true ? 'asc' : 'desc',
          includeSubFolders: options.includeSubfolders === true
        }))
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, formatMailList(result))
        return 0
      }

      case 'search': {
        const query = positional.slice(1).join(' ').trim()
        if (query === '') throw new KnoxMailError('INVALID_ARGUMENT', '请提供搜索关键词：knox-mail search <关键词>')
        result = await withApi(api => api.searchMails({
          query,
          folder: options.folder,
          limit: options.limit,
          page: options.page,
          mode: options.mode,
          field: options.field
        }))
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, formatMailList(result))
        return 0
      }

      case 'read': {
        const target = parseFolderSeq(positional[1], options)
        result = await withApi(async api => {
          if (options.headers === true) {
            const headers = await api.readMailHeaders({ folder: target.folder, mailSeq: target.mailSeq })
            return { kind: 'headers', headers }
          }
          if (options.origin === true) {
            const origin = await api.readMailOrigin({ folder: target.folder, mailSeq: target.mailSeq })
            return { kind: 'origin', origin }
          }
          const mail = await api.readMail({
            folder: target.folder,
            mailSeq: target.mailSeq,
            markdown: options.noMarkdown !== true
          })
          if (options.markRead === true) await api.markRead([{ folderId: mail.folderId, mailSeq: mail.mailSeq }], true)
          return { kind: 'mail', mail }
        })
        if (json) {
          if (result.kind === 'mail') jsonOut(stdout, { ok: true, mail: result.mail })
          else if (result.kind === 'headers') jsonOut(stdout, { ok: true, headers: result.headers })
          else jsonOut(stdout, { ok: true, origin: result.origin })
        } else if (result.kind === 'mail') {
          out(stdout, formatMailDetail(result.mail, { html: options.html === true }))
        } else if (result.kind === 'origin' && typeof result.origin === 'string') {
          out(stdout, result.origin)
        } else {
          out(stdout, JSON.stringify(result.headers ?? result.origin, null, 2))
        }
        return 0
      }

      case 'raw': {
        const target = parseFolderSeq(positional[1], options)
        if (options.out === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --out 指定保存路径。')
        const format = String(options.format ?? 'eml').toLowerCase() === 'mhtml' ? 'mhtml' : 'eml'
        result = await withApi(async api => {
          const downloaded = await api.downloadMessage({
            folder: target.folder,
            mailSeq: target.mailSeq,
            format
          })
          const savedPath = await writeOutputFile(options.out, downloaded.bytes)
          return { format, size: downloaded.bytes.length, path: savedPath, contentType: downloaded.contentType }
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已保存原始邮件（${result.format}）：${result.path}（${result.size} bytes）`)
        return 0
      }

      case 'attachments': {
        const action = sub === 'download' ? 'download' : 'list'
        const idSpec = action === 'download' ? positional[2] : (sub === 'list' ? positional[2] : positional[1])
        const target = parseFolderSeq(idSpec, options)
        if (action === 'list') {
          result = await withApi(async api => {
            const mail = await api.readMail({ folder: target.folder, mailSeq: target.mailSeq, markdown: false })
            return { attachments: mail.attachments, mailId: mail.id }
          })
          if (json) jsonOut(stdout, { ok: true, ...result })
          else out(stdout, formatAttachmentList(result.attachments))
          return 0
        }
        if (options.attachment === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --attachment 指定附件序号或文件名。')
        if (options.out === undefined) throw new KnoxMailError('INVALID_ARGUMENT', '请使用 --out 指定保存路径。')
        result = await withApi(async api => {
          const downloaded = await api.downloadAttachment({
            folder: target.folder,
            mailSeq: target.mailSeq,
            attachment: options.attachment
          })
          const savedPath = await writeOutputFile(options.out, downloaded.bytes)
          return { fileName: downloaded.fileName, size: downloaded.size, contentType: downloaded.contentType, path: savedPath }
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已保存附件：${result.path}（${result.size} bytes）`)
        return 0
      }

      case 'summary': {
        const target = parseFolderSeq(positional[1], options)
        result = await withApi(api => api.llmSummary({
          folder: target.folder,
          mailSeq: target.mailSeq,
          lengthType: options.length ?? 'short'
        }))
        if (json) jsonOut(stdout, { ok: true, summary: result })
        else out(stdout, typeof result === 'string' ? result : JSON.stringify(result, null, 2))
        return 0
      }

      case 'send': {
        if (options.to === undefined || String(options.to).trim() === '') {
          throw new KnoxMailError('INVALID_ARGUMENT', '发送邮件需要使用 --to 指定至少一个收件人。')
        }
        const body = await requireBody(options, stdin, true)
        const args = {
          to: options.to,
          cc: options.cc,
          bcc: options.bcc,
          subject: options.subject,
          body,
          html: options.html === true,
          attachments: attachOptions(options)
        }
        if (options.dryRun === true) {
          result = await withApi(async api => {
            const compose = await api.composeMail({ composeType: 'ETC' })
            const { buildSendPayload } = await import('./compose.js')
            return { dryRun: true, payload: buildSendPayload(compose, { ...args, sendType: 'SEND' }, []) }
          })
        } else {
          result = await withApi(api => api.sendMail(args))
          result = { ok: true, ...(result.response ?? {}), response: result.response }
        }
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, options.dryRun ? JSON.stringify(result.payload, null, 2) : `邮件已提交发送。${result.mailID ?? result.mailId ?? ''}`)
        return 0
      }

      case 'reply': {
        const target = parseFolderSeq(positional[1], options)
        const body = await requireBody(options, stdin, true)
        result = await withApi(async api => {
          let myEmail = options.myEmail
          if (options.all === true && myEmail === undefined && typeof api.userInfo === 'function') {
            try {
              const info = await api.userInfo()
              myEmail = info?.resourceVOModel?.email ?? info?.userProfile?.emailAddr ?? undefined
            } catch {
              myEmail = undefined
            }
          }
          const sent = await api.replyMail({
            folder: target.folder,
            mailSeq: target.mailSeq,
            to: options.to,
            cc: options.cc,
            bcc: options.bcc,
            subject: options.subject,
            replyAll: options.all === true,
            body,
            html: options.html === true,
            attachments: attachOptions(options),
            myEmail
          })
          return { ok: true, ...(sent.response ?? {}), response: sent.response }
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `回复已提交发送。${result.mailID ?? result.mailId ?? ''}`)
        return 0
      }

      case 'forward': {
        const target = parseFolderSeq(positional[1], options)
        const body = await requireBody(options, stdin, true)
        result = await withApi(async api => {
          const sent = await api.forwardMail({
            folder: target.folder,
            mailSeq: target.mailSeq,
            to: options.to,
            cc: options.cc,
            bcc: options.bcc,
            subject: options.subject,
            body,
            html: options.html === true,
            attachments: attachOptions(options)
          })
          return { ok: true, ...(sent.response ?? {}), response: sent.response }
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `邮件已转发。${result.mailID ?? result.mailId ?? ''}`)
        return 0
      }

      case 'draft': {
        const body = await requireBody(options, stdin, true)
        result = await withApi(async api => {
          const saved = await api.saveDraft({
            to: options.to,
            cc: options.cc,
            bcc: options.bcc,
            subject: options.subject,
            body,
            html: options.html === true,
            attachments: attachOptions(options),
            draftSeq: options.draftSeq !== undefined ? Number(options.draftSeq) : undefined
          })
          return { ok: true, draft: saved.draft, response: saved.response }
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `草稿已保存${result.draft?.mailSeq ? `（mailSeq ${result.draft.mailSeq}）` : ''}。`)
        return 0
      }

      case 'mark': {
        if (sub !== 'read' && sub !== 'unread') throw new KnoxMailError('INVALID_ARGUMENT', '用法：knox-mail mark read|unread <ids...>')
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(2), options)
          return await api.markRead(ids, sub === 'read')
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已标记为${sub === 'read' ? '已读' : '未读'}：${result.count ?? ''} 封`)
        return 0
      }

      case 'flag': {
        const flagOn = parseBoolOption(options, true)
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return await api.flagMails(ids, { flagCode: options.code ?? 'IMPORTANT', flagOn })
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已${flagOn ? '添加' : '取消'}标记（${result.flagCode}）：${result.count ?? ''} 封`)
        return 0
      }

      case 'pin': {
        const pinned = parseBoolOption(options, true)
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return await api.pinMails(ids, pinned)
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已${pinned ? '置顶' : '取消置顶'}：${result.count ?? ''} 封`)
        return 0
      }

      case 'move':
      case 'copy': {
        if (options.to === undefined) throw new KnoxMailError('INVALID_ARGUMENT', `请使用 --to 指定目标文件夹。`)
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return command === 'move'
            ? await api.moveMails(ids, options.to)
            : await api.copyMails(ids, options.to)
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已${command === 'move' ? '移动' : '复制'}到文件夹 ${result.toFolderId}：${result.moved ?? ''} 封`)
        return 0
      }

      case 'delete': {
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return await api.deleteMails(ids, { permanent: options.permanent === true })
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已${result.permanent ? '永久删除' : '移入回收站'}：${result.deleted ?? ''} 封`)
        return 0
      }

      case 'restore': {
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return await api.restoreMails(ids, { sourceFolder: options.from ?? 'TRASH', toFolder: options.to ?? 'INBOX' })
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已恢复 ${result.restored ?? ''} 封邮件到文件夹 ${result.toFolderId}`)
        return 0
      }

      case 'spam': {
        result = await withApi(async api => {
          const ids = await parseIds(api, positional.slice(1), options)
          return await api.spamMails(ids, { report: options.report === true })
        })
        if (json) jsonOut(stdout, { ok: true, ...result })
        else out(stdout, `已标记为垃圾邮件：${result.blocked ?? ''} 封`)
        return 0
      }

      case 'help':
      case '--help':
        stdout.write(USAGE)
        return 0

      default:
        throw new KnoxMailError('UNKNOWN_COMMAND', `未知命令：${command}。请使用 --help 查看用法。`)
    }
  } catch (error) {
    const code = error?.code ?? 'KNOX_ERROR'
    const message = error?.message ?? String(error)
    const hint = error?.hint
    if (json || jsonModeRequested) {
      jsonOut(stdout, { ok: false, error: { code, message, ...(hint ? { hint } : {}), ...(error?.status !== undefined ? { status: error.status } : {}) } })
    } else {
      stderr.write(`错误：${message}\n`)
      if (hint) stderr.write(`提示：${hint}\n`)
    }
    return 1
  }
}
