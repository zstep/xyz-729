import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

// Matches the runtime's MAX_AVATAR_IMAGE (160000 chars for the stored data URL);
// the longest MIME prefix leaves room for at most this many raw image bytes.
export const MAX_AVATAR_IMAGE = 160000
const LONGEST_AVATAR_PREFIX = 'data:image/jpeg;base64,'
export const MAX_AVATAR_BYTES = Math.floor((MAX_AVATAR_IMAGE - LONGEST_AVATAR_PREFIX.length) / 4) * 3
const AVATAR_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp'])
const NAME_MAX = 40
const ROLE_MAX = 24

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function createErrorText(tr, failure) {
  if (isObject(failure)
    && (failure.code === 'bot/refused' || failure.code === 'bot/invalid')
    && typeof failure.message === 'string'
    && failure.message.trim() !== ''
    && /avatar/iu.test(failure.message)) {
    return tr('create.avatarRejected', { reason: failure.message.trim() })
  }
  return errorMessage(tr, failure)
}

function hostLocale() {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language.trim() !== '') {
    return navigator.language.trim()
  }
  const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
  if (browserWindow && browserWindow.navigator && typeof browserWindow.navigator.language === 'string' && browserWindow.navigator.language.trim() !== '') {
    return browserWindow.navigator.language.trim()
  }
  return 'en'
}

function normalizeLocaleTag(locale) {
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
    const probe = t('create.tabBlank')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === resolveMessage('zh', 'create.tabBlank')) return 'zh-CN'
    if (probe === resolveMessage('en', 'create.tabBlank')) return 'en'
    return /[\u3400-\u9fff]/u.test(probe) ? 'zh-CN' : 'en'
  } catch {
    return ''
  }
}

