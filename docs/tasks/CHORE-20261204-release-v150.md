# WeNote v1.5.0 发布

> push 并打一个新的release包吧

2026-12-04 在 `main@9655303a7fc9956d90ca1c5fcec66a3fc3390bb1` 登记 `IN_PROGRESS`。类型 `chore`，影响 server、web、desktop、Android 和 iOS。验收分支 `codex/chore-release-v150-20261204`，worktree `/Users/weifei/code/we-note/.worktrees/release-v150`。

## 发布范围与验收条件

上一正式版本为 `v1.4.0`。本次纳入 `v1.4.0` 之后已经在本地 `main` 验收并合入的任务。

- [x] 发布静态版本元数据统一为 `1.5.0`，Web、客户端、API 默认版本、服务镜像和 Apple 工程版本一致。
- [x] 从 `v1.4.0` 的旧数据、配置和客户端门槛开始完成 Go、Rust、Web 和发布配置回归。
- [x] 发布说明列出升级前备份、镜像替换、健康检查、最低客户端版本、回滚入口和新功能入口。
- [x] 创建附注标签 `v1.5.0`，推送 `main` 与标签到 `invokerw/we-note`，触发五平台客户端、双架构服务镜像和 GitHub Release 工作流。
- [x] 发布作业成功后核对 GitHub Release 状态、全部客户端附件、`latest.json`、更新签名、服务镜像架构和标签提交。

本次发布包含以下已验收任务。

- `FEAT-20261204-note-find`，笔记内查找和「查找全部」原位高亮。
- `FIX-20261204-save-during-sync`，同步期间本地保存以及保存后的后台同步。
- `FEAT-20261204-macos-test-session`，独立的 macOS 本地测试包环境。
- `FIX-20261204-crepe-list-baseline`，可视化编辑有序列表编号对齐正文首行。
- `FIX-20261204-share-entrypoints`，恢复单篇分享、文件菜单和我的分享入口。
- `FEAT-20261204-unsaved-close`，关闭网页或桌面客户端时提醒未保存编辑。
- `FIX-20261204-conflict-update-ui`，统一同步冲突与客户端更新设置的界面。
- `FIX-20261204-sidebar-overflow`，修复紧凑窗口侧栏横向溢出。
- `FIX-20261204-save-notice-timeout`，保存成功提示在约三秒后自动关闭。

## 兼容性、升级与回滚

以正式版 `v1.4.0` 的 SQLite、Blob、`settings.key`、笔记正文、附件引用、阅读保护、分享快照、同步状态和客户端配置为兼容基线。`v1.5.0` 的服务端没有数据库结构、存储目录或同步协议迁移，服务端代码变化只包括默认版本元数据。已有数据可以直接启动并读取，客户端本地保存协调和界面状态沿用既有文件格式。默认最低客户端版本继续为 `1.1.0`，无需提高版本门槛。

升级前暂停写入，备份部署目录中的 `wenote-data` 数据卷、外部对象存储、部署配置和 `settings.key`。将 `.env` 中的 `WENOTE_VERSION` 设为 `v1.5.0`，运行 `docker compose pull` 和 `docker compose up -d`。检查 `/healthz`，用已有账号读取笔记、附件、阅读保护、分享链接并保存一处修改，再重启容器复查。网页用户刷新页面，桌面、Android 和 iOS 用户安装对应的 `v1.5.0` 包。低于 `1.1.0` 的客户端继续按现有 HTTP 426 流程提示升级。

回滚时暂停写入并保存升级后的数据，用 `v1.4.0` 镜像、原部署配置和升级前备份启动。此次没有数据迁移，回滚后的服务可继续读取原有数据。升级后新增的本地同步运行状态和界面设置不改变服务器数据格式，若出现客户端问题，先恢复对应客户端再复查同步结果。

## 发布验证记录

