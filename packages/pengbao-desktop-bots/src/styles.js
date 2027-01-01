export const BOTS_STYLE_ID = 'dsh-bots-style'

export const BOTS_CSS = `.dshBotsRuntimeSection {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-width: 0;
}
.dshBotsPage { box-sizing:border-box;display:flex;flex-direction:column;gap:16px;width:100%;min-height:100%;padding:20px 24px 32px;color:var(--dsw-alias-label-primary);background:transparent;font-size:14px;line-height:1.5 }

.dshBotsPage *,
.dshBotsModal * { box-sizing:border-box }

.dshBotsHeader { display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap }

.dshBotsTitle { margin:0;font-size:20px;font-weight:600;color:var(--dsw-alias-label-primary) }

.dshBotsSubtitle { margin:4px 0 0;font-size:13px;color:var(--dsw-alias-label-secondary) }

.dshBotsGrid { display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px }

.dshBotsRow { display:flex;align-items:center;gap:10px }

.dshBotsSpacer { flex:1 }

.dshBotsCard { display:flex;flex-direction:column;gap:10px;padding:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);transition:border-color 0.16s ease,background-color 0.16s ease }

.dshBotsCardTitle { margin:0;font-size:15px;font-weight:600;color:var(--dsw-alias-label-primary) }

.dshBotsCardMeta { margin:0;font-size:12px;color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%) }

.dshBotsCardDesc { margin:0;font-size:13px;color:var(--dsw-alias-label-secondary);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden }

.dshBotsCardActions { display:flex;align-items:center;gap:8px;flex-wrap:wrap }

.dshBotsBadge { display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6;white-space:nowrap }

.dshBotsBadgeMain { border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 82%,var(--dsw-alias-label-primary) 18%) }

.dshBotsBadgeSource { color:var(--dsw-alias-label-secondary) }

.dshBotsBtn { appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:6px 12px;border:1px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5;cursor:pointer;transition:background-color 0.16s ease,border-color 0.16s ease }

.dshBotsBtnPrimary { border-color:transparent;background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground) }

.dshBotsBtnDanger { border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 88%,var(--dsw-alias-label-primary) 12%);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent) }

.dshBotsBtnSmall { padding:3px 8px;border-radius:8px;font-size:12px }

.dshBotsBtn:disabled { cursor:default;opacity:0.55 }

.dshBotsModalBackdrop { position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:color-mix(in srgb,var(--dsw-alias-bg-mask-1) 72%,transparent) }

.dshBotsModal { box-sizing:border-box;display:flex;flex-direction:column;gap:16px;width:min(560px,calc(100vw - 48px));max-height:calc(100vh - 48px);overflow:auto;padding:20px;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);box-shadow:0 12px 32px color-mix(in srgb,var(--dsw-alias-label-primary) 16%,transparent) }

.dshBotsModalHead { display:flex;align-items:center;justify-content:space-between;gap:12px }

.dshBotsModalTitle { margin:0;font-size:16px;font-weight:600;color:var(--dsw-alias-label-primary) }

.dshBotsModalBody { display:flex;flex-direction:column;gap:12px }

.dshBotsModalFooter { display:flex;align-items:center;justify-content:flex-end;gap:8px }

.dshBotsField { display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--dsw-alias-label-primary) }

.dshBotsField>label { font-size:13px;color:var(--dsw-alias-label-primary) }

.dshBotsField input:not([type=checkbox]),
.dshBotsField textarea,
.dshBotsField select { box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5 }

.dshBotsField textarea { min-height:96px;resize:vertical }

.dshBotsField input::placeholder,
.dshBotsField textarea::placeholder { color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%) }

.dshBotsHint { margin:0;font-size:12px;color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%) }

.dshBotsError { margin:0;font-size:12px;color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 88%,var(--dsw-alias-label-primary) 12%) }

.dshBotsChips { display:flex;align-items:center;gap:6px;flex-wrap:wrap }

.dshBotsChip { appearance:none;padding:3px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;transition:background-color 0.16s ease,color 0.16s ease }

.dshBotsChipActive { border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 82%,var(--dsw-alias-label-primary) 18%) }

.dshBotsList { display:flex;flex-direction:column;gap:2px;margin:0;padding:0;list-style:none }

.dshBotsListItem { display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:10px;color:var(--dsw-alias-label-primary);transition:background-color 0.16s ease }

.dshBotsGroup { display:flex;flex-direction:column;gap:2px;padding:4px 0 }

.dshBotsGroupTitle { display:flex;align-items:center;gap:8px;padding:4px 8px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary) }

.dshBotsAvatar { display:inline-flex;align-items:center;justify-content:center;flex:none;width:36px;height:36px;overflow:hidden;border-radius:50%;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);font-size:14px;font-weight:600 }

.dshBotsAvatar img { width:100%;height:100%;object-fit:cover }

.dshBotsEmpty { padding:20px;border:1px dashed var(--dsw-alias-border-l3);border-radius:14px;color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%);font-size:13px;text-align:center }

.dshBotsLoading { color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%);font-size:13px }

.dshBotsPage :focus-visible,
.dshBotsModal :focus-visible,
.dshBotsBtn:focus-visible,
.dshBotsChip:focus-visible { outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px }

body[data-ds-dark-theme] .dshBotsError,
body[data-ds-dark-theme] .dshBotsBtnDanger { color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 65%,var(--dsw-alias-label-primary) 35%) }

.dshBotsHistorySearchInput { box-sizing:border-box;width:100%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5 }

.dshBotsHistorySearchInput::placeholder { color:color-mix(in srgb,var(--dsw-alias-label-tertiary) 80%,var(--dsw-alias-label-primary) 20%) }

.dshBotsHistorySearchInput:focus-visible { outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px }

.dshBotsModalForm { display:flex;flex-direction:column;gap:16px }

.dshBotsTaskTitle { font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary) }

.dshBotsBrowserSection { display:flex;flex-direction:column;gap:12px }

.dshBotsBrowserStatus { display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-2) }

.dshBotsBrowserStatus[data-browser-status="fallback"] { background:var(--dsw-alias-bg-layer-1) }

.dshBotsBrowserHead { display:flex;align-items:center;gap:8px;flex-wrap:wrap }

.dshBotsBrowserNotes { display:flex;flex-direction:column;gap:6px }

.dshBotsBrowserForm { display:flex;flex-direction:column;gap:8px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1) }

@media (hover:hover) {
  .dshBotsCard:hover { border-color:var(--dsw-alias-border-l4);background:var(--dsw-alias-interactive-bg-hover) }
  .dshBotsBtn:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l4) }
  .dshBotsBtnPrimary:hover:not(:disabled) { background:var(--dsw-alias-button-primary-hover) }
  .dshBotsChip:hover { background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary) }
  .dshBotsListItem:hover { background:var(--dsw-alias-interactive-bg-hover) }
}

@media (prefers-reduced-motion:reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem { transition:none }
}
/* Normal-conversation "save as Bot" selection action and review dialog. */
.dshBotsSave-action {
  pointer-events: auto;
  box-sizing: border-box;
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--dsw-alias-border-l2-darkmode-thin);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
  cursor: pointer;
  white-space: nowrap;
}
.dshBotsSave-action:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dshBotsSave-action:focus-visible,
.dshBotsSave-soft:focus-visible,
.dshBotsSave-primary:focus-visible,
.dshBotsSave-text:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 1px;
}
.dshBotsSave-backdrop {
  pointer-events: auto;
  position: fixed;
  inset: 0;
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1) 72%, transparent);
}
.dshBotsSave-dialog {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: min(560px, 100%);
  max-height: calc(100dvh - 48px);
  overflow: auto;
  padding: 18px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
}
.dshBotsSave-head strong {
  font-size: 15px;
}
.dshBotsSave-hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.5;
}
.dshBotsSave-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.dshBotsSave-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.dshBotsSave-text {
  box-sizing: border-box;
  width: 100%;
  min-height: 140px;
  resize: vertical;
  padding: 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
}
.dshBotsSave-meta {
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  text-align: right;
}
.dshBotsSave-error {
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
}
.dshBotsSave-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsSave-spacer {
  flex: 1 1 auto;
}
.dshBotsSave-soft,
.dshBotsSave-primary {
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dshBotsSave-soft {
  border: 1px solid var(--dsw-alias-border-l1);
  background: transparent;
  color: var(--dsw-alias-label-primary);
}
.dshBotsSave-soft:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}
.dshBotsSave-primary {
  border: 1px solid var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary-foreground);
  font-weight: 600;
}
@media (max-width: 560px) {
  .dshBotsSave-backdrop {
    padding: 12px;
  }
  .dshBotsSave-dialog {
    padding: 14px;
  }
}
`
