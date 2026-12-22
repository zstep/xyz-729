window.__ModuleLoader__.load({
  id: 'pengbao-desktop-client-ui',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const { MenuItemButton, Tooltip, IconShareOutlineRegular, IconCheckOutlineRegular } = require('@deepseek-ai/dsh-client-ui-primitives/client')

    // Small presentation-only primitives shared by PPT and native Office templates.
    // Callers own file import, persistence, translations and template state.
    const templateElement = React.createElement
    function TemplateIcon({ name }) {
      const paths = name === 'create' ? ['m4 20 11-11 3 3L7 23z', 'm14 10 3 3', 'M6 3v4M4 5h4M18 2v4M16 4h4M21 8v4M19 10h4']
        : name === 'edit' ? ['m15 4 5 5', 'M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z']
        : name === 'delete' ? ['M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7'] : ['m6 6 12 12M6 18 18 6']
      return templateElement('svg', { width: name === 'create' ? 28 : 16, height: name === 'create' ? 28 : 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        ...paths.map((d, key) => templateElement('path', { key, d })))
    }
    function TemplateCreateButton({ label, hint, disabled, onClick }) {
      return templateElement('button', { type: 'button', className: 'dsh-template-create', disabled, title: hint, onClick }, templateElement(TemplateIcon, { name: 'create' }), templateElement('span', null, label))
    }
    function TemplateCardActions({ busy, editLabel, deleteLabel, onEdit, onDelete }) {
      return templateElement('div', { className: 'dsh-template-actions' },
        templateElement('button', { type: 'button', disabled: busy, title: editLabel, 'aria-label': editLabel, onClick: onEdit }, templateElement(TemplateIcon, { name: 'edit' })),
        templateElement('button', { type: 'button', disabled: busy, title: deleteLabel, 'aria-label': deleteLabel, onClick: onDelete }, templateElement(TemplateIcon, { name: 'delete' })))
    }
    function TemplateManagementDialog({ deleting, name, description, onNameChange, onDescriptionChange, onSave, onDelete, onRequestDelete, onClose, onCancelDelete, busy, error, t }) {
      const dialog = React.useRef(null), first = React.useRef(null), title = React.useId()
      React.useLayoutEffect(() => {
        const node = dialog.current
        node.showModal(); first.current?.focus()
        return () => { if (node.open) node.close() }
      }, [])
      React.useLayoutEffect(() => { first.current?.focus() }, [deleting])
      const close = () => { if (!busy) onClose() }
      const button = (label, onClick, props = {}) => templateElement('button', { type: 'button', disabled: busy, onClick, ...props }, label)
      return templateElement('dialog', { ref: dialog, className: 'dsh-template-dialog', 'aria-modal': true, 'aria-labelledby': title,
        onCancel: event => { event.preventDefault(); close() },
        onClick: event => {
          if (event.target !== event.currentTarget) return
          const rect = event.currentTarget.getBoundingClientRect()
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close()
        },
        onKeyDown: event => {
          if (event.key !== 'Tab') return
          const fields = [...event.currentTarget.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')]
          const first = fields[0], last = fields.at(-1)
          if (!first) { event.preventDefault(); return }
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
        } },
        templateElement('header', null, templateElement('h2', { id: title }, t(deleting ? 'deleteTitle' : 'editTitle')),
          templateElement('button', { type: 'button', className: 'dsh-template-close', disabled: busy, 'aria-label': t('close'), onClick: close }, templateElement(TemplateIcon, { name: 'close' }))),
        deleting ? templateElement('div', { className: 'dsh-template-fields' },
          templateElement('p', { className: 'dsh-template-delete-copy' },
            templateElement('bdi', null, name), templateElement('br'), t('deleteHint')),
          error ? templateElement('div', { role: 'alert', className: 'dsh-template-error' }, error) : null,
          templateElement('footer', null, button(t('cancel'), onCancelDelete ?? close, { ref: first }), button(t(busy ? 'processing' : 'confirmDelete'), onDelete)))
        : templateElement('form', { 'aria-busy': busy, onSubmit: event => { event.preventDefault(); if (!busy && name.trim()) onSave() } },
          templateElement('label', null, t('name'), templateElement('input', { ref: first, value: name, maxLength: 80, required: true, disabled: busy, autoComplete: 'off', onChange: event => onNameChange(event.target.value) })),
          templateElement('label', null, t('description'), templateElement('textarea', { value: description, maxLength: 1000, disabled: busy, placeholder: t('descriptionPlaceholder'), onChange: event => onDescriptionChange(event.target.value) })),
          error ? templateElement('div', { role: 'alert', className: 'dsh-template-error' }, error) : null,
          templateElement('footer', null, button(t('delete'), onRequestDelete), templateElement('button', { type: 'submit', disabled: busy || !name.trim() }, t(busy ? 'processing' : 'update')))))
    }
    const templateControlsCss = `
.dsh-template-create{box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;aspect-ratio:16/9;width:100%;padding:20px;border:2px solid transparent;border-radius:14px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer;transition:background .15s,color .15s}
.dsh-template-create:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--dsw-alias-bg-base));color:var(--dsw-alias-label-primary)}
.dsh-template-create:disabled{opacity:.55;cursor:default}
.dsh-template-actions{position:absolute;top:8px;right:8px;display:flex;gap:4px;z-index:2;opacity:0;pointer-events:none;transition:opacity .12s}
[data-template-card]:hover .dsh-template-actions,[data-template-card]:focus-within .dsh-template-actions{opacity:1;pointer-events:auto}
.dsh-template-actions button{display:grid;place-items:center;width:28px;height:28px;padding:0;border:1px solid color-mix(in srgb,var(--dsw-alias-label-primary-foreground) 15%,transparent);border-radius:7px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 80%,transparent);color:var(--dsw-alias-label-primary-foreground);cursor:pointer;backdrop-filter:blur(8px)}
.dsh-template-actions button:hover{background:var(--dsw-alias-label-primary)}.dsh-template-actions button:disabled{opacity:.5;cursor:default}
.dsh-template-dialog{box-sizing:border-box;width:min(560px,calc(100vw - 40px));max-height:calc(100dvh - 48px);margin:auto;padding:26px;border:1px solid var(--dsw-alias-border-l2-darkmode-thin);border-radius:20px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;box-shadow:0 24px 80px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);overflow-y:auto;overscroll-behavior:contain}
.dsh-template-dialog::backdrop{background:color-mix(in srgb,var(--dsw-alias-label-primary) 50%,transparent)}
.dsh-template-dialog header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:26px}.dsh-template-dialog h2{margin:0;font-size:18px;line-height:26px;font-weight:600}
.dsh-template-dialog .dsh-template-close{display:grid;place-items:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.dsh-template-dialog form,.dsh-template-fields{display:grid;gap:22px}.dsh-template-dialog label{display:grid;gap:9px;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:20px}
.dsh-template-dialog input,.dsh-template-dialog textarea{box-sizing:border-box;width:100%;margin:0;padding:12px 14px;border:1px solid transparent;border-radius:12px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;line-height:21px}.dsh-template-dialog textarea{min-height:112px;resize:vertical;max-height:260px}.dsh-template-dialog input::placeholder,.dsh-template-dialog textarea::placeholder{color:var(--dsw-alias-label-tertiary)}
.dsh-template-dialog footer{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin-top:4px}.dsh-template-dialog footer button{min-height:38px;padding:8px 16px;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-radius:10px;font:inherit;font-size:14px;line-height:20px;cursor:pointer;transition:transform 120ms cubic-bezier(.23,1,.32,1)}
.dsh-template-dialog :disabled{cursor:default;opacity:.55}.dsh-template-delete-copy{margin:0 0 26px;color:var(--dsw-alias-label-secondary);font-size:14px;line-height:1.65;overflow-wrap:anywhere}.dsh-template-error{margin:0;padding:10px 12px;border-radius:10px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-template-create:focus-visible,.dsh-template-actions button:focus-visible,.dsh-template-dialog :is(button,input,textarea):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
@media(hover:none){.dsh-template-actions{opacity:1;pointer-events:auto}}@media(hover:hover) and (pointer:fine){.dsh-template-dialog button:hover:not(:disabled){filter:brightness(.94)}.dsh-template-dialog .dsh-template-close:hover{background:var(--dsw-alias-interactive-bg-hover)}}@media(prefers-reduced-motion:reduce){.dsh-template-create,.dsh-template-actions,.dsh-template-dialog footer button{transition:none}}
.dsh-client-plugin-failures{position:fixed;right:16px;bottom:16px;z-index:1400;box-sizing:border-box;display:grid;gap:8px;width:min(420px,calc(100vw - 32px));max-height:min(50vh,420px);overflow:auto;padding:14px 16px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 12px 32px color-mix(in srgb,var(--dsw-alias-label-primary) 18%,transparent);font-size:13px;line-height:1.5}
.dsh-client-plugin-failures strong{font-size:14px;font-weight:600}
.dsh-client-plugin-failures p{margin:0;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-client-plugin-failures ul{display:grid;gap:4px;margin:0;padding:0;list-style:none}
.dsh-client-plugin-failures li{padding:6px 8px;border-radius:8px;background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsh-client-plugin-failures-actions{display:flex;justify-content:flex-end;gap:8px}
.dsh-client-plugin-failures-actions button{min-height:30px;padding:4px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;cursor:pointer}
.dsh-client-plugin-failures-actions button:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-client-plugin-failures-actions button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
`
    const TemplateLibraryControls = { CreateButton: TemplateCreateButton, CardActions: TemplateCardActions, ManagementDialog: TemplateManagementDialog }

    const DESKTOP_MARK_URL = 'pengbao-desktop://desktop/pengbao-b2-mark.png'

    function DesktopBrandMark({ size = 24, className } = {}) {
      return React.createElement('img', {
        src: DESKTOP_MARK_URL,
        className,
        width: size,
        height: size,
        alt: '',
        'aria-hidden': true,
        style: { display: 'block', width: size, height: size, objectFit: 'contain' }
      })
    }

    function DesktopBrandName() {
      return React.createElement('span', { style: { fontWeight: 650 } }, document.documentElement.lang?.toLowerCase().startsWith('zh') ? '鹏宝 AI' : 'Pengbao AI')
    }

    function ConversationBrandMark(props) {
      return React.createElement(DesktopBrandMark, props)
    }

    function DeleteSessionMenuItem({ sessionId, displayTitle, useMenuOpenState, deleteSession, t }) {
      const [, setMenuOpen] = useMenuOpenState()
      const label = t('deleteSession')
      const warning = t('deleteWarning', { title: displayTitle || sessionId })
      return React.createElement(MenuItemButton, {
        danger: true,
        onSelect: () => {
          setMenuOpen(false)
          if (!window.confirm(warning)) return
          void Promise.resolve().then(() => deleteSession(sessionId)).catch((reason) => {
            window.alert(reason instanceof Error ? reason.message : String(reason))
          })
        }
      }, label)
    }

    function OpenSessionFolderMenuItem({ sessionId, useMenuOpenState, openInFinder, t }) {
      const [, setMenuOpen] = useMenuOpenState()
      if (typeof window.dshDesktop?.openInFinder !== 'function') return null
      const label = t('openFolder')
      return React.createElement(MenuItemButton, {
        onSelect: () => {
          setMenuOpen(false)
          void Promise.resolve().then(() => openInFinder(sessionId)).catch((reason) => {
            window.alert(reason instanceof Error ? reason.message : String(reason))
          })
        }
      }, label)
    }

    const ACTIONS_NS = 'pengbao-desktop-actions'
    const actionMessages = {
      zh: {
        deleteSession: '永久删除会话',
        deleteWarning: '确定删除“{title}”？工作区文件会保留。此操作无法撤销。',
        openFolder: '在文件管理器中打开',
        workspaceUnavailable: '工作区导航不可用',
        directoryUnavailable: '会话工作区目录不可用'
      },
      en: {
        deleteSession: 'Delete session permanently',
        deleteWarning: 'Delete “{title}”? Workspace files are kept. This can’t be undone.',
        openFolder: 'Open in file manager',
        workspaceUnavailable: 'Workspace navigation is unavailable',
        directoryUnavailable: 'Session workspace directory is unavailable'
      },
      ja: {
        deleteSession: 'セッションを完全に削除',
        deleteWarning: '「{title}」を削除しますか？ワークスペースのファイルは保持されます。この操作は取り消せません。',
        openFolder: 'ファイルマネージャーで開く',
        workspaceUnavailable: 'ワークスペースのナビゲーションを利用できません',
        directoryUnavailable: 'セッションのワークスペースディレクトリを利用できません'
      },
      es: {
        deleteSession: 'Eliminar sesión permanentemente',
        deleteWarning: '¿Eliminar «{title}»? Se conservan los archivos del espacio de trabajo. No se puede deshacer.',
        openFolder: 'Abrir en el administrador de archivos',
        workspaceUnavailable: 'La navegación del espacio de trabajo no está disponible',
        directoryUnavailable: 'El directorio de la sesión no está disponible'
      },
      fr: {
        deleteSession: 'Supprimer définitivement la session',
        deleteWarning: 'Supprimer « {title} » ? Les fichiers de l’espace de travail sont conservés. Cette action est irréversible.',
        openFolder: 'Ouvrir dans le gestionnaire de fichiers',
        workspaceUnavailable: 'La navigation de l’espace de travail est indisponible',
        directoryUnavailable: 'Le dossier de la session est indisponible'
      },
      de: {
        deleteSession: 'Sitzung endgültig löschen',
        deleteWarning: '„{title}“ löschen? Die Arbeitsbereichsdateien bleiben erhalten. Dies kann nicht rückgängig gemacht werden.',
        openFolder: 'Im Dateimanager öffnen',
        workspaceUnavailable: 'Arbeitsbereichsnavigation ist nicht verfügbar',
        directoryUnavailable: 'Das Arbeitsbereichsverzeichnis der Sitzung ist nicht verfügbar'
      },
      ru: {
        deleteSession: 'Удалить сеанс навсегда',
        deleteWarning: 'Удалить «{title}»? Файлы рабочей области сохранятся. Это действие нельзя отменить.',
        openFolder: 'Открыть в файловом менеджере',
        workspaceUnavailable: 'Навигация по рабочей области недоступна',
        directoryUnavailable: 'Каталог рабочей области сеанса недоступен'
      },
      pt: {
        deleteSession: 'Excluir sessão permanentemente',
        deleteWarning: 'Excluir “{title}”? Os arquivos do espaço de trabalho serão mantidos. Não é possível desfazer.',
        openFolder: 'Abrir no gerenciador de arquivos',
        workspaceUnavailable: 'A navegação do espaço de trabalho está indisponível',
        directoryUnavailable: 'O diretório da sessão está indisponível'
      }
    }

    const REPAIR_NS = 'pengbao-desktop-repair'
    function DesktopUtilityActions({ t, wide }) {
      const [busy, setBusy] = React.useState(false)
      // Internal messages are translated at render time; external diagnostics
      // remain verbatim instead of becoming a stale translated state string.
      const [error, setError] = React.useState(null)
      const [connected, setConnected] = React.useState(false)
      const mounted = React.useRef(true)
      React.useEffect(() => {
        mounted.current = true
        const bridge = window.dshDesktop
        const unsubscribe = bridge?.onMobileStatus?.(status => {
          if (mounted.current) setConnected(status.connected === true)
        })
        void bridge?.getMobileStatus?.().then(status => {
          if (mounted.current) setConnected(status.connected === true)
        }).catch(() => { if (mounted.current) setError({ key: 'phoneFailed', source: 'phone' }) })
        return () => { mounted.current = false; unsubscribe?.() }
      }, [t])
      const bridge = window.dshDesktop
      if (!bridge) return null
      const open = async (operation, source) => {
        if (busy) return
        setBusy(true); setError(null)
        try {
          const result = await operation()
          if (mounted.current && result?.ok === false) {
            setError(typeof result.error === 'string' && result.error !== ''
              ? { diagnostic: result.error, source }
              : { key: 'failed', source })
          }
        } catch (reason) {
          if (mounted.current) setError({ diagnostic: reason instanceof Error ? reason.message : String(reason), source })
        } finally { if (mounted.current) setBusy(false) }
      }
      const icon = (kind) => React.createElement('svg', {
        width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true
      }, kind === 'phone'
        ? React.createElement(React.Fragment, null,
          React.createElement('rect', { x: 7, y: 2.75, width: 10, height: 18.5, rx: 2.25 }),
          React.createElement('path', { d: 'M10.2 5.5h3.6M10.5 18.35h3' }))
        : React.createElement('path', { d: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-7.91 7.91a2.12 2.12 0 0 1-3-3l7.91-7.91a6 6 0 0 1 7.94-7.94z' }))
      const message = error == null ? undefined : (error.key ? t(error.key) : error.diagnostic)
      const phoneShown = typeof bridge.openMobilePairing === 'function' && (wide || connected)
      // A collapsed rail is 36px wide. Keep the sentence off that column and on the
      // button that failed, when that button is still rendered.
      const narrowHint = (source, fallback) => {
        if (wide || error == null || error.source !== source) return fallback
        if (source === 'phone' && !phoneShown) return fallback
        return message || fallback
      }
      return React.createElement('div', {
        'data-pengbao-desktop-utilities': true, 'data-wide': wide, ...(wide && message ? { 'data-has-error': true } : {})
      },
        React.createElement('div', { 'data-pengbao-desktop-utility-actions': true },
          typeof bridge.openRepairAgent === 'function' && React.createElement(Tooltip, {
            label: narrowHint('repair', t(busy ? 'opening' : 'description')), side: 'top', align: 'end',
            portal: true, maxWidth: 280, delayMs: 0, focusDelayMs: 0
          }, React.createElement('button', {
            type: 'button', disabled: busy,
            'aria-label': t(busy ? 'opening' : 'open'), 'aria-description': t('description'), 'data-dsh-repair-entry': true,
            onClick: () => { void open(() => bridge.openRepairAgent(), 'repair') }
          }, icon('repair'))),
          phoneShown && React.createElement('button', {
            type: 'button', disabled: busy, title: narrowHint('phone', t(connected ? 'phoneManage' : 'phone')),
            'aria-label': t(connected ? 'phoneManage' : 'phone'), 'data-dsh-mobile-entry': true,
            onClick: () => { void open(() => bridge.openMobilePairing(), 'phone') }
          }, icon('phone'), connected && React.createElement('span', { 'data-connected': true, 'aria-hidden': true }))),
        wide && message && React.createElement('span', { role: 'alert', 'data-dsh-utility-error': true }, message))
    }

    // The session-scope slot supplies Harness's public editor actions. Capture the
    // revision before IPC so an async suggestion can never overwrite a user's edit.
    function RepairDraft({ session, input, inputActions }) {
      const currentInput = React.useRef(input)
      currentInput.current = input
      React.useEffect(() => {
        const bridge = window.dshDesktop
        if (typeof bridge?.getRepairDraft !== 'function') return
        let alive = true
        const span = inputActions.captureInsertion()
        const empty = input.draft === '' && input.attachmentIds.length === 0 && input.phase === 'plain'
        void bridge.getRepairDraft(session.sessionId).then(async draft => {
          if (!alive || typeof draft?.token !== 'string') return
          const current = currentInput.current
          if (empty && current.draft === '' && current.attachmentIds.length === 0 && current.phase === 'plain' && typeof draft.text === 'string' && draft.text) {
            if (inputActions.insertText(draft.text, span)) inputActions.persistDraft()
          }
          await bridge.acknowledgeRepairDraft(session.sessionId, draft.token)
        }).catch(error => { console.warn('[desktop-repair] draft initialization failed', error) })
        return () => { alive = false }
      }, [session.sessionId, inputActions])
      return null
    }
    const SHARE_DIALOG_TEXT = {
      zh: {
        publishTitle: '发布为网页', passwordTitle: '链接密码', optionalPassword: '密码（可选）',
        newPassword: '输入新密码', publish: '发布', setPassword: '设置密码', removePassword: '移除密码',
        cancel: '取消', hint: '访问者必须输入此密码才能查看分享链接。', linkPassword: '链接密码',
        share: '分享', done: '已复制链接', openLink: '打开已发布页面',
        shareFailedTitle: '分享失败',
        publishedTitle: '已发布为网页', passwordSetTitle: '链接密码已设置', passwordRemovedTitle: '链接密码已移除',
        shareLinkLabel: '分享链接', copyLink: '复制链接', close: '关闭',
        copyFailed: '未能自动复制，请选中链接后手动复制。',
        publishedNote: '任何拿到链接的人都可以打开此页面。',
        publishedPasswordNote: '访问者需要输入你设置的密码才能查看此页面。',
        passwordSetNote: '访问者需要使用新密码才能查看此页面；分享链接保持不变。',
        passwordRemovedNote: '访问者现在可以直接打开此页面；分享链接保持不变。'
      },
      en: {
        publishTitle: 'Publish as web page', passwordTitle: 'Link password', optionalPassword: 'Optional password',
        newPassword: 'Enter a new password', publish: 'Publish', setPassword: 'Set password',
        removePassword: 'Remove password', cancel: 'Cancel',
        hint: 'Visitors must enter this password to view the shared link.', linkPassword: 'Link password',
        share: 'Share', done: 'Link copied', openLink: 'Open published page',
        shareFailedTitle: 'Sharing failed',
        publishedTitle: 'Published as web page', passwordSetTitle: 'Link password set', passwordRemovedTitle: 'Link password removed',
        shareLinkLabel: 'Share link', copyLink: 'Copy link', close: 'Close',
        copyFailed: 'Could not copy automatically. Select the link and copy it manually.',
        publishedNote: 'Anyone with this link can open the page.',
        publishedPasswordNote: 'Visitors must enter the password you set to open this page.',
        passwordSetNote: 'Visitors must use the new password to open this page; the share link is unchanged.',
        passwordRemovedNote: 'Visitors can open this page directly now; the share link is unchanged.'
      }
    }

    async function copyShareText(text) {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
          await navigator.clipboard.writeText(text)
          return true
        }
      } catch {
        // Electron can reject clipboard writes when focus is in a preview frame;
        // fall through to the selection fallback below.
      }
      let area
      try {
        area = document.createElement('textarea')
        area.value = text
        area.setAttribute('readonly', '')
        Object.assign(area.style, { position: 'fixed', top: '-1000px', opacity: '0' })
        document.body.append(area)
        area.select?.()
        return typeof document.execCommand === 'function' && !!document.execCommand('copy')
      } catch {
        return false
      } finally {
        try { area?.remove?.() } catch {}
      }
    }

    let hostLocale
    function shareIsChinese() {
      const active = hostLocale?.getSnapshot?.().active
      if (typeof active === 'string') return /^zh/i.test(active)
      return document.documentElement.lang?.toLowerCase().startsWith('zh')
    }

    function ShareLockIcon() {
      return React.createElement('svg', {
        width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.65, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true
      },
        React.createElement('rect', { x: 4, y: 10, width: 16, height: 11, rx: 2 }),
        React.createElement('path', { d: 'M8 10V7a4 4 0 0 1 8 0v3' }))
    }

    function publishedShareStorageKey(path) {
      return `pb:desktop-published-html:${path}`
    }

    function readPublishedShare(path) {
      try {
        if (typeof localStorage === 'undefined') return null
        const raw = localStorage.getItem(publishedShareStorageKey(path))
        const value = raw ? JSON.parse(raw) : null
        return value && typeof value.url === 'string' && value.url ? value : null
      } catch { return null }
    }

    function writePublishedShare(path, value) {
      try {
        if (typeof localStorage === 'undefined') return
        localStorage.setItem(publishedShareStorageKey(path), JSON.stringify(value))
      } catch {}
    }

    function shareTokenFromUrl(url) {
      const match = typeof url === 'string' ? url.match(/\/p\/([a-f0-9]{16})(?:[/?#]|$)/) : null
      return match ? match[1] : null
    }

    // Matches the web publish dialog: optional password when publishing, and
    // set/remove password for an already-published page. Uses the shared dialog
    // styles so it follows the desktop theme.
    function openShareDialog({ zh, mode, hasPassword }) {
      const text = SHARE_DIALOG_TEXT[zh ? 'zh' : 'en']
      return new Promise(resolve => {
        const dialog = document.createElement('dialog')
        dialog.className = 'dsh-template-dialog dsh-share-dialog'
        dialog.setAttribute('aria-modal', 'true')

        const header = document.createElement('header')
        const title = document.createElement('h2')
        title.textContent = mode === 'publish' ? text.publishTitle : text.passwordTitle
        const closeButton = document.createElement('button')
        closeButton.type = 'button'
        closeButton.className = 'dsh-template-close'
        closeButton.setAttribute('aria-label', text.cancel)
        closeButton.textContent = '×'
        header.append(title, closeButton)

        const form = document.createElement('form')
        const label = document.createElement('label')
        label.textContent = mode === 'publish' ? text.optionalPassword : text.newPassword
        const input = document.createElement('input')
        input.type = 'password'
        input.placeholder = mode === 'publish' ? text.optionalPassword : text.newPassword
        input.autocomplete = 'new-password'
        label.append(input)
        form.append(label)

        const hint = document.createElement('p')
        hint.className = 'dsh-template-delete-copy'
        hint.textContent = text.hint
        form.append(hint)

        const footer = document.createElement('footer')
        const cancelButton = document.createElement('button')
        cancelButton.type = 'button'
        cancelButton.textContent = text.cancel
        footer.append(cancelButton)

        let removeButton = null
        if (mode === 'password' && hasPassword) {
          removeButton = document.createElement('button')
          removeButton.type = 'button'
          removeButton.textContent = text.removePassword
          footer.append(removeButton)
        }

        const confirmButton = document.createElement('button')
        confirmButton.type = 'submit'
        confirmButton.textContent = mode === 'publish' ? text.publish : text.setPassword
        if (mode !== 'publish') confirmButton.disabled = true
        footer.append(confirmButton)
        form.append(footer)
        dialog.append(header, form)

        let settled = false
        const finish = value => {
          if (settled) return
          settled = true
          try { dialog.close() } catch {}
          try { dialog.remove() } catch {}
          resolve(value)
        }
        const updateConfirm = () => {
          if (mode !== 'publish') confirmButton.disabled = input.value.trim() === ''
        }

        input.addEventListener('input', updateConfirm)
        cancelButton.addEventListener('click', () => finish(undefined))
        closeButton.addEventListener('click', () => finish(undefined))
        removeButton?.addEventListener('click', () => finish({ remove: true }))
        form.addEventListener('submit', event => {
          event.preventDefault()
          if (confirmButton.disabled) return
          finish({ password: input.value.trim() })
        })
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish(undefined) })

        document.body.append(dialog)
        dialog.showModal()
        input.focus?.()
      })
    }

    function openShareErrorDialog({ zh, message }) {
      const text = SHARE_DIALOG_TEXT[zh ? 'zh' : 'en']
      return new Promise(resolve => {
        const dialog = document.createElement('dialog')
        dialog.className = 'dsh-template-dialog dsh-share-dialog dsh-share-link-dialog'
        dialog.setAttribute('aria-modal', 'true')
        const header = document.createElement('header')
        const heading = document.createElement('h2')
        heading.textContent = text.shareFailedTitle
        const closeButton = document.createElement('button')
        closeButton.type = 'button'
        closeButton.className = 'dsh-template-close'
        closeButton.setAttribute('aria-label', text.close)
        closeButton.textContent = '×'
        header.append(heading, closeButton)
        const body = document.createElement('p')
        body.className = 'dsh-template-delete-copy'
        body.setAttribute('role', 'alert')
        body.textContent = typeof message === 'string' && message ? message : text.copyFailed
        const footer = document.createElement('footer')
        const closeAction = document.createElement('button')
        closeAction.type = 'button'
        closeAction.textContent = text.close
        footer.append(closeAction)
        dialog.append(header, body, footer)
        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          try { dialog.close() } catch {}
          try { dialog.remove() } catch {}
          resolve()
        }
        closeButton.addEventListener('click', finish)
        closeAction.addEventListener('click', finish)
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish() })
        document.body.append(dialog)
        dialog.showModal()
      })
    }

    function openShareLinkDialog({ zh, url, title, note, copied }) {
      const text = SHARE_DIALOG_TEXT[zh ? 'zh' : 'en']
      return new Promise(resolve => {
        const dialog = document.createElement('dialog')
        dialog.className = 'dsh-template-dialog dsh-share-dialog dsh-share-link-dialog'
        dialog.setAttribute('aria-modal', 'true')

        const header = document.createElement('header')
        const heading = document.createElement('h2')
        heading.textContent = title || text.shareLinkLabel
        const closeButton = document.createElement('button')
        closeButton.type = 'button'
        closeButton.className = 'dsh-template-close'
        closeButton.setAttribute('aria-label', text.close)
        closeButton.textContent = '×'
        header.append(heading, closeButton)

        const form = document.createElement('form')
        const label = document.createElement('label')
        label.textContent = text.shareLinkLabel
        const input = document.createElement('input')
        input.type = 'text'
        input.readOnly = true
        input.spellcheck = false
        input.value = url
        input.addEventListener('focus', () => input.select?.())
        label.append(input)
        form.append(label)

        const noteNode = document.createElement('p')
        noteNode.className = 'dsh-template-delete-copy'
        noteNode.textContent = note || ''
        const status = document.createElement('p')
        status.className = 'dsh-template-delete-copy dsh-share-copy-status'
        status.setAttribute('role', 'status')
        status.setAttribute('aria-live', 'polite')
        status.textContent = copied ? text.done : text.copyFailed

        const footer = document.createElement('footer')
        const closeAction = document.createElement('button')
        closeAction.type = 'button'
        closeAction.textContent = text.close
        const openButton = document.createElement('button')
        openButton.type = 'button'
        openButton.textContent = text.openLink
        const copyButton = document.createElement('button')
        copyButton.type = 'button'
        copyButton.textContent = copied ? text.done : text.copyLink
        footer.append(closeAction, openButton, copyButton)
        form.append(noteNode, status, footer)
        dialog.append(header, form)

        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          try { dialog.close() } catch {}
          try { dialog.remove() } catch {}
          resolve()
        }
        closeButton.addEventListener('click', finish)
        closeAction.addEventListener('click', finish)
        form.addEventListener('submit', event => { event.preventDefault(); finish() })
        dialog.addEventListener('cancel', event => { event.preventDefault(); finish() })
        copyButton.addEventListener('click', () => {
          void copyShareText(url).then(ok => {
            copyButton.textContent = ok ? text.done : text.copyLink
            status.textContent = ok ? text.done : text.copyFailed
          })
        })
        openButton.addEventListener('click', () => {
          window.open(url, '_blank', 'noopener,noreferrer')
        })

        document.body.append(dialog)
        dialog.showModal()
        input.focus?.()
        input.select?.()
      })
    }

    function publishWorkspaceHtml(remote, sessionId, path, password) {
      return window.dshDesktop.publishHtmlWorkspace(path, async (target, baseFile) => {
        // The current workspaceFiles schema accepts only baseFile/range; an
        // unknown confinement flag is rejected before any read occurs.
        const result = await remote.workspaceFiles.readBytes(sessionId, target, baseFile ? { baseFile } : {})
        if (!result.ok || !result.value.eof || result.value.offset !== 0) throw new Error('Could not read the workspace file')
        return { absolutePath: result.value.absolutePath, data: new Uint8Array(result.value.data) }
      }, typeof password === 'string' && password ? password : undefined)
    }

    function PublishHtmlAction({ absolutePath, publish, setPassword }) {
      const zh = shareIsChinese()
      const text = SHARE_DIALOG_TEXT[zh ? 'zh' : 'en']
      const stored = readPublishedShare(absolutePath)
      const [busy, setBusy] = React.useState(false)
      const [url, setUrl] = React.useState(stored?.url ?? '')
      const [hasPassword, setHasPassword] = React.useState(!!stored?.has_password)
      const [error, setError] = React.useState('')

      if (!absolutePath || !/\.html?$/i.test(absolutePath) || typeof window.dshDesktop?.publishHtmlWorkspace !== 'function' || !publish) return null

      const publishWithPassword = async password => {
        setBusy(true)
        setError('')
        try {
          const result = await publish(absolutePath, password)
          const next = {
            url: result.url,
            has_password: typeof result?.has_password === 'boolean' ? result.has_password : typeof password === 'string' && password.length > 0
          }
          setUrl(next.url)
          setHasPassword(next.has_password)
          writePublishedShare(absolutePath, next)
          const copied = await copyShareText(next.url)
          void openShareLinkDialog({
            zh, url: next.url, title: text.publishedTitle,
            note: next.has_password ? text.publishedPasswordNote : text.publishedNote,
            copied
          })
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : String(reason)
          setError(message)
          void openShareErrorDialog({ zh, message })
        } finally {
          setBusy(false)
        }
      }

      const updatePassword = async password => {
        const token = shareTokenFromUrl(url)
        if (!token || typeof setPassword !== 'function') return
        setBusy(true)
        setError('')
        try {
          const result = await setPassword(token, password)
          const nextHasPassword = typeof result?.has_password === 'boolean' ? result.has_password : password !== null
          setHasPassword(nextHasPassword)
          writePublishedShare(absolutePath, { url, has_password: nextHasPassword })
          const copied = await copyShareText(url)
          void openShareLinkDialog({
            zh, url, title: password === null ? text.passwordRemovedTitle : text.passwordSetTitle,
            note: password === null ? text.passwordRemovedNote : text.passwordSetNote,
            copied
          })
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : String(reason)
          setError(message)
          void openShareErrorDialog({ zh, message })
        } finally {
          setBusy(false)
        }
      }

      const onShareClick = () => {
        if (busy) return
        if (url) {
          void copyShareText(url).then(copied => openShareLinkDialog({
            zh, url, title: text.shareLinkLabel,
            note: hasPassword ? text.publishedPasswordNote : text.publishedNote,
            copied
          }))
          return
        }
        void openShareDialog({ zh, mode: 'publish', hasPassword: false }).then(choice => {
          if (!choice) return undefined
          return publishWithPassword(choice.password)
        })
      }

      const onPasswordClick = () => {
        if (busy || !url) return
        void openShareDialog({ zh, mode: 'password', hasPassword }).then(choice => {
          if (!choice) return undefined
          return updatePassword(choice.remove ? null : choice.password)
        })
      }

      return React.createElement(React.Fragment, null,
        React.createElement('button', {
          type: 'button',
          className: 'dshDesktopShareHtml',
          title: url ? text.shareLinkLabel : text.share,
          'aria-label': url ? text.shareLinkLabel : text.share,
          disabled: busy,
          onClick: onShareClick
        }, url ? React.createElement(IconCheckOutlineRegular, {}) : React.createElement(IconShareOutlineRegular, {})),
        url && React.createElement('button', {
          type: 'button',
          className: 'dshDesktopShareHtml dshDesktopShareLock',
          title: hasPassword ? `${text.linkPassword} (${zh ? '已设置' : 'set'})` : text.linkPassword,
          'aria-label': text.linkPassword,
          disabled: busy,
          onClick: onPasswordClick
        }, React.createElement(ShareLockIcon)),
        error && React.createElement('span', { role: 'alert', className: 'dshDesktopShareError' }, error))
    }

    function PublishHtmlActionSlot(props) {
      return React.createElement(PublishHtmlAction, props)
    }

    const SHARE_MEDIA_TYPES = {
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
      '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm'
    }

    function installShareFileMenu(ctx) {
      if (typeof ctx.inject !== 'function') return
      ctx.inject(['contextMenus', 'remote', 'remote.workspaceFiles'], child => {
        const zh = () => shareIsChinese()
        child.effect(() => child.contextMenus.register({
          id: 'desktop-share-html', target: 'file', order: 150,
          resolve: target => {
            const { sessionId, path } = target ?? {}
            if (typeof path !== 'string' || !/\.html?$/i.test(path)) return []
            if (typeof window.dshDesktop?.publishHtmlWorkspace !== 'function' || typeof sessionId !== 'string') return []
            return [{
              id: 'shareHtml',
              label: zh() ? '分享为公开链接' : 'Share as public link',
              failureLabel: zh() ? '分享失败' : 'Sharing failed',
              run: async () => {
                const choice = await openShareDialog({ zh: zh(), mode: 'publish', hasPassword: false })
                if (!choice) return
                const published = await publishWorkspaceHtml(child.remote, sessionId, path, choice.password)
                const hasPassword = typeof published?.has_password === 'boolean' ? published.has_password : typeof choice.password === 'string' && choice.password.length > 0
                writePublishedShare(path, { url: published.url, has_password: hasPassword })
                const copied = await copyShareText(published.url)
                child.contextMenus.notify(copied
                  ? (zh() ? '公开链接已复制' : 'Public link copied')
                  : (zh() ? '页面已发布，请手动复制链接' : 'Published. Copy the link to share.'), true)
                void openShareLinkDialog({
                  zh: zh(), url: published.url, title: SHARE_DIALOG_TEXT[zh() ? 'zh' : 'en'].publishedTitle,
                  note: hasPassword ? SHARE_DIALOG_TEXT[zh() ? 'zh' : 'en'].publishedPasswordNote : SHARE_DIALOG_TEXT[zh() ? 'zh' : 'en'].publishedNote,
                  copied
                })
              }
            }]
          }
        }), 'desktop: share HTML file')
      })
    }

    function applyRepair(ctx) {
      ctx.effect(() => ctx.locale.register(REPAIR_NS, {
        zh: { open: '进入维修模式', description: '维修 Agent：协助排查和修复问题。点击进入修复模式，描述问题后发送。', opening: '正在打开维修…', failed: '无法打开维修会话，请重试', phone: '连接手机', phoneManage: '管理手机连接', phoneFailed: '无法读取手机连接状态' },
        en: { open: 'Enter repair mode', description: 'Repair Agent helps diagnose and resolve problems. Click to enter repair mode, describe the issue, and send when ready.', opening: 'Opening repair…', failed: 'Could not open repair. Please retry.', phone: 'Connect phone', phoneManage: 'Manage phone connection', phoneFailed: 'Could not read phone connection status.' },
        ja: {"open": "修復モードに入る", "description": "修復 Agent が問題の診断と解決を支援します。修復モードに入り、問題を説明して送信してください。", "opening": "修復を開いています…", "failed": "修復を開けません。もう一度お試しください。", "phone": "スマートフォンを接続", "phoneManage": "スマートフォン接続を管理", "phoneFailed": "接続状態を取得できません。"},
        es: {"open": "Entrar en modo de reparación", "description": "El agente de reparación ayuda a diagnosticar y resolver problemas. Entre, describa el problema y envíelo cuando esté listo.", "opening": "Abriendo reparación…", "failed": "No se pudo abrir la reparación. Inténtelo de nuevo.", "phone": "Conectar teléfono", "phoneManage": "Administrar conexión del teléfono", "phoneFailed": "No se pudo consultar el estado de conexión."},
        fr: {"open": "Passer en mode réparation", "description": "L’agent de réparation aide à diagnostiquer et résoudre les problèmes. Entrez, décrivez le problème et envoyez-le.", "opening": "Ouverture de la réparation…", "failed": "Impossible d’ouvrir la réparation. Réessayez.", "phone": "Connecter un téléphone", "phoneManage": "Gérer la connexion du téléphone", "phoneFailed": "Impossible de lire l’état de connexion."},
        de: {"open": "Reparaturmodus öffnen", "description": "Der Reparatur-Agent hilft bei Diagnose und Fehlerbehebung. Öffnen Sie den Modus, beschreiben Sie das Problem und senden Sie es ab.", "opening": "Reparatur wird geöffnet…", "failed": "Reparatur konnte nicht geöffnet werden. Bitte erneut versuchen.", "phone": "Telefon verbinden", "phoneManage": "Telefonverbindung verwalten", "phoneFailed": "Verbindungsstatus konnte nicht gelesen werden."},
        ru: {"open": "Открыть режим восстановления", "description": "Агент восстановления помогает выявлять и устранять проблемы. Откройте режим, опишите проблему и отправьте сообщение.", "opening": "Открытие восстановления…", "failed": "Не удалось открыть восстановление. Повторите попытку.", "phone": "Подключить телефон", "phoneManage": "Управлять подключением телефона", "phoneFailed": "Не удалось получить состояние подключения."},
        pt: {"open": "Entrar no modo de reparo", "description": "O agente de reparo ajuda a diagnosticar e resolver problemas. Entre no modo, descreva o problema e envie quando estiver pronto.", "opening": "Abrindo reparo…", "failed": "Não foi possível abrir o reparo. Tente novamente.", "phone": "Conectar telefone", "phoneManage": "Gerenciar conexão do telefone", "phoneFailed": "Não foi possível consultar o estado da conexão."}
      }))
      const bridge = window.dshDesktop
      if (typeof bridge?.getRepairDraft === 'function') ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({ name: 'conversation.input.dock', id: 'desktop-repair-draft' }, RepairDraft))
      if (typeof bridge?.openRepairAgent === 'function' || typeof bridge?.openMobilePairing === 'function') ctx.slots.inject('settings.launcher.action', () => ctx.slots.register({ name: 'settings.launcher.action', id: 'desktop-utilities', locale: REPAIR_NS, inject: () => ({ t: ctx.locale.bind(REPAIR_NS) }) }, DesktopUtilityActions))
    }

    // Ordinary http(s) clicks inside a conversation follow Settings → General → link opening.
    // Links outside that conversation, modifier clicks, the middle button, and explicit window.open stay with the browser.
    function readHttpLink(value, baseHref) {
      if (typeof value !== 'string' || value === '') return undefined
      try {
        const url = new URL(value, baseHref)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
        if (url.username !== '' || url.password !== '') return undefined
        return url.href
      } catch {
        return undefined
      }
    }

    function configuredLinkDestination(linkOpening, browserAvailable) {
      const opening = linkOpening === 'new-tab' ? 'new-tab' : 'sidebar'
      return opening === 'sidebar' && browserAvailable ? 'sidebar' : 'external'
    }

    function linkClickFollowsSetting(event, baseHref) {
      if (event.defaultPrevented || event.button !== 0) return undefined
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined
      const target = event.target
      const anchor = target !== null && typeof target === 'object' && typeof target.closest === 'function'
        ? target.closest('a[href]')
        : undefined
      if (anchor === undefined || anchor === null || anchor.hasAttribute('download')) return undefined
      return readHttpLink(anchor.getAttribute('href'), baseHref)
    }

    function conversationSessionId(event) {
      const target = event.target
      const root = target !== null && typeof target === 'object' && typeof target.closest === 'function'
        ? target.closest('[data-conversation-session]')
        : undefined
      if (root === undefined || root === null || typeof root.getAttribute !== 'function') return undefined
      const sessionId = root.getAttribute('data-conversation-session')
      return typeof sessionId === 'string' && sessionId !== '' ? sessionId : undefined
    }

    function installConfiguredLinkClicks(ctx) {
      const forms = ctx.configForms
      const sidebar = ctx.sidebarRight
      const tabs = ctx.sidebarRightTabs
      if (forms === undefined || typeof forms.get !== 'function'
        || sidebar === undefined || typeof sidebar.openTabIn !== 'function'
        || tabs === undefined || typeof tabs.get !== 'function') return
      const settings = forms.get('ui-chat')
      if (settings === undefined || typeof settings.getSnapshot !== 'function') return
      ctx.effect(() => {
        if (typeof window.addEventListener !== 'function') return
        // Capture runs before a tool-row link stops the bubble, so search and fetch
        // links use the same setting as markdown. Stopping the event keeps chat
        // from opening the same address again and keeps the row from toggling.
        const onClick = (event) => {
          const url = linkClickFollowsSetting(event, window.location.href)
          if (url === undefined) return
          const sessionId = conversationSessionId(event)
          if (sessionId === undefined) return
          const linkOpening = settings.getSnapshot()?.value?.linkOpening
          const destination = configuredLinkDestination(linkOpening, tabs.get('browser') !== undefined)
          event.preventDefault()
          event.stopPropagation()
          if (destination === 'sidebar') {
            sidebar.openTabIn(sessionId, 'browser', { params: { url }, revealIfOpened: false })
            return
          }
          window.open(url, '_blank', 'noopener,noreferrer')
        }
        window.addEventListener('click', onClick, true)
        return () => window.removeEventListener('click', onClick, true)
      })
    }

    const CLIENT_PLUGIN_FAILURES_NS = 'pengbao-desktop-plugin-failures'
    const clientPluginFailureMessages = {
      zh: {
        title: '部分插件未能加载',
        description: '以下插件已隔离，其他功能仍可正常使用。可在安全模式或插件管理中停用该插件，然后重新加载页面。',
        close: '关闭',
        reload: '重新加载页面'
      },
      en: {
        title: 'Some plugins failed to load',
        description: 'These plugins were isolated and everything else still works. Disable the plugin in Safe Mode or Plugin Manager, then reload the page.',
        close: 'Close',
        reload: 'Reload page'
      },
      ja: {
        title: '一部のプラグインを読み込めませんでした',
        description: 'これらのプラグインは隔離され、その他の機能は引き続き動作します。セーフモードまたはプラグインマネージャーでプラグインを無効にしてから、ページを再読み込みしてください。',
        close: '閉じる',
        reload: 'ページを再読み込み'
      },
      es: {
        title: 'Algunos plugins no se pudieron cargar',
        description: 'Estos plugins se aislaron y todo lo demás sigue funcionando. Desactiva el plugin en Modo seguro o en el Administrador de plugins y luego recarga la página.',
        close: 'Cerrar',
        reload: 'Recargar página'
      },
      fr: {
        title: 'Certains plugins n’ont pas pu être chargés',
        description: 'Ces plugins ont été isolés et tout le reste fonctionne. Désactivez le plugin en Mode sans échec ou dans le Gestionnaire de plugins, puis rechargez la page.',
        close: 'Fermer',
        reload: 'Recharger la page'
      },
      de: {
        title: 'Einige Plugins konnten nicht geladen werden',
        description: 'Diese Plugins wurden isoliert und alles andere funktioniert weiterhin. Deaktiviere das Plugin im abgesicherten Modus oder Plugin-Manager und lade die Seite dann neu.',
        close: 'Schließen',
        reload: 'Seite neu laden'
      },
      ru: {
        title: 'Некоторые плагины не удалось загрузить',
        description: 'Эти плагины изолированы, остальные функции продолжают работать. Отключите плагин в безопасном режиме или в менеджере плагинов, затем перезагрузите страницу.',
        close: 'Закрыть',
        reload: 'Перезагрузить страницу'
      },
      pt: {
        title: 'Alguns plugins não puderam ser carregados',
        description: 'Esses plugins foram isolados e todo o resto continua funcionando. Desative o plugin no Modo de Segurança ou no Gerenciador de Plugins e recarregue a página.',
        close: 'Fechar',
        reload: 'Recarregar página'
      }
    }
    function ClientPluginFailureNotice({ state, t }) {
      const [snapshot, setSnapshot] = React.useState(() => state.getSnapshot())
      const [dismissed, setDismissed] = React.useState(false)
      React.useEffect(() => {
        const update = () => setSnapshot(state.getSnapshot())
        update()
        return state.subscribe?.(update)
      }, [state])
      const failures = Array.isArray(snapshot?.failures) ? snapshot.failures : []
      if (dismissed || failures.length === 0) return null
      const shown = failures.slice(0, 5)
      return React.createElement('div', {
        role: 'alert',
        className: 'dsh-client-plugin-failures',
        'data-dsh-client-plugin-failures': ''
      },
        React.createElement('strong', null, t('title')),
        React.createElement('ul', null,
          ...shown.map((failure, index) => React.createElement('li', { key: `${failure.id}:${index}` },
            `${String(failure.id)}: ${String(failure.message ?? '').slice(0, 300)}`))),
        failures.length > shown.length && React.createElement('p', null, `+${failures.length - shown.length}`),
        React.createElement('p', null, t('description')),
        React.createElement('div', { className: 'dsh-client-plugin-failures-actions' },
          React.createElement('button', { type: 'button', onClick: () => setDismissed(true) }, t('close')),
          typeof window !== 'undefined' && typeof window.location?.reload === 'function'
            ? React.createElement('button', { type: 'button', onClick: () => window.location.reload() }, t('reload'))
            : null))
    }
    function registerClientPluginFailureNotice(ctx, t) {
      const modules = typeof ctx.get === 'function' ? ctx.get('modules') : undefined
      const state = modules?.entries?.state
      if (state === undefined || typeof state.getSnapshot !== 'function' || typeof state.subscribe !== 'function') return
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register({
          name: 'shell.overlay',
          id: 'desktop-client-plugin-failures',
          order: 30
        }, (props) => ClientPluginFailureNotice({ ...props, state, t })))
    }

    const inject = ['locale', 'slots', 'remote', 'remote.session', 'remote.workspaceFiles', 'sessions', 'uiWorkspace', 'configForms', 'sidebarRight', 'sidebarRightTabs', 'theme']
    function apply(ctx) {
      hostLocale = ctx.locale
      // Shared page surfaces: keep the built-in light palette and lift dark greys together.
      ctx.effect(() => ctx.theme.overrideTokens('pengbao-desktop-client-ui', {
        '--dsw-alias-bg-base': { light: 'var(--dsw-static-neutral-bluish-00)', dark: 'var(--dsw-static-neutral-bluish-900)' },
        '--dsw-alias-bg-document-preview': { light: 'var(--dsw-static-neutral-bluish-100)', dark: 'var(--dsw-static-neutral-bluish-900)' },
        '--dsw-alias-bg-layer-1': { light: 'var(--dsw-static-neutral-bluish-00)', dark: 'color-mix(in srgb, var(--dsw-static-neutral-bluish-875), white 2%)' },
        '--dsw-alias-bg-layer-2': { light: 'var(--dsw-static-neutral-bluish-00)', dark: 'color-mix(in srgb, var(--dsw-static-neutral-bluish-850), white 2%)' }
      }))
      installConfiguredLinkClicks(ctx)
      applyRepair(ctx)
      ctx.effect(() => ctx.locale.register(ACTIONS_NS, actionMessages))
      ctx.effect(() => ctx.locale.register(CLIENT_PLUGIN_FAILURES_NS, clientPluginFailureMessages))
      registerClientPluginFailureNotice(ctx, ctx.locale.bind(CLIENT_PLUGIN_FAILURES_NS))
      installShareFileMenu(ctx)
      const actionText = ctx.locale.bind(ACTIONS_NS)
      ctx.effect(() => {
        const id = 'pengbao-desktop-preset-toolbar-style'
        if (document.getElementById(id)) return
        const style = document.createElement('style')
        style.id = id
        style.textContent = `${templateControlsCss}
          /* A 20% coat of the current tint leaves 80% of the original backdrop visible. */
          @media not (prefers-reduced-transparency: reduce) {
            html[data-platform="darwin"]:not([data-fullscreen]) div:not([data-shortcut-modal]):has(> [data-window-drag] [data-sidebar-toggle]) {
              /* Neutralize the background only; preserve the colors of icons and badges. */
              backdrop-filter: grayscale(100%) brightness(1.08);
              background-color: oklch(from var(--dsw-specific-sidebar-tint) calc(l + (1 - l) * 0.2) 0 0 / 0.2);
            }
          }
          [data-dsh-sidebar-brand-identity] { display:none !important; }
          /* Match the menu tint over an opaque base so scrolling rows cannot show through. */
          [data-menu-material="translucent"] > [id$="-models"] > [data-menu-group] > [data-menu-group-heading][data-stuck] {
            background: linear-gradient(var(--dsw-menu-surface-fill), var(--dsw-menu-surface-fill)),
              var(--dsw-alias-bg-base);
          }
          /* Third-party plugins (dshmarket, dsh-better-sidebar) draw custom icons via ::before on settings nav rows
             and expect the fallback gear to disappear. rc.4's official sidebar no longer uses a navIcon class;
             keep both the old span wrapper and a direct svg so either structure stays hidden. */
          [data-dsh-market-nav-icon] span[class*="navIcon"],
          [data-dsh-market-nav-icon] svg,
          [data-dsh-better-sidebar-settings-nav] span[class*="navIcon"],
          [data-dsh-better-sidebar-settings-nav] svg { display:none !important; }
          :root { --dsh-page-title-top-spacing:56px; }
          /* Utilities own their button layout; leave other contributions unconstrained. */
          [data-pengbao-desktop-utilities] {
            display:flex; align-items:center; flex-wrap:wrap; gap:4px; padding:4px;
            flex:none; min-width:0; max-width:100%;
          }
          [data-pengbao-desktop-utilities][data-wide="false"] { flex-direction:column; align-items:center; padding-inline:0; }
          [data-pengbao-desktop-utilities] button {
            box-sizing:border-box; appearance:none; -webkit-appearance:none;
            display:inline-flex; align-items:center; justify-content:center; flex:none;
            width:32px; height:32px; padding:0; border:0; border-radius:8px;
            background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; cursor:pointer;
          }
          [data-pengbao-desktop-utilities] button:hover:not(:disabled) {
            background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary);
          }
          [data-pengbao-desktop-utilities] button:focus-visible {
            outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:2px;
          }
          [data-pengbao-desktop-utilities] button:disabled { opacity:.5; cursor:wait; }
          [data-pengbao-desktop-utility-actions] { display:flex; align-items:center; gap:4px; flex:none; }
          [data-pengbao-desktop-utilities][data-wide="false"] [data-pengbao-desktop-utility-actions] { flex-direction:column; }
          [data-pengbao-desktop-utilities][data-wide="true"][data-has-error] {
            flex-direction:column; align-items:flex-end;
          }
          [data-dsh-utility-error] {
            min-width:0; max-width:11rem; overflow-wrap:anywhere; font-size:12px; line-height:1.4;
            color:var(--dsw-alias-label-primary);
          }
          /* Top-level page titles align with the sidebar brand row. Keep
             conversation chrome and detail/dialog headers in their own layout. */
          [data-plugin-panel] > header[data-window-drag] {
            padding-top:var(--dsh-page-title-top-spacing);
          }
          [data-dsh-preset-heading] { display:flex; align-items:center; flex-wrap:wrap; gap:12px 16px; }
          [data-dsh-preset-heading] h2 { margin:0; }
          [data-dsh-preset-actions] { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-left:auto; }
          [data-dsh-preset-actions] button { white-space:nowrap; }
          [data-dsh-preset-search] { margin-bottom:16px; }
          [data-dsh-preset-search] input[type=search] {
            box-sizing:border-box; width:100%; min-width:0; height:36px;
            border:1px solid var(--dsw-alias-border-l2); border-radius:10px;
            background:var(--dsw-alias-bg-module-platform); color:var(--dsw-alias-label-primary);
            padding:0 12px; font:inherit; font-size:13px;
          }
          [data-dsh-preset-search] input[type=search]::placeholder { color:var(--dsw-alias-label-caption); }
                    .dshDesktopShareHtml {
            appearance:none; -webkit-appearance:none; box-sizing:border-box;
            display:inline-flex; align-items:center; justify-content:center; flex:none;
            width:28px; height:28px; padding:0; border:0; border-radius:6px;
            background:transparent; color:var(--dsw-alias-label-secondary); cursor:pointer; font:inherit;
          }
          .dshDesktopShareHtml:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); color:var(--dsw-alias-label-primary); }
          .dshDesktopShareHtml:disabled { opacity:.5; cursor:wait; }
          .dshDesktopShareHtml:focus-visible { outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:2px; }
          .dshDesktopShareHtml svg { width:16px; height:16px; }
          .dshDesktopShareError { position:absolute; right:0; top:100%; max-width:280px; padding:6px 10px; border-radius:8px; background:var(--dsw-alias-toast-bg); color:var(--dsw-alias-toast-label); font-size:12px; z-index:5; }
          .dshDesktopShareLock { margin-left:4px; }
          .dsh-share-dialog { width:min(420px,calc(100vw - 40px)); }
          .dsh-share-link-dialog { width:min(520px,calc(100vw - 40px)); }
          .dsh-share-link-dialog footer { flex-wrap:wrap; }
          .dsh-share-link-dialog input { cursor:text; }
[data-dsh-preset-search] input[type=search]:focus-visible {
            outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:2px;
            background:var(--dsw-alias-bg-base);
          }
          /* Light tooltips follow the page surface. :not() beats the theme's light
             body rule without depending on stylesheet order, and does not match the
             dark attribute. The bubble has no edge of its own, so a white fill needs
             a border and shadow on the light canvas. Workbench hints omit data-side. */
          body:not([data-ds-dark-theme]) {
            --dsw-alias-tooltip-bg: var(--dsw-static-neutral-bluish-00);
            --dsw-alias-tooltip-label: var(--dsw-alias-label-primary);
            --dsw-alias-tooltip-key-bg: color-mix(in srgb, var(--dsw-alias-tooltip-bg), black 8%);
          }
          body:not([data-ds-dark-theme]) [role="tooltip"][data-side] {
            border: 1px solid var(--dsw-alias-border-l2);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
          }
        `
        document.head.appendChild(style)
        return () => style.remove()
      })
      ctx.slots.inject('sidebar.brand.mark', () =>
        ctx.slots.inject('sidebar.brand.name', () =>
          ctx.slots.inject('conversation.hero.brand.mark', function* () {
            yield ctx.slots.register({ name: 'sidebar.brand.mark' }, () => React.createElement(DesktopBrandMark))
            yield ctx.slots.register({ name: 'sidebar.brand.name' }, DesktopBrandName)
            yield ctx.slots.register(
              { name: 'conversation.hero.brand.mark' },
              ConversationBrandMark
            )
          })
        )
      )
      ctx.slots.inject('sidebar.right.tab.document.actions', () =>
        ctx.slots.register({
          name: 'sidebar.right.tab.document.actions',
          id: 'desktop-publish-html-preview',
          inject: sessionId => ({
            publish: (path, password) => publishWorkspaceHtml(ctx.remote, sessionId, path, password),
            setPassword: (token, password) => window.dshDesktop.setPublishedPassword(token, password)
          })
        }, PublishHtmlActionSlot)
      )
      ctx.slots.inject('sidebar.workspaces.session.menu.item', () =>
        ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'desktop-delete-session', locale: ACTIONS_NS,
          order: 900,
          inject: () => ({
            t: actionText,
            deleteSession: (sessionId) => {
              const workspace = ctx.get('uiWorkspace')
              if (!workspace) throw new Error(actionText('workspaceUnavailable'))
              return workspace.deleteSession(sessionId)
            }
          })
        }, DeleteSessionMenuItem)
      )
      ctx.slots.inject('sidebar.workspaces.session.menu.item', () =>
        ctx.slots.register({
          name: 'sidebar.workspaces.session.menu.item',
          id: 'desktop-open-session-folder', locale: ACTIONS_NS,
          order: 800,
          inject: () => ({
            t: actionText,
            openInFinder: (sessionId) => {
              const cwd = ctx.get('sessions').list.getSnapshot().byId[sessionId]?.cwd
              if (!cwd) throw new Error(actionText('directoryUnavailable'))
              return window.dshDesktop.openInFinder(cwd)
            }
          })
        }, OpenSessionFolderMenuItem)
      )
    }

    exports.TemplateLibraryControls = TemplateLibraryControls
    exports.apply = apply
    exports.inject = inject
    exports.readHttpLink = readHttpLink
    exports.configuredLinkDestination = configuredLinkDestination
    exports.linkClickFollowsSetting = linkClickFollowsSetting
    exports.conversationSessionId = conversationSessionId
    return module.exports
  }
})
