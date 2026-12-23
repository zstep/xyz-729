import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

const EMPTY_VALUE = Object.freeze({ skills: [], disabled: [], consent: { state: 'granted' } })

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function textOf(value) {
  return typeof value === 'string' ? value : ''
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
    const probe = t('settings.title')
    if (typeof probe !== 'string' || probe === '') return ''
    if (probe === 'settings.title') return ''
    if (probe === resolveMessage('zh', 'settings.title')) return 'zh'
    if (probe === resolveMessage('en', 'settings.title')) return 'en'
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

function normalizeResult(result) {
  const source = isObject(result) ? result : {}
  const skills = Array.isArray(source.skills) ? source.skills.filter(isObject) : []
  const disabled = Array.isArray(source.disabled)
    ? [...new Set(source.disabled.filter(name => typeof name === 'string' && name !== ''))]
    : []
  const consent = isObject(source.consent) ? source.consent : { state: 'granted' }
  return { skills, disabled, consent }
}

/**
 * Group skill rows by origin: Bot-owned (`project`), account-shared (`user`)
 * and built-in/plugin providers (anything else). Empty groups are omitted.
 */
export function skillGroups(result) {
  const skills = Array.isArray(result?.skills) ? result.skills.filter(isObject) : []
  const botSkills = []
  const accountSkills = []
  const builtInSkills = []
  for (const skill of skills) {
    if (skill.source === 'project') botSkills.push(skill)
    else if (skill.source === 'user') accountSkills.push(skill)
    else builtInSkills.push(skill)
  }
  const groups = []
  if (botSkills.length > 0) groups.push({ titleKey: 'settings.skillsFromBot', skills: botSkills })
  if (accountSkills.length > 0) groups.push({ titleKey: 'settings.skillsFromAccount', skills: accountSkills })
  if (builtInSkills.length > 0) groups.push({ titleKey: 'settings.skillsBuiltIn', skills: builtInSkills })
  return groups
}

function isEditableSkill(row) {
  return isObject(row) && row.source === 'project' && row.editable !== false
}

function readFileText(file) {
  if (file !== null && typeof file === 'object' && typeof file.text === 'function') return file.text()
  const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
  const ReaderCtor = typeof browserWindow?.FileReader === 'function'
    ? browserWindow.FileReader
    : typeof FileReader === 'function'
      ? FileReader
      : null
  if (ReaderCtor === null) return Promise.reject(new Error('FileReader is unavailable'))
  return new Promise((resolve, reject) => {
    const reader = new ReaderCtor()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'))
    reader.onabort = () => reject(new Error('File read aborted'))
    reader.readAsText(file)
  })
}

function downloadBundle(name, bundle) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return
  const urlApi = typeof globalThis !== 'undefined' ? globalThis.URL : undefined
  if (typeof Blob !== 'function' || !urlApi || typeof urlApi.createObjectURL !== 'function') return
  const text = JSON.stringify(isObject(bundle) ? bundle : {}, null, 2)
  const url = urlApi.createObjectURL(new Blob([text], { type: 'application/json' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${name}.botskill.json`
  anchor.rel = 'noopener'
  if (document.body && typeof document.body.appendChild === 'function') document.body.appendChild(anchor)
  if (typeof anchor.click === 'function') anchor.click()
  if (typeof anchor.remove === 'function') anchor.remove()
  if (typeof urlApi.revokeObjectURL === 'function') urlApi.revokeObjectURL(url)
}

/**
 * Bot skills section for the Bot settings dialog: lists effective skills,
 * toggles Bot-owned skills, confirms drifted template skills and edits,
 * imports and exports `.botskill.json` bundles.
 */
export function BotSkillsSection({ bot, runtime, t, locale, onChanged }) {
  const tr = useTranslator(t, locale)
  const botId = isObject(bot) ? textOf(bot.id) : ''
  const [listState, setListState] = React.useState({ status: 'loading', value: null, error: null })
  const [busy, setBusy] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [error, setError] = React.useState('')
  const [confirmDelete, setConfirmDelete] = React.useState('')
  const [editor, setEditor] = React.useState(null)
  const [editorError, setEditorError] = React.useState('')

  const load = React.useCallback(async () => {
    if (botId === '' || !runtime || typeof runtime.skillsList !== 'function') {
      setListState({ status: 'ready', value: EMPTY_VALUE, error: null })
      return
    }
    setListState(prev => (prev.status === 'ready' ? prev : { status: 'loading', value: null, error: null }))
    try {
      const result = await runtime.skillsList(botId)
      setListState({ status: 'ready', value: normalizeResult(result), error: null })
    } catch (failure) {
      setListState({ status: 'error', value: null, error: failure ?? null })
    }
  }, [botId, runtime])

  React.useEffect(() => {
    setListState({ status: 'loading', value: null, error: null })
    setBusy('')
    setNotice('')
    setError('')
    setConfirmDelete('')
    setEditor(null)
    setEditorError('')
    void load()
  }, [load])

  async function toggleSkill(row) {
    if (botId === '' || busy !== '' || !runtime) return
    const name = textOf(row.name)
    if (name === '') return
    const enabling = row.enabled !== true
    setBusy(`toggle:${name}`)
    setError('')
    setNotice('')
    setConfirmDelete('')
    try {
      if (enabling) await runtime.skillEnable(botId, name)
      else await runtime.skillDisable(botId, name)
      await load()
      onChanged?.()
      setNotice(tr(enabling ? 'settings.skillEnabled' : 'settings.skillDisabled'))
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  async function confirmConsent() {
    if (botId === '' || busy !== '' || !runtime) return
    setBusy('consent')
    setError('')
    setNotice('')
    setConfirmDelete('')
    try {
      await runtime.skillsConsent(botId)
      await load()
      onChanged?.()
      setNotice(tr('settings.skillSaved'))
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  function openNewSkill() {
    if (busy !== '') return
    setError('')
    setNotice('')
    setEditorError('')
    setConfirmDelete('')
    setEditor({ mode: 'new', originalName: '', name: '', description: '', content: '' })
  }

  async function openEditSkill(row) {
    if (botId === '' || busy !== '' || !runtime) return
    const name = textOf(row.name)
    if (name === '' || typeof runtime.skillRead !== 'function') return
    setBusy(`read:${name}`)
    setError('')
    setNotice('')
    setEditorError('')
    setConfirmDelete('')
    try {
      const result = await runtime.skillRead(botId, name)
      setEditor({
        mode: 'edit',
        originalName: name,
        name: textOf(result?.name) || name,
        description: textOf(result?.description),
        content: textOf(result?.content)
      })
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  function updateEditor(field, value) {
    setEditor(prev => (prev === null ? prev : { ...prev, [field]: value }))
    setEditorError('')
  }

  function closeEditor() {
    if (busy !== '') return
    setEditor(null)
    setEditorError('')
  }

  async function saveEditor() {
    if (botId === '' || busy !== '' || editor === null || !runtime) return
    const name = editor.name.trim()
    const description = editor.description.trim()
    if (name === '' || description === '') return
    setBusy('save')
    setEditorError('')
    try {
      await runtime.skillSave(botId, { name, description, content: editor.content })
      setEditor(null)
      await load()
      onChanged?.()
      setNotice(tr('settings.skillSaved'))
    } catch (failure) {
      setEditorError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  async function handleImportFile(event) {
    const input = event?.target
    const file = input && input.files && input.files.length > 0 ? input.files[0] : null
    if (input) {
      try {
        input.value = ''
      } catch {
        // Some test doubles expose a read-only file input value.
      }
    }
    if (!file || botId === '' || busy !== '' || !runtime) return
    setError('')
    setNotice('')
    setConfirmDelete('')
    let parsed
    try {
      parsed = JSON.parse(await readFileText(file))
    } catch {
      setError(tr('settings.skillImportInvalid'))
      return
    }
    if (!isObject(parsed)) {
      setError(tr('settings.skillImportInvalid'))
      return
    }
    setBusy('import')
    try {
      await runtime.skillImport(botId, parsed)
      await load()
      onChanged?.()
      setNotice(tr('settings.skillSaved'))
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  async function exportSkill(row) {
    if (botId === '' || busy !== '' || !runtime) return
    const name = textOf(row.name)
    if (name === '') return
    setBusy(`export:${name}`)
    setError('')
    setNotice('')
    try {
      const result = await runtime.skillExport(botId, name)
      const bundle = isObject(result) && isObject(result.bundle) ? result.bundle : result
      downloadBundle(name, bundle)
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  async function deleteSkill(row) {
    if (botId === '' || busy !== '' || !runtime) return
    const name = textOf(row.name)
    if (name === '') return
    setBusy(`delete:${name}`)
    setError('')
    setNotice('')
    try {
      await runtime.skillDelete(botId, name)
      setConfirmDelete('')
      await load()
      onChanged?.()
      setNotice(tr('settings.skillSaved'))
    } catch (failure) {
      setError(errorMessage(tr, failure))
    } finally {
      setBusy('')
    }
  }

  const value = listState.value
  const groups = value === null ? [] : skillGroups(value)
  const consent = value === null ? null : value.consent
  const consentRequired = isObject(consent) && consent.state === 'required'
  const drifted = value === null ? [] : value.disabled
  const canSaveEditor = busy === '' && editor !== null && editor.name.trim() !== '' && editor.description.trim() !== ''

  function renderRow(row) {
    const name = textOf(row.name)
    if (name === '') return null
    const description = textOf(row.description)
    const path = textOf(row.path)
    const editable = isEditableSkill(row)
    const enabled = row.enabled === true
    return (
      <li
        key={`${textOf(row.source)}:${name}`}
        className="dshBotsListItem dshBotsSkillRow"
        data-settings-skill={name}
        data-skill-source={textOf(row.source) || 'provider'}
      >
        <div className="dshBotsSkillMain">
          <span className="dshBotsSkillName">{name}</span>
          {description !== '' ? <span className="dshBotsCardMeta">{description}</span> : null}
          {path !== '' ? <span className="dshBotsCardMeta" data-skill-path>{path}</span> : null}
        </div>
        {!editable ? (
          <span className="dshBotsBadge" data-skill-readonly>{tr('settings.skillReadOnly')}</span>
        ) : (
          <div className="dshBotsSkillActions">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-skill-toggle
              data-skill-enabled={enabled ? 'true' : 'false'}
              aria-pressed={enabled ? 'true' : 'false'}
              disabled={busy !== ''}
              onClick={() => { void toggleSkill(row) }}
            >
              {tr(enabled ? 'settings.skillEnabled' : 'settings.skillDisabled')}
            </button>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-skill-edit
              disabled={busy !== ''}
              onClick={() => { void openEditSkill(row) }}
            >
              {tr('settings.skillEdit')}
            </button>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-skill-export
              disabled={busy !== ''}
              onClick={() => { void exportSkill(row) }}
            >
              {tr('settings.skillExport')}
            </button>
            {confirmDelete === name ? (
              <>
                <span className="dshBotsHint" data-skill-delete-confirm-text>
                  {tr('settings.skillDeleteConfirm', { name })}
                </span>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-skill-delete-confirm
                  disabled={busy !== ''}
                  onClick={() => { void deleteSkill(row) }}
                >
                  {tr('settings.skillDelete')}
                </button>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-skill-delete-cancel
                  disabled={busy !== ''}
                  onClick={() => { setConfirmDelete('') }}
                >
                  {tr('settings.skillCancel')}
                </button>
              </>
            ) : (
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                data-skill-delete
                disabled={busy !== ''}
                onClick={() => { setConfirmDelete(name); setError(''); setNotice('') }}
              >
                {tr('settings.skillDelete')}
              </button>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="dshBotsSkillSection" data-skill-section>
      <div className="dshBotsRow dshBotsSkillActions">
        <button
          type="button"
          className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
          data-skill-new
          disabled={busy !== '' || listState.status === 'loading'}
          onClick={openNewSkill}
        >
          {tr('settings.skillNew')}
        </button>
        <input
          type="file"
          accept=".json"
          data-skill-import
          aria-label={tr('settings.skillImport')}
          disabled={busy !== '' || listState.status === 'loading'}
          onChange={event => { void handleImportFile(event) }}
        />
      </div>
      {editor === null && error !== '' ? (
        <p className="dshBotsError" role="alert" data-skill-error>{error}</p>
      ) : null}
      {editor === null && notice !== '' ? (
        <p className="dshBotsHint" role="status" data-skill-notice>{notice}</p>
      ) : null}
      {listState.status === 'loading' ? (
        <p className="dshBotsHint">{tr('common.loading')}</p>
      ) : listState.status === 'error' ? (
        <div className="dshBotsRow">
          <p className="dshBotsError" role="alert" data-skill-error>{errorMessage(tr, listState.error)}</p>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-skill-retry
            onClick={() => { void load() }}
          >
            {tr('common.retry')}
          </button>
        </div>
      ) : (
        <>
          {consentRequired ? (
            <div className="dshBotsSkillConsent" data-skill-consent-card>
              <span className="dshBotsCardTitle">{tr('settings.skillConsentTitle')}</span>
              <span className="dshBotsHint">{tr('settings.skillConsentHint')}</span>
              {drifted.length > 0 ? (
                <div className="dshBotsChips">
                  {drifted.map(name => (
                    <span key={name} className="dshBotsBadge" data-skill-consent-item={name}>{name}</span>
                  ))}
                </div>
              ) : null}
              <div className="dshBotsRow">
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                  data-skill-consent-confirm
                  disabled={busy !== ''}
                  onClick={() => { void confirmConsent() }}
                >
                  {tr('settings.skillConsentConfirm')}
                </button>
              </div>
            </div>
          ) : null}
          {groups.map(group => (
            <div key={group.titleKey} className="dshBotsGroup" data-skill-group={group.titleKey}>
              <div className="dshBotsGroupTitle">{tr(group.titleKey)}</div>
              <ul className="dshBotsList">
                {group.skills.map(renderRow)}
              </ul>
            </div>
          ))}
        </>
      )}
      {editor !== null ? (
        <div className="dshBotsModalBackdrop" data-skill-editor-backdrop role="presentation">
          <div
            className="dshBotsModal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="dsh-bots-skill-editor-title"
            data-skill-editor={editor.mode}
          >
            <div className="dshBotsModalHead">
              <h3 id="dsh-bots-skill-editor-title" className="dshBotsModalTitle">
                {tr(editor.mode === 'new' ? 'settings.skillNew' : 'settings.skillEdit')}
              </h3>
            </div>
            <div className="dshBotsModalBody">
              {editorError !== '' ? (
                <p className="dshBotsError" role="alert" data-skill-error>{editorError}</p>
              ) : null}
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-skill-name">{tr('settings.skillName')}</label>
                <input
                  id="dsh-bots-skill-name"
                  data-skill-field="name"
                  type="text"
                  value={editor.name}
                  readOnly={editor.mode === 'edit'}
                  disabled={busy !== ''}
                  onChange={event => updateEditor('name', event.target.value)}
                />
              </div>
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-skill-description">{tr('settings.skillDescription')}</label>
                <input
                  id="dsh-bots-skill-description"
                  data-skill-field="description"
                  type="text"
                  value={editor.description}
                  disabled={busy !== ''}
                  onChange={event => updateEditor('description', event.target.value)}
                />
              </div>
              <div className="dshBotsField">
                <label htmlFor="dsh-bots-skill-content">{tr('settings.skillContent')}</label>
                <textarea
                  id="dsh-bots-skill-content"
                  data-skill-field="content"
                  value={editor.content}
                  disabled={busy !== ''}
                  onChange={event => updateEditor('content', event.target.value)}
                />
              </div>
            </div>
            <div className="dshBotsModalFooter">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-skill-cancel
                disabled={busy !== ''}
                onClick={closeEditor}
              >
                {tr('settings.skillCancel')}
              </button>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                data-skill-save
                disabled={!canSaveEditor}
                onClick={() => { void saveEditor() }}
              >
                {busy === 'save' ? tr('settings.saving') : tr('settings.skillSave')}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}