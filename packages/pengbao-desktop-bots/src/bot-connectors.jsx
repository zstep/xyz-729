import React from 'react'
import { errorMessage, resolveMessage } from './locales.js'

const EMPTY_VIEW = Object.freeze({ connectors: [], mail: Object.freeze({ accounts: [] }) })
const STATE_KEYS = Object.freeze({
  off: 'settings.state.off',
  connecting: 'settings.state.connecting',
  ready: 'settings.state.ready',
  error: 'settings.state.error',
  'needs-sign-in': 'settings.state.needsSignIn',
  'needs-client': 'settings.state.needsClient'
})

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

function normalizeView(result) {
  if (Array.isArray(result)) return { connectors: result.filter(isObject), mail: { accounts: [] } }
  if (!isObject(result)) return { connectors: [], mail: { accounts: [] } }
  return {
    ...result,
    connectors: Array.isArray(result.connectors) ? result.connectors.filter(isObject) : [],
    mail: isObject(result.mail) ? result.mail : { accounts: [] }
  }
}

function connectorsViewOf(result) {
  if (Array.isArray(result)) return normalizeView(result)
  if (isObject(result) && Array.isArray(result.connectors)) return normalizeView(result)
  return null
}

function pendingBrowserUrlOf(row) {
  if (!isObject(row) || !isObject(row.pending)) return ''
  if (row.pending.kind !== 'browser') return ''
  return typeof row.pending.url === 'string' ? row.pending.url : ''
}

function safeExternalUrl(value) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed === '') return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return trimmed
  } catch {
    return ''
  }
  return ''
}

function openExternalUrl(value) {
  const url = safeExternalUrl(value)
  if (url === '') return false
  const browserWindow = typeof globalThis !== 'undefined' ? globalThis.window : undefined
  if (browserWindow && typeof browserWindow.open === 'function') {
    browserWindow.open(url, '_blank', 'noopener')
    return true
  }
  if (typeof globalThis.open === 'function') {
    globalThis.open(url, '_blank', 'noopener')
    return true
  }
  return false
}

function accountTextOf(value) {
  if (typeof value === 'string') return value.trim()
  if (isObject(value)) return firstString(value.login, value.name, value.email, value.username, value.account)
  return ''
}

function createEmptyCustom() {
  return {
    name: '',
    mode: 'remote',
    url: '',
    oauth: false,
    command: '',
    args: '',
    headers: [{ key: '', value: '' }],
    env: [{ key: '', value: '' }]
  }
}

function pairsToObject(pairs) {
  if (!Array.isArray(pairs)) return {}
  const entries = []
  for (const pair of pairs) {
    if (!isObject(pair)) continue
    const key = textOf(pair.key).trim()
    if (key === '') continue
    entries.push([key, textOf(pair.value)])
  }
  return Object.fromEntries(entries)
}

const RESERVED_CONNECTOR_NAMES = Object.freeze(new Set(['pengbao_data']))

function canonicalConnectorName(value) {
  return String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
}

function isReservedConnectorName(value) {
  return RESERVED_CONNECTOR_NAMES.has(canonicalConnectorName(value))
}

function connectorErrorText(tr, failure) {
  if (failure !== null && typeof failure === 'object') {
    const message = typeof failure.message === 'string' ? failure.message.trim() : ''
    const code = typeof failure.code === 'string' ? failure.code : ''
    if (message !== '' && (failure.name === 'BotRpcError' || code.startsWith('bot/'))) return message
  }
  return errorMessage(tr, failure)
}

function requestsForBot(source, botId) {
  if (Array.isArray(source)) return source.filter(isObject)
  if (isObject(source) && botId !== '' && Array.isArray(source[botId])) return source[botId].filter(isObject)
  return []
}

export function connectorRowOf(view, id) {
  if (typeof id !== 'string' || id === '') return null
  const rows = Array.isArray(view)
    ? view
    : isObject(view) && Array.isArray(view.connectors)
      ? view.connectors
      : []
  return rows.find(row => isObject(row) && row.id === id) ?? null
}

export function connectorStatusLabel(t, row) {
  const state = isObject(row) && typeof row.state === 'string' && row.state !== '' ? row.state : 'off'
  const key = STATE_KEYS[state] ?? STATE_KEYS.off
  const translate = typeof t === 'function' ? t : null
  if (translate !== null) {
    try {
      const value = translate(key)
      if (typeof value === 'string' && value !== '' && value !== key) return value
    } catch {
      // Fall through to the bundled dictionaries.
    }
  }
  return resolveMessage('en', key)
}

/**
 * Bot connectors section for the Bot settings dialog: template requirements,
 * the live connector catalog (OAuth, API keys and custom MCP servers), Bot
 * request cards and one-way secret entry. Secret values are held only in local
 * state until submitted and are cleared immediately afterwards.
 */
