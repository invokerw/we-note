# 个人设置中的设备与同步

> 移动端的设备与同步，没有在用户设置中。而是单独打开了一个界面。你看下客户端是不是都有这个问题，而且这个界面没有统一控制亮暗色

2026-12-02 从 main `078d913` 建立 `codex/bugfix-device-sync-settings-20261202`，worktree `/private/tmp/we-note-BUGFIX-20261202-device-sync-settings`。登记 PLANNED，开始排查后转为 IN_PROGRESS。

## 复现与验收

Android、iOS 和桌面本地客户端在头像 → 设备与同步中只有“返回同步”，点击会卸载编辑器并回到独立配色的登录容器。Web 在线笔记库没有本地同步能力。

- 直接在设置详情操作同步、查看诊断和设备、切换平台支持的自动同步选项。保留首次选目录、选库和失败重试。
- 复用 WorkspaceShell / ConfigProvider 外观；手动、跟随系统和定时模式下，设置与工作区及移动系统栏同步。
- 手机逐级返回、桌面关闭后仍保留原笔记和未保存的草稿。
- 在任务分支构建本地客户端并用 Android、iOS 和桌面的入口回归验收。

## 兼容性与升级

基线 v1.1.0。本轮仅替换客户端设置展示，沿用服务端设备接口、本地绑定、自动同步选项及缓存键。服务端数据无需迁移。沿用站点现有的最低版本门禁和提示。升级时替换客户端后重新打开旧库并检查同步选项；回滚时使用上一版客户端和同一数据目录。无服务端改动。

## 实现与回归

- 个人设置通过 `DeviceSyncSettings` 挂载 Button、Checkbox 和 Input，使用现有 Mantine AppShell 与工作区 ConfigProvider。同步调用仍由原先的 Android/本地目录和账号存储实现执行。同步后刷新文件列表，避免重新挂载编辑器。Android 在笔记列表根部按系统返回时打开设置分类。
- 红阶段 `npm run build:desktop --prefix apps/web` 退出 0，`node apps/web/tests/android-entry.mjs` 退出 1，在个人设置内等待“立即同步”超时。
- 绿阶段同一构建及 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-storage.mjs` 均退出 0。使用生产前端包与受控原生接口验证同步、旧版绑定恢复、后台开关、当前设备标识、设备移除确认、系统返回、Windows 路径显示及草稿保留。Android 窄屏设置面板实测浅色 `rgb(255, 255, 255)`、深色 `rgb(17, 23, 32)`，对应系统栏调用与工作区一致。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:18542 node apps/web/tests/theme.mjs` 退出 0，覆盖工作区外观切换、定时及偏好恢复。
- 自审覆盖两套同步实现、离线与错误提示、前台/后台开关、注册设备移除、旧库路径和草稿。调整同步结束时的状态更新与设备诊断读取，复测上述入口。`git diff --check` 退出 0。

## 客户端与验收环境

在 apps/client 使用 `npm exec -- tauri` 构建以下三个包，复用本任务已构建的前端（配置 `build.beforeBuildCommand` 为空）。

| 平台 | 构建参数 | 产物及验收 |
| --- | --- | --- |
| Android | `android build --ci --apk --debug --target aarch64` | `dist/acceptance/WeNote-android-arm64.apk`，`apksigner verify` 退出 0。安装 `adb install -r dist/acceptance/WeNote-android-arm64.apk`。本轮未连接 Android 实机。 |
| iOS | `ios build --ci --target aarch64-sim --no-sign` | `dist/acceptance/WeNote-ios-simulator.zip`，本机临时签名后通过 `codesign --verify --deep --strict`。用 `xcrun simctl install`、`simctl launch` 在独立 iPhone 17 模拟器 B6F6580C-E438-4BB0-85A1-7991EBA864CC 安装启动。 |
| macOS | `build --debug --bundles app`（启用 bundle） | `open dist/acceptance/WeNote.app`，本机签名验证通过。Windows 共用前端在浏览器使用 Windows 存储路径回归，本轮未在 Windows 机器安装。 |

本机专属服务使用 `./scripts/local.py start --port 18542` 启动，PID 6177，日志 `dist/local/server.log`，数据 `services/api/data`。客户端登录页 → 切换服务器 → `http://127.0.0.1:18542`，Android 通过 USB 调试使用 `adb reverse tcp:18542 tcp:18542`。普通验收账户 `device-sync@example.invalid` 已通过登录接口校验并建库“同步验收”。停止命令 `./scripts/local.py stop`。

