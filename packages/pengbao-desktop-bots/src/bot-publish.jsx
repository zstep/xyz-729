import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/u
const PACKAGE_ID_RE = /^[a-z][a-z0-9._-]{2,99}$/u

const TITLE_MAX = 80
const DESCRIPTION_MAX = 2000
const LICENSE_MAX = 64

export const DEFAULT_CATEGORIES = Object.freeze([
  { id: 'general', labelKey: 'publish.categoryGeneral' },
  { id: 'office', labelKey: 'publish.categoryOffice' },
  { id: 'data', labelKey: 'publish.categoryData' },
  { id: 'design', labelKey: 'publish.categoryDesign' },
  { id: 'development', labelKey: 'publish.categoryDevelopment' },
  { id: 'sales', labelKey: 'publish.categorySales' },
  { id: 'finance', labelKey: 'publish.categoryFinance' },
  { id: 'hr', labelKey: 'publish.categoryHr' },
  { id: 'other', labelKey: 'publish.categoryOther' }
])

const EMPTY_FORM = Object.freeze({
  scope: '',
  teamId: '',
  title: '',
  descriptionZh: '',
  descriptionEn: '',
  category: '',
  license: '',
  version: ''
})

const IDLE_EXPORT = Object.freeze({ status: 'idle', manifest: null, files: null, error: null })
const IDLE_AUDIENCE = Object.freeze({ status: 'idle', data: null, error: null })

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

/**
 * Increments the patch number of a SemVer string (`1.2.3` → `1.2.4`).
 * Prerelease/build suffixes are dropped; invalid versions return ''.
 */
