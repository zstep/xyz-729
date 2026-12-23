export const LOCALE_NS = 'pengbao-desktop-bots'

export const dictionaries = {
  zh: {
    'nav.bots': 'Bot',
    'nav.market': 'Bot 市场',
    'common.loading': '正在加载…',
    'common.retry': '重试',
    'common.cancel': '取消',
    'common.close': '关闭',
    'common.confirm': '确认',
    'common.save': '保存',
    'common.delete': '删除',
    'common.refresh': '刷新',
    'common.selected': '已选择 {count} 项',
    'home.title': '我的 Bot',
    'home.subtitle': '管理你的 Bot、查看工作状态，或从市场添加新的 Bot。',
    'home.newBot': '新建 Bot',
    'home.market': 'Bot 市场',
    'home.comingSoon': '该功能将在后续版本提供。',
    'home.myBots': '我的 Bot',
    'home.myBotsEmpty': '还没有 Bot，点击「新建 Bot」开始。',
    'home.loadFailed': 'Bot 列表加载失败。',
    'home.enterpriseBots': '来自企业的 Bot',
    'home.emptyEnterprise': '企业暂未发布 Bot。',
    'home.teamBots': '团队分享的 Bot',
    'home.emptyTeam': '团队暂未分享 Bot。',
    'home.catalogFailed': 'Bot 市场目录加载失败。',
    'home.created': '已创建',
    'home.view': '查看',
    'home.create': '创建',
    'home.publisherLabel': '发布者：{owner}',
    'home.versionLabel': 'v{version}',
    'home.skillsLabel': '{count} 个技能',
    'home.connectorsLabel': '{count} 个连接器',
    'home.history': '历史对话',
    'home.historyPlaceholder': '历史对话将在后续版本显示。',
    'home.tempChat': '临时对话',
    'home.tempHint': '开启一段不属于任何 Bot 的临时对话，聊天记录留在历史中。',
    'home.open': '打开对话',
    'home.settings': '设置',
    'home.share': '分享',
    'home.handleApproval': '处理审批',
    'home.mainBadge': '主理',
    'home.marketVersion': '市场版 v{version}',
    'home.lastAt': '最近活跃：{time}',
    'home.marketPlaceholder': 'Bot 市场页面将在后续版本提供。',
    'status.running': '工作中',
    'status.runningDetail': '工作中 · {detail}',
    'status.approval': '等你审批',
    'status.idle': '空闲',
    'guide.title': '把最近的对话归给鹏宝',
    'guide.description': '鹏宝可以接着你最近的对话继续工作。勾选要归属的对话，或让它们留在历史中。',
    'guide.assign': '归到鹏宝',
    'guide.dismiss': '不用了，留在历史',
    'guide.selectLabel': '选择对话「{title}」',
    'guide.none': '最近没有可归属的对话。',
    'guide.partialError': '有 {count} 条对话未能归到鹏宝：{message}',
    'guide.noMain': '尚未创建主理 Bot，暂时无法归属。',
    'guide.working': '正在归属…',
    'approval.title': '待处理审批',
    'approval.allow': '允许一次',
    'approval.always': '总是允许',
    'approval.reject': '拒绝',
    'approval.toolLabel': '工具：{tool}',
    'approval.reasonLabel': '原因：{reason}',
    'approval.refusedAlways': '该请求不支持总是允许',
    'approval.unknownBot': '未知 Bot',
    'sidebar.tempChat': '临时对话',
    'sidebar.history': '历史对话',
    'sidebar.workspaces': '工作区',
    'sidebar.today': '今天',
    'sidebar.yesterday': '昨天',
    'sidebar.week': '近 7 天',
    'sidebar.earlier': '更早',
    'sidebar.empty': '还没有对话，点击上方「临时对话」开始一段新对话。',
    'sidebar.searchEmpty': '没有找到匹配的对话。',
    'sidebar.createFromSession': '用这条对话创建 Bot',
    'sidebar.linkToBot': '并入某个 Bot',
    'history.title': '历史对话',
    'history.search': '搜索历史对话',
    'history.searchPlaceholder': '搜索对话内容…',
    'history.searchEmpty': '没有找到匹配的对话。',
    'history.searchError': '搜索失败，请稍后重试。',
    'history.searchMore': '结果较多，仅显示前 {count} 条，请输入更精确的关键词。',
    'history.empty': '还没有历史对话。',
    'history.untitled': '未命名对话',
    'history.open': '打开',
    'history.createFromSession': '用这条对话创建 Bot',
    'history.linkToBot': '并入某个 Bot',
    'history.createTitle': '用这条对话创建 Bot',
    'history.linkTitle': '并入某个 Bot',
    'history.name': '名称',
    'history.role': '角色',
    'history.instructions': '指令',
    'history.submit': '确定',
    'history.busy': '处理中…',
    'history.linked': '已并入 {name}',
    'history.noBots': '还没有可并入的 Bot，请先创建一个 Bot。',
    'history.cancel': '取消',
    'error.invalid': '请求无效，请重试。',
    'error.notFound': '没有找到对应的内容。',
    'error.stale': '内容已更新，请再试一次。',
    'error.refused': '该操作未被允许。',
    'error.desktopTooOld': '此 Bot 需要更新版本的鹏宝 AI 桌面端。',
    'error.relogin': '请重新登录鹏宝账号后再试。',
    'error.forbidden': '你没有权限执行此操作。',
    'error.tooLarge': '内容过大，无法上传。',
    'error.unavailable': '服务暂时不可用，请稍后重试。',
    'error.failed': '操作未完成，请重试。'
  },
  en: {
    'nav.bots': 'Bots',
    'nav.market': 'Bot Market',
    'common.loading': 'Loading…',
    'common.retry': 'Retry',
    'common.cancel': 'Cancel',
    'common.close': 'Close',
    'common.confirm': 'Confirm',
    'common.save': 'Save',
    'common.delete': 'Delete',
    'common.refresh': 'Refresh',
    'common.selected': '{count} selected',
    'home.title': 'My Bots',
    'home.subtitle': 'Manage your Bots, check what they are doing, and add new ones from the market.',
    'home.newBot': 'New Bot',
    'home.market': 'Bot Market',
    'home.comingSoon': 'This feature will be available in a later version.',
    'home.myBots': 'My Bots',
    'home.myBotsEmpty': 'No Bots yet. Click "New Bot" to get started.',
    'home.loadFailed': 'Could not load your Bots.',
    'home.enterpriseBots': 'Bots from your organization',
    'home.emptyEnterprise': 'Your organization has not published any Bots.',
    'home.teamBots': 'Bots shared by your team',
    'home.emptyTeam': 'No Bots have been shared by your team yet.',
    'home.catalogFailed': 'Could not load the Bot catalog.',
    'home.created': 'Created',
    'home.view': 'View',
    'home.create': 'Create',
    'home.publisherLabel': 'By {owner}',
    'home.versionLabel': 'v{version}',
    'home.skillsLabel': '{count} skills',
    'home.connectorsLabel': '{count} connectors',
    'home.history': 'Conversation history',
    'home.historyPlaceholder': 'Conversation history will appear in a later version.',
    'home.tempChat': 'Temporary chat',
    'home.tempHint': 'Start a temporary conversation that is not linked to any Bot; it stays in History.',
    'home.open': 'Open chat',
    'home.settings': 'Settings',
    'home.share': 'Share',
    'home.handleApproval': 'Handle approvals',
    'home.mainBadge': 'Main',
    'home.marketVersion': 'Market v{version}',
    'home.lastAt': 'Last active: {time}',
    'home.marketPlaceholder': 'The Bot Market page will be available in a later version.',
    'status.running': 'Working',
    'status.runningDetail': 'Working · {detail}',
    'status.approval': 'Awaiting your approval',
    'status.idle': 'Idle',
    'guide.title': 'Bring recent chats to Pengbao',
    'guide.description': 'Pengbao can continue from your recent conversations. Select the ones to link, or leave them in History.',
    'guide.assign': 'Assign to Pengbao',
    'guide.dismiss': 'No thanks, keep in History',
    'guide.selectLabel': 'Select conversation "{title}"',
    'guide.none': 'No recent conversations to assign.',
    'guide.partialError': '{count} conversations could not be assigned to Pengbao: {message}',
    'guide.noMain': 'No main Bot is available yet, so nothing can be assigned.',
    'guide.working': 'Assigning…',
    'approval.title': 'Pending approvals',
    'approval.allow': 'Allow once',
    'approval.always': 'Always allow',
    'approval.reject': 'Reject',
    'approval.toolLabel': 'Tool: {tool}',
    'approval.reasonLabel': 'Reason: {reason}',
    'approval.refusedAlways': 'This request cannot be always allowed',
    'approval.unknownBot': 'Unknown Bot',
    'sidebar.tempChat': 'Temporary chat',
    'sidebar.history': 'Conversation history',
    'sidebar.workspaces': 'Workspaces',
    'sidebar.today': 'Today',
    'sidebar.yesterday': 'Yesterday',
    'sidebar.week': 'Last 7 days',
    'sidebar.earlier': 'Earlier',
    'sidebar.empty': 'No conversations yet. Click "Temporary chat" above to start one.',
    'sidebar.searchEmpty': 'No matching conversations.',
    'sidebar.createFromSession': 'Create Bot from this chat',
    'sidebar.linkToBot': 'Add to a Bot',
    'history.title': 'Conversation history',
    'history.search': 'Search conversations',
    'history.searchPlaceholder': 'Search conversation content…',
    'history.searchEmpty': 'No matching conversations.',
    'history.searchError': 'Search failed. Please try again.',
    'history.searchMore': 'Too many results; showing the first {count}. Enter a more specific query.',
    'history.empty': 'No conversations in history yet.',
    'history.untitled': 'Untitled conversation',
    'history.open': 'Open',
    'history.createFromSession': 'Create Bot from this chat',
    'history.linkToBot': 'Add to a Bot',
    'history.createTitle': 'Create Bot from this chat',
    'history.linkTitle': 'Add to a Bot',
    'history.name': 'Name',
    'history.role': 'Role',
    'history.instructions': 'Instructions',
    'history.submit': 'Confirm',
    'history.busy': 'Working…',
    'history.linked': 'Added to {name}',
    'history.noBots': 'No Bots available to add this chat to. Create a Bot first.',
    'history.cancel': 'Cancel',
    'error.invalid': 'The request is invalid. Please retry.',
    'error.notFound': 'The requested item was not found.',
    'error.stale': 'The content has changed. Please try again.',
    'error.refused': 'This action is not allowed.',
    'error.desktopTooOld': 'This Bot requires a newer version of Pengbao AI Desktop.',
    'error.relogin': 'Sign in to your Pengbao account again and retry.',
    'error.forbidden': 'You do not have permission to do this.',
    'error.tooLarge': 'The content is too large to upload.',
    'error.unavailable': 'The service is temporarily unavailable. Please retry later.',
    'error.failed': 'The operation did not complete. Please retry.'
  }
}

