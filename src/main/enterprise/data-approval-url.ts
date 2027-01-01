// The only external approval page the desktop shell will open or relay to a
// paired phone. Build links from verified approval/draft ids and a fixed,
// trusted origin/path so runtime data cannot smuggle a foreign origin, a
// downgrade, embedded credentials, duplicate parameters or a forged link.
export const TRUSTED_DATA_APPROVAL_ORIGIN = 'https://data.ecombus.net'
export const TRUSTED_DATA_APPROVAL_PATH = '/report-approvals'
export const TRUSTED_DATA_APPROVAL_URL = `${TRUSTED_DATA_APPROVAL_ORIGIN}${TRUSTED_DATA_APPROVAL_PATH}`

const SAFE_APPROVAL_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/u
const CONTROL_OR_SPACE = /[\s\u0000-\u001f\u007f]/u

export interface TrustedDataApprovalLink {
  approvalId: string
  draftId: string
  href: string
}

export function buildTrustedDataApprovalUrl(approvalId: unknown, draftId: unknown): string | undefined {
  if (typeof approvalId !== 'string' || !SAFE_APPROVAL_ID.test(approvalId)) return undefined
  if (typeof draftId !== 'string' || !SAFE_APPROVAL_ID.test(draftId)) return undefined
  const url = new URL(TRUSTED_DATA_APPROVAL_URL)
  url.searchParams.set('approval_id', approvalId)
  url.searchParams.set('draft_id', draftId)
  return url.href
}

export function parseTrustedDataApprovalUrl(raw: unknown): TrustedDataApprovalLink | undefined {
  if (typeof raw !== 'string' || raw === '' || raw.length > 2048 || CONTROL_OR_SPACE.test(raw)) return undefined
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:') return undefined
  if (parsed.hostname !== 'data.ecombus.net' || parsed.port !== '') return undefined
  if (parsed.username !== '' || parsed.password !== '') return undefined
  if (parsed.hash !== '') return undefined
  if (parsed.pathname !== TRUSTED_DATA_APPROVAL_PATH) return undefined
  const entries = [...parsed.searchParams.entries()]
  if (entries.length !== 2) return undefined
  const approvalEntries = entries.filter(([key]) => key === 'approval_id')
  const draftEntries = entries.filter(([key]) => key === 'draft_id')
  if (approvalEntries.length !== 1 || draftEntries.length !== 1) return undefined
  const approvalId = approvalEntries[0]?.[1] ?? ''
  const draftId = draftEntries[0]?.[1] ?? ''
  const href = buildTrustedDataApprovalUrl(approvalId, draftId)
  if (href === undefined) return undefined
  return { approvalId, draftId, href }
}

/** True for URLs that claim to be a report-approval link (any origin/shape). */
export function isReportApprovalLikeUrl(raw: unknown): boolean {
  if (typeof raw !== 'string' || raw === '') return false
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return /(?:^|[/?#])report-approvals(?:[/?#]|$)|[?&](?:approval_id|draft_id)=/iu.test(raw)
  }
  const segments = parsed.pathname.split('/')
  return segments.includes('report-approvals') ||
    parsed.searchParams.has('approval_id') ||
    parsed.searchParams.has('draft_id')
}
