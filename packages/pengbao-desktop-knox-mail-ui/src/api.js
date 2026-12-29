export class KnoxMailBridgeError extends Error {
  constructor(message) {
    super(typeof message === 'string' && message !== '' ? message : 'Knox Mail 服务请求失败。')
    this.name = 'KnoxMailBridgeError'
  }
}

function bridgeRequest() {
  const bridge = typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.knoxMail
  if (!bridge || typeof bridge.request !== 'function') return null
  return bridge.request
}

export function createKnoxMailApi() {
  async function request(action, payload = {}) {
    const invoke = bridgeRequest()
    if (invoke === null) throw new KnoxMailBridgeError('当前环境不支持 Knox Mail 服务。')
    let response
    try {
      response = await invoke(action, payload)
    } catch (error) {
      throw new KnoxMailBridgeError(error instanceof Error ? error.message : 'Knox Mail 服务请求失败。')
    }
    if (!response || response.ok !== true) {
      throw new KnoxMailBridgeError(response?.error)
    }
    return response.result
  }

  return {
    status() {
      return request('status', {})
    },
    login() {
      return request('login', {})
    },
    pluginStatus() {
      return request('plugin-status', {})
    },
    setEnabled(enabled) {
      return request('set-enabled', { enabled: enabled === true })
    }
  }
}
