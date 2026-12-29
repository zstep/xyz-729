export const KNOX_ORIGIN = 'https://kor3.samsung.net'
export const KNOX_MAILAPP_URL = `${KNOX_ORIGIN}/mailapp/`
/**
 * The Samsung account SSO entry point. The mailapp SPA renders blank until the
 * shared Samsung SSO session cookie exists, so interactive login must start at
 * www.samsung.net rather than at the mailapp URL.
 */
export const KNOX_LOGIN_URL = 'https://www.samsung.net/'
/** HttpOnly Samsung SSO token cookie written after visiting the login entry. */
export const KNOX_SSO_COOKIE = 'EP6_UTOKEN'
export const KNOX_SSO_HANDSHAKE_TIMEOUT_MS = 15_000
export const KNOX_SSO_HANDSHAKE_POLL_MS = 200
export const KNOX_API_PREFIX = '/mail/rest/v1'
export const KNOX_API_BASE = `${KNOX_ORIGIN}${KNOX_API_PREFIX}`
export const KNOX_ATTACH_UPLOAD_PATH = '/mail/attach/servlet/fileUpload'
export const KNOX_ATTACH_PATH = `${KNOX_ORIGIN}${KNOX_ATTACH_UPLOAD_PATH}`

/** System folder ids used by the Knox Portal mail backend. */
export const FOLDER = Object.freeze({
  INBOX: 1,
  SENT: 2,
  DRAFTS: 3,
  SPAM: 4,
  TRASH: 5,
  MY_FOLDER: 7,
  SNOOZE: 8
})

export const FOLDER_ALIASES = Object.freeze({
  inbox: FOLDER.INBOX,
  sent: FOLDER.SENT,
  sentmail: FOLDER.SENT,
  sentitems: FOLDER.SENT,
  drafts: FOLDER.DRAFTS,
  draft: FOLDER.DRAFTS,
  spam: FOLDER.SPAM,
  junk: FOLDER.SPAM,
  trash: FOLDER.TRASH,
  deleted: FOLDER.TRASH,
  snooze: FOLDER.SNOOZE
})

export const MAIL_ENDPOINTS = Object.freeze({
  userInfo: '/menu/userInfoJson',
  folders: '/folders/list',
  configFolders: '/config/folders/read',
  folderRead: '/folders/read',
  folderSize: '/folders/size',
  folderCreate: '/folders/create',
  folderRename: '/folders/rename',
  folderRemove: '/folders/remove',
  mailList: '/mails/list',
  filterSearch: '/filters/search',
  mailSearch: (type) => `/mails/${encodeURIComponent(type)}/search`,
  mailKeyinSearch: '/mails/keyin/search',
  mailRead: '/mails/read',
  mailOriginRead: '/mails/origin/read',
  mailHeadersRead: '/mails/headers/read',
  mailDownload: (type) => `/mails/${encodeURIComponent(type)}/download`,
  mailCompose: '/mails/editor/compose',
  mailSend: '/mails/send',
  mailReplySend: '/mails/reply/send',
  mailForwardSend: '/mails/forward/send',
  mailDraftSave: '/mails/draft/save',
  mailDelete: '/mails/delete',
  mailRemove: '/mails/remove',
  mailRestore: '/mails/restore',
  mailMove: '/mails/keys/move',
  mailCopy: '/mails/keys/copy',
  mailFlag: '/mails/flag/update',
  mailSpam: '/mails/spam',
  spamRemove: '/mails/spam/remove',
  mailPin: '/pin/update',
  unreadList: '/mails/unread/list',
  recentList: '/mails/recent/list',
  relatedList: '/mails/related/list',
  recipientList: '/mails/recipient/list',
  llmSummary: '/mails/llm/summary',
  serverTime: '/time/server'
})

export const DEFAULT_TIMEOUT_MS = 60_000
export const DEFAULT_UPLOAD_TIMEOUT_MS = 180_000
export const DEFAULT_LOGIN_TIMEOUT_MS = 300_000
export const DEFAULT_PROFILE_RELATIVE = ['.pengbao', 'knox-mail', 'profile']
