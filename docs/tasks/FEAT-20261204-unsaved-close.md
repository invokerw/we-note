# 关闭时提醒未保存的文件

| 字段 | 内容 |
| --- | --- |
| 任务 ID / 类型 | `FEAT-20261204-unsaved-close` / `feature` |
| 日期 / 影响端 | 2026-12-04 / web、desktop |
| 状态 / 验收方式 | `MERGED` / 任务分支验收通过，已合入本地 `main` |
| 基线 | `main`，`79d72a755900a9b47849a2ccf5859cf2df4d7be4` |
| 原任务分支 | `codex/feature-unsaved-close-20261204`（已删除） |
| 原 worktree | `/Users/weifei/code/we-note/.worktrees/FEAT-20261204-unsaved-close`（已删除） |
| 验收环境 | 专用服务已停止，产物及数据见[验收归档](#验收归档) |

## 用户原始需求

> 网页及客户端在关闭的时候，如果有没有保存的文件需要加一个提醒。和切换没有保存的文件时候一样、

## 范围与验收

- [x] 在有未保存编辑时关闭浏览器标签页或刷新，浏览器显示原生离开提醒。选择留下后可继续编辑，选择离开后可关闭。保留已有网页草稿恢复机制。
- [x] 桌面用户关闭窗口或从 macOS 退出应用时，使用切换文件的同一个「放弃尚未保存的编辑？」对话框。取消保留窗口和当前编辑，确认放弃后完成关闭。重复关闭请求只显示一次对话框。
- [x] Markdown、默认文本和有修改的插件文件共用编辑器的修改状态。已保存、未修改和已撤销回原文的文件可以直接关闭。保存失败后继续提醒。
- [x] 复测文件切换、桌面更新及 Android 工作区的现有返回交互。手机切到后台、系统强制结束进程不属于用户在应用内发起的窗口关闭。

Web 提示由浏览器绘制。桌面继续使用当前文件切换所用的 `askAction` 顶层 `<dialog>` 和键盘取消行为。共用的 Ant Design `ConfigProvider`、Mantine `AppShell` 工作区与现有主题样式沿用当前入口。

## 兼容性与交付计划

基线正式版为 `v1.4.0`（`d4e17ff`）。改动只涉及客户端关闭事件和交互，不涉及服务器数据、文件格式、草稿格式或同步协议。继续使用发行版最低客户端 `1.1.0` 和现有 426 提示。发布时替换网页静态产物、升级桌面安装包，使用既有笔记和草稿验证编辑、保存和恢复。回滚可换回 v1.4.0 网页及客户端，沿用原笔记库，服务器无需迁移或还原。

网页用可取消的 `beforeunload` 并设置 `returnValue`。桌面系统窗口关闭交给当前编辑器决定，macOS 的应用退出请求等用户选择后答复 AppKit。

## 状态记录

- 2026-12-04 `PLANNED`：从本地 `main` 创建任务分支和 worktree，登记用户原话及验收条件。
- 2026-12-04 `IN_PROGRESS`：按需求实现并在任务分支验收。
- 2026-12-04 `DELIVERED`：受测实现 `b77f828`，`git diff --check` 与 `git diff --cached --check` 均退出 0。网页及本机桌面包已就绪，等待用户验收。
- 2026-12-04 `ACCEPTED`。用户确认“验收完毕”，验收实现为 `b77f828`，交付记录为 `c0d4530`。
- 2026-12-04 `MERGED`。本地 `main` 快进至 `dc37699`，已核实包含实现、交付与验收提交。任务服务已停止，工作树和本地任务分支已删除。

## TDD 证据

- 红阶段：以基线构建网页及桌面前端。`node apps/web/tests/desktop-close.mjs` 退出 1。编辑 `draft.txt` 后发起窗口关闭，请求直接放行，等待「放弃尚未保存的编辑？」超时。`WENOTE_TEST_ORIGIN=http://127.0.0.1:18764 node apps/web/tests/recovery.mjs` 退出 0，Chrome 基线能取消关闭并恢复草稿。
- 绿阶段：`node apps/web/tests/desktop-close.mjs`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:18764 node apps/web/tests/recovery.mjs` 均退出 0。覆盖关闭、留下、确认离开、保存失败、撤销到原文、重复请求、切换与关闭同时发生，以及 Markdown、纯文本和导图插件。
- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`cargo build --locked --offline -p wenote-desktop` 均退出 0。`cargo test --locked --offline -p wenote-desktop --lib` 退出 0，7 项通过，1 项按原配置忽略。
- `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，含本次两项关闭回归及原有编辑、文件操作、同步、移动端工作区验收。`node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/ios-entry.mjs` 在最终前端也均退出 0。
- `python3 dist/local/check-native.py` 退出 0。专用 macOS 应用从本地同步目录读取原有文本，编辑后请求 Tauri 窗口关闭并取消，再由 `NSRunningApplication.terminate()` 两次请求系统退出。取消保留当前编辑，选择放弃后进程退出码为 0。
- `node dist/local/verify-access.mjs` 退出 0。用交付账号经网页登录，打开原有 Markdown，键盘修改后关闭单个 Chrome 标签页并选择留下，正文完整。`git diff --exit-code v1.4.0 -- services/api crates/sync-core/src` 退出 0。`python3 dist/local/verify-policy.py` 使用临时发行配置运行 `tests/release/check-login.py`，退出 0，旧客户端收到 426，受支持版本可读取注册策略。

## 自审

将原生关闭监听移到桌面窗口启动入口，避免切换笔记库时的异步订阅空档。窗口同时只处理一个关闭请求，文件切换对话框的答复只用于原操作。macOS 将窗口销毁或取消的结果交还给系统；通过 AppKit 原生退出复测。网页在有修改期间注册离开监听，确认留下后保留原有草稿恢复机制。共用前端和 Tauri 按平台配置。Windows、Linux 的系统窗口关闭和其他浏览器的原生弹窗待对应平台实机验收。

## 验收时使用的环境

- Web 登录入口 `http://127.0.0.1:18764/?vault=3tjd49wg`，账号 `unsaved-close@example.invalid`，已用 Chrome 从登录表单打开「关闭提醒.md」。密码随交付消息提供。
- 在任务 worktree 运行 `./scripts/local.py start --port 18764`。PID `24874`，服务日志 `dist/local/server.log`，数据在 `services/api/data/`。`curl -fsS http://127.0.0.1:18764/healthz` 返回 `{"status":"ok"}`。验收后停止命令为 `./scripts/local.py stop`。
- Apple 芯片 Mac 的独立客户端为 `target/debug/bundle/macos/WeNote.app`。在 `apps/client` 运行 `./node_modules/.bin/tauri build --ci --debug --config ../../dist/local/acceptance.tauri.json --bundles app -- --offline --locked` 退出 0。使用独立应用标识 `com.wenote.acceptance.unsavedclose`。`codesign --verify --deep --strict target/debug/bundle/macos/WeNote.app` 及 `python3 dist/local/clean-exit.py` 均退出 0，实际启动了交付包并验证无草稿时退出。
- 桌面启动 `open target/debug/bundle/macos/WeNote.app`。首次进入「切换服务器」添加 `http://127.0.0.1:18764`，用以上账号登录并为验收笔记选择空目录。

在两端打开「关闭提醒.md」，修改任意一行并尝试关闭。网页选择留下或桌面选择「取消」后应看到原编辑。保存后再关闭应直接离开。桌面再次修改后按 `⌘Q`，点「放弃编辑」应退出应用。

## 验收归档

- 集成主线的侧栏、同步冲突和更新设置修复时，解决了开发账本的新增行冲突。已逐文件核对本任务的 11 个代码及测试文件与受测提交 `b77f828` 一致。
- 在集成后的任务工作树重新构建 Web 和桌面前端，运行 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 和 `node apps/web/tests/desktop-updater.mjs`，均退出 0。
- 已归档交付时的 [macOS 客户端](../../dist/acceptance/FEAT-20261204-unsaved-close-b77f828/WeNote.app)、[网页产物](../../dist/acceptance/FEAT-20261204-unsaved-close-b77f828/web/)和[回归记录](../../dist/acceptance/FEAT-20261204-unsaved-close-b77f828/evidence/)。客户端和网页副本经逐文件核对，macOS 签名验证通过。
- 从原工作树停止验收服务后，已确认端口 `18764` 释放。本机私有归档保留了 68 个服务数据文件及桌面测试笔记，副本通过逐文件比对，SQLite `PRAGMA quick_check` 返回 `ok`。
