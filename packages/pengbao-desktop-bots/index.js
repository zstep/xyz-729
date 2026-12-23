import Schema from '@deepseek-ai/schemastery'
import { join } from 'node:path'
import { CatalogError, createBotCatalogReader } from './catalog.mjs'
import { BOT_ID_PATTERN, MAX_ICON_BYTES, SEMVER_PATTERN, normalizeBotCatalogUrl } from './constants.mjs'
import { BotMarketError, createBotMarketClient } from './market-client.mjs'
import { DesktopBotsError, createDesktopBotsStore } from './session-index.mjs'

export const name = 'pengbao-desktop-bots'
export const inject = ['connection']
export const Config = Schema.object({
  root: Schema.string().required(),
  botRoot: Schema.string().required(),
  catalogUrl: Schema.string(),
  marketBaseUrl: Schema.string(),
  marketToken: Schema.string()
})

const MAX_PAYLOAD_BYTES = 24 * 1024 * 1024
const ICON_CONTENT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

function catalogReadOptions(request) {
  const params = new URL(request.url).searchParams
  for (const key of params.keys()) {
    if (key !== 'force' && key !== 'cache') throw new CatalogError('Unsupported Bot catalog query.', 400)
  }
  const force = params.getAll('force')
  const cache = params.getAll('cache')
  if (cache.length) {
    if (cache.length !== 1 || cache[0] !== '1' || force.length) {
      throw new CatalogError('Invalid Bot catalog cache request.', 400)
    }
    return { cachedOnly: true }
  }
  if (force.length === 0) return { force: false }
  if (force.length !== 1 || force[0] !== '1') {
    throw new CatalogError('Invalid Bot catalog refresh request.', 400)
  }
  return { force: true }
}

export async function readPayload(request, max = MAX_PAYLOAD_BYTES) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) throw new DesktopBotsError('Request is too large.', 413)
  const reader = request.body?.getReader()
  if (!reader) throw new DesktopBotsError('A JSON body is required.', 400)
  const chunks = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.length
      if (length > max) {
        await reader.cancel()
        throw new DesktopBotsError('Request is too large.', 413)
      }
      chunks.push(value)
    }
    try {
      return JSON.parse(Buffer.concat(chunks, length).toString('utf8'))
    } catch {
      throw new DesktopBotsError('Invalid JSON body.', 400)
    }
  } finally {
    reader.releaseLock()
  }
}

function responseHeaders(extra) {
  return { 'cache-control': 'no-store', ...extra }
}

function requireObject(payload, message) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new DesktopBotsError(message, 400)
  }
  return payload
}

