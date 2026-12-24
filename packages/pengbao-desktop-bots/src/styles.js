export const BOTS_STYLE_ID = 'dsh-bots-style'

export const BOTS_CSS = `
.dshBotsPage {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-height: 100%;
  padding: 20px 24px 32px;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  font-size: 14px;
  line-height: 1.5;
}
.dshBotsPage *,
.dshBotsModal * {
  box-sizing: border-box;
}
.dshBotsGroupChat {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  min-height: 100%;
  padding: 20px 24px 32px;
  color: var(--dsw-alias-label-primary);
  background: transparent;
  font-size: 14px;
  line-height: 1.5;
}
.dshBotsGroupChat * {
  box-sizing: border-box;
}
.dshBotsGroupChatHead {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dshBotsGroupChatAvatar {
  width: 32px;
  height: 32px;
  font-size: 13px;
}
.dshBotsGroupMeta {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsGroupChatActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-left: auto;
}
.dshBotsGroupProgress {
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsGroupChatBody {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}
.dshBotsLoadEarlier {
  align-self: center;
}
.dshBotsRoomMessages {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsMsgRow {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}
.dshBotsMsgRowUser {
  justify-content: flex-end;
}
.dshBotsMsgRowBot {
  justify-content: flex-start;
}
.dshBotsMsgRowEvent {
  justify-content: center;
}
.dshBotsMsgEventText {
  padding: 2px 8px;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  text-align: center;
}
.dshBotsMsgAvatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 28px;
  height: 28px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 50%;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 600;
}
.dshBotsMsgBubble {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 78%;
  min-width: 0;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  word-break: break-word;
}
.dshBotsMsgBubbleUser {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 35%, transparent);
  border-bottom-right-radius: 4px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsMsgBubbleBot {
  border-bottom-left-radius: 4px;
}
.dshBotsMsgMeta {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgName {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsMsgText {
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.dshBotsMsgFiles {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.dshBotsMsgFile {
  padding: 1px 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgTime {
  flex: none;
  font-size: 11px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsMsgStatus {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 12px;
}
.dshBotsMsgSending {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMsgFailed {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsMsgError {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsRoomComposer {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsRoomComposerRow {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.dshBotsRoomComposerInput {
  flex: 1;
  min-height: 44px;
  max-height: 160px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
}
.dshBotsRoomComposerInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsRoomComposerInput:focus-visible {
  border-color: var(--dsw-alias-state-business-primary);
  outline: none;
}
.dshBotsMentionMenu {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-self: flex-start;
  min-width: 140px;
  max-height: 180px;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMentionItem {
  appearance: none;
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}
.dshBotsHeader {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.dshBotsTitle {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsSubtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsSectionHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dshBotsSectionTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsGrid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}
.dshBotsRow {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dshBotsSpacer {
  flex: 1;
}
.dshBotsCard {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsCardMain {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, var(--dsw-alias-border-l2));
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsCardHead {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dshBotsCardTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCardMeta {
  margin: 0;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsCardDesc {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dshBotsCardActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBadge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.6;
  white-space: nowrap;
}
.dshBotsBadgeMain {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsBadgeApproval {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsBadgeSource {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsStatus {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsStatus::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsStatusRunning {
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsStatusRunning::before {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsStatusApproval {
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsStatusApproval::before {
  background: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsStatusWaiting {
  color: color-mix(in srgb, var(--dsw-alias-label-secondary) 85%, var(--dsw-alias-label-primary) 15%);
}
.dshBotsStatusWaiting::before {
  background: color-mix(in srgb, var(--dsw-alias-label-secondary) 85%, var(--dsw-alias-label-primary) 15%);
}
.dshBotsStatusIdle {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsBtn {
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsBtnPrimary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
.dshBotsBtnDanger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dshBotsBtnSmall {
  padding: 3px 8px;
  border-radius: 8px;
  font-size: 12px;
}
.dshBotsBtn:disabled {
  cursor: default;
  opacity: 0.55;
}
.dshBotsModalBackdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--dsw-alias-bg-mask-1) 72%, transparent);
}
.dshBotsModal {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: min(560px, calc(100vw - 48px));
  max-height: calc(100vh - 48px);
  overflow: auto;
  padding: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 16%, transparent);
}
.dshBotsModalHead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.dshBotsModalTitle {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsModalBody {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsModalFooter {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.dshBotsField {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsField > label {
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsField input:not([type=checkbox]),
.dshBotsField textarea,
.dshBotsField select {
  box-sizing: border-box;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsField textarea {
  min-height: 96px;
  resize: vertical;
}
.dshBotsField input::placeholder,
.dshBotsField textarea::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsHint {
  margin: 0;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsError {
  margin: 0;
  font-size: 12px;
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsChips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsChip {
  appearance: none;
  padding: 3px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.dshBotsChipActive {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsList {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsListItem {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 8px;
  border-radius: 10px;
  color: var(--dsw-alias-label-primary);
  transition: background-color 0.16s ease;
}
.dshBotsGroup {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 0;
}
.dshBotsGroupTitle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsAvatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 36px;
  height: 36px;
  overflow: hidden;
  border-radius: 50%;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 600;
}
.dshBotsAvatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.dshBotsAvatarFallback {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, var(--dsw-alias-bg-layer-3));
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsNavIcon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsNavIconActive {
  color: var(--dsw-alias-state-business-primary);
}
.dshBotsSidebar {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 4px 0 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsSidebar * {
  box-sizing: border-box;
}
.dshBotsSidebarTemp {
  padding: 2px 4px 6px;
}
.dshBotsSidebarTempBtn {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsSidebarTempIcon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
  color: var(--dsw-alias-state-business-primary);
  font-size: 14px;
  line-height: 1;
}
.dshBotsSidebarGroup {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshBotsSidebarBotHead {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.dshBotsAvatar.dshBotsSidebarBotAvatar {
  width: 22px;
  height: 22px;
  font-size: 11px;
}
.dshBotsSidebarBotName {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsSidebarStatus {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarStatusIdle {
  background: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarStatusRunning {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsSidebarStatusApproval {
  background: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
body[data-ds-dark-theme] .dshBotsSidebarStatusApproval {
  background: var(--dsw-static-amber-400);
}
.dshBotsSidebarItems {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dshBotsSidebarSection {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: 6px;
}
.dshBotsSidebarSectionTitle {
  padding: 4px 8px 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsSidebarBucket {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.dshBotsSidebarBucketTitle {
  padding: 4px 8px 2px;
  font-size: 11px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsRoomRow {
  appearance: none;
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}
.dshBotsRoomAvatar {
  flex: none;
  width: 22px;
  height: 22px;
  font-size: 11px;
}
.dshBotsRoomMain {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dshBotsRoomLine {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}
.dshBotsRoomName {
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsRoomBadge {
  font-size: 11px;
}
.dshBotsRoomStatusBadge {
  font-size: 11px;
}
.dshBotsRoomStatus_running {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsRoomStatus_approval,
.dshBotsRoomStatus_needs_you {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
body[data-ds-dark-theme] .dshBotsRoomStatus_approval,
body[data-ds-dark-theme] .dshBotsRoomStatus_needs_you {
  color: var(--dsw-static-amber-400);
}
.dshBotsRoomPreview {
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsRoomTime {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 11px;
}
.dshBotsSidebarEmpty {
  margin: 6px 4px;
  padding: 12px 10px;
  border: 1px dashed var(--dsw-alias-border-l3);
  border-radius: 10px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 12px;
  line-height: 1.5;
  text-align: center;
}
.dshBotsSidebarLoading {
  padding: 10px 8px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 12px;
}
.dshBotsMenuItem {
  appearance: none;
  display: flex;
  align-items: center;
  width: 100%;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease;
}
.dshBotsEmpty {
  padding: 20px;
  border: 1px dashed var(--dsw-alias-border-l3);
  border-radius: 14px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 13px;
  text-align: center;
}
.dshBotsLoading {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 13px;
}
.dshBotsPage :focus-visible,
.dshBotsModal :focus-visible,
.dshBotsBtn:focus-visible,
.dshBotsChip:focus-visible,
.dshBotsSidebarTempBtn:focus-visible,
.dshBotsSidebarBotHead:focus-visible,
.dshBotsRoomRow:focus-visible,
.dshBotsMentionItem:focus-visible,
.dshBotsRoomInfoTab:focus-visible,
.dshBotsMenuItem:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
body[data-ds-dark-theme] .dshBotsStatusApproval,
body[data-ds-dark-theme] .dshBotsBadgeApproval {
  color: var(--dsw-static-amber-400);
}
body[data-ds-dark-theme] .dshBotsError,
body[data-ds-dark-theme] .dshBotsBtnDanger {
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 65%, var(--dsw-alias-label-primary) 35%);
}
body[data-ds-dark-theme] .dshBotsStatusApproval::before {
  background: var(--dsw-static-amber-400);
}
body[data-ds-dark-theme] .dshBotsBadgeApproval {
  border-color: color-mix(in srgb, var(--dsw-static-amber-400) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-400) 14%, transparent);
}
.dshBotsHistory {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsHistorySearchRow {
  display: flex;
}
.dshBotsHistorySearchInput {
  box-sizing: border-box;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsHistorySearchInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsHistorySearchInput:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsHistoryBuckets,
.dshBotsHistorySearch {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsHistoryBucket,
.dshBotsHistorySearchGroup {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshBotsHistoryBucketTitle,
.dshBotsHistorySearchBot {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsHistoryList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsHistoryRow {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsHistoryMain {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.dshBotsHistoryTitle {
  min-width: 0;
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsHistoryTime {
  flex: none;
  font-size: 11px;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsHistorySnippet {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsHistoryActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsHistoryEmpty,
.dshBotsHistoryLoading {
  padding: 12px 0;
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
  font-size: 12px;
  text-align: center;
}
.dshBotsSkillSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsSkillRow {
  flex-wrap: wrap;
  align-items: flex-start;
}
.dshBotsSkillMain {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dshBotsSkillName {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsSkillActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsSkillConsent {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-static-amber-600) 8%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dshBotsModalForm {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.dshBotsConnectorSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsConnectorRow {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsConnectorHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsConnectorName {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsConnectorPending,
.dshBotsConnectorRequest {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsConnectorInline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsConnectorActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsConnectorForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsConnectorField {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsConnectorCheck {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsConnectorInput {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1.5;
}
.dshBotsConnectorInline .dshBotsConnectorInput {
  flex: 1;
  width: auto;
  min-width: 160px;
}
.dshBotsConnectorInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsConnectorPairs {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsConnectorPair {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsConnectorPair .dshBotsConnectorInput {
  flex: 1;
  width: auto;
  min-width: 120px;
}
.dshBotsHistoryRadio {
  cursor: pointer;
}
.dshBotsHistoryRadioName {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dshBotsTaskSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsTaskGroup {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsTaskGroupTitle {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsTaskRow {
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsTaskHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskTitle {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsTaskActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsTaskUnavailable {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsTaskWeekdays {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskWeekday {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsSchedules {
  min-width: 0;
}
.dshBotsScheduleSummary {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsScheduleToneOk {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsScheduleToneWarn {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsScheduleToneMuted {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsScheduleToneDanger {
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 88%, var(--dsw-alias-label-primary) 12%);
}
.dshBotsJobOutput {
  box-sizing: border-box;
  margin: 0;
  max-height: 240px;
  overflow: auto;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBrowserSection {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsBrowserStatus {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsBrowserStatus[data-browser-status="fallback"] {
  background: var(--dsw-alias-bg-layer-1);
}
.dshBotsBrowserHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBrowserNotes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsBrowserForm {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}
/* .dshBotsBtnPrimary uses --dsw-alias-label-primary-foreground: the theme
   defines it as light text in light mode (dark fill) and dark text in dark
   mode (light fill), so no dark-theme override is needed. */
@media (hover: hover) {
  .dshBotsCard:hover {
    border-color: var(--dsw-alias-border-l4);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsBtnPrimary:hover:not(:disabled) {
    background: var(--dsw-alias-button-primary-hover);
  }
  .dshBotsChip:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
  .dshBotsListItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsSidebarTempBtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsSidebarBotHead:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
  .dshBotsRoomRow:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsMentionItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsMenuItem:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dshBotsHistoryRow:hover {
    border-color: var(--dsw-alias-border-l4);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dshBotsSidebarNeedsYou {
  padding: 2px 4px 6px;
}
.dshBotsSidebarNeedsYouBtn {
  appearance: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-static-amber-600) 10%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.dshBotsNeedsYouItem {
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsBadgeRecommended {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 82%, var(--dsw-alias-label-primary) 18%);
}
.dshBotsApprovalCard,
.dshBotsQuestionCard,
.dshBotsViewCard,
.dshBotsRequestCard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionBlock {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsQuestionTitle {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionOptions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsQuestionOption {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
}
.dshBotsQuestionOptionBtn {
  appearance: none;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsQuestionOptionSelected {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsQuestionOptionLabel {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsQuestionOptionDesc {
  flex-basis: 100%;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsQuestionCustom {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsQuestionInput {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsQuestionInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsViewBody {
  margin: 0;
}
.dshBotsViewActions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsViewActionGroup {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsSidebarNeedsYouBtn:focus-visible,
.dshBotsQuestionOptionBtn:focus-visible,
.dshBotsQuestionInput:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsCollab {
  gap: 12px;
}
.dshBotsCollabInbox {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabSubHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsCollabSubTitle {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabInboxItem {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsCollabSuggest {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabWorks {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsCollabWorksError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsCollabList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsCollabRecent {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsCollabWork {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabWorkMain {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.dshBotsCollabWorkHead {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsCollabWorkRef {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsCollabSep {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsCollabBotName,
.dshBotsCollabRoomName {
  color: var(--dsw-alias-label-secondary);
}
.dshBotsCollabWorkTitle {
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshBotsCollabLink {
  appearance: none;
  display: inline-flex;
  align-items: center;
  min-height: 32px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--dsw-alias-state-business-primary);
  font: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.dshBotsCollabWorkMeta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsCollabState-needs_you {
  border-color: color-mix(in srgb, var(--dsw-static-amber-600) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-static-amber-600) 12%, transparent);
  color: color-mix(in srgb, var(--dsw-static-amber-600) 65%, var(--dsw-alias-label-primary) 35%);
}
.dshBotsCollabWorkSummary {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsCollabTime {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsCollabWorkActions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsCollab .dshBotsBtn,
.dshBotsDecisionCard .dshBotsBtn {
  min-height: 32px;
}
.dshBotsDecisionCard {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsDecisionHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsDecisionBackground,
.dshBotsDecisionQuestion {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dshBotsDecisionLabel {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsDecisionText {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.dshBotsDecisionOptions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsOptBtn {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 32px;
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}
.dshBotsOptBtn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsOptBtnRecommended {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
}
.dshBotsOptBtnSelected {
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary) 45%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 12%, transparent);
}
.dshBotsOptBtnLabel {
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsOptBtnDesc {
  flex-basis: 100%;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsOptBtn:focus-visible,
.dshBotsDecisionInput:focus-visible,
.dshBotsCollabLink:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsDecisionCustom {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsDecisionInput {
  box-sizing: border-box;
  width: 100%;
  min-height: 32px;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l3);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsDecisionInput::placeholder {
  color: color-mix(in srgb, var(--dsw-alias-label-tertiary) 80%, var(--dsw-alias-label-primary) 20%);
}
.dshBotsDecisionActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsModalWide {
  width: min(620px, calc(100vw - 48px));
}
.dshBotsMemberList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow: auto;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemberRow {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 32px;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dshBotsMemberRowDisabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsMemberName {
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsMemberMeta {
  margin-left: auto;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsDeleteBox {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 6%, transparent);
}
.dshBotsModalRoomInfo {
  width: min(600px, calc(100vw - 32px));
  padding: 16px 20px;
}
.dshBotsRoomInfoMeta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsRoomInfoBadge {
  font-size: 11px;
}
.dshBotsRoomInfoNotice {
  margin: 0;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  white-space: pre-wrap;
}
.dshBotsRoomInfoTabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsRoomInfoTab {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.dshBotsRoomInfoTabActive {
  border-bottom-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsRoomInfoBody {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 160px;
}
.dshBotsRoomInfoMembers {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsRoomInfoMember {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-height: 32px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 13px;
}
.dshBotsRoomInfoMemberName {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsRoomInfoMemberRole {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsRoomInfoMemberStatus {
  margin-left: auto;
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsRoomInfoDirectory {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsRoomInfoFolderPath {
  display: block;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  word-break: break-all;
}
.dshBotsRoomInfoMemory {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsRoomInfoMemoryError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsMemorySummary {
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemorySummaryTitle,
.dshBotsMemoryTopic {
  margin: 0 0 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsMemorySummaryText {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
}
.dshBotsMemoryGroup {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsMemoryList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsMemoryEntry {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: flex-start;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
}
.dshBotsMemoryEntryExpired {
  opacity: 0.6;
}
.dshBotsMemoryText {
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsMemoryMeta {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsMemoryExpiredTag {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsMemoryRow {
  display: flex;
  align-items: center;
  gap: 8px;
}
.dshBotsMemoryRow input:not([type=checkbox]) {
  flex: 1;
  width: auto;
  min-width: 0;
}
.dshBotsModalRoomBoard {
  width: min(640px, calc(100vw - 32px));
  max-height: min(80vh, 720px);
  padding: 16px 20px;
  overflow: auto;
}
.dshBotsBoardTabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsBoardTab {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: color 0.16s ease, border-color 0.16s ease;
}
.dshBotsBoardTabActive {
  border-bottom-color: var(--dsw-alias-state-business-primary);
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsBoardPanel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 12px;
  min-height: 200px;
}
.dshBotsBoardTasks,
.dshBotsBoardGoal {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dshBotsBoardTodos,
.dshBotsBoardSection,
.dshBotsBoardGoalSection {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dshBotsBoardSectionHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardSectionTitle {
  margin: 0;
  flex: 1;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardTodoList,
.dshBotsBoardTaskList,
.dshBotsBoardWorkList,
.dshBotsBoardStages,
.dshBotsBoardStageTasks,
.dshBotsBoardNotes,
.dshBotsBoardRules,
.dshBotsBoardEvents {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsBoardTodo,
.dshBotsBoardTask,
.dshBotsBoardWorkRow,
.dshBotsBoardStage {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  font-size: 13px;
}
.dshBotsBoardTodo,
.dshBotsBoardWorkRow {
  flex-direction: row;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardTodoLabel {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  cursor: pointer;
}
.dshBotsBoardTodoText {
  color: var(--dsw-alias-label-primary);
  word-break: break-word;
}
.dshBotsBoardTaskHead,
.dshBotsBoardStageHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardTaskId {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsBoardTaskOwner,
.dshBotsBoardWorkTitle {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dshBotsBoardTaskGoal {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardTaskProgress,
.dshBotsBoardTaskResult,
.dshBotsBoardStageAcceptance,
.dshBotsBoardGoalText {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardTaskBlocked {
  margin: 0;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
}
.dshBotsBoardTaskReason {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
}
.dshBotsBoardNotes {
  padding-left: 10px;
  border-left: 2px solid var(--dsw-alias-border-l2);
}
.dshBotsBoardNote {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardNoteBy,
.dshBotsBoardEventBy {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsBoardTaskActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardNoteForm {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}
.dshBotsBoardNoteForm input {
  flex: 1;
  min-width: 0;
  min-height: 32px;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
}
.dshBotsBoardConfirm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsBoardGoalHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardGoalTitle {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardGoalLabel {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsBoardGoalBrief {
  margin: 0;
  font-size: 13px;
  color: var(--dsw-alias-label-primary);
  white-space: pre-wrap;
  word-break: break-word;
}
.dshBotsBoardStageIndex {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 600;
}
.dshBotsBoardStageTitle {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsBoardStageTask,
.dshBotsBoardEvent {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  word-break: break-word;
}
.dshBotsBoardGoalActions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsBoardCheck {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.dshBotsBoardGoalHint {
  margin: 0;
}
.dshBotsTasks {
  gap: 10px;
}
.dshBotsTasks .dshBotsSectionHead {
  flex-wrap: wrap;
  justify-content: flex-start;
}
.dshBotsTasks .dshBotsBtn {
  min-height: 32px;
}
.dshBotsTaskOverviewCounts {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewSourceCounts {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshBotsTaskOverviewSourceGroup {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewSourceLabel {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsTaskOverviewError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsTaskOverviewItem {
  display: flex;
  min-width: 0;
}
.dshBotsTaskOverviewRow {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
  min-height: 32px;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  text-align: left;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.dshBotsTaskOverviewRow[data-task-open] {
  cursor: pointer;
}
.dshBotsTaskOverviewRow[data-task-open]:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsTaskOverviewRowStatic {
  cursor: default;
}
.dshBotsTaskOverviewTitle {
  flex: 1;
  min-width: 80px;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dshBotsTaskOverviewSource,
.dshBotsTaskOverviewTime {
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsTaskOverviewTime {
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsTaskOverviewRecent {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsTaskOverviewRecentHead {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dshBotsTaskOverviewEmpty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.dshBotsPhone {
  gap: 14px;
}
.dshBotsPhoneHead {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.dshBotsPhoneHead .dshBotsTitle {
  margin: 0;
}
.dshBotsPhoneStatus {
  margin-left: auto;
}
.dshBotsPhoneNote {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dshBotsPhoneSection {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dshBotsPhoneRow {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsPhoneModes {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsPhoneModeBtn {
  appearance: none;
  min-height: 32px;
  padding: 6px 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}
.dshBotsPhoneModeBtn[aria-pressed="true"] {
  border-color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 14%, transparent);
}
.dshBotsPhoneModeBtn:focus-visible {
  outline: 2px solid var(--dsw-alias-state-business-primary);
  outline-offset: 2px;
}
.dshBotsPhoneModeBtn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.dshBotsPhonePair {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}
.dshBotsPhoneQr {
  display: block;
  width: 220px;
  height: 220px;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-static-neutral-00);
}
.dshBotsPhoneCountdown {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
}
.dshBotsPhoneLink {
  text-decoration: none;
}
.dshBotsPhoneDeviceMain {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1;
  min-width: 0;
}
.dshBotsPhoneDeviceName {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  overflow-wrap: anywhere;
}
.dshBotsPhoneDisabled {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshBotsAuditDialog {
  width: min(600px, calc(100vw - 32px));
}
.dshBotsAuditError {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsAuditList {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dshBotsAuditEvent {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditEventHead {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.dshBotsAuditTime {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsAuditActor {
  font-size: 12px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditBody {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
  font-size: 13px;
  line-height: 1.5;
}
.dshBotsAuditLabel {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dshBotsAuditText {
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsAuditMeta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.dshBotsAuditMetaRow {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
}
.dshBotsAuditMetaLabel {
  min-width: 64px;
  color: var(--dsw-alias-label-tertiary);
}
.dshBotsAuditMetaValue {
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dshBotsChannelsItem {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 8px;
  border-radius: 10px;
  color: var(--dsw-alias-label-primary);
}
.dshBotsChannelsName {
  font-weight: 500;
  overflow-wrap: anywhere;
}
@media (max-width: 480px) {
  .dshBotsModalRoomInfo {
    width: calc(100vw - 16px);
    padding: 14px;
  }
  .dshBotsRoomInfoTab {
    flex: 1;
  }
  .dshBotsModalRoomBoard {
    width: calc(100vw - 16px);
    padding: 14px;
  }
  .dshBotsBoardTab {
    flex: 1;
  }
}
@media (hover: hover) {
  .dshBotsSidebarNeedsYouBtn:hover {
    background: color-mix(in srgb, var(--dsw-static-amber-600) 16%, transparent);
  }
  .dshBotsQuestionOptionBtn:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsOptBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsTaskOverviewRow[data-task-open]:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
  .dshBotsPhoneModeBtn:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
    border-color: var(--dsw-alias-border-l4);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dshBotsCard,
  .dshBotsBtn,
  .dshBotsChip,
  .dshBotsListItem,
  .dshBotsSidebarTempBtn,
  .dshBotsSidebarBotHead,
  .dshBotsRoomRow,
  .dshBotsMentionItem,
  .dshBotsSidebarNeedsYouBtn,
  .dshBotsQuestionOptionBtn,
  .dshBotsOptBtn,
  .dshBotsMenuItem,
  .dshBotsHistoryRow,
  .dshBotsRoomInfoTab,
  .dshBotsBoardTab,
  .dshBotsTaskOverviewRow,
  .dshBotsPhoneModeBtn {
    transition: none;
  }
}
`