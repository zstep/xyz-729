window.__ModuleLoader__.load({
  id: 'pengbao-desktop-model-service',
  factory: require => {
    const React = require('react')
    const h = React.createElement
    const NS = 'settings.desktopModelService'
    const zh = {
      title: '鹏宝模型底座', legacyTitle: '模型连接', imageModels: '图片模型', noImageModels: '暂无可用图片模型。', description: '集中管理鹏宝模型并连接兼容插件。新安装或启用插件后，需重启工作区服务以更新能力列表。', refresh: '刷新', loading: '正在读取…', unavailable: '暂时无法读取模型服务。',
      chat: '文本聊天', image: '图片生成', video: '视频', unverified: '未审核', availableState: '可用', unavailableState: '不可用', noDefault: '暂无默认模型信息',
      imageModelsUnavailable: '图片模型目录暂不可用；将保留服务器默认选择，不可手动指定模型。',
      chatModels: '文本模型', videoModels: '视频模型', videoCount: '可用模型', noVideoModels: '暂无可用视频模型。请检查鹏宝 AI 中的视频来源、模型配置和权限。', videoCatalogUnavailable: '视频模型目录暂时无法读取，请刷新重试。', videoSource: '模型来源', volcengine: '火山引擎', alibaba: '阿里云', openai: 'OpenAI / 兼容来源', viewAllModels: '查看全部模型', hideModels: '收起模型列表', noChatModels: '暂无可用文本模型。',
      consumers: '能力连接', connect: '连接', connected: '已连接', already: '已由内置适配器连接', needsAdapter: '需要适配器', conflict: '配置冲突', readOnly: '只读', notConnected: '未连接',
      connectAll: '连接所有兼容插件', ready: '可连接', skipped: '已跳过',
      chatDefault: '文本默认模型', imageDefault: '图片默认模型', videoDefault: '视频默认模型', noModel: '暂未选择', model: '模型', provider: '服务商', select: '选择模型',
      checkConfiguration: '检查配置', apply: '应用', applying: '应用中…', cancel: '取消', rollback: '撤销上次变更', applied: '已应用', rolledBack: '已撤销', noChanges: '当前无需修改。',
      change: '变更', from: '原值', to: '新值', expires: '配置检查即将过期', videoHint: '视频能力尚未审核，当前仅展示状态。',
      manualTitle: '手动配置', manualDescription: '把下面的地址和密钥复制到需要接入鹏宝模型的插件设置中，然后在插件页面点击「检测模型」获取模型列表。重启后地址和密钥保持不变（端口被占用时除外）；登出或切换账号后本地网关停用。', manualUnavailable: '当前环境暂时无法提供手动配置信息（例如安全模式或未登录）。', manualAddress: 'API 地址', manualKey: 'API 密钥', manualShowKey: '显示密钥', manualHideKey: '隐藏密钥', manualKeyHint: '粘贴到插件后的密钥会保存在该插件的设置中，请勿分享。', manualModels: '可用模型', manualChatModels: '文本模型', manualImageModels: '图片模型', manualVideoModels: '视频模型', manualNoModels: '暂无可复制的模型。', manualCopy: '复制', manualCopied: '已复制', manualCopyFailed: '复制失败，请手动选择复制。',
      modelUnavailable: '所选模型不可用。', failed: '操作失败，请刷新后重试。'
    }
    const en = {
      title: 'Pengbao model foundation', legacyTitle: 'Model connections', imageModels: 'Image models', noImageModels: 'No image models are currently available.', description: 'Manage Pengbao models and connect compatible plugins. Restart the workspace service after installing or enabling plugins to update capabilities.', refresh: 'Refresh', loading: 'Loading…', unavailable: 'The model service is temporarily unavailable.',
      chat: 'Chat', image: 'Image generation', video: 'Video', unverified: 'Unverified', availableState: 'Available', unavailableState: 'Unavailable', noDefault: 'Default model information is unavailable',
      imageModelsUnavailable: 'The image model catalog is unavailable; the server default is retained and cannot be overridden.',
      chatModels: 'Chat models', videoModels: 'Video models', videoCount: 'Available models', noVideoModels: 'No video models are available. Check video sources, model configuration and permissions in Pengbao AI.', videoCatalogUnavailable: 'The video model catalog is temporarily unavailable. Refresh to retry.', videoSource: 'Model source', volcengine: 'Volcengine', alibaba: 'Alibaba Cloud', openai: 'OpenAI / compatible', viewAllModels: 'View all models', hideModels: 'Hide model list', noChatModels: 'No chat models are currently available.',
      consumers: 'Capability connections', connect: 'Connect', connected: 'Connected', already: 'Connected by built-in adapter', needsAdapter: 'Adapter required', conflict: 'Configuration conflict', readOnly: 'Read-only', notConnected: 'Not connected', connectAll: 'Connect all compatible plugins', ready: 'Ready to connect', skipped: 'Skipped',
      chatDefault: 'Chat default model', imageDefault: 'Image default model', videoDefault: 'Video default model', noModel: 'No model selected', model: 'Model', provider: 'Provider', select: 'Select a model',
      checkConfiguration: 'Check configuration', apply: 'Apply', applying: 'Applying…', cancel: 'Cancel', rollback: 'Undo last change', applied: 'Applied', rolledBack: 'Rolled back', noChanges: 'No changes are needed.',
      change: 'Change', from: 'Previous', to: 'New', expires: 'Configuration check expires shortly', videoHint: 'Video capability is not verified; status is informational only.',
      manualTitle: 'Manual configuration', manualDescription: 'Copy the address and key below into the settings of any plugin that should use Pengbao models, then click "Detect models" on the plugin page to fetch the model list. The address and key stay stable across restarts (unless the port is taken); the local gateway stops after you sign out or switch accounts.', manualUnavailable: 'Manual configuration is unavailable here (for example safe mode or signed out).', manualAddress: 'API address', manualKey: 'API key', manualShowKey: 'Show key', manualHideKey: 'Hide key', manualKeyHint: 'Once pasted, the key is stored in that plugin\'s settings. Do not share it.', manualModels: 'Available models', manualChatModels: 'Chat models', manualImageModels: 'Image models', manualVideoModels: 'Video models', manualNoModels: 'No models available to copy.', manualCopy: 'Copy', manualCopied: 'Copied', manualCopyFailed: 'Copy failed. Select and copy manually.',
      modelUnavailable: 'The selected model is unavailable.', failed: 'The operation failed. Refresh and try again.'
    }
    const css = `
      .dshModelService{max-width:720px;color:var(--dsw-alias-label-primary);display:flex;flex-direction:column;gap:16px}
      .dshModelServiceHeader{display:flex;align-items:flex-start;gap:12px}.dshModelServiceHeaderText{flex:1;min-width:0}.dshModelServiceTitle{margin:0;font-size:20px;font-weight:600;line-height:30px}.dshModelServiceDesc{margin:3px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
      .dshModelServiceButton{appearance:none;border:1px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-primary);border-radius:8px;min-height:34px;padding:0 13px;font:inherit;font-size:13px;cursor:pointer}.dshModelServiceButton:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}.dshModelServiceButton:disabled{opacity:.45;cursor:default}.dshModelServicePrimary{background:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-layer-3)}.dshModelServicePrimary:hover:not(:disabled){opacity:.86}
      .dshModelServiceSection{border-top:.5px solid var(--dsw-alias-border-l2);padding-top:14px;display:flex;flex-direction:column;gap:10px}.dshModelServiceSectionTitle{font-size:14px;font-weight:600}.dshModelServiceGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.dshModelServiceCard{border:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-layer-3);border-radius:12px;padding:13px;display:flex;flex-direction:column;gap:8px;min-width:0}.dshModelServiceCardTitle{font-size:13px;font-weight:600}.dshModelServiceCardMeta{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.dshModelServiceCardState{font-size:12px;color:var(--dsw-alias-label-secondary)}.dshModelServiceCardState[data-state=conflict],.dshModelServiceError{color:var(--dsw-alias-state-error-primary)}
      .dshModelServiceDiagnostic{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
      .dshModelServiceField{display:flex;flex-direction:column;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px}.dshModelServiceField select{height:34px;min-width:0;border:.5px solid var(--dsw-alias-border-l4);border-radius:8px;background:var(--dsw-alias-bg-layer-3);color:var(--dsw-alias-label-primary);padding:0 8px;font:inherit}.dshModelServiceActions{display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap}.dshModelServiceNotice{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.dshModelServiceModelBlock{display:flex;flex-direction:column;gap:6px}.dshModelServiceToggle{align-self:flex-start;appearance:none;border:0;background:transparent;padding:0;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}.dshModelServiceToggle:hover{color:var(--dsw-alias-label-primary)}.dshModelServiceModelList{margin:0;padding:0 0 0 16px;max-height:168px;overflow-y:auto;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}.dshModelServiceModelList li{overflow-wrap:anywhere}.dshModelServicePreview{border:.5px solid var(--dsw-alias-border-l3);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}.dshModelServicePreviewRow{display:grid;grid-template-columns:minmax(90px,.7fr) minmax(0,1fr) minmax(0,1fr);gap:8px;font-size:12px;line-height:18px}.dshModelServicePreviewRow span{overflow-wrap:anywhere}.dshModelServicePreviewLabel{color:var(--dsw-alias-label-secondary)}
      .dshModelServiceManual{gap:12px}.dshModelServiceManual h3{margin:0}.dshModelServiceManualRow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.dshModelServiceManualLabel{width:80px;flex-shrink:0;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:20px}.dshModelServiceManualValue{flex:1;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:20px;word-break:break-all;user-select:all}.dshModelServiceManualGroup{display:flex;flex-direction:column;gap:4px}.dshModelServiceManualModels{display:flex;flex-wrap:wrap;gap:6px;margin:0;padding:0;list-style:none}.dshModelServiceManualModels li{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px;padding:2px 6px;border-radius:6px;background:var(--dsw-alias-bg-layer-2)}.dshModelServiceManual button:focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:3px}
      @media(max-width:560px){.dshModelServiceGrid{grid-template-columns:1fr}.dshModelServicePreviewRow{grid-template-columns:1fr}.dshModelServicePreviewRow span:first-child{font-weight:600}}
    `
    const stateText = (state, t) => ({ connected: t('connected'), 'already-connected': t('already'), 'needs-adapter': t('needsAdapter'), conflict: t('conflict'), 'read-only': t('readOnly'), 'not-connected': t('notConnected'), ready: t('ready'), skipped: t('skipped') }[state] || state)
    const writeClipboard = async value => {
      try {
        if (globalThis.navigator?.clipboard?.writeText) { await globalThis.navigator.clipboard.writeText(value); return true }
      } catch { /* Fall through to the legacy path. */ }
      try {
        const area = globalThis.document?.createElement?.('textarea')
        if (!area || !globalThis.document?.body) return false
        area.value = value; area.setAttribute?.('readonly', ''); area.style && (area.style.position = 'fixed', area.style.opacity = '0')
        globalThis.document.body.appendChild(area); area.select?.(); const ok = globalThis.document.execCommand?.('copy') === true
        area.remove?.(); return ok
      } catch { return false }
    }
    function ModelServiceSettings({ t, callApi }) {
      const [data, setData] = React.useState(null)
      const [error, setError] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [preview, setPreview] = React.useState(null)
      const [receiptId, setReceiptId] = React.useState('')
      const [status, setStatus] = React.useState('')
      const [skips, setSkips] = React.useState(new Set())
      const [openModels, setOpenModels] = React.useState({})
      const [showManualKey, setShowManualKey] = React.useState(false)
      const [copyState, setCopyState] = React.useState({ field: '', ok: true })
      const planRequest = React.useRef(0)
      const copyManual = async (field, value) => {
        const ok = await writeClipboard(value)
        setCopyState({ field, ok })
      }
      const load = React.useCallback(async signal => {
        const request = ++planRequest.current
        setPreview(null); setBusy(true); setError('')
        try {
          const next = await callApi('overview', undefined, signal)
          if (signal?.aborted || request !== planRequest.current) return
          setData(next)
          setReceiptId(next.rollbackAvailable ? next.receiptId || '' : '')
        } catch { if (!signal?.aborted && request === planRequest.current) setError('unavailable') }
        finally { if (!signal?.aborted && request === planRequest.current) setBusy(false) }
      }, [callApi])
      React.useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => { controller.abort(); planRequest.current++ } }, [load])
      const invalidatePreview = () => { planRequest.current++; setPreview(null) }
      const makePlan = async input => {
        const request = ++planRequest.current
        setBusy(true); setError(''); setStatus(''); setPreview(null)
        try {
          const plan = await callApi('plan', input)
          if (request !== planRequest.current) return
          setPreview(plan)
          if (input.action === 'connect-all') setSkips(new Set((input.skipConsumerIds ?? [])))
          setStatus('')
        } catch (failure) {
          if (request === planRequest.current) setError(failure?.code === 'MODEL_UNAVAILABLE' ? 'modelUnavailable' : 'failed')
        } finally {
          if (request === planRequest.current) setBusy(false)
        }
      }
      const connectAll = () => makePlan({ action: 'connect-all', skipConsumerIds: [...skips] })
      const apply = async () => {
        if (busy || !preview?.id) return
        if (preview.expiresAt <= Date.now()) { invalidatePreview(); setError('failed'); return }
        const planId = preview.id
        invalidatePreview(); setBusy(true); setError('')
        try { const result = await callApi('apply', { planId }); setReceiptId(result.receiptId || ''); setStatus(result.state === 'applied' ? 'applied' : 'noChanges'); await load() }
        catch (failure) { setError(failure?.code === 'CONFLICT' ? 'conflict' : 'failed') }
        finally { setBusy(false) }
      }
      const rollback = async () => {
        if (busy || !receiptId) return
        invalidatePreview(); setBusy(true); setError('')
        try { await callApi('rollback', { receiptId }); setReceiptId(''); setStatus('rolledBack'); await load() } catch { setError('conflict') } finally { setBusy(false) }
      }
      if (!data) return h('section', { className: 'dshModelService' }, h('div', { className: 'dshModelServiceHeader' }, h('div', { className: 'dshModelServiceHeaderText' }, h('h2', { className: 'dshModelServiceTitle' }, t('title')), h('p', { className: 'dshModelServiceDesc' }, error ? t(error) : t('loading')))))
      const defaultName = (selection, id) => {
        const model = data.models?.find(model => model.id === id)
        return selection?.alias || selection?.name || model?.alias || model?.name || id || t('noDefault')
      }
      const modelsFor = scope => (data.models || []).filter(model => model.capabilities?.includes(scope))
      const modelBlock = (kind, scope, emptyKey) => h('div', { className: 'dshModelServiceModelBlock' },
        h('button', { className: 'dshModelServiceToggle', type: 'button', 'aria-expanded': !!openModels[kind], 'data-testid': `model-service-${kind}-models-toggle`,
          onClick: () => setOpenModels(current => ({ ...current, [kind]: !current[kind] })) }, openModels[kind] ? t('hideModels') : t('viewAllModels')),
        openModels[kind] && (modelsFor(scope).length
          ? h('ul', { className: 'dshModelServiceModelList', 'data-testid': `model-service-${kind}-models` }, modelsFor(scope).map(model => h('li', { key: model.id }, model.alias || model.name || model.id)))
          : h('p', { className: 'dshModelServiceNotice', 'data-testid': `model-service-${kind}-models-empty` }, t(emptyKey))))
      const videoModels = data.video?.models || []
      const videoBlock = h('div', { className: 'dshModelServiceModelBlock' },
        h('button', { className: 'dshModelServiceToggle', type: 'button', 'aria-expanded': !!openModels.video, 'data-testid': 'model-service-video-models-toggle',
          onClick: () => setOpenModels(current => ({ ...current, video: !current.video })) }, openModels.video ? t('hideModels') : t('viewAllModels')),
        openModels.video && (videoModels.length
          ? h('ul', { className: 'dshModelServiceModelList', 'data-testid': 'model-service-video-models' }, videoModels.map(model => h('li', { key: model.id },
            model.name && model.name !== model.id ? `${model.name} · ${model.id}` : model.id,
            h('span', { className: 'dshModelServiceCardMeta' }, ` — ${t('videoSource')}: ${['volcengine', 'alibaba', 'openai'].includes(model.provider) ? t(model.provider) : t('provider')}`))))
          : h('p', { className: 'dshModelServiceNotice', 'data-testid': 'model-service-video-models-empty' }, t(data.video?.reason === 'unavailable' ? 'videoCatalogUnavailable' : 'noVideoModels'))))
      const manual = data.manual && typeof data.manual.baseUrl === 'string' && typeof data.manual.apiKey === 'string' ? data.manual : null
      const manualGroups = [
        { key: 'chat', label: 'manualChatModels', ids: modelsFor('chat.completions').map(model => model.id) },
        { key: 'image', label: 'manualImageModels', ids: modelsFor('image.generate').map(model => model.id) },
        { key: 'video', label: 'manualVideoModels', ids: videoModels.map(model => model.id) }
      ].filter(group => group.ids.length > 0)
      const manualSection = h('section', { className: 'dshModelServiceCard dshModelServiceManual', 'data-testid': 'model-service-manual-config' },
        h('h3', { className: 'dshModelServiceSectionTitle' }, t('manualTitle')),
        h('p', { className: 'dshModelServiceNotice' }, t('manualDescription')),
        manual ? h(React.Fragment, null,
          h('div', { className: 'dshModelServiceManualRow' },
            h('span', { className: 'dshModelServiceManualLabel' }, t('manualAddress')),
            h('code', { className: 'dshModelServiceManualValue', 'data-testid': 'manual-address' }, manual.baseUrl),
            h('button', { className: 'dshModelServiceButton', type: 'button', 'data-testid': 'manual-copy-address', onClick: () => void copyManual('address', manual.baseUrl) }, t('manualCopy'))),
          h('div', { className: 'dshModelServiceManualRow' },
            h('span', { className: 'dshModelServiceManualLabel' }, t('manualKey')),
            h('code', { className: 'dshModelServiceManualValue', 'data-testid': 'manual-key' }, showManualKey ? manual.apiKey : '••••••••'),
            h('button', { className: 'dshModelServiceButton', type: 'button', 'data-testid': 'manual-toggle-key', 'aria-pressed': showManualKey, onClick: () => setShowManualKey(value => !value) }, t(showManualKey ? 'manualHideKey' : 'manualShowKey')),
            h('button', { className: 'dshModelServiceButton', type: 'button', 'data-testid': 'manual-copy-key', onClick: () => void copyManual('key', manual.apiKey) }, t('manualCopy'))),
          h('p', { className: 'dshModelServiceNotice' }, t('manualKeyHint')),
          manualGroups.length ? manualGroups.map(group => h('div', { key: group.key, className: 'dshModelServiceManualGroup', 'data-testid': `manual-models-${group.key}` },
            h('div', { className: 'dshModelServiceManualRow' },
              h('span', { className: 'dshModelServiceManualLabel' }, t(group.label)),
              h('button', { className: 'dshModelServiceButton', type: 'button', 'data-testid': `manual-copy-${group.key}-models`, onClick: () => void copyManual(`${group.key}-models`, group.ids.join('\n')) }, t('manualCopy'))),
            h('ul', { className: 'dshModelServiceManualModels' }, group.ids.map(id => h('li', { key: id }, id)))))
            : h('p', { className: 'dshModelServiceNotice' }, t('manualNoModels')),
          copyState.field && h('p', { className: copyState.ok ? 'dshModelServiceNotice' : 'dshModelServiceError', role: 'status', 'data-testid': 'manual-copy-status' }, t(copyState.ok ? 'manualCopied' : 'manualCopyFailed')))
          : h('p', { className: 'dshModelServiceNotice', 'data-testid': 'manual-unavailable' }, t('manualUnavailable')))
      return h('section', { className: 'dshModelService', 'data-testid': 'desktop-model-service-settings' },
        h('div', { className: 'dshModelServiceHeader' }, h('div', { className: 'dshModelServiceHeaderText' }, h('h2', { className: 'dshModelServiceTitle' }, t('title')), h('p', { className: 'dshModelServiceDesc' }, t('description'))), h('button', { className: 'dshModelServiceButton', type: 'button', disabled: busy, onClick: () => void load() }, t('refresh'))),
        error && h('p', { className: 'dshModelServiceError', role: 'alert' }, t(error)),
        h('div', { className: 'dshModelServiceGrid' },
          h('div', { className: 'dshModelServiceCard', 'data-testid': 'model-service-chat-card' }, h('span', { className: 'dshModelServiceCardTitle' }, t('chat')), h('span', { className: 'dshModelServiceCardState' }, data.availability?.chat?.available ? `${t('provider')}: pengbao` : t('unavailableState')), h('p', { className: 'dshModelServiceNotice', 'data-testid': 'model-service-chat-default' }, `${t('chatDefault')}: ${defaultName(data.defaults?.chat, data.defaults?.chat?.model)}`), h('span', { className: 'dshModelServiceCardMeta' }, t('chatModels')), modelBlock('chat', 'chat.completions', 'noChatModels')),
          h('div', { className: 'dshModelServiceCard', 'data-testid': 'model-service-image-card' }, h('span', { className: 'dshModelServiceCardTitle' }, t('image')), h('span', { className: 'dshModelServiceCardState' }, data.availability?.image?.available ? t('availableState') : t('unavailableState')), h('p', { className: 'dshModelServiceNotice', 'data-testid': 'model-service-image-default' }, `${t('imageDefault')}: ${defaultName(data.defaults?.image, data.defaults?.image?.id)}`), h('span', { className: 'dshModelServiceCardMeta' }, t('imageModels')), modelBlock('image', 'image.generate', 'noImageModels'), data.imageCatalogStatus === 'models-unavailable' && h('p', { className: 'dshModelServiceNotice' }, t('imageModelsUnavailable'))),
          h('div', { className: 'dshModelServiceCard', 'data-testid': 'model-service-video-card' },
            h('span', { className: 'dshModelServiceCardTitle' }, t('video')),
            h('span', { className: 'dshModelServiceCardState' }, data.video?.available ? t('availableState') : t('unavailableState')),
            h('p', { className: 'dshModelServiceNotice' }, `${t('videoCount')}: ${videoModels.length}`),
            h('p', { className: 'dshModelServiceNotice', 'data-testid': 'model-service-video-default' },
              `${t('videoDefault')}: ${videoModels.find(model => model.id === data.video?.defaultModel)?.name || data.video?.defaultModel || t('noDefault')}`),
            h('span', { className: 'dshModelServiceCardMeta' }, t('videoModels')), videoBlock)),
        manualSection,
        h('div', { className: 'dshModelServiceSection' }, h('span', { className: 'dshModelServiceSectionTitle' }, t('consumers')), data.consumers?.some(consumer => consumer.adapter === 'facade' && consumer.state === 'not-connected') && h('button', { className: 'dshModelServiceButton dshModelServicePrimary', type: 'button', disabled: busy || !data.writable, onClick: connectAll }, t('connectAll')), h('div', { className: 'dshModelServiceGrid' }, (data.consumers || []).map(consumer => h('div', { className: 'dshModelServiceCard', key: consumer.id }, h('span', { className: 'dshModelServiceCardTitle' }, consumer.id), h('span', { className: 'dshModelServiceCardMeta' }, consumer.version || t('needsAdapter')), h('span', { className: 'dshModelServiceCardState', 'data-state': consumer.state }, stateText(consumer.state, t)), consumer.state === 'not-connected' && h('button', { className: 'dshModelServiceButton', type: 'button', disabled: busy || !data.writable, onClick: () => void makePlan({ action: 'connect', consumerId: consumer.id }) }, t('connect')))))),
        preview && h('div', { className: 'dshModelServicePreview', role: 'dialog', 'aria-label': t('checkConfiguration') }, h('strong', null, t('checkConfiguration')), preview.candidates?.map(candidate => { const checked = candidate.state !== 'skipped' && !skips.has(candidate.id); const disabled = busy || candidate.state === 'conflict' || candidate.state === 'already-connected'; const onChange = event => { const next = new Set(skips); event.target.checked ? next.delete(candidate.id) : next.add(candidate.id); setSkips(next); void makePlan({ action: 'connect-all', skipConsumerIds: [...next] }) }; return h('label', { key: candidate.id, className: 'dshModelServiceNotice' }, h('input', { type: 'checkbox', checked, disabled, onChange }), ` ${candidate.id}: ${t(candidate.state === 'conflict' ? 'conflict' : candidate.state === 'skipped' ? 'skipped' : candidate.state === 'ready' ? 'ready' : 'connected')}`) }), preview.changes?.length ? preview.changes.map((change, index) => h('div', { className: 'dshModelServicePreviewRow', key: index }, h('span', { className: 'dshModelServicePreviewLabel' }, change.path.join('.')), h('span', null, `${t('from')}: ${change.before && typeof change.before === 'object' ? JSON.stringify(change.before) : String(change.before ?? t('noModel'))}`), h('span', null, `${t('to')}: ${change.after && typeof change.after === 'object' ? JSON.stringify(change.after) : String(change.after ?? t('noModel'))}`))) : h('p', { className: 'dshModelServiceNotice' }, t('noChanges')), h('p', { className: 'dshModelServiceNotice' }, t('expires')), h('div', { className: 'dshModelServiceActions' }, h('button', { className: 'dshModelServiceButton', type: 'button', disabled: busy, onClick: invalidatePreview }, t('cancel')), h('button', { className: 'dshModelServiceButton dshModelServicePrimary', type: 'button', disabled: busy, onClick: () => void apply() }, busy ? t('applying') : t('apply')))),
        h('div', { className: 'dshModelServiceActions' }, status && h('span', { className: 'dshModelServiceNotice', role: 'status' }, t(status)), receiptId && h('button', { className: 'dshModelServiceButton', type: 'button', disabled: busy, onClick: () => void rollback() }, t('rollback'))))
    }
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const callApi = async (endpoint, payload, signal) => {
          const options = { method: endpoint === 'overview' ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store', signal }
          if (payload !== undefined) { options.headers = { 'Content-Type': 'application/json' }; options.body = JSON.stringify(payload) }
          const response = await fetch(`/api/model-service.${endpoint}`, options)
          const text = await response.text(); let data
          try { data = text ? JSON.parse(text) : {} } catch { throw { code: 'unavailable' } }
          if (!response.ok) throw data
          return data
        }
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'model service locale')
        ctx.effect(() => { if (document.querySelector('style[data-plugin-css="pengbao-desktop-model-service"]')) return; const style = document.createElement('style'); style.dataset.pluginCss = 'pengbao-desktop-model-service'; style.textContent = css; document.head.appendChild(style); return () => style.remove() }, 'model service styles')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: 'desktop-model-service', order: -90, locale: NS, label: () => t('title'), inject: () => ({ t, callApi }) }, ModelServiceSettings))
      }
    }
  }
})
