# MCP 跨库访问与原生文件迁移

2026-12-09，`FEAT-20261209-mcp-cross-vault`，`feature`，`MERGED`。基线 `main@3f3f2e6`，任务分支 `codex/feature-mcp-cross-vault-20261209`，工作树 `/Users/weifei/.codex/worktrees/mcp-cross-vault-20261209/we-note`。影响服务端和各端个人设置，在任务分支验收。

> 这次最值得补的是跨库访问、新建笔记库、跨库移动。桌面端停在 private 时，从同一个 MCP 连接创建 Betta，把 Job/Betta 的内容移到新库根目录，再查到目标已同步、来源已回收。

## 验收条件

- 同一服务地址独立于桌面窗口。`list_vaults` 仅列出明确授权的库和有效读写权限，`create_vault` 单独授权，返回可用库 ID，超时重试幂等。
- `list_entries` 支持直接子项、递归与空目录。`transfer_entries` 支持搬整个目录和仅搬内容、原生文件与关联资源。同名冲突保护来源，先校验目标和同步日志，再次核对来源版本后移入回收站。`get_operation` 在来源消失后、重启和重试时仍可查询进度。核对源/目标权限、阅读保护、目标变更、源新增/编辑和重复调用。
- `export_entries`、`import_bundle` 支持选定条目的相对路径、原生导图和附件。验证 Obsidian Markdown、相对路径 PNG、子目录和空目录。支持一次导入整棵原生导图并返回样式和资源的保留情况。GitMind 提供转换后的树。
- 个人设置 → MCP 连接中选择授权库、读写和独立建库权限，复制 Codex 配置、撤销授权。兼容现有单库客户端 MCP 和笔记助手。共享个人设置使用 Ant Design 控件、现有 WorkspaceTheme 与 AppShell。
- 在独立普通账号、模拟库与临时文件上跑两种移动语义，检查内容哈希、同步清单和回收站。真实个人笔记不参与验收。

- 网页和已登录的桌面、移动端在「MCP 连接」只提供一个新建入口。同一个 `/mcp` 地址、令牌和配置可以读写笔记、编辑导图、建库、迁移和查询回执。调整已有连接的授权库与建库权限后，原配置即可使用新权限。
- 旧版已发的本机授权可查看和撤销，原有离线待同步内容仍可处理。仅本地使用的客户端保留离线笔记工具。

## 实施与兼容

`PLANNED` → `IN_PROGRESS`。先写 Go HTTP 协议与存储阶段回归，再实现持久授权与操作事务，接入现有库、文件、图片、同步和回收站接口，最后构建测试网页和桌面。使用 `go test ./...`、前端测试和独立服务完成验证。

上个正式版 `v1.8.0`。先备份 SQLite 和对象存储，升级服务以增量创建授权和操作记录，再更新客户端。沿用既有文件、资源、版本与变更日志格式，保留原 MCP 入口及最低客户端版本策略。回滚前完成或记录进行中的跨库操作，可切回旧二进制读取已落盘文件，来源在回收站可恢复。发布说明应区分服务端已同步与设备下一次拉取。

## 开发记录

红阶段，在 `services/api` 执行 `go test ./internal/httpapi -run 'TestMCP(MultiVaultTransfer|BundleAndNativeTree)$' -count=1`，两个用例都在创建授权时收到 404，退出 1。

随后补齐单库笔记工具的显式库路由，`TestMCPExistingToolsUseExplicitVault` 最初在搜索时返回未知工具。浏览器用例在「新建跨库连接」处先超时，接入共享设置后通过。资源回归最初在来源库删除后找不到图片，批量导图缺少外链和缺图报告，Obsidian 图像嵌入未转换。另两个红例捕获了加锁后仍可读历史回执，以及导入时同名目录被静默合并的问题。各红例均先复现再修复。

## 实现和自审

- 服务端为连接保存令牌摘要、显式库范围和独立的建库授权。每次请求重新取当前用户和成员权限，写入前在同一事务内再次校验。网页和桌面共享授权与复制配置组件，原本的本机 MCP 继续支持离线笔记和插件。
- 跨库移动把来源文件 ID、版本、哈希和目录成员持久化。校验目标文件与附件、写同步日志、记录目标回执同事务提交，清理来源是另一个事务。清理前重新检查两侧，冲突时整批保留来源。整目录按标准回收站分组，关窗、服务重启和客户端超时后均可查询回执。
- 原生 `.mind.json` 按原始字节传输。包的资源引用随文件版本保存。普通编辑继承仍存在的关联，导图编辑器按目标库权限取图。已验证的跨库副本保留原生图的旧图片地址。外部图片保持引用，服务端不下载。Markdown 仅改写数据中的链接目标，保留代码示例和换行。
- 自审增加了目标附件回读、读取受保护回执前复查、相同目录拦截、导图图片实际显示、Obsidian 嵌入与代码示例区分，以及单库和服务端编辑工具的协议一致性测试。

