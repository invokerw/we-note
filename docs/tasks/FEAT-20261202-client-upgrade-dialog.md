# FEAT-20261202-client-upgrade-dialog · 客户端升级弹窗

2026-12-02 从 `main` 的 `8d92fc5` 登记 PLANNED，开始实现后转为 IN_PROGRESS。任务分支 `codex/feature-client-upgrade-dialog-20261202`，worktree `/private/tmp/we-note-FEAT-20261202-client-upgrade-dialog`。

原始需求「客户端添加提示升级弹窗或者强制升级弹窗，依据服务器版本。你看着设计下」。

## 范围及验收条件

- 服务端复用现有服务器版本、最低客户端版本和下载地址。三段数字比较。低于门槛时优先返回 426；达到门槛而落后于服务器时提示升级；相等或领先时照常使用。
- 桌面、Android、iOS 安装版在启动连接时检查当前选择的服务器。网页版由服务器部署，登录、恢复会话及回到前台时不主动检查升级或展示升级弹窗。建议升级可延后，在同一会话对同一站点的同一目标版本去重。强制升级不能用遮罩、关闭按钮或 Esc 跳过。安装版提供升级指引。旧网页遇到服务端 426 时，沿用页面内的错误区提示刷新。
- 兼容旧版服务及离线启动。升级提示使用共用 Ant Design Modal 和 Button，不调整 Mantine 工作区布局。验证真实构建入口的窄屏、宽屏及服务端策略。
- 基线 v1.1.0。仅扩展配置读取和客户端展示，SQLite、附件和本地笔记格式无需迁移。先提供新版客户端与升级入口，再按需设置 WENOTE_MIN_CLIENT_VERSION。回滚可清空门槛、切回上一版二进制并继续使用原数据目录。
- 测试计划：Go 策略与 HTTP 回归、真实页面升级与原生桥接入口回归、构建 Web 与原生客户端。任务分支提交后交付独立服务和产物。

## TDD 与自审

- 红阶段：`go test ./internal/httpapi -run TestConfigRecommendsNewerServerVersion` 退出 1，1.2.0 连接 1.10.0 只返回 public_url。Chrome 用例 `node apps/web/tests/client-upgrade.mjs` 在原页面等待建议升级弹窗超时，退出 1。原生入口自审后新增的 `node apps/web/tests/native-upgrade.mjs` 在登录期间提高门槛时超时，退出 1。
- 绿阶段：`go test ./...`（services/api）退出 0。`WENOTE_CLIENT_VERSION=1.1.0 cargo test --offline --locked -p wenote-sync --lib` 退出 0，6 项通过。Rust 匿名探测覆盖成功、旧服无推荐字段和结构化 426，不传账户 token。
- 前端构建 `VITE_WENOTE_CLIENT_VERSION=1.1.0 npm run build --prefix apps/web`、同环境 `npm run build:desktop --prefix apps/web` 均退出 0。`WENOTE_TEST_ORIGIN=http://localhost:18567 node apps/web/tests/client-upgrade.mjs` 和 `node apps/web/tests/native-upgrade.mjs` 通过。Android、iOS 及桌面三套入口回归 `node apps/web/tests/{android-entry,ios-entry,desktop-storage}.mjs` 分别执行均退出 0。
- 自审核对了 426 的优先级、同一目标版本延后、服务切换时过期应答、空下载地址、离线和既有会话续期。原生连接失败时复查当前服务器的策略，已覆盖登录期间提高门槛的情形。登录页强制弹窗仍可切到另一服务器。已实际打开宽屏浅色建议和窄屏深色强制入口，截图分别在 `dist/acceptance/18567.png` 和 `18568.png`。
- `git archive v1.1.0 services/api` 导出旧版构建后执行 `python3 tests/release/client-upgrade.py dist/wenote-v1.1.0 dist/local/wenote-api` 退出 0。同一数据目录升级后旧会话仍能读取旧笔记，拒绝写入保留原文，受支持客户端更新后重启读取通过。

## 第一轮任务分支验收

2026-12-02 转为 `DELIVERED`。两处页面都使用测试客户端协议版本 1.1.0，服务端版本 1.2.0。

| 模式 | 地址 | 最低支持 | 实例和停止方式 |
| --- | --- | --- | --- |
| 建议升级 | `http://localhost:18567/` | 1.1.0 | PID 27871，`services/api/data/`、`dist/local/server.log`，从任务 worktree 运行 `./scripts/local.py stop` |
| 强制升级 | `http://localhost:18568/` | 1.2.0 | PID 33277，`dist/local/required/data/`、`dist/local/required/server.log`，从任务 worktree 运行 `kill 33277` |

