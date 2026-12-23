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

export function validateHostOnlyBotPackage(packageDir: string): HostOnlyBotPackage
export function assertBotGenerationDirectory(generationDir: string): BotGenerationSummary