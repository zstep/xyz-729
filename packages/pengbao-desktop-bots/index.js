import Schema from '@deepseek-ai/schemastery'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import QRCode from 'qrcode'
import semver from 'semver'
import { BotPackageError, readBotPackage } from './bot-package.mjs'
import { CatalogError, createBotCatalogReader } from './catalog.mjs'
import {
  BOT_ID_PATTERN,
  MAX_BOT_PACKAGE_BYTES,
  MAX_ICON_BYTES,
  SEMVER_PATTERN,
  SHA256_PATTERN,
  normalizeBotCatalogUrl
} from './constants.mjs'
import { BotMarketError, createBotMarketClient } from './market-client.mjs'
import { buildPublishBody, sanitizeTemplatePackage } from './publish-pack.mjs'
import { DesktopBotsError, createDesktopBotsStore } from './session-index.mjs'
import { createTemplateStore } from './template-store.mjs'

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
const PAIRING_URI_PREFIX = 'dsbot://pair?'
const MAX_QR_TEXT_LENGTH = 4096
const QR_RENDER_OPTIONS = { type: 'svg', margin: 1, width: 320, errorCorrectionLevel: 'M' }
const ICON_CONTENT_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const DEFAULT_OAUTH_CLIENT_ID = 'https://pengbao.ecombus.net/oauth/client.json'
const RUNTIME_SETTINGS_FILE = 'settings.json'
const MAX_BROWSER_EXECUTABLE_PATH = 1024
const BROWSER_PATH_CONTROL_CHAR = /[\u0000-\u001f\u007f]/u

function defaultRuntimeSettings(env = process.env) {
  const configured = typeof env.PENGBAO_OAUTH_CIMD_CLIENT_ID === 'string'
    ? env.PENGBAO_OAUTH_CIMD_CLIENT_ID
    : ''
  return {
    connectors: true,
    oauthClientId: configured || DEFAULT_OAUTH_CLIENT_ID,
    browser: { executablePath: '', headless: null }
  }
}

function isValidBrowserExecutablePath(value) {
  if (typeof value !== 'string') return false
  if (value === '') return true
  if (value.length > MAX_BROWSER_EXECUTABLE_PATH) return false
  if (BROWSER_PATH_CONTROL_CHAR.test(value)) return false
  if (!isAbsolute(value)) return false
  return !value.split(/[\\/]/u).includes('..')
}

function sanitizeBrowserSettings(value) {
  const browser = { executablePath: '', headless: null }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return browser
  if (isValidBrowserExecutablePath(value.executablePath)) browser.executablePath = value.executablePath
  if (value.headless === null || typeof value.headless === 'boolean') browser.headless = value.headless
  return browser
}

