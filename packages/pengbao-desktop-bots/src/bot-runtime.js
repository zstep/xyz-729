export class BotRpcError extends Error {
  constructor(code = 'bot/error', message = '', status = 0) {
    super(typeof message === 'string' && message !== '' ? message : String(code ?? 'bot/error'))
    this.name = 'BotRpcError'
    this.code = typeof code === 'string' && code !== '' ? code : 'bot/error'
    this.status = typeof status === 'number' && Number.isFinite(status) ? status : 0
  }
}

export function createBotRuntime({ fetchImpl = globalThis.fetch, baseUrl = '/api/bot' } = {}) {
  async function call(endpoint, payload = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new BotRpcError('bot/error', 'fetch is unavailable', 0)
    }
    const response = await fetchImpl(baseUrl, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint, payload })
    })
    let body
    try {
      body = await response?.json?.()
    } catch {
      body = undefined
    }
    if (response?.ok !== true || body === null || typeof body !== 'object' || body.ok !== true) {
      const failure = body !== null && typeof body === 'object' && body.error !== null && typeof body.error === 'object'
        ? body.error
        : {}
      throw new BotRpcError(
        typeof failure.code === 'string' && failure.code !== '' ? failure.code : 'bot/error',
        typeof failure.message === 'string' ? failure.message : '',
        typeof response?.status === 'number' ? response.status : 0
      )
    }
    return body.value
  }

  return {
    hello() {
      return call('hello', {})
    },
    state({ avatars = 'ref' } = {}) {
      return call('state', { avatars })
    },
    models() {
      return call('models', {})
    },
    presets() {
      return call('presets', {})
    },
    efforts(ref) {
      return call('efforts', { ref })
    },
    createBot(payload) {
      return call('create-bot', payload ?? {})
    },
    updateBot(id, patch) {
      return call('update-bot', { ...(patch ?? {}), id })
    },
    deleteBot(id) {
      return call('delete-bot', { id })
    },
    exportTemplate(botId, defaults = {}) {
      const options = defaults !== null && typeof defaults === 'object' ? defaults : {}
      return call('bot-template-export', {
        botId,
        packageId: options.packageId,
        version: options.version,
        ...options
      })
    },
    importTemplate(payload) {
      return call('bot-template-import', payload ?? {})
    },
    linkSession({ botId, sessionId, makeCurrent } = {}) {
      return call('bot-link-session', {
        botId,
        sessionId,
        ...(makeCurrent === undefined ? {} : { makeCurrent: Boolean(makeCurrent) })
      })
    },
    answerApproval({ id, choice } = {}) {
      return call('approval-answer', { id, choice })
    },
    avatar(botId) {
      return call('avatar', { botId })
    },
    skillsList(botId) {
      return call('bot-skills-list', { botId })
    },
    skillRead(botId, name) {
      return call('bot-skill-read', { botId, name })
    },
    skillSave(botId, skill) {
      const input = skill !== null && typeof skill === 'object' ? skill : {}
      return call('bot-skill-save', {
        botId,
        name: input.name,
        description: input.description,
        content: input.content
      })
    },
    skillDelete(botId, name) {
      return call('bot-skill-delete', { botId, name })
    },
    skillImport(botId, bundle) {
      return call('bot-skill-import', { botId, bundle })
    },
    skillExport(botId, name) {
      return call('bot-skill-export', { botId, name })
    },
    skillDisable(botId, name) {
      return call('bot-skill-disable', { botId, name })
    },
    skillEnable(botId, name) {
      return call('bot-skill-enable', { botId, name })
    },
    skillsConsent(botId) {
      return call('bot-skills-consent', { botId })
    },
    chat(botId, cursor) {
      return call('chat', {
        botId,
        ...(cursor === undefined ? {} : { cursor })
      })
    }
  }
}