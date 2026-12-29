# Third-party notices

本产品包含 DeepSeek Harness 运行时 `@deepseek-ai/dsh` `0.2.2-rc.1`，并将桌面壳与 Host 入口从同一上游移植进本仓库。上游仓库是 [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)，基线 tag 是 `dsh-v0.2.2-rc.1`，提交 `66491b05e3f05ad35bcdd4f6cd7ed26041d9e3db`。移植代码不在每个文件头重复许可声明，版权和许可集中保留在本文件。

## DeepSeek Harness

Copyright (c) 2026 DeepSeek

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## DS Bot (ds-bot)

Copyright 2026 Fei2411 and the DS Bot contributors

Apache License, Version 2.0.

来源：[Gitee `cheilpengtai/pengbao-bot`](https://gitee.com/cheilpengtai/pengbao-bot) 的 `prod` 分支（版本与提交固定在 `pengbao-bot.lock.json`）。随包 `ds-bot` 运行时已修改：去掉 client 面（不复制 `client.js`、`office.js`、`src/client/`、`test/`、`dev/`，并移除 `package.json` 的 `dsh.client` 与 `exports["./client"]`），并加入 `pengbao/` 适配层。原始 `LICENSE` 与 `NOTICE` 随 vendored 包保留在安装包的 `pengbao-bot/generation/node_modules/ds-bot/` 中；随包保留的宿主侧 `link.js` 是上游构建的 Node bundle（供 `src/host/phone.js` 使用），内含 `@noble/ciphers`、`@noble/curves`、`@noble/hashes`（MIT，Paul Miller）、`@lukeburns/clatterjs`（MIT，Joni Lepistö）与 `ws`（MIT，contributors），详细许可清单见随包的 `NOTICE`。宿主 PWA 图标与 README 中的 DS Bot 品牌素材不在本任务处理范围，留给 Task 17/18 的品牌门禁处置。

## DS Bot UI 组件 (pengbao-ui)

Copyright 2026 Fei2411 and the DS Bot contributors

Apache License, Version 2.0.

来源：[Gitee `cheilpengtai/pengbao-bot`](https://gitee.com/cheilpengtai/pengbao-bot) 的 `pengbao-ui/`（版本与提交固定在 `pengbao-bot-ui.lock.json`，构建产物提交在该仓库的 `pengbao-ui/dist/`）。桌面端随包分发的 `pengbao-bot-ui-client.js` 是 DS-Bot UI 组件的单文件 CJS 产物，随包保留在其所在目录与 tarball 中的原始 `LICENSE` 与 `NOTICE` 里（安装包位置：`pengbao-bot/ui/` 与 `app.asar/node_modules/pengbao-desktop-bot-ui/`）。

上游修改说明：
- 新增 `pengbao-ui/` 薄入口：仅复用 DS-Bot 的 `CapabilitiesPage`、`DetailsDrawer`/`BotSettingsForm`、`TeamSidebar` 与 `team-core` actions/样式/i18n，对接桌面端已有的 host-only `/api/bot` 运行时；不打包 DS-Bot 的设置壳、完整 `client.js`、`NotificationWatcher` 或 `conversation.*` 槽位注册。
- `ds-bot/src/client/sidebar.js`：`TeamSidebar` 增加可选 `embedded` 属性，内嵌到 DSH 侧栏时跳过 `body` portal、`chatRoom` 布局副作用与快捷键接管；默认未传时行为不变。
- `ds-bot/src/client/details-drawer.js`：`DetailsDrawer` 增加可选 `browserView` 属性，用于在桌面端「浏览器」tab 渲染 Phase 2D 桌面浏览器状态；默认未传时行为不变。
- `ds-bot/src/client/mark.js` 与 `ds-bot/src/client/dsh-primitives.js`：增加可选 brand-logo 覆盖，对 whale 形状（含 `MAIN_LOOK`）且未上传照片的 Bot 标记以及 `FishLogo` 渲染鹏宝 AI 品牌 logo；非 whale 形状、用户上传照片与未注册 logo 时保持上游行为不变。
- 品牌 logo 资源：`pengbao-ui/assets/pengbao-logo.png`（128×128 PNG）源自鹏宝桌面端自有品牌标志 `build/pengbao-b2-mark.png`，未使用 DS-Bot 品牌素材，构建时内联为 data URL 进入 `pengbao-bot-ui-client.js`；资源来源、哈希与生成命令记录在随包 `pengbao-bot/ui/README.md` 与 `NOTICE` 的修改说明中。

产物通过 DSH 平台模块 `react` / `react-dom`（MIT，Copyright (c) Meta Platforms, Inc. and affiliates）与 `@deepseek-ai/dsh-client-ui-primitives`（随 DSH，MIT）在运行时解析，不内联进该 bundle；bundle 内联的 DS-Bot 组件代码、7 语言文案与样式来自上述 Apache-2.0 上游，其中涉及的第三方许可见随包 `NOTICE`。

## dsh-weknora

`@wxg-prc-cpg/dsh-weknora` `0.1.0` (MIT License)

Copyright (c) WeKnora contributors

来源：[Tencent/WeKnora](https://github.com/Tencent/WeKnora) 的 `packages/dsh-weknora`（npm `@wxg-prc-cpg/dsh-weknora@0.1.0`）。桌面端通过根依赖打包该插件，由主机进程按当前登录用户注入只读知识库插件 Key 后启用。

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Playwright (playwright-core)

Copyright (c) Microsoft Corporation.

Apache License, Version 2.0. 根依赖 `playwright-core@1.64.1` 用于 Samsung Knox Portal 公司邮箱独立浏览器 profile 的登录与无头 API 访问；随 npm 包保留的 `LICENSE` 文件位于 `node_modules/playwright-core/LICENSE`。
