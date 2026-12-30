import { createHash, randomUUID } from 'node:crypto'
import { chmod, lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, resolve } from 'node:path'
import type { PengbaoKnowledgeClient } from './knowledge'
import type {
  TaskArtifact,
  TaskArtifactAttachment,
  TaskArtifactGroup,
  TaskArtifactKind,
  TaskArtifactPreview,
  TaskArtifactShareGrant,
  TaskArtifactSummary,
  TaskArtifactSyncState,
  TaskArtifactVisibility,
  TaskArtifactsResponse
} from '../../shared/knowledge'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const MAX_LOCAL_BYTES = 50 * 1024 * 1024
const MAX_PREVIEW_BYTES = 20 * 1024 * 1024
const MAX_SESSIONS = 20
const MAX_PAGE_MESSAGES = 100
const MAX_LEDGER_ARTIFACTS = 500
const MAX_SHARES = 20
const MAX_TEXT_PREVIEW = 2 * 1024 * 1024
const MAX_AUTO_ATTEMPTS = 12
const RETRY_BASE_MS = 5_000
const RETRY_MAX_MS = 5 * 60_000
const TICK_INTERVAL_MS = 30_000

const VISIBILITIES = new Set<TaskArtifactVisibility>(['private', 'shared', 'public'])
const SHARE_TYPES = new Set(['user', 'team', 'organization', 'link'])
const EXCLUDED_DIRECTORIES = new Set(['node_modules', '.git', '.pnpm', '.venv', '__pycache__'])

interface ExtensionInfo {
  kind: TaskArtifactKind
  resourceType: string
  mime: string
}

