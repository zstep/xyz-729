# Knox Mail（CLI + 桌面端工具）

通过**独立的持久化浏览器 profile**（登录入口 `https://www.samsung.net/`）连接 `https://kor3.samsung.net/mailapp/`（Samsung Knox Portal webmail），提供：

- 统一 CLI：`knox-mail`，支持 `--json` 机器可读输出。
- 鹏宝 AI 桌面端工具：文件夹、列表、搜索、阅读、附件、发信、回复、转发、草稿、移动、复制、删除、标记已读/未读、旗标、垃圾邮件等。
- 设置页「Knox Mail」：展示登录状态、账号、profile 路径，并提供「打开登录窗口」授权入口与宿主工具开关。

> 本功能使用公司内部非公开 Web 接口，接口路径或字段可能随公司系统更新而变化；请遵守公司信息安全与合规要求，仅处理工作授权范围内的邮件。

## 首次登录

1. 在桌面端打开 **设置 → Knox Mail**，点击 **打开登录窗口**；或运行 CLI：
   ```bash
   node packages/pengbao-desktop-knox-mail/bin/knox-mail.mjs auth login
   ```
2. 会打开一个**有头浏览器窗口**并默认访问 `https://www.samsung.net/`（优先使用本机 Microsoft Edge 的 `msedge` 通道，使用独立 profile 目录，不会读取/修改你日常 Edge 的 Cookie）。未登录时直接访问 `https://kor3.samsung.net/mailapp/` 只会显示空白页，因为两个站点共享同一套三星 SSO 会话/Cookie，必须先在该入口页面登录。
3. 在 `https://www.samsung.net/` 页面完成三星公司 SSO（含二次验证）；登录成功后 `https://kor3.samsung.net/mailapp/` 即可正常进入。
4. CLI/桌面端会轮询 `/mail/rest/v1/menu/userInfoJson`；检测到已登录（200）后自动关闭窗口并关闭浏览器，profile 保存在本机。
5. 登录入口可通过 CLI `--login-url <地址>` 或环境变量 `KNOX_MAIL_LOGIN_URL` 覆盖（默认 `https://www.samsung.net/`）。

日常命令与桌面端工具均以**无头模式**复用同一个 profile：打开上下文后如缺少三星 SSO 会话 Cookie（`EP6_UTOKEN`），会先在无头页面访问一次 `https://www.samsung.net/` 完成 SSO 握手并等待该 Cookie（每个上下文只执行一次），随后通过该上下文的 Cookie 调用同源 REST API；不会打印或落盘 Cookie 明文。

## Profile 位置

- 默认：`~/.pengbao/knox-mail/profile`（Windows 为 `%USERPROFILE%\.pengbao\knox-mail\profile`）。
- 可通过 `--profile-dir <目录>` 或环境变量 `KNOX_MAIL_PROFILE_DIR` 覆盖（CLI、主进程登录 IPC、宿主工具都会读取同一变量）。
- 建议把该目录视为敏感数据：不要提交到仓库、不要同步到公共位置。退出登录/排查时可关闭应用后自行删除该目录重建。

## CLI 使用

在仓库中可直接运行 `node packages/pengbao-desktop-knox-mail/bin/knox-mail.mjs`；安装后包声明了 `knox-mail` bin。下面用 `knox-mail` 简写。

全局选项：`--json`、`--profile-dir <目录>`、`--channel <msedge|chrome|chromium>`、`--executable <浏览器可执行文件>`、`--login-url <地址>`、`--headed`、`--timeout <秒>`。

```bash
# 认证
knox-mail auth status
knox-mail auth login
knox-mail auth status --json

# 浏览/检索（只读）
knox-mail folders
knox-mail list --folder INBOX --limit 20
knox-mail list --folder TRASH --unread
knox-mail search "invoice" --limit 20
knox-mail read 1:12345
knox-mail read 1:12345 --html
knox-mail read 1:12345 --origin
knox-mail read 1:12345 --headers
knox-mail read 1:12345 --mark-read
knox-mail raw 1:12345 --format eml --out ./message.eml
knox-mail attachments list 1:12345
knox-mail attachments download 1:12345 --attachment 0 --out ./report.pdf
knox-mail summary 1:12345 --length short

# 写操作（请确认后再执行）
knox-mail send --to alice@samsung.net --cc bob@samsung.net --subject "周报" --body "内容" --attach ./report.pdf
knox-mail send --to alice@samsung.net --subject "HTML 邮件" --body-file body.html --html
knox-mail reply 1:12345 --all --body "收到"
knox-mail forward 1:12345 --to carol@samsung.net
knox-mail draft --to alice@samsung.net --subject "草稿" --body "稍后发送"
knox-mail mark read 1:12345
knox-mail mark unread 1:12345
knox-mail flag 1:12345 --on
knox-mail pin 1:12345 --on
knox-mail move 1:12345 --to TRASH
knox-mail copy 1:12345 --to 101
knox-mail delete 1:12345            # 默认移入回收站
knox-mail delete 1:12345 --permanent
knox-mail spam 1:12345 --report
knox-mail restore 5:12345 --to INBOX
```

