import { requireDesktopPlatform } from '../../shared/desktop-platform'
import { attachDesktopProductWindow, readDesktopProductMobileExtension, disposeDesktopProduct, readDesktopProductEnvironment, startDesktopProduct } from './product-runtime'
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, powerMonitor, protocol, safeStorage, session, shell, Tray, type IpcMainInvokeEvent, type MenuItemConstructorOptions } from 'electron'
import { desktopVersion } from '../../shared/desktop-version'
import { PengbaoClient, type PengbaoModel, type PengbaoSession } from '../enterprise/client'
import { PengbaoAccountController } from '../enterprise/account-controller'
import { createAccountSwitchMenu } from '../enterprise/account-switch-menu'
import { registerPengbaoAccountIpc } from '../enterprise/account-ipc'
import { closePengbaoAccountWindow, createPengbaoAccountWindow } from '../enterprise/account-window'
import { PENGBAO_PRODUCT, pengbaoAccountId, pengbaoAccountPaths, pengbaoRelayUrl } from '../enterprise/config'
import {
  assertServableModels,
  preparePengbaoProviderOverlay,
  removePengbaoProviderOverlay
} from '../enterprise/provider-overlay'
import { preparePengbaoMcpOverlay, removePengbaoMcpOverlay } from '../enterprise/mcp-overlay'
import { preparePengbaoWorkbenchMarketOverlay, removePengbaoWorkbenchMarketOverlay } from '../enterprise/workbench-market-overlay'
import { preparePengbaoTeamPluginMarketOverlay, removePengbaoTeamPluginMarketOverlay } from '../enterprise/team-plugin-market-overlay'
import { preparePengbaoBotMarketOverlay, removePengbaoBotMarketOverlay } from '../enterprise/bot-market-overlay'
import {
  preparePengbaoBotRuntimeOverlay,
  readBotRuntimeSettings,
  removePengbaoBotRuntimeOverlay
} from '../enterprise/bot-runtime-overlay'
import { preparePengbaoWebSearchOverlay, removePengbaoWebSearchOverlay } from '../enterprise/web-search-overlay'
import { createPengbaoKnowledgeClient, type PengbaoKnowledgeClient } from '../enterprise/knowledge'
import { createPengbaoEcombusBindingClient, type PengbaoEcombusBindingClient } from '../enterprise/ecombus-binding'
import {
  createPengbaoEcombusActionsClient,
  EcombusActionConfirmationStore,
  injectEcombusConfirmationArguments,
  type PengbaoEcombusActionsClient
} from '../enterprise/ecombus-actions'
import { createKnowledgePluginKeyStore, ensureKnowledgePluginKey, revokeKnowledgePluginKey } from '../enterprise/knowledge-plugin-key'
import { createKnowledgeIpc } from './knowledge-ipc'
import { createTaskArtifactService } from '../enterprise/task-artifacts'
import { createLibraryPinStore, pinStoragePath } from '../enterprise/library-pins'
import { createKnoxMailIpc, createNodeCliRunner, resolveKnoxMailCli } from './knox-mail-ipc'
import {
  ECOMMBUS_LOGIN_URL,
  EcombusLoginController,
  EcombusLoginError,
  UTOPER_LOGIN_URL
} from '../enterprise/ecombus-login'
import { createElectronEcombusLoginWindow } from '../enterprise/ecombus-login-window'
import { createEcombusBindingIpc } from './ecombus-binding-ipc'
import { createEcombusActionsIpc } from './ecombus-actions-ipc'
import { startPengbaoGateway, type PengbaoGateway } from '../enterprise/gateway'
import { resolveBotIdentity } from '../enterprise/bot-identity'
import type { BotBridgeIdentity, BotBridgeLease } from '../enterprise/bot-bridge'
import { createManualEndpointStore } from '../enterprise/manual-endpoint-store'
import { pengbaoSecretStore } from '../enterprise/secret-store'
import { createFileSessionStore } from '../enterprise/session-store'
import { discoverModelServiceConsumers, type ModelServiceConsumer } from '../profile/model-service-discovery'
import { prepareHostDisabledPluginsPatch } from '../profile/host-disabled-plugins'
import { ensurePluginMarketDefaults } from '../profile/plugin-market-defaults'
import { resolveHostPluginState } from '../profile/host-plugin-selection'
import { prepareHostPluginSourcesPatch, repairDesktopImagegenSource } from '../profile/host-plugin-sources'
import {
  BUILTIN_IMAGEGEN,
  BUILTIN_IMAGE_GENERATION,
  prepareProfileBundleForHostEnable,
  profileHasEnabledBundle,
  setHostPluginEnabled
} from '../profile/host-plugin-state'
import type { PrivateHandoffPacket } from './backend/host-process'
import { DesktopStorageManager } from '../profile/desktop-storage'
import { prepareDesktopProfileForHost } from './profile-startup'
import { resolveBundledBotRuntime } from '../profile/bot-runtime-bundle'
import { ShellProfileMaintenance } from './profile-maintenance'
import { FATAL_REPORT_NAME, recordFatalFailure, redactFatalText } from '../recovery/fatal-entry'
import { restoreLegacyModelLists } from '../profile/legacy-model-list'
import { migrateWebProfile } from '../profile/profile-rename'
import { desktopDiagnostics, initializeDesktopService } from '../desktop-service'
import { emptyGpuExitContext, type GpuExitContext } from '../gpu-fallback'
import { appBundlePathFromExecutable, quarantineAppBundleLaunchAgents } from '../desktop-service/launch-agent-audit'
import { DESKTOP_SCHEME, installDesktopProtocol } from '../desktop-protocol'
import { normalRelaunchArguments, relaunchArguments, shouldStartInSafeMode } from '../safe-mode'
import { RepairDrafts } from '../repair-drafts'
import { RepairAgentService } from '../repair-agent'
import { RepairSessionStore } from '../recovery/repair-agent-sessions'
import { decodeSpeech } from './audio-decoder'
import { AccountRelay } from '../mobile/account-relay'
import { LanMobileBridge } from '../mobile/lan-mobile-bridge'
import { createFilePairingPinStore, pairingPinStorePath } from '../mobile/pairing-pin-store'
import { ensureSafeModeProfile, SAFE_MODE_PROFILE } from '../recovery/safe-mode-profile'
import { checkForUpdates, getUpdateStatus, registerUpdateHandlers, startUpdateManager } from '../update/update-manager'
import { aboutDetail, bundledHarnessVersion } from '../version-info'
import {
  resolveHarnessLocale,
  type HarnessLocale
} from '../application-locale'
import { defaultWebHome, type WebHomePreview } from '../profile/web-home-import'
import { developmentEnvironment, skipBlockingWindowsDevHmr } from '../development-environment'
import { loadDesktopProductEntry } from './product-entry'
import { desktopBrandLogoPaths } from './brand-logo'
import { workspaceDirectoryPrompt } from './directory-picker'
import { clearNativeLocaleAttempt, confirmNativeLocaleRestart, NativeDirectoryPicker, nativeLocaleRelaunchArguments, shouldCalibrateNativeLocale } from './native-locale'
import { nativeLocaleMessages } from './native-locale-messages'
import { savedDesktopLocaleValue } from './desktop-locale-preference'
import { inheritMissingDesktopTheme, savedDesktopThemePreference } from './desktop-theme-preference'
import { desktopLocale as matchDesktopLocale, desktopLanguageState, effectiveNativeLocale, legacyLocale } from '../../shared/desktop-locale'
import { updateText } from '../../shared/desktop-update-messages'
import { desktopDailyText } from '../../shared/desktop-daily-messages'
import { desktopMenuMessages } from './menu-messages'
import { usesDesktopCaption, type DesktopMenuCommand } from '../../shared/desktop-menu'
import { parseWindowsMenuRequest, windowsMenuTemplate } from '../windows-menu'
import { applyMacosWindowBackdrop } from '../macos-window-backdrop'
import { desktopWindowChrome, windowsChromeBackground, windowsTitleBarOverlay } from './window-chrome'
import { buildWebImportViewModel } from '../web-import-view'
import { DesktopBackendController } from './backend/backend-controller'
import { DesktopBootSession, retainDesktopBoot } from './backend/boot-session'
import { DesktopHostFatalError, DesktopHostProcess } from './backend/host-process'
import { crashUploadProfile, createCrashUpload } from './crash-upload'
import { HarnessLog } from './harness-log'
import { continueAfterHostStartup, createHostFailureIntake } from './host-failure-intake'
import { readDesktopLoginShellEnvironment, resolveDesktopLoginShellConfig } from './backend/login-shell-environment'
import { attachDesktopStorage } from './desktop-storage-bridge'
import { ENTERPRISE_URL, aboutUsesPage, buildDarwinDesktopMenu, buildWindowsApplicationMenu, externalUrlToOpen, insertFileMenu, shortcutFileMenuLabels } from './enterprise-menu'
import { installDesktopShortcuts, type DesktopShortcutController } from './keyboard'
import { installDesktopFileDrag } from './file-drag'
import { runQuitSteps } from './quit-steps'
import { DesktopQuitConfirmation } from './quit-confirmation'
import { SidebarBrowserGuests } from '../sidebar-browser'
import { SIDEBAR_BROWSER_IPC } from '../../shared/sidebar-browser'
import { officeLaunchPaths, resolvePrimaryRuntime } from './office-launch'
import { isSplashPageUrl } from './splash-page'
import { HarnessRestartSessions, resumeHarnessRestart, runHarnessRestart, type HarnessRestartSteps } from './harness-restart'
import { isWebImportPageUrl, offerWebHomeImport, readWebImportAction, type WebImportChoice } from './web-import-offer'
import { resolveDesktopPaths } from './paths'
import { writeDesktopProductPatch } from './product-patch'
import {
  desktopMobilePort,
  hostSessionCookie,
  loopbackHarnessOrigin,
  mobileOpenFailure,
  SAFE_MODE_RENDERER_FLAG
} from './mobile-pairing'
import { presentMobilePairing } from './mobile-window'
import { DESKTOP_PROFILE } from './safe-mode-page'
import { isStartupRecoveryPageUrl, loadStartupRecoveryPlan, readStartupRecoveryNavigation, recordStartupRepairRound, startupRecoveryTargets } from './startup-recovery'
import { runStartupRecovery } from './startup-recovery-session'
import { OperationJournal } from './operation-journal'
import { pluginOperationDirectory } from './plugin-operations'
import { pruneCrashReports, RendererConsoleTail, writeCrashReport, type CrashReportSource } from './crash-report'
import { runOperationReportJob, type OperationReportJobResult } from './operation-report-job'
import { evaluatePluginMarketCompatibility, type PluginHealthReport } from '../recovery/plugin-market-check'
import { listInstalledProfilePlugins } from '../recovery/plugin-recovery'
import { upgradePluginToGeneration } from '../profile/plugin-upgrade'
import {
  cleanupVerifiedRemovalBackup,
  resolvePluginRemovalBackup,
  restorePluginRemovalBackup,
  snapshotPluginRemovalLedger
} from '../profile/plugin-removal'
import { electronNodeExecutable } from './backend/electron-node-executable'
import { prependEnvironmentPath } from './backend/node-environment'
import { ensureProfilePnpmShim } from '../profile/profile-plugin-command'
import { installedPluginVersion, pluginPnpmRunnerPath, pnpmEntryPath, upgradeTargets } from './plugin-maintenance'
import { applyRepairNavigation, safeModeRepairPrompt, sidebarRepairPrompt } from './repair-session'
import { runSafeModeManager } from './safe-mode-manager'
import { DESKTOP_IPC, SCHEME, assertDesktopSender } from './window/ipc'
import { MIN_WINDOW_HEIGHT, MIN_WINDOW_WIDTH, WindowStateManager } from './window/window-state'
import { dispatchAppDocument, removeLegacyHostCookies } from './window/web-document'
import { LOOPBACK_SOCKET_FILTER, loopbackSocketHeaderPatch } from './window/loopback-socket-headers'
import { desktopFileUrl } from '../desktop-navigation'
import {
  applyPersistedGpuFallback,
  attachBackgroundClose,
  attachMainWindowRecovery,
  DesktopStability,
  handleDesktopHostFailure,
  type PageRecovery
} from './stability-session'

protocol.registerSchemesAsPrivileged([{
  scheme: SCHEME,
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true,
    stream: true,
    codeCache: true
  }
}, {
  scheme: DESKTOP_SCHEME,
  privileges: {
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true,
    stream: true,
    codeCache: true
  }
}])

let cachedDesktopPackageMetadata: { value: unknown } | undefined

function readDesktopPackageMetadata(): unknown {
  if (cachedDesktopPackageMetadata !== undefined) return cachedDesktopPackageMetadata.value
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'))
    cachedDesktopPackageMetadata = { value: parsed }
    return parsed
  } catch (error) {
    // Identity must never silently fall back to a different data directory.
    throw new Error('Unable to read Desktop product identity metadata.', { cause: error })
  }
}

function desktopDevelopmentBuild(metadata: unknown = readDesktopPackageMetadata()): boolean {
  if (!app.isPackaged) return true
  return typeof metadata === 'object' && metadata !== null && (metadata as Record<string, unknown>).dshDesktopChannel === 'development'
}

// False until userData points at the configured identity. Fatal handling must not
// write recovery or crash records while paths still resolve to Electron defaults.
let desktopIdentityConfigured = false

function configureDesktopIdentity(): void {
  const development = desktopDevelopmentBuild()
  const environment = developmentEnvironment(development, 43129)
  app.setName(development ? `${PENGBAO_PRODUCT.nameEn} Dev` : PENGBAO_PRODUCT.nameEn)
  // A development override isolates concurrent worktrees. Production keeps the
  // stable Pengbao data directory so ordinary upgrades retain the account store.
  const userData = development && environment.userData !== undefined
    ? environment.userData
    : join(app.getPath('appData'), development ? `${PENGBAO_PRODUCT.dataDirectory}-dev` : PENGBAO_PRODUCT.dataDirectory)
  app.setPath('userData', userData)
  desktopIdentityConfigured = true
}

// The lock owner must answer later launches from the moment it holds the lock;
// the real handler replaces this once the main window controller exists.
let focusExistingInstance: () => void = () => {}

// Attach before app.whenReady so a main-process exception during startup is queued.
// Every packaged build reports, including dshDesktopChannel=development. Unpackaged dev does not.
let readGpuExitContext: () => GpuExitContext = () => emptyGpuExitContext()
let reportStartupFailure: (error: unknown) => void = () => {}

let quitting = false
let skipQuitConfirmation = false
let sessionEnding = false
let pageRecovery: PageRecovery | undefined
let windowState: WindowStateManager | undefined
let windowsTray: Tray | undefined
let backendReady = false
let recoveryReceiver: ((url: string) => void) | undefined
const rendererConsole = new RendererConsoleTail()
let activeOperationJournal: OperationJournal | undefined
let operationReportJob: Promise<OperationReportJobResult> | undefined
let operationReportAbort: AbortController | undefined
let operationReportsStopping = false

type ActiveAccount = ReturnType<typeof pengbaoAccountPaths>

