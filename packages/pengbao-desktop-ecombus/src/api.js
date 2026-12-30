/** Browser-side wrapper around the desktop ecombus binding IPC bridge. */

export class EcombusBindingClientError extends Error {
  constructor(message, status, code) {
    super(typeof message === 'string' && message !== '' ? message : 'ecombus 绑定请求失败，请稍后重试。')
    this.name = 'EcombusBindingClientError'
    this.status = typeof status === 'number' ? status : undefined
    this.code = typeof code === 'string' && code !== '' ? code : undefined
  }
}

function bridgeRequest() {
  const bridge = typeof window !== 'undefined' && window.dshDesktop && window.dshDesktop.ecombusBinding
  if (!bridge || typeof bridge.request !== 'function') return null
  return bridge.request
}

function text(value, max = 512) {
  if (typeof value !== 'string') return undefined
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  if (cleaned === '') return undefined
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned
}

function normalizeShop(entry) {
  if (typeof entry === 'string') {
    const id = text(entry)
    return id === undefined ? undefined : { id }
  }
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return undefined
  const id = text(entry.id)
  if (id === undefined) return undefined
  const name = text(entry.name)
  return name === undefined || name === id ? { id } : { id, name }
}

export function normalizeBindingResult(value) {
  const record = value && typeof value === 'object' && !Array.isArray(value) ? value : {}
  const rawShops = Array.isArray(record.shops) ? record.shops : []
  const shops = []
  const seen = new Set()
  for (const entry of rawShops) {
    const shop = normalizeShop(entry)
    if (!shop || seen.has(shop.id)) continue
    seen.add(shop.id)
    shops.push(shop)
    if (shops.length >= 200) break
  }
  const phase = record.phase === 'bound' || record.phase === 'expired' ? record.phase : 'unbound'
  const bound = record.bound === true && phase !== 'unbound'
  const ecombusUserId = text(record.ecombusUserId)
  const ecombusUsername = text(record.ecombusUsername)
  const orgId = text(record.orgId)
  const orgName = text(record.orgName)
  const updatedAt = text(record.updatedAt)
  const lastSyncedAt = text(record.lastSyncedAt)
  return {
    bound,
    phase: bound ? 'bound' : phase,
    status: text(record.status) ?? (bound ? 'bound' : phase === 'expired' ? 'expired' : 'unbound'),
    ...(ecombusUserId === undefined ? {} : { ecombusUserId }),
    ...(ecombusUsername === undefined ? {} : { ecombusUsername }),
    ...(orgId === undefined ? {} : { orgId }),
    ...(orgName === undefined ? {} : { orgName }),
    shops,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(lastSyncedAt === undefined ? {} : { lastSyncedAt })
  }
}

export function createEcombusBindingApi() {
  async function request(action, payload) {
    const invoke = bridgeRequest()
    if (invoke === null) throw new EcombusBindingClientError('当前环境不支持 ecombus 绑定服务。')
    let response
    try {
      response = await invoke(action, payload ?? {})
    } catch (error) {
      throw new EcombusBindingClientError(error instanceof Error ? error.message : 'ecombus 绑定请求失败，请稍后重试。')
    }
    if (!response || response.ok !== true) {
      throw new EcombusBindingClientError(response?.error, response?.status, response?.code)
    }
    return response.result
  }

  return {
    async getBinding() {
      return normalizeBindingResult(await request('binding.get', {}))
    },
    async bind(accessToken) {
      if (typeof accessToken !== 'string' || accessToken.trim() === '') {
        throw new EcombusBindingClientError('请填写 ecombus 访问令牌。')
      }
      return normalizeBindingResult(await request('binding.bind', { accessToken: accessToken.trim() }))
    },
    async login() {
      return normalizeBindingResult(await request('binding.login', {}))
    },
    async cancelLogin() {
      await request('binding.cancelLogin', {})
    },
    async refreshBinding() {
      return normalizeBindingResult(await request('binding.refresh', {}))
    },
    async unbind() {
      return normalizeBindingResult(await request('binding.unbind', {}))
    }
  }
}