const EXTENSION_INFO: Record<string, ExtensionInfo> = {
  '.html': { kind: 'html', resourceType: 'webpage', mime: 'text/html' },
  '.htm': { kind: 'html', resourceType: 'webpage', mime: 'text/html' },
  '.png': { kind: 'image', resourceType: 'image', mime: 'image/png' },
  '.jpg': { kind: 'image', resourceType: 'image', mime: 'image/jpeg' },
  '.jpeg': { kind: 'image', resourceType: 'image', mime: 'image/jpeg' },
  '.gif': { kind: 'image', resourceType: 'image', mime: 'image/gif' },
  '.webp': { kind: 'image', resourceType: 'image', mime: 'image/webp' },
  '.bmp': { kind: 'image', resourceType: 'image', mime: 'image/bmp' },
  '.avif': { kind: 'image', resourceType: 'image', mime: 'image/avif' },
  '.svg': { kind: 'image', resourceType: 'image', mime: 'image/svg+xml' },
  '.pdf': { kind: 'pdf', resourceType: 'document', mime: 'application/pdf' },
  '.doc': { kind: 'report', resourceType: 'document', mime: 'application/msword' },
  '.docx': { kind: 'report', resourceType: 'document', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  '.xls': { kind: 'report', resourceType: 'document', mime: 'application/vnd.ms-excel' },
  '.xlsx': { kind: 'report', resourceType: 'document', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  '.ppt': { kind: 'report', resourceType: 'document', mime: 'application/vnd.ms-powerpoint' },
  '.pptx': { kind: 'report', resourceType: 'document', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  '.rtf': { kind: 'report', resourceType: 'document', mime: 'application/rtf' },
  '.odt': { kind: 'report', resourceType: 'document', mime: 'application/vnd.oasis.opendocument.text' },
  '.ods': { kind: 'report', resourceType: 'document', mime: 'application/vnd.oasis.opendocument.spreadsheet' },
  '.odp': { kind: 'report', resourceType: 'document', mime: 'application/vnd.oasis.opendocument.presentation' },
  '.md': { kind: 'document', resourceType: 'document', mime: 'text/markdown' },
  '.markdown': { kind: 'document', resourceType: 'document', mime: 'text/markdown' },
  '.txt': { kind: 'document', resourceType: 'document', mime: 'text/plain' },
  '.csv': { kind: 'report', resourceType: 'document', mime: 'text/csv' },
  '.tsv': { kind: 'report', resourceType: 'document', mime: 'text/tab-separated-values' },
  '.json': { kind: 'file', resourceType: 'document', mime: 'application/json' }
}

const TEXT_PREVIEW_TYPES = /^(?:text\/|application\/(?:json|xml|javascript))/iu

export function classifyArtifact(filename: string): { info: ExtensionInfo | undefined, ext: string } {
  const ext = extname(filename || '').toLowerCase()
  return { info: EXTENSION_INFO[ext], ext }
}

export function isArtifactPath(filePath: string): boolean {
  return classifyArtifact(filePath).info !== undefined
}

export function isModelLikeValue(value: unknown): boolean {
  if (typeof value !== 'string' || value.trim() === '') return false
  return /(?:^|[^a-z0-9])(?:semantic|voice|audio)[ _.-]?models?(?:$|[^a-z0-9])|semanticModel|voiceModel|audioModel/iu.test(value)
}

export function isModelLikeItem(item: Record<string, unknown> | null | undefined): boolean {
  if (!item || typeof item !== 'object') return false
  const metadata = item.metadata && typeof item.metadata === 'object' && !Array.isArray(item.metadata)
    ? item.metadata as Record<string, unknown>
    : {}
  const values: unknown[] = [
    item.resource_type,
    item.citation_type,
    item.source_ref,
    metadata.asset_kind,
    metadata.kind,
    metadata.type,
    metadata.model_type,
    metadata.source_type
  ]
  return values.some(isModelLikeValue)
}

function hasExcludedDirectory(filePath: string): boolean {
  return filePath.split(/[\\/]+/u).some(part => EXCLUDED_DIRECTORIES.has(part))
}

function resolveArtifactPath(candidate: string, cwd: string | undefined): string | undefined {
  if (typeof candidate !== 'string') return undefined
  const trimmed = candidate.trim().replace(/^["'`<]+|["'`>]+$/gu, '')
  if (trimmed === '' || trimmed.length > 2048 || /[\u0000-\u001f\u007f]/u.test(trimmed)) return undefined
  if (/^(?:https?:|data:|blob:|file:\/\/)/iu.test(trimmed)) return undefined
  if (!isArtifactPath(trimmed)) return undefined
  if (isAbsolute(trimmed)) return resolve(trimmed)
  if (cwd === undefined || cwd === '') return undefined
  if (/^[A-Za-z]:[\\/]/u.test(trimmed)) return resolve(trimmed)
  return resolve(cwd, trimmed)
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

function parseArguments(raw: unknown): Record<string, unknown> | undefined {
  if (typeof raw === 'string') {
    const text = raw.trim()
    if (text === '' || text.length > 200_000) return undefined
    try { return asRecord(JSON.parse(text)) } catch { return undefined }
  }
  return asRecord(raw)
}

function eventTimeMs(event: Record<string, unknown>): number | undefined {
  const value = event.time
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return undefined
}

function pathStringsInValue(value: unknown, keyHint: string, depth = 0): string[] {
  if (depth > 5) return []
  if (typeof value === 'string') {
    if (!isArtifactPath(value)) return []
    const lowerKey = keyHint.toLowerCase()
    const looksPathKey = /(?:path|file|output|target|artifact|asset|deliverable|document)/u.test(lowerKey)
    if (looksPathKey || /^(?:[./]|[A-Za-z]:[\\/])/u.test(value.trim())) return [value]
    return []
  }
  if (Array.isArray(value)) return value.slice(0, 80).flatMap(entry => pathStringsInValue(entry, keyHint, depth + 1))
  const record = asRecord(value)
  if (record === undefined) return []
  const out: string[] = []
  for (const [key, entry] of Object.entries(record).slice(0, 120)) {
    if (key.length > 64) continue
    if (typeof entry === 'string' && isArtifactPath(entry)) {
      const lowerKey = key.toLowerCase()
      if (/(?:path|file|output|target|artifact|asset|deliverable|document)/u.test(lowerKey)) out.push(entry)
    } else if (entry !== null && typeof entry === 'object') {
      out.push(...pathStringsInValue(entry, key, depth + 1))
    }
  }
  return out
}

function regexPathsInText(text: string): string[] {
  const out: string[] = []
  const pattern = /(?:[A-Za-z]:[\\/]|\/|\.{1,2}[\\/])?[^\s"'`<>|*?\n]+?\.(?:html?|pdf|png|jpe?g|gif|webp|bmp|avif|svg|docx?|pptx?|xlsx?|csv|tsv|md|markdown|txt|rtf|odt|ods|odp)\b/giu
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (out.length >= 40) break
    const candidate = match[0].trim()
    if (candidate.length > 4 && candidate.length <= 1024) out.push(candidate)
  }
  return out
}

function resultTexts(data: Record<string, unknown>): string[] {
  const out: string[] = []
  const message = asRecord(data.message)
  const content = Array.isArray(data.content) ? data.content : Array.isArray(message?.content) ? message.content : []
  for (const block of content) {
    const record = asRecord(block)
    if (record === undefined) continue
    if (record.type === 'text' && typeof record.text === 'string') out.push(record.text)
    else if (record.type === 'tool-result') {
      const inner = Array.isArray(record.content) ? record.content : []
      for (const part of inner) {
        const partRecord = asRecord(part)
        if (partRecord?.type === 'text' && typeof partRecord.text === 'string') out.push(partRecord.text)
      }
    }
  }
  if (out.length === 0 && typeof data.text === 'string') out.push(data.text)
  return out
}

function resultIsError(data: Record<string, unknown>): boolean {
  const message = asRecord(data.message)
  return data.error === true || data.isError === true || message?.isError === true
}

function resultCallId(data: Record<string, unknown>): string | undefined {
  const message = asRecord(data.message)
  const source = asRecord(message?.source)
  if (typeof source?.callId === 'string') return source.callId
  const content = Array.isArray(message?.content) ? message.content : Array.isArray(data.content) ? data.content : []
  for (const block of content) {
    const record = asRecord(block)
    if (record?.type === 'tool-result' && typeof record.toolCallId === 'string') return record.toolCallId
  }
  const direct = asRecord(data.call)
  if (typeof direct?.id === 'string') return direct.id
  if (typeof data.callId === 'string') return data.callId
  return undefined
}

export interface ExtractedArtifactPath {
  path: string
  seq?: number
  time?: number
  description?: string
  explicit: boolean
}

function mutationPathFromArgs(name: string, args: Record<string, unknown>): string[] {
  const out: string[] = []
  if (name === 'write') {
    if (typeof args.file_path === 'string' && typeof args.content === 'string') out.push(args.file_path)
  } else if (name === 'edit') {
    if (typeof args.file_path === 'string' && typeof args.old_string === 'string' && typeof args.new_string === 'string' && args.old_string !== args.new_string) out.push(args.file_path)
  } else if (name === 'str_replace_editor') {
    if (typeof args.path === 'string') {
      if (args.command === 'create' && typeof args.file_text === 'string') out.push(args.path)
      else if (args.command === 'str_replace' && typeof args.old_str === 'string' && typeof args.new_str === 'string') out.push(args.path)
      else if (args.command === 'insert' && typeof args.insert_line === 'number' && typeof args.new_str === 'string') out.push(args.path)
    }
  }
  if (out.length === 0 && /(?:write|edit|create|save|export|render|generate|convert|present|office|image|pdf|html|report)/iu.test(name)) {
    out.push(...pathStringsInValue(args, 'path'))
  }
  return out
}

/** Extract locally generated artifact paths from one Session history page. */
export function extractSessionArtifactPaths(records: readonly unknown[], cwd: string | undefined): ExtractedArtifactPath[] {
  const found = new Map<string, ExtractedArtifactPath>()
  const calls = new Map<string, { name: string, paths: string[] }>()
  function add(candidate: string, options: { seq?: number, time?: number, description?: string, explicit: boolean, minTime?: number, maxTime?: number }): void {
    const resolved = resolveArtifactPath(candidate, cwd)
    if (resolved === undefined || hasExcludedDirectory(resolved)) return
    if (options.minTime !== undefined && options.maxTime !== undefined && options.time !== undefined) {
      if (options.time < options.minTime - 10 * 60_000 || options.time > options.maxTime + 10 * 60_000) return
    }
    const existing = found.get(resolved)
    if (existing === undefined) {
      found.set(resolved, {
        path: resolved,
        ...(options.seq === undefined ? {} : { seq: options.seq }),
        ...(options.time === undefined ? {} : { time: options.time }),
        ...(options.description === undefined ? {} : { description: options.description }),
        explicit: options.explicit
      })
      return
    }
    if (options.explicit && !existing.explicit) existing.explicit = true
    if (options.seq !== undefined) existing.seq = options.seq
    if (options.time !== undefined) existing.time = options.time
    if (options.description !== undefined && existing.description === undefined) existing.description = options.description
  }
  for (const raw of records) {
    const unwrapped = asRecord(raw)
    if (unwrapped === undefined) continue
    const event = asRecord(unwrapped.event) ?? unwrapped
    if (event === undefined) continue
    const type = typeof event.type === 'string' ? event.type : ''
    const data = asRecord(event.data)
    if (data === undefined) continue
    const seq = typeof event.seq === 'number' ? event.seq : undefined
    const time = eventTimeMs(event)
    if (type === 'deliverables/presented') {
      const files = Array.isArray(data.files) ? data.files : []
      for (const file of files) {
        const fileRecord = asRecord(file)
        if (fileRecord === undefined || typeof fileRecord.path !== 'string') continue
        add(fileRecord.path, {
          ...(seq === undefined ? {} : { seq }),
          ...(time === undefined ? {} : { time }),
          ...(typeof fileRecord.description === 'string' ? { description: fileRecord.description } : {}),
          explicit: true
        })
      }
      continue
    }
    if (type === 'tool/call') {
      const callId = typeof data.callId === 'string' ? data.callId : typeof data.id === 'string' ? data.id : undefined
      const name = typeof data.name === 'string' ? data.name : ''
      const args = parseArguments(data.arguments ?? data.args)
      if (callId === undefined || args === undefined || name === '') continue
      const paths = mutationPathFromArgs(name, args)
      calls.set(callId, { name, paths })
      continue
    }
    if (type === 'tool/result' || type === 'tool/ptc-dispatch' || type === 'tool/code-dispatch') {
      if (resultIsError(data)) continue
      const callId = resultCallId(data)
      const call = callId === undefined ? undefined : calls.get(callId)
      if (call !== undefined) {
        for (const candidate of call.paths) {
          add(candidate, {
            ...(seq === undefined ? {} : { seq }),
            ...(time === undefined ? {} : { time }),
            explicit: true
          })
        }
      }
      const explicitCall = call !== undefined && call.paths.length > 0
      for (const text of resultTexts(data)) {
        const trimmed = text.trim()
        let parsed: unknown
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
          try { parsed = JSON.parse(trimmed) } catch { parsed = undefined }
        }
        if (parsed !== undefined) {
          for (const candidate of pathStringsInValue(parsed, '')) {
            add(candidate, {
              ...(seq === undefined ? {} : { seq }),
              ...(time === undefined ? {} : { time }),
              explicit: true
            })
          }
        }
        if (!explicitCall) {
          for (const candidate of regexPathsInText(text)) {
            add(candidate, {
              ...(seq === undefined ? {} : { seq }),
              ...(time === undefined ? {} : { time }),
              explicit: false,
              minTime: time,
              maxTime: time
            })
          }
        }
      }
      const meta = asRecord(data.meta)
      if (meta !== undefined && typeof meta.path === 'string' && isArtifactPath(meta.path)) {
        add(meta.path, {
          ...(seq === undefined ? {} : { seq }),
          ...(time === undefined ? {} : { time }),
          explicit: true
        })
      }
    }
  }
  return [...found.values()]
}

interface StoredArtifact {
  artifact_id: string
  task_id: string
  session_id: string
  task_title: string
  path: string
  filename: string
  title: string
  description?: string
  resource_type: string
  artifact_kind: string
  mime_type: string
  size: number
  fingerprint: string
  sha256?: string
  created_at: string
  updated_at: string
  event_seq?: number
  source: 'artifact'
  sync_state: TaskArtifactSyncState
  sync_error?: string
  attempts: number
  next_retry_at?: string | null
  remote_item_id?: string
  remote_space_id?: string
  remote_viewer_url?: string
  remote_resource_id?: string
  uploaded_at?: string
  uploaded_fingerprint?: string
  last_viewed_at?: string | null
  visibility: TaskArtifactVisibility
  shares: TaskArtifactShareGrant[]
  sharing_dirty: boolean
  local_available: boolean
  missing_since?: string
  last_seen_at: string
  session_updated_at: string
}

interface StoredSession {
  session_id: string
  task_id: string
  title: string
  cwd?: string
  updated_at: string
  updated_at_ms: number
  running: boolean
  scanned_at: string
}

interface StoredLedger {
  version: 1
  sessions: Record<string, StoredSession>
  artifacts: Record<string, StoredArtifact>
}

function emptyLedger(): StoredLedger {
  return { version: 1, sessions: {}, artifacts: {} }
}

function isoFromMs(ms: number): string {
  return new Date(ms).toISOString()
}

function artifactIdFor(sessionId: string, filePath: string): string {
  return `ta_${createHash('sha256').update(`${sessionId}\n${filePath}`).digest('hex').slice(0, 32)}`
}

function validLedger(value: unknown): value is StoredLedger {
  const record = asRecord(value)
  if (record === undefined || record.version !== 1) return false
  return asRecord(record.sessions) !== undefined && asRecord(record.artifacts) !== undefined
}

function sanitizeStoredArtifact(value: unknown): StoredArtifact | undefined {
  const record = asRecord(value)
  if (record === undefined) return undefined
  if (typeof record.artifact_id !== 'string' || typeof record.path !== 'string' || typeof record.task_id !== 'string') return undefined
  const syncState = typeof record.sync_state === 'string' && ['local', 'pending', 'syncing', 'synced', 'outdated', 'failed', 'unsupported'].includes(record.sync_state)
    ? record.sync_state as TaskArtifactSyncState
    : 'local'
  const visibility = typeof record.visibility === 'string' && VISIBILITIES.has(record.visibility as TaskArtifactVisibility)
    ? record.visibility as TaskArtifactVisibility
    : 'private'
  const shares = Array.isArray(record.shares)
    ? record.shares.filter(entry => {
      const share = asRecord(entry)
      return share !== undefined && typeof share.share_type === 'string' && typeof share.target_id === 'string' && SHARE_TYPES.has(share.share_type)
    }).map(entry => ({ ...(entry as TaskArtifactShareGrant) }))
    : []
  return {
    artifact_id: record.artifact_id,
    task_id: record.task_id,
    session_id: typeof record.session_id === 'string' ? record.session_id : record.task_id,
    task_title: typeof record.task_title === 'string' ? record.task_title : '',
    path: record.path,
    filename: typeof record.filename === 'string' ? record.filename : basename(record.path),
    title: typeof record.title === 'string' ? record.title : basename(record.path),
    ...(typeof record.description === 'string' ? { description: record.description } : {}),
    resource_type: typeof record.resource_type === 'string' ? record.resource_type : 'document',
    artifact_kind: typeof record.artifact_kind === 'string' ? record.artifact_kind : 'file',
    mime_type: typeof record.mime_type === 'string' ? record.mime_type : 'application/octet-stream',
    size: typeof record.size === 'number' && Number.isFinite(record.size) ? record.size : 0,
    fingerprint: typeof record.fingerprint === 'string' ? record.fingerprint : '',
    ...(typeof record.sha256 === 'string' ? { sha256: record.sha256 } : {}),
    created_at: typeof record.created_at === 'string' ? record.created_at : new Date(0).toISOString(),
    updated_at: typeof record.updated_at === 'string' ? record.updated_at : new Date(0).toISOString(),
    ...(typeof record.event_seq === 'number' ? { event_seq: record.event_seq } : {}),
    source: 'artifact',
    sync_state: syncState,
    ...(typeof record.sync_error === 'string' ? { sync_error: record.sync_error } : {}),
    attempts: typeof record.attempts === 'number' && Number.isFinite(record.attempts) ? record.attempts : 0,
    ...(typeof record.next_retry_at === 'string' || record.next_retry_at === null ? { next_retry_at: record.next_retry_at as string | null } : {}),
    ...(typeof record.remote_item_id === 'string' ? { remote_item_id: record.remote_item_id } : {}),
    ...(typeof record.remote_space_id === 'string' ? { remote_space_id: record.remote_space_id } : {}),
    ...(typeof record.remote_viewer_url === 'string' ? { remote_viewer_url: record.remote_viewer_url } : {}),
    ...(typeof record.remote_resource_id === 'string' ? { remote_resource_id: record.remote_resource_id } : {}),
    ...(typeof record.uploaded_at === 'string' ? { uploaded_at: record.uploaded_at } : {}),
    ...(typeof record.uploaded_fingerprint === 'string' ? { uploaded_fingerprint: record.uploaded_fingerprint } : {}),
    ...(typeof record.last_viewed_at === 'string' || record.last_viewed_at === null ? { last_viewed_at: record.last_viewed_at as string | null } : {}),
    visibility,
    shares,
    sharing_dirty: record.sharing_dirty === true,
    local_available: record.local_available !== false,
    ...(typeof record.missing_since === 'string' ? { missing_since: record.missing_since } : {}),
    last_seen_at: typeof record.last_seen_at === 'string' ? record.last_seen_at : new Date(0).toISOString(),
    session_updated_at: typeof record.session_updated_at === 'string' ? record.session_updated_at : new Date(0).toISOString()
  }
}

interface HarnessListRow {
  sessionId?: unknown
  updatedAt?: unknown
  running?: unknown
  blank?: unknown
  cwd?: unknown
  origin?: unknown
  delegationDepth?: unknown
  parentSessionId?: unknown
  title?: unknown
  displayTitle?: unknown
  projections?: { asOfSeq?: unknown, values?: Record<string, unknown> }
}

interface HostSessionRow {
  sessionId: string
  title: string
  cwd?: string
  updatedAt: number
  asOfSeq?: number
  running: boolean
}

function parseSessionRows(value: unknown): HostSessionRow[] {
  const record = asRecord(value)
  const items = Array.isArray(record?.items) ? record.items : []
  const rows: HostSessionRow[] = []
  for (const raw of items) {
    const item = asRecord(raw) as HarnessListRow | undefined
    if (item === undefined) continue
    const sessionId = typeof item.sessionId === 'string' ? item.sessionId.trim() : ''
    if (sessionId === '' || sessionId.length > 1024) continue
    if (item.blank === true) continue
    if (item.origin === 'subagent' || (typeof item.delegationDepth === 'number' && item.delegationDepth > 0)) continue
    const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0
    const projectionTitle = item.projections?.values && typeof item.projections.values.title === 'string' ? item.projections.values.title : undefined
    const title = (projectionTitle || (typeof item.title === 'string' ? item.title : '') || (typeof item.displayTitle === 'string' ? item.displayTitle : '')).trim() || '未命名任务'
    const cwd = typeof item.cwd === 'string' && item.cwd.trim() !== '' ? item.cwd : undefined
    const asOfSeq = typeof item.projections?.asOfSeq === 'number' && Number.isFinite(item.projections.asOfSeq)
      ? item.projections.asOfSeq
      : undefined
    rows.push({
      sessionId,
      title: title.slice(0, 255),
      ...(cwd === undefined ? {} : { cwd }),
      updatedAt,
      ...(asOfSeq === undefined ? {} : { asOfSeq }),
      running: item.running === true
    })
  }
  rows.sort((a, b) => b.updatedAt - a.updatedAt)
  return rows.slice(0, MAX_SESSIONS)
}

function previewContentType(filename: string, fallback: string): string {
  const { info } = classifyArtifact(filename)
  return info?.mime ?? (fallback || 'application/octet-stream')
}

function retryDelay(attempts: number): number {
  const delay = RETRY_BASE_MS * (2 ** Math.max(0, Math.min(attempts - 1, 8)))
  return Math.min(delay, RETRY_MAX_MS)
}

function errorStatus(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'status' in error && typeof (error as { status?: unknown }).status === 'number') {
    return (error as { status: number }).status
  }
  return undefined
}

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== '') return error.message
  if (typeof error === 'string' && error.trim() !== '') return error
  return '任务产物同步失败。'
}

export interface TaskArtifactServiceOptions {
  storagePath: string
  harnessUrl(): string | undefined
  harnessCookie(): string | undefined
  getClient(): PengbaoKnowledgeClient | undefined
  openPath?(path: string): Promise<string>
  revealPath?(path: string): void
  fetch?: typeof fetch
  now?(): number
  log?(line: string): void
  tickIntervalMs?: number
  connectTimeoutMs?: number
}

export interface TaskArtifactService {
  start(): void
  stop(): Promise<void>
  refresh(): Promise<TaskArtifactsResponse>
  list(options?: { refresh?: boolean }): Promise<TaskArtifactsResponse>
  sync(artifactId?: string): Promise<TaskArtifactsResponse>
  upload(artifactId: string, payload?: { visibility?: TaskArtifactVisibility, shares?: TaskArtifactShareGrant[] }): Promise<TaskArtifactsResponse>
  readArtifact(artifactId: string): Promise<TaskArtifactPreview>
  readAttachment(artifactId: string): Promise<TaskArtifactAttachment>
  openArtifact(artifactId: string): Promise<{ opened: boolean }>
  revealArtifact(artifactId: string): Promise<{ revealed: boolean }>
  updateSharing(artifactId: string, payload: { visibility: TaskArtifactVisibility, shares: TaskArtifactShareGrant[] }): Promise<TaskArtifactsResponse>
}

export function createTaskArtifactService(options: TaskArtifactServiceOptions): TaskArtifactService {
  const fetchImpl = options.fetch ?? fetch
  const now = options.now ?? (() => Date.now())
  const log = options.log ?? (() => {})
  let ledger: StoredLedger = emptyLedger()
  let loaded: Promise<void> | undefined
  let persistChain: Promise<void> = Promise.resolve()
  let tickRunning: Promise<void> | undefined
  let syncing: Promise<void> | undefined
  let timer: ReturnType<typeof setInterval> | undefined
  let disposed = false
  let sourceError: string | undefined
  let dirty = false

  function ensureLoaded(): Promise<void> {
    loaded ??= (async () => {
      try {
        const parsed: unknown = JSON.parse(await readFile(options.storagePath, 'utf8'))
        if (!validLedger(parsed)) return
        const sessions: Record<string, StoredSession> = {}
        for (const [key, value] of Object.entries(parsed.sessions)) {
          const row = asRecord(value)
          if (row === undefined || typeof row.session_id !== 'string' || typeof row.updated_at !== 'string') continue
          sessions[key] = {
            session_id: row.session_id,
            task_id: row.session_id,
            title: typeof row.title === 'string' ? row.title : '',
            ...(typeof row.cwd === 'string' ? { cwd: row.cwd } : {}),
            updated_at: row.updated_at,
            updated_at_ms: typeof row.updated_at_ms === 'number' ? row.updated_at_ms : 0,
            running: row.running === true,
            scanned_at: typeof row.scanned_at === 'string' ? row.scanned_at : new Date(0).toISOString()
          }
        }
        const artifacts: Record<string, StoredArtifact> = {}
        for (const [key, value] of Object.entries(parsed.artifacts)) {
          const artifact = sanitizeStoredArtifact(value)
          if (artifact !== undefined) artifacts[key] = artifact
        }
        ledger = { version: 1, sessions, artifacts }
      } catch {
        ledger = emptyLedger()
      }
      let migrated = false
      for (const artifact of Object.values(ledger.artifacts)) {
        // V3: legacy auto-upload/retry queues stop; unconfirmed artifacts stay local until an explicit upload.
        if (artifact.sync_state === 'pending' || artifact.sync_state === 'syncing' || artifact.sync_state === 'failed' || artifact.sync_state === 'unsupported') {
          artifact.sync_state = 'local'
          artifact.sync_error = undefined
          artifact.attempts = 0
          artifact.next_retry_at = undefined
          migrated = true
        }
        if (artifact.sync_state === 'synced' && artifact.uploaded_fingerprint === undefined) {
          artifact.uploaded_fingerprint = artifact.fingerprint
          migrated = true
        }
      }
      if (migrated) {
        dirty = true
        void persist()
      }
    })()
    return loaded
  }

  function persist(): Promise<void> {
    dirty = false
    const snapshot = JSON.stringify({ version: 1, sessions: ledger.sessions, artifacts: ledger.artifacts })
    persistChain = persistChain.catch(() => {}).then(async () => {
      const path = options.storagePath
      const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
      try {
        await mkdir(dirname(path), { recursive: true, mode: 0o700 })
        await writeFile(temporary, `${snapshot}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
        await chmod(temporary, 0o600)
        await rename(temporary, path)
      } catch (error) {
        try { await unlink(temporary) } catch { /* Preserve the original write failure. */ }
        log(`[task-artifacts] persist failed: ${errorMessage(error)}`)
      }
    })
    return persistChain
  }

  async function harnessRpc(endpoint: string, args: Record<string, unknown>, cookieOverride?: string): Promise<unknown> {
    const base = options.harnessUrl()
    if (base === undefined || base === '') throw new Error('Harness 尚未就绪。')
    const cookie = cookieOverride ?? options.harnessCookie()
    if (cookie === undefined || cookie === '' || /[\r\n]/u.test(cookie)) throw new Error('Harness 凭据不可用。')
    const rpcId = randomUUID()
    const response = await fetchImpl(new URL(`/api/${endpoint}`, base), {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ type: 'client-request', rpcId, method: endpoint, payload: { args } }),
      signal: AbortSignal.timeout(options.connectTimeoutMs ?? 15_000)
    })
    if (response.status === 401) {
      const fresh = options.harnessCookie()
      if (fresh !== undefined && fresh !== cookie && fresh !== '' && !/[\r\n]/u.test(fresh)) {
        return harnessRpc(endpoint, args, fresh)
      }
    }
    if (!response.ok) throw new Error(`Harness 返回 HTTP ${response.status}。`)
    const envelope = asRecord(await response.json())
    if (envelope?.rpcId !== rpcId) throw new Error('Harness RPC 响应不匹配。')
    const result = asRecord(envelope.result)
    if (result?.ok !== true) {
      const rpcError = asRecord(result?.error)
      throw new Error(typeof rpcError?.message === 'string' ? rpcError.message : 'Harness 拒绝了请求。')
    }
    return result.value
  }

  function updateArtifactFromFile(artifact: StoredArtifact, info: { size: number, mtimeMs: number, birthtimeMs?: number }, session: HostSessionRow, candidate: ExtractedArtifactPath): boolean {
    const fingerprint = `${info.size}:${Math.trunc(info.mtimeMs)}`
    const { info: extension } = classifyArtifact(artifact.path)
    const filename = basename(artifact.path)
    const updatedAt = isoFromMs(info.mtimeMs > 0 ? info.mtimeMs : now())
    const createdAt = candidate.time !== undefined && Number.isFinite(candidate.time)
      ? isoFromMs(candidate.time)
      : info.birthtimeMs !== undefined && info.birthtimeMs > 0
        ? isoFromMs(info.birthtimeMs)
        : updatedAt
    let changed = false
    if (artifact.fingerprint !== fingerprint) {
      if (artifact.fingerprint !== '') {
        artifact.sync_state = artifact.remote_item_id !== undefined || artifact.sync_state === 'synced' || artifact.sync_state === 'outdated' ? 'outdated' : 'local'
        artifact.sync_error = undefined
        artifact.attempts = 0
        artifact.next_retry_at = undefined
        artifact.sha256 = undefined
      } else if (artifact.sync_state === 'synced' && artifact.sha256 === undefined && artifact.remote_item_id !== undefined) {
        artifact.sync_state = 'outdated'
        artifact.next_retry_at = undefined
      }
      artifact.fingerprint = fingerprint
      artifact.size = info.size
      artifact.sha256 = undefined
      changed = true
    }
    if (artifact.local_available !== true || artifact.missing_since !== undefined) {
      artifact.local_available = true
      artifact.missing_since = undefined
      changed = true
    }
    if (artifact.updated_at !== updatedAt) { artifact.updated_at = updatedAt; changed = true }
    if (artifact.created_at === new Date(0).toISOString()) { artifact.created_at = createdAt; changed = true }
    if (artifact.task_title !== session.title) { artifact.task_title = session.title; changed = true }
    if (artifact.session_updated_at !== isoFromMs(session.updatedAt)) { artifact.session_updated_at = isoFromMs(session.updatedAt); changed = true }
    const title = filename.slice(0, 255)
    if (artifact.title !== title) { artifact.title = title; changed = true }
    if (candidate.description !== undefined && artifact.description !== candidate.description) { artifact.description = candidate.description; changed = true }
    if (candidate.seq !== undefined && artifact.event_seq !== candidate.seq) { artifact.event_seq = candidate.seq; changed = true }
    if (extension !== undefined) {
      if (artifact.mime_type !== extension.mime) { artifact.mime_type = extension.mime; changed = true }
      if (artifact.resource_type !== extension.resourceType) { artifact.resource_type = extension.resourceType; changed = true }
      if (artifact.artifact_kind !== extension.kind) { artifact.artifact_kind = extension.kind; changed = true }
    }
    artifact.last_seen_at = isoFromMs(now())
    return changed
  }

  function firstUserMessageText(records: readonly unknown[]): string | undefined {
    for (const raw of records) {
      const unwrapped = asRecord(raw)
      const event = asRecord(unwrapped?.event) ?? unwrapped
      if (event?.type !== 'user/message') continue
      const data = asRecord(event.data)
      const message = asRecord(data?.message) ?? data
      const source = asRecord(message?.source)
      if (source?.kind !== undefined && source.kind !== 'user') continue
      const content = Array.isArray(message?.content) ? message.content : []
      const text = content.map(entry => {
        const block = asRecord(entry)
        return block?.type === 'text' && typeof block.text === 'string' ? block.text.trim() : ''
      }).filter(Boolean).join(' ').trim()
      if (text !== '') return text.slice(0, 255)
    }
    return undefined
  }

  async function scanSession(session: HostSessionRow, previous: StoredSession | undefined): Promise<void> {
    if (previous !== undefined && previous.updated_at_ms === session.updatedAt) {
      ledger.sessions[session.sessionId] = {
        ...previous,
        title: session.title,
        task_id: session.sessionId,
        ...(session.cwd === undefined ? {} : { cwd: session.cwd }),
        running: session.running
      }
      for (const artifact of Object.values(ledger.artifacts)) {
        if (artifact.session_id === session.sessionId && artifact.task_title !== session.title) {
          artifact.task_title = session.title
          dirty = true
        }
      }
      return
    }
    const request: Record<string, unknown> = {
      address: { kind: 'session', sessionId: session.sessionId },
      maxMessages: MAX_PAGE_MESSAGES
    }
    if (session.asOfSeq !== undefined) request.throughSeq = session.asOfSeq
    const page = await harnessRpc('session/page', { request })
    const records = Array.isArray(asRecord(page)?.records) ? asRecord(page)!.records as unknown[] : []
    if (!session.title || session.title === '未命名任务') {
      const derived = firstUserMessageText(records)
      if (derived !== undefined) session.title = derived
    }
    const candidates = extractSessionArtifactPaths(records, session.cwd)
    for (const candidate of candidates) {
      let stats
      try { stats = await lstat(candidate.path) } catch { continue }
      if (!stats.isFile() || stats.size <= 0 || stats.size > MAX_LOCAL_BYTES) continue
      if (!candidate.explicit && candidate.time !== undefined && Math.abs(stats.mtimeMs - candidate.time) > 15 * 60_000) continue
      const id = artifactIdFor(session.sessionId, candidate.path)
      const existing = ledger.artifacts[id]
      const { info: extension } = classifyArtifact(candidate.path)
      if (extension === undefined) continue
      if (existing === undefined) {
        const filename = basename(candidate.path)
        const artifact: StoredArtifact = {
          artifact_id: id,
          task_id: session.sessionId,
          session_id: session.sessionId,
          task_title: session.title,
          path: candidate.path,
          filename,
          title: filename.slice(0, 255),
          ...(candidate.description === undefined ? {} : { description: candidate.description }),
          resource_type: extension.resourceType,
          artifact_kind: extension.kind,
          mime_type: extension.mime,
          size: stats.size,
          fingerprint: '',
          created_at: new Date(0).toISOString(),
          updated_at: new Date(0).toISOString(),
          ...(candidate.seq === undefined ? {} : { event_seq: candidate.seq }),
          source: 'artifact',
          sync_state: 'local',
          attempts: 0,
          visibility: 'private',
          shares: [],
          sharing_dirty: false,
          local_available: true,
          last_seen_at: isoFromMs(now()),
          session_updated_at: isoFromMs(session.updatedAt)
        }
        updateArtifactFromFile(artifact, stats, session, candidate)
        ledger.artifacts[id] = artifact
        dirty = true
      } else {
        if (updateArtifactFromFile(existing, stats, session, candidate)) dirty = true
        if (existing.local_available) ledger.artifacts[id] = existing
      }
    }
    ledger.sessions[session.sessionId] = {
      session_id: session.sessionId,
      task_id: session.sessionId,
      title: session.title,
      ...(session.cwd === undefined ? {} : { cwd: session.cwd }),
      updated_at: isoFromMs(session.updatedAt),
      updated_at_ms: session.updatedAt,
      running: session.running,
      scanned_at: isoFromMs(now())
    }
    dirty = true
  }

  async function refreshLocalAvailability(): Promise<void> {
    for (const artifact of Object.values(ledger.artifacts)) {
      let stats
      try { stats = await lstat(artifact.path) } catch { stats = undefined }
      if (stats === undefined || !stats.isFile() || stats.size > MAX_LOCAL_BYTES) {
        if (artifact.local_available) {
          artifact.local_available = false
          artifact.missing_since = isoFromMs(now())
          dirty = true
        }
        continue
      }
      if (artifact.local_available !== true) {
        artifact.local_available = true
        artifact.missing_since = undefined
        dirty = true
      }
      const fingerprint = `${stats.size}:${Math.trunc(stats.mtimeMs)}`
      if (stats.size !== artifact.size) {
        artifact.size = stats.size
        dirty = true
      }
      if (fingerprint !== artifact.fingerprint && artifact.fingerprint !== '') {
        artifact.fingerprint = fingerprint
        artifact.updated_at = isoFromMs(stats.mtimeMs > 0 ? stats.mtimeMs : now())
        artifact.sync_state = artifact.remote_item_id !== undefined || artifact.sync_state === 'synced' || artifact.sync_state === 'outdated' ? 'outdated' : 'local'
        artifact.sync_error = undefined
        artifact.attempts = 0
        artifact.next_retry_at = undefined
        artifact.sha256 = undefined
        dirty = true
      }
    }
  }

  function pruneLedger(): void {
    const entries = Object.values(ledger.artifacts)
    if (entries.length <= MAX_LEDGER_ARTIFACTS) return
    entries.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0))
    const keep = new Set(entries.slice(0, MAX_LEDGER_ARTIFACTS).map(entry => entry.artifact_id))
    for (const id of Object.keys(ledger.artifacts)) {
      if (!keep.has(id)) {
        delete ledger.artifacts[id]
        dirty = true
      }
    }
  }

  async function refreshInternal(): Promise<void> {
    await ensureLoaded()
    if (options.harnessUrl() === undefined) {
      sourceError = 'Harness 尚未就绪，暂时无法读取本地任务产物。'
      await refreshLocalAvailability()
      if (dirty) await persist()
      return
    }
    try {
      const listed = await harnessRpc('session/list', { _request: {} })
      const sessions = parseSessionRows(listed)
      for (const session of sessions) {
        try {
          await scanSession(session, ledger.sessions[session.sessionId])
        } catch (error) {
          log(`[task-artifacts] skip session ${session.sessionId}: ${errorMessage(error)}`)
        }
      }
      sourceError = undefined
    } catch (error) {
      sourceError = errorMessage(error)
    }
    await refreshLocalAvailability()
    pruneLedger()
    if (dirty) await persist()
  }

  async function hashFile(path: string): Promise<{ bytes: Uint8Array, sha256: string }> {
    const bytes = await readFile(path)
    if (bytes.byteLength === 0) throw new Error('文件内容为空。')
    if (bytes.byteLength > MAX_UPLOAD_BYTES) {
      const error = new Error('文件超过 20 MiB 上传限制。') as Error & { status?: number }
      error.status = 413
      throw error
    }
    return { bytes: new Uint8Array(bytes), sha256: createHash('sha256').update(bytes).digest('hex') }
  }

  function countPdfPages(bytes: Buffer): number | undefined {
    const text = bytes.toString('latin1')
    const matches = text.match(/\/Type\s*\/Page(?!s)\b/g)
    if (matches === null || matches.length === 0) return undefined
    return matches.length
  }

  function markUploadFailure(artifact: StoredArtifact, error: unknown, hadRemote: boolean): void {
    const status = errorStatus(error)
    const message = errorMessage(error)
    artifact.attempts += 1
    artifact.sync_error = message
    artifact.next_retry_at = null
    if (status === 413 || message.includes('20 MiB')) {
      artifact.sync_state = 'unsupported'
      return
    }
    // V3: no automatic retry. A failed first upload stays 'failed'; a failed cloud update keeps 'outdated'.
    artifact.sync_state = hadRemote ? 'outdated' : 'failed'
  }

  async function uploadOne(
    artifact: StoredArtifact,
    client: PengbaoKnowledgeClient,
    payload: { visibility?: TaskArtifactVisibility, shares?: TaskArtifactShareGrant[] } = {}
  ): Promise<void> {
    if (!artifact.local_available) {
      const error = new Error('本地产物文件已移动或删除，无法上传。') as Error & { status?: number }
      error.status = 404
      throw error
    }
    if (payload.visibility !== undefined) artifact.visibility = payload.visibility
    if (payload.shares !== undefined) artifact.shares = payload.shares
    const hadRemote = artifact.remote_item_id !== undefined
    if (artifact.size > MAX_UPLOAD_BYTES) {
      const error = new Error('文件超过 20 MiB 上传限制。') as Error & { status?: number }
      error.status = 413
      markUploadFailure(artifact, error, hadRemote)
      dirty = true
      await persist()
      throw error
    }
    artifact.sync_state = 'syncing'
    artifact.sync_error = undefined
    dirty = true
    await persist()
    try {
      const file = await hashFile(artifact.path)
      const bytes = file.bytes
      const sha256 = file.sha256
      artifact.sha256 = sha256
      if (artifact.size !== bytes.byteLength) artifact.size = bytes.byteLength
      const response = await client.ingestTaskArtifact({
        artifact_id: artifact.artifact_id,
        task_id: artifact.task_id,
        session_id: artifact.session_id,
        task_title: artifact.task_title,
        filename: artifact.filename,
        artifact_name: artifact.filename,
        title: artifact.title,
        ...(artifact.description === undefined ? {} : { description: artifact.description }),
        resource_type: artifact.resource_type,
        artifact_kind: artifact.artifact_kind,
        mime_type: artifact.mime_type,
        source: 'artifact',
        visibility: artifact.visibility,
        shares: artifact.shares,
        sha256,
        size: bytes.byteLength,
        created_at: artifact.created_at,
        updated_at: artifact.updated_at,
        upload_confirmed: true,
        client: 'desktop',
        storage_location: 'cloud',
        ...(artifact.event_seq === undefined ? {} : { event_seq: artifact.event_seq }),
        metadata: {
          source: 'task_artifact',
          artifact_id: artifact.artifact_id,
          task_id: artifact.task_id,
          task_title: artifact.task_title,
          session_id: artifact.session_id,
          filename: artifact.filename,
          artifact_kind: artifact.artifact_kind,
          mime_type: artifact.mime_type,
          local_origin: 'desktop',
          ...(artifact.event_seq === undefined ? {} : { event_seq: artifact.event_seq }),
          ...(artifact.description === undefined ? {} : { description: artifact.description })
        },
        bytes
      })
      const item = asRecord(response?.item)
      const remote = asRecord(response?.artifact)
      const remoteId = typeof item?.item_id === 'string' ? item.item_id
        : typeof item?.id === 'string' ? item.id
          : typeof response?.item_id === 'string' ? response.item_id
            : typeof remote?.item_id === 'string' ? remote.item_id
              : typeof remote?.id === 'string' ? remote.id
                : undefined
      const spaceId = typeof item?.space_id === 'string' ? item.space_id
        : typeof response?.space_id === 'string' ? response.space_id
          : typeof remote?.space_id === 'string' ? remote.space_id
            : undefined
      const viewerUrl = typeof item?.viewer_url === 'string' ? item.viewer_url
        : typeof response?.viewer_url === 'string' ? response.viewer_url
          : typeof remote?.viewer_url === 'string' ? remote.viewer_url
            : undefined
      const resourceId = typeof item?.resource_id === 'string' ? item.resource_id
        : typeof (asRecord(item?.resource)?.id) === 'string' ? String(asRecord(item?.resource)?.id)
          : typeof response?.resource_id === 'string' ? response.resource_id
            : undefined
      if (remoteId !== undefined) artifact.remote_item_id = remoteId
      if (spaceId !== undefined) artifact.remote_space_id = spaceId
      if (viewerUrl !== undefined) artifact.remote_viewer_url = viewerUrl
      if (resourceId !== undefined) artifact.remote_resource_id = resourceId
      artifact.sync_state = 'synced'
      artifact.sync_error = undefined
      artifact.attempts = 0
      artifact.next_retry_at = null
      artifact.sharing_dirty = false
      artifact.uploaded_fingerprint = artifact.fingerprint
      artifact.uploaded_at = isoFromMs(now())
      dirty = true
      await persist()
    } catch (error) {
      markUploadFailure(artifact, error, hadRemote)
      dirty = true
      await persist()
      throw error
    }
  }

  async function uploadInternal(
    artifactId: string,
    payload: { visibility?: TaskArtifactVisibility, shares?: TaskArtifactShareGrant[] } = {}
  ): Promise<void> {
    await ensureLoaded()
    const client = options.getClient()
    if (client === undefined) {
      const error = new Error('鹏宝账号尚未就绪，请登录后重试。') as Error & { status?: number }
      error.status = 401
      throw error
    }
    const artifact = requireArtifact(artifactId)
    artifact.attempts = 0
    artifact.next_retry_at = null
    await uploadOne(artifact, client, payload)
  }

  function tick(): Promise<void> {
    if (disposed) return Promise.resolve()
    if (tickRunning !== undefined) return tickRunning
    tickRunning = (async () => {
      try {
        // Local archive only: never uploads files or metadata without an explicit user confirmation.
        await refreshInternal()
      } catch (error) {
        sourceError = errorMessage(error)
      } finally {
        tickRunning = undefined
      }
    })()
    return tickRunning
  }

  function artifactView(artifact: StoredArtifact): TaskArtifact {
    return {
      artifact_id: artifact.artifact_id,
      task_id: artifact.task_id,
      session_id: artifact.session_id,
      task_title: artifact.task_title || '未命名任务',
      filename: artifact.filename,
      title: artifact.title || artifact.filename,
      ...(artifact.description === undefined ? {} : { description: artifact.description }),
      resource_type: artifact.resource_type,
      artifact_kind: artifact.artifact_kind,
      mime_type: artifact.mime_type,
      size: artifact.size,
      ...(artifact.sha256 === undefined ? {} : { sha256: artifact.sha256 }),
      created_at: artifact.created_at,
      updated_at: artifact.updated_at,
      source: 'artifact',
      storage: artifact.remote_item_id !== undefined || artifact.sync_state === 'synced' ? 'cloud' : 'local',
      sync_state: artifact.sync_state,
      ...(artifact.sync_error === undefined ? {} : { sync_error: artifact.sync_error }),
      ...(artifact.sync_state === 'local' ? { sync_hint: '本机归档，尚未上传到鹏宝数智' } : {}),
      ...(artifact.sync_state === 'outdated' ? { sync_hint: '本地已修改，更新云端版本后生效' } : {}),
      attempts: artifact.attempts,
      ...(artifact.next_retry_at === undefined ? {} : { next_retry_at: artifact.next_retry_at }),
      ...(artifact.remote_item_id === undefined ? {} : { remote_item_id: artifact.remote_item_id }),
      ...(artifact.remote_space_id === undefined ? {} : { remote_space_id: artifact.remote_space_id }),
      ...(artifact.remote_viewer_url === undefined ? {} : { remote_viewer_url: artifact.remote_viewer_url }),
      ...(artifact.remote_resource_id === undefined ? {} : { remote_resource_id: artifact.remote_resource_id }),
      ...(artifact.uploaded_at === undefined ? {} : { uploaded_at: artifact.uploaded_at }),
      ...(artifact.uploaded_fingerprint === undefined ? {} : { uploaded_fingerprint: artifact.uploaded_fingerprint }),
      ...(artifact.last_viewed_at === undefined ? {} : { last_viewed_at: artifact.last_viewed_at }),
      visibility: artifact.visibility,
      shares: artifact.shares,
      sharing_dirty: artifact.sharing_dirty,
      ...(artifact.event_seq === undefined ? {} : { event_seq: artifact.event_seq }),
      local_available: artifact.local_available
    }
  }

  function snapshot(): TaskArtifactsResponse {
    const artifacts = Object.values(ledger.artifacts).map(artifactView)
    const groups = new Map<string, TaskArtifactGroup>()
    for (const artifact of artifacts) {
      const existing = groups.get(artifact.task_id)
      if (existing === undefined) {
        groups.set(artifact.task_id, {
          task_id: artifact.task_id,
          task_title: artifact.task_title,
          updated_at: artifact.updated_at,
          running: ledger.sessions[artifact.task_id]?.running,
          artifacts: [artifact]
        })
      } else {
        existing.artifacts.push(artifact)
        if ((Date.parse(artifact.updated_at) || 0) > (Date.parse(existing.updated_at) || 0)) {
          existing.updated_at = artifact.updated_at
          existing.task_title = artifact.task_title
        }
      }
    }
    const tasks = [...groups.values()].map(group => ({
      ...group,
      artifacts: group.artifacts.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0))
    })).sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0))
    const sorted = artifacts.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0))
    const summary: TaskArtifactSummary = {
      total: sorted.length,
      synced: sorted.filter(item => item.sync_state === 'synced').length,
      pending: sorted.filter(item => item.sync_state === 'pending' || item.sync_state === 'syncing').length,
      failed: sorted.filter(item => item.sync_state === 'failed').length,
      unsupported: sorted.filter(item => item.sync_state === 'unsupported').length,
      missing: sorted.filter(item => !item.local_available).length
    }
    return {
      tasks,
      artifacts: sorted,
      summary,
      sync_available: options.getClient() !== undefined,
      ...(sourceError === undefined ? {} : { source_error: sourceError })
    }
  }

  function requireArtifact(artifactId: string): StoredArtifact {
    const artifact = ledger.artifacts[artifactId]
    if (artifact === undefined) {
      const error = new Error('未找到该任务产物。') as Error & { status?: number }
      error.status = 404
      throw error
    }
    return artifact
  }

  return {
    start() {
      if (disposed || timer !== undefined) return
      timer = setInterval(() => { void tick() }, options.tickIntervalMs ?? TICK_INTERVAL_MS)
      timer.unref?.()
      void tick()
    },
    async stop() {
      disposed = true
      if (timer !== undefined) { clearInterval(timer); timer = undefined }
      await tickRunning?.catch(() => {})
      await syncing?.catch(() => {})
      if (dirty) await persist()
      await persistChain.catch(() => {})
    },
    async refresh() {
      await tick()
      return snapshot()
    },
    async list(optionsArg = {}) {
      await ensureLoaded()
      if (optionsArg.refresh === true) await tick()
      return snapshot()
    },
    async sync(artifactId) {
      if (artifactId === undefined || artifactId === '') {
        await ensureLoaded()
        return snapshot()
      }
      return await this.upload(artifactId)
    },
    async upload(artifactId, payload = {}) {
      if (syncing !== undefined) await syncing
      syncing = uploadInternal(artifactId, payload).finally(() => { syncing = undefined })
      await syncing
      return snapshot()
    },
    async readArtifact(artifactId) {
      await ensureLoaded()
      const artifact = requireArtifact(artifactId)
      let stats
      try { stats = await lstat(artifact.path) } catch { stats = undefined }
      if (stats === undefined || !stats.isFile()) {
        const error = new Error('本地产物文件已移动或删除。') as Error & { status?: number }
        error.status = 404
        throw error
      }
      artifact.last_viewed_at = isoFromMs(now())
      dirty = true
      void persist()
      if (stats.size > MAX_PREVIEW_BYTES) {
        const error = new Error('文件过大，无法内嵌预览，请使用系统应用打开。') as Error & { status?: number }
        error.status = 413
        throw error
      }
      const bytes = await readFile(artifact.path)
      const contentType = previewContentType(artifact.filename, artifact.mime_type)
      const ext = classifyArtifact(artifact.filename).ext
      if (ext === '.html' || ext === '.htm') {
        return { artifact_id: artifact.artifact_id, filename: artifact.filename, contentType: 'text/html', kind: 'html', text: bytes.toString('utf8'), size: bytes.byteLength }
      }
      if (ext === '.pdf') {
        const pages = countPdfPages(bytes)
        return { artifact_id: artifact.artifact_id, filename: artifact.filename, contentType: 'application/pdf', kind: 'pdf', base64: bytes.toString('base64'), size: bytes.byteLength, ...(pages === undefined ? {} : { pages }) }
      }
      if (artifact.artifact_kind === 'image') {
        return { artifact_id: artifact.artifact_id, filename: artifact.filename, contentType, kind: 'image', base64: bytes.toString('base64'), size: bytes.byteLength }
      }
      if (TEXT_PREVIEW_TYPES.test(contentType) || ['text/markdown', 'text/plain', 'text/csv', 'text/tab-separated-values'].includes(contentType)) {
        const text = bytes.byteLength > MAX_TEXT_PREVIEW ? bytes.subarray(0, MAX_TEXT_PREVIEW).toString('utf8') : bytes.toString('utf8')
        return { artifact_id: artifact.artifact_id, filename: artifact.filename, contentType, kind: 'text', text, size: bytes.byteLength }
      }
      return { artifact_id: artifact.artifact_id, filename: artifact.filename, contentType, kind: 'binary', size: bytes.byteLength }
    },
    async readAttachment(artifactId) {
      await ensureLoaded()
      const artifact = requireArtifact(artifactId)
      let stats
      try { stats = await lstat(artifact.path) } catch { stats = undefined }
      if (stats === undefined || !stats.isFile()) {
        const error = new Error('本地产物文件已移动或删除。') as Error & { status?: number }
        error.status = 404
        throw error
      }
      if (stats.size > MAX_UPLOAD_BYTES) {
        const error = new Error('文件超过 20 MiB 附件限制。') as Error & { status?: number }
        error.status = 413
        throw error
      }
      const bytes = await readFile(artifact.path)
      return {
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        mime_type: previewContentType(artifact.filename, artifact.mime_type),
        size: bytes.byteLength,
        data_base64: bytes.toString('base64')
      }
    },
    async revealArtifact(artifactId) {
      await ensureLoaded()
      const artifact = requireArtifact(artifactId)
      let stats
      try { stats = await lstat(artifact.path) } catch { stats = undefined }
      if (stats === undefined || !stats.isFile()) {
        const error = new Error('本地产物文件已移动或删除。') as Error & { status?: number }
        error.status = 404
        throw error
      }
      if (options.revealPath === undefined) throw new Error('当前环境不支持在文件夹中显示。')
      options.revealPath(artifact.path)
      return { revealed: true }
    },
    async openArtifact(artifactId) {
      await ensureLoaded()
      const artifact = requireArtifact(artifactId)
      let stats
      try { stats = await lstat(artifact.path) } catch { stats = undefined }
      if (stats === undefined || !stats.isFile()) {
        const error = new Error('本地产物文件已移动或删除。') as Error & { status?: number }
        error.status = 404
        throw error
      }
      if (options.openPath === undefined) throw new Error('当前环境不支持打开本地文件。')
      const error = await options.openPath(artifact.path)
      if (typeof error === 'string' && error !== '') throw new Error(error)
      return { opened: true }
    },
    async updateSharing(artifactId, payload) {
      await ensureLoaded()
      if (!VISIBILITIES.has(payload.visibility)) {
        const error = new Error('不支持的可见范围。') as Error & { status?: number }
        error.status = 400
        throw error
      }
      const shares: TaskArtifactShareGrant[] = []
      for (const raw of payload.shares.slice(0, MAX_SHARES)) {
        const shareType = typeof raw.share_type === 'string' ? raw.share_type : ''
        if (!SHARE_TYPES.has(shareType)) {
          const error = new Error('不支持的授权类型。') as Error & { status?: number }
          error.status = 400
          throw error
        }
        const targetId = typeof raw.target_id === 'string' ? raw.target_id.trim() : ''
        if (shareType !== 'link' && (targetId === '' || targetId.length > 191)) {
          const error = new Error('请填写授权对象标识。') as Error & { status?: number }
          error.status = 400
          throw error
        }
        const label = typeof raw.label === 'string' ? raw.label.trim().slice(0, 255) : ''
        shares.push({
          share_type: shareType,
          target_id: targetId,
          ...(label === '' ? {} : { label })
        })
      }
      const artifact = requireArtifact(artifactId)
      if (artifact.remote_item_id === undefined) {
        const error = new Error('请先上传到鹏宝数智，再设置分享范围。') as Error & { status?: number }
        error.status = 428
        throw error
      }
      const client = options.getClient()
      if (client === undefined) {
        const error = new Error('鹏宝账号尚未就绪，请登录后重试。') as Error & { status?: number }
        error.status = 401
        throw error
      }
      if (typeof client.updateTaskArtifactSharing !== 'function') {
        const error = new Error('平台任务产物授权接口不可用。') as Error & { status?: number }
        error.status = 501
        throw error
      }
      try {
        await client.updateTaskArtifactSharing(artifact.artifact_id, {
          visibility: payload.visibility,
          shares,
          item_id: artifact.remote_item_id
        })
      } catch (error) {
        artifact.sync_error = errorMessage(error)
        dirty = true
        await persist()
        throw error
      }
      artifact.visibility = payload.visibility
      artifact.shares = shares
      artifact.sharing_dirty = false
      artifact.sync_error = undefined
      dirty = true
      await persist()
      return snapshot()
    }
  }
}
