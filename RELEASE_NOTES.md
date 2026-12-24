# DSH Desktop Release Notes

本文件是发布说明的风格参考。CI 在生成 GitHub Release 正文时读取前 120 行作为 `<style-reference>`。手工维护，无需每次发布都更新。

写作约定（对齐 DeepSeek Harness 官方发布规范）：

- 顶部导航栏为 `[中文](#cn-<版本>) | [English](#en-<版本>)`。
- 随后是一两句概括本版本主要改动与重点修复的说明。
- 中文部分分类（首个分类带锚点 `<h3 id="cn-<版本>">`）：
  - `<h3 id="cn-<版本>">新增功能</h3>`
  - `### 体验优化`
  - `### 问题修复`
  - `### 其他变更`
- 中英文之间使用 `---` 分割线。
- 英文部分分类（首个分类带锚点 `<h3 id="en-<版本>">`）：
  - `<h3 id="en-<版本>">Features</h3>`
  - `### Improvements`
  - `### Bug Fixes`
  - `### Chores`
- 全面覆盖本次版本的所有实质改动点（包含功能特性、交互体验、缺陷修复、性能调优、平台系统适配等）。
- 每个改动点用清晰的列表条目（`- **模块名**：说明改动表现及解决的问题。`）阐述。
- 不逐条机械复述无意义的 Git commit，不放任何外部链接。

---

