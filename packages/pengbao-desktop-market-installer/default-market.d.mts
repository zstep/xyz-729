export interface DefaultMarketFailure {
  at: string
  application: string
  code?: string
  message: string
}
export interface DefaultMarketIntent {
  version: 1
  status: 'pending' | 'completed' | 'adopted' | 'skipped'
  versionSpec: string
  reason?: string
  application?: string
  lastFailure?: DefaultMarketFailure
}
export const DEFAULT_MARKET_VERSION: 'latest'
export const LEGACY_MARKET_VERSION: '1.66.47'
export const MARKET_PACKAGE: 'dshmarket'
export const MARKET_SPEC: 'dshmarket@latest'
export const DEFAULT_MARKET_PROFILE: 'desktop'
export function readDefaultMarketIntent(directory: string): Promise<DefaultMarketIntent | undefined>
export function prepareDefaultMarketIntent(home: string, options?: { fresh?: boolean; removed?: boolean; profile?: string }): Promise<DefaultMarketIntent>
export function markDefaultMarketInstalled(directory: string, application?: string): Promise<DefaultMarketIntent>
export function markDefaultMarketAdopted(directory: string): Promise<DefaultMarketIntent>
export function markDefaultMarketFailed(directory: string, failure?: { application?: string; code?: string; message?: string }): Promise<DefaultMarketIntent | undefined>
export function markDefaultMarketRemoved(directory: string): Promise<DefaultMarketIntent>
export function provisionDefaultMarket(options: {
  home: string
  pluginManager: {
    listBundles(): Promise<{ name: string; installed: boolean; version?: string }[]>
    installBundle(spec: string, options: Record<string, unknown>): Promise<{
      application: string
      bundle?: string
      version?: string
      error?: { code?: string; message?: string; diagnostic?: string }
    }>
  }
  signal?: AbortSignal
  report?: (error: unknown) => void
  profile?: string
}): Promise<DefaultMarketIntent | undefined>