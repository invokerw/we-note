# WeNote v0.1.8 全平台发布

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `CHORE-20261130-release-v018` |
| 类型 | `chore` |
| 登记日期 | `2026-11-30` |
| 影响端 | `server / web / desktop / android / iOS` |
| 状态 | `DELIVERED` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `6f6f6c7` |
| 任务分支 | `codex/chore-release-v018-20261130` |
| worktree | `/Users/weifei/.codex/worktrees/release-v018/we-note` |
| 需要独立服务端 | 否，服务端通过正式 Docker 多架构镜像验收 |

## 用户原始需求

> 打一个新的release吧。要求有全平台客户端与服务端

## 目标与范围

### 目标

- 以当前 `main` 为基线发布下一版 `v0.1.8`。
- GitHub Release 同时提供 Windows、macOS、Linux、Android 和 iPhone 客户端资产。
- 发布正式服务端 Docker 镜像，覆盖 `linux/amd64` 和 `linux/arm64`，并在两个架构上检查 API 与内置 Web。

### 范围

- 修改正式发布工作流，把 iPhone 未签名 IPA 纳入 Release 资产。
- 保持 Windows、macOS、Linux、Android、服务端镜像的已有构建和校验入口。
- 更新发布说明，记录 iPhone 资产和服务端镜像引用。
- 运行发布工作流静态检查、Web 构建、服务端测试和受影响客户端构建验证。
- 创建并推送 `v0.1.8` 标签，跟踪 GitHub Actions Release 结果。

### 明确排除

- 不在本机伪造 Apple 开发者签名、Provisioning Profile 或 App Store Connect 发布。
- 不改变应用功能、同步协议和服务端业务代码。

## 验收条件

- [x] 发布工作流包含 Windows、macOS、Linux、Android 和 iPhone 客户端构建，并将各平台产物汇总到同一个 GitHub Release。
- [x] iPhone 构建校验 `com.wenote.ios`、iPhoneOS、ARM64 和发布版本号，产物为未签名 IPA。
- [x] 服务端镜像构建并推送 `linux/amd64`、`linux/arm64`，两个架构均通过 `/healthz` 与内置 Web 启动检查。
- [x] `v0.1.8` GitHub Release 生成并包含全平台客户端资产及服务端镜像引用。
- [x] 相关测试、构建和 `git diff --check` 通过，任务记录保存实际命令和结果。

## 需求变更记录

暂无。

## 实现计划

1. 为发布工作流补充 iPhone 正式 Release 资产的静态回归检查。
2. 修改发布工作流和发布说明，复用现有 iOS 构建与校验步骤。
3. 运行本地静态检查、Web 构建、服务端测试和客户端构建验证。
4. 提交任务分支，创建并推送 `v0.1.8`，等待 GitHub Actions 全平台发布完成。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| 2026-11-30 | `python3 tests/release/check-web.py` | 1 | 发布工作流尚未包含 iOS job、IPA 校验和 Release 工件 |
| 2026-11-30 | `cargo test --locked -p wenote-desktop --lib` | 101 | 先执行普通 Web 构建，未生成 Tauri 所需的 `apps/client/dist` |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| 2026-11-30 | `python3 tests/release/check-web.py` | 0 | 5 项发布脚本与工作流静态回归通过 |
| 2026-11-30 | `ruby -e 'require "yaml"; YAML.load_file(".github/workflows/release.yml")'` | 0 | Release 工作流 YAML 可解析 |
| 2026-11-30 | `npm run build --prefix apps/web` | 0 | Web TypeScript 检查和生产构建通过 |
| 2026-11-30 | `npm run build:desktop --prefix apps/web` | 0 | 桌面前端构建通过并生成 `apps/client/dist` |
| 2026-11-30 | `go test ./...`（`services/api`） | 0 | 服务端全部 Go 测试通过 |
| 2026-11-30 | `cargo test --locked -p wenote-desktop --lib` | 0 | 原生客户端 3 项 Rust 测试通过 |
| 2026-11-30 | `node --test apps/web/tests/ios-entry.mjs apps/web/tests/android-entry.mjs apps/web/tests/server-picker.mjs` | 0 | iOS、Android 入口和服务器选择回归通过 |
| 2026-11-30 | `git diff --check` | 0 | 差异无空白错误 |

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 发布工作流 YAML 与静态检查
- [x] 完成正式标签发布后的 GitHub Actions 验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 自审确认 iOS job 使用现有 iPhone 构建入口，并补充 bundle identifier、平台、版本号和 ARM64 校验。当前主机没有 Xcode，iOS IPA 交由 macOS runner 验收。 | 本地静态检查、Web/桌面构建、服务端 Go 测试、Rust 测试和移动入口回归均通过。GitHub Actions run `46427539796` 全部成功。 | `codex/chore-release-v018-20261130` · `d064e3a` | [WeNote v0.1.8 Release](https://github.com/invokerw/we-note/releases/tag/v0.1.8) |

## 独立服务端

本任务不启动本地独立服务端。正式发布工作流构建并验收双架构 Docker 镜像。

| 项目 | 内容 |
| --- | --- |
| 镜像引用 | `ghcr.io/invokerw/we-note:v0.1.8` |
| 架构 | `linux/amd64`、`linux/arm64` |
| 启动检查 | `bash scripts/check-release-web.sh http://127.0.0.1:8080` |
| 服务地址 | GitHub Actions 运行期间的本地容器 `127.0.0.1:8080` |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | GitHub Actions `Release` 工作流，标签 `v0.1.8`，run `46427539796` |
| 启动或安装命令 | 从 GitHub Release 下载对应平台资产。iPhone IPA 需要 Apple 签名后安装 |
| 产物路径 | `WeNote-v0.1.8-windows-x64.exe`、`WeNote-v0.1.8-macos-universal.dmg`、`WeNote-v0.1.8-linux-x64.deb`、`WeNote-v0.1.8-android-arm64.apk`、`WeNote-v0.1.8-ios-iphone-unsigned.ipa` |
| 使用的服务端地址 | `ghcr.io/invokerw/we-note:v0.1.8` |
| 已验证功能 | 五个平台客户端构建和工件收集通过，服务端 `linux/amd64` 与 `linux/arm64` 启动检查通过 |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| 2026-11-30 | `IN_PROGRESS` | 已从 `main@6f6f6c7` 创建任务 worktree，用户要求开始发布 | 补齐 iPhone Release 资产并执行全平台发布 |
| 2026-11-30 | `DELIVERED` | `v0.1.8` Release 已创建，GitHub Actions run `46427539796` 的客户端、服务端和发布 job 全部成功 | 用户确认后将任务分支合入本地 `main` |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
|  | 待验收 |  |  |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | 待填写 |
| 合并后验证 | 待填写 |
| worktree 清理时间 | 待填写 |
| 分支清理时间 | 待填写 |
