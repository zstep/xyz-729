const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_UPDATE_FEED = 'https://pengbao.ecombus.net/api/desktop/downloads/'

function httpsDirectory(value) {
  if (typeof value !== 'string' || !value.trim()) return undefined
  let url
  try { url = new URL(value) } catch { return undefined }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return undefined
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.href
}

function feedUrlFrom(updates) {
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) return undefined
  if (typeof updates.feedUrl === 'string') {
    const feedUrl = httpsDirectory(updates.feedUrl)
    if (feedUrl) return feedUrl
  }
  if (typeof updates.updatesBaseUrl === 'string') {
    const base = httpsDirectory(updates.updatesBaseUrl)
    if (base) return new URL('latest/', base).href
  }
  return undefined
}

function updateFeedUrl(context) {
  const publish = context.packager && context.packager.config && context.packager.config.publish
  const configured = Array.isArray(publish)
    ? publish.find(item => item && item.provider === 'generic' && typeof item.url === 'string')
    : null
  if (configured) return configured.url
  const extraMetadata = context.packager && context.packager.config && context.packager.config.extraMetadata
  const configuredFeed = feedUrlFrom(extraMetadata && extraMetadata.dshDesktopUpdates)
  if (configuredFeed) return configuredFeed
  try {
    const packagePath = path.join(context.packager.projectDir, 'package.json')
    const metadata = JSON.parse(fs.readFileSync(packagePath, 'utf8'))
    const updates = metadata && typeof metadata === 'object' ? metadata.dshDesktopUpdates : undefined
    return feedUrlFrom(updates) || DEFAULT_UPDATE_FEED
  } catch {
    // A malformed project manifest should fail packaging elsewhere; keep the upstream default here.
    return DEFAULT_UPDATE_FEED
  }
}

/** Directory builds never get electron-builder's app-update.yml: on macOS it is written only for zip/dmg. */
function writeAppUpdateConfig(context, resourcesDir) {
  const target = path.join(resourcesDir, 'app-update.yml')
  if (fs.existsSync(target)) return
  const url = updateFeedUrl(context)
  const cacheDir = context.packager.appInfo.updaterCacheDirName
  fs.writeFileSync(target, `provider: generic\nurl: ${url}\nupdaterCacheDirName: ${cacheDir}\n`)
}

module.exports = { DEFAULT_UPDATE_FEED, updateFeedUrl, writeAppUpdateConfig }