let activeAccount: ActiveAccount | undefined
let accountWindow: BrowserWindow | undefined
let accountController: PengbaoAccountController | undefined
let accountClient: PengbaoClient | undefined
let accountGateway: PengbaoGateway | undefined
let knowledgeClient: PengbaoKnowledgeClient | undefined
let knowledgePluginKey: string | undefined
let stopTaskArtifactService: (() => Promise<void>) | undefined
let stopLibraryPinStore: (() => Promise<void>) | undefined
let ecombusBindingClient: PengbaoEcombusBindingClient | undefined
let ecombusLoginController: EcombusLoginController | undefined
let utoperBindingClient: PengbaoEcombusBindingClient | undefined
let utoperLoginController: EcombusLoginController | undefined
let ecombusActionsClient: PengbaoEcombusActionsClient | undefined
/** User-confirmed action credentials stay in Main until the MCP execute_action call. */
const ecombusActionConfirmations = new EcombusActionConfirmationStore()
let accountModels: readonly PengbaoModel[] = []
let accountCleanupBlocked = false
let accountRelay: AccountRelay | undefined
let stopLanBridge: (() => Promise<void>) | undefined
let accountSwitching = false
let accountPagePath: string | undefined
let accountGateResolve: (() => void) | undefined
let stopAccountBackend: (() => Promise<void>) | undefined
let flushAccountStorage: (() => void) | undefined
let privateAudioLease: { revoke(): void } | undefined
let privateModelServiceGrant: { revoke(): void } | undefined
let privateImageLease: { revoke(): void } | undefined
let privatePluginConfigurationLease: { revoke(): void } | undefined
let privateMcpLease: { revoke(): void } | undefined
let privateWorkbenchMarketLease: { revoke(): void } | undefined
let privateTeamPluginMarketLease: { revoke(): void } | undefined
let privateBotMarketLease: { revoke(): void } | undefined
let privateBotWorkspaceLease: { revoke(): void } | undefined
let privateBotBridgeLease: BotBridgeLease | undefined
let privateWebSearchLease: { revoke(): void } | undefined
let activeBotIdentity: BotBridgeIdentity | undefined

function accountRequired(): void {
  if (activeAccount === undefined || accountCleanupBlocked) throw new Error('No verified Pengbao account is active')
}

function accountHome(): string {
  accountRequired()
  return activeAccount!.home
}

function accountRoot(): string {
  return dirname(accountHome())
}

/**
 * Account-scoped Harness home. Before sign-in this resolves to a quarantine
 * directory so fatal reports cannot land in another identity's tree.
 */
function harnessHome(): string {
  return activeAccount?.home ?? join(app.getPath('userData'), 'accounts', 'unselected', 'harness')
}

function showAccountWindow(): void {
  if (quitting) return
  if (accountWindow !== undefined && !accountWindow.isDestroyed()) {
    accountWindow.show()
    accountWindow.focus()
    return
  }
  if (accountPagePath === undefined) return
  const window = createPengbaoAccountWindow({
    preloadPath: fileURLToPath(new URL('../preload/account.cjs', import.meta.url)),
    htmlPath: accountPagePath
  })
  accountWindow = window
  window.on('closed', () => {
    if (accountWindow === window) accountWindow = undefined
    // Signing in is the only path out of the account surface.
    if (activeAccount === undefined && !quitting) app.quit()
  })
}

function revokeBotBridgeLease(): void {
  const lease = privateBotBridgeLease
  privateBotBridgeLease = undefined
  lease?.revoke()
}

function notifyBotBridge(payload: Record<string, unknown>): void {
  const title = typeof payload.title === 'string' && payload.title.trim() !== '' ? payload.title.trim() : '鹏宝工作团队'
  const body = typeof payload.message === 'string' ? payload.message : ''
  try {
    if (Notification.isSupported()) {
      new Notification({ title, body }).show()
    }
  } catch {
    // Desktop notification is best-effort; the approval/status stays in the Bot panel.
  }
}

/**
 * Start the account's only outbound model link and resolve the boot gate.
 * The gateway holds the JWT, binds loopback only, and mints one per-launch
 * capability token; the token never leaves module memory.
 */
async function activateAccount(signedIn: PengbaoSession): Promise<void> {
  if (accountCleanupBlocked || activeAccount !== undefined) throw new Error('Account switch requires a clean restart')
  if (accountClient === undefined) throw new Error('Account client is unavailable')
  const initialActivation = accountGateResolve !== undefined
  activeAccount = pengbaoAccountPaths(app.getPath('userData'), signedIn.user.id)
  activeBotIdentity = {
    id: signedIn.user.id,
    name: signedIn.user.name || signedIn.user.email || signedIn.user.id,
    teams: [],
    isAdmin: signedIn.user.role === 'admin'
  }
  const endpointStore = createManualEndpointStore(
    join(dirname(activeAccount.home), 'gateway-endpoint.json'),
    pengbaoSecretStore(safeStorage)
  )
  const storedEndpoint = await endpointStore.load()
  const manualToken = storedEndpoint?.token ?? randomBytes(32).toString('base64url')
  ecombusActionConfirmations.clear()
  accountGateway = await startPengbaoGateway({
    jwt: signedIn.token,
    decodeSpeech: async audio => {
      const window = BrowserWindow.getAllWindows().find(view => tracksApplicationZoom(view.webContents.getURL()))
      if (!window) throw new Error('Workspace unavailable')
      return decodeSpeech(window.webContents, audio)
    },
    listenPort: storedEndpoint?.port,
    manualToken,
    injectMcpToolArguments: (toolName, args) =>
      injectEcombusConfirmationArguments(ecombusActionConfirmations, toolName, args),
    onFailure: failure => console.error('[pengbao-gateway]', JSON.stringify(failure)),
    onImageFailure: failure => console.error('[pengbao-image-gateway]', JSON.stringify(failure)),
    onModelDenial: denial => console.error('[pengbao-gateway]', JSON.stringify(denial)),
    botBridge: {
      getIdentity: () => activeBotIdentity,
      onNotify: payload => notifyBotBridge(payload),
      onApprovalRequest: approval => notifyBotBridge({
        title: '待你确认：网页更新',
        message: typeof approval.proposed === 'object' && approval.proposed !== null && typeof (approval.proposed as Record<string, unknown>).summary === 'string'
          ? (approval.proposed as Record<string, unknown>).summary
          : '退款巡检需要你的审批。'
      })
    }
  })
  void resolveBotIdentity(signedIn.user, signedIn.token).then(identity => {
    if (activeAccount !== undefined && activeBotIdentity?.id === identity.id) activeBotIdentity = identity
  }).catch(() => undefined)
  knowledgeClient = createPengbaoKnowledgeClient({ token: signedIn.token })
  ecombusBindingClient = createPengbaoEcombusBindingClient({ token: signedIn.token, businessLine: 'ecombus' })
  utoperBindingClient = createPengbaoEcombusBindingClient({ token: signedIn.token, businessLine: 'utoper' })
  ecombusActionsClient = createPengbaoEcombusActionsClient({ token: signedIn.token })
  if (storedEndpoint === undefined || storedEndpoint.port !== accountGateway.port || storedEndpoint.token !== manualToken) {
    try {
      await endpointStore.save({ port: accountGateway.port, token: manualToken })
    } catch (error) {
      console.warn('[pengbao-gateway] manual endpoint persistence failed', error instanceof Error ? error.message : 'unknown')
    }
  }
  accountModels = await accountClient.models()
  assertServableModels(accountModels)
  await removePengbaoProviderOverlay(accountHome())
  if (initialActivation) {
    accountGateResolve?.()
    accountGateResolve = undefined
    return
  }
  // Signing in again after a runtime sign-out cannot restart the closed
  // DesktopBackendController in this process; relaunch so the new account gets
  // a fresh Host instead of leaving the workspace disconnected.
  skipQuitConfirmation = true
  app.relaunch()
  app.quit()
}

function revokeWorkbenchMarketLease(): void {
  const lease = privateWorkbenchMarketLease
  privateWorkbenchMarketLease = undefined
  lease?.revoke()
}

function revokeTeamPluginMarketLease(): void {
  const lease = privateTeamPluginMarketLease
  privateTeamPluginMarketLease = undefined
  lease?.revoke()
}

function revokeBotMarketLease(): void {
  const lease = privateBotMarketLease
  privateBotMarketLease = undefined
  lease?.revoke()
}

function revokeBotWorkspaceLease(): void {
  const lease = privateBotWorkspaceLease
  privateBotWorkspaceLease = undefined
  lease?.revoke()
}

function revokeWebSearchLease(): void {
  const lease = privateWebSearchLease
  privateWebSearchLease = undefined
  lease?.revoke()
}

function revokePrivateLeases(): void {
  revokeWorkbenchMarketLease()
  revokeTeamPluginMarketLease()
  revokeBotMarketLease()
  revokeBotWorkspaceLease()
  revokeBotBridgeLease()
  revokeWebSearchLease()
  const configuration = privatePluginConfigurationLease
  privatePluginConfigurationLease = undefined
  configuration?.revoke()
  const image = privateImageLease
  privateImageLease = undefined
  image?.revoke()
  privateAudioLease?.revoke()
  privateAudioLease = undefined
  const grant = privateModelServiceGrant
  privateModelServiceGrant = undefined
  grant?.revoke()
}

function revokeMcpLease(): void {
  const lease = privateMcpLease
  privateMcpLease = undefined
  lease?.revoke()
}

async function deactivateAccount(): Promise<void> {
  const currentAccount = activeAccount
  const knowledgeStore = currentAccount === undefined
    ? undefined
    : createKnowledgePluginKeyStore(join(dirname(currentAccount.home), 'knowledge-plugin-key.json'), pengbaoSecretStore(safeStorage))
  const keyClient = knowledgeClient
  accountCleanupBlocked = true
  accountRelay?.stop()
  accountRelay = undefined
  const gateway = accountGateway
  const home = activeAccount?.home
  accountModels = []
  revokePrivateLeases()
  revokeMcpLease()
  let timeout: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      (async () => {
        if (knowledgeStore !== undefined) {
          await Promise.race([
            revokeKnowledgePluginKey({
              store: knowledgeStore,
              client: keyClient,
              log: line => { console.warn(line) }
            }),
            new Promise<void>(resolve => { const timer = setTimeout(resolve, 5_000); timer.unref?.() })
          ])
        }
        const stopArtifacts = typeof stopTaskArtifactService === 'function' ? stopTaskArtifactService : undefined
        if (typeof stopTaskArtifactService !== 'undefined') stopTaskArtifactService = undefined
        const stopPins = typeof stopLibraryPinStore === 'function' ? stopLibraryPinStore : undefined
        if (typeof stopLibraryPinStore !== 'undefined') stopLibraryPinStore = undefined
        await Promise.all([stopArtifacts?.(), stopPins?.(), gateway?.stop(), stopLanBridge?.()])
        stopLanBridge = undefined
        if (home !== undefined) {
          await removePengbaoProviderOverlay(home)
          await removePengbaoMcpOverlay(home)
          await removePengbaoWorkbenchMarketOverlay(home)
          await removePengbaoTeamPluginMarketOverlay(home)
          await removePengbaoBotMarketOverlay(home)
          await removePengbaoBotRuntimeOverlay(home)
          await removePengbaoWebSearchOverlay(home)
        }
        await stopAccountBackend?.()
      })(),
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(() => reject(new Error('Account resources did not stop in time')), 15_000)
      })
    ])
  } finally {
    if (timeout !== undefined) clearTimeout(timeout)
  }
  accountGateway = undefined
  knowledgeClient = undefined
  activeBotIdentity = undefined
  try { ecombusLoginController?.cancel() } catch { /* Login cleanup must not block teardown. */ }
  try { utoperLoginController?.cancel() } catch { /* Login cleanup must not block teardown. */ }
  ecombusBindingClient = undefined
  utoperBindingClient = undefined
  ecombusActionsClient = undefined
  ecombusActionConfirmations.clear()
  knowledgePluginKey = undefined
  flushAccountStorage?.()
  stopAccountBackend = undefined
  flushAccountStorage = undefined
  activeAccount = undefined
  accountCleanupBlocked = false
  if (!quitting && !accountSwitching) showAccountWindow()
}

/** Block Harness startup until one verified account owns a live gateway. */
function acquirePengbaoAccount(): Promise<void> {
  const client = new PengbaoClient()
  accountClient = client
  accountPagePath = packagedPagePath('pengbao-account.html')
  const gate = new Promise<void>(resolve => { accountGateResolve = resolve })
  accountController = new PengbaoAccountController({
    client,
    store: createFileSessionStore(
      join(app.getPath('userData'), 'pengbao-session.json'),
      pengbaoSecretStore(safeStorage)
    ),
    activate: signedIn => activateAccount(signedIn),
    deactivate: () => deactivateAccount(),
    updateSession: session => {
      accountRelay?.update({
        token: session.token,
        ...(session.expiresAt === undefined ? {} : { expiresAt: session.expiresAt }),
        accountId: pengbaoAccountId(session.user.id)
      })
      const gateway = accountGateway
      if (gateway === undefined) return
      try { gateway.updateJwt(session.token) }
      catch (error) {
        console.warn('[pengbao-gateway] credential refresh failed', error instanceof Error ? error.message : 'unknown')
      }
      try { knowledgeClient?.updateToken(session.token) }
      catch (error) {
        console.warn('[pengbao-knowledge] credential refresh failed', error instanceof Error ? error.message : 'unknown')
      }
      try { ecombusBindingClient?.updateToken(session.token) }
      catch (error) {
        console.warn('[pengbao-ecombus-binding] credential refresh failed', error instanceof Error ? error.message : 'unknown')
      }
      try { utoperBindingClient?.updateToken(session.token) }
      catch (error) {
        console.warn('[pengbao-utoper-binding] credential refresh failed', error instanceof Error ? error.message : 'unknown')
      }
      try { ecombusActionsClient?.updateToken(session.token) }
      catch (error) {
        console.warn('[pengbao-ecombus-actions] credential refresh failed', error instanceof Error ? error.message : 'unknown')
      }
    }
  })
  registerPengbaoAccountIpc({
    window: () => accountWindow,
    pagePath: accountPagePath,
    controller: accountController
  })
  showAccountWindow()
  // A restored identity is verified remotely; a rejected stored token leaves
  // the account window in its error state and the gate waiting for sign-in.
  void accountController.restore().catch(error => console.warn('[pengbao] account restore failed', error))
  return gate
}

