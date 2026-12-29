import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { buildSendPayload } from './compose.js'
import {
  DEFAULT_PROFILE_RELATIVE,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  FOLDER,
  FOLDER_ALIASES,
  KNOX_API_BASE,
  KNOX_ATTACH_PATH,
  KNOX_ATTACH_UPLOAD_PATH,
  KNOX_ORIGIN,
  MAIL_ENDPOINTS
} from './constants.js'
import {
  KnoxApiError,
  KnoxAuthError,
  errorCodeOf,
  errorMessageOf,
  isAuthFailure,
  safeDetail
} from './errors.js'

const SUCCESS_CODES = new Set(['SUCCESS', 'OK', '0'])
const MIME_BY_EXTENSION = {
  '.txt': 'text/plain', '.html': 'text/html', '.htm': 'text/html',
  '.pdf': 'application/pdf', '.doc': 'application/msword', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.zip': 'application/zip'
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function str(value, fallback = '') {
  return typeof value === 'string' ? value : value === undefined || value === null ? fallback : String(value)
}

function num(value, fallback = 0) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function bool(value) {
  return value === true || value === 'Y' || value === 'y' || value === 'true' || value === 1
}

function bodyText(body) {
  if (body === undefined || body === null) return ''
  if (typeof body === 'string') return body
  if (Buffer.isBuffer(body)) return body.toString('utf8')
  if (body instanceof Uint8Array) return Buffer.from(body).toString('utf8')
  return String(body)
}

function parseBody(body) {
  const text = bodyText(body).trim()
  if (text === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

export function normalizeQuery(query) {
  const params = new URLSearchParams()
  if (!isObject(query)) return ''
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null) params.append(key, String(item))
      }
      continue
    }
    params.set(key, typeof value === 'boolean' ? String(value) : String(value))
  }
  return params.toString()
}

function withQuery(url, query) {
  const qs = normalizeQuery(query)
  if (qs === '') return url
  return `${url}${url.includes('?') ? '&' : '?'}${qs}`
}

function intOrFallback(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function normalizeFolder(folder) {
  if (!isObject(folder)) return null
  const id = num(folder.folderID ?? folder.folderId ?? folder.id, NaN)
  if (!Number.isFinite(id)) return null
  return {
    id,
    name: str(folder.folderName ?? folder.folderNm ?? folder.name ?? folder.title),
    parentId: num(folder.parentID ?? folder.parentId ?? 0),
    totalCount: num(folder.totalCount ?? folder.mailCount ?? folder.totalCnt ?? folder.folderSize ?? folder.count ?? 0),
    unreadCount: num(folder.unreadCount ?? folder.unreadCnt ?? folder.unreadMailCount ?? folder.unread ?? folder.newMailCount ?? 0),
    size: num(folder.folderSize ?? folder.size ?? folder.usedSize ?? 0),
    ...((folder.folderType ?? folder.type) === undefined ? {} : { type: folder.folderType ?? folder.type }),
    raw: folder
  }
}

function normalizeFolderList(raw) {
  let list = raw
  if (isObject(raw)) {
    list = raw.folderList ?? raw.folders ?? raw.list ?? raw.folderVOs ?? raw.result ?? raw.data
  }
  const result = []
  if (Array.isArray(list)) {
    for (const item of list) {
      const folder = normalizeFolder(item)
      if (folder) result.push(folder)
    }
  }
  return result
}

function normalizeAttachment(raw, index) {
  if (!isObject(raw)) return null
  const fileName = str(raw.fileName ?? raw.name ?? raw.fileNm ?? raw.savName ?? raw.path)
  const savName = str(raw.savName ?? raw.path ?? raw.filePath)
  const filePath = str(raw.filePath ?? savName)
  if (fileName === '' && savName === '' && filePath === '') return null
  return {
    index: Number.isFinite(Number(raw.index)) ? Number(raw.index) : index,
    fileName,
    fileSize: num(raw.fileSize ?? raw.size ?? 0),
    fileType: str(raw.fileType ?? raw.type ?? raw.extension),
    attachType: str(raw.attachType),
    filePath,
    pathEcpt: raw.pathEcpt === undefined || raw.pathEcpt === null ? '' : raw.pathEcpt,
    savName,
    ...(raw.savUser === undefined ? {} : { savUser: str(raw.savUser) }),
    ...(raw.savContainer === undefined ? {} : { savContainer: str(raw.savContainer) }),
    ...(raw.savPath === undefined ? {} : { savPath: str(raw.savPath) }),
    ...(raw.destKind === undefined ? {} : { destKind: str(raw.destKind) }),
    ...(typeof raw.url === 'string' ? { url: raw.url } : {}),
    ...((raw.mailID ?? raw.mailId) === undefined ? {} : { mailID: raw.mailID ?? raw.mailId })
  }
}

function normalizeAttachmentList(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (let i = 0; i < value.length; i++) {
    const item = normalizeAttachment(value[i], i)
    if (item) out.push(item)
  }
  return out
}

function publicAttachment(item) {
  return {
    index: item.index,
    fileName: item.fileName,
    fileSize: item.fileSize,
    ...(item.fileType ? { fileType: item.fileType } : {}),
    ...(item.attachType ? { attachType: item.attachType } : {}),
    ...(item.filePath ? { filePath: item.filePath } : {}),
    ...(item.pathEcpt === undefined || item.pathEcpt === null || item.pathEcpt === '' || item.pathEcpt === false ? {} : { pathEcpt: item.pathEcpt })
  }
}

function splitAddresses(addrs, names) {
  const list = Array.isArray(addrs) ? addrs : typeof addrs === 'string' && addrs.trim() !== '' ? addrs.split(/[,;]+/).map(s => s.trim()) : []
  const nameList = Array.isArray(names) ? names : []
  return list.filter(Boolean).map((email, index) => ({
    name: str(nameList[index] ?? nameList[index]?.name ?? ''),
    email: str(email)
  }))
}

function normalizeRecipients(value, fallback) {
  if (Array.isArray(value) && value.length > 0) {
    return value.filter(isObject).map(item => ({
      name: str(item.name ?? item.displayName ?? item.fnm ?? item.rcvrName),
      email: str(item.email ?? item.emailAddr ?? item.address)
    })).filter(item => item.email !== '')
  }
  return splitAddresses(fallback, [])
}

function normalizeRecipientVos(value) {
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    if (!isObject(item)) continue
    const email = str(item.email ?? item.emailAddr ?? item.address).trim()
    if (email === '') continue
    const type = str(item.recipientType ?? item.type?.mail ?? item.mailType ?? 'TO').toUpperCase()
    out.push({
      name: str(item.name ?? item.displayName ?? item.rcvrName ?? item.enName ?? item.fnm),
      email,
      type: ['TO', 'CC', 'BCC'].includes(type) ? type : 'TO'
    })
  }
  return out
}

