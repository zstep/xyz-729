import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { runInNewContext } from 'node:vm'
import { parse } from 'yaml'
import { describe, expect, it, vi } from 'vitest'

const projectRoot = path.resolve(import.meta.dirname, '..')

const releaseAssets = [
  'pengbao-desktop-mac-arm64.dmg',
  'pengbao-desktop-mac-x64.dmg',
  'pengbao-desktop-windows-x64-setup.exe'
]

/** The exact Harness build every `@deepseek-ai/dsh-*` production dep is pinned to. */
const HARNESS_VERSION = '0.3.0-rc.2'

describe('GitHub release contract', () => {
  it('keeps the package and lockfile versions aligned', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { version: string }
    const packageLock = JSON.parse(
      await readFile(path.join(projectRoot, 'package-lock.json'), 'utf8')
    ) as { version: string; packages: Record<string, { version?: string }> }

    expect(packageLock.version).toBe(packageJson.version)
    expect(packageLock.packages['']?.version).toBe(packageJson.version)
  })

  it('requires the packaged host-only bot runtime files in runtime requirements', () => {
    const { runtimeRequirements } = createRequire(import.meta.url)('../scripts/release/runtime-requirements.cjs') as {
      runtimeRequirements: (projectDir: string, platform: string, arch: string) => {
        release: string
        files: Array<{ path: string }>
      }
    }
    const requirements = runtimeRequirements(projectRoot, 'darwin', 'arm64')
    expect(requirements.files).toContainEqual({ path: 'pengbao-bot/generation/manifest.json' })
    expect(requirements.files).toContainEqual({ path: 'pengbao-bot/generation/node_modules/ds-bot/package.json' })
    for (const path of [
      'pengbao-bot/ui/manifest.json',
      'pengbao-bot/ui/pengbao-bot-ui-client.js',
      'pengbao-bot/ui/LICENSE',
      'pengbao-bot/ui/NOTICE'
    ]) {
      expect(requirements.files).toContainEqual({ path })
    }
  })

  it('verifies the packaged bot runtime during afterPack using the project lock', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'pengbao-after-pack-'))
    try {
      const appOutDir = path.join(root, 'out')
      const resourcesDir = path.join(appOutDir, 'resources')
      const projectDir = path.join(root, 'project')
      const generationDir = path.join(resourcesDir, 'pengbao-bot', 'generation')
      const packageDir = path.join(generationDir, 'node_modules', 'ds-bot')
      await mkdir(path.join(packageDir, 'pengbao'), { recursive: true })
      const ref = 'a'.repeat(40)
      await writeFile(path.join(generationDir, 'manifest.json'), JSON.stringify({
        pluginName: 'ds-bot',
        version: '0.4.15',
        ref,
        tarballSha256: 'b'.repeat(64),
        lockfileSha256: 'c'.repeat(64)
      }))
      await writeFile(path.join(packageDir, 'package.json'), JSON.stringify({
        name: 'ds-bot',
        version: '0.4.15',
        dsh: { bundle: { patch: './pengbao/cordis.patch.yml' } }
      }))
      await writeFile(path.join(packageDir, 'pengbao', 'cordis.patch.yml'), '- insert: []\n')
      await writeFile(path.join(packageDir, 'LICENSE'), 'Apache License 2.0\n')
      await writeFile(path.join(packageDir, 'NOTICE'), 'DS Bot\n')
      for (const dependency of ['@dagrejs/dagre', 'jpeg-js', 'jsonrepair', 'ws', 'semver', 'playwright-core']) {
        const dependencyDir = path.join(generationDir, 'node_modules', ...dependency.split('/'))
        await mkdir(dependencyDir, { recursive: true })
        await writeFile(path.join(dependencyDir, 'package.json'), JSON.stringify({ name: dependency, version: '1.0.0' }))
      }
      const lock = { pluginName: 'ds-bot', version: '0.4.15', ref }
      await mkdir(projectDir, { recursive: true })
      await writeFile(path.join(projectDir, 'pengbao-bot.lock.json'), JSON.stringify(lock))

      const uiClient = '// fixture\nwindow.__ModuleLoader__.load({ id: \'pengbao-desktop-bot-ui\', factory: () => ({}) })\n'
      const uiSha = createHash('sha256').update(uiClient).digest('hex')
      const uiDir = path.join(resourcesDir, 'pengbao-bot', 'ui')
      await mkdir(uiDir, { recursive: true })
      await writeFile(path.join(uiDir, 'pengbao-bot-ui-client.js'), uiClient)
      await writeFile(path.join(uiDir, 'manifest.json'), JSON.stringify({
        schema: 1,
        pluginName: 'pengbao-desktop-bot-ui',
        version: '0.4.15',
        sourceRef: ref,
        bytes: Buffer.byteLength(uiClient),
        sha256: uiSha,
        externals: ['react']
      }))
      await writeFile(path.join(uiDir, 'LICENSE'), 'Apache License 2.0\n')
      await writeFile(path.join(uiDir, 'NOTICE'), 'DS Bot\n')
      const uiLock = {
        pluginName: 'pengbao-bot-ui',
        version: '0.4.15',
        ref,
        hostRef: ref,
        tarball: 'vendor/pengbao-bot/pengbao-bot-ui-0.4.15.tgz',
        sha256: 'd'.repeat(64),
        artifact: 'pengbao-bot-ui-client.js',
        artifactSha256: uiSha,
        manifest: 'manifest.json'
      }
      await writeFile(path.join(projectDir, 'pengbao-bot-ui.lock.json'), JSON.stringify(uiLock))

      const realVerify = createRequire(import.meta.url)('../scripts/verify/verify-packaged-bot-runtime.cjs') as {
        verifyPackagedBotRuntime: (resourcesDir: string, lock: Record<string, unknown>) => void
        verifyPackagedBotUi: (resourcesDir: string, lock: Record<string, unknown>) => unknown
      }
      const writeRuntimeManifest = vi.fn()
      const runtimeRequirements = vi.fn(() => ({}))
      const verifyBotRuntime = vi.fn((resources: string, projectLock: Record<string, unknown>) => (
        realVerify.verifyPackagedBotRuntime(resources, projectLock)
      ))
      const verifyBotUi = vi.fn((resources: string, uiProjectLock: Record<string, unknown>) => (
        realVerify.verifyPackagedBotUi(resources, uiProjectLock)
      ))
      const stubs: Record<string, unknown> = {
        './runtime-manifest.cjs': { writeRuntimeManifest },
        './runtime-requirements.cjs': { runtimeRequirements },
        './app-update-config.cjs': { writeAppUpdateConfig: vi.fn() },
        'builder-util': { Arch: { x64: 'x64' } },
        '../verify/verify-packaged-ppt-runtime.cjs': vi.fn(async () => {}),
        '../verify/verify-office-runtime.cjs': { afterPack: vi.fn(async () => {}) },
        '../verify/verify-asar-unpack.cjs': { verifyAsarUnpack: vi.fn() },
        '../verify/verify-packaged-harness.cjs': { verifyPackagedHarness: vi.fn(async () => {}) },
        '../verify/verify-packaged-bot-runtime.cjs': {
          verifyPackagedBotRuntime: verifyBotRuntime,
          verifyPackagedBotUi: verifyBotUi
        }
      }
      const filename = path.join(projectRoot, 'scripts', 'release', 'after-pack.cjs')
      const localRequire = createRequire(filename)
      const scopedRequire = (id: string) => (
        Object.prototype.hasOwnProperty.call(stubs, id) ? stubs[id] : localRequire(id)
      )
      const module = { exports: {} as (context: unknown) => Promise<void> }
      runInNewContext(await readFile(filename, 'utf8'), {
        require: scopedRequire,
        module,
        exports: module.exports,
        __filename: filename,
        __dirname: path.dirname(filename),
        process,
        console
      })
      await writeFile(path.join(projectDir, 'package.json'), JSON.stringify({ name: 'pengbao-desktop', version: '0.16.0+pengbao.13' }))
      const context = {
        appOutDir,
        electronPlatformName: 'linux',
        arch: 'x64',
        packager: {
          projectDir,
          config: { extraMetadata: {} as Record<string, string> },
          // electron-builder normalizes `+pengbao.13` away for appInfo.version.
          appInfo: { productFilename: 'PengbaoAI', version: '0.16.0' }
        }
      }

      await module.exports(context)
      expect(runtimeRequirements).toHaveBeenLastCalledWith(projectDir, 'linux', 'x64', '0.16.0+pengbao.13')
      expect(writeRuntimeManifest).toHaveBeenCalledWith(
        resourcesDir,
        {},
        { platform: 'linux', arch: 'x64', stage: 'assembled' }
      )
      expect(verifyBotRuntime).toHaveBeenCalledWith(resourcesDir, lock)
      expect(verifyBotUi).toHaveBeenCalledWith(resourcesDir, uiLock)

      await writeFile(path.join(projectDir, 'pengbao-bot.lock.json'), JSON.stringify({
        ...lock,
        version: '0.4.16'
      }))
      await expect(module.exports(context)).rejects.toThrow(/version/u)
      expect(verifyBotRuntime).toHaveBeenCalledTimes(2)

      await writeFile(path.join(projectDir, 'pengbao-bot.lock.json'), JSON.stringify(lock))
      await writeFile(path.join(projectDir, 'pengbao-bot-ui.lock.json'), JSON.stringify({
        ...uiLock,
        version: '0.4.16'
      }))
      await expect(module.exports(context)).rejects.toThrow(/UI version/u)
      expect(verifyBotUi).toHaveBeenCalledTimes(2)

      await writeFile(path.join(projectDir, 'pengbao-bot-ui.lock.json'), JSON.stringify({
        ...uiLock,
        artifactSha256: 'e'.repeat(64)
      }))
      await expect(module.exports(context)).rejects.toThrow(/sha256/u)
      expect(verifyBotUi).toHaveBeenCalledTimes(3)

      // Release configs override the packaged public version through extraMetadata.
      await writeFile(path.join(projectDir, 'pengbao-bot-ui.lock.json'), JSON.stringify(uiLock))
      context.packager.config.extraMetadata.version = '0.16.0.13'
      await module.exports(context)
      expect(runtimeRequirements).toHaveBeenLastCalledWith(projectDir, 'linux', 'x64', '0.16.0.13')
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('declares required DSH peer packages as production dependencies', async () => {
    const packageLock = JSON.parse(
      await readFile(path.join(projectRoot, 'package-lock.json'), 'utf8')
    ) as {
      packages: Record<string, { dev?: boolean; peer?: boolean }>
    }

    // A lock location is a path, so nested installs read as
    // `node_modules/<host>/node_modules/<name>`. Only the segment after the
    // last `node_modules/` names the package: without that, a third-party peer
    // that npm nested under a DSH package (rc.8 gives ui-trajectory its own
    // React 19) reads as a DSH package and trips this guard.
    const packageNameOf = (location: string): string =>
      location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length)

    const peerOnlyRuntimePackages = Object.entries(packageLock.packages)
      .filter(
        ([location, metadata]) =>
          packageNameOf(location).startsWith('@deepseek-ai/') &&
          metadata.peer === true &&
          metadata.dev !== true
      )
      .map(([location]) => packageNameOf(location))

    expect(peerOnlyRuntimePackages).toEqual([])
  })

  it('declares the desktop bots host plugin as a local installation plugin', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as {
      dependencies: Record<string, string>
      dshDesktopHostPlugins?: string[]
      build: { extraMetadata?: { dshDesktopHostPlugins?: string[] } }
    }

    expect(packageJson.dependencies['pengbao-desktop-bots']).toBe('file:packages/pengbao-desktop-bots')
    expect(packageJson.dshDesktopHostPlugins).toContain('pengbao-desktop-bots')
    expect(packageJson.build.extraMetadata?.dshDesktopHostPlugins).toEqual(packageJson.dshDesktopHostPlugins)
  })

  it('vendors upstream-new closure packages as file: production deps with no registry resolution', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { dependencies: Record<string, string> }
    const packageLockRaw = await readFile(
      path.join(projectRoot, 'package-lock.json'),
      'utf8'
    )
    const packageLock = JSON.parse(packageLockRaw) as {
      packages: Record<string, { resolved?: string; integrity?: string }>
    }

    // alpha.3 introduced these as transitive deps of shipped packages; they are
    // explicit production deps so the lockfile pins them like the rest of the
    // closure instead of letting a transitive range float.
    const promotedClosurePackages = [
      '@deepseek-ai/dsh-client-ui-schedule',
      '@deepseek-ai/dsh-deque',
      '@deepseek-ai/dsh-session-turn-outline',
      '@deepseek-ai/dsh-util-time',
      '@deepseek-ai/dsh-util-values'
    ]

    for (const packageName of promotedClosurePackages) {
      expect(packageJson.dependencies[packageName]).toBe(HARNESS_VERSION)
    }

    // Upstream publishes the official CI build to the registry, so every
    // `@deepseek-ai/dsh-*` dep is pinned to one exact version and every
    // resolution carries an integrity hash — `npm ci` stays reproducible
    // without vendoring tarballs into the repository.
    const harnessDeps = Object.entries(packageJson.dependencies).filter(
      ([name]) => name.startsWith('@deepseek-ai/dsh')
    )
    expect(harnessDeps.length).toBeGreaterThan(200)
    for (const [name, range] of harnessDeps) {
      expect(range, name).toBe(HARNESS_VERSION)
      const entry = packageLock.packages[`node_modules/${name}`]
      expect(entry?.resolved, name).toMatch(/^https?:\/\//)
      expect(entry?.integrity, name).toMatch(/^sha\d+-/)
    }

    // The vendored-tarball layout is gone; nothing may resolve from it.
    expect(packageLockRaw).not.toMatch(/file:packages\/harness-/)
  })

  it('keeps the official Harness closure at one version without promoting optional providers or test support', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { dependencies: Record<string, string> }
    const packageLock = JSON.parse(
      await readFile(path.join(projectRoot, 'package-lock.json'), 'utf8')
    ) as { packages: Record<string, { version?: string }> }

    for (const [location, metadata] of Object.entries(packageLock.packages)) {
      const name = location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length)
      if (/^@deepseek-ai\/dsh(?:-|$)/.test(name)) {
        expect(metadata.version, location).toBe(HARNESS_VERSION)
      }
    }

    const excludedHarnessPackages = [
      '@deepseek-ai/cordis-plugin-logger-console',
      '@deepseek-ai/dsh-agent-loop-testkit',
      '@deepseek-ai/dsh-client-test-runtime',
      '@deepseek-ai/dsh-client-web',
      // upstream 0.1.2-rc.1 moved this to packages/experimental/ (out of the
      // dsh family tarball set); desktop continues not to bundle it.
      '@deepseek-ai/dsh-code-runtime-python',
      '@deepseek-ai/dsh-e2b',
      '@deepseek-ai/dsh-fs-e2b',
      '@deepseek-ai/dsh-llm-mock-server',
      '@deepseek-ai/dsh-llm-replay',
      '@deepseek-ai/dsh-loader-smoke',
      '@deepseek-ai/dsh-lsp',
      '@deepseek-ai/dsh-lsp-stdio',
      '@deepseek-ai/dsh-sdk-client',
      // NOTE: @deepseek-ai/dsh-session-persistence-sqlite was removed upstream in
      // 0.1.2-alpha.3, so its exclusion assertion is gone. dsh-storage-sqlite is
      // likewise no longer in the closure but its guard is kept defensively.
      '@deepseek-ai/dsh-session-snapshot',
      '@deepseek-ai/dsh-storage-sqlite',
      '@deepseek-ai/dsh-subagent-acp',
      '@deepseek-ai/dsh-subagent-claude-code',
      '@deepseek-ai/dsh-subagent-codex',
      '@deepseek-ai/dsh-subagent-dsh-sdk',
      '@deepseek-ai/dsh-subprocess-e2b',
      '@deepseek-ai/dsh-tool-lsp',
      '@deepseek-ai/dsh-web-search-exa',
      '@deepseek-ai/dsh-web-search-perplexity'
    ]

    for (const packageName of excludedHarnessPackages) {
      expect(packageJson.dependencies[packageName]).toBeUndefined()
      expect(packageLock.packages[`node_modules/${packageName}`]).toBeUndefined()
    }
    // Official bundles own these, including retrieval and entry customization.
    // 0.2.2 no longer ships the dated deepseek-model-label-1017 web plugin.
    for (const packageName of [
      '@deepseek-ai/dsh-tool-terminal',
      '@deepseek-ai/dsh-tool-session-query',
      '@deepseek-ai/dsh-session-title-all-prompts-llm',
      '@deepseek-ai/dsh-web-deepseek-api',
      '@deepseek-ai/dsh-client-ui-entry-customization'
    ]) {
      expect(packageJson.dependencies[packageName]).toBeUndefined()
      expect(packageLock.packages[`node_modules/${packageName}`]).toBeDefined()
    }
    expect(packageLock.packages['node_modules/@anthropic-ai/claude-agent-sdk']).toBeUndefined()
    expect(packageLock.packages['node_modules/@openai/codex']).toBeUndefined()
  })

  it('uses stable platform-specific artifact names', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as {
      build: {
        artifactName: string
        asar: boolean
        asarUnpack: string[]
        afterPack?: string
        extraResources: Array<{ from: string; to: string }>
        win: { target: Array<{ target: string; arch: string[] }>; requestedExecutionLevel?: string }
        nsis: { artifactName: string; include: string }
        portable?: unknown
      }
    }
    expect(packageJson.build.artifactName).toBe('pengbao-ai-${os}-${arch}.${ext}')
    expect(packageJson.build.asar).toBe(true)
    // JavaScript stays in app.asar; only files the OS loads or executes unpack.
    expect(packageJson.build.asarUnpack).not.toContain('node_modules/**/*')
    expect(packageJson.build.asarUnpack).toEqual(expect.arrayContaining([
      '**/*.{node,dylib,dll,so,exe}',
      '**/spawn-helper',
      '**/@vscode/ripgrep-*/bin/rg',
      'node_modules/@deepseek-ai/libreoffice-kit-*/**/*'
    ]))
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/app-icon.png',
      to: 'icon.png'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/pengbao-b2-mark.png',
      to: 'pengbao-b2-mark.png'
    })
    for (const removed of [
      'build/harness-node-entry.mjs',
      'build/host-module-fallback.mjs',
      'build/windows-hidden-console.mjs',
      'build/windows-child-process-hide.mjs'
    ]) {
      expect(packageJson.build.extraResources).not.toContainEqual(expect.objectContaining({ from: removed }))
    }
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/windows-hide-console-import.mjs',
      to: 'windows-hide-console-import.mjs'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/packaged-pnpm-invocation.mjs',
      to: 'packaged-pnpm-invocation.mjs'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/office-engine-resolution.mjs',
      to: 'office-engine-resolution.mjs'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: '.build/pengbao-bot',
      to: 'pengbao-bot'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/splash.html',
      to: 'splash.html'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/startup-whale.gif',
      to: 'startup-whale.gif'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/dsh-loader.gif',
      to: 'dsh-loader.gif'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/dsh-loader-dark.gif',
      to: 'dsh-loader-dark.gif'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/pengbao-desktop.patch.yml',
      to: 'pengbao-desktop.patch.yml'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/pengbao-desktop-safe.patch.yml',
      to: 'pengbao-desktop-safe.patch.yml'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'build/web-import.html',
      to: 'web-import.html'
    })
    expect(packageJson.build.extraResources).toContainEqual({
      from: 'THIRD_PARTY_NOTICES.md',
      to: 'THIRD_PARTY_NOTICES.md'
    })
    expect(packageJson.build.nsis.artifactName).toBe(
      'pengbao-ai-windows-${arch}-setup.${ext}'
    )
    expect(packageJson.build.nsis.include).toBe('build/installer.nsh')
    expect(packageJson.build.win.target).toEqual([{ target: 'nsis', arch: ['x64'] }])
    expect(packageJson.build.win.requestedExecutionLevel).toBe('asInvoker')
    expect(packageJson.build.portable).toBeUndefined()
  })

  it('keeps update metadata on the latest channel for pre-release versions', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { build: { detectUpdateChannel?: boolean } }

    // A version like 0.8.0-rc.1 would otherwise make electron-builder write
    // rc-mac.yml / rc.yml instead of latest-mac.yml / latest.yml, which every
    // downstream release step expects by name.
    expect(packageJson.build.detectUpdateChannel).toBe(false)
  })

  it('publishes update metadata for installed desktop builds', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as {
      dependencies: Record<string, string>
      build: {
        publish: null
        win: { verifyUpdateCodeSignature: boolean; signtoolOptions: { publisherName: string } }
      }
    }
    const workflow = await readFile(
      path.join(projectRoot, '.github', 'workflows', 'release.yml'),
      'utf8'
    )

    expect(packageJson.dependencies['electron-updater']).toBeTruthy()
    expect(packageJson.build.publish).toBeNull()
    expect(packageJson.build.win.verifyUpdateCodeSignature).toBe(true)
        for (const asset of [
      'latest-mac-arm64.yml',
      'latest-mac-x64.yml',
      'latest-mac.yml',
      'latest.yml',
      'pengbao-desktop-mac-${{ matrix.arch }}.zip.blockmap',
      'pengbao-desktop-windows-x64-setup.exe.blockmap'
    ]) {
      expect(workflow).toContain(asset)
    }
    expect(workflow).toContain('merge-mac-update-metadata.mjs')
    expect(workflow).toContain('Verify release assets before publication')
    expect(workflow).toContain('verify-release-assets.mjs release-assets')
  })

  it('names signed release artifacts for the release verifier and updater feeds', () => {
    const releaseConfig = createRequire(import.meta.url)('../electron-builder.release.cjs') as {
      artifactName: string
      nsis: { artifactName: string }
      publish: Array<{ provider: string; url: string }>
      extraMetadata: { dshDesktopUpdates?: { feedUrl?: string; strategy?: string } }
    }
    const downloadConfig = createRequire(import.meta.url)('../electron-builder.download.cjs') as {
      artifactName: string
      nsis: { artifactName: string }
    }
    expect(releaseConfig.artifactName).toBe('pengbao-desktop-${os}-${arch}.${ext}')
    expect(releaseConfig.nsis.artifactName).toBe('pengbao-desktop-windows-${arch}-setup.${ext}')
    expect(releaseConfig.publish).toEqual([{ provider: 'generic', url: 'https://pengbao.ecombus.net/api/desktop/downloads/' }])
    expect(releaseConfig.extraMetadata.dshDesktopUpdates).toEqual({
      updatesBaseUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/',
      feedUrl: 'https://pengbao.ecombus.net/api/desktop/downloads/',
      strategy: 'feed'
    })
    expect(downloadConfig.artifactName).toBe('pengbao-ai-${os}-${arch}.${ext}')
    expect(downloadConfig.nsis.artifactName).toBe('pengbao-ai-windows-${arch}-setup.${ext}')
  })

  it('publishes the signed macOS update feed to OSS while keeping unsigned downloads feed-free', async () => {
    const workflow = parse(await readFile(
      path.join(projectRoot, '.github', 'workflows', 'release.yml'),
      'utf8'
    )) as {
      jobs: Record<string, { steps: Array<{ name?: string; run?: string }> }>
    }
    const publishMirror = workflow.jobs.publish?.steps.find(step =>
      step.name?.startsWith('Mirror release assets'))
    expect(publishMirror?.run).toContain('mirror-to-oss.py')
    expect(publishMirror?.run).toContain('--artifact-prefix pengbao-desktop')
    expect(publishMirror?.run).toContain('--mac-update-feed')
    const downloadMirror = workflow.jobs['publish-downloads']?.steps.find(step =>
      step.name?.startsWith('Upload and verify'))
    expect(downloadMirror?.run).toContain('mirror-to-oss.py')
    expect(downloadMirror?.run).not.toContain('--mac-update-feed')
  })

  it('keeps builder jobs from attempting implicit tag publishing', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { scripts: Record<string, string> }

    for (const script of [
      'package:mac',
      'package:mac:arm64',
      'package:mac:x64',
      'package:win',
      'package:dev:mac:arm64',
      'package:dev:mac:x64',
      'package:dev:win'
    ]) {
      expect(packageJson.scripts[script]).toContain('--publish never')
    }
  })

  it('uses the staged-directory installer for both Windows builds and signed repackaging', async () => {
    const packageJson = JSON.parse(await readFile(path.join(projectRoot, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>
      build: { nsis: { allowToChangeInstallationDirectory: boolean } }
    }
    const workflow = await readFile(path.join(projectRoot, '.github', 'workflows', 'release.yml'), 'utf8')
    expect(packageJson.scripts['package:win']).toContain('electron-builder-windows.mjs')
    expect(packageJson.scripts['package:dev:win']).toContain('electron-builder-windows.mjs')
    expect(packageJson.build.nsis.allowToChangeInstallationDirectory).toBe(true)
    expect(workflow).toContain('node scripts/release/electron-builder-windows.mjs --win --x64 --publish never')
  })

  it('packages an isolated development channel from the current workspace', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { scripts: Record<string, string> }
    const developmentConfig = createRequire(import.meta.url)('../electron-builder.dev.cjs') as {
      appId: string
      productName: string
      directories: { output: string }
      extraMetadata: { dshDesktopChannel: string }
      artifactName: string
      nsis: { artifactName: string }
    }

    expect(packageJson.scripts['package:dev:dir']).toContain('npm run build')
    expect(packageJson.scripts['package:dev:dir']).toContain('electron-builder.dev.cjs')
    expect(packageJson.scripts['package:dev:mac:arm64']).toContain('verify-target.mjs darwin arm64')
    expect(packageJson.scripts['package:dev:mac:arm64']).toContain('electron-builder.dev.cjs')
    expect(packageJson.scripts['package:dev:mac:x64']).toContain('verify-target.mjs darwin x64')
    expect(packageJson.scripts['package:dev:mac:x64']).toContain('electron-builder.dev.cjs')
    expect(packageJson.scripts['package:dev:win']).toContain('verify-target.mjs win32 x64')
    expect(packageJson.scripts['package:dev:win']).toContain('electron-builder.dev.cjs')
    expect(packageJson.scripts['package:dev:win']).toContain('--publish never')
    expect(developmentConfig.appId).toBe('net.ecombus.pengbao.desktop.dev')
    expect(developmentConfig.productName).toBe('Pengbao AI Dev')
    expect(developmentConfig.directories.output).toBe('dist-dev')
    expect(developmentConfig.extraMetadata.dshDesktopChannel).toBe('development')
    expect(developmentConfig.artifactName).toBe('pengbao-ai-dev-${os}-${arch}.${ext}')
    expect(developmentConfig.nsis.artifactName).toBe('pengbao-ai-dev-windows-${arch}-setup.${ext}')
  })

  it('builds the official package from the transplanted shell', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(projectRoot, 'package.json'), 'utf8')
    ) as { scripts: Record<string, string>, build: { extraMetadata?: { main?: string } } }
    const officialVite = await readFile(path.join(projectRoot, 'electron.vite.config.ts'), 'utf8')

    expect(packageJson.scripts['build:shell']).toBeUndefined()
    expect(packageJson.scripts['package:shell:mac:arm64']).toBeUndefined()
    expect(packageJson.scripts.build).toContain('electron-vite build')
    expect(officialVite).toContain("resolve('src/main/shell/app.ts')")
    expect(officialVite).toContain("resolve('src/host/index.ts')")
    expect(officialVite).toContain("resolve('src/preload/app.ts')")
    expect(officialVite).not.toContain('src/main/index.ts')
    expect(officialVite).not.toContain('src/preload/index.ts')
    expect(officialVite).not.toContain('electron.vite.shell.config.ts')
  })

  it('builds and publishes every supported platform', async () => {
    const workflow = await readFile(
      path.join(projectRoot, '.github', 'workflows', 'release.yml'),
      'utf8'
    )

    expect(workflow).toContain('runner: macos-15')
    expect(workflow).toContain('runner: macos-15-intel')
    expect(workflow).toContain('runs-on: windows-2022')
    expect(workflow).toContain('--publish never --config electron-builder.dev.cjs')
    expect(workflow).toContain('Smoke test packaged Windows Harness')
    expect(workflow).toContain('$sourceExecutable = Get-Item $env:SMOKE_EXE')
    expect(workflow).toContain("$isolatedApp = Join-Path $env:RUNNER_TEMP")
    expect(workflow).toContain('$executable = Join-Path $isolatedApp $sourceExecutable.Name')
    expect(workflow).toContain('Packaged koffi native binding failed (exit code $koffiExitCode).')
    expect(workflow).toContain("'dist-dev\\win-unpacked\\Pengbao AI Dev.exe'")
    expect(workflow).toContain('check-workbench-install.mjs "$executable"')
    expect(workflow).toContain('$process.Kill($true)')
    const acceptance = await readFile(path.join(projectRoot, 'scripts/verify/check-workbench-install.mjs'), 'utf8')
    expect(acceptance).toContain('Packaged Windows Harness smoke test passed.')
    expect(acceptance).toContain('window.dshDesktopBoot.ready()')
    expect(acceptance).toContain("rpc('workspace/create'")
    expect(acceptance).toContain("rpc('session/create'")
    expect(acceptance).toContain('readyAfter20Seconds: true')
    expect(workflow).toContain('version:')
    expect(workflow).not.toContain('signed_version:')
    expect(workflow).toContain('mode:')
    expect(workflow).toContain('name: windows-x64-dev')
    expect(workflow).toContain('name: windows-x64\n')
    expect(workflow).toContain('dist/pengbao-desktop-windows-x64.runtime.json')
    expect(workflow).toContain('dist-dev/pengbao-ai-dev-windows-x64-setup.exe')
    expect(workflow).toContain('pengbao-desktop-mac-${{ matrix.arch }}.dmg')
    expect(workflow).toContain('normalize-release-version.mjs')
    expect(workflow).not.toContain('npm version --no-git-tag-version --allow-same-version "${{ github.ref_name }}"')
  })

  it('signs and notarizes both macOS architectures on tag releases', async () => {
    const workflow = await readFile(
      path.join(projectRoot, '.github', 'workflows', 'release.yml'),
      'utf8'
    )

    for (const secret of [
      'DESKTOP_CSC_LINK',
      'DESKTOP_CSC_KEY_PASSWORD',
      'DESKTOP_APPLE_API_KEY',
      'DESKTOP_APPLE_API_KEY_ID',
      'DESKTOP_APPLE_API_ISSUER',
      'DESKTOP_APPLE_TEAM_ID'
    ]) {
      expect(workflow).toContain(`secrets.${secret}`)
    }
    expect(workflow.match(/Prepare macOS signing keychain/g)).toHaveLength(1)
    expect(workflow.match(/xcrun stapler validate/g)).toHaveLength(2)
    expect(workflow.match(/xcrun notarytool submit/g)).toHaveLength(1)
    expect(workflow.match(/CSC_IDENTITY_AUTO_DISCOVERY: 'false'/g)).toHaveLength(3)
    expect(workflow).not.toContain("CSC_LINK: ''")
    const config = parse(workflow)
    expect(config.jobs.macos.strategy['fail-fast']).toBe(false)
    expect(config.jobs.macos.strategy.matrix.include).toEqual([
      { arch: 'arm64', label: 'Apple Silicon', runner: 'macos-15', 'app-directory': 'mac-arm64', artifact: 'macos-apple-silicon' },
      { arch: 'x64', label: 'Intel', runner: 'macos-15-intel', 'app-directory': 'mac', artifact: 'macos-intel' }
    ])
    expect(config.jobs.macos['runs-on']).toBe('${{ matrix.runner }}')
    expect(config.jobs.publish.needs).toContain('macos')
    expect(config.jobs.publish.if).toContain("needs.macos.result == 'success'")
    expect(config.jobs['publish-prerelease']).toBeUndefined()
    expect(workflow).toMatch(
      /windows-x64:\r?\n\s+name: Windows x64\r?\n(?:[\s\S]*?)runs-on: windows-2022\r?\n\s+steps:/
    )
  })

  it('builds once before shared checks and each native packaging job', async () => {
    const workflow = parse(await readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')) as {
      jobs: Record<string, { steps: Array<{ run?: string; uses?: string; with?: Record<string, unknown> }> }>
    }
    for (const name of ['macos', 'windows-x64']) {
      const steps = workflow.jobs[name]?.steps ?? []
      const buildIndex = steps.findIndex(step => step.run === 'npm run build')
      const testIndex = steps.findIndex(step => step.run?.startsWith('npx --no-install vitest run'))
      expect(buildIndex).toBeGreaterThanOrEqual(0)
      expect(testIndex).toBeGreaterThan(buildIndex)
      expect(steps.filter(step => step.run === 'npm run build')).toHaveLength(1)
      const packages = steps.filter(step => step.run?.includes('--publish never'))
      expect(packages).toHaveLength(3)
      for (const step of packages) {
        expect(step.run).toContain('verify-target.mjs')
        expect(step.run).not.toContain('npm run build')
      }
      for (const step of steps.filter(step => step.uses === 'actions/upload-artifact@v4' && step.with?.['if-no-files-found'] === 'error')) {
        expect(step.with?.['compression-level']).toBe(0)
      }
    }
  })

  it('publishes unsigned Windows release packages directly from the Windows build job', async () => {
    const workflowText = await readFile(
      path.join(projectRoot, '.github', 'workflows', 'release.yml'),
      'utf8'
    )
    const workflow = parse(workflowText) as {
      jobs: Record<string, {
        needs?: string[]
        steps?: Array<{ name?: string; uses?: string; run?: string; with?: Record<string, unknown> }>
      } | undefined>
    }

    expect(workflowText).not.toContain('DESKTOP_WINDOWS_SIGNING_PIN')
    expect(workflowText).not.toContain('self-hosted')
    expect(workflowText).not.toContain('windows-x64-unsigned')
    expect(workflowText).not.toContain('sign-windows')
    const upload = workflow.jobs['windows-x64']?.steps?.find(step => step.with?.name === 'windows-x64')
    expect(upload?.with?.path).toContain('dist/pengbao-desktop-windows-x64-setup.exe')
    expect(upload?.with?.path).toContain('dist/latest.yml')
    expect(upload?.with?.path).toContain('dist/pengbao-desktop-windows-x64.runtime.json')
    const record = workflow.jobs['windows-x64']?.steps?.find(step => step.name === 'Record unsigned Windows runtime bytes')
    expect(record?.run).toContain('final-runtime-manifest.cjs verify')
    expect(workflow.jobs.publish?.needs).toContain('windows-x64')
  })

  it('publishes only after both platform builds succeed', async () => {
    const { jobs } = parse(await readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')) as {
      jobs: Record<string, { needs?: string | string[]; if?: string }>
    }
    expect(jobs['sign-windows']).toBeUndefined()
    expect(jobs.publish?.needs).toEqual(['validate-dispatch', 'macos', 'windows-x64'])
    expect(jobs.publish?.if).toContain("needs.macos.result == 'success'")
    expect(jobs.publish?.if).toContain("needs['windows-x64'].result == 'success'")
    expect(jobs['windows-x64']?.needs).toEqual(['validate-dispatch', 'windows-tests'])
  })

  it('has no persistent self-hosted jobs and keeps npm caches on hosted build jobs', async () => {
    const { jobs } = parse(await readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')) as {
      jobs: Record<string, {
        'runs-on'?: string | string[]
        steps: Array<{ uses?: string; with?: { cache?: string }; 'timeout-minutes'?: number }>
      }>
    }
    const persistentJobs = Object.values(jobs).filter(job =>
      Array.isArray(job['runs-on']) && job['runs-on'].includes('self-hosted')
    )
    expect(persistentJobs).toHaveLength(0)
    for (const name of ['macos', 'windows-x64']) {
      const setup = jobs[name]?.steps.find(step => step.uses?.startsWith('actions/setup-node@'))
      expect(setup?.with?.cache).toBe('npm')
    }
  })

  it('does not change Windows security settings during installation', async () => {
    const installer = await readFile(path.join(projectRoot, 'build', 'installer.nsh'), 'utf8')
    expect(installer).not.toMatch(/Add-MpPreference|HKLM|ExecShell\s+"runas"/)
    expect(installer).not.toMatch(/RequestExecutionLevel\s+highest/)
  })

  it('routes README downloads through the website without direct asset links', async () => {
    const readmes = await Promise.all(
      ['README.md', 'README.zh.md', 'README.en.md', 'README.ja.md', 'README.ru.md', 'README.es.md', 'README.pt.md'].map((file) =>
        readFile(path.join(projectRoot, file), 'utf8')
      )
    )

    for (const readme of readmes) {
      expect(readme).toMatch(/\[[^\]]+\]\(https:\/\/(?:www\.)?dshdesktop\.com\/(?:[a-z]{2}\/)?(?:#download)?\)/)
      expect(readme).not.toContain('| Platform | Package | Download |')
      expect(readme).not.toContain('| 平台 | 安装包 | 下载 |')
      expect(readme).not.toContain('Coming soon')
      expect(readme).not.toContain('即将发布')
      for (const asset of releaseAssets) {
        expect(readme).not.toContain(`releases/latest/download/${asset}`)
      }
    }
  })
})