邮件标识格式为 `folderID:mailSeq`。常用文件夹 ID：1=收件箱、2=已发送、3=草稿、4=垃圾邮件、5=回收站、8=稍后处理；也可用文件夹名称（如 `INBOX`、`TRASH`）或自定义文件夹名，CLI/工具会查询文件夹列表解析。

`--json` 成功输出 `{ "ok": true, ... }`，失败输出 `{ "ok": false, "error": { "code", "message", "hint?" } }` 并以非零状态退出。未登录/会话失效时错误码为 `KNOX_AUTH_REQUIRED`，提示重新执行 `knox-mail auth login` 或点击桌面端「打开登录窗口」。

## 桌面端集成

- 宿主插件 `pengbao-desktop-knox-mail`（`index.js`）在 Harness 宿主进程中通过 `@deepseek-ai/dsh-tools` 注册工具：
  - 只读：`list_folders`、`list_mails`、`search_mails`、`read_mail`、`list_attachments`、`download_attachment`
  - 写操作：`send_mail`、`reply_mail`、`forward_mail`、`draft_mail`、`move_mail`、`copy_mail`、`delete_mail`、`mark_read`、`flag_mail`、`spam_mail`
- 写操作通过 `tools/pre-execute` 返回 `ask`，沿用桌面端审批/权限机制，由用户确认后执行；只读工具直接运行。
- 每次工具调用在串行队列内打开独立 profile 的无头浏览器上下文、完成请求后立即关闭；profile 由文件锁保护，避免与登录窗口并发写入同一 Chromium profile。
- 16 个宿主工具在 `execute` 输出边界统一做 lossless JSON 净化（递归去除 `undefined` 键、数组空洞/undefined 转 `null`、`NaN/±Infinity/-0` 转合法 JSON 数值、`BigInt` 转字符串、非 plain 对象转 plain/字符串、循环引用转字符串），避免 DSH 工具注册表报 `value is not lossless JSON`。
- 设置页状态查询与「打开登录窗口」经 preload 桥 `window.dshDesktop.knoxMail.request('status'|'login'|'plugin-status'|'set-enabled')` → 主进程 IPC → 子进程运行 CLI 或读写宿主插件开关状态实现（`src/main/shell/knox-mail-ipc.ts`）。子进程仅返回 JSON，不涉及 Cookie 明文。
- 设置页 client 在独立包 `pengbao-desktop-knox-mail-ui`（`npm run knox-mail:ui:build` 生成其 `client.js`），始终随普通 Profile 挂载；宿主工具行 `pengbao-desktop-knox-mail` 可经设置页开关关闭（状态保存在 `desktop-host-plugins.json`，复用 `resolveHostPluginState` / `setHostPluginEnabled`）。关闭后下次启动不注册任何 Knox Mail 工具、不再检查登录状态，设置页仍可见并可重新开启；切换后提示“重启后生效”。
- 桌面端打包依赖 `playwright-core@1.64.1`（不下载额外浏览器，优先复用系统已安装的 Edge/Chrome）。

## 测试

无需真实账号即可运行：

```bash
npx vitest run test/knox-mail-api.test.mjs test/knox-mail-cli.test.mjs test/knox-mail-browser-login.test.mjs test/knox-mail-host.test.mjs test/knox-mail-lossless.test.mjs test/knox-mail-ipc.test.ts test/knox-mail-ui.test.mjs test/knox-mail-ui-interaction.test.mjs test/knox-mail-product-patch.test.ts test/knox-mail-plugin-toggle.test.ts
npm run typecheck
npm run build
```

