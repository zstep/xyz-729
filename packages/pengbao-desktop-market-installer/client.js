window.__ModuleLoader__.load({
  id: 'pengbao-desktop-market-installer',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')

    const NS = 'settings.desktopMarketInstaller'
    const MARKET_PACKAGE = 'dshmarket'
    const MARKET_VERSION_SPEC = 'latest'
    const MARKET_SPEC = MARKET_PACKAGE + '@' + MARKET_VERSION_SPEC
    const MARKET_REPOSITORY = 'https://github.com/dsh-market/dsh-market'

    const productName = typeof window.__DSH_PRODUCT_NAME__ === 'string' && window.__DSH_PRODUCT_NAME__.trim()
      ? window.__DSH_PRODUCT_NAME__ : 'DSH Desktop'
    const en = {
      nav: 'Plugin market',
      title: 'Plugin market',
      intro: `Install dsh-market to browse, search, install, and manage community plugins inside ${productName}.`,
      community: `dsh-market is maintained by its community; installing and using community plugins requires network access, those plugins are not reviewed by ${productName}, and after installation dsh-market will notify you when its own updates are available.`,
      version: 'Installs the latest version of dsh-market',
      install: 'Install plugin market',
      enable: 'Enable plugin market',
      update: 'Update to latest version',
      updateFailed: 'Plugin market update failed.',
      updateRestartHint: 'Latest version saved. Restart Harness to apply the replacement; the enabled setting is preserved.',
      updateAppliedHint: 'Latest version updated; the enabled setting is preserved.',
      appliedHint: 'Plugin market is enabled.',
      removedAppliedHint: 'dsh-market has been removed.',
      installing: 'Installing plugin market…',
      installingHint: `This can take a few minutes. Keep ${productName} open while pnpm downloads and configures the plugin.`,
      installed: 'Plugin market installed',
      installedHint: 'Restart Harness once to load the complete market interface.',
      restart: 'Restart Harness',
      restarting: 'Restarting…',
      retry: 'Try again',
      incomplete: 'The previous installation is incomplete. Run the installer again to repair it.',
      failed: 'Plugin market could not be installed.',
      statusFailed: 'Could not read installation status.',
      repository: 'View dsh-market on GitHub',
      repositoryButton: 'View on GitHub',
      futureUpdates: 'After installation, dsh-market will notify you when its own updates are available.',
      managementIntro: `View the installed dsh-market version, uninstall it, or open its repository.`,
      installedVersion: 'Installed version',
      uninstall: 'Uninstall plugin market',
      uninstalling: 'Uninstalling plugin market…',
      uninstallingHint: 'Removing dsh-market from the desktop profile. Other plugins are not affected.',
      uninstallConfirmTitle: 'Uninstall plugin market?',
      uninstallConfirmDesc: 'Only dsh-market will be removed. Other plugins installed through the market will remain installed.',
      uninstallConfirmNote: 'Restart Harness after removal to finish unloading the market interface.',
      cancel: 'Cancel',
      removed: 'Plugin market uninstalled',
      removedHint: 'dsh-market has been removed. Restart Harness to finish.',
      uninstallFailed: 'Plugin market could not be uninstalled.',
    }

    const zh = {
      nav: '插件市场',
      title: '插件市场',
      intro: `安装 dsh-market，在 ${productName} 内浏览、搜索、安装并管理社区插件。`,
      community: `dsh-market 由社区维护，安装和使用社区插件需要联网且不由 ${productName} 审核，安装后有新版本时会提示并提供升级。`,
      version: '将安装 dsh-market 最新版本',
      install: '安装插件市场',
      enable: '启用插件市场',
      update: '更新到最新版本',
      updateFailed: '插件市场版本更新失败。',
      updateRestartHint: '最新版本已保存，重启 Harness 后应用替换；当前启用设置保持不变。',
      updateAppliedHint: '最新版本已更新，当前启用设置保持不变。',
      appliedHint: '插件市场已启用。',
      removedAppliedHint: 'dsh-market 已移除。',
      installing: '正在安装插件市场…',
      installingHint: `下载和配置可能需要几分钟，请保持 ${productName} 处于打开状态。`,
      installed: '插件市场已安装',
      installedHint: '重启一次 Harness，即可加载完整的插件市场界面。',
      restart: '重启 Harness',
      restarting: '正在重启…',
      retry: '重试',
      incomplete: '上一次安装没有完成，请重新运行安装以修复。',
      failed: '插件市场安装失败。',
      statusFailed: '无法读取安装状态。',
      repository: '在 GitHub 查看 dsh-market',
      repositoryButton: '在 GitHub 查看',
      futureUpdates: '安装后，dsh-market 会在有新版本时提示并提供升级。',
      managementIntro: '查看当前 dsh-market 版本，卸载插件市场，或打开其仓库。',
      installedVersion: '当前版本',
      uninstall: '卸载插件市场',
      uninstalling: '正在卸载插件市场…',
      uninstallingHint: '正在从桌面 profile 中移除 dsh-market，其他插件不会受到影响。',
      uninstallConfirmTitle: '卸载插件市场？',
      uninstallConfirmDesc: '只会移除 dsh-market。通过插件市场安装的其他插件将继续保留。',
      uninstallConfirmNote: '移除完成后需要重启 Harness，插件市场界面才会完全退出。',
      cancel: '取消',
      removed: '插件市场已卸载',
      removedHint: 'dsh-market 已移除，请重启 Harness 完成卸载。',
      uninstallFailed: '插件市场卸载失败。',
    }

    const css = `
      .dshDesktopMarketSection{box-sizing:border-box;max-width:720px;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:16px}
      .dshDesktopMarketPanel{box-sizing:border-box;min-width:0;height:100%}
      .dshDesktopMarketPanel[data-plugin-panel]{--plugin-page-inset:clamp(24px, 4vw, 48px);box-sizing:border-box;height:100%;padding-inline:var(--plugin-page-inset)}
      html[data-platform=darwin] .dshDesktopMarketPanel [data-dsh-market-root] > :first-child[data-window-drag]{box-sizing:border-box;padding-top:calc(var(--plugin-page-top-inset, 28px) + var(--dsh-frame-top-clearance, 0px))}
      .dshDesktopMarketTitle{margin:0;font-size:20px;font-weight:600;line-height:30px}
      .dshDesktopMarketIntro{margin:0;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:22px}
      .dshDesktopMarketCard{box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-module-platform);border-radius:20px;padding:22px;display:flex;flex-direction:column;gap:18px}
      .dshDesktopMarketMark{width:46px;height:46px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);display:grid;grid-template-columns:repeat(2,10px);grid-auto-rows:10px;place-content:center;gap:4px}
      .dshDesktopMarketMark span{display:block;border-radius:3px;background:var(--dsw-alias-label-primary)}
      .dshDesktopMarketMark span:nth-child(4){opacity:.28}
      .dshDesktopMarketHead{display:flex;align-items:flex-start;gap:14px}
      .dshDesktopMarketIdentity{min-width:0;display:flex;flex-direction:column;gap:3px}
      .dshDesktopMarketName{font-size:16px;font-weight:600;line-height:24px}
      .dshDesktopMarketVersion{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
      .dshDesktopMarketNotice{margin:0;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:19px}
      .dshDesktopMarketStatus{display:flex;flex-direction:column;gap:5px}
      .dshDesktopMarketStatusTitle{font-size:14px;font-weight:600;line-height:22px}
      .dshDesktopMarketStatusDetail{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px;overflow-wrap:anywhere}
      .dshDesktopMarketActions{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
      .dshDesktopMarketButton{box-sizing:border-box;height:36px;padding:0 16px;border:1px solid transparent;border-radius:18px;font:inherit;font-size:14px;font-weight:500;cursor:pointer}
      .dshDesktopMarketPrimary{color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-primary-fill)}
      .dshDesktopMarketPrimary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}
      .dshDesktopMarketSecondary{color:var(--dsw-alias-label-primary);background:transparent;border-color:var(--dsw-alias-border-l3)}
      .dshDesktopMarketSecondary:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
      .dshDesktopMarketButton:disabled{cursor:default;opacity:.5}
      .dshDesktopMarketIconButton{display:inline-flex;align-items:center;gap:8px;text-decoration:none;line-height:34px}
      .dshDesktopMarketIconButton svg{width:16px;height:16px;flex:none;fill:currentColor}
      .dshDesktopMarketButton:focus-visible,.dshDesktopMarketLink:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-alias-border-l3)}
      .dshDesktopMarketLink{color:var(--dsw-alias-label-secondary);border-radius:6px;padding:5px 4px;font-size:13px;line-height:20px;text-decoration:none}
      .dshDesktopMarketLink:hover{color:var(--dsw-alias-label-primary);text-decoration:underline}
      .dshDesktopMarketSpinner{box-sizing:border-box;width:16px;height:16px;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-primary);border-radius:50%;animation:dshDesktopMarketSpin .75s linear infinite}
      .dshDesktopMarketBusy{display:flex;align-items:center;gap:9px}
      .dshDesktopMarketError{color:var(--dsw-alias-state-error-primary)}
      .dshDesktopMarketModalBackdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:24px;background:rgba(0,0,0,.42)}
      .dshDesktopMarketModal{box-sizing:border-box;width:min(440px,100%);padding:24px;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);box-shadow:0 18px 48px rgba(0,0,0,.18);display:flex;flex-direction:column;gap:12px}
      .dshDesktopMarketModalTitle{margin:0;font-size:18px;font-weight:600;line-height:26px}
      .dshDesktopMarketModalText{margin:0;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:22px}
      .dshDesktopMarketModalNote{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:19px}
      .dshDesktopMarketModalActions{display:flex;justify-content:flex-end;gap:10px;padding-top:8px}
      @keyframes dshDesktopMarketSpin{to{transform:rotate(360deg)}}
      @media (prefers-reduced-motion:reduce){.dshDesktopMarketSpinner{animation:none}}
    `

    const GITHUB_ICON_PATH =
      'M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z'

    function GitHubIcon() {
      return React.createElement(
        'svg',
        { viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' },
        React.createElement('path', { d: GITHUB_ICON_PATH })
      )
    }

    function installStyles() {
      if (document.querySelector('style[data-plugin-css="pengbao-desktop-market-installer"]')) return
      const style = document.createElement('style')
      style.dataset.plugin = 'pengbao-desktop-market-installer'
      style.dataset.pluginCss = 'pengbao-desktop-market-installer'
      style.textContent = css
      document.head.appendChild(style)
      return () => style.remove()
    }

    function marketAlreadyComposed() {
      const entries = globalThis.__DSH_BOOT__?.entries
      return Array.isArray(entries) && entries.some((entry) => entry?.id === 'dshmarket')
    }

    function createMarketController(ctx) {
      let disposed = false
      let ticket = 0
      let busy = false
      let snapshot = { status: undefined, error: undefined }
      const listeners = new Set()
      const publish = (patch) => {
        if (disposed) return
        snapshot = { ...snapshot, ...patch }
        for (const listener of listeners) listener()
      }
      const message = (failure) => failure?.diagnostic || failure?.message || failure?.code || String(failure)
      const unwrap = (result) => {
        if (!result?.ok) throw new Error(message(result?.error || 'Plugin manager unavailable'))
        return result.value
      }
      const refresh = async () => {
        if (disposed) return
        const current = ++ticket
        try {
          // The client RPC counts this optional argument. Omitting it is rejected before the request.
          const bundles = unwrap(await ctx.remote.pluginManager.listBundles(undefined))
          if (!Array.isArray(bundles)) throw new Error('Invalid plugin inventory')
          if (disposed || current !== ticket) return
          const bundle = bundles.find(item => item?.name === MARKET_PACKAGE)
          const previous = snapshot.status
          const phase = bundle?.availability === 'missing' ? 'incomplete'
            : bundle?.installed || bundle?.availability === 'installation' ? 'installed' : 'absent'
          publish({ status: { ...previous, phase: busy ? previous?.phase : phase,
            installedVersion: bundle?.version,
            enabled: bundle?.enabled === true, removable: bundle?.removable === true,
            installed: phase === 'installed', detail: bundle?.error?.diagnostic }, error: undefined })
        } catch (failure) {
          if (current === ticket) publish({ error: message(failure) })
        }
      }
      const change = async (operation) => {
        if (disposed || busy) return
        if (operation === 'update' && (snapshot.status?.installed !== true || snapshot.status?.removable !== true)) return
        const selected = snapshot.status?.enabled === true
        busy = true
        ++ticket // Invalidate inventory reads started before this operation.
        publish({ error: undefined, status: { ...snapshot.status,
          phase: operation === 'remove' ? 'uninstalling' : 'installing', operation } })
        let failure
        let value
        try {
          const manager = ctx.remote.pluginManager
          const result = operation === 'remove' ? await manager.removeBundle(MARKET_PACKAGE)
            : operation === 'enable' ? await manager.setBundleEnabled(MARKET_PACKAGE, true)
            : operation === 'update' ? await manager.installBundle(MARKET_SPEC,
              { expectedName: MARKET_PACKAGE, replace: true, enabled: selected })
            : await manager.installBundle(MARKET_SPEC,
              { expectedName: MARKET_PACKAGE, enabled: true })
          value = unwrap(result)
          if (!['applied', 'restart-required'].includes(value?.application) ||
              (operation === 'remove' && value.changed === false)) {
            throw new Error(message(value?.error || value?.application || 'Invalid plugin change result'))
          }
        } catch (error) {
          failure = message(error)
        }
        if (disposed) { busy = false; return }
        // Show an actionable terminal state even when the inventory refresh fails.
        publish({ status: { ...snapshot.status,
          phase: failure ? 'error' : operation === 'remove' ? 'uninstalled' : 'installed',
          application: failure ? undefined : value.restartRequired ? 'restart-required' : value.application,
          // A rejected remove must keep the previous switch until inventory refresh.
          enabled: failure || operation === 'update' ? selected : operation !== 'remove',
          installedVersion: value?.version || snapshot.status?.installedVersion } })
        await refresh()
        if (failure) publish({ error: failure })
        busy = false
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        refresh,
        install: () => change(snapshot.status?.installed && !snapshot.status.enabled ? 'enable' : 'install'),
        uninstall: () => change('remove'),
        update: () => change('update'),
        start: () => {
          const offChanged = ctx.remote.$on('plugin-manager/changed', refresh)
          const offReset = ctx.on('connection/reset', refresh)
          void refresh()
          return () => { disposed = true; ++ticket; offChanged(); offReset(); listeners.clear() }
        }
      }
    }

    function useMarket(controller) {
      return React.useSyncExternalStore(controller.subscribe, controller.getSnapshot)
    }

    function UpdateLatestButton({ t, status, controller, restarting }) {
      if (!status?.installed || !status.removable) return null
      return React.createElement('button', {
        type: 'button',
        className: 'dshDesktopMarketButton dshDesktopMarketSecondary',
        disabled: restarting || status.phase === 'installing' || status.phase === 'uninstalling',
        onClick: () => void controller.update()
      }, t('update'))
    }

    function UninstallConfirm({ t, busy, onCancel, onConfirm }) {
      React.useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busy) onCancel()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [busy, onCancel])

      return React.createElement(
        'div',
        {
          className: 'dshDesktopMarketModalBackdrop',
          'data-window-drag-exclude': true,
          role: 'presentation',
          onMouseDown: (event) => {
            if (event.target === event.currentTarget && !busy) onCancel()
          }
        },
        React.createElement(
          'div',
          {
            className: 'dshDesktopMarketModal',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'pengbao-desktop-market-uninstall-title'
          },
          React.createElement(
            'h3',
            {
              id: 'pengbao-desktop-market-uninstall-title',
              className: 'dshDesktopMarketModalTitle'
            },
            t('uninstallConfirmTitle')
          ),
          React.createElement(
            'p',
            { className: 'dshDesktopMarketModalText' },
            t('uninstallConfirmDesc')
          ),
          React.createElement(
            'p',
            { className: 'dshDesktopMarketModalNote' },
            t('uninstallConfirmNote')
          ),
          React.createElement(
            'div',
            { className: 'dshDesktopMarketModalActions' },
            React.createElement(
              'button',
              {
                type: 'button',
                className: 'dshDesktopMarketButton dshDesktopMarketSecondary',
                disabled: busy,
                onClick: onCancel
              },
              t('cancel')
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                className: 'dshDesktopMarketButton dshDesktopMarketPrimary',
                disabled: busy,
                onClick: onConfirm,
                autoFocus: true
              },
              busy ? t('uninstalling') : t('uninstall')
            )
          )
        )
      )
    }

    function MarketSettingsSection({ t, controller }) {
      const { status, error: managerError } = useMarket(controller)
      const [confirming, setConfirming] = React.useState(false)
      const [restarting, setRestarting] = React.useState(false)
      const [restartError, setError] = React.useState()
      const error = managerError || restartError
      const phase = status?.phase
      const busy = phase === 'installing' || phase === 'uninstalling'
      const uninstalling = phase === 'uninstalling'
      const installed = status?.installed === true || phase === 'installed' ||
        (phase === 'error' && status?.installed === true)
      const installedVersion = status?.installedVersion || status?.dependency
      const removed = phase === 'uninstalled'
      const failed = phase === 'error' || phase === 'incomplete' || Boolean(error)
      const install = () => controller.install()
      const restart = async () => {
        const bridge = globalThis.dshDesktop
        if (!bridge || typeof bridge.restartHarness !== 'function') {
          setError('Harness > Restart Harness')
          return
        }
        setRestarting(true)
        setError(undefined)
        try {
          const result = await bridge.restartHarness()
          if (!result?.ok) {
            setRestarting(false)
            setError(t('failed'))
          }
        } catch (failure) {
          setRestarting(false)
          setError(failure instanceof Error ? failure.message : String(failure))
        }
      }
      const uninstall = async () => {
        await controller.uninstall()
        setConfirming(false)
      }

      let statusBlock = null
      if (busy) {
        statusBlock = React.createElement(
          'div',
          { className: 'dshDesktopMarketStatus' },
          React.createElement(
            'div',
            { className: 'dshDesktopMarketBusy' },
            React.createElement('span', { className: 'dshDesktopMarketSpinner', 'aria-hidden': 'true' }),
            React.createElement('span', { className: 'dshDesktopMarketStatusTitle' },
              t(uninstalling ? 'uninstalling' : 'installing'))
          ),
          React.createElement('p', { className: 'dshDesktopMarketStatusDetail' },
            status?.detail || t(uninstalling ? 'uninstallingHint' : 'installingHint'))
        )
      } else if (removed) {
        statusBlock = React.createElement(
          'div',
          { className: 'dshDesktopMarketStatus' },
          React.createElement('span', { className: 'dshDesktopMarketStatusTitle' }, t('removed')),
          React.createElement('p', { className: 'dshDesktopMarketStatusDetail' },
            t(status?.application === 'applied' ? 'removedAppliedHint' : 'removedHint'))
        )
      } else if (failed) {
        statusBlock = React.createElement(
          'div',
          { className: 'dshDesktopMarketStatus' },
          React.createElement('span', { className: 'dshDesktopMarketStatusTitle dshDesktopMarketError' },
            t(phase === 'incomplete' ? 'incomplete' : status?.operation === 'update' ? 'updateFailed' : installed ? 'uninstallFailed' : 'failed')),
          error || status?.detail
            ? React.createElement('p', { className: 'dshDesktopMarketStatusDetail dshDesktopMarketError' }, error || status?.detail)
            : null
        )
      } else if (installed && status?.operation === 'update' && !error) {
        statusBlock = React.createElement(
          'div',
          { className: 'dshDesktopMarketStatus' },
          React.createElement('p', { className: 'dshDesktopMarketStatusDetail', role: 'status' },
            t(status.application === 'restart-required' ? 'updateRestartHint' : 'updateAppliedHint'))
        )
      }

      const actions = [
        React.createElement('a', {
          key: 'repository',
          className: 'dshDesktopMarketButton dshDesktopMarketSecondary dshDesktopMarketIconButton',
          href: MARKET_REPOSITORY,
          target: '_blank',
          rel: 'noopener noreferrer',
          'aria-label': t('repository')
        }, GitHubIcon(), t('repositoryButton'))
      ]
      if (installed) {
        actions.unshift(
          UpdateLatestButton({ t, status, controller, restarting }),
          status?.enabled === false
            ? React.createElement('button', {
                key: 'enable',
                type: 'button',
                className: 'dshDesktopMarketButton dshDesktopMarketPrimary',
                disabled: busy || restarting,
                onClick: install
              }, t('enable'))
            : null,
          status?.application === 'restart-required' || status?.operation === 'update'
            ? React.createElement('button', {
                key: 'restart',
                type: 'button',
                className: 'dshDesktopMarketButton dshDesktopMarketPrimary',
                disabled: restarting || busy,
                onClick: () => void restart()
              }, t(restarting ? 'restarting' : 'restart'))
            : null,
          React.createElement('button', {
            key: 'uninstall',
            type: 'button',
            className: 'dshDesktopMarketButton dshDesktopMarketSecondary',
            disabled: busy || restarting || !status?.removable,
            onClick: () => setConfirming(true)
          }, t('uninstall'))
        )
      } else if (removed) {
        actions.unshift(React.createElement('button', {
          key: 'restart',
          type: 'button',
          className: 'dshDesktopMarketButton dshDesktopMarketPrimary',
          disabled: restarting,
          onClick: () => void restart()
        }, t(restarting ? 'restarting' : 'restart')))
      } else {
        actions.unshift(
          !status && error
            ? React.createElement('button', {
                key: 'retry-refresh',
                type: 'button',
                className: 'dshDesktopMarketButton dshDesktopMarketSecondary',
                onClick: () => void controller.refresh()
              }, t('retry'))
            : null,
          React.createElement('button', {
            key: 'install',
            type: 'button',
            className: 'dshDesktopMarketButton dshDesktopMarketPrimary',
            disabled: busy || (!status && !error),
            onClick: install
          }, failed ? t('retry') : t('install'))
        )
      }

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'section',
          { className: 'dshDesktopMarketSection' },
          React.createElement('h2', { className: 'dshDesktopMarketTitle' }, t('title')),
          React.createElement('p', { className: 'dshDesktopMarketIntro' },
            installed ? t('managementIntro') : t('intro')),
          React.createElement(
            'div',
            { className: 'dshDesktopMarketCard' },
            React.createElement(
              'div',
              { className: 'dshDesktopMarketHead' },
              React.createElement(
                'div',
                { className: 'dshDesktopMarketMark', 'aria-hidden': 'true' },
                React.createElement('span'),
                React.createElement('span'),
                React.createElement('span'),
                React.createElement('span')
              ),
              React.createElement(
                'div',
                { className: 'dshDesktopMarketIdentity' },
                React.createElement('span', { className: 'dshDesktopMarketName' }, 'dsh-market'),
                React.createElement('span', { className: 'dshDesktopMarketVersion' },
                  installedVersion ? `${t('installedVersion')} · ${installedVersion}` : t('version'))
              )
            ),
            statusBlock,
            React.createElement('div', { className: 'dshDesktopMarketActions' }, ...actions),
            React.createElement('p', { className: 'dshDesktopMarketNotice' },
              installed ? t('futureUpdates') : t('community'))
          )
        ),
        confirming
          ? React.createElement(UninstallConfirm, {
              t,
              busy: uninstalling,
              onCancel: () => setConfirming(false),
              onConfirm: () => void uninstall()
            })
          : null
      )
    }

    const MARKET_SIDEBAR_ID = 'dsh-market'
    const MARKET_LOCALE = 'dsh-market'
    const MARKET_ADD_ACTION_ID = 'dsh-market-browse'
    const MARKET_DETAIL_SECTION_ID = 'dsh-market-source'
    const DESKTOP_SETTINGS_ID = 'desktop-market-settings'
    const DESKTOP_PLUGINS_TAB_ID = 'desktop-market'
    const DESKTOP_SIDEBAR_ID = 'desktop-market'

    function slotEntries(slots, name) {
      if (typeof slots.entriesOfSlot === 'function') return slots.entriesOfSlot(name) || []
      if (typeof slots.entries === 'function') return slots.entries(name) || []
      return []
    }

    function isMarketOwned(entry, id) {
      return entry?.options?.id === id || entry?.locale === MARKET_LOCALE
    }

    function DesktopMarketIcon(owner) {
      const size = owner?.size ?? 16
      return React.createElement(
        'svg',
        { viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
        React.createElement('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1, fill: 'currentColor' }),
        React.createElement('rect', { x: 9, y: 2, width: 5, height: 5, rx: 1, fill: 'currentColor' }),
        React.createElement('rect', { x: 2, y: 9, width: 5, height: 5, rx: 1, fill: 'currentColor' }),
        React.createElement('rect', { x: 9, y: 9, width: 5, height: 5, rx: 1, fill: 'currentColor', opacity: 0.35 })
      )
    }

    // Fill only a market page door the installed market cannot already express.
    // The newer market supplies its own Plugins tab; older ones only supply a
    // settings page or sidebar row. A desktop fallback Plugins tab keeps the
    // market visible on the Plugins page in both cases. The market Settings
    // section is owned by the desktop shell itself, independent of the market's
    // optional settings page.
    //
    // Disable and uninstall both take down the Plugin market entries in this
    // session. Drop the browsing doors when the market service leaves, and
    // also when the inventory says the package is switched off, uninstalled,
    // or absent after it was installed. A later list drops the removed package
    // to absent instead of keeping the uninstalled phase.
    function installComposedMarket(ctx, t, controller) {
      let market
      let marketServiceLive = false
      let marketServiceSeen = false
      let pluginsSeat = false
      let sidebarSeat = false
      let mainSeat = false
      let marketOwnsDoors = false
      let reconciling = false
      let again = false
      const held = { pluginsTab: undefined, sidebar: undefined }
      let sawInstalledMarket = false
      const noteInstalledMarket = () => {
        if (controller.getSnapshot().status?.installed === true) sawInstalledMarket = true
      }
      // Switched off stays closed while enable is installing or has failed.
      // A later inventory read reports the removed package as absent, not uninstalled.
      const marketClosed = () => {
        const status = controller.getSnapshot().status
        if (status?.phase === 'uninstalled') return true
        if (status?.installed === true && status.enabled === false) return true
        return sawInstalledMarket && status?.phase === 'absent'
      }
      const browsingSuppressed = () => marketServiceSeen && (!marketServiceLive || marketClosed())

      const release = (key) => {
        const dispose = held[key]
        if (typeof dispose !== 'function') return
        held[key] = undefined
        dispose()
      }
      const hold = (key, dispose) => {
        held[key] = typeof dispose === 'function' ? dispose : () => {}
      }
      function DesktopMarketTab(ownerProps) {
        if (typeof market?.render !== 'function') return null
        const props = ownerProps && typeof ownerProps === 'object' ? ownerProps : {}
        return React.createElement(
          'div',
          { className: 'dshDesktopMarketPanel', 'data-plugin-panel': '' },
          market.render({ ...props, surface: 'plugins' })
        )
      }
      // The market draws its own title row. On the sidebar page that row is the
      // window's top band, so it has to carry the drag region the Plugins page
      // puts on its header. Buttons inside stay clickable through the host rule.
      function DesktopMarketPanel(ownerProps) {
        const host = React.useRef(null)
        React.useEffect(() => {
          const node = host.current
          if (!node) return undefined
          let current
          const apply = () => {
            const head = node.querySelector('[data-dsh-market-root]')?.firstElementChild
            if (!(head instanceof Element) || head === current) return
            if (current) current.removeAttribute('data-window-drag')
            head.setAttribute('data-window-drag', '')
            current = head
          }
          apply()
          const observer = new MutationObserver(apply)
          observer.observe(node, { childList: true, subtree: true })
          return () => {
            observer.disconnect()
            if (current) current.removeAttribute('data-window-drag')
          }
        }, [])
        if (typeof market?.render !== 'function') return null
        const props = ownerProps && typeof ownerProps === 'object' ? ownerProps : {}
        return React.createElement(
          'div',
          { ref: host, className: 'dshDesktopMarketPanel', 'data-plugin-panel': '' },
          market.render({ ...props, surface: 'sidebar' })
        )
      }
      const reconcile = () => {
        if (reconciling) {
          again = true
          return
        }
        reconciling = true
        try {
          noteInstalledMarket()
          if (marketServiceSeen && !marketServiceLive) market = undefined
          const suppressed = browsingSuppressed()
          const owns = (name, id) => slotEntries(ctx.slots, name).some((entry) => isMarketOwned(entry, id))
          const reported = typeof market?.settingsVisible === 'function' ? market.settingsVisible() : undefined
          if (reported === false || owns('plugins.tab', MARKET_SIDEBAR_ID) || owns('sidebar.panellist', MARKET_SIDEBAR_ID) || owns('plugins.add.actions', MARKET_ADD_ACTION_ID) || owns('plugins.detail.section', MARKET_DETAIL_SECTION_ID)) {
            marketOwnsDoors = true
          }
          const theirSidebar = sidebarSeat && owns('sidebar.panellist', MARKET_SIDEBAR_ID)
          const theirPluginsTab = pluginsSeat && owns('plugins.tab', MARKET_SIDEBAR_ID)
          const canRender = !suppressed && typeof market?.render === 'function'
          const showPluginsTab = pluginsSeat && canRender && !theirPluginsTab
          const showSidebar = sidebarSeat && mainSeat && !theirSidebar && canRender && !marketOwnsDoors

          if (showPluginsTab && !held.pluginsTab) {
            hold('pluginsTab', ctx.slots.register({
              name: 'plugins.tab',
              id: DESKTOP_PLUGINS_TAB_ID,
              order: 10,
              label: () => t('nav'),
              inject: () => ({ t })
            }, DesktopMarketTab))
          } else if (!showPluginsTab) release('pluginsTab')

          if (showSidebar && !held.sidebar) {
            const offRow = ctx.slots.register({
              name: 'sidebar.panellist',
              id: DESKTOP_SIDEBAR_ID,
              order: 1,
              label: () => t('nav')
            }, DesktopMarketIcon)
            const offPanel = ctx.slots.register({
              name: 'main',
              key: DESKTOP_SIDEBAR_ID
            }, DesktopMarketPanel)
            hold('sidebar', () => {
              if (typeof offRow === 'function') offRow()
              if (typeof offPanel === 'function') offPanel()
            })
          } else if (!showSidebar) release('sidebar')
        } finally {
          reconciling = false
          if (again) {
            again = false
            reconcile()
          }
        }
      }
      const watch = (name, mark) => {
        ctx.slots.inject(name, () => {
          mark()
          reconcile()
          return typeof ctx.slots.subscribe === 'function' ? ctx.slots.subscribe(name, reconcile) : undefined
        })
      }

      ctx.slots.inject('plugins.tab', () => {
        pluginsSeat = true
        reconcile()
        const unsubscribe = typeof ctx.slots.subscribe === 'function' ? ctx.slots.subscribe('plugins.tab', reconcile) : undefined
        return () => {
          if (typeof unsubscribe === 'function') unsubscribe()
        }
      })
      watch('sidebar.panellist', () => { sidebarSeat = true })
      watch('main', () => { mainSeat = true })
      watch('plugins.add.actions', () => {})
      watch('plugins.detail.section', () => {})
      if (typeof controller.subscribe === 'function') controller.subscribe(reconcile)
      if (typeof ctx.inject === 'function') {
        ctx.inject(['market'], (scoped) => {
          market = scoped?.market
          marketServiceSeen = true
          marketServiceLive = true
          reconcile()
          return () => {
            marketServiceLive = false
            market = undefined
            reconcile()
          }
        })
      }
    }

    const inject = ['slots', 'locale', 'remote', 'remote.pluginManager']
    function apply(ctx) {
      ctx.effect(installStyles, 'pengbao-desktop-market-installer: styles')
      const controller = createMarketController(ctx)
      ctx.effect(controller.start, 'pengbao-desktop-market-installer: manager status')
      ctx.effect(
        () => ctx.locale.register(NS, { zh, en }),
        'pengbao-desktop-market-installer: copy dictionaries'
      )
      const t = ctx.locale.bind(NS)
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          {
            name: 'settings.section',
            id: DESKTOP_SETTINGS_ID,
            order: 40,
            label: () => t('nav'),
            inject: () => ({ t, controller })
          },
          MarketSettingsSection
        )
      )
      if (marketAlreadyComposed()) installComposedMarket(ctx, t, controller)
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  }
})
