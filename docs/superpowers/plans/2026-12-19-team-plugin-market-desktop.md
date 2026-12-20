# 桌面端团队插件市场实施计划（pengbao-desktop）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把插件页「发现」标签替换为「团队」标签：通过本机回环代理 + 账号 JWT 展示鹏宝团队插件目录，支持发布已安装插件（权限 grants 对齐鹏宝 AI）、安装/更新/卸载，并同步升级工作台发布的权限选项。

**Architecture:** 复制工作台市场的三层结构：(1) 主进程 `PengbaoGateway` 新增 `/desktop-plugins/*` 回环能力租约代理和 `pengbao-team-plugins.patch.yml` 托管覆盖；(2) 新 Host 插件 `packages/pengbao-desktop-team-plugins` 提供目录/发布/安装路由与会话缓存；(3) 客户端注册 `plugins.tab` 的「团队」标签，并在 product patch 禁用实验性 `ui-plugin-market`（原「发现」）。（安装底层复用 `pluginManager.installBundle/removeBundle` 与 generation 投影。）

**Tech Stack:** Electron 主进程 TypeScript、Node `fetch`/HTTP、Cordis 插件（ESM）、React（`h()`，现有 client.js 风格）、Vitest。

**Spec:** `docs/superpowers/specs/2026-12-19-team-plugin-market-design.md`（本计划所有路径默认相对 `/Users/zstep/Documents/Codes/Pengtai/pengbao-desktop`）

## Global Constraints

- 上游 URL：`${PENGBAO_PRODUCT.serverUrl}/api/desktop/plugins`，回环路由前缀 `/desktop-plugins`；账号 JWT 只留在主进程，渲染进程/Host 只拿每启动随机的 capability token。
- 团队插件页面必须能对旧后端 fail-safe：`/audience` 无 `capabilities.accessGrants === true` 时只提供「全部同事/指定群组/仅自己」，不得把指定人/团队降级为公开；界面提示需更新服务端。
- 发布包：`.tgz`（ustar+gzip，`package/` 根），≤ 8 MiB 压缩、≤ 64 MiB 解压、≤ 4000 文件；排除 `node_modules`/`.git`/`.DS_Store`/`Thumbs.db`；拒绝符号链接/特殊文件。
- 可发布来源仅：profile 已安装的第三方插件 bundle（排除 `@deepseek-ai/*`、`dshmarket`、桌面内置包）。
- 安装来源冲突：团队市场安装记录（`market-installs.json`）匹配可直接更新；同名包来自其他来源或本地被改动需 `409 confirmation_required` 由用户确认替换；卸载只处理有团队市场记录的包。
- dshmarket 社区插件市场及其「插件市场」标签保持不动；禁用仅针对 `ui-plugin-market`（发现）行。
- 所有测试命令在 pengbao-desktop 根目录运行。

## Review Focus

- 禁用 `ui-plugin-market` 后，已初始化 profile（bundle 仍在 `dsh.profile.bundles`）也不显示「发现」；`plugin-market` 服务仍保持可用。
- 旧后端（无 `capabilities.accessGrants`）上发布对话框不能发送 `accessGrants`，且公开/指定范围状态不能意外变成公开。
- 团队市场安装/卸载只影响记录过的包；同名来自本地/dshmarket 的安装未被记录时不会静默覆盖。
- 回环代理必须拒绝 Origin/跨站 Host/错误 token，不能把 capability token 或账号 JWT 写入日志/磁盘（overlay 文件 0600）。
- 代理响应不得转发上游 `content-length`（fetch 自动解压后长度不同会截断响应）。

---

### Task 1: 代理参数化与 `/desktop-plugins` 网关租约

**Files:**
- Modify: `src/main/enterprise/workbench-market-proxy.ts`
- Modify: `src/main/enterprise/gateway.ts`
- Test: `test/enterprise-team-plugin-market-proxy.test.ts`

**Interfaces:**
- Consumes: 现有 `createWorkbenchMarketProxy(options)`、`PengbaoWorkbenchMarketLease`
- Produces:
  - `createWorkbenchMarketProxy(options & { routePrefix?: string })`：`routePrefix` 默认 `'/desktop-workbenches'`，必须匹配 `/^\/[a-z0-9-]+$/`；租约 `baseUrl = http://${authority}${routePrefix}`，路由校验使用该前缀，`LOOPBACK_BASE` 正则按前缀生成；其余鉴权/转发/响应逻辑不变。
  - `PengbaoGateway` 新增 `createTeamPluginMarketLease(): PengbaoWorkbenchMarketLease`；`teamPluginMarketUpstreamUrl?: string` 可选 option；网关 stop 时停止两个代理；`/desktop-plugins` 与 `/desktop-plugins/...` 路由分派给插件代理，上游默认 `${PENGBAO_PRODUCT.serverUrl}/api/desktop/plugins`。