export function bumpPatch(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/u.exec(typeof version === 'string' ? version.trim() : '')
  if (!match) return ''
  return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`
}

/**
 * A legal package id for the runtime's export preflight. Existing market
 * entries keep their package id; a new Bot uses its normalized Bot id, which
 * the submit metadata also supplies.
 */
export function exportPackageId(botId, existing) {
  const pinned = firstString(existing?.packageId)
  if (PACKAGE_ID_RE.test(pinned)) return pinned
  let candidate = firstString(botId)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/gu, '-')
    .replace(/^[^a-z]+/u, '')
    .replace(/-{2,}/gu, '-')
  if (candidate === '') candidate = 'bot'
  if (candidate.length < 3) candidate = `${candidate}-bot`
  candidate = candidate.slice(0, 100).replace(/[-._]+$/u, '')
  return PACKAGE_ID_RE.test(candidate) ? candidate : 'bot'
}

/** A legal SemVer for the export preflight; submit uses the form version. */
export function exportVersion(existing) {
  if (isObject(existing)) {
    const next = bumpPatch(existing.version)
    if (next !== '') return next
  }
  return '0.1.0'
}

function localeTagOf(locale) {
  if (typeof locale === 'string' && locale.trim() !== '') return locale.trim()
  if (!isObject(locale)) return ''
  try {
    if (typeof locale.getSnapshot === 'function') {
      const snapshot = locale.getSnapshot()
      if (typeof snapshot === 'string' && snapshot.trim() !== '') return snapshot.trim()
      if (isObject(snapshot) && typeof snapshot.active === 'string' && snapshot.active.trim() !== '') return snapshot.active.trim()
    }
  } catch {
    // Fall through to the other locale shapes.
  }
  if (typeof locale.active === 'string' && locale.active.trim() !== '') return locale.active.trim()
  if (typeof locale.language === 'string' && locale.language.trim() !== '') return locale.language.trim()
  return ''
}

function probeLocaleFromTranslator(t) {
  if (typeof t !== 'function') return ''
  try {
    const probe = t('market.tabAll')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === resolveMessage('zh', 'market.tabAll')) return 'zh-CN'
    if (probe === resolveMessage('en', 'market.tabAll')) return 'en'
    return /[\u3400-\u9fff]/u.test(probe) ? 'zh-CN' : 'en'
  } catch {
    return ''
  }
}

function useTranslator(locale, t) {
  const subscribe = React.useCallback(listener => {
    if (locale && typeof locale.subscribe === 'function') {
      const unsubscribe = locale.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [locale])
  const getSnapshot = React.useCallback(() => localeTagOf(locale), [locale])
  const active = React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active || probeLocaleFromTranslator(t) || 'en', key, params)
  }, [t, active])
}

function detailOf(error) {
  if (typeof error === 'string') return error.trim()
  if (!isObject(error)) return ''
  return firstString(error.detail, error.serverError, error.error, error.message)
}

function isUnscopedError(error) {
  if (!isObject(error)) return false
  const status = typeof error.status === 'number' && Number.isFinite(error.status) ? error.status : 0
  const code = typeof error.code === 'string' && error.code.trim() !== '' ? error.code.trim() : ''
  if (status > 0) return false
  return code === '' || code === 'bot/error'
}

function exportErrorText(tr, error) {
  if (isObject(error)) {
    if (error.status === 401) return tr('error.relogin')
    const mapped = errorMessage(tr, error)
    if (mapped !== tr('error.failed') && mapped !== 'error.failed') return mapped
    if (isUnscopedError(error)) return tr('error.failed')
    const detail = detailOf(error)
    if (detail !== '') return `${tr('publish.exportFailed')} ${detail}`
  }
  return tr('publish.exportFailed')
}

function audienceErrorText(tr, error) {
  if (isObject(error)) {
    if (error.status === 401) return tr('error.relogin')
    const mapped = errorMessage(tr, error)
    if (mapped !== tr('error.failed') && mapped !== 'error.failed') return mapped
    if (isUnscopedError(error)) return tr('error.failed')
    const detail = detailOf(error)
    if (detail !== '') return `${tr('publish.audienceFailed')} ${detail}`
  }
  return tr('publish.audienceFailed')
}

function publishErrorText(tr, error) {
  if (!isObject(error)) return tr('error.failed')
  if (error.status === 401) return tr('error.relogin')
  if (error.status === 403 || error.status === 409) {
    const detail = detailOf(error)
    if (detail !== '') return detail
  }
  const mapped = errorMessage(tr, error)
  if (mapped !== tr('error.failed') && mapped !== 'error.failed') return mapped
  if (isUnscopedError(error)) return tr('error.failed')
  const detail = detailOf(error)
  return detail !== '' ? detail : tr('error.failed')
}

function categoryIdOf(category) {
  if (typeof category === 'string') return category.trim()
  if (isObject(category) && typeof category.id === 'string') return category.id.trim()
  return ''
}

function categoryLabel(category, zh) {
  if (typeof category === 'string') return category
  if (!isObject(category)) return ''
  if (typeof category.name === 'string' && category.name.trim() !== '') return category.name.trim()
  if (isObject(category.name)) {
    const name = zh
      ? firstString(category.name.zh, category.name.en)
      : firstString(category.name.en, category.name.zh)
    if (name !== '') return name
  }
  return firstString(category.label, category.id)
}

function categoryOptionsOf(categories, zh, tr) {
  if (Array.isArray(categories) && categories.length > 0) {
    const options = []
    for (const category of categories) {
      const id = categoryIdOf(category)
      if (id === '') continue
      options.push({ id, label: categoryLabel(category, zh) || id })
    }
    if (options.length > 0) return options
  }
  return DEFAULT_CATEGORIES.map(category => ({ id: category.id, label: tr(category.labelKey) }))
}

function scopeLabelOf(scope, tr) {
  return scope === 'enterprise' ? tr('publish.scopeEnterprise') : tr('publish.scopeTeam')
}

function initialForm(existing) {
  if (!isObject(existing)) return { ...EMPTY_FORM }
  return {
    scope: firstString(existing.scope, existing.sourceType),
    teamId: firstString(existing.teamId),
    title: firstString(existing.title, existing.name),
    descriptionZh: '',
    descriptionEn: firstString(existing.descriptionEn),
    category: '',
    license: '',
    version: bumpPatch(existing.version)
  }
}

function mergeManifestDefaults(prev, manifest, existing, touched) {
  const next = { ...prev }
  const setIfEmpty = (key, value) => {
    if (touched.has(key)) return
    if (typeof next[key] === 'string' && next[key].trim() !== '') return
    if (typeof value === 'string' && value !== '') next[key] = value
  }
  setIfEmpty('title', firstString(existing?.title, existing?.name, manifest.name))
  setIfEmpty('descriptionZh', firstString(manifest.description, existing?.descriptionZh))
  setIfEmpty('descriptionEn', firstString(existing?.descriptionEn, manifest.descriptionEn))
  const manifestCategory = firstString(manifest.category)
  const categoryDefault = manifestCategory !== '' && manifestCategory !== 'other'
    ? manifestCategory
    : firstString(existing?.category, manifestCategory, 'other')
  setIfEmpty('category', categoryDefault)
  const manifestLicense = firstString(manifest.license)
  const licenseDefault = manifestLicense !== '' && manifestLicense !== 'Internal'
    ? manifestLicense
    : firstString(existing?.license, manifestLicense, 'Internal')
  setIfEmpty('license', licenseDefault)
  const versionDefault = existing
    ? (bumpPatch(existing.version) || firstString(manifest.version))
    : firstString(manifest.version)
  setIfEmpty('version', versionDefault)
  return next
}

function teamsOf(audience, existing) {
  const raw = isObject(audience) && Array.isArray(audience.teams) ? audience.teams : []
  const list = []
  const seen = new Set()
  for (const team of raw) {
    if (!isObject(team)) continue
    const id = firstString(team.id)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    list.push({ id, name: firstString(team.name, id) })
  }
  const isAdmin = firstString(audience?.user?.role).toLowerCase() === 'admin'
  const existingTeamId = firstString(existing?.teamId)
  if (existingTeamId !== '' && !seen.has(existingTeamId) && isAdmin) {
    list.unshift({
      id: existingTeamId,
      name: firstString(existing?.teamName, existing?.team, existingTeamId)
    })
  }
  return list
}

function allowedScopesOf(audience) {
  if (!isObject(audience)) return []
  const role = firstString(audience.user?.role).toLowerCase()
  const isAdmin = role === 'admin'
  const rawScopes = Array.isArray(audience.capabilities?.botScopes)
    ? audience.capabilities.botScopes
    : []
  const scopes = []
  for (const scope of rawScopes) {
    if (scope !== 'team' && scope !== 'enterprise') continue
    if (scope === 'enterprise' && !isAdmin) continue
    if (!scopes.includes(scope)) scopes.push(scope)
  }
  return scopes
}

/**
 * Publish/share dialog. Exports the local Bot template on open, previews the
 * publishable content, collects the market metadata and publishes it with the
 * audience scope allowed for the current account.
 */
export function BotPublishDialog({
  open,
  bot,
  existing = null,
  bots,
  runtime,
  api,
  t: tProp,
  locale,
  categories,
  onClose,
  onPublished
}) {
  void bots
  const tr = useTranslator(locale, tProp)
  const zh = /^zh/i.test(String(localeTagOf(locale) || probeLocaleFromTranslator(tProp) || ''))
  const botId = isObject(bot) ? firstString(bot.id) : ''
  const existingKey = isObject(existing)
    ? `${firstString(existing.packageId, existing.id)}@${firstString(existing.version)}`
    : ''
  const existingRef = React.useRef(existing)
  existingRef.current = existing

  const [exportAttempt, setExportAttempt] = React.useState(0)
  const [audienceAttempt, setAudienceAttempt] = React.useState(0)
  const [exportState, setExportState] = React.useState(IDLE_EXPORT)
  const [audienceState, setAudienceState] = React.useState(IDLE_AUDIENCE)
  const [form, setForm] = React.useState(() => (open ? initialForm(existing) : { ...EMPTY_FORM }))
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const touchedRef = React.useRef(new Set())

  React.useEffect(() => {
    if (!open) {
      touchedRef.current = new Set()
      setExportState(IDLE_EXPORT)
      setAudienceState(IDLE_AUDIENCE)
      setForm({ ...EMPTY_FORM })
      setBusy(false)
      setError('')
      return
    }
    touchedRef.current = new Set()
    setBusy(false)
    setError('')
    setForm(initialForm(existingRef.current))
  }, [open, botId, existingKey])

  React.useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setExportState({ status: 'loading', manifest: null, files: null, error: null })
    if (botId === '' || !runtime || typeof runtime.exportTemplate !== 'function') {
      setExportState({ status: 'error', manifest: null, files: null, error: null })
      return undefined
    }
    const defaults = {
      packageId: exportPackageId(botId, existingRef.current),
      version: exportVersion(existingRef.current)
    }
    Promise.resolve()
      .then(() => runtime.exportTemplate(botId, defaults))
      .then(result => {
        if (cancelled) return
        if (!isObject(result) || !isObject(result.manifest) || !isObject(result.files)) {
          setExportState({ status: 'error', manifest: null, files: null, error: null })
          return
        }
        const files = result.files
        setExportState({ status: 'ready', manifest: result.manifest, files, error: null })
        setForm(prev => mergeManifestDefaults(prev, result.manifest, existingRef.current, touchedRef.current))
      }, failure => {
        if (cancelled) return
        setExportState({ status: 'error', manifest: null, files: null, error: failure ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [open, botId, runtime, exportAttempt])

  React.useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setAudienceState({ status: 'loading', data: null, error: null })
    if (!api || typeof api.audience !== 'function') {
      setAudienceState({ status: 'error', data: null, error: null })
      return undefined
    }
    Promise.resolve()
      .then(() => api.audience())
      .then(result => {
        if (cancelled) return
        if (!isObject(result)) {
          setAudienceState({ status: 'error', data: null, error: null })
          return
        }
        setAudienceState({ status: 'ready', data: result, error: null })
      }, failure => {
        if (cancelled) return
        setAudienceState({ status: 'error', data: null, error: failure ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [open, api, audienceAttempt])

  const audience = audienceState.status === 'ready' ? audienceState.data : null
  const allowedScopes = React.useMemo(() => allowedScopesOf(audience), [audience])
  const scopeKey = allowedScopes.join('|')
  const teamList = React.useMemo(() => teamsOf(audience, existing), [audience, existingKey])
  const teamsKey = teamList.map(team => team.id).join('|')

  React.useEffect(() => {
    if (!open || audienceState.status !== 'ready') return
    setForm(prev => {
      if (allowedScopes.includes(prev.scope)) return prev
      const preferred = firstString(existingRef.current?.scope, existingRef.current?.sourceType)
      const nextScope = allowedScopes.includes(preferred) ? preferred : (allowedScopes[0] ?? '')
      if (nextScope === prev.scope) return prev
      return { ...prev, scope: nextScope }
    })
  }, [open, audienceState.status, audienceState.data, scopeKey])

  React.useEffect(() => {
    if (!open || audienceState.status !== 'ready') return
    setForm(prev => {
      if (prev.scope !== 'team' || prev.teamId === '') return prev
      if (teamList.some(team => team.id === prev.teamId)) return prev
      return { ...prev, teamId: '' }
    })
  }, [open, audienceState.status, audienceState.data, teamsKey])

  React.useEffect(() => {
    if (!open) return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    if (!doc || typeof doc.addEventListener !== 'function') return undefined
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc') && !busy) {
        if (typeof event.preventDefault === 'function') {
          try {
            event.preventDefault()
          } catch {
            // Ignore non-cancelable synthetic events.
          }
        }
        onClose?.()
      }
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => {
      doc.removeEventListener('keydown', onKeyDown)
    }
  }, [open, busy, onClose])

  const manifest = exportState.status === 'ready' && isObject(exportState.manifest) ? exportState.manifest : null
  const exportReady = manifest !== null && isObject(exportState.files)
  const audienceReady = audienceState.status === 'ready'
  const skillsCount = Array.isArray(manifest?.skills) ? manifest.skills.length : 0
  const connectorsCount = Array.isArray(manifest?.connectors) ? manifest.connectors.length : 0
  const tasksCount = Array.isArray(manifest?.tasks) ? manifest.tasks.length : 0
  const workdirCount = Array.isArray(manifest?.workdirInit) ? manifest.workdirInit.length : 0

  const trimmed = {
    teamId: form.teamId.trim(),
    title: form.title.trim(),
    descriptionZh: form.descriptionZh.trim(),
    descriptionEn: form.descriptionEn.trim(),
    category: form.category.trim(),
    license: form.license.trim(),
    version: form.version.trim()
  }
  const titleValid = trimmed.title.length >= 1 && trimmed.title.length <= TITLE_MAX
  const descriptionZhValid = trimmed.descriptionZh.length >= 1 && trimmed.descriptionZh.length <= DESCRIPTION_MAX
  const descriptionEnValid = trimmed.descriptionEn.length <= DESCRIPTION_MAX
  const licenseValid = trimmed.license.length >= 1 && trimmed.license.length <= LICENSE_MAX
  const versionValid = SEMVER_RE.test(trimmed.version)
  const scopeValid = allowedScopes.includes(form.scope)
  const teamValid = form.scope === 'team'
    ? (teamList.length > 0 && trimmed.teamId !== '' && teamList.some(team => team.id === trimmed.teamId))
    : true
  const canSubmit = !busy
    && exportReady
    && audienceReady
    && scopeValid
    && teamValid
    && titleValid
    && descriptionZhValid
    && descriptionEnValid
    && licenseValid
    && versionValid
    && trimmed.category !== ''
    && typeof api?.publish === 'function'

  const categoryOptions = React.useMemo(() => {
    const options = categoryOptionsOf(categories, zh, tr)
    if (trimmed.category !== '' && !options.some(option => option.id === trimmed.category)) {
      return [...options, { id: trimmed.category, label: trimmed.category }]
    }
    return options
  }, [categories, zh, tr, trimmed.category])

  if (!open) return null

  const publishError = error
  const exportError = exportState.status === 'error' ? exportErrorText(tr, exportState.error) : ''
  const audienceError = audienceState.status === 'error' ? audienceErrorText(tr, audienceState.error) : ''
  const shownError = publishError !== '' ? publishError : (exportError !== '' ? exportError : audienceError)

  function updateField(field, value) {
    touchedRef.current.add(field)
    setError('')
    setForm(prev => ({ ...prev, [field]: value }))
  }

  function handleClose() {
    if (busy) return
    onClose?.()
  }

  async function handleSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault()
    if (!canSubmit || busy) return
    setBusy(true)
    setError('')
    const meta = {
      packageId: firstString(existing?.packageId, manifest.id),
      version: trimmed.version,
      scope: form.scope,
      ...(form.scope === 'team' ? { teamId: trimmed.teamId } : {}),
      title: trimmed.title,
      descriptionZh: trimmed.descriptionZh,
      descriptionEn: trimmed.descriptionEn,
      category: trimmed.category,
      license: trimmed.license
    }
    const template = { manifest, files: exportState.files }
    try {
      const result = await api.publish({ template, meta })
      const publishedBot = isObject(result) && isObject(result.bot) ? result.bot : bot
      const publishedVersion = isObject(result) && typeof result.version === 'string' && result.version.trim() !== ''
        ? result.version.trim()
        : meta.version
      setBusy(false)
      try {
        await onPublished?.({ bot: publishedBot, version: publishedVersion, scope: meta.scope })
      } catch {
        // Parent bookkeeping must not reopen the dialog as failed.
      }
      onClose?.()
    } catch (failure) {
      setBusy(false)
      setError(publishErrorText(tr, failure))
    }
  }

  const botName = firstString(bot?.name, existing?.title)

  return (
    <div
      className="dshBotsModalBackdrop"
      data-dsh-bots="publish"
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) handleClose()
      }}
    >
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-publish-title"
        data-bot-dialog="publish"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-publish-title" className="dshBotsModalTitle">{tr('publish.title')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-publish-close
            disabled={busy}
            onClick={handleClose}
          >
            {tr('common.close')}
          </button>
        </div>
        <form className="dshBotsModalForm" onSubmit={handleSubmit} noValidate>
          <div className="dshBotsModalBody">
            {botName !== '' ? (
              <p className="dshBotsHint" data-publish-bot>{tr('publish.botLabel', { name: botName })}</p>
            ) : null}
            {exportState.status === 'loading' || exportState.status === 'idle' ? (
              <p className="dshBotsHint" role="status" data-publish-export-status="loading">{tr('publish.exporting')}</p>
            ) : null}
            {exportState.status === 'error' ? (
              <div className="dshBotsRow" data-publish-export-error>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-publish-export-retry
                  disabled={busy}
                  onClick={() => setExportAttempt(prev => prev + 1)}
                >
                  {tr('publish.retryExport')}
                </button>
              </div>
            ) : null}
            {manifest !== null ? (
              <div className="dshBotsGroup" data-publish-preview>
                <div className="dshBotsGroupTitle">{tr('publish.previewTitle')}</div>
                <ul className="dshBotsList">
                  <li className="dshBotsListItem" data-publish-count="skills">
                    {tr('publish.previewSkills', { count: skillsCount })}
                  </li>
                  <li className="dshBotsListItem" data-publish-count="connectors">
                    {tr('publish.previewConnectors', { count: connectorsCount })}
                  </li>
                  <li className="dshBotsListItem" data-publish-count="tasks">
                    {tr('publish.previewTasks', { count: tasksCount })}
                  </li>
                  <li className="dshBotsListItem" data-publish-count="workdir">
                    {tr('publish.previewWorkdir', { count: workdirCount })}
                  </li>
                </ul>
              </div>
            ) : null}
            <p className="dshBotsHint" data-publish-excluded>{tr('publish.excludedNote')}</p>
            <div className="dshBotsField" data-publish-scope-field>
              <label htmlFor="dsh-bots-publish-scope">{tr('publish.scope')}</label>
              {audienceState.status === 'loading' || audienceState.status === 'idle' ? (
                <p className="dshBotsHint">{tr('common.loading')}</p>
              ) : null}
              {audienceState.status === 'error' ? (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-publish-audience-retry
                  disabled={busy}
                  onClick={() => setAudienceAttempt(prev => prev + 1)}
                >
                  {tr('publish.retryAudience')}
                </button>
              ) : null}
              {audienceState.status === 'ready' && allowedScopes.length > 0 ? (
                <select
                  id="dsh-bots-publish-scope"
                  data-publish-field="scope"
                  data-publish-scope-fixed={allowedScopes.length === 1 ? allowedScopes[0] : undefined}
                  value={allowedScopes.length === 1 ? allowedScopes[0] : form.scope}
                  disabled={busy || allowedScopes.length === 1}
                  onChange={event => updateField('scope', event.target.value)}
                >
                  {allowedScopes.map(scope => (
                    <option key={scope} value={scope}>{scopeLabelOf(scope, tr)}</option>
                  ))}
                </select>
              ) : null}
              {audienceState.status === 'ready' && allowedScopes.length === 0 ? (
                <p className="dshBotsHint" data-publish-no-scopes>{tr('publish.noScopes')}</p>
              ) : null}
            </div>
            {form.scope === 'team' ? (
              <div className="dshBotsField" data-publish-team-field>
                <label htmlFor="dsh-bots-publish-team">{tr('publish.team')}</label>
                {teamList.length === 0 ? (
                  <p className="dshBotsHint" data-publish-no-teams>{tr('publish.noTeams')}</p>
                ) : (
                  <React.Fragment>
                    <select
                      id="dsh-bots-publish-team"
                      data-publish-field="teamId"
                      value={trimmed.teamId}
                      disabled={busy}
                      onChange={event => updateField('teamId', event.target.value)}
                    >
                      <option value="">{tr('publish.teamPlaceholder')}</option>
                      {teamList.map(team => (
                        <option key={team.id} value={team.id}>{team.name}</option>
                      ))}
                    </select>
                    {trimmed.teamId === '' ? (
                      <p className="dshBotsHint" data-publish-team-required>{tr('publish.teamRequired')}</p>
                    ) : null}
                  </React.Fragment>
                )}
              </div>
            ) : null}
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-title-input">{tr('publish.fieldTitle')}</label>
              <input
                id="dsh-bots-publish-title-input"
                type="text"
                data-publish-field="title"
                value={form.title}
                disabled={busy}
                placeholder={tr('publish.titlePlaceholder')}
                onChange={event => updateField('title', event.target.value)}
              />
              {form.title.trim() !== '' && !titleValid ? (
                <p className="dshBotsError" data-publish-field-error="title">{tr('publish.titleInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-description-zh">{tr('publish.fieldDescriptionZh')}</label>
              <textarea
                id="dsh-bots-publish-description-zh"
                data-publish-field="descriptionZh"
                value={form.descriptionZh}
                disabled={busy}
                placeholder={tr('publish.descriptionZhPlaceholder')}
                onChange={event => updateField('descriptionZh', event.target.value)}
              />
              {form.descriptionZh.trim() !== '' && !descriptionZhValid ? (
                <p className="dshBotsError" data-publish-field-error="descriptionZh">{tr('publish.descriptionZhInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-description-en">{tr('publish.fieldDescriptionEn')}</label>
              <textarea
                id="dsh-bots-publish-description-en"
                data-publish-field="descriptionEn"
                value={form.descriptionEn}
                disabled={busy}
                placeholder={tr('publish.descriptionEnPlaceholder')}
                onChange={event => updateField('descriptionEn', event.target.value)}
              />
              {!descriptionEnValid ? (
                <p className="dshBotsError" data-publish-field-error="descriptionEn">{tr('publish.descriptionEnInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-category">{tr('publish.fieldCategory')}</label>
              <select
                id="dsh-bots-publish-category"
                data-publish-field="category"
                value={trimmed.category}
                disabled={busy}
                onChange={event => updateField('category', event.target.value)}
              >
                <option value="">{tr('publish.categoryPlaceholder')}</option>
                {categoryOptions.map(option => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-license">{tr('publish.fieldLicense')}</label>
              <input
                id="dsh-bots-publish-license"
                type="text"
                data-publish-field="license"
                value={form.license}
                disabled={busy}
                placeholder={tr('publish.licensePlaceholder')}
                onChange={event => updateField('license', event.target.value)}
              />
              {form.license.trim() !== '' && !licenseValid ? (
                <p className="dshBotsError" data-publish-field-error="license">{tr('publish.licenseInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-version">{tr('publish.fieldVersion')}</label>
              <input
                id="dsh-bots-publish-version"
                type="text"
                data-publish-field="version"
                value={form.version}
                disabled={busy}
                placeholder={tr('publish.versionPlaceholder')}
                onChange={event => updateField('version', event.target.value)}
              />
              {form.version.trim() !== '' && !versionValid ? (
                <p className="dshBotsError" data-publish-field-error="version">{tr('publish.versionInvalid')}</p>
              ) : null}
            </div>
            <p className="dshBotsHint" data-publish-immediate>{tr('publish.immediateHint')}</p>
            {shownError !== '' ? (
              <p className="dshBotsError" role="alert" data-publish-error>{shownError}</p>
            ) : null}
          </div>
          <div className="dshBotsModalFooter">
            <button
              type="button"
              className="dshBotsBtn"
              data-publish-cancel
              disabled={busy}
              onClick={handleClose}
            >
              {tr('publish.cancel')}
            </button>
            <button
              type="submit"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-publish-submit
              disabled={busy || !canSubmit}
            >
              {busy ? tr('publish.busy') : tr('publish.submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * Small target picker shown by the market page before publishing a new version:
 * the publisher first chooses which local Bot provides the template.
 */
export function BotPublishTargetPicker({
  open,
  bots,
  existing = null,
  t: tProp,
  locale,
  onClose,
  onSelect
}) {
  const tr = useTranslator(locale, tProp)
  const list = React.useMemo(() => (
    Array.isArray(bots)
      ? bots.filter(candidate => isObject(candidate) && firstString(candidate.id) !== '')
      : []
  ), [bots])
  const listKey = list.map(candidate => candidate.id).join('|')
  const [selected, setSelected] = React.useState('')

  React.useEffect(() => {
    if (!open) {
      setSelected('')
      return
    }
    setSelected(prev => {
      if (prev !== '' && list.some(candidate => candidate.id === prev)) return prev
      return firstString(list[0]?.id)
    })
  }, [open, listKey])

  if (!open) return null
  const selectedBot = list.find(candidate => candidate.id === selected) ?? null
  const existingTitle = firstString(existing?.title, existing?.name, existing?.packageId)

  return (
    <div
      className="dshBotsModalBackdrop"
      data-dsh-bots="publish-picker"
      role="presentation"
      onClick={event => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-publish-picker-title"
        data-bot-dialog="publish-picker"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-publish-picker-title" className="dshBotsModalTitle">{tr('publish.pickBotTitle')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-publish-picker-close
            onClick={() => onClose?.()}
          >
            {tr('common.close')}
          </button>
        </div>
        <div className="dshBotsModalBody">
          {existingTitle !== '' ? (
            <p className="dshBotsHint" data-publish-picker-existing>
              {tr('publish.pickBotExisting', { title: existingTitle })}
            </p>
          ) : null}
          <p className="dshBotsHint">{tr('publish.pickBotHint')}</p>
          {list.length === 0 ? (
            <p className="dshBotsHint" data-publish-picker-empty>{tr('publish.noLocalBots')}</p>
          ) : (
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-publish-target">{tr('publish.pickBotLabel')}</label>
              <select
                id="dsh-bots-publish-target"
                data-publish-picker-select
                value={selected}
                onChange={event => setSelected(event.target.value)}
              >
                <option value="">{tr('publish.pickBotPlaceholder')}</option>
                {list.map(candidate => (
                  <option key={candidate.id} value={candidate.id}>
                    {firstString(candidate.name, candidate.id)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div className="dshBotsModalFooter">
          <button
            type="button"
            className="dshBotsBtn"
            data-publish-picker-cancel
            onClick={() => onClose?.()}
          >
            {tr('publish.cancel')}
          </button>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary"
            data-publish-picker-next
            disabled={selectedBot === null}
            onClick={() => {
              if (selectedBot !== null) onSelect?.(selectedBot)
            }}
          >
            {tr('publish.pickBotNext')}
          </button>
        </div>
      </div>
    </div>
  )
}