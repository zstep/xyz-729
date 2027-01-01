import { realpath } from 'node:fs/promises'
import path from 'node:path'

type JsonObject = Record<string, unknown>

export interface MobileFileError {
  code: string
  message: string
}

export interface AttachmentRequestResult {
  sessionId: string
  attachmentId: string
  request: JsonObject
  declaredBytes?: number
}

export interface WorkspaceFileRequestResult {
  sessionId: string
  path: string
  offset: number
  length: number
}

export interface MobileFileRoots {
  sessionRoot?: string
  attachmentsRoot?: string
}

export type ValidatedMobilePath =
  | { ok: true, path: string, roots: string[] }
  | { ok: false, error: MobileFileError }

export type DecodedMobileBytes =
  | { ok: true, data: string, bytes: number }
  | { ok: false, error: MobileFileError }

export type HostRpcResponse =
  | { ok: true, body: JsonObject }
  | { ok: false, error: MobileFileError }

/** Mobile relays drop a connection for a JSON frame over 1 MiB. */
export const MAX_MOBILE_FRAME_BYTES = 1024 * 1024
/** Matches the phone's own per-file cap (`maxPengbaoFileBytes`). */
export const MAX_MOBILE_FILE_BYTES = 64 * 1024 * 1024
/**
 * A base64 window or image stays well under the 1 MiB relay frame after the
 * JSON envelope, even with a long Windows path and attachment metadata.
 */
export const MAX_MOBILE_WINDOW_BYTES = 640 * 1024
export const MAX_MOBILE_ATTACHMENT_BYTES = 640 * 1024

const MAX_PATH_LENGTH = 4096
const MAX_REPORTED_PATH_LENGTH = 8192
const MAX_ATTACHMENT_ID_LENGTH = 200
const MAX_ATTACHMENT_TEXT_LENGTH = 255
const SESSION_ID = /^[a-zA-Z0-9._:-]{1,160}$/u
const ATTACHMENT_ID = /^[a-zA-Z0-9:_.-]{1,200}$/u
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u
const ATTACHMENT_KEYS = new Set(['attachmentId', 'mediaType', 'bytes', 'width', 'height', 'name', 'originalDimensions'])
const REQUEST_KEYS = new Set(['sessionId', 'attachment', 'attachmentId'])

const HOST_FAILED: MobileFileError = { code: 'HOST_ERROR', message: 'Desktop request failed' }
const PATH_DENIED: MobileFileError = { code: 'workspace-file/not-allowed', message: 'This path is not available to the phone' }

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Uint8Array)
}

function isSessionId(value: unknown): value is string {
  return typeof value === 'string' && SESSION_ID.test(value)
}

function isAttachmentId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_ATTACHMENT_ID_LENGTH && ATTACHMENT_ID.test(value)
}

function isCount(value: unknown, min: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min
}

function isText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= limit && !CONTROL.test(value)
}

function isOptionalText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.length <= limit && !CONTROL.test(value)
}

export function mobileTooLargeError(limit: number): MobileFileError {
  return { code: 'workspace-file/too-large', message: `File exceeds the ${limit} byte mobile relay limit` }
}

export function mobilePathDenied(message = 'This path is not available to the phone'): MobileFileError {
  return { code: PATH_DENIED.code, message }
}

function validAttachment(value: unknown): { attachment: JsonObject, attachmentId: string, declaredBytes?: number } | undefined {
  if (!isObject(value) || !Object.keys(value).every(key => ATTACHMENT_KEYS.has(key))) return undefined
  if (!isAttachmentId(value.attachmentId)) return undefined
  const attachmentId = value.attachmentId
  const attachment: JsonObject = { attachmentId }
  if (Object.hasOwn(value, 'mediaType')) {
    if (!isText(value.mediaType, 100)) return undefined
    attachment.mediaType = value.mediaType
  }
  if (Object.hasOwn(value, 'bytes')) {
    if (!isCount(value.bytes, 0)) return undefined
    attachment.bytes = value.bytes
  }
  for (const key of ['width', 'height'] as const) {
    if (!Object.hasOwn(value, key)) continue
    if (!isCount(value[key], 0)) return undefined
    attachment[key] = value[key]
  }
  if (Object.hasOwn(value, 'name')) {
    if (!isOptionalText(value.name, MAX_ATTACHMENT_TEXT_LENGTH)) return undefined
    attachment.name = value.name
  }
  if (Object.hasOwn(value, 'originalDimensions')) {
    const dimensions = value.originalDimensions
    if (!isObject(dimensions) || !Object.keys(dimensions).every(key => key === 'width' || key === 'height') ||
      !isCount(dimensions.width, 1) || !isCount(dimensions.height, 1)) return undefined
    attachment.originalDimensions = { width: dimensions.width, height: dimensions.height }
  }
  return {
    attachment,
    attachmentId,
    ...(typeof attachment.bytes === 'number' ? { declaredBytes: attachment.bytes } : {})
  }
}

