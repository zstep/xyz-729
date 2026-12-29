export const ECOMMBUS_STYLE_ID = 'dsh-ecombus-style'

export const ECOMMBUS_CSS = `
.pb-ecombus-page,
.pb-ecombus-modal-backdrop {
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px;
  line-height: 1.5;
}
.pb-ecombus-page *,
.pb-ecombus-page *::before,
.pb-ecombus-page *::after,
.pb-ecombus-modal-backdrop *,
.pb-ecombus-modal-backdrop *::before,
.pb-ecombus-modal-backdrop *::after { box-sizing: border-box; }

.pb-ecombus-page { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.pb-ecombus-head { display: flex; align-items: flex-start; gap: 14px; min-width: 0; }
.pb-ecombus-icon {
  display: inline-flex; flex: none; align-items: center; justify-content: center;
  width: 48px; height: 48px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: 12px;
  color: var(--dsw-alias-label-secondary);
}
.pb-ecombus-head-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-title { margin: 0; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; }
.pb-ecombus-description { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

.pb-ecombus-card {
  display: flex; flex-direction: column; gap: 12px;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
}
.pb-ecombus-status-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-ecombus-badge {
  display: inline-flex; align-items: center;
  padding: 2px 9px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 999px;
  font-size: 12px; line-height: 18px; font-weight: 550;
  color: var(--dsw-alias-label-secondary);
}
.pb-ecombus-badge-bound {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.pb-ecombus-badge-expired {
  color: var(--dsw-alias-state-warn-label);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.pb-ecombus-status-text { font-size: 13px; color: var(--dsw-alias-label-secondary); }
.pb-ecombus-hint { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }

.pb-ecombus-details {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px 16px; margin: 0;
}
.pb-ecombus-details > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-details dt { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-ecombus-details dd { margin: 0; font-size: 13px; overflow-wrap: anywhere; }

.pb-ecombus-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pb-ecombus-btn {
  appearance: none;
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  min-height: 32px; padding: 5px 12px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer;
}
.pb-ecombus-btn:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.pb-ecombus-btn:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.pb-ecombus-btn:disabled { opacity: .55; cursor: default; }
.pb-ecombus-btn-primary { border-color: transparent; background: var(--dsw-alias-button-primary-fill); color: var(--dsw-alias-label-primary-foreground); }
.pb-ecombus-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent); }

.pb-ecombus-notice {
  margin: 0; padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary) 35%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
  font-size: 13px;
}
.pb-ecombus-error {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  padding: 8px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px; overflow-wrap: anywhere;
}

.pb-ecombus-modal-backdrop {
  position: fixed; inset: 0; z-index: 1100;
  display: flex; align-items: center; justify-content: center; padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, .45)) 70%, transparent);
}
.pb-ecombus-modal {
  width: min(480px, calc(100vw - 40px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  display: flex; flex-direction: column; gap: 12px;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1, var(--dsw-alias-bg-base, #fff));
  color: var(--dsw-alias-label-primary, inherit);
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
}
.pb-ecombus-modal:focus { outline: none; }
.pb-ecombus-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.pb-ecombus-modal-title { margin: 0; font-size: 16px; font-weight: 650; overflow-wrap: anywhere; }
.pb-ecombus-modal-close {
  appearance: none; border: 0; background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 20px; line-height: 1; cursor: pointer; padding: 2px 6px; border-radius: 6px;
}
.pb-ecombus-modal-close:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary, inherit); }
.pb-ecombus-modal-close:disabled { opacity: .5; cursor: default; }
.pb-ecombus-form { display: flex; flex-direction: column; gap: 12px; }
.pb-ecombus-field { display: flex; flex-direction: column; gap: 5px; font-size: 13px; }
.pb-ecombus-field > label { font-size: 12px; color: var(--dsw-alias-label-secondary); font-weight: 550; }
.pb-ecombus-input {
  box-sizing: border-box;
  min-height: 34px; width: 100%;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary, inherit);
  font: inherit; font-size: 13px;
}
.pb-ecombus-input:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }
.pb-ecombus-modal-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }

.pb-ecombus-confirm-card,
.pb-ecombus-confirm-card * { box-sizing: border-box; }
.pb-ecombus-confirm-card {
  display: flex; flex-direction: column; gap: 10px;
  width: 100%; margin: 4px 0; padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1, transparent);
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 14px; line-height: 1.5;
}
.pb-ecombus-confirm-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.pb-ecombus-confirm-head-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-confirm-kicker { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-ecombus-confirm-title { margin: 0; font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.pb-ecombus-confirm-badges { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.pb-ecombus-risk-low {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.pb-ecombus-risk-medium {
  color: var(--dsw-alias-state-warn-label);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.pb-ecombus-risk-high,
.pb-ecombus-confirm-status-expired,
.pb-ecombus-confirm-status-unavailable {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 7%, transparent);
}
.pb-ecombus-confirm-status-pending,
.pb-ecombus-confirm-status-awaiting_approval {
  color: var(--dsw-alias-state-warn-label);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
}
.pb-ecombus-confirm-status-executing {
  color: var(--dsw-alias-state-business-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 8%, transparent);
}
.pb-ecombus-confirm-status-consumed {
  color: var(--dsw-alias-state-success-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 8%, transparent);
}
.pb-ecombus-confirm-status-cancelled { color: var(--dsw-alias-label-secondary); }
.pb-ecombus-confirm-target { margin: 0; font-size: 13px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.pb-ecombus-confirm-section-title { margin: 0 0 4px; font-size: 11px; font-weight: 550; color: var(--dsw-alias-label-tertiary); }
.pb-ecombus-confirm-section + .pb-ecombus-confirm-section { margin-top: 2px; }
.pb-ecombus-confirm-details { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 8px 16px; margin: 0; }
.pb-ecombus-confirm-details > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.pb-ecombus-confirm-details dt { font-size: 11px; color: var(--dsw-alias-label-tertiary); }
.pb-ecombus-confirm-details dd { margin: 0; font-size: 13px; overflow-wrap: anywhere; }
.pb-ecombus-confirm-countdown { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.pb-ecombus-confirm-card .pb-ecombus-actions { padding-top: 2px; }

@media (prefers-reduced-motion: reduce) {
  .pb-ecombus-btn, .pb-ecombus-modal-close { transition: none; }
}
`
