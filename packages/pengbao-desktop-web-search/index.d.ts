import type { Context } from '@deepseek-ai/cordis'
import type {
  WebFetchProvider,
  WebFetchRequest,
  WebFetchResult,
  WebSearchProvider,
  WebSearchRequest,
  WebSearchResult
} from '@deepseek-ai/dsh-web'

export const name: 'pengbao-desktop-web-search'
export const inject: string[]
export const WEB_SEARCH_PROVIDER_ID: 'pengbao-web-search'
export const WEB_SEARCH_FETCH_PROVIDER_ID: 'pengbao-web-fetch'

export interface Config {
  baseUrl: string
  capabilityToken: string
}
export const Config: unknown

export function mapSearchResponse(payload: unknown): WebSearchResult
export function mapFetchResponse(payload: unknown, requestUrl: string): WebFetchResult
export function createPengbaoWebSearchProvider(config: Config, fetchImpl?: typeof fetch): WebSearchProvider
export function createPengbaoWebFetchProvider(config: Config, fetchImpl?: typeof fetch): WebFetchProvider
export function apply(ctx: Context, config: Config): void