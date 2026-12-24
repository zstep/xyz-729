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
    createRoom({ members, name, admin, mode, notice, greet } = {}) {
      return call('create-room', {
        members,
        ...(name ? { name } : {}),
        ...(admin ? { admin } : {}),
        ...(mode ? { mode } : {}),
        ...(notice ? { notice } : {}),
        ...(greet === false ? {} : { greet: true })
      })
    },
    updateRoom({ id, ...patch } = {}) {
      return call('update-room', { ...patch, id })
    },
    deleteRoom(id) {
      return call('delete-room', { id })
    },
    stopRoomWork(roomId) {
      return call('stop-room-work', { roomId })
    },
    stopMemberWork({ roomId, botId } = {}) {
      return call('stop-member-work', { roomId, botId })
    },
    memoryView({ roomId } = {}) {
      return call('memory-view', { roomId })
    },
    memoryAdd({ roomId, text, topic } = {}) {
      return call('memory-add', {
        roomId,
        text,
        ...(topic ? { topic } : {})
      })
    },
    memoryForget({ roomId, text, topic } = {}) {
      return call('memory-forget', {
        roomId,
        text,
        ...(topic ? { topic } : {})
      })
    },
    memoryAsk({ roomId, text } = {}) {
      return call('memory-ask', { roomId, text })
    },
    taskNote({ roomId, id, text } = {}) {
      return call('task-note', { roomId, id, text })
    },
    taskCancel({ roomId, id } = {}) {
      return call('task-cancel', { roomId, id })
    },
    roomTodo({ roomId, action, id, done } = {}) {
      return call('room-todo', {
        roomId,
        ...(action ? { action } : {}),
        ...(id ? { id } : {}),
        ...(typeof done === 'boolean' ? { done } : {})
      })
    },
    goalDraft({ roomId, text } = {}) {
      return call('goal-draft', { roomId, text })
    },
    goalControl({ roomId, goalId, action, stopWork } = {}) {
      return call('goal-control', {
        roomId,
        goalId,
        action,
        ...(stopWork === true ? { stopWork: true } : {})
      })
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
    answerQuestion({ sessionId, questionId, answer } = {}) {
      return call('answer-question', { sessionId, questionId, answer })
    },
    viewReply({ sessionId, viewId, action, values } = {}) {
      return call('view-reply', {
        sessionId,
        viewId,
        action,
        values: values === undefined || values === null ? {} : values
      })
    },
    answerView({ sessionId, viewId, action, values } = {}) {
      return call('view-reply', {
        sessionId,
        viewId,
        action,
        values: values === undefined || values === null ? {} : values
      })
    },
    works(query = {}) {
      return call('pengbao-works', query ?? {})
    },
    workDetail(id) {
      return call('pengbao-work-detail', { id })
    },
    cancelWork({ id, reason } = {}) {
      return call('cancel-work', {
        id,
        ...(typeof reason === 'string' && reason !== '' ? { reason } : {})
      })
    },
    resumeWork({ id } = {}) {
      return call('resume-work', { id })
    },
    abandonWork({ id } = {}) {
      return call('abandon-work', { id })
    },
    stopChat({ botId } = {}) {
      return call('stop-chat', { botId })
    },
    send({ sessionId, text, requestId, images, files } = {}) {
      return call('send', {
        sessionId,
        text,
        ...(requestId ? { requestId } : {}),
        ...(Array.isArray(images) && images.length ? { images } : {}),
        ...(Array.isArray(files) && files.length ? { files } : {})
      })
    },
    roomChat({ roomId, cursor } = {}) {
      return call('room-chat', {
        roomId,
        ...(cursor !== undefined && cursor !== null ? { cursor } : {})
      })
    },
    dismissBlocked(items) {
      return call('dismiss-blocked', { items })
    },
    resumeRoomPause(roomId) {
      return call('resume-room-pause', { roomId })
    },
    dismissQuestion(sessionId) {
      return call('dismiss-question', { sessionId })
    },
    dismissView(sessionId) {
      return call('dismiss-view', { sessionId })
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
    },
    async connectors() {
      try {
        return await call('connectors', {})
      } catch (failure) {
        // Older hosts embed the same connector view in `state`; fall back to it
        // when the dedicated endpoint is not registered.
        if (failure instanceof BotRpcError && failure.code === 'bot/not-found') {
          const state = await call('state', { avatars: 'ref' })
          const connectors = state !== null && typeof state === 'object' ? state.connectors : undefined
          if (connectors !== null && typeof connectors === 'object') {
            return {
              connectors: Array.isArray(connectors.connectors) ? connectors.connectors : [],
              mail: connectors.mail ?? { accounts: [] }
            }
          }
          return { connectors: [], mail: { accounts: [] } }
        }
        throw failure
      }
    },
    connectorConnect(id, input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('connector-connect', { ...options, id })
    },
    connectorClient(id, input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('connector-client', {
        id,
        clientId: options.clientId,
        ...(options.clientSecret === undefined ? {} : { clientSecret: options.clientSecret })
      })
    },
    connectorSignInCode(id, input) {
      return call('connector-sign-in-code', { id, input })
    },
    connectorCancel(id) {
      return call('connector-cancel', { id })
    },
    connectorDisconnect(id) {
      return call('connector-disconnect', { id })
    },
    connectorRetry(id) {
      return call('connector-retry', { id })
    },
    connectorSet(id, patch) {
      const options = patch !== null && typeof patch === 'object' ? patch : {}
      return call('connector-set', { ...options, id })
    },
    connectorAdd(payload) {
      return call('connector-add', payload ?? {})
    },
    connectorRemove(id) {
      return call('connector-remove', { id })
    },
    connectorRequestCancel(requestId) {
      return call('connector-request-cancel', { requestId })
    },
    secretSet(input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('secret-set', {
        requestId: options.requestId,
        value: options.value,
        ...(options.scope === undefined ? {} : { scope: options.scope })
      })
    },
    secretCancel(requestId) {
      return call('secret-cancel', { requestId })
    },
    schedules() {
      return call('schedules', {})
    },
    scheduleEnable() {
      return call('schedule-enable', {})
    },
    scheduleCreate(input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('schedule-create', {
        target: options.target,
        title: options.title,
        prompt: options.prompt,
        when: options.when
      })
    },
    schedulePause(input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('schedule-pause', {
        id: options.id,
        sessionId: options.sessionId,
        active: options.active === true
      })
    },
    scheduleDelete(input = {}) {
      const options = input !== null && typeof input === 'object' ? input : {}
      return call('schedule-delete', { id: options.id, sessionId: options.sessionId })
    },
    templateTasks(botId) {
      return call('bot-template-tasks', { botId })
    },
    templateTaskEnable(botId, key) {
      return call('bot-template-task-enable', { botId, key })
    },
    templateTaskDisable(botId, key) {
      return call('bot-template-task-disable', { botId, key })
    },
    templateTaskDelete(botId, key) {
      return call('bot-template-task-delete', { botId, key })
    },
    jobList(sessionId) {
      return call('job-list', { sessionId })
    },
    jobRead(sessionId, jobId, from) {
      return call('job-read', {
        sessionId,
        jobId,
        ...(from === undefined ? {} : { from })
      })
    },
    jobKill(sessionId, jobId) {
      return call('job-kill', { sessionId, jobId })
    },
    browserStatus() {
      return call('pengbao-browser-status', {})
    },
    phoneSet(patch) {
      return call('phone-set', patch)
    },
    phonePair() {
      return call('phone-pair', {})
    },
    phonePairCancel() {
      return call('phone-pair-cancel', {})
    },
    phoneRemove({ id } = {}) {
      return call('phone-remove', { id })
    },
    phoneProbe() {
      return call('phone-probe', {})
    },
    phoneTest(server) {
      return call('phone-test', server === undefined ? {} : { server })
    }
  }
}