## 分支交付

2026-12-09，`IN_PROGRESS` → `DELIVERED`。受测提交 `eab7233`，分支 `codex/feature-mcp-cross-vault-20261209`。

| 验证范围 | 结果 |
| --- | --- |
| 服务与存储 | 在 `services/api` 运行 `go test ./...`、`go test -race ./internal/store ./internal/httpapi -run MCP -count=1`、`go vet ./...` 均退出 0。HTTP 与真实 SQLite 用例覆盖双端权限、阅读保护、同名冲突、写入后重启、来源或目标变化、并发重试、整目录和仅移动内容、空目录及回收站。 |
| 原件和附件 | 验证 `机器人profile.mind.json` 和图片的 SHA-256，删除来源库后仅可访问目标库的成员仍可读取图片。一次导入 856 个节点，检查节点样式、主题、方向、关系线、外链和缺图报告。Obsidian 的相对链接、图片嵌入、代码示例和空目录完成导入导出往返。 |
| MCP 客户端 | 使用官方 TypeScript SDK 的 Streamable HTTP 客户端握手、发现 16 个工具、连续建库、迁移和查回执。用 `codex mcp get` 的临时参数验证生成配置的地址和请求头字段。 |
| 网页与手机 | `npm run build --prefix apps/web` 通过，在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs` 通过 81 项。`tests/account-mcp.mjs` 和 `tests/client-mcp.mjs` 对真实服务验证配置复制、关闭窗口后迁移、渲染随包图片、撤销、原有单库和离线编辑。BlueStacks 的 Android 16 浏览器通过屏上控件选择 Job 的编辑和建库权限，生成 Codex 配置并撤销。 |
| 桌面 | `cargo test --locked --workspace` 通过。设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19083` 后运行 `cargo test --locked -p wenote-sync --test mcp_cross_vault -- --ignored` 通过。保持真实 `Notebook` 对象打开，分别同步来源和目标到本地目录，确认目标原件逐字节一致、源文件消失。已构建桌面前端也通过原生测试桥调用真实服务，在 `private` 里授权、建库、移动和撤销。macOS 调试包构建与签名校验通过。Mac 当时锁屏，原生窗口点按待人工验收。移动端本轮验证 Android 浏览器，未运行 iOS 原生客户端。 |
| 升级与回滚 | 使用本地标签 `v1.8.0` 编译的旧程序与任务服务交替打开同一个临时 SQLite 和对象目录。旧版写来源文件，新版迁移，旧版读取目标清单、原件和回收站，再升级后按原 ID 查询并重试得到同一结果。原版本门槛回归覆盖低于配置下限时的 HTTP 426 和 `CLIENT_UPGRADE_REQUIRED`。 |

服务地址 `http://127.0.0.1:19083`，MCP 地址 `http://127.0.0.1:19083/mcp`，交付时 PID `88736`，`/healthz` 返回 `ok`。从本任务工作树启动，数据在 `services/api/data/`，日志在 `dist/local/server.log`。在此工作树运行 `./scripts/local.py stop` 可停止实例。macOS 验收应用为 `target/debug/bundle/macos/WeNote Cross Vault.app`，直接双击启动，应用标识 `com.wenote.desktop.localtest.crossvault`。

### 复验步骤

1. 登录 `http://127.0.0.1:19083/?vault=6gd0638q`。普通账号 `mcp-review@example.invalid` 已重新登录验证，密码随交付消息提供。账号中已准备 `private`、`Job` 和 `Job/Betta` 下的原生导图、Markdown 与一个空目录。
2. 保持 `private` 打开。在「个人设置 → MCP 连接 → 新建连接」勾选 `Job`、该库的「可编辑与回收」和「允许创建笔记库」，生成并复制配置，在助手中连接。
3. 让助手“创建 Betta 库，只把 Job/Betta 的内容移到 Betta 根目录，然后报告操作 ID、同步和回收状态”。在新库能看到 `机器人profile.mind.json`、`说明.md` 和 `留空`，来源的 `Betta` 目录仍在，`应当保留.md` 在目录外。
4. 另测整体搬移时，为 `private` 和 `Job` 同时授权编辑，用新操作 ID 将 `private/思维导图` 以 `folder` 模式移入 `Job` 根目录，查看 `Job/思维导图` 与来源回收站。`get_operation` 可在来源文件消失后继续查询。

## 本轮验收反馈

2026-12-09，`DELIVERED` → `CHANGES_REQUESTED` → `IN_PROGRESS`。用户希望笔记工具与跨库工具放进同一个 MCP。沿用此工作树，先为唯一配置入口、同令牌调整权限和连续执行单库与跨库操作补失败用例，再修改个人设置、授权接口和使用文档。