describe('release workflow modes', () => {
  const load = () =>
    readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')

  it('offers only development, download, signed and publish modes', async () => {
    const yml = await load()
    expect(yml).toContain('  - development')
    expect(yml).toContain('  - download')
    expect(yml).toContain('  - signed')
    expect(yml).toContain('  - release')
    expect(yml).toContain('  - publish')
    expect(yml).not.toContain('  - prerelease')
    expect(yml).not.toContain('  - resign')
    expect(yml).not.toContain('prerelease_tag:')
    expect(yml).not.toContain('windows_prerelease_tag')
    expect(yml).toContain('normalize-release-version.mjs')
    expect(yml).toContain('vX.Y.Z[.N]')
    expect(yml).toContain('release requires target=all')
    expect(yml).not.toContain('npm version --no-git-tag-version --allow-same-version "${{ inputs.version }}"')
  })

  it('gates signed builds on version input and keeps publish for tag runs and recovery', async () => {
    const yml = await load()
    expect(yml).not.toContain('\n  sign-windows:')
    const publishJob = yml.slice(yml.indexOf('\n  publish:'))
    expect(publishJob).toContain("startsWith(github.ref, 'refs/tags/v')")
    expect(publishJob).toContain("inputs.mode == 'publish'")
    expect(publishJob).toContain("inputs.version == ''")
    expect(yml).toContain('validate-dispatch:')
    expect(yml).toContain('requires a non-v semver version')
    expect(yml).toContain("inputs.mode == 'signed'")
  })

  it('does not reference ModelScope, Feishu or Copilot in the release workflow', async () => {
    const yml = await load()
    for (const forbidden of ['ModelScope', 'modelscope', 'MODELSCOPE_TOKEN', 'FEISHU', 'feishu', 'MODELS_TOKEN', 'copilot']) {
      expect(yml).not.toContain(forbidden)
    }
    expect(yml).not.toContain('publish-prerelease:')
    expect(yml).not.toContain('publish-signed-test:')
    expect(yml).not.toContain('releases/prerelease/')
  })

  it('parametrises the Windows smoke test executable', async () => {
    const yml = await load()
    expect(yml).toContain('SMOKE_EXE')
    const acceptance = await readFile(path.join(projectRoot, 'scripts/verify/check-workbench-install.mjs'), 'utf8')
    expect(acceptance).toContain('workbenchInstallIsolation(process.platform, isolationRoot, process.env)')
    expect(acceptance).toContain('await verifyIsolatedProfile()')
  })
})