/**
 * Validate the `session/attachment` wire request. The phone first sends the
 * full durable reference and falls back to a bare id for legacy Hosts; both
 * shapes stay inside the same allowlist so a malformed request never reaches
 * the Host (which treats sessionId as a permission scope only).
 */
export function parseAttachmentRequest(args: JsonObject): AttachmentRequestResult | undefined {
  if (!Object.keys(args).every(key => key === 'request') || !isObject(args.request)) return undefined
  const request = args.request
  if (!Object.keys(request).every(key => REQUEST_KEYS.has(key))) return undefined
  if (!isSessionId(request.sessionId)) return undefined
  const hasAttachment = Object.hasOwn(request, 'attachment')
  const hasLegacyId = Object.hasOwn(request, 'attachmentId')
  if (hasAttachment === hasLegacyId) return undefined
  if (hasAttachment) {
    const attachment = validAttachment(request.attachment)
    if (attachment === undefined) return undefined
    return {
      sessionId: request.sessionId,
      attachmentId: attachment.attachmentId,
      request: { sessionId: request.sessionId, attachment: attachment.attachment },
      ...(attachment.declaredBytes === undefined ? {} : { declaredBytes: attachment.declaredBytes })
    }
  }
  if (!isAttachmentId(request.attachmentId)) return undefined
  return {
    sessionId: request.sessionId,
    attachmentId: request.attachmentId,
    request: { sessionId: request.sessionId, attachmentId: request.attachmentId }
  }
}

function parseRange(value: unknown): { offset: number, length: number } | undefined {
  if (!isObject(value)) return undefined
  if (!Object.keys(value).every(key => key === 'offset' || key === 'length')) return undefined
  const offset = Object.hasOwn(value, 'offset') ? value.offset : 0
  const length = Object.hasOwn(value, 'length') ? value.length : MAX_MOBILE_WINDOW_BYTES
  if (!isCount(offset, 0) || !isCount(length, 1)) return undefined
  if (offset + length > Number.MAX_SAFE_INTEGER) return undefined
  return { offset, length }
}

/** Validate `workspaceFiles/stat` and `workspaceFiles/readBytes` arguments. */
export function parseWorkspaceFileRequest(
  method: 'workspaceFiles/stat' | 'workspaceFiles/readBytes',
  args: JsonObject
): WorkspaceFileRequestResult | undefined {
  if (method === 'workspaceFiles/stat') {
    if (!Object.keys(args).every(key => key === 'workspaceFileScopeId' || key === 'path')) return undefined
    if (Object.keys(args).length !== 2) return undefined
  } else if (!Object.keys(args).every(key => key === 'workspaceFileScopeId' || key === 'path' || key === 'options')) {
    return undefined
  }
  if (!isSessionId(args.workspaceFileScopeId) || typeof args.path !== 'string' || args.path.length === 0) return undefined
  if (method === 'workspaceFiles/stat') return { sessionId: args.workspaceFileScopeId, path: args.path, offset: 0, length: 0 }
  if (!Object.hasOwn(args, 'options')) {
    return { sessionId: args.workspaceFileScopeId, path: args.path, offset: 0, length: MAX_MOBILE_WINDOW_BYTES }
  }
  if (!isObject(args.options) || !Object.keys(args.options).every(key => key === 'range')) return undefined
  if (!Object.hasOwn(args.options, 'range')) {
    return { sessionId: args.workspaceFileScopeId, path: args.path, offset: 0, length: MAX_MOBILE_WINDOW_BYTES }
  }
  const range = parseRange(args.options.range)
  if (range === undefined) return undefined
  return { sessionId: args.workspaceFileScopeId, path: args.path, offset: range.offset, length: range.length }
}

