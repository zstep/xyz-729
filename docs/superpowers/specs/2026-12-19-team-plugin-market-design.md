# 团队插件市场与统一可见权限设计

## 背景与目标

插件页顶部现有四个标签：**已安装 / 插件市场 / 发现 / 连接器**。其中「插件市场」是默认安装的 dshmarket 社区市场，「发现」是实验性自定义索引页面（`@deepseek-ai/dsh-experimental-plugin-market-bundle` 的 `ui-plugin-market`）。

目标：

1. 把插件页的「发现」标签替换为「**团队**」标签，展示鹏宝自己的团队插件目录。dshmarket 社区插件市场保持现状：不接管、不加权限、不参与管理。
2. 已安装插件可以发布到团队插件目录，发布时设置可见范围；同类能力也覆盖工作台市场。
3. 权限选项对齐鹏宝 AI 的 AccessControl：**公开 / 指定人 / 指定团队 / 仅自己**（指定范围内部可以同时包含多个用户、群组和团队）。管理员可见并可管理全部资源。
4. 鹏宝 AI 网页端（open-webui）新增「团队资源」管理页面，发布者管理自己发布的插件和工作台，管理员管理全部；修改可见范围、删除发布。

## 非目标

- 不修改 dshmarket 社区市场的目录源、安装逻辑、UI 或默认安装行为。
- 不给社区插件增加可见性/审核/管理。
- 不改变工作台「制作我的工作台」的本地开发与自测流程。
- 不在桌面端保存权限表或账号 JWT；ACL 只由鹏宝 AI 后端判定。
- 不做插件审核流、版本回滚或团队评论/评分。

## 反目标

- 桌面端无法通过团队目录安装带鉴权的 `.tgz`（dshmarket 私有目录不支持鉴权 tarball），不再是限制条件——团队插件页面自己接管安装。
- 旧版工作台条目（`visibility`/`allowedGroupIds` 字段）不能因为升级而不可见或无法安装。
- 现有 dshmarket 已安装插件、社区市场更新提示不能被影响。

## 约束与现有基础

- **桌面端工作台市场模式**（已存在）：
  - 主进程 `PengbaoGateway` 提供回环租约代理（`src/main/enterprise/workbench-market-proxy.ts`）：`createLease()` 发放每启动随机的 capability token；请求校验 loopback Host、无 Origin/跨站头、精确 `Authorization: Bearer <token>`；转发时注入账号 JWT，只转发 `content-type`/`accept`，剥离重定向；上游为 `${PENGBAO_PRODUCT.serverUrl}/api/desktop/workbenches`。
  - `app.ts` 在账号激活时创建租约、写入 `pengbao-workbench-market.patch.yml`（仅含回环 `catalogUrl`/`marketBaseUrl` 和 capability token），作为 additional patch 传给 Host；失效/退出/Safe Mode 时撤销租约并删除文件。
  - `packages/pengbao-desktop-workbenches` 是 Host 插件，`inject=['connection']`，注册 `/api/desktop-workbenches/*` 路由；客户端用 `marketToken` 请求回环网关。安装走 `profileBundlePackageBackend`/`desktopPnpm` 的 isolated generation（`installWorkbenchGeneration`、`removeWorkbenchGeneration`），并记录 `market-installs.json`；发布通过 `pack.mjs` 打包（ustar+gzip，8 MiB 上限，排除 `node_modules`/`.git`，拒绝符号链接）。
