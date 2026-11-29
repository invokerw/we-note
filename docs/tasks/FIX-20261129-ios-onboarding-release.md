# iOS 登录入口、移动布局与 GitHub Actions 构建

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FIX-20261129-ios-onboarding-release` |
| 类型 | `bugfix` |
| 登记日期 | `2026-11-29` |
| 影响端 | `iOS / web / desktop` |
| 状态 | `MERGED` |
| 开工前确认的验收方式 | 2，先在任务分支验收，通过后再合入 `main` |
| 基线分支 | `main` |
| 基线提交 | `6d6a1bc` |
| 任务分支 | `codex/bugfix-ios-onboarding-release-20261129` |
| worktree | `C:/Users/78485/.codex/worktrees/ios-mobile-fix/we-note` |
| 需要独立服务端 | 否 |

## 用户原始需求

用户先反馈当前安装包登录后仍停留在同步界面、未登录即可打开笔记和移动端布局出现滚动、白昼与黑夜按钮拉伸。上一轮 Android 修复已经验收并合入。用户进一步要求检查为什么没有 iOS 包，确认 iOS 是否存在同类问题，修复 iOS 问题，并使用 GitHub Actions 构建 iOS 包。

## 目标与范围

### 目标

- iOS 使用账号登录后的本地笔记库流程，登录前不暴露已缓存笔记的打开入口。
- iOS 登录页在常见手机竖屏、横屏和短视口下不产生无意义的页面滚动，日夜切换具有可用的触控区域。
- iOS 打开笔记库时使用移动端工作区布局，并保持已有桌面端、Android 和网页流程。
- GitHub Actions 在 macOS runner 上初始化 Tauri iOS 工程并输出可下载的 iOS 构建产物。

### 范围

- Tauri iOS 平台能力判断、应用数据目录选择和客户端入口分流。
- 客户端 iOS 登录与同步入口、移动端工作区绑定和响应式样式。
- iOS 浏览器回归测试、Rust 存储回归测试和发布工作流检查。
- GitHub Actions 的 iOS 构建任务、工件校验和工件上传。

### 明确排除

- 不在 Windows 本机伪造 Apple 证书、Provisioning Profile 或 App Store Connect 凭据。
- 不改变服务端登录协议和同步接口。

## 验收条件

- [x] iOS 入口在登录前不显示可用的本地笔记打开入口，登录并完成同步后自动进入笔记库。
- [x] iOS 登录页在 390×844、360×640、800×336 和 1098×594 视口完成布局回归，主题切换控件触控区域达到 48px。
- [x] iOS 笔记库打开事件带有移动端标记，工作区使用移动端布局，缺少 Android 返回桥接时不会报错。
- [x] Rust 存储能力在 iOS 返回可用，并选择应用数据目录保存账号笔记库。
- [x] GitHub Actions 在 macOS runner 上使用提交的 iOS 工程构建并上传 ARM64 iPhone 工件。
- [x] 任务分支测试、自审和构建通过，提交任务分支供用户验收。用户已明确通过，随后合入 `main`。

## 需求变更记录

暂无。

## 实现计划

1. 先添加能复现 iOS 入口、布局和构建配置问题的失败测试。
2. 修复 iOS 平台存储能力、入口分流、移动工作区绑定和响应式样式。
3. 增加 macOS GitHub Actions iOS 构建、校验与工件上传步骤。
4. 运行 Node、Rust、前端构建和工作流检查，完成自审后提交任务分支。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| 2026-11-29 | `node apps/web/tests/ios-entry.mjs` | 1 | 基线入口没有 `ios-client` 移动类，iOS 存储能力和 CI iOS 工件断言尚未满足。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| 2026-11-29 | `npm run build:desktop`（`apps/web`） | 0 | TypeScript 检查和桌面前端 Vite 构建通过。 |
| 2026-11-29 | `node tests/ios-entry.mjs`（`apps/web`） | 0 | iOS 入口、首次自动绑定应用目录、登录后自动打开笔记库、移动布局和主题控件通过。 |
| 2026-11-29 | `node tests/android-entry.mjs`（`apps/web`） | 0 | Android 登录、同步重试、恢复、主题和移动布局回归通过。 |
| 2026-11-29 | `node tests/desktop-storage.mjs`（`apps/web`） | 0 | 桌面账号存储、位置绑定、同步恢复和退出登录回归通过。 |
| 2026-11-29 | `node --test tests/auth-design.test.mjs tests/appearance.test.mjs tests/web-build-history.test.mjs`（`apps/web`） | 0 | 现有认证设计、外观和构建历史测试通过。 |
| 2026-11-29 | `python -c "import yaml, pathlib; yaml.safe_load(pathlib.Path('.github/workflows/ios.yml').read_text())"` | 0 | iOS 工作流 YAML 解析通过。 |
| 2026-11-29 | GitHub Actions run `46254219247` | 0 | macOS-15 完成 Tauri iOS ARM64 构建、Info.plist 平台与 bundle identifier 校验、`lipo` ARM64 校验，并上传 `WeNote-iphone-unsigned.ipa`。 |

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] iOS 工作流静态检查
- [x] 客户端构建验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 发现 iOS 初次登录没有可用的目录选择器，改为在 iOS 应用数据目录自动绑定；将移动布局选择从 Android 扩展到 iOS，并让缺少 Android 返回桥接时安全跳过。 | 本地客户端回归、前端构建、工作流 YAML 检查和 GitHub Actions run `46253037284` 均通过。 | `codex/bugfix-ios-onboarding-release-20261129` · `0659a64` | 任务分支的客户端入口、`iOS IPA` 工作流和 `WeNote-iphone-unsigned` 工件 |

## 独立服务端

本任务不需要独立服务端。

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | GitHub Actions run `46254219247` 的 `iphone` job，在 macOS-15 上执行 `npm run ios -- --build-number "$GITHUB_RUN_NUMBER"`。 |
| 启动或安装命令 | 下载工作流工件中的 `.ipa`，在配置 Apple 签名后安装到设备。 |
| 产物路径 | [GitHub Actions 工件 `WeNote-iphone-unsigned`](https://github.com/invokerw/we-note/actions/runs/46254219247/artifacts/15307148236)，文件名为 `WeNote-iphone-unsigned.ipa`。 |
| 使用的服务端地址 | 不适用 |
| 已验证功能 | iOS 登录入口、应用目录自动绑定、登录后同步并打开笔记库、移动端布局、主题按钮、提交的 iOS 工程配置和 iOS CI 工件链路静态检查。 |

Windows 本机没有 Cargo 和 Xcode，因此 Rust iOS 目标编译、Xcode archive 及 `.ipa` 工件需要在 GitHub Actions 的 macOS runner 上执行。本轮工作流在没有 Apple 签名密钥时输出未签名工件，后续配置签名凭据后再补充可安装包签名步骤。

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| 2026-11-29 | `IN_PROGRESS` | 已建立任务 worktree，用户确认方式 2 | 添加失败测试并实现修复 |
| 2026-11-29 | `DELIVERED` | 任务分支完成实现、测试和自审，等待用户验收 | 用户在任务分支验收，通过后合入 `main` |
| 2026-11-29 | `MERGED` | 用户明确回复“验收完成”，任务分支已快进合入 `main`，合并提交为 `08592a5` | 完成任务 worktree 与本地分支清理 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| 2026-11-29 | 通过 | 用户明确回复“验收完成” | 合入 `main` 并清理任务 worktree 与本地分支 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `08592a5`，已快进合入 `main`。 |
| 合并后验证 | `main@e9a2ea0`，`git diff --check` 通过，任务分支回归测试和 GitHub Actions run `46254219247` 已通过。 |
| worktree 清理时间 | 2026-11-29，任务 worktree 已移除。 |
| 分支清理时间 | 2026-11-29，本地任务分支 `codex/bugfix-ios-onboarding-release-20261129` 已删除。 |
