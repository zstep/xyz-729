export const KNOX_MAIL_STYLE_ID = 'dsh-knox-mail-style'

export const KNOX_MAIL_CSS = `
.pb-knox-mail-section {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 4px 0 16px;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
}
.pb-knox-mail-section *,
.pb-knox-mail-section *::before,
.pb-knox-mail-section *::after { box-sizing: border-box; }
.pb-knox-mail-title { margin: 0; font-size: 16px; font-weight: 650; }
.pb-knox-mail-desc { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-knox-mail-switch-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.pb-knox-mail-switch-copy { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pb-knox-mail-switch {
  appearance: none;
  position: relative;
  flex: none;
  width: 40px;
  height: 24px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  cursor: pointer;
  transition: background-color .16s ease, border-color .16s ease;
}
.pb-knox-mail-switch[aria-checked="true"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
}
.pb-knox-mail-switch:disabled { opacity: .55; cursor: default; }
.pb-knox-mail-switch:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.pb-knox-mail-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--dsw-alias-bg-layer-1);
  transition: transform .16s ease;
}
.pb-knox-mail-switch[aria-checked="true"] .pb-knox-mail-switch-thumb { transform: translateX(16px); }
.pb-knox-mail-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knox-mail-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.pb-knox-mail-badge[data-state="online"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
}
.pb-knox-mail-meta { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 4px 12px; margin: 0; font-size: 13px; }
.pb-knox-mail-meta dt { color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-meta dd { margin: 0; overflow-wrap: anywhere; }
.pb-knox-mail-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-knox-mail-button {
  appearance: none;
  min-height: 32px;
  padding: 6px 14px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.pb-knox-mail-button:hover { background: var(--dsw-alias-interactive-bg-hover); }
.pb-knox-mail-button:disabled { opacity: .55; cursor: default; }
.pb-knox-mail-button[data-variant="primary"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-on-business, var(--dsw-alias-label-primary, inherit));
}
.pb-knox-mail-button:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }
.pb-knox-mail-hint { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-knox-mail-restart {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-state-business-primary);
}
.pb-knox-mail-error {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-state-danger-primary, var(--dsw-alias-border-l3));
  border-radius: 8px;
  font-size: 13px;
  color: var(--dsw-alias-state-danger-primary, inherit);
  background: color-mix(in srgb, var(--dsw-alias-state-danger-primary, transparent) 8%, transparent);
}
.pb-knox-mail-spinner {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 2px solid var(--dsw-alias-border-l3);
  border-top-color: var(--dsw-alias-state-business-primary);
  border-radius: 50%;
  animation: pb-knox-mail-spin .8s linear infinite;
}
@keyframes pb-knox-mail-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .pb-knox-mail-spinner { animation: none; }
  .pb-knox-mail-switch,
  .pb-knox-mail-switch-thumb { transition: none; }
}
`