function splitRecipientVos(list, type) {
  return list.filter(item => item.type === type).map(item => ({ name: item.name, email: item.email }))
}

function normalizeMailHeader(item) {
  if (!isObject(item)) return null
  const folderId = num(item.folderID ?? item.folderId)
  const mailSeq = num(item.mailSeq ?? item.seq)
  const attachments = normalizeAttachmentList(item.atchs ?? item.attaches ?? item.attachments ?? item.attachList)
  const fromObject = isObject(item.from) ? item.from : {}
  const recipientVos = normalizeRecipientVos(item.recipientVOs)
  const firstRecipient = isObject(item.firstRecp)
    ? {
        name: str(item.firstRecp.displayName ?? item.firstRecp.name ?? item.firstRecp.rcvrName ?? item.firstRecp.enName),
        email: str(item.firstRecp.email ?? item.firstRecp.emailAddr)
      }
    : undefined
  let to = recipientVos.length
    ? splitRecipientVos(recipientVos, 'TO')
    : splitAddresses(item.toAddrs ?? item.toAddress ?? item.to, item.toNms ?? item.toNames)
  if (to.length === 0 && firstRecipient && firstRecipient.email !== '') to = [firstRecipient]
  const cc = recipientVos.length
    ? splitRecipientVos(recipientVos, 'CC')
    : splitAddresses(item.ccAddrs ?? item.ccAddress ?? item.cc, item.ccNms ?? item.ccNames)
  const bcc = recipientVos.length
    ? splitRecipientVos(recipientVos, 'BCC')
    : splitAddresses(item.bccAddrs ?? item.bccAddress ?? item.bcc, item.bccNms ?? item.bccNames)
  const mailID = item.mailID ?? item.mailId
  return {
    id: `${folderId}:${mailSeq}`,
    ...(mailID === undefined || mailID === null ? {} : { mailID: String(mailID) }),
    folderId,
    mailSeq,
    subject: str(item.subject ?? item.title ?? item.reducedSubject ?? item.originalSubject ?? item.subjectText),
    from: {
      name: str(fromObject.name ?? fromObject.enName ?? item.fromName ?? item.sndrNm ?? item.sndrEnNm ?? item.senderName ?? item.name),
      email: str(fromObject.email ?? item.fromAddress ?? item.sndrAddr ?? item.envelopeSenderAddress ?? item.senderAddr ?? item.email)
    },
    to,
    cc,
    bcc,
    date: item.localdate ?? item.date ?? item.sendDate ?? item.receivedDate ?? item.regDate ?? null,
    read: bool(item.openYN ?? item.open ?? item.read),
    flagged: bool(item.importantYN ?? item.important ?? item.flagYN ?? item.flag),
    pinned: bool(item.pinYN ?? item.pinned),
    hasAttachments: attachments.length > 0 || bool(item.attachYN ?? item.attachYn ?? item.hasAttachment),
    attachments: attachments.map(a => ({
      index: a.index,
      fileName: a.fileName,
      fileSize: a.fileSize,
      ...(a.attachType ? { attachType: a.attachType } : {})
    })),
    size: num(item.realSize ?? item.mailSize ?? item.size ?? item.totalSize ?? 0),
    preview: str(item.contentSummary ?? item.content ?? item.textPreview ?? item.preview ?? item.noteCn),
    ...(item.priority === undefined || item.priority === null ? {} : { priority: item.priority }),
    ...(item.docSecuType === undefined || item.docSecuType === null ? {} : { docSecuType: item.docSecuType }),
    ...((item.threadID ?? item.threadId) === undefined ? {} : { threadId: item.threadID ?? item.threadId }),
    ...((item.topMailID ?? item.topMailId) === undefined ? {} : { topMailId: item.topMailID ?? item.topMailId })
  }
}

function normalizeMailList(raw) {
  let source = raw
  if (isObject(raw)) {
    source = raw.headerVOs ?? raw.archiveVOs ?? raw.mailList ?? raw.mails ?? raw.list ?? raw.content ?? raw.result ?? raw.data
  }
  const mails = []
  if (Array.isArray(source)) {
    for (const item of source) {
      const mail = normalizeMailHeader(item)
      if (mail) mails.push(mail)
    }
  }
  const total = isObject(raw) ? num(raw.totalCount ?? raw.total ?? raw.count ?? raw.totalCnt, mails.length) : mails.length
  const listSize = isObject(raw) ? num(raw.listSize ?? raw.size ?? mails.length, mails.length) : mails.length
  const cursor = isObject(raw) ? (raw.conditionVO?.cursor ?? raw.cursor ?? '') : ''
  const pageNo = isObject(raw) ? num(raw.conditionVO?.pageNo ?? raw.pageNo ?? 0) : 0
  return {
    totalCount: total,
    listSize,
    cursor: typeof cursor === 'string' ? cursor : String(cursor),
    pageNo,
    mails
  }
}

