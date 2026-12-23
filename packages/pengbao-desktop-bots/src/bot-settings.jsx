import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'
import { MAX_AVATAR_BYTES, MAX_AVATAR_IMAGE, semverLt } from './bot-create.jsx'
import { BotSkillsSection } from './bot-skills.jsx'

const AVATAR_TYPES = Object.freeze(['image/png', 'image/jpeg', 'image/webp'])
const NAME_MAX = 40
const ROLE_MAX = 24
const IDLE_MODELS = Object.freeze({ status: 'idle', entries: [], defaultRef: '', error: null })
const IDLE_PRESETS = Object.freeze({ status: 'idle', presets: [], error: null })
const IDLE_EFFORTS = Object.freeze({ status: 'idle', ref: '', efforts: [], defaultEffort: '', error: null })
const IDLE_TEMPLATE = Object.freeze({ status: 'idle', entry: null, error: null })
const IDLE_PLUGINS = Object.freeze({ status: 'idle', plugins: [], error: null })

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
}

function charLength(value) {
  return Array.from(typeof value === 'string' ? value : '').length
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
    const probe = t('settings.title')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === resolveMessage('zh', 'settings.title')) return 'zh-CN'
    if (probe === resolveMessage('en', 'settings.title')) return 'en'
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

function chosenDirectory(result) {
  if (typeof result === 'string') return result.trim()
  if (!isObject(result)) return ''
  return firstString(result.path, result.directory, result.dir, result.value, result.folder)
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

function avatarDataUrlOf(value) {
  if (typeof value === 'string' && value.trim() !== '') {
    return value.startsWith('data:') ? value : `data:image/png;base64,${value}`
  }
  if (isObject(value)) {
    for (const key of ['dataUrl', 'dataURL', 'url', 'src']) {
      if (typeof value[key] === 'string' && value[key] !== '') {
        return value[key].startsWith('data:') ? value[key] : `data:image/png;base64,${value[key]}`
      }
    }
    for (const key of ['image', 'base64', 'data']) {
      if (typeof value[key] === 'string' && value[key] !== '') {
        return value[key].startsWith('data:') ? value[key] : `data:image/png;base64,${value[key]}`
      }
    }
  }
  return ''
}

function triggerText(trigger) {
  if (typeof trigger === 'string') return trigger.trim()
  if (!isObject(trigger)) return ''
  return Object.entries(trigger).map(([key, value]) => {
    if (typeof value === 'string' || typeof value === 'number') return `${key}: ${value}`
    if (isObject(value)) {
      const parts = Object.entries(value).map(([innerKey, innerValue]) => (
        Array.isArray(innerValue) ? `${innerKey}=${innerValue.join(',')}` : `${innerKey}=${innerValue}`
      ))
      return `${key}: ${parts.join(' ')}`
    }
    return key
  }).join(' ')
}

function modelEntriesOf(value) {
  if (Array.isArray(value)) return value.filter(isObject)
  if (isObject(value)) {
    for (const key of ['models', 'entries']) {
      if (Array.isArray(value[key])) return value[key].filter(isObject)
    }
  }
  return []
}

function defaultModelOf(value, snapshot) {
  if (typeof value === 'string') return value.trim()
  if (isObject(value)) {
    const direct = firstString(value.defaultModel, value.defaultRef, value.profileDefaultModel)
    if (direct !== '') return direct
  }
  const state = snapshot?.bots?.value
  return firstString(state?.defaultModel, state?.profileDefaultModel, state?.defaultModelRef)
}

function presetsListOf(result) {
  if (Array.isArray(result)) return result.filter(isObject)
  if (isObject(result) && Array.isArray(result.presets)) return result.presets.filter(isObject)
  return []
}

function brokenReasonOf(preset) {
  if (!isObject(preset)) return ''
  if (typeof preset.broken === 'string' && preset.broken.trim() !== '') return preset.broken.trim()
  if (preset.broken === true) return firstString(preset.reason, preset.problem) || 'unavailable'
  return ''
}

function templatesListOf(value) {
  if (Array.isArray(value)) return value.filter(isObject)
  if (isObject(value) && Array.isArray(value.templates)) return value.templates.filter(isObject)
  return []
}

function findTemplateEntry(list, binding) {
  if (!Array.isArray(list) || !isObject(binding)) return null
  const entryId = firstString(binding.entryId)
  if (entryId !== '') {
    const match = list.find(item => firstString(item.entryId, item.id) === entryId)
    if (match) return match
  }
  const packageId = firstString(binding.packageId)
  if (packageId !== '') {
    const match = list.find(item => isObject(item.manifest) && firstString(item.manifest.id) === packageId)
    if (match) return match
  }
  const generationId = firstString(binding.generationId)
  if (generationId !== '') {
    const match = list.find(item => firstString(item.current) === generationId
      || (Array.isArray(item.generations) && item.generations.includes(generationId)))
    if (match) return match
  }
  return null
}

function manifestOfTemplate(entry) {
  if (!isObject(entry)) return null
  if (isObject(entry.manifest)) return entry.manifest
  if (isObject(entry.currentManifest)) return entry.currentManifest
  if (Array.isArray(entry.generations)) {
    const current = entry.generations.find(generation => (
      isObject(generation) && firstString(generation.generationId, generation.id) === firstString(entry.current)
    ))
    if (isObject(current?.manifest)) return current.manifest
  }
  return null
}

function pluginsListOf(result) {
  const list = Array.isArray(result)
    ? result
    : isObject(result) && Array.isArray(result.plugins)
      ? result.plugins
      : []
  return list
    .filter(isObject)
    .filter(plugin => plugin.installed !== false)
    .map(plugin => ({
      name: firstString(plugin.name, plugin.id, plugin.packageName),
      version: firstString(plugin.version),
      enabled: plugin.enabled === true
    }))
}

function findBotInSnapshot(snapshot, botId) {
  const list = snapshot?.bots?.value?.bots
  if (!Array.isArray(list) || botId === '') return null
  return list.find(candidate => isObject(candidate) && firstString(candidate.id) === botId) ?? null
}

function settingsErrorText(tr, failure) {
  if (isObject(failure)
    && (failure.code === 'bot/refused' || failure.code === 'bot/invalid')
    && typeof failure.message === 'string'
    && failure.message.trim() !== ''
    && /avatar/iu.test(failure.message)) {
    return tr('settings.avatarRejected', { reason: failure.message.trim() })
  }
  return errorMessage(tr, failure)
}

/**
 * Bot settings dialog: identity, model/preset, template-provided skills,
 * connector declarations, example tasks, shared plugins, template source
 * update/rollback/unlink, and deletion.
 */
export function BotSettingsDialog({
  open = false,
  bot,
  bots,
  store,
  runtime,
  api,
  ui,
  t: tProp,
  locale,
  onClose,
  onChanged,
  onOpenPublish
}) {
  void bots
  const tr = useTranslator(locale, tProp)
  const botId = isObject(bot) ? firstString(bot.id) : ''
  const avatarSeq = React.useRef(0)
  const storeRef = React.useRef(store)
  storeRef.current = store

  const subscribeStore = React.useCallback(listener => {
    if (store && typeof store.subscribe === 'function') {
      const unsubscribe = store.subscribe(listener)
      return typeof unsubscribe === 'function' ? unsubscribe : () => {}
    }
    return () => {}
  }, [store])
  const getStoreSnapshot = React.useCallback(() => {
    if (store && typeof store.getSnapshot === 'function') {
      try {
        const snapshot = store.getSnapshot()
        return isObject(snapshot) ? snapshot : null
      } catch {
        return null
      }
    }
    return null
  }, [store])
  const snapshot = React.useSyncExternalStore(subscribeStore, getStoreSnapshot, getStoreSnapshot)
  const snapshotRef = React.useRef(snapshot)
  snapshotRef.current = snapshot
  const readSnapshotNow = React.useCallback(() => {
    const current = storeRef.current
    if (current && typeof current.getSnapshot === 'function') {
      try {
        const value = current.getSnapshot()
        if (isObject(value)) return value
      } catch {
        // Fall back to the last rendered snapshot.
      }
    }
    return snapshotRef.current
  }, [])

  const bindings = isObject(snapshot?.desktop?.bindings) ? snapshot.desktop.bindings : {}
  const binding = botId !== '' && isObject(bindings[botId]) ? bindings[botId] : null
  const bindingRef = React.useRef(binding)
  bindingRef.current = binding
  const bindingKey = binding === null
    ? ''
    : [firstString(binding.entryId), firstString(binding.packageId), firstString(binding.version), firstString(binding.generationId)].join('|')

  const catalogEntries = Array.isArray(snapshot?.catalog?.entries)
    ? snapshot.catalog.entries.filter(isObject)
    : []

  const [fields, setFields] = React.useState({ name: '', role: '', instructions: '', workDir: '' })
  const [baseline, setBaseline] = React.useState({ name: '', role: '', instructions: '', workDir: '' })
  const [avatarData, setAvatarData] = React.useState('')
  const [avatarError, setAvatarError] = React.useState('')
  const [currentAvatar, setCurrentAvatar] = React.useState('')
  const [modelValue, setModelValue] = React.useState('')
  const [effortValue, setEffortValue] = React.useState('')
  const [presetValue, setPresetValue] = React.useState('')
  const [modelsState, setModelsState] = React.useState(IDLE_MODELS)
  const [presetsState, setPresetsState] = React.useState(IDLE_PRESETS)
  const [effortsState, setEffortsState] = React.useState(IDLE_EFFORTS)
  const [templateState, setTemplateState] = React.useState(IDLE_TEMPLATE)
  const [pluginsState, setPluginsState] = React.useState(IDLE_PLUGINS)
  const [busy, setBusy] = React.useState('')
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [confirm, setConfirm] = React.useState('')

  React.useEffect(() => {
    if (!open) {
      avatarSeq.current += 1
      setFields({ name: '', role: '', instructions: '', workDir: '' })
      setBaseline({ name: '', role: '', instructions: '', workDir: '' })
      setAvatarData('')
      setAvatarError('')
      setCurrentAvatar('')
      setModelValue('')
      setEffortValue('')
      setPresetValue('')
      setModelsState(IDLE_MODELS)
      setPresetsState(IDLE_PRESETS)
      setEffortsState(IDLE_EFFORTS)
      setTemplateState(IDLE_TEMPLATE)
      setPluginsState(IDLE_PLUGINS)
      setBusy('')
      setError('')
      setNotice('')
      setConfirm('')
      return
    }
    const source = isObject(bot) ? bot : {}
    const nextFields = {
      name: firstString(source.name),
      role: firstString(source.role),
      instructions: typeof source.instructions === 'string' ? source.instructions.trim() : '',
      workDir: firstString(source.workDir)
    }
    avatarSeq.current += 1
    setFields(nextFields)
    setBaseline(nextFields)
    setAvatarData('')
    setAvatarError('')
    setCurrentAvatar('')
    setModelValue(firstString(source.model, source.appliedModel))
    setEffortValue(firstString(source.effort))
    setPresetValue(typeof source.agentPreset === 'string' ? source.agentPreset.trim() : '')
    setModelsState({ ...IDLE_MODELS, status: 'loading' })
    setPresetsState({ ...IDLE_PRESETS, status: 'loading' })
    setEffortsState(IDLE_EFFORTS)
    setTemplateState({ ...IDLE_TEMPLATE, status: bindingRef.current === null ? 'ready' : 'loading' })
    setPluginsState({ ...IDLE_PLUGINS, status: 'loading' })
    setBusy('')
    setError('')
    setNotice('')
    setConfirm('')
  }, [open, botId])

  // Load the model catalog and agent presets for the pickers.
  React.useEffect(() => {
    if (!open || botId === '') return undefined
    let cancelled = false
    setModelsState(prev => ({ ...prev, status: 'loading', error: null }))
    setPresetsState(prev => ({ ...prev, status: 'loading', error: null }))
    async function load() {
      let modelsResult
      let modelsError = null
      const requestedModels = Boolean(runtime && typeof runtime.models === 'function')
      if (requestedModels) {
        try {
          modelsResult = await runtime.models()
        } catch (failure) {
          modelsError = failure ?? new Error('models failed')
        }
      }
      if (cancelled) return
      // `runtime.models()` refreshes the runtime catalog but only returns a key;
      // pull the refreshed state so the picker and the bot list see the new catalog.
      if (requestedModels
        && modelsError === null
        && storeRef.current
        && typeof storeRef.current.refreshBots === 'function') {
        try {
          await storeRef.current.refreshBots()
        } catch {
          // The state catalog is best effort when the runtime only returns a key.
        }
        if (cancelled) return
      }
      const refreshed = readSnapshotNow()
      let entries = modelEntriesOf(modelsResult)
      if (entries.length === 0) entries = modelEntriesOf(refreshed?.bots?.value?.models)
      let defaultRef = defaultModelOf(modelsResult, refreshed)
      if (defaultRef === '') {
        const marked = entries.find(entry => entry.default === true || entry.isDefault === true)
        if (marked) defaultRef = firstString(marked.ref, marked.id)
      }
      setModelsState({
        status: modelsError === null || entries.length > 0 ? 'ready' : 'error',
        entries,
        defaultRef,
        error: modelsError
      })

      let presetsError = null
      let presets = []
      if (runtime && typeof runtime.presets === 'function') {
        try {
          presets = presetsListOf(await runtime.presets())
        } catch (failure) {
          presetsError = failure ?? new Error('presets failed')
        }
      }
      if (cancelled) return
      setPresetsState({
        status: presetsError === null ? 'ready' : 'error',
        presets,
        error: presetsError
      })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [open, botId, runtime, readSnapshotNow])

  // Reasoning efforts depend on the selected model; hidden when none exist.
  React.useEffect(() => {
    if (!open) return undefined
    const ref = modelValue.trim()
    if (ref === '' || !runtime || typeof runtime.efforts !== 'function') {
      setEffortsState({ status: 'ready', ref: '', efforts: [], defaultEffort: '', error: null })
      return undefined
    }
    let cancelled = false
    setEffortsState({ status: 'loading', ref, efforts: [], defaultEffort: '', error: null })
    Promise.resolve()
      .then(() => runtime.efforts(ref))
      .then(result => {
        if (cancelled) return
        const list = Array.isArray(result)
          ? result
          : isObject(result) && Array.isArray(result.efforts)
            ? result.efforts
            : []
        const efforts = list.filter(isObject).map(effort => ({
          id: firstString(effort.id, effort.value, effort.name),
          name: firstString(effort.name, effort.id),
          description: firstString(effort.description)
        })).filter(effort => effort.id !== '')
        setEffortsState({
          status: 'ready',
          ref,
          efforts,
          defaultEffort: isObject(result) ? firstString(result.defaultEffort) : '',
          error: null
        })
        if (efforts.length === 0) {
          setEffortValue(previous => (previous === '' ? previous : ''))
        }
      }, failure => {
        if (cancelled) return
        setEffortsState({ status: 'error', ref, efforts: [], defaultEffort: '', error: failure ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [open, modelValue, runtime])

  // Resolve the binding's template manifest for skills/connectors/tasks.
  React.useEffect(() => {
    if (!open) return undefined
    const currentBinding = bindingRef.current
    if (currentBinding === null) {
      setTemplateState({ status: 'ready', entry: null, error: null })
      return undefined
    }
    let cancelled = false
    setTemplateState(prev => ({ status: 'loading', entry: prev.entry, error: null }))
    const fallbackEntry = findTemplateEntry(templatesListOf(readSnapshotNow()?.desktop?.templates), currentBinding)
    if (!api || typeof api.templates !== 'function') {
      setTemplateState({ status: 'ready', entry: fallbackEntry, error: null })
      return undefined
    }
    Promise.resolve()
      .then(() => api.templates())
      .then(result => {
        if (cancelled) return
        const match = findTemplateEntry(templatesListOf(result), currentBinding) ?? fallbackEntry
        setTemplateState({ status: 'ready', entry: match, error: null })
      }, failure => {
        if (cancelled) return
        const fallback = findTemplateEntry(templatesListOf(readSnapshotNow()?.desktop?.templates), currentBinding)
        setTemplateState({
          status: 'ready',
          entry: fallback,
          error: fallback === null ? (failure ?? new Error('templates failed')) : null
        })
      })
    return () => {
      cancelled = true
    }
  }, [open, botId, bindingKey, api, readSnapshotNow])

  // Shared plugin view.
  React.useEffect(() => {
    if (!open || botId === '') return undefined
    if (!api || typeof api.plugins !== 'function') {
      setPluginsState({ status: 'ready', plugins: [], error: null })
      return undefined
    }
    let cancelled = false
    setPluginsState({ status: 'loading', plugins: [], error: null })
    Promise.resolve()
      .then(() => api.plugins())
      .then(result => {
        if (cancelled) return
        setPluginsState({ status: 'ready', plugins: pluginsListOf(result), error: null })
      }, failure => {
        if (cancelled) return
        setPluginsState({ status: 'error', plugins: [], error: failure ?? null })
      })
    return () => {
      cancelled = true
    }
  }, [open, botId, api])

  // Current avatar preview (best effort); a newly selected image takes over.
  React.useEffect(() => {
    if (!open || botId === '') return undefined
    const seq = ++avatarSeq.current
    const source = isObject(bot) ? bot : {}
    const direct = avatarDataUrlOf(source.avatar)
    if (direct !== '') {
      setCurrentAvatar(direct)
      return undefined
    }
    if (!runtime || typeof runtime.avatar !== 'function') {
      setCurrentAvatar('')
      return undefined
    }
    let cancelled = false
    Promise.resolve()
      .then(() => runtime.avatar(botId))
      .then(result => {
        if (!cancelled && avatarSeq.current === seq) setCurrentAvatar(avatarDataUrlOf(result))
      }, () => {
        if (!cancelled && avatarSeq.current === seq) setCurrentAvatar('')
      })
    return () => {
      cancelled = true
    }
  }, [open, botId, runtime])

  React.useEffect(() => {
    if (!open) return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    if (!doc || typeof doc.addEventListener !== 'function') return undefined
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc') && busy === '') {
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

  if (!open) return null

  const trimmedName = fields.name.trim()
  const trimmedRole = fields.role.trim()
  const trimmedInstructions = fields.instructions.trim()
  const trimmedWorkDir = fields.workDir.trim()
  const nameValid = charLength(trimmedName) >= 1 && charLength(trimmedName) <= NAME_MAX
  const roleValid = charLength(trimmedRole) <= ROLE_MAX
  const workDirValid = trimmedWorkDir !== ''
  const identityPatch = {}
  if (trimmedName !== baseline.name) identityPatch.name = trimmedName
  if (trimmedRole !== baseline.role) identityPatch.role = trimmedRole
  if (trimmedInstructions !== baseline.instructions) identityPatch.instructions = trimmedInstructions
  if (trimmedWorkDir !== baseline.workDir) identityPatch.workDir = trimmedWorkDir
  if (avatarData !== '') identityPatch.avatar = { image: avatarData }
  const identityDirty = Object.keys(identityPatch).length > 0
  const canSaveIdentity = busy === '' && nameValid && roleValid && workDirValid && avatarError === '' && identityDirty

  const canSaveModel = busy === '' && (
    modelValue.trim() !== '' || effortValue.trim() !== '' || presetValue.trim() !== ''
  )

  const activeManifest = binding === null ? null : manifestOfTemplate(templateState.entry)
  const skills = Array.isArray(activeManifest?.skills) ? activeManifest.skills.filter(isObject) : []
  const connectors = Array.isArray(activeManifest?.connectors) ? activeManifest.connectors.filter(isObject) : []
  const tasks = Array.isArray(activeManifest?.tasks) ? activeManifest.tasks.filter(isObject) : []

  const packageId = binding === null ? '' : firstString(binding.packageId, activeManifest?.id)
  const latestEntry = binding === null
    ? null
    : (packageId !== '' ? catalogEntries.find(entry => firstString(entry.packageId) === packageId) : null)
      ?? catalogEntries.find(entry => firstString(entry.id) === firstString(binding.entryId))
      ?? null
  const bindingVersion = binding === null ? '' : firstString(binding.version)
  const latestVersion = firstString(latestEntry?.version)
  const updateVersion = binding !== null
    && latestEntry !== null
    && latestVersion !== ''
    && latestVersion !== bindingVersion
    && (bindingVersion === '' || semverLt(bindingVersion, latestVersion))
    ? latestVersion
    : ''
  const publisher = binding === null
    ? ''
    : firstString(latestEntry?.owner, latestEntry?.publisher, binding.owner, binding.publisher, activeManifest?.author?.name)
  const sourceScope = binding === null ? '' : firstString(binding.scope, binding.sourceType, latestEntry?.sourceType)
  const sourceTeamName = binding === null ? '' : firstString(binding.teamName, latestEntry?.teamName)
  const sourceTypeLabel = sourceScope === 'enterprise'
    ? tr('settings.sourceEnterprise')
    : sourceTeamName !== ''
      ? tr('settings.sourceTeamWithName', { team: sourceTeamName })
      : tr('settings.sourceTeam')
  const generationId = binding === null ? '' : firstString(binding.generationId)
  const generationShort = generationId.length > 12 ? generationId.slice(0, 12) : generationId
  const hasPrevious = binding !== null && (
    (isObject(templateState.entry) && typeof templateState.entry.previous === 'string' && templateState.entry.previous.trim() !== '')
    || (isObject(templateState.entry) && Array.isArray(templateState.entry.generations) && templateState.entry.generations.length >= 2)
  )
  const templateUnavailable = binding !== null
    && templateState.status === 'ready'
    && templateState.error === null
    && activeManifest === null

  const modelOptions = []
  for (const entry of modelsState.entries) {
    const ref = firstString(entry.ref, entry.id, entry.value)
    if (ref === '') continue
    const name = firstString(entry.name, entry.title, entry.label)
    let label = name !== '' && name !== ref ? `${name} (${ref})` : ref
    if (ref === modelsState.defaultRef) label = `${label} · ${tr('settings.modelDefault')}`
    modelOptions.push({ ref, label })
  }
  if (modelValue.trim() !== '' && !modelOptions.some(option => option.ref === modelValue.trim())) {
    modelOptions.push({ ref: modelValue.trim(), label: modelValue.trim() })
  }

  const presetOptions = presetsState.presets.map(preset => {
    const id = firstString(preset.id, preset.key)
    if (id === '') return null
    const name = firstString(preset.name, preset.title, id)
    const base = name !== id ? `${name} (${id})` : id
    const reason = brokenReasonOf(preset)
    return {
      id,
      label: reason !== '' ? `${base} — ${tr('settings.presetBroken', { reason })}` : base,
      disabled: reason !== ''
    }
  }).filter(Boolean)
  if (presetValue.trim() !== '' && !presetOptions.some(option => option.id === presetValue.trim())) {
    presetOptions.push({ id: presetValue.trim(), label: presetValue.trim(), disabled: false })
  }

  const effortOptions = effortsState.efforts.map(effort => ({
    id: effort.id,
    label: effort.name !== effort.id ? `${effort.name} (${effort.id})` : effort.id
  }))
  if (effortValue.trim() !== '' && !effortOptions.some(option => option.id === effortValue.trim())) {
    effortOptions.push({ id: effortValue.trim(), label: effortValue.trim() })
  }
  const showEffort = effortsState.status === 'ready'
    && effortsState.ref === modelValue.trim()
    && effortOptions.length > 0

  async function refreshAfterChange() {
    if (store && typeof store.refreshBots === 'function') {
      try {
        await store.refreshBots()
      } catch {
        // Refresh failures do not undo the completed mutation.
      }
    }
    if (store && typeof store.refreshDesktop === 'function') {
      try {
        await store.refreshDesktop()
      } catch {
        // Refresh failures do not undo the completed mutation.
      }
    }
  }

  function updateField(key, value) {
    setFields(prev => ({ ...prev, [key]: value }))
    setError('')
    setNotice('')
  }

  function handleAvatarChange(event) {
    const input = event?.target
    const file = input && input.files && input.files.length > 0 ? input.files[0] : null
    avatarSeq.current += 1
    const seq = avatarSeq.current
    setAvatarError('')
    setError('')
    setNotice('')
    if (!file) {
      setAvatarData('')
      return
    }
    const size = Number(file.size)
    if (Number.isFinite(size) && size > MAX_AVATAR_BYTES) {
      setAvatarData('')
      setAvatarError(tr('settings.avatarTooLarge'))
      return
    }
    const type = typeof file.type === 'string' ? file.type.toLowerCase() : ''
    const fileName = typeof file.name === 'string' ? file.name.toLowerCase() : ''
    const typeOk = AVATAR_TYPES.includes(type)
      || (type === '' && /\.(png|jpe?g|webp)$/.test(fileName))
    if (!typeOk) {
      setAvatarData('')
      setAvatarError(tr('settings.avatarInvalidType'))
      return
    }
    readFileAsDataUrl(file).then(dataUrl => {
      if (avatarSeq.current !== seq) return
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        if (dataUrl.length > MAX_AVATAR_IMAGE) {
          setAvatarData('')
          setAvatarError(tr('settings.avatarTooLarge'))
          return
        }
        setAvatarData(dataUrl)
        setAvatarError('')
      } else {
        setAvatarData('')
        setAvatarError(tr('settings.avatarInvalidType'))
      }
    }, () => {
      if (avatarSeq.current !== seq) return
      setAvatarData('')
      setAvatarError(tr('settings.avatarReadFailed'))
    })
  }

  async function handlePickDirectory() {
    if (busy !== '' || !ui || typeof ui.pickDirectory !== 'function') return
    try {
      const picked = chosenDirectory(await ui.pickDirectory())
      if (picked !== '') updateField('workDir', picked)
    } catch {
      // Keep the current value when the picker fails or is cancelled.
    }
  }

  async function handleSaveIdentity() {
    if (!canSaveIdentity) return
    setBusy('identity')
    setError('')
    setNotice('')
    try {
      const updated = await runtime.updateBot(botId, identityPatch)
      const savedAvatar = avatarData
      const nextBaseline = {
        name: trimmedName,
        role: trimmedRole,
        instructions: trimmedInstructions,
        workDir: trimmedWorkDir
      }
      setBaseline(nextBaseline)
      setFields(nextBaseline)
      avatarSeq.current += 1
      if (savedAvatar !== '') setCurrentAvatar(savedAvatar)
      setAvatarData('')
      setBusy('')
      const merged = isObject(updated)
        ? updated
        : { ...(isObject(bot) ? bot : {}), ...identityPatch, id: botId }
      await onChanged?.(merged)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
    }
  }

  async function handleSaveModel() {
    if (!canSaveModel) return
    setBusy('model')
    setError('')
    setNotice('')
    try {
      const payload = {
        model: modelValue.trim(),
        effort: effortValue.trim(),
        agentPreset: presetValue.trim()
      }
      const updated = await runtime.updateBot(botId, payload)
      setBusy('')
      const merged = isObject(updated)
        ? updated
        : { ...(isObject(bot) ? bot : {}), ...payload, id: botId }
      await onChanged?.(merged)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
    }
  }

  async function handleUpdate() {
    if (busy !== '' || binding === null || updateVersion === '') return
    setBusy('update')
    setError('')
    setNotice('')
    try {
      const targetId = firstString(binding.entryId, latestEntry?.id)
      const dl = await api.download({ id: targetId, version: updateVersion })
      if (!isObject(dl) || !isObject(dl.manifest)) throw contractError()
      const source = isObject(dl.source) ? dl.source : {}
      const nextGenerationId = firstString(dl.generationId, source.generationId)
      if (nextGenerationId === '') throw contractError()
      const imported = await runtime.importTemplate({
        mode: 'update',
        botId,
        manifest: manifestForRuntime(dl.manifest),
        files: templateFilesForRuntime(dl.files, dl.manifest),
        source: { ...source, generationId: nextGenerationId }
      })
      const importedBotId = isObject(imported) ? firstString(imported.botId) : ''
      if (importedBotId === '' || importedBotId !== botId) throw contractError()
      await api.bindBot(botId, {
        ...binding,
        ...source,
        generationId: nextGenerationId
      })
      await refreshAfterChange()
      setBusy('')
      setNotice(tr('settings.updateDone', { version: firstString(dl.manifest.version, updateVersion) }))
      const latestBot = findBotInSnapshot(readSnapshotNow(), botId) ?? bot
      await onChanged?.(latestBot)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
    }
  }

  async function handleRollback() {
    if (busy !== '' || binding === null) return
    setBusy('rollback')
    setError('')
    setNotice('')
    try {
      const prev = await api.rollback(botId)
      if (!isObject(prev) || !isObject(prev.manifest)) throw contractError()
      const source = isObject(prev.source) ? prev.source : {}
      const nextGenerationId = firstString(prev.generationId, source.generationId)
      if (nextGenerationId === '') throw contractError()
      const imported = await runtime.importTemplate({
        mode: 'update',
        botId,
        manifest: manifestForRuntime(prev.manifest),
        files: templateFilesForRuntime(prev.files, prev.manifest),
        source: { ...source, generationId: nextGenerationId }
      })
      const importedBotId = isObject(imported) ? firstString(imported.botId) : ''
      if (importedBotId === '' || importedBotId !== botId) throw contractError()
      const nextVersion = firstString(prev.manifest.version, binding.version)
      const nextSha = firstString(source.sha256, binding.sha256)
      await api.bindBot(botId, {
        ...binding,
        version: nextVersion,
        sha256: nextSha,
        generationId: nextGenerationId
      })
      await refreshAfterChange()
      setBusy('')
      setNotice(tr('settings.rollbackDone', { version: nextVersion }))
      const latestBot = findBotInSnapshot(readSnapshotNow(), botId) ?? bot
      await onChanged?.(latestBot)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
    }
  }

  async function handleDetach() {
    if (busy !== '' || binding === null) return
    setBusy('detach')
    setError('')
    setNotice('')
    setConfirm('')
    try {
      await api.unbindBot(botId)
      await refreshAfterChange()
      setBusy('')
      setNotice(tr('settings.detachDone'))
      const latestBot = findBotInSnapshot(readSnapshotNow(), botId) ?? bot
      await onChanged?.(latestBot)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
    }
  }

  async function handleDelete() {
    if (busy !== '') return
    setBusy('delete')
    setError('')
    setNotice('')
    setConfirm('')
    try {
      await runtime.deleteBot(botId)
    } catch (failure) {
      setBusy('')
      setError(settingsErrorText(tr, failure))
      return
    }
    // The Bot is gone at this point; sidecar/session cleanup and refreshes are
    // best effort so a stale sidecar record cannot turn a deletion into an error.
    if (api && typeof api.removeSessions === 'function') {
      try {
        await api.removeSessions({ botId })
      } catch {
        // Continue so the local binding and UI still clean up.
      }
    }
    if (api && typeof api.unbindBot === 'function') {
      try {
        await api.unbindBot(botId)
      } catch {
        // A missing binding (404) or sidecar cleanup failure is ignored.
      }
    }
    if (store && typeof store.refreshBots === 'function') {
      try {
        await store.refreshBots()
      } catch {
        // Deletion already succeeded; refresh is best effort.
      }
    }
    if (store && typeof store.refreshDesktop === 'function') {
      try {
        await store.refreshDesktop()
      } catch {
        // Deletion already succeeded; refresh is best effort.
      }
    }
    setBusy('')
    try {
      await onChanged?.(null, { deleted: true })
    } catch {
      // The parent refresh failure must not reopen the deleted Bot's dialog.
    }
    onClose?.()
  }

  const previewAvatar = avatarData !== '' ? avatarData : currentAvatar

  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="settings" role="presentation">
      <div
        className="dshBotsModal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-settings-title"
        data-bot-dialog="settings"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-settings-title" className="dshBotsModalTitle">{tr('settings.title')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-settings-close
            disabled={busy !== ''}
            onClick={() => { if (busy === '') onClose?.() }}
          >
            {tr('common.close')}
          </button>
        </div>
        <div className="dshBotsModalBody">
          {error !== '' ? (
            <p className="dshBotsError" role="alert" data-settings-error>{error}</p>
          ) : null}
          {notice !== '' ? (
            <p className="dshBotsHint" role="status" data-settings-notice>{notice}</p>
          ) : null}

          <section className="dshBotsSection" data-settings-section="identity">
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.identitySection')}</h4>
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-name">{tr('settings.name')}</label>
              <input
                id="dsh-bots-settings-name"
                data-settings-field="name"
                type="text"
                value={fields.name}
                maxLength={NAME_MAX}
                placeholder={tr('settings.namePlaceholder')}
                disabled={busy !== ''}
                onChange={event => updateField('name', event.target.value)}
              />
              {!nameValid ? (
                <p className="dshBotsError" role="alert" data-settings-field-error="name">{tr('settings.nameInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-role">{tr('settings.role')}</label>
              <input
                id="dsh-bots-settings-role"
                data-settings-field="role"
                type="text"
                value={fields.role}
                maxLength={ROLE_MAX}
                placeholder={tr('settings.rolePlaceholder')}
                disabled={busy !== ''}
                onChange={event => updateField('role', event.target.value)}
              />
              {!roleValid ? (
                <p className="dshBotsError" role="alert" data-settings-field-error="role">{tr('settings.roleInvalid')}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-avatar">{tr('settings.avatar')}</label>
              <div className="dshBotsRow">
                {previewAvatar !== '' ? (
                  <span className="dshBotsAvatar" aria-hidden="true">
                    <img src={previewAvatar} alt="" data-settings-avatar-preview />
                  </span>
                ) : null}
                <input
                  id="dsh-bots-settings-avatar"
                  data-settings-field="avatar"
                  type="file"
                  accept={AVATAR_TYPES.join(',')}
                  disabled={busy !== ''}
                  onChange={handleAvatarChange}
                />
              </div>
              <span className="dshBotsHint">{tr('settings.avatarHint')} {tr('settings.avatarKeep')}</span>
              {avatarError !== '' ? (
                <p className="dshBotsError" role="alert" data-settings-avatar-error>{avatarError}</p>
              ) : null}
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-instructions">{tr('settings.instructions')}</label>
              <textarea
                id="dsh-bots-settings-instructions"
                data-settings-field="instructions"
                value={fields.instructions}
                placeholder={tr('settings.instructionsPlaceholder')}
                disabled={busy !== ''}
                onChange={event => updateField('instructions', event.target.value)}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-workdir">{tr('settings.workDir')}</label>
              <div className="dshBotsRow">
                <input
                  id="dsh-bots-settings-workdir"
                  data-settings-field="workDir"
                  type="text"
                  value={fields.workDir}
                  placeholder={tr('settings.workDirPlaceholder')}
                  disabled={busy !== ''}
                  onChange={event => updateField('workDir', event.target.value)}
                />
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-settings-pick-dir
                  disabled={busy !== ''}
                  onClick={() => { void handlePickDirectory() }}
                >
                  {tr('settings.pickDirectory')}
                </button>
              </div>
              {!workDirValid ? (
                <p className="dshBotsError" role="alert" data-settings-field-error="workDir">{tr('settings.workDirRequired')}</p>
              ) : null}
            </div>
            <div className="dshBotsRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                data-settings-save-identity
                disabled={!canSaveIdentity}
                onClick={() => { void handleSaveIdentity() }}
              >
                {busy === 'identity' ? tr('settings.saving') : tr('settings.saveIdentity')}
              </button>
            </div>
          </section>

          <section
            className="dshBotsSection"
            data-settings-section="model"
            data-settings-models-status={modelsState.status}
            data-settings-presets-status={presetsState.status}
            data-settings-efforts-status={effortsState.status}
          >
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.modelSection')}</h4>
            </div>
            {modelsState.status === 'loading' || modelsState.status === 'idle' ? (
              <p className="dshBotsHint">{tr('settings.modelLoading')}</p>
            ) : null}
            {modelsState.status === 'error' ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, modelsState.error)}</p>
            ) : null}
            {modelsState.status === 'ready' && modelOptions.length === 0 && modelValue.trim() === '' ? (
              <p className="dshBotsHint">{tr('settings.modelEmpty')}</p>
            ) : null}
            {modelsState.status === 'ready' ? (
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-settings-model">{tr('settings.model')}</label>
                <select
                  id="dsh-bots-settings-model"
                  data-settings-field="model"
                  value={modelValue.trim()}
                  disabled={busy !== ''}
                  onChange={event => {
                    setModelValue(event.target.value)
                    setEffortValue('')
                    setError('')
                    setNotice('')
                  }}
                >
                  <option value="">{tr('settings.modelPlaceholder')}</option>
                  {modelOptions.map(option => (
                    <option key={option.ref} value={option.ref}>{option.label}</option>
                  ))}
                </select>
              </div>
            ) : null}
            {showEffort ? (
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-settings-effort">{tr('settings.effort')}</label>
                <select
                  id="dsh-bots-settings-effort"
                  data-settings-field="effort"
                  value={effortValue.trim()}
                  disabled={busy !== ''}
                  onChange={event => { setEffortValue(event.target.value); setError(''); setNotice('') }}
                >
                  <option value="">{tr('settings.effortDefault')}</option>
                  {effortOptions.map(option => (
                    <option key={option.id} value={option.id}>{option.label}</option>
                  ))}
                </select>
              </div>
            ) : null}
            {presetsState.status === 'loading' || presetsState.status === 'idle' ? (
              <p className="dshBotsHint">{tr('common.loading')}</p>
            ) : null}
            {presetsState.status === 'error' ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, presetsState.error)}</p>
            ) : null}
            {presetsState.status === 'ready' ? (
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-settings-preset">{tr('settings.preset')}</label>
                <select
                  id="dsh-bots-settings-preset"
                  data-settings-field="agentPreset"
                  value={presetValue.trim()}
                  disabled={busy !== ''}
                  onChange={event => { setPresetValue(event.target.value); setError(''); setNotice('') }}
                >
                  <option value="">{tr('settings.presetDefault')}</option>
                  {presetOptions.map(option => (
                    <option key={option.id} value={option.id} disabled={option.disabled}>{option.label}</option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="dshBotsRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                data-settings-save-model
                disabled={!canSaveModel}
                onClick={() => { void handleSaveModel() }}
              >
                {busy === 'model' ? tr('settings.saving') : tr('settings.saveModel')}
              </button>
            </div>
          </section>

          <section
            className="dshBotsSection"
            data-settings-section="skills"
            data-settings-skills-status={templateState.status}
          >
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.skillsSection')}</h4>
            </div>
            {typeof runtime?.skillsList === 'function' ? (
              <BotSkillsSection
                bot={bot}
                runtime={runtime}
                t={tr}
                locale={locale}
                onChanged={refreshAfterChange}
              />
            ) : binding === null ? (
              <p className="dshBotsHint">{tr('settings.noInlineSkills')}</p>
            ) : templateState.status === 'loading' ? (
              <p className="dshBotsHint">{tr('common.loading')}</p>
            ) : templateState.error ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, templateState.error)}</p>
            ) : templateUnavailable ? (
              <p className="dshBotsHint" data-settings-template-unavailable>{tr('settings.templateUnavailable')}</p>
            ) : skills.length === 0 ? (
              <p className="dshBotsHint">{tr('settings.noInlineSkills')}</p>
            ) : (
              <ul className="dshBotsList">
                {skills.map((skill, index) => {
                  const name = firstString(skill.name, skill.title) || `#${index + 1}`
                  const description = firstString(skill.description)
                  const path = firstString(skill.path)
                    || (firstString(skill.name) !== '' ? `skills/${firstString(skill.name)}/SKILL.md` : '')
                  return (
                    <li key={`${name}-${index}`} className="dshBotsListItem" data-settings-skill={name}>
                      <span>{name}</span>
                      {description !== '' ? <span className="dshBotsCardMeta">{description}</span> : null}
                      {path !== '' ? <span className="dshBotsCardMeta" data-settings-skill-path>{path}</span> : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="dshBotsSection" data-settings-section="connectors">
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.connectorsSection')}</h4>
            </div>
            {binding !== null && templateState.status === 'loading' ? (
              <p className="dshBotsHint">{tr('common.loading')}</p>
            ) : binding !== null && templateState.error ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, templateState.error)}</p>
            ) : templateUnavailable ? (
              <p className="dshBotsHint" data-settings-template-unavailable>{tr('settings.templateUnavailable')}</p>
            ) : connectors.length > 0 ? (
              <ul className="dshBotsList">
                {connectors.map((connector, index) => {
                  const name = firstString(connector.name, connector.id) || `#${index + 1}`
                  const kind = firstString(connector.kind)
                  const authKind = firstString(connector.authKind)
                  const secrets = Array.isArray(connector.requiredSecrets)
                    ? connector.requiredSecrets.filter(isObject)
                    : []
                  const labels = secrets.map(secret => firstString(secret.label, secret.name)).filter(label => label !== '')
                  const docsUrl = firstString(connector.docsUrl)
                  return (
                    <li
                      key={`${firstString(connector.id, name)}-${index}`}
                      className="dshBotsListItem"
                      data-settings-connector={firstString(connector.id, name)}
                    >
                      <div className="dshBotsGroup">
                        <div className="dshBotsRow">
                          <span>{name}</span>
                          {kind !== '' ? <span className="dshBotsBadge">{kind}</span> : null}
                          {authKind !== '' ? <span className="dshBotsBadge">{authKind}</span> : null}
                        </div>
                        {labels.length > 0 ? (
                          <span className="dshBotsCardMeta" data-settings-connector-secrets>
                            {tr('settings.secretsLabel', { labels: labels.join(', ') })}
                          </span>
                        ) : null}
                        {docsUrl !== '' ? (
                          /^https?:\/\//iu.test(docsUrl) ? (
                            <a
                              className="dshBotsCardMeta"
                              data-settings-connector-docs
                              href={docsUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {`${tr('settings.docsLink')}: ${docsUrl}`}
                            </a>
                          ) : (
                            <span className="dshBotsCardMeta" data-settings-connector-docs>
                              {`${tr('settings.docsLink')}: ${docsUrl}`}
                            </span>
                          )
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="dshBotsHint">{tr('settings.connectorsEmpty')}</p>
            )}
            <p className="dshBotsHint" data-settings-connectors-note>{tr('settings.connectorsPhase2')}</p>
          </section>

          <section className="dshBotsSection" data-settings-section="tasks">
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.tasksSection')}</h4>
            </div>
            {binding !== null && templateState.status === 'loading' ? (
              <p className="dshBotsHint">{tr('common.loading')}</p>
            ) : binding !== null && templateState.error ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, templateState.error)}</p>
            ) : templateUnavailable ? (
              <p className="dshBotsHint" data-settings-template-unavailable>{tr('settings.templateUnavailable')}</p>
            ) : tasks.length > 0 ? (
              <ul className="dshBotsList">
                {tasks.map((task, index) => {
                  const title = firstString(task.title, task.name, task.key) || `#${index + 1}`
                  const trigger = triggerText(task.trigger)
                  return (
                    <li
                      key={`${firstString(task.key) || title}-${index}`}
                      className="dshBotsListItem"
                      data-settings-task={firstString(task.key) || title}
                    >
                      <span>{title}</span>
                      {trigger !== '' ? <span className="dshBotsCardMeta">{trigger}</span> : null}
                      <span className="dshBotsBadge" data-settings-task-default-off>
                        {tr('settings.tasksDefaultOff')}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="dshBotsHint">{tr('settings.tasksEmpty')}</p>
            )}
          </section>

          <section
            className="dshBotsSection"
            data-settings-section="plugins"
            data-settings-plugins-status={pluginsState.status}
          >
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.pluginsSection')}</h4>
            </div>
            {pluginsState.status === 'loading' || pluginsState.status === 'idle' ? (
              <p className="dshBotsHint">{tr('common.loading')}</p>
            ) : null}
            {pluginsState.status === 'error' ? (
              <p className="dshBotsError" role="alert">{errorMessage(tr, pluginsState.error)}</p>
            ) : null}
            {pluginsState.status === 'ready' && pluginsState.plugins.length === 0 ? (
              <p className="dshBotsHint" data-settings-plugins-empty>{tr('settings.pluginsEmpty')}</p>
            ) : null}
            {pluginsState.status === 'ready' && pluginsState.plugins.length > 0 ? (
              <ul className="dshBotsList">
                {pluginsState.plugins.map((plugin, index) => (
                  <li
                    key={`${plugin.name}-${index}`}
                    className="dshBotsListItem"
                    data-settings-plugin={plugin.name}
                  >
                    <span>
                      {tr('settings.pluginVersion', {
                        name: plugin.name !== '' ? plugin.name : '?',
                        version: plugin.version !== '' ? plugin.version : '?'
                      })}
                    </span>
                    <span className="dshBotsBadge">
                      {plugin.enabled ? tr('settings.pluginEnabled') : tr('settings.pluginDisabled')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="dshBotsHint" data-settings-plugins-note>{tr('settings.pluginsSharedNote')}</p>
          </section>

          <section
            className="dshBotsSection"
            data-settings-section="source"
            data-settings-source-status={templateState.status}
          >
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.sourceSection')}</h4>
            </div>
            {binding === null ? (
              <React.Fragment>
                <p className="dshBotsHint" data-settings-self-built>{tr('settings.selfBuilt')}</p>
                <div className="dshBotsRow">
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                    data-settings-share-publish
                    disabled={busy !== ''}
                    onClick={() => onOpenPublish?.(bot)}
                  >
                    {tr('settings.sharePublish')}
                  </button>
                </div>
              </React.Fragment>
            ) : (
              <React.Fragment>
                <ul className="dshBotsList" data-settings-source-info>
                  <li className="dshBotsListItem">
                    <span className="dshBotsBadge" data-settings-source-type>{sourceTypeLabel}</span>
                  </li>
                  {publisher !== '' ? (
                    <li className="dshBotsListItem">
                      <span className="dshBotsCardMeta" data-settings-publisher>
                        {tr('settings.publisher', { name: publisher })}
                      </span>
                    </li>
                  ) : null}
                  {packageId !== '' ? (
                    <li className="dshBotsListItem">
                      <span className="dshBotsCardMeta" data-settings-package-id>
                        {tr('settings.packageId', { id: packageId })}
                      </span>
                    </li>
                  ) : null}
                  {bindingVersion !== '' ? (
                    <li className="dshBotsListItem">
                      <span className="dshBotsCardMeta" data-settings-version>
                        {tr('settings.currentVersion', { version: bindingVersion })}
                      </span>
                    </li>
                  ) : null}
                  {generationShort !== '' ? (
                    <li className="dshBotsListItem">
                      <span
                        className="dshBotsCardMeta"
                        data-settings-generation
                        title={generationId}
                      >
                        {tr('settings.generation', { hash: generationShort })}
                      </span>
                    </li>
                  ) : null}
                </ul>
                {updateVersion !== '' ? (
                  <div className="dshBotsRow" data-settings-update-row>
                    <span className="dshBotsBadge dshBotsBadgeMain" data-settings-update-available>
                      {tr('settings.updateAvailable', { version: updateVersion })}
                    </span>
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                      data-settings-update
                      disabled={busy !== ''}
                      onClick={() => { void handleUpdate() }}
                    >
                      {busy === 'update' ? tr('settings.updating') : tr('settings.update')}
                    </button>
                    <span className="dshBotsHint">{tr('settings.updatePreserveHint')}</span>
                  </div>
                ) : null}
                {hasPrevious ? (
                  <div className="dshBotsRow" data-settings-rollback-row>
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnSmall"
                      data-settings-rollback
                      disabled={busy !== ''}
                      onClick={() => { void handleRollback() }}
                    >
                      {busy === 'rollback' ? tr('settings.rollingBack') : tr('settings.rollback')}
                    </button>
                    <span className="dshBotsHint">{tr('settings.rollbackHint')}</span>
                  </div>
                ) : null}
                {confirm === 'detach' ? (
                  <div className="dshBotsGroup" data-settings-detach-confirm-box>
                    <p className="dshBotsHint">{tr('settings.detachConfirm')}</p>
                    <div className="dshBotsRow">
                      <button
                        type="button"
                        className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                        data-settings-detach-confirm
                        disabled={busy !== ''}
                        onClick={() => { void handleDetach() }}
                      >
                        {busy === 'detach' ? tr('settings.detachBusy') : tr('settings.detachConfirmButton')}
                      </button>
                      <button
                        type="button"
                        className="dshBotsBtn dshBotsBtnSmall"
                        data-settings-detach-cancel
                        disabled={busy !== ''}
                        onClick={() => setConfirm('')}
                      >
                        {tr('common.cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="dshBotsRow">
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                      data-settings-detach
                      disabled={busy !== ''}
                      onClick={() => { setConfirm('detach'); setError(''); setNotice('') }}
                    >
                      {tr('settings.detach')}
                    </button>
                  </div>
                )}
              </React.Fragment>
            )}
          </section>

          <section className="dshBotsSection" data-settings-section="danger">
            <div className="dshBotsSectionHead">
              <h4 className="dshBotsSectionTitle">{tr('settings.dangerSection')}</h4>
            </div>
            {confirm === 'delete' ? (
              <div className="dshBotsGroup" data-settings-delete-confirm-box>
                <p className="dshBotsHint">
                  {tr('settings.deleteConfirm', { name: firstString(bot?.name, botId) })}
                </p>
                <div className="dshBotsRow">
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                    data-settings-delete-confirm
                    disabled={busy !== ''}
                    onClick={() => { void handleDelete() }}
                  >
                    {busy === 'delete' ? tr('settings.deleting') : tr('settings.deleteConfirmButton')}
                  </button>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall"
                    data-settings-delete-cancel
                    disabled={busy !== ''}
                    onClick={() => setConfirm('')}
                  >
                    {tr('common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="dshBotsRow">
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-settings-delete
                  disabled={busy !== ''}
                  onClick={() => { setConfirm('delete'); setError(''); setNotice('') }}
                >
                  {tr('settings.delete')}
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