export function BotConnectorsSection({
  bot,
  runtime,
  manifestConnectors = [],
  connectorRequests = {},
  secretRequests = {},
  t: tProp,
  locale,
  onChanged
}) {
  const tr = useTranslator(tProp, locale)
  const botId = isObject(bot) ? textOf(bot.id) : ''
  const rootRef = React.useRef(null)
  const busyRef = React.useRef('')

  const [view, setView] = React.useState({ status: 'loading', value: EMPTY_VIEW, error: null })
  const [busy, setBusy] = React.useState('')
  const [error, setError] = React.useState('')
  const [keyOpen, setKeyOpen] = React.useState({})
  const [keyValues, setKeyValues] = React.useState({})
  const [clientForms, setClientForms] = React.useState({})
  const [codeValues, setCodeValues] = React.useState({})
  const [loginOpened, setLoginOpened] = React.useState({})
  const [confirmRemove, setConfirmRemove] = React.useState('')
  const [dismissedRequests, setDismissedRequests] = React.useState({})
  const [secretValues, setSecretValues] = React.useState({})
  const [custom, setCustom] = React.useState(createEmptyCustom)

  function startBusy(token) {
    busyRef.current = token
    setBusy(token)
  }

  function finishBusy() {
    busyRef.current = ''
    setBusy('')
  }

  const load = React.useCallback(async () => {
    if (!runtime || typeof runtime.connectors !== 'function') {
      setView({ status: 'ready', value: EMPTY_VIEW, error: null })
      return
    }
    setView(previous => ({ status: 'loading', value: previous.value, error: null }))
    try {
      const result = await runtime.connectors()
      setView({ status: 'ready', value: normalizeView(result), error: null })
    } catch (failure) {
      setView({ status: 'error', value: EMPTY_VIEW, error: failure ?? null })
    }
  }, [runtime])

  React.useEffect(() => {
    busyRef.current = ''
    setBusy('')
    setError('')
    setKeyOpen({})
    setKeyValues({})
    setClientForms({})
    setCodeValues({})
    setLoginOpened({})
    setConfirmRemove('')
    setDismissedRequests({})
    setSecretValues({})
    setCustom(createEmptyCustom())
    void load()
  }, [botId, load])

  function clearSecretValue(map, key) {
    if (!Object.prototype.hasOwnProperty.call(map, key)) return map
    const next = { ...map }
    delete next[key]
    return next
  }

  async function safeOnChanged() {
    if (typeof onChanged !== 'function') return
    try {
      await onChanged()
    } catch {
      // Refresh failures do not undo the completed mutation.
    }
  }

  async function refreshView(result) {
    const operationView = connectorsViewOf(result)
    let freshView = null
    let freshError = null
    if (runtime && typeof runtime.connectors === 'function') {
      try {
        freshView = normalizeView(await runtime.connectors())
      } catch (failure) {
        freshError = failure ?? new Error('connectors failed')
      }
    }
    const next = operationView ?? freshView
    if (next !== null) {
      setView({ status: 'ready', value: next, error: null })
      return next
    }
    if (freshError !== null) throw freshError
    return null
  }

  function isReservedRow(id) {
    if (isReservedConnectorName(id)) return true
    const row = connectorRowOf(view.value, id)
    return row !== null && isReservedConnectorName(row.name)
  }

  async function runAction(token, operation) {
    if (busyRef.current !== '') return
    startBusy(token)
    setError('')
    setConfirmRemove('')
    try {
      const result = await operation()
      await refreshView(result)
      await safeOnChanged()
    } catch (failure) {
      setError(connectorErrorText(tr, failure))
    } finally {
      finishBusy()
    }
  }

  async function connect(id, input = {}) {
    if (busyRef.current !== '' || id === '') return
    if (isReservedRow(id)) {
      setError(tr('settings.reservedName'))
      return
    }
    startBusy(`connect:${id}`)
    setError('')
    setConfirmRemove('')
    try {
      let result
      if (runtime && typeof runtime.connectorConnect === 'function') {
        result = await runtime.connectorConnect(id, input)
      }
      const next = await refreshView(result)
      const url = pendingBrowserUrlOf(connectorRowOf(connectorsViewOf(result), id))
        || pendingBrowserUrlOf(connectorRowOf(next, id))
      if (url !== '') {
        if (openExternalUrl(url)) {
          setLoginOpened(previous => ({ ...previous, [id]: url }))
        } else {
          setLoginOpened(previous => clearSecretValue(previous, id))
          setError(tr('settings.invalidUrl'))
        }
      } else {
        setLoginOpened(previous => clearSecretValue(previous, id))
      }
      await safeOnChanged()
    } catch (failure) {
      setError(connectorErrorText(tr, failure))
    } finally {
      finishBusy()
    }
  }

  function reopenLogin(id, url) {
    if (openExternalUrl(url)) {
      setLoginOpened(previous => ({ ...previous, [id]: url }))
      setError('')
    } else {
      setError(tr('settings.invalidUrl'))
    }
  }

  function reopenVerification(id, url) {
    if (openExternalUrl(url)) {
      setLoginOpened(previous => ({ ...previous, [id]: url }))
      setError('')
    } else {
      setError(tr('settings.invalidUrl'))
    }
  }

  async function submitKey(id) {
    if (busyRef.current !== '' || id === '') return
    const key = textOf(keyValues[id])
    setKeyValues(previous => clearSecretValue(previous, id))
    if (key === '') {
      setError(tr('settings.apiKey'))
      return
    }
    await connect(id, { key })
  }

  async function submitClient(id) {
    if (busyRef.current !== '' || id === '') return
    if (isReservedRow(id)) {
      setError(tr('settings.reservedName'))
      return
    }
    const form = isObject(clientForms[id]) ? clientForms[id] : { clientId: '', clientSecret: '' }
    const clientId = textOf(form.clientId).trim()
    const clientSecret = textOf(form.clientSecret)
    setClientForms(previous => clearSecretValue(previous, id))
    if (clientId === '') {
      setError(tr('settings.needsClient'))
      return
    }
    await runAction(`client:${id}`, () => runtime.connectorClient(id, { clientId, clientSecret }))
  }

  async function submitCode(id) {
    if (busyRef.current !== '' || id === '') return
    if (isReservedRow(id)) {
      setError(tr('settings.reservedName'))
      return
    }
    const input = textOf(codeValues[id])
    setCodeValues(previous => clearSecretValue(previous, id))
    if (input.trim() === '') {
      setError(tr('settings.codePaste'))
      return
    }
    await runAction(`code:${id}`, () => runtime.connectorSignInCode(id, input))
  }

  async function submitSecret(requestId) {
    if (busyRef.current !== '' || requestId === '') return
    const value = textOf(secretValues[requestId])
    setSecretValues(previous => clearSecretValue(previous, requestId))
    if (value === '') {
      setError(tr('settings.secretPlaceholder'))
      return
    }
    await runAction(`secret:${requestId}`, () => runtime.secretSet({ requestId, value, scope: 'all' }))
  }

  async function dismissConnectorRequest(requestId) {
    if (busyRef.current !== '' || requestId === '') return
    startBusy(`dismiss:${requestId}`)
    setDismissedRequests(previous => ({ ...previous, [requestId]: true }))
    setError('')
    try {
      await runtime.connectorRequestCancel(requestId)
      await safeOnChanged()
    } catch (failure) {
      setDismissedRequests(previous => clearSecretValue(previous, requestId))
      setError(connectorErrorText(tr, failure))
    } finally {
      finishBusy()
    }
  }

  async function cancelSecretRequest(requestId) {
    if (busyRef.current !== '' || requestId === '') return
    startBusy(`secret-cancel:${requestId}`)
    setSecretValues(previous => clearSecretValue(previous, requestId))
    setDismissedRequests(previous => ({ ...previous, [requestId]: true }))
    setError('')
    try {
      await runtime.secretCancel(requestId)
      await safeOnChanged()
    } catch (failure) {
      setDismissedRequests(previous => clearSecretValue(previous, requestId))
      setError(connectorErrorText(tr, failure))
    } finally {
      finishBusy()
    }
  }

  function scrollToConnector(connectorId) {
    if (connectorId === '') return
    const rootNode = rootRef.current
    if (!rootNode || typeof rootNode.querySelector !== 'function') return
    let target = null
    try {
      target = rootNode.querySelector(`[data-connector="${connectorId.replace(/["\\]/g, '\\$&')}"]`)
    } catch {
      target = null
    }
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'nearest' })
    }
  }

  function updateCustomField(field, value) {
    setCustom(previous => ({ ...previous, [field]: value }))
    setError('')
  }

  function updatePair(kind, index, field, value) {
    setCustom(previous => ({
      ...previous,
      [kind]: previous[kind].map((pair, pairIndex) => (
        pairIndex === index ? { ...pair, [field]: value } : pair
      ))
    }))
  }

  function addPair(kind) {
    setCustom(previous => ({ ...previous, [kind]: [...previous[kind], { key: '', value: '' }] }))
  }

  function removePair(kind, index) {
    setCustom(previous => {
      const next = previous[kind].filter((_, pairIndex) => pairIndex !== index)
      return { ...previous, [kind]: next.length > 0 ? next : [{ key: '', value: '' }] }
    })
  }

  async function submitCustom() {
    if (busyRef.current !== '') return
    const name = textOf(custom.name).trim()
    if (name === '') {
      setError(tr('settings.customName'))
      return
    }
    if (isReservedConnectorName(name)) {
      setError(tr('settings.reservedName'))
      return
    }
    let payload
    if (custom.mode === 'local') {
      const command = textOf(custom.command).trim()
      if (command === '') {
        setError(tr('settings.customCommand'))
        return
      }
      const argsText = textOf(custom.args).trim()
      const env = pairsToObject(custom.env)
      payload = {
        name,
        command,
        args: argsText === '' ? [] : argsText.split(/\s+/u),
        ...(Object.keys(env).length > 0 ? { env } : {})
      }
    } else {
      const url = textOf(custom.url).trim()
      if (safeExternalUrl(url) === '') {
        setError(tr('settings.invalidUrl'))
        return
      }
      const headers = pairsToObject(custom.headers)
      payload = {
        name,
        url,
        ...(custom.oauth === true ? { oauth: true } : {}),
        ...(Object.keys(headers).length > 0 ? { headers } : {})
      }
    }
    // Header and environment values are submitted once and never kept in state.
    setCustom(previous => ({ ...createEmptyCustom(), mode: previous.mode }))
    startBusy('custom')
    setError('')
    setConfirmRemove('')
    try {
      if (runtime && typeof runtime.connectorAdd === 'function') {
        const result = await runtime.connectorAdd(payload)
        await refreshView(result)
      }
      await safeOnChanged()
    } catch (failure) {
      setError(connectorErrorText(tr, failure))
    } finally {
      finishBusy()
    }
  }

  const rows = view.value.connectors.filter(row => {
    if (row.id === 'mail') return false
    const offFor = Array.isArray(row.offFor) ? row.offFor : []
    if (botId !== '' && offFor.includes(botId)) return false
    return true
  })
  const catalogRows = rows.filter(row => row.custom !== true)
  const customRows = rows.filter(row => row.custom === true)

  const botConnectorRequests = requestsForBot(connectorRequests, botId)
    .filter(request => request.status === 'pending' && textOf(request.id) !== '' && dismissedRequests[textOf(request.id)] !== true)
  const botSecretRequests = requestsForBot(secretRequests, botId)
    .filter(request => request.status === 'pending' && textOf(request.id) !== '' && dismissedRequests[textOf(request.id)] !== true)

  function renderPairs(kind, pairs) {
    const keyDataAttr = kind === 'headers' ? { 'data-custom-headers-key': true } : { 'data-custom-env-key': true }
    const valueDataAttr = kind === 'headers' ? { 'data-custom-headers-value': true } : { 'data-custom-env-value': true }
    return (
      <div className="dshBotsConnectorPairs" data-custom-pairs={kind}>
        <div className="dshBotsRow">
          <span className="dshBotsCardMeta">
            {kind === 'headers' ? tr('settings.headers') : tr('settings.env')}
          </span>
          <button
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-custom-add={kind}
            disabled={busy !== ''}
            onClick={() => addPair(kind)}
          >
            {tr('settings.addPair')}
          </button>
        </div>
        {pairs.map((pair, index) => (
          <div key={`${kind}-${index}`} className="dshBotsConnectorPair" data-custom-pair={kind}>
            <input
              type="text"
              className="dshBotsConnectorInput"
              {...keyDataAttr}
              value={pair.key}
              placeholder={tr('settings.keyPlaceholder')}
              aria-label={tr('settings.keyPlaceholder')}
              disabled={busy !== ''}
              onChange={event => updatePair(kind, index, 'key', event.target.value)}
            />
            <input
              type="password"
              className="dshBotsConnectorInput"
              {...valueDataAttr}
              value={pair.value}
              placeholder={tr('settings.valuePlaceholder')}
              aria-label={tr('settings.valuePlaceholder')}
              autoComplete="off"
              disabled={busy !== ''}
              onChange={event => updatePair(kind, index, 'value', event.target.value)}
            />
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-custom-remove={kind}
              disabled={busy !== ''}
              onClick={() => removePair(kind, index)}
            >
              {tr('settings.remove')}
            </button>
          </div>
        ))}
      </div>
    )
  }

  function renderActions(row) {
    const id = textOf(row.id)
    const state = textOf(row.state) || 'off'
    const authKind = isObject(row.auth) ? textOf(row.auth.kind) : ''
    const isCustom = row.custom === true
    const reserved = isReservedConnectorName(id) || isReservedConnectorName(row.name)
    const disabled = busy !== ''
    const actions = []
    if (state === 'ready' || state === 'error') {
      actions.push(
        <button
          key="disconnect"
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          data-connector-action="disconnect"
          disabled={disabled}
          onClick={() => { void runAction(`disconnect:${id}`, () => runtime.connectorDisconnect(id)) }}
        >
          {tr('settings.disconnect')}
        </button>
      )
      if (!reserved) {
        actions.push(
          <button
            key="retry"
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-connector-action="retry"
            disabled={disabled}
            onClick={() => { void runAction(`retry:${id}`, () => runtime.connectorRetry(id)) }}
          >
            {tr('settings.retry')}
          </button>
        )
      }
    } else if (state === 'connecting') {
      actions.push(
        <button
          key="cancel"
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          data-connector-action="cancel"
          disabled={disabled}
          onClick={() => { void runAction(`cancel:${id}`, () => runtime.connectorCancel(id)) }}
        >
          {tr('settings.cancel')}
        </button>
      )
    } else if (state === 'needs-sign-in') {
      if (!reserved && (authKind === 'oauth' || authKind === 'none')) {
        actions.push(
          <button
            key="connect"
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-connector-action="connect"
            disabled={disabled}
            onClick={() => { void connect(id, {}) }}
          >
            {tr('settings.connect')}
          </button>
        )
      }
      actions.push(
        <button
          key="disconnect"
          type="button"
          className="dshBotsBtn dshBotsBtnSmall"
          data-connector-action="disconnect"
          disabled={disabled}
          onClick={() => { void runAction(`disconnect:${id}`, () => runtime.connectorDisconnect(id)) }}
        >
          {tr('settings.disconnect')}
        </button>
      )
    } else if (state === 'off' && !isCustom) {
      if (!reserved && (authKind === 'oauth' || authKind === 'none')) {
        actions.push(
          <button
            key="connect"
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-connector-action="connect"
            disabled={disabled}
            onClick={() => { void connect(id, {}) }}
          >
            {tr('settings.connect')}
          </button>
        )
      }
    }
    if (isCustom) {
      if (!actions.some(action => action.props['data-connector-action'] === 'disconnect')) {
        actions.push(
          <button
            key="disconnect"
            type="button"
            className="dshBotsBtn dshBotsBtnSmall"
            data-connector-action="disconnect"
            disabled={disabled}
            onClick={() => { void runAction(`disconnect:${id}`, () => runtime.connectorDisconnect(id)) }}
          >
            {tr('settings.disconnect')}
          </button>
        )
      }
      if (!reserved && state === 'off' && authKind === 'oauth') {
        actions.push(
          <button
            key="connect"
            type="button"
            className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
            data-connector-action="connect"
            disabled={disabled}
            onClick={() => { void connect(id, {}) }}
          >
            {tr('settings.connect')}
          </button>
        )
      }
      if (confirmRemove === id) {
        actions.push(
          <span key="remove-box" className="dshBotsConnectorInline" data-connector-remove-box={id}>
            <span className="dshBotsHint">{tr('settings.removeConfirm')}</span>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
              data-connector-remove-confirm={id}
              disabled={disabled}
              onClick={() => { void runAction(`remove:${id}`, () => runtime.connectorRemove(id)) }}
            >
              {tr('settings.remove')}
            </button>
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-connector-remove-cancel={id}
              disabled={disabled}
              onClick={() => setConfirmRemove('')}
            >
              {tr('settings.cancel')}
            </button>
          </span>
        )
      } else {
        actions.push(
          <button
            key="remove"
            type="button"
            className="dshBotsBtn dshBotsBtnSmall dshBotsBtnDanger"
            data-connector-action="remove"
            data-connector-remove={id}
            disabled={disabled}
            onClick={() => setConfirmRemove(id)}
          >
            {tr('settings.remove')}
          </button>
        )
      }
    }
    if (actions.length === 0) return null
    return <div className="dshBotsConnectorActions">{actions}</div>
  }

  function renderRow(row, index) {
    const id = textOf(row.id)
    if (id === '') return null
    const name = firstString(row.name, row.id) || `#${index + 1}`
    const about = firstString(row.about)
    const state = textOf(row.state) || 'off'
    const authKind = isObject(row.auth) ? textOf(row.auth.kind) : ''
    const account = accountTextOf(row.account)
    const pending = isObject(row.pending) ? row.pending : null
    const pendingUrl = pendingBrowserUrlOf(row)
    const redirectUri = textOf(row.redirectUri)
    const rowError = textOf(row.error)
    const tools = Number.isFinite(row.tools) ? Math.max(0, Math.trunc(row.tools)) : null
    const readOnly = typeof row.readOnly === 'boolean' ? row.readOnly : null
    const isCustom = row.custom === true
    const reserved = isReservedConnectorName(id) || isReservedConnectorName(row.name)
    const verificationUri = pending && pending.kind === 'device' && typeof pending.verificationUri === 'string'
      ? pending.verificationUri
      : ''
    const deviceOpened = loginOpened[id] === verificationUri && verificationUri !== ''
    const disabled = busy !== ''
    const clientForm = isObject(clientForms[id]) ? clientForms[id] : { clientId: '', clientSecret: '' }
    return (
      <li
        key={`${id}-${index}`}
        className="dshBotsListItem dshBotsConnectorRow"
        data-connector={id}
        data-connector-state={state}
        data-connector-custom={isCustom ? 'true' : undefined}
      >
        <div className="dshBotsConnectorHead">
          <span className="dshBotsConnectorName">{name}</span>
          <span className="dshBotsBadge" data-connector-status>{connectorStatusLabel(tr, row)}</span>
          {authKind !== '' ? <span className="dshBotsBadge">{authKind}</span> : null}
        </div>
        {about !== '' ? <span className="dshBotsCardMeta">{about}</span> : null}
        {account !== '' ? (
          <span className="dshBotsCardMeta" data-connector-account>
            {tr('settings.accountLabel', { account })}
          </span>
        ) : null}
        {state === 'ready' && tools !== null ? (
          <span className="dshBotsCardMeta" data-connector-tools>
            {tr('settings.toolsCount', { count: tools })}
          </span>
        ) : null}
        {state === 'error' && rowError !== '' ? (
          <span className="dshBotsError" data-connector-error>{rowError}</span>
        ) : null}
        {reserved ? (
          <span className="dshBotsError" data-connector-reserved>{tr('settings.reservedName')}</span>
        ) : null}
        {!reserved && pendingUrl !== '' ? (
          <div className="dshBotsConnectorPending" data-connector-login>
            {loginOpened[id] === pendingUrl ? (
              <span className="dshBotsHint" data-connector-login-opened>{tr('settings.loginOpened')}</span>
            ) : null}
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnSmall"
              data-connector-reopen
              disabled={disabled}
              onClick={() => reopenLogin(id, pendingUrl)}
            >
              {tr('settings.reopenLogin')}
            </button>
          </div>
        ) : null}
        {!reserved && pending && pending.kind === 'device' ? (
          <div className="dshBotsConnectorPending" data-connector-device>
            {typeof pending.userCode === 'string' && pending.userCode !== '' ? (
              <span className="dshBotsCardMeta" data-connector-user-code>{pending.userCode}</span>
            ) : null}
            {verificationUri !== '' ? (
              <div className="dshBotsConnectorInline">
                <span className="dshBotsCardMeta" data-connector-verification-uri>{verificationUri}</span>
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnSmall"
                  data-connector-open-verification
                  data-connector-reopen
                  disabled={disabled}
                  onClick={() => reopenVerification(id, verificationUri)}
                >
                  {deviceOpened ? tr('settings.reopenLogin') : tr('settings.openVerification')}
                </button>
              </div>
            ) : null}
            <span className="dshBotsHint" data-connector-device-hint>
              {deviceOpened ? tr('settings.loginOpened') : tr('settings.deviceWaiting')}
            </span>
          </div>
        ) : null}
        {!reserved && pending && pending.kind === 'code' ? (
          <div className="dshBotsConnectorPending" data-connector-code>
            <div className="dshBotsConnectorInline">
              <input
                type="text"
                className="dshBotsConnectorInput"
                data-connector-code-input
                value={codeValues[id] ?? ''}
                placeholder={tr('settings.codePaste')}
                aria-label={tr('settings.codePaste')}
                disabled={disabled}
                onChange={event => setCodeValues(previous => ({ ...previous, [id]: event.target.value }))}
              />
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-connector-code-submit
                disabled={disabled}
                onClick={() => { void submitCode(id) }}
              >
                {tr('settings.submitCode')}
              </button>
            </div>
          </div>
        ) : null}
        {!reserved && state === 'needs-client' ? (
          <div className="dshBotsConnectorForm" data-connector-client-form>
            <span className="dshBotsCardTitle">{tr('settings.needsClient')}</span>
            <span className="dshBotsHint">{tr('settings.directClient')}</span>
            {redirectUri !== '' ? (
              <span className="dshBotsHint" data-connector-redirect-uri>
                {tr('settings.redirectUri', { uri: redirectUri })}
              </span>
            ) : null}
            <label className="dshBotsConnectorField">
              <span>{tr('settings.clientId')}</span>
              <input
                type="text"
                className="dshBotsConnectorInput"
                data-connector-client-id
                value={clientForm.clientId}
                placeholder={tr('settings.clientId')}
                disabled={disabled}
                onChange={event => setClientForms(previous => {
                  const current = isObject(previous[id]) ? previous[id] : { clientId: '', clientSecret: '' }
                  return { ...previous, [id]: { ...current, clientId: event.target.value } }
                })}
              />
            </label>
            <label className="dshBotsConnectorField">
              <span>{tr('settings.clientSecret')}</span>
              <input
                type="password"
                className="dshBotsConnectorInput"
                data-connector-client-secret
                value={clientForm.clientSecret}
                placeholder={tr('settings.clientSecret')}
                autoComplete="off"
                disabled={disabled}
                onChange={event => setClientForms(previous => {
                  const current = isObject(previous[id]) ? previous[id] : { clientId: '', clientSecret: '' }
                  return { ...previous, [id]: { ...current, clientSecret: event.target.value } }
                })}
              />
            </label>
            <div className="dshBotsRow">
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                data-connector-client-submit
                disabled={disabled}
                onClick={() => { void submitClient(id) }}
              >
                {tr('settings.connect')}
              </button>
              <button
                type="button"
                className="dshBotsBtn dshBotsBtnSmall"
                data-connector-action="cancel"
                disabled={disabled}
                onClick={() => { void runAction(`cancel:${id}`, () => runtime.connectorCancel(id)) }}
              >
                {tr('settings.cancel')}
              </button>
            </div>
          </div>
        ) : null}
        {!reserved && state === 'off' && authKind === 'key' && !isCustom ? (
          <div className="dshBotsConnectorForm">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-connector-key-toggle
              disabled={disabled}
              onClick={() => setKeyOpen(previous => ({ ...previous, [id]: !previous[id] }))}
            >
              {tr('settings.apiKeyPlaceholder')}
            </button>
            {keyOpen[id] === true ? (
              <div className="dshBotsConnectorInline">
                <input
                  type="password"
                  className="dshBotsConnectorInput"
                  data-connector-key-input
                  value={keyValues[id] ?? ''}
                  placeholder={tr('settings.apiKeyPlaceholder')}
                  aria-label={tr('settings.apiKey')}
                  autoComplete="off"
                  disabled={disabled}
                  onChange={event => setKeyValues(previous => ({ ...previous, [id]: event.target.value }))}
                />
                <button
                  type="button"
                  className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                  data-connector-key-submit
                  disabled={disabled}
                  onClick={() => { void submitKey(id) }}
                >
                  {tr('settings.connect')}
                </button>
                <span className="dshBotsHint">{tr('settings.apiKeySavedWith')}</span>
              </div>
            ) : null}
          </div>
        ) : null}
        {!reserved && readOnly !== null ? (
          <label className="dshBotsConnectorCheck">
            <input
              type="checkbox"
              data-connector-readonly
              checked={readOnly === true}
              disabled={disabled}
              onChange={event => {
                const next = event.target.checked === true
                void runAction(`set:${id}`, () => runtime.connectorSet(id, { readOnly: next }))
              }}
            />
            <span>{tr('settings.readOnly')}</span>
          </label>
        ) : null}
        {renderActions(row)}
      </li>
    )
  }

  return (
    <div className="dshBotsConnectorSection" data-connector-section ref={rootRef}>
      {error !== '' ? (
        <p className="dshBotsError" role="alert" data-connector-section-error>{error}</p>
      ) : null}

      <div className="dshBotsGroup" data-connectors-manifest>
        <div className="dshBotsGroupTitle">{tr('settings.manifestTitle')}</div>
        {Array.isArray(manifestConnectors) && manifestConnectors.filter(isObject).length > 0 ? (
          <ul className="dshBotsList">
            {manifestConnectors.filter(isObject).map((connector, index) => {
              const id = firstString(connector.id)
              const name = firstString(connector.name, connector.id) || `#${index + 1}`
              const row = connectorRowOf(view.value, id)
              const state = row === null ? '' : (textOf(row.state) || 'off')
              const statusLabel = row === null
                ? tr('settings.connectorNotInCatalog')
                : state === 'ready'
                  ? tr('settings.manifestConnected')
                  : connectorStatusLabel(tr, row)
              const kind = firstString(connector.kind)
              const authKind = firstString(connector.authKind)
              const secrets = Array.isArray(connector.requiredSecrets)
                ? connector.requiredSecrets.filter(isObject)
                : []
              const secretLabels = secrets.map(secret => {
                const label = firstString(secret.label, secret.name)
                const secretName = firstString(secret.name)
                if (label === '') return ''
                const named = secretName !== '' && secretName !== label && secretName !== secret.label
                  ? `${label} (${secretName})`
                  : label
                return secret.required === false ? `${named} (${tr('settings.notRequired')})` : named
              }).filter(label => label !== '')
              const docsUrl = firstString(connector.docsUrl)
              return (
                <li
                  key={`${id || name}-${index}`}
                  className="dshBotsListItem dshBotsConnectorRow"
                  data-settings-connector={id || name}
                  data-manifest-connector={id}
                  data-manifest-state={row === null ? 'missing' : state}
                >
                  <div className="dshBotsConnectorHead">
                    <span className="dshBotsConnectorName">{name}</span>
                    {kind !== '' ? <span className="dshBotsBadge">{kind}</span> : null}
                    {authKind !== '' ? <span className="dshBotsBadge">{authKind}</span> : null}
                    <span className="dshBotsBadge" data-manifest-connector-status>{statusLabel}</span>
                  </div>
                  {secretLabels.length > 0 ? (
                    <span className="dshBotsCardMeta" data-settings-connector-secrets>
                      {tr('settings.secretsLabel', { labels: secretLabels.join(', ') })}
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
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="dshBotsHint" data-connectors-manifest-empty>{tr('settings.connectorsEmpty')}</p>
        )}
      </div>

      {view.status === 'loading' ? (
        <p className="dshBotsHint" data-connectors-loading>{tr('common.loading')}</p>
      ) : view.status === 'error' ? (
        <div className="dshBotsRow">
          <p className="dshBotsError" role="alert" data-connectors-error>{connectorErrorText(tr, view.error)}</p>
          <button type="button" className="dshBotsBtn dshBotsBtnSmall" data-connectors-retry onClick={() => { void load() }}>
            {tr('settings.retry')}
          </button>
        </div>
      ) : (
        <React.Fragment>
          <div className="dshBotsGroup" data-connectors-catalog>
            <div className="dshBotsGroupTitle">{tr('settings.connectorsCatalog')}</div>
            {catalogRows.length > 0 ? (
              <ul className="dshBotsList">{catalogRows.map(renderRow)}</ul>
            ) : customRows.length === 0 ? (
              <p className="dshBotsHint" data-connectors-empty>{tr('settings.noConnectors')}</p>
            ) : null}
          </div>
          {customRows.length > 0 ? (
            <div className="dshBotsGroup" data-connectors-custom>
              <div className="dshBotsGroupTitle">{tr('settings.customConnectors')}</div>
              <ul className="dshBotsList">{customRows.map(renderRow)}</ul>
            </div>
          ) : null}
        </React.Fragment>
      )}

      {botConnectorRequests.length > 0 || botSecretRequests.length > 0 ? (
        <div className="dshBotsGroup" data-bot-requests>
          <div className="dshBotsGroupTitle">{tr('settings.requestsTitle')}</div>
          {botConnectorRequests.map((request, index) => {
            const requestId = textOf(request.id)
            const connectorId = textOf(request.connectorId)
            const row = connectorRowOf(view.value, connectorId)
            const name = firstString(request.name, row ? row.name : '', connectorId)
            const purpose = textOf(request.purpose)
            return (
              <div key={`connector:${requestId || index}`} className="dshBotsConnectorRequest" data-connector-request={requestId}>
                <div className="dshBotsConnectorHead">
                  <span className="dshBotsConnectorName">{name !== '' ? name : connectorId}</span>
                  {purpose !== '' ? <span className="dshBotsCardMeta">{purpose}</span> : null}
                </div>
                <div className="dshBotsRow">
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                    data-connector-request-connect
                    disabled={busy !== ''}
                    onClick={() => scrollToConnector(connectorId)}
                  >
                    {tr('settings.requestConnect')}
                  </button>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall"
                    data-connector-request-dismiss
                    disabled={busy !== ''}
                    onClick={() => { void dismissConnectorRequest(requestId) }}
                  >
                    {tr('settings.requestDismiss')}
                  </button>
                </div>
              </div>
            )
          })}
          {botSecretRequests.map((request, index) => {
            const requestId = textOf(request.id)
            const name = textOf(request.name)
            const purpose = textOf(request.purpose)
            return (
              <div key={`secret:${requestId || index}`} className="dshBotsConnectorRequest" data-secret-request={requestId}>
                <div className="dshBotsConnectorHead">
                  <span className="dshBotsConnectorName">{tr('settings.secretRequestTitle')}</span>
                  {name !== '' ? <span className="dshBotsBadge">{name}</span> : null}
                </div>
                {purpose !== '' ? <span className="dshBotsCardMeta">{purpose}</span> : null}
                <div className="dshBotsConnectorInline">
                  <input
                    type="password"
                    className="dshBotsConnectorInput"
                    data-secret-request-input
                    value={secretValues[requestId] ?? ''}
                    placeholder={tr('settings.secretPlaceholder')}
                    aria-label={tr('settings.secretPlaceholder')}
                    autoComplete="off"
                    disabled={busy !== ''}
                    onChange={event => setSecretValues(previous => ({ ...previous, [requestId]: event.target.value }))}
                  />
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
                    data-secret-request-submit
                    disabled={busy !== ''}
                    onClick={() => { void submitSecret(requestId) }}
                  >
                    {tr('settings.secretAllow')}
                  </button>
                  <button
                    type="button"
                    className="dshBotsBtn dshBotsBtnSmall"
                    data-secret-request-cancel
                    disabled={busy !== ''}
                    onClick={() => { void cancelSecretRequest(requestId) }}
                  >
                    {tr('settings.secretCancel')}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : null}

      <div className="dshBotsGroup" data-custom-mcp>
        <div className="dshBotsGroupTitle">{tr('settings.customMcp')}</div>
        <div className="dshBotsConnectorForm">
          <label className="dshBotsConnectorField">
            <span>{tr('settings.customName')}</span>
            <input
              type="text"
              className="dshBotsConnectorInput"
              data-custom-field="name"
              value={custom.name}
              placeholder={tr('settings.customName')}
              disabled={busy !== ''}
              onChange={event => updateCustomField('name', event.target.value)}
            />
          </label>
          <label className="dshBotsConnectorField">
            <span>{tr('settings.customMode')}</span>
            <select
              className="dshBotsConnectorInput"
              data-custom-field="mode"
              value={custom.mode}
              disabled={busy !== ''}
              onChange={event => updateCustomField('mode', event.target.value === 'local' ? 'local' : 'remote')}
            >
              <option value="remote">{tr('settings.customModeRemote')}</option>
              <option value="local">{tr('settings.customModeLocal')}</option>
            </select>
          </label>
          {custom.mode === 'local' ? (
            <React.Fragment>
              <label className="dshBotsConnectorField">
                <span>{tr('settings.customCommand')}</span>
                <input
                  type="text"
                  className="dshBotsConnectorInput"
                  data-custom-field="command"
                  value={custom.command}
                  placeholder={tr('settings.customCommand')}
                  disabled={busy !== ''}
                  onChange={event => updateCustomField('command', event.target.value)}
                />
              </label>
              <label className="dshBotsConnectorField">
                <span>{tr('settings.customArgs')}</span>
                <input
                  type="text"
                  className="dshBotsConnectorInput"
                  data-custom-field="args"
                  value={custom.args}
                  placeholder={tr('settings.customArgs')}
                  disabled={busy !== ''}
                  onChange={event => updateCustomField('args', event.target.value)}
                />
              </label>
              {renderPairs('env', custom.env)}
            </React.Fragment>
          ) : (
            <React.Fragment>
              <label className="dshBotsConnectorField">
                <span>{tr('settings.customUrl')}</span>
                <input
                  type="text"
                  className="dshBotsConnectorInput"
                  data-custom-field="url"
                  value={custom.url}
                  placeholder={tr('settings.customUrl')}
                  disabled={busy !== ''}
                  onChange={event => updateCustomField('url', event.target.value)}
                />
              </label>
              <label className="dshBotsConnectorCheck">
                <input
                  type="checkbox"
                  data-custom-field="oauth"
                  checked={custom.oauth === true}
                  disabled={busy !== ''}
                  onChange={event => updateCustomField('oauth', event.target.checked === true)}
                />
                <span>{tr('settings.customOauth')}</span>
              </label>
              {renderPairs('headers', custom.headers)}
            </React.Fragment>
          )}
          <div className="dshBotsRow">
            <button
              type="button"
              className="dshBotsBtn dshBotsBtnPrimary dshBotsBtnSmall"
              data-custom-submit
              disabled={busy !== ''}
              onClick={() => { void submitCustom() }}
            >
              {tr('settings.customSubmit')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