- [ ] **Step 1: 写失败测试 `test/enterprise-team-plugin-market-proxy.test.ts`**

模式复用 `test/enterprise-workbench-market-proxy.test.ts`（`gatewayWith(fetchImpl, { workbenchMarketUpstreamUrl, teamPluginMarketUpstreamUrl: 'https://pengbao.example/api/desktop/plugins' })`）。用例：
- `test_team_plugin_lease_proxies_catalog_and_users`: `gateway.createTeamPluginMarketLease()` 的 `baseUrl === ${gateway.url}/desktop-plugins`；带 capability token 请求 `/desktop-plugins/catalog?cache=1` 返回 200、上游收到 `https://pengbao.example/api/desktop/plugins/catalog?cache=1` 与 `Authorization: Bearer private-account-jwt`；请求 `/desktop-plugins/users?query=ali` 转发正确。
- `test_team_plugin_proxy_auth_and_route_isolation`: 无/错 token 401；旧 `/desktop-workbenches/catalog` 用插件 lease token 401；插件路由不会命中工作台上游。
- `test_team_plugin_proxy_streams_decoded_body_without_content_length`: 模拟 fetch 解压后 body 大于上游 `content-length`，响应无 `content-length` 且完整 body 返回（回归刚修复的截断 bug）。
- `test_team_plugin_lease_revoke_and_gateway_stop`: `lease.revoke()` 后 401；`gateway.stop()` 后请求失败/503。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/enterprise-team-plugin-market-proxy.test.ts`
Expected: FAIL（`createTeamPluginMarketLease` 不存在/404）

- [ ] **Step 3: 实现代理参数化与网关分派**

- `workbench-market-proxy.ts`：定义 `DEFAULT_ROUTE_PREFIX = '/desktop-workbenches'`；把 `ROUTE_PREFIX` 常量换成 `const routePrefix = options.routePrefix ?? DEFAULT_ROUTE_PREFIX`，校验 `if (!/^\/[a-z0-9-]+$/.test(routePrefix)) throw new Error('Invalid workbench market route prefix')`；`createLease` 的 baseUrl 用 `routePrefix`；`validLease` 的 `LOOPBACK_BASE` 改为 `new RegExp('^http://127\\.0\\.0\\.1:(\\d{1,5})' + routePrefix.replace(/-/g, '\\-') + '$', 'u')`（或等价转义）；`handle` 中的路径前缀校验与 `subpath = pathname.slice(routePrefix.length)` 同步替换。
- `gateway.ts`：接口增加 `teamPluginMarketUpstreamUrl?: string`；创建第二个代理 `teamPluginMarket`（`routePrefix: '/desktop-plugins'`，`upstreamUrl: options.teamPluginMarketUpstreamUrl ?? `${PENGBAO_PRODUCT.serverUrl}/api/desktop/plugins``，其余同工作台）；路由分派中与 `/desktop-workbenches` 并列判断 `/desktop-plugins`；返回值新增 `createTeamPluginMarketLease: () => teamPluginMarket.createLease()`；`stop` 中一并停止（await Promise.all / 保持顺序并忽略已停止代理）。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/enterprise-team-plugin-market-proxy.test.ts test/enterprise-workbench-market-proxy.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit**

```bash
git add src/main/enterprise/workbench-market-proxy.ts src/main/enterprise/gateway.ts test/enterprise-team-plugin-market-proxy.test.ts
git commit -m "feat(enterprise): add loopback proxy lease for team plugin market"
```

---

### Task 2: 团队插件市场托管补丁与账号生命周期

**Files:**
- Create: `src/main/enterprise/team-plugin-market-overlay.ts`
- Modify: `src/main/shell/app.ts`
- Test: `test/pengbao-team-plugin-market-overlay.test.ts`、`test/pengbao-account-teardown.test.ts`

**Interfaces:**
- Consumes: Task 1 `gateway.createTeamPluginMarketLease()`
- Produces:
  - `pengbaoTeamPluginMarketOverlayText(lease: PengbaoWorkbenchMarketLease): string`
  - `preparePengbaoTeamPluginMarketOverlay(dshHome: string, lease: PengbaoWorkbenchMarketLease): Promise<string>`
  - `removePengbaoTeamPluginMarketOverlay(dshHome: string): Promise<void>`
  - 写入 `dshHome/pengbao-team-plugins.patch.yml`，行 id/name `pengbao-desktop-team-plugins`，config：`root: !!js dshHomePath('desktop-team-plugins')`、`catalogUrl: ${lease.baseUrl}/catalog`、`marketBaseUrl: ${lease.baseUrl}/`、`marketToken: ${lease.capabilityToken}`；租约校验 `baseUrl` 匹配 `^http://127\.0\.0\.1:\d{1,5}/desktop-plugins$`、token 匹配现有 `SAFE_TOKEN`。