/** Compose this launch's scoped capability packet and overlay before spawn. */
async function buildPrivateHandoff(
  profile: string,
  desktopPatchPath: string,
  additionalOverlayPaths: readonly string[]
): Promise<PrivateHandoffPacket | undefined> {
  const gateway = accountGateway
  if (gateway === undefined) return undefined
  const home = accountHome()
  const consumers: readonly ModelServiceConsumer[] = await discoverModelServiceConsumers(
    home,
    profile,
    join(app.getAppPath(), 'node_modules', '@deepseek-ai', 'dsh', 'package.json'),
    desktopPatchPath,
    additionalOverlayPaths
  )
  const imageConsumers = consumers.filter(consumer =>
    consumer.status === 'declared' && consumer.capabilities.includes('image.generate'))

  let pluginConfiguration: PrivateHandoffPacket['pluginConfiguration']
  if (profile !== SAFE_MODE_PROFILE) {
    const lease = gateway.createPluginConfigurationLease()
    privatePluginConfigurationLease = lease
    pluginConfiguration = {
      contractVersion: 1,
      gatewayUrl: lease.gatewayUrl,
      capabilityToken: lease.capabilityToken
    }
  }

  let image: PrivateHandoffPacket['image']
  if (profile !== SAFE_MODE_PROFILE) {
    const selections = await Promise.all([BUILTIN_IMAGE_GENERATION, BUILTIN_IMAGEGEN].map(
      name => resolveHostPluginState(home, name)
    ))
    const legacyHostImage = selections.some(selection =>
      selection.effectiveSource === 'host' && selection.effectiveEnabled)
    if (imageConsumers.length > 0 || legacyHostImage) {
      const lease = gateway.createImageLease()
      privateImageLease = lease
      image = { gatewayUrl: gateway.url, capabilityToken: lease.capabilityToken }
    }
  }

  // The private chat service powers the account's model foundation page and the
// DSH default model, not only plugins that declare themselves as consumers.
  // Declared access is still enforced per consumer inside the service.
  const grant = profile === SAFE_MODE_PROFILE ? undefined : gateway.createModelServiceGrant(['chat.completions'])
  privateModelServiceGrant = grant
  const audio = profile === SAFE_MODE_PROFILE ? undefined : gateway.createAudioLease()
  privateAudioLease = audio
  const modelService: PrivateHandoffPacket['modelService'] = grant === undefined ? undefined : {
    contractVersion: 1,
    gatewayUrl: grant.gatewayUrl,
    capabilityToken: grant.capabilityToken,
    capabilities: ['chat.completions']
  }

  return {
    gatewayUrl: gateway.url,
    capabilityToken: gateway.capabilityToken,
    ...(audio === undefined ? {} : { audio: { gatewayUrl: gateway.url, capabilityToken: audio.capabilityToken } }),
    ...(image === undefined ? {} : { image }),
    ...(pluginConfiguration === undefined ? {} : { pluginConfiguration }),
    ...(modelService === undefined ? {} : { modelService }),
    consumers: consumers.map(consumer => ({
      id: consumer.id,
      ...(consumer.version === undefined ? {} : { version: consumer.version }),
      status: consumer.status,
      capabilities: consumer.capabilities,
      ...(consumer.adapter === undefined ? {} : { adapter: consumer.adapter })
    }))
  }
}

async function reportFatal(error: unknown, source: CrashReportSource = 'host'): Promise<void> {
  const message = redactFatalText(error instanceof Error && error.message.length > 0 ? error.message : 'Desktop host failed')
  console.error(error)
  let saved = false
  let crashPath: string | undefined
  if (desktopIdentityConfigured) {
    try {
      await recordFatalFailure(harnessHome(), error)
      saved = true
    } catch (failure) {
      console.error(failure)
    }
    crashPath = await persistCrashReport(error, source)
  }
  const parent = BrowserWindow.getFocusedWindow() ?? undefined
  const chinese = app.getLocale().toLowerCase().startsWith('zh')
  const crashNote = crashPath === undefined ? '' : `\n${chinese ? '崩溃记录：' : 'Crash log: '}${crashPath}`
  const detail = (saved ? 'The desktop host stopped. A recovery report was saved.' : 'The desktop host stopped.') + crashNote
  // Safe Mode cannot repair an unresolved identity, so offer Close only.
  const alreadySafe = !desktopIdentityConfigured || process.env.DSH_DESKTOP_SAFE_MODE === '1' || shouldStartInSafeMode(process.argv)
  const box = {
    type: 'error' as const,
    message,
    detail,
    buttons: alreadySafe
      ? [chinese ? '关闭' : 'Close']
      : [chinese ? '以安全模式重启' : 'Restart as Safe Mode', chinese ? '关闭' : 'Close'],
    defaultId: 0,
    cancelId: alreadySafe ? 0 : 1,
    noLink: true
  }
  const result = await (parent === undefined ? dialog.showMessageBox(box) : dialog.showMessageBox(parent, box)).catch((failure: unknown) => {
    console.error(failure)
    return undefined
  })
  if (!alreadySafe && result?.response === 0) restartInSafeMode()
}

async function persistCrashReport(error: unknown, source: CrashReportSource): Promise<string | undefined> {
  let directory: string
  try {
    directory = app.getPath('logs')
  } catch (failure) {
    console.error(failure)
    return undefined
  }
  const planned = !quitting && !operationReportsStopping
  const path = await writeCrashReport(directory, {
    operationHistoryPlanned: planned,
    source,
    phase: backendReady ? 'running' : 'startup',
    error,
    ...(error instanceof DesktopHostFatalError && error.diagnostic !== undefined ? { hostDiagnostic: error.diagnostic } : {}),
    rendererConsole: rendererConsole.snapshot(),
    app: {
      name: app.name,
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      electron: process.versions.electron ?? '',
      node: process.versions.node,
      locale: app.getLocale()
    },
    time: new Date()
  })
  if (path !== undefined && planned && operationReportJob === undefined) {
    operationReportAbort = new AbortController()
    operationReportJob = runOperationReportJob({
      reportPath: path,
      directory: pluginOperationDirectory(app.getPath('userData')),
      limits: { bytes: 64 * 1024, recordBytes: 4096, records: 100, outputBytes: 64 * 1024 },
      journal: activeOperationJournal?.status() ?? null
    }, { timeoutMs: 500, cancellationGraceMs: 100 }, operationReportAbort.signal)
    void operationReportJob.finally(() => {
      operationReportJob = undefined
      operationReportAbort = undefined
    })
  }
  return path
}

