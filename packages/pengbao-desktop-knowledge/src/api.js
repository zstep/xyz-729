export class KnowledgeClientError extends Error {
  constructor(message, status) {
    super(typeof message === 'string' && message !== '' ? message : '知识库请求失败，请稍后重试。')
    this.name = 'KnowledgeClientError'
    this.status = typeof status === 'number' ? status : undefined
  }
}

function bridgeRequest() {
  const bridge = typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.knowledge
  if (!bridge || typeof bridge.request !== 'function') return null
  return bridge.request
}

export function createKnowledgeApi() {
  async function request(action, payload) {
    const invoke = bridgeRequest()
    if (invoke === null) throw new KnowledgeClientError('当前环境不支持知识库服务。')
    let response
    try {
      response = await invoke(action, payload ?? {})
    } catch (error) {
      throw new KnowledgeClientError(error instanceof Error ? error.message : '知识库请求失败，请稍后重试。')
    }
    if (!response || response.ok !== true) {
      throw new KnowledgeClientError(response?.error, response?.status)
    }
    return response.result
  }

  return {
    async listSpaces(params = {}) {
      const result = await request('spaces.list', params)
      return Array.isArray(result?.spaces) ? result.spaces : []
    },
    async createSpace(payload) {
      const result = await request('spaces.create', payload)
      return result?.space
    },
    async updateSpace(spaceId, payload) {
      const result = await request('spaces.update', { spaceId, ...payload })
      return result?.space
    },
    async listShares(spaceId) {
      const result = await request('spaces.shares.list', { spaceId })
      return Array.isArray(result?.shares) ? result.shares : []
    },
    async createShare(spaceId, payload) {
      const result = await request('spaces.shares.create', { spaceId, ...payload })
      return result?.share
    },
    async revokeShare(spaceId, shareId) {
      await request('spaces.shares.revoke', { spaceId, shareId })
    },
    async listItems(params = {}) {
      const result = await request('items.list', params)
      return result && typeof result === 'object' ? result : { items: [], total: 0 }
    },
    async getItem(itemId) {
      const result = await request('items.get', { itemId })
      return result?.item
    },
    async getRaw(itemId) {
      const result = await request('items.raw', { itemId })
      return result?.raw
    },
    async createItem(spaceId, payload) {
      const result = await request('items.create', { spaceId, ...payload })
      return result?.item
    },
    async uploadFile(spaceId, { filename, contentType, title, description, dataBase64 }) {
      const result = await request('items.upload', {
        spaceId,
        filename,
        contentType,
        title,
        description,
        dataBase64
      })
      return result?.item
    },
    async deleteItem(itemId) {
      await request('items.delete', { itemId })
    },
    async reindexItem(itemId) {
      const result = await request('items.reindex', { itemId })
      return result?.item
    },
    async search(payload) {
      return await request('search', payload)
    },
    async ask(payload) {
      return await request('ask', payload)
    },
    async save(payload) {
      const result = await request('save', payload)
      return result?.item
    },
    async listProjects() {
      const result = await request('projects.list', {})
      return Array.isArray(result?.projects) ? result.projects : []
    },
    async listTaskArtifacts(params = {}) {
      const result = await request('artifacts.list', params)
      if (!result || typeof result !== 'object') {
        return {
          tasks: [],
          artifacts: [],
          summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
          sync_available: false
        }
      }
      return {
        tasks: Array.isArray(result.tasks) ? result.tasks : [],
        artifacts: Array.isArray(result.artifacts) ? result.artifacts : [],
        summary: result.summary || { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
        sync_available: result.sync_available === true,
        ...(typeof result.source_error === 'string' ? { source_error: result.source_error } : {})
      }
    },
    async readTaskArtifact(artifactId) {
      const result = await request('artifacts.read', { artifactId })
      return result?.preview
    },
    async openTaskArtifact(artifactId) {
      return await request('artifacts.open', { artifactId })
    },
    async syncTaskArtifacts(artifactId) {
      const result = await request('artifacts.sync', artifactId ? { artifactId } : {})
      return result && typeof result === 'object' ? result : undefined
    },
    async updateTaskArtifactSharing(artifactId, payload = {}) {
      const result = await request('artifacts.share', {
        artifactId,
        visibility: payload.visibility || 'private',
        shares: Array.isArray(payload.shares) ? payload.shares : []
      })
      return result && typeof result === 'object' ? result : undefined
    }
  }
}

export function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    if (!file || typeof FileReader === 'undefined') {
      reject(new KnowledgeClientError('无法读取所选文件。'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new KnowledgeClientError('无法读取所选文件。'))
    reader.onload = () => {
      const value = typeof reader.result === 'string' ? reader.result : ''
      const comma = value.indexOf(',')
      resolve(comma >= 0 ? value.slice(comma + 1) : value)
    }
    reader.readAsDataURL(file)
  })
}
