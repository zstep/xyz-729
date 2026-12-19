# 手动模型配置（替代插件配置助手）设计

## 背景与目标

「鹏宝模型底座」设置页里的「插件配置助手」通过模型分析插件源码/schema 自动写入配置，并用 `pengbao-runtime:*` 标记在运行时注入网关地址与临时 lease 密钥。它对不同插件的配置结构依赖过强，兼容性差；同时仅有图片能力的 lease 在 `GET /v1/models?kind=image` 会被网关的 `chat.completions` 检查拒绝，导致插件页「检测模型」失败。

目标是改为**手动配置**：设置页展示当前账号可用的本地网关 API 地址、API 密钥和模型 ID，用户复制到目标插件的设置页（例如 `dsh-imagegen-video`）并点击「检测模型」即可拉取模型列表。地址和密钥在重启后保持稳定，插件里保存的字面值继续可用。设置页同时提示：登出或切换账号后本地网关停用。

## 非目标

- 不再做任何插件源码/schema 分析、自动写配置、确认保存、回滚或重启工作区按钮。
- 不修改已通过旧助手绑定（`pengbao-runtime:*` 标记）的插件配置；运行时 marker 解析保留，旧配置继续工作。
- 不暴露账号 JWT。

## 方案

1. **稳定的本地网关端点**：每个账号持久化一个 `{ port, token }` 配置（token 用 Electron `safeStorage` 加密存储在账号目录，文件 0600）。启动账号时优先复用该端口和 token；端口被占用时回退随机端口并保存新端口。token 在校验格式后作为网关的 manual 凭据使用。
2. **Manual 凭据**：网关启动时用该 token 注册 manual grant（chat + image + video 能力，动态校验模型目录）以及对应的 manual image/video lease。manual 凭据滚动支持：
   - `GET /v1/models` 返回当前目录中的文本模型和图片模型，条目带 `capabilities: { chat_completion?, image_generation? }`，图片模型必然带 `image_generation: true`。
   - `GET /v1/models?kind=image` 只返回图片模型。
   - `POST /v1/chat/completions` 复用插件 chat 的模型校验、默认别名解析和 memory feature pin。
   - `POST /v1/images/generations` / `/v1/images/edits` 复用图片兼容转发，manual 时按实时图片目录校验模型（含 `pengbao-default-image`）。
   - 视频提交/查询复用现有视频网关，manual 时不使用固定模型 allowlist，仍按实时视频目录校验。
   - 修复：`/v1/models` 路由的 `chat.completions` 检查在 `isPluginModels` 分支之前无条件返回 401，改为仅对非模型列表路由生效，使仅图片能力的 lease 也能查询图片模型列表。
3. **下发到设置页**：宿主侧 broker 增加 `manual()`，经 `GET /v1/plugin-configuration/manual` 返回 `{ baseUrl: '<gateway>/v1', apiKey }`。运行时控制器暴露 `manual()`；`connections.overview()` 附加 `manual` 字段（不可用时省略，不影响页面其余部分）。
4. **设置页 UI**：删除助手 hook、相关文案和接口调用；新增「手动配置」卡片显示 API 地址、API 密钥（默认遮蔽，可显示/复制）、文本/图片/视频模型列表分组与复制按钮。固定提示：登出或切换账号后本地网关停用；复制到插件中的密钥由该插件配置保存。
5. **清理**：`index.js` 不再注入/注册 `setupPluginConfiguration` 路由；删除 `plugin-configuration.js`、`plugin-configuration.d.ts` 及其控制器测试；清理 `harness-shell` 对 `configuration.analyze` 的特殊超时及对应测试分支。保留 `plugin-config-analysis.js`（`configurationSchemaDigest` 仍被旧 marker 运行时校验使用）和 `plugin-configuration-runtime.js`。

## 安全与取舍

- 手动密钥是本地网关的会话级能力凭据，不具备 JWT 权限；网关仍只绑定 loopback、校验 Host/Origin、限制路由。
- 登出/切换账号会停止网关，旧 token 立即失效；再次登录同一账号时复用持久化 token 与端口。
- 用户将密钥粘贴到插件设置后，它和普通 API 密钥一样保存在该插件的设置文件中。

## 验证

- 网关单测：manual token 的 `/v1/models`、`/v1/models?kind=image`、chat、图片、视频路径及撤销；image-only lease 查询 `?kind=image` 返回 200。
- 网关配置单测：broker 调用 `/v1/plugin-configuration/manual` 返回受限格式；持久化端点存储的读取/写入/损坏回退。
- 模型服务单测：`overview()` 暴露 `manual`（或缺失）；客户端渲染手动配置卡片、复制交互、提示文案，且不再调用 `configuration.*`。
- 类型检查与相关定向测试通过。