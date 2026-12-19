# 鹏宝 AI 网页端团队资源管理页实施计划（open-webui）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在鹏宝 AI 网页端 Workspace 增加「团队资源」页面，分「工作台」「插件」两栏，发布者管理自己发布的条目、管理员管理全部，可修改可见权限（公开/指定人/指定团队/指定群组/仅自己）和删除。

**Architecture:** 新增 `src/lib/apis/desktop_resources/index.ts` 调用后端 `/api/desktop/workbenches|plugins` 的 `manage`/`entries/{slug}/access`/`DELETE` 接口与用户搜索；新增 Svelte 组件 `TeamResources.svelte` 并接入 `Workspace` 页签与路由 `/workspace/team-resources`，权限编辑复用现有 `AccessControlModal`/`AccessControl`（`accessRoles=['read']`，允许用户/群组/团队）。

**Tech Stack:** SvelteKit、TypeScript、现有 i18n (`$i18n.t`)、AccessControl 组件、Vitest（纯函数）、`svelte-check`。

**Spec:** `docs/superpowers/specs/2026-12-19-team-plugin-market-design.md`（本计划所有路径默认相对 `/Users/zstep/Documents/Codes/Pengtai/open-webui`；后端任务见 `docs/superpowers/plans/2026-12-19-team-market-backend.md`，需先完成后端接口）

## Global Constraints

- 使用 `${WEBUI_BASE_URL}/api/desktop/workbenches|plugins/...` + `Authorization: Bearer ${token}`；接口返回错误时抛出 `detail` 字符串供 toast 展示。
- 「团队资源」对**所有已登录用户**可见：不能因为缺少 `workspace.models` 等权限而被 Workspace 重定向或隐藏菜单。
- 普通用户只能看到自己发布的条目；管理员可切换「全部 / 我的」，`scope=all` 仅管理员可用（前端不作为安全边界，后端强制）。
- 权限编辑只使用 `read` 角色；必须允许所有登录用户设置公开、指定用户、指定团队、指定群组（不依赖 `user.permissions.sharing.*` 开关，传 `sharePublic={true}`、`shareUsers={true}`、`allowGroups={true}`、`allowTeams={true}` 等）。
- 所有新增文案用 `$i18n.t('...')` 英文 key，并在 `src/lib/i18n/locales/en-US/translation.json` 与 `zh-CN/translation.json` 补充翻译；`npm run i18n:check` 必须通过。
- 不修改现有 Models/Knowledge/Prompts/Skills/Tools 页面行为。

## Review Focus

- 普通用户没有 workspace 权限时，Workspace 入口与「团队资源」页签/路由仍可用，且不会被重定向到其他页。
- 管理员 `scope=all` 列表包含全部用户的条目，普通用户 UI 不显示「全部」切换，且即使手动请求 `scope=all` 也由后端 403。
- 修改权限保存后刷新页面仍正确（`accessGrants` 从 `/manage` 回填到 `AccessControlModal`），切换到公开时具体 grants 被清空，保存仅自己时为 `[]`。
- 删除后列表刷新且选中条目状态清理；删除失败保留条目并提示错误。
- 中英文文案完整、无缺失 key；长列表/空态/加载失败均有可读状态。

---

### Task 1: 桌面资源 API 客户端与辅助函数

**Files:**
- Create: `src/lib/apis/desktop_resources/index.ts`
- Test: `src/lib/apis/desktop_resources/index.test.ts`

**Interfaces:**
- Consumes: 后端 `/api/desktop/workbenches`、`/api/desktop/plugins` 的 `manage`、`entries/{slug}/access`、`DELETE entries/{slug}`、`users?query=`
- Produces（`DesktopResourceKind = 'workbenches' | 'plugins'`）:
  - `class DesktopResourceError extends Error { detail: string; status: number }`
  - `type TeamResourceEntry = { id: string; slug: string; name: string; packageName?: string; version: string; owner: string; ownerId?: string; updatedAt: string; visibility?: 'everyone' | 'groups' | 'private'; allowedGroupIds?: string[]; accessGrants?: AccessGrant[]; mine?: boolean }`
  - `getManagedTeamResources(token: string, kind: DesktopResourceKind, scope: 'mine' | 'all' = 'mine'): Promise<TeamResourceEntry[]>` — GET `${WEBUI_BASE_URL}/api/desktop/${kind}/manage?scope=${scope}`，读取响应键 `kind === 'workbenches' ? 'workbenches' : 'plugins'`；为每条附加 `slug = id.replace(/^pengbao\//, '')`
  - `updateTeamResourceAccess(token: string, kind: DesktopResourceKind, slug: string, accessGrants: AccessGrant[]): Promise<TeamResourceEntry>` — POST `/entries/${encodeURIComponent(slug)}/access`，body `{ accessGrants }`，响应 `workbench|plugin`
  - `deleteTeamResource(token: string, kind: DesktopResourceKind, slug: string): Promise<void>` — DELETE `/entries/${encodeURIComponent(slug)}`
  - `searchTeamResourceUsers(token: string, kind: DesktopResourceKind, query: string): Promise<Array<{ id: string; name: string; email: string }>>` — GET `/users?query=${encodeURIComponent(query)}`（空 query 返回 `[]`，不请求）
  - `describeAccessGrants(entry): string`（纯函数，供 UI 显示与测试）：无 `accessGrants` 时按 `visibility` 旧字段返回 `everyone → 'Public'`、`groups → 'Groups (n)'`、`private → 'Only me'`；有 grants 时：含 `user:*` → `Public`，空 → `Only me`，否则统计 `n users, g groups, t teams`（缺失类别省略，保留顺序 users→groups→teams）。

