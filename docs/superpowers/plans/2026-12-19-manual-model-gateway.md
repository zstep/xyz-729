# 手动模型配置 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 用可复制的手动网关地址/密钥/模型列表替换「插件配置助手」，并让插件页「检测模型」可用。

**Architecture:** 网关新增持久化的 manual token（跨重启稳定）与 loopback manual 路由；宿主 broker/overview 下发 `{ baseUrl, apiKey }`；设置页替换为手动配置卡片；删除助手控制器与路由。

**Tech Stack:** Electron main TypeScript、Node http gateway、Harness Cordis plugin (JS)、React（无 JSX）、node:test / vitest。

**Spec:** `docs/superpowers/specs/2026-12-19-manual-model-gateway-design.md`

## Global Constraints

- 不暴露账号 JWT；网关只监听 `127.0.0.1`，Host/Origin 校验保持。
- 旧 `pengbao-runtime:*` marker 绑定必须继续可用。
- 不提交包含真实凭据的测试 fixture；token 用重复字符或随机测试值。
- 设置页固定提示：登出或切换账号后本地网关停用。
- 所有中文/英文本地化 key 必须成对存在。

## Review Focus

- 端口被占用时回退随机端口并提示重新复制，而不是让插件请求打到一个非本应用端口后一直失败。
- 图片插件在 `selection: server-only` 时 `/v1/models` 不应列出不可选模型；`pengbao-default-image` 仍能生成。
- manual token 在登出/切换账号（gateway.stop）后立即失效。
- 旧绑定（无 chat 能力、仅有 image/video）的 `/v1/models?kind=image` 从 401 修复为 200。
- 平台/环境拿不到 safeStorage 或端点文件损坏时，应生成新 token/端口且不阻塞登录。

---

### Task 1: 网关 manual token、稳定端口与修复 image-only 模型列表

**Files:**
- Modify: `src/main/enterprise/gateway.ts`
- Modify: `src/main/enterprise/image-gateway.ts`
- Modify: `src/main/enterprise/native-video-gateway.ts`
- Modify: `src/main/enterprise/plugin-configuration-gateway.ts`
- Test: `test/plugin-configuration-gateway.test.ts` / `test/pengbao-gateway.test.ts`

**Interfaces:**
- `PengbaoGatewayOptions` adds `listenPort?: number`, `manualToken?: string`.
- `PluginConfigurationGatewayOptions` adds `manualToken?: string`; `GET /v1/plugin-configuration/manual` returns `{ baseUrl, apiKey }`.
- `ImageLeaseScope` / `NativeVideoScope` add `manual?: boolean`.

- [ ] Step 1: 写失败测试：image-only policy token 请求 `/v1/models?kind=image` 返回 200；manualToken 的 `/v1/models` 含图片模型且带 `capabilities.image_generation`，`?kind=image` 只含图片；manualToken 可 chat/image/video；broker manual route 返回 `{ baseUrl, apiKey }`；固定端口监听与占用回退。
- [ ] Step 2: 运行对应 vitest 目标确认失败。
- [ ] Step 3: 实现网关修改：
  - `listenPort` 尝试监听，`EADDRINUSE` 时回退 0。
  - manual grant（`manual: true`）及 manual image/video lease；`/v1/models` 对 manual 返回动态文本+图片模型（带 capability 标记），`?kind=image` 返回图片模型；manual chat 走兼容校验；修复 `chat.completions` 401 检查位置。
  - image/video manual lease 跳过固定模型 allowlist，改按实时目录校验。
  - plugin-configuration gateway 的 manual GET 路由返回 `baseUrl = gatewayUrl + '/v1'` 和 `apiKey`。
- [ ] Step 4: 运行网关相关测试通过。

### Task 2: 持久化账号手动网关端点并在激活账号时传入

