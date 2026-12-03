# 手机个人设置内的设备与同步详情

> 我发现安卓上的点开设备与同步，不是在个人设置里面打开的界面，而是出现一个新的界面。你可以使用本机的模拟器 bluestack 复现。看看啥问题，如何修复

2026-12-02 从本地 `main` 的 `e4cb4a6` 登记 `PLANNED`，开始复现后转为 `IN_PROGRESS`。任务分支 `codex/bugfix-android-device-sync-settings-20261202`，worktree `/Users/weifei/.codex/worktrees/bugfix-android-device-sync-settings/we-note`。在任务分支验收。相关历史任务见[原设备与同步设置记录](BUGFIX-20261202-device-sync-settings.md)。

## 复现与验收条件

- 从 Android 已打开的笔记库点头像进入个人设置，对比分类列表、普通详情和「设备与同步」的窗口边界、标题栏、圆角与背景。记录 BlueStacks 的安装版本、实际入口和观察结果。
- 在同一设置弹窗内查看同步范围、滚动到设备选项、返回分类并继续使用原笔记库。浅色和深色沿用工作区主题。
- 用实际构建的客户端页面建立会失败的布局回归，验证修复后的竖屏、紧凑横屏及共享 iOS 和桌面入口。交付从任务 worktree 构建的客户端。

## 范围与兼容性

沿用现有 PersonalSettings、Ant Design 控件、工作区 ConfigProvider 和 Mantine AppShell。本次调查聚焦已登录后的设置展示和逐级返回。兼容基线采用仓库正式版本标签 `v1.2.1`。上一版的笔记、设备绑定和同步配置继续由原读写路径处理。升级方式为替换客户端并打开已有库，回滚使用上一版客户端和原数据目录。沿用站点的版本策略。

## 复现、修复与测试

- BlueStacks Desktop 16.0.3 的 ARM64 实例用 `hd-adb connect 127.0.0.1:6610` 连接。实例起初没有安装 WeNote。在已归档的 `3bb47a0` Android debug 包上，登录本轮独立服务后实际点击头像、外观、返回和设备与同步。
- 约 259 × 371 CSS 像素的小窗口中，分类和外观详情的个人设置边框约为 221 × 317，圆角 14px；点设备与同步后同一个 `dialog` 扩至 259 × 371，圆角和边框都变为 0。检查到打开的弹窗数始终为 1，工作区下方的旧同步入口始终隐藏。根因是 `workspace.css` 专门匹配同步详情的 `:has(.device-sync-settings)` 选择器重设了整个弹窗及其内容区。
- 红阶段 `npm run build:desktop --prefix apps/web` 退出 0，`node apps/web/tests/android-entry.mjs` 退出 1。800 × 360 横屏中分类弹窗为 752 × 311，进入同步详情后变成 800 × 360。先移除全屏覆盖后，259 × 371 回归仍退出 1，标题换行使弹窗高度多出约 8px，原有同步卡片两列还把范围文字挤在按钮下面。
- 移除同步分类对设置外框和滚动区的单独覆盖。手机标题栏把列间空隙留给标题，保留返回与关闭按钮的点击区域。同步状态卡片根据可用空间排列范围和按钮，过窄时分行显示。
- 最终 `npm run build:desktop --prefix apps/web` 和 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-storage.mjs` 均退出 0。Android 回归覆盖小窗口、竖屏和紧凑横屏、进入前后的实际边界、范围文字与按钮、两次返回、主题切换、同步与旧会话。iOS 和桌面运行打包前端的受控入口用例。
- 自审检查所有个人设置分类共用的标题栏、Ant Design 开关和同步状态布局，复测边框、宽度和返回路径。`git diff --check` 退出 0。代码差异仅涉及工作区样式，服务器数据格式、设备绑定协议、最低客户端版本与发布门禁沿用原实现。

## Android 安装验证

BlueStacks 使用 `127.0.0.1:6610`，物理分辨率 540 × 960，密度 240 dpi。工作区工具栏头像 → 个人设置 → 设备与同步。在同一个 259 × 371 的自由窗口下，修复后的分类、外观与同步面板均为 220.67 × 317.46 CSS 像素，圆角 14px。按钮在范围文字下一行，状态卡片 `clientWidth` 和 `scrollWidth` 同为 174px。检查浅色和深色、查看当前注册设备、点击同步后的新报告、按 Android 返回两次以及重新打开「验收笔记.md」均通过。网页版另在 259 × 371 实际登录普通账号，检查账户与安全和返回分类，窗口尺寸保持一致。

独立验收服务通过 `./scripts/local.py start --port 18642` 启动，PID 21684。数据在 `services/api/data/`，日志在 `dist/local/server.log`。本地登录入口 `http://127.0.0.1:18642`，模拟器经 `hd-adb -s 127.0.0.1:6610 reverse tcp:18642 tcp:18642` 访问同一地址。普通验收账号 `sync-layout@example.invalid`，已通过登录接口和 Android 客户端登录，库名「个人设置验收」。停止命令为任务 worktree 下的 `./scripts/local.py stop`。

## 分支交付

2026-12-02 `DELIVERED`，受测功能提交 `3dfbf3e`。从该任务 worktree 的 `apps/client` 执行 `npm exec -- tauri android build --ci --apk --debug --target aarch64 --config '{"build":{"beforeBuildCommand":""}}'`，复用已测试的 `apps/client/dist`。完整 Gradle 构建退出 0。初次构建停在本机 API 37.0 平台包的元数据识别，按官方清单校验已下载的平台并补齐本地包描述后重建通过。