打开建议页选择“稍后再说”并登录，刷新同一标签页可继续使用。在强制页按 Esc、点击遮罩，弹窗持续显示。两台服务均已用对应最低支持版本验证普通账号 `upgrade-demo@example.invalid` 登录 200，建议页另已实际登录打开笔记库。下载页指向仓库 Releases。

原生端在登录页选择自定义服务器并输入上述任一地址。Android USB 调试先执行 `adb reverse tcp:18567 tcp:18567` 和 `adb reverse tcp:18568 tcp:18568`。验收产物从本 worktree 构建，以 WENOTE_CLIENT_VERSION=1.1.0 发送协议版本。

| 平台 | 构建、校验及入口 |
| --- | --- |
| macOS | `tauri build --debug --bundles app`，`codesign --verify --strict --deep` 通过。打开 `dist/acceptance/WeNote.app` |
| Android ARM64 | `tauri android build --ci --debug --target aarch64 --apk`，`apksigner verify` 通过。`adb install -r dist/acceptance/WeNote-android-arm64.apk` |
| iOS 模拟器 ARM64 | `tauri ios build --ci --debug --target aarch64-sim --no-sign`，本地签名校验通过。解压 `dist/acceptance/WeNote-ios-simulator.zip` 后用 `xcrun simctl install booted WeNote.app` 安装 |

Web 已用真实服务、浏览器验证。原生交互用生产前端及受控桥接验证，Rust 网络层使用真实 HTTP 回归。Android 与 iOS 真机操作留待设备验收。

受测功能提交 `efd93e8`，`git diff --cached --check` 通过。分支和两处验收服务保留，待用户验收。

## 第二轮反馈与验收条件

2026-12-02 CHANGES_REQUESTED。用户指出“web界面没必要做这个吧，本身就是从服务器拉取的代码”。验收时用同服务器版本的网页正常登录，旧页面遇到版本门槛只提示刷新。安装版继续按服务器分别显示建议和强制升级。在原分支验证并重新交付。

2026-12-02 第二轮 DELIVERED。验收实例沿用 18567、18568，网页已部署 1.2.0，与两台服务器版本一致。两处均已通过 Chrome 使用 `upgrade-demo@example.invalid` 登录并进入工作区。安装版验收产物已在原路径更新，协议版本为 1.1.0，分别连接两个地址可复验建议和强制弹窗。

- 红阶段 `WENOTE_TEST_ORIGIN=http://localhost:18567 node apps/web/tests/client-upgrade.mjs` 退出 1，网页启动、恢复网络及返回前台共发出 3 次升级检查，预期 0。
- 网页根组件移除了升级弹窗及事件分发，原生入口单独挂载。旧标签页收到 426 时通过已有错误区提示刷新。自审核实登录后的站点配置读取、版本请求头和续期会话处理仍有效。
- Web 和桌面前端构建均通过。上述 Chrome 用例在两个端口通过，覆盖旧页刷新恢复，另在 18568 验证续期遇 426 时保留会话。`node apps/web/tests/native-upgrade.mjs` 退出 0。macOS、Android ARM64、iOS ARM64 模拟器产物已重建并通过签名校验。本轮未在移动真机操作。

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| 2026-12-02 | `ACCEPTED` | 用户确认“验收完毕” | 接受第二轮提交 `3bb47a0`，停止验收服务，归档 macOS、Android、iOS 产物和页面截图，准备快进合入 `main` |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| 2026-12-02 | `ACCEPTED` | 用户确认第二轮安装版升级弹窗和网页行为通过 | 快进合入 `main`，保留归档产物后清理任务 worktree 和分支 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `3bb47a0` |
| 合并后验证 | `git merge-base --is-ancestor 3bb47a0 main` 通过，`git status --short --branch` 为干净；验收产物归档到 `dist/acceptance/FEAT-20261202-client-upgrade-dialog-3bb47a0/` |
| worktree 清理时间 | 2026-12-02，已移除任务 worktree |
| 分支清理时间 | 2026-12-02，已删除本地任务分支 |

2026-12-02 `MERGED`。受测提交 `3bb47a0` 已快进合入本地 `main`。验收服务 18567、18568 已停止，macOS、Android、iOS 产物和页面截图归档到 `dist/acceptance/FEAT-20261202-client-upgrade-dialog-3bb47a0/`。