测试使用 mock HTTP 传输与注入的客户端工厂，覆盖请求构造、响应解析、登录失效错误、CLI 命令、宿主工具审批、主进程 IPC 与设置页渲染。开发/测试期间不要发送、删除或修改真实邮件。

## 排障

- **提示未登录 / `KNOX_AUTH_REQUIRED`**：重新执行 `auth login` 或点击设置页「打开登录窗口」，在打开的 `https://www.samsung.net/` 页面完成 SSO 与 2FA（登录成功后 `mailapp` 才可正常访问）。
- **`PROFILE_BUSY`**：已有登录窗口或另一个命令占用 profile，关闭相关浏览器窗口后重试。
- **`BROWSER_LAUNCH_FAILED` / `BROWSER_UNAVAILABLE`**：确认已运行 `npm ci`；安装 Microsoft Edge/Google Chrome，或用 `--executable` / `KNOX_MAIL_BROWSER_EXECUTABLE` 指定浏览器。
- **`LOGIN_TIMEOUT`**：登录窗口在超时时间内未完成公司 SSO；可调大 `--timeout`。
- **群发/外部收件人被拦截或返回 `MLxxx` 错误**：由 Knox Mail 策略/审批规则决定，按返回的错误码提示在原网页版 Knox Mail 中处理。
- **接口字段变化**：本工具基于对 `mailapp`/`formapp` 前端 bundle 的逆向实现，若公司更新后的接口结构变化，需要更新 `lib/knox-api.js` 与 `lib/compose.js` 中的端点/字段映射。

## 实现说明与待校准范围

只读接口已用专用 profile 真实校准：`folders/list?myFolderEnabled=N`、`mails/list?form=lnb`（含 `currentPage/relatedView/pageNavigation` 与 `headerVOs` 字段）、`mails/read`（`parsedContent.markdown`/`contentHtml`/`attaches`）、`/mails/keyin/search`、`/mails/headers/read`（`resultMap`）、`/mails/origin/read`（`resultStr`）及附件下载。开发阶段未真实执行发送/删除/移动/标记等写操作，以下写操作映射按前端 bundle 结构实现并集中在一处，使用前请按实际账号确认：

- 发送/回复/转发/草稿 payload 按 compose 前端 `yvt` 字段结构从 `/mails/editor/compose` 响应构造（发件人从 `viewModel.mailPolicy.usingDomains` / `userInfoJson` 解析，`contentType=MIME`）；草稿保存地址为 `/mails/draft/save`，回复/转发分别为 `/mails/reply/send`、`/mails/forward/send`。
- 附件上传：`POST /mail/attach/servlet/fileUpload` 的 multipart 字段 `uuid/desc/filePath/container/user/destKind/fileName/fileId/files[]`，响应按 `{ status: 200, body: [...] }` 或数组解析，取 `savName`/`path` 作为 `filePath`。
- 附件下载：`GET /mail/attach/servlet/fileUpload?getfile=<url-encoded user|container|path|savName|encoded name|destKind>&filename=<encoded name>`；`getfile` 整段做一次 `encodeURIComponent`（真实详情 `pathEcpt:true` 的 `filePath` 保留自身编码）；若详情返回同源 `url` 且含 `getfile`/归档路径则优先使用，拒绝非同源 URL 以免泄露 Cookie。
- 搜索默认使用 `/mails/keyin/search`（`keyInSearchText`），可选 `--mode simple|detail` 走 `/mails/{type}/search`；详细搜索字段映射为 `searchVOList`/字段名。
- 列表筛选（`--unread`、`--attachments`、`--important`）使用前端真实筛选接口 `POST /filters/search`（保留 `folderID` 作用域与 `filterVOList`），普通文件夹列表使用 `POST /mails/list?form=lnb`。
- 旗标（星标/重要）使用 `/mails/flag/update`，`flagCode=IMPORTANT`；标记已读/未读使用同一接口 `flagCode=OPEN`。
- 删除默认调用 `/mails/remove`（移入回收站），`--permanent` 调用 `/mails/delete`；恢复通过 `/mails/restore`。
- LLM 摘要调用 `/mails/llm/summary`（`folderID`、`mailSeq`、`lengthType`、`llmType`），接口结构按最可能形式实现，可选功能。
- 文件夹创建/重命名/删除按 `folders/create`、`folders/rename`、`folders/remove` 的查询参数实现；如公司策略禁止会返回对应错误。