- **插件页标签**：`plugins.tab` 是 `@deepseek-ai/dsh-client-ui-plugin-manager` 声明的 root list slot。任何客户端插件可通过 `ctx.slots.register({ name: 'plugins.tab', id, order, label, inject }, Component)` 注册标签，渲染 props 包含 `install/update/openPackage/news` 及自定义 inject。实验性「发现」由 `ui-plugin-market` 行注册（id `discover`，locale `pluginMarket`）。
- **替换「发现」**：在 `src/main/shell/product-patch.ts` 的 `DESKTOP_PRODUCT_PATCH_BASE_ENTRIES` 加入 `{ id: 'ui-plugin-market', disabled: true }` 即可对所有 profile（含已初始化 profile）隐藏发现标签，同时保留 `plugin-market` 服务（供 `plugin_market` 工具使用）。`plugin-market-defaults.ts` 的 bundle 种子逻辑可以保留，也可停止为未来的 profile 追加实验 bundle；现有 profile 的 bundle 已在 `dsh.profile.bundles` 中，禁用行覆盖即可生效。
- **插件安装能力**：`desktopPnpm` 当前暴露 `installWorkbenchGeneration(request, invokingDir, signal)`（`request.pluginSpec` 支持 `file:/abs/package.tgz`，需 `expectedPluginName`、`expectedVersion`）和 `removeWorkbenchGeneration(pluginName, ...)`；底层为 `profileBundlePackageBackend.install`，一次只允许一个 pnpm 操作。已安装 plugins 位于 `profiles/<profile>/package.json` 的 `dsh.profile.bundles` 与 `dsh.desktop.generationProjection.plugins`，包目录在 `profiles/.generations/live/<id>/node_modules/<name>`（回退 `profiles/<profile>/node_modules/<name>`）。
- **鹏宝 AI 后端**（open-webui，`origin/prod`）：
  - `backend/open_webui/routers/desktop_workbenches.py` 挂在 `/api/desktop/workbenches`，以 OSS（S3）保存 `pengbao/workbenches/catalog.json` 与 `packages/<slug>/<version>-<hash>.tgz`；`GET /catalog`、`GET /audience`、`POST /upload`（base64 tgz + 元数据）、`GET /download/{slug}/{version}`；现有可见性为 `everyone/groups/private`（`allowedGroupIds`）。
  - 权限基础设施：`models/access_grants.py` 定义主干表示 `user|group|team` + `principal_id` + `read|write`，公开 = `user:* read`，仅自己 = 空 grants；`AccessGrants.has_access` 支持用户、继承群组、团队；`AccessControl.svelte`/`AccessControlModal.svelte` 提供公开/私有与可添加用户/群组/团队的授权列表 UI；`utils/access_control` 提供 `normalize_access_grants` 等。
  - 群组/团队查询：`Groups.get_groups_by_member_id(user_id, include_inherited=True)`、`Teams.get_team_ids_by_member_id`。
  - 前端：Workspace（`/workspace`）现有 Models/Knowledge/Prompts/Skills/Tools 页签；`Workspace.svelte` 控制路由和权限；API 客户端在 `src/lib/apis/<name>/index.ts`，桌面端接口用 `${WEBUI_BASE_URL}/api/desktop/...` 和 Bearer token。

## 方案选择

考虑过的路径：

- **方案 A（采用）**：桌面端新建团队插件 Host 插件 + 客户端「团队」标签，镜像工作台市场的回环代理、打包、发布、generation 安装链路；后端在 open-webui 新增 `desktop_plugins.py`，并把工作台与插件的可见性统一为 AccessGrant 形状；网页端新增 Workspace「团队资源」管理页。
- 方案 B（弃用）：复用 dshmarket 私有目录显示团队插件。dshmarket 的私有目录只支持 npm/git/GitHub Release 安装，无法安装鉴权 tarball，且发布/权限 UI 需要改第三方插件代码。
- 方案 C（弃用）：直接修改 open-webui 的 `plugin-market` 索引或废弃实验性发现页。无法满足发布和可见性需求。

## 权限模型

桌面端和鹏宝 AI 使用同一份授权表示，存于目录条目 `accessGrants`：

```json
[
  { "principal_type": "user", "principal_id": "u-123", "permission": "read" },
  { "principal_type": "group", "principal_id": "g-456", "permission": "read" },
  { "principal_type": "team", "principal_id": "t-789", "permission": "read" }
]
```

