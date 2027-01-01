// Phone-safe projection for the optional work-team `businessTask` extension on
// `pengbao-works`, `pengbao-work-detail` and change notifications.
//
// The runtime filters these summaries for the current account, team and bound
// device. The desktop relay applies a second, fail-closed allowlist so that a
// compromised or future runtime cannot leak local paths, credentials or
// unrelated records to a paired phone, and cannot advertise a decision/retry
// action that only exists on a computer-only endpoint.

type Dict = Record<string, unknown>
export type EndpointAllowed = (endpoint: string) => boolean

export interface WorkteamSanitizeOptions {
  endpointAllowed?: EndpointAllowed
}

const isRecord = (value: unknown): value is Dict =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const SAFE_REF = /^[A-Za-z0-9][A-Za-z0-9._:#/-]{0,199}$/u
const SAFE_KEY = /^[A-Za-z][A-Za-z0-9_-]{0,59}$/u
const SAFE_DATA_KEY = /^[a-z][a-z0-9_]{0,59}$/u
const SAFE_ACTION = /^[A-Za-z][A-Za-z0-9_-]{0,39}$/u
const SAFE_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ][0-9:.+-Z]+)?$/u
const SAFE_TIMEZONE = /^[A-Za-z0-9_+./-]{1,64}$/u

const SENSITIVE_RECORD_KEY = /^(?:authorization|cookie|token|api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|passwd|credential|credentials|private[_-]?key|identity[_-]?key|identity[_-]?file|headers|base[_-]?url|home|cwd|work[_-]?dir|working[_-]?directory|local[_-]?path|file[_-]?path|path|dir|directory|folder|file|email|phone|mobile|address|id[_-]?card|bank[_-]?card)$/iu

const SENSITIVE_RECORD_FIELD = /(?:password|passwd|secret|token|credential|api[_-]?key|authorization|cookie|private[_-]?key|identity[_-]?key|local[_-]?path|file[_-]?path|work[_-]?dir|working[_-]?directory|home|cwd|dir(?:ectory)?|folder|file|e?mail|phone|mobile|address|id[_-]?card|bank[_-]?card|user[_-]?id|buyer|customer|receiver|consignee)/iu

const CREDENTIAL_QUERY_KEYS = /^(?:token|access[_-]?token|refresh[_-]?token|id[_-]?token|api[_-]?key|key|secret|password|authorization|cookie|signature|sig)$/iu

const WORK_ITEM_TEXT_KEYS = [
  'id', 'ref', 'botId', 'botName', 'kind', 'status', 'state', 'roomId', 'roomName',
  'parentId', 'rootId', 'title', 'summary', 'resultRef', 'error'
] as const
const WORK_ITEM_TIME_KEYS = ['createdAt', 'updatedAt', 'startedAt', 'finishedAt'] as const

const CALL_TEXT_KEYS = [
  'id', 'parentWorkId', 'childWorkId', 'callerBotId', 'callerName', 'calleeBotId', 'calleeName',
  'roomId', 'status', 'deliveryStatus', 'resultSummary', 'error'
] as const
const CALL_TIME_KEYS = ['createdAt', 'updatedAt', 'settledAt', 'deliveredAt'] as const

const WAIT_TEXT_KEYS = ['id', 'workId', 'kind', 'targetId', 'targetWorkId', 'status'] as const
const WAIT_TIME_KEYS = ['resolvedAt', 'createdAt'] as const