红阶段，`go test ./internal/httpapi -run TestMCPUpdateScopesOnSameConnection -count=1` 返回 405；对 19083 旧实例运行 `node tests/account-mcp.mjs` 发现额外的「授权当前笔记库」入口；`cargo test --locked -p wenote-sync --test mcp_cross_vault -- --ignored` 返回 `unknown profile action`。三个用例均先失败。

手机复验发现设置页把勾选框和库名分成两行。加入小屏位置断言后 `tests/account-mcp.mjs` 退出 1，再针对 MCP 范围选择区修复样式。

### 本轮实现、自审与复测

- 网页和已登录的客户端共用一个「新建连接」。生成的一段 `[mcp_servers.wenote]` 包含服务的 `/mcp` 和该助手的令牌。普通笔记、原生导图、跨库移动、导入导出及回执走同一接口。浏览器和原生客户端的 `window.weNoteMCP.request` 也能接收这个令牌。已发的本机授权在原库折叠管理，离线编辑与冲突处理可继续使用。
- 调整权限使用账号会话和事务，只提交用户改动的库。保存表单期间由助手新建的库及之前的操作回执均保留。复查了授权失败后的事务回滚、非本人和 MCP 令牌管理授权被拒、移动目标已同步时收回来源写权限后仍保留原件。此轮沿用上一轮数据库格式与升级、回滚步骤。
- `go test ./...`、`go test -race ./internal/store ./internal/httpapi -run MCP -count=1`、`go vet ./...`、`cargo test --locked --workspace`、`node --test --test-concurrency=1 tests/*.test.mjs`（81 项）、`git diff --check` 均退出 0。
- 对 19083 实例设置 `WENOTE_TEST_ORIGIN`，运行 `node tests/account-mcp.mjs`、`node tests/client-mcp.mjs` 和 `cargo test --locked -p wenote-sync --test mcp_cross_vault -- --ignored` 均退出 0。验证原令牌从只读增至可写与建库、编辑周报、保持 `private` 打开建 `Betta`、关闭页面后移动 `Job/Betta` 并查回执、目标正文和导图读取，以及旧令牌离线与联网同步。
- Android 16 模拟器浏览器通过界面选中 `Job`、编辑和建库权限，生成配置并显示「编辑权限」。最终小屏浏览器回归核对库名和复选框同排。`node dist/local/mcp-sdk-check.mjs` 验证标准客户端发现全部 16 项工具，`python3 dist/local/mcp-compat.py` 验证 `v1.8.0` 往返升级回滚，两者退出 0。
- macOS 从本工作树用 `tauri build --ci --debug --bundles app` 和任务标识构建，`codesign --verify --deep --strict` 通过。手机本轮操作验证在 Android 浏览器完成，iOS、Android 原生界面未单独运行。本轮没有发布正式版。

### 本轮分支交付

2026-12-09，`IN_PROGRESS` → `DELIVERED`，受测提交 `e5b27de`，原任务分支和工作树保留。登录 `http://127.0.0.1:19083/?vault=6gd0638q`，普通账号 `mcp-review@example.invalid`，密码随交付消息提供。已实际验证登录、`private` 和 `Job` 的样本及 `/healthz`。服务 PID `98929`，MCP 地址 `http://127.0.0.1:19083/mcp`，日志 `dist/local/server.log`，数据目录 `services/api/data/`，停止命令 `./scripts/local.py stop`。macOS 验收入口为 `target/debug/bundle/macos/WeNote Cross Vault.app`。

复验时在「个人设置 → MCP 连接 → 新建连接」为 `Job` 生成配置。也可以先只授予读取，随后在「编辑权限」中开启 `Job` 的编辑与回收和「允许创建笔记库」，直接用同一令牌执行前述 `Betta` 移动用例。已使用旧版本机随机端口的助手可将原配置替换成此次生成的配置。Android 临时测试授权已通过手机界面撤销。

## 用户验收

2026-12-09，用户确认「验收完成」。`DELIVERED` → `ACCEPTED`。受测功能提交 `e5b27de`，交付记录 `3ada9c1`。已确认用同一个 WeNote MCP 连接处理笔记和跨库操作。

### 合并与归档

2026-12-09，`ACCEPTED` → `MERGED`。本地 `main` 快进至验收确认提交 `55ee15e`，功能文件与受测提交 `e5b27de` 一致。在 `main` 的 `services/api` 运行 `go test -race ./internal/store ./internal/httpapi -run MCP -count=1`，两个包均通过。

macOS 应用、网页构建和服务程序已逐项核对，macOS 签名验证通过。停服后归档了验收数据库、对象文件和验证日志，SQLite `quick_check` 返回 `ok`。验收端口 `19083` 已关闭，已移除 Android 对应的端口转发、原任务工作树和本地任务分支。[本地验收归档](../../dist/accepted/FEAT-20261209-mcp-cross-vault/)