function useLocaleTag(locale) {
  const subscribe = React.useCallback(listener => {
    if (locale && typeof locale.subscribe === 'function') {
      const unsubscribe = locale.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [locale])
  const getSnapshot = React.useCallback(() => normalizeLocaleTag(locale), [locale])
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function isZhLocale(tag) {
  return /^zh/i.test(String(tag ?? ''))
}

function createTranslator(t, fallbackTag) {
  return (key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(fallbackTag || hostLocale(), key, params)
  }
}

function charLength(value) {
  return Array.from(value).length
}

function limitName(value) {
  return Array.from(typeof value === 'string' ? value : '').slice(0, NAME_MAX).join('')
}

function defaultWorkDir(name) {
  return `~/鹏宝 Bot/${typeof name === 'string' ? name.trim() : ''}`
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function parseSemver(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return null
  const plusIndex = trimmed.indexOf('+')
  const withoutBuild = plusIndex >= 0 ? trimmed.slice(0, plusIndex) : trimmed
  const dashIndex = withoutBuild.indexOf('-')
  const core = dashIndex >= 0 ? withoutBuild.slice(0, dashIndex) : withoutBuild
  const prerelease = dashIndex >= 0 ? withoutBuild.slice(dashIndex + 1) : ''
  const parts = core.split('.')
  if (parts.length !== 3) return null
  const numbers = []
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    const number = Number(part)
    if (!Number.isSafeInteger(number)) return null
    numbers.push(number)
  }
  return { major: numbers[0], minor: numbers[1], patch: numbers[2], prerelease }
}

function comparePrerelease(left, right) {
  if (left === right) return 0
  if (left === '') return 1
  if (right === '') return -1
  const leftParts = left.split('.')
  const rightParts = right.split('.')
  const length = Math.max(leftParts.length, rightParts.length)
  for (let index = 0; index < length; index += 1) {
    const a = leftParts[index]
    const b = rightParts[index]
    if (a === undefined) return -1
    if (b === undefined) return 1
    const aNumeric = /^\d+$/.test(a)
    const bNumeric = /^\d+$/.test(b)
    if (aNumeric && bNumeric) {
      const diff = Number(a) - Number(b)
      if (diff !== 0) return diff < 0 ? -1 : 1
    } else if (aNumeric) {
      return -1
    } else if (bNumeric) {
      return 1
    } else if (a !== b) {
      return a < b ? -1 : 1
    }
  }
  return 0
}

/**
 * Lightweight client SemVer comparison: compares the numeric
 * major.minor.patch core and treats prereleases conservatively (a prerelease
 * does not satisfy a higher release requirement).
 */
export function semverLt(a, b) {
  const left = parseSemver(a)
  const right = parseSemver(b)
  if (left === null || right === null) return false
  if (left.major !== right.major) return left.major < right.major
  if (left.minor !== right.minor) return left.minor < right.minor
  if (left.patch !== right.patch) return left.patch < right.patch
  return comparePrerelease(left.prerelease, right.prerelease) < 0
}

function catalogEntriesOf(catalog) {
  if (Array.isArray(catalog)) return catalog.filter(isObject)
  if (isObject(catalog)) {
    if (Array.isArray(catalog.entries)) return catalog.entries.filter(isObject)
    if (Array.isArray(catalog.bots)) return catalog.bots.filter(isObject)
  }
  return []
}

function catalogCategoriesOf(catalog) {
  if (isObject(catalog) && Array.isArray(catalog.categories)) return catalog.categories
  return []
}

function categoryIdOf(category) {
  if (typeof category === 'string') return category
  if (isObject(category) && typeof category.id === 'string') return category.id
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

function entryTitleOf(entry) {
  if (!isObject(entry)) return ''
  return firstString(entry.title, entry.name, entry.packageId, entry.id)
}

function entryDescriptionOf(entry, zh = true) {
  if (!isObject(entry)) return ''
  return zh
    ? firstString(entry.descriptionZh, entry.descriptionEn, entry.description)
    : firstString(entry.descriptionEn, entry.descriptionZh, entry.description)
}

function firstArray(...candidates) {
  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      const filtered = candidate.filter(isObject)
      if (filtered.length > 0) return filtered
    }
  }
  return []
}

function summaryCount(summary, field) {
  const value = Number(summary?.[field])
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0
}

function detailOf(entry, previewManifest) {
  if (!isObject(entry)) {
    return {
      skills: [],
      connectors: [],
      tasks: [],
      workdirInit: [],
      summary: {},
      minDesktopVersion: '',
      teamName: '',
      updatedAt: undefined,
      owner: ''
    }
  }
  const detail = isObject(entry.detail) ? entry.detail : {}
  const manifest = isObject(previewManifest)
    ? previewManifest
    : isObject(entry.manifest)
      ? entry.manifest
      : isObject(detail.manifest)
        ? detail.manifest
        : {}
  const summary = isObject(entry.summary) ? entry.summary : {}
  const skills = firstArray(entry.skills, detail.skills, manifest.skills)
  const connectors = firstArray(entry.connectors, detail.connectors, manifest.connectors)
  const tasks = firstArray(entry.tasks, entry.exampleTasks, detail.tasks, manifest.tasks)
  const workdirInit = firstArray(entry.workdirInit, detail.workdirInit, manifest.workdirInit)
  return {
    skills,
    connectors,
    tasks,
    workdirInit,
    summary,
    minDesktopVersion: firstString(entry.minDesktopVersion, detail.minDesktopVersion, manifest.minDesktopVersion),
    teamName: firstString(entry.teamName, detail.teamName, manifest.teamName),
    updatedAt: entry.updatedAt ?? detail.updatedAt ?? manifest.updatedAt,
    owner: firstString(entry.owner, entry.publisher, detail.owner)
  }
}

function detailNeedsManifest(entry) {
  if (!isObject(entry)) return false
  const detail = detailOf(entry)
  return (detail.skills.length === 0 && summaryCount(detail.summary, 'skills') > 0)
    || (detail.connectors.length === 0 && summaryCount(detail.summary, 'connectors') > 0)
    || (detail.tasks.length === 0 && summaryCount(detail.summary, 'tasks') > 0)
    || (detail.workdirInit.length === 0 && summaryCount(detail.summary, 'workdirInit') > 0)
}

function formatUpdatedAt(value, localeTag) {
  if (value === undefined || value === null || value === '') return ''
  const date = new Date(typeof value === 'number' ? value : String(value))
  if (Number.isNaN(date.getTime())) return typeof value === 'string' ? value : ''
  try {
    return new Intl.DateTimeFormat(localeTag || 'en', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    }).format(date)
  } catch {
    return date.toISOString()
  }
}

function browserBase64Decoder() {
  if (typeof globalThis.atob === 'function') return globalThis.atob.bind(globalThis)
  const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
  if (browserWindow && typeof browserWindow.atob === 'function') return browserWindow.atob.bind(browserWindow)
  return null
}

function base64ToUtf8Text(data) {
  if (typeof data !== 'string') return null
  const decode = browserBase64Decoder()
  const Decoder = typeof globalThis.TextDecoder === 'function'
    ? globalThis.TextDecoder
    : typeof TextDecoder === 'function'
      ? TextDecoder
      : null
  if (decode === null || Decoder === null) return null
  try {
    const binary = decode(data)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return new Decoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

function skillMainPaths(manifest) {
  const paths = new Set()
  if (!isObject(manifest) || !Array.isArray(manifest.skills)) return paths
  for (const skill of manifest.skills) {
    if (!isObject(skill)) continue
    const name = firstString(skill.name)
    const path = firstString(skill.path) || (name !== '' ? `skills/${name}/SKILL.md` : '')
    if (path !== '') paths.add(path)
  }
  return paths
}

function fileEntryForRuntime(path, value, utf8Paths) {
  const mustBeUtf8 = utf8Paths.has(path)
  if (isObject(value)) {
    if (typeof value.data !== 'string') return null
    if (mustBeUtf8 && value.encoding === 'base64') {
      const text = base64ToUtf8Text(value.data)
      if (text !== null) return { encoding: 'utf8', data: text }
      return { encoding: 'base64', data: value.data }
    }
    if (value.encoding === 'utf8' || value.encoding === 'base64') {
      return { encoding: value.encoding, data: value.data }
    }
    return { encoding: 'base64', data: value.data }
  }
  if (typeof value !== 'string') return null
  if (mustBeUtf8) {
    const text = base64ToUtf8Text(value)
    if (text !== null) return { encoding: 'utf8', data: text }
  }
  return { encoding: 'base64', data: value }
}

/**
 * The Host download route returns `{ [path]: base64String }`, while the DSH
 * `bot-template-import` contract expects `{ [path]: { encoding, data } }` and
 * requires skill entry files to be UTF-8.
 */
function templateFilesForRuntime(files, manifest) {
  if (!isObject(files)) return {}
  const utf8Paths = skillMainPaths(manifest)
  const converted = {}
  for (const [path, value] of Object.entries(files)) {
    const entry = fileEntryForRuntime(path, value, utf8Paths)
    if (entry !== null) converted[path] = entry
  }
  return converted
}

function importBotIdOf(result) {
  if (!isObject(result)) return ''
  return firstString(result.botId, result.bot?.id, result.created?.bot?.id)
}

/**
 * Host `download` returns a manifest normalized by the Host validator, which
 * fills absent `avatar` with `null` and may carry `distribution`. The runtime
 * `bot-template-import` validator rejects `avatar: null` and unknown fields
 * such as `distribution`, so strip those before importing.
 */
function manifestForRuntime(manifest) {
  if (!isObject(manifest)) return manifest
  const next = { ...manifest }
  if (next.avatar === null || next.avatar === undefined) delete next.avatar
  if (next.distribution !== undefined) delete next.distribution
  return next
}

function contractError() {
  const error = new Error('The Bot service returned an invalid result.')
  error.code = 'bot/invalid'
  return error
}

function desktopVersionOf(result) {
  if (typeof result === 'string' && result.trim() !== '') return result.trim()
  if (!isObject(result)) return null
  const direct = result.desktopVersion
  if (typeof direct === 'string' && direct.trim() !== '') return direct.trim()
  if (isObject(result.value) && typeof result.value.desktopVersion === 'string' && result.value.desktopVersion.trim() !== '') {
    return result.value.desktopVersion.trim()
  }
  return null
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
    const ReaderCtor = typeof browserWindow?.FileReader === 'function'
      ? browserWindow.FileReader
      : typeof FileReader === 'function'
        ? FileReader
        : null
    if (ReaderCtor !== null) {
      const reader = new ReaderCtor()
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
      reader.onerror = () => reject(reader.error ?? new Error('avatar read failed'))
      reader.onabort = () => reject(new Error('avatar read aborted'))
      reader.readAsDataURL(file)
      return
    }
    if (file && typeof file.arrayBuffer === 'function') {
      Promise.resolve(file.arrayBuffer()).then(buffer => {
        const bytes = new Uint8Array(buffer)
        let binary = ''
        const chunk = 0x8000
        for (let offset = 0; offset < bytes.length; offset += chunk) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk))
        }
        const encoder = typeof globalThis.btoa === 'function' ? globalThis.btoa : undefined
        if (typeof encoder !== 'function') {
          reject(new Error('base64 unavailable'))
          return
        }
        const mime = typeof file.type === 'string' && file.type !== '' ? file.type : 'image/png'
        resolve(`data:${mime};base64,${encoder(binary)}`)
      }, reject)
      return
    }
    reject(new Error('FileReader unavailable'))
  })
}