[中文](#cn-0.16.0+pengbao.13) | [English](#en-0.16.0+pengbao.13)

本版本为鹏宝 Bot Phase 3（协作）：主理 Bot 可分派与汇总工作，多个 Bot 可在群聊中协作并使用群记忆、目录、任务板与 Goal，同时新增手机远程、审计时间线、桌面通知与定时唤醒以及外部入口只读状态。本构建为小范围验证构建，版本号沿用 `0.16.0+pengbao.13`，不启用自动更新与下载页发布。

<h3 id="cn-0.16.0+pengbao.13">新增功能</h3>

- **主理 Bot 分派与汇总 / 协作面板与决策卡**：主理 Bot 可把工作分派给其他 Bot 并汇总进度与结果；首页与侧栏提供协作面板，集中展示委派工作、等待用户决定的决策卡与状态流转。
- **多 Bot 群聊与群记忆 / 目录**：支持创建群聊、邀请多个 Bot 与用户 `@` 提及协作；群聊拥有独立的群记忆、成员目录与文件夹视图，群会话不混入普通历史对话。
- **任务板与 Goal**：群内提供任务板（`room.tasks`）、群待办（`room.todos`）与 Goal（草稿、进行、暂停、停止、清除与阶段展示）；首页“任务总览”聚合开放任务、Goal 与跨 Bot 工作，统一展示六种状态；单聊不提供任务板与 Goal，并引导为长期目标创建群聊。
- **手机远程（自建 Relay + Web 导出 / Android 源码构建）**：桌面侧边栏新增「手机」远程面板与二维码配对，设备、模式与配对安全策略由 Host 管理；Relay 使用自建部署包（默认不指向第三方地址），支持 Web 导出、Android 源码构建与后续 iOS 分发流程；远程审批不允许“总是允许”，浏览器远程按白名单 fail-closed。
- **审计时间线**：为委派工作与协作操作提供只读审计时间线，按时间展示“谁 / 何时 / 做了什么”。
- **桌面通知与定时唤醒**：继续完善桌面通知（从 Bot feed notices 触发、按事件去重并支持开关），定时任务设置可管理计划并明确说明休眠/离线行为。
- **外部入口只读状态**：Bot 设置新增「外部入口」只读区块，展示多渠道入口的当前状态与评估结论（本阶段不新增 IM 接入）。

### 体验优化

- **协作与手机远程体验**：完善群聊、任务总览与手机配对流程的交互细节，修复浏览器远程配对链接等使用问题。

### 问题修复

- **协作安全与边界**：群聊与委派操作遵守只读宿主与权限边界；手机远程拒绝默认第三方 Relay 地址，二维码仅接受 `dsbot://pair?`，远程审批与浏览器远控按最小权限收敛。

### 其他变更

- **版本与运行时**：本小范围验证构建沿用 `0.16.0+pengbao.13`（不启用自动更新与下载页发布，待验证通过后再确定正式版本号）；重新 vendor 的 `pengbao-bot` 运行时包含 Phase 3 协作与手机远程端点及文档。
- **发布状态**：`pengbao-desktop`、`pengbao-bot`、`open-webui` 三仓库 prod 已推送；本次通过 GitHub 工作流构建开发包用于小范围验证，不发布正式版本、不更新下载页。

---

This release is PengBao Bot Phase 3 (collaboration): the main Bot can delegate and summarize work, multiple Bots can collaborate in group chats with group memory, a member directory, task boards and Goals, and desktop adds phone remote, an audit timeline, desktop notifications with scheduled wake-ups, and read-only external channel status. This build is a small-scope verification build that keeps version `0.16.0+pengbao.13` and does not enable auto-update or download-page publication.

<h3 id="en-0.16.0+pengbao.13">Features</h3>

- **Main Bot delegation & summaries / collaboration panel & decision cards**: The main Bot can delegate work to other Bots and summarize progress and results. Home and sidebar expose a collaboration panel showing delegated work, decision cards awaiting the user, and state transitions.
- **Multi-Bot group chat with group memory / directory**: Create group chats, invite multiple Bots, and collaborate with `@` mentions; each group has its own group memory, member directory and folder view, and group conversations stay out of ordinary chat history.
- **Task board & Goals**: Groups provide a task board (`room.tasks`), group todos (`room.todos`) and Goals (draft, active, paused, stopped, cleared, with stage display). The home task overview aggregates open tasks, Goals and cross-Bot work across six unified states; direct chats have no task board or Goal and guide users to create a group for long-term goals.
- **Phone remote (self-hosted Relay + Web export / Android source build)**: The desktop sidebar adds a Phone remote panel with QR pairing; devices, modes and pairing policy are owned by the Host. The Relay ships as a self-hosted deployment package (no third-party default address) and supports Web export, Android source builds and the later iOS distribution flow; remote approvals disallow "always allow" and browser remote access is fail-closed against an allowlist.
- **Audit timeline**: Delegated work and collaboration actions get a read-only audit timeline showing who did what and when.
- **Desktop notifications & scheduled wake-ups**: Desktop notifications are refined (triggered from Bot feed notices, deduplicated per event, with an on/off toggle), and scheduled task settings manage plans while explaining sleep/offline behavior.
- **Read-only external channel status**: Bot settings add a read-only external channels section showing current multi-channel status and evaluation conclusions (no new IM integrations in this phase).

### Improvements

- **Collaboration & phone remote UX**: Refined interaction details for group chat, the task overview and phone pairing, and fixed issues such as browser remote pairing links.

### Bug Fixes

- **Collaboration security & boundaries**: Group chat and delegation respect read-only hosts and permission boundaries; phone remote rejects the default third-party Relay address, accepts only `dsbot://pair?` QR URIs, and keeps remote approvals and browser control least-privilege.

### Chores

- **Version & runtime**: This small-scope verification build keeps version `0.16.0+pengbao.13` (auto-update and download-page publication stay disabled until verification succeeds and a final version is chosen); the re-vendored `pengbao-bot` runtime includes Phase 3 collaboration and phone remote endpoints and documentation.
- **Release state**: `prod` in `pengbao-desktop`, `pengbao-bot`, and `open-webui` has been pushed; this build is produced as a development package through GitHub Actions for small-scope verification, without publishing a formal release or updating the download page.

---

[中文](#cn-0.16.0+pengbao.15) | [English](#en-0.16.0+pengbao.15)

本版本为鹏宝 Bot Phase 2：上线技能管理、连接器、定时与后台任务、每 Bot 独立浏览器、Office 与业务技能、决策卡与待处理中心以及桌面通知，让 Bot 从“能对话”升级为“能协作、能按时干活、能安全地处理外部事务”。

<h3 id="cn-0.16.0+pengbao.15">新增功能</h3>

- **技能管理**：Bot 设置可查看该 Bot 全部生效技能（项目 `.dsh/skills`、账号级技能与桌面/内置 provider 技能），支持新建、编辑、删除、导入导出技能包，以及按 Bot 停用/启用技能；模板下发的技能在外部修改或模板更新/回滚后内容指纹不一致时 fail-closed，必须由用户确认后才重新启用。
- **连接器与 MCP**：启用连接器引擎，支持 OAuth、密钥与固定 Header 的自定义 MCP 连接；桌面设置页可登录/管理连接器、填写密钥与自定义 MCP 地址、测试与断开；OAuth 回调固定在 `127.0.0.1:38517/callback`（占用时回退随机端口并禁用 CIMD），登录由系统浏览器打开；CIMD 文档改为鹏宝自有地址，不再引用 `dsbot.app`；保留名 `pengbao_data` 与桌面 `mcp-pengbao-data` 共存。
- **定时与后台任务**：模板任务可按需启用为真实定时任务（支持 `at`/`daily`/`weekly`/`every`，cron 明确不支持），设置页可新建、暂停、恢复或删除定时任务，并可查看与取消后台任务；定时任务只在鹏宝桌面端运行时执行，关闭桌面后不运行、不补跑。
- **每 Bot 独立浏览器**：复用系统 Chrome/Edge/Chromium，每个 Bot 使用独立持久 profile 目录并在删除 Bot 时清理；写操作需用户审批，支付直接拒绝，登录/验证码可人工接管；无可用系统浏览器时降级为只读浏览器并在设置页给出指引，旧桌面 `read_browser`/`open_browser` 通道已关闭。
- **Office 与业务技能**：停用上游 `ds-bot-office` 技能提供方，Bot 会话中的 Office、PPT 与 7 个业务技能统一由桌面插件提供，避免模型调用不存在的 CLI。
- **决策卡与待处理中心**：支持问题卡（背景说明、单选/多选、推荐项、自定义回答、跳过）、视图卡（确认/选项/表单取消等按类型动作）与增强审批卡；首页与侧栏新增待处理入口与聚合弹层，按 Bot 展示审批、问题、视图与连接器/密钥请求（请求卡不显示密钥、只做跳转）。
- **桌面通知与主动唤醒**：窗口隐藏时对新的审批、决策、连接器/密钥请求及完成事件弹出系统通知，按事件 key 做 10 分钟去重，点击通知可定位到对应 Bot 会话；定时任务区显示下次触发时间或已暂停状态，并可提示“定时任务已完成”。

### 体验优化

- **卡片与通知可靠性**：保留推荐选项的宿主原始标签以确保提交成功；隐藏窗口下轮询回退仍以低频刷新以触发通知；桌面 feed 不再合并 `message` 事件，避免定时投递标记被后续 `live` 事件覆盖，并清理已结束运行对应的定时提示。

### 问题修复

- **连接器安全**：OAuth 与自定义 MCP 凭据只写入本机 `secrets.json`（0600），状态、feed、导出模板与日志均不包含明文密钥；连接器写入失败时回滚已保存的密钥引用。
- **浏览器与任务边界**：无系统浏览器时 Host 正常启动并降级只读；模板导入不创建定时任务，模板任务默认关闭，删除 Bot/解除模板不会留下无法清理的孤儿定时任务。

### 其他变更

- **版本与运行时**：版本号递增至 `0.16.0+pengbao.15`；重新 vendor 的 `pengbao-bot` 运行时包含 Phase 2 端点与文档。
- **测试与发布门禁**：补充 Phase 2 单元、UI、端到端与打包门禁测试，覆盖技能、连接器、定时任务、浏览器、Office 技能、决策卡与通知。

---

This release is PengBao Bot Phase 2: skill management, connectors, scheduled and background tasks, per-Bot browsers, Office and business skills, decision cards, a needs-you center, and desktop notifications—taking Bots from chat to reliable collaboration with safe access to external services.

<h3 id="en-0.16.0+pengbao.15">Features</h3>

- **Skill management**: Bot settings now list every effective skill (project `.dsh/skills`, account-level skills, and desktop/built-in provider skills) and support creating, editing, deleting, importing and exporting skill bundles plus per-Bot enable/disable; template-provided skills fail closed on content drift and require explicit user confirmation before re-enabling.
- **Connectors & MCP**: The connector engine is enabled for OAuth, API-key and fixed-header custom MCP connectors, with desktop settings to sign in, manage connections, enter secrets and custom MCP endpoints, test and disconnect. OAuth callbacks stay on `127.0.0.1:38517/callback` (falling back to a random port with CIMD disabled) and sign-in opens in the system browser; the CIMD document uses PengBao's own URL instead of `dsbot.app`; the reserved `pengbao_data` name coexists with desktop `mcp-pengbao-data`.
- **Scheduled & background tasks**: Template tasks can be enabled as real schedules (`at`/`daily`/`weekly`/`every`, with cron explicitly unsupported), and settings can create, pause, resume or delete schedules and inspect or cancel background jobs. Scheduled tasks run only while the PengBao desktop app is running; closing the app does not run or catch up missed tasks.
- **Per-Bot browsers**: Reuses system Chrome/Edge/Chromium with an isolated persistent profile per Bot that is cleaned up when the Bot is deleted; write actions require approval, payments are refused, and login/CAPTCHA can be handed to the user. Without an available system browser the slot degrades to a read-only browser with settings guidance, and the legacy `read_browser`/`open_browser` channel is disabled.
- **Office & business skills**: The upstream `ds-bot-office` skill provider is disabled; Office, PPT and seven business skills in Bot sessions come from desktop plugins so the model never invokes a missing CLI.
- **Decision cards & needs-you center**: Question cards support context, single/multi-select, recommended options, custom answers and skipping; view cards send typed actions for confirm/options/form-cancel; approval cards are enhanced. Home and sidebar expose needs-you entry points and an aggregated sheet grouped by Bot; connector/secret request cards show no secret inputs and only navigate.
- **Desktop notifications & proactive wake-ups**: While the window is hidden, system notifications cover new approvals, decisions, connector/secret requests and completions, deduplicated by event key for 10 minutes and clickable to open the Bot session. Scheduled task rows show the next wake time or paused state and can report scheduled-task completion.

### Improvements

- **Card & notification reliability**: Recommended options keep their raw host labels so submissions succeed; polling fallback keeps refreshing at a lower rate while hidden so notifications still fire; the desktop feed no longer coalesces `message` events, preventing a following `live` event from swallowing scheduled-delivery markers, and stale schedule hints are cleared once the run ends.

### Bug Fixes

- **Connector security**: OAuth and custom MCP credentials are stored only in local `secrets.json` (0600); state, feed, template exports and logs never contain plaintext secrets, and failed connector writes roll back saved secret references.
- **Browser & task boundaries**: Host startup succeeds and degrades to read-only when no system browser exists; template imports never create schedules, template tasks default to off, and deleting a Bot or detaching a template leaves no uncollectable orphan schedules.

### Chores

- **Version & runtime**: Version bumped to `0.16.0+pengbao.15`; the re-vendored `pengbao-bot` runtime includes Phase 2 endpoints and documentation.
- **Tests & release gates**: Added Phase 2 unit, UI, end-to-end and packaging gate coverage for skills, connectors, scheduled tasks, browsers, Office skills, decision cards and notifications.
