import type { IpcMainInvokeEvent } from 'electron'

/** IPC channel names private to the desktop bundle. Product handlers arrive with their modules. */
export const DESKTOP_IPC = {
  fileSave: 'pengbao-desktop:file-save',
  clipboardImageRead: 'pengbao-desktop:clipboard-image-read',
  shortcutsInput: 'pengbao-desktop:shortcuts-input',
  shortcutsCloseWindow: 'pengbao-desktop:shortcuts-close-window',
  shortcutsGet: 'pengbao-desktop:shortcuts-get',
  shortcutsEdit: 'pengbao-desktop:shortcuts-edit',
  shortcutsChanged: 'pengbao-desktop:shortcuts-changed',
  shortcutsRecording: 'pengbao-desktop:shortcuts-recording',
  boot: 'pengbao-desktop:boot',
  enterWorkspace: 'pengbao-desktop:enter-workspace',
  onboardingActive: 'pengbao-desktop:onboarding-active',
  onboardingApiKey: 'pengbao-desktop:onboarding-api-key',
  bootFailed: 'pengbao-desktop:boot-failed',
  restartHarness: 'pengbao-desktop:restart-harness',
  webImportAction: 'pengbao-desktop:web-import-action',
  safeModeFrame: 'pengbao-desktop:safe-mode-frame',
  safeModeAction: 'pengbao-desktop:safe-mode-action',
  mobileOpen: 'pengbao-desktop:mobile-open',
  mobileStatus: 'pengbao-desktop:mobile-status',
  mobileStatusChanged: 'pengbao-desktop:mobile-status-changed',
  repairOpen: 'pengbao-desktop:repair-open',
  repairDraftGet: 'pengbao-desktop:repair-draft-get',
  repairDraftAck: 'pengbao-desktop:repair-draft-ack',
  browserAcquire: 'pengbao-desktop:browser-acquire',
  browserRelease: 'pengbao-desktop:browser-release',
  browserOpenRequested: 'pengbao-desktop:browser-open-requested',
  directoryPick: 'pengbao-desktop:directory-pick',
  fileDragPrepare: 'pengbao-desktop:file-drag-prepare',
  fileDragCancel: 'pengbao-desktop:file-drag-cancel',
  fileDragStart: 'pengbao-desktop:file-drag-start',
  fileDragRelease: 'pengbao-desktop:file-drag-release',
  deviceInfo: 'pengbao-desktop:device-info',
  localeBootstrap: 'pengbao-desktop:locale-bootstrap',
  localeChanged: 'pengbao-desktop:locale-changed',
  updatesStatus: 'pengbao-desktop:updates-status',
  updatesOpen: 'pengbao-desktop:updates-open',
  updatesPresentation: 'pengbao-desktop:updates-presentation',
  nativeThemeSet: 'pengbao-desktop:native-theme-set',
  publishHtml: 'pengbao-desktop:publish-html',
  publishHtmlPassword: 'pengbao-desktop:publish-html-password',
  windowFullscreen: 'pengbao-desktop:window-fullscreen',
  windowsAppearance: 'pengbao-desktop:windows-appearance',
  windowsMenu: 'pengbao-desktop:windows-menu'
} as const

/** Platform bridge channels. They live here until `platform-ipc.ts` is ported. */
export const PLATFORM_IPC = {
  bootstrap: 'dsh-platform:bootstrap',
  localeChanged: 'dsh-platform:locale-changed',
  open: 'dsh-platform:open',
  bounds: 'dsh-platform:bounds',
  close: 'dsh-platform:close'
} as const

export type PlatformLocale = 'en_US' | 'zh_CN'

/** Scheme of desktop-owned application documents. */
export const SCHEME = 'dsh-app'

/** Reject IPC whose frame is not one of the desktop document hosts. */
export function assertDesktopSender(event: IpcMainInvokeEvent, hostnames: readonly string[]): void {
  const senderFrame = event.senderFrame
  if (senderFrame === null) throw new Error('dsh desktop: rejected IPC without a sender frame')
  const url = new URL(senderFrame.url)
  if (url.protocol !== `${SCHEME}:` || !hostnames.includes(url.hostname)) {
    throw new Error('dsh desktop: rejected IPC from an unowned renderer')
  }
}
