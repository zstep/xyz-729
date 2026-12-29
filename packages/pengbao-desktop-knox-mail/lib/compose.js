const EMAIL_SPLIT = /[,;]+/
const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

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

export function escapeHtml(value) {
  return str(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Convert plain text to a minimal HTML body matching the compose editor's MIME content. */
export function textToHtml(text) {
  const escaped = escapeHtml(text)
  return `<div style="font-family: sans-serif; font-size: 14px;">${escaped.replace(/\r\n|\r|\n/g, '<br>')}</div>`
}

/** Parse one or more recipient strings (comma/semicolon separated, optional "Name <email>"). */
export function parseAddressList(value) {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(EMAIL_SPLIT) : []
  const out = []
  for (const raw of items) {
    if (typeof raw !== 'string') continue
    for (const piece of raw.split(EMAIL_SPLIT)) {
      const trimmed = piece.trim()
      if (trimmed === '') continue
      const angle = /^(.+?)\s*<([^<>]+)>$/.exec(trimmed)
      const email = (angle ? angle[2] : trimmed).trim()
      const displayName = (angle ? angle[1] : '').trim() || email
      if (!EMAIL_PATTERN.test(email)) {
        const error = new Error(`邮箱地址格式不正确：${trimmed}`)
        error.code = 'KNOX_INVALID_ADDRESS'
        throw error
      }
      out.push({ email, displayName })
    }
  }
  return out
}

function recipientOf(address, type) {
  return {
    email: address.email,
    recipientType: type,
    bdivCd: address.bdivCd ?? '',
    requireLangDetect: address.requireLangDetect === true,
    directKeyin: address.directKeyin !== false,
    rcvrName: address.rcvrName || address.displayName || address.email.split('@')[0],
    displayName: address.displayName || address.email
  }
}

function mapRecipients(value) {
  const out = []
  if (!Array.isArray(value)) return out
  for (const entry of value) {
    if (!isObject(entry)) continue
    const email = str(entry.email ?? entry.emailAddr ?? entry.address).trim()
    if (email === '') continue
    const rawType = entry.recipientType ?? entry.type?.mail ?? entry.mailType ?? 'TO'
    const type = String(rawType).toUpperCase()
    if (!['TO', 'CC', 'BCC'].includes(type)) continue
    const displayName = str(entry.displayName ?? entry.rcvrName ?? entry.name ?? entry.fnm, email)
    out.push(recipientOf({
      email,
      displayName,
      rcvrName: entry.rcvrName ?? entry.fnm ?? displayName,
      bdivCd: entry.bdivCd,
      requireLangDetect: entry.requireLangDetect === true,
      directKeyin: entry.directKeyin
    }, type))
  }
  return out
}

/** Build the recipient array sent to /mails/send, /mails/reply/send and /mails/forward/send. */
export function buildRecipients(options, composeResponse) {
  const hasOverride = options.to !== undefined || options.cc !== undefined || options.bcc !== undefined
  if (!hasOverride) {
    const existing = mapRecipients(composeResponse?.domainModel?.recipients)
    return existing
  }
  const to = parseAddressList(options.to).map(item => recipientOf(item, 'TO'))
  const cc = parseAddressList(options.cc).map(item => recipientOf(item, 'CC'))
  const bcc = parseAddressList(options.bcc).map(item => recipientOf(item, 'BCC'))
  return [...to, ...cc, ...bcc]
}

function normalizeExistingAttachments(composeResponse) {
  const list = composeResponse?.domainModel?.attachments
  if (!Array.isArray(list)) return []
  const out = []
  for (let i = 0; i < list.length; i++) {
    const item = list[i]
    if (!isObject(item)) continue
    const filePath = str(item.savName ?? item.path ?? item.filePath)
    const fileName = str(item.fileName ?? item.name ?? item.fileNm)
    if (filePath === '' && fileName === '') continue
    out.push({
      filePath,
      fileName,
      index: i,
      fileSize: num(item.size ?? item.fileSize),
      attachType: str(item.attachType),
      pathEcpt: str(item.pathEcpt)
    })
  }
  return out
}

function uploadToAttachPayload(item, index) {
  return {
    filePath: str(item.filePath ?? item.savName ?? item.path),
    fileName: str(item.fileName ?? item.name ?? item.fileNm),
    index,
    fileSize: num(item.fileSize ?? item.size),
    attachType: str(item.attachType),
    pathEcpt: str(item.pathEcpt)
  }
}

function senderEmailOf(composeResponse, options) {
  if (typeof options.from === 'string' && options.from.trim() !== '') return options.from.trim()
  const user = composeResponse?.userProfile
  if (isObject(user) && typeof user.emailAddr === 'string' && user.emailAddr !== '') return user.emailAddr
  if (isObject(user) && typeof user.email === 'string' && user.email !== '') return user.email
  const commonFrom = composeResponse?.domainModel?.common?.from
  if (typeof commonFrom === 'string' && commonFrom.includes('@')) return commonFrom
  if (isObject(commonFrom) && typeof commonFrom.email === 'string') return commonFrom.email
  const resource = composeResponse?.resourceVOModel
  if (isObject(resource) && typeof resource.email === 'string') return resource.email
  const policy = composeResponse?.viewModel?.mailPolicy
  if (isObject(policy)) {
    const domains = Array.isArray(policy.usingDomains) ? policy.usingDomains : []
    const preferred = domains.find(item => isObject(item) && item.type === 'MAIN_ADDRESS' && typeof item.address === 'string' && item.address.includes('@'))
      ?? domains.find(item => isObject(item) && typeof item.address === 'string' && item.address.includes('@'))
    if (preferred) return preferred.address
    if (typeof policy.defaultUseSendEmail === 'string' && policy.defaultUseSendEmail.includes('@')) return policy.defaultUseSendEmail
    if (typeof policy.senderEmailAddress === 'string' && policy.senderEmailAddress.includes('@')) return policy.senderEmailAddress
  }
  return ''
}

/**
 * Reconstruct the flat send/draft payload used by the Knox Portal compose app
 * (formapp's yvt builder) from an /mails/editor/compose response and CLI/tool options.
 */
export function buildSendPayload(composeResponse, options = {}, uploadedAttachments = []) {
  const response = isObject(composeResponse) ? composeResponse : {}
  const dm = isObject(response.domainModel) ? response.domainModel : {}
  const mail = isObject(dm.mail) ? dm.mail : {}
  const common = isObject(dm.common) ? dm.common : {}
  const userProfile = isObject(response.userProfile) ? response.userProfile : {}
  const query = isObject(options.query) ? options.query : {}

  const html = options.html === true
  const fallbackHtml = str(dm.contents?.contents ?? '')
  const rawBody = options.body !== undefined ? str(options.body) : fallbackHtml
  const contentText = options.body === undefined ? rawBody : html ? rawBody : textToHtml(rawBody)
  const recipients = buildRecipients(options, response)

  const fromEmail = senderEmailOf(response, options)
  const userId = str(userProfile.userId ?? response.userId ?? query.userId ?? options.userId)
  const from = {
    email: fromEmail,
    ...(userId === '' ? {} : { userID: userId, sendrIndiVal: `${userId}<${fromEmail}>` }),
    ...(typeof userProfile.dcomp === 'string' && userProfile.dcomp !== '' ? { dcomp: userProfile.dcomp } : {})
  }

  const attachs = []
  for (const existing of normalizeExistingAttachments(response)) {
    attachs.push(uploadToAttachPayload(existing, attachs.length))
  }
  for (const uploaded of uploadedAttachments) {
    attachs.push(uploadToAttachPayload(uploaded, attachs.length))
  }

  const subject = options.subject !== undefined
    ? str(options.subject)
    : str(common.subject)

  const payload = {
    priority: options.priority !== undefined ? str(options.priority, '3') : '3',
    docSecuType: str(options.docSecuType ?? mail.docSecuType ?? 'PERSONAL'),
    demandReply: options.demandReply === true,
    senderEngExprYN: false,
    openAlert: false,
    openAlertTargets: [],
    deleteSecurityPhrase: false,
    cpgsPassed: false,
    originalFolderID: num(mail.originalFolderID),
    originalMailSeq: num(mail.originalMailSeq),
    preMailSeq: num(mail.preMailSeq),
    processCode: str(mail.processCode, 'NONE'),
    preFolderID: num(mail.preFolderID),
    contentText,
    contentType: 'MIME',
    individualMail: options.individualMail === true,
    priorityChecked: false,
    isConfidentialExtMail: false,
    from,
    requireLangDetect: false,
    attachs,
    subject: subject === '' && options.sendType === 'SAVE' ? '(No Subject)' : subject,
    recipients,
    nonEncMail: false,
    disabledMailOption: {
      disabledConfidential: false,
      disabledConfidential_Strict: false
    },
    approvalList: []
  }

  if (typeof common.fromModule === 'string' && common.fromModule !== '') payload.fromModule = common.fromModule
  if (num(mail.topMailID) !== 0) payload.topMailID = num(mail.topMailID)
  if (num(mail.originalMessageID) !== 0) payload.originalMessageID = num(mail.originalMessageID)
  if (typeof options.mailTypeCode === 'string' && options.mailTypeCode !== '') payload.mailTypeCode = options.mailTypeCode

  return payload
}