- [ ] **Step 1: 写失败测试 `index.test.ts`**

用 vitest `vi.stubGlobal('fetch', vi.fn(...))`：
- `test_get_managed_team_resources_reads_kind_key_and_adds_slug`: mock 返回 `{plugins:[{id:'pengbao/acme-x', ...}]}`，断言 URL `${WEBUI_BASE_URL}/api/desktop/plugins/manage?scope=mine`、Bearer header、`slug === 'acme-x'`。
- `test_update_access_posts_camel_case_grants`: 断言 POST URL、body `JSON.stringify({accessGrants})`，返回 `plugin` 键映射。
- `test_delete_and_search_users`: DELETE URL 编码 slug；search 空 query 不发请求；非空 query URL 与返回映射。
- `test_http_errors_surface_detail`: 非 2xx `{detail:'只能分享给自己所在的群组'}` 抛 `DesktopResourceError` 且 `.detail`/`.status` 正确。
- `test_describe_access_grants_public_private_legacy_and_combined`: 覆盖公开、仅自己、user/group/team 组合与旧 `visibility` 字段描述。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/lib/apis/desktop_resources/index.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现 `src/lib/apis/desktop_resources/index.ts`**

按现有 `src/lib/apis/*/index.ts` 风格实现（`WEBUI_BASE_URL` 来自 `$lib/constants`；`AccessGrant` 类型尽量从现有 `$lib/types` 或 `$lib/components/workspace/common/AccessControl.svelte` 附近引用，若无可定义本地最小类型 `{ principal_type: 'user' | 'group' | 'team'; principal_id: string; permission: 'read' | 'write' }`）；错误响应解析 `res.json().catch(() => ({}))` 取 `detail`/`error`/`message`。

- [ ] **Step 4: 运行测试确认通过**

Run: `npx vitest run src/lib/apis/desktop_resources/index.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/lib/apis/desktop_resources/index.ts src/lib/apis/desktop_resources/index.test.ts
git commit -m "feat(web): add desktop team resources API client"
```

---

### Task 2: Workspace「团队资源」页面与权限编辑

**Files:**
- Create: `src/lib/components/workspace/TeamResources.svelte`
- Create: `src/lib/components/workspace/teamResources.ts`（纯辅助：权限摘要、筛选、tab 配置，可测试）
- Create: `src/routes/(app)/workspace/team-resources/+page.svelte`
- Modify: `src/lib/components/workspace/Workspace.svelte`（新增 `team-resources` 页签与权限/重定向放行）
- Modify: `src/lib/stores/index.ts`（`WorkspaceSection` 增加 `'team-resources'`）
- Modify: `src/lib/components/layout/Sidebar.svelte` 与 `Sidebar/UserMenu.svelte`（如 `workspace` 入口的可见性判断会隐藏普通用户，改为在允许 workspace 权限或任意登录用户时可见；保持现有其他行为）
- Modify: `src/routes/(app)/workspace/+page.svelte`（仅当需要让只有团队资源权限的用户能进入；默认重定向逻辑保持 models 等既有行为）
- Modify: `src/lib/i18n/locales/en-US/translation.json`、`src/lib/i18n/locales/zh-CN/translation.json`
- Test: `src/lib/components/workspace/teamResources.test.ts`