async function refreshStore(store, { desktop = false } = {}) {
  if (!store) return
  if (typeof store.refreshBots === 'function') {
    try {
      await store.refreshBots()
    } catch {
      // The Bot was created; a refresh failure must not undo the callback.
    }
  }
  if (desktop && typeof store.refreshDesktop === 'function') {
    try {
      await store.refreshDesktop()
    } catch {
      // Bindings refresh failures must not undo the callback.
    }
  }
}

function chosenDirectory(result) {
  if (typeof result === 'string') return result.trim()
  if (!isObject(result)) return ''
  const value = firstString(result.path, result.directory, result.dir, result.value, result.folder)
  return value
}

/**
 * Create-Bot wizard: blank creation or creation from the Bot market catalog.
 */
export function BotCreateWizard({
  open = false,
  mode = 'blank',
  entry = null,
  bots,
  catalog,
  store,
  runtime,
  api,
  ui,
  locale,
  t,
  onClose,
  onCreated
}) {
  void bots
  const localeSnapshot = useLocaleTag(locale)
  const localeTag = localeSnapshot || probeLocaleFromTranslator(t) || hostLocale()
  const zhLocale = isZhLocale(localeTag)
  const tr = React.useMemo(() => createTranslator(t, localeTag), [t, localeTag])
  const initialTab = mode === 'market' ? 'market' : 'blank'
  const initialEntry = mode === 'market' && isObject(entry) ? entry : null
  const initialName = initialEntry !== null ? limitName(entryTitleOf(initialEntry)) : ''
  const entryKey = isObject(entry) ? firstString(entry.id, entry.packageId, entry.title) : ''

  const [tab, setTab] = React.useState(initialTab)
  const [selectedEntry, setSelectedEntry] = React.useState(initialEntry)
  const [name, setName] = React.useState(initialName)
  const [role, setRole] = React.useState('')
  const [instructions, setInstructions] = React.useState('')
  const [workDir, setWorkDir] = React.useState(() => defaultWorkDir(initialName))
  const [workDirTouched, setWorkDirTouched] = React.useState(false)
  const [avatar, setAvatar] = React.useState('')
  const [avatarError, setAvatarError] = React.useState('')
  const [avatarReading, setAvatarReading] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const [categoryId, setCategoryId] = React.useState('all')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [health, setHealth] = React.useState({ status: 'idle', version: null })
  const [detailFetch, setDetailFetch] = React.useState({ key: '', status: 'idle', manifest: null })
  const [detailFetchToken, setDetailFetchToken] = React.useState(0)
  const avatarSeq = React.useRef(0)
  const avatarReadingRef = React.useRef(false)
  const entryRef = React.useRef(entry)
  entryRef.current = entry
  const selectedEntryRef = React.useRef(selectedEntry)
  selectedEntryRef.current = selectedEntry
  const marketCheckpointRef = React.useRef(null)
  const detailDownloadRef = React.useRef(null)
  const detailFetchRef = React.useRef({ key: '', status: 'idle' })

  const setAvatarPending = React.useCallback(next => {
    avatarReadingRef.current = next
    setAvatarReading(next)
  }, [])

  const releaseState = React.useCallback(() => {
    avatarSeq.current += 1
    avatarReadingRef.current = false
    setAvatarReading(false)
    marketCheckpointRef.current = null
    detailDownloadRef.current = null
    detailFetchRef.current = { key: '', status: 'idle' }
    setName('')
    setRole('')
    setInstructions('')
    setAvatar('')
    setAvatarError('')
    setWorkDir('')
    setWorkDirTouched(false)
    setSearch('')
    setCategoryId('all')
    setBusy(false)
    setError('')
    setHealth({ status: 'idle', version: null })
    setDetailFetch({ key: '', status: 'idle', manifest: null })
    setDetailFetchToken(0)
    setSelectedEntry(null)
  }, [])

  React.useEffect(() => {
    if (!open) {
      releaseState()
      return
    }
    const nextTab = mode === 'market' ? 'market' : 'blank'
    const sourceEntry = entryRef.current
    const nextEntry = mode === 'market' && isObject(sourceEntry) ? sourceEntry : null
    const nextName = nextEntry !== null ? limitName(entryTitleOf(nextEntry)) : ''
    avatarSeq.current += 1
    marketCheckpointRef.current = null
    detailDownloadRef.current = null
    detailFetchRef.current = { key: '', status: 'idle' }
    setTab(nextTab)
    setSelectedEntry(nextEntry)
    setName(nextName)
    setRole('')
    setInstructions('')
    setWorkDir(defaultWorkDir(nextName))
    setWorkDirTouched(false)
    setAvatar('')
    setAvatarError('')
    setSearch('')
    setCategoryId('all')
    setBusy(false)
    setError('')
    setHealth({ status: 'idle', version: null })
    setDetailFetch({ key: '', status: 'idle', manifest: null })
    setDetailFetchToken(0)
    avatarReadingRef.current = false
    setAvatarReading(false)
  }, [open, mode, entryKey, releaseState])

  const entryList = React.useMemo(() => catalogEntriesOf(catalog), [catalog])
  const categories = React.useMemo(() => {
    const declared = catalogCategoriesOf(catalog)
    if (declared.length > 0) return declared
    const seen = new Set()
    const derived = []
    for (const candidate of entryList) {
      const id = typeof candidate.category === 'string' ? candidate.category.trim() : ''
      if (id === '' || seen.has(id)) continue
      seen.add(id)
      derived.push({ id, name: id })
    }
    return derived
  }, [catalog, entryList])
  const selectedId = selectedEntry !== null ? firstString(selectedEntry.id, selectedEntry.packageId) : ''
  const selectedKey = selectedEntry !== null
    ? `${firstString(selectedEntry.id, selectedEntry.packageId)}@${firstString(selectedEntry.version)}`
    : ''
  const needsManifest = selectedEntry !== null && detailNeedsManifest(selectedEntry)

  React.useEffect(() => {
    if (!open) return undefined
    if (tab !== 'market') return undefined
    if (!api || typeof api.health !== 'function') {
      setHealth({ status: 'unknown', version: null })
      return undefined
    }
    let cancelled = false
    setHealth(prev => (prev.status === 'ok' && desktopVersionOf(prev.version) !== null
      ? prev
      : { status: 'loading', version: null }))
    Promise.resolve()
      .then(() => api.health())
      .then(result => {
        if (cancelled) return
        const version = desktopVersionOf(result)
        setHealth(version === null ? { status: 'unknown', version: null } : { status: 'ok', version })
      }, () => {
        if (!cancelled) setHealth({ status: 'unknown', version: null })
      })
    return () => {
      cancelled = true
    }
  }, [open, tab, api])

  React.useEffect(() => {
    if (!open || tab !== 'market') return undefined
    const entryValue = selectedEntryRef.current
    if (!isObject(entryValue) || needsManifest === false || selectedKey === '') return undefined
    if (detailFetchRef.current.key === selectedKey && detailFetchRef.current.status === 'ready') return undefined
    const key = selectedKey
    if (!api || typeof api.download !== 'function') {
      detailFetchRef.current = { key, status: 'error' }
      setDetailFetch({ key, status: 'error', manifest: null })
      return undefined
    }
    let cancelled = false
    detailFetchRef.current = { key, status: 'loading' }
    setDetailFetch({ key, status: 'loading', manifest: null })
    Promise.resolve()
      .then(() => api.download({ id: entryValue.id, version: entryValue.version }))
      .then(download => {
        if (cancelled) return
        const manifest = isObject(download?.manifest) ? download.manifest : null
        if (manifest === null) {
          detailFetchRef.current = { key, status: 'error' }
          setDetailFetch({ key, status: 'error', manifest: null })
          return
        }
        detailDownloadRef.current = { key, dl: download }
        detailFetchRef.current = { key, status: 'ready' }
        setDetailFetch({ key, status: 'ready', manifest })
      }, () => {
        if (cancelled) return
        detailFetchRef.current = { key, status: 'error' }
        setDetailFetch({ key, status: 'error', manifest: null })
      })
    return () => {
      cancelled = true
    }
  }, [open, tab, selectedKey, needsManifest, api, detailFetchToken])

  if (!open) return null

  const trimmedName = name.trim()
  const trimmedRole = role.trim()
  const trimmedInstructions = instructions.trim()
  const trimmedWorkDir = workDir.trim()
  const nameValid = charLength(trimmedName) >= 1 && charLength(trimmedName) <= NAME_MAX
  const roleValid = charLength(trimmedRole) <= ROLE_MAX
  const workDirValid = trimmedWorkDir !== ''
  const blankValid = nameValid && roleValid && workDirValid && avatarError === '' && !avatarReading
  const previewActive = detailFetch.key === selectedKey && selectedKey !== ''
  const previewManifest = previewActive && detailFetch.status === 'ready' && isObject(detailFetch.manifest)
    ? detailFetch.manifest
    : null
  const previewLoading = previewActive && detailFetch.status === 'loading'
  const detail = detailOf(selectedEntry, previewManifest)
  const desktopVersion = health.status === 'ok' ? health.version : null
  const healthUnverified = health.status === 'unknown'
  const tooOld = desktopVersion !== null
    && detail.minDesktopVersion !== ''
    && semverLt(desktopVersion, detail.minDesktopVersion)
  const marketValid = selectedEntry !== null && nameValid && workDirValid && !tooOld
  const canSubmit = !busy && (tab === 'blank' ? blankValid : marketValid)

  function updateName(next) {
    setName(next)
    setError('')
    if (!workDirTouched) setWorkDir(defaultWorkDir(next))
  }

  function updateWorkDir(next) {
    setWorkDir(next)
    setWorkDirTouched(true)
    setError('')
  }

  function switchTab(next) {
    if (busy || next === tab) return
    setTab(next)
    setError('')
    setAvatarError('')
  }

  function handleClose() {
    if (busy) return
    releaseState()
    setTab(mode === 'market' ? 'market' : 'blank')
    onClose?.()
  }

  function openEntry(candidate) {
    if (!isObject(candidate) || busy) return
    const nextName = limitName(entryTitleOf(candidate))
    detailDownloadRef.current = null
    detailFetchRef.current = { key: '', status: 'idle' }
    setDetailFetch({ key: '', status: 'idle', manifest: null })
    setDetailFetchToken(prev => prev + 1)
    setSelectedEntry(candidate)
    setName(nextName)
    setWorkDir(defaultWorkDir(nextName))
    setWorkDirTouched(false)
    setError('')
    setAvatarError('')
  }

  async function handlePickDirectory() {
    if (busy || !ui || typeof ui.pickDirectory !== 'function') return
    try {
      const picked = chosenDirectory(await ui.pickDirectory())
      if (picked !== '') {
        setWorkDir(picked)
        setWorkDirTouched(true)
        setError('')
      }
    } catch {
      // Keep the current value when the picker fails or is cancelled.
    }
  }

  function handleAvatarChange(event) {
    const input = event?.target
    const file = input && input.files && input.files.length > 0 ? input.files[0] : null
    avatarSeq.current += 1
    const seq = avatarSeq.current
    setAvatarError('')
    setError('')
    if (!file) {
      setAvatarPending(false)
      setAvatar('')
      return
    }
    const size = Number(file.size)
    if (Number.isFinite(size) && size > MAX_AVATAR_BYTES) {
      setAvatarPending(false)
      setAvatar('')
      setAvatarError(tr('create.avatarTooLarge'))
      return
    }
    const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
    const fileName = typeof file.name === 'string' ? file.name.toLowerCase() : ''
    const typeOk = AVATAR_TYPES.includes(type)
      || (type === '' && /\.(png|jpe?g|webp)$/.test(fileName))
    if (!typeOk) {
      setAvatarPending(false)
      setAvatar('')
      setAvatarError(tr('create.avatarInvalidType'))
      return
    }
    setAvatarPending(true)
    readFileAsDataUrl(file).then(dataUrl => {
      if (avatarSeq.current !== seq) return
      setAvatarPending(false)
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        if (dataUrl.length > MAX_AVATAR_IMAGE) {
          setAvatar('')
          setAvatarError(tr('create.avatarTooLarge'))
          return
        }
        setAvatar(dataUrl)
        setAvatarError('')
      } else {
        setAvatar('')
        setAvatarError(tr('create.avatarInvalidType'))
      }
    }, () => {
      if (avatarSeq.current !== seq) return
      setAvatarPending(false)
      setAvatar('')
      setAvatarError(tr('create.avatarReadFailed'))
    })
  }

  async function handleSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault()
    if (busy) return
    if (tab === 'blank') {
      if (!blankValid || avatarReadingRef.current) return
      setBusy(true)
      setError('')
      try {
        const payload = {
          name: trimmedName,
          role: trimmedRole,
          instructions: trimmedInstructions,
          workDir: trimmedWorkDir
        }
        if (avatar !== '') payload.avatar = { image: avatar }
        const result = await runtime.createBot(payload)
        const bot = isObject(result) && isObject(result.bot) ? result.bot : result
        await refreshStore(store)
        setBusy(false)
        releaseState()
        try {
          await onCreated?.(bot)
        } catch {
          // Parent navigation errors must not reopen the wizard as failed.
        }
      } catch (failure) {
        setBusy(false)
        setError(createErrorText(tr, failure))
      }
      return
    }
    if (!marketValid || selectedEntry === null) return
    setBusy(true)
    setError('')
    try {
      let checkpoint = marketCheckpointRef.current
      if (!isObject(checkpoint) || checkpoint.entryKey !== selectedKey) {
        let dl = null
        const cached = detailDownloadRef.current
        if (cached && cached.key === selectedKey && isObject(cached.dl)) {
          dl = cached.dl
          detailDownloadRef.current = null
        }
        if (!isObject(dl)) {
          dl = await api.download({ id: selectedEntry.id, version: selectedEntry.version })
        }
        if (!isObject(dl) || !isObject(dl.manifest)) throw contractError()
        const runtimeManifest = manifestForRuntime(dl.manifest)
        const imported = await runtime.importTemplate({
          manifest: runtimeManifest,
          files: templateFilesForRuntime(dl.files, dl.manifest),
          bot: { workDir: trimmedWorkDir },
          source: dl.source
        })
        const botId = importBotIdOf(imported)
        if (botId === '') throw contractError()
        const manifestName = firstString(dl.manifest.name)
        checkpoint = {
          entryKey: selectedKey,
          botId,
          version: firstString(dl.manifest.version, selectedEntry.version),
          source: isObject(dl.source) ? { ...dl.source } : {},
          generationId: firstString(dl.generationId, dl.source?.generationId),
          manifest: dl.manifest,
          appliedName: manifestName,
          bot: { id: botId, name: manifestName || trimmedName }
        }
        marketCheckpointRef.current = checkpoint
      }
      if (checkpoint.appliedName !== trimmedName) {
        if (!runtime || typeof runtime.updateBot !== 'function') throw contractError()
        const updated = await runtime.updateBot(checkpoint.botId, { name: trimmedName })
        checkpoint.appliedName = trimmedName
        checkpoint.bot = isObject(updated)
          ? { ...updated, id: checkpoint.botId, name: trimmedName }
          : { ...checkpoint.bot, id: checkpoint.botId, name: trimmedName }
      }
      await api.bindBot(checkpoint.botId, {
        ...(isObject(checkpoint.source) ? checkpoint.source : {}),
        generationId: checkpoint.generationId
      })
      const connectors = Array.isArray(checkpoint.manifest?.connectors) ? checkpoint.manifest.connectors : []
      const credentialsHint = connectors.length > 0
      const createdBot = { ...checkpoint.bot, id: checkpoint.botId, name: checkpoint.appliedName || trimmedName }
      await refreshStore(store, { desktop: true })
      marketCheckpointRef.current = null
      setBusy(false)
      releaseState()
      try {
        await onCreated?.(createdBot, { credentialsHint })
      } catch {
        // Parent navigation errors must not reopen the wizard as failed.
      }
    } catch (failure) {
      setBusy(false)
      setError(createErrorText(tr, failure))
    }
  }

  const filteredEntries = entryList.filter(candidate => {
    if (categoryId !== 'all') {
      const candidateCategory = typeof candidate.category === 'string' ? candidate.category : ''
      if (candidateCategory !== categoryId) return false
    }
    const query = search.trim().toLowerCase()
    if (query === '') return true
    const haystack = [
      entryTitleOf(candidate),
      entryDescriptionOf(candidate),
      firstString(candidate.owner, candidate.publisher),
      firstString(candidate.packageId, candidate.id),
      firstString(candidate.teamName),
      firstString(candidate.category)
    ].join(' ').toLowerCase()
    return haystack.includes(query)
  })

  function renderNameField() {
    return (
      <div className="dshBotsField">
        <label htmlFor="dsh-bots-create-name">{tr('create.name')}</label>
        <input
          id="dsh-bots-create-name"
          data-create-field="name"
          type="text"
          value={name}
          maxLength={NAME_MAX}
          placeholder={tr('create.namePlaceholder')}
          required
          disabled={busy}
          onChange={event => updateName(event.target.value)}
        />
      </div>
    )
  }

  function renderWorkDirField() {
    return (
      <div className="dshBotsField">
        <label htmlFor="dsh-bots-create-workdir">{tr('create.workDir')}</label>
        <div className="dshBotsRow">
          <input
            id="dsh-bots-create-workdir"
            data-create-field="workDir"
            type="text"
            value={workDir}
            placeholder={tr('create.workDirPlaceholder')}
            disabled={busy}
            onChange={event => updateWorkDir(event.target.value)}
          />
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-create-pick-dir
            disabled={busy}
            onClick={() => { void handlePickDirectory() }}
          >
            {tr('create.pickDirectory')}
          </button>
        </div>
      </div>
    )
  }

  function renderBlank() {
    return (
      <div data-create-blank>
        {renderNameField()}
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-create-role">{tr('create.role')}</label>
          <input
            id="dsh-bots-create-role"
            data-create-field="role"
            type="text"
            value={role}
            maxLength={ROLE_MAX}
            placeholder={tr('create.rolePlaceholder')}
            disabled={busy}
            onChange={event => { setRole(event.target.value); setError('') }}
          />
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-create-avatar">{tr('create.avatar')}</label>
          <div className="dshBotsRow">
            {avatar !== '' ? (
              <span className="dshBotsAvatar" aria-hidden="true" data-create-avatar-preview>
                <img src={avatar} alt="" />
              </span>
            ) : null}
            <input
              id="dsh-bots-create-avatar"
              data-create-field="avatar"
              type="file"
              accept={AVATAR_TYPES.join(',')}
              disabled={busy}
              onChange={handleAvatarChange}
            />
          </div>
          <span className="dshBotsHint">{tr('create.avatarHint')}</span>
          {avatarError !== '' ? (
            <p className="dshBotsError" role="alert" data-create-avatar-error>{avatarError}</p>
          ) : null}
        </div>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-create-instructions">{tr('create.instructions')}</label>
          <textarea
            id="dsh-bots-create-instructions"
            data-create-field="instructions"
            value={instructions}
            placeholder={tr('create.instructionsPlaceholder')}
            disabled={busy}
            onChange={event => { setInstructions(event.target.value); setError('') }}
          />
        </div>
        {renderWorkDirField()}
      </div>
    )
  }

  function renderMarketList() {
    return (
      <div data-create-market-list>
        <div className="dshBotsField">
          <label htmlFor="dsh-bots-create-search">{tr('create.search')}</label>
          <input
            id="dsh-bots-create-search"
            data-create-search
            type="search"
            className="dshBotsHistorySearchInput"
            value={search}
            placeholder={tr('create.searchPlaceholder')}
            disabled={busy}
            onChange={event => setSearch(event.target.value)}
          />
        </div>
        <div className="dshBotsChips">
          <button
            type="button"
            className={`dshBotsChip${categoryId === 'all' ? ' dshBotsChipActive' : ''}`}
            data-create-category="all"
            disabled={busy}
            onClick={() => setCategoryId('all')}
          >
            {tr('create.allCategories')}
          </button>
          {categories.map(category => {
            const id = categoryIdOf(category)
            if (id === '') return null
            return (
              <button
                key={id}
                type="button"
                className={`dshBotsChip${categoryId === id ? ' dshBotsChipActive' : ''}`}
                data-create-category={id}
                disabled={busy}
                onClick={() => setCategoryId(id)}
              >
                {categoryLabel(category, zhLocale)}
              </button>
            )
          })}
        </div>
        {filteredEntries.length === 0 ? (
          <p className="dshBotsHint" data-create-catalog-empty>
            {entryList.length === 0 ? tr('create.emptyCatalog') : tr('create.emptySearch')}
          </p>
        ) : (
          <div className="dshBotsGrid" data-create-catalog-list>
            {filteredEntries.map(candidate => {
              const id = firstString(candidate.id, candidate.packageId)
              const title = entryTitleOf(candidate) || id
              const description = entryDescriptionOf(candidate, zhLocale)
              const owner = firstString(candidate.owner, candidate.publisher)
              const version = firstString(candidate.version)
              const meta = [
                owner !== '' ? tr('create.publisher', { owner }) : '',
                version !== '' ? tr('create.versionLabel', { version }) : '',
                candidate.sourceType === 'team'
                  ? (firstString(candidate.teamName) !== ''
                    ? tr('create.sourceTeamWithName', { team: firstString(candidate.teamName) })
                    : tr('create.sourceTeam'))
                  : tr('create.sourceEnterprise')
              ].filter(Boolean).join(' · ')
              return (
                <div
                  key={id}
                  className="dshBotsCard"
                  data-create-entry={id}
                  onClick={() => openEntry(candidate)}
                >
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall"
                    data-create-entry-open={id}
                    disabled={busy}
                    onClick={event => { event.stopPropagation(); openEntry(candidate) }}
                  >
                    {title}
                  </button>
                  <p className="dshBotsCardDesc">{description}</p>
                  <p className="dshBotsCardMeta">{meta}</p>
                  <div className="dshBotsCardActions">
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                      data-create-entry-view={id}
                      disabled={busy}
                      onClick={event => { event.stopPropagation(); openEntry(candidate) }}
                    >
                      {tr('create.viewDetail')}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  function backToList() {
    if (busy) return
    detailDownloadRef.current = null
    detailFetchRef.current = { key: '', status: 'idle' }
    setDetailFetch({ key: '', status: 'idle', manifest: null })
    setSelectedEntry(null)
    setError('')
  }

  function renderMarketDetail() {
    const title = entryTitleOf(selectedEntry) || selectedId
    const description = entryDescriptionOf(selectedEntry, zhLocale)
    const owner = detail.owner
    const version = firstString(selectedEntry.version)
    const updated = formatUpdatedAt(detail.updatedAt, localeTag)
    const placeholder = previewLoading ? tr('common.loading') : tr('create.detailAfterCreate')
    const sourceEnterprise = selectedEntry.sourceType === 'enterprise'
    const sourceLabel = sourceEnterprise
      ? tr('create.sourceEnterprise')
      : detail.teamName !== ''
        ? tr('create.sourceTeamWithName', { team: detail.teamName })
        : tr('create.sourceTeam')
    const skillsCount = detail.skills.length > 0
      ? detail.skills.length
      : summaryCount(detail.summary, 'skills')
    const connectorsCount = detail.connectors.length > 0
      ? detail.connectors.length
      : summaryCount(detail.summary, 'connectors')
    const tasksCount = detail.tasks.length > 0
      ? detail.tasks.length
      : summaryCount(detail.summary, 'tasks')
    const workdirCount = detail.workdirInit.length > 0
      ? detail.workdirInit.length
      : summaryCount(detail.summary, 'workdirInit')
    return (
      <div className="dshBotsModalBody" data-create-detail>
        <div className="dshBotsRow">
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-create-back
            disabled={busy}
            onClick={backToList}
          >
            {tr('create.backToList')}
          </button>
          <span className="dshBotsBadge" data-create-source>{sourceLabel}</span>
          {version !== '' ? (
            <span className="dshBotsBadge" data-create-version>{tr('create.versionLabel', { version })}</span>
          ) : null}
        </div>
        <h4 className="dshBotsCardTitle" data-create-detail-title>{title}</h4>
        <div className="dshBotsRow">
          {owner !== '' ? <span className="dshBotsCardMeta">{tr('create.publisher', { owner })}</span> : null}
          {updated !== '' ? (
            <span className="dshBotsCardMeta" data-create-updated-at>
              <time dateTime={String(detail.updatedAt ?? '')}>
                {tr('create.updatedAtLabel', { time: updated })}
              </time>
            </span>
          ) : null}
        </div>
        {description !== '' ? <p className="dshBotsCardDesc">{description}</p> : null}
        <div className="dshBotsRow">
          {detail.minDesktopVersion !== '' ? (
            <span className="dshBotsCardMeta" data-create-min-version={detail.minDesktopVersion}>
              {tr('create.minDesktopVersion', { version: detail.minDesktopVersion })}
            </span>
          ) : null}
          <span
            className="dshBotsCardMeta"
            data-create-workdir-init={String(workdirCount)}
          >
            {tr('create.workdirInitCount', { count: workdirCount })}
          </span>
        </div>
        {healthUnverified ? (
          <p className="dshBotsHint" role="status" data-create-version-unverified>
            {tr('create.versionUnverified')}
          </p>
        ) : null}
        <div className="dshBotsGroup" data-create-skills>
          <div className="dshBotsGroupTitle">
            {tr('create.skills')} · {tr('home.skillsLabel', { count: skillsCount })}
          </div>
          {detail.skills.length > 0 ? (
            <ul className="dshBotsList">
              {detail.skills.map((skill, index) => {
                const skillName = firstString(skill.name, skill.title) || `#${index + 1}`
                const skillDescription = firstString(skill.description)
                return (
                  <li key={`${skillName}-${index}`} className="dshBotsListItem" data-create-skill={skillName}>
                    <span>{skillName}</span>
                    {skillDescription !== '' ? <span className="dshBotsCardMeta">{skillDescription}</span> : null}
                  </li>
                )
              })}
            </ul>
          ) : skillsCount === 0 ? (
            <p className="dshBotsHint">{tr('create.skillsEmpty')}</p>
          ) : (
            <p className="dshBotsHint" data-create-placeholder="skills">{placeholder}</p>
          )}
        </div>
        <div className="dshBotsGroup" data-create-connectors>
          <div className="dshBotsGroupTitle">
            {tr('create.connectors')} · {tr('home.connectorsLabel', { count: connectorsCount })}
          </div>
          {detail.connectors.length > 0 ? (
            <ul className="dshBotsList">
              {detail.connectors.map((connector, index) => {
                const connectorName = firstString(connector.name, connector.id) || `#${index + 1}`
                const secrets = firstArray(connector.requiredSecrets)
                const secretNames = secrets
                  .map(secret => firstString(secret.name, secret.label))
                  .filter(name => name !== '')
                return (
                  <li
                    key={`${connectorName}-${index}`}
                    className="dshBotsListItem"
                    data-create-connector={firstString(connector.id, connectorName)}
                  >
                    <span>{connectorName}</span>
                    {secretNames.length > 0 ? (
                      <span className="dshBotsCardMeta" data-create-secrets>
                        {tr('create.secretsLabel', { names: secretNames.join(', ') })}
                      </span>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          ) : connectorsCount === 0 ? (
            <p className="dshBotsHint">{tr('create.connectorsEmpty')}</p>
          ) : (
            <p className="dshBotsHint" data-create-placeholder="connectors">{placeholder}</p>
          )}
        </div>
        <div className="dshBotsGroup" data-create-tasks>
          <div className="dshBotsGroupTitle">{tr('create.tasks')}</div>
          {detail.tasks.length > 0 ? (
            <ul className="dshBotsList">
              {detail.tasks.map((task, index) => {
                const taskTitle = firstString(task.title, task.name, task.key) || `#${index + 1}`
                return (
                  <li
                    key={`${firstString(task.key) || taskTitle}-${index}`}
                    className="dshBotsListItem"
                    data-create-task={firstString(task.key) || taskTitle}
                  >
                    <span>{taskTitle}</span>
                    <span className="dshBotsBadge" data-create-task-off>{tr('create.tasksDefaultOff')}</span>
                  </li>
                )
              })}
            </ul>
          ) : tasksCount > 0 ? (
            <p className="dshBotsHint" data-create-placeholder="tasks">{placeholder}</p>
          ) : (
            <p className="dshBotsHint">{tr('create.tasksEmpty')}</p>
          )}
        </div>
        {renderNameField()}
        {renderWorkDirField()}
        {tooOld ? (
          <p className="dshBotsError" role="alert" data-create-too-old>{tr('create.tooOld')}</p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="create-wizard" role="presentation">
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-create-title"
        data-bot-dialog="create"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-create-title" className="dshBotsModalTitle">{tr('create.title')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-create-close
            disabled={busy}
            onClick={handleClose}
          >
            {tr('common.close')}
          </button>
        </div>
        {mode === 'market' ? null : (
          <div className="dshBotsChips" role="tablist" aria-label={tr('create.title')}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'blank'}
              className={`dshBotsChip${tab === 'blank' ? ' dshBotsChipActive' : ''}`}
              data-create-tab="blank"
              disabled={busy}
              onClick={() => switchTab('blank')}
            >
              {tr('create.tabBlank')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'market'}
              className={`dshBotsChip${tab === 'market' ? ' dshBotsChipActive' : ''}`}
              data-create-tab="market"
              disabled={busy}
              onClick={() => switchTab('market')}
            >
              {tr('create.tabMarket')}
            </button>
          </div>
        )}
        <form className="dshBotsModalForm" onSubmit={handleSubmit} noValidate>
          <div className="dshBotsModalBody">
            {tab === 'blank'
              ? renderBlank()
              : selectedEntry !== null
                ? renderMarketDetail()
                : renderMarketList()}
            {error !== '' ? (
              <p className="dshBotsError" role="alert" data-create-error>{error}</p>
            ) : null}
          </div>
          <div className="dshBotsModalFooter">
            <button
              type="button"
              className="dshBotsBtn"
              data-create-cancel
              disabled={busy}
              onClick={handleClose}
            >
              {tr('create.cancel')}
            </button>
            <button
              type="submit"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-create-submit
              disabled={busy || !canSubmit}
            >
              {busy ? tr('create.busy') : tr('create.submit')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