export function isAbsoluteMobilePath(value: string): boolean {
  return path.isAbsolute(value)
}

function isInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target)
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative)
}

export function pathWithinRoot(root: string, target: string): boolean {
  return isInsideRoot(path.resolve(root), path.resolve(target))
}

/**
 * Normalize a phone-supplied path and confine it to the Session workspace or
 * the attachment store. Traversal segments, NUL/control characters, foreign
 * platform path syntax and sibling workspaces are refused before any Host call.
 */
export function validateMobileFilePath(raw: string, roots: MobileFileRoots): ValidatedMobilePath {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_PATH_LENGTH || CONTROL.test(raw)) {
    return { ok: false, error: mobilePathDenied('Invalid file path') }
  }
  if (raw.split(/[\\/]+/u).some(segment => segment === '..')) {
    return { ok: false, error: mobilePathDenied('Path traversal is not allowed') }
  }
  const foreignWindows = process.platform !== 'win32' && (raw.includes('\\') || /^[A-Za-z]:/u.test(raw))
  if (foreignWindows) return { ok: false, error: mobilePathDenied('Invalid file path') }
  const resolvedRoots = [
    ...(roots.sessionRoot === undefined ? [] : [path.resolve(roots.sessionRoot)]),
    ...(roots.attachmentsRoot === undefined ? [] : [path.resolve(roots.attachmentsRoot)])
  ]
  if (resolvedRoots.length === 0) return { ok: false, error: mobilePathDenied('No accessible workspace') }
  let target: string
  if (path.isAbsolute(raw)) {
    target = path.resolve(raw)
  } else {
    if (roots.sessionRoot === undefined) return { ok: false, error: mobilePathDenied('Session workspace is unavailable') }
    target = path.resolve(roots.sessionRoot, raw)
  }
  const matching = resolvedRoots.filter(root => isInsideRoot(root, target))
  if (matching.length === 0) return { ok: false, error: mobilePathDenied() }
  return { ok: true, path: target, roots: matching }
}

/**
 * Verify the Host's resolved absolute path stayed inside the roots the request
 * matched. This catches symlinks inside the workspace that point outside it.
 */
export async function reportedPathAllowed(roots: string[], reported: string): Promise<boolean> {
  if (typeof reported !== 'string' || reported.length === 0 || reported.length > MAX_REPORTED_PATH_LENGTH ||
    CONTROL.test(reported) || !path.isAbsolute(reported)) return false
  const target = path.resolve(reported)
  for (const root of roots) {
    if (isInsideRoot(path.resolve(root), target)) return true
    const resolved = await realpath(root).then(value => path.resolve(value), () => undefined)
    if (resolved !== undefined && isInsideRoot(resolved, target)) return true
  }
  return false
}

function base64Limit(bytes: number): number {
  return Math.ceil(bytes / 3) * 4
}

/** Accept Host byte payloads in JSON base64, Uint8Array or test-double array form. */
export function decodeMobileBytes(value: unknown, maxBytes: number): DecodedMobileBytes {
  if (value instanceof Uint8Array) {
    if (value.byteLength > maxBytes) return { ok: false, error: mobileTooLargeError(maxBytes) }
    return { ok: true, data: Buffer.from(value).toString('base64'), bytes: value.byteLength }
  }
  if (Array.isArray(value)) {
    if (value.length > maxBytes) return { ok: false, error: mobileTooLargeError(maxBytes) }
    const bytes = Buffer.alloc(value.length)
    for (let index = 0; index < value.length; index++) {
      const byte: unknown = value[index]
      if (typeof byte !== 'number' || !Number.isSafeInteger(byte) || byte < 0 || byte > 255) {
        return { ok: false, error: HOST_FAILED }
      }
      bytes[index] = byte
    }
    return { ok: true, data: bytes.toString('base64'), bytes: bytes.byteLength }
  }
  if (typeof value !== 'string') return { ok: false, error: HOST_FAILED }
  if (value.length > base64Limit(maxBytes)) return { ok: false, error: mobileTooLargeError(maxBytes) }
  if (!BASE64.test(value)) return { ok: false, error: HOST_FAILED }
  const bytes = Buffer.from(value, 'base64').byteLength
  if (bytes > maxBytes) return { ok: false, error: mobileTooLargeError(maxBytes) }
  return { ok: true, data: value, bytes }
}