**Interfaces:**
- Consumes: Task 1 的 API 函数与 `describeAccessGrants`；`AccessControlModal`/`AccessControl`（`src/lib/components/workspace/common/AccessControlModal.svelte`）、`ConfirmDialog`、`toast`、`user`/`config` store、`getGroups`/`getTeams` 由 AccessControl 内部加载
- Produces:
  - `teamResources.ts` 导出 `type ResourceKind = 'workbenches' | 'plugins'`、`resourceTabs(): Array<{kind, labelKey}>`、`filterResources(entries, query)`、`canToggleAllScope(user)`（`user?.role === 'admin'`）、`toAccessGrantsForSave(grants): AccessGrant[]`（仅保留 `read`、去重；含 `user:*` 时只保留该条）
  - `TeamResources.svelte`：
    - 标题「团队资源」+ 说明文案；子页签「工作台」「插件」。
    - 管理员显示「全部 / 我的」切换（默认「我的」）；普通用户固定 `scope='mine'`。
    - 搜索框按名称/发布者/包名过滤；刷新按钮；加载中、空态、错误+重试。
    - 卡片/列表行：名称、包名（插件）、版本、发布者、更新时间、可见范围摘要（`describeAccessGrants`）；操作「权限」「删除」。
    - 「权限」打开 `AccessControlModal`：
      - 传入 `accessGrants={entry.accessGrants ?? []}`（若只有旧 `visibility='everyone'` 则传 `[{principal_type:'user',principal_id:'*',permission:'read'}]`；`groups` 传对应 group grants；`private` 传 `[]`），`accessRoles={['read']}`，`sharePublic={true}`、`shareUsers={true}`、`allowGroups={true}`、`allowTeams={true}`，`labels` 使用读权限文案；保存时调用 `toAccessGrantsForSave` 后 `updateTeamResourceAccess(token, kind, entry.slug, grants)`，成功后更新本地条目并 toast，失败回滚/提示 `err.detail`。
    - 「删除」：`ConfirmDialog` 确认后调用 `deleteTeamResource`，成功后从列表移除并 toast，失败提示 `err.detail`。
    - 管理页签切换/refresh 使用 `getManagedTeamResources(token, kind, scope)`；`token` 从 `localStorage.token` 取（遵守现有组件模式）。
  - 路由页面 `+page.svelte` 仅 `<TeamResources />`；`Workspace.svelte` 页签数组加入 `team-resources`（标签「团队资源」），`onMount` 权限检查对 `team-resources` 放行任意已登录用户；`WorkspaceSection` 类型更新；保持 `/workspace` 默认跳转逻辑不破坏现有页（若普通用户无其他 workspace 权限，可跳到 `/workspace/team-resources`）。

- [ ] **Step 1: 写失败测试 `teamResources.test.ts`**

- `test_filter_resources_matches_name_owner_and_package`: 按名称、owner、packageName 大小写不敏感匹配，空 query 返回全部。
- `test_can_toggle_all_scope_only_for_admin`: admin true，普通用户 false。
- `test_to_access_grants_for_save_normalizes`: 过滤 write、去重；`user:*` 与具体项混用时只保留 `user:*`。
- `test_resource_tabs_labels`: 返回 workbenches/plugins 两项与对应 label key。

- [ ] **Step 2: 运行测试确认失败**

Run: `npx vitest run src/lib/components/workspace/teamResources.test.ts`
Expected: FAIL（模块不存在）

- [ ] **Step 3: 实现辅助函数与 Svelte 页面**

按 Interfaces 实现；参考 `src/lib/components/workspace/Prompts.svelte` 的列表/搜索/操作/弹窗结构与 `AccessControlModal` 用法（`WorkspaceAccessModal.svelte` 中传参方式）；i18n key 示例：`Team Resources`、`Workbenches`、`Plugins`、`All`、`Mine`、`Permissions`、`Delete`、`No team workbenches yet`、`No team plugins yet`、`Search team resources`、`Public`、`Only me`、`Failed to load team resources`、`Delete this resource? This cannot be undone.` 等，补齐 en-US/zh-CN。

- [ ] **Step 4: 运行测试、类型检查与 i18n 检查**

Run: `npx vitest run src/lib/components/workspace/teamResources.test.ts src/lib/apis/desktop_resources/index.test.ts`
Expected: PASS
Run: `npm run check`
Expected: 无新增错误
Run: `npm run i18n:check`
Expected: 通过

- [ ] **Step 5: Commit**

```bash
git add src/lib/components/workspace/TeamResources.svelte src/lib/components/workspace/teamResources.ts src/lib/components/workspace/teamResources.test.ts "src/routes/(app)/workspace/team-resources/+page.svelte" src/lib/components/workspace/Workspace.svelte src/lib/stores/index.ts src/lib/components/layout/Sidebar.svelte src/lib/components/layout/Sidebar/UserMenu.svelte "src/routes/(app)/workspace/+page.svelte" src/lib/i18n/locales/en-US/translation.json src/lib/i18n/locales/zh-CN/translation.json
git commit -m "feat(web): add team resources management page"
```