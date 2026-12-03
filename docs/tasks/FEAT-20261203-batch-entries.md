# 文件与文件夹批量选择和移动

- 类型为 feature，影响 server、Web、桌面、Android 和 iOS。用户要求设计并实现符合各平台文件管理器习惯的混选和快捷移动。
- 2026-12-03 `PLANNED`。已确认的[需求设计](../文件夹与文件的批量选择和移动设计.md)随基线 `79ba34d` 登记。任务分支 `codex/feature-batch-entries-20261203`，worktree 为 `.worktrees/feature-batch-entries-20261203`。
- 2026-12-03 `IN_PROGRESS`。用户确认开始开发，在任务分支验收。验收范围为设计末尾的十一组场景，包括平台手势与焦点、部分失败重试、撤销、空目录、草稿以及两台设备的文件身份。
- 计划用 Node 测试选择和路径规划，用 Go 和 Rust 测试存储、离线同步，用浏览器验收共享列表。Web 和安装版均从本 worktree 构建，独立实例使用 `19763` 和任务内的数据目录。
- 兼容基线为正式版本 `v1.3.1`。沿用文件、版本、回收站及幂等存储；先备份数据库和对象目录再升级服务。回滚可切回上一版二进制，必要时恢复配套快照。原单项接口继续可用，客户端最低版本沿用现有配置。

## 测试记录

首轮红灯。`node --test apps/web/tests/batch-entries.test.mjs` 缺少批量选择与规划模块（1），`go test ./internal/httpapi -run TestBatchEntriesReplayAndEmptyParent` 返回 404（1），`cargo test --offline -p wenote-sync --test two_devices --no-run` 缺少本地批量入口（101）。

2026-12-03 绿灯与自审。在 `LibraryPanes` 中将打开的正文、焦点起点和已选条目分开。各入口共用目录规划、草稿检查和逐项结果。服务端 `/entries` 按根条目提交事务，成功回执固定在该项 ID 上。本地笔记库在同一把同步锁内记录意图、写盘结果和已有文件的路径映射。

| 检查 | 结果 |
| --- | --- |
| Web 包 `node --test tests/*.test.mjs`，`npm run build` 与 `npm run build:desktop` | 50 项单测、类型检查与两种客户端构建通过。 |
| 服务端 `go test ./...`，同步库 `cargo test --offline -p wenote-sync` | 通过。Go 用真实数据库验证混合成功与冲突、同 ID 重发、空目录标记、逆向移动和文件身份。 |
| `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` | 通过既有与新增浏览器回归。两台独立设备同步验证完全相同内容的文件在离线移动、编辑和重启后分别保留原 ID。 |
| `WENOTE_TEST_ORIGIN=http://localhost:19763 node apps/web/tests/batch-library.mjs` | 通过桌面混选、排序范围、框选、搜索父子折叠、两种系统的剪贴板、拖放、草稿、移动和撤销、建组、同名、回收站与三种移动端布局。模拟响应丢失后仅重放原请求，逆向移动保留已有占用者。 |
| 旧版数据库升级与回滚 | 使用 `v1.3.1` 服务创建库和正文，任务服务打开同一目录并移动，随后老版本服务成功登录、按原 ID 读取原文和新路径并列出空目录标记。 |

自审发现已移动的本地文件在首次同步前无法按新路径取得原 ID。补充的双端测试先得到 `None`，修正离线目录查询后通过。针对进程在移动与回执之间退出、同内容文件替换原路径，新增本地恢复与撤销身份测试并通过。复查拖入正文、已选项与范围起点的独立性、撤销时占用的原路径和新建文件夹内后来加入的文件，修正事件作用域、无覆盖发布和新文件夹所有权判断。服务端 schema 与客户端最低版本配置沿用 `v1.3.1`。本任务在任务分支验收，正式 release 随后按仓库发布流程处理。

界面自审补充。在验收账号上实际查看三栏工作区时，已读行和已选行使用了相近的底色。为正在打开的行补上「阅读中」文字。`batch-library.mjs` 新断言先因缺少标识而失败，修正后全套批量浏览器用例通过。保留 `dist/local/混选验收.png` 供比对。

## 任务分支验收

首轮受测功能提交 `41e9fee`（含主实现 `60ba036`），本轮修复提交 `be796e8`。独立环境保留在 `/Users/weifei/code/we-note/.worktrees/feature-batch-entries-20261203`，上轮交付状态为 `DELIVERED`，Web、macOS、iOS 模拟器和 Android ARM64 安装包均可验收。