/** Read the desktop-owned runtime settings; only the non-sensitive browser choice is adopted. */
async function readRuntimeSettings(root) {
  const defaults = defaultRuntimeSettings()
  let raw
  try {
    raw = JSON.parse(await readFile(join(root, RUNTIME_SETTINGS_FILE), 'utf8'))
  } catch {
    return defaults
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return defaults
  return { ...defaults, browser: sanitizeBrowserSettings(raw.browser) }
}

/** Atomically write settings.json with mode 0600 using a same-directory temp file. */
async function writeRuntimeSettings(root, settings) {
  await mkdir(root, { recursive: true })
  const target = join(root, RUNTIME_SETTINGS_FILE)
  const temporary = `${target}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(settings, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    await rename(temporary, target)
  } finally {
    await rm(temporary, { force: true })
  }
}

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

function encodeFiles(files) {
  return Object.fromEntries(
    Object.entries(files).map(([path, content]) => [path, Buffer.from(content).toString('base64')])
  )
}

function normalizeReason(reason) {
  if (reason === undefined || reason === null) return undefined
  if (typeof reason !== 'string') throw new DesktopBotsError('reason must be a string.', 400)
  const trimmed = reason.trim()
  if (trimmed.length > 500) throw new DesktopBotsError('reason must be at most 500 characters.', 400)
  return trimmed === '' ? undefined : trimmed
}

/** Validate a phone pairing URI rendered into a local QR code. */
export async function readQrRequest(request) {
  let payload
  try {
    payload = requireObject(await readPayload(request), 'Invalid pairing URI')
  } catch {
    throw new DesktopBotsError('Invalid pairing URI', 400, 'bot/invalid')
  }
  const text = payload.text
  if (typeof text !== 'string'
    || text.length < 1
    || text.length > MAX_QR_TEXT_LENGTH
    || /[\r\n]/u.test(text)
    || !text.startsWith(PAIRING_URI_PREFIX)) {
    throw new DesktopBotsError('Invalid pairing URI', 400, 'bot/invalid')
  }
  return text
}

function requireBotEntryId(id) {
  if (typeof id !== 'string' || !BOT_ID_PATTERN.test(id)) {
    throw new DesktopBotsError('A Bot entry id is required.', 400)
  }
  return id
}

function assertDesktopVersionSupported(requiredVersion) {
  const desktopVersion = process.env.DSH_CLIENT_VERSION
  if (typeof desktopVersion !== 'string' || desktopVersion.trim() === '') return
  if (typeof requiredVersion !== 'string' || requiredVersion === '') return
  if (!semver.valid(desktopVersion) || !semver.valid(requiredVersion)) return
  if (semver.lt(desktopVersion, requiredVersion)) {
    throw new DesktopBotsError('This Bot requires a newer desktop version.', 409, 'bot/desktop-too-old')
  }
}

export function createBotsHost(config, deps = {}) {
  const store = deps.store ?? createDesktopBotsStore(config.root, deps.storeOptions)
  let pluginManager = deps.pluginManager
  let templateStore = deps.templateStore ?? null
  const resolveTemplateStore = () => {
    if (!templateStore) {
      if (typeof config.botRoot !== 'string' || config.botRoot === '') {
        throw new DesktopBotsError('Bot template root is not configured.', 503, 'bot_template_unavailable')
      }
      templateStore = createTemplateStore({ botRoot: config.botRoot })
    }
    return templateStore
  }
  const renderQr = typeof deps.qrToString === 'function'
    ? deps.qrToString
    : (text, options) => QRCode.toString(text, options)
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

  const TEMPLATE_ENTRY_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u
  const TEMPLATE_GENERATION = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,255}$/u
  const currentTemplateManifest = async item => {
    const entryId = typeof item?.entryId === 'string' ? item.entryId : ''
    const current = typeof item?.current === 'string' ? item.current : ''
    if (entryId === '' || current === '' || !TEMPLATE_GENERATION.test(current)) return undefined
    const segments = entryId.split('/')
    if (segments.some(segment => (
      segment === '' || segment.length > 255 || !TEMPLATE_ENTRY_SEGMENT.test(segment)
    ))) return undefined
    if (typeof config.botRoot === 'string' && config.botRoot !== '') {
      try {
        const raw = await readFile(
          join(config.botRoot, 'templates', ...segments, 'generations', current, 'bot.json'),
          'utf8'
        )
        const manifest = JSON.parse(raw)
        if (manifest !== null && typeof manifest === 'object' && !Array.isArray(manifest)) return manifest
      } catch {
        // Fall back to the template store reader below.
      }
    }
    try {
      const generation = await resolveTemplateStore().readGeneration(entryId, current)
      return generation?.manifest
    } catch {
      return undefined
    }
  }

  const failure = (error, fallback) => {
    const known = error instanceof DesktopBotsError || error instanceof CatalogError
      || error instanceof BotMarketError || error instanceof BotPackageError
    const unauthorized = (error instanceof BotMarketError || error instanceof CatalogError) && error.status === 401
    return Response.json({
      error: known ? (unauthorized ? '请重新登录鹏宝账号后再试。' : error.message) : fallback,
      ...(known && error.code !== undefined ? { code: error.code } : {})
    }, {
      status: known ? error.status : 500,
      headers: responseHeaders()
    })
  }

  const findCatalogEntry = async id => {
    let result = await readCatalog({})
    let entry = result.catalog?.bots?.find(item => item.id === id)
    if (!entry) {
      result = await readCatalog({ force: true })
      entry = result.catalog?.bots?.find(item => item.id === id)
    }
    if (!entry) throw new DesktopBotsError('The Bot entry was not found.', 404, 'bot/not-found')
    return entry
  }

  const distributionFor = async (entry, version) => {
    if (version === entry.version) {
      return {
        sha256: entry.distribution.sha256,
        bytes: entry.distribution.bytes,
        minDesktopVersion: entry.minDesktopVersion
      }
    }
    const listed = await marketClient.versions(entry.id)
    const versions = Array.isArray(listed?.versions) ? listed.versions : []
    const match = versions.find(item => item !== null && typeof item === 'object' && item.version === version)
    if (!match) throw new DesktopBotsError('The Bot version was not found.', 404, 'bot/not-found')
    if (typeof match.sha256 !== 'string' || !SHA256_PATTERN.test(match.sha256)
      || !Number.isSafeInteger(match.bytes) || match.bytes < 1 || match.bytes > MAX_BOT_PACKAGE_BYTES) {
      throw new BotMarketError('The Bot version metadata is invalid.', 502)
    }
    return { sha256: match.sha256, bytes: match.bytes, minDesktopVersion: match.minDesktopVersion }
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
            'cache-control': 'private, max-age=3600',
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
    },
    async download(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot download request is invalid.')
        const { id } = payload
        const requestedVersion = payload.version
        if (typeof id !== 'string' || !BOT_ID_PATTERN.test(id)) {
          throw new DesktopBotsError('A Bot entry id is required.', 400, 'bot/invalid')
        }
        if (requestedVersion !== undefined
          && (typeof requestedVersion !== 'string' || !SEMVER_PATTERN.test(requestedVersion))) {
          throw new DesktopBotsError('A valid Bot version is required.', 400, 'bot/invalid')
        }
        if (!catalogConfigured) throw new CatalogError('Bot market catalog is not configured.', 503)
        const entry = await findCatalogEntry(id)
        const version = requestedVersion ?? entry.version
        const expected = await distributionFor(entry, version)
        assertDesktopVersionSupported(expected.minDesktopVersion ?? entry.minDesktopVersion)
        const bytes = await marketClient.download(id, version)
        if (bytes.byteLength !== expected.bytes) {
          throw new BotMarketError('The downloaded Bot package size does not match the market entry.', 502)
        }
        const actualSha = createHash('sha256').update(bytes).digest('hex')
        if (actualSha !== expected.sha256) {
          throw new BotMarketError('The downloaded Bot package does not match the market SHA-256.', 502)
        }
        const { manifest, files } = readBotPackage(bytes)
        if (manifest.id !== entry.packageId || manifest.version !== version) {
          throw new BotPackageError('The Bot package identity does not match the market entry.', 502, 'bot_package_identity')
        }
        assertDesktopVersionSupported(manifest.minDesktopVersion)
        const source = {
          entryId: id,
          packageId: entry.packageId,
          version,
          sha256: actualSha,
          bytes: bytes.byteLength,
          scope: entry.sourceType,
          teamId: entry.teamId ?? '',
          ...(entry.teamName ? { teamName: entry.teamName } : {})
        }
        const installed = await resolveTemplateStore().installTemplate({
          entryId: id,
          manifest,
          files,
          source,
          sha256: actualSha
        })
        return respond({
          entryId: id,
          generationId: installed.generationId,
          manifest,
          files: encodeFiles(files),
          source
        })
      } catch (error) {
        return failure(error, 'Could not download the Bot package.')
      }
    },
    async templates() {
      try {
        const templateReader = resolveTemplateStore()
        const list = await templateReader.listTemplates()
        const templates = []
        for (const item of list) {
          const manifest = await currentTemplateManifest(item)
          templates.push(manifest === undefined ? item : { ...item, manifest })
        }
        return respond({ templates })
      } catch (error) {
        return failure(error, 'Could not list Bot templates.')
      }
    },
    async plugins() {
      try {
        const bundles = pluginManager && typeof pluginManager.listBundles === 'function'
          ? await pluginManager.listBundles()
          : []
        const plugins = []
        for (const bundle of Array.isArray(bundles) ? bundles : []) {
          if (bundle === null || typeof bundle !== 'object') continue
          // Real bundle records carry both `installed` (declared in the profile)
          // and `enabled` (selected in the profile manifest). Only installed
          // bundles belong in the list; `enabled` is the real on/off state.
          if (bundle.installed !== true) continue
          plugins.push({
            name: bundle.name,
            version: bundle.version,
            enabled: bundle.enabled === true
          })
        }
        return respond({ plugins })
      } catch (error) {
        return failure(error, 'Could not list installed plugins.')
      }
    },
    async rollback(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot rollback request is invalid.')
        const botId = payload.botId
        if (typeof botId !== 'string' || !BOT_ID_PATTERN.test(botId)) {
          throw new DesktopBotsError('botId is invalid.', 400, 'bot/invalid')
        }
        const bindings = await store.readBindings()
        const binding = Object.hasOwn(bindings, botId) ? bindings[botId] : undefined
        if (!binding) throw new DesktopBotsError('The Bot source binding was not found.', 404, 'bot/not-found')
        const result = await resolveTemplateStore().switchToPrevious(binding.entryId)
        return respond({
          manifest: result.manifest,
          files: encodeFiles(result.files),
          generationId: result.generationId,
          ...(result.source !== undefined ? { source: result.source } : {})
        })
      } catch (error) {
        return failure(error, 'Could not roll back the Bot template.')
      }
    },
    async publish(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot publish request is invalid.')
        const packed = sanitizeTemplatePackage({
          template: payload.template,
          meta: payload.meta,
          desktopVersion: process.env.DSH_CLIENT_VERSION
        })
        const body = buildPublishBody(payload.meta, packed)
        const result = await marketClient.publish(body)
        return respond({ bot: result.bot, version: result.version })
      } catch (error) {
        return failure(error, 'Could not publish the Bot package.')
      }
    },
    async withdraw(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot withdraw request is invalid.')
        const id = requireBotEntryId(payload.id)
        const reason = normalizeReason(payload.reason)
        const result = await marketClient.withdraw(id, reason)
        return respond({ bot: result.bot })
      } catch (error) {
        return failure(error, 'Could not withdraw the Bot entry.')
      }
    },
    async setStatus(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot status request is invalid.')
        const id = requireBotEntryId(payload.id)
        if (payload.status !== 'active' && payload.status !== 'delisted') {
          throw new DesktopBotsError('status must be active or delisted.', 400)
        }
        const reason = normalizeReason(payload.reason)
        const result = await marketClient.setStatus(id, payload.status, reason)
        return respond({ bot: result.bot })
      } catch (error) {
        return failure(error, 'Could not update the Bot entry status.')
      }
    },
    async deleteVersion(request) {
      try {
        const payload = requireObject(await readPayload(request), 'Bot version deletion request is invalid.')
        const id = requireBotEntryId(payload.id)
        const version = payload.version
        if (typeof version !== 'string' || !SEMVER_PATTERN.test(version)) {
          throw new DesktopBotsError('A valid Bot version is required.', 400)
        }
        const result = await marketClient.deleteVersion(id, version)
        return respond({ deleted: result.deleted })
      } catch (error) {
        return failure(error, 'Could not delete the Bot version.')
      }
    },
    async runtimeConfig() {
      try {
        return respond(await readRuntimeSettings(config.root))
      } catch (error) {
        return failure(error, 'Could not read the Bot runtime config.')
      }
    },
    async qr(request) {
      try {
        const text = await readQrRequest(request)
        const svg = await renderQr(text, { ...QR_RENDER_OPTIONS })
        return respond({ svg })
      } catch (error) {
        return failure(error, 'Could not render the pairing QR code.')
      }
    },
    async setRuntimeConfig(request) {
      try {
        const raw = request.body === null ? {} : await readPayload(request)
        const payload = requireObject(raw, 'Runtime config request is invalid.')
        const current = await readRuntimeSettings(config.root)
        let browser = current.browser
        if (payload.browser !== undefined && payload.browser !== null) {
          if (typeof payload.browser !== 'object' || Array.isArray(payload.browser)) {
            throw new DesktopBotsError('browser must be an object.', 400, 'bot/invalid')
          }
          const patch = payload.browser
          const next = { ...browser }
          if (patch.executablePath !== undefined) {
            if (!isValidBrowserExecutablePath(patch.executablePath)) {
              throw new DesktopBotsError(
                'browser.executablePath must be empty or an absolute path.',
                400,
                'bot/invalid'
              )
            }
            next.executablePath = patch.executablePath
          }
          if (patch.headless !== undefined) {
            if (patch.headless !== null && typeof patch.headless !== 'boolean') {
              throw new DesktopBotsError('browser.headless must be a boolean or null.', 400, 'bot/invalid')
            }
            next.headless = patch.headless
          }
          browser = next
        }
        await writeRuntimeSettings(config.root, { version: 1, browser })
        return respond({
          settings: { ...defaultRuntimeSettings(), browser },
          restartRequired: true
        })
      } catch (error) {
        return failure(error, 'Could not update the Bot runtime config.')
      }
    }
  }

  return {
    handlers,
    setPluginManager(manager) { pluginManager = manager },
    dispose() {}
  }
}

export function apply(ctx, config) {
  const host = createBotsHost(config, { onWarning: error => ctx.logger?.warn?.(error) })
  ctx.effect(() => () => host.dispose())
  ctx.inject(['pluginManager'], scoped => {
    host.setPluginManager(scoped.pluginManager)
    scoped.effect(() => () => host.setPluginManager(undefined))
  })
  const register = (path, methods, handler) => ctx.connection.fetch.register({
    path,
    methods,
    requestBody: 'buffered',
    fetch: request => (typeof handler === 'function' ? handler(request) : host.handlers[handler](request))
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
  register('/api/desktop-bots/download', ['POST'], 'download')
  register('/api/desktop-bots/templates', ['GET'], 'templates')
  register('/api/desktop-bots/plugins', ['GET'], 'plugins')
  register('/api/desktop-bots/rollback', ['POST'], 'rollback')
  register('/api/desktop-bots/publish', ['POST'], 'publish')
  register('/api/desktop-bots/withdraw', ['POST'], 'withdraw')
  register('/api/desktop-bots/status', ['POST'], 'setStatus')
  register('/api/desktop-bots/delete-version', ['POST'], 'deleteVersion')
  register('/api/desktop-bots/runtime-config', ['GET', 'POST'], request => (
    request.method === 'GET' ? host.handlers.runtimeConfig(request) : host.handlers.setRuntimeConfig(request)
  ))
  register('/api/desktop-bots/qr', ['POST'], 'qr')
}