- **公开**：`[{ principal_type: "user", principal_id: "*", permission: "read" }]`。
- **仅自己**：`[]`。
- **指定人 / 指定团队 / 指定群组**：混合出现上述具体主体条目；UI 呈现为「公开」「仅自己」「指定范围（可添加用户/团队/群组）」，与 `AccessControl.svelte` 一致。工作台和插件只需要 `read` 权限（可查看、可安装/使用）。
- 只有发布者和管理员能修改 grants/删除；管理员与发布者始终可见（即使 grants 为空）。
- 群组使用继承成员关系（`include_inherited=True`）；团队按 `Teams` 成员关系。
- 非管理员发布时只能指定自己所属的群组/团队；指定用户不限制。管理员可指定任意群组/团队。
- 旧条目兼容：无 `accessGrants` 字段时按旧字段映射（`everyone` → 公开；`private` → 仅自己；`groups` + `allowedGroupIds` → 对应群组 grants）。

### 兼容与边界规则

- **前后端兼容（不允许 fail-open）**：后端 `/audience` 增加 `capabilities: { accessGrants: true }`。桌面端先读能力标记：支持时发送 `accessGrants` 并提供完整权限选项；遇到旧后端时不发送 `accessGrants`，只提供旧的「全部同事/指定群组/仅自己」并在界面提示需更新服务端，不能把指定人/团队静默降级成公开。新后端仍接受旧 `visibility` + `groupIds` 请求；`/catalog` 响应同时派生 `visibility`、`allowedGroupIds`（公开 → `everyone`；仅群组 grants → `groups` + group ids；其他受限情况 → `private`），保证旧版桌面客户端不泄露资源。
- **可发布来源**：只列出 profile 已安装的第三方插件 bundle（`dsh.profile.bundles` 中除 `@deepseek-ai/*`、`dshmarket` 和桌面内置包以外的包），取各包 generation 目录中的实际 `package.json`。桌面内置包（office/ppt/model-service 等）和官方 bundle 不提供发布入口。包名所有权仍由后端保证（同名已发布归原发布者/管理员）。
- **插件包资格**：团队插件必须是可激活的 profile bundle，要求 `package.json` 有合法 `name`/`version`、声明 `dsh.bundle.patch` 且该文件存在；若声明 `dsh.client`，要求 `platform === 'web'`、声明 `exports['./client']` 且文件存在。支持仅 Host 插件（有 bundle patch、无 client），拒绝没有 `dsh.bundle.patch` 的纯依赖包。
- **指定人选择**：两个后端路由器各增加 `GET /users?query=<text>&limit=20`（与鹏宝 AI `users/search` 同等策略：登录用户可搜索），返回 `{ users: [{ id, name, email }] }`；桌面端 Host 通过回环代理加 token 转发。`/audience` 仍返回自己的 groups/teams/user。
- **安装冲突策略**：沿用工作台市场的来源记录与 `install-evidence` 思路。记录在 `desktop-team-plugins/market-installs.json` 的包视为团队市场安装，可直接更新；同名包来自其他来源（dshmarket/本地开发）或本地内容被改动时，UI 要求用户确认替换后再安装；`/market-uninstall` 只移除团队市场记录匹配的包，否则拒绝。
- **桌面端编辑已发布条目**：桌面 Host 增加 `/published` 路由，经回环代理请求后端 `GET /manage`（仅返回自己的条目，含 `accessGrants` 和完整元数据），发布对话框用它回填并支持修改权限/元数据。`/catalog` 只含公开字段与 `mine` 标记。
- **grants 规范化**：后端在保存前统一规范化；公开通配 `user:* read` 与具体主体同时出现时，以公开为准并丢弃具体主体（客户端编辑器也会在切换公开时清除具体项，但服务端必须自洽）。`accessGrants` 存在时以它为准，旧字段只在读取没有 `accessGrants` 的条目时作为兼容映射。

## 接口契约（鹏宝 AI 后端，`/api/desktop/...`）

两个路由器共享同一套发布/管理形状，只是存储前缀、条目列表键和包校验规则不同：

| 项 | 工作台 `/api/desktop/workbenches` | 插件 `/api/desktop/plugins` |
|---|---|---|
| OSS 目录 | `pengbao/workbenches/catalog.json` | `pengbao/plugins/catalog.json` |
| 条目键 | `workbenches` | `plugins` |
| 元数据 | `title/descriptionZh/descriptionEn/category/license` | 同左 |
| 包校验 | 现有工作台 manifest 规则 | 通用插件 manifest：合法 `name`/`version`，`dsh.client.platform === 'web'`，`exports['./client']` 声明且文件存在，`dsh.bundle.patch` 声明且文件存在（若声明）；拒绝链接、`node_modules`/`.git`、超限；同样 8 MiB/64 MiB/4000 文件限制 |