验收时进入头像 → 个人设置 → 设备与同步，操作同步及查看设备；切换外观后再次打开详情。手机从详情返回应先显示设置分类，关闭设置后回到原笔记；桌面可在有未保存文字时进行上述操作并核对原稿。

2026-12-02 `DELIVERED`。受测功能提交 `2ed0154`，在任务分支及上述环境等待用户验收。

## 第二轮需求及验收条件（2026-12-02）

用户反馈“打开的时候自动同步，然后没十五秒自动同步默认勾选，上面的笔记库选择还有用吗？ui也优化下”。以手机截图中的选库、同步选项、设备长 ID 及重复报告为复核项。状态转为 CHANGES_REQUESTED，在原分支继续开发。

- 在线打开已绑定的笔记库或进入同步详情时自动同步；首次建库同步一次，已有库可以离线立即打开。定时、手动与进入详情的请求应避免并行冲突。
- 已登录客户端的前台每 15 秒同步默认开启；用户关闭后记住当前设备上该账号的选择，保留桌面已有的显式关闭记录。Android 后台调度仍由原开关独立控制。
- 设置详情直接显示同步范围，Android 使用当前库，桌面账号存储与 iOS 对全部库同步。首次多库选择与工作区切库保留。手机将同步状态、策略与设备分组，长设备标识按需查看、危险操作单独确认，保留亮暗主题。
- 在原验收环境重跑入口测试、宽窄屏和视觉检查，重建各端产物。

### 第二轮自审与交付

- 同步范围随客户端实际策略显示。首屏为同步范围、手动按钮和本次报告，前台开关默认开，Android 后台开关保留原设置。设备名称可以展开完整 ID，有移除权限的设备单独显示移除操作。
- 红阶段对上一轮构建执行 `node apps/web/tests/android-entry.mjs` 退出 1，在线恢复笔记库后等待首次同步超时。实现后模拟 15 秒定时触发，验证默认值、关闭后跨启动保持、不同账号隔离、慢请求合并、详情自动同步与离线打开。桌面测试验证新默认值、关闭后写回账号存储、打开详情同步全部库且保留草稿。
- `npm run build:desktop --prefix apps/web`、`WENOTE_SYNC_SCREENSHOTS=dist/acceptance node apps/web/tests/android-entry.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/ios-entry.mjs` 全部退出 0。视觉检查在 360 × 780 截取亮暗色页面，窄屏按钮的通用高度曾覆盖开关轨道，修正后用计算尺寸验证并保留 `dist/acceptance/sync-light.png` 与 `sync-dark.png`。
- 自审补上同步成功后只更新文件列表、退出时等待在途同步、离线与隐藏页面跳过周期同步，确保编辑中的内容得以保留。核对旧版账号配置、系统后台调度及多库首次选择。`git diff --check` 通过。
- 沿用上列三端构建命令更新全部验收包。APK 签名通过，SHA-256 为 `320602b0840aff565f747ad4c33b5dfd6bda8d57758f41de8636e60ccbb24392`。iOS 与 macOS 本机签名校验退出 0，iPhone 17 模拟器安装并启动本轮包。Android 交互使用生产前端与受控原生接口，Windows 通过桌面入口回归。任务服务 18542 的普通账号登录再次验证返回 200。分支、原工作区和验收服务保留。

## 第三轮需求及验收条件（2026-12-02）

用户要求“Android 和其他平台一样吧，同步账号下的全部笔记库”。本轮修订第二轮的 Android 范围约定。

- Android 在线初始化、打开设置、手动同步、前台周期同步和系统后台任务均按当前账号全部可访问库执行，能发现新增库。
- 阅读库的选择和同步范围独立，当前库与草稿在同步期间保留，旧设备绑定可继续使用。部分库失败时能看到错误并再次同步其余库。
- 验证多库、离线、前后台实现及账号边界，重新交付 Android 安装包。

### 第三轮自审与交付

