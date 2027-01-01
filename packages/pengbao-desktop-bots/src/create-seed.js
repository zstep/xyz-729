// One-time create seed helpers for the normal-conversation "save as Bot" flow.
// Seeds carry only text the user explicitly selected (never a whole session,
// files, attachments or credentials) and live in memory until the create
// studio mounts or the user cancels/leaves Bot mode.

export const MAX_CREATE_SEED_SENTENCE = 600
export const MAX_CREATE_SEED_SELECTIONS = 20
export const MAX_CREATE_SEED_SELECTION_TEXT = 4000
export const MAX_CREATE_SEED_TOTAL = 20000

const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function clip(value, max) {
  const chars = [...String(value ?? '')]
  return chars.length > max ? chars.slice(0, max).join('') : chars.join('')
}

function textLength(value) {
  return [...value].length
}

function cleanOptionalString(value, max) {
  if (typeof value !== 'string') return undefined
  const text = value.replace(CONTROL_CHARS, '').trim()
  if (text === '') return undefined
  return clip(text, max)
}

/**
 * Validate and strip a create seed down to the explicit contract fields.
 * Unknown properties (attachments, files, credentials, raw history) are dropped.
 * Returns null when the seed has neither valid selected excerpts nor a sentence,
 * or when an explicit selection exceeds the server contract limits.
 *
 * @param {unknown} input
 * @returns {{ sessionId?: string, name?: string, sentence?: string, selections: Array<{ id?: string, messageId?: string, role?: string, text: string }> } | null}
 */
export function normalizeCreateSeed(input) {
  if (!isPlainObject(input)) return null
  const rawSelections = Array.isArray(input.selections) ? input.selections : []
  if (rawSelections.length > MAX_CREATE_SEED_SELECTIONS) return null
  const selections = []
  let total = 0
  for (const entry of rawSelections) {
    if (!isPlainObject(entry) || typeof entry.text !== 'string') return null
    const text = entry.text.replace(CONTROL_CHARS, '').trim()
    if (text === '') return null
    const length = textLength(text)
    if (length > MAX_CREATE_SEED_SELECTION_TEXT) return null
    total += length
    if (total > MAX_CREATE_SEED_TOTAL) return null
    const selection = { text }
    const id = cleanOptionalString(entry.id, 200)
    const messageId = cleanOptionalString(entry.messageId, 200)
    const role = cleanOptionalString(entry.role, 32)
    if (id !== undefined) selection.id = id
    if (messageId !== undefined) selection.messageId = messageId
    if (role !== undefined) selection.role = role
    selections.push(selection)
  }
  const sentence = cleanOptionalString(input.sentence, MAX_CREATE_SEED_SENTENCE)
  if (selections.length === 0 && sentence === undefined) return null
  const seed = { selections }
  const sessionId = cleanOptionalString(input.sessionId, 256)
  const name = cleanOptionalString(input.name, 80)
  if (sessionId !== undefined) seed.sessionId = sessionId
  if (name !== undefined) seed.name = name
  if (sentence !== undefined) seed.sentence = sentence
  return seed
}

/** Copy a seed so callers cannot mutate the shell-owned snapshot. */
export function cloneCreateSeed(seed) {
  if (!isPlainObject(seed)) return null
  return {
    ...seed,
    selections: Array.isArray(seed.selections)
      ? seed.selections.map(item => ({ ...item }))
      : []
  }
}

const REDACTIONS = [
  // Private keys and bearer/API credentials before shorter patterns swallow parts.
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gu, '[私钥已脱敏]'],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gu, 'Bearer [凭据已脱敏]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/gu, '[令牌已脱敏]'],
  [/\b(?:pbk_|sk-|ghp_|gho_|github_pat_|xox[baprs]-|AKIA)[A-Za-z0-9_-]{8,}\b/gu, '[密钥已脱敏]'],
  [/\b(password|passwd|pwd|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*[:=]\s*[^\s,;]+/giu, '$1=[凭据已脱敏]'],
  [/https?:\/\/[^\s]*[?&](?:token|key|secret|sig|sign|signature|auth|code|password)=[^\s]*/giu, '[链接凭据已脱敏]'],
  [/https?:\/\/[^/\s:@]+:[^/\s@]+@[^\s]+/giu, '[链接凭据已脱敏]'],
  // Personal identifiers.
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/gu, '[邮箱已脱敏]'],
  [/(?<![0-9A-Za-z])(?:\+?86[-\s]?)?1[3-9]\d{9}(?![0-9A-Za-z])/gu, '[手机号已脱敏]'],
  [/(?<![0-9A-Za-z])\d{17}[\dXx](?![0-9A-Za-z])/gu, '[证件号已脱敏]'],
  [/(?<![0-9A-Za-z])(?:\d[ -]?){16,19}(?![0-9A-Za-z])/gu, '[号码已脱敏]'],
  // Local paths.
  [/(?<![A-Za-z0-9])(?:[A-Za-z]:\\|\/(?:Users|home|private|var|tmp|opt)\/)[^\s"'`<>|]+/gu, '[本机路径已脱敏]'],
  // Long opaque tokens.
  [/(?<![A-Za-z0-9])[A-Fa-f0-9]{32,}(?![A-Za-z0-9])/gu, '[密钥已脱敏]'],
  [/(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{40,}(?![A-Za-z0-9_-])/gu, '[令牌已脱敏]']
]

/**
 * Mask common credentials, personal identifiers and local paths in a selected
 * excerpt. The result is always a plain string the user can edit further.
 *
 * @param {string} value
 * @returns {string}
 */
export function redactSensitiveText(value) {
  if (typeof value !== 'string') return ''
  let text = value.replace(CONTROL_CHARS, '')
  for (const [pattern, replacement] of REDACTIONS) {
    text = text.replace(pattern, replacement)
  }
  return text
}