export function createBotsHost(config, deps = {}) {
  const store = deps.store ?? createDesktopBotsStore(config.root, deps.storeOptions)
  const marketClient = deps.marketClient ?? createBotMarketClient({
    marketBaseUrl: config.marketBaseUrl,
    marketToken: config.marketToken,
    fetchImpl: deps.fetch
  })
  // The Phase 1A catalog endpoint is the market base path itself; strip legacy
  // `/catalog` suffixes and fall back to marketBaseUrl when catalogUrl is absent.
  const catalogUrl = normalizeBotCatalogUrl(config.catalogUrl) || normalizeBotCatalogUrl(config.marketBaseUrl)
  const catalogConfigured = catalogUrl !== '' && marketClient.configured !== false
  const readCatalog = createBotCatalogReader({
    url: catalogConfigured ? catalogUrl : 'disabled://bots',
    fetch: typeof marketClient.fetchCatalog === 'function'
      ? (url, init) => marketClient.fetchCatalog({ url, init })
      : () => { throw new CatalogError('Bot market catalog is not configured.', 503) },
    cachePath: join(config.root, 'bot-catalog-cache.json'),
    // The loopback gateway port changes each launch; keep the offline snapshot key stable.
    cacheKey: config.marketToken ? 'pengbao-bot-market' : undefined,
    now: deps.now,
    onWarning: error => deps.onWarning?.(error)
  }).read

  const respond = (body, init = {}) => Response.json(body, {
    ...init,
    headers: responseHeaders(init.headers)
  })

  const failure = (error, fallback) => {
    const known = error instanceof DesktopBotsError || error instanceof CatalogError || error instanceof BotMarketError
    const unauthorized = (error instanceof BotMarketError || error instanceof CatalogError) && error.status === 401
    return Response.json({
      error: known ? (unauthorized ? '请重新登录鹏宝账号后再试。' : error.message) : fallback,
      ...(known && error.code !== undefined ? { code: error.code } : {})
    }, {
      status: known ? error.status : 500,
      headers: responseHeaders()
    })
  }

  const handlers = {
    async health() {
      return respond({
        ok: true,
        desktopVersion: process.env.DSH_CLIENT_VERSION ?? null,
        marketConfigured: Boolean(config.marketBaseUrl)
      })
    },
    async catalog(request) {
      try {
        const options = catalogReadOptions(request)
        if (!catalogConfigured) throw new CatalogError('Bot market catalog is not configured.', 503)
        return respond(await readCatalog(options))
      } catch (error) {
        return failure(error, 'Could not read the Bot catalog.')
      }
    },
    async audience() {
      try {
        return respond(await marketClient.audience())
      } catch (error) {
        return failure(error, 'Could not read the Bot market audience.')
      }
    },
    async manage(request) {
      try {
        const scope = new URL(request.url).searchParams.get('scope') ?? 'mine'
        if (scope !== 'mine' && scope !== 'all') {
          throw new DesktopBotsError('scope must be mine or all.', 400)
        }
        return respond(await marketClient.manage(scope))
      } catch (error) {
        return failure(error, 'Could not read managed Bot entries.')
      }
    },
    async versions(request) {
      try {
        const id = new URL(request.url).searchParams.get('id') ?? ''
        if (!BOT_ID_PATTERN.test(id)) throw new DesktopBotsError('A Bot entry id is required.', 400)
        return respond(await marketClient.versions(id))
      } catch (error) {
        return failure(error, 'Could not read Bot versions.')
      }
    },
    async icon(request) {
      try {
        const params = new URL(request.url).searchParams
        const id = params.get('id') ?? ''
        const version = params.get('version') ?? ''
        if (!BOT_ID_PATTERN.test(id)) throw new DesktopBotsError('A Bot entry id is required.', 400)
        if (!SEMVER_PATTERN.test(version)) throw new DesktopBotsError('A Bot version is required.', 400)
        const upstream = await marketClient.icon(id, version)
        const contentType = (upstream.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
        if (!ICON_CONTENT_TYPES.has(contentType)) {
          throw new BotMarketError('The Bot icon has an unsupported content type.', 502)
        }
        const declared = Number(upstream.headers.get('content-length'))
        if (Number.isFinite(declared) && declared > MAX_ICON_BYTES) {
          await upstream.body?.cancel().catch(() => { /* Already consumed. */ })
          throw new BotMarketError('The Bot icon is too large.', 502)
        }
        const bytes = Buffer.from(await upstream.arrayBuffer())
        if (bytes.byteLength > MAX_ICON_BYTES) throw new BotMarketError('The Bot icon is too large.', 502)
        return new Response(bytes, {
          status: 200,
          headers: {
            'content-type': contentType,
            'cache-control': 'public, max-age=300',
            'x-content-type-options': 'nosniff'
          }
        })
      } catch (error) {
        return failure(error, 'Could not read the Bot icon.')
      }
    },
    async sessions() {
      try {
        return respond({ sessions: await store.readSessions() })
      } catch (error) {
        return failure(error, 'Could not read Bot sessions.')
      }
    },
    async assignSession(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Session assignment is invalid.')
        return respond({ sessions: await store.assignSession(payload) })
      } catch (error) {
        return failure(error, 'Could not assign the Bot session.')
      }
    },
    async removeSessions(request) {
      try {
        const params = new URL(request.url).searchParams
        const sessionId = params.get('sessionId') ?? undefined
        const botId = params.get('botId') ?? undefined
        if (sessionId === undefined && botId === undefined) {
          throw new DesktopBotsError('sessionId or botId is required.', 400)
        }
        return respond({ sessions: await store.removeSessions({ sessionId, botId }) })
      } catch (error) {
        return failure(error, 'Could not remove Bot sessions.')
      }
    },
    async pruneSessions(request) {
      try {
        const raw = await readPayload(request)
        const keep = Array.isArray(raw) ? raw : raw?.keep ?? raw?.keepIds
        return respond({ sessions: await store.pruneSessions(keep) })
      } catch (error) {
        return failure(error, 'Could not prune Bot sessions.')
      }
    },
    async onboarding() {
      try {
        return respond(await store.readOnboarding())
      } catch (error) {
        return failure(error, 'Could not read Bot onboarding state.')
      }
    },
    async setOnboarding(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Onboarding state is invalid.')
        if (typeof payload.guideSeen !== 'boolean') {
          throw new DesktopBotsError('guideSeen must be a boolean.', 400)
        }
        return respond(await store.markGuideSeen(payload.guideSeen))
      } catch (error) {
        return failure(error, 'Could not update Bot onboarding state.')
      }
    },
    async bindings() {
      try {
        return respond({ bindings: await store.readBindings() })
      } catch (error) {
        return failure(error, 'Could not read Bot source bindings.')
      }
    },
    async bindBot(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot source binding is invalid.')
        const botId = payload.botId
        const binding = payload.binding !== undefined && payload.binding !== null ? payload.binding : payload
        return respond({ bindings: await store.bindBot(botId, binding) })
      } catch (error) {
        return failure(error, 'Could not bind the Bot source.')
      }
    },
    async unbindBot(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot source binding is invalid.')
        return respond({ bindings: await store.unbindBot(payload.botId) })
      } catch (error) {
        return failure(error, 'Could not unbind the Bot source.')
      }
    }
  }

  return {
    handlers,
    dispose() {}
  }
}