公共读取：

- `GET /catalog`：返回 `{ schemaVersion: 2, kind: 'catalog', source: 'pengbao', categories, workbenches|plugins: [...] }`，只包含当前用户可见条目，按 `updatedAt` 倒序；公开条目带 `mine` 与可见性摘要（不暴露其他用户的授权明细/`ownerId`/`objectKey`）。
- `GET /audience`：返回 `{ groups: [{id,name}], teams: [{id,name}], user: {id,name,email,role} }`，供桌面发布对话框和网页端授权编辑使用。
- `GET /download/{slug}/{version}`：校验当前用户可见性后从 OSS 流式下载。

`POST /upload`：

- 请求体新增 `accessGrants`（`list[Grant]`，默认公开?）——按发布 UI 明确传；保留对旧 `visibility`/`groupIds` 的读取兼容（缺省 `accessGrants` 时按旧字段转换）。校验 grants：仅允许 `user|group|team` read；`*` 只允许出现在 `user:*` 公开 grant 且不能与具体 grant 混用；数量上限各 100；引用的主体需存在（管理员除外或都会校验）；非管理员只能指定自己所属的群组/团队。
- 其余 upsert 语义沿用工作台：包名→`slug`，`id = pengbao/<slug>`；他人已占用包名 409（管理员除外）；同版本不同 sha256 409；同版本同 digest 允许更新元数据/权限；旧版本包对象在成功后清理。
- 响应 `{ workbench | plugin: publicEntry }`。

管理端点（两个路由器相同）：

- `GET /manage`：普通用户返回自己发布的条目（含 `accessGrants`、`ownerId` 等管理字段）；管理员可加 `?scope=all` 返回全部（默认也返回自己；`all` 仅管理员）。
- `POST /entries/{slug}/access`：请求体 `{ accessGrants }`，仅发布者/管理员；校验同上传；返回更新后的条目。
- `DELETE /entries/{slug}`：仅发布者/管理员；删除目录条目及对应 OSS 包对象（该 slug 当前与历史对象键；至少删除当前 `objectKey`，历史已清理）。

## 桌面端设计（pengbao-desktop）

### 主进程网关与覆盖

- 将 `workbench-market-proxy.ts` 通用的回环代理能力参数化（增加 `routePrefix`/lease base 前缀配置，保持 `/desktop-workbenches` 现有行为与测试不变），为插件市场创建第二个代理实例：
  - 路由前缀 `/desktop-plugins`，上游 `${PENGBAO_PRODUCT.serverUrl}/api/desktop/plugins`，其余鉴权/头过滤/超时/剥离重定向行为完全相同。
  - 新增 `createTeamPluginMarketLease()`，租约结构为 `baseUrl: http://<gateway-authority>/desktop-plugins` + capability token。
- `app.ts` 账号激活时同时创建两个租约；写入新的托管补丁 `pengbao-team-plugins.patch.yml`，内容仅含 `pengbao-desktop-team-plugins` 行的 `root: !!js dshHomePath('desktop-team-plugins')`、`catalogUrl: ${lease.baseUrl}/catalog`、`marketBaseUrl: ${lease.baseUrl}/`、`marketToken: ${lease.capabilityToken}`。加入 `additionalPatchFiles` 列表，退出/切换账号/Safe Mode 时撤销租约并删除文件（与工作台 overlay 生命周期一致）。

### Host 插件 `packages/pengbao-desktop-team-plugins`

