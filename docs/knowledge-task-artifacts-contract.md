# 桌面端任务产物入库契约（资料库同步）

桌面端会把对话/任务生成的产物（图片、网页/HTML、PDF、报告、文件）自动登记到本机待同步账本，并调用平台「任务产物入库」接口写入鹏宝数智统一知识库。平台侧接口上线前，失败记录会保留在本账号的 `task-artifacts.json` 中按退避策略自动重试，并在资料库中显示“这台电脑 / 待同步 / 同步失败 / 重试”。

## 认证与归属

- 复用现有平台知识库 Bearer Token：`Authorization: Bearer <pengbao_token>`。
- 默认可见范围 `private`（仅自己可见）；支持 `shared` 授权同事/团队与 `public` 链接。
- 同一用户重复上传相同 `artifact_id` 时应幂等 upsert；文件内容变化时以新版本覆盖同一知识条目。

## 接口

### `POST /api/v1/knowledge/task-artifacts`

`multipart/form-data`，单个文件最大 20 MiB。

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `file` | binary | 是 | 产物文件字节；`filename` 为原始文件名 |
| `artifact_id` | string | 是 | 桌面端稳定 ID（`ta_<32位hex>`，按 `sessionId + 本地绝对路径` 生成），幂等键 |
| `task_id` | string | 是 | 任务/会话 ID（桌面端为 Host `sessionId`） |
| `task_title` | string | 是 | 任务标题（资料库“最近任务”分组标题） |
| `filename` | string | 是 | 产物文件名 |
| `title` | string | 否 | 知识库条目标题，默认等于文件名 |
| `description` | string | 否 | 模型声明或补充说明 |
| `resource_type` | string | 是 | `webpage`（HTML/网页）、`image`、`document`（PDF/Office/文本等） |
| `artifact_kind` | string | 是 | 细分类型：`html`、`image`、`pdf`、`report`、`document`、`file` |
| `mime_type` | string | 是 | 文件 MIME 类型 |
| `source` | string | 是 | 固定为 `artifact`；平台入库后请回填到 `metadata.source='task_artifact'` |
| `visibility` | string | 是 | `private`（默认） / `shared` / `public` |
| `shares` | JSON string | 否 | 授权数组 `[{share_type:'user'|'team'|'organization'|'link', target_id, label?}]` |
| `sha256` | string | 是 | 文件 SHA-256，用于去重/版本判断 |
| `size` | number string | 是 | 文件字节数 |
| `created_at` / `updated_at` | ISO string | 是 | 产物创建/更新时间 |
| `event_seq` | number string | 否 | 会话事件序号 |
| `metadata` | JSON string | 否 | 含 `source:'task_artifact'`、`artifact_id`、`task_id`、`task_title`、`session_id`、`artifact_kind`、`mime_type`、`event_seq` 等，必须原样保留在条目 `metadata` 中 |

响应建议：

```json
{
  "item": {
    "id": "item-1",
    "item_id": "item-1",
    "space_id": "space-1",
    "viewer_url": "https://data.ecombus.net/knowledge?item=item-1",
    "resource_type": "webpage",
    "metadata": { "source": "task_artifact", "artifact_id": "ta_...", "task_id": "sess-1", "task_title": "..." }
  }
}
```

仅返回 `item_id/space_id/viewer_url` 顶层字段也兼容。条目至少应出现在现有 `GET /api/v1/knowledge/items` 结果中（`metadata.source='task_artifact'` + `artifact_id`/`task_id`），这样跨设备也能在“来自任务 / 最近”分组展示，并可通过 `GET /api/v1/knowledge/items/{id}/raw` 预览。

### `PATCH /api/v1/knowledge/task-artifacts/{artifact_id}`

更新可见范围/授权（JSON）：

```json
{
  "visibility": "shared",
  "shares": [{ "share_type": "user", "target_id": "colleague-id", "label": "同事" }],
  "item_id": "item-1"
}
```

- 可按 `artifact_id` 或 `item_id` 定位条目；权限校验同现有知识库（仅所有者/可管理层可改）。
- 未上线时桌面端保留 `sharing_dirty` 并在后续重试时随入库请求（`visibility`/`shares` 字段）重放。

### `GET /api/v1/knowledge/items`

沿用现有列表接口。桌面端从条目 `metadata.source in ('task_artifact','artifact')` 或存在 `metadata.task_id/task_title/session_id/artifact_id` 时识别为任务产物；`resource_type=image` 也按产物展示。请确保：
- 列表/搜索接口对 `semantic_model`、`voice_model`、`audio_model` 条目由平台侧或桌面端过滤（桌面端两端均已过滤）。
- 条目保留 `metadata.filename`（用于展示原始文件名）、`metadata.task_id`、`metadata.task_title`、`metadata.artifact_id`、`metadata.visibility`、`metadata.shares`。

## 权限与预览

- 默认仅提交者可见；授权对象可为同事（`user`）、团队/组织（`team`/`organization`）或公开链接（`link`）。
- 预览继续走现有鉴权：平台条目使用桌面端主进程 Bearer 客户端 `items/{id}/raw` 或 `viewer_url`；本地产物仅在主进程账本命中 ID 后读取，不接受渲染进程传入任意路径。

## V3 对齐说明（pengbao-data `deploy/pengbao-library-v3-contract.md`）

- 桌面/手机任务产物只在执行设备本机自动归档（`sync_state=local`），旧自动上传/待重试队列在启动时迁移为本机归档并停止重试；未显式确认不会调用上传接口发送文件、路径或摘要。
- 用户点「上传到鹏宝数智 / 分享前需要上传 / 更新云端版本」后，桌面端才调用 `POST /api/v1/knowledge/task-artifacts` 并携带 `upload_confirmed=true`、`client=desktop`、`storage_location=cloud`、`artifact_name`、`session_id` 等字段；同一 `artifact_id` 更新为新版本，云端分享链接地址保持不变。未确认请求平台应返回 `428 upload_confirmation_required`。
- 本地原件修改后状态变为 `outdated`，由用户主动确认「更新云端版本」，不自动重新上传。
- 资料库使用 `GET /api/v1/library/items`（404 时回退既有 `GET /api/v1/knowledge/items`）、`/api/v1/library/sets`、`/api/v1/library/principals`、`/api/v1/library/pins`、`/api/v1/library/views`，普通资源详情/原件优先走 `/api/v1/library/items/{ref}` 与 `/items/{ref}/raw`（404 回退旧知识条目接口）。
- 分享与权限使用统一分享链接接口 `/api/v1/share-links`（列表按链接、创建、详情、修改范围/密码/有效期/下载/角色、逐条撤销、外源失败重试），默认私有，内部链接需登录并按授权主体鉴权，公开链接必须显式选择；本地产物分享前必须显式确认上传。
- 快捷方式（已固定）按账号保存在本机 `library-pins.json`（本地文件/账号设备隔离），云端条目固定时尽力同步平台 `/api/v1/library/pins`；每次加载以当前账号可访问资料校验并自动移除已撤权/过期/删除项。
- 会话「＋ 从资料库选择」支持多选：本机产物通过会话临时草稿附件发送（仅随消息，不进入数智资料库）；云端资料/知识集以 `pengbao_item`/`pengbao_set` 引用插入草稿并在发送时重新校验权限；普通会话与 Bot 草稿按 Session 隔离。
