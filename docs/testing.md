# 测试规范

本规范定义测试分层、命令选择、Windows 本地约束和性能预算。目录级的测试要求（如 `test/shell/`、`test/host/`）仍以相邻 `AGENTS.md` 为准，本文不重复；交付报告要求见根 `AGENTS.md` 第 4 节。

## 1. 为什么需要分层

测试套件以集成验证为主，不是纯单元测试的集合。当前共约 394 个测试文件，其中 79 个命中 `WINDOWS_SERIAL_SUITES`，必须串行执行：它们会启动真实 Electron/Harness 子进程、解包归档、调用 pnpm、转换 Office/PPT 文档。

可对照的实测记录：

- 2026-10-29 一次本地 Windows 全量（当日 284 个文件、2892 个用例，`CI=true npm test`，22 个文件 / 70 项失败）耗时 1584.87s。失败用例的 60s 超时显著拉长总时长，**不能当作通过态基线**。
- 2026-12-11 以 `CI=true` + Electron 运行器启动全量，约 40 分钟仍未结束，随后被会话结束中断；该次没有完成记录。
- [CI 耗时与缓存分析](ci-performance.md) 记录的上游 CI 快照中，完整 Windows 套件为 364 秒（托管 runner、套件规模更小、缓存命中）。

共同点是文件级串行加进程启动密集；具体时长随失败用例、缓存和机器状态波动很大。优化目标是让通过态的全量回到分钟级，不能接受几十分钟的串行路径。

因此：

- 全量慢不是缺陷，而是集成覆盖的成本。**不要用全量回归代替单文件迭代。**
- 交付前仍必须跑到全量；分层的目的是把全量放到正确的时机，不是减少覆盖。

## 2. 分层与命令

| 场景 | 命令 | 覆盖范围 | 典型耗时 |
| --- | --- | --- | --- |
| 修改迭代 | `npx vitest run test/<name>.test.ts` | 指定文件 | 秒级到 1 分钟 |
| 影响面不确定 | `npm run test:fast` | 并行套件（排除串行集合与 `WINDOWS_COMPLETE_EXCLUDES`） | 分钟级 |
| Windows 交付前 | `npm run test:full` | `windows-parallel` + `windows-serial` 两段，等价旧 CI 全量 | 数分钟到十几分钟 |
| macOS 交付前 | `npm test` | 默认包含全部套件（含 5 个 Windows 不支持的套件） | 数分钟 |

- 定向运行用 `npx vitest run`，不会触发 `pretest` 的资源准备；`npm test`、`npm run test:full` 会先执行 `pretest`（imagegen/office/ppt）。冷缓存下的下载属于一次性成本，不计入测试本身性能。
- `--mode windows-parallel` / `windows-serial` 以 `vitest.config.ts` 的 `WINDOWS_SERIAL_SUITES` 为准。新增必须串行的套件时先改该清单，不要在命令里临时加 `--no-file-parallelism` 掩盖冲突。
- 只改文档时按根 `AGENTS.md` 处理，不要求运行测试。

## 3. Windows 本地硬约束

1. **不要在本地设置 `CI=true` 跑整套。** `vitest.config.ts` 在 `CI && win32` 时把 `fileParallelism` 关成 `false`，394 个文件会全部串行——2026-12-11 那次全量正是因此超过 40 分钟仍未结束。需要全量时用 `npm run test:full`。
2. **不要把整套回归包进 `--no-file-parallelism`。** 串行集合已由配置定义；只有定向用例确需独占用户数据、端口或临时目录时才按文件串行。
3. **运行器按测试契约选择，不要整套默认换成 Electron。** 大多数套件和类型检查在 Node 下运行即可；只有确实依赖 Electron ABI（如 node-pty 原生模块）或契约明确要求 Electron 时才使用 Electron，并优先让用例自己 spawn。Electron 的启动开销按 worker 或文件累计；个别测试（如 `open-in-app-environment`）反而要求 standalone Node，因为其子进程 fixture 使用 `process.execPath`。
4. **异常耗时先复现再归因。** 相邻会话曾出现一次 Electron 模式 `tsc --noEmit` 耗时 28 分钟，但随后完全相同的命令只需 5–31 秒。单次异常不能作为"Electron 一定慢"或"代码回归"的结论；先看同时段是否有其他任务、缓存或杀毒扫描。
5. **多个 worktree 并行跑测试前先隔离用户数据。** 共享开发 Profile 或临时目录的套件会互相踩（见根 `AGENTS.md` 的启动目录与插件解析拓扑）。测试会失败在锁、端口或安装状态上，而不是被测行为。

## 4. 性能预算与排查

- 目标：Windows 两段全量之和 ≤ 15 分钟；单文件定向 ≤ 60 秒。超过时先减少进程启动、拆分套件或复用 fixture，而不是继续提高 CI 超时。
- 先测量再优化：`npx vitest run --mode windows-parallel --reporter=verbose`（或 `--reporter=json --outputFile`）按文件耗时排序，优先处理最慢的 20 个文件。
- 常见可优化项：每个用例重复启动 Electron、固定 `setTimeout` 等待、真实下载/安装、重复解包同一归档。改这些测试要做同等的失败路径覆盖，不能只把等待时间调小。
- CI 的 `windows-tests` 矩阵让 parallel/serial 两段并发执行，单阶段超时 30 分钟；本地用 `npm run test:full` 得到的是两段串行执行的等价覆盖，不代表 CI 墙钟时间。该拆分会多消耗一次依赖安装和构建的 runner 时间，换取墙钟时间；runner 配额紧张时可只把 serial 阶段拆成独立 job。
- Windows 本地可把仓库、`node_modules`、`.build`、`dist*` 加入 Defender 排除；这是本机开发环境建议，不代表 CI 或用户机器行为。

## 5. 交付证据

- 报告实际运行的命令、文件范围和结果；定向运行不等于全量通过，未运行的全量或平台验收必须写明。
- 测试通过只证明自动化套件；涉及启动、IPC、UI、安装迁移、更新或打包时，仍按根 `AGENTS.md` 做对应真实流程验收。
- 修改测试配置、串行清单或 CI 测试步骤时，交付说明要写明改动的阶段、原因和覆盖变化，不能只报告"测试通过"。