| 端 | 入口及已验证范围 |
| --- | --- |
| Web 和服务 | `http://localhost:19763/?vault=7jbn5vyv`，PID `95389`。已验证账号 `batch-review@wenote.test` 可登录并打开「批量整理验收」。验收口令随交付消息提供。日志在 `dist/local/server.log`，数据在 `services/api/data`，在本 worktree 用 `./scripts/local.py status` 查看、`./scripts/local.py stop` 停止。 |
| macOS ARM64 | `dist/acceptance/macos/WeNote.app`。从任务路径运行 `open dist/acceptance/macos/WeNote.app`，选用本机验收服务器。 |
| iPhone / iPad | ARM64 模拟器通用包 `dist/acceptance/ios/WeNote.app`，`UIDeviceFamily` 为 `1,2`。在专用 iPad 模拟器用 XCTest 实际登录、打开目标目录、取消保留选区、移动样例笔记并撤销。覆盖安装时遇到 Documents 目录重新定位和重新登录提示。 |
| Android ARM64 | `dist/acceptance/android/WeNote-arm64-debug.apk`。已验证签名和安装包内的原生库。BlueStacks Desktop 的 Android 16 ARM64 实例已通过长按混选、取消、移动、撤销和冷启动检查。操作结果的同步提示有一项显示缺陷，见下方实测记录。 |

首轮验收在「收件箱」混选 `访谈/`、`会议纪要.md` 和 `排期.md`，拖入左侧 `项目/春季改版/`。点「查看位置」核对这三项，再点「撤销移动」核对原目录。选中正文时同时显示「阅读中」。另有 `客户/计划.md` 与 `产品/计划.md` 可用于验证同名预览、保留两者与分别还原。

最终 iPad 包在全新 `WeNote-Batch-Final` 模拟器（`26BDE4C0-4FE4-46CB-B5B0-66BCE11F6FA3`）上完成首次登录、选择、取消、移动及撤销。XCTest 最终结果为 1 通过、0 失败。首轮 Android 打包在 SDK 许可处暂停，随后按用户授权完成。

### Android 验收包补交

2026-12-03 用户明确授权接受本次 APK 构建所需的 Android SDK 许可。本轮验收要求为生成 ARM64 调试 APK，并核对签名、包名和安装包内的原生库。

已使用官方 SDK Manager 安装 Android SDK Platform 37.0 和 Build Tools 36.0.0。重新构建共享前端，从本 worktree 生成调试 APK，包名 `com.wenote.desktop`，最低 API 24，目标 API 37。

- `apksigner verify --verbose` 通过 APK Signature Scheme v2 验签。`aapt dump badging` 确认启动入口为 `com.wenote.desktop.MainActivity`，ABI 为 `arm64-v8a`。
- 安装包通过 ZIP 完整性检查。包内 `lib/arm64-v8a/libwenote_client.so` 是 AArch64 ELF，与本轮编译结果逐字节一致。APK 共 205,928,982 字节，SHA-256 为 `ca383175545f1e291633248160aa70a8706d523bc745e3a6bbbeed4e45998b88`。
- 重跑 `apps/web/tests/batch-library.mjs` 和 `apps/web/tests/android-entry.mjs`，均通过。验收账号可登录本地服务，样例文件和目标目录均已核对。

Android 手机开启 USB 调试并连接本机后，在任务 worktree 中运行以下命令。打开 WeNote，服务器填写 `http://127.0.0.1:19763`，使用验收账号进入「批量整理验收」。

```sh
./dist/platform/android/platform-tools/adb install -r dist/acceptance/android/WeNote-arm64-debug.apk
./dist/platform/android/platform-tools/adb reverse tcp:19763 tcp:19763
```

### BlueStacks Desktop APK 验收

2026-12-03 用户指定用 BlueStacks Desktop 验收已交付的 ARM64 APK。使用任务验收账号，实际长按混选一个目录和两个文件，取消选择目标后核对原选区，移动后核对目标目录，再撤销并核对原路径及同步结果。

BlueStacks Desktop `16.0.3.7020`，Android 16（API 36），`arm64-v8a`，540 × 960、240 dpi。已有 WeNote 与本轮 APK 的签名不同。使用原先已开启本机 ADB 的实例配置，在任务专用数据盘 `dist/platform/bluestacks/batch-data.qcow2` 上全新安装。设备端 `base.apk` 的 SHA-256 与交付 APK 完全一致，原实例数据盘保留。验收账号通过 APK 登录本地服务 `http://127.0.0.1:19763`。本轮样例位于库「批量整理验收」的 `BlueStacks 验收/` 下。