- 在 `product-patch.ts` 的 `desktopNormalRows()` 中挂载（与 `pengbao-desktop-workbenches` 同级）；`inject = ['connection']`；Config `{ root, catalogUrl?, marketBaseUrl?, marketToken? }`。
- 注册本地 Host 路由 `/api/desktop-team-plugins/*`（客户端同源调用，Host 再带 capability token 请求回环网关）：
  - `GET /catalog`、`GET /audience`：经回环代理读取鹏宝目录和可授权主体（带 15 分钟缓存与失败回退缓存，复用工作台目录缓存策略/2 MiB/超时）。
  - `POST /upload`：接收客户端打包好的 base64 tgz + 元数据 + `accessGrants`，转发到回环 `/upload`。
  - `POST /market-install`：输入目录条目 `id`；Host 按条目校验 `distribution`（`pengbao` 类型、sha256、bytes、版本、包名），带 token 从回环 `/download/...` 下载到临时文件，校验后调用 `desktopPnpm.installWorkbenchGeneration({ pluginSpec: file:<tmp>, expectedPluginName, expectedVersion })`（或等价的通用 generation 安装方法，重构重命名使语义清晰但保留工作台调用），成功后记录 `desktop-team-plugins/market-installs.json`（catalogId ↔ 包名/版本），返回是否需要重启。
  - `POST /market-uninstall`：只卸载由团队市场安装且记录存在的包（调用 generation 移除接口），不删除用户会话数据。
  - `GET /installed`（或合并进 catalog 响应）：列出已安装的可发布插件元数据（包名、版本、描述、许可、是否核心/内置、是否已发布及当前条目），供发布对话框选择。定位包目录按 `resolveInstalledWorkbenchPackage` 相同的 generation → profile link 顺序，但放宽为通用插件 manifest 检查（不再要求 workbench 的 `dsh.client.inject` 包含 `pengbao-desktop-workbenches`）。
  - 打包逻辑复用/抽取 `pack.mjs` 的 `packWorkbenchDirectory` 为通用 `packPluginDirectory`；校验 8 MiB 上限、排除 `node_modules`/`.git`、拒绝链接，保持确定性 tar 输出。
- 安装/更新后交互沿用工作台市场：返回 `restartRequired`，UI 提供重启提示（复用现有 plugin manager/restart 机制）。

### 客户端 UI（`packages/pengbao-desktop-team-plugins/client.js`）

- 注册 `plugins.tab`：`id: 'team-plugins'`，`label: () => '团队'`（中英文 locale，英文 Team），`order` 放在 已安装/插件市场 之后，替代被禁用的 `discover` 位置；并确保 `ui-plugin-market` 被 product patch 禁用，顶部标签变为 **已安装 / 插件市场 / 团队 / 连接器**。
- 页面结构借鉴工作台市场并适配插件页：
  - 顶部搜索框 + 分类筛选 + 刷新按钮。
  - 列表卡片：插件名称、发布者、版本、描述、分类、可见性标记（公开/指定范围/仅自己）、安装/已安装/更新/卸载按钮；目录读取失败显示可重试的错误态。
  - 「发布插件」按钮（页头）：打开发布对话框——从已安装可发布插件列表选择源（或直接选已安装插件卡片上的「分享/发布」），预填 package.json 的 name/version/description/license，填写标题/简介/分类，选择可见范围（公开 / 仅自己 / 指定范围：可添加用户、团队、群组；候选来自 `audience` 接口；非管理员仅显示自己所属的群组/团队），点击发布后打包并调用 `POST /api/desktop-team-plugins/upload`，展示成功/失败信息。
  - 已安装插件行内也提供「发布」入口，已发布过的显示「已发布 vX」并可再次更新元数据/权限（同版本同内容 upsert）。
  - 空状态与中文/英文文案，风格与现有插件页一致。
- 团队插件与工作台的发布/权限选择器共用一套 visibility 组件逻辑（可放在团队插件包内并在工作台客户端复用，避免重复实现）。

### 工作台客户端更新

- 工作台发布对话框从现有「全部同事 / 指定群组 / 仅自己」升级为与鹏宝 AI 对齐的选项：公开 / 仅自己 / 指定范围（用户、团队、群组可混合多选），提交 `accessGrants`；读取 `/api/desktop-workbenches/audience` 获取 groups+teams。
- 旧版本后端兼容：若发送 `accessGrants` 不被旧后端支持，桌面端仍保留字段 `visibility`/`groupIds` 的转换，或仅在新桌面版本发布（版本同步更新）。

