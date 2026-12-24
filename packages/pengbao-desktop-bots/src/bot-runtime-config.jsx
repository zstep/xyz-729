import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

const SOURCE_KEYS = Object.freeze({
  config: 'settings.browserSourceConfig',
  system: 'settings.browserSourceSystem',
  playwright: 'settings.browserSourcePlaywright'
})

const HEADLESS_OPTIONS = Object.freeze([
  { value: 'default', headless: null, key: 'settings.browserHeadlessDefault' },
  { value: 'on', headless: true, key: 'settings.browserHeadlessOn' },
  { value: 'off', headless: false, key: 'settings.browserHeadlessOff' }
])

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textOf(value) {
  return typeof value === 'string' ? value : ''
}

function firstString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
  }
  return ''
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

function probeLocaleFromT(t) {
  if (typeof t !== 'function') return ''
  try {
    const probe = t('runtime.sectionTitle')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === 'runtime.sectionTitle') return ''
    if (probe === resolveMessage('zh', 'runtime.sectionTitle')) return 'zh'
    if (probe === resolveMessage('en', 'runtime.sectionTitle')) return 'en'
    return /[\u3400-\u9fff]/u.test(probe) ? 'zh' : 'en'
  } catch {
    return ''
  }
}

function useTranslator(t, locale) {
  const active = localeTagOf(locale) || probeLocaleFromT(t)
  return React.useCallback((key, params) => {
    if (typeof t === 'function') {
      try {
        const value = t(key, params)
        if (typeof value === 'string' && value !== '' && value !== key) return value
      } catch {
        // Fall through to the bundled dictionaries.
      }
    }
    return resolveMessage(active || probeLocaleFromT(t) || 'en', key, params)
  }, [t, active])
}

function headlessValueOf(headless) {
  if (headless === true) return 'on'
  if (headless === false) return 'off'
  return 'default'
}

function headlessFromValue(value) {
  if (value === 'on') return true
  if (value === 'off') return false
  return null
}

function desktopBridge() {
  if (typeof window === 'undefined') return undefined
  const bridge = window['dshDesktop']
  return bridge !== null && typeof bridge === 'object' ? bridge : undefined
}

/**
 * Bot browser runtime section for DSH settings: availability and active plugin
 * status, isolation/approval/display notes, executable path and headless
 * configuration with a restart hint.
 */
