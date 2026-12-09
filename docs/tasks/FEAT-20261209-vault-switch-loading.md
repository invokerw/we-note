# 切换笔记库时的加载反馈

| 项目 | 内容 |
| --- | --- |
| 任务 | `FEAT-20261209-vault-switch-loading`，feature，2026-12-09 |
| 状态 | `MERGED`，已合入本地 `main` |
| 基线 | `main` 的 `3f3f2e6` |
| 原验收分支 | `codex/feature-vault-switch-loading-20261209` |
| 原验收工作区 | `/Users/weifei/.codex/worktrees/vault-switch-loading-20261209/we-note` |
| 平台 | 网页、桌面、Android、iOS。使用独立 Web 验收服务和从任务分支构建的客户端 |

## 用户需求

“现在切换库的时候，会有一段时间的加载等待时间，是不是需要加一个loading条仔中间弹窗。等待加载完成。或者你有什么思路可以提出来”

用户同意在工作区中央按需提供反馈，并要求按讨论方案开始实施。

## 范围和验收条件

- 已有草稿先沿用离开确认。取消后继续编辑原稿。确认后暂停旧库交互，含新建、编辑、键盘和重复选库。
- 选库后关闭菜单。等待约 300 毫秒才在工作区中央显示转圈和目标库名。快速成功直接展示新库。
- 目标库的目录和阅读保护状态准备好后一起展示库名与条目，慢正文在编辑区单独加载。真实空库在目录读取完成后显示空状态。
- 首次同步时提示正在同步目标库。只有原生接口提供可归属目标库的已下载文件数和总数时才显示计数和进度条。
- 失败在原处显示原因，并提供重试和返回原库。每次尝试绑定账号和目标库，迟到的旧结果不能覆盖新的界面。已有本地副本支持离线打开。
- 比较两个已下载库的切换，记录点选到目录可用、扫描或等待同步的数据，并据此处理多余的等待。
- 复用 `WorkspaceTheme` 的 Ant Design `Spin`、`Button` 和共用的 Mantine `AppShell` 布局。在明暗主题、宽屏和手机尺寸检查操作及位置。

## 兼容、升级与回滚

上一正式发布版本为 `v1.8.0`（`f904ad6`）。使用原服务端文件和阅读保护接口、既有桌面账号和 Android 已下载库记录。发布新 Web 静态资源和随包客户端，使用原账号打开已有库并验证目录和阅读边界。回滚时恢复上一发布版的 Web 包或客户端，继续使用现存数据。最低版本及旧客户端提示沿用服务端已有配置。

## 实现与验证计划

1. 在真实 Web 和打包客户端入口阻塞目录、权限或同步请求，记录基线失败，再实现交互。
2. 核对快速成功、失败返回和重试、未保存修改、受保护内容、空库、后台同步、选库与首篇笔记的先后关系。
3. 从任务分支构建 Web 和客户端，运行受影响的回归和类型检查。在独立验收服务准备两个可直接切换的库，记录客户端产物和可复核的测量。

## 状态记录

| 日期 | 状态 | 依据 |
| --- | --- | --- |
| 2026-12-09 | `PLANNED` | 建立独立工作区，登记用户期望及验收条件 |
| 2026-12-09 | `IN_PROGRESS` | 用户确认方案并要求开始开发 |
| 2026-12-09 | `DELIVERED` | 功能提交 `a97b8d4`，网页和各端验收产物已就绪，保留任务环境供用户验收 |
| 2026-12-09 | `ACCEPTED` | 用户确认“验收完毕”，验收分支提交为 `2a44e57`，功能提交为 `a97b8d4` |
| 2026-12-09 | `MERGED` | 集成结果 `4b41612` 已快进合入本地 `main`，专用环境已清理 |

## 失败测试

在本分支基线执行 `./scripts/local.py start --port 19482` 和 `npm run build:desktop --prefix apps/web`，退出 0。`WENOTE_TEST_ORIGIN=http://localhost:19482 node apps/web/tests/vault-switch.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/android-entry.mjs` 均退出 1。网页版和 iOS 慢目录分别在 4 秒和 8 秒后仍找不到目标库提示。Android 持有正在进行的同步，点选另一个已下载的库 2.5 秒后仍在原库。

## 实现、复测与性能测量

网页并行取得目标目录与阅读保护状态。目标请求使用空阅读授权，准备好后一次更新目录、当前库与初选笔记。安装版先读取目标库的阅读规则，再按这些规则扫描本地目录，进入新库时复用这一份结果。原库在准备阶段保留在工作区，加载反馈接管输入。出现错误后可以重试或回到原编辑位置。

Android 已下载库可以在账号同步期间打开。选择库只更新当前库字段，后台同步只更新目录、设备和已下载库清单。创建新库时沿用创建表单的重试入口。原生同步接口在完成后返回下载数，等待期间显示正在同步的库名。