用本轮验收签名输出 `dist/acceptance/WeNote-android-arm64.apk`，`apksigner verify` 及 `zipalign -c -P 16 4` 均退出 0。安装命令 `hd-adb -s 127.0.0.1:6610 install -r dist/acceptance/WeNote-android-arm64.apk`。覆盖安装成功，冷启动恢复本轮验收账号和本地库，重新通过前述亮暗色、同步、设备与两次系统返回操作。模拟器安装文件与交付 APK 的 SHA-256 均为 `3151f1cf7213693dc40fd98ec69e8eb47f986289c2f89820e50bc6d8aa090d9c`。

同一自由窗口的设备截图保存在 `dist/acceptance/settings-categories.png`、`sync-before.png`、`sync-after.png` 和 `sync-after-dark.png`。任务分支、worktree、验收服务与已登录的 BlueStacks 客户端保留供验收。

## iOS 补充验收

2026-12-02 用户补充确认 iOS 是否出现同一现象。沿用原任务，在同一 iPhone 模拟器上分别打开修复前和修复后的设备与同步，比较设置分类与同步详情的外框，检查从详情返回分类、关闭后回到笔记库。iOS 入口回归补充对外框的断言。

- 在独立 iPhone 17 模拟器 `WeNote-iPhone-settings-frame`（iOS 27.2，`D5077EA4-FB4D-45BE-9529-93CDEED2AFD0`，竖屏 402 × 874 点）安装归档的 `3bb47a0` 客户端。其设置组件、手机布局和同步入口与修复前基线 `e4cb4a6` 一致。用 `simctl install`、`simctl launch`、模拟触控和 `simctl io screenshot` 从已登录笔记库复现，分类面板宽约 362 点，打开「设备与同步」后详情铺满 402 点，遮住笔记库。iOS 绑定的 `mobile` 标志触发了与 Android 共用的手机样式。
- 在 `e4cb4a6` 的临时源码副本构建前端并运行新增的 `node apps/web/tests/ios-entry.mjs`。390 × 844 的入口回归在外框断言处退出 1，分类边界为 `(19, 107.5, 352, 629)`，同步详情为 `(0, 0, 390, 844)`。任务 worktree 的 `npm run build:desktop --prefix apps/web` 和同一用例均退出 0，覆盖进入详情、手动同步、回到分类、关闭设置和保留所选笔记库。
- 同台覆盖安装任务分支的修复包。模拟器覆盖安装后提示重新定位旧 Documents 目录，重新登录验收账号后继续。截图显示分类与同步详情左右各约留 20 点，四边一致。实际点击「同步所有笔记库」后报告时间更新，返回分类、关闭设置，再打开「验收笔记.md」均通过。截图见 `dist/acceptance/ios-categories-before.png`、`ios-sync-before.png`、`ios-categories-after.png`、`ios-sync-after.png` 和 `ios-returned-note.png`。
- iOS 客户端包含共享布局修复 `3dfbf3e`。在 `apps/client` 执行 `npm exec -- tauri ios build --ci --debug --target aarch64-sim --no-sign --config '{"build":{"beforeBuildCommand":""}}'`。指定本机 Xcode 和包含 `aarch64-apple-ios-sim` 的 Rust 工具链后退出 0。`dist/acceptance/WeNote-ios-simulator.zip` 解压后通过 `codesign --verify --deep --strict`，可用 `xcrun simctl install D5077EA4-FB4D-45BE-9529-93CDEED2AFD0 WeNote.app` 安装。模拟器保留已登录状态，本地服务与 Android 验收共用 `http://127.0.0.1:18642`。
- 2026-12-02 补充验收 `DELIVERED`。自审对照上述原生截图、回归在旧实现的失败原因及修复版的返回路径，本轮提交 iOS 入口测试及验收记录。

## 验收与合并

2026-12-02 用户确认验收完成，登记为 `ACCEPTED`。验收覆盖 Android、iPhone 的设备与同步详情、返回设置分类和关闭后继续使用原笔记库。受测提交为 `3dfbf3e`，iOS 补充回归及交付记录为 `0b33e2e`。

本地 `main` 已从 `19d00bb` 快进到 `9d87d4b`，包含修复 `3dfbf3e`、iOS 回归 `0b33e2e` 和验收记录 `193803c`。在任务 worktree 集成 `main` 时解决了开发账本相邻新增行的冲突，保留两项任务记录。与受测版本比较，同步面板样式和两个手机入口回归均一致。集成后 `npm run build:desktop --prefix apps/web` 及 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-storage.mjs` 全部退出 0。

主工作区的 `dist/acceptance/BUGFIX-20261202-android-device-sync-settings-0b33e2e/` 保留 12 个验收文件，已逐一比对 SHA-256。运行 `./scripts/local.py stop` 关闭 18642 服务并确认端口释放，BlueStacks 的任务端口转发已清理，专用 iPhone 模拟器已关机。

本地任务分支已通过 `git branch -d` 删除。原 worktree 干净，处于 `9d87d4b` 的 detached HEAD。Codex 将其作为此聊天的主工作目录，归档时报 `The task's primary checkout cannot be removed.`。待聊天移出该目录后可移除 worktree，再按账本定义登记 `MERGED`。

2026-12-03 19:18（上海时间）复核，合并提交 `9d87d4b` 已在本地 `main`。已核对归档中的 12 个验收文件、备份验收数据库和日志，并移除任务 worktree。状态更新为 `MERGED`。[本机验收备份](../../dist/acceptance-backups/worktrees-20261203.tar.gz)
