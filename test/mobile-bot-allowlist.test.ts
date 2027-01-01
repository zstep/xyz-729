import { describe, expect, it } from 'vitest'
import { isMobileBotEndpointAllowed } from '../src/main/mobile/mobile-conversation'

const WORKTEAM_COMPUTER_ONLY = [
  'pengbao-bot-draft',
  'pengbao-bot-dry-run',
  'pengbao-bot-save',
  'pengbao-conversation-extract',
  'pengbao-knowledge-list',
  'pengbao-knowledge-save',
  'pengbao-knowledge-delete',
  'pengbao-official-templates',
  'pengbao-official-template-install',
  'pengbao-biztask-definitions',
  'pengbao-biztask-status',
  'pengbao-biztask-definition-save',
  'pengbao-biztask-binding',
  'pengbao-biztask-run',
  'pengbao-biztask-approve',
  'pengbao-biztask-retry',
  'pengbao-biztask-cancel',
  'pengbao-biztask-tick',
  'pengbao-biztask-sync'
]

describe('same-account mobile bot RPC allowlist', () => {
  it('keeps all 19 work-team runtime endpoints computer-only', () => {
    expect(WORKTEAM_COMPUTER_ONLY).toHaveLength(19)
    for (const endpoint of WORKTEAM_COMPUTER_ONLY) {
      expect(isMobileBotEndpointAllowed(endpoint), endpoint).toBe(false)
    }
  })

  it('keeps the existing explicit team allowlist and refuses computer families', () => {
    for (const endpoint of [
      'state', 'chat', 'approval-answer', 'create-bot', 'pengbao-works', 'pengbao-work-detail',
      'notices', 'cancel-work', 'resume-work', 'room-todo', 'task-cancel', 'task-note'
    ]) {
      expect(isMobileBotEndpointAllowed(endpoint), endpoint).toBe(true)
    }
    for (const endpoint of [
      'pengbao-account',
      'pengbao-browser-status',
      'bot-template-export',
      'bot-skills-list',
      'phone-pair',
      'workspace-list',
      'computer-use',
      'unknown-endpoint'
    ]) {
      expect(isMobileBotEndpointAllowed(endpoint), endpoint).toBe(false)
    }
  })
})
