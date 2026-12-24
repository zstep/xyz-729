// PengBao addition (2026-12): group chat create and settings dialogs.
import React from 'react'
import { ROOM_MAX_MEMBERS, ROOM_MIN_MEMBERS, ROOM_MODES } from './group-model.js'
import { errorMessage, resolveMessage } from './locales.js'

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : ''
}

function normMembers(members) {
  const list = []
  const seen = new Set()
  for (const raw of Array.isArray(members) ? members : []) {
    const id = nonEmptyString(raw)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    list.push(id)
  }
  return list
}

function botListOf(bots) {
  const list = []
  const seen = new Set()
  for (const bot of Array.isArray(bots) ? bots : []) {
    if (!isObject(bot)) continue
    const id = nonEmptyString(bot.id)
    if (id === '' || seen.has(id)) continue
    seen.add(id)
    list.push(bot)
  }
  return list
}

function isPrivateBot(bot) {
  return Boolean(bot) && (bot.private === true || bot.visibility === 'private')
}

function botNameOf(bot, fallback) {
  const name = nonEmptyString(bot?.name)
  return name !== '' ? name : fallback
}

export function validateRoomDraft({ members = [], bots = [], admin = null, editing = false } = {}) {
  void editing
  const list = normMembers(members)
  if (list.length < ROOM_MIN_MEMBERS) return { ok: false, reason: 'too_few' }
  if (list.length > ROOM_MAX_MEMBERS) return { ok: false, reason: 'too_many' }
  const adminId = admin === null || admin === undefined ? '' : nonEmptyString(admin)
  if (adminId !== '' && !list.includes(adminId)) return { ok: false, reason: 'admin_not_member' }
  const byId = new Map(botListOf(bots).map(bot => [nonEmptyString(bot.id), bot]))
  for (const id of list) {
    if (isPrivateBot(byId.get(id))) return { ok: false, reason: 'private_member' }
  }
  return { ok: true }
}

export function defaultAdminFor({ members = [], bots = [], mainBotId = null } = {}) {
  const list = normMembers(members)
  let mainId = nonEmptyString(mainBotId)
  if (mainId === '') {
    const main = botListOf(bots).find(bot => bot.main === true)
    mainId = nonEmptyString(main?.id)
  }
  return mainId !== '' && list.includes(mainId) ? mainId : null
}

export function roomPatchOf({ room, name, notice, mode, admin, members, bots } = {}) {
  void bots
  const base = isObject(room) ? room : {}
  const patch = { id: base.id }
  if (typeof name === 'string' && name !== (typeof base.name === 'string' ? base.name : '')) patch.name = name
  const baseNotice = typeof base.notice === 'string' ? base.notice : ''
  if (typeof notice === 'string' && notice !== baseNotice) patch.notice = notice
  const baseMode = typeof base.mode === 'string' ? base.mode : ''
  if (typeof mode === 'string' && mode !== baseMode) patch.mode = mode
  const rawAdmin = typeof base.admin === 'string' ? base.admin.trim() : ''
  const currentAdmin = rawAdmin !== '' ? rawAdmin : null
  const nextAdmin = admin === undefined || admin === null || admin === ''
    ? null
    : nonEmptyString(admin) || null
  if (nextAdmin !== currentAdmin) patch.admin = nextAdmin ?? ''
  const nextMembers = normMembers(members)
  const oldMembers = normMembers(base.members)
  patch.add = nextMembers.filter(id => !oldMembers.includes(id))
  patch.remove = oldMembers.filter(id => !nextMembers.includes(id))
  return patch
}

function dialogErrorText(t, error) {
  if (isObject(error) || error instanceof Error) {
    const message = typeof error.message === 'string' ? error.message.trim() : ''
    const code = typeof error.code === 'string' ? error.code : ''
    if (message !== '' && message !== code) return message
  }
  return errorMessage(t, error)
}

function validationText(t, reason) {
  switch (reason) {
    case 'too_few':
      return t('group.err.tooFew')
    case 'too_many':
      return t('group.err.tooMany')
    case 'admin_not_member':
      return t('group.err.adminNotMember')
    case 'admin_required':
      return t('group.err.adminRequired')
    case 'private_member':
      return t('group.err.privateMember')
    default:
      return ''
  }
}