| 验证 | 结果 |
| --- | --- |
| `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` | 两个生产入口类型检查和打包退出 0 |
| `WENOTE_TEST_ORIGIN=http://localhost:19482 node apps/web/tests/vault-switch.mjs` | 退出 0。宽屏与手机检查慢目录、阅读状态延迟、正文独立加载、操作锁定、错误原因、重试及返回原库 |
| 目录读取失败后重试的计时回归 | 增加受控时钟检查后先退出 1。把计时器移到每次挂载的加载状态后复测退出 0。重试第 299 毫秒仍隐藏，第 300 毫秒出现 |
| `node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/macos-local-test.mjs`、`node apps/web/tests/desktop-close.mjs` | 各退出 0。覆盖离开草稿、取消切换、选择记忆、离线及关闭保护 |
| `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` | 各退出 0。打包入口在可控原生接口下验证 Android 同步期间切换及选择持久化、iOS 目录失败和重试 |
| `WENOTE_TEST_ORIGIN=http://localhost:19482 node apps/web/tests/starred-notes.mjs` | 退出 0。跨库条目及选中状态回归通过 |

本机普通账号有「工作笔记」和「读书笔记」，各含一篇 Markdown。真实 Chrome 从点选到新目录可用交替测量 10 次，最短 24.7 毫秒、中位数 39.9 毫秒、最长 45.1 毫秒，中央提示出现 0 次。用 Rust 同步器下载相同的两个库，再交替执行实际的权限读取和磁盘扫描 10 次。权限中位数 1.19 毫秒，扫描中位数 0.34 毫秒，两步合计中位数 1.51 毫秒。样本和本机脚本位于工作树 `dist/local/web-timings.json` 与 `dist/local/switch-timing/`。本轮依据测量消除 Android 等待后台同步及新工作区重复扫描的开销，大库性能需单独测量。

自审复查了旧库授权与迟到响应、未提交草稿、目标库失败后的重试和 Android 同步写回。修正了重试沿用前一次计时、切回已访问库时跳过普通目录初始化，以及提示的主题色。复测运行上述七个界面测试均退出 0。

## 分支验收记录

功能提交 `a97b8d4`。以下记录使用交付时的路径，保留的文件可从本文末尾的本地归档打开。

- 网页验收服务 `http://localhost:19482`。普通用户 `vault-switch-review@example.invalid` 已通过网页密码登录。账号中有「工作笔记」的 `会议纪要.md` 和「读书笔记」的 `阅读清单.md`。交付时进程 PID 为 `92109`，服务数据位于 `services/api/data`，日志位于 `dist/local/server.log`。在本工作区运行 `./scripts/local.py status` 可复核进程，`./scripts/local.py start --port 19482` 可重新启动，`./scripts/local.py stop` 可停止。
- macOS 应用 `target/debug/bundle/macos/WeNote Vault Switch.app` 使用独立的应用标识 `com.wenote.desktop.vaultswitchqa`，预设验收服务，通过 `codesign --verify --deep --strict`。
- Android 验收包 `dist/acceptance/WeNote-vault-switch-arm64.apk` 使用独立包名 `com.wenote.desktop.vaultswitchqa`，已通过 APK 签名校验。已在 Android 16（API 36）模拟设备通过验收账号登录，依次切换「读书笔记」「工作笔记」「读书笔记」，每次都核对目标文件。重启应用后仍显示 `阅读清单.md`。本机设备已将 `127.0.0.1:19482` 转发至验收服务。设备截图和结果位于 `dist/local/android-vault-switch.png` 和 `dist/local/android-vault-switch.json`。
- iOS 模拟器应用 `apps/client/src-tauri/gen/apple/build/arm64-sim/WeNote.app` 已安装并在专用 iPhone 17 模拟器 `WeNote-VaultSwitch-19482`（iOS 27.2）启动。目录读取失败和重试另由打包入口测试覆盖。

在网页选库器中交替打开两个库，核对库名和文件是否同时切换。要观察慢加载，在浏览器开发者工具的网络面板选择慢速连接后切库。要观察失败恢复，可在源库已打开后将网络设为离线，再选择目标库，恢复网络并点「重试」，或直接点「返回原库」。实际网页的慢加载截图位于 `dist/acceptance/vault-switch-loading.png`。

## 合并和归档

用户验收的提交为 `2a44e57`，其中的功能提交为 `a97b8d4`。原任务分支集成主线 `88ca4a0` 时保留了开发账本中两项并行任务的记录。网页、客户端和样式的切库改动与验收提交逐项一致。在独立临时实例重新构建网页、客户端和服务端，7 组切库相关回归及 2 组 MCP 入口回归全部通过。集成提交 `4b41612` 已快进合入本地 `main`。

2026-12-09 22:00 CST 完成清理。验收服务已停止，任务工作树和本地分支已删除。Android 模拟设备上的独立验收包和端口转发，以及本任务专用的 iPhone 模拟器均已移除。网页、服务程序、三个客户端产物、截图、性能测量和复测日志已归档。已复核 macOS 签名，并在专用 iPhone 模拟器安装且启动了归档的模拟器应用。停服后归档的数据通过 SQLite `quick_check`。[本地验收归档](../../dist/accepted/FEAT-20261209-vault-switch-loading/)
