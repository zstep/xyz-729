# 团队市场后端实施计划（open-webui）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在鹏宝 AI 后端新增团队插件市场路由，并把工作台/插件的可见权限统一为 AccessGrant 形状（公开/指定人/群组/团队/仅自己），同时提供管理与用户搜索接口。

**Architecture:** 抽取 `utils/desktop_market.py` 放共享的 grants 规范化、可见性判断、legacy 映射、slug、tgz 校验；`routers/desktop_workbenches.py` 扩展为 grants + 团队/用户/管理端点；新增 `routers/desktop_plugins.py` 复用同一套形状，保存于 OSS `pengbao/plugins/`。

**Tech Stack:** FastAPI、Pydantic、boto3（OSS S3）、pytest（`TestClient`）、ruff。

**Spec:** `docs/superpowers/specs/2026-12-19-team-plugin-market-design.md`（本计划中所有路径默认相对 `/Users/zstep/Documents/Codes/Pengtai/open-webui`，除非另行注明）

## Global Constraints

- 所有数量/大小限制沿用工作台：包 ≤ 8 MiB、上传 body ≤ 16 MiB、解压 ≤ 64 MiB、≤ 4000 成员、`package.json` ≤ 1 MiB。
- 权限只支持 `read`；`principal_type` 仅 `user`、`group`、`team`；公开 = `user:* read`；`[]` = 仅自己；groups 使用 `include_inherited=True`。
- 未知权限/主体一律 fail closed；管理员和发布者始终可见。
- 旧条目（无 `accessGrants`，含 `visibility`/`allowedGroupIds`）必须继续可见、可下载、可更新；`/catalog` 继续返回派生的 `visibility` 与 `allowedGroupIds`。
- 非管理员只能指定自己所属的群组/团队；管理员可指定全部。
- 路由前缀：`/api/desktop/workbenches`、`/api/desktop/plugins`。

## Review Focus

- 新桌面端发 `accessGrants` 给旧后端时不能降级成公开：后端 `/audience` 始终带 `capabilities.accessGrants`，缺省字段的旧请求体仍走旧 `visibility` 默认值逻辑。
- 旧桌面端读新后端目录时，`visibility`/`allowedGroupIds` 派生正确（指定人/团队/仅自己 → `private`，不能泄露成 `everyone`）。
- 指定人/团队/群组 grants 在目录列表和下载接口都生效（下载绕过列表直接按 slug 请求也必须 403）。
- 管理员以外用户不能把资源授权给自己不所属的群组/团队，也不能修改/删除他人条目。
- 上传同名同版本但不同内容必须 409；同名包被他人占用必须 409（管理员可编辑）。

---

### Task 1: 同步代码并新增共享 grants 工具

**Files:**
- Create: `backend/open_webui/utils/desktop_market.py`
- Test: `backend/tests/unit/test_desktop_market.py`

**Interfaces:**
- Produces:
  - `normalize_team_grants(grants: object, *, max_each: int = 100) -> list[dict]`
  - `grants_from_legacy(visibility: str, group_ids: list[str]) -> list[dict]`
  - `legacy_visibility_fields(grants: list[dict]) -> dict`
  - `split_grant_principals(grants: list[dict]) -> tuple[set[str], set[str], set[str]]`（users, groups, teams；不含 `user:*`）
  - `grants_visible(grants: list[dict] | None, *, user_id: str, role: str, owner_id: str | None, group_ids: set[str], team_ids: set[str]) -> bool`
  - `slugify(package_name: str) -> str`（与现 `_slugify` 相同：`base + '-' + sha256(name)[:8]`，≤ 60 + 9 字符）
  - `class PackageError(Exception): status_code: int`

- [ ] **Step 1: 同步 open-webui 到包含工作台后端的 prod**

Run: `git status -sb && git pull --ff-only origin prod`
Expected: 包含 `470cff121 feat(desktop): add internal Pengbao workbench market`，工作区干净。

- [ ] **Step 2: 写失败测试 `backend/tests/unit/test_desktop_market.py`**