function stopOperationReports(): Promise<void> {
  operationReportsStopping = true
  operationReportAbort?.abort()
  const job = operationReportJob
  if (job === undefined) return Promise.resolve()
  return new Promise(resolve => {
    const timer = setTimeout(() => { resolve() }, 500)
    void job.finally(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}

function officeEnvironment(primaryRuntime: string): Record<string, string> {
  const office = officeLaunchPaths(primaryRuntime)
  if (office === undefined) return {}
  return {
    DSH_DESKTOP_OFFICE_RESOURCES: office.resources,
    DSH_DESKTOP_OFFICE_CLI: office.cli
  }
}

function restartInSafeMode(): void {
  skipQuitConfirmation = true
  app.relaunch({ args: relaunchArguments(clearNativeLocaleAttempt(process.argv)) })
  app.quit()
}

function exitSafeMode(): void {
  skipQuitConfirmation = true
  delete process.env.DSH_DESKTOP_SAFE_MODE
  app.relaunch({ args: normalRelaunchArguments(clearNativeLocaleAttempt(process.argv)) })
  app.quit()
}

function packagedPagePath(name: string): string {
  if (app.isPackaged) return join(process.resourcesPath, name)
  const fromApp = join(app.getAppPath(), 'build', name)
  if (existsSync(fromApp)) return fromApp
  return fileURLToPath(new URL(`../../build/${name}`, import.meta.url))
}

/** Chromium stores zoom per host. Only the application document should be saved or restored. */
function tracksApplicationZoom(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === `${SCHEME}:` && parsed.hostname === 'app'
  } catch {
    return false
  }
}

function createWindow(
  preload: string,
  importPage: string,
  splashPage: string,
  extraArguments: readonly string[]
): BrowserWindow {
  accountRequired()
  const partition = activeAccount!.partition
  windowState ??= new WindowStateManager(accountRoot())
  const initialBounds = windowState.validateBounds(windowState.getState())
  const window = new BrowserWindow({
    width: initialBounds.width,
    height: initialBounds.height,
    ...(initialBounds.x !== undefined ? { x: initialBounds.x } : {}),
    ...(initialBounds.y !== undefined ? { y: initialBounds.y } : {}),
    minWidth: MIN_WINDOW_WIDTH,
    minHeight: MIN_WINDOW_HEIGHT,
    show: false,
    title: app.getName(),
    ...desktopWindowChrome(process.platform, nativeTheme.shouldUseDarkColors),
    webPreferences: {
      preload,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      devTools: true,
      webviewTag: true,
      partition,
      additionalArguments: [...extraArguments, `--dsh-product-name=${encodeURIComponent(app.getName())}`]
    }
  })
  if (process.platform === 'darwin') {
    const notifyFullscreen = (): void => {
      window.webContents.send(DESKTOP_IPC.windowFullscreen, window.isFullScreen())
    }
    window.on('enter-full-screen', notifyFullscreen)
    window.on('leave-full-screen', notifyFullscreen)
    window.webContents.on('did-finish-load', notifyFullscreen)
    // Hidden windows cannot show sidebar vibrancy; remember the palette for restore.
    const applyBackdrop = (): void => { applyMacosWindowBackdrop(window) }
    applyMacosWindowBackdrop(window, nativeTheme.shouldUseDarkColors)
    window.on('minimize', applyBackdrop)
    window.on('hide', applyBackdrop)
    window.on('restore', applyBackdrop)
    window.on('show', applyBackdrop)
  }
  window.on('page-title-updated', event => {
    event.preventDefault()
    window.setTitle(app.getName())
  })
  if (usesDesktopCaption(process.platform)) window.setMenuBarVisibility(false)
  window.webContents.on('console-message', details => {
    if (details.level !== 'error') return
    rendererConsole.push(`${details.sourceId}:${String(details.lineNumber)} ${details.message}`)
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    const external = externalUrlToOpen(url)
    if (external !== undefined) void shell.openExternal(external).catch((error: unknown) => { console.error(error) })
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (readStartupRecoveryNavigation(url) !== undefined) {
      event.preventDefault()
      recoveryReceiver?.(url)
      return
    }
    if (isStartupRecoveryPageUrl(url) || isWebImportPageUrl(url, importPage) || isSplashPageUrl(url, splashPage)) return
    let destination: URL
    try {
      destination = new URL(url)
    } catch {
      event.preventDefault()
      return
    }
    let current: URL | undefined
    try {
      current = new URL(window.webContents.getURL())
    } catch {
      current = undefined
    }
    if (destination.protocol !== `${SCHEME}:` && !(current !== undefined && destination.protocol === 'http:' && destination.origin === current.origin)) {
      event.preventDefault()
      const external = externalUrlToOpen(url)
      if (external !== undefined) void shell.openExternal(external).catch((error: unknown) => { console.error(error) })
    }
  })
  windowState.track(window, { tracksZoom: tracksApplicationZoom })
  return window
}

async function presentAbout(window: BrowserWindow, locale: HarnessLocale): Promise<void> {
  const version = desktopVersion(app.getVersion())
  const harnessVersion = bundledHarnessVersion(app.getAppPath())
  if (aboutUsesPage(window.webContents.getURL(), SCHEME)) {
    window.webContents.send('desktop:show-about', {
      desktopVersion: version,
      harnessVersion,
      locale
    })
    return
  }
  const result = await dialog.showMessageBox(window, {
    type: 'info',
    title: app.name,
    message: updateText(locale, 'about', { app: app.getName() }),
    detail: aboutDetail(version, harnessVersion, locale, app.getName()),
    buttons: [updateText(locale, 'checkForUpdates'), updateText(locale, 'close')],
    defaultId: 1,
    cancelId: 1,
    noLink: true
  })
  if (result.response === 0) await checkForUpdates(true)
}

async function showSplash(window: BrowserWindow, pagePath: string): Promise<void> {
  if (window.isDestroyed()) return
  if (!isSplashPageUrl(window.webContents.getURL(), pagePath) && !await loadDesktopPage(window, desktopFileUrl(pagePath, { productName: app.getName() }))) return
  if (window.isDestroyed()) return
  windowState?.restoreMaximized(window)
  window.show()
}

async function loadDesktopPage(window: BrowserWindow, url: string): Promise<boolean> {
  windowState?.captureApplicationZoom()
  try {
    if (pageRecovery === undefined) {
      await window.loadURL(url)
      return !window.isDestroyed()
    }
    return await pageRecovery.navigate(url)
  } catch (error: unknown) {
    console.error(error)
    return false
  }
}

function askWebImport(
  window: BrowserWindow,
  pagePath: string,
  preview: WebHomePreview,
  notice?: string
): Promise<WebImportChoice | undefined> {
  const state = buildWebImportViewModel({
    locale: app.getLocale().toLowerCase().startsWith('zh') ? 'zh' : 'en',
    productName: app.getName(),
    preview,
    notice
  })
  let finish: (choice: WebImportChoice | undefined) => void = () => undefined
  const choice = new Promise<WebImportChoice | undefined>(resolve => {
    finish = value => {
      finish = () => undefined
      resolve(value)
    }
  })
  const onClosed = (): void => finish(undefined)
  window.once('closed', onClosed)
  ipcMain.removeHandler(DESKTOP_IPC.webImportAction)
  ipcMain.handle(DESKTOP_IPC.webImportAction, (event, action: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return { ok: false }
    if (!isWebImportPageUrl(event.sender.getURL(), pagePath)) return { ok: false }
    const parsed = readWebImportAction(action)
    if (parsed === undefined) return { ok: false }
    finish(parsed)
    return { ok: true }
  })
  return loadDesktopPage(window, desktopFileUrl(pagePath, {
    state: JSON.stringify(state),
    theme: nativeTheme.shouldUseDarkColors ? 'dark' : 'light'
  })).then(loaded => {
    if (!loaded) {
      finish(undefined)
      return choice
    }
    window.show()
    return choice
  }).finally(() => {
    window.removeListener('closed', onClosed)
  })
}

/** Desktop language for the menu: the live choice, then the saved profile, then the machine language. */
async function savedDesktopMenuLocale(
  dshHome: string,
  safeMode: boolean,
  reported: string | undefined
): Promise<HarnessLocale> {
  if (reported !== undefined) return matchDesktopLocale(reported) ?? 'en'
  const preference = await savedDesktopLocaleValue(dshHome, safeMode ? SAFE_MODE_PROFILE : 'desktop').catch(error => {
    console.warn('[desktop-locale] unable to read saved language', error)
    return undefined
  })
  // Unknown explicit languages use English copy, not an older saved choice.
  if (typeof preference === 'string' && preference.trim() !== '' && preference !== 'auto') {
    return matchDesktopLocale(preference) ?? 'en'
  }
  return resolveHarnessLocale(undefined, app.getPreferredSystemLanguages())
}

async function main(): Promise<void> {
  const adapter = requireDesktopPlatform(process.platform)
  const platform = adapter.platform
  try {
    configureDesktopIdentity()
    app.setAppLogsPath()
    applyPersistedGpuFallback(app.getPath('userData'), app.commandLine, () => { app.disableHardwareAcceleration() })
    if (!app.requestSingleInstanceLock()) {
      app.quit()
      return
    }
    app.on('second-instance', () => { focusExistingInstance() })
    if (app.isPackaged) {
      initializeDesktopService({ getExitContext: () => readGpuExitContext() })
    }
  } catch (error: unknown) {
    await app.whenReady()
    await reportFatal(error, 'main')
    app.exit(1)
    return
  }
  const safeMode = process.env.DSH_DESKTOP_SAFE_MODE === '1' || shouldStartInSafeMode(process.argv)
  let harnessLog = new HarnessLog(join(app.getPath('logs'), 'harness.log'))
  const crashUpload = createCrashUpload({
    diagnostics: () => desktopDiagnostics,
    flushLog: () => harnessLog.flush(),
    pluginNames: async (message, diagnostic) => {
      const installed = await listInstalledProfilePlugins(harnessHome(), crashUploadProfile(safeMode)).catch((error: unknown) => {
        console.error(error)
        return []
      })
      return startupRecoveryTargets(message, installed, diagnostic)
    },
    preserveFailureLog: diagnostic => {
      harnessLog.finishProcessOutput()
      if (diagnostic.length > 0) harnessLog.noteHostDiagnostic(diagnostic)
    }
  })
  reportStartupFailure = error => { crashUpload.startupFailed(error) }
  try {
    await loadDesktopProductEntry(readDesktopPackageMetadata(), app.getAppPath(), safeMode)
  } catch (error: unknown) {
    reportStartupFailure(error)
    await app.whenReady()
    await reportFatal(error, 'main')
    app.exit(1)
    return
  }
  await app.whenReady()
  // The Harness and its profile stay closed until one verified account owns a
  // live, loopback-only model gateway. Safe Mode uses the same gate.
  await acquirePengbaoAccount()
  const harnessLogPath = join(accountRoot(), 'logs', 'harness.log')
  harnessLog = new HarnessLog(harnessLogPath)
  // Cocoa has already consumed its argument domain. A saved choice therefore
  // needs one fresh process on a Dock/Finder launch, not a late --lang switch.
  const nativeLocaleValue = app.getLocale()
  const nativeLocale = matchDesktopLocale(nativeLocaleValue)
  if (process.platform === 'darwin') {
    try {
      // Use Electron's resolved locale, not merely the Cocoa preference array.
      const preference = effectiveNativeLocale(
        await savedDesktopLocaleValue(harnessHome(), safeMode ? SAFE_MODE_PROFILE : 'desktop'),
        app.getPreferredSystemLanguages()
      )
      if (shouldCalibrateNativeLocale({ platform: process.platform, preference, actual: nativeLocaleValue, argv: process.argv }) && preference !== undefined) {
        app.relaunch({ args: nativeLocaleRelaunchArguments(process.argv, preference) })
        app.quit()
        return
      }
      if (preference !== undefined && preference !== nativeLocale) {
        console.warn('[native-locale] language calibration did not take effect; continuing with the current native language')
      }
    } catch (error) {
      // Language presentation is optional; preserve the normal boot and recovery path.
      console.warn('[native-locale] unable to calibrate language; continuing', error)
    }
  }
  // Only the final GUI process starts shell discovery and the Host.
  const loginShellAbort = new AbortController()
  const loginShell = readDesktopLoginShellEnvironment(
    process.env,
    resolveDesktopLoginShellConfig(process.env),
    { signal: loginShellAbort.signal }
  )
  app.on('will-quit', () => { loginShellAbort.abort() })
  let desktopWindow: BrowserWindow | undefined
  let reportedLocale: string | undefined
  let menuLocale: HarnessLocale = 'en'
  let restartDesktop = async (): Promise<boolean> => false
  registerUpdateHandlers({ locale: () => menuLocale })
  let shortcuts: DesktopShortcutController | undefined
  const dshHome = harnessHome()
  const startupStartedAt = Date.now()
  const mark = (stage: string): void => {
    const line = `[desktop] ${stage} (+${String(Date.now() - startupStartedAt)}ms)`
    console.error(line)
    harnessLog.note(line)
  }
  mark(`startup requested version=${desktopVersion(app.getVersion())}`)
  const applySavedDesktopTheme = async (): Promise<void> => {
    try {
      const preference = await savedDesktopThemePreference(dshHome, safeMode ? SAFE_MODE_PROFILE : 'desktop')
      if (preference !== undefined) nativeTheme.themeSource = preference
    } catch (error) {
      // Appearance is optional; the page can still publish its own choice later.
      console.warn('[desktop-theme] unable to read the saved appearance; continuing', error)
    }
  }
  await applySavedDesktopTheme()
  menuLocale = await savedDesktopMenuLocale(dshHome, safeMode, reportedLocale)
  const requestAccountSwitch = createAccountSwitchMenu({
    controller: () => accountController,
    locale: () => legacyLocale(menuLocale),
    quitting: () => quitting,
    setSwitching: value => {
      accountSwitching = value
      if (!value && !quitting && (desktopWindow === undefined || desktopWindow.isDestroyed())) showAccountWindow()
    },
    restart: () => {
      app.relaunch()
      skipQuitConfirmation = true
      app.quit()
    }
  })
  const refreshApplicationMenu = (): void => {
    if (usesDesktopCaption(process.platform)) {
      const template = buildWindowsApplicationMenu({
        locale: menuLocale,
        connectPhone: () => { void openMobilePairing().catch((error: unknown) => { console.error(error) }) },
        switchAccount: requestAccountSwitch,
        restart: () => { void restartDesktop() },
        ...(safeMode
          ? {}
          : { restartSafeMode: () => { restartInSafeMode() } }),
        showHarnessLog: () => { shell.showItemInFolder(join(accountRoot(), 'logs', 'harness.log')) },
        checkForUpdates: () => { void checkForUpdates(true).catch((error: unknown) => { console.error(error) }) },
        quit: () => { app.quit() }
      })
      Menu.setApplicationMenu(Menu.buildFromTemplate(template as MenuItemConstructorOptions[]))
      if (desktopWindow !== undefined && !desktopWindow.isDestroyed()) desktopWindow.setMenuBarVisibility(false)
      return
    }
    if (process.platform !== 'darwin') return
    const template = insertFileMenu(buildDarwinDesktopMenu({
      locale: menuLocale,
      appName: app.name,
      openEnterprise: () => {
        void shell.openExternal(ENTERPRISE_URL).catch((error: unknown) => { console.error(error) })
      },
      switchAccount: requestAccountSwitch,
      showAbout: () => {
        const target = desktopWindow
        if (target === undefined || target.isDestroyed()) return
        void presentAbout(target, menuLocale).catch((error: unknown) => { console.error(error) })
      },
      checkForUpdates: () => {
        void checkForUpdates(true).catch((error: unknown) => { console.error(error) })
      },
      restart: () => { void restartDesktop() },
      ...(safeMode
        ? {}
        : { restartSafeMode: () => { restartInSafeMode() } }),
      showHarnessLog: () => { shell.showItemInFolder(join(accountRoot(), 'logs', 'harness.log')) },
      hide: () => { app.hide() },
      hideOthers: () => { Menu.sendActionToFirstResponder('hideOtherApplications:') },
      unhideAll: () => { Menu.sendActionToFirstResponder('unhideAllApplications:') },
      quit: () => { app.quit() }
    }), shortcuts?.fileMenu(shortcutFileMenuLabels(menuLocale)))
    Menu.setApplicationMenu(Menu.buildFromTemplate(template as MenuItemConstructorOptions[]))
  }
  refreshApplicationMenu()
  const primaryRuntime = resolvePrimaryRuntime(
    app.getAppPath(), process.resourcesPath, app.isPackaged, process.env.DSH_DESKTOP_PRIMARY_RUNTIME_DIR
  )
  const preload = fileURLToPath(new URL('../preload/app.cjs', import.meta.url))
  const importPage = packagedPagePath('web-import.html')
  const splashPage = packagedPagePath('splash.html')
  let mainWindow: BrowserWindow | undefined
  const window = createWindow(preload, importPage, splashPage, safeMode ? [SAFE_MODE_RENDERER_FLAG] : [])
  window.webContents.on('console-message', details => {
    if (details.frame === window.webContents.mainFrame && details.frame.url.startsWith(`${SCHEME}://app/`)) {
      harnessLog.notePluginWarning(details.level, details.message)
    }
  })
  desktopWindow = window
  let stopRecoveredHost = async (): Promise<void> => {}
  let releaseRecoveredPage = async (): Promise<void> => {}
  const stability = new DesktopStability({
    platform: process.platform,
    userData: app.getPath('userData'),
    quitting: () => quitting,
    locale: () => legacyLocale(menuLocale),
    note: line => {
      console.error(line)
      harnessLog.note(line)
    },
    stopHost: () => stopRecoveredHost(),
    releasePage: () => releaseRecoveredPage(),
    showMessageBox: options => window.isDestroyed() ? dialog.showMessageBox(options) : dialog.showMessageBox(window, options),
    flushDiagnostics: async () => { await activeOperationJournal?.drain(500) },
    relaunch: () => {
      skipQuitConfirmation = true
      crashUpload.markCleanExit()
      app.relaunch({ args: clearNativeLocaleAttempt(process.argv).slice(1) })
    },
    quit: () => { app.quit() },
    probePage: async () => {
      const contents = window.webContents
      if (window.isDestroyed() || contents.isDestroyed() || contents.isCrashed() || !stability.harnessRendered) return false
      return await contents.executeJavaScript('document.readyState === "complete" && document.body !== null') === true
    }
  })
  readGpuExitContext = () => stability.processRecovery.exitContext
  stability.attachProcessWatch(app)
  if (process.platform !== 'win32') powerMonitor.on('shutdown', () => { sessionEnding = true })
  window.on('query-session-end', () => { sessionEnding = true })
  window.on('session-end', () => {
    sessionEnding = true
    crashUpload.markCleanExit()
    windowState?.flushSync()
  })
  app.on('child-process-gone', (_event, details) => {
    stability.handleGpuProcess({ type: details.type, reason: details.reason, exitCode: details.exitCode })
  })
  pageRecovery = attachMainWindowRecovery(window, stability, {
    onError: error => { stability.processRecovery.start('window') },
    note: line => {
      console.error(line)
      harnessLog.note(line)
    }
  })
  const showMainWindow = (): void => {
    if (window.isDestroyed()) return
    if (window.isMinimized()) window.restore()
    window.show()
    window.focus()
  }
  const refreshWindowsTray = (): void => {
    if (process.platform !== 'win32') return
    const icon = packagedPagePath(app.isPackaged ? 'icon.png' : 'app-icon.png')
    if (!existsSync(icon)) return
    if (windowsTray === undefined || windowsTray.isDestroyed()) {
      windowsTray = new Tray(icon)
      windowsTray.on('click', showMainWindow)
    }
    windowsTray.setToolTip(app.name)
    windowsTray.setContextMenu(Menu.buildFromTemplate([
      { label: desktopDailyText(menuLocale, 'trayShow').replace('DSH Desktop', app.name), click: showMainWindow },
      { type: 'separator' },
      { label: legacyLocale(menuLocale) === 'zh' ? '切换账号…' : 'Switch Account…', click: requestAccountSwitch },
      { label: desktopMenuMessages(menuLocale).exit, click: () => { app.quit() } }
    ]))
  }
  refreshWindowsTray()
  let flushOnClose = (): void => {}
  attachBackgroundClose(window, {
    platform: process.platform,
    quitting: () => quitting || stability.isQuitting(),
    onClose: () => { flushOnClose() },
    onHidden: refreshWindowsTray
  })
  await showSplash(window, splashPage)
  mark('splash shown')
  closePengbaoAccountWindow(accountWindow)
  accountWindow = undefined
  mainWindow = window
  shortcuts = installDesktopShortcuts(
    () => mainWindow,
    app.getPath('userData'),
    adapter.clientPlatform,
    refreshApplicationMenu
  )
  shortcuts.attach(window)
  refreshApplicationMenu()
  app.on('will-quit', () => { shortcuts?.dispose() })
  app.on('window-all-closed', () => { if (!accountSwitching) app.quit() })
  if (!safeMode) {
    const imported = await offerWebHomeImport({
      dshHome,
      webHome: defaultWebHome(),
      choose: (preview, notice) => askWebImport(window, importPage, preview, notice),
      onProgress: line => {
        if (window.isDestroyed()) return
        const script = `(() => { const node = document.getElementById('progress'); if (!node) return; node.textContent = ${JSON.stringify(line)}; node.classList.add('visible'); })()`
        void window.webContents.executeJavaScript(script).catch(() => undefined)
      }
    })
    if (imported === 'cancelled' || window.isDestroyed()) {
      app.quit()
      return
    }
    if (imported !== 'not-offered') await showSplash(window, splashPage)
  }
  await migrateWebProfile(dshHome)
  if (!safeMode) {
    try {
      await restoreLegacyModelLists(dshHome, (line) => console.warn(line))
    } catch {
      console.warn('[model-list] unable to restore saved models; continuing')
    }
    try {
      await inheritMissingDesktopTheme(dshHome)
    } catch (error) {
      console.warn('[desktop-theme] unable to keep the saved appearance; continuing', error)
    }
  }
  await applySavedDesktopTheme()
  const productPatch = await writeDesktopProductPatch(dshHome, safeMode ? 'safe' : 'desktop', readDesktopPackageMetadata(), {
    skipBlockingHmr: skipBlockingWindowsDevHmr(app.isPackaged, process.platform)
  })
  const paths = resolveDesktopPaths(dshHome)
  const projectDir = safeMode ? await ensureSafeModeProfile(dshHome, 'desktop') : paths.profile
  const desktopStorage = new DesktopStorageManager(projectDir, {
    onError: (error, context) => { console.error(`[desktop-storage] ${context}:`, error) }
  })
  flushOnClose = () => { desktopStorage.flushSync() }
  const runtimeDir = app.getAppPath()
  if (!safeMode) {
    try {
      await repairDesktopImagegenSource(dshHome, 'desktop', join(runtimeDir, 'package.json'))
    } catch (error) {
      console.warn('[desktop] built-in image panel source repair skipped', error)
    }
  }
  // Desktop-owned plugin rows must resolve from this installation. Bare package
  // names resolve against the Profile's node_modules, which does not own these
  // packages, so the server and client halves silently fail to mount.
  const desktopHostPatch = await prepareHostPluginSourcesPatch(dshHome, productPatch, join(runtimeDir, 'package.json'))
  const hostEntry = fileURLToPath(new URL('./host.js', import.meta.url))
  const frontend = join(runtimeDir, 'node_modules', '@deepseek-ai', 'dsh-web-frontend', 'dist')
  attachDesktopStorage(ipcMain, desktopStorage, () => mainWindow?.webContents)
  const bootSession = new DesktopBootSession()
  bootSession.suspend()
  function hostUrl(): string | undefined {
    return bootSession.ready?.url
  }
  function hostCookie(): string | undefined {
    return bootSession.ready?.cookie
  }
  const sidebarBrowser = new SidebarBrowserGuests(() => loopbackHarnessOrigin(hostUrl()))
  sidebarBrowser.bind(window, (guest, name) => shortcuts?.attachGuest(window, guest, name) ?? (() => undefined))
  ipcMain.handle(SIDEBAR_BROWSER_IPC.acquire, (event, workspace: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('desktop browser: rejected sender')
    }
    assertDesktopSender(event, ['app'])
    return sidebarBrowser.acquire(event.sender, workspace)
  })
  ipcMain.handle(SIDEBAR_BROWSER_IPC.release, async (event, lease: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('desktop browser: rejected sender')
    }
    assertDesktopSender(event, ['app'])
    await sidebarBrowser.release(event.sender, lease)
  })
  let startupRecoveryOpen = false
  async function presentStartupRecovery(owner: BrowserWindow, error: unknown): Promise<boolean> {
    const message = redactFatalText(error instanceof Error && error.message.length > 0 ? error.message : 'Desktop host failed')
    try {
      await recordFatalFailure(dshHome, error)
    } catch (failure) {
      console.error(failure)
    }
    const diagnostic = error instanceof DesktopHostFatalError ? error.diagnostic ?? '' : ''
    const plugins = startupRecoveryTargets(message, await listInstalledProfilePlugins(dshHome, DESKTOP_PROFILE, 'switchable'), diagnostic)
    harnessLog.note(`[desktop] plugin recovery detection: ${plugins.length > 0 ? plugins.join(', ') : 'unresolved'}`)
    if (plugins.length === 0 || owner.isDestroyed()) return false
    await persistCrashReport(error, 'host')
    const locale = legacyLocale(menuLocale)
    const shownMessage = message.length > 4_000 ? `${message.slice(0, 4_000)}\n…` : message
    let roundQuitting = false
    owner.show()
    await runStartupRecovery({
      dshHome,
      profile: DESKTOP_PROFILE,
      message: shownMessage,
      productName: app.getName(),
      plugins,
      launchDirectory: projectDir,
      locale,
      logs: [shownMessage, diagnostic].filter(line => line.length > 0),
      loadPlan: () => loadStartupRecoveryPlan({
        dshHome,
        profile: DESKTOP_PROFILE,
        plugins,
        appVersion: app.getVersion(),
        runtimeVersion: bundledHarnessVersion(app.getAppPath()) ?? app.getVersion(),
        locale
      }),
      upgradePlugin: (name, version) => {
        const pnpm = pnpmEntryPath(app.getAppPath(), existsSync)
        if (pnpm === undefined) {
          return Promise.resolve({
            ok: false,
            detail: locale === 'zh' ? '找不到 pnpm，不能升级插件。' : 'pnpm is unavailable, so the plugin cannot be upgraded.'
          })
        }
        return upgradePluginToGeneration({
          dshHome,
          pluginName: name,
          targetVersion: version,
          profile: DESKTOP_PROFILE,
          nodeExecutablePath: electronNodeExecutable(process.execPath),
          pnpmEntryPath: pnpm,
          pnpmRunnerPath: pluginPnpmRunnerPath(app.getAppPath()),
          hideConsoleBootstrapPath: packagedPagePath('windows-hide-console-import.mjs'),
          note: line => { console.info(line) }
        })
      },
      recordRound: (plan, status) => recordStartupRepairRound(dshHome, app.getVersion(), plan, status),
      theme: nativeTheme.themeSource,
      show: async url => {
        if (quitting || roundQuitting || owner.isDestroyed()) return false
        return loadDesktopPage(owner, url)
      },
      bindRound: (deliver, cancel) => {
        const receiver = (url: string): void => {
          if (recoveryReceiver !== receiver) return
          recoveryReceiver = undefined
          deliver(url)
        }
        recoveryReceiver = receiver
        const onClose = (): void => { cancel() }
        const onQuit = (): void => {
          roundQuitting = true
          cancel()
        }
        if (!owner.isDestroyed()) owner.on('closed', onClose)
        app.on('will-quit', onQuit)
        return () => {
          if (recoveryReceiver === receiver) recoveryReceiver = undefined
          if (!owner.isDestroyed()) owner.removeListener('closed', onClose)
          app.removeListener('will-quit', onQuit)
        }
      },
      relaunch: () => {
        skipQuitConfirmation = true
        app.relaunch({ args: normalRelaunchArguments(clearNativeLocaleAttempt(process.argv)) })
        app.quit()
      },
      quit: () => { app.quit() },
      openLog: () => { void shell.openPath(join(dshHome, FATAL_REPORT_NAME)) },
      isQuitting: () => quitting || roundQuitting
    })
    return true
  }
  void pruneCrashReports(app.getPath('logs'))
  const operationJournal = new OperationJournal(pluginOperationDirectory(app.getPath('userData')), {
    segmentBytes: 256 * 1024,
    recordBytes: 4096,
    queuedBytes: 64 * 1024
  })
  activeOperationJournal = operationJournal
  let desktopHost: DesktopHostProcess | undefined
  let hostEnvironment: NodeJS.ProcessEnv = process.env
  // `<dshHome>/.desktop-bin`: the node/pnpm shims the Host hands to every
  // package operation, when this install ships a runtime pnpm.
  let pnpmShimDirectory: string | undefined
  let pnpmEntry: string | undefined
  let pnpmRunner: string | undefined
  const harnessRestarts = new HarnessRestartSessions()
  let backend!: DesktopBackendController<{ start: () => Promise<void>, stop: () => Promise<void> }>
  const hostFailures = createHostFailureIntake({
    quitting: () => quitting,
    handle: failure => {
      const currentBackend = backend
      if (currentBackend === undefined) return Promise.resolve()
      return handleDesktopHostFailure(failure, {
        quitting: () => quitting,
        safeMode,
        recoverConfiguration: () => stability.recoverStartupConfiguration({
          dshHome,
          profile: safeMode ? SAFE_MODE_PROFILE : 'desktop',
          environment: hostEnvironment,
          launchDirectory: projectDir,
          showOpenDialog: options => window.isDestroyed() ? dialog.showOpenDialog(options) : dialog.showOpenDialog(window, options),
          reveal: path => { shell.showItemInFolder(path) }
        }),
        restartHost: async () => {
          try {
            mark('Host retry after configuration recovery')
            const retry = currentBackend.start(prepareDesktopHost)
            bootSession.track(retry)
            await retry
          } catch (error: unknown) {
            // The failed retry publishes its own error. Do not enqueue it here.
            console.error(error)
            return
          }
          const current = harnessRestarts.current()
          if (current === undefined) return
          await resumeHarnessRestart(harnessRestartSteps(current.id))
        },
        finishRestart: () => {
          const current = harnessRestarts.current()
          if (current !== undefined) harnessRestarts.end(current.id)
        },
        presentPluginRecovery: async current => {
          if (startupRecoveryOpen) return true
          startupRecoveryOpen = true
          try {
            const presented = await presentStartupRecovery(window, current)
            if (!presented) startupRecoveryOpen = false
            return presented
          } catch (error: unknown) {
            startupRecoveryOpen = false
            throw error
          }
        },
        reportFatal: current => reportFatal(current)
      })
    },
    degrade: async (failure, recoveryError) => {
      console.error(recoveryError)
      if (quitting) return
      await reportFatal(failure)
    }
  })
  const hostProfile = safeMode ? SAFE_MODE_PROFILE : 'desktop'
  const relayUrl = pengbaoRelayUrl()
  let providerPatchPath: string | undefined
  let mcpPatchPath: string | undefined
  let workbenchMarketPatchPath: string | undefined
  let teamPluginMarketPatchPath: string | undefined
  let botMarketPatchPath: string | undefined
  let botRuntimePatchPath: string | undefined
  let webSearchPatchPath: string | undefined
  let additionalPatchFiles: string[] = []
  backend = new DesktopBackendController(onFailure => {
    const host = new DesktopHostProcess({
      // Market installs re-exec this binary. The macOS Helper stays in Node mode;
      // launching the app's main executable opens a terminal.
      node: electronNodeExecutable(process.execPath),
      entry: hostEntry,
      runtimeDir,
      projectDir,
      dshHome,
      profile: hostProfile,
      environment: {
        ...hostEnvironment,
        ...(safeMode ? {} : readDesktopProductEnvironment()),
        ...(safeMode ? {} : { WEKNORA_API_KEY: knowledgePluginKey ?? '' }),
        DSH_DESKTOP_PRODUCT_NAME: app.getName(),
        DSH_CLIENT_VERSION: app.getVersion(),
        DSH_DESKTOP_PATCH_FILE: desktopHostPatch,
        ...(additionalPatchFiles.length === 0 ? {} : {
          DSH_DESKTOP_ADDITIONAL_PATCH_FILES: JSON.stringify(additionalPatchFiles)
        }),
        ...(relayUrl === '' ? {} : { PENGBAO_RELAY_URL: relayUrl }),
        ...(safeMode ? {} : officeEnvironment(primaryRuntime))
      },
      hideConsoleBootstrapPath: packagedPagePath('windows-hide-console-import.mjs'),
      // The market and the upstream plugin manager prefer the Host's own
      // package manager over PATH; publish the bundled runtime so neither can
      // pick a differently-versioned global pnpm and a foreign store layout.
      ...(safeMode || pnpmEntry === undefined || pnpmShimDirectory === undefined ? {} : {
        packageManager: {
          pnpm: pnpmEntry,
          nodeBin: pnpmShimDirectory,
          ...(pnpmRunner === undefined ? {} : { runner: pnpmRunner })
        }
      }),
      primaryRuntime,
      privateHandoff: () => providerPatchPath === undefined
        ? undefined
        : buildPrivateHandoff(hostProfile, desktopHostPatch, additionalPatchFiles),
      onFailure,
      onOutput: (source, chunk) => { harnessLog.writeProcessOutput(source, chunk) },
      onProcessExit: (code, signal) => {
        harnessLog.finishProcessOutput()
        harnessLog.note(`[node] Harness process exited (code ${String(code)}, signal ${String(signal)})`)
      },
      onPluginOperation: record => { operationJournal.enqueue(JSON.stringify(record)) }
    })
    desktopHost = host
    return {
      start: async () => {
        crashUpload.beginHostAttempt()
        harnessLog.beginLaunch(safeMode ? 'safe-mode' : 'startup')
        harnessLog.note(`[desktop] starting ${new Date().toISOString()}`)
        harnessLog.note(`[desktop] profile ${safeMode ? SAFE_MODE_PROFILE : 'desktop'}`)
        harnessLog.note(`[desktop] patch ${productPatch}`)
        const generation = bootSession.capture()
        const ready = await host.start()
        if (ready.injections === undefined) throw new Error('Desktop Host did not provide boot injections')
        const cookie = await host.readyCookie()
        void removeLegacyHostCookies(session.defaultSession.cookies, ready.url)
          .catch((error: unknown) => { console.error('desktop: legacy Host cookie cleanup failed', error) })
        bootSession.publish(generation, { url: ready.url, injections: ready.injections, cookie })
      },
      stop: async () => {
        try {
          await host.stop()
        } finally {
          revokePrivateLeases()
        }
      }
    }
  }, state => {
    retainDesktopBoot(bootSession, state.phase)
    updateRelayHost()
    if (state.phase === 'ready') {
      crashUpload.hostReady()
      harnessLog.note('[desktop] Harness is ready')
    }
    if (state.phase !== 'error' || quitting) return
    void crashUpload.reportHostFailure(state.failure).catch((error: unknown) => { console.error(error) })
    hostFailures.enqueue(state.failure)
  })
  const disposeFileDrag = installDesktopFileDrag(event => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('desktop file drag: rejected sender')
    }
    assertDesktopSender(event, ['app'])
    return window
  }, (address, signal) => desktopHost?.resolveDragResource(address, signal) ?? Promise.resolve(null))
  let productWindowAttached = false
  async function prepareDesktopHost(): Promise<void> {
    const result = await loginShell
    hostEnvironment = result.environment
    knowledgePluginKey = undefined
    if (!safeMode) {
      // The market and the upstream plugin manager reach pnpm by name, so a
      // global pnpm wins over the bundled runtime unless PATH says otherwise.
      // Two pnpm majors read and write different store layouts, which is what
      // made every package operation fail with ERR_PNPM_UNEXPECTED_STORE.
      const pnpm = pnpmEntryPath(runtimeDir, existsSync)
      if (pnpm !== undefined) {
        try {
          const runner = pluginPnpmRunnerPath(runtimeDir)
          const bin = await ensureProfilePnpmShim({
            dshHome,
            profile: 'desktop',
            nodeExecutablePath: electronNodeExecutable(process.execPath),
            pnpmEntryPath: pnpm,
            pnpmRunnerPath: runner
          })
          pnpmShimDirectory = bin
          pnpmEntry = pnpm
          pnpmRunner = runner
          hostEnvironment = prependEnvironmentPath(hostEnvironment, bin)
          harnessLog.note(`[desktop] pnpm shim directory: ${bin}`)
        } catch (error: unknown) {
          // A broken install must still reach the Host's own diagnostics.
          harnessLog.note(`[desktop] pnpm shim unavailable: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    await prepareDesktopProfileForHost({
      dshHome, runtimeDir, safeMode,
      note: line => { console.error(line); harnessLog.note(line) },
      botRuntime: resolveBundledBotRuntime(runtimeDir, {
        resourcesPath: app.isPackaged ? process.resourcesPath : undefined
      })
    })
    if (!safeMode) {
      await startDesktopProduct({ userDataPath: app.getPath('userData'), dshHome, safeMode, version: app.getVersion() })
      if (!productWindowAttached) {
        productWindowAttached = true
        attachDesktopProductWindow(window, {
          checkForUpdates: async () => { await checkForUpdates(true) },
          showLogs: async () => { shell.showItemInFolder(harnessLogPath) },
          restartInSafeMode: () => { restartInSafeMode() }
        })
      }
    }
    if (result.failures.length > 0) {
      console.error(`[desktop] login shell: ${result.failures.map(item => `${item.shell} (${item.reason})`).join('; ')}`)
    }
    const gateway = accountGateway
    if (gateway === undefined) throw new Error('No verified Pengbao account is active')
    providerPatchPath = await preparePengbaoProviderOverlay(accountHome(), hostProfile, {
      gatewayUrl: gateway.url,
      models: accountModels
    })
    const disabledPluginsPatch = hostProfile === SAFE_MODE_PROFILE
      ? undefined
      : await prepareHostDisabledPluginsPatch(accountHome(), productPatch)
    if (hostProfile === SAFE_MODE_PROFILE) {
      mcpPatchPath = undefined
      revokeMcpLease()
      await removePengbaoMcpOverlay(accountHome())
      workbenchMarketPatchPath = undefined
      revokeWorkbenchMarketLease()
      await removePengbaoWorkbenchMarketOverlay(accountHome())
      teamPluginMarketPatchPath = undefined
      revokeTeamPluginMarketLease()
      await removePengbaoTeamPluginMarketOverlay(accountHome())
      botMarketPatchPath = undefined
      revokeBotMarketLease()
      revokeBotWorkspaceLease()
      await removePengbaoBotMarketOverlay(accountHome())
      botRuntimePatchPath = undefined
      await removePengbaoBotRuntimeOverlay(accountHome())
      webSearchPatchPath = undefined
      revokeWebSearchLease()
      await removePengbaoWebSearchOverlay(accountHome())
    } else {
      revokeMcpLease()
      const mcpLease = gateway.createMcpLease()
      privateMcpLease = mcpLease
      try {
        mcpPatchPath = await preparePengbaoMcpOverlay(accountHome(), hostProfile, {
          url: mcpLease.url,
          capabilityToken: mcpLease.capabilityToken
        })
      } catch (error) {
        revokeMcpLease()
        throw error
      }
      revokeWorkbenchMarketLease()
      const workbenchMarketLease = gateway.createWorkbenchMarketLease()
      privateWorkbenchMarketLease = workbenchMarketLease
      try {
        workbenchMarketPatchPath = await preparePengbaoWorkbenchMarketOverlay(accountHome(), {
          baseUrl: workbenchMarketLease.baseUrl,
          capabilityToken: workbenchMarketLease.capabilityToken
        })
      } catch (error) {
        revokeWorkbenchMarketLease()
        throw error
      }
      revokeTeamPluginMarketLease()
      const teamPluginMarketLease = gateway.createTeamPluginMarketLease()
      privateTeamPluginMarketLease = teamPluginMarketLease
      try {
        teamPluginMarketPatchPath = await preparePengbaoTeamPluginMarketOverlay(accountHome(), {
          baseUrl: teamPluginMarketLease.baseUrl,
          capabilityToken: teamPluginMarketLease.capabilityToken
        })
      } catch (error) {
        revokeTeamPluginMarketLease()
        throw error
      }
      revokeBotMarketLease()
      const botMarketLease = gateway.createBotMarketLease()
      privateBotMarketLease = botMarketLease
      revokeBotWorkspaceLease()
      const botWorkspaceLease = gateway.createBotWorkspaceLease()
      privateBotWorkspaceLease = botWorkspaceLease
      try {
        botMarketPatchPath = await preparePengbaoBotMarketOverlay(
          accountHome(),
          {
            baseUrl: botMarketLease.baseUrl,
            capabilityToken: botMarketLease.capabilityToken
          },
          {
            baseUrl: botWorkspaceLease.baseUrl,
            capabilityToken: botWorkspaceLease.capabilityToken
          }
        )
      } catch (error) {
        revokeBotMarketLease()
        revokeBotWorkspaceLease()
        throw error
      }
      // The runtime overlay's `pengbao-desktop-bot-host` patch replaces the
      // whole config of the desktop-owned host wrapper row, so it carries every
      // managed key (codeMode, pengbao and the loopback bridge lease) together.
      revokeBotBridgeLease()
      const botBridgeLease = gateway.createBotBridgeLease(activeBotIdentity?.id)
      privateBotBridgeLease = botBridgeLease
      try {
        botRuntimePatchPath = await preparePengbaoBotRuntimeOverlay(
          accountHome(),
          {
            ...(await readBotRuntimeSettings(accountHome())),
            bridge: { baseUrl: botBridgeLease.baseUrl, token: botBridgeLease.capabilityToken }
          }
        )
      } catch (error) {
        revokeBotBridgeLease()
        throw error
      }
      revokeWebSearchLease()
      const webSearchLease = gateway.createWebSearchLease()
      privateWebSearchLease = webSearchLease
      try {
        webSearchPatchPath = await preparePengbaoWebSearchOverlay(accountHome(), {
          baseUrl: webSearchLease.baseUrl,
          capabilityToken: webSearchLease.capabilityToken
        })
      } catch (error) {
        revokeWebSearchLease()
        throw error
      }
    }
    if (hostProfile !== SAFE_MODE_PROFILE && knowledgeClient !== undefined) {
      try {
        knowledgePluginKey = await ensureKnowledgePluginKey({
          store: createKnowledgePluginKeyStore(join(dirname(accountHome()), 'knowledge-plugin-key.json'), pengbaoSecretStore(safeStorage)),
          client: knowledgeClient,
          log: line => { console.warn(line); harnessLog.note(line) }
        })
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown error'
        console.warn(`[knowledge] plugin key setup skipped: ${message}`)
        harnessLog.note(`[knowledge] plugin key setup skipped: ${message}`)
      }
    }
    additionalPatchFiles = [providerPatchPath, disabledPluginsPatch, mcpPatchPath, workbenchMarketPatchPath, teamPluginMarketPatchPath, botMarketPatchPath, botRuntimePatchPath, webSearchPatchPath]
      .filter((path): path is string => path !== undefined)
    if (!safeMode) {
      try {
        const discovered = await ensurePluginMarketDefaults(
          accountHome(),
          join(runtimeDir, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
        )
        if (discovered) console.info('[desktop] initialized bundled plugin discovery')
      } catch (error) {
        console.info(`[desktop] plugin discovery initialization deferred: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
  }
  mark('Host starting')
  const startup = backend.start(prepareDesktopHost)
  bootSession.track(startup)
  stopAccountBackend = () => backend.close()
  flushAccountStorage = () => { desktopStorage.flushSync() }
  // The workspace runs in the account's isolated session, so both custom schemes
// must be registered on that partition's protocol as well as the default one.
  accountRequired()
  const accountProtocol = session.fromPartition(activeAccount!.partition).protocol
  installDesktopProtocol(name => packagedPagePath(name), undefined, accountProtocol)
  accountProtocol.handle(SCHEME, request => dispatchAppDocument(request, bootSession.documentTarget(frontend)))
  installDesktopProtocol(name => packagedPagePath(name))
  protocol.handle(SCHEME, request => dispatchAppDocument(request, bootSession.documentTarget(frontend)))
  const assertMain = (event: IpcMainInvokeEvent): BrowserWindow => {
    assertDesktopSender(event, ['app'])
    if (mainWindow === undefined || mainWindow.isDestroyed() || event.sender !== mainWindow.webContents
      || event.senderFrame === null || event.senderFrame !== mainWindow.webContents.mainFrame) {
      throw new Error('dsh desktop: rejected IPC from an unowned renderer')
    }
    return mainWindow
  }
  const taskArtifactService = safeMode || knowledgeClient === undefined ? undefined : createTaskArtifactService({
    storagePath: join(dirname(accountHome()), 'task-artifacts.json'),
    harnessUrl: () => loopbackHarnessOrigin(hostUrl()),
    harnessCookie: () => hostSessionCookie(hostCookie()),
    getClient: () => knowledgeClient,
    openPath: path => shell.openPath(path),
    revealPath: path => shell.showItemInFolder(path),
    log: line => { console.warn(line); harnessLog.note(line) }
  })
  if (taskArtifactService !== undefined) {
    stopTaskArtifactService = () => taskArtifactService.stop()
  }
  const libraryPinStore = safeMode ? undefined : createLibraryPinStore({
    storagePath: pinStoragePath(dirname(accountHome())),
    log: line => { console.warn(line); harnessLog.note(line) }
  })
  if (libraryPinStore !== undefined) {
    stopLibraryPinStore = () => libraryPinStore.flush()
  }
  const knowledgeIpc = createKnowledgeIpc(() => knowledgeClient, {
    ...(taskArtifactService === undefined ? {} : { artifacts: taskArtifactService }),
    ...(libraryPinStore === undefined ? {} : { pins: libraryPinStore })
  })
  ipcMain.removeHandler(DESKTOP_IPC.knowledgeRequest)
  ipcMain.handle(DESKTOP_IPC.knowledgeRequest, async (event, action: unknown, payload: unknown) => {
    assertMain(event)
    return knowledgeIpc.handle(action, payload)
  })
  const knoxMailIpc = createKnoxMailIpc({
    runCli: createNodeCliRunner({ resolveCli: () => resolveKnoxMailCli(import.meta.url) }),
    dshHome
  })
  ipcMain.removeHandler(DESKTOP_IPC.knoxMailRequest)
  ipcMain.handle(DESKTOP_IPC.knoxMailRequest, async (event, action: unknown, payload: unknown) => {
    assertMain(event)
    return knoxMailIpc.handle(action, payload)
  })
  ecombusLoginController?.cancel()
  const ecombusLogin = new EcombusLoginController({
    businessLine: 'ecombus',
    createWindow: () => createElectronEcombusLoginWindow({
      businessLine: 'ecombus',
      loginUrl: ECOMMBUS_LOGIN_URL,
      ...(mainWindow !== undefined && !mainWindow.isDestroyed() ? { parent: mainWindow } : {})
    }),
    bind: async accessToken => {
      const client = ecombusBindingClient
      if (client === undefined) {
        throw new EcombusLoginError('LOGIN_ACCOUNT_UNAVAILABLE', '鹏宝账号尚未就绪，请登录后重试。')
      }
      return await client.bind(accessToken)
    }
  })
  ecombusLoginController = ecombusLogin
  const ecombusBindingIpc = createEcombusBindingIpc(() => ecombusBindingClient, { login: ecombusLogin })
  ipcMain.removeHandler(DESKTOP_IPC.ecombusBindingRequest)
  ipcMain.handle(DESKTOP_IPC.ecombusBindingRequest, async (event, action: unknown, payload: unknown) => {
    assertMain(event)
    return ecombusBindingIpc.handle(action, payload)
  })
  utoperLoginController?.cancel()
  const utoperLogin = new EcombusLoginController({
    businessLine: 'utoper',
    createWindow: () => createElectronEcombusLoginWindow({
      businessLine: 'utoper',
      loginUrl: UTOPER_LOGIN_URL,
      ...(mainWindow !== undefined && !mainWindow.isDestroyed() ? { parent: mainWindow } : {})
    }),
    bind: async accessToken => {
      const client = utoperBindingClient
      if (client === undefined) {
        throw new EcombusLoginError('LOGIN_ACCOUNT_UNAVAILABLE', '鹏宝账号尚未就绪，请登录后重试。')
      }
      return await client.bind(accessToken)
    }
  })
  utoperLoginController = utoperLogin
  const utoperBindingIpc = createEcombusBindingIpc(() => utoperBindingClient, {
    login: utoperLogin,
    businessLine: 'utoper'
  })
  ipcMain.removeHandler(DESKTOP_IPC.utoperBindingRequest)
  ipcMain.handle(DESKTOP_IPC.utoperBindingRequest, async (event, action: unknown, payload: unknown) => {
    assertMain(event)
    return utoperBindingIpc.handle(action, payload)
  })
  const ecombusActionsIpc = createEcombusActionsIpc({
    getClient: () => ecombusActionsClient,
    confirmations: ecombusActionConfirmations
  })
  ipcMain.removeHandler(DESKTOP_IPC.ecombusActionsRequest)
  ipcMain.handle(DESKTOP_IPC.ecombusActionsRequest, async (event, action: unknown, payload: unknown) => {
    assertMain(event)
    return ecombusActionsIpc.handle(action, payload)
  })
  ipcMain.removeHandler('desktop-host-plugin:status')
  ipcMain.handle('desktop-host-plugin:status', async event => {
    assertMain(event)
    return {
      ...await resolveHostPluginState(dshHome, BUILTIN_IMAGE_GENERATION),
      marketActive: await profileHasEnabledBundle(dshHome, BUILTIN_IMAGE_GENERATION)
    }
  })
  ipcMain.removeHandler('desktop-host-plugin:set-enabled')
  ipcMain.handle('desktop-host-plugin:set-enabled', async (event, enabled: unknown) => {
    assertMain(event)
    if (typeof enabled !== 'boolean') throw new Error('Expected an enabled state')
    if (enabled) {
      const handoff = await prepareProfileBundleForHostEnable(dshHome, BUILTIN_IMAGE_GENERATION)
      if (!handoff.ok) return handoff
    }
    await setHostPluginEnabled(dshHome, BUILTIN_IMAGE_GENERATION, enabled)
    console.info(`[desktop] built-in image generation ${enabled ? 'enabled' : 'disabled'}; Harness restart required`)
    return { ok: true, enabled, restartRequired: true }
  })
  const iconFile = packagedPagePath(app.isPackaged ? 'icon.png' : 'app-icon.png')
  const iconPath = existsSync(iconFile) ? iconFile : undefined
  const brandLogos = desktopBrandLogoPaths([runtimeDir, primaryRuntime])
  async function explicitDesktopLocale(): Promise<string | undefined> {
    if (reportedLocale !== undefined) return reportedLocale
    return savedDesktopLocaleValue(dshHome, safeMode ? SAFE_MODE_PROFILE : 'desktop').catch(error => {
      console.warn('[desktop-locale] unable to read language preference', error)
      return undefined
    })
  }
  ipcMain.handle(DESKTOP_IPC.localeBootstrap, async event => {
    assertMain(event)
    return {
      languages: [...app.getPreferredSystemLanguages()],
      preference: await savedDesktopLocaleValue(dshHome, safeMode ? SAFE_MODE_PROFILE : 'desktop').catch(error => {
        console.warn('[desktop-locale] unable to read language preference', error)
        return undefined
      }) ?? null
    }
  })
  const directoryPicker = new NativeDirectoryPicker()
  ipcMain.on(DESKTOP_IPC.localeChanged, (event, locale: unknown) => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) return
    const state = desktopLanguageState(locale)
    if (state === undefined) return
    const changed = state.active !== reportedLocale
    reportedLocale = state.active
    if (changed) directoryPicker.languageChanged()
    const resolved = state.display
    if (resolved === menuLocale) return
    menuLocale = resolved
    refreshApplicationMenu()
    refreshWindowsTray()
    if (!window.isDestroyed()) {
      window.webContents.send('desktop:ui-locale', menuLocale)
      window.webContents.send('updates:status-changed', getUpdateStatus())
    }
  })
  ipcMain.handle(DESKTOP_IPC.directoryPick, async event => {
    assertMain(event)
    const active = await explicitDesktopLocale()
    const target = effectiveNativeLocale(active, app.getPreferredSystemLanguages())
    const locale = target ?? 'en'
    return directoryPicker.pick({
      locale, target: target ?? active,
      nativeLocale, native: process.platform === 'darwin',
      confirmRestart: () => confirmNativeLocaleRestart({
        locale, appName: app.name,
        confirm: async prompt => {
          const choice = await dialog.showMessageBox(window, {
            type: 'info', ...prompt, defaultId: 0, cancelId: 0, noLink: true
          })
          return choice.response === 1
        },
        savedLocale: async () => effectiveNativeLocale(
          await savedDesktopLocaleValue(dshHome, safeMode ? SAFE_MODE_PROFILE : 'desktop'),
          app.getPreferredSystemLanguages()
        ),
        notSaved: async () => {
          await dialog.showMessageBox(window, {
            type: 'warning',
            message: nativeLocaleMessages[locale].notSaved,
            buttons: [nativeLocaleMessages[locale].close]
          })
        },
        restart: () => {
          skipQuitConfirmation = true
          app.relaunch({ args: nativeLocaleRelaunchArguments(process.argv, locale) })
          app.quit()
        }
      }),
      open: async panelLocale => {
        // Unknown actual native languages use system-provided text rather than
        // claiming an English title matches controls in another language.
        const prompt = panelLocale === undefined ? undefined : workspaceDirectoryPrompt(panelLocale)
        const result = await dialog.showOpenDialog(window, {
          ...(prompt === undefined ? {} : { title: prompt, message: prompt }),
          properties: ['openDirectory', 'createDirectory']
        })
        return result.canceled ? null : result.filePaths[0] ?? null
      }
    })
  })
  function updateRelayHost(): void {
    const origin = loopbackHarnessOrigin(hostUrl())
    const cookie = hostSessionCookie(hostCookie())
    accountRelay?.setHost(origin && cookie ? { origin, cookie, home: dshHome } : undefined)
  }
  function publishMobileStatus(): void {
    if (window.isDestroyed() || window.webContents.isDestroyed()) return
    window.webContents.send(DESKTOP_IPC.mobileStatusChanged, {
      connected: Boolean(accountRelay?.connected || mobileBridge?.snapshot().connected)
    })
  }
  let mobileWindow: BrowserWindow | undefined
  const mobileBridge = safeMode ? undefined : new LanMobileBridge({
    // Constructed before startDesktopProduct. Resolve the extension when the
    // bridge starts, after the product runtime exists.
    product: () => readDesktopProductMobileExtension(),
    productName: app.getName(),
    harnessUrl: () => loopbackHarnessOrigin(hostUrl()),
    harnessCookie: () => hostSessionCookie(hostCookie()),
    locale: () => legacyLocale(menuLocale),
    ...(iconPath === undefined ? {} : { appIconPath: iconPath }),
    ...(brandLogos === undefined ? {} : { brandLogoPaths: brandLogos }),
    cloudflaredCacheDir: join(app.getPath('userData'), 'bin'),
    forceCloudflareFailure: process.env.DSH_TUNNEL_FORCE_PINGGY === '1',
    tunnelLog: message => { console.warn(message) },
    port: desktopMobilePort(app.isPackaged && !desktopDevelopmentBuild()),
    // Two desktop apps can pair at once. The bridge still tries this port first.
    fallbackOnAddressInUse: true,
    onReconnectRequested: () => {
      void openMobilePairing('reconnect').catch((error: unknown) => { console.error(error) })
    },
    onConnectedChange: publishMobileStatus,
    pairingPinStore: createFilePairingPinStore(pairingPinStorePath(app.getPath('userData')))
  })
  if (mobileBridge) stopLanBridge = () => mobileBridge.stop()
  stopRecoveredHost = async () => {
    await backend.stop()
    await mobileBridge?.stop()
  }
  releaseRecoveredPage = async () => {
    desktopStorage.flushSync()
    if (window.isDestroyed() || window.webContents.isDestroyed()) return
    window.webContents.stop()
    windowState?.captureApplicationZoom()
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([
      window.loadURL('about:blank').catch((error: unknown) => { console.error(error) }),
      new Promise<void>(resolve => { timer = setTimeout(resolve, 3000) })
    ]).finally(() => { if (timer !== undefined) clearTimeout(timer) })
  }
  async function openMobilePairing(reason: 'manual' | 'reconnect' = 'manual'): Promise<void> {
    if (mobileBridge === undefined) return
    const opened = await presentMobilePairing({
      bridge: mobileBridge,
      reason,
      parent: window.isDestroyed() ? undefined : window,
      ...(mobileWindow === undefined ? {} : { current: mobileWindow }),
      locale: menuLocale,
      ...(iconPath === undefined ? {} : { iconPath }),
      hostReady: hostUrl() !== undefined
    })
    if (opened !== undefined && opened !== mobileWindow) {
      opened.on('closed', () => { if (mobileWindow === opened) mobileWindow = undefined })
    }
    mobileWindow = opened
  }
  if (mobileBridge !== undefined) {
    ipcMain.handle(DESKTOP_IPC.mobileOpen, async event => {
      assertMain(event)
      try {
        await openMobilePairing()
      } catch (error: unknown) {
        console.error(error)
        return mobileOpenFailure(error, menuLocale)
      }
    })
    ipcMain.handle(DESKTOP_IPC.mobileStatus, event => {
      assertMain(event)
      return { connected: Boolean(accountRelay?.connected || mobileBridge.snapshot().connected) }
    })
  }
  const repairDrafts = new RepairDrafts()
  const repairSessions = new RepairSessionStore(join(app.getPath('userData'), 'recovery'))
  const presetsDirectory = join(runtimeDir, 'node_modules', '@deepseek-ai', 'dsh-agent-presets', 'presets')
  const repairAgent = new RepairAgentService({
    harnessUrl: () => loopbackHarnessOrigin(hostUrl()),
    harnessAuthToken: () => undefined,
    harnessCookie: () => hostSessionCookie(hostCookie()),
    environment: () => safeMode ? 'safe' : 'normal',
    sessionStateDirectory: join(app.getPath('userData'), 'recovery'),
    ensureHarnessReady: async () => {},
    workspaceDirectory: dshHome,
    harnessLogPath: join(accountRoot(), 'logs', 'harness.log'),
    ...(existsSync(presetsDirectory) ? { shippedPresetsDirectory: presetsDirectory } : {}),
    locale: () => legacyLocale(menuLocale),
    appVersion: () => app.getVersion()
  })
  let repairOpening: Promise<{ ok: boolean; error?: string }> | undefined
  function openRepairAgent(prompt: string, fresh: boolean): Promise<{ ok: boolean; error?: string }> {
    repairOpening ??= openRepairAgentNow(prompt, fresh).finally(() => { repairOpening = undefined })
    return repairOpening
  }
  async function openRepairAgentNow(prompt: string, fresh: boolean): Promise<{ ok: boolean; error?: string }> {
    const locale = menuLocale
    if (hostUrl() === undefined) {
      return { ok: false, error: desktopDailyText(locale, 'repairNotReady') }
    }
    const previous = safeMode ? undefined : await repairSessions.load('normal')
    const session = await repairAgent.initSession({ fresh })
    if (!session.ok || session.sessionId === undefined) {
      const detail = (session.error ?? '').split('\n').map(line => line.trim()).filter(line => line.length > 0).slice(0, 2).join(' ').slice(0, 240)
      return {
        ok: false,
        error: `${desktopDailyText(locale, 'repairOpenFailed')}${detail.length > 0 ? `: ${detail}` : '.'}`
      }
    }
    try {
      applyRepairNavigation({
        storage: desktopStorage,
        drafts: repairDrafts,
        sessionId: session.sessionId,
        prompt,
        rememberReturn: !safeMode,
        ...(previous?.sessionId === undefined ? {} : { previousSessionId: previous.sessionId })
      })
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      return { ok: false, error: detail.slice(0, 240) }
    }
    if (!window.isDestroyed()) await loadDesktopPage(window, window.webContents.getURL())
    return { ok: true }
  }
  ipcMain.handle(DESKTOP_IPC.repairOpen, event => {
    assertMain(event)
    const locale = legacyLocale(menuLocale)
    return openRepairAgent(sidebarRepairPrompt(locale, harnessLog.pluginDiagnostics()), true)
  })
  ipcMain.handle(DESKTOP_IPC.repairDraftGet, (event, sessionId: unknown) => {
    assertMain(event)
    return typeof sessionId === 'string' ? repairDrafts.get(sessionId) : {}
  })
  ipcMain.handle(DESKTOP_IPC.repairDraftAck, (event, sessionId: unknown, token: unknown) => {
    assertMain(event)
    return { ok: typeof sessionId === 'string' && typeof token === 'string' && repairDrafts.acknowledge(sessionId, token) }
  })
  ipcMain.handle(DESKTOP_IPC.publishHtml, async (event, value: unknown) => {
    assertMain(event)
    const gateway = accountGateway
    if (gateway === undefined) throw new Error('Pengbao account is not ready')
    return gateway.publishHtmlBundle(value)
  })
  ipcMain.handle(DESKTOP_IPC.publishHtmlPassword, async (event, token: unknown, password: unknown) => {
    assertMain(event)
    const gateway = accountGateway
    if (gateway === undefined) throw new Error('Pengbao account is not ready')
    if (typeof token !== 'string' || (password !== null && typeof password !== 'string')) throw new Error('Invalid published page password request')
    return gateway.setPublishedPassword(token, password)
  })
  ipcMain.handle(DESKTOP_IPC.boot, async event => {
    assertDesktopSender(event, ['app'])
    return bootSession.readLiveBoot()
  })
  restartDesktop = async () => {
    if (quitting || window.isDestroyed()) return false
    let currentUrl = ''
    try { currentUrl = window.webContents.getURL() } catch { return false }
    const session = harnessRestarts.begin(currentUrl)
    if (session === undefined) return false
    try {
      return await runHarnessRestart(harnessRestartSteps(session.id))
    } catch (error: unknown) {
      console.error(error)
      if (harnessRestarts.isCurrent(session.id)) harnessRestarts.end(session.id)
      return false
    }
  }
  function harnessRestartSteps(sessionId: number): HarnessRestartSteps {
    return {
      sessionId,
      isCurrent: id => harnessRestarts.isCurrent(id),
      end: id => harnessRestarts.end(id),
      cancelled: () => quitting || window.isDestroyed() || window.webContents.isDestroyed(),
      blocked: () => stability.blocksNavigation(),
      showWaiting: showHarnessRestartWaiting,
      stop: () => backend.stop(),
      // Core repair and projection share the backend start preparation.
      // Repair failures must reject startup instead of continuing through this hook.
      prepareStart: () => Promise.resolve(),
      reportPrepareStartFailure: error => {
        console.error('[harness-restart] prepareStart failed', error)
        const detail = error instanceof Error ? error.message : String(error)
        harnessLog.note(`[desktop] harness restart continued after projection failure: ${detail}`)
      },
      start: async () => {
        try {
          const restarted = backend.start(prepareDesktopHost)
          bootSession.track(restarted)
          await restarted
        } catch (error: unknown) {
          console.error(error)
          throw error
        }
      },
      resume: async id => {
        if (!harnessRestarts.isCurrent(id)) return false
        const url = harnessRestarts.resumeUrl(id)
        if (url === undefined) return false
        return loadDesktopPage(window, url)
      },
      recoverDocument: () => {
        if (!quitting && !stability.blocksNavigation()) stability.processRecovery.start('window')
      },
      reportStopFailure: reportHarnessStopFailure
    }
  }
  async function showHarnessRestartWaiting(): Promise<boolean> {
    if (window.isDestroyed()) return false
    if (isSplashPageUrl(window.webContents.getURL(), splashPage)) {
      window.show()
      return true
    }
    const loaded = await loadDesktopPage(window, desktopFileUrl(splashPage, { productName: app.getName() }))
    if (!window.isDestroyed()) window.show()
    return loaded
  }
  async function reportHarnessStopFailure(error: unknown): Promise<void> {
    console.error(error)
    const box = {
      type: 'error' as const,
      message: desktopDailyText(menuLocale, 'harnessStopFailed'),
      buttons: [updateText(menuLocale, 'ok')],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    }
    const shown = window.isDestroyed() ? dialog.showMessageBox(box) : dialog.showMessageBox(window, box)
    await shown.catch((failure: unknown) => { console.error(failure) })
  }
  ipcMain.handle(DESKTOP_IPC.restartHarness, async event => {
    assertMain(event)
    return { ok: await restartDesktop() }
  })
  ipcMain.removeHandler('desktop-titlebar:popup-menu')
  ipcMain.handle('desktop-titlebar:popup-menu', (event, name: unknown, x: unknown, y: unknown) => {
    const owner = assertMain(event)
    if (!usesDesktopCaption(process.platform)) throw new Error('The caption menu is only available on Windows and Linux.')
    const request = parseWindowsMenuRequest(name, x, y)
    const zoomFactor = owner.webContents.getZoomFactor()
    const template = windowsMenuTemplate(request.name, menuLocale, zoomFactor, {
      run: command => { void runWindowsCaptionCommand(owner, command).catch((error: unknown) => { console.error(error) }) },
      sendEditingKey: key => { shortcuts?.sendEditingKey(key.keyCode, key.modifiers) }
    }, app.name)
    return new Promise<void>(resolve => {
      Menu.buildFromTemplate(template).popup({
        window: owner,
        x: Math.round(request.x * zoomFactor),
        y: Math.round(request.y * zoomFactor),
        callback: () => resolve()
      })
    })
  })
  ipcMain.removeHandler('desktop-titlebar:set-theme')
  ipcMain.handle('desktop-titlebar:set-theme', (event, isDark: unknown, source: unknown) => {
    const owner = assertMain(event)
    if (typeof isDark !== 'boolean') throw new Error('The DSH Desktop titlebar theme must be a boolean.')
    const themeSource = source === 'light' || source === 'dark' || source === 'system' ? source : undefined
    if (source !== undefined && themeSource === undefined) {
      throw new Error('The DSH Desktop native theme source must be light, dark or system.')
    }
    // themeSource drives prefers-color-scheme on every platform. A resolved
    // boolean would freeze "system". macOS also restyles the sidebar material;
    // Windows and Linux keep the opaque caption path.
    if (themeSource !== undefined) nativeTheme.themeSource = themeSource
    if (process.platform === 'darwin') applyMacosWindowBackdrop(owner, isDark)
    if (usesDesktopCaption(process.platform)) {
      owner.setTitleBarOverlay(windowsTitleBarOverlay(isDark))
      owner.setBackgroundColor(windowsChromeBackground(isDark))
    }
    return { ok: true }
  })
  async function runWindowsCaptionCommand(owner: BrowserWindow, command: DesktopMenuCommand): Promise<void> {
    const contents = owner.webContents
    switch (command) {
      case 'connect-phone':
        await openMobilePairing()
        return
      case 'restart-harness':
        await restartDesktop()
        return
      case 'safe-mode':
        restartInSafeMode()
        return
      case 'show-harness-log':
        shell.showItemInFolder(join(accountRoot(), 'logs', 'harness.log'))
        return
      case 'check-for-updates':
        await checkForUpdates(true)
        return
      case 'reload':
        contents.reload()
        return
      case 'toggle-devtools':
        contents.toggleDevTools()
        return
      case 'zoom-reset':
        contents.setZoomLevel(0)
        return
      case 'zoom-in':
        contents.setZoomLevel(Math.min(3, contents.getZoomLevel() + 0.5))
        return
      case 'zoom-out':
        contents.setZoomLevel(Math.max(-3, contents.getZoomLevel() - 0.5))
        return
      case 'toggle-fullscreen':
        owner.setFullScreen(!owner.isFullScreen())
        return
      case 'about':
        await presentAbout(owner, menuLocale)
        return
      case 'explore-enterprise':
        await shell.openExternal(ENTERPRISE_URL)
        return
      case 'switch-account':
        requestAccountSwitch()
        return
      case 'quit':
        app.quit()
        return
      default:
        return
    }
  }
  let waitForSafeModeAction: ((value: { action: unknown; selection: unknown }) => void) | undefined
  if (safeMode) {
    ipcMain.handle(DESKTOP_IPC.safeModeAction, (event, action: unknown, selection: unknown) => {
      assertMain(event)
      const resolve = waitForSafeModeAction
      waitForSafeModeAction = undefined
      if (resolve === undefined) return { ok: false }
      resolve({ action, selection })
      return { ok: true }
    })
  }
  ipcMain.handle(DESKTOP_IPC.bootFailed, (event, message: unknown) => {
    assertMain(event)
    if (typeof message !== 'string' || message.length === 0 || message.length > 4_000) {
      throw new Error('dsh desktop: startup failure must be text')
    }
    crashUpload.discardPendingPluginFailure()
    void reportFatal(new Error(message), 'web-boot')
  })
let rewriteLoopbackSockets = true
  window.once('closed', () => { rewriteLoopbackSockets = false })
  const hostWebSocketHeaders = (details: Electron.OnBeforeSendHeadersListenerDetails, callback: (response: Electron.BeforeSendResponse) => void): void => {
    callback(loopbackSocketHeaderPatch({
      hostUrl: hostUrl(),
      cookie: hostCookie(),
      requestUrl: details.url,
      requestHeaders: details.requestHeaders,
      webContentsId: details.webContentsId,
      window: rewriteLoopbackSockets ? window : undefined
    }))
  }
  // The workspace window uses its account partition, not defaultSession.
  // Register on both so legacy pages and the account-owned workspace share
  // the same authenticated WebSocket handshake.
  for (const hostSession of [session.fromPartition(activeAccount!.partition), session.defaultSession]) {
    hostSession.webRequest.onBeforeSendHeaders(LOOPBACK_SOCKET_FILTER, hostWebSocketHeaders)
  }
  focusExistingInstance = showMainWindow
  app.on('activate', () => { showMainWindow() })
  const createQuitConfirmation = (): DesktopQuitConfirmation => new DesktopQuitConfirmation({
    locale: () => menuLocale,
    inspect: () => {
      if (desktopHost === undefined && backend.state.phase !== 'starting') return undefined
      if (backend.state.phase !== 'ready' || desktopHost === undefined) {
        return Promise.reject(new Error('Desktop Host task status is unavailable'))
      }
      return desktopHost.inspectQuit()
    },
    show: options => window.isDestroyed() ? dialog.showMessageBox(options) : dialog.showMessageBox(window, options),
    focus: showMainWindow
  })
  let quitConfirmation = createQuitConfirmation()
  let quitCleanupComplete = false
  let installingUpdate = false
  let hostReady = false
  if (app.isPackaged) {
    startUpdateManager({
      canCheckAutomatically: () => hostReady && !quitting && !safeMode,
      prepareToInstall: async () => {
        crashUpload.markCleanExit()
        accountRelay?.stop()
        quitConfirmation.dispose()
        quitting = true
        await backend.stop()
        const bundle = appBundlePathFromExecutable(process.execPath)
        if (bundle !== undefined) {
          const result = await quarantineAppBundleLaunchAgents({
            dshHome,
            appBundlePath: bundle,
            log: message => { console.info(message) }
          })
          if (result.failures.length > 0) {
            throw new Error('Unable to stop background services before replacing DSH Desktop.')
          }
        }
        installingUpdate = true
      },
      installFailed: async () => {
        installingUpdate = false
        quitting = false
        quitConfirmation = createQuitConfirmation()
        await dialog.showMessageBox({
          type: 'error',
          message: desktopDailyText(menuLocale, 'appInstallFailed'),
          buttons: [updateText(menuLocale, 'ok')]
        })
      }
    })
  }
  const finishQuit = (): void => {
    if (quitting) return
    quitting = true
    accountRelay?.stop()
    quitConfirmation.dispose()
    crashUpload.markCleanExit()
    if (windowsTray !== undefined && !windowsTray.isDestroyed()) windowsTray.destroy()
    windowsTray = undefined
    stability.dispose()
    desktopStorage.flushSync()
    windowState?.flushSync()
    // Safe Mode has no phone bridge. Each step is awaited on its own so
    // closing the Host and the second quit still run.
    void runQuitSteps([
      () => disposeFileDrag(),
      () => stopOperationReports(),
      () => operationJournal.drain(500),
      () => mobileBridge?.stop(),
      () => backend.close(),
      () => disposeDesktopProduct(),
      () => deactivateAccount()
    ]).finally(() => {
      quitCleanupComplete = true
      app.quit()
    })
  }
  app.on('before-quit', event => {
    if (accountSwitching && !quitting) { event.preventDefault(); return }
    if (quitting) {
      if (!quitCleanupComplete && !installingUpdate) event.preventDefault()
      return
    }
    event.preventDefault()
    if (skipQuitConfirmation || sessionEnding) { finishQuit(); return }
    void quitConfirmation.confirm().then(approved => {
      if (approved) finishQuit()
    }).catch((error: unknown) => { console.error('desktop quit: confirmation failed', error) })
  })
  // A configuration repair may replace the failed first attempt. Continue the
  // window setup only once the queued recovery leaves a ready current Host.
  if (!await continueAfterHostStartup(startup, {
    whenIdle: () => hostFailures.whenIdle(),
    isReady: () => !quitting && !window.isDestroyed() && backend.state.phase === 'ready'
  })) return
  mark('Harness ready')
  hostReady = true
  backendReady = true
  if (hostUrl() === undefined) throw new Error('Desktop Host is unavailable')
  if (mobileBridge !== undefined) {
    const credential = accountController?.relayCredential()
    if (credential && !accountCleanupBlocked) {
      accountRelay = new AccountRelay({
        directory: join(dirname(accountHome()), 'mobile'),
        onChange: publishMobileStatus
      })
      accountRelay.update(credential)
      updateRelayHost()
    }
    void mobileBridge.start().catch((error: unknown) => { console.error(error) })
  }
  if (taskArtifactService !== undefined) taskArtifactService.start()
  const opened = await loadDesktopPage(window, `${SCHEME}://app/`)
  mark(opened ? 'app page opened' : 'app page failed')
  if (!opened) {
    if (!quitting && !stability.blocksNavigation()) stability.processRecovery.start('window')
    return
  }
  windowState?.restoreMaximized(window)
  window.show()
  let desktopHealthReports: PluginHealthReport[] = []
  let desktopHealthLoaded = false
  async function loadDesktopHealthReports(): Promise<readonly PluginHealthReport[]> {
    if (desktopHealthLoaded) return desktopHealthReports
    const locale = legacyLocale(menuLocale)
    const runtimeVersion = bundledHarnessVersion(app.getAppPath()) ?? app.getVersion()
    const names = await listInstalledProfilePlugins(dshHome, DESKTOP_PROFILE)
    desktopHealthReports = await Promise.all(names.map(async name => evaluatePluginMarketCompatibility({
      packageName: name,
      installedVersion: await installedPluginVersion(dshHome, DESKTOP_PROFILE, name),
      currentRuntimeVersion: runtimeVersion,
      timeoutMs: 2_500,
      locale
    })))
    desktopHealthLoaded = true
    return desktopHealthReports
  }
  async function revealPath(path: string, success: string): Promise<{ ok: boolean; notice: string }> {
    const error = await shell.openPath(path)
    if (error !== '') return { ok: false, notice: error }
    return { ok: true, notice: success }
  }
  async function confirmMaintenance(message: string, confirmLabel: string): Promise<boolean> {
    const locale = legacyLocale(menuLocale)
    const result = await dialog.showMessageBox(window, {
      type: 'warning',
      message,
      buttons: [locale === 'zh' ? '取消' : 'Cancel', confirmLabel],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    return result.response === 1
  }
  async function upgradeDesktopPlugins(plugins: readonly string[]): Promise<{ ok: boolean; notice: string }> {
    const locale = legacyLocale(menuLocale)
    const targets = upgradeTargets(plugins, await loadDesktopHealthReports())
    if (targets.length === 0) {
      return {
        ok: false,
        notice: locale === 'zh' ? '所选插件没有可升级的兼容版本。' : 'No compatible upgrade candidate found for selected plugins.'
      }
    }
    const pnpm = pnpmEntryPath(app.getAppPath(), existsSync)
    if (pnpm === undefined) {
      return { ok: false, notice: locale === 'zh' ? '找不到 pnpm，不能升级插件。' : 'pnpm is unavailable, so the plugin cannot be upgraded.' }
    }
    const failed: string[] = []
    for (const target of targets) {
      const result = await upgradePluginToGeneration({
        dshHome,
        pluginName: target.name,
        targetVersion: target.version,
        profile: DESKTOP_PROFILE,
        nodeExecutablePath: electronNodeExecutable(process.execPath),
        pnpmEntryPath: pnpm,
        pnpmRunnerPath: pluginPnpmRunnerPath(app.getAppPath()),
        hideConsoleBootstrapPath: packagedPagePath('windows-hide-console-import.mjs'),
        note: line => { console.info(line) }
      })
      if (!result.ok) failed.push(target.name)
    }
    desktopHealthLoaded = false
    if (failed.length === 0) {
      return {
        ok: true,
        notice: locale === 'zh'
          ? `成功升级 ${targets.length} 个插件。退出安全模式后生效。`
          : `Upgraded ${targets.length} plugin${targets.length === 1 ? '' : 's'}. They load after you exit Safe Mode.`
      }
    }
    return {
      ok: false,
      notice: locale === 'zh' ? `以下插件未能升级：${failed.join('、')}` : `These plugins could not be upgraded: ${failed.join(', ')}`
    }
  }
  async function changeBackup(removalId: string, kind: 'restore' | 'delete'): Promise<{ ok: boolean; notice: string }> {
    const locale = legacyLocale(menuLocale)
    const backup = await resolvePluginRemovalBackup(dshHome, removalId)
    if (backup === undefined) {
      return { ok: false, notice: locale === 'zh' ? '这份恢复备份已不存在。' : 'This recovery backup no longer exists.' }
    }
    if (kind === 'restore' && backup.canRestore !== true) {
      return {
        ok: false,
        notice: locale === 'zh'
          ? `这份备份无法自动恢复：${backup.integrityDetail ?? '恢复材料不存在或不完整'}`
          : `This backup cannot be restored automatically: ${backup.integrityDetail ?? 'recovery material is missing or incomplete'}`
      }
    }
    const confirmed = await confirmMaintenance(
      kind === 'restore'
        ? (locale === 'zh' ? `从这份备份恢复 ${backup.pluginName}？` : `Restore ${backup.pluginName} from this backup?`)
        : (locale === 'zh' ? `永久删除 ${backup.pluginName} 的这份恢复备份？` : `Permanently delete this recovery backup for ${backup.pluginName}?`),
      kind === 'restore' ? (locale === 'zh' ? '恢复' : 'Restore') : (locale === 'zh' ? '永久删除' : 'Delete permanently')
    )
    if (!confirmed) {
      return {
        ok: true,
        notice: kind === 'restore'
          ? (locale === 'zh' ? '未恢复插件，备份保持不变。' : 'The plugin was not restored; the backup is unchanged.')
          : (locale === 'zh' ? '已保留恢复备份。' : 'The recovery backup was kept.')
      }
    }
    const result = kind === 'restore'
      ? await restorePluginRemovalBackup(dshHome, removalId, line => { console.info(line) })
      : await cleanupVerifiedRemovalBackup(dshHome, removalId, line => { console.info(line) })
    if (!result.ok) {
      return {
        ok: false,
        notice: locale === 'zh'
          ? `${kind === 'restore' ? '恢复失败' : '备份未删除'}：${result.reason ?? '未知错误'}`
          : `${kind === 'restore' ? 'Restore failed' : 'Backup kept'}: ${result.reason ?? 'unknown error'}`
      }
    }
    return {
      ok: true,
      notice: kind === 'restore'
        ? (locale === 'zh' ? `已恢复 ${backup.pluginName}。退出安全模式后验证。` : `Restored ${backup.pluginName}. Exit Safe Mode to verify it.`)
        : (locale === 'zh' ? `已永久删除 ${backup.pluginName} 的这份恢复备份。` : `Permanently deleted the recovery backup for ${backup.pluginName}.`)
    }
  }
  if (safeMode) {
    const profileMaintenance = new ShellProfileMaintenance({
      dshHome, runtimeDir,
      activeProfiles: () => [SAFE_MODE_PROFILE],
      note: line => { console.info(line); harnessLog.note(line) },
      packageRuntime: () => {
        const pnpm = pnpmEntryPath(runtimeDir, existsSync)
        if (pnpm === undefined) throw new Error('Bundled pnpm is unavailable for Profile maintenance')
        return {
          dshHome, nodeExecutablePath: electronNodeExecutable(process.execPath),
          pnpmEntryPath: pnpm, pnpmRunnerPath: pluginPnpmRunnerPath(runtimeDir),
          hideConsoleBootstrapPath: packagedPagePath('windows-hide-console-import.mjs'),
          environment: hostEnvironment
        }
      }
    })
    void runSafeModeManager({
      dshHome,
      profile: DESKTOP_PROFILE,
      locale: app.getLocale().toLowerCase().startsWith('zh') ? 'zh' : 'en',
      productName: app.getName(),
      theme: nativeTheme.themeSource,
      show: url => {
        if (window.isDestroyed()) return
        window.webContents.send(DESKTOP_IPC.safeModeFrame, url)
      },
      nextAction: () => new Promise(resolve => { waitForSafeModeAction = resolve }),
      quit: () => { app.quit() },
      exitSafeMode,
      loadBackups: async () => (await snapshotPluginRemovalLedger(dshHome)).backups,
      loadHealthReports: () => loadDesktopHealthReports(),
      loadProfiles: async () => {
        const zh = legacyLocale(menuLocale) === 'zh'
        const labels = {
          ready: zh ? '就绪' : 'Ready', 'needs-repair': zh ? '需要维修' : 'Needs repair',
          busy: zh ? '使用中' : 'In use', skipped: zh ? '已跳过' : 'Skipped',
          invalid: zh ? '配置无效' : 'Invalid', error: zh ? '检查失败' : 'Inspection failed'
        }
        return (await profileMaintenance.inspect()).map(report => ({
          name: report.name, status: labels[report.status],
          repairable: report.kind === 'normal' && report.status !== 'busy' && report.status !== 'error',
          detail: [report.detail,
            ...report.conflicts.map(issue => issue.packageName + ': ' + issue.installedVersion + ' → ' + issue.bundledVersion + ' (' + issue.reason + ')'),
            ...(report.missingDependencies.length ? [(zh ? '缺少依赖：' : 'Missing dependencies: ') + report.missingDependencies.join(', ')] : [])
          ].filter(Boolean).join('\n')
        }))
      },
      repairProfiles: async selection => {
        const zh = legacyLocale(menuLocale) === 'zh'
        const names = selection === 'all' ? (zh ? '全部普通 Profile' : 'all normal Profiles') : selection.join(', ')
        if (!await confirmMaintenance(
          zh ? '对 ' + names + ' 执行增量依赖修复？现有依赖树和锁文件将保留供 pnpm 更新，可能下载缺失依赖并运行安装脚本。使用中的 Profile 会跳过。'
            : 'Incrementally repair ' + names + '? The existing tree and lockfile are retained for pnpm updates. Missing dependencies may download and installation scripts may run. Profiles in use are skipped.',
          zh ? '修复依赖' : 'Repair dependencies'
        )) return { ok: true, notice: zh ? '已取消，依赖未修改。' : 'Cancelled; dependencies were not changed.' }
        const results = await profileMaintenance.repair(selection)
        return {
          ok: results.every(result => result.status === 'repaired'),
          notice: results.length ? results.map(result => result.name + ': ' + (result.status === 'repaired' ? (zh ? '依赖复检完成；运行时需退出安全模式后验证' : 'Dependencies checked; runtime validation requires leaving Safe Mode') : (result.detail ?? result.status))).join('\n')
            : (zh ? '没有可维修的普通 Profile。' : 'No normal Profiles are available for repair.')
        }
      },
      upgradePlugins: plugins => upgradeDesktopPlugins(plugins),
      openRecoveryDirectory: () => revealPath(dshHome, app.getLocale().toLowerCase().startsWith('zh')
        ? '已打开 Profile 恢复材料目录。'
        : 'Opened the Profile recovery material folder.'),
      openBackup: async removalId => {
        const locale = legacyLocale(menuLocale)
        const backup = await resolvePluginRemovalBackup(dshHome, removalId)
        if (backup === undefined) {
          return { ok: false, notice: locale === 'zh' ? '这份恢复备份已不存在。' : 'This recovery backup no longer exists.' }
        }
        return revealPath(backup.backupDirectory, locale === 'zh'
          ? `已打开 ${backup.pluginName} 的恢复备份。`
          : `Opened the recovery backup for ${backup.pluginName}.`)
      },
      restoreBackup: removalId => changeBackup(removalId, 'restore'),
      deleteBackup: removalId => changeBackup(removalId, 'delete'),
      openAgent: prompt => openRepairAgent(
        prompt ?? safeModeRepairPrompt(app.getLocale().toLowerCase().startsWith('zh') ? 'zh' : 'en'),
        true
      ),
      isQuitting: () => quitting || window.isDestroyed()
    }).catch((error: unknown) => { void reportFatal(error) })
  }
}

void main().catch((error: unknown) => {
  console.error(error)
  reportStartupFailure(error)
  void app.whenReady().catch(() => undefined).then(() => reportFatal(error, 'main')).finally(() => { app.exit(1) })
})
