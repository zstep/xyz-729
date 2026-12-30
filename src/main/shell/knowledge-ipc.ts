import type { PengbaoKnowledgeClient } from '../enterprise/knowledge'
import { KnowledgeApiError } from '../enterprise/knowledge'
import type { KnowledgeIpcResult, TaskArtifactShareGrant, TaskArtifactVisibility, TaskArtifactsResponse } from '../../shared/knowledge'
import { isModelLikeItem, type TaskArtifactService } from '../enterprise/task-artifacts'

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024
const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,191}$/u
const UNSAFE_TEXT = /[\u0000-\u001f\u007f]/u
const RESOURCE_TYPES = new Set(['note', 'document', 'analysis'])
const SAVE_RESOURCE_TYPES = new Set(['analysis', 'note', 'document', 'webpage'])
const SORTS = new Set(['updated', 'created', 'title', 'recent'])
const SEARCH_MODES = new Set(['hybrid', 'semantic', 'keyword'])
const SHARE_TYPES = new Set(['project_members', 'user', 'organization', 'team', 'link'])
const SPACE_KINDS = new Set(['team', 'project'])
const ARTIFACT_VISIBILITIES = new Set<TaskArtifactVisibility>(['private', 'shared', 'public'])
const ARTIFACT_SHARE_TYPES = new Set(['user', 'team', 'organization', 'link'])
const ARTIFACT_ACTIONS = new Set(['artifacts.list', 'artifacts.read', 'artifacts.open', 'artifacts.sync', 'artifacts.share'])

function emptyArtifactsResponse(): TaskArtifactsResponse {
  return {
    tasks: [],
    artifacts: [],
    summary: { total: 0, synced: 0, pending: 0, failed: 0, unsupported: 0, missing: 0 },
    sync_available: false
  }
}

class PayloadError extends Error {}

function recordOf(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new PayloadError('请求参数格式不正确。')
  return value as Record<string, unknown>
}

function optionalRecord(value: unknown): Record<string, unknown> {
  if (value === undefined || value === null) return {}
  return recordOf(value)
}

function text(value: unknown, field: string, options: { required?: boolean, max?: number } = {}): string | undefined {
  if (value === undefined || value === null) {
    if (options.required) throw new PayloadError(`缺少必要参数：${field}。`)
    return undefined
  }
  if (typeof value !== 'string') throw new PayloadError(`参数 ${field} 必须是字符串。`)
  const trimmed = value.trim()
  if (options.required && trimmed === '') throw new PayloadError(`缺少必要参数：${field}。`)
  if (options.max !== undefined && trimmed.length > options.max) throw new PayloadError(`参数 ${field} 超出长度限制。`)
  if (UNSAFE_TEXT.test(trimmed)) throw new PayloadError(`参数 ${field} 包含不支持的字符。`)
  return trimmed
}

function optionalLongText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new PayloadError(`参数 ${field} 必须是字符串。`)
  const trimmed = value.trim()
  if (trimmed.length > max) throw new PayloadError(`参数 ${field} 超出长度限制。`)
  return trimmed
}

function identifier(value: unknown, field: string): string {
  const id = text(value, field, { required: true, max: 191 })
  if (id === undefined || !ID_PATTERN.test(id)) throw new PayloadError(`参数 ${field} 格式不正确。`)
  return id
}

function booleanValue(value: unknown, field: string): boolean | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'boolean') throw new PayloadError(`参数 ${field} 必须是布尔值。`)
  return value
}

function integerValue(value: unknown, field: string, min: number, max: number): number | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new PayloadError(`参数 ${field} 超出允许范围。`)
  }
  return value
}

function stringList(value: unknown, field: string, maxItems: number): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.length > maxItems) throw new PayloadError(`参数 ${field} 格式不正确。`)
  const result: string[] = []
  for (const entry of value) {
    if (typeof entry !== 'string' || entry.trim() === '' || entry.length > 191 || UNSAFE_TEXT.test(entry)) {
      throw new PayloadError(`参数 ${field} 格式不正确。`)
    }
    result.push(entry.trim())
  }
  return result
}

function decodeBase64(value: unknown): Uint8Array {
  if (typeof value !== 'string' || value.trim() === '') throw new PayloadError('缺少文件内容。')
  let data = value.trim()
  if (data.startsWith('data:') && data.includes(',')) data = data.slice(data.indexOf(',') + 1)
  data = data.replace(/\s+/gu, '')
  if (!/^[A-Za-z0-9+/]*={0,2}$/u.test(data) || data.length % 4 === 1) throw new PayloadError('文件内容编码不正确。')
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0
  const estimated = Math.floor(data.length * 3 / 4) - padding
  if (estimated > MAX_UPLOAD_BYTES) throw new PayloadError('文件过大，超出 20 MiB 上传限制。')
  const bytes = Buffer.from(data, 'base64')
  if (bytes.byteLength === 0) throw new PayloadError('文件内容为空。')
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new PayloadError('文件过大，超出 20 MiB 上传限制。')
  return bytes
}

