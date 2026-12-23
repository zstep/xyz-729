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
