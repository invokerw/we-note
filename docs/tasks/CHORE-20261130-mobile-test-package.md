# 移动端测试包工作流

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `CHORE-20261130-mobile-test-package` |
| 类型、影响端 | `chore`，Android 与 iOS |
| 状态 | `MERGED` |
| 基线 | `main`，`d14ba35da95cd665814575e0bcf349a16edec354` |
| 分支 | `codex/chore-mobile-test-package-20261130` |
| worktree | `$CODEX_HOME/worktrees/mobile-test-package/we-note` |
| 验收方式 | 2 · 任务分支验收 |

## 原始需求

> 好，先加一个移动端测试包的工作流吧

用户希望 GitHub CI 负责编译，在本地 MuMu 和 Xcode iPhone 模拟器中测试。

## 范围和验收条件

- [x] Android 和 iOS 各有独立的手动工作流；按需选择平台和分支，单独构建和下载，具备对应本地环境时才执行该平台测试。
- [x] Android 分别上传带调试签名的 ARM64 和 x86_64 APK。下载项标注架构，按本机模拟器支持的 ABI 下载对应工件。
- [x] iOS 上传 Apple Silicon iPhone 模拟器的 `.app` 压缩包，解压后可安装到 Simulator。
- [x] 构建时检查产物的平台、架构和工件路径，提供下载与本地安装步骤。

本轮只涉及测试包构建与交付。正式发布、真机签名和本地模拟器配置均在范围之外。无需独立服务端。

## 验证计划与进度

先验证工作流入口和产物要求，再检查 YAML、运行相关构建测试和 `git diff --check`，记录 Actions 的实际构建结果。人工验收为在两台本地模拟器上分别安装和启动 WeNote。

2026-11-30 用户选择方式 2，在任务分支实现、自测并交付。

## 测试和自审

- 添加前运行 Ruby YAML 入口检查，退出 1，缺少 `.github/workflows/mobile-test-packages.yml`。
- 添加后复跑入口检查，并对两个 job 的所有 `run` 步骤执行 `bash -n`，退出 0。`git diff --check` 退出 0。
- 自审核对仓库锁定的 Tauri CLI 支持 `aarch64-sim`、Android 构建脚本选择 `aarch64`。iOS 用 `ditto` 保留应用包可执行位，两端均在上传前检查目标平台或 ABI 和签名。
- 首次从任务分支构建时临时允许该分支对工作流文件的推送触发，验收版保留手动入口。

2026-11-30 补充需求：APK 同时支持 x86-64 与 arm64，并按当前设备选择下载。沿用方式 2。

2026-11-30 补充需求：按平台拆分工作流，按需在具备环境时分别进行测试。

## 分平台交付

任务分支 `codex/chore-mobile-test-package-20261130`。构建提交 `fdd61a5`，入口与说明提交 `609631c`。两者的构建与校验步骤一致。最终版本的两个 YAML 各有一个平台 job，仅接受 `workflow_dispatch`。任务分支首次构建使用临时推送事件，默认分支接收工作流后可从 Actions 页面手动运行。

| 平台 | CI 和下载 | 本地验证 |
| --- | --- | --- |
| Android ARM64 | [Android 测试包运行](https://github.com/invokerw/we-note/actions/runs/46370621742)，工件 `WeNote-android-arm64-v8a-debug` | MuMu 的 `adb shell getprop ro.product.cpu.abi` 返回 `arm64-v8a`。`adb install` 成功，`am start -W` 冷启动返回 `Status: ok`，截图显示登录页。APK 在 `dist/mobile-test/android/`。 |
| Android x86_64 | 同次运行，工件 `WeNote-android-x86_64-debug` | CI 的 `apksigner verify` 和 APK 原生库 ABI 校验通过。本机运行环境为 ARM64，x86_64 安装与启动待有对应环境时再测。 |
| iOS 模拟器 ARM64 | [iOS 模拟器测试包运行](https://github.com/invokerw/we-note/actions/runs/46370621755)，工件 `WeNote-ios-simulator-arm64` | `simctl install` 和 `simctl launch` 退出 0，iPhone 18 Pro（iOS 27.2）的截图显示登录页。解压产物在 `dist/mobile-test/ios/WeNote.app`。 |

双架构和按平台分拆的 YAML 断言在修改前分别退出 1，修改后通过。iOS 初次归档在链接 `libapp.a` 时失败。按 Tauri 模拟器库的宿主架构限制 Xcode 模拟器归档，核对 XcodeGen 与已提交的 Xcode 工程，`plutil -lint`、`xcodebuild -showBuildSettings` 和重新归档验证通过。对最终工作流复查手动入口、矩阵、每一步 `bash -n` 和 `git diff --check`，均通过。

另一个桌面/Web 工作流 `46371033447` 的 macOS 浏览器端到端步骤失败。两个移动工作流均成功。本轮模拟器验证至登录页。

2026-11-30 转为 `DELIVERED`，保留本地任务分支、模拟器和安装包供用户验收。

## 验收与合并

2026-11-30 用户确认“验收完毕”。本地 `main` 从 `d14ba35` 快进至已验收提交 `97dcfb6`，`git merge-base --is-ancestor` 核验通过。

验收用 Android APK 和 iOS 模拟器包已保存在主工作区的 `dist/mobile-test/android/` 和 `dist/mobile-test/ios/`，逐目录比对通过。iPhone 模拟器已关闭，MuMu 实例已停止。本地任务分支已删除。任务 worktree 已切换至已验收提交的 detached HEAD，Codex 将它作为当前聊天的主工作区，归档操作返回 `The task's primary checkout cannot be removed.`。
