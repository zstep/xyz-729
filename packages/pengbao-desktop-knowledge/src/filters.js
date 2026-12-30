// Pure classification/filter helpers shared by the library panel views.

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'])
const HTML_EXTENSIONS = new Set(['html', 'htm'])
const PDF_EXTENSIONS = new Set(['pdf'])
const OFFICE_EXTENSIONS = new Set(['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'rtf', 'odt', 'ods', 'odp', 'csv', 'tsv'])
const TEXT_EXTENSIONS = new Set(['md', 'markdown', 'txt'])
const DASHBOARD_TYPES = new Set(['dashboard.web', 'dashboard.native', 'dashboard.superset'])

export function extensionOf(value) {
  if (typeof value !== 'string') return ''
  const clean = value.split(/[?#]/, 1)[0] || ''
  const match = /\.([A-Za-z0-9]+)$/u.exec(clean)
  return match ? match[1].toLowerCase() : ''
}

export function metadataOf(item) {
  return item && typeof item.metadata === 'object' && item.metadata !== null && !Array.isArray(item.metadata)
    ? item.metadata
    : {}
}

export function isModelLikeValue(value) {
  if (typeof value !== 'string' || value.trim() === '') return false
  return /(?:^|[^a-z0-9])(?:semantic|voice|audio)[ _.-]?models?(?:$|[^a-z0-9])|semanticModel|voiceModel|audioModel/iu.test(value)
}

/** True for semantic/voice/audio model records the platform may have indexed by mistake. */
export function isModelAsset(item) {
  if (!item || typeof item !== 'object') return false
  const metadata = metadataOf(item)
  const fields = [
    item.resource_type,
    item.citation_type,
    item.source_ref,
    metadata.asset_kind,
    metadata.kind,
    metadata.type,
    metadata.model_type,
    metadata.source_type
  ]
  if (fields.some(isModelLikeValue)) return true
  const title = typeof item.title === 'string' ? item.title.trim() : ''
  if (/^(?:语义模型|语音模型|音频模型)/u.test(title)) return true
  if (/^(?:semantic|voice|audio) model\b/iu.test(title)) return true
  return false
}

export function filterLibraryItems(items) {
  return (Array.isArray(items) ? items : []).filter(item => !isModelAsset(item))
}

export function filterLibraryHits(hits) {
  return (Array.isArray(hits) ? hits : []).filter(hit => !isModelAsset(hit))
}

export function isTaskArtifactItem(item) {
  if (!item || typeof item !== 'object' || isModelAsset(item)) return false
  const metadata = metadataOf(item)
  const source = typeof metadata.source === 'string' ? metadata.source.toLowerCase() : ''
  if (source === 'task_artifact' || source === 'task-artifact' || source === 'artifact' || source === 'task') return true
  if (typeof metadata.task_id === 'string' && metadata.task_id.trim() !== '') return true
  if (typeof metadata.session_id === 'string' && metadata.session_id.trim() !== '') return true
  if (typeof metadata.task_title === 'string' && metadata.task_title.trim() !== '') return true
  if (typeof metadata.artifact_id === 'string' && metadata.artifact_id.trim() !== '') return true
  if (typeof item.source_ref === 'string' && /^(?:task_artifact|artifact):/iu.test(item.source_ref)) return true
  if (item.resource_type === 'image') return true
  return false
}

export function classifyItemKind(item) {
  if (!item || typeof item !== 'object') return 'other'
  const metadata = metadataOf(item)
  const resourceType = typeof item.resource_type === 'string' ? item.resource_type : ''
  const artifactKind = typeof metadata.artifact_kind === 'string' ? metadata.artifact_kind : ''
  const ext = extensionOf(
    typeof metadata.filename === 'string' && metadata.filename !== ''
      ? metadata.filename
      : typeof item.source_ref === 'string' && /\.[a-z0-9]+$/iu.test(item.source_ref)
        ? item.source_ref
        : typeof item.title === 'string'
          ? item.title
          : ''
  )
  const mime = typeof metadata.mime_type === 'string' ? metadata.mime_type : typeof metadata.content_type === 'string' ? metadata.content_type : ''
  if (resourceType === 'image' || artifactKind === 'image' || IMAGE_EXTENSIONS.has(ext) || /^image\//iu.test(mime)) {
    if (ext === 'svg') return 'image'
    return 'image'
  }
  if (resourceType === 'webpage' || artifactKind === 'html' || artifactKind === 'webpage' || HTML_EXTENSIONS.has(ext) || /^text\/html/iu.test(mime)) return 'webpage'
  if (artifactKind === 'pdf' || PDF_EXTENSIONS.has(ext) || mime === 'application/pdf') return 'pdf'
  if (artifactKind === 'report' || OFFICE_EXTENSIONS.has(ext)) return 'report'
  if (resourceType === 'note') return 'note'
  if (resourceType === 'analysis') return 'analysis'
  if (resourceType === 'document' || TEXT_EXTENSIONS.has(ext)) return 'document'
  if (DASHBOARD_TYPES.has(resourceType)) return 'dashboard'
  return resourceType || 'other'
}

export function classifyArtifactKind(artifact) {
  if (!artifact || typeof artifact !== 'object') return 'file'
  if (isModelAsset(artifact)) return null
  const ext = extensionOf(artifact.filename || artifact.title || '')
  if (artifact.artifact_kind === 'image' || IMAGE_EXTENSIONS.has(ext)) return 'image'
  if (artifact.artifact_kind === 'html' || artifact.resource_type === 'webpage' || HTML_EXTENSIONS.has(ext)) return 'webpage'
  if (artifact.artifact_kind === 'pdf' || PDF_EXTENSIONS.has(ext)) return 'pdf'
  if (artifact.artifact_kind === 'report' || OFFICE_EXTENSIONS.has(ext)) return 'report'
  if (artifact.artifact_kind === 'document' || TEXT_EXTENSIONS.has(ext)) return 'document'
  return 'file'
}

export function isPreviewableKind(kind) {
  return ['image', 'webpage', 'pdf', 'report', 'document', 'note', 'analysis'].includes(kind)
}

export const ITEM_TYPE_FILTERS = ['', 'image', 'webpage', 'pdf', 'report', 'document', 'note', 'analysis', 'dashboard']

const PLATFORM_RESOURCE_FILTERS = new Set(['note', 'document', 'analysis', 'webpage', 'image'])

export function platformResourceFilter(filterKey) {
  return PLATFORM_RESOURCE_FILTERS.has(filterKey) ? filterKey : ''
}

export function matchesTypeFilter(kind, filterKey) {
  if (!filterKey) return true
  if (filterKey === 'dashboard') return kind === 'dashboard'
  return kind === filterKey
}
