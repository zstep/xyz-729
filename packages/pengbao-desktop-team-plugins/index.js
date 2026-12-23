import Schema from '@deepseek-ai/schemastery'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { CatalogError, createPluginCatalogReader } from './catalog.mjs'
import {
  MarketInstallError,
  createPluginInstallStore,
  fingerprintInstalledPlugin,
  resolvePluginInstallTarget
} from './market-install.mjs'
import { packInstalledPlugin, resolveInstalledPluginPackage } from './pack.mjs'
import { applyPluginShareDataToProfile, collectPluginShareData, normalizePluginShareData } from './plugin-share-data.mjs'

export const name = 'pengbao-desktop-team-plugins'
export const inject = ['connection']
export const Config = Schema.object({
  root: Schema.string().required(),
  catalogUrl: Schema.string(),
  marketBaseUrl: Schema.string(),
  marketToken: Schema.string()
})

const EXCLUDED_PUBLISH_PREFIXES = ['@deepseek-ai/', 'pengbao-desktop-']
const EXCLUDED_PUBLISH_NAMES = new Set(['dshmarket', 'dsh-ppt-composer', 'dsh-image-generation'])
const CATALOG_ID = /^pengbao\/[a-z0-9][a-z0-9._-]{0,99}$/
const MAX_PAYLOAD_BYTES = 24 * 1024 * 1024

async function readPayload(request) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > MAX_PAYLOAD_BYTES) throw new MarketInstallError('Request is too large.', 413)
  const reader = request.body?.getReader()
  if (!reader) throw new MarketInstallError('A JSON body is required.', 400)
  const chunks = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.length
      if (length > MAX_PAYLOAD_BYTES) {
        await reader.cancel()
        throw new MarketInstallError('Request is too large.', 413)
      }
      chunks.push(value)
    }
    try { return JSON.parse(Buffer.concat(chunks, length).toString('utf8')) }
    catch { throw new MarketInstallError('Invalid JSON body.', 400) }
  } finally { reader.releaseLock() }
}

function publishableName(name) {
  if (typeof name !== 'string' || !name) return false
  if (EXCLUDED_PUBLISH_NAMES.has(name)) return false
  if (EXCLUDED_PUBLISH_PREFIXES.some(prefix => name.startsWith(prefix))) return false
  return /^(?:@[a-z0-9][a-z0-9._-]{0,63}\/)?[a-z0-9][a-z0-9._-]{0,79}$/i.test(name)
}

function catalogReadOptions(request) {
  const params = new URL(request.url).searchParams
  for (const key of params.keys()) {
    if (key !== 'force' && key !== 'cache') throw new CatalogError('Unsupported team plugin catalog query.', 400)
  }
  const force = params.getAll('force')
  const cache = params.getAll('cache')
  if (cache.length) {
    if (cache.length !== 1 || cache[0] !== '1' || force.length) throw new CatalogError('Invalid team plugin catalog cache request.', 400)
    return { cachedOnly: true }
  }
  if (force.length === 0) return { force: false }
  if (force.length !== 1 || force[0] !== '1') throw new CatalogError('Invalid team plugin catalog refresh request.', 400)
  return { force: true }
}