export interface KnowledgeIpcHandler {
  handle(action: unknown, payload: unknown): Promise<KnowledgeIpcResult>
}

export interface KnowledgeIpcOptions {
  artifacts?: TaskArtifactService
}

/** Validate one renderer request and forward it to the authenticated platform knowledge API. */
export function createKnowledgeIpc(getClient: () => PengbaoKnowledgeClient | undefined, options: KnowledgeIpcOptions = {}): KnowledgeIpcHandler {
  const artifacts = options.artifacts
  async function dispatch(client: PengbaoKnowledgeClient, action: string, raw: unknown): Promise<unknown> {
    switch (action) {
      case 'artifacts.list': {
        if (artifacts === undefined) return emptyArtifactsResponse()
        const input = optionalRecord(raw)
        const refresh = booleanValue(input.refresh, 'refresh')
        return await artifacts.list(refresh === undefined ? {} : { refresh })
      }
      case 'artifacts.read': {
        if (artifacts === undefined) throw new PayloadError('本地产物服务不可用。')
        const input = recordOf(raw)
        return { preview: await artifacts.readArtifact(identifier(input.artifactId, 'artifactId')) }
      }
      case 'artifacts.open': {
        if (artifacts === undefined) throw new PayloadError('本地产物服务不可用。')
        const input = recordOf(raw)
        return await artifacts.openArtifact(identifier(input.artifactId, 'artifactId'))
      }
      case 'artifacts.sync': {
        if (artifacts === undefined) throw new PayloadError('本地产物服务不可用。')
        const input = optionalRecord(raw)
        const artifactId = input.artifactId === undefined || input.artifactId === null || input.artifactId === ''
          ? undefined
          : identifier(input.artifactId, 'artifactId')
        return await artifacts.sync(artifactId)
      }
      case 'artifacts.share': {
        if (artifacts === undefined) throw new PayloadError('本地产物服务不可用。')
        const input = recordOf(raw)
        const artifactId = identifier(input.artifactId, 'artifactId')
        const visibility = text(input.visibility, 'visibility', { required: true, max: 16 })!
        if (!ARTIFACT_VISIBILITIES.has(visibility as TaskArtifactVisibility)) throw new PayloadError('不支持的可见范围。')
        let shares: TaskArtifactShareGrant[] = []
        if (input.shares !== undefined && input.shares !== null) {
          if (!Array.isArray(input.shares) || input.shares.length > 20) throw new PayloadError('授权列表格式不正确。')
          shares = input.shares.map((entry, index) => {
            const share = recordOf(entry)
            const shareType = text(share.share_type, `shares[${index}].share_type`, { required: true, max: 32 })!
            if (!ARTIFACT_SHARE_TYPES.has(shareType)) throw new PayloadError('不支持的授权类型。')
            const targetId = text(share.target_id, `shares[${index}].target_id`, { max: 191 }) ?? ''
            if (shareType !== 'link' && targetId === '') throw new PayloadError('请填写授权对象标识。')
            return {
              share_type: shareType,
              target_id: targetId,
              ...(text(share.label, `shares[${index}].label`, { max: 255 }) === undefined ? {} : { label: text(share.label, `shares[${index}].label`, { max: 255 })! })
            }
          })
        }
        return await artifacts.updateSharing(artifactId, { visibility: visibility as TaskArtifactVisibility, shares })
      }
      case 'projects.list': {
        return { projects: await client.listProjects() }
      }
      case 'spaces.list': {
        const input = optionalRecord(raw)
        const kind = text(input.kind, 'kind', { max: 16 })
        if (kind !== undefined && !['personal', 'project', 'team'].includes(kind)) throw new PayloadError('参数 kind 不受支持。')
        return {
          spaces: await client.listSpaces({
            ...(kind === undefined ? {} : { kind }),
            project: text(input.project, 'project', { max: 64 }),
            q: text(input.q, 'q', { max: 255 }),
            include_archived: booleanValue(input.include_archived, 'include_archived')
          })
        }
      }
      case 'spaces.create': {
        const input = recordOf(raw)
        const name = text(input.name, 'name', { required: true, max: 255 })!
        const kind = text(input.kind, 'kind', { required: true, max: 16 })!
        if (!SPACE_KINDS.has(kind)) throw new PayloadError('新建知识空间仅支持团队或项目类型。')
        const project = text(input.project, 'project', { max: 64 })
        const teamId = text(input.team_id, 'team_id', { max: 191 })
        if (kind === 'project' && (project === undefined || project === '')) throw new PayloadError('项目知识空间需要选择关联项目。')
        if (kind === 'team' && (teamId === undefined || teamId === '')) throw new PayloadError('团队知识空间需要填写团队标识。')
        return {
          space: await client.createSpace({
            name,
            kind,
            description: optionalLongText(input.description, 'description', 10_000) ?? '',
            ...(project === undefined || project === '' ? {} : { project }),
            ...(teamId === undefined || teamId === '' ? {} : { team_id: teamId })
          })
        }
      }
      case 'spaces.update': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        const name = text(input.name, 'name', { max: 255 })
        const description = optionalLongText(input.description, 'description', 10_000)
        if (name === undefined && description === undefined) throw new PayloadError('没有需要更新的内容。')
        return {
          space: await client.updateSpace(spaceId, {
            ...(name === undefined || name === '' ? {} : { name }),
            ...(description === undefined ? {} : { description })
          })
        }
      }
      case 'spaces.shares.list': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        return { shares: await client.listShares(spaceId) }
      }
      case 'spaces.shares.create': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        const shareType = text(input.share_type, 'share_type', { required: true, max: 32 })!
        if (!SHARE_TYPES.has(shareType)) throw new PayloadError('不支持的分享类型。')
        const targetId = text(input.target_id, 'target_id', { max: 191 })
        if ((shareType === 'user' || shareType === 'organization' || shareType === 'team') && (targetId === undefined || targetId === '')) {
          throw new PayloadError('请填写授权对象标识。')
        }
        const password = typeof input.password === 'string' && input.password.trim() !== '' ? input.password.trim() : undefined
        if (password !== undefined && password.length > 256) throw new PayloadError('访问密码过长。')
        const expiresRaw = text(input.expires_at, 'expires_at', { max: 64 })
        let expiresAt: string | null | undefined
        if (expiresRaw !== undefined && expiresRaw !== '') {
          const date = new Date(expiresRaw)
          if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) throw new PayloadError('有效期必须是未来的时间。')
          expiresAt = date.toISOString()
        }
        return {
          share: await client.createShare(spaceId, {
            share_type: shareType,
            ...(targetId === undefined || targetId === '' ? {} : { target_id: targetId }),
            label: text(input.label, 'label', { max: 255 }) ?? '',
            ...(password === undefined ? {} : { password }),
            ...(expiresAt === undefined ? {} : { expires_at: expiresAt })
          })
        }
      }
      case 'spaces.shares.revoke': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        const shareId = identifier(input.shareId, 'shareId')
        await client.revokeShare(spaceId, shareId)
        return { revoked: true }
      }
      case 'items.list': {
        const input = optionalRecord(raw)
        const sort = text(input.sort, 'sort', { max: 16 })
        if (sort !== undefined && sort !== '' && !SORTS.has(sort)) throw new PayloadError('不支持的排序方式。')
        const result = await client.listItems({
          space_id: input.space_id === undefined ? undefined : identifier(input.space_id, 'space_id'),
          resource_type: text(input.resource_type, 'resource_type', { max: 64 }),
          status: text(input.status, 'status', { max: 16 }),
          project: text(input.project, 'project', { max: 64 }),
          q: text(input.q, 'q', { max: 255 }),
          ...(sort === undefined || sort === '' ? {} : { sort }),
          limit: integerValue(input.limit, 'limit', 1, 200),
          offset: integerValue(input.offset, 'offset', 0, 1_000_000)
        })
        const items = Array.isArray(result?.items) ? result.items.filter(item => !isModelLikeItem(item as unknown as Record<string, unknown>)) : []
        return {
          ...result,
          items,
          total: items.length
        }
      }
      case 'items.get': {
        const input = recordOf(raw)
        return { item: await client.getItem(identifier(input.itemId, 'itemId')) }
      }
      case 'items.raw': {
        const input = recordOf(raw)
        return { raw: await client.getRaw(identifier(input.itemId, 'itemId')) }
      }
      case 'items.create': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        const title = text(input.title, 'title', { required: true, max: 255 })!
        const content = optionalLongText(input.content, 'content', 200_000)
        if (content === undefined || content === '') throw new PayloadError('文档正文不能为空。')
        const resourceType = text(input.resource_type, 'resource_type', { max: 32 }) ?? 'note'
        if (!RESOURCE_TYPES.has(resourceType)) throw new PayloadError('文档类型不受支持。')
        return {
          item: await client.createItem(spaceId, {
            title,
            content,
            description: optionalLongText(input.description, 'description', 10_000) ?? '',
            resource_type: resourceType,
            source_url: text(input.source_url, 'source_url', { max: 1024 }) ?? ''
          })
        }
      }
      case 'items.upload': {
        const input = recordOf(raw)
        const spaceId = identifier(input.spaceId, 'spaceId')
        const filename = text(input.filename, 'filename', { required: true, max: 255 })!
        const bytes = decodeBase64(input.dataBase64)
        return {
          item: await client.uploadFile(spaceId, {
            filename,
            bytes,
            contentType: text(input.contentType, 'contentType', { max: 128 }) || undefined,
            title: text(input.title, 'title', { max: 255 }) || undefined,
            description: optionalLongText(input.description, 'description', 10_000)
          })
        }
      }
      case 'items.delete': {
        const input = recordOf(raw)
        await client.deleteItem(identifier(input.itemId, 'itemId'))
        return { deleted: true }
      }
      case 'items.reindex': {
        const input = recordOf(raw)
        return { item: await client.reindexItem(identifier(input.itemId, 'itemId')) }
      }
      case 'search':
      case 'ask': {
        const input = recordOf(raw)
        const query = text(input.query, 'query', { required: true, max: 2000 })!
        const mode = text(input.mode, 'mode', { max: 16 })
        if (mode !== undefined && mode !== '' && !SEARCH_MODES.has(mode)) throw new PayloadError('不支持的检索模式。')
        const base = {
          query,
          space_ids: stringList(input.space_ids, 'space_ids', 50),
          project: text(input.project, 'project', { max: 64 }),
          limit: integerValue(input.limit, 'limit', 1, 30),
          ...(mode === undefined || mode === '' ? {} : { mode }),
          rerank: booleanValue(input.rerank, 'rerank')
        }
        if (action === 'search') return await client.search(base)
        return await client.ask({
          ...base,
          model: text(input.model, 'model', { max: 128 }),
          include_data_tools: booleanValue(input.include_data_tools, 'include_data_tools')
        })
      }
      case 'save': {
        const input = recordOf(raw)
        const title = text(input.title, 'title', { required: true, max: 255 })!
        const content = optionalLongText(input.content, 'content', 200_000)
        if (content === undefined || content === '') throw new PayloadError('回存内容不能为空。')
        const resourceType = text(input.resource_type, 'resource_type', { max: 32 }) ?? 'analysis'
        if (!SAVE_RESOURCE_TYPES.has(resourceType)) throw new PayloadError('回存类型不受支持。')
        const spaceId = input.space_id === undefined || input.space_id === null || input.space_id === ''
          ? undefined
          : identifier(input.space_id, 'space_id')
        let metadata: Record<string, unknown> | undefined
        if (input.metadata !== undefined && input.metadata !== null) {
          if (typeof input.metadata !== 'object' || Array.isArray(input.metadata)) throw new PayloadError('参数 metadata 格式不正确。')
          if (JSON.stringify(input.metadata).length > 20_000) throw new PayloadError('参数 metadata 过大。')
          metadata = input.metadata as Record<string, unknown>
        }
        return {
          item: await client.save({
            title,
            content,
            ...(spaceId === undefined ? {} : { space_id: spaceId }),
            project: text(input.project, 'project', { max: 64 }),
            resource_type: resourceType,
            source_url: text(input.source_url, 'source_url', { max: 1024 }) ?? '',
            ...(metadata === undefined ? {} : { metadata })
          })
        }
      }
      default:
        throw new PayloadError('不支持的知识库操作。')
    }
  }

  return {
    async handle(action: unknown, payload: unknown) {
      try {
        if (typeof action !== 'string' || action === '' || action.length > 64) throw new PayloadError('不支持的知识库操作。')
        const localAction = ARTIFACT_ACTIONS.has(action)
        const client = getClient()
        if (!localAction && client === undefined) throw new PayloadError('鹏宝账号尚未就绪，请登录后重试。')
        const result = await dispatch(localAction ? undefined as unknown as PengbaoKnowledgeClient : client!, action, payload)
        return { ok: true, result }
      } catch (error) {
        if (error instanceof KnowledgeApiError) {
          return { ok: false, error: error.message, ...(error.status === undefined ? {} : { status: error.status }) }
        }
        if (error instanceof PayloadError) return { ok: false, error: error.message }
        if (typeof error === 'object' && error !== null && 'status' in error && typeof (error as { status?: unknown }).status === 'number') {
          const status = (error as { status: number }).status
          return { ok: false, error: error instanceof Error ? error.message : '知识库操作失败，请稍后重试。', status }
        }
        return { ok: false, error: '知识库操作失败，请稍后重试。' }
      }
    }
  }
}
