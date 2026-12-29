/**
 * Pure parsers and normalizers for ecombus Action Gateway pending actions.
 * Kept free of React so the confirmation card logic stays testable without a
 * browser. Field names accept both the pengbao-data snake_case payloads and the
 * camelCase values crossing the desktop IPC bridge.
 */

export const PENDING_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
export const PREVIEW_ACTION_TOOLS = ['mcp__pengbao_data__preview_action', 'preview_action']
const PENDING_STATUSES = ['pending', 'consuming', 'consumed', 'expired', 'cancelled']
const RISK_LEVELS = ['low', 'medium', 'high']
const SENSITIVE_KEY = /(token|password|passwd|secret|key|cookie|authorization|credential)/i
const MAX_TEXT = 512
const MAX_FIELDS = 60
const MAX_ARRAY_ITEMS = 20

function recordOf(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined
}

export function text(value, max = MAX_TEXT) {
  if (typeof value !== 'string') return undefined
  const cleaned = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()
  if (cleaned === '') return undefined
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned
}

export function normalizePendingId(value) {
  const id = text(value, 64)
  return id !== undefined && PENDING_ID_PATTERN.test(id) ? id : undefined
}

export function normalizeRisk(value) {
  return typeof value === 'string' && RISK_LEVELS.indexOf(value) !== -1 ? value : 'medium'
}

export function normalizeStatus(value, fallback = 'pending') {
  if (value === 'pending_confirmation') return 'pending'
  return typeof value === 'string' && PENDING_STATUSES.indexOf(value) !== -1 ? value : fallback
}

function fieldValue(value) {
  if (typeof value === 'string') return text(value)
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean' || value === null) return value
  if (Array.isArray(value)) {
    const items = []
    for (const item of value.slice(0, MAX_ARRAY_ITEMS)) {
      if (typeof item === 'string') {
        const cleaned = text(item, 200)
        if (cleaned !== undefined) items.push(cleaned)
      } else if (typeof item === 'number' && Number.isFinite(item)) items.push(item)
      else if (typeof item === 'boolean' || item === null) items.push(item)
    }
    return items.length === 0 ? undefined : items
  }
  return undefined
}

export function sanitizeFields(raw) {
  const record = recordOf(raw)
  if (!record) return {}
  const result = {}
  let count = 0
  for (const [rawKey, rawValue] of Object.entries(record)) {
    if (count >= MAX_FIELDS) break
    const key = text(rawKey, 64)
    if (key === undefined || SENSITIVE_KEY.test(key)) continue
    const value = fieldValue(rawValue)
    if (value === undefined || value === null || value === '') continue
    result[key] = value
    count += 1
  }
  return result
}

export function normalizeSummary(raw, fallback) {
  const record = recordOf(raw) ?? {}
  const base = fallback ?? {}
  const action = text(record.action) ?? base.action ?? ''
  const title = text(record.title) ?? base.title ?? action
  const risk = normalizeRisk(record.risk ?? base.risk)
  const readOnly = record.read_only === true || record.readOnly === true
  const description = text(record.description)
  const targetType = text(record.target_type) ?? text(record.targetType)
  const targetRef = text(record.target_ref) ?? text(record.targetRef)
  const shopId = text(record.shop_id) ?? text(record.shopId)
  const status = text(record.status)
  const rawRequiresConfirmation = record.requires_confirmation ?? record.requiresConfirmation
  const rawRequiresApproval = record.requires_approval ?? record.requiresApproval
  return {
    action,
    title,
    ...(description === undefined ? {} : { description }),
    risk,
    readOnly,
    ...(targetType === undefined ? {} : { targetType }),
    ...(targetRef === undefined ? {} : { targetRef }),
    ...(shopId === undefined ? {} : { shopId }),
    ...(status === undefined ? {} : { status }),
    verified: sanitizeFields(record.verified),
    params: sanitizeFields(record.params),
    requiresConfirmation: typeof rawRequiresConfirmation === 'boolean'
      ? rawRequiresConfirmation
      : base.requiresConfirmation === true,
    requiresApproval: typeof rawRequiresApproval === 'boolean'
      ? rawRequiresApproval
      : base.requiresApproval === true
  }
}

/** Normalize a preview, pending or confirm payload into one card model. */
export function normalizePendingAction(payload, defaultStatus = 'pending') {
  const record = recordOf(payload)
  if (!record) return null
  const pendingActionId = normalizePendingId(record.pending_action_id ?? record.pendingActionId)
  if (pendingActionId === undefined) return null
  const action = text(record.action)
  if (action === undefined) return null
  const summaryRecord = recordOf(record.summary)
  if (!summaryRecord && record.status !== 'pending_confirmation') return null
  const risk = normalizeRisk(record.risk ?? (summaryRecord && summaryRecord.risk))
  const title = text(record.title) ?? (summaryRecord && text(summaryRecord.title)) ?? action
  const rawRequiresConfirmation = record.requires_confirmation ?? record.requiresConfirmation
  const rawRequiresApproval = record.requires_approval ?? record.requiresApproval
  const summary = normalizeSummary(summaryRecord, {
    action,
    title,
    risk,
    requiresConfirmation: rawRequiresConfirmation === true,
    requiresApproval: rawRequiresApproval === true
  })
  const requiresConfirmation = typeof rawRequiresConfirmation === 'boolean'
    ? rawRequiresConfirmation
    : summary.requiresConfirmation
  const requiresApproval = typeof rawRequiresApproval === 'boolean'
    ? rawRequiresApproval
    : summary.requiresApproval
  const targetType = text(record.target_type) ?? text(record.targetType) ?? summary.targetType
  const targetRef = text(record.target_ref) ?? text(record.targetRef) ?? summary.targetRef
  const expiresAt = text(record.expires_at) ?? text(record.expiresAt)
  const createdAt = text(record.created_at) ?? text(record.createdAt)
  return {
    pendingActionId,
    action,
    title,
    status: normalizeStatus(record.status, defaultStatus),
    risk,
    ...(targetType === undefined ? {} : { targetType }),
    ...(targetRef === undefined ? {} : { targetRef }),
    summary,
    requiresConfirmation,
    requiresApproval,
    approved: record.approved === true,
    ...(expiresAt === undefined ? {} : { expiresAt }),
    ...(createdAt === undefined ? {} : { createdAt })
  }
}