export function createTeamPluginMarket(config, deps = {}) {
  const root = config.root
  const marketConfigured = typeof config.catalogUrl === 'string' && config.catalogUrl.trim() !== ''
  const marketBaseUrl = typeof config.marketBaseUrl === 'string' && config.marketBaseUrl.trim() !== ''
    ? (config.marketBaseUrl.endsWith('/') ? config.marketBaseUrl : `${config.marketBaseUrl}/`)
    : ''
  const marketToken = typeof config.marketToken === 'string' ? config.marketToken : ''
  const baseFetch = deps.fetch ?? globalThis.fetch
  const marketFetch = (url, options = {}) => {
    const target = typeof url === 'string' ? url : url instanceof URL ? url.href : String(url)
    const headers = new Headers(options.headers)
    if (marketToken && marketBaseUrl && target.startsWith(marketBaseUrl)) headers.set('authorization', `Bearer ${marketToken}`)
    return baseFetch(target, { ...options, headers })
  }
  const unavailable = () => { throw new CatalogError('Team plugin market catalog is not configured.', 503) }
  const readCatalog = createPluginCatalogReader({
    url: marketConfigured ? config.catalogUrl : 'disabled://team-plugins',
    fetch: marketConfigured ? marketFetch : unavailable,
    cachePath: join(root, 'plugin-catalog-cache.json'),
    cacheKey: marketToken ? 'pengbao-team-plugin-market' : undefined,
    onWarning: error => deps.onWarning?.(error)
  })
  const installs = createPluginInstallStore(root)
  const home = deps.home ?? (process.env.DSH_HOME || join(homedir(), '.dsh'))
  let pluginManager = deps.pluginManager
  let generationBackend = deps.generationBackend
  let disposed = false

  const requireMarket = () => {
    if (!marketConfigured || !marketBaseUrl) throw new MarketInstallError('团队插件市场尚未配置。', 503)
  }
  const requestUpstream = async (path, init = {}) => {
    requireMarket()
    let response
    try {
      response = await marketFetch(`${marketBaseUrl}${path}`, { redirect: 'error', credentials: 'omit', ...init })
    } catch (error) {
      deps.onWarning?.(error)
      throw new MarketInstallError('无法连接团队插件市场，请检查网络后重试。', 502)
    }
    let data = null
    try { data = await response.json() } catch { data = null }
    if (!response.ok) {
      const detail = typeof data?.detail === 'string' ? data.detail : typeof data?.error === 'string' ? data.error : ''
      throw new MarketInstallError(response.status === 401 ? '请重新登录鹏宝账号后再试。' : detail || '团队插件市场请求失败。', response.status >= 400 && response.status < 500 ? response.status : 502)
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new MarketInstallError('团队插件市场返回了无效响应。', 502)
    return data
  }

  const lifecycleResponse = async (result, extra = {}) => {
    if (!result || !['applied', 'restart-required', 'overridden', 'failed', 'cancelled'].includes(result.application)) {
      throw new MarketInstallError('Plugin Manager returned no lifecycle outcome.', 502)
    }
    const failed = result.application === 'failed' || result.application === 'cancelled'
    const pendingRestart = failed ? await generationBackend?.readRestartStatus?.().catch(error => {
      deps.onWarning?.(error)
      return undefined
    }) : undefined
    const restartRequired = result.application === 'restart-required' || pendingRestart?.restartRequired === true
    const diagnostic = typeof result.error?.diagnostic === 'string' ? result.error.diagnostic.trim() : ''
    const message = typeof result.error?.message === 'string' ? result.error.message.trim() : ''
    const failureText = diagnostic || message || 'Plugin operation did not complete.'
    return Response.json({
      ...extra,
      result,
      application: result.application,
      restartRequired,
      ...(pendingRestart?.restartRequired ? { restartPackages: pendingRestart.packages } : {}),
      reloadRequired: false,
      actionRequired: restartRequired ? 'restart' : 'none',
      ...(result.restartReason ? { restartReason: result.restartReason } : {}),
      ...(failed ? { error: failureText.slice(0, 400), code: result.error?.code || result.application } : {})
    }, { status: failed ? 409 : 200, headers: { 'cache-control': 'no-store' } })
  }

  const failure = (error, fallback) => {
    const known = error instanceof MarketInstallError || error instanceof CatalogError
    return Response.json({
      error: known ? error.message : fallback,
      ...(error instanceof MarketInstallError && error.code ? { code: error.code, params: error.params } : {})
    }, {
      status: known ? error.status : 500,
      headers: { 'cache-control': 'no-store' }
    })
  }

  const handlers = {
    async catalog(request) {
      try {
        const options = catalogReadOptions(request)
        const result = marketConfigured ? await readCatalog(options) : { catalog: null, stale: false }
        return Response.json(result, { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, 'Could not read the team plugin catalog.') }
    },
    async audience() {
      try {
        return Response.json(await requestUpstream('audience'), { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, '无法读取可授权的范围。') }
    },
    async users(request) {
      try {
        requireMarket()
        const params = new URL(request.url).searchParams
        const query = (params.get('query') ?? '').trim()
        const rawLimit = Number(params.get('limit'))
        const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(50, rawLimit) : 20
        const search = new URLSearchParams({ limit: String(limit) })
        if (query !== '') search.set('query', query)
        return Response.json(await requestUpstream(`users?${search.toString()}`), { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, '无法搜索用户。') }
    },
    async published() {
      try {
        const data = await requestUpstream('manage')
        return Response.json({ plugins: Array.isArray(data.plugins) ? data.plugins : [] }, { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, '无法读取已发布的团队插件。') }
    },
    async installs() {
      try {
        return Response.json({ installs: await installs.read() }, { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, 'Could not read team plugin installs.') }
    },
    async installed() {
      try {
        const plugins = []
        if (pluginManager?.listBundles) {
          const bundles = await pluginManager.listBundles()
          for (const bundle of Array.isArray(bundles) ? bundles : []) {
            if (!bundle?.installed || !publishableName(bundle.name)) continue
            try {
              const resolved = await resolveInstalledPluginPackage(bundle.name, home)
              const manifest = resolved.manifest
              plugins.push({
                name: bundle.name,
                version: manifest.version,
                title: typeof manifest.description === 'string' ? manifest.description.slice(0, 80) : bundle.name,
                description: typeof manifest.description === 'string' ? manifest.description : '',
                license: typeof manifest.license === 'string' ? manifest.license : 'Internal',
                publishable: true
              })
            } catch { /* Not a publishable bundle package. */ }
          }
        }
        return Response.json({ plugins }, { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, 'Could not inspect installed plugins.') }
    },
    async upload(request) {
      try {
        requireMarket()
        const payload = await readPayload(request)
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new MarketInstallError('发布信息无效。')
        const pluginName = typeof payload.pluginName === 'string' ? payload.pluginName.trim() : ''
        if (!pluginName) throw new MarketInstallError('请选择一个已安装的插件。')
        if (!publishableName(pluginName)) throw new MarketInstallError('该插件不支持发布到团队插件市场。', 400)
        const text = (value, fallback = '') => typeof value === 'string' ? value : fallback
        const title = text(payload.title).trim()
        const descriptionZh = text(payload.descriptionZh).trim()
        if (!title || title.length > 80) throw new MarketInstallError('插件名称需为 1-80 个字符。', 400)
        if (!descriptionZh || descriptionZh.length > 2000) throw new MarketInstallError('插件简介需为 1-2000 个字符。', 400)
        if (text(payload.descriptionEn).length > 2000) throw new MarketInstallError('插件简介过长。', 400)
        const packed = await packInstalledPlugin(pluginName, home)
        let shareData
        try { shareData = await collectPluginShareData(pluginName, home) }
        catch (error) { throw new MarketInstallError(error instanceof Error ? error.message : '插件共享数据无效。', 400) }
        const body = {
          package: packed.bytes.toString('base64'),
          pluginData: shareData ?? {},
          title,
          descriptionZh,
          descriptionEn: text(payload.descriptionEn).trim() || descriptionZh,
          category: text(payload.category, 'other').trim() || 'other',
          license: text(payload.license, 'Internal').trim().slice(0, 64) || 'Internal'
        }
        if (Array.isArray(payload.accessGrants)) body.accessGrants = payload.accessGrants
        else {
          body.visibility = ['everyone', 'groups', 'private'].includes(payload.visibility) ? payload.visibility : 'everyone'
          body.groupIds = Array.isArray(payload.groupIds)
            ? payload.groupIds.filter(value => typeof value === 'string' && value.length > 0).slice(0, 100)
            : []
        }
        const data = await requestUpstream('upload', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify(body)
        })
        return Response.json({ plugin: data.plugin }, { headers: { 'cache-control': 'no-store' } })
      } catch (error) { return failure(error, '发布插件失败。') }
    },
    async install(request) {
      try {
        requireMarket()
        if (!pluginManager) throw new MarketInstallError('插件管理器尚未就绪。', 503)
        const payload = await readPayload(request)
        const id = typeof payload?.id === 'string' ? payload.id : ''
        if (!CATALOG_ID.test(id)) throw new MarketInstallError('A team plugin market entry is required.')
        const confirmedReplacement = payload.confirmedReplacement === true
        const catalog = (await readCatalog()).catalog
        const entry = catalog?.plugins?.find(item => item.id === id)
        if (!entry) throw new MarketInstallError('该插件已不在团队插件市场中。', 404)
        const existingInstalls = await installs.read()
        const record = existingInstalls[id]
        const target = await resolvePluginInstallTarget(entry, { fetchImpl: marketFetch, marketBaseUrl })
        let result
        try {
          const bundles = await pluginManager.listBundles()
          const existing = bundles.find(bundle => bundle.name === target.expectedPluginName && bundle.installed)
          if (existing && !confirmedReplacement) {
            if (!record || record.pluginName !== target.expectedPluginName) {
              throw new MarketInstallError('Confirm replacing the installed plugin; it was not installed from the team market.', 409, 'confirmation_required', { updateRisk: 'replacement' })
            }
            if (typeof record.fingerprint === 'string') {
              const current = await fingerprintInstalledPlugin(target.expectedPluginName, home)
              if (current !== undefined && current !== record.fingerprint) {
                throw new MarketInstallError('Confirm updating the installed plugin; local changes may be overwritten.', 409, 'confirmation_required', { updateRisk: 'modified' })
              }
            }
          }
          result = await pluginManager.installBundle(target.pluginSpec, {
            enabled: true,
            expectedName: target.expectedPluginName,
            expectedVersion: target.expectedVersion,
            replace: Boolean(existing)
          })
        } finally { await target.cleanup() }
        let install
        if (result?.bundle === target.expectedPluginName && result?.stage === 'enable') {
          install = {
            catalogId: entry.id,
            pluginName: target.expectedPluginName,
            version: target.expectedVersion,
            installedAt: new Date().toISOString(),
            fingerprint: await fingerprintInstalledPlugin(target.expectedPluginName, home)
          }
          await installs.record(id, install)
        }
        if (install && entry.pluginData !== undefined) {
          try {
            const shared = normalizePluginShareData(entry.pluginData, target.expectedPluginName)
            if (shared !== undefined) await applyPluginShareDataToProfile(shared, home)
          } catch (error) { deps.onWarning?.(error) }
        }
        return await lifecycleResponse(result, install ? { install } : {})
      } catch (error) { return failure(error, 'Could not install the team plugin.') }
    },
    async uninstall(request) {
      try {
        if (!pluginManager) throw new MarketInstallError('插件管理器尚未就绪。', 503)
        const payload = await readPayload(request)
        const id = typeof payload?.id === 'string' ? payload.id : ''
        if (!CATALOG_ID.test(id)) throw new MarketInstallError('A team plugin market entry is required.')
        const record = (await installs.read())[id]
        if (!record) throw new MarketInstallError('This plugin has no recorded team market package identity.', 404)
        const name = record.pluginName
        const bundles = await pluginManager.listBundles()
        if (!bundles.some(bundle => bundle.name === name)) {
          await installs.forget(id)
          return await lifecycleResponse({ target: name, stage: 'remove', application: 'applied', changed: true, warnings: [] })
        }
        const result = await pluginManager.removeBundle(name)
        if (result?.application === 'applied') await installs.forget(id)
        return await lifecycleResponse(result)
      } catch (error) { return failure(error, 'Could not uninstall the team plugin.') }
    }
  }

  return {
    handlers,
    setPluginManager(manager) { if (!disposed) pluginManager = manager },
    setGenerationBackend(backend) { if (!disposed) generationBackend = backend },
    dispose() { disposed = true }
  }
}

export function apply(ctx, config) {
  const market = createTeamPluginMarket(config, { onWarning: error => ctx.logger?.warn?.(error) })
  ctx.effect(() => () => market.dispose())
  ctx.inject(['pluginManager'], scoped => {
    market.setPluginManager(scoped.pluginManager)
    scoped.effect(() => () => market.setPluginManager(undefined))
  })
  ctx.inject(['profileBundlePackageBackend'], scoped => {
    market.setGenerationBackend(scoped.profileBundlePackageBackend)
    scoped.effect(() => () => market.setGenerationBackend(undefined))
  })
  const register = (path, methods, handler) => ctx.connection.fetch.register({
    path,
    methods,
    requestBody: 'buffered',
    fetch: request => market.handlers[handler](request)
  })
  register('/api/desktop-team-plugins/catalog', ['GET'], 'catalog')
  register('/api/desktop-team-plugins/audience', ['GET'], 'audience')
  register('/api/desktop-team-plugins/users', ['GET'], 'users')
  register('/api/desktop-team-plugins/published', ['GET'], 'published')
  register('/api/desktop-team-plugins/installed', ['GET'], 'installed')
  register('/api/desktop-team-plugins/market-installs', ['GET'], 'installs')
  register('/api/desktop-team-plugins/upload', ['POST'], 'upload')
  register('/api/desktop-team-plugins/market-install', ['POST'], 'install')
  register('/api/desktop-team-plugins/market-uninstall', ['POST'], 'uninstall')
}