测试用例（名称与断言）：
- `test_public_grant_drops_specific_principals`: `normalize_team_grants([{'principal_type':'user','principal_id':'*','permission':'read'}, {'principal_type':'user','principal_id':'u1','permission':'read'}]) == [{'principal_type':'user','principal_id':'*','permission':'read'}]`
- `test_rejects_write_and_unknown_principal`: `permission='write'` / `principal_type='anyone'` / `principal_id='*'` 非 user → `pytest.raises(ValueError)`
- `test_deduplicates_and_limits`: 重复项去重；同类型 > 100 项 `ValueError`
- `test_legacy_roundtrip`: `grants_from_legacy('everyone', [])` → public；`grants_from_legacy('groups', ['g1'])` → group grant；`legacy_visibility_fields` 对 public→`everyone`，仅 groups→`groups`+ids，空→`private`，含 user/team→`private`
- `test_visible_matches_user_group_team_and_admin`: 公开为 True；指定用户/群组/团队匹配为 True；不匹配 False；admin/owner 恒 True；`None`/`[]` 为 False（`None` 由调用方处理旧条目）
- `test_split_principals_and_slugify`: `split_grant_principals` 正确返回三类集合且忽略 `user:*`；`slugify('@team/project-helper')` 稳定且长度符合预期

- [ ] **Step 3: 运行测试确认失败**

Run: `python -m pytest -q backend/tests/unit/test_desktop_market.py`
Expected: FAIL（ModuleNotFoundError / ImportError）

- [ ] **Step 4: 实现 `backend/open_webui/utils/desktop_market.py`**

按 Interfaces 实现；`normalize_team_grants` 规则：
- 非 list → `ValueError('无效的可见范围')`；元素非 dict / `principal_type` 不在 `{'user','group','team'}` / `permission != 'read'` → `ValueError`
- `principal_id` 必须非空字符串；`user:*` 单独出现即短路返回 `[{'principal_type':'user','principal_id':'*','permission':'read'}]`；其他类型 `principal_id == '*'` 拒绝
- 去重键 `(principal_type, principal_id)`；每类计数 > `max_each` 拒绝
- `grants_visible`: 无 grants 或空列表 → False（`None` 由调用方先走 legacy）；admin/owner → True；公开 grant → True；否则存在 user/group/team 匹配 → True，否则 False
- `slugify` 复用原 `_slugify` 逻辑：`_SLUG_INVALID_RE = re.compile(r'[^a-z0-9._-]+')`

- [ ] **Step 5: 运行测试确认通过**

Run: `python -m pytest -q backend/tests/unit/test_desktop_market.py`
Expected: 全部 PASS

- [ ] **Step 6: Commit**

```bash
git add backend/open_webui/utils/desktop_market.py backend/tests/unit/test_desktop_market.py
git commit -m "feat(desktop): add shared team-market access grant helpers"
```

---

### Task 2: 工作台路由支持 accessGrants、团队、用户搜索与管理

**Files:**
- Modify: `backend/open_webui/routers/desktop_workbenches.py`
- Modify: `backend/tests/unit/test_desktop_workbenches.py`

**Interfaces:**
- Consumes: Task 1 的函数与 `PackageError`
- Produces（HTTP）:
  - `UploadBody` 新增可选 `accessGrants: list[dict] | None = None`；保留旧 `visibility`/`groupIds`
  - `GET /audience` 返回 `{groups, teams, user, capabilities: {accessGrants: True}}`
  - `GET /users?query=&limit=` → `{users: [{id, name, email}]}`
  - `GET /manage?scope=mine|all` → `{workbenches: [管理条目]}`
  - `POST /entries/{slug}/access` body `{accessGrants: list[dict]}` → `{workbench: 管理条目}`
  - `DELETE /entries/{slug}` → `{deleted: '<id>'}`
- 存储条目新增 `accessGrants: list[dict]`，并派生保存 `visibility`/`allowedGroupIds`；`_public_entry` 不暴露 `accessGrants`/`ownerId`/`objectKey`；管理条目包含 `accessGrants`、`ownerId`、`mine` 及目录公开字段。

- [ ] **Step 1: 扩展测试夹具并写失败测试**

在 `backend/tests/unit/test_desktop_workbenches.py` 增加 `FakeTeams`（`get_teams_by_member_id(user_id)`, `get_all_teams()`）与 `FakeUsers`（`get_user_by_id(id)`, `get_users(filter, skip, limit)` 返回 `{'users': [...]}`），在 `client` fixture 里 monkeypatch `wb.Teams` / `wb.Users`（或路由从 `desktop_market` 引用时的导入点）及 `wb.Users`；保持现有测试通过。