const RPC_CODE_KEYS = {
  'bot/invalid': 'error.invalid',
  'bot/not-found': 'error.notFound',
  'bot/stale': 'error.stale',
  'bot/refused': 'error.refused',
  'bot/desktop-too-old': 'error.desktopTooOld'
}

const STATUS_KEYS = {
  401: 'error.relogin',
  403: 'error.forbidden',
  404: 'error.notFound',
  413: 'error.tooLarge',
  502: 'error.unavailable',
  503: 'error.unavailable'
}

function interpolate(message, params) {
  if (params === undefined || params === null) return message
  return message.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match
    const value = params[name]
    return value === undefined || value === null ? match : String(value)
  })
}

export function resolveMessage(active, key, params) {
  const language = /^zh/i.test(String(active ?? '')) ? 'zh' : 'en'
  const table = dictionaries[language] ?? dictionaries.en
  const template = typeof table[key] === 'string'
    ? table[key]
    : typeof dictionaries.en[key] === 'string'
      ? dictionaries.en[key]
      : key
  return interpolate(template, params)
}

function translate(t, key) {
  if (typeof t === 'function') return t(key)
  return resolveMessage('en', key)
}

export function errorMessage(t, error) {
  if (error !== null && typeof error === 'object') {
    const code = typeof error.code === 'string' ? error.code : undefined
    if (code !== undefined && Object.prototype.hasOwnProperty.call(RPC_CODE_KEYS, code)) {
      return translate(t, RPC_CODE_KEYS[code])
    }
    if (error.name !== 'BotRpcError' && typeof error.status === 'number') {
      const status = error.status
      if (status === 409) {
        const serverText = typeof error.serverError === 'string' && error.serverError.trim() !== ''
          ? error.serverError
          : typeof error.error === 'string' && error.error.trim() !== ''
            ? error.error
            : typeof error.message === 'string' && error.message.trim() !== ''
              ? error.message
              : ''
        return serverText || translate(t, 'error.failed')
      }
      if (Object.prototype.hasOwnProperty.call(STATUS_KEYS, status)) {
        return translate(t, STATUS_KEYS[status])
      }
    }
  }
  return translate(t, 'error.failed')
}