function useEscapeClose(onClose, disabled) {
  React.useEffect(() => {
    if (typeof onClose !== 'function') return undefined
    const doc = typeof document !== 'undefined' ? document : undefined
    if (!doc || typeof doc.addEventListener !== 'function') return undefined
    function onKeyDown(event) {
      if (event && (event.key === 'Escape' || event.key === 'Esc') && !disabled) {
        if (typeof event.preventDefault === 'function') {
          try {
            event.preventDefault()
          } catch {
            // Ignore synthetic events.
          }
        }
        onClose()
      }
    }
    doc.addEventListener('keydown', onKeyDown)
    return () => {
      doc.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, disabled])
}

function useInitialFocus(ref, active) {
  React.useEffect(() => {
    if (!active) return
    const input = ref.current
    if (input && typeof input.focus === 'function') {
      try {
        input.focus()
      } catch {
        // Focus is best-effort in constrained environments.
      }
    }
  }, [ref, active])
}

function MemberChecklist({ bots, members, onToggle, disabled, t }) {
  const botList = botListOf(bots)
  if (botList.length === 0) return <p className="dshBotsHint">{t('group.membersEmpty')}</p>
  return (
    <div className="dshBotsMemberList" role="group" aria-label={t('group.membersLabel')}>
      {botList.map(bot => {
        const id = nonEmptyString(bot.id)
        const privateBot = isPrivateBot(bot)
        const checked = members.includes(id)
        const label = botNameOf(bot, id)
        return (
          <label
            key={id}
            className={`dshBotsMemberRow${privateBot ? ' dshBotsMemberRowDisabled' : ''}`}
            data-member-id={id}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled || (privateBot && !checked)}
              onChange={() => onToggle(id)}
            />
            <span className="dshBotsMemberName">{label}</span>
            {privateBot ? (
              <span className="dshBotsMemberMeta">{t('group.privateBot')}</span>
            ) : null}
          </label>
        )
      })}
    </div>
  )
}

function MemberSelectOptions({ bots, members }) {
  const botList = botListOf(bots)
  const known = new Set(botList.map(bot => nonEmptyString(bot.id)))
  const options = []
  for (const bot of botList) {
    const id = nonEmptyString(bot.id)
    if (members.includes(id)) options.push({ id, name: botNameOf(bot, id) })
  }
  for (const id of members) {
    if (!known.has(id)) options.push({ id, name: id })
  }
  return options
}

function ModeField({ mode, onChange, t, disabled }) {
  return (
    <div className="dshBotsField">
      <label htmlFor="dsh-bots-room-mode">{t('group.mode')}</label>
      <select
        id="dsh-bots-room-mode"
        data-field="mode"
        value={mode}
        disabled={disabled}
        onChange={event => onChange(event.target.value === 'everyone' ? 'everyone' : 'admin')}
      >
        <option value="admin">{t('group.modeAdmin')}</option>
        <option value="everyone">{t('group.modeEveryone')}</option>
      </select>
      <p className="dshBotsHint">
        {mode === 'everyone' ? t('group.modeEveryoneHint') : t('group.modeAdminHint')}
      </p>
    </div>
  )
}

