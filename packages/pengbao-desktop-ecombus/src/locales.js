/** ecombus connector copy. Both dictionaries carry the same keys. */

export const ECOMMBUS_LOCALE_NS = 'pengbao-desktop-ecombus'

export const dictionaries = {
  zh: {
    title: 'ecombus',
    description: '绑定你的 ecombus 账号，对话中的查询与操作将按你的 ecombus 权限执行。',
    statusLoading: '正在读取 ecombus 绑定状态…',
    statusConnected: '已授权',
    statusDisconnected: '未连接',
    statusExpired: '授权已失效',
    retry: '重试',
    loadFailed: '无法读取 ecombus 绑定状态，请稍后重试。',
    disconnectedHint: '尚未绑定 ecombus 账号。绑定后，对话中的查询与数据操作将按你在 ecombus 的权限生效。',
    expiredHint: 'ecombus 授权已失效，请重新连接并提交新的访问令牌。',
    connect: '连接 ecombus',
    connectTitle: '连接 ecombus',
    connectHint: '粘贴你的 ecombus 访问令牌（accessToken）。桌面端会将它提交到鹏宝数智服务完成绑定，不会保存在本机日志中。',
    tokenLabel: 'ecombus 访问令牌',
    tokenPlaceholder: '粘贴 ecombus accessToken',
    tokenRequired: '请填写 ecombus 访问令牌。',
    cancel: '取消',
    connecting: '正在连接…',
    connectAction: '连接',
    connectedNotice: 'ecombus 账号已绑定。',
    boundAccount: '绑定账号',
    boundUserId: 'ecombus 用户 ID',
    boundOrg: '所属组织',
    boundShops: '授权店铺范围',
    shopsEmpty: '服务端未返回店铺范围',
    updatedAt: '绑定时间',
    lastSyncedAt: '最近同步',
    refresh: '重新同步',
    refreshing: '正在同步…',
    refreshedNotice: '已重新同步 ecombus 绑定状态。',
    unbind: '解绑',
    unbindTitle: '解绑 ecombus？',
    unbindBody: '解绑后将无法再按你的 ecombus 权限查询数据，你可以随时重新连接。',
    unbindConfirm: '确认解绑',
    unbinding: '正在解绑…',
    unboundNotice: '已解绑 ecombus 账号。',
    bindFailed: '绑定失败，请检查访问令牌后重试。',
    refreshFailed: '同步失败，请稍后重试。',
    unbindFailed: '解绑失败，请稍后重试。',
    close: '关闭'
  },
  en: {
    title: 'ecombus',
    description: 'Bind your ecombus account so queries and actions in conversations use your ecombus permissions.',
    statusLoading: 'Reading the ecombus binding status…',
    statusConnected: 'Authorized',
    statusDisconnected: 'Not connected',
    statusExpired: 'Authorization expired',
    retry: 'Retry',
    loadFailed: 'Could not read the ecombus binding status. Try again later.',
    disconnectedHint: 'Your ecombus account is not bound yet. After binding, queries and data actions use your ecombus permissions.',
    expiredHint: 'The ecombus authorization expired. Connect again with a new access token.',
    connect: 'Connect ecombus',
    connectTitle: 'Connect ecombus',
    connectHint: 'Paste your ecombus access token. The desktop submits it to Pengbao Data to finish binding and never writes it to this computer\'s logs.',
    tokenLabel: 'ecombus access token',
    tokenPlaceholder: 'Paste the ecombus accessToken',
    tokenRequired: 'Enter the ecombus access token.',
    cancel: 'Cancel',
    connecting: 'Connecting…',
    connectAction: 'Connect',
    connectedNotice: 'The ecombus account is bound.',
    boundAccount: 'Bound account',
    boundUserId: 'ecombus user ID',
    boundOrg: 'Organization',
    boundShops: 'Authorized shops',
    shopsEmpty: 'The server returned no shop scope',
    updatedAt: 'Bound at',
    lastSyncedAt: 'Last synced',
    refresh: 'Resync',
    refreshing: 'Syncing…',
    refreshedNotice: 'Resynced the ecombus binding status.',
    unbind: 'Unbind',
    unbindTitle: 'Unbind ecombus?',
    unbindBody: 'After unbinding, queries no longer run with your ecombus permissions. You can connect again at any time.',
    unbindConfirm: 'Unbind',
    unbinding: 'Unbinding…',
    unboundNotice: 'The ecombus account is unbound.',
    bindFailed: 'Binding failed. Check the access token and try again.',
    refreshFailed: 'Sync failed. Try again later.',
    unbindFailed: 'Unbinding failed. Try again later.',
    close: 'Close'
  }
}

export function ecombusMessage(tag, key, params) {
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