| 验收场景 | 在 APK 和服务端观察到的结果 |
| --- | --- |
| 长按与混选 | 在 `收件箱/` 长按 `访谈/`，显示「已选 1 项」。再点 `会议纪要.md` 和 `排期.md`，三项均勾选并显示「已选 3 项」。[混选截图](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/02-mixed-selection.png) |
| 取消选择目标 | 从「移动到…」打开目录选择器并点「取消」，三项仍逐一勾选，原路径保留。[取消后的选区](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/04-after-cancel.png) |
| 整夹移动 | 移入 `项目/春季改版/` 后，来源显示 0 项。从「查看位置」看到三项，打开 `访谈/` 仍有 `访谈提纲.md` 和 `空目录/`。服务端按原文件 ID 找到了移动后的笔记和目录标记。[目标目录](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/07-target-contents.png) · [文件夹内容](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/08-folder-contents.png) |
| 撤销与冷启动 | 点击「撤销移动」后，目标显示 0 项，三项回到收件箱。服务端核对三份笔记、空目录标记、目标目录标记共五个原始 ID 与路径均一致。冷启动 APK 恢复登录，再次进入收件箱仍看到三项。样例以外的七个条目的路径和 ID 均与测试前一致。[撤销结果](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/10-restored-source.png) · [冷启动后](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/11-cold-restart.png) |

**上一版发现的显示问题。** 移动和撤销后，结果栏显示「已写入本地，待同步」。在服务端已经确认相同文件 ID 回到原路径后，再次读取 Android 结果栏，仍显示「待同步」。`apps/web/src/useBatchCommands.tsx` 根据本地模式和成功项数拼接这句提示，上一版的回执没有跟随此次同步完成而更新。

BlueStacks 验收窗口保留在 `BlueStacks 验收/收件箱/`。从任务 worktree 重新打开专用数据盘时，先正常退出 BlueStacks，再运行以下命令。启动后重新建立 `19763` 的本机端口转发即可复验。

```sh
GUESTCORE_DATA_DISK="$PWD/dist/platform/bluestacks/batch-data.qcow2" \
  "/Library/Application Support/BlueStacks_polar/bin/player" --guest --present=embed --chrome=mac --id=1
```

### 修复批量移动与撤销后的同步提示

2026-12-03 `CHANGES_REQUESTED`。用户要求修复 BlueStacks 验收中发现的结果栏问题。验收时，移动和撤销各自在写入本地后显示「已写入本地，待同步」，对应笔记库成功同步后，当前结果应自动显示「已同步」。离线、失败、其他笔记库的成功，以及未覆盖本次写入的旧同步都应保留待同步状态。先用安装版回归测试复现，再在原 BlueStacks 实例安装新 APK，核对两次状态转换和服务端原文件 ID、目录标记及路径。

