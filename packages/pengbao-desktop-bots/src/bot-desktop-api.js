const BASE = '/api/desktop-bots'

export class BotsApiError extends Error {
  constructor(message, status, code) {
    if (typeof message === 'number') {
      const swappedStatus = message
      const swappedMessage = typeof status === 'string' ? status : ''
      super(swappedMessage)
      this.status = swappedStatus
      if (typeof code === 'string' && code !== '') this.code = code
    } else {
      super(typeof message === 'string' ? message : '')
      this.status = typeof status === 'number' && Number.isFinite(status) ? status : 0
      if (typeof code === 'string' && code !== '') this.code = code
    }
    this.name = 'BotsApiError'
  }
}

function buildUrl(path, query) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue
    params.append(key, String(value))
  }
  const search = params.toString()
  return `${BASE}${path}${search === '' ? '' : `?${search}`}`
}

export function createDesktopBotsApi({ fetchImpl = globalThis.fetch } = {}) {
  async function request(path, { method = 'GET', query, body } = {}) {
    if (typeof fetchImpl !== 'function') {
      throw new BotsApiError('', 0)
    }
    const init = {
      method,
      credentials: 'same-origin',
      cache: 'no-store'
    }
    if (body !== undefined) {
      init.headers = { 'content-type': 'application/json' }
      init.body = JSON.stringify(body)
    }
    const response = await fetchImpl(buildUrl(path, query), init)
    let payload = null
    let parsed = true
    try {
      if (typeof response?.text === 'function') {
        const text = await response.text()
        if (text !== '') payload = JSON.parse(text)
      } else if (typeof response?.json === 'function') {
        payload = await response.json()
      }
    } catch {
      parsed = false
      payload = null
    }
    if (response?.ok !== true) {
      const serverText = typeof payload?.error === 'string' && payload.error.trim() !== ''
        ? payload.error
        : typeof payload?.message === 'string' && payload.message.trim() !== ''
          ? payload.message
          : ''
      throw new BotsApiError(
        serverText,
        typeof response?.status === 'number' ? response.status : 0,
        typeof payload?.code === 'string' ? payload.code : undefined
      )
    }
    if (!parsed) {
      throw new BotsApiError('', 0)
    }
    return payload
  }

  return {
    health() {
      return request('/health')
    },
    catalog({ force = false, cache = false } = {}) {
      const query = force ? { force: '1' } : cache ? { cache: '1' } : undefined
      return request('/catalog', { query })
    },
    audience() {
      return request('/audience')
    },
    manage(scope = 'mine') {
      return request('/manage', { query: { scope: scope ?? 'mine' } })
    },
    versions(id) {
      return request('/versions', { query: { id } })
    },
    iconUrl(id, version) {
      return `${BASE}/icon?id=${encodeURIComponent(id)}&version=${encodeURIComponent(version ?? '')}`
    },
    download({ id, version } = {}) {
      return request('/download', {
        method: 'POST',
        body: { id, ...(version === undefined ? {} : { version }) }
      })
    },
    templates() {
      return request('/templates')
    },
    favorites() {
      return request('/favorites')
    },
    favorite(id, favorite) {
      return request('/favorite', { method: 'POST', body: { id, favorite } })
    },
    reviews(id) {
      return request('/reviews', { query: { id } })
    },
    submitReview({ id, rating, content } = {}) {
      return request('/review', { method: 'POST', body: { id, rating, content } })
    },
    setRecommendation({ id, recommended, rank, note } = {}) {
      return request('/recommendation', {
        method: 'POST',
        body: { id, recommended, ...(rank === undefined ? {} : { rank }), ...(note === undefined ? {} : { note }) }
      })
    },
    useBot(payload = {}) {
      return request('/use', { method: 'POST', body: payload })
    },
    cloudTemplates() {
      return request('/cloud-templates')
    },
    useTemplate(payload = {}) {
      return request('/use-template', { method: 'POST', body: payload })
    },
    workspaceInstalls(scope = 'all') {
      return request('/workspace/installs', { query: { scope } })
    },
    workspaceInstall(id) {
      return request('/workspace/install', { query: { id } })
    },
    updateWorkspaceInstall(id, patch) {
      return request('/workspace/install-update', { method: 'POST', body: { id, patch } })
    },
    workspaceUpdateCheck(id) {
      return request('/workspace/update-check', { query: { id } })
    },
    workspaceUpgrade({ id, acceptNewPermissions = false, fields } = {}) {
      return request('/workspace/upgrade', {
        method: 'POST',
        body: { id, acceptNewPermissions, ...(fields === undefined ? {} : { fields }) }
      })
    },
    workspaceDismissUpdate({ id, version } = {}) {
      return request('/workspace/dismiss-update', { method: 'POST', body: { id, version } })
    },
    workspaceStatus({ id, status, reason } = {}) {
      return request('/workspace/status', {
        method: 'POST',
        body: { id, status, ...(reason === undefined ? {} : { reason }) }
      })
    },
    workspaceGrants(id) {
      return request('/workspace/grants', { query: { id } })
    },
    workspaceGrant({ id, principalType, principalId, permission } = {}) {
      return request('/workspace/grant', { method: 'POST', body: { id, principalType, principalId, permission } })
    },
    workspaceGrantRemove({ id, grantId } = {}) {
      return request('/workspace/grant-remove', { method: 'POST', body: { id, grantId } })
    },
    workspaceTasks(id) {
      return request('/workspace/tasks', { query: { id } })
    },
    workspaceTaskRun({ taskId, input, idempotencyKey } = {}) {
      return request('/workspace/task-run', {
        method: 'POST',
        body: { taskId, ...(input === undefined ? {} : { input }), ...(idempotencyKey === undefined ? {} : { idempotencyKey }) }
      })
    },
    workspaceApprovals(status = 'pending') {
      return request('/workspace/approvals', { query: { status } })
    },
    workspaceApprovalDecision({ approvalId, decision, note } = {}) {
      return request('/workspace/approval-decision', {
        method: 'POST',
        body: { approvalId, decision, ...(note === undefined ? {} : { note }) }
      })
    },
    workspaceNotifications() {
      return request('/workspace/notifications')
    },
    workspaceMarkNotificationsRead(body = {}) {
      return request('/workspace/notification-read', { method: 'POST', body })
    },
    workspaceAdapters() {
      return request('/workspace/adapters')
    },
    rollback(botId) {
      return request('/rollback', { method: 'POST', body: { botId } })
    },
    publish({ template, meta } = {}) {
      return request('/publish', { method: 'POST', body: { template, meta } })
    },
    withdraw({ id, reason } = {}) {
      return request('/withdraw', {
        method: 'POST',
        body: { id, ...(reason === undefined ? {} : { reason }) }
      })
    },
    setStatus({ id, status, reason } = {}) {
      return request('/status', {
        method: 'POST',
        body: { id, status, ...(reason === undefined ? {} : { reason }) }
      })
    },
    deleteVersion({ id, version } = {}) {
      return request('/delete-version', { method: 'POST', body: { id, version } })
    },
    plugins() {
      return request('/plugins')
    },
    bindings() {
      return request('/bindings')
    },
    bindBot(botId, binding) {
      return request('/bindings', { method: 'POST', body: { botId, binding } })
    },
    unbindBot(botId) {
      return request('/bindings/unbind', { method: 'POST', body: { botId } })
    },
    runtimeConfig() {
      return request('/runtime-config')
    },
    setRuntimeConfig({ browser } = {}) {
      return request('/runtime-config', { method: 'POST', body: { browser } })
    }
  }
}