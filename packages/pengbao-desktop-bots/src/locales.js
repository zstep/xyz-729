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