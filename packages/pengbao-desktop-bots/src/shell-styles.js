// Shell-level styles: the unified mode switcher and Bot-mode sidebar hiding
// rules. Kept separate from the legacy BOTS_CSS so the old pages can keep
// working until 4A-4 removes them.

export const BOT_SHELL_STYLE_ID = 'dsh-bots-shell-style'

export const BOT_SHELL_CSS = `
/* Hide imagegen's native two-tab switcher everywhere; the unified shell switcher replaces it. */
[data-dsh-imagegen-session-tabs] {
  display: none !important;
}

.pb-mode-row {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  margin: 0 0 4px;
}
.pb-mode-row *,
.pb-mode-row *::before,
.pb-mode-row *::after {
  box-sizing: border-box;
}
.pb-mode-tabs {
  display: flex;
  align-items: stretch;
  gap: 2px;
  width: 100%;
  min-width: 0;
  padding: 3px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-mode-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 1 1 0;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  white-space: nowrap;
  cursor: pointer;
}
.pb-mode-tab:hover {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-hover);
}
.pb-mode-tab[aria-selected="true"] {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-3);
  font-weight: 600;
}
.pb-mode-tab:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: -2px;
}
.pb-mode-glyph {
  display: none;
  align-items: center;
  justify-content: center;
  flex: none;
}
.pb-mode-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pb-mode-children {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-tabs {
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-tab {
  flex: none;
  width: 34px;
  height: 34px;
  padding: 0;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-glyph {
  display: inline-flex;
}
.pb-mode-row[data-pb-mode-wide="false"] .pb-mode-text {
  display: none;
}

/* Bot mode hides the DSH-native sidebar rows; only brand, switcher and the UI plugin content remain. */
html[data-dsh-bot-active] [data-slot-children="sidebar.session.action"],
html[data-dsh-bot-active] [data-dsh-sidebar-new-session] {
  display: none;
}
html[data-dsh-bot-active] [data-dsh-sidebar-quick-switcher],
html[data-dsh-bot-active] [data-slot="sidebar.primaryNavigation"],
html[data-dsh-bot-active] [class*="_quickSwitcher"],
html[data-dsh-bot-active] [class*="_panelList"],
html[data-dsh-bot-active] [class*="_footArea"],
html[data-dsh-bot-active] [class*="_scrollFade"] {
  display: none;
}
html[data-dsh-bot-active] [data-slot="sidebar.workspaces"] > :not([data-pb-bot-side]),
html[data-dsh-bot-active] [data-sidebar-list-area],
html[data-dsh-bot-active] [data-sidebar-workspace-header] {
  display: none;
}
html[data-dsh-bot-active] [class*="_regionArea"] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
html[data-dsh-bot-active] [data-slot="sidebar.workspaces"] [data-pb-bot-side] {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
}
`
