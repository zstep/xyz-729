function right(value, width) {
  const text = String(value ?? '')
  return text + ' '.repeat(Math.max(0, width - text.length))
}

export function formatFolders(folders) {
  if (!Array.isArray(folders) || folders.length === 0) return '（没有文件夹）'
  return folders
    .map(folder => {
      const indent = folder.parentId && folder.parentId !== 0 ? '  ' : ''
      const counts = folder.unreadCount > 0
        ? `${folder.unreadCount} 未读 / ${folder.totalCount} 封`
        : `${folder.totalCount} 封`
      return `${right(folder.id, 5)}  ${indent}${folder.name || '(未命名)'}  ${counts}`
    })
    .join('\n')
}

export function formatMailList(result) {
  const mails = Array.isArray(result.mails) ? result.mails : []
  const header = `共 ${result.totalCount ?? mails.length} 封，第 ${result.page ?? 1} 页，显示 ${mails.length} 封`
  if (mails.length === 0) return `${header}\n（没有邮件）`
  const lines = mails.map(mail => {
    const readMark = mail.read ? '已读' : '未读'
    const attachMark = mail.hasAttachments ? ' [附件]' : ''
    const flagMark = mail.flagged ? ' ★' : ''
    const from = mail.from?.email
      ? (mail.from.name ? `${mail.from.name} <${mail.from.email}>` : mail.from.email)
      : mail.from?.name || ''
    const date = mail.date ?? ''
    return `${right(mail.id, 12)}  ${readMark}  ${date}  ${from}${flagMark}${attachMark}\n              ${mail.subject || '(无主题)'}`
  })
  return `${header}\n${lines.join('\n')}`
}

export function formatAttachmentList(attachments) {
  if (!Array.isArray(attachments) || attachments.length === 0) return '（没有附件）'
  return attachments
    .map(item => `[${item.index}] ${item.fileName || '(未命名附件)'}  ${item.fileSize ?? 0} bytes${item.attachType ? `  (${item.attachType})` : ''}`)
    .join('\n')
}

export function formatMailDetail(mail, options = {}) {
  const lines = []
  lines.push(`主题: ${mail.subject || '(无主题)'}`)
  lines.push(`发件人: ${mail.from?.name ? `${mail.from.name} <${mail.from.email}>` : mail.from?.email || ''}`)
  if (Array.isArray(mail.to) && mail.to.length > 0) lines.push(`收件人: ${mail.to.map(item => item.email).join(', ')}`)
  if (Array.isArray(mail.cc) && mail.cc.length > 0) lines.push(`抄送: ${mail.cc.map(item => item.email).join(', ')}`)
  lines.push(`时间: ${mail.date ?? ''}`)
  lines.push(`标识: ${mail.id}  ${mail.read ? '已读' : '未读'}${mail.flagged ? ' ★' : ''}`)
  lines.push(`附件 (${Array.isArray(mail.attachments) ? mail.attachments.length : 0}):`)
  lines.push(formatAttachmentList(mail.attachments))
  lines.push('')
  if (options.html) {
    lines.push(mail.bodyHtml || mail.markdown || mail.bodyText || '')
  } else if (mail.markdown) {
    lines.push(mail.markdown)
  } else if (mail.bodyText) {
    lines.push(mail.bodyText)
  } else {
    lines.push(mail.bodyHtml || '')
  }
  return lines.join('\n')
}

export function formatAuthStatus(status) {
  if (status.loggedIn) {
    const who = status.email || ''
    const name = status.name && status.name !== status.email ? `（${status.name}）` : ''
    return `已登录 Samsung Knox Portal：${who}${name}\n独立浏览器配置目录：${status.profilePath}`
  }
  const lines = [`未登录 Samsung Knox Portal：${status.hint ?? status.reason ?? '请先登录'}`]
  if (status.profilePath) lines.push(`独立浏览器配置目录：${status.profilePath}`)
  return lines.join('\n')
}