function redactText(input: string): string {
  let text = input
  text = text.replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gu, '[redacted]')
  text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/-]{6,}=*/giu, '[redacted]')
  text = text.replace(/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/gu, '[redacted]')
  text = text.replace(/\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|passwd|secret|token|authorization)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;]+)/giu, '[redacted]')
  text = text.replace(/\b(?:sk|rk|pk|ghp|gho|ghu|ghs|ghr)_?[-A-Za-z0-9_]{16,}\b/gu, '[redacted]')
  text = text.replace(/\bxox[abpr]-[A-Za-z0-9-]{10,}\b/gu, '[redacted]')
  text = text.replace(/\b(https?:\/\/)[^/\s:@]+:[^/\s@]+@/giu, '$1[redacted]@')
  text = text.replace(/(?:file:\/\/)?\/(?:Users|home|private|var\/folders|Volumes|tmp|opt\/[^/\s]+\/home)\/[^\s"'<>|]+/gu, '[redacted]')
  text = text.replace(/(^|[\s("'=])(?:~\/)[^\s"'<>|]+/gu, '$1[redacted]')
  text = text.replace(/\b[A-Za-z]:\\(?:[^\\\s"'<>|]+\\)*[^\\\s"'<>|]*/gu, '[redacted]')
  text = text.replace(/\\\\[A-Za-z0-9._-]+\\[^\s"'<>|]+/gu, '[redacted]')
  return text
}

function safeText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const cleaned = redactText(value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu, ''))
  return cleaned.slice(0, max)
}

function safeToken(value: unknown, max = 80): string | undefined {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) return undefined
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/u.test(value)) return undefined
  return value
}

function safeRef(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 200) return undefined
  if (!SAFE_REF.test(value)) return undefined
  return value
}

function safeNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function safeInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= 1e15 ? value : undefined
}

function safeBool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function safeTime(value: unknown): number | string | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (text.length === 0 || text.length > 64 || /[\u0000-\u001f\u007f]/u.test(text)) return undefined
  return Number.isFinite(Date.parse(text)) ? text : undefined
}

function safeDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value.trim()
  if (text.length === 0 || text.length > 64 || !SAFE_DATE.test(text)) return undefined
  return text
}

function safeStringList(value: unknown, maxItems = 20, maxLength = 500): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: string[] = []
  for (const item of value.slice(0, maxItems)) {
    const text = safeText(item, maxLength)
    if (text !== undefined && text.trim() !== '') out.push(text)
  }
  return out
}

function setText(out: Dict, key: string, value: unknown, max: number): void {
  const text = safeText(value, max)
  if (text !== undefined) out[key] = text
}

function setToken(out: Dict, key: string, value: unknown, max = 80): void {
  const token = safeToken(value, max)
  if (token !== undefined) out[key] = token
}

function setNumber(out: Dict, key: string, value: unknown): void {
  const number = safeNumber(value)
  if (number !== undefined) out[key] = number
}

function setInt(out: Dict, key: string, value: unknown): void {
  const integer = safeInt(value)
  if (integer !== undefined) out[key] = integer
}

function setBool(out: Dict, key: string, value: unknown): void {
  const bool = safeBool(value)
  if (bool !== undefined) out[key] = bool
}

function setTime(out: Dict, key: string, value: unknown): void {
  const time = safeTime(value)
  if (time !== undefined) out[key] = time
}

function safeUrl(value: unknown, max = 2048): string | undefined {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) return undefined
  if (/[\u0000-\u001f\u007f\s]/u.test(value)) return undefined
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
  if (parsed.username !== '' || parsed.password !== '') return undefined
  if (parsed.hostname === '') return undefined
  const kept = new URLSearchParams()
  for (const [key, item] of parsed.searchParams) {
    if (CREDENTIAL_QUERY_KEYS.test(key)) continue
    kept.append(key, item)
  }
  parsed.search = kept.toString()
  parsed.username = ''
  parsed.password = ''
  return parsed.href
}

function isExternalApproval(raw: unknown): boolean {
  if (!isRecord(raw)) return false
  if (raw.external === true || raw.reportApproval === true || raw.report_approval === true) return true
  if (raw.interactiveOnly === true || raw.interactive_only === true) return true
  if (raw.service === 'pengbao-data') return true
  if (typeof raw.draftId === 'string' && raw.draftId !== '') return true
  if (typeof raw.draft_id === 'string' && raw.draft_id !== '') return true
  if (typeof raw.action === 'string' && raw.action.toLowerCase().includes('report')) return true
  return false
}

function sanitizeApprovalUrl(value: unknown, external: boolean): string | undefined {
  const href = safeUrl(value)
  if (href === undefined) return undefined
  if (!external) return href
  try {
    const parsed = new URL(href)
    const segments = parsed.pathname.replace(/\/+$/u, '').split('/')
    if (!segments.includes('report-approvals')) return undefined
    // The trusted data-service page only consumes approval_id/draft_id; drop
    // any other query/fragment so the approval link cannot carry extra input.
    const kept = new URLSearchParams()
    for (const key of ['approval_id', 'draft_id']) {
      const item = parsed.searchParams.get(key)
      if (item !== null && item !== '') kept.set(key, item)
    }
    parsed.search = kept.toString()
    parsed.hash = ''
    return parsed.href
  } catch {
    return undefined
  }
}