export function CreateRoomDialog({ bots, mainBotId, t, onClose, onCreate, busy }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const [name, setName] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [mode, setMode] = React.useState('admin')
  const [members, setMembers] = React.useState([])
  const [adminChoice, setAdminChoice] = React.useState(null)
  const [greet, setGreet] = React.useState(true)
  const [error, setError] = React.useState('')
  const [submitting, setSubmitting] = React.useState(false)
  const nameRef = React.useRef(null)
  const locked = Boolean(busy) || submitting

  const defaultAdmin = defaultAdminFor({ members, bots, mainBotId })
  const admin = adminChoice === null ? (defaultAdmin ?? '') : adminChoice
  const adminOptions = MemberSelectOptions({ bots, members })
  const effectiveValidation = validateRoomDraft({ members, bots, admin: admin === '' ? null : admin })
  const validationMessage = effectiveValidation.ok ? '' : validationText(tr, effectiveValidation.reason)

  useEscapeClose(onClose, locked)
  useInitialFocus(nameRef, true)

  const toggleMember = id => {
    const bot = botListOf(bots).find(candidate => nonEmptyString(candidate.id) === id)
    if (isPrivateBot(bot)) return
    setError('')
    setMembers(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!effectiveValidation.ok || locked) return
    setError('')
    setSubmitting(true)
    try {
      await onCreate?.({
        members,
        name: name.trim(),
        admin,
        mode,
        notice: notice.trim(),
        greet
      })
    } catch (failure) {
      setError(dialogErrorText(tr, failure))
    } finally {
      setSubmitting(false)
    }
  }

  const message = error !== '' ? error : validationMessage
  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="create-room" data-dialog="create-room" role="presentation">
      <div
        className="dshBotsModal dshBotsModalWide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-create-room-title"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-create-room-title" className="dshBotsModalTitle">{tr('group.createTitle')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="cancel-room"
            disabled={locked}
            onClick={onClose}
          >
            {tr('common.close')}
          </button>
        </div>
        <form className="dshBotsModalForm" onSubmit={handleSubmit} noValidate>
          <div className="dshBotsModalBody">
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-room-name">{tr('group.name')}</label>
              <input
                id="dsh-bots-room-name"
                ref={nameRef}
                type="text"
                data-field="name"
                value={name}
                placeholder={tr('group.namePlaceholder')}
                disabled={locked}
                onChange={event => setName(event.target.value)}
              />
            </div>
            <div className="dshBotsField">
              <label>{tr('group.membersLabel', { count: members.length, max: ROOM_MAX_MEMBERS })}</label>
              <MemberChecklist bots={bots} members={members} onToggle={toggleMember} disabled={locked} t={tr} />
              <p className="dshBotsHint">{tr('group.membersHint')}</p>
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-room-admin">{tr('group.admin')}</label>
              <select
                id="dsh-bots-room-admin"
                data-field="admin"
                value={admin}
                disabled={locked}
                onChange={event => setAdminChoice(event.target.value)}
              >
                <option value="">{tr('group.adminDefault')}</option>
                {adminOptions.map(option => (
                  <option key={option.id} value={option.id}>{option.name}</option>
                ))}
              </select>
            </div>
            <ModeField mode={mode} onChange={setMode} t={tr} disabled={locked} />
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-room-notice">{tr('group.notice')}</label>
              <textarea
                id="dsh-bots-room-notice"
                data-field="notice"
                value={notice}
                placeholder={tr('group.noticePlaceholder')}
                disabled={locked}
                onChange={event => setNotice(event.target.value)}
              />
            </div>
            <label className="dshBotsMemberRow">
              <input
                type="checkbox"
                data-field="greet"
                checked={greet}
                disabled={locked}
                onChange={event => setGreet(event.target.checked)}
              />
              <span>{tr('group.greet')}</span>
            </label>
            {message !== '' ? (
              <p
                className={error !== '' ? 'dshBotsError' : 'dshBotsHint'}
                role={error !== '' ? 'alert' : 'status'}
                data-dialog-error
              >
                {message}
              </p>
            ) : null}
          </div>
          <div className="dshBotsModalFooter">
            <button
              type="button"
              className="dshBotsBtn"
              data-action="cancel-dialog"
              disabled={locked}
              onClick={onClose}
            >
              {tr('common.cancel')}
            </button>
            <button
              type="submit"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-action="submit-room"
              disabled={locked || !effectiveValidation.ok}
            >
              {submitting ? tr('group.creating') : tr('group.create')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function RoomSettingsDialog({ room, bots, t, onClose, onSave, onDelete, busy }) {
  const tr = typeof t === 'function' ? t : (key, params) => resolveMessage('zh', key, params)
  const base = isObject(room) ? room : {}
  const [name, setName] = React.useState(typeof base.name === 'string' ? base.name : '')
  const [notice, setNotice] = React.useState(typeof base.notice === 'string' ? base.notice : '')
  const [mode, setMode] = React.useState(base.mode === 'everyone' ? 'everyone' : 'admin')
  const [admin, setAdmin] = React.useState(typeof base.admin === 'string' ? base.admin : '')
  const [members, setMembers] = React.useState(() => normMembers(base.members))
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [error, setError] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const nameRef = React.useRef(null)
  const locked = Boolean(busy) || saving || deleting

  const originalAdmin = typeof base.admin === 'string' ? base.admin : ''
  const draftValidation = validateRoomDraft({
    members,
    bots,
    admin: admin === '' ? null : admin,
    editing: true
  })
  const adminRemoved = originalAdmin !== '' && !members.includes(originalAdmin)
  const needsReassign = adminRemoved && (admin === '' || admin === originalAdmin)
  const reason = needsReassign ? 'admin_required' : (draftValidation.ok ? '' : draftValidation.reason)
  const validationMessage = validationText(tr, reason)
  const valid = reason === ''
  const adminOptions = MemberSelectOptions({ bots, members })

  useEscapeClose(onClose, locked)
  useInitialFocus(nameRef, true)

  const toggleMember = id => {
    const bot = botListOf(bots).find(candidate => nonEmptyString(candidate.id) === id)
    if (isPrivateBot(bot) && !members.includes(id)) return
    setError('')
    setMembers(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]))
  }

  async function handleSave(event) {
    event.preventDefault()
    if (!valid || locked) return
    setError('')
    const patch = roomPatchOf({
      room: base,
      name: name.trim(),
      notice: notice.trim(),
      mode,
      admin: admin === '' ? null : admin,
      members,
      bots
    })
    const changed = Object.keys(patch).some(key => key !== 'id')
    if (!changed) {
      if (typeof onClose === 'function') onClose()
      return
    }
    setSaving(true)
    try {
      await onSave?.(patch)
      if (typeof onClose === 'function') onClose()
    } catch (failure) {
      setError(dialogErrorText(tr, failure))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (locked) return
    setError('')
    setDeleting(true)
    try {
      await onDelete?.(base.id)
      if (typeof onClose === 'function') onClose()
    } catch (failure) {
      setConfirmDelete(false)
      setError(dialogErrorText(tr, failure))
    } finally {
      setDeleting(false)
    }
  }

  const message = error !== '' ? error : validationMessage
  const modeChoices = ROOM_MODES.includes(mode) ? mode : 'admin'
  return (
    <div className="dshBotsModalBackdrop" data-dsh-bots="room-settings" data-dialog="room-settings" role="presentation">
      <div
        className="dshBotsModal dshBotsModalWide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dsh-bots-room-settings-title"
      >
        <div className="dshBotsModalHead">
          <h3 id="dsh-bots-room-settings-title" className="dshBotsModalTitle">{tr('group.settingsTitle')}</h3>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-action="close-settings"
            disabled={locked}
            onClick={onClose}
          >
            {tr('common.close')}
          </button>
        </div>
        <form className="dshBotsModalForm" onSubmit={handleSave} noValidate>
          <div className="dshBotsModalBody">
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-name">{tr('group.name')}</label>
              <input
                id="dsh-bots-settings-name"
                ref={nameRef}
                type="text"
                data-field="name"
                value={name}
                placeholder={tr('group.namePlaceholder')}
                disabled={locked}
                onChange={event => setName(event.target.value)}
              />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-notice">{tr('group.notice')}</label>
              <textarea
                id="dsh-bots-settings-notice"
                data-field="notice"
                value={notice}
                placeholder={tr('group.noticePlaceholder')}
                disabled={locked}
                onChange={event => setNotice(event.target.value)}
              />
            </div>
            <ModeField mode={modeChoices} onChange={setMode} t={tr} disabled={locked} />
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-admin">{tr('group.admin')}</label>
              <select
                id="dsh-bots-settings-admin"
                data-field="admin"
                value={admin}
                disabled={locked}
                onChange={event => setAdmin(event.target.value)}
              >
                <option value="">{tr('group.adminNone')}</option>
                {adminOptions.map(option => (
                  <option key={option.id} value={option.id}>{option.name}</option>
                ))}
              </select>
              </div>
            <div className="dshBotsField">
              <label>{tr('group.membersLabel', { count: members.length, max: ROOM_MAX_MEMBERS })}</label>
              <MemberChecklist bots={bots} members={members} onToggle={toggleMember} disabled={locked} t={tr} />
            </div>
            <div className="dshBotsField">
              <label htmlFor="dsh-bots-settings-workdir">{tr('group.workDir')}</label>
              <input
                id="dsh-bots-settings-workdir"
                type="text"
                data-field="workDir"
                value={typeof base.workDir === 'string' ? base.workDir : ''}
                readOnly
                aria-readonly="true"
              />
              <p className="dshBotsHint">{tr('group.workDirHint')}</p>
            </div>
            {message !== '' ? (
              <p
                className={error !== '' ? 'dshBotsError' : 'dshBotsHint'}
                role={error !== '' ? 'alert' : 'status'}
                data-dialog-error
              >
                {message}
              </p>
            ) : null}
            <div className="dshBotsDeleteBox">
              {confirmDelete ? (
                <div data-delete-confirm>
                  <p className="dshBotsHint">{tr('group.deleteConfirm')}</p>
                  <div className="dshBotsRow">
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnSmall"
                      data-action="cancel-delete"
                      disabled={locked}
                      onClick={() => setConfirmDelete(false)}
                    >
                      {tr('common.cancel')}
                    </button>
                    <button
                      type="button"
                      className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                      data-action="confirm-delete"
                      disabled={locked}
                      onClick={() => { void handleDelete() }}
                    >
                      {deleting ? tr('group.deleting') : tr('group.deleteConfirmBtn')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
                  data-action="delete-room"
                  disabled={locked}
                  onClick={() => setConfirmDelete(true)}
                >
                  {tr('group.delete')}
                </button>
              )}
            </div>
          </div>
          <div className="dshBotsModalFooter">
            <button
              type="button"
              className="dshBotsBtn"
              data-action="cancel-settings"
              disabled={locked}
              onClick={onClose}
            >
              {tr('common.cancel')}
            </button>
            <button
              type="submit"
              className="dshBotsBtn dshBotsBtnPrimary"
              data-action="save-room"
              disabled={locked || !valid}
            >
              {saving ? tr('group.saving') : tr('common.save')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}