候选版本从本任务 worktree 构建，发布工作流负责正式标签下的五平台安装包、双架构服务镜像、更新清单和公开 Release。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `git diff --check` | 0 | 发布分支差异没有空白错误。 |
| `cargo metadata --offline --locked --no-deps --format-version 1` | 0 | `wenote-sync` 和 `wenote-desktop` 元数据均为 `1.5.0`。 |
| `go test -mod=readonly ./...`（`services/api`） | 0 | 服务端全部包通过。 |
| `cargo test --offline --locked --workspace --lib` | 0 | 桌面 8 项通过、同步核心 15 项通过，1 项既有公网测试忽略。 |
| `cargo test --offline --locked -p wenote-sync --test save_during_sync` | 0 | 保存与拉取、上传并发回归 3 项通过。 |
| `npm ci --prefix apps/web`、`npm ci --prefix apps/client` | 0 | 两个客户端依赖按 lockfile 安装完成。npm 安装输出报告 8 个已有审计项。 |
| `npm run build --prefix apps/web` | 0 | Web 生产构建通过。 |
| `npm run build:desktop --prefix apps/web` | 0 | 桌面前端生产构建通过。 |
| `node --test --test-concurrency=2 tests/*.test.mjs`（`apps/web`） | 0 | 51 项 Web 单测通过。 |
| `node --test tests/release/desktop-updater.mjs` | 0 | 桌面更新清单验证通过。 |
| `python3 tests/release/check-web.py` | 0 | 发布镜像启动探针 8 项通过。 |
| `CARGO_NET_OFFLINE=true npm run macos:test --prefix apps/client` | 0 | 从发布 worktree 构建 macOS Apple Silicon 调试包，`codesign --verify --deep --strict` 通过，Info.plist 版本为 `1.5.0`。 |
| `git diff --exit-code v1.4.0 -- services/api/internal/sqlite services/api/internal/store` | 0 | 数据库和存储实现没有新增迁移，已有数据路径沿用上一版。 |

首次在受限沙箱运行 `check-web.py`、Go 测试、Rust 并发回归和 Web 单测时分别遇到临时端口、系统缓存、临时目录和工作目录限制，按相同命令在授权本机环境重跑后均通过。完整 Web 单测按仓库要求从 `apps/web` 目录执行。

## 验收与发布

2026-12-04 用户确认「验收通过并发布」。本地 `main` 快进至验收提交 `55efcc432071b04d19e10d08e2444882691eb148`，主线和附注标签 `v1.5.0` 已推送。已从远端核对标签解析出的提交。

北京时间 19:27，GitHub 公开正式版 `v1.5.0` 并将其列为 Latest。五个平台构建、双架构镜像和发布作业共七项，全部通过。[发布构建](https://github.com/invokerw/we-note/actions/runs/47321192203) · [安装包和升级说明](https://github.com/invokerw/we-note/releases/tag/v1.5.0)

## 发布后核对

- 从公开 Release 下载全部 9 个附件，逐个核对文件大小和 GitHub 提供的 SHA-256。核对 macOS 通用应用的两种架构和 DMG 完整性、Windows 安装包、Linux amd64 DEB、Android ARM64 APK、iPhone ARM64 IPA。Android 包的签名证书与 v1.4.0 相同，iPhone 包需自行签名。[本机正式包](../../dist/v1.5.0/)
- 用正式公钥验证 macOS 和 Windows 更新包签名及受信版本。`latest.json` 的三个平台入口、签名、版本和说明与附件一致，匿名稳定入口返回相同字节，清单 SHA-256 为 `a51deb272f802ee4ec6db26c29fb28dab79f21276918f7cb32cb25224406d885`。Windows、Intel Mac 和 Apple 芯片 Mac 的更新安装验收通过。[更新安装验收](https://github.com/invokerw/we-note/actions/runs/47321192816)
- 公开镜像 `ghcr.io/invokerw/we-note:v1.5.0` 索引摘要为 `sha256:ee4522e094fd2b6b5e4957f180866982b06eed0ec0281e41e357356f16663820`。`linux/amd64` 和 `linux/arm64` 的源码提交均为 `55efcc4`，服务版本均为 `1.5.0`。CI 分别启动两种架构，检查 Web、健康端点、最低客户端 `1.1.0` 和 HTTP 426 升级入口。
- 从 `v1.4.0` 标签编译旧服务，用 `tests/release/client-upgrade.py` 对两个版本的二进制执行升级演练。旧账号和会话可读回原笔记，低于门槛的写入被拒绝，支持版本的修改在服务重启后仍可读回。
- 同一发布提交在 `main` 上的 Windows、macOS 和 Ubuntu 桌面与 Web 验收全部通过。标签上的独立验收中，macOS 和 Ubuntu 通过，Windows 三次运行分别失败在批量移动提示、GM 测试服务启动、手机搜索过滤断言。第三次在搜索「路线」后检查「目标.md」时仍找到 1 项。本机用正式标签运行 `WENOTE_API=dist/release-check/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs --browser` 全程通过。标签 Windows 作业最终状态为失败。[标签验收](https://github.com/invokerw/we-note/actions/runs/47321191918) · [同一提交的主线验收](https://github.com/invokerw/we-note/actions/runs/47321192817)

2026-12-04 19:52（北京时间）已核实 `55efcc4` 合入 `main`，临时测试服务退出，正式包保存在主工作区 `dist/v1.5.0/`。已删除本次验收 worktree 和本地任务分支，账本归档为 `MERGED`。
