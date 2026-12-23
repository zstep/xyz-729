import Schema from '@deepseek-ai/schemastery'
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

  const respond = (body, init = {}) => Response.json(body, {
    ...init,
    headers: responseHeaders(init.headers)
  })

  const failure = (error, fallback) => {
    const known = error instanceof DesktopBotsError
    return Response.json({
      error: known ? error.message : fallback,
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