新增测试（名称 + 关键断言）：
- `test_upload_access_grants_selected_user_group_team`: 上传带 `accessGrants` 的包（user/group/team 各一），另一普通用户若匹配其一能在 `/catalog` 看到、其他用户看不到、管理员能看到；`GET /download/...` 对不可见用户 403。
- `test_legacy_entry_without_grants_still_visible`: 在 FakeS3 目录写入旧条目（`visibility='groups'`、`allowedGroupIds=['g1']`，无 `accessGrants`），群组成员可见、`/manage` 可更新。
- `test_catalog_derives_legacy_visibility_fields`: 新上传仅指定用户/团队/仅自己条目在 `/catalog` 里 `visibility == 'private'`；公开条目 `visibility == 'everyone'`；仅群组 grants → `visibility == 'groups'` + `allowedGroupIds`。
- `test_audience_returns_teams_and_capability`: 普通用户只拿到自己的 groups/teams 与 `capabilities.accessGrants is True`；管理员拿到全部。
- `test_user_search_clamps_limit_and_returns_users`: `GET /users?query=ali&limit=500` 实际传给 `Users.get_users` 的 `limit <= 50`，响应 `{users:[{id,name,email}]}`。
- `test_manage_scope_and_authorization`: 普通用户 `/manage` 只看到自己的条目；`scope=all` 普通用户 403；管理员 `scope=all` 看到全部且含 `accessGrants`。
- `test_owner_updates_access_grants`: 发布者 `POST /entries/{slug}/access` 改为仅团队 grants 后目录可见性改变；非发布者普通用户 403；修改不存在 slug 404。
- `test_delete_removes_entry_and_object`: 发布者 DELETE 后 `/catalog` 与 FakeS3 当前 `objectKey` 都被移除；非发布者 403；删除后同包名可被重新发布。
- `test_upload_rejects_foreign_groups_and_teams_for_non_admin`: 非管理员指定非自己群组/团队 → 403；管理员可指定任意；不存在的群组/团队/用户 → 400。

- [ ] **Step 2: 运行测试确认失败**

Run: `python -m pytest -q backend/tests/unit/test_desktop_workbenches.py`
Expected: 新增用例 FAIL（AttributeError/404/断言失败）

- [ ] **Step 3: 重构 `desktop_workbenches.py` 使用共享工具**

- 用 `slugify` 和 `inspect_tgz`/共享校验替换 `_slugify`/`_inspect_package` 的通用部分（保留工作台 manifest 语义校验：`dsh.bundle.patch`、`dsh.client.platform=='web'`、inject 含 `pengbao-desktop-workbenches`、`exports['./client']`、入口文件存在；通用包解析抛 `PackageError` 时转 `HTTPException(detail, status_code)`）。
- `_resolve_grants(body)`：`body.accessGrants is not None` → `normalize_team_grants`；否则按旧逻辑校验 `visibility/groupIds` 并 `grants_from_legacy`。之后统一校验主体：
  - `all_groups = Groups.get_all_groups()`、`all_teams = Teams.get_all_teams()`、`Users.get_user_by_id(uid)`；
  - 未知主体 → 400（`'指定的群组不存在'` / `'指定的团队不存在'` / `'指定的用户不存在'`）；
  - 非管理员：指定的 groups ⊆ 自己的 groups，teams ⊆ 自己的 teams，否则 403（`'只能分享给自己所在的群组'` / `'只能分享给自己所在的团队'`）。
- `_visible(entry, user, group_ids, team_ids)`：有 `accessGrants` → `grants_visible`；否则旧逻辑（`everyone/groups/private`）。
- `_groups_for_user` 保留；新增 `_teams_for_user(user)`：admin → `Teams.get_all_teams()`，否则 `Teams.get_teams_by_member_id(user.id)`。
- `audience` 返回 groups/teams/user/capabilities。
- `upload_workbench` 保存 `accessGrants`（规范化后）与 `legacy_visibility_fields(grants)` 派生的 `visibility`/`allowedGroupIds`；`owner`/`ownerId` 逻辑不变。
- 新增 `AccessBody(BaseModel): accessGrants: list[dict]`、`GET /manage`、`POST /entries/{slug}/access`、`DELETE /entries/{slug}`；权限修改不改 `updatedAt`；删除在写目录成功后调用 `_delete_object(object_key)`。
- 新增 `GET /users`：`query: str = ''`, `limit: int = 20`，`limit = max(1, min(50, limit))`，调用 `Users.get_users(filter={'query': query} if query else {}, skip=0, limit=limit)`，返回 `{'users': [{'id': u.id, 'name': u.name, 'email': u.email} for u in result['users']]}`。

