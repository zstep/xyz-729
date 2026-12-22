window.__ModuleLoader__.load({
  id: 'pengbao-desktop-team-plugins',
  factory: (require) => {
    const React = require('react')
    const h = React.createElement
    const team = {
      zh: {
        team: '团队', title: '团队插件', subtitle: '鹏宝团队共享的插件', refresh: '刷新', publish: '发布插件', search: '搜索插件名称、包名或作者', all: '全部',
        install: '安装', update: '更新', installed: '已安装', uninstall: '卸载', publishAction: '发布', published: '已发布',
        loading: '正在读取团队插件…', empty: '还没有团队插件', error: '团队插件市场暂时无法读取', retry: '重试', stale: '当前显示的是上次成功读取的目录。',
        confirmInstall: '更新会替换已安装的同名插件，是否继续？', restart: '安装完成，重启 DSH 后生效。', sharedSuccess: '已发布到团队插件市场',
        visibilityPublic: '公共', visibilityPrivate: '私有', visibilitySelected: '指定范围', visibilityEveryone: '全部同事', visibilityGroups: '指定群组', visibilityOnlyMe: '仅自己可见',
        visibilityPublicHint: '所有同事都可以查看和安装。', visibilityPrivateHintNone: '未共享给他人，仅您可访问。', visibilityPrivateHintSome: '指定的团队、用户组和同事可以查看和安装。',
        accessList: '访问列表', addAccess: '添加访问', addAccessTitle: '添加访问', searchLabel: '搜索', searchAccessPlaceholder: '搜索团队、用户组或同事',
        sectionTeams: '团队', sectionGroups: '用户组', sectionUsers: '用户', noMatches: '没有找到匹配项',
        loadingUsers: '正在加载用户…', usersFailed: '用户列表读取失败，请重试。', teamsFailed: '团队和用户组读取失败，请重试。',
        tagTeam: '团队', tagGroup: '用户组', tagUser: '同事', remove: '移除',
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
        visibilityPublic: 'Public', visibilityPrivate: 'Private', visibilitySelected: 'Selected people and teams', visibilityEveryone: 'All colleagues', visibilityGroups: 'Specific groups', visibilityOnlyMe: 'Only me',
        visibilityPublicHint: 'All colleagues can view and install this plugin.', visibilityPrivateHintNone: 'Not shared with anyone. Only you can access it.', visibilityPrivateHintSome: 'Only the selected teams, groups and colleagues can view and install it.',
        accessList: 'Access list', addAccess: 'Add access', addAccessTitle: 'Add access', searchLabel: 'Search', searchAccessPlaceholder: 'Search teams, groups or colleagues',
        sectionTeams: 'Teams', sectionGroups: 'Groups', sectionUsers: 'Users', noMatches: 'No matches found',
        loadingUsers: 'Loading users…', usersFailed: 'Could not load users. Please retry.', teamsFailed: 'Could not load teams and groups. Please retry.',
        tagTeam: 'Team', tagGroup: 'Group', tagUser: 'Colleague', remove: 'Remove',
        shareTitle: 'Publish plugin to the team plugin market', plugin: 'Plugin', name: 'Plugin name', descZh: 'Chinese description', descEn: 'English description (optional)', category: 'Category', license: 'License', visibility: 'Visibility',
        users: 'People', teams: 'Teams', groups: 'Groups', searchUsers: 'Search colleagues by name or email', add: 'Add', noInstalled: 'No installed plugin can be published.',
        loadingGroups: 'Loading available access…', needSelection: 'Select at least one person, team or group.', busy: 'Publishing…', confirmPublish: 'Publish', close: 'Close', cancel: 'Cancel',
        legacyHint: 'The server does not support people/team visibility yet. Update the server to use it.', failed: 'Operation did not complete. Please retry.', nameRequired: 'Enter a plugin name and description.'
      }
    }
    const PUBLIC_GRANT = { principal_type: 'user', principal_id: '*', permission: 'read' }
    const DEFAULT_CATEGORIES = [
      { id: 'general', name: { zh: '通用', en: 'General' } },
      { id: 'office', name: { zh: '办公协作', en: 'Office' } },
      { id: 'data', name: { zh: '数据分析', en: 'Data' } },
      { id: 'development', name: { zh: '研发工具', en: 'Development' } },
      { id: 'design', name: { zh: '设计创意', en: 'Design' } },
      { id: 'sales', name: { zh: '销售市场', en: 'Sales & Marketing' } },
      { id: 'finance', name: { zh: '财务法务', en: 'Finance & Legal' } },
      { id: 'hr', name: { zh: '人力资源', en: 'People' } },
      { id: 'other', name: { zh: '其他', en: 'Other' } }
    ]

    let hostLocale
    const FALLBACK_LOCALE_SNAPSHOT = Object.freeze({
      active: typeof navigator !== 'undefined' && /^zh/i.test(navigator.language || '') ? 'zh' : 'en',
      revision: 0
    })
    const localeSnapshot = () => hostLocale?.getSnapshot?.() || FALLBACK_LOCALE_SNAPSHOT
    const localeActive = () => localeSnapshot().active || FALLBACK_LOCALE_SNAPSHOT.active
    const subscribeHostLocale = (listener) => hostLocale?.subscribe?.(listener) || (() => {})
    const useHostLocale = () => React.useSyncExternalStore(subscribeHostLocale, localeSnapshot)
    function isZh() {
      return /^zh/i.test(String(localeActive()))
    }
    function t(key) {
      const table = isZh() ? team.zh : team.en
      return table[key] || key
    }
    function resolveCategories(categories) {
      return Array.isArray(categories) && categories.length > 0 ? categories : DEFAULT_CATEGORIES
    }
    function categoryLabel(item) {
      if (!item) return ''
      const name = item.name
      if (typeof name === 'string') return name
      if (name && typeof name === 'object') return isZh() ? (name.zh || name.en || item.id) : (name.en || name.zh || item.id)
      return item.id || ''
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
    function principalId(item) {
      if (typeof item === 'string') return item
      if (item && typeof item === 'object' && typeof item.id === 'string') return item.id
      if (item && typeof item === 'object' && typeof item.principal_id === 'string') return item.principal_id
      return ''
    }
    function collectSelectionGrants(selected = {}) {
      const grants = []
      const push = (principalType, items) => {
        for (const item of Array.isArray(items) ? items : []) {
          const id = principalId(item)
          if (id) grants.push({ principal_type: principalType, principal_id: id, permission: 'read' })
        }
      }
      push('user', selected.users)
      push('group', selected.groups)
      push('team', selected.teams)
      return normalizeAccessGrantsForSave(grants)
    }
    function buildVisibilityGrants(mode, selected = {}) {
      if (mode === 'public' || mode === 'everyone') return [PUBLIC_GRANT]
      if (mode === 'private') return []
      const grants = mode === 'groups' ? collectSelectionGrants({ groups: selected.groups }) : collectSelectionGrants(selected)
      if (grants.length === 0) throw new Error(t('needSelection'))
      return grants
    }
    function buildPublishGrants(mode, selected = {}) {
      if (mode === 'public' || mode === 'everyone') return [PUBLIC_GRANT]
      if (mode === 'private') return []
      if (mode === 'groups') return collectSelectionGrants({ groups: selected.groups })
      return collectSelectionGrants(selected)
    }
    function selectionFromGrants(grants) {
      if (!Array.isArray(grants)) return { mode: 'private', users: [], groups: [], teams: [] }
      if (grants.some(item => item && item.principal_type === 'user' && item.principal_id === '*')) {
        return { mode: 'public', users: [], groups: [], teams: [] }
      }
      return {
        mode: 'private',
        users: grants.filter(item => item && item.principal_type === 'user' && item.principal_id && item.principal_id !== '*').map(item => item.principal_id),
        groups: grants.filter(item => item && item.principal_type === 'group' && item.principal_id).map(item => item.principal_id),
        teams: grants.filter(item => item && item.principal_type === 'team' && item.principal_id).map(item => item.principal_id)
      }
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
        .dshTpPage{width:100%;max-width:none;margin:0;box-sizing:border-box;padding:0 0 32px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;display:flex;flex-direction:column;gap:18px}
        .dshTpHead{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
        .dshTpTitle{font-size:18px;font-weight:600;line-height:26px;margin:0;color:var(--dsw-alias-label-primary)}
        .dshTpSub{color:var(--dsw-alias-label-secondary);margin-top:4px;font-size:13px;line-height:20px}
        .dshTpRow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .dshTpSearchRow{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
        .dshTpInput{flex:1;min-width:220px;max-width:420px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:9px;color:var(--dsw-alias-label-primary);padding:9px 12px;font:inherit;outline:none;box-sizing:border-box}
        .dshTpInput::placeholder{color:var(--dsw-alias-label-tertiary)}
        .dshTpInput:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 22%,transparent)}
        .dshTpBtn{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border-radius:9px;padding:8px 14px;font:inherit;cursor:pointer;transition:background .15s,border-color .15s}
        .dshTpBtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
        .dshTpBtn:disabled{opacity:.55;cursor:default}
        .dshTpBtnPrimary{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
        .dshTpBtnPrimary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-button-primary-fill))}
        .dshTpBtnSmall{padding:5px 10px;font-size:12px;border-radius:8px}
        .dshTpChips{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
        .dshTpChip{border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);padding:6px 12px;font:inherit;cursor:pointer}
        .dshTpChip:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
        .dshTpChipActive{background:var(--dsw-alias-button-primary-fill);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
        .dshTpChipActive:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-button-primary-fill));color:var(--dsw-alias-label-primary-foreground)}
        .dshTpCards{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
        .dshTpCard{border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:18px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:10px;transition:background .15s,border-color .15s}
        .dshTpCard:hover{background:color-mix(in srgb,var(--dsw-alias-bg-module-platform),var(--dsw-alias-label-primary) 5%)}
        .dshTpCardTitle{font-size:15px;font-weight:600;display:flex;justify-content:space-between;gap:10px;align-items:flex-start;color:var(--dsw-alias-label-primary)}
        .dshTpMeta{color:var(--dsw-alias-label-secondary);font-size:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
        .dshTpDesc{color:var(--dsw-alias-label-secondary);line-height:1.55;min-height:42px;font-size:13px}
        .dshTpActions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        .dshTpNotice{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:12px 14px;margin:0;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);display:flex;align-items:center;gap:10px;flex-wrap:wrap;line-height:20px}
        .dshTpNoticeError{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);color:var(--dsw-alias-state-error-primary)}
        .dshTpEmpty{width:100%;box-sizing:border-box;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;padding:44px 20px;text-align:center;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-module-platform)}
        .dshTpEmpty strong{display:block;font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);margin-bottom:4px}
        .dshTpBadge{border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:2px 9px;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}
        .dshTpModalBackdrop{position:fixed;inset:0;-webkit-app-region:no-drag;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:1000;padding:24px;box-sizing:border-box}
        .dshTpModalBackdropTop{z-index:1100;background:rgba(0,0,0,.35)}
        .dshTpModal{width:min(720px,94vw);max-height:90vh;overflow:auto;-webkit-app-region:no-drag;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);border-radius:16px;padding:22px 24px;display:flex;flex-direction:column;gap:14px;box-sizing:border-box;box-shadow:0 18px 48px rgba(0,0,0,.28)}
        .dshTpModalAccess{width:min(560px,94vw);max-height:84vh;overflow:hidden}
        .dshTpModalHead{display:flex;align-items:center;justify-content:space-between;gap:12px}
        .dshTpModalHead h3{margin:0;font-size:16px;font-weight:600;line-height:24px;color:var(--dsw-alias-label-primary)}
        .dshTpIconBtn{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:18px;line-height:1;cursor:pointer;padding:4px 6px;border-radius:6px}
        .dshTpIconBtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
        .dshTpField{display:flex;flex-direction:column;gap:6px}
        .dshTpField>label{font-weight:500;font-size:13px;color:var(--dsw-alias-label-primary)}
        .dshTpField input:not([type=checkbox]),.dshTpField textarea,.dshTpField select{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:9px;color:var(--dsw-alias-label-primary);padding:9px 11px;font:inherit;width:100%;box-sizing:border-box;outline:none}
        .dshTpField input:not([type=checkbox])::placeholder,.dshTpField textarea::placeholder{color:var(--dsw-alias-label-tertiary)}
        .dshTpField select option{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
        .dshTpField input:not([type=checkbox]):focus,.dshTpField textarea:focus,.dshTpField select:focus{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 22%,transparent)}
        .dshTpFormGrid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        @media (max-width:640px){.dshTpFormGrid{grid-template-columns:1fr}}
        .dshTpVisibilityHint{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;margin:0}
        .dshTpHintError{color:var(--dsw-alias-state-error-primary)}
        .dshTpAccessSection{display:flex;flex-direction:column;gap:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:12px;padding:12px 14px;background:var(--dsw-alias-bg-module-platform)}
        .dshTpAccessHead{display:flex;align-items:center;justify-content:space-between;gap:10px}
        .dshTpAccessTitle{font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em}
        .dshTpAccessEmpty{color:var(--dsw-alias-label-secondary);font-size:12px;padding:10px 0 2px;text-align:center}
        .dshTpAccessList{display:flex;flex-direction:column;gap:2px;max-height:168px;overflow-y:auto}
        .dshTpAccessItem{display:flex;align-items:center;gap:10px;padding:7px 6px;border-radius:8px}
        .dshTpAccessItem:hover{background:var(--dsw-alias-interactive-bg-hover)}
        .dshTpAvatar{width:26px;height:26px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:600;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);flex:none}
        .dshTpAvatarTeam{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent);color:var(--dsw-alias-state-business-primary)}
        .dshTpAvatarGroup{background:color-mix(in srgb,var(--dsw-static-amber-500) 18%,transparent);color:var(--dsw-static-amber-600)}
        body[data-ds-dark-theme] .dshTpAvatarGroup{color:var(--dsw-static-amber-400)}
        .dshTpAccessName{min-width:0;flex:1;display:flex;flex-direction:column;gap:1px;color:var(--dsw-alias-label-primary)}
        .dshTpAccessName span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .dshTpAccessMeta{color:var(--dsw-alias-label-secondary);font-size:11px}
        .dshTpAccessBody{display:flex;flex-direction:column;gap:8px;min-height:0;overflow:hidden;flex:1}
        .dshTpAccessSearch{display:flex;align-items:center;gap:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:9px;background:var(--dsw-alias-bg-layer-2);padding:0 10px}
        .dshTpAccessSearch:focus-within{border-color:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-state-business-primary) 22%,transparent)}
        .dshTpAccessSearch input{border:0;background:transparent;padding:9px 0;outline:none;flex:1;color:var(--dsw-alias-label-primary);font:inherit;width:auto}
        .dshTpAccessSearch input::placeholder{color:var(--dsw-alias-label-tertiary)}
        .dshTpAccessScroll{overflow-y:auto;max-height:min(360px,48vh);display:flex;flex-direction:column;gap:2px;padding-right:4px}
        .dshTpAccessGroupTitle{font-size:12px;color:var(--dsw-alias-label-secondary);margin:10px 4px 2px;font-weight:500}
        .dshTpAccessCandidate{display:flex;align-items:center;gap:10px;padding:8px;border-radius:9px;cursor:pointer;border:0;background:transparent;color:var(--dsw-alias-label-primary);text-align:left;font:inherit;width:100%;box-sizing:border-box}
        .dshTpAccessCandidate:hover{background:var(--dsw-alias-interactive-bg-hover)}
        .dshTpAccessCandidate input[type=checkbox]{width:16px;height:16px;accent-color:var(--dsw-alias-state-business-primary);flex:none;margin:0}
        .dshTpPicked{display:flex;flex-wrap:wrap;gap:6px}
        .dshTpPickedChip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:3px 8px 3px 10px;font-size:12px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}
        .dshTpPickedChip button{border:0;background:transparent;color:inherit;opacity:.7;cursor:pointer;padding:0 2px;font-size:14px;line-height:1}
        .dshTpPickedChip button:hover{opacity:1}
        .dshTpModalFooter{display:flex;justify-content:flex-end;gap:8px;padding-top:2px}
        .dshTpCheck{display:flex;align-items:center;gap:8px;padding:4px 0;color:var(--dsw-alias-label-primary)}
        .dshTpPage :is(button,input,select,textarea):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}
      `
      document.head.appendChild(style)
    }
    async function fetchJson(url, init) {
      const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', ...init })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        const error = new Error(typeof data.error === 'string' ? data.error : typeof data.detail === 'string' ? data.detail : `HTTP ${response.status}`)
        error.status = response.status
        error.code = data.code
        throw error
      }
      return data
    }
    function initialOf(name) {
      const value = typeof name === 'string' ? name.trim() : ''
      return value ? value.charAt(0).toUpperCase() : '?'
    }

    function TeamPluginsTab() {
      useHostLocale()
      React.useEffect(ensureStyles, [])
      const [catalog, setCatalog] = React.useState([])
      const [categories, setCategories] = React.useState(DEFAULT_CATEGORIES)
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
      const [shareMode, setShareMode] = React.useState('private')
      const [selectedUsers, setSelectedUsers] = React.useState([])
      const [selectedTeams, setSelectedTeams] = React.useState([])
      const [selectedGroups, setSelectedGroups] = React.useState([])
      const [userDirectory, setUserDirectory] = React.useState({})
      const [shareError, setShareError] = React.useState('')
      const [sharing, setSharing] = React.useState(false)
      const [addAccessOpen, setAddAccessOpen] = React.useState(false)
      const [accessQuery, setAccessQuery] = React.useState('')
      const [accessUsers, setAccessUsers] = React.useState([])
      const [accessUsersLoading, setAccessUsersLoading] = React.useState(false)
      const [accessUsersError, setAccessUsersError] = React.useState('')
      const [accessSelectedUsers, setAccessSelectedUsers] = React.useState([])
      const [accessSelectedTeams, setAccessSelectedTeams] = React.useState([])
      const [accessSelectedGroups, setAccessSelectedGroups] = React.useState([])
      const [audienceLoading, setAudienceLoading] = React.useState(false)
      const [audienceError, setAudienceError] = React.useState('')

      const loadAudience = React.useCallback(async () => {
        setAudienceLoading(true)
        setAudienceError('')
        try {
          const data = await fetchJson('/api/desktop-team-plugins/audience')
          setAudience(data || null)
        } catch (caught) {
          setAudienceError(caught instanceof Error ? caught.message : t('failed'))
        } finally { setAudienceLoading(false) }
      }, [])

      const load = React.useCallback(async () => {
        setLoading(true)
        setError('')
        const [catalogResult, instResult, pubResult, installResult, audienceResult] = await Promise.allSettled([
          fetchJson('/api/desktop-team-plugins/catalog?force=1'),
          fetchJson('/api/desktop-team-plugins/installed'),
          fetchJson('/api/desktop-team-plugins/published'),
          fetchJson('/api/desktop-team-plugins/market-installs'),
          fetchJson('/api/desktop-team-plugins/audience')
        ])
        if (catalogResult.status === 'fulfilled') {
          const data = catalogResult.value
          setCatalog(Array.isArray(data.catalog?.plugins) ? data.catalog.plugins : [])
          setCategories(resolveCategories(data.catalog?.categories))
          setStale(data.stale === true)
        } else {
          setError(catalogResult.reason instanceof Error ? catalogResult.reason.message : String(catalogResult.reason))
        }
        if (instResult.status === 'fulfilled') setInstalled(Array.isArray(instResult.value.plugins) ? instResult.value.plugins : [])
        if (pubResult.status === 'fulfilled') setPublished(Array.isArray(pubResult.value.plugins) ? pubResult.value.plugins : [])
        if (installResult.status === 'fulfilled') setInstalls(installResult.value.installs || {})
        if (audienceResult.status === 'fulfilled') setAudience(audienceResult.value || null)
        setLoading(false)
      }, [])
      React.useEffect(() => { void load() }, [load])

      React.useEffect(() => {
        if (!addAccessOpen) return undefined
        let cancelled = false
        setAccessUsersLoading(true)
        setAccessUsersError('')
        const timer = setTimeout(async () => {
          try {
            const search = new URLSearchParams({ query: accessQuery.trim(), limit: '50' })
            const data = await fetchJson(`/api/desktop-team-plugins/users?${search.toString()}`)
            if (cancelled) return
            const users = Array.isArray(data.users) ? data.users : []
            setAccessUsers(users)
            if (users.length > 0) {
              setUserDirectory(previous => {
                const next = { ...previous }
                for (const user of users) if (user && typeof user.id === 'string') next[user.id] = user
                return next
              })
            }
          } catch (caught) {
            if (!cancelled) {
              setAccessUsers([])
              setAccessUsersError(caught instanceof Error ? caught.message : t('usersFailed'))
            }
          } finally {
            if (!cancelled) setAccessUsersLoading(false)
          }
        }, accessQuery.trim() ? 250 : 0)
        return () => { cancelled = true; clearTimeout(timer) }
      }, [addAccessOpen, accessQuery])

      React.useEffect(() => {
        if (shareOpen && audience?.capabilities?.accessGrants === true && !['public', 'private'].includes(shareMode)) {
          setShareMode('private')
        }
      }, [shareOpen, audience, shareMode])

      const options = permissionOptions(audience)
      const supportsGrants = audience?.capabilities?.accessGrants === true
      const activeCategories = resolveCategories(categories)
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
      const fillFromPlugin = (name, fallbackEntry = null) => {
        const cats = resolveCategories(categories)
        const installedEntry = installed.find(item => item.name === name)
        const publishedEntry = published.find(item => item.packageName === name || (fallbackEntry && item.id === fallbackEntry.id))
        setSharePlugin(name)
        setShareTitle(publishedEntry?.name || fallbackEntry?.name || installedEntry?.title || '')
        setShareZh(publishedEntry?.description?.zh || fallbackEntry?.description?.zh || installedEntry?.description || '')
        setShareEn(publishedEntry?.description?.en || fallbackEntry?.description?.en || '')
        const preferredCategory = publishedEntry?.category || fallbackEntry?.category
        if (preferredCategory && cats.some(item => item.id === preferredCategory)) setShareCategory(preferredCategory)
        else if (!cats.some(item => item.id === shareCategory)) setShareCategory(cats.find(item => item.id === 'general')?.id || cats[0]?.id || 'other')
        setShareLicense(publishedEntry?.license || fallbackEntry?.license || installedEntry?.license || 'Internal')
        let nextMode = supportsGrants ? 'private' : 'everyone'
        let nextUsers = []
        let nextGroups = []
        let nextTeams = []
        if (publishedEntry) {
          const grants = Array.isArray(publishedEntry.accessGrants) ? publishedEntry.accessGrants : null
          if (grants && supportsGrants) {
            const selection = selectionFromGrants(grants)
            nextMode = selection.mode
            nextUsers = selection.users
            nextGroups = selection.groups
            nextTeams = selection.teams
          } else if (!supportsGrants) {
            nextMode = publishedEntry.visibility === 'groups' ? 'groups' : publishedEntry.visibility === 'private' ? 'private' : 'everyone'
            nextGroups = Array.isArray(publishedEntry.allowedGroupIds) ? publishedEntry.allowedGroupIds : []
          } else {
            nextMode = 'private'
            nextGroups = Array.isArray(publishedEntry.allowedGroupIds) ? publishedEntry.allowedGroupIds : []
          }
        }
        setShareMode(nextMode)
        setSelectedUsers(nextUsers); setSelectedTeams(nextTeams); setSelectedGroups(nextGroups)
      }
      const openShare = (entry) => {
        const defaultPluginName = entry?.packageName || installed[0]?.name || ''
        fillFromPlugin(defaultPluginName, entry)
        setShareError('')
        setAddAccessOpen(false)
        setAccessQuery(''); setAccessUsers([]); setAccessSelectedUsers([]); setAccessSelectedTeams([]); setAccessSelectedGroups([])
        setShareOpen(true)
        if (!audience) void loadAudience()
      }
      const choosePlugin = name => {
        setShareError('')
        fillFromPlugin(name)
        if (!audience) void loadAudience()
      }
      const hasSelectedAccess = selectedUsers.length > 0 || selectedTeams.length > 0 || selectedGroups.length > 0
      const submitShare = async () => {
        if (!sharePlugin || !shareTitle.trim() || !shareZh.trim()) { setShareError(t('nameRequired')); return }
        setSharing(true)
        setShareError('')
        try {
          let payload
          if (supportsGrants) {
            const grants = shareMode === 'public'
              ? buildPublishGrants('public')
              : buildPublishGrants('selected', { users: selectedUsers, groups: selectedGroups, teams: selectedTeams })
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
        } catch (caught) { setShareError(caught instanceof Error ? caught.message : t('failed')) } finally { setSharing(false) }
      }
      const toggle = (list, setList, id) => setList(list.includes(id) ? list.filter(item => item !== id) : [...list, id])

      const openAddAccess = () => {
        setAccessQuery('')
        setAccessUsers([])
        setAccessUsersError('')
        setAccessSelectedUsers([])
        setAccessSelectedTeams([])
        setAccessSelectedGroups([])
        setAddAccessOpen(true)
        if (!audience) void loadAudience()
      }
      const auditTeams = Array.isArray(audience?.teams) ? audience.teams : []
      const auditGroups = Array.isArray(audience?.groups) ? audience.groups : []
      const teamName = id => auditTeams.find(item => item.id === id)?.name || id
      const groupName = id => auditGroups.find(item => item.id === id)?.name || id
      const userName = id => userDirectory[id]?.name || id
      const userEmail = id => userDirectory[id]?.email || ''
      const accessItems = [
        ...selectedTeams.map(id => ({ key: `team:${id}`, type: 'team', id, name: teamName(id), meta: t('tagTeam') })),
        ...selectedGroups.map(id => ({ key: `group:${id}`, type: 'group', id, name: groupName(id), meta: t('tagGroup') })),
        ...selectedUsers.map(id => ({ key: `user:${id}`, type: 'user', id, name: userName(id), meta: userEmail(id) || t('tagUser') }))
      ]
      const removeAccessItem = item => {
        if (item.type === 'team') setSelectedTeams(previous => previous.filter(id => id !== item.id))
        else if (item.type === 'group') setSelectedGroups(previous => previous.filter(id => id !== item.id))
        else setSelectedUsers(previous => previous.filter(id => id !== item.id))
      }
      const accessSearch = accessQuery.trim().toLowerCase()
      const alreadySelected = (type, id) => {
        if (type === 'team') return selectedTeams.includes(id)
        if (type === 'group') return selectedGroups.includes(id)
        return selectedUsers.includes(id)
      }
      const candidateTeams = auditTeams.filter(item => !alreadySelected('team', item.id) && (!accessSearch || (item.name || '').toLowerCase().includes(accessSearch)))
      const candidateGroups = auditGroups.filter(item => !alreadySelected('group', item.id) && (!accessSearch || (item.name || '').toLowerCase().includes(accessSearch)))
      const candidateUsers = accessUsers.filter(item => item && typeof item.id === 'string'
        && item.id !== audience?.user?.id
        && !alreadySelected('user', item.id)
        && (!accessSearch
          || (item.name || '').toLowerCase().includes(accessSearch)
          || (item.email || '').toLowerCase().includes(accessSearch)))
      const toggleAccessList = (list, setList, id) => setList(list.includes(id) ? list.filter(item => item !== id) : [...list, id])
      const confirmAddAccess = () => {
        if (accessSelectedUsers.length === 0 && accessSelectedTeams.length === 0 && accessSelectedGroups.length === 0) return
        if (accessSelectedUsers.length > 0) {
          setSelectedUsers(previous => [...new Set([...previous, ...accessSelectedUsers])])
          setUserDirectory(previous => {
            const next = { ...previous }
            for (const user of accessUsers) {
              if (accessSelectedUsers.includes(user.id) && user && typeof user.id === 'string') next[user.id] = user
            }
            return next
          })
        }
        if (accessSelectedTeams.length > 0) setSelectedTeams(previous => [...new Set([...previous, ...accessSelectedTeams])])
        if (accessSelectedGroups.length > 0) setSelectedGroups(previous => [...new Set([...previous, ...accessSelectedGroups])])
        setAddAccessOpen(false)
        setAccessSelectedUsers([]); setAccessSelectedTeams([]); setAccessSelectedGroups([])
      }
      const visibilityTitle = key => (key === 'public' ? t('visibilityPublic') : key === 'private' ? t('visibilityPrivate') : t(key))
      const closeShareModal = () => { setAddAccessOpen(false); setShareOpen(false) }

      const renderAccessItem = item => h('div', { key: item.key, className: 'dshTpAccessItem' },
        h('span', { className: `dshTpAvatar${item.type === 'team' ? ' dshTpAvatarTeam' : item.type === 'group' ? ' dshTpAvatarGroup' : ''}`, 'aria-hidden': 'true' }, initialOf(item.name)),
        h('div', { className: 'dshTpAccessName' }, h('span', null, item.name), h('span', { className: 'dshTpAccessMeta' }, item.meta)),
        h('button', { type: 'button', className: 'dshTpIconBtn', 'aria-label': `${t('remove')} ${item.name}`, disabled: sharing, onClick: () => removeAccessItem(item) }, '×'))

      const visibilityBody = supportsGrants
        ? h(React.Fragment, null,
          h('select', { value: shareMode, onChange: event => setShareMode(event.target.value), disabled: sharing, 'aria-label': t('visibility') },
            h('option', { value: 'private' }, t('visibilityPrivate')),
            h('option', { value: 'public' }, t('visibilityPublic'))),
          h('p', { className: 'dshTpVisibilityHint' }, shareMode === 'public' ? t('visibilityPublicHint') : hasSelectedAccess ? t('visibilityPrivateHintSome') : t('visibilityPrivateHintNone')),
          shareMode === 'private' && h('div', { className: 'dshTpAccessSection' },
            h('div', { className: 'dshTpAccessHead' },
              h('span', { className: 'dshTpAccessTitle' }, t('accessList')),
              h('button', { type: 'button', className: 'dshTpBtn dshTpBtnSmall', disabled: sharing, onClick: openAddAccess }, `+ ${t('addAccess')}`)),
            accessItems.length === 0
              ? h('div', { className: 'dshTpAccessEmpty' }, t('visibilityPrivateHintNone'))
              : h('div', { className: 'dshTpAccessList' }, ...accessItems.map(renderAccessItem))))
        : audience === null && audienceLoading
          ? h('p', { className: 'dshTpVisibilityHint' }, t('loadingGroups'))
          : audience === null && audienceError
            ? h('div', { className: 'dshTpVisibilityHint dshTpHintError', role: 'alert' },
              h('span', null, `${t('teamsFailed')} ${audienceError}`), ' ',
              h('button', { type: 'button', className: 'dshTpBtn dshTpBtnSmall', onClick: () => { void loadAudience() } }, t('retry')))
            : h(React.Fragment, null,
              h('select', { value: shareMode, onChange: event => setShareMode(event.target.value), disabled: sharing, 'aria-label': t('visibility') },
                ...options.map(option => h('option', { key: option.value, value: option.value }, visibilityTitle(option.labelKey)))),
              h('small', { className: 'dshTpMeta' }, t('legacyHint')))

      const modal = shareOpen && h('div', { className: 'dshTpModalBackdrop', role: 'presentation', 'data-window-drag-exclude': true, onClick: () => { if (!addAccessOpen) closeShareModal() } },
        h('div', { className: 'dshTpModal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dsh-tp-share-title', 'data-window-drag-exclude': true, onClick: event => event.stopPropagation() },
          h('div', { className: 'dshTpModalHead' },
            h('h3', { id: 'dsh-tp-share-title' }, t('shareTitle')),
            h('button', { type: 'button', className: 'dshTpIconBtn', 'aria-label': t('close'), onClick: event => { event.preventDefault(); event.stopPropagation(); closeShareModal() } }, '×')),
          installed.length === 0 && h('div', { className: 'dshTpNotice' }, t('noInstalled')),
          h('div', { className: 'dshTpField' }, h('label', null, t('plugin')),
            h('select', { value: sharePlugin, onChange: event => choosePlugin(event.target.value), disabled: sharing }, ...installed.map(item => h('option', { key: item.name, value: item.name }, `${item.name} v${item.version}`)))),
          h('div', { className: 'dshTpField' }, h('label', null, t('name')), h('input', { value: shareTitle, onChange: event => setShareTitle(event.target.value), disabled: sharing })),
          h('div', { className: 'dshTpField' }, h('label', null, t('descZh')), h('textarea', { rows: 3, value: shareZh, onChange: event => setShareZh(event.target.value), disabled: sharing })),
          h('div', { className: 'dshTpField' }, h('label', null, t('descEn')), h('textarea', { rows: 2, value: shareEn, onChange: event => setShareEn(event.target.value), disabled: sharing })),
          h('div', { className: 'dshTpField' }, h('label', null, t('category')),
            h('select', { value: shareCategory, onChange: event => setShareCategory(event.target.value), disabled: sharing },
              ...activeCategories.map(item => h('option', { key: item.id, value: item.id }, categoryLabel(item))))),
          h('div', { className: 'dshTpField' }, h('label', null, t('visibility')), visibilityBody),
          shareMode === 'groups' && !supportsGrants && h('div', { className: 'dshTpField' }, h('label', null, t('groups')),
            ...auditGroups.map(item => h('label', { key: item.id, className: 'dshTpCheck' }, h('input', { type: 'checkbox', checked: selectedGroups.includes(item.id), onChange: () => toggle(selectedGroups, setSelectedGroups, item.id) }), item.name))),
          shareError && h('div', { className: 'dshTpVisibilityHint dshTpHintError', role: 'alert' }, shareError),
          h('div', { className: 'dshTpModalFooter' },
            h('button', { type: 'button', className: 'dshTpBtn', onClick: () => closeShareModal(), disabled: sharing }, t('cancel')),
            h('button', { type: 'button', className: 'dshTpBtn dshTpBtnPrimary', onClick: () => { void submitShare() }, disabled: sharing || !sharePlugin }, sharing ? t('busy') : t('confirmPublish')))))

      const addAccessModal = shareOpen && addAccessOpen && supportsGrants && h('div', { className: 'dshTpModalBackdrop dshTpModalBackdropTop', role: 'presentation', 'data-window-drag-exclude': true, onClick: () => setAddAccessOpen(false) },
        h('div', { className: 'dshTpModal dshTpModalAccess', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dsh-tp-add-access-title', 'data-window-drag-exclude': true, onClick: event => event.stopPropagation() },
          h('div', { className: 'dshTpModalHead' },
            h('h3', { id: 'dsh-tp-add-access-title' }, t('addAccessTitle')),
            h('button', { type: 'button', className: 'dshTpIconBtn', 'aria-label': t('close'), onClick: event => { event.preventDefault(); event.stopPropagation(); setAddAccessOpen(false) } }, '×')),
          h('div', { className: 'dshTpAccessBody' },
            h('div', { className: 'dshTpAccessSearch' },
              h('input', { type: 'search', placeholder: t('searchAccessPlaceholder'), 'aria-label': t('searchLabel'), value: accessQuery, onChange: event => setAccessQuery(event.target.value) })),
            (accessSelectedUsers.length > 0 || accessSelectedTeams.length > 0 || accessSelectedGroups.length > 0) && h('div', { className: 'dshTpPicked' },
              ...accessSelectedTeams.map(id => h('span', { key: `pick-team:${id}`, className: 'dshTpPickedChip' }, teamName(id), h('button', { type: 'button', 'aria-label': `${t('remove')} ${teamName(id)}`, onClick: () => toggleAccessList(accessSelectedTeams, setAccessSelectedTeams, id) }, '×'))),
              ...accessSelectedGroups.map(id => h('span', { key: `pick-group:${id}`, className: 'dshTpPickedChip' }, groupName(id), h('button', { type: 'button', 'aria-label': `${t('remove')} ${groupName(id)}`, onClick: () => toggleAccessList(accessSelectedGroups, setAccessSelectedGroups, id) }, '×'))),
              ...accessSelectedUsers.map(id => h('span', { key: `pick-user:${id}`, className: 'dshTpPickedChip' }, userName(id), h('button', { type: 'button', 'aria-label': `${t('remove')} ${userName(id)}`, onClick: () => toggleAccessList(accessSelectedUsers, setAccessSelectedUsers, id) }, '×')))),
            audienceError && h('div', { className: 'dshTpVisibilityHint dshTpHintError', role: 'alert' }, `${t('teamsFailed')} ${audienceError}`),
            audienceLoading && !audience && h('div', { className: 'dshTpVisibilityHint' }, t('loadingGroups')),
            h('div', { className: 'dshTpAccessScroll' },
              candidateTeams.length > 0 && h(React.Fragment, null,
                h('div', { className: 'dshTpAccessGroupTitle' }, t('sectionTeams')),
                ...candidateTeams.map(item => h('label', { key: `cand-team:${item.id}`, className: 'dshTpAccessCandidate' },
                  h('input', { type: 'checkbox', checked: accessSelectedTeams.includes(item.id), onChange: () => toggleAccessList(accessSelectedTeams, setAccessSelectedTeams, item.id) }),
                  h('span', { className: 'dshTpAvatar dshTpAvatarTeam', 'aria-hidden': 'true' }, initialOf(item.name)),
                  h('span', { className: 'dshTpAccessName' }, h('span', null, item.name), h('span', { className: 'dshTpAccessMeta' }, t('tagTeam')))))),
              candidateGroups.length > 0 && h(React.Fragment, null,
                h('div', { className: 'dshTpAccessGroupTitle' }, t('sectionGroups')),
                ...candidateGroups.map(item => h('label', { key: `cand-group:${item.id}`, className: 'dshTpAccessCandidate' },
                  h('input', { type: 'checkbox', checked: accessSelectedGroups.includes(item.id), onChange: () => toggleAccessList(accessSelectedGroups, setAccessSelectedGroups, item.id) }),
                  h('span', { className: 'dshTpAvatar dshTpAvatarGroup', 'aria-hidden': 'true' }, initialOf(item.name)),
                  h('span', { className: 'dshTpAccessName' }, h('span', null, item.name), h('span', { className: 'dshTpAccessMeta' }, t('tagGroup')))))),
              candidateUsers.length > 0 && h(React.Fragment, null,
                h('div', { className: 'dshTpAccessGroupTitle' }, t('sectionUsers')),
                ...candidateUsers.map(item => h('label', { key: `cand-user:${item.id}`, className: 'dshTpAccessCandidate' },
                  h('input', { type: 'checkbox', checked: accessSelectedUsers.includes(item.id), onChange: () => toggleAccessList(accessSelectedUsers, setAccessSelectedUsers, item.id) }),
                  h('span', { className: 'dshTpAvatar', 'aria-hidden': 'true' }, initialOf(item.name)),
                  h('span', { className: 'dshTpAccessName' }, h('span', null, item.name || item.email || item.id), h('span', { className: 'dshTpAccessMeta' }, item.email || t('tagUser')))))),
              accessUsersLoading && candidateUsers.length === 0 && h('div', { className: 'dshTpAccessGroupTitle' }, t('loadingUsers')),
              accessUsersError && h('div', { className: 'dshTpVisibilityHint dshTpHintError', role: 'alert' }, t('usersFailed')),
              !accessUsersLoading && !audienceLoading && !accessUsersError && candidateTeams.length === 0 && candidateGroups.length === 0 && candidateUsers.length === 0 && h('div', { className: 'dshTpAccessEmpty' }, t('noMatches'))),
            h('div', { className: 'dshTpModalFooter' },
              h('button', { type: 'button', className: 'dshTpBtn', onClick: () => setAddAccessOpen(false) }, t('cancel')),
              h('button', { type: 'button', className: 'dshTpBtn dshTpBtnPrimary', onClick: confirmAddAccess, disabled: accessSelectedUsers.length === 0 && accessSelectedTeams.length === 0 && accessSelectedGroups.length === 0 }, t('add'))))))

      return h(React.Fragment, null,
        h('div', { className: 'dshTpPage' },
          h('div', { className: 'dshTpHead' },
            h('div', null, h('h2', { className: 'dshTpTitle' }, t('title')), h('div', { className: 'dshTpSub' }, t('subtitle'))),
            h('div', { className: 'dshTpRow' },
              h('button', { type: 'button', className: 'dshTpBtn', onClick: () => { void load() }, disabled: loading }, t('refresh')),
              h('button', { type: 'button', className: 'dshTpBtn dshTpBtnPrimary', onClick: () => openShare(null), disabled: installed.length === 0 }, t('publish')))),
          notice && h('div', { className: 'dshTpNotice', role: 'status' }, notice),
          stale && h('div', { className: 'dshTpNotice' }, t('stale')),
          h('div', { className: 'dshTpSearchRow' },
            h('input', { className: 'dshTpInput', type: 'search', placeholder: t('search'), value: query, onChange: event => setQuery(event.target.value), 'aria-label': t('search') }),
            h('div', { className: 'dshTpChips' },
              h('button', { type: 'button', className: `dshTpChip${category === 'all' ? ' dshTpChipActive' : ''}`, onClick: () => setCategory('all') }, t('all')),
              ...activeCategories.map(item => h('button', { key: item.id, type: 'button', className: `dshTpChip${category === item.id ? ' dshTpChipActive' : ''}`, onClick: () => setCategory(category === item.id ? 'all' : item.id) }, categoryLabel(item))))),
          loading && catalog.length === 0 && h('div', { className: 'dshTpNotice' }, t('loading')),
          error && h('div', { className: 'dshTpNotice dshTpNoticeError', role: 'alert' }, h('span', { style: { flex: 1 } }, `${t('error')}${isZh() ? '：' : ': '}${error}`), h('button', { type: 'button', className: 'dshTpBtn dshTpBtnSmall', onClick: () => { void load() } }, t('retry'))),
          !loading && !error && visible.length === 0 && h('div', { className: 'dshTpEmpty' }, h('strong', null, t('empty')), h('span', null, t('subtitle'))),
          visible.length > 0 && h('div', { className: 'dshTpCards' }, ...visible.map(entry => {
            const version = installedVersion(entry.packageName)
            const recorded = Boolean(installs[entry.id])
            const isInstalled = version !== undefined
            const updateAvailable = isInstalled && version !== entry.version && recorded
            const displayName = isZh() ? (entry.name || entry.nameEn || entry.packageName) : (entry.nameEn || entry.name || entry.packageName)
            const displayDescription = isZh()
              ? (entry.description?.zh || entry.description?.en || '')
              : (entry.description?.en || entry.description?.zh || '')
            return h('div', { className: 'dshTpCard', key: entry.id },
              h('div', { className: 'dshTpCardTitle' }, h('span', null, displayName), h('span', { className: 'dshTpBadge' }, `v${entry.version}`)),
              h('div', { className: 'dshTpMeta' }, h('span', null, entry.owner), h('span', null, entry.packageName), h('span', { className: 'dshTpBadge' }, visibilitySummary(entry))),
              h('div', { className: 'dshTpDesc' }, displayDescription),
              h('div', { className: 'dshTpActions' },
                !isInstalled && h('button', { type: 'button', className: 'dshTpBtn dshTpBtnPrimary', disabled: busy === entry.id, onClick: () => { void doInstall(entry) } }, busy === entry.id ? '…' : t('install')),
                updateAvailable && h('button', { type: 'button', className: 'dshTpBtn dshTpBtnPrimary', disabled: busy === entry.id, onClick: () => { void doInstall(entry) } }, t('update')),
                isInstalled && !updateAvailable && h('span', { className: 'dshTpBadge' }, t('installed')),
                recorded && h('button', { type: 'button', className: 'dshTpBtn', disabled: busy === entry.id, onClick: () => { void doUninstall(entry) } }, t('uninstall')),
                isInstalled && h('button', { type: 'button', className: 'dshTpBtn', onClick: () => openShare(entry) }, published.some(item => item.packageName === entry.packageName) ? t('published') : t('publishAction'))))
          }))),
        modal,
        addAccessModal)
    }
    function apply(ctx) {
      hostLocale = ctx?.locale || (typeof ctx?.get === 'function' ? ctx.get('locale') : undefined)
      ctx.effect(ensureStyles, 'team plugins: styles')
      if (hostLocale && typeof hostLocale.register === 'function') {
        ctx.effect(() => hostLocale.register('pengbao-desktop-team-plugins', { zh: team.zh, en: team.en }), 'team plugins: dictionaries')
      }
      ctx.slots.inject('plugins.tab', () => ctx.slots.register({ name: 'plugins.tab', id: 'team-plugins', order: 20, label: () => t('team') }, TeamPluginsTab))
    }
    return {
      apply,
      inject: ['slots', 'locale'],
      TeamPluginsTab,
      DEFAULT_CATEGORIES,
      permissionOptions,
      buildVisibilityGrants,
      buildPublishGrants,
      selectionFromGrants,
      normalizeAccessGrantsForSave,
      visibilitySummary
    }
  }
})