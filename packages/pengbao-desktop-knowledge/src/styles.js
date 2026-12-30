export const KNOWLEDGE_STYLE_ID = 'dsh-knowledge-style'

export const KNOWLEDGE_CSS = `
.pb-knowledge-page,
.pb-knowledge-modal-backdrop,
.pb-knowledge-tool-card {
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
}
.pb-knowledge-page *,
.pb-knowledge-page *::before,
.pb-knowledge-page *::after,
.pb-knowledge-modal-backdrop *,
.pb-knowledge-tool-card *,
.pb-knowledge-tool-card *::before,
.pb-knowledge-tool-card *::after { box-sizing: border-box; }

.pb-knowledge-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: transparent;
}
.pb-knowledge-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  padding: calc(var(--dsh-page-title-top-spacing, 28px) + 8px) 24px 12px;
}
.pb-knowledge-header-title { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: .01em; }
.pb-knowledge-header-sub { margin: 4px 0 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 256px minmax(0, 1fr);
  gap: 16px;
  padding: 0 24px 24px;
}
.pb-knowledge-rail,
.pb-knowledge-main {
  min-height: 0;
  overflow: auto;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-knowledge-rail { padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.pb-knowledge-rail-head { display: flex; align-items: center; justify-content: space-between; padding: 4px 6px; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-rail-section { margin: 6px 6px 2px; font-size: 11px; font-weight: 600; letter-spacing: .04em; color: var(--dsw-alias-label-tertiary); text-transform: uppercase; }
.pb-knowledge-rail-item {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  padding: 7px 8px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}
.pb-knowledge-rail-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pb-knowledge-rail-item[aria-current="true"] {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
}
.pb-knowledge-rail-glyph {
  display: inline-flex; align-items: center; justify-content: center;
  flex: none; width: 24px; height: 24px; border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 12px; font-weight: 650;
}
.pb-knowledge-rail-item[aria-current="true"] .pb-knowledge-rail-glyph { color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-rail-main { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 1px; }
.pb-knowledge-rail-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.pb-knowledge-rail-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-rail-count { flex: none; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-main { display: flex; flex-direction: column; gap: 14px; padding: 16px; }
.pb-knowledge-space-head { display: flex; flex-direction: column; gap: 6px; }
.pb-knowledge-space-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-space-title { margin: 0; font-size: 17px; font-weight: 650; }
.pb-knowledge-space-desc { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-space-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-tabs { display: flex; align-items: center; gap: 4px; border-bottom: 1px solid var(--dsw-alias-border-l2); }
.pb-knowledge-tab {
  appearance: none; border: 0; border-bottom: 2px solid transparent; background: transparent;
  padding: 7px 10px; margin-bottom: -1px; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; cursor: pointer;
}
.pb-knowledge-tab:hover { color: var(--dsw-alias-label-primary, inherit); }
.pb-knowledge-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary, inherit); border-bottom-color: var(--dsw-alias-state-business-primary); font-weight: 600; }
.pb-knowledge-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-toolbar .pb-knowledge-grow { flex: 1; min-width: 160px; }
.pb-knowledge-input,
.pb-knowledge-select,
.pb-knowledge-textarea {
  box-sizing: border-box;
  min-height: 32px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 13px;
}
.pb-knowledge-textarea { min-height: 96px; resize: vertical; width: 100%; }
.pb-knowledge-input:focus-visible,
.pb-knowledge-select:focus-visible,
.pb-knowledge-textarea:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.pb-knowledge-btn {
  appearance: none;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 32px; padding: 5px 12px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer;
}
.pb-knowledge-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pb-knowledge-btn:disabled { opacity: .55; cursor: default; }
.pb-knowledge-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.pb-knowledge-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }
.pb-knowledge-btn-small { min-height: 26px; padding: 2px 8px; font-size: 12px; border-radius: 7px; }
.pb-knowledge-list { display: flex; flex-direction: column; gap: 8px; }
.pb-knowledge-item {
  display: flex; align-items: flex-start; gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-knowledge-item:hover { border-color: var(--dsw-alias-border-l3); }
.pb-knowledge-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.pb-knowledge-item-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-item-title {
  appearance: none; border: 0; padding: 0; background: transparent; color: inherit;
  font: inherit; font-weight: 600; text-align: left; cursor: pointer; overflow-wrap: anywhere;
}
.pb-knowledge-item-title:hover { color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-item-desc { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pb-knowledge-item-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-item-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: flex-end; flex: none; }
.pb-knowledge-badge {
  display: inline-flex; align-items: center; gap: 4px;
  padding: 1px 7px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font-size: 11px; line-height: 1.6; white-space: nowrap;
}
.pb-knowledge-badge-accent { border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent); color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-badge-success { border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); color: var(--dsw-alias-state-success-primary); }
.pb-knowledge-badge-danger { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); color: var(--dsw-alias-state-error-primary); }
.pb-knowledge-badge-warn { border-color: var(--dsw-alias-state-warn-primary); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, transparent); color: var(--dsw-alias-state-warn-label); }
.pb-knowledge-empty { padding: 28px 16px; text-align: center; color: var(--dsw-alias-label-secondary); border: 1px dashed var(--dsw-alias-border-l3); border-radius: 12px; font-size: 13px; }
.pb-knowledge-error { padding: 9px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); color: var(--dsw-alias-state-error-primary); font-size: 13px; overflow-wrap: anywhere; }
.pb-knowledge-notice { padding: 9px 12px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent); font-size: 13px; overflow-wrap: anywhere; }
.pb-knowledge-hint { margin: 0; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-link { color: var(--dsw-alias-state-business-primary); text-decoration: none; cursor: pointer; }
.pb-knowledge-link:hover { text-decoration: underline; }
.pb-knowledge-snippet { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); white-space: pre-wrap; overflow-wrap: anywhere; }
.pb-knowledge-pre { margin: 0; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); font: 12px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 420px; overflow: auto; }
.pb-knowledge-answer { display: flex; flex-direction: column; gap: 10px; }
.pb-knowledge-answer-text { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 14px; line-height: 1.65; }
.pb-knowledge-marker {
  appearance: none; display: inline-flex; align-items: center; border: 0; border-radius: 4px;
  padding: 0 3px; margin: 0 1px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: var(--dsw-alias-state-business-primary); font: inherit; font-size: .86em; font-weight: 600; cursor: pointer; vertical-align: baseline;
}
.pb-knowledge-marker:hover { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 22%, transparent); }
.pb-knowledge-marker[data-kind="data"] { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); color: var(--dsw-alias-state-warn-label); }
.pb-knowledge-citation-list { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pb-knowledge-citation {
  display: flex; flex-direction: column; gap: 4px; padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1);
}
.pb-knowledge-citation-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-citation-title { appearance: none; border: 0; padding: 0; background: transparent; color: inherit; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; text-align: left; }
.pb-knowledge-citation-title:hover { color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-section-title { margin: 0; font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-summary-grid { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-loading { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-spinner { width: 12px; height: 12px; border: 2px solid var(--dsw-alias-border-l3); border-top-color: var(--dsw-alias-state-business-primary); border-radius: 50%; animation: pbk-spin .8s linear infinite; }
@keyframes pbk-spin { to { transform: rotate(360deg); } }

.pb-knowledge-modal-backdrop {
  position: fixed; inset: 0; z-index: 1100;
  display: flex; align-items: center; justify-content: center; padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1, rgba(0,0,0,.45)) 70%, transparent);
}
.pb-knowledge-modal {
  width: min(680px, calc(100vw - 40px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  display: flex; flex-direction: column; gap: 14px;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
  font-size: 14px;
}
.pb-knowledge-modal-wide { width: min(820px, calc(100vw - 40px)); }
.pb-knowledge-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.pb-knowledge-modal-title { margin: 0; font-size: 16px; font-weight: 650; overflow-wrap: anywhere; }
.pb-knowledge-modal-close { appearance: none; border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font-size: 20px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 6px; }
.pb-knowledge-modal-close:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary, inherit); }
.pb-knowledge-form { display: flex; flex-direction: column; gap: 12px; }
.pb-knowledge-field { display: flex; flex-direction: column; gap: 5px; font-size: 13px; }
.pb-knowledge-field > label, .pb-knowledge-field-label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 550; }
.pb-knowledge-field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.pb-knowledge-modal-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-detail-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 8px 14px; margin: 0; }
.pb-knowledge-detail-grid > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-knowledge-detail-grid dt { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-detail-grid dd { margin: 0; font-size: 12px; overflow-wrap: anywhere; }

/* Conversation citation cards */
.pb-knowledge-tool-card {
  display: flex; flex-direction: column; gap: 8px;
  width: 100%; margin: 2px 0; padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-knowledge-tool-head {
  appearance: none; display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
}
.pb-knowledge-tool-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 22px; height: 22px; border-radius: 7px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-tool-title { font-size: 13px; font-weight: 600; white-space: nowrap; }
.pb-knowledge-tool-summary { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-tool-state { flex: none; font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-tool-body { display: flex; flex-direction: column; gap: 8px; padding-top: 4px; border-top: 1px solid var(--dsw-alias-border-l2); }
.pb-knowledge-tool-card[data-state="error"] { border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent); }
.pb-knowledge-tool-card[data-state="error"] .pb-knowledge-tool-icon { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); color: var(--dsw-alias-state-error-primary); }
.pb-knowledge-tool-error { font-size: 12px; color: var(--dsw-alias-state-error-primary); overflow-wrap: anywhere; white-space: pre-wrap; }
.pb-knowledge-tool-chevron { flex: none; color: var(--dsw-alias-label-tertiary); font-size: 10px; transition: transform .15s ease; }
.pb-knowledge-tool-head[aria-expanded="true"] .pb-knowledge-tool-chevron { transform: rotate(90deg); }

@media (max-width: 860px) {
  .pb-knowledge-layout { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); }
  .pb-knowledge-rail { max-height: 180px; }
  .pb-knowledge-header { padding-inline: 16px; }
  .pb-knowledge-layout { padding-inline: 16px; }
  .pb-knowledge-field-row { grid-template-columns: 1fr; }
}
@media (hover: hover) and (pointer: fine) {
  .pb-knowledge-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l3); }
}
@media (prefers-reduced-motion: reduce) {
  .pb-knowledge-spinner { animation: none; }
  .pb-knowledge-tool-chevron { transition: none; }
}

/* Unified library tables, task artifact rows, previews and connectors */
.pb-knowledge-section { display: flex; flex-direction: column; gap: 10px; }
.pb-knowledge-section-head { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pb-knowledge-section-heading { margin: 0; font-size: 13px; font-weight: 650; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-sync-bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 6px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.pb-knowledge-task-groups { display: flex; flex-direction: column; gap: 14px; }
.pb-knowledge-task-group { display: flex; flex-direction: column; gap: 8px; padding: 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.pb-knowledge-task-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.pb-knowledge-task-glyph { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 30px; height: 30px; border-radius: 9px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); }
.pb-knowledge-task-head-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pb-knowledge-task-title { margin: 0; font-size: 14px; font-weight: 650; overflow-wrap: anywhere; }
.pb-knowledge-task-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-table { display: flex; flex-direction: column; }
.pb-knowledge-table-head,
.pb-knowledge-table-row {
  display: grid;
  grid-template-columns: minmax(200px, 2.2fr) minmax(86px, .65fr) minmax(170px, 1.15fr) minmax(118px, .85fr) minmax(150px, auto);
  align-items: center;
  gap: 8px 12px;
}
.pb-knowledge-table-head { padding: 4px 10px 6px; font-size: 11px; font-weight: 600; letter-spacing: .02em; color: var(--dsw-alias-label-tertiary); border-bottom: 1px solid var(--dsw-alias-border-l2); }
.pb-knowledge-table-head-actions { text-align: right; }
.pb-knowledge-table-row { padding: 10px 10px; border: 1px solid transparent; border-radius: 10px; }
.pb-knowledge-table-row + .pb-knowledge-table-row { border-top-color: var(--dsw-alias-border-l2); border-top-left-radius: 0; border-top-right-radius: 0; }
.pb-knowledge-table-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pb-knowledge-table-cell { min-width: 0; font-size: 13px; }
.pb-knowledge-name-cell { display: flex; align-items: flex-start; gap: 10px; min-width: 0; }
.pb-knowledge-name-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.pb-knowledge-name-sub { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12px; }
.pb-knowledge-artifact-glyph { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 28px; height: 28px; margin-top: 1px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.pb-knowledge-artifact-title { max-width: 100%; }
.pb-knowledge-task-group .pb-knowledge-artifact-row { margin-left: 10px; border-left: 2px solid color-mix(in srgb, var(--dsw-alias-state-business-primary) 20%, transparent); }
.pb-knowledge-time-cell { font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.pb-knowledge-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex-wrap: wrap; }
.pb-knowledge-storage-cell { display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-knowledge-storage-glyph { display: inline-flex; align-items: center; color: var(--dsw-alias-label-tertiary); }
.pb-knowledge-storage-cell .pb-knowledge-badge { font-size: 11px; }

.pb-knowledge-modal-preview { width: min(1120px, calc(100vw - 40px)); max-height: calc(100vh - 40px); }
.pb-knowledge-preview-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knowledge-preview-body { min-height: 120px; display: flex; flex-direction: column; gap: 8px; }
.pb-knowledge-preview-live { display: flex; flex-direction: column; gap: 6px; }
.pb-knowledge-preview-live .pb-knowledge-hint { margin: 0; }
.pb-knowledge-preview-frame { width: 100%; height: min(68vh, 620px); min-height: 320px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.pb-knowledge-preview-image { display: block; max-width: 100%; max-height: 68vh; margin: 0 auto; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; object-fit: contain; background: var(--dsw-alias-bg-layer-2); }
.pb-knowledge-preview-text { max-height: 62vh; overflow: auto; }
.pb-knowledge-share-draft { display: grid; grid-template-columns: minmax(110px, 150px) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px; margin-top: 8px; align-items: center; }
.pb-knowledge-connect { display: flex; flex-direction: column; gap: 16px; }
.pb-knowledge-connector-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
.pb-knowledge-connector-card { display: flex; align-items: flex-start; gap: 12px; padding: 14px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.pb-knowledge-connector-glyph { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 38px; height: 38px; border-radius: 11px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); font-size: 15px; font-weight: 700; }
.pb-knowledge-connector-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.pb-knowledge-connector-title-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pb-knowledge-connector-title { margin: 0; font-size: 14px; font-weight: 650; }
.pb-knowledge-connector-desc { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }

@media (max-width: 1020px) {
  .pb-knowledge-table-head { display: none; }
  .pb-knowledge-table-row { grid-template-columns: minmax(0, 1fr) auto; padding: 10px; }
  .pb-knowledge-table-row > .pb-knowledge-name-cell { grid-column: 1; grid-row: 1; }
  .pb-knowledge-table-row > .pb-knowledge-row-actions { grid-column: 2; grid-row: 1; align-self: start; }
  .pb-knowledge-table-row > .pb-knowledge-table-cell:nth-child(2) { grid-column: 1 / 2; grid-row: 2; padding-left: 38px; }
  .pb-knowledge-table-row > .pb-knowledge-table-cell:nth-child(3) { grid-column: 2 / 3; grid-row: 2; justify-self: end; }
  .pb-knowledge-table-row > .pb-knowledge-table-cell:nth-child(4) { grid-column: 1 / -1; grid-row: 3; padding-left: 38px; }
  .pb-knowledge-share-draft { grid-template-columns: 1fr; }
}
@media (max-width: 860px) {
  .pb-knowledge-rail { max-height: 240px; }
}

/* V3 library IA, sidebar pins, picker, sharing and previews */
.pb-library-page { padding-bottom: 0; }
.pb-library-header { padding-bottom: 8px; }
.pb-library-head-text { min-width: 0; }
.pb-library-notice { margin: 0 24px 8px; }
.pb-library-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 0 24px 20px; overflow: hidden; }
.pb-library-tabs-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--dsw-alias-border-l2); }
.pb-library-primary-tabs, .pb-library-mode-tabs { display: flex; align-items: center; gap: 2px; flex-wrap: wrap; }
.pb-library-tab { appearance: none; display: inline-flex; align-items: center; gap: 6px; border: 0; border-bottom: 2px solid transparent; background: transparent; padding: 8px 10px; margin-bottom: -1px; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; cursor: pointer; border-radius: 8px 8px 0 0; }
.pb-library-tab:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.pb-library-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-state-business-primary); font-weight: 600; }
.pb-library-tab-count { display: inline-flex; align-items: center; justify-content: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent); color: var(--dsw-alias-state-business-primary); font-size: 10px; }
.pb-library-mode-tabs .pb-knowledge-tab { border-radius: 8px; margin-bottom: 0; }
.pb-library-content, .pb-library-mode-body { flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 10px; padding-top: 2px; }
.pb-library-team-head { display: flex; flex-direction: column; gap: 4px; }
.pb-library-toolbar { flex-wrap: wrap; }
.pb-library-foot { margin: 0; }
.pb-library-rows { margin-top: 2px; }
.pb-knowledge-table-cell .pb-library-owner { display: block; margin-top: 3px; }
.pb-knowledge-row-actions { position: relative; }
.pb-row-menu { position: absolute; right: 0; top: calc(100% + 4px); z-index: 20; min-width: 190px; display: flex; flex-direction: column; gap: 1px; padding: 5px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 12px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); }
.pb-row-menu button { appearance: none; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pb-row-menu button:hover:not(:disabled), .pb-row-menu button:focus-visible { background: var(--dsw-alias-interactive-bg-hover); }
.pb-row-menu button.danger { color: var(--dsw-alias-state-error-primary); }
.pb-row-menu button:disabled { opacity: .5; cursor: default; }
.pb-row-menu hr { border: 0; border-top: 1px solid var(--dsw-alias-border-l2); margin: 4px 2px; }
.pb-top-pin.marked { color: var(--dsw-alias-state-business-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent); }
.pb-task-group .pb-knowledge-table { background: transparent; }

.pb-preview-zoomable { display: flex; flex-direction: column; gap: 8px; }
.pb-preview-tools { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pb-preview-tools-gap { flex: 1; }
.pb-preview-page { min-width: 44px; text-align: center; font-size: 12px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.pb-preview-image-stage { overflow: auto; max-height: 64vh; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 8px; background: var(--dsw-alias-bg-layer-2); }
.pb-preview-image-stage .pb-knowledge-preview-image { border: 0; }
.pb-upload-file { display: flex; align-items: center; gap: 10px; padding: 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-2); }
.pb-share-modal { display: flex; flex-direction: column; gap: 12px; }
.pb-share-create, .pb-share-edit { display: flex; flex-direction: column; gap: 10px; padding: 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-2); }
.pb-share-fields { display: flex; flex-direction: column; gap: 10px; }
.pb-share-principals { display: flex; flex-direction: column; gap: 8px; }
.pb-share-principal-row { display: grid; grid-template-columns: minmax(110px, 150px) minmax(0, 1fr) minmax(0, 1fr) auto; gap: 8px; align-items: center; }
.pb-share-check { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-share-filters { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-share-link-list { display: flex; flex-direction: column; gap: 8px; }
.pb-share-link-card { display: flex; flex-direction: column; gap: 7px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.pb-share-link-card[data-share-state="revoked"] { opacity: .78; }
.pb-share-link-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.pb-share-link-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; min-width: 0; }
.pb-share-link-name { font-weight: 600; font-size: 13px; overflow-wrap: anywhere; }
.pb-share-link-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.pb-share-link-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-share-url { flex-basis: 100%; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }

.pb-picker-tabs { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; border-bottom: 1px solid var(--dsw-alias-border-l2); padding-bottom: 4px; }
.pb-picker-tab { appearance: none; display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; border: 0; border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; cursor: pointer; }
.pb-picker-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.pb-picker-tab[aria-selected="true"] { background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent); color: var(--dsw-alias-state-business-primary); font-weight: 600; }
.pb-picker-toolbar { display: flex; gap: 8px; }
.pb-picker-list { display: flex; flex-direction: column; gap: 4px; max-height: 52vh; overflow: auto; }
.pb-picker-row { display: flex; align-items: center; gap: 8px; padding: 4px; border: 1px solid transparent; border-radius: 9px; }
.pb-picker-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pb-picker-row.selected { border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent); }
.pb-picker-row-main { appearance: none; flex: 1; min-width: 0; display: grid; grid-template-columns: 20px minmax(0, 1fr) minmax(80px, .6fr) minmax(90px, .5fr); align-items: center; gap: 8px; padding: 5px 6px; border: 0; background: transparent; color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pb-picker-check { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--dsw-alias-border-l3); border-radius: 5px; font-size: 11px; color: var(--dsw-alias-label-primary-foreground); background: var(--dsw-alias-bg-layer-1); }
.pb-picker-row.selected .pb-picker-check { background: var(--dsw-alias-button-primary-fill); border-color: transparent; }
.pb-picker-name { display: flex; flex-direction: column; gap: 1px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.pb-picker-name small { font-weight: 400; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow: hidden; text-overflow: ellipsis; }
.pb-picker-owner, .pb-picker-loc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-picker-child { padding-left: 24px; }
.pb-library-trigger-wrap { position: relative; display: inline-flex; align-items: center; gap: 4px; }
.pb-library-trigger { appearance: none; display: inline-flex; align-items: center; gap: 4px; height: 30px; padding: 0 8px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; }
.pb-library-trigger:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.pb-library-trigger-notice { position: absolute; left: 0; bottom: calc(100% + 6px); z-index: 40; white-space: nowrap; padding: 5px 8px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); font-size: 12px; color: var(--dsw-alias-label-primary); box-shadow: 0 8px 20px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }

/* Desktop sidebar pinned shortcuts group */
.pb-pin-group { flex: none; min-width: 0; display: flex; flex-direction: column; gap: 2px; border-top: 1px solid var(--dsw-alias-border-l2); margin: 8px 0 0; padding: 6px 4px 4px; }
.pb-pin-head { appearance: none; display: flex; align-items: center; gap: 8px; width: 100%; height: 29px; padding: 0 8px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; cursor: pointer; text-align: left; }
.pb-pin-head:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.pb-pin-head-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.pb-pin-chevron { flex: none; font-size: 10px; }
.pb-pin-list { display: flex; flex-direction: column; gap: 1px; max-height: 150px; overflow: auto; }
.pb-pin-row { position: relative; display: flex; align-items: center; gap: 1px; min-height: 35px; border-radius: 7px; padding-right: 2px; }
.pb-pin-row:hover, .pb-pin-row:focus-within { background: var(--dsw-alias-interactive-bg-hover); }
.pb-pin-open { appearance: none; flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; height: 100%; min-height: 35px; padding: 0 0 0 8px; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pb-pin-glyph { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 17px; color: var(--dsw-alias-label-secondary); }
.pb-pin-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pb-pin-more { appearance: none; flex: none; width: 26px; height: 26px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; cursor: pointer; opacity: .7; }
.pb-pin-row:hover .pb-pin-more, .pb-pin-more:focus-visible { opacity: 1; }
.pb-pin-more:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.pb-pin-menu { position: absolute; left: 8px; top: calc(100% + 4px); z-index: 60; min-width: 176px; display: flex; flex-direction: column; gap: 1px; padding: 5px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px; background: var(--dsw-alias-bg-layer-1); box-shadow: 0 12px 30px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent); }
.pb-pin-menu button { appearance: none; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.pb-pin-menu button:hover, .pb-pin-menu button:focus-visible { background: var(--dsw-alias-interactive-bg-hover); }
.pb-pin-notice { padding: 4px 8px; font-size: 11px; color: var(--dsw-alias-label-tertiary); overflow-wrap: anywhere; }
.pb-pin-group[data-wide="false"] .pb-pin-head-label, .pb-pin-group[data-wide="false"] .pb-pin-title, .pb-pin-group[data-wide="false"] .pb-pin-chevron { display: none; }
.pb-pin-group[data-wide="false"] .pb-pin-head, .pb-pin-group[data-wide="false"] .pb-pin-open { justify-content: center; padding: 0; }

@media (max-width: 860px) {
  .pb-library-body { padding-inline: 14px; }
  .pb-library-notice { margin-inline: 14px; }
  .pb-library-primary-tabs { overflow-x: auto; flex-wrap: nowrap; max-width: 100%; }
  .pb-library-tab { flex: none; }
  .pb-library-toolbar select { max-width: 100%; }
  .pb-share-principal-row { grid-template-columns: 1fr; }
  .pb-picker-row-main { grid-template-columns: 20px minmax(0, 1fr) auto; }
  .pb-picker-owner { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .pb-row-menu, .pb-pin-menu, .pb-preview-tools { transition: none; }
}

.pb-share-principal-suggestions { display: flex; flex-direction: column; gap: 2px; max-height: 180px; overflow: auto; padding: 4px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 9px; background: var(--dsw-alias-bg-layer-1); }
.pb-share-principal-suggestion { appearance: none; display: flex; align-items: center; gap: 7px; width: 100%; padding: 6px 7px; border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
.pb-share-principal-suggestion:hover, .pb-share-principal-suggestion:focus-visible { background: var(--dsw-alias-interactive-bg-hover); }
.pb-share-principal-suggestion .pb-knowledge-hint { margin-left: auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
`