function hasChild(parent: unknown, key: string | number): boolean {
  if (Array.isArray(parent)) {
    return typeof key === 'number' && Number.isSafeInteger(key) && key >= 0 && key < parent.length
  }
  return isObject(parent) && typeof key === 'string' && Object.hasOwn(parent, key)
}

function childValue(parent: unknown, key: string | number): unknown {
  if (Array.isArray(parent)) return typeof key === 'number' ? parent[key] : undefined
  if (isObject(parent) && typeof key === 'string') return parent[key]
  return undefined
}

function setChildValue(parent: unknown, key: string | number, value: unknown): boolean {
  if (Array.isArray(parent)) {
    if (typeof key !== 'number' || !Number.isSafeInteger(key) || key < 0 || key >= parent.length) return false
    parent[key] = value
    return true
  }
  if (isObject(parent) && typeof key === 'string' && Object.hasOwn(parent, key)) {
    parent[key] = value
    return true
  }
  return false
}

/**
 * Read a Host RPC answer. `workspaceFiles/readBytes` comes back as
 * `multipart/form-data` from a local Host (byte attachments with a `metadata`
 * envelope); the phone expects the same bytes as JSON base64, so multipart
 * results are decoded here and only bounded byte parts are accepted.
 */
export async function readHostRpcResponse(
  response: Response,
  rpcId: unknown,
  maxBinaryBytes: number
): Promise<HostRpcResponse> {
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined)
    return { ok: false, error: HOST_FAILED }
  }
  const contentType = response.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
  let envelope: unknown
  if (contentType === 'multipart/form-data') {
    let form: FormData
    try {
      form = await response.formData()
    } catch {
      return { ok: false, error: HOST_FAILED }
    }
    const metadata = form.get('metadata')
    if (typeof metadata !== 'string') return { ok: false, error: HOST_FAILED }
    let parsed: unknown
    try {
      parsed = JSON.parse(metadata)
    } catch {
      return { ok: false, error: HOST_FAILED }
    }
    if (!isObject(parsed) || parsed.type !== 'server-response' || parsed.rpcId !== rpcId ||
      !isObject(parsed.result) || parsed.result.ok !== true || !Array.isArray(parsed.attachments) ||
      parsed.attachments.length === 0 || parsed.attachments.length > 8) {
      return { ok: false, error: HOST_FAILED }
    }
    const result = parsed.result
    const root: { value: unknown } = { value: result.value }
    for (const attachment of parsed.attachments) {
      if (!isObject(attachment) || attachment.codec !== 'bytes' || typeof attachment.part !== 'string' ||
        !Array.isArray(attachment.path) || attachment.path.length === 0) {
        return { ok: false, error: HOST_FAILED }
      }
      const part = form.get(attachment.part)
      if (part === null || typeof part === 'string' || typeof part.arrayBuffer !== 'function') {
        return { ok: false, error: HOST_FAILED }
      }
      let bytes: Uint8Array
      try {
        bytes = new Uint8Array(await part.arrayBuffer())
      } catch {
        return { ok: false, error: HOST_FAILED }
      }
      if (bytes.byteLength > maxBinaryBytes) return { ok: false, error: mobileTooLargeError(maxBinaryBytes) }
      let parent: unknown = root
      let key: string | number = 'value'
      for (const segment of attachment.path) {
        if (typeof segment !== 'string' && typeof segment !== 'number') return { ok: false, error: HOST_FAILED }
        if (!hasChild(parent, key)) return { ok: false, error: HOST_FAILED }
        const value = childValue(parent, key)
        if (!isObject(value) && !Array.isArray(value)) return { ok: false, error: HOST_FAILED }
        parent = value
        key = segment
      }
      if (!hasChild(parent, key) || childValue(parent, key) !== null || !setChildValue(parent, key, bytes)) {
        return { ok: false, error: HOST_FAILED }
      }
    }
    envelope = { ...parsed, result: { ...result, value: root.value } }
  } else {
    try {
      envelope = await response.json()
    } catch {
      return { ok: false, error: HOST_FAILED }
    }
  }
  if (!isObject(envelope) || envelope.type !== 'server-response' || envelope.rpcId !== rpcId || !isObject(envelope.result)) {
    return { ok: false, error: HOST_FAILED }
  }
  return { ok: true, body: envelope }
}