function normalizeMailDetail(raw) {
  if (!isObject(raw)) return { raw }
  const folderId = num(raw.folderID ?? raw.folderId)
  const mailSeq = num(raw.mailSeq ?? raw.seq)
  const fromObject = isObject(raw.from) ? raw.from : {}
  const fromEmail = str(raw.fromAddress ?? fromObject.email ?? raw.sndrAddr ?? raw.senderAddr)
  const fromName = str(fromObject.name ?? raw.fromName ?? raw.sndrNm ?? raw.senderName)
  const attachments = normalizeAttachmentList(raw.attaches ?? raw.attachs ?? raw.attachments ?? raw.attachList)
  const markdown = str(raw.parsedContent?.markdown ?? raw.markdown)
  const html = str(raw.contentHtml ?? raw.htmlContent ?? raw.originContentHtml ?? raw.content)
  const text = str(raw.contentText ?? raw.textContent ?? raw.parsedContent?.text ?? raw.body)
  return {
    id: `${folderId}:${mailSeq}`,
    folderId,
    mailSeq,
    subject: str(raw.subject ?? raw.title),
    from: { name: fromName, email: fromEmail },
    fromAddress: fromEmail,
    to: normalizeRecipients(raw.toRecipients, raw.toIndiVal),
    cc: normalizeRecipients(raw.ccRecipients, raw.ccIndiVal),
    bcc: normalizeRecipients(raw.bccRecipients, raw.bccIndiVal),
    date: raw.localdate ?? raw.date ?? null,
    read: bool(raw.openYN ?? raw.open ?? raw.read),
    flagged: bool(raw.importantYN ?? raw.important ?? raw.flagYN ?? raw.flag),
    pinned: bool(raw.pinYN ?? raw.pinned),
    ...(raw.docSecuType === undefined || raw.docSecuType === null ? {} : { docSecuType: raw.docSecuType }),
    ...(raw.priority === undefined || raw.priority === null ? {} : { priority: raw.priority }),
    attachments: attachments.map(item => ({
      index: item.index,
      fileName: item.fileName,
      fileSize: item.fileSize,
      ...(item.fileType ? { fileType: item.fileType } : {}),
      ...(item.attachType ? { attachType: item.attachType } : {}),
      ...(item.filePath ? { filePath: item.filePath } : {}),
      ...(item.pathEcpt === undefined || item.pathEcpt === null || item.pathEcpt === '' || item.pathEcpt === false ? {} : { pathEcpt: item.pathEcpt }),
      ...(item.savName ? { savName: item.savName } : {}),
      ...(item.savUser !== undefined ? { savUser: item.savUser } : {}),
      ...(item.savContainer !== undefined ? { savContainer: item.savContainer } : {}),
      ...(item.savPath !== undefined ? { savPath: item.savPath } : {}),
      ...(item.destKind !== undefined ? { destKind: item.destKind } : {}),
      ...(item.url ? { url: item.url } : {}),
      ...(item.mailID !== undefined ? { mailID: item.mailID } : {})
    })),
    bodyHtml: html,
    bodyText: text,
    markdown,
    ...((raw.mailID ?? raw.mailId) === undefined ? {} : { mailID: raw.mailID ?? raw.mailId }),
    ...(raw.externalYN === undefined ? {} : { externalYN: raw.externalYN }),
    ...(raw.noteText === undefined ? {} : { noteText: raw.noteText })
  }
}

function normalizeUploadResponse(raw, fallbackName, byteLength) {
  if (isObject(raw) && raw.status !== undefined && Number(raw.status) !== 200) {
    const code = errorCodeOf(raw)
    const message = errorMessageOf(raw) ?? str(raw.errorMessage ?? raw.message)
    throw new KnoxApiError(`附件上传失败${code ? `（${code}）` : ''}${message ? `：${safeDetail(message)}` : ''}`, { status: Number(raw.status), upstreamCode: code })
  }
  let item = raw
  if (isObject(raw)) {
    if (Array.isArray(raw.body)) item = raw.body[0]
    else if (Array.isArray(raw.data)) item = raw.data[0]
    else if (isObject(raw.body)) item = raw.body
    else if (isObject(raw.model)) item = raw.model
    else if (isObject(raw.result)) item = raw.result
  } else if (Array.isArray(raw)) {
    item = raw[0]
  }
  if (!isObject(item)) {
    throw new KnoxApiError('附件上传返回内容无法解析。')
  }
  const fileName = str(item.name ?? item.fileName ?? item.fileNm ?? fallbackName)
  const savName = str(item.savName ?? item.path ?? item.filePath ?? item.fileNm)
  if (savName === '') throw new KnoxApiError('附件上传响应缺少文件保存路径。')
  return {
    fileName,
    fileSize: num(item.size ?? item.fileSize, byteLength),
    savName,
    path: savName,
    filePath: savName,
    pathEcpt: str(item.pathEcpt),
    attachType: str(item.attachType),
    destKind: str(item.destKind, 'attach'),
    fileId: str(item.fileId ?? item.id),
    raw: item
  }
}

function guessContentType(fileName) {
  return MIME_BY_EXTENSION[extname(fileName).toLowerCase()] ?? 'application/octet-stream'
}