- [ ] **Step 1: 写失败测试**

`test/pengbao-team-plugin-market-overlay.test.ts`（参照 `test/pengbao-workbench-market-overlay.test.ts`）：
- `test_overlay_text_contains_loopback_config_only`: 文本包含 `# Managed by Pengbao Desktop. Do not edit.`、`id: pengbao-desktop-team-plugins`、`catalogUrl: http://127.0.0.1:4000/desktop-plugins/catalog`、`marketBaseUrl: http://127.0.0.1:4000/desktop-plugins/`、token；不包含 JWT。
- `test_prepare_writes_0600_and_is_idempotent`: `prepare...` 写出 `pengbao-team-plugins.patch.yml`，mode `0o600`；同内容二次调用不改 mtime/内容。
- `test_rejects_invalid_lease`: 非 loopback、错误前缀（如 `/desktop-workbenches`）、短 token 抛错。
- `test_remove_deletes_overlay`: remove 后文件不存在，重复 remove 不抛错。

更新 `test/pengbao-account-teardown.test.ts` / `test/shell/product-patch-selection.test.ts` 中若断言 additionalPatchFiles 或清理列表，加入 `pengbao-team-plugins.patch.yml` 与团队插件租约清理断言（按现有 mock 形状）。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/pengbao-team-plugin-market-overlay.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现 overlay 与 `app.ts` 生命周期**