describe('OSS-only publication', () => {
  it('mirrors release assets to OSS and fails when OSS credentials are missing', async () => {
    const yml = await readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')
    const publishJob = yml.slice(yml.indexOf('\n  publish:'))
    expect(publishJob).toContain('mirror-to-oss.py')
    expect(publishJob).toContain('--artifact-prefix pengbao-desktop --mac-update-feed')
    expect(publishJob).toContain("echo \"::error::Missing OSS_ACCESS_KEY_ID\"")
    expect(publishJob).toContain("echo \"::error::Missing OSS_SECRET_ACCESS_KEY\"")
    expect(publishJob).not.toContain('exit 0')
    expect(yml).not.toContain('releases/archive/')
    expect(yml).not.toContain('releases/versions.json')
    expect(yml).not.toContain('Create or update release')
  })
})

describe('GitHub release notes are not generated', () => {
  it('does not create GitHub releases or generate release notes', async () => {
    const yml = await readFile(path.join(projectRoot, '.github/workflows/release.yml'), 'utf8')
    expect(yml).not.toContain('RELEASE_NOTES_MODEL')
    expect(yml).not.toContain('github_release_notes.py')
    expect(yml).not.toContain('gh release create')
    expect(yml).not.toContain('--generate-notes')
    expect(yml).not.toContain('--notes-file')
    expect(yml).not.toContain('copilot')
  })
})
