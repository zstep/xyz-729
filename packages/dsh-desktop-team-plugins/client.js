window.__ModuleLoader__.load({
  id: 'dsh-desktop-team-plugins',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const team = {
      zh: {
        team: '团队', title: '团队插件', subtitle: '鹏宝团队共享的插件', refresh: '刷新', publish: '发布插件', search: '搜索插件名称、包名或作者', all: '全部',
        install: '安装', update: '更新', installed: '已安装', uninstall: '卸载', publishAction: '发布', published: '已发布',
        loading: '正在读取团队插件…', empty: '还没有团队插件', error: '团队插件市场暂时无法读取', retry: '重试', stale: '当前显示的是上次成功读取的目录。',
        confirmInstall: '更新会替换已安装的同名插件，是否继续？', restart: '安装完成，重启 DSH 后生效。', sharedSuccess: '已发布到团队插件市场',
        visibilityPublic: '公开', visibilityPrivate: '仅自己', visibilitySelected: '指定范围', visibilityEveryone: '全部同事', visibilityGroups: '指定群组', visibilityOnlyMe: '仅自己可见',
        shareTitle: '发布插件到团队插件市场', plugin: '选择插件', name: '插件名称', descZh: '中文简介', descEn: '英文简介（可选）', category: '分类', license: '授权', visibility: '可见范围',
        users: '指定人', teams: '指定团队', groups: '指定群组', searchUsers: '搜索同事姓名或邮箱', add: '添加', noInstalled: '没有可发布的已安装插件。',
        loadingGroups: '正在加载可授权范围…', needSelection: '请至少选择一位同事、一个团队或一个群组。', busy: '正在发布…', confirmPublish: '确认发布', close: '关闭', cancel: '取消',
        legacyHint: '服务端暂不支持指定人与团队权限，请更新服务端后使用。', failed: '操作未完成，请重试。', nameRequired: '请填写插件名称与简介。', writeReview: '你的组织不要求审核；发布后同事按可见范围即可安装。'
      },
      en: {
        team: 'Team', title: 'Team Plugins', subtitle: 'Plugins shared by Pengbao teams', refresh: 'Refresh', publish: 'Publish plugin', search: 'Search plugin name, package or author', all: 'All',
        install: 'Install', update: 'Update', installed: 'Installed', uninstall: 'Uninstall', publishAction: 'Publish', published: 'Published',
        loading: 'Loading team plugins…', empty: 'No team plugins yet', error: 'Team plugin market is temporarily unavailable', retry: 'Retry', stale: 'Showing the last successfully loaded catalog.',
        confirmInstall: 'Updating replaces the installed plugin with the same package name. Continue?', restart: 'Installed. Restart DSH to apply.', sharedSuccess: 'Published to the team plugin market',
        visibilityPublic: 'Public', visibilityPrivate: 'Only me', visibilitySelected: 'Selected people and teams', visibilityEveryone: 'All colleagues', visibilityGroups: 'Specific groups', visibilityOnlyMe: 'Only me',
        shareTitle: 'Publish plugin to the team plugin market', plugin: 'Plugin', name: 'Plugin name', descZh: 'Chinese description', descEn: 'English description (optional)', category: 'Category', license: 'License', visibility: 'Visibility',
        users: 'People', teams: 'Teams', groups: 'Groups', searchUsers: 'Search colleagues by name or email', add: 'Add', noInstalled: 'No installed plugin can be published.',
        loadingGroups: 'Loading available access…', needSelection: 'Select at least one person, team or group.', busy: 'Publishing…', confirmPublish: 'Publish', close: 'Close', cancel: 'Cancel',
        legacyHint: 'The server does not support people/team visibility yet. Update the server to use it.', failed: 'Operation did not complete. Please retry.', nameRequired: 'Enter a plugin name and description.'
      }
    }
    const PUBLIC_GRANT = { principal_type: 'user', principal_id: '*', permission: 'read' }

    function isZh() {
      return typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '')
    }
    function t(key) {
      const table = isZh() ? team.zh : team.en
      return table[key] || key
    }
    function permissionOptions(audience) {
      if (audience?.capabilities?.accessGrants === true) {
        return [
          { value: 'public', labelKey: 'visibilityPublic' },
          { value: 'private', labelKey: 'visibilityPrivate' },
          { value: 'selected', labelKey: 'visibilitySelected' }
        ]
      }
      return [
        { value: 'everyone', labelKey: 'visibilityEveryone' },
        { value: 'groups', labelKey: 'visibilityGroups' },
        { value: 'private', labelKey: 'visibilityOnlyMe' }
      ]
    }
    function normalizeAccessGrantsForSave(grants) {
      const out = []
      const seen = new Set()
      for (const grant of Array.isArray(grants) ? grants : []) {
        if (!grant || !['user', 'group', 'team'].includes(grant.principal_type) || grant.permission !== 'read') continue
        if (typeof grant.principal_id !== 'string' || !grant.principal_id) continue
        if (grant.principal_id === '*') {
          if (grant.principal_type === 'user') return [PUBLIC_GRANT]
          continue
        }
        const key = `${grant.principal_type}:${grant.principal_id}`
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ principal_type: grant.principal_type, principal_id: grant.principal_id, permission: 'read' })
      }
      return out
    }
    function buildVisibilityGrants(mode, selected = {}) {
      if (mode === 'public' || mode === 'everyone') return [PUBLIC_GRANT]
      if (mode === 'private') return []
      const grants = []
      const push = (principalType, ids) => {
        for (const id of Array.isArray(ids) ? ids : []) {
          if (typeof id === 'string' && id) grants.push({ principal_type: principalType, principal_id: id, permission: 'read' })
        }
      }
      if (mode === 'groups') {
        push('group', selected.groups)
      } else if (mode === 'selected') {
        push('user', selected.users)
        push('group', selected.groups)
        push('team', selected.teams)
      }
      const normalized = normalizeAccessGrantsForSave(grants)
      if (normalized.length === 0) throw new Error(t('needSelection'))
      return normalized
    }
    function visibilitySummary(entry) {
      if (entry.accessScope === 'public' || entry.visibility === 'everyone') return t('visibilityPublic')
      if (entry.accessScope === 'selected') return t('visibilitySelected')
      if (entry.visibility === 'groups') return t('visibilityGroups')
      if (entry.accessScope === 'private' || entry.visibility === 'private') return t('visibilityPrivate')
      return entry.mine ? t('visibilityPrivate') : t('visibilitySelected')
    }
    function ensureStyles() {
      if (typeof document === 'undefined' || document.getElementById('dsh-team-plugins-style')) return
      const style = document.createElement('style')
      style.id = 'dsh-team-plugins-style'
      style.textContent = `
        .dshTpPage{padding:24px 28px;max-width:1180px;margin:0 auto;color:var(--dsh-text-primary,#e6e6e6);font-size:13px}
        .dshTpHead{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}
        .dshTpTitle{font-size:20px;font-weight:600;margin:0}
        .dshTpSub{color:var(--dsh-text-secondary,#9a9a9a);margin-top:4px}
        .dshTpRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
        .dshTpInput{background:var(--dsh-bg-input,#242424);border:1px solid var(--dsh-border,#3a3a3a);border-radius:8px;color:inherit;padding:8px 10px;min-width:220px}
        .dshTpBtn{border:1px solid var(--dsh-border,#3a3a3a);background:var(--dsh-bg-button,#2c2c2c);color:inherit;border-radius:8px;padding:7px 12px;cursor:pointer}
        .dshTpBtn:disabled{opacity:.55;cursor:default}.dshTpBtnPrimary{background:var(--dsh-accent,#4f7cff);border-color:transparent;color:#fff}
        .dshTpCards{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:12px}
        .dshTpCard{border:1px solid var(--dsh-border,#3a3a3a);border-radius:12px;padding:14px;background:var(--dsh-bg-card,#202020);display:flex;flex-direction:column;gap:8px}
        .dshTpCardTitle{font-size:15px;font-weight:600;display:flex;justify-content:space-between;gap:8px;align-items:center}
        .dshTpMeta{color:var(--dsh-text-secondary,#9a9a9a);font-size:12px;display:flex;gap:8px;flex-wrap:wrap}
        .dshTpDesc{color:var(--dsh-text-secondary,#b5b5b5);line-height:1.5;min-height:38px}
        .dshTpActions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .dshTpNotice{border:1px solid var(--dsh-border,#3a3a3a);border-radius:8px;padding:10px 12px;margin-bottom:12px;background:var(--dsh-bg-card,#202020)}
        .dshTpBadge{border:1px solid var(--dsh-border,#3a3a3a);border-radius:999px;padding:1px 8px;font-size:11px;color:var(--dsh-text-secondary,#9a9a9a)}
        .dshTpModalBackdrop{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;z-index:1000}
        .dshTpModal{width:min(560px,92vw);max-height:84vh;overflow:auto;background:var(--dsh-bg-card,#1e1e1e);border:1px solid var(--dsh-border,#3a3a3a);border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px}
        .dshTpField{display:flex;flex-direction:column;gap:6px}.dshTpField label{font-weight:500}.dshTpField input,.dshTpField textarea,.dshTpField select{background:var(--dsh-bg-input,#242424);border:1px solid var(--dsh-border,#3a3a3a);border-radius:8px;color:inherit;padding:8px}
        .dshTpCheck{display:flex;align-items:center;gap:8px;padding:4px 0}
      `
      document.head.appendChild(style)
    }
    async function fetchJson(url, init) {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const error = new Error(typeof data.error === 'string' ? data.error : `HTTP ${response.status}`)
        error.status = response.status
        error.code = data.code
        throw error
      }
      return data
    }
    function TeamPluginsTab() {
      React.useEffect(ensureStyles, [])
      const [catalog, setCatalog] = React.useState([])
      const [categories, setCategories] = React.useState([])
      const [loading, setLoading] = React.useState(true)
      const [error, setError] = React.useState('')
      const [stale, setStale] = React.useState(false)
      const [query, setQuery] = React.useState('')
      const [category, setCategory] = React.useState('all')
      const [installed, setInstalled] = React.useState([])
      const [published, setPublished] = React.useState([])
      const [installs, setInstalls] = React.useState({})
      const [audience, setAudience] = React.useState(null)
      const [notice, setNotice] = React.useState('')
      const [busy, setBusy] = React.useState('')
      const [shareOpen, setShareOpen] = React.useState(false)
      const [sharePlugin, setSharePlugin] = React.useState('')
      const [shareTitle, setShareTitle] = React.useState('')
      const [shareZh, setShareZh] = React.useState('')
      const [shareEn, setShareEn] = React.useState('')
      const [shareCategory, setShareCategory] = React.useState('general')
      const [shareLicense, setShareLicense] = React.useState('Internal')
      const [shareMode, setShareMode] = React.useState('public')
      const [selectedUsers, setSelectedUsers] = React.useState([])
      const [selectedTeams, setSelectedTeams] = React.useState([])
      const [selectedGroups, setSelectedGroups] = React.useState([])
      const [userQuery, setUserQuery] = React.useState('')
      const [userResults, setUserResults] = React.useState([])
      const [sharing, setSharing] = React.useState(false)

      const load = React.useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const data = await fetchJson('/api/desktop-team-plugins/catalog?force=1')
          const entries = data.catalog?.plugins || []
          setCatalog(entries)
          setCategories(data.catalog?.categories || [])
          setStale(data.stale === true)
          const [instData, pubData, installData, audienceData] = await Promise.all([
            fetchJson('/api/desktop-team-plugins/installed').catch(() => ({ plugins: [] })),
            fetchJson('/api/desktop-team-plugins/published').catch(() => ({ plugins: [] })),
            fetchJson('/api/desktop-team-plugins/market-installs').catch(() => ({ installs: {} })),
            fetchJson('/api/desktop-team-plugins/audience').catch(() => null)
          ])
          setInstalled(instData.plugins || [])
          setPublished(pubData.plugins || [])
          setInstalls(installData.installs || {})
          setAudience(audienceData)
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : String(caught))
        } finally { setLoading(false) }
      }, [])
      React.useEffect(() => { void load() }, [load])

      const options = permissionOptions(audience)
      const supportsGrants = audience?.capabilities?.accessGrants === true
      const visible = catalog.filter(entry => {
        if (category !== 'all' && entry.category !== category) return false
        if (!query.trim()) return true
        const needle = query.trim().toLowerCase()
        return [entry.name, entry.nameEn, entry.packageName, entry.owner, entry.description?.zh, entry.description?.en]
          .some(value => typeof value === 'string' && value.toLowerCase().includes(needle))
      })

      const installedVersion = name => installed.find(item => item.name === name)?.version
      const doInstall = async (entry, confirmed = false) => {
        setBusy(entry.id)
        setNotice('')
        try {
          const data = await fetchJson('/api/desktop-team-plugins/market-install', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ id: entry.id, ...(confirmed ? { confirmedReplacement: true } : {}) })
          })
          if (data.restartRequired) setNotice(t('restart'))
          await load()
        } catch (caught) {
          if (caught.status === 409 && caught.code === 'confirmation_required' && !confirmed) {
            if (typeof window !== 'undefined' && window.confirm(caught.message || t('confirmInstall'))) return await doInstall(entry, true)
          }
          setNotice(caught instanceof Error ? caught.message : t('failed'))
        } finally { setBusy('') }
      }
      const doUninstall = async entry => {
        setBusy(entry.id)
        setNotice('')
        try {
          await fetchJson('/api/desktop-team-plugins/market-uninstall', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: entry.id })
          })
          await load()
        } catch (caught) { setNotice(caught instanceof Error ? caught.message : t('failed')) } finally { setBusy('') }
      }
      const searchUsers = async () => {
        if (!userQuery.trim()) { setUserResults([]); return }
        try {
          const data = await fetchJson(`/api/desktop-team-plugins/users?query=${encodeURIComponent(userQuery.trim())}`)
          setUserResults(data.users || [])
        } catch { setUserResults([]) }
      }
      const openShare = (entry) => {
        const name = entry?.packageName || ''
        const installedEntry = installed.find(item => item.name === name)
        const publishedEntry = published.find(item => item.packageName === name || (entry && item.id === entry.id))
        setSharePlugin(name || (installed[0]?.name || ''))
        setShareTitle(publishedEntry?.name || entry?.name || installedEntry?.title || '')
        setShareZh(publishedEntry?.description?.zh || entry?.description?.zh || installedEntry?.description || '')
        setShareEn(publishedEntry?.description?.en || entry?.description?.en || '')
        setShareCategory(publishedEntry?.category || entry?.category || 'general')
        setShareLicense(publishedEntry?.license || entry?.license || installedEntry?.license || 'Internal')
        let nextMode = supportsGrants ? 'public' : 'everyone'
        let nextUsers = []
        let nextGroups = []
        let nextTeams = []
        if (publishedEntry) {
          const grants = Array.isArray(publishedEntry.accessGrants) ? publishedEntry.accessGrants : null
          if (grants) {
            if (!supportsGrants) {
              nextMode = publishedEntry.visibility === 'groups' ? 'groups' : publishedEntry.visibility === 'private' ? 'private' : 'everyone'
              nextGroups = Array.isArray(publishedEntry.allowedGroupIds) ? publishedEntry.allowedGroupIds : grants.filter(item => item.principal_type === 'group').map(item => item.principal_id)
            } else if (grants.some(item => item.principal_type === 'user' && item.principal_id === '*')) {
              nextMode = 'public'
            } else if (grants.length === 0) {
              nextMode = 'private'
            } else {
              nextMode = 'selected'
              nextUsers = grants.filter(item => item.principal_type === 'user').map(item => item.principal_id)
              nextGroups = grants.filter(item => item.principal_type === 'group').map(item => item.principal_id)
              nextTeams = grants.filter(item => item.principal_type === 'team').map(item => item.principal_id)
            }
          } else if (!supportsGrants) {
            nextMode = publishedEntry.visibility === 'groups' ? 'groups' : publishedEntry.visibility === 'private' ? 'private' : 'everyone'
            nextGroups = Array.isArray(publishedEntry.allowedGroupIds) ? publishedEntry.allowedGroupIds : []
          }
        }
        setShareMode(nextMode)
        setSelectedUsers(nextUsers); setSelectedTeams(nextTeams); setSelectedGroups(nextGroups)
        setUserQuery(''); setUserResults([])
        setShareOpen(true)
      }
      const choosePlugin = name => {
        const entry = installed.find(item => item.name === name)
        setSharePlugin(name)
        if (entry) {
          if (!shareTitle) setShareTitle(entry.title || name)
          if (!shareZh) setShareZh(entry.description || '')
          if (!shareLicense || shareLicense === 'Internal') setShareLicense(entry.license || 'Internal')
        }
      }
      const submitShare = async () => {
        if (!sharePlugin || !shareTitle.trim() || !shareZh.trim()) { setNotice(t('nameRequired')); return }
        setSharing(true)
        setNotice('')
        try {
          let payload
          if (supportsGrants) {
            const grants = shareMode === 'selected' ? buildVisibilityGrants('selected', { users: selectedUsers, groups: selectedGroups, teams: selectedTeams }) : buildVisibilityGrants(shareMode === 'public' ? 'public' : 'private')
            payload = { pluginName: sharePlugin, title: shareTitle.trim(), descriptionZh: shareZh.trim(), descriptionEn: shareEn.trim(), category: shareCategory, license: shareLicense.trim() || 'Internal', accessGrants: grants }
          } else {
            const visibility = shareMode === 'groups' ? 'groups' : shareMode === 'private' ? 'private' : 'everyone'
            if (visibility === 'groups' && selectedGroups.length === 0) throw new Error(t('needSelection'))
            payload = { pluginName: sharePlugin, title: shareTitle.trim(), descriptionZh: shareZh.trim(), descriptionEn: shareEn.trim(), category: shareCategory, license: shareLicense.trim() || 'Internal', visibility, groupIds: visibility === 'groups' ? selectedGroups : [] }
          }
          await fetchJson('/api/desktop-team-plugins/upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) })
          setShareOpen(false)
          setNotice(t('sharedSuccess'))
          await load()
        } catch (caught) { setNotice(caught instanceof Error ? caught.message : t('failed')) } finally { setSharing(false) }
      }
      const toggle = (list, setList, id) => setList(list.includes(id) ? list.filter(item => item !== id) : [...list, id])

      return h('div', { className: 'dshTpPage' },
        h('div', { className: 'dshTpHead' },
          h('div', null, h('h2', { className: 'dshTpTitle' }, t('title')), h('div', { className: 'dshTpSub' }, t('subtitle'))),
          h('div', { className: 'dshTpRow', style: { marginBottom: 0 } },
            h('button', { className: 'dshTpBtn', onClick: () => { void load() }, disabled: loading }, t('refresh')),
            h('button', { className: 'dshTpBtn dshTpBtnPrimary', onClick: () => openShare(null), disabled: installed.length === 0 }, t('publish')))),
        notice && h('div', { className: 'dshTpNotice', role: 'status' }, notice),
        stale && h('div', { className: 'dshTpNotice' }, t('stale')),
        h('div', { className: 'dshTpRow' },
          h('input', { className: 'dshTpInput', placeholder: t('search'), value: query, onChange: event => setQuery(event.target.value), 'aria-label': t('search') }),
          h('button', { className: 'dshTpBtn', onClick: () => setCategory('all') }, t('all')),
          ...categories.map(item => h('button', { key: item.id, className: 'dshTpBtn', style: category === item.id ? { borderColor: 'var(--dsh-accent,#4f7cff)' } : undefined, onClick: () => setCategory(category === item.id ? 'all' : item.id) }, item.name.zh))),
        loading && catalog.length === 0 && h('div', { className: 'dshTpNotice' }, t('loading')),
        error && h('div', { className: 'dshTpNotice', role: 'alert' }, h('span', null, t('error')), ' ', h('button', { className: 'dshTpBtn', onClick: () => { void load() } }, t('retry'))),
        !loading && !error && visible.length === 0 && h('div', { className: 'dshTpNotice' }, t('empty')),
        h('div', { className: 'dshTpCards' }, ...visible.map(entry => {
          const version = installedVersion(entry.packageName)
          const recorded = Boolean(installs[entry.id])
          const isInstalled = version !== undefined
          const updateAvailable = isInstalled && version !== entry.version && recorded
          return h('div', { className: 'dshTpCard', key: entry.id },
            h('div', { className: 'dshTpCardTitle' }, h('span', null, entry.name), h('span', { className: 'dshTpBadge' }, `v${entry.version}`)),
            h('div', { className: 'dshTpMeta' }, h('span', null, entry.owner), h('span', null, entry.packageName), h('span', null, visibilitySummary(entry))),
            h('div', { className: 'dshTpDesc' }, entry.description?.zh || entry.description?.en || ''),
            h('div', { className: 'dshTpActions' },
              !isInstalled && h('button', { className: 'dshTpBtn dshTpBtnPrimary', disabled: busy === entry.id, onClick: () => { void doInstall(entry) } }, busy === entry.id ? '…' : t('install')),
              updateAvailable && h('button', { className: 'dshTpBtn dshTpBtnPrimary', disabled: busy === entry.id, onClick: () => { void doInstall(entry) } }, t('update')),
              isInstalled && !updateAvailable && h('span', { className: 'dshTpBadge' }, t('installed')),
              recorded && h('button', { className: 'dshTpBtn', disabled: busy === entry.id, onClick: () => { void doUninstall(entry) } }, t('uninstall')),
              isInstalled && h('button', { className: 'dshTpBtn', onClick: () => openShare(entry) }, published.some(item => item.packageName === entry.packageName) ? t('published') : t('publishAction'))))
        })),
        shareOpen && h('div', { className: 'dshTpModalBackdrop', role: 'dialog', 'aria-modal': 'true' },
          h('div', { className: 'dshTpModal' },
            h('h3', { style: { margin: 0 } }, t('shareTitle')),
            installed.length === 0 ? h('div', { className: 'dshTpNotice' }, t('noInstalled')) : null,
            h('div', { className: 'dshTpField' }, h('label', null, t('plugin')),
              h('select', { value: sharePlugin, onChange: event => choosePlugin(event.target.value) }, ...installed.map(item => h('option', { key: item.name, value: item.name }, `${item.name} v${item.version}`)))),
            h('div', { className: 'dshTpField' }, h('label', null, t('name')), h('input', { value: shareTitle, onChange: event => setShareTitle(event.target.value) })),
            h('div', { className: 'dshTpField' }, h('label', null, t('descZh')), h('textarea', { rows: 3, value: shareZh, onChange: event => setShareZh(event.target.value) })),
            h('div', { className: 'dshTpField' }, h('label', null, t('descEn')), h('textarea', { rows: 2, value: shareEn, onChange: event => setShareEn(event.target.value) })),
            h('div', { className: 'dshTpField' }, h('label', null, t('category')),
              h('select', { value: shareCategory, onChange: event => setShareCategory(event.target.value) }, ...categories.map(item => h('option', { key: item.id, value: item.id }, item.name.zh)))),
            h('div', { className: 'dshTpField' }, h('label', null, t('license')), h('input', { value: shareLicense, onChange: event => setShareLicense(event.target.value) })),
            h('div', { className: 'dshTpField' }, h('label', null, t('visibility')),
              h('select', { value: shareMode, onChange: event => setShareMode(event.target.value) }, ...options.map(option => h('option', { key: option.value, value: option.value }, t(option.labelKey)))),
              !supportsGrants && h('small', { className: 'dshTpMeta' }, t('legacyHint'))),
            shareMode === 'selected' && h('div', null,
              h('div', { className: 'dshTpField' }, h('label', null, t('teams')),
                ...(audience?.teams || []).map(item => h('label', { key: item.id, className: 'dshTpCheck' }, h('input', { type: 'checkbox', checked: selectedTeams.includes(item.id), onChange: () => toggle(selectedTeams, setSelectedTeams, item.id) }), item.name))),
              h('div', { className: 'dshTpField' }, h('label', null, t('groups')),
                ...(audience?.groups || []).map(item => h('label', { key: item.id, className: 'dshTpCheck' }, h('input', { type: 'checkbox', checked: selectedGroups.includes(item.id), onChange: () => toggle(selectedGroups, setSelectedGroups, item.id) }), item.name))),
              h('div', { className: 'dshTpField' }, h('label', null, t('users')),
                h('div', { className: 'dshTpRow' }, h('input', { className: 'dshTpInput', placeholder: t('searchUsers'), value: userQuery, onChange: event => setUserQuery(event.target.value) }), h('button', { className: 'dshTpBtn', onClick: () => { void searchUsers() } }, t('search'))),
                ...userResults.map(item => h('label', { key: item.id, className: 'dshTpCheck' }, h('input', { type: 'checkbox', checked: selectedUsers.includes(item.id), onChange: () => toggle(selectedUsers, setSelectedUsers, item.id) }), `${item.name} (${item.email})`)))),
            shareMode === 'groups' && h('div', { className: 'dshTpField' }, h('label', null, t('groups')),
              ...(audience?.groups || []).map(item => h('label', { key: item.id, className: 'dshTpCheck' }, h('input', { type: 'checkbox', checked: selectedGroups.includes(item.id), onChange: () => toggle(selectedGroups, setSelectedGroups, item.id) }), item.name))),
            h('div', { className: 'dshTpActions', style: { justifyContent: 'flex-end' } },
              h('button', { className: 'dshTpBtn', onClick: () => setShareOpen(false), disabled: sharing }, t('cancel')),
              h('button', { className: 'dshTpBtn dshTpBtnPrimary', onClick: () => { void submitShare() }, disabled: sharing || !sharePlugin }, sharing ? t('busy') : t('confirmPublish'))))))
    }
    function apply(ctx) {
      ctx.effect(ensureStyles, 'team plugins: styles')
      ctx.slots.inject('plugins.tab', () => ctx.slots.register({ name: 'plugins.tab', id: 'team-plugins', order: 20, label: () => t('team') }, TeamPluginsTab))
    }
    return {
      apply,
      inject: ['slots'],
      TeamPluginsTab,
      permissionOptions,
      buildVisibilityGrants,
      normalizeAccessGrantsForSave,
      visibilitySummary
    }
  }
})
