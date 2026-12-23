export const MAX_BOT_CATALOG_BYTES = 2 * 1024 * 1024
export const MAX_BOT_CATALOG_ENTRIES = 500
export const MAX_BOT_PACKAGE_BYTES = 8 * 1024 * 1024
export const MAX_ICON_BYTES = 1024 * 1024
export const BOT_MARKET_TIMEOUT_MS = 30_000
export const BOT_CATALOG_CACHE_MAX_AGE_MS = 15 * 60 * 1000
export const PACKAGE_ID_PATTERN = /^[a-z][a-z0-9._-]{2,99}$/u
export const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u
export const BOT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,255}$/u
export const SHA256_PATTERN = /^[a-f0-9]{64}$/u

// The Phase 1A bot market serves the catalog at the market base path
// (`GET /api/desktop/bots`), not at a `/catalog` subpath. Older overlays wrote
// `${baseUrl}/catalog`; normalize both shapes to the base URL without a
// trailing slash so query parameters can be appended directly.
export function normalizeBotCatalogUrl(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed === '') return ''
  let parsed
  try {
    parsed = new URL(trimmed)
  } catch {
    const stripped = trimmed.replace(/\/+$/u, '')
    return stripped.endsWith('/catalog') ? stripped.slice(0, -'/catalog'.length) : stripped
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return trimmed.replace(/\/+$/u, '')
  }
  const pathname = parsed.pathname.replace(/\/+$/u, '')
  if (pathname.endsWith('/catalog')) {
    parsed.pathname = pathname.slice(0, -'/catalog'.length) || '/'
  } else {
    parsed.pathname = pathname || '/'
  }
  return parsed.toString().replace(/\/+$/u, '')
}