红灯。`node apps/web/tests/android-entry.mjs` 在安装版入口先观察到移动成功和当前库同步失败时的「待同步」，随后当前库同步成功，等待「已移动 1 项到 归档/ · 已同步」仍然超时（退出 1）。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19763 cargo test --offline -p wenote-sync --test two_devices -- --ignored` 在验证笔记库保存完成同步次数时失败（退出 101）。

2026-12-03 `DELIVERED`。任务分支 `codex/feature-batch-entries-20261203` 的受测修复提交为 `be796e8`。笔记库在一次完整且未产生新冲突副本的同步结束时保存完成次数。批量写入与同步使用同一把本地锁，成功回执保存写入时的次数。收到当前库的同步通知、恢复页面或回到前台时，结果栏读取本地记录，判断这次移动或撤销是否已经同步。旧笔记库和旧回执从零开始兼容读取。服务端 API、数据格式和最低客户端版本沿用首轮交付。

| 复验 | 结果 |
| --- | --- |
| BlueStacks Desktop 中长按混选 `访谈/`、`会议纪要.md`、`排期.md`，移动到 `项目/春季改版/` | 结果栏从「已写入本地，待同步」自动更新为「已同步」。此时按原 ID 从服务端读到目标位置的三份笔记及空目录标记。[移动待同步](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/12-fixed-move-pending.png) · [移动已同步](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/13-fixed-move-synced.png) |
| 点击「撤销移动」 | 撤销先显示待同步，再自动显示「已撤销移动 3 项 · 已同步」。三份笔记、空目录标记及目标目录标记共五个原 ID 与原路径逐一匹配。另核对了样例以外七个条目的路径、ID 和内容哈希。[撤销待同步](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/14-fixed-undo-pending.png) · [撤销已同步](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/15-fixed-undo-synced.png) |
| 安装包 | [修复版 Android ARM64 调试包](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/WeNote-arm64-debug.apk)已覆盖安装到任务专用数据盘。`apksigner verify --verbose`、ZIP 完整性检查及设备端摘要核对均通过。205,935,414 字节，SHA-256 为 `098c6cb0cfe1559c3af9aaf7fbd667374a222fd6a8adabfceac1c08eb212c076`。BlueStacks 保留在收件箱的撤销结果页。 |
| 客户端回归 | `node --test tests/*.test.mjs` 在 Web 包中 50 项通过。`npm run build`、`npm run build:desktop`、`android-entry.mjs`、`ios-entry.mjs`、`desktop-storage.mjs` 和连接 `19763` 的 `batch-library.mjs` 均退出 0。Android 回归覆盖断网、当前库失败而另一库成功、延迟通知和离线恢复已确认的回执。macOS ARM64 和 iOS 模拟器验收包已在原路径重建。 |
| 原生同步回归 | `cargo test --offline -p wenote-sync` 通过。以 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19763` 运行 `cargo test --offline -p wenote-sync --test two_devices --test android_account --test account_storage -- --ignored` 所含四个服务集成用例，全部通过。覆盖失败、冲突、幂等重试与两个设备间的文件身份。 |

自审核对了分批写入、创建与清理文件夹、幂等重试之间的确认顺序。结果取所有成功写入回执中最大的同步次数，已完成操作在离线重新打开时仍可确认。构建复查发现 Gradle 增量打包留下约 198 MB 填充，重新打包并在 BlueStacks 安装、复测了上表所列的最终签名包。独立服务继续运行于 `http://localhost:19763`（PID `95389`），验收账号可登录「批量整理验收」。

### 完成提示与撤销入口设计评审

2026-12-03 `CHANGES_REQUESTED`。用户指出批量操作结果占据工具栏与文件行之间的空间，希望完成后在右下角短暂提示，并要求细化键盘和菜单的撤销入口。本轮交付交互设计评审稿。截图中的例子为三项来源，其中两项移入「客户」，一项原本就在该目录。

- 列表直接衔接工具栏与文件行，完成提示浮在工作区右下角。手机在底栏和安全区上方显示。检查提示出现、更新和消失时的滚动位置、焦点以及首行位置。
- 用截图样例验收成功数、已在目标位置的跳过数，以及撤销后两个成功项各自的原路径和原名。确认提示消失后，在浏览态和选择态都能用列表菜单撤销。分别验证 macOS 的「编辑」菜单、各平台的快捷键和正文输入时的撤销。
- 有失败时仍能主动查看原因和重试。安装版在本机写入后即可反馈，随后可在上次操作中核对本库同步状态。检查连续两批、切库、原路径被占用和撤销部分成功。后续 Android 验收沿用 BlueStacks Desktop。

2026-12-03 `IN_PROGRESS`。用户确认以上方案并开始实现。以真实服务的 Web 交互、安装版入口、macOS 编辑菜单与 BlueStacks APK 验收右下角反馈、可找回的操作明细、一次撤销和焦点作用域。

红灯。`WENOTE_TEST_ORIGIN=http://localhost:19763 node apps/web/tests/batch-library.mjs` 退出 1。真实服务完成截图中三项的移动和同名处理后，页面等待右下角「已将 2 项移入「客户」，另 1 项已在此处」超时。

自审时在 360 CSS 像素宽的 BlueStacks 选择态点「列表更多」，实际打开了笔记助手。`node apps/web/tests/android-entry.mjs` 的真实触点命中断言随即复现（退出 1）。选择态的搜索栏现在沿用手机标题栏给助手按钮预留的空间。

2026-12-03 `DELIVERED`。本轮在原任务分支实现并验收。批量结果在工作区右下角提示，普通成功默认显示 3 秒，带原因入口的提示默认显示 8 秒。手机把提示放在底部导航上方。列表「⋯」在浏览态与选择态均提供「撤销移动 N 项」和「上次文件操作…」。系统推荐时长、鼠标悬停和键盘焦点可延长阅读时间。

| 实测项目 | 结果 |
| --- | --- |
| 截图中的三项 | 真实 Web 服务将「产品/计划.md」移为「客户/计划 (2).md」，将「收件箱/会议纪要.md」移入「客户」，并跳过目标目录原有的「计划.md」。成功后退出多选，右下角显示「已将 2 项移入「客户」，另 1 项已在此处」。悬停、提示消失和同窗口刷新后仍可撤销，两个成功项的文件 ID 与原路径逐一匹配。 |
| 失败与重试 | 全部跳过或全部失败后仍可撤销上一次成功移动。部分撤销时保留占用原路径的文件，点「查看原因」后重试只发送剩余一项。在文本框按宿主系统的撤销键还原输入。真实右键菜单、Windows 风格 Ctrl+Z 和 Mac 风格 ⌘Z 通过浏览器回归。 |
| macOS 原生菜单 | 通过本机 AppKit 实际调用「编辑 → 撤销移动 2 项」，核对 ⌘Z 修饰键，执行完成后文件撤销置灰。移回文本焦点时，系统菜单恢复 `undo:` 文本响应链。安装版入口回归同时验证搜索框、列表焦点和一次移动只执行一次逆操作。 |
| BlueStacks Desktop | 最终 APK 安装于 Android 16 任务实例。长按混选「访谈/」「会议纪要.md」「排期.md」移入「春季改版」，3 秒提示收起后，从列表更多查看同步状态和明细，再撤销三个项目。服务端验证移动与还原前后的三份笔记、两份目录标记共五个 ID。触控坐标验证底栏顶边在 551 CSS 像素处，提示底边约 534，出现与消失时列表顶边均为 112。两种选择状态的「列表更多」均可点击。 |
| 构建与回归 | Web 的 `npm run build`、`npm run build:desktop` 和 `node --test tests/*.test.mjs`（50 项）通过。`batch-library.mjs`、`entry-menu.mjs`、`android-entry.mjs`、`desktop-storage.mjs`、`ios-entry.mjs` 全部退出 0。Android 覆盖系统延长时长、当前库确认、旧同步事件、离线重开和触点命中。macOS 应用经 `codesign --verify --deep --strict` 校验，iOS 模拟器应用已重建。 |

Android ARM64 调试包为 205,935,526 字节。APK ZIP、签名以及 BlueStacks 已安装 `base.apk` 的 SHA-256 均已核对，摘要为 `883e3b7b24108e1228acc839a92afd0e3189905187bf4feb6cbf7de1f267e25a`。BlueStacks 留在已恢复的收件箱。[最终 APK](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/WeNote-arm64-debug.apk) · [完成提示](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/16-move-toast.png) · [提示消失后的列表](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/17-clean-list.png) · [撤销菜单](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/18-list-more-undo.png) · [上次文件操作](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/19-last-operation.png) · [撤销结果](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/20-undo-toast.png)

验收服务 `http://localhost:19763`，PID `95389`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。已重新登录「批量整理验收」库。服务端协议和数据格式沿用兼容基线，本轮回滚可重新部署上一交付版客户端。[验收登录信息](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/runtime/dist/local/acceptance-account.json) · [macOS 应用](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/macos/WeNote.app) · [iOS 模拟器应用](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/ios/WeNote.app)

交付复查补充。目标选择器在整批都已位于本目录时沿用既有的置灰行为；剪贴板直接粘贴到原目录则提示「已在此处」并保留上一步撤销。选择器回归在修正前退出 1，修正后的 `batch-library.mjs` 退出 0。本次受测实现提交为 `d84636e`。最终 APK 已重新打包、安装并在同一台 BlueStacks 完成移动与撤销复验。

## 桌面与网页的行选择反馈

2026-12-03 `CHANGES_REQUESTED`。用户反馈鼠标移到文件或目录上时出现选框，要求桌面与网页保留批量整理能力，移除行首选框。本轮沿用原任务分支和验收服务。

- 用鼠标悬停、用键盘聚焦或混选文件与文件夹时，行首都显示原图标。图标与行名具有同一点击效果。用行高亮和顶部计数表示选择，读屏可读取选中状态和文件夹覆盖的子项。
- 浏览时单击照常打开。点工具栏「选择」后，可以逐行点击增选或取消。验证 Ctrl／⌘ 点选、Shift 连选、空格、全选、框选、拖动、批量移动及撤销。缩窄桌面浏览器也用同一表现。
- Android、iPhone 和 iPad 触屏在选择态仍可勾选和点整行。以原工作区构建 Web、桌面安装版，并在 BlueStacks Desktop 检查本轮 APK。

红灯。`WENOTE_TEST_ORIGIN=http://localhost:19763 node apps/web/tests/batch-library.mjs` 退出 1。桌面鼠标悬停文件行时，浏览器仍能找到 1 个选框，预期为 0。

浏览器回归同时复现，从展开的搜索框直接点工具栏「选择」时，搜索区在鼠标按下与松开之间收起，按钮移位导致第一次点击落空。验收条件补充为一次点击即可开始选择。

2026-12-03 `DELIVERED`。受测实现提交 `7d54566`。桌面原生入口与桌面浏览器都直接在行上选择，鼠标悬停或键盘聚焦继续显示类型图标。点「选择」可以连续点行增减项目。快捷键发起的多选沿用系统习惯。列表用行高亮、已选数量和按钮按下状态表达选择，搜索中被父文件夹覆盖的行显示「随上级文件夹」。

| 实测范围 | 证据 |
| --- | --- |
| Web 与桌面入口 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`node --test tests/*.test.mjs`（在 `apps/web` 运行，50 项）退出 0。`batch-library.mjs`、`library-ui.mjs`（13 项）、`library-search.mjs`、`entry-menu.mjs` 在 `WENOTE_TEST_ORIGIN=http://localhost:19763` 运行通过。`desktop-storage.mjs`、`android-entry.mjs`、`ios-entry.mjs` 从安装版前端运行通过。Web 验证了两种桌面修饰键、键盘全选、拖放、混选、移动至目标和撤销。640 像素宽的鼠标窗口仍显示文件图标。macOS 应用通过 `codesign --verify --deep --strict`，iOS 模拟器应用已重建。[悬停目录](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/web/desktop-hover.png) · [高亮混选](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/web/desktop-multiselect.png) |
| BlueStacks Desktop | 同一构建另产出包名 `com.wenote.desktop.selectionreview` 的并行安装版，保留模拟器原有安装。APK 签名、设备上 `base.apk` 与交付包的 SHA-256 匹配，两个包内 `libwenote_client.so` 的 SHA-256 相同。设备实际加载 `index-D7UfA8Tk.js`，用验收账号登录本机服务，先确认浏览时无选框，再通过长按和点行混选「访谈/」「会议纪要.md」「排期.md」。移动到「行选择复测/项目/春季改版/」后，从「列表更多」撤销，服务端按五个原 ID 核实了三份笔记、空目录和目标标记。`node dist/local/bs-row-selection.cjs` 退出 0。实测 APK 的 SHA-256 为 `ef32f25b6f4efedb5e26d0ff4ccb3d231f2aa03e5dba661c30ca360593acf11c`。[独立验收 APK](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/WeNote-selection-review-arm64.apk) · [触控混选](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/21-touch-selection.png) · [撤销结果](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/26-selection-undo.png) |

自审时复查了文件与文件夹两种行、键盘焦点、搜索建议失焦及触屏命中区域。移除了原本会覆盖图标的桌面控件，处理了从展开的搜索区首次点击「选择」时的布局移动。服务端 API、数据格式及最低客户端版本沿用前次交付配置，回滚可使用上一交付客户端 `d84636e`。

验收入口 `http://localhost:19763/?vault=7jbn5vyv`。服务 PID `95389`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。在「收件箱」悬停「访谈」后，点「选择」并依次点目录和「排期.md」，观察图标、整行高亮及顶部计数。[验收账号](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/runtime/dist/local/acceptance-account.json) · [macOS 应用](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/macos/WeNote.app)

## 触屏多选时保留类型图标

2026-12-03 `CHANGES_REQUESTED`。反馈指出手机进入选择态后，选框盖住文件或文件夹图标。旧布局把选框定位在图标上方，同时隐藏行首图标。

- Android、iPhone、iPad 的触屏列表进入多选后，已选行和未选行均依次显示选框、原类型图标和名称。选框触控区至少 48 × 48 CSS 像素，与类型图标分开。长名称可在窄屏换行。
- 点选框、图标或行名，一次只切换一次。取消后回到原浏览布局。验收桌面图标和原有批量移动、撤销，在 BlueStacks Desktop 验证实际安装的 APK。

红灯。连接 `19763` 的 `batch-library.mjs` 在 Android 触屏进入多选后断言失败。已选的 `收件箱/A.md` 仍有类型图标元素，但浏览器判定该图标不可见。

2026-12-03 `DELIVERED`。受测提交 `f1a7c7d`。选框占用行首单独的触控区，图标和名称依次排在右侧。取消多选后，图标回到浏览时的位置。此次调整沿用已有的选择、移动和撤销逻辑。回滚可使用 `7d54566` 的客户端。

- 在 360 CSS 像素宽的 BlueStacks Desktop 上，已选的「访谈/」「会议纪要.md」和未选的「排期.md」都显示各自的类型图标。三个选框的触控区均为 48 × 72 CSS 像素，触控区右边缘与图标相距 4 CSS 像素。分别点图标、选框和名称，计数每次只变化一项。完成三项移动和撤销后，从服务端按五个原 ID 核对了目录标记、文件与路径。模拟器停在收件箱的两项混选画面。[混选截图](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/27-touch-icons.png) · [移动提示](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/28-touch-icons-move.png) · [撤销提示](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/bluestacks/29-touch-icons-undo.png)
- BlueStacks 实际加载 `index-BNihZ8SD.css`。安装包签名验证通过，设备与交付包的 SHA-256 均为 `3126264b8e55b444107c4e53484203db1545db8a835b548662943710ce29be9a`。[实测 APK](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/android/WeNote-selection-review-arm64.apk) · [iOS 模拟器应用](../../dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/ios/WeNote.app)
- `npm run build`、`npm run build:desktop` 和 Web 包的 `node --test tests/*.test.mjs`（50 项）通过。连接 `19763` 的 `batch-library.mjs` 在 Android、iPhone 和 iPad 浏览器模拟布局验证了图标可见、选框命中区域、整行选择和取消后的布局。两个手机视口均验证长名称换行后仍能点选。`android-entry.mjs`、`ios-entry.mjs` 和 `desktop-storage.mjs` 通过。

验收入口 `http://localhost:19763/?vault=7jbn5vyv`，已用验收账号登录。任务服务仍在 `19763` 运行，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。[验收账号](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/runtime/dist/local/acceptance-account.json)

## 用户验收与合并

2026-12-03 用户确认「验收完毕」，任务转为 `ACCEPTED`。受测实现为 `f1a7c7d`，交付记录为 `5fea9fb`。

本地 `main` 在验收期间合入了阅读密码。任务分支集成 `417df83`，核对了两项已验收功能交会的目录菜单、触屏列表、撤销回执和原生同步。

- 交叉回归最初发现批量接口拒收已有的移出保护范围确认，本机在上锁目录创建子目录的测试也失败。现在批量沿用同一解锁、分享和移出确认，按每项保留成功回执。服务端重放回执时核对当前授权。安装版按服务器确认的版本撤销受保护项目。
- 一个设备离线重命名、另一个设备给该文件上锁的同步用例最初返回 HTTP 423。同步现保留原文件身份及待办项，继续同步普通笔记。解除保护后原移动完成。Rust 集成同时验证了上锁时的本地编辑、受保护批量移动、幂等重试和撤销。
- `go test ./... -count=1`、`cargo test --locked --offline --workspace`、Web 的 50 项单测，以及两个前端构建通过。在独立的 `19764` 实例运行 `batch-library.mjs`、`reading-password.mjs` 及 Rust 的 `reading`、`two_devices`、`android_account` 和 `account_storage` 五个服务集成用例，全部通过。安装版 `android-entry.mjs`、`ios-entry.mjs` 和 `desktop-storage.mjs` 回归通过。
- 从集成工作区构建 ARM64 APK，独立复测包在 BlueStacks Desktop 安装后摘要为 `1b70535fb42830c29395a544b1b83a0548839d7ea26a887d4c3f2a18e82cfeed`。实测已选与未选图标、点选框与名称、长按混选、移动和撤销。在浏览器确认继承保护的笔记移出目录前会提示，撤销可移回。BlueStacks 的三个项目撤销后，服务端五个文件与目录标记的 ID 及路径均与原始记录一致。

### 集成版本补充验收

2026-12-03 `DELIVERED`。自动审批拒绝将 `94d0332` 快进至本地 `main`。用户先前确认的版本为 `f1a7c7d`，集成后受保护文件的移动确认、回执的读取授权及离线同步发生了变化。按 WeNote 开发流程在原任务分支交付集成版本，等用户确认本次变化后合并。原版验收包和截图已在主工作区 `dist/acceptance/FEAT-20261203-batch-entries-f1a7c7d/` 归档，逐文件核对了 45 份产物。

BlueStacks Desktop 的「文件整理合并复测」库已打开「受保护资料/交接记录.md」移到「公开目录/」的确认提示。点「继续」后，在列表更多菜单中点「撤销移动 1 项」可将文件移回。回到受保护目录时按提示输入阅读密码。[确认画面](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/integration-94d0332/bluestacks/30-protected-move.png) · [集成验收 APK](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/integration-94d0332/WeNote-merge-review-arm64.apk)

本轮入口 `http://localhost:19764/?vault=ggmzggmx`，验收账号 `merge-device@wenote.test` 已验证可登录。服务 PID `57524`，日志 `dist/local/merge-test/server.log`，停止命令 `python3 dist/local/stop-merge-test.py`。原任务分支、worktree 和两个任务实例保留至本轮确认。

### 移动到公开目录不再确认阅读权限

2026-12-03 `CHANGES_REQUESTED`。用户验收集成版本时指出，移动到公开目录和移出加密目录不需要「目标位置的这份内容将可以直接阅读」提示。选好目标后直接移动，批量操作在右下角显示完成结果，可从列表更多、系统编辑菜单或快捷键撤销。复制仅继承上级保护的项目到普通目录时，仍需确认副本的阅读权限。

验收条件补充如下。

- Web、桌面安装版、Android、iOS 的单项移动、批量移动、拖放、剪切粘贴、快捷移动和撤销都直接执行，无需确认移动后的阅读权限。
- 服务端的 `/entries` 批量移动、单文件移动以及同步移动请求不带 `confirm_exposure` 也能成功。来源或目的地当前仍锁定时，原有阅读密码解锁仍然生效。
- 仅由上级目录保护的项目移动到公开目录后可直接读取。撤销回原受保护目录后再次按原规则锁定。项目自设阅读密码随项目移动并继续生效。
- 复制到公开目录仍需要 `confirm_exposure`，既有复制授权、分享处理、幂等重放和旧客户端请求保持兼容。

本轮先在 `apps/web/tests/reading-password.mjs`、`services/api/internal/httpapi/reading_password_test.go` 和 Rust 阅读密码同步测试中加入失败回归，再修改前端移动准备、服务端移动校验并重建 Web、桌面和 Android ARM64 包。验收入口沿用 `http://localhost:19764/?vault=ggmzggmx`，BlueStacks Desktop 使用任务专用 APK 验证移动完成提示、撤销及移动前后的服务端访问权限。

红灯。在旧版 `19764` 实例运行 `node apps/web/tests/reading-password.mjs`，点击「移动到这里」后仍看到确认框（退出 1）。`go test ./internal/httpapi -run '^TestReadingPasswordProtectsFolderAndNestedFile$' -count=1` 的已解锁目录移动返回 `409 READING_CONFIRM_EXPOSURE`，预期为 `204`（退出 1）。`cargo test --locked --offline -p wenote-sync --test reading -- --ignored` 对应的服务集成用例收到相同错误，回执没有目标版本（Cargo 退出 101）。

绿灯与自审。已核对单项菜单、批量选择器、剪切粘贴、拖放和撤销所走的共用权限检查。服务端按操作类型处理阅读权限确认，继续校验来源、目的地和目录中每项的当前授权。`go test ./... -count=1` 通过，覆盖移出整夹、单文件移动、未解锁拒绝、移回后恢复继承保护、自设密码随文件往返以及复制确认。`reading-password.mjs` 在 `19764` 通过，直接移动后按原 ID 取得正文，撤销后读取返回 `423`，复制经确认后成功。`batch-library.mjs`、安装版的 `android-entry.mjs`、`ios-entry.mjs`、`desktop-storage.mjs`、50 项 Web 单测和 Web、安装版前端构建均退出 0。`cargo test --locked --offline --workspace` 以及连接 `19764` 的五项 Rust 集成用例通过，覆盖受保护的批量移动、回执重放及撤销。

兼容性复核。数据库、对象和最低客户端版本沿用 `v1.3.1` 兼容基线。旧请求中的 `confirm_exposure` 字段仍可读取。升级时先更新服务端，再刷新网页或更新安装包。回滚时将客户端和服务端恢复至 `94d0332`。

2026-12-03 `DELIVERED`。受测提交 `0a19c9e`，分支 `codex/feature-batch-entries-20261203`，工作区 `.worktrees/feature-batch-entries-20261203`。

- 在 BlueStacks Desktop 上打开「受保护资料」并输入阅读密码，长按「交接记录.md」，选「移动到… → 公开目录 → 移动到这里」。下一步即显示「已将 1 项移入『公开目录』，已同步」。等提示消失，从「列表更多 → 撤销移动 1 项」还原。移动和撤销全过程均未出现阅读权限变化确认框。服务端用同一文件 ID 核对了两条路径及正文，移出后无需阅读授权即可读取，撤销后需授权。设备留在已恢复的原目录。[移动完成](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/bluestacks/31-public-move-direct.png) · [撤销完成](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/bluestacks/32-public-undo.png)
- 实测的 Android ARM64 APK 已安装在任务专用的 `com.wenote.desktop.selectionmergecheck`。已校验 APK 签名、包内原生库及设备安装包 SHA-256，实测包摘要为 `5fecf17c006e8818f3d8de20f279e937fba4c470e0d62310d7b1700b082c6782`。同批 macOS ARM64 调试应用使用本地签名并通过严格签名校验，iOS ARM64 模拟器应用已构建。[实测 APK](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/WeNote-review-arm64.apk) · [macOS 应用](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/macos/WeNote.app) · [iOS 模拟器应用](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/ios/WeNote.app)
- Web 验收入口 `http://localhost:19764/?vault=ggmzggmx`，BlueStacks 通过本机端口转发访问 `http://127.0.0.1:19764`。已验证 `merge-device@wenote.test` 可登录并打开「文件整理合并复测」，目录阅读密码为 `2468`。独立服务 PID `60326`，日志 `dist/local/merge-test/server.log`，停止命令 `python3 dist/local/stop-merge-test.py`。[验收账号与登录密码](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/runtime/dist/local/merge-device/account.json)

2026-12-03 `ACCEPTED`。用户确认「验收通过」。对应受测提交 `0a19c9e`，交付记录 `ae88da4`，本轮确认覆盖移出受保护目录、移动到公开目录及撤销。

### 最终合并与归档

2026-12-03 17:10（北京时间），任务状态为 `MERGED`。本地 `main` 从 `417df83` 快进到验收确认提交 `ad245cf`。已核对 `main` 包含受测提交 `0a19c9e`，从受测提交到验收确认提交仅更新了开发账本和任务记录。

主工作区已留存 BlueStacks 实测 APK、移动与撤销截图、标准 Android 调试包、macOS 应用和 iOS 模拟器应用。实测 APK 的 SHA-256 为 `5fecf17c006e8818f3d8de20f279e937fba4c470e0d62310d7b1700b082c6782`。停服后的两份验收库均通过 SQLite `quick_check`。验收数据、日志和任务专用模拟器磁盘随产物在本机归档。[归档目录](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/) · [校验清单](../../dist/acceptance/FEAT-20261203-batch-entries-0a19c9e/SHA256SUMS)

任务服务端口 `19763`、`19764` 已释放，BlueStacks 的任务端口转发已清理。原任务 worktree 和已合并的本地分支已移除。