**Files:**
- Create: `src/main/enterprise/manual-endpoint-store.ts`
- Modify: `src/main/shell/app.ts`
- Test: `test/manual-endpoint-store.test.ts`

**Interfaces:**
- `createManualEndpointStore(path, secretStore)` → `{ load(): Promise<{ port: number; token: string } | undefined>, save(endpoint): Promise<void> }`
- `activateAccount` loads/generates endpoint, starts gateway with `listenPort` + `manualToken`, saves effective port/token (best-effort).

- [ ] Step 1: 写失败测试覆盖读写往返、损坏/无法解密返回 undefined、非法 port/token 拒绝。
- [ ] Step 2: 实现 `manual-endpoint-store.ts`（原子写、0600、token 正则 `^[A-Za-z0-9_-]{32,512}$`，port 1..65535）。
- [ ] Step 3: 在 `activateAccount` 中接入 store，生成 `randomBytes(32).toString('base64url')` token 作为回退；端口变化时保存新端口。
- [ ] Step 4: 运行单测通过。

### Task 3: broker/runtime/overview 下发 manual 信息

**Files:**
- Modify: `packages/pengbao-desktop-model-service/private.js`
- Modify: `packages/pengbao-desktop-model-service/plugin-configuration-runtime.js`
- Modify: `packages/pengbao-desktop-model-service/connections.js`
- Test: `packages/pengbao-desktop-model-service/test/plugin-configuration-broker.test.mjs`, `test/model-service-connections.test.mjs`

**Interfaces:**
- broker adds `manual(options?) → Promise<{ baseUrl: string; apiKey: string }>`
- runtime controller adds `manual(options?)` (disposed 时抛 `UNAVAILABLE`)
- `overview()` returns `manual?: { baseUrl, apiKey }`；runtime 不可用/调用失败时省略该字段，不影响其余 overview。

- [ ] Step 1: 写失败测试（broker 校验响应形状与 token/baseUrl 格式；overview 有/无 runtime 及失败场景）。
- [ ] Step 2: 实现 broker `manual` + runtime `manual` + overview 注入。
- [ ] Step 3: 运行包内 node:test 目标通过。

### Task 4: 设置页替换助手为手动配置卡片，移除助手后端路由与特殊处理

**Files:**
- Modify: `packages/pengbao-desktop-model-service/client.js`
- Modify: `packages/pengbao-desktop-model-service/index.js`
- Modify: `packages/pengbao-desktop-model-service/index.d.ts`
- Delete: `packages/pengbao-desktop-model-service/plugin-configuration.js`, `plugin-configuration.d.ts`, `test/plugin-configuration-controller.test.mjs`
- Modify: `src/main/harness-shell.ts`, `test/harness-shell.test.ts`
- Test: `packages/pengbao-desktop-model-service/test/model-service-client.test.mjs`

**Interfaces:**
- Client no longer calls `configuration.*`; renders `data-testid="model-service-manual-config"` with address/key/model copy controls.

- [ ] Step 1: 更新客户端测试：断言手动配置卡片显示地址/密钥/模型、复制按钮写入剪贴板、提示登出/切换账号后网关停用、无 `configuration.inventory` 请求；旧助手测试移除或改为缺失 manual 时的降级提示。
- [ ] Step 2: 实现 client.js 手动配置卡片与新 zh/en 文案，删除助手 hook/文案/调用。
- [ ] Step 3: 从 `index.js` 移除 `setupPluginConfiguration` 注入与导入；更新 `index.d.ts`；删除 controller 文件与测试；清理 harness-shell 的 analyze 超时特例与测试分支。
- [ ] Step 4: 运行客户端测试、harness-shell 测试、typecheck 通过。

### Task 5: 全量验证

- [ ] 运行 `npm run typecheck`。
- [ ] 运行网关/vitest 相关文件与 `packages/pengbao-desktop-model-service/test/*.test.mjs`。
- [ ] `git diff --check`；检查无凭据/临时文件进入 diff。