- Android 前台与系统后台任务共用 Rust 账号同步入口，每轮读取服务端库列表并逐库同步，分别记录成功和错误。兼容旧版已下载的库与设备绑定，离线可在已下载的库之间切换。同步详情显示全库范围，工作区保留阅读库和编辑草稿。
- 红阶段在旧实现上运行 `node apps/web/tests/android-entry.mjs` 等待全库同步范围超时，Rust 多库用例因缺少账号同步入口未能编译。实现后重跑 `npm run build:desktop --prefix apps/web` 及 `android-entry.mjs`、`desktop-storage.mjs`、`ios-entry.mjs` 均通过，覆盖默认定时、旧账户恢复、部分失败、发现新库、保留当前阅读位置与离线切库。
- `cargo test --locked --offline -p wenote-sync --lib` 通过 5 项。连接任务服务运行 `cargo test --locked --offline -p wenote-sync --test android_account --test two_devices -- --ignored` 通过 3 项，验证跨设备文件同步、新增库、单库失败及重试、取消和冲突副本。自审核对旧目录和设备 ID 的复用、同步互斥、后台取消与账号切换、各库独立报错及 UI 状态更新。macOS 客户端 Rust 构建和 `git diff --check` 通过。
- 在任务 worktree 使用 Tauri 构建 Android ARM64 debug APK，`apksigner verify` 通过。验收产物 `dist/acceptance/WeNote-android-arm64-all-vaults.apk`，SHA-256 为 `58cebbf5a2c9c3e10db46a0d46beb353173a1888c2591a9422d865525f754e6e`。已补充通过 Android JobScheduler 发现新增库的回归脚本，本轮 `adb devices` 未列出设备，系统后台调度仍待设备验收。
- 本机任务服务 `http://127.0.0.1:18542`，普通验收账号 `device-sync@example.invalid`，已验证登录。Android USB 调试运行 `adb reverse tcp:18542 tcp:18542` 后连接。账号已有“同步验收”和“多库同步验收”两个库，后者含“另一库的笔记.md”。在前一个库进入个人设置 → 设备与同步，点击立即同步，完成后断网切换到后一个库并打开该笔记。

2026-12-02 `DELIVERED`。本轮受测功能提交 `de1b9b2`，在原任务分支等待验收。

## 第四轮需求及验收条件（2026-12-02）

用户反馈进入「个人设置 → 设备与同步」时额外同步没有必要。在各客户端首次进入、返回后再次进入详情时，只读取并展示已有状态。应用在线启动同步、前台 15 秒同步、立即同步和 Android 系统后台调度仍按原策略执行。通过受控计时和同步调用计数区分页面导航与独立的同步动作。

### 第四轮自审与交付

- 共享的同步设置组件挂载时读取当前报告并订阅状态更新。仅移除页面挂载时发起的同步调用。红阶段 Android 入口测试在第一次查看详情时记录到 2 次调用，预期为启动时的 1 次。
- 构建生产前端，运行 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/ios-entry.mjs` 通过。Android 受控计时验证首次与重复进入详情均显示已有报告，启动、定时与点击按钮分别按预期触发。桌面双库用例验证查看详情时同步次数不增加，手动同步覆盖两个库并保留编辑器草稿。自审核对状态订阅、网络状态和同步选项，`git diff --check` 通过。
- Android ARM64 安装包 `dist/acceptance/WeNote-android-arm64-sync-settings.apk` 通过签名验证，SHA-256 `9ba1d38f2b1d2fb6b07ccd9f114dde15e4dc6c85f63fb01e09de0570404e18d6`，入口交互使用生产前端与受控原生接口验证。iOS 模拟器包 `dist/acceptance/WeNote-ios-simulator.zip` 与 macOS `dist/acceptance/WeNote.app` 已重建并通过签名校验。iPhone 17 模拟器已安装并启动。本机服务 18542 的普通验收账号登录返回 200。
- 手动验收可先关闭前台自动同步，记下上次同步时间，返回设置分类并重新进入详情，时间应相同。点击「同步所有笔记库」后查看新的同步记录。

2026-12-02 `DELIVERED`。第四轮受测功能提交 `c7781ee`，在原任务分支验收。

## 用户验收

2026-12-02 用户确认“验收完毕”。受测功能提交 `c7781ee`，交付记录提交 `83889b5`，状态 `ACCEPTED`。

2026-12-02 07:36 CST `MERGED`。验收记录 `de555c3` 已快进合入本地 `main`，并核实受测提交 `c7781ee` 是 `main` 的祖先。最终 APK、iOS 模拟器包、macOS 应用及亮暗色截图归档到 `dist/acceptance/BUGFIX-20261202-device-sync-settings-c7781ee/`，APK 的 SHA-256 与交付记录一致。18542 验收服务和任务模拟器已停止，任务 worktree 与本地任务分支已移除。