function formatDateCompact(date = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

function isLikelyAuthRedirect(status, headers) {
  if (status < 300 || status >= 400) return false
  const location = headers?.location ?? headers?.Location
  if (typeof location !== 'string') return false
  return /login|sso|signin|auth/i.test(location)
}

export function createKnoxApi(options = {}) {
  const request = options.request
  if (typeof request !== 'function') throw new Error('createKnoxApi requires a request function')
  const baseUrl = (options.baseUrl ?? KNOX_API_BASE).replace(/\/+$/u, '')
  const origin = (options.origin ?? KNOX_ORIGIN).replace(/\/+$/u, '')
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  function apiUrl(path, query) {
    const full = /^https?:\/\//i.test(path) ? path : `${baseUrl}${path.startsWith('/') ? '' : '/'}${path}`
    return withQuery(full, query)
  }

  function originUrl(pathAndQuery) {
    if (/^https?:\/\//i.test(pathAndQuery)) return pathAndQuery
    return `${origin}${pathAndQuery.startsWith('/') ? '' : '/'}${pathAndQuery}`
  }

  async function rawRequest(url, init = {}) {
    let response
    try {
      response = await request(url, { timeoutMs, ...init })
    } catch (error) {
      if (error?.name === 'KnoxAuthError' || error?.name === 'KnoxApiError') throw error
      const message = safeDetail(error?.message) ?? '网络请求失败'
      throw new KnoxApiError(`无法连接 Knox Mail：${message}`, { cause: error })
    }
    if (!isObject(response) || typeof response.status !== 'number') {
      throw new KnoxApiError('Knox Mail 客户端返回了无效响应。')
    }
    return {
      status: response.status,
      headers: isObject(response.headers) ? response.headers : {},
      body: response.body
    }
  }

  function assertOk(status, headers, body, label) {
    if (isLikelyAuthRedirect(status, headers)) throw new KnoxAuthError()
    const parsed = typeof body === 'string' || Buffer.isBuffer(body) || body instanceof Uint8Array
      ? parseBody(body)
      : body
    if (isAuthFailure(status, parsed)) throw new KnoxAuthError()
    if (status >= 400) {
      const code = errorCodeOf(parsed)
      const detail = safeDetail(errorMessageOf(parsed))
      const authCodes = new Set(['CO401', 'CO403', 'CO404', 'CO405', 'CO406', 'CO415'])
      if (code && authCodes.has(code)) throw new KnoxAuthError()
      throw new KnoxApiError(
        `Knox Mail 请求失败（HTTP ${status}${label ? `，${label}` : ''}）${code ? `：${code}` : ''}${detail ? ` ${detail}` : ''}`,
        { status, upstreamCode: code }
      )
    }
    const code = errorCodeOf(parsed)
    if (code && !SUCCESS_CODES.has(code)) {
      const authCodes = new Set(['CO401', 'CO403', 'CO404', 'CO405', 'CO406', 'CO415', 'EM607', 'EM701'])
      if (authCodes.has(code)) throw new KnoxAuthError()
      const detail = safeDetail(errorMessageOf(parsed))
      throw new KnoxApiError(
        `Knox Mail 返回错误 ${code}${detail ? `：${detail}` : ''}`,
        { status, upstreamCode: code }
      )
    }
    return parsed
  }

  async function callJson(method, path, callOptions = {}) {
    const url = apiUrl(path, callOptions.query)
    const headers = { accept: 'application/json', ...(callOptions.headers ?? {}) }
    let body
    if (method !== 'GET' && method !== 'HEAD') {
      headers['content-type'] = 'application/json;charset=UTF-8'
      body = JSON.stringify(callOptions.body ?? {})
    }
    const response = await rawRequest(url, { method, headers, body, timeoutMs: callOptions.timeoutMs ?? timeoutMs })
    return assertOk(response.status, response.headers, response.body, callOptions.label ?? path)
  }

  async function callRaw(path, callOptions = {}) {
    const url = callOptions.absolute ? originUrl(withQuery(path, callOptions.query)) : apiUrl(path, callOptions.query)
    const headers = { accept: '*/*', ...(callOptions.headers ?? {}) }
    let body
    if (callOptions.method && callOptions.method !== 'GET' && callOptions.method !== 'HEAD') {
      headers['content-type'] = 'application/json;charset=UTF-8'
      body = JSON.stringify(callOptions.body ?? {})
    }
    const response = await rawRequest(url, {
      method: callOptions.method ?? 'GET',
      headers,
      body,
      timeoutMs: callOptions.timeoutMs ?? timeoutMs
    })
    if (isLikelyAuthRedirect(response.status, response.headers)) throw new KnoxAuthError()
    const contentType = str(response.headers['content-type'] ?? response.headers['Content-Type']).toLowerCase()
    if (response.status >= 400 || contentType.includes('application/json')) {
      const parsed = parseBody(response.body)
      if (response.status < 400 && !errorCodeOf(parsed)) {
        // Some binary endpoints still answer JSON errors with status 200.
      }
      if (response.status >= 400 || errorCodeOf(parsed) || isAuthFailure(response.status, parsed)) {
        assertOk(response.status, response.headers, parsed, callOptions.label ?? path)
      }
    }
    return {
      status: response.status,
      headers: response.headers,
      bytes: response.body instanceof Uint8Array ? Buffer.from(response.body) : Buffer.from(bodyText(response.body)),
      contentType,
      contentDisposition: str(response.headers['content-disposition'] ?? response.headers['Content-Disposition'])
    }
  }

  async function callMultipart(path, multipart, callOptions = {}) {
    const url = apiUrl(path, callOptions.query)
    const response = await rawRequest(url, {
      method: 'POST',
      headers: { accept: 'application/json' },
      multipart,
      timeoutMs: callOptions.timeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS
    })
    return assertOk(response.status, response.headers, response.body, callOptions.label ?? path)
  }

  async function resolveFolderId(folder) {
    if (typeof folder === 'number' && Number.isFinite(folder)) return folder
    if (folder === undefined || folder === null || folder === '') return FOLDER.INBOX
    const text = String(folder).trim()
    if (/^\d+$/u.test(text)) return Number(text)
    const alias = FOLDER_ALIASES[text.toLowerCase()]
    if (alias !== undefined) return alias
    const folders = await listFolders()
    const match = folders.find(item => item.name.toLowerCase() === text.toLowerCase())
    if (!match) {
      const names = folders.map(item => `${item.name}(${item.id})`).join('、')
      throw new KnoxApiError(`找不到邮箱文件夹“${text}”${names ? `。可用文件夹：${names}` : ''}。`, { upstreamCode: 'FOLDER_NOT_FOUND' })
    }
    return match.id
  }

  async function listFolders(listOptions = {}) {
    const includeMyFolder = listOptions.myFolderEnabled === true || listOptions.myFolderEnabled === 'Y' || listOptions.myFolderEnabled === 'y'
    const raw = await callJson('POST', MAIL_ENDPOINTS.folders, {
      query: { myFolderEnabled: includeMyFolder ? 'Y' : 'N' },
      body: {},
      label: 'folders/list'
    })
    return normalizeFolderList(raw)
  }

  async function listMails(listOptions = {}) {
    const folderId = await resolveFolderId(listOptions.folder ?? listOptions.folderId ?? FOLDER.INBOX)
    const pageNo = Math.max(1, Math.floor(intOrFallback(listOptions.page, 1)))
    const count = Math.min(100, Math.max(1, Math.floor(intOrFallback(listOptions.limit ?? listOptions.pageSize, 20))))
    const sortType = String(listOptions.sort ?? 'date').toUpperCase() === 'SUBJECT'
      ? 'SUBJECT'
      : String(listOptions.sort ?? 'date').toUpperCase() === 'SENDER' ? 'SENDER' : 'DATE'
    const sortOrder = String(listOptions.order ?? 'desc').toLowerCase() === 'asc'
    const filterVOList = []
    if (listOptions.unread === true || listOptions.unreadOnly === true) {
      filterVOList.push({ filterType: 'OPEN', filterValue: 'N' })
    }
    if (listOptions.attachmentsOnly === true) {
      filterVOList.push({ filterType: 'ATTACHED', filterValue: 'Y' })
    }
    if (listOptions.importantOnly === true) {
      filterVOList.push({ filterType: 'IMPORTANT', filterValue: 'Y' })
    }
    const body = {
      pageNo,
      sortOrder,
      sortType,
      currentPage: pageNo,
      filterVOList,
      folderID: folderId,
      subFolderCheck: listOptions.includeSubFolders === true,
      searchVOList: [],
      searchType: 'detail',
      and: true,
      cursor: '',
      relatedView: false,
      count,
      pageNavigation: 'S'
    }
    const raw = filterVOList.length > 0
      ? await callJson('POST', MAIL_ENDPOINTS.filterSearch, { body, label: 'filters/search' })
      : await callJson('POST', MAIL_ENDPOINTS.mailList, {
          query: { form: listOptions.form ?? 'lnb' },
          body,
          label: 'mails/list'
        })
    const normalized = normalizeMailList(raw)
    return { ...normalized, folderId, page: pageNo, limit: count }
  }

  async function searchMails(searchOptions = {}) {
    const query = str(searchOptions.query).trim()
    if (query === '') throw new KnoxApiError('请输入搜索关键词。', { upstreamCode: 'EMPTY_QUERY' })
    const pageNo = Math.max(1, Math.floor(intOrFallback(searchOptions.page, 1)))
    const count = Math.min(100, Math.max(1, Math.floor(intOrFallback(searchOptions.limit ?? searchOptions.pageSize, 20))))
    const mode = str(searchOptions.mode, 'keyin').toLowerCase()
    const folderId = searchOptions.folder === undefined
      ? 0
      : await resolveFolderId(searchOptions.folder)
    let raw
    if (mode === 'keyin' || mode === '') {
      raw = await callJson('POST', MAIL_ENDPOINTS.mailKeyinSearch, {
        body: {
          keyInSearchText: query,
          count,
          pageNo,
          folderID: folderId,
          filterVOList: [],
          sortOrder: false,
          sortType: 'DATE'
        },
        label: 'mails/keyin/search'
      })
    } else {
      const type = mode === 'simple' ? 'simple' : 'detail'
      const field = str(searchOptions.field, 'content').toLowerCase()
      const body = {
        folderID: folderId,
        pageNo,
        count,
        sortOrder: false,
        sortType: 'DATE',
        cursor: '',
        filterVOList: [],
        searchType: type,
        and: true,
        searchVOList: [],
        from: '', to: '', subject: '', content: '', note: '', attachName: '', attachContent: ''
      }
      if (type === 'simple') {
        body.searchVOList = [{ searchVOType: field === 'all' ? 'content' : field, key: query }]
        body.content = query
      } else {
        const fieldMap = {
          all: 'content', subject: 'subject', from: 'from', to: 'to', content: 'content',
          text: 'content', note: 'note', attach: 'attachName', attachment: 'attachName'
        }
        body[fieldMap[field] ?? 'content'] = query
      }
      raw = await callJson('POST', MAIL_ENDPOINTS.mailSearch(type), {
        query: {},
        body,
        label: `mails/${type}/search`
      })
    }
    const normalized = normalizeMailList(raw)
    return { ...normalized, page: pageNo, limit: count, query, mode, folderId }
  }

  async function readMail(readOptions = {}) {
    const folderId = await resolveFolderId(readOptions.folder ?? readOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(readOptions.mailSeq ?? readOptions.seq, NaN)
    if (!Number.isFinite(mailSeq) || mailSeq <= 0) throw new KnoxApiError('缺少有效的邮件序号 mailSeq。')
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailRead, {
      query: {
        folderID: folderId,
        mailSeq,
        ...(readOptions.markdown === false ? {} : { markdown: true }),
        ...(readOptions.form ? { form: readOptions.form } : {})
      },
      body: {},
      label: 'mails/read'
    })
    return normalizeMailDetail(raw)
  }

  async function readMailOrigin(readOptions = {}) {
    const folderId = await resolveFolderId(readOptions.folder ?? readOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(readOptions.mailSeq ?? readOptions.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('缺少有效的邮件序号 mailSeq。')
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailOriginRead, {
      query: { folderID: folderId, mailSeq },
      body: {},
      label: 'mails/origin/read'
    })
    if (isObject(raw) && typeof raw.resultStr === 'string') return raw.resultStr
    return raw
  }

  async function readMailHeaders(readOptions = {}) {
    const folderId = await resolveFolderId(readOptions.folder ?? readOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(readOptions.mailSeq ?? readOptions.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('缺少有效的邮件序号 mailSeq。')
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailHeadersRead, {
      query: { folderID: folderId, mailSeq },
      body: {},
      label: 'mails/headers/read'
    })
    if (isObject(raw) && isObject(raw.resultMap)) return raw.resultMap
    return raw
  }

  async function downloadMessageDownload(readOptions = {}) {
    const folderId = await resolveFolderId(readOptions.folder ?? readOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(readOptions.mailSeq ?? readOptions.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('缺少有效的邮件序号 mailSeq。')
    const type = str(readOptions.format, 'eml').toLowerCase() === 'mhtml' ? 'mhtml' : 'eml'
    return await callRaw(MAIL_ENDPOINTS.mailDownload(type), {
      method: 'POST',
      query: { folderID: folderId, mailSeq },
      body: {},
      label: `mails/${type}/download`
    })
  }

  function attachmentDownloadUrl(attachment) {
    const attach = attachment
    const fileName = attach.fileName || attach.name || 'attachment'
    const encodedName = encodeURIComponent(fileName)
    const isLink = String(attach.attachType ?? '').toLowerCase() === 'link'
    let base = ''
    const rawUrl = typeof attach.url === 'string' ? attach.url.trim() : ''
    if (rawUrl !== '') {
      const resolved = new URL(rawUrl, origin)
      if (resolved.origin !== origin) throw new KnoxApiError('附件下载地址不属于 Knox Mail 服务，已拒绝发送会话 Cookie。')
      if (resolved.searchParams.has('getfile') || resolved.pathname.includes('/archives/files')) return resolved.href
      base = resolved.href
    }
    if (base === '') base = `${origin}${KNOX_ATTACH_UPLOAD_PATH}`
    const savUser = attach.savUser !== undefined ? attach.savUser : isLink ? '' : 'mail'
    const savContainer = attach.savContainer ?? ''
    const savPath = attach.savPath ?? ''
    const savName = attach.savName || attach.filePath || attach.path || ''
    const destKind = attach.destKind || (isLink ? 'attach' : 'swift')
    const getfile = [savUser, savContainer, savPath, savName, encodedName, destKind].join('|')
    const separator = base.includes('?') ? '&' : '?'
    // The backend expects the whole pipe-delimited getfile value URL-encoded
    // once (so pathEcpt filePath tokens keep their own encoding for its decode).
    return `${base}${separator}getfile=${encodeURIComponent(getfile)}&filename=${encodedName}`
  }

  async function downloadAttachment(downloadOptions = {}) {
    const folderId = await resolveFolderId(downloadOptions.folder ?? downloadOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(downloadOptions.mailSeq ?? downloadOptions.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('缺少有效的邮件序号 mailSeq。')
    let mail = downloadOptions.mail
    if (!mail) mail = await readMail({ folderId, mailSeq })
    const attachments = Array.isArray(mail.attachments) ? mail.attachments : []
    const selector = downloadOptions.attachment ?? downloadOptions.index ?? downloadOptions.fileName
    let chosen
    if (typeof selector === 'number' || /^\d+$/u.test(String(selector ?? ''))) {
      const index = Number(selector)
      chosen = attachments.find(item => item.index === index) ?? attachments[index]
    } else if (typeof selector === 'string' && selector.trim() !== '') {
      chosen = attachments.find(item => item.fileName === selector)
        ?? attachments.find(item => item.fileName.toLowerCase() === selector.toLowerCase())
    } else {
      chosen = attachments[0]
    }
    if (!chosen) {
      const names = attachments.map((item, i) => `${i}:${item.fileName}`).join('、')
      throw new KnoxApiError(`找不到指定附件${names ? `。可用附件：${names}` : '（该邮件没有附件）'}。`, { upstreamCode: 'ATTACHMENT_NOT_FOUND' })
    }
    const url = attachmentDownloadUrl(chosen)
    const response = await callRaw(url, { method: 'GET', absolute: true, label: 'attachment download' })
    const disposition = response.contentDisposition
    let filename = chosen.fileName
    const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition)
    if (filename === '' && match && match[1]) {
      try {
        filename = decodeURIComponent(match[1].replace(/"/g, '').trim())
      } catch {
        filename = match[1].replace(/"/g, '').trim()
      }
    }
    return {
      fileName: filename || chosen.fileName || 'attachment',
      contentType: response.contentType || 'application/octet-stream',
      bytes: response.bytes,
      size: response.bytes.length
    }
  }

  async function uploadAttachment(uploadOptions = {}) {
    const fileName = str(uploadOptions.fileName ?? (uploadOptions.path ? basename(uploadOptions.path) : ''))
    if (fileName === '') throw new KnoxApiError('缺少附件文件名。')
    let bytes = uploadOptions.bytes
    if (!(bytes instanceof Uint8Array)) {
      if (typeof uploadOptions.path !== 'string' || uploadOptions.path === '') {
        throw new KnoxApiError('缺少附件内容或文件路径。')
      }
      bytes = await readFile(uploadOptions.path)
    }
    const contentType = str(uploadOptions.contentType, guessContentType(fileName))
    const userId = str(uploadOptions.userId)
    const filePath = `/ML/${userId.charAt(0)}/${formatDateCompact()}`
    const uuid = randomUUID()
    const multipart = {
      fields: {
        uuid,
        desc: '',
        filePath,
        container: 'attach.shared.dir',
        user: 'default',
        destKind: 'attach',
        fileName,
        fileId: uuid
      },
      files: [{
        field: 'files[]',
        fileName,
        mimeType: contentType,
        buffer: Buffer.from(bytes)
      }]
    }
    const raw = await callMultipart(KNOX_ATTACH_PATH, multipart, { label: 'attachment upload' })
    return normalizeUploadResponse(raw, fileName, bytes.byteLength ?? bytes.length ?? 0)
  }

  async function resolveCurrentUserId(composeResponse) {
    const id = composeResponse?.userProfile?.userId ?? composeResponse?.userId
    if (typeof id === 'string' && id !== '') return id
    try {
      const info = await userInfo()
      return str(info?.resourceVOModel?.userID ?? info?.resourceVOModel?.userId ?? info?.userProfile?.userId)
    } catch {
      return ''
    }
  }

  function composeHasSenderEmail(composeResponse, options) {
    if (typeof options.from === 'string' && options.from.trim() !== '') return true
    const user = composeResponse?.userProfile
    if (isObject(user) && (typeof user.emailAddr === 'string' && user.emailAddr !== '' || typeof user.email === 'string' && user.email !== '')) return true
    const commonFrom = composeResponse?.domainModel?.common?.from
    if (typeof commonFrom === 'string' && commonFrom.includes('@')) return true
    if (isObject(commonFrom) && typeof commonFrom.email === 'string' && commonFrom.email !== '') return true
    const resource = composeResponse?.resourceVOModel
    if (isObject(resource) && typeof resource.email === 'string' && resource.email !== '') return true
    const policy = composeResponse?.viewModel?.mailPolicy
    if (isObject(policy)) {
      if (Array.isArray(policy.usingDomains) && policy.usingDomains.some(item => isObject(item) && typeof item.address === 'string' && item.address.includes('@'))) return true
      if (typeof policy.defaultUseSendEmail === 'string' && policy.defaultUseSendEmail.includes('@')) return true
      if (typeof policy.senderEmailAddress === 'string' && policy.senderEmailAddress.includes('@')) return true
    }
    return false
  }

  async function ensureComposeSender(composeResponse, options) {
    if (composeHasSenderEmail(composeResponse, options)) return composeResponse
    try {
      const info = await userInfo()
      const resource = isObject(info?.resourceVOModel) ? info.resourceVOModel : isObject(info?.resource) ? info.resource : info
      return { ...composeResponse, resourceVOModel: resource }
    } catch {
      return composeResponse
    }
  }

  async function uploadAllAttachments(attachments, userId) {
    const uploaded = []
    if (!Array.isArray(attachments)) return uploaded
    for (const item of attachments) {
      if (typeof item === 'string') {
        uploaded.push(await uploadAttachment({ path: item, userId }))
      } else if (isObject(item)) {
        uploaded.push(await uploadAttachment({ ...item, userId }))
      }
    }
    return uploaded
  }

  function normalizeComposeOptions(composeResponse, composeOptions = {}) {
    return { ...composeOptions, query: composeOptions.query, userId: composeResponse?.userProfile?.userId }
  }

  async function composeMail(composeParams = {}) {
    const query = { composeType: str(composeParams.composeType, 'ETC') }
    if (composeParams.folderId !== undefined) query.folderID = composeParams.folderId
    if (composeParams.mailSeq !== undefined) query.mailSeq = composeParams.mailSeq
    for (const key of ['replyYN', 'rcptOptionList', 'reduceTitlePrefix', 'reduceTitlePrefixType', 'orginBodyEnable', 'orginAttachFileRE', 'recipientAttach', 'recipientText']) {
      if (composeParams[key] !== undefined) query[key] = composeParams[key]
    }
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailCompose, { query, body: {}, label: 'mails/editor/compose' })
    return isObject(raw) ? raw : {}
  }

  async function sendPrepared(composeParams, options, endpoint) {
    const composeResponse = await composeMail(composeParams)
    const withSender = await ensureComposeSender(composeResponse, options)
    const userId = await resolveCurrentUserId(withSender)
    const uploaded = await uploadAllAttachments(options.attachments, userId)
    const payload = buildSendPayload(withSender, {
      ...options,
      userId,
      query: { ...(isObject(options.query) ? options.query : {}), userId },
      sendType: endpoint === MAIL_ENDPOINTS.mailDraftSave ? 'SAVE' : 'SEND'
    }, uploaded)
    const raw = await callJson('POST', endpoint, { body: payload, label: endpoint })
    return { ok: true, response: raw, payload, compose: withSender, uploaded }
  }

  async function sendMail(options = {}) {
    return await sendPrepared({ composeType: 'ETC' }, options, MAIL_ENDPOINTS.mailSend)
  }

  async function replyMail(options = {}) {
    const folderId = await resolveFolderId(options.folder ?? options.folderId ?? FOLDER.INBOX)
    const mailSeq = num(options.mailSeq ?? options.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('回复邮件需要提供原始邮件的 folderID 与 mailSeq。')
    const original = await readMail({ folderId, mailSeq, markdown: false })
    const replyOptions = { ...options }
    if (replyOptions.to === undefined && replyOptions.cc === undefined && replyOptions.bcc === undefined) {
      const meEmail = str(options.myEmail ?? '').toLowerCase()
      const all = []
      if (original.from?.email) all.push(original.from.email)
      if (options.replyAll === true) {
        for (const item of original.to ?? []) if (item.email) all.push(item.email)
        for (const item of original.cc ?? []) if (item.email) all.push(item.email)
      }
      const unique = []
      const seen = new Set()
      for (const email of all) {
        const key = email.toLowerCase()
        if (key === meEmail || seen.has(key)) continue
        seen.add(key)
        unique.push(email)
      }
      replyOptions.to = unique.join(',')
    }
    if (replyOptions.subject === undefined) {
      const subject = original.subject ?? ''
      replyOptions.subject = /^re:\s*/i.test(subject) ? subject : `Re: ${subject}`
    }
    return await sendPrepared({
      composeType: 'REPLY',
      folderId,
      mailSeq,
      replyYN: true,
      rcptOptionList: options.replyAll === true ? 'RCPT_SENDER,RCPT_TO,RCPT_CC' : 'RCPT_SENDER'
    }, replyOptions, MAIL_ENDPOINTS.mailReplySend)
  }

  async function forwardMail(options = {}) {
    const folderId = await resolveFolderId(options.folder ?? options.folderId ?? FOLDER.INBOX)
    const mailSeq = num(options.mailSeq ?? options.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('转发邮件需要提供原始邮件的 folderID 与 mailSeq。')
    if (options.to === undefined || String(options.to).trim() === '') throw new KnoxApiError('转发邮件需要提供收件人 --to。')
    const original = await readMail({ folderId, mailSeq, markdown: false })
    const forwardOptions = { ...options }
    if (forwardOptions.subject === undefined) {
      const subject = original.subject ?? ''
      forwardOptions.subject = /^fwd?:\s*/i.test(subject) ? subject : `Fwd: ${subject}`
    }
    return await sendPrepared({
      composeType: 'FORWARD',
      folderId,
      mailSeq
    }, forwardOptions, MAIL_ENDPOINTS.mailForwardSend)
  }

  async function saveDraft(options = {}) {
    const params = { composeType: 'ETC' }
    if (options.draftSeq !== undefined) {
      params.composeType = 'DRAFT'
      params.folderId = FOLDER.DRAFTS
      params.mailSeq = options.draftSeq
    }
    const result = await sendPrepared(params, options, MAIL_ENDPOINTS.mailDraftSave)
    const response = result.response
    return {
      ...result,
      draft: isObject(response)
        ? { folderId: num(response.folderID ?? response.folderId ?? FOLDER.DRAFTS), mailSeq: num(response.mailSeq ?? response.seq), draftYN: response.draftYN }
        : null
    }
  }

  function normalizeIds(ids) {
    if (!Array.isArray(ids) || ids.length === 0) throw new KnoxApiError('缺少邮件标识列表。')
    const list = ids.map(item => {
      if (typeof item === 'string') {
        const index = item.lastIndexOf(':')
        if (index <= 0) return undefined
        return { folderID: num(item.slice(0, index), NaN), mailSeq: num(item.slice(index + 1), NaN) }
      }
      if (!isObject(item)) return undefined
      return { folderID: num(item.folderId ?? item.folderID, NaN), mailSeq: num(item.mailSeq ?? item.seq, NaN) }
    }).filter(item => item !== undefined && Number.isFinite(item.folderID) && Number.isFinite(item.mailSeq))
    if (list.length !== ids.length) throw new KnoxApiError('邮件标识格式不正确，应为 folderID:mailSeq 或 { folderId, mailSeq }。', { upstreamCode: 'INVALID_MAIL_ID' })
    return list
  }

  async function moveOrCopy(ids, targetFolder, copy) {
    const toFolderID = await resolveFolderId(targetFolder)
    const list = normalizeIds(ids)
    const query = { toFolderID }
    if (toFolderID >= 100) query.isMyFolder = true
    const raw = await callJson('POST', copy ? MAIL_ENDPOINTS.mailCopy : MAIL_ENDPOINTS.mailMove, {
      query,
      body: list,
      label: copy ? 'mails/keys/copy' : 'mails/keys/move'
    })
    return { ok: true, response: raw, moved: list.length, toFolderId: toFolderID }
  }

  async function moveMails(ids, targetFolder) {
    return await moveOrCopy(ids, targetFolder, false)
  }

  async function copyMails(ids, targetFolder) {
    return await moveOrCopy(ids, targetFolder, true)
  }

  async function deleteMails(ids, deleteOptions = {}) {
    const list = normalizeIds(ids)
    const endpoint = deleteOptions.permanent === true ? MAIL_ENDPOINTS.mailDelete : MAIL_ENDPOINTS.mailRemove
    const raw = await callJson('POST', endpoint, { body: list, label: endpoint })
    return { ok: true, response: raw, deleted: list.length, permanent: deleteOptions.permanent === true }
  }

  async function restoreMails(ids, restoreOptions = {}) {
    const list = normalizeIds(ids)
    const sourceFolderId = await resolveFolderId(restoreOptions.sourceFolder ?? restoreOptions.folder ?? FOLDER.TRASH)
    const toFolderId = await resolveFolderId(restoreOptions.toFolder ?? FOLDER.INBOX)
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailRestore, {
      query: { folderID: sourceFolderId, toFolderID: toFolderId },
      body: list,
      label: 'mails/restore'
    })
    return { ok: true, response: raw, restored: list.length, toFolderId }
  }

  async function flagMails(ids, flagOptions = {}) {
    const list = normalizeIds(ids)
    const flagCode = str(flagOptions.flagCode ?? flagOptions.code, 'IMPORTANT')
    const flagOn = flagOptions.flagOn !== undefined ? flagOptions.flagOn === true : true
    const query = { flagCode, flagOn }
    if (flagOptions.form) query.form = flagOptions.form
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailFlag, { query, body: list, label: 'mails/flag/update' })
    return { ok: true, response: raw, flagCode, flagOn, count: list.length }
  }

  async function markRead(ids, read = true, markOptions = {}) {
    return await flagMails(ids, { flagCode: 'OPEN', flagOn: read, form: markOptions.form })
  }

  async function flagImportant(ids, flagged = true) {
    return await flagMails(ids, { flagCode: 'IMPORTANT', flagOn: flagged })
  }

  async function spamMails(ids, spamOptions = {}) {
    const list = normalizeIds(ids)
    const withFrom = []
    for (const item of list) {
      let fromAddress = typeof spamOptions.fromAddress === 'string' ? spamOptions.fromAddress : undefined
      if (fromAddress === undefined) {
        try {
          const detail = await readMail({ folderId: item.folderID, mailSeq: item.mailSeq })
          fromAddress = detail.fromAddress || detail.from?.email || ''
        } catch {
          fromAddress = ''
        }
      }
      withFrom.push({ ...item, fromAddress })
    }
    const raw = await callJson('POST', MAIL_ENDPOINTS.mailSpam, {
      query: { reportSpam: spamOptions.report === true },
      body: withFrom,
      label: 'mails/spam'
    })
    return { ok: true, response: raw, blocked: withFrom.length }
  }

  async function spamAndDelete(ids) {
    const list = normalizeIds(ids)
    const raw = await callJson('POST', MAIL_ENDPOINTS.spamRemove, { body: list, label: 'mails/spam/remove' })
    return { ok: true, response: raw, count: list.length }
  }

  async function pinMails(ids, value = true) {
    const list = normalizeIds(ids)
    const results = []
    for (const item of list) {
      results.push(await callJson('POST', MAIL_ENDPOINTS.mailPin, {
        query: { folderID: item.folderID, mailSeq: item.mailSeq, value: value === true ? 'Y' : 'N' },
        body: {},
        label: 'pin/update'
      }))
    }
    return { ok: true, response: results, count: list.length }
  }

  async function createFolder(folderOptions = {}) {
    const name = str(folderOptions.name).trim()
    if (name === '') throw new KnoxApiError('文件夹名称不能为空。')
    const parentID = await resolveFolderId(folderOptions.parent ?? 0)
    const raw = await callJson('POST', MAIL_ENDPOINTS.folderCreate, {
      query: { folderName: name, parentID },
      body: {},
      label: 'folders/create'
    })
    return { ok: true, response: raw }
  }

  async function renameFolder(folderOptions = {}) {
    const folderID = await resolveFolderId(folderOptions.folder ?? folderOptions.folderId)
    const name = str(folderOptions.name).trim()
    if (name === '') throw new KnoxApiError('新的文件夹名称不能为空。')
    const raw = await callJson('POST', MAIL_ENDPOINTS.folderRename, {
      query: { folderID, folderName: name },
      body: {},
      label: 'folders/rename'
    })
    return { ok: true, response: raw }
  }

  async function removeFolder(folderOptions = {}) {
    const folderID = await resolveFolderId(folderOptions.folder ?? folderOptions.folderId)
    const raw = await callJson('POST', MAIL_ENDPOINTS.folderRemove, {
      query: { folderID },
      body: {},
      label: 'folders/remove'
    })
    return { ok: true, response: raw }
  }

  async function folderSize(folderOptions = {}) {
    const folderID = await resolveFolderId(folderOptions.folder ?? folderOptions.folderId ?? FOLDER.INBOX)
    return await callJson('POST', MAIL_ENDPOINTS.folderSize, {
      query: { folderID, includeSubFolder: folderOptions.includeSubFolders !== false },
      body: {},
      label: 'folders/size'
    })
  }

  async function unreadList(folderOptions = {}) {
    const folderID = await resolveFolderId(folderOptions.folder ?? folderOptions.folderId ?? FOLDER.INBOX)
    const raw = await callJson('GET', MAIL_ENDPOINTS.unreadList, {
      query: { folderID },
      label: 'mails/unread/list'
    })
    return { folderId: folderID, items: raw }
  }

  async function llmSummary(summaryOptions = {}) {
    const folderId = await resolveFolderId(summaryOptions.folder ?? summaryOptions.folderId ?? FOLDER.INBOX)
    const mailSeq = num(summaryOptions.mailSeq ?? summaryOptions.seq, NaN)
    if (!Number.isFinite(mailSeq)) throw new KnoxApiError('生成摘要需要提供 folderID 与 mailSeq。')
    const raw = await callJson('POST', MAIL_ENDPOINTS.llmSummary, {
      body: {
        folderID: folderId,
        mailSeq,
        lengthType: str(summaryOptions.lengthType, 'short'),
        llmType: str(summaryOptions.llmType, 'local')
      },
      label: 'mails/llm/summary'
    })
    return raw
  }

  async function userInfo() {
    return await callJson('POST', MAIL_ENDPOINTS.userInfo, { body: {}, label: 'menu/userInfoJson' })
  }

  return {
    origin,
    baseUrl,
    request: rawRequest,
    userInfo,
    resolveFolderId,
    listFolders,
    listMails,
    searchMails,
    readMail,
    readMailOrigin,
    readMailHeaders,
    downloadMessage: downloadMessageDownload,
    downloadAttachment,
    uploadAttachment,
    composeMail,
    sendMail,
    replyMail,
    forwardMail,
    saveDraft,
    moveMails,
    copyMails,
    deleteMails,
    restoreMails,
    flagMails,
    markRead,
    flagImportant,
    spamMails,
    spamAndDelete,
    pinMails,
    createFolder,
    renameFolder,
    removeFolder,
    folderSize,
    unreadList,
    llmSummary
  }
}

export function normalizeUserInfoPayload(payload) {
  const info = isObject(payload) ? payload : {}
  const resource = isObject(info.resourceVOModel) ? info.resourceVOModel : isObject(info.resource) ? info.resource : {}
  const profile = isObject(info.userProfile) ? info.userProfile : {}
  const nested = isObject(info.userInfo) ? (isObject(info.userInfo.info) ? info.userInfo.info : info.userInfo) : {}
  const email = str(
    resource.email ?? resource.emailAddr ?? resource.userEmail ??
    profile.emailAddr ?? profile.email ??
    nested.emailAddr ?? nested.email ?? nested.mailAddr ??
    info.emailAddr ?? info.email
  )
  const userId = str(resource.userID ?? resource.userId ?? profile.userId ?? nested.userId ?? nested.userID)
  const name = str(
    resource.userName ?? resource.userNm ?? resource.name ??
    profile.userName ?? profile.userNm ?? profile.name ??
    nested.userName ?? nested.userNm ?? nested.name ?? nested.fnm
  )
  const locale = str(resource.locale ?? resource.localeStr ?? nested.locale)
  return {
    email,
    userId,
    name,
    locale,
    compId: str(resource.compID ?? resource.companyId ?? ''),
    resource
  }
}

export { DEFAULT_PROFILE_RELATIVE }