export function apply(ctx, config) {
  const host = createBotsHost(config, { onWarning: error => ctx.logger?.warn?.(error) })
  ctx.effect(() => () => host.dispose())
  const register = (path, methods, handler) => ctx.connection.fetch.register({
    path,
    methods,
    requestBody: 'buffered',
    fetch: request => host.handlers[handler](request)
  })
  register('/api/desktop-bots/health', ['GET'], 'health')
  register('/api/desktop-bots/catalog', ['GET'], 'catalog')
  register('/api/desktop-bots/audience', ['GET'], 'audience')
  register('/api/desktop-bots/manage', ['GET'], 'manage')
  register('/api/desktop-bots/versions', ['GET'], 'versions')
  register('/api/desktop-bots/icon', ['GET'], 'icon')
  register('/api/desktop-bots/sessions', ['GET', 'POST', 'DELETE'], request => {
    if (request.method === 'GET') return host.handlers.sessions(request)
    if (request.method === 'POST') return host.handlers.assignSession(request)
    return host.handlers.removeSessions(request)
  })
  register('/api/desktop-bots/sessions/prune', ['POST'], 'pruneSessions')
  register('/api/desktop-bots/onboarding', ['GET', 'POST'], request => (
    request.method === 'GET' ? host.handlers.onboarding(request) : host.handlers.setOnboarding(request)
  ))
  register('/api/desktop-bots/bindings', ['GET', 'POST'], request => (
    request.method === 'GET' ? host.handlers.bindings(request) : host.handlers.bindBot(request)
  ))
  register('/api/desktop-bots/bindings/unbind', ['POST'], 'unbindBot')
}