function sanitizeRatePair(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setNumber(out, 'order_refund_rate', value.order_refund_rate)
  setNumber(out, 'amount_refund_rate', value.amount_refund_rate)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeOrders(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setInt(out, 'orders', value.orders)
  setNumber(out, 'amount', value.amount)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeThreshold(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setToken(out, 'kind', value.kind, 40)
  setNumber(out, 'value', value.value)
  setToken(out, 'unit', value.unit, 40)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeRecords(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const row of value.slice(0, 10)) {
    if (!isRecord(row)) continue
    const clean: Dict = {}
    let count = 0
    for (const [key, item] of Object.entries(row)) {
      if (count >= 20) break
      if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/u.test(key) || SENSITIVE_RECORD_KEY.test(key) || SENSITIVE_RECORD_FIELD.test(key)) continue
      if (typeof item === 'number') {
        if (!Number.isFinite(item)) continue
        clean[key] = item
      } else if (typeof item === 'boolean' || item === null) {
        clean[key] = item
      } else if (typeof item === 'string') {
        const text = safeText(item, 200)
        if (text === undefined) continue
        clean[key] = text
      } else {
        continue
      }
      count += 1
    }
    if (count > 0) out.push(clean)
  }
  return out.length === 0 ? undefined : out
}

function sanitizeEvidenceSource(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setToken(out, 'project_slug', value.project_slug, 80)
  setToken(out, 'type', value.type, 80)
  if (typeof value.mdl_version === 'number') setNumber(out, 'mdl_version', value.mdl_version)
  else setText(out, 'mdl_version', value.mdl_version, 40)
  const business = safeDate(value.business_date)
  if (business !== undefined) out.business_date = business
  const compare = safeDate(value.compare_date)
  if (compare !== undefined) out.compare_date = compare
  const latest = safeDate(value.latest_business_date)
  if (latest !== undefined) out.latest_business_date = latest
  setToken(out, 'availability', value.availability, 40)
  setInt(out, 'lag_days', value.lag_days)
  for (const key of ['updated_at', 'data_updated_at'] as const) {
    const updated = safeText(value[key], 64)
    if (updated !== undefined && updated.trim() !== '') out[key] = updated
  }
  if (typeof value.citation === 'string') {
    setText(out, 'citation', value.citation, 300)
  } else if (isRecord(value.citation)) {
    const citation: Dict = {}
    setText(citation, 'label', value.citation.label, 200)
    const url = safeUrl(value.citation.url, 500)
    if (url !== undefined) citation.url = url
    if (Object.keys(citation).length > 0) out.citation = citation
  }
  if (isRecord(value.report_draft)) {
    const draftId = safeRef(value.report_draft.id)
    if (draftId !== undefined) out.report_draft = { id: draftId }
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeScalarMap(value: unknown, maxKeys = 40): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  let count = 0
  for (const [key, item] of Object.entries(value)) {
    if (count >= maxKeys) break
    if (!SAFE_KEY.test(key) || SENSITIVE_RECORD_KEY.test(key) || SENSITIVE_RECORD_FIELD.test(key)) continue
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) continue
      out[key] = item
    } else if (typeof item === 'boolean' || item === null) {
      out[key] = item
    } else if (typeof item === 'string') {
      const text = safeText(item, 200)
      if (text === undefined) continue
      out[key] = text
    } else {
      continue
    }
    count += 1
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizePlain(value: unknown, depth: number): unknown {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean' || value === null) return value
  if (typeof value === 'string') return safeText(value, 300)
  if (depth <= 0) return undefined
  if (Array.isArray(value)) {
    const items: unknown[] = []
    for (const item of value.slice(0, 20)) {
      const clean = sanitizePlain(item, depth - 1)
      if (clean !== undefined) items.push(clean)
    }
    return items.length > 0 ? items : undefined
  }
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  for (const [key, item] of Object.entries(value).slice(0, 30)) {
    if (!SAFE_KEY.test(key) && !SAFE_DATA_KEY.test(key)) continue
    if (SENSITIVE_RECORD_KEY.test(key)) continue
    const clean = sanitizePlain(item, depth - 1)
    if (clean !== undefined) out[key] = clean
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeStage(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setText(out, 'label', value.label, 80)
  setNumber(out, 'currentRatePct', value.currentRatePct)
  setNumber(out, 'lastWeekRatePct', value.lastWeekRatePct)
  setNumber(out, 'deltaPp', value.deltaPp)
  setInt(out, 'currentRefunds', value.currentRefunds)
  setInt(out, 'lastWeekRefunds', value.lastWeekRefunds)
  setToken(out, 'status', value.status, 40)
  setBool(out, 'anomaly', value.anomaly)
  setToken(out, 'direction', value.direction, 20)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeStages(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  for (const [key, item] of Object.entries(value).slice(0, 12)) {
    if (!SAFE_KEY.test(key)) continue
    const stage = sanitizeStage(item)
    if (stage !== undefined) out[key] = stage
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeDataDefinitions(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 20)) {
    if (!isRecord(item)) continue
    const clean: Dict = {}
    setToken(clean, 'key', item.key, 60)
    setText(clean, 'label', item.label, 120)
    setText(clean, 'formula', item.formula, 500)
    setText(clean, 'unit', item.unit, 40)
    if (Object.keys(clean).length > 0) out.push(clean)
  }
  return out.length === 0 ? undefined : out
}

function sanitizeAttribution(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setToken(out, 'status', value.status, 40)
  setText(out, 'note', value.note, 1000)
  if (Array.isArray(value.items)) {
    const items: Dict[] = []
    for (const item of value.items.slice(0, 20)) {
      if (!isRecord(item)) continue
      const clean: Dict = {}
      setText(clean, 'stage', item.stage, 80)
      setText(clean, 'text', item.text, 1000)
      if (Object.keys(clean).length > 0) items.push(clean)
    }
    if (items.length > 0) out.items = items
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeCalibres(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  for (const [key, item] of Object.entries(value).slice(0, 20)) {
    if (!SAFE_DATA_KEY.test(key) || !isRecord(item)) continue
    const clean: Dict = {}
    setText(clean, 'label', item.label, 80)
    setToken(clean, 'status', item.status, 40)
    const rates = sanitizeRatePair(item.rates_percent)
    if (rates !== undefined) clean.rates_percent = rates
    const pp = sanitizeRatePair(item.pp_change)
    if (pp !== undefined) clean.pp_change = pp
    if (isRecord(item.previous)) {
      const previous: Dict = {}
      setBool(previous, 'available', item.previous.available)
      const previousRates = sanitizeRatePair(item.previous.rates_percent)
      if (previousRates !== undefined) previous.rates_percent = previousRates
      if (Object.keys(previous).length > 0) clean.previous = previous
    }
    const numerator = sanitizeOrders(item.numerator)
    if (numerator !== undefined) clean.numerator = numerator
    const denominator = sanitizeOrders(item.denominator)
    if (denominator !== undefined) clean.denominator = denominator
    if (Object.keys(clean).length > 0) out[key] = clean
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeAnomaly(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setToken(out, 'code', value.code, 80)
  setToken(out, 'level', value.level, 40)
  setToken(out, 'calibre', value.calibre, 40)
  setToken(out, 'metric', value.metric, 60)
  setNumber(out, 'current_rate_percent', value.current_rate_percent)
  setNumber(out, 'previous_rate_percent', value.previous_rate_percent)
  setNumber(out, 'pp_change', value.pp_change)
  const threshold = sanitizeThreshold(value.threshold)
  if (threshold !== undefined) out.threshold = threshold
  const numerator = sanitizeOrders(value.numerator)
  if (numerator !== undefined) out.numerator = numerator
  const denominator = sanitizeOrders(value.denominator)
  if (denominator !== undefined) out.denominator = denominator
  const source = sanitizeEvidenceSource(value.source)
  if (source !== undefined) out.source = source
  if (isRecord(value.basis)) {
    const basis: Dict = {}
    if (isRecord(value.basis.metrics)) {
      const metrics: Dict = {}
      setNumber(metrics, 'current_rate_percent', value.basis.metrics.current_rate_percent)
      setNumber(metrics, 'previous_rate_percent', value.basis.metrics.previous_rate_percent)
      setNumber(metrics, 'pp_change', value.basis.metrics.pp_change)
      const metricThreshold = sanitizeThreshold(value.basis.metrics.threshold)
      if (metricThreshold !== undefined) metrics.threshold = metricThreshold
      const metricNumerator = sanitizeOrders(value.basis.metrics.numerator)
      if (metricNumerator !== undefined) metrics.numerator = metricNumerator
      const metricDenominator = sanitizeOrders(value.basis.metrics.denominator)
      if (metricDenominator !== undefined) metrics.denominator = metricDenominator
      if (Object.keys(metrics).length > 0) basis.metrics = metrics
    }
    const basisSource = sanitizeEvidenceSource(value.basis.source)
    if (basisSource !== undefined) basis.source = basisSource
    const records = sanitizeRecords(value.basis.records)
    if (records !== undefined) basis.records = records
    setBool(basis, 'records_available', value.basis.records_available)
    setText(basis, 'records_error', value.basis.records_error, 300)
    if (Object.keys(basis).length > 0) out.basis = basis
  }
  const suggestions = safeStringList(value.suggestions)
  if (suggestions !== undefined && suggestions.length > 0) out.suggestions = suggestions
  const factors = safeStringList(value.factors_to_verify)
  if (factors !== undefined && factors.length > 0) out.factors_to_verify = factors
  setText(out, 'causality_note', value.causality_note, 1000)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeAnomalies(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 20)) {
    const anomaly = sanitizeAnomaly(item)
    if (anomaly !== undefined) out.push(anomaly)
  }
  return out.length === 0 ? undefined : out
}

function sanitizeFinding(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setToken(out, 'code', value.code, 80)
  setToken(out, 'level', value.level, 40)
  setToken(out, 'calibre', value.calibre, 40)
  const businessDate = safeDate(value.business_date)
  if (businessDate !== undefined) out.business_date = businessDate
  const latest = safeDate(value.latest_business_date)
  if (latest !== undefined) out.latest_business_date = latest
  setInt(out, 'lag_days', value.lag_days)
  const source = sanitizeEvidenceSource(value.source)
  if (source !== undefined) out.source = source
  if (isRecord(value.basis)) {
    const basis: Dict = {}
    const basisDate = safeDate(value.basis.business_date)
    if (basisDate !== undefined) basis.business_date = basisDate
    const basisLatest = safeDate(value.basis.latest_business_date)
    if (basisLatest !== undefined) basis.latest_business_date = basisLatest
    setInt(basis, 'lag_days', value.basis.lag_days)
    const zero = safeStringList(value.basis.zero_denominator_calibres, 10, 40)
    if (zero !== undefined && zero.length > 0) basis.zero_denominator_calibres = zero
    const basisSource = sanitizeEvidenceSource(value.basis.source)
    if (basisSource !== undefined) basis.source = basisSource
    if (Object.keys(basis).length > 0) out.basis = basis
  }
  const suggestions = safeStringList(value.suggestions)
  if (suggestions !== undefined && suggestions.length > 0) out.suggestions = suggestions
  const factors = safeStringList(value.factors_to_verify)
  if (factors !== undefined && factors.length > 0) out.factors_to_verify = factors
  setText(out, 'causality_note', value.causality_note, 1000)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeFindings(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 20)) {
    const finding = sanitizeFinding(item)
    if (finding !== undefined) out.push(finding)
  }
  return out.length === 0 ? undefined : out
}

function sanitizeEvidence(value: unknown, depth = 0): Dict | undefined {
  if (!isRecord(value) || depth > 2) return undefined
  const out: Dict = {}
  for (const key of ['status', 'dataStatus', 'contract_version', 'contractVersion'] as const) setToken(out, key, value[key], 40)
  if (typeof value.timezone === 'string' && value.timezone.length <= 64 && SAFE_TIMEZONE.test(value.timezone)) out.timezone = value.timezone
  if (typeof value.anomaly === 'boolean') out.anomaly = value.anomaly
  if (typeof value.quiet === 'boolean') out.quiet = value.quiet
  if (typeof value.stale === 'boolean') out.stale = value.stale
  if (typeof value.has_anomalies === 'boolean') out.has_anomalies = value.has_anomalies
  if (typeof value.hasAnomalies === 'boolean') out.hasAnomalies = value.hasAnomalies
  setText(out, 'reason', value.reason, 300)
  setText(out, 'message', value.message, 2000)
  setText(out, 'note', value.note, 1000)
  setText(out, 'attributionNote', value.attributionNote, 1000)
  const asOf = safeTime(value.asOf)
  if (asOf !== undefined) out.asOf = asOf
  const generatedAt = safeTime(value.generatedAt)
  if (generatedAt !== undefined) out.generatedAt = generatedAt
  setNumber(out, 'thresholdPp', value.thresholdPp)
  setInt(out, 'rows', value.rows)
  for (const key of ['businessDate', 'business_date', 'compareDate', 'compare_date'] as const) {
    const date = safeDate(value[key])
    if (date !== undefined) out[key] = date
  }
  const draftId = safeRef(value.reportDraftId)
  if (draftId !== undefined) out.reportDraftId = draftId
  if (isRecord(value.report_draft)) {
    const nestedDraftId = safeRef(value.report_draft.id)
    if (nestedDraftId !== undefined) out.report_draft = { id: nestedDraftId }
  }
  const stages = sanitizeStages(value.stages)
  if (stages !== undefined) out.stages = stages
  const totals = sanitizeScalarMap(value.totals)
  if (totals !== undefined) out.totals = totals
  const zeroDenominator = safeStringList(value.zero_denominator_calibres, 10, 40)
  if (zeroDenominator !== undefined && zeroDenominator.length > 0) out.zero_denominator_calibres = zeroDenominator
  const definitions = sanitizeDataDefinitions(value.dataDefinitions)
  if (definitions !== undefined) out.dataDefinitions = definitions
  const attribution = sanitizeAttribution(value.attribution)
  if (attribution !== undefined) out.attribution = attribution
  const calibres = sanitizeCalibres(value.calibres)
  if (calibres !== undefined) out.calibres = calibres
  const anomalies = sanitizeAnomalies(value.anomalies)
  if (anomalies !== undefined) out.anomalies = anomalies
  const findings = sanitizeFindings(value.findings)
  if (findings !== undefined) out.findings = findings
  const source = sanitizeEvidenceSource(value.source)
  if (source !== undefined) out.source = source
  const calibreDefinition = sanitizePlain(value.calibre_definition ?? value.calibreDefinition, 2)
  if (calibreDefinition !== undefined) out.calibre_definition = calibreDefinition
  if (depth === 0 && isRecord(value.dataService)) {
    const nested = sanitizeEvidence(value.dataService, depth + 1)
    if (nested !== undefined) out.dataService = nested
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeProposed(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setText(out, 'title', value.title, 200)
  setText(out, 'summary', value.summary, 2000)
  const asOf = safeTime(value.asOf)
  if (asOf !== undefined) out.asOf = asOf
  setNumber(out, 'thresholdPp', value.thresholdPp)
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeApproval(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const external = isExternalApproval(value)
  const out: Dict = {}
  for (const key of ['id', 'approvalId', 'approval_id', 'taskId', 'task_id', 'runId', 'run_id', 'pageId', 'page_id', 'draftId', 'draft_id'] as const) {
    const ref = safeRef(value[key])
    if (ref !== undefined) out[key] = ref
  }
  for (const key of ['action', 'status', 'decision', 'service', 'applyStatus', 'apply_status'] as const) setToken(out, key, value[key], 80)
  setText(out, 'reason', value.reason, 500)
  setText(out, 'decisionNote', value.decisionNote, 500)
  for (const key of ['requiresApproval', 'external', 'reportApproval', 'report_approval', 'interactiveOnly', 'interactive_only'] as const) {
    if (typeof value[key] === 'boolean') out[key] = value[key]
  }
  for (const key of ['decidedAt', 'decided_at', 'expiresAt', 'expires_at', 'createdAt', 'created_at'] as const) setTime(out, key, value[key])
  for (const key of ['appliedVersion', 'applied_version'] as const) {
    if (typeof value[key] === 'number') setNumber(out, key, value[key])
    else setText(out, key, value[key], 80)
  }
  if (external) {
    const url = sanitizeApprovalUrl(value.url, true)
    if (url !== undefined) out.url = url
  }
  const proposed = sanitizeProposed(value.proposed ?? value.payload)
  if (proposed !== undefined) out.proposed = proposed
  if (isRecord(value.target)) {
    const target: Dict = {}
    const webpage = safeRef(value.target.webpageId)
    if (webpage !== undefined) target.webpageId = webpage
    const page = safeRef(value.target.pageId)
    if (page !== undefined) target.pageId = page
    if (Object.keys(target).length > 0) out.target = target
  }
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeFollowUp(value: unknown): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setTime(out, 'scheduledFor', value.scheduledFor)
  setBool(out, 'done', value.done)
  const runId = safeRef(value.runId)
  if (runId !== undefined) out.runId = runId
  setToken(out, 'reviewStatus', value.reviewStatus, 40)
  setTime(out, 'reviewedAt', value.reviewedAt)
  return Object.keys(out).length === 0 ? undefined : out
}

interface AllowedActionOptions {
  endpointAllowed: EndpointAllowed
  canDecide: boolean
  external: boolean
  trustedUrl?: string
}

const WORK_ACTION_ACTIONS = new Set(['retry', 'rerun', 'recheck', 'cancel', 'resume', 'abandon'])
const WORK_ACTION_ENDPOINTS = new Set([
  'abandon-work', 'cancel-work', 'goal-control', 'pengbao-work-detail', 'pengbao-works',
  'resume-work', 'resume', 'room-todo', 'state', 'stop-member-work', 'stop-room-work', 'task-cancel'
])
const PRESENTATION_ACTIONS = new Set(['open', 'view', 'refresh', 'detail'])
const KNOWN_ALLOWED_ACTIONS = new Set([
  'approve', 'reject', 'view', 'openExternalApproval', 'open', 'refresh', 'detail',
  ...WORK_ACTION_ACTIONS
])

function sanitizeAllowedActionSpec(
  action: string,
  rawSpec: unknown,
  options: AllowedActionOptions
): Dict | undefined {
  if (!KNOWN_ALLOWED_ACTIONS.has(action)) return undefined
  if (rawSpec === false || rawSpec === null || rawSpec === undefined) return undefined
  let spec: Dict
  if (rawSpec === true) {
    spec = { allowed: true }
  } else if (typeof rawSpec === 'string') {
    spec = { allowed: true, endpoint: rawSpec }
  } else if (isRecord(rawSpec)) {
    spec = rawSpec
  } else {
    return undefined
  }
  let allowed = rawSpec === true || typeof rawSpec === 'string' ? true : spec.allowed === true
  let endpoint: string | undefined
  if (typeof spec.endpoint === 'string') {
    if (options.endpointAllowed(spec.endpoint)) endpoint = spec.endpoint
    else if (allowed) {
      allowed = false
      // Preserve the reason/location when a computer-only endpoint was advertised.
      if (spec.reason === undefined) spec = { ...spec, reason: 'computer_only', where: spec.where ?? 'computer' }
    }
  }
  let reason = safeToken(spec.reason, 40)
  let where = safeToken(spec.where, 40)
  const availableOnComputer = typeof spec.availableOnComputer === 'boolean' ? spec.availableOnComputer : undefined
  let url = typeof spec.url === 'string' ? sanitizeApprovalUrl(spec.url, true) : undefined
  if (action === 'approve' || action === 'reject') {
    if (allowed) {
      if (!options.canDecide) {
        allowed = false
        reason = reason ?? (options.external ? 'interactive_only' : 'not_pending')
        where = where ?? (options.external ? 'pengbao-data' : 'computer')
      } else if (endpoint !== undefined && endpoint !== 'approval-answer') {
        allowed = false
        reason = 'computer_only'
        where = 'computer'
      }
    }
    if (!allowed && options.external) {
      where = where ?? 'pengbao-data'
      reason = reason ?? 'interactive_only'
    }
  } else if (action === 'openExternalApproval') {
    if (allowed) {
      if (!options.external) {
        allowed = false
        reason = reason ?? 'interactive_only'
        where = where ?? 'pengbao-data'
      } else {
        url = url ?? options.trustedUrl
        if (url === undefined) {
          allowed = false
          reason = reason ?? 'interactive_only'
        } else {
          where = where ?? 'pengbao-data'
        }
      }
    }
  } else if (WORK_ACTION_ACTIONS.has(action)) {
    if (allowed) {
      if (endpoint === undefined || !WORK_ACTION_ENDPOINTS.has(endpoint) || !options.endpointAllowed(endpoint)) {
        allowed = false
        reason = reason ?? 'computer_only'
        where = where ?? 'computer'
      }
    }
  } else if (allowed) {
    if (endpoint !== undefined && !options.endpointAllowed(endpoint)) {
      allowed = false
      reason = reason ?? 'computer_only'
      where = where ?? 'computer'
    } else if (endpoint === undefined && !PRESENTATION_ACTIONS.has(action)) {
      return undefined
    }
  }
  if (options.external && url === undefined && (action === 'approve' || action === 'reject' || action === 'openExternalApproval')) {
    url = options.trustedUrl
  }
  const out: Dict = { allowed }
  if (allowed && endpoint !== undefined) out.endpoint = endpoint
  if (reason !== undefined) out.reason = reason
  if (where !== undefined) out.where = where
  if (availableOnComputer !== undefined) out.availableOnComputer = availableOnComputer
  if (url !== undefined) out.url = url
  return out
}

function sanitizeAllowedActions(value: unknown, options: AllowedActionOptions): unknown {
  if (Array.isArray(value)) {
    const out: Dict[] = []
    for (const item of value.slice(0, 40)) {
      let action: unknown
      let spec: unknown
      if (typeof item === 'string') {
        action = item
        spec = true
      } else if (isRecord(item)) {
        action = item.action ?? item.name ?? item.id
        spec = item
      } else {
        continue
      }
      if (typeof action !== 'string' || !SAFE_ACTION.test(action)) continue
      const clean = sanitizeAllowedActionSpec(action, spec, options)
      if (clean !== undefined) out.push({ action, ...clean })
    }
    return out.length === 0 ? undefined : out
  }
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  for (const [action, spec] of Object.entries(value).slice(0, 40)) {
    if (!SAFE_ACTION.test(action)) continue
    const clean = sanitizeAllowedActionSpec(action, spec, options)
    if (clean !== undefined) out[action] = clean
  }
  return Object.keys(out).length === 0 ? undefined : out
}

const DEFAULT_ACTION_ENDPOINTS = new Set([
  'abandon-work', 'answer-question', 'approval-answer', 'cancel-work', 'chat',
  'dismiss-question', 'dismiss-view', 'goal-control', 'goal-draft', 'notices',
  'pengbao-work-detail', 'pengbao-works', 'resume-work', 'room-chat', 'room-todo',
  'schedules', 'send', 'state', 'stop-member-work', 'stop-room-work', 'task-cancel',
  'task-note', 'view-reply'
])

const defaultEndpointAllowed: EndpointAllowed = endpoint => DEFAULT_ACTION_ENDPOINTS.has(endpoint)

export function sanitizeBusinessTask(
  value: unknown,
  options: WorkteamSanitizeOptions = {}
): Dict | undefined {
  if (!isRecord(value)) return undefined
  const endpointAllowed = options.endpointAllowed ?? defaultEndpointAllowed
  const rawApproval = value.approval
  const approval = sanitizeApproval(rawApproval)
  const external = isExternalApproval(rawApproval)
  const taskId = safeRef(value.taskId ?? value.task_id)
  const runId = safeRef(value.runId ?? value.run_id)
  if (taskId === undefined && runId === undefined) return undefined
  const out: Dict = {}
  if (taskId !== undefined) out.taskId = taskId
  if (runId !== undefined) out.runId = runId
  out.status = safeToken(value.status, 40) ?? 'unknown'
  setText(out, 'title', value.title, 200)
  setText(out, 'message', value.message, 4000)
  setText(out, 'error', value.error, 1000)
  const evidence = sanitizeEvidence(value.evidence)
  if (evidence !== undefined) out.evidence = evidence
  const followUp = sanitizeFollowUp(value.followUp)
  if (followUp !== undefined) out.followUp = followUp
  if (approval !== undefined) out.approval = approval
  const pending = approval === undefined || approval.status === undefined || approval.status === 'pending'
  if (external && approval !== undefined && typeof approval.url === 'string') {
    try {
      const target = new URL(approval.url)
      const queryApproval = target.searchParams.get('approval_id')
      const queryDraft = target.searchParams.get('draft_id')
      const expectedApproval = typeof approval.approvalId === 'string'
        ? approval.approvalId
        : typeof approval.id === 'string' ? approval.id : undefined
      const expectedDraft = typeof approval.draftId === 'string' ? approval.draftId : undefined
      if ((queryApproval !== null && expectedApproval !== undefined && queryApproval !== expectedApproval) ||
        (queryDraft !== null && expectedDraft !== undefined && queryDraft !== expectedDraft)) {
        delete approval.url
      }
    } catch {
      delete approval.url
    }
  }
  const allowedActions = sanitizeAllowedActions(value.allowedActions ?? value.allowed_actions, {
    endpointAllowed,
    canDecide: !external && pending,
    external,
    ...(typeof approval?.url === 'string' ? { trustedUrl: approval.url } : {})
  })
  if (allowedActions !== undefined) out.allowedActions = allowedActions
  return out
}

function sanitizeWorkItem(value: unknown, options: WorkteamSanitizeOptions): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  for (const key of WORK_ITEM_TEXT_KEYS) {
    const text = safeText(value[key], key === 'summary' ? 1000 : key === 'title' ? 500 : key === 'error' ? 1000 : 200)
    if (text !== undefined) out[key] = text
  }
  for (const key of WORK_ITEM_TIME_KEYS) setTime(out, key, value[key])
  const businessTask = sanitizeBusinessTask(value.businessTask ?? value.business_task, options)
  if (businessTask !== undefined) out.businessTask = businessTask
  return Object.keys(out).length === 0 ? undefined : out
}

function sanitizeWorkCalls(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 200)) {
    if (!isRecord(item)) continue
    const clean: Dict = {}
    for (const key of CALL_TEXT_KEYS) {
      const text = safeText(item[key], key === 'resultSummary' ? 1000 : key === 'error' ? 1000 : 200)
      if (text !== undefined) clean[key] = text
    }
    for (const key of CALL_TIME_KEYS) setTime(clean, key, item[key])
    if (Object.keys(clean).length > 0) out.push(clean)
  }
  return out
}

function sanitizeWorkWaits(value: unknown): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 200)) {
    if (!isRecord(item)) continue
    const clean: Dict = {}
    for (const key of WAIT_TEXT_KEYS) {
      const text = safeText(item[key], 200)
      if (text !== undefined) clean[key] = text
    }
    for (const key of WAIT_TIME_KEYS) setTime(clean, key, item[key])
    if (Object.keys(clean).length > 0) out.push(clean)
  }
  return out
}

function sanitizeWorkInbox(value: unknown, options: WorkteamSanitizeOptions): Dict[] | undefined {
  if (!Array.isArray(value)) return undefined
  const out: Dict[] = []
  for (const item of value.slice(0, 100)) {
    if (!isRecord(item)) continue
    const clean: Dict = {}
    setInt(clean, 'seq', item.seq)
    setText(clean, 'kind', item.kind, 60)
    setText(clean, 'status', item.status, 60)
    setText(clean, 'senderBotId', item.senderBotId, 200)
    setText(clean, 'bodyPreview', item.bodyPreview, 400)
    setTime(clean, 'createdAt', item.createdAt)
    const businessTask = sanitizeBusinessTask(item.businessTask ?? item.business_task, options)
    if (businessTask !== undefined) clean.businessTask = businessTask
    if (Object.keys(clean).length > 0) out.push(clean)
  }
  return out
}

export function sanitizeNoticesValue(
  value: unknown,
  options: WorkteamSanitizeOptions = {}
): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  setText(out, 'boot', value.boot, 200)
  if (typeof value.seq === 'number') setNumber(out, 'seq', value.seq)
  setBool(out, 'reset', value.reset)
  const notices: Dict[] = []
  if (Array.isArray(value.notices)) {
    for (const item of value.notices.slice(0, 100)) {
      if (!isRecord(item)) continue
      const clean: Dict = {}
      setInt(clean, 'seq', item.seq)
      setText(clean, 'kind', item.kind, 60)
      setText(clean, 'botId', item.botId, 200)
      setText(clean, 'name', item.name, 200)
      setText(clean, 'roomId', item.roomId, 200)
      setText(clean, 'title', item.title, 200)
      setText(clean, 'sessionId', item.sessionId, 200)
      setText(clean, 'text', item.text, 2000)
      setTime(clean, 'time', item.time)
      const businessTask = sanitizeBusinessTask(item.businessTask ?? item.business_task, options)
      if (businessTask !== undefined) clean.businessTask = businessTask
      if (Object.keys(clean).length > 0) notices.push(clean)
    }
  }
  out.notices = notices
  return out
}

export function sanitizeWorkListValue(
  value: unknown,
  options: WorkteamSanitizeOptions = {}
): Dict | undefined {
  if (!isRecord(value)) return undefined
  const works: Dict[] = []
  if (Array.isArray(value.works)) {
    for (const item of value.works.slice(0, 200)) {
      const work = sanitizeWorkItem(item, options)
      if (work !== undefined) works.push(work)
    }
  }
  return {
    works,
    calls: sanitizeWorkCalls(value.calls) ?? [],
    waits: sanitizeWorkWaits(value.waits) ?? []
  }
}

export function sanitizeWorkDetailValue(
  value: unknown,
  options: WorkteamSanitizeOptions = {}
): Dict | undefined {
  if (!isRecord(value)) return undefined
  const out: Dict = {}
  const work = sanitizeWorkItem(value.work, options)
  if (work !== undefined) out.work = work
  out.calls = sanitizeWorkCalls(value.calls) ?? []
  out.waits = sanitizeWorkWaits(value.waits) ?? []
  out.inbox = sanitizeWorkInbox(value.inbox, options) ?? []
  const businessTask = sanitizeBusinessTask(value.businessTask ?? value.business_task, options)
  if (businessTask !== undefined) out.businessTask = businessTask
  return out
}
