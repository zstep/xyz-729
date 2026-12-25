import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { patchPath } from './patch-path'

async function readPatch(packageName: string): Promise<string> {
  return readFile(patchPath(packageName), 'utf8')
}

describe('provider error classification patches', () => {
  it('distinguishes quota, authentication, and forbidden failures', async () => {
    const deepseekPatch = await readPatch('@deepseek-ai/dsh-llm-deepseek')
    const piAiPatch = await readPatch('@deepseek-ai/dsh-llm-pi-ai')

    expect(deepseekPatch).toContain('+\telse if (status === 401 || type === "authentication_error") code = "AUTH";')
    expect(deepseekPatch).toContain(
      '+\telse if (status === 403 || type === "permission_error") code = "FORBIDDEN";'
    )
    expect(deepseekPatch.indexOf('isQuotaExceededError(detail)')).toBeLessThan(
      deepseekPatch.lastIndexOf('status === 401')
    )
    expect(piAiPatch).toContain(
      '+\tif (/\\b401\\b/.test(statusSource)) return "AUTH";'
    )
    expect(piAiPatch).toContain(
      '+\tif (/\\b403\\b/.test(statusSource)) return "FORBIDDEN";'
    )
    expect(piAiPatch.indexOf('isQuotaExceededError(message)')).toBeLessThan(
      piAiPatch.lastIndexOf('\\b401\\b')
    )
  })

  it('surfaces quota and forbidden failures in both client surfaces', async () => {
    // Upstream moved failure display out of dsh-client-runtime (deleted in
    // 0.1.2-alpha.1) into the chat and trajectory surfaces, and made the copy
    // i18n-driven. The desktop customization follows that shape rather than
    // reinstating hardcoded English.
    for (const [packageName, prefix] of [
      ['@deepseek-ai/dsh-client-ui-chat', 'message'],
      ['@deepseek-ai/dsh-client-ui-trajectory', 'details']
    ] as const) {
      const patch = await readPatch(packageName)

      expect(patch).toContain(`"${prefix}.failure.quota"`)
      expect(patch).toContain(`"${prefix}.failure.forbidden"`)
      expect(patch).toContain('账户额度或余额不足')
      expect(patch).toContain('模型服务商拒绝了本次请求')
      expect(patch).toContain(
        "Your account has insufficient quota or balance. Add credits or check your provider's usage limits."
      )
      expect(patch).toContain(
        'The model provider denied this request. Check your account permissions, region, or model access.'
      )
    }
  })

  it('shows structured upstream details beside generic auth and forbidden copy', async () => {
    type Translate = (key: string) => string
    type FailureMessage = (message: string, code: string, t: Translate) => string
    type RequestErrorMessage = (request: { error: string; errorCode: string }, t: Translate) => string

    async function loadHelpers(packageName: string, nextMarker: string): Promise<string> {
      const source = await readFile(`node_modules/${packageName}/lib/client.js`, 'utf8')
      const start = source.indexOf('function providerFailureDetail')
      const end = source.indexOf(nextMarker, start)
      expect(start).toBeGreaterThanOrEqual(0)
      expect(end).toBeGreaterThan(start)
      return source.slice(start, end)
    }

    const fallbackForbidden = '模型服务商拒绝了本次请求，请检查账号权限、地区限制或模型开通情况。'
    const quotaMessage =
      '403: {"message":"Pengbao model service returned HTTP 403: insufficient_user_quota: 预扣费额度失败, 用户剩余额度: ＄0.052282, 需要预扣费额度: ＄0.231898","type":"upstream_error","upstream_status":403}'
    const genericMessage = '403: {"message":"Pengbao model service returned HTTP 403","type":"upstream_error","upstream_status":403}'
    const authMessage =
      '401: {"message":"Pengbao model service returned HTTP 401: invalid_api_key","type":"upstream_error","upstream_status":401}'

    const chatMessage = new Function(
      `${await loadHelpers('@deepseek-ai/dsh-client-ui-chat', 'function retryIcon')}; return failureMessage`
    )() as FailureMessage
    const chatCall = (message: string, code: string) => chatMessage(message, code, () => fallbackForbidden)
    expect(chatCall(quotaMessage, 'FORBIDDEN')).toContain(fallbackForbidden)
    expect(chatCall(quotaMessage, 'FORBIDDEN')).toContain('insufficient_user_quota')
    expect(chatCall(quotaMessage, 'FORBIDDEN')).toContain('预扣费额度失败')
    expect(chatCall(genericMessage, 'FORBIDDEN')).toBe(fallbackForbidden)
    expect(chatCall(authMessage, 'AUTH')).toContain('invalid_api_key')

    const trajectoryMessage = new Function(
      `${await loadHelpers('@deepseek-ai/dsh-client-ui-trajectory', 'function TokenRows')}; return requestErrorMessage`
    )() as RequestErrorMessage
    const trajectoryCall = (message: string, code: string) =>
      trajectoryMessage({ error: message, errorCode: code }, () => fallbackForbidden)
    expect(trajectoryCall(quotaMessage, 'FORBIDDEN')).toContain('insufficient_user_quota')
    expect(trajectoryCall(genericMessage, 'FORBIDDEN')).toBe(fallbackForbidden)
    expect(trajectoryCall(authMessage, 'AUTH')).toContain('invalid_api_key')

    for (const packageName of ['@deepseek-ai/dsh-client-ui-chat', '@deepseek-ai/dsh-client-ui-trajectory']) {
      const patch = await readPatch(packageName)
      expect(patch).toContain('function providerFailureDetail(message)')
      expect(patch).toContain('failureWithDetail(t(`')
    }
  })

  it('recovers a provider terminal message that omits its content array', async () => {
    // rc.4 ships the recovery in the package. The desktop patch only splits 401 and 403.
    const source = await readFile(
      'node_modules/@deepseek-ai/dsh-llm-pi-ai/lib/index.js',
      'utf8'
    )
    const helper = source.match(
      /function completeTerminalMessage\(message, completed\) \{[\s\S]*?\n\}/
    )?.[0]

    expect(helper).toBeDefined()
    const completeTerminalMessage = new Function(
      `${helper}; return completeTerminalMessage`
    )() as (
      message: Record<string, unknown>,
      completed: Map<number, Record<string, unknown>>
    ) => Record<string, unknown>
    const completed = new Map([
      [1, { type: 'text', text: 'second' }],
      [0, { type: 'reasoning', text: 'first' }]
    ])
    const malformed = { model: 'custom-model', stopReason: 'stop' }

    expect(completeTerminalMessage(malformed, completed)).toEqual({
      ...malformed,
      content: [
        { type: 'reasoning', text: 'first' },
        { type: 'text', text: 'second' }
      ]
    })
    const valid = { ...malformed, content: [] }
    expect(completeTerminalMessage(valid, completed)).toBe(valid)
    expect(source).toContain('const message = completeTerminalMessage(event.message, completed);')
    expect(source).toContain('replayState: toPiReplayState(message, requestedModel, prefixDigest)')
  })
})