## 鹏宝 AI 网页端设计（open-webui）

- 基于 `origin/prod` 最新代码（已包含 `desktop_workbenches` 后端）开发；若不创建单独分支，先同步 prod。
- 后端：
  - 抽取工作台与插件共享模块（例如 `backend/open_webui/utils/desktop_market.py`：S3 读写、目录锁、tar/manifest 校验公共部分、访问主体解析、grants 规范化/可见性判定、slug 生成、管理端点辅助），`desktop_workbenches.py` 与新增 `desktop_plugins.py` 复用；现有响应结构与路径保持不变。
  - `desktop_plugins.py` 按上表实现并在 `main.py` 以 `/api/desktop/plugins` 注册；工作台路由扩展 `accessGrants`、teams、`/manage`、`/entries/{slug}/access`、`DELETE /entries/{slug}`。
  - 更新 `backend/tests/unit/test_desktop_workbenches.py` 并新增 `test_desktop_plugins.py`，覆盖：公开/指定人/群组/团队可见性、继承群组、管理员可见与可管理、旧条目兼容、上传校验（插件 manifest）、版本冲突、权限修改、删除、目录/下载鉴权。
- 前端：
  - 新增 API 客户端 `src/lib/apis/desktop_resources/index.ts`（`getTeamWorkbenches`/`getTeamPlugins`、`updateTeamResourceAccess`、`deleteTeamResource`、`getTeamResourceAudience` 等），统一用 `${WEBUI_BASE_URL}/api/desktop/...` + Bearer token。
  - Workspace 新增「团队资源」导航项和路由 `/workspace/team-resources`（`TeamResources.svelte`），对登录用户可见（不依赖 workspace.models 等权限；若 Workspace 入口对普通用户不可见，同时确保能看到入口——普通用户默认有 workspace 权限或通过单独入口）。页面内分「工作台」「插件」两栏，列出当前用户自己的发布（管理员显示「全部 / 我的」切换），每条显示名称、版本、发布者、更新时间、可见范围摘要；操作：
    - 修改权限：用 `AccessControlModal`/`AccessControl`（`accessRoles=['read']`，启用用户/团队/群组，隐藏公开写等不需要项），保存调用更新接口。
    - 删除：确认对话框后调用删除接口并刷新列表。
  - 中英文文案加入 i18n 目录，`npm run i18n:check` 验证。
- 管理员与普通用户都只能通过后端接口操作；前端不自己判定权限。

## 验证

- 桌面端：
  - 主进程代理测试：`/desktop-plugins` 路由、租约鉴权、Host/JWT 注入、响应流不被错误截断（沿用刚修复的 content-length 测试）、工作台旧路径回归。
  - overlay 测试：托管补丁文本/生命周期/租约撤销/Safe Mode 清理。
  - 插件包 Host 测试：目录缓存/失败回退、上传转发、下载校验与 generation 安装、卸载只影响记录包、打包通用插件（排除 node_modules、拒绝链接、8 MiB 限制）、定位 generation 中插件。
  - 客户端测试：`plugins.tab` 注册、团队页渲染/空态/发布对话框 grants 选择、安装/更新/卸载交互；工作台客户端新权限选项。
  - `ui-plugin-market` 禁用测试：product patch 测试确认包含禁用行，现有 profile 标签集合不再有 discover。
  - 相关 vitest 定向测试通过。
- 后端：`python -m pytest -q backend/tests/unit/test_desktop_workbenches.py backend/tests/unit/test_desktop_plugins.py`；`ruff format --check` / `ruff check` 相关文件。
- 网页端：新增组件/API 客户端类型检查（`npm run check` 或项目既有检查）；i18n check。
- 手工验收：登录鹏宝 AI 账号，在桌面端插件页看到「团队」标签；发布一个已安装插件为指定团队/用户，右侧账号可见且可安装，其他账号不可见；在工作台发布同样验证；鹏宝 AI 网页端「团队资源」修改可见范围/删除后桌面端目录刷新同步变化。