- [ ] **Step 4: 运行测试确认通过**

Run: `python -m pytest -q backend/tests/unit/test_desktop_workbenches.py backend/tests/unit/test_desktop_market.py`
Expected: 全部 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/open_webui/routers/desktop_workbenches.py backend/tests/unit/test_desktop_workbenches.py
git commit -m "feat(desktop): support access grants and management for team workbenches"
```

---

### Task 3: 新增插件市场路由（目录/上传/下载/主体/用户搜索）

**Files:**
- Create: `backend/open_webui/routers/desktop_plugins.py`
- Modify: `backend/open_webui/main.py`（import 并 `app.include_router(desktop_plugins.router, prefix='/api/desktop/plugins', tags=['desktop'])`，紧邻 `desktop_workbenches`）
- Test: `backend/tests/unit/test_desktop_plugins.py`

**Interfaces:**
- Consumes: Task 1 工具
- Produces（HTTP）:
  - `GET /catalog` → `{schemaVersion:2, kind:'catalog', source:'pengbao', categories, plugins: [...]}`；条目字段：`id:'pengbao/<slug>'`, `source`, `owner`, `author`, `repository`(slug), `url`, `name`(标题), `nameEn`, `packageName`, `description:{zh,en}`, `category`, `version`, `license`, `distribution:{type:'pengbao', name, version, url:'download/<slug>/<version>', sha256, bytes}`, `visibility`, `allowedGroupIds`, `publishedAt`, `updatedAt`, `mine`；不暴露 `ownerId`/`accessGrants`/`objectKey`。
  - `GET /audience`、`GET /users` 同 Task 2。
  - `POST /upload` body 同 Task 2（`package: base64`），响应 `{plugin: 公开条目}`。
  - `GET /download/{slug}/{version}`（校验可见性后流式返回 `application/gzip`）。

- [ ] **Step 1: 写失败测试 `backend/tests/unit/test_desktop_plugins.py`**

复用工作台测试的 FakeS3/FakeGroups/FakeTeams/FakeUsers/`make_tgz` 模式（`make_tgz` 默认 manifest 需适配插件：`dsh: {bundle:{patch:'./cordis.patch.yml'}, client:{platform:'web', inject:['pengbao-desktop-workbenches']}}` 可保留 client 字段；另加 host-only manifest fixture）。测试：
- `test_plugin_upload_and_catalog_roundtrip`: 上传合法 tgz（base64）→ 200 `plugin.name/version/packageName/distribution.sha256`；`GET /catalog` 含该条目且 `visibility == 'everyone'`；`GET /download/...` 返回原始 bytes。
- `test_plugin_manifest_requires_bundle_patch_and_client_entry`: 无 `dsh.bundle.patch` → 400；声明了 `dsh.bundle.patch` 但文件缺失 → 400；声明 `dsh.client` 但 `platform != 'web'` 或缺少 `./client` 文件 → 400；host-only（有 bundle patch，无 `dsh.client`）→ 200。
- `test_plugin_visibility_grants_and_download_acl`: 同 Task 2 的 user/group/team/private 可见性，同时验证 `/catalog` 和 `/download` 都按 grants 拒绝不可见用户。
- `test_plugin_audience_and_users`: `capabilities.accessGrants is True`，teams 列表存在，`/users` 限制/映射正确。
- `test_plugin_same_version_digest_conflict_and_foreign_owner`: 同版本不同内容 409；他人同名包 409、管理员可更新；旧条目无 `accessGrants` 兼容读取。

- [ ] **Step 2: 运行测试确认失败**

Run: `python -m pytest -q backend/tests/unit/test_desktop_plugins.py`
Expected: FAIL（ImportError / 404）

- [ ] **Step 3: 实现 `desktop_plugins.py` 并注册路由**

- 常量：`PREFIX='pengbao/plugins'`、`CATALOG_KEY=f'{PREFIX}/catalog.json'`、分类沿用工作台 `DEFAULT_CATEGORIES`；上传/下载/管理锁 `_catalog_lock = asyncio.Lock()`。
- 插件 manifest 校验（在 `inspect_tgz` 之后）：`name` 匹配 `_PACKAGE_NAME_RE`，`version` 匹配 `_VERSION_RE`；`dsh.bundle.patch` 为非空字符串且对应文件存在；若 `dsh.client` 存在：`platform == 'web'`、`exports['./client']` 为非空字符串且文件存在；`has_file` 规则同工作台（去 `./` 前缀、拒绝 `..`）。
- 上传 upsert 语义、slug、objectKey、同版本冲突、管理员编辑他人条目、历史对象清理均复用 Task 2 的实现方式（存储键改 `PREFIX`，列表键改 `plugins`，响应键 `plugin`）。
- 目录读取 `_read_catalog_raw` 返回 `{schemaVersion:2, kind:'catalog', source:'pengbao', categories, plugins}`；写入保留 `updatedAt`。
- 在 `main.py` `from open_webui.routers import (...)` 中加入 `desktop_plugins` 并在 `app.include_router(desktop_workbenches.router, ...)` 后加入 `app.include_router(desktop_plugins.router, prefix='/api/desktop/plugins', tags=['desktop'])`。

- [ ] **Step 4: 运行测试确认通过**

Run: `python -m pytest -q backend/tests/unit/test_desktop_plugins.py backend/tests/unit/test_desktop_workbenches.py`
Expected: 全部 PASS

- [ ] **Step 5: Commit**

```bash
git add backend/open_webui/routers/desktop_plugins.py backend/open_webui/main.py backend/tests/unit/test_desktop_plugins.py
git commit -m "feat(desktop): add internal Pengbao plugin market API"
```

---

### Task 4: 插件管理端点与格式检查

**Files:**
- Modify: `backend/open_webui/routers/desktop_plugins.py`
- Modify: `backend/tests/unit/test_desktop_plugins.py`

**Interfaces:**
- Consumes: Task 3 的目录读写、Task 1 grants、Task 2 的管理端点形状
- Produces:
  - `GET /manage?scope=mine|all` → `{plugins: [管理条目]}`（含 `accessGrants`、`ownerId`、`mine`）
  - `POST /entries/{slug}/access` body `{accessGrants}` → `{plugin: 管理条目}`
  - `DELETE /entries/{slug}` → `{deleted: '<id>'}`

- [ ] **Step 1: 写失败测试**

在 `test_desktop_plugins.py` 新增：
- `test_plugin_manage_lists_own_and_admin_all`: 普通用户只看到自己条目且含 `accessGrants`；普通用户 `scope=all` 403；管理员 `scope=all` 看到全部。
- `test_plugin_owner_updates_access_grants`: 发布者改 grants 后 `/catalog` 可见性变化；非发布者 403；未知 slug 404；不存在主体 400。
- `test_plugin_delete_removes_entry_and_object`: owner 删除后目录条目和 S3 当前 objectKey 都删除；非发布者 403；删除后可重新上传同包名。

- [ ] **Step 2: 运行测试确认失败**

Run: `python -m pytest -q backend/tests/unit/test_desktop_plugins.py -k "manage or access or delete"`
Expected: FAIL（404）

- [ ] **Step 3: 实现插件 `manage`、`entries/{slug}/access`、`DELETE entries/{slug}`**

与 `desktop_workbenches.py` 的后端实现保持一致（共享 grants 校验/主体校验；仅发布者/管理员修改或删除；删除对象键）。

- [ ] **Step 4: 运行测试与格式检查**

Run: `python -m pytest -q backend/tests/unit/test_desktop_plugins.py backend/tests/unit/test_desktop_workbenches.py backend/tests/unit/test_desktop_market.py`
Expected: 全部 PASS
Run: `ruff check backend/open_webui/utils/desktop_market.py backend/open_webui/routers/desktop_workbenches.py backend/open_webui/routers/desktop_plugins.py backend/tests/unit/test_desktop_market.py backend/tests/unit/test_desktop_workbenches.py backend/tests/unit/test_desktop_plugins.py && ruff format --check`
Expected: 无错误

- [ ] **Step 5: Commit**

```bash
git add backend/open_webui/routers/desktop_plugins.py backend/tests/unit/test_desktop_plugins.py
git commit -m "feat(desktop): add plugin market management endpoints"
```