/** Normalize POST /pending/{id}/confirm (already stripped of confirmation_token). */
export function normalizeConfirmResult(payload) {
  const pending = normalizePendingAction(payload, 'pending')
  if (!pending) return null
  return {
    pendingActionId: pending.pendingActionId,
    action: pending.action,
    title: pending.title,
    risk: pending.risk,
    summary: pending.summary,
    ...(pending.expiresAt === undefined ? {} : { expiresAt: pending.expiresAt }),
    requiresApproval: pending.requiresApproval,
    approved: pending.approved
  }
}

/** Normalize POST /pending/{id}/cancel. */
export function normalizeCancelResult(payload, expectedId) {
  const record = recordOf(payload)
  if (!record || record.status !== 'cancelled') return null
  const returnedId = normalizePendingId(record.pending_action_id ?? record.pendingActionId)
  const pendingActionId = returnedId ?? normalizePendingId(expectedId)
  if (pendingActionId === undefined) return null
  if (expectedId !== undefined && pendingActionId !== expectedId) return null
  return { pendingActionId, status: 'cancelled' }
}

function parsePreviewContent(content) {
  if (!Array.isArray(content)) return null
  for (const block of content) {
    if (!block || block.type !== 'text' || typeof block.text !== 'string') continue
    if (block.text.length > 131072) continue
    let parsed
    try { parsed = JSON.parse(block.text) } catch { continue }
    const record = recordOf(parsed)
    if (!record || record.status !== 'pending_confirmation') continue
    const pending = normalizePendingAction(record)
    if (pending) return pending
  }
  return null
}

/**
 * Extract a pending confirmation payload from a conversation event. Native
 * tool results do not carry the tool name, so the payload must match the
 * preview_action contract strictly.
 */
export function previewActionFromEvent(event) {
  if (!event || typeof event !== 'object') return null
  if (event.type === 'tool/result' && event.surfaceOp === 'append') {
    const message = event.data && event.data.message
    if (!message || message.isError === true) return null
    const callId = message.source && message.source.callId
    if (typeof callId !== 'string' || callId === '') return null
    const pending = parsePreviewContent(message.content)
    if (!pending) return null
    return { id: `call:${callId}`, pending }
  }
  if (event.type === 'tool/ptc-dispatch' || event.type === 'tool/code-dispatch') {
    const data = event.data
    if (!data || data.isError === true) return null
    if (PREVIEW_ACTION_TOOLS.indexOf(data.name) === -1) return null
    if (typeof data.subCallId !== 'string' || data.subCallId === '') return null
    const pending = parsePreviewContent(data.content)
    if (!pending) return null
    return { id: `dispatch:${data.subCallId}`, pending }
  }
  return null
}

/** Resolve the user-visible lifecycle state, honoring local expiry time. */
export function effectiveStatus(status, expiresAt, now = Date.now()) {
  const current = normalizeStatus(status, 'pending')
  if (current !== 'pending') return current
  const expiry = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN
  if (Number.isFinite(expiry) && expiry <= now) return 'expired'
  return 'pending'
}

export function remainingMs(expiresAt, now = Date.now()) {
  if (typeof expiresAt !== 'string') return undefined
  const expiry = Date.parse(expiresAt)
  if (!Number.isFinite(expiry)) return undefined
  return Math.max(0, expiry - now)
}

export function formatCountdown(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return ''
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/** Merge a fresher server pending payload into the card model. */
export function mergePendingAction(previous, next) {
  if (!previous) return next
  if (!next) return previous
  return {
    ...previous,
    ...next,
    summary: next.summary ?? previous.summary,
    title: next.title || previous.title,
    action: next.action || previous.action
  }
}

/** Display rows for verified or requested fields; skips redundant ids. */
export function fieldEntries(fields) {
  const record = recordOf(fields)
  if (!record) return []
  const hasShopName = Object.prototype.hasOwnProperty.call(record, 'shop_name')
  const entries = []
  for (const [key, value] of Object.entries(record)) {
    if (entries.length >= 12) break
    if (SENSITIVE_KEY.test(key)) continue
    if (key === 'shop_id' && hasShopName) continue
    if (value === undefined || value === null || value === '') continue
    entries.push({ key, value })
  }
  return entries
}
