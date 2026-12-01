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