- 新文件参照 `workbench-market-overlay.ts` 实现三函数（可导出 `TEAM_PLUGIN_MARKET_OVERLAY_NAME = 'pengbao-team-plugins.patch.yml'`）。
- `app.ts`：在 workbench 租约附近增加 `let teamPluginMarketLease` 与 `let teamPluginMarketPatchPath`；账号激活时创建 `const lease = gateway.createTeamPluginMarketLease()` 并 `preparePengbaoTeamPluginMarketOverlay(accountHome(), { baseUrl: lease.baseUrl, capabilityToken: lease.capabilityToken })`；`additionalPatchFiles` 追加 `teamPluginMarketPatchPath`；账号失效/退出/切换时 `lease.revoke()` 并 `removePengbaoTeamPluginMarketOverlay(accountHome())` 与清空变量；Safe Mode 分支同样移除并撤销（对照现有 workbench lease 的每个位置逐一处理）。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/pengbao-team-plugin-market-overlay.test.ts test/pengbao-account-teardown.test.ts test/shell/product-patch-selection.test.ts`
Expected: 全部 PASS

- [ ] **Step 5: Commit**

```bash
git add src/main/enterprise/team-plugin-market-overlay.ts src/main/shell/app.ts test/pengbao-team-plugin-market-overlay.test.ts test/pengbao-account-teardown.test.ts
git commit -m "feat(enterprise): mount managed team plugin market overlay"
```

---

### Task 3: 团队插件 Host 包基础与目录读取

**Files:**
- Create: `packages/pengbao-desktop-team-plugins/package.json`
- Create: `packages/pengbao-desktop-team-plugins/catalog.mjs`
- Create: `packages/pengbao-desktop-team-plugins/index.js`
- Test: `test/team-plugins-catalog.test.mjs`

**Interfaces:**
- Consumes: 网关回环路由 `/desktop-plugins/{catalog,audience,published,users,...}`（用 `marketToken` 作 Bearer）
- Produces:
  - Host 插件导出 `name = 'pengbao-desktop-team-plugins'`, `inject = ['connection']`, `Config = Schema.object({ root: Schema.string().required(), catalogUrl: Schema.string(), marketBaseUrl: Schema.string(), marketToken: Schema.string() })`
  - `catalog.mjs` 导出 `validatePluginCatalog(value): catalog`（schemaVersion 2 / kind `catalog` / source `pengbao`；categories `[{id, name:{zh,en}}]`；plugins 条目：`id/owner/repository/url/name/nameEn/packageName/description{zh,en}/category/version/license/distribution{type:'pengbao',name,version,url:'download/<slug>/<version>',sha256,/^[a-f0-9]{64}$/,bytes 1..8MiB}/visibility?/allowedGroupIds?/mine?`；未知 distribution.type 或非法条目抛 `CatalogError`），`createPluginCatalogReader({ url, fetch, cachePath, cacheKey })`（15 分钟缓存、`force/cache` 查询、2 MiB 上限、30s 超时、失败回退 stale 缓存、缓存文件 `schemaVersion:1` + `url === snapshotKey`）。
  - Host 本地路由：`GET /api/desktop-team-plugins/catalog`（代理回环 `/catalog?force=1|cache=1`，校验后返回）、`GET /api/desktop-team-plugins/audience`（原样返回 `{groups,teams,user,capabilities}`）、`GET /api/desktop-team-plugins/users?query=`（代理回环 `/users`）、`GET /api/desktop-team-plugins/published`（代理回环 `/manage`，返回 `{plugins: [...]}`）。
  - `marketFetch(url, options)`：当 `marketToken && marketBaseUrl && target.startsWith(marketBaseUrl)` 时加 `Authorization: Bearer <marketToken>`；`marketConfigured` 为 false 时目录返回 `{catalog:null, stale:false}`、其它市场路由 503。

- [ ] **Step 1: 写失败测试 `test/team-plugins-catalog.test.mjs`**

用临时目录 + stub fetch 直接导入 `packages/pengbao-desktop-team-plugins/catalog.mjs`，并用最小 Cordis ctx 模拟（参考 `test/workbench-catalog.test.mjs` / `test/team-plugins-*.test.mjs` 需要导出可在 Node 下测试的工厂；在 `index.js` 额外导出 `createTeamPluginMarket(config, deps)` 或在测试中直接调用 catalog reader）。测试：
- `test_validates_pengbao_plugin_catalog`: 合法目录通过并保留字段；缺少/非法 `distribution.sha256`、`bytes` 超 8 MiB、未知 category、非 `pengbao` source 条目抛 `CatalogError`。
- `test_cache_roundtrip_and_stale_fallback`: 首次 `read()` 成功写缓存；第二次 `{force:true}` 失败时返回 stale 缓存；无缓存时抛错；`cacheKey` 固定为 `pengbao-team-plugin-market` 时缓存文件 `url` 匹配该 key。
- `test_rates_capabilities_and_audience_forwarded`: 经 Host 路由（或导出的请求处理函数）验证 `/catalog` 带 `marketToken` 访问回环 URL、`/audience` 响应含 `capabilities.accessGrants`、`/users?query=ali` 转发 query、`/published` 转发 `/manage`。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/team-plugins-catalog.test.mjs`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现目录校验、读取与 Host 路由**

