export const KNOX_MAIL_LOCALE_NS = 'pengbao-desktop-knox-mail'

export const dictionaries = {
  zh: {
    sectionTitle: 'Knox Mail',
    sectionDesc: 'Knox Mail 通过独立浏览器配置连接 Samsung Knox Portal 邮箱，为对话提供文件夹、列表、搜索、读取、附件与发信工具。',
    pluginSwitchTitle: '启用 Knox Mail 工具',
    pluginSwitchLabel: 'Knox Mail 宿主插件开关',
    pluginSwitchDesc: '关闭后，下次启动不会注册任何 Knox Mail 工具，也不会检查登录状态；设置页保持可见，可随时重新开启。',
    pluginEnabled: '已开启',
    pluginDisabled: '已关闭',
    pluginStatusLoading: '正在读取开关状态…',
    pluginStatusSaving: '正在保存开关状态…',
    pluginRestartRequired: '开关已保存，重启后生效。',
    pluginDisabledHint: 'Knox Mail 已关闭：重启后不注册任何 Knox Mail 工具，也不再检查登录状态。重新开启并重启后恢复。',
    loading: '正在检查登录状态…',
    loggedIn: '已登录',
    loggedOut: '未登录',
    account: '当前账号',
    displayName: '姓名',
    profilePath: '独立浏览器配置目录',
    checkedAt: '状态检查时间',
    loginButton: '打开登录窗口',
    loggingIn: '等待登录完成…',
    refreshButton: '刷新状态',
    loginHint: '点击后会打开独立的有头浏览器窗口并访问 https://www.samsung.net/，请在该页面完成三星 SSO 登录（含二次验证），检测到登录成功后窗口会自动关闭并保存配置。',
    loginProgressHint: '请在弹出的浏览器窗口（https://www.samsung.net/）完成公司 SSO 与二次验证；登录成功后窗口会自动关闭。',
    securityNote: '安全提示：Knox Mail 只在独立的浏览器配置目录中保存会话，不会读取或复制你日常 Edge/Chrome 的 Cookie。使用的是公司内部非公开接口，可能随系统更新而变化，请遵守公司信息安全与合规要求。',
    toolsTitle: '可用工具',
    toolsList: 'list_folders · list_mails · search_mails · read_mail · list_attachments · download_attachment · send_mail · reply_mail · forward_mail · draft_mail · move_mail · copy_mail · delete_mail · mark_read · flag_mail · spam_mail',
    writeApprovalNote: '发送、回复、转发、保存草稿、移动、复制、删除、标记已读/未读、加旗标和垃圾邮件等写操作会请求你的确认；只读工具可直接调用。',
    notLoggedInHint: '尚未登录 Knox Mail 或登录已失效，请点击“打开登录窗口”并在 https://www.samsung.net/ 完成公司 SSO 登录。',
    errorGeneric: '操作失败，请稍后重试。',
    resultEmailUnknown: '（未返回邮箱地址）'
  },
  en: {
    sectionTitle: 'Knox Mail',
    sectionDesc: 'Knox Mail connects Samsung Knox Portal mail through an isolated browser profile and exposes folder, list, search, read, attachment and sending tools to conversations.',
    pluginSwitchTitle: 'Enable Knox Mail tools',
    pluginSwitchLabel: 'Knox Mail host plugin switch',
    pluginSwitchDesc: 'When off, the next launch registers no Knox Mail tools and checks no sign-in status; this settings page stays available to switch it back on.',
    pluginEnabled: 'Enabled',
    pluginDisabled: 'Disabled',
    pluginStatusLoading: 'Reading switch state…',
    pluginStatusSaving: 'Saving switch state…',
    pluginRestartRequired: 'Saved. Restart to apply.',
    pluginDisabledHint: 'Knox Mail is off: after restart no Knox Mail tools are registered and no sign-in status is checked. Turn it on and restart to restore.',
    loading: 'Checking sign-in status…',
    loggedIn: 'Signed in',
    loggedOut: 'Signed out',
    account: 'Account',
    displayName: 'Name',
    profilePath: 'Isolated browser profile',
    checkedAt: 'Status checked at',
    loginButton: 'Open sign-in window',
    loggingIn: 'Waiting for sign-in…',
    refreshButton: 'Refresh status',
    loginHint: 'A headed browser window opens on an isolated profile at https://www.samsung.net/. Complete Samsung SSO (including 2FA) on that page; once sign-in is detected the window closes and the profile is saved.',
    loginProgressHint: 'Complete Samsung SSO and 2FA at https://www.samsung.net/ in the browser window. It closes automatically once sign-in succeeds.',
    securityNote: 'Security: Knox Mail keeps its session only in an isolated browser profile and never reads or copies cookies from your everyday Edge/Chrome. It uses internal, non-public company APIs that may change; follow company security and compliance rules.',
    toolsTitle: 'Available tools',
    toolsList: 'list_folders · list_mails · search_mails · read_mail · list_attachments · download_attachment · send_mail · reply_mail · forward_mail · draft_mail · move_mail · copy_mail · delete_mail · mark_read · flag_mail · spam_mail',
    writeApprovalNote: 'Send, reply, forward, draft, move, copy, delete, mark read/unread, flag and spam actions ask for your approval; read-only tools run directly.',
    notLoggedInHint: 'Not signed in to Knox Mail or the session expired. Click “Open sign-in window” and complete Samsung SSO at https://www.samsung.net/.',
    errorGeneric: 'The operation failed. Try again.',
    resultEmailUnknown: '(no email address returned)'
  }
}

export function localeTag(locale) {
  try {
    const snapshot = typeof locale?.getSnapshot === 'function' ? locale.getSnapshot() : locale
    if (typeof snapshot === 'string') return snapshot
    if (snapshot && typeof snapshot === 'object' && typeof snapshot.active === 'string') return snapshot.active
  } catch {
    // Fall back to the document language.
  }
  try {
    return typeof document !== 'undefined' ? document.documentElement.lang || '' : ''
  } catch {
    return ''
  }
}

export function knoxMailMessage(tag, key, params) {
  const language = String(tag || '').trim().toLowerCase().startsWith('zh') ? 'zh' : 'en'
  const dictionary = dictionaries[language]
  let message = dictionary?.[key] ?? dictionaries.zh[key] ?? key
  if (params && typeof params === 'object') {
    for (const [name, value] of Object.entries(params)) {
      message = message.split(`{${name}}`).join(String(value))
    }
  }
  return message
}