export function BotRuntimeConfigSection({ runtime, api, t: tProp, locale }) {
  const tr = useTranslator(tProp, locale)
  const savingRef = React.useRef(false)
  const restartingRef = React.useRef(false)

  const [statusState, setStatusState] = React.useState({ status: 'loading', value: null, error: null })
  const [form, setForm] = React.useState({ executablePath: '', headless: null })
  const [saving, setSaving] = React.useState(false)
  const [saveError, setSaveError] = React.useState('')
  const [saved, setSaved] = React.useState(false)
  const [restarting, setRestarting] = React.useState(false)
  const [restartError, setRestartError] = React.useState('')

  const load = React.useCallback(async () => {
    setStatusState({ status: 'loading', value: null, error: null })
    setSaveError('')
    setSaved(false)
    setRestartError('')
    try {
      const statusPromise = runtime && typeof runtime.browserStatus === 'function'
        ? Promise.resolve(runtime.browserStatus())
        : Promise.reject(new Error('browser status unavailable'))
      const configPromise = api && typeof api.runtimeConfig === 'function'
        ? Promise.resolve(api.runtimeConfig()).catch(() => null)
        : Promise.resolve(null)
      const [status, config] = await Promise.all([statusPromise, configPromise])
      if (!isObject(status)) {
        throw new Error('invalid browser status')
      }
      const browser = isObject(config) && isObject(config.browser) ? config.browser : {}
      setForm({
        executablePath: textOf(browser.executablePath),
        headless: typeof browser.headless === 'boolean' ? browser.headless : null
      })
      setStatusState({ status: 'ready', value: status, error: null })
    } catch (failure) {
      setStatusState({ status: 'error', value: null, error: failure ?? null })
    }
  }, [runtime, api])

  React.useEffect(() => {
    savingRef.current = false
    restartingRef.current = false
    setSaving(false)
    setRestarting(false)
    setSaveError('')
    setSaved(false)
    setRestartError('')
    setForm({ executablePath: '', headless: null })
    setStatusState({ status: 'loading', value: null, error: null })
    void load()
  }, [load])

  function updateForm(field, value) {
    setForm(previous => ({ ...previous, [field]: value }))
    setSaveError('')
    setSaved(false)
    setRestartError('')
  }

  async function handleSave() {
    if (savingRef.current) return
    if (!api || typeof api.setRuntimeConfig !== 'function') {
      setSaveError(errorMessage(tr, new Error('setRuntimeConfig unavailable')))
      return
    }
    const executablePath = form.executablePath.trim()
    const headless = form.headless === true ? true : form.headless === false ? false : null
    savingRef.current = true
    setSaving(true)
    setSaveError('')
    setSaved(false)
    setRestartError('')
    try {
      await api.setRuntimeConfig({ browser: { executablePath, headless } })
      setSaved(true)
    } catch (failure) {
      setSaveError(errorMessage(tr, failure))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  async function handleRestart() {
    if (restartingRef.current) return
    const bridge = desktopBridge()
    if (typeof bridge?.restartHarness !== 'function') {
      setRestartError(tr('settings.browserRestartFailed'))
      return
    }
    restartingRef.current = true
    setRestarting(true)
    setRestartError('')
    try {
      const result = await bridge.restartHarness()
      if (result?.ok !== true) setRestartError(tr('settings.browserRestartFailed'))
    } catch {
      setRestartError(tr('settings.browserRestartFailed'))
    } finally {
      restartingRef.current = false
      setRestarting(false)
    }
  }

  function renderStatusCard(status) {
    const available = status.available === true
    const fallback = available && status.fallback === true
    const state = available ? (fallback ? 'fallback' : 'ready') : 'unavailable'
    const source = firstString(status.source)
    const sourceKey = SOURCE_KEYS[source]
    const engine = firstString(status.activePlugin) || (fallback ? 'builtin:readonly' : 'builtin:bot-browser')
    const reason = firstString(status.reason)
    const guidanceKey = status.guidanceKey === 'browser.setPath'
      ? 'settings.browserSetPath'
      : 'settings.browserInstallChrome'
    return (
      <div className="dshBotsBrowserStatus" data-browser-status={state}>
        <div className="dshBotsBrowserHead">
          <span className="dshBotsTaskTitle">
            {tr(available ? 'settings.browserReady' : 'settings.browserUnavailable')}
          </span>
          {available && sourceKey !== undefined ? (
            <span className="dshBotsBadge" data-browser-source={source}>{tr(sourceKey)}</span>
          ) : null}
        </div>
        {available ? (
          <p className="dshBotsHint" data-browser-engine-row>
            <span>{tr('settings.browserEngine')}</span>
            {' · '}
            <span data-browser-engine={engine}>{engine}</span>
            {fallback ? (
              <React.Fragment>
                {' · '}
                <span className="dshBotsCardMeta" data-browser-engine-note>
                  {tr('settings.browserEngineReadonly')}
                </span>
              </React.Fragment>
            ) : null}
          </p>
        ) : null}
        {fallback ? (
          <p className="dshBotsHint" data-browser-fallback>{tr('settings.browserFallback')}</p>
        ) : null}
        {!available ? (
          <React.Fragment>
            {reason !== '' ? (
              <p className="dshBotsHint" data-browser-reason>{reason}</p>
            ) : null}
            <p className="dshBotsHint" data-browser-guidance>{tr(guidanceKey)}</p>
          </React.Fragment>
        ) : null}
      </div>
    )
  }

  function renderStatus() {
    if (statusState.status === 'loading') {
      return <p className="dshBotsHint">{tr('common.loading')}</p>
    }
    if (statusState.status === 'error') {
      return (
        <div className="dshBotsRow">
          <p className="dshBotsError" role="alert" data-browser-load-error>
            {errorMessage(tr, statusState.error)}
          </p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-browser-retry
            onClick={() => { void load() }}
          >
            {tr('common.retry')}
          </button>
        </div>
      )
    }
    if (!isObject(statusState.value)) return null
    return renderStatusCard(statusState.value)
  }

  const canRestart = typeof desktopBridge()?.restartHarness === 'function'

  return (
    <section className="dshBotsRuntimeSection" data-runtime-config-section="">
      <h2 className="dshBotsTitle">{tr('runtime.sectionTitle')}</h2>
      <div className="dshBotsBrowserSection" data-browser-section>
        {renderStatus()}
        <div className="dshBotsBrowserNotes">
          <p className="dshBotsHint" data-browser-note="isolation">{tr('settings.browserIsolationNote')}</p>
          <p className="dshBotsHint" data-browser-note="approval">{tr('settings.browserApprovalNote')}</p>
          <p className="dshBotsHint" data-browser-note="headed">{tr('settings.browserHeadedNote')}</p>
        </div>
        <div className="dshBotsBrowserForm" data-browser-form>
          <div className="dshBotsField">
            <label htmlFor="dsh-bots-browser-executable">{tr('settings.browserExecutablePath')}</label>
            <input
              id="dsh-bots-browser-executable"
              data-browser-field="executablePath"
              type="text"
              value={form.executablePath}
              placeholder={tr('settings.browserExecutablePlaceholder')}
              disabled={saving}
              onChange={event => updateForm('executablePath', event.target.value)}
            />
          </div>
          <div className="dshBotsField">
            <label htmlFor="dsh-bots-browser-headless">{tr('settings.browserHeadless')}</label>
            <select
              id="dsh-bots-browser-headless"
              data-browser-field="headless"
              value={headlessValueOf(form.headless)}
              disabled={saving}
              onChange={event => updateForm('headless', headlessFromValue(event.target.value))}
            >
              {HEADLESS_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>{tr(option.key)}</option>
              ))}
            </select>
          </div>
          {saveError !== '' ? (
            <p className="dshBotsError" role="alert" data-browser-save-error>{saveError}</p>
          ) : null}
          <div className="dshBotsRow">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-browser-save
              disabled={saving}
              onClick={() => { void handleSave() }}
            >
              {tr('settings.browserSave')}
            </button>
          </div>
          {saved ? (
            <div className="dshBotsRow" data-browser-restart-note>
              <p className="dshBotsHint" role="status">{tr('settings.browserSaved')}</p>
              {canRestart ? (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-browser-restart-now
                  disabled={restarting}
                  onClick={() => { void handleRestart() }}
                >
                  {tr('settings.browserRestartNow')}
                </button>
              ) : null}
            </div>
          ) : null}
          {restartError !== '' ? (
            <p className="dshBotsError" role="alert" data-browser-restart-error>{restartError}</p>
          ) : null}
        </div>
      </div>
    </section>
  )
}
