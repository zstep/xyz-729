export interface HostOnlyBotPackage {
  pluginName: string
  version: string
  bundlePatch: string
}

export interface BotGenerationSummary {
  pluginName: string
  version: string
  digest: string
}

export interface BotGenerationManifestBody {
  pluginName: string
  version: string
  ref: string
  tarballSha256: string
  lockfileSha256: string
}

export function validateHostOnlyBotPackage(packageDir: string): HostOnlyBotPackage
export function computeBotGenerationDigest(manifest: BotGenerationManifestBody): string
export function assertBotGenerationDirectory(generationDir: string): BotGenerationSummary