- `package.json`：`{ "name": "pengbao-desktop-team-plugins", "version": "0.1.0", "type": "module", "main": "index.js", "dependencies": {} }`（与 `pengbao-desktop-workbenches/package.json` 保持同类字段）。
- `catalog.mjs` 参照 `packages/pengbao-desktop-workbenches/catalog.mjs` 实现（但校验插件目录；缓存文件名由调用方传入 `join(config.root, 'plugin-catalog-cache.json')`）。
- `index.js` 参照 `packages/pengbao-desktop-workbenches/index.js` 的 `apply(ctx, config)` 结构：`ctx.connection.fetch.register` 四个 GET 路由；错误响应 `Response.json({error}, {status})` + `cache-control: no-store`；导出 `createTeamPluginMarket`（接收 config + 可选 deps/fetch）便于测试。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/team-plugins-catalog.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/pengbao-desktop-team-plugins/package.json packages/pengbao-desktop-team-plugins/catalog.mjs packages/pengbao-desktop-team-plugins/index.js test/team-plugins-catalog.test.mjs
git commit -m "feat(team-plugins): add host catalog and audience routes"
```

---

### Task 4: 插件打包、可发布来源与上传发布

**Files:**
- Create: `packages/pengbao-desktop-team-plugins/pack.mjs`
- Modify: `packages/pengbao-desktop-team-plugins/index.js`
- Test: `test/team-plugins-pack.test.mjs`、`test/team-plugins-upload.test.mjs`

**Interfaces:**
- Consumes: Task 3 的 `marketFetch`/配置
- Produces:
  - `packPluginDirectory(directory, manifest?): Promise<{bytes, sha256, files}>`（同工作台 `packWorkbenchDirectory` 的 ustar+gzip 逻辑、忽略与限制；返回确定性字节）
  - `resolveInstalledPluginPackage(pluginName, home = ...): Promise<{directory, manifest}>`：按 generation desired/`generation.json` → `profiles/<profile>/node_modules/<pluginName>` 查找并 `realpath`；manifest 检查通用插件规则（合法 name/version；`dsh.bundle.patch` 非空字符串且文件存在；若声明 `dsh.client` 则 `platform === 'web'`、`exports['./client']` 非空且文件存在）。
  - Host 路由：
    - `GET /api/desktop-team-plugins/installed` → `{plugins: [{ name, version, title, description, license, publishable, published? }]}`：通过 `ctx.pluginManager.listBundles()`（`ctx.inject(['pluginManager'])`）枚举 profile bundles，过滤 `@deepseek-ai/*`、`dshmarket`、桌面内置包（`pengbao-desktop-*`、`dsh-ppt-composer`、`dsh-image-generation`），只保留 `installed` 且 manifest 满足插件规则的包；`published` 来自缓存 `/manage` 里的 `packageName` 匹配。
    - `POST /api/desktop-team-plugins/upload`：body `{ pluginName, title, descriptionZh, descriptionEn?, category?, license?, accessGrants?, visibility?, groupIds? }`；Host 用 `resolveInstalledPluginPackage` 打包 → base64 → 带 token `POST ${marketBaseUrl}upload` 转发（只转发 `plugin: publicEntry` 响应）；`accessGrants` 按后端要求传递，未提供时传旧字段；捕获上游错误映射状态。打包或校验失败返回相应 4xx JSON。
  - 打包上限常量：`MAX_PACKAGE_BYTES = 8 * 1024 * 1024`，与工作台 `pack.mjs` 一致。

- [ ] **Step 1: 写失败测试**

`test/team-plugins-pack.test.mjs`：
- `test_pack_plugin_directory_excludes_node_modules_and_is_deterministic`: 构造带 `node_modules`/`.git`/嵌套文件的临时插件目录，`packPluginDirectory` 输出可 gunzip，tar 含 `package/package.json` 与入口文件、不含 `node_modules`，两次打包字节/ sha256 相同。
- `test_pack_rejects_symlinks_and_size_limit`: 含符号链接抛错；构造超过 8 MiB 内容抛错（可用 stub manifest `files` 限制或真实大文件）。
- `test_resolve_installed_plugin_accepts_host_only_and_rejects_missing_patch`: generation 目录中的合法插件可解析；缺 `dsh.bundle.patch` 文件 / 声明 client 但缺 `./client` 文件被拒绝。

`test/team-plugins-upload.test.mjs`（用 stub fetch 捕获回环 URL/headers）：
- `test_installed_lists_only_third_party_profile_bundles`: 模拟 `pluginManager.listBundles()` 返回官方 `@deepseek-ai/*`、`dshmarket`、第三方 `@team/helper`；响应只含 `@team/helper`，已发布时 `published` 正确。
- `test_upload_packs_installed_plugin_and_forwards_grants`: 调用 upload，验证回环请求 URL 为 `${baseUrl}upload`、`Authorization: Bearer <marketToken>`、body `package` 为合法 base64 tgz、`accessGrants` 被原样转发；上游 200 映射 `{plugin}`。
- `test_upload_requires_title_and_installed_plugin`: 不存在插件名 404/400；缺 title/description 400。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/team-plugins-pack.test.mjs test/team-plugins-upload.test.mjs`
Expected: FAIL

- [ ] **Step 3: 实现打包、来源解析与上传路由**

- `pack.mjs` 从 `packages/pengbao-desktop-workbenches/pack.mjs` 复用 tar 写入/文件迭代逻辑，改成通用插件 manifest 校验；拒绝符号链接/特殊文件；忽略 `node_modules`/`.git`/`.DS_Store`/`Thumbs.db`。
- `index.js`：注入 `pluginManager` 获取 `listBundles()`（参考 workbenches `index.js` 的 `lifecycleManager` 与 `ctx.inject(['pluginManager'])`）；上传路由先校验字段长度（title 1..80、descriptionZh 1..2000、descriptionEn ≤2000、license ≤64）与 base64 长度，再转发；上游错误解析 `error`/`detail` 字段返回可读消息。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/team-plugins-pack.test.mjs test/team-plugins-upload.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/pengbao-desktop-team-plugins/pack.mjs packages/pengbao-desktop-team-plugins/index.js test/team-plugins-pack.test.mjs test/team-plugins-upload.test.mjs
git commit -m "feat(team-plugins): pack and publish installed plugins"
```

---

### Task 5: 插件安装、更新、卸载与来源记录

**Files:**
- Create: `packages/pengbao-desktop-team-plugins/market-install.mjs`
- Modify: `packages/pengbao-desktop-team-plugins/index.js`
- Test: `test/team-plugins-install.test.mjs`

**Interfaces:**
- Consumes: Task 3 catalog reader、Task 4 配置/`marketFetch`
- Produces:
  - `resolvePluginInstallTarget(entry, { fetchImpl, marketBaseUrl, temporaryRoot })`：校验 `distribution.type === 'pengbao'`、URL 同 origin 且位于 marketBaseUrl 下、`bytes` ≤ 8 MiB、`sha256`；带 token 下载（≤8 MiB）→ 校验 byte 长度与 sha256 → `readPackedManifest` 校验 `package/package.json` 的 `name === distribution.name`、`version === distribution.version` → 写入临时 `.tgz`，返回 `{ pluginSpec: 'file:<tmp>', expectedPluginName, expectedVersion, cleanup }`。
  - `createPluginInstallStore(root)` 读写 `market-installs.json`（`{ version: 1, installs: { [catalogId]: { pluginName, version, fingerprint, installedAt } } }`，原子写）。
  - `fingerprintPluginDirectory(directory)`（对包目录排除 `node_modules`/`.git` 后按路径排序计算 sha256，用于本地改动检测）。
  - Host 路由：
    - `POST /api/desktop-team-plugins/market-install` body `{ id, confirmedReplacement? }`：读目录条目（允许 stale 缓存）→ 未找到 404 → 解析目标 → 若同名 bundle 已安装且无团队市场记录，或记录 fingerprint 与当前安装 fingerprint 不同且未确认 → `409 { code:'confirmation_required', updateRisk:'replacement'|'modified' }`；否则 `pluginManager.installBundle(target.pluginSpec, { enabled: true, expectedName, expectedVersion, replace: <已存在> })`；成功（`result.bundle === expected`）记录 `{ pluginName, version, fingerprint }`；返回 `{ result, application, restartRequired, ... }`（复用工作台 lifecycle 响应规则：failed/cancelled → 409，restart-required 根据 `generationBackend.readRestartStatus()` 或 result 判断）；`finally` 清理临时文件。
    - `POST /api/desktop-team-plugins/market-uninstall` body `{ id }`：无团队市场记录 404；`manager.listBundles()` 无该包 → `forget(id)` 返回 applied；否则 `manager.removeBundle(name)`，applied 后 `forget(id)`；失败返回错误。
    - `GET /api/desktop-team-plugins/market-installs`（可选只读调试/客户端状态）：返回记录与 catalogId→pluginName 映射。

- [ ] **Step 1: 写失败测试 `test/team-plugins-install.test.mjs`**

用 fake `pluginManager`（`listBundles`、`installBundle`、`removeBundle`）、fake fetch 返回合法 tgz（参考 `test/workbench-market-install.test.mjs` 的 tar 构造）测试：
- `test_install_resolves_sha256_and_installs_expected_version`: 成功下载校验后调用 `installBundle`，`pluginSpec` 以 `file:` 开头、`expectedName/expectedVersion` 正确、记录写入 `market-installs.json`，临时文件被清理。
- `test_install_rejects_bad_hash_size_and_manifest`: sha256 不符 / bytes 不符 / manifest 名称或版本不符 → 502 且不调用 `installBundle`。
- `test_install_requires_confirmation_for_existing_foreign_or_modified`: 同名 bundle 已安装且无记录 → 409 `confirmation_required`；有记录但本地 fingerprint 改变且未确认 → 409；`confirmedReplacement: true` 后安装成功并更新记录。
- `test_uninstall_only_removes_recorded_package`: 无记录 404；有记录且 bundle 存在调用 `removeBundle` 后 forget；bundle 已不存在时 forget 并返回 applied。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/team-plugins-install.test.mjs`
Expected: FAIL

- [ ] **Step 3: 实现安装模块与路由**

- 参照 `packages/pengbao-desktop-workbenches/market-install.mjs` 的下载校验、错误类型与 `createMarketInstallStore`；在 `index.js` 中 `ctx.inject(['pluginManager'])` 注册 market-install/market-uninstall 路由；注入 `generationBackend`（`ctx.inject(['profileBundlePackageBackend'])` 同 workbenches 读取 restart status）；校验请求体 id 格式 `/^pengbao\/[a-z0-9][a-z0-9._-]{0,99}$/`。
- 安装成功后更新已发布状态缓存并返回；所有错误使用 `{ error, code? }` JSON 与 `cache-control: no-store`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/team-plugins-install.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/pengbao-desktop-team-plugins/market-install.mjs packages/pengbao-desktop-team-plugins/index.js test/team-plugins-install.test.mjs
git commit -m "feat(team-plugins): install and uninstall team plugin packages"
```

---

### Task 6: 团队插件客户端标签与发布对话框

**Files:**
- Create: `packages/pengbao-desktop-team-plugins/client.js`
- Modify: `packages/pengbao-desktop-workbenches/client.js`（发布对话框权限选项升级）
- Modify: `packages/pengbao-desktop-workbenches/index.js`（新增 `/users` 代理与上传 grants 支持，若客户端需要）
- Test: `test/team-plugins-client.test.mjs`、`test/workbench-client.test.mjs`

**Interfaces:**
- Consumes: Task 3/4/5 Host 路由；`plugins.tab` slot（`ctx.slots.register({ name:'plugins.tab', id:'team-plugins', order: 20, label: () => t('team'), locale: ..., inject: () => ({}) }, TeamPluginsTab)`）
- Produces:
  - 「团队」tab 组件：加载 `GET /api/desktop-team-plugins/catalog`、`/installed`、`/published`、`/audience`；渲染搜索/分类/刷新、卡片列表（标题、发布者、版本、简介、可见性标签、安装/更新/卸载/已安装按钮、发布/已发布按钮）；错误态「团队插件市场暂时无法读取」+ 重试；空态文案。
  - 发布对话框（`h()` React 组件）：从 `/installed` 选择插件；预填标题/简介（package.json description）/license；分类下拉（来自 catalog categories）；权限选择器：
    - 若 `audience.capabilities?.accessGrants === true`：选项「公开」「仅自己」「指定范围」；指定范围下维护 `users`（通过 `/api/desktop-team-plugins/users?query=` 搜索添加）、`teams`、`groups`（来自 audience，普通用户只显示自己所属）；生成 grants：公开 → `[{principal_type:'user',principal_id:'*',permission:'read'}]`；仅自己 → `[]`；指定范围 → 具体 grants（去重；空则拒绝并提示）。
    - 否则：只提供「全部同事 / 指定群组 / 仅自己」，提交旧 `visibility`/`groupIds`；显示「服务端暂不支持指定人与团队权限」提示。
    - 提交 `POST /api/desktop-team-plugins/upload`（含 `pluginName,title,descriptionZh,descriptionEn,category,license,accessGrants` 或旧字段）；成功刷新目录/已发布状态并提示；失败展示服务端详情。
  - 安装/更新/卸载交互：调用 `/market-install`（遇 `409 code=confirmation_required` 弹确认后带 `confirmedReplacement:true` 重试；`restartRequired` 显示重启提示并触发现有重启入口/提示）；`/market-uninstall`。
  - 工作台发布对话框（`packages/pengbao-desktop-workbenches/client.js`）：读取 `/api/desktop-workbenches/audience`，按同一能力判断提供新权限选项并提交 `accessGrants`；旧后端回退原 `visibility/groupIds` 选项。`packages/pengbao-desktop-workbenches/index.js` 增加 `GET /api/desktop-workbenches/users`（代理回环 `/users`）和上传 payload 对 `accessGrants` 的透传（若原实现只转发允许字段则补齐）。

- [ ] **Step 1: 写失败测试**

`test/team-plugins-client.test.mjs`（参考 `test/workbench-client.test.mjs` 的 fake React/slot 注册方式；如难以直接渲染，可导出 `buildVisibilityGrants(state)`、`permissionOptions(audience)` 等纯函数并从 client.js 导出供测试）：
- `test_registers_team_plugins_tab`: 模拟 `ctx.slots.register` 捕获调用参数：`name === 'plugins.tab'`、`id === 'team-plugins'`、中文 label `团队`/英文 `Team`。
- `test_visibility_grants_public_private_and_selected`: 公开 → wildcard grant；仅自己 → `[]`；指定范围生成用户/群组/团队 grants 且去重；空指定范围抛错/禁用提交。
- `test_legacy_backend_hides_selected_scope`: `audience` 无 capability 时选项仅旧三项且提交旧 `visibility/groupIds`。
- `test_publish_dialog_uploads_and_install_confirmation`: stub fetch 验证上传 body、409 `confirmation_required` 时给出确认提示后带 `confirmedReplacement` 重试、restartRequired 渲染重启提示。
- `test_catalog_error_offers_retry`: 目录失败显示错误与重试按钮。

更新 `test/workbench-client.test.mjs`：新增断言工作台发布选项在 `capabilities.accessGrants` 时生成 grants，旧后端时保留旧选项。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/team-plugins-client.test.mjs`
Expected: FAIL（文件/导出不存在）

- [ ] **Step 3: 实现客户端 UI 与工作台权限选项**

按现有 `packages/pengbao-desktop-workbenches/client.js` / `packages/pengbao-desktop-market-installer/client.js` 的 React `h`、i18n `tr()`、CSS 注入风格实现；把权限辅助函数导出（`export function buildVisibilityGrants(...)`、`export function permissionOptions(audience)`）便于单测；复用现有 `/api/plugins` 或 plugin manager 的更新/重启提示机制（参考工作台 client 的重启提示按钮）。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run test/team-plugins-client.test.mjs test/workbench-client.test.mjs test/workbench-catalog.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add packages/pengbao-desktop-team-plugins/client.js packages/pengbao-desktop-workbenches/client.js packages/pengbao-desktop-workbenches/index.js test/team-plugins-client.test.mjs test/workbench-client.test.mjs
git commit -m "feat(team-plugins): add team plugins tab and publish dialog"
```

---

### Task 7: 挂载 Host 包、禁用「发现」标签并整体验证

**Files:**
- Modify: `src/main/shell/product-patch.ts`
- Modify: `package.json`（依赖 `"pengbao-desktop-team-plugins": "file:packages/pengbao-desktop-team-plugins"`）
- Modify: `package-lock.json`（`npm install --package-lock-only` 或与仓库一致的锁更新方式）
- Test: `test/shell/product-patch-selection.test.ts`（或现有 product patch 测试）、新增/更新 `test/team-plugins-product-patch.test.ts`

**Interfaces:**
- Consumes: Task 1-6
- Produces:
  - `DESKTOP_PRODUCT_PATCH_BASE_ENTRIES` 增加 `{ id: 'ui-plugin-market', disabled: true }`
  - `desktopNormalRows()` 增加 `{ id: 'pengbao-desktop-team-plugins', name: 'pengbao-desktop-team-plugins', config: { root: jsExpr("dshHomePath('desktop-team-plugins')") } }`
  - 构建依赖包含新包

- [ ] **Step 1: 写失败测试**

在 product patch 测试中断言：
- `test_disables_experimental_discover_tab`: 生成的 product patch 包含 `id: ui-plugin-market` 且 `disabled: true`，同时不包含禁用 `plugin-market` 行。
- `test_mounts_team_plugins_row`: desktop 模式包含 `pengbao-desktop-team-plugins` 行与 `root` js 表达式；Safe Mode 不包含。
- `test_package_manifest_has_team_plugins_dependency`: `package.json` 的 dependencies 含 `pengbao-desktop-team-plugins: file:packages/pengbao-desktop-team-plugins`。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run test/shell/product-patch-selection.test.ts`（及新增测试文件）
Expected: FAIL（缺禁用行/新行/依赖）

- [ ] **Step 3: 修改 product-patch、依赖与锁文件**

按 Interfaces 修改；运行 `npm install --package-lock-only --ignore-scripts` 更新 `package-lock.json`（若仓库要求完整 `npm install` 则执行并确认 lock 只增加新 workspace 链接）。

- [ ] **Step 4: 运行相关测试与类型检查**

Run: `npx vitest run test/shell/product-patch-selection.test.ts test/pengbao-team-plugin-market-overlay.test.ts test/enterprise-team-plugin-market-proxy.test.ts test/team-plugins-catalog.test.mjs test/team-plugins-pack.test.mjs test/team-plugins-upload.test.mjs test/team-plugins-install.test.mjs test/team-plugins-client.test.mjs`
Expected: 全部 PASS
Run: `npx tsc --noEmit`（或仓库既有 typecheck 脚本，查 `package.json`）
Expected: 通过

- [ ] **Step 5: Commit**

```bash
git add src/main/shell/product-patch.ts package.json package-lock.json test/shell/product-patch-selection.test.ts test/team-plugins-product-patch.test.ts
git commit -m "feat(desktop): mount team plugin market and replace discover tab"
```