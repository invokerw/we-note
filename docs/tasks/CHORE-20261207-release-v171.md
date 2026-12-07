# WeNote v1.7.1 发布

> push并打个新的release吧

2026-12-07 从本地 `main@61ff36a` 登记为 `IN_PROGRESS`。本任务类型为 `chore`，影响 server、web、desktop、Android 和 iOS。验收分支为 `codex/chore-release-v171-20261207`，worktree 为 `/Users/weifei/code/we-note/.worktrees/release-v171`。

## 发布范围与验收条件

上一正式版本为 `v1.7.0`，标签提交为 `e46469c`。本次发布收录 v1.7.0 之后已验收并合入本地 `main` 的两个修复任务，使用新标签 `v1.7.1`。

- [x] 发布静态版本元数据统一为 `1.7.1`，Web、客户端、API 默认版本、服务镜像和 Apple 工程版本一致。
- [x] 发布说明列出升级前备份、镜像替换、健康检查、最低客户端版本和回滚入口。
- [x] 从 v1.7.0 的旧数据、配置和客户端门槛完成 Go、Rust、Web 和发布配置回归。
- [ ] 创建附注标签 `v1.7.1`，推送 `main` 与标签到 `invokerw/we-note`，触发五平台客户端、双架构服务镜像和 GitHub Release 工作流。
- [ ] 发布作业成功后核对 GitHub Release 状态、全部客户端附件、`latest.json`、更新签名、服务镜像架构和标签提交。

本次发布包含以下已验收任务。

- `BUGFIX-20261207-wikilink-picker-keyboard`，修复分屏 Wiki Link 的重复闭合括号和可视化候选列表的方向键选择。
- `FIX-20261207-markdown-mode-ui`，修复 Markdown 标题栏模式按钮显示错误图标。

## 兼容性、升级与回滚

以 `v1.7.0` 的 SQLite、Blob、`settings.key`、Markdown 文件、附件引用、同步状态和客户端配置为兼容基线。两个修复只改变客户端补全范围、候选键盘交互和标题栏图标，不改变服务端 API、数据库结构、存储目录、正文格式或同步协议。已有数据可以直接启动并读取，默认最低客户端版本继续为 `1.1.0`，无需提高版本门槛。

升级前暂停写入，备份部署目录中的 `wenote-data` 数据卷、外部对象存储、部署配置和 `settings.key`。将 `.env` 中的 `WENOTE_VERSION` 设为 `v1.7.1`，运行 `docker compose pull` 和 `docker compose up -d`。检查 `/healthz`，用已有账号读取笔记和附件，验证分屏与可视化 Wiki Link 选择、模式图标、保存和重启复查。网页用户刷新页面，桌面、Android 和 iOS 用户安装对应的 `v1.7.1` 包。

回滚时暂停写入并保存升级后的数据，用 `v1.7.0` 镜像、原部署配置和升级前备份启动。此次没有数据迁移，回滚后的服务可以继续读取原有数据。若出现客户端问题，先恢复对应客户端再复查同步结果。

## 发布验证记录

候选版本从本任务 worktree 构建，发布工作流负责正式标签下的五平台安装包、双架构服务镜像、更新清单和公开 Release。

| 命令或操作 | 退出状态 | 结果 |
| --- | --- | --- |
| `npm ci --prefix apps/web` | 0 | 按 lockfile 安装 Web 依赖，生产构建和单测入口可用。 |
| `cargo metadata --offline --locked --no-deps --format-version 1` | 0 | `wenote-sync` 和 `wenote-desktop` 元数据均为 `1.7.1`。 |
| `GOCACHE=/tmp/wenote-v171-go-cache go test -mod=readonly ./...`（`services/api`） | 0 | 服务端全部包通过。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 0 | 67 项 Web 单元测试通过。 |
| `node --test tests/wikilink-completion.test.mjs`（`apps/web`） | 0 | 7 项 Wiki Link 补全回归通过。 |
| `npm run build --prefix apps/web` | 0 | Web TypeScript 检查和生产构建通过。 |
| `npm run build:desktop --prefix apps/web` | 0 | 桌面模式 Web TypeScript 检查和生产构建通过。 |
| `node --test tests/release/desktop-updater.mjs`、`python3 tests/release/check-web.py` | 0 | 桌面更新清单检查和发布配置 8 项检查通过。 |
| `node apps/web/tests/native-editors.mjs` | 0 | Chrome 真实页面验证 Markdown 模式、Wiki Link 补全、原生导图保存与重开和 JSON 分发通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18771 node apps/web/tests/phase2.mjs` | 0 | 阶段二浏览器验收通过，包含富 Markdown、字节保持编辑、标题跳转、链接、搜索、剪贴板、资源预览和离线 ZIP。 |
| `WENOTE_SERVER_VERSION=1.7.1 WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.7.1 ./scripts/local.py start --port 18771` | 0 | release worktree 独立服务启动，PID `35315`，数据目录 `services/api/data/`，日志 `dist/local/server.log`。 |
| `curl -fsS http://localhost:18771/healthz`、`bash scripts/check-release-web.sh http://localhost:18771`、`python3 tests/release/check-login.py http://localhost:18771 1.7.1` | 0 | 健康检查返回 `{"status":"ok"}`，发布网页探针返回 `true`，版本门槛和升级入口检查通过。 |
| `./scripts/local.py stop`、端口复查 | 0 | 服务已停止，18771 端口已关闭。 |
| `git diff --check` | 0 | 发布分支差异没有空白错误。 |

首次直接运行 Go 测试时，默认 Go 缓存目录不可写，改用 `/tmp/wenote-v171-go-cache` 后通过。Web 单测首次因 worktree 尚未安装依赖而失败，执行 `npm ci --prefix apps/web` 后通过。并发度为 2 时测试会提示固定端口 `24678` 被占用，改用仓库既有的 `--test-concurrency=1` 后 67 项无失败通过。Chrome 首次启动被沙箱终止，使用本机权限重跑同一测试后通过。

## 自审结论

复查完整差异后，版本号只更新运行时元数据和发布文档。`Cargo.lock` 仅同步两个工作区包的版本，保留第三方 `xattr` 的 `1.7.0` 版本。服务端存储、同步、数据库迁移和客户端协议没有代码差异。发布说明覆盖 v1.7.0 数据兼容、默认最低客户端版本、备份、健康检查和回滚路径。`git diff --check` 通过，未发现需要进一步调整的发布范围或重复改动。

## 发布执行

完成候选版本自审和本地验证后，在任务分支提交版本元数据、发布说明、任务记录和账本更新。随后将任务分支快进合入本地 `main`，以 `git push --atomic origin main refs/tags/v1.7.1` 推送主线和附注标签，等待 Release 工作流完成。

## 发布后核对

公开 Release 后补录以下真实结果。

- GitHub Release 为公开状态并列为 Latest，标签提交与发布候选一致。
- macOS 通用 DMG、通用 `.app.tar.gz` 及签名、Windows x64 NSIS 安装包及签名、Linux x64 DEB、Android ARM64 APK 和 iPhone ARM64 IPA 均可下载。
- `latest.json` 中的版本、下载地址、SHA-256 和更新签名与附件一致。
- `ghcr.io/invokerw/we-note:v1.7.1` 包含 `linux/amd64` 和 `linux/arm64`，镜像启动、健康检查、登录和已有笔记读取通过。
- 发布说明中的升级步骤、最低支持版本、回滚入口和修复入口与实际发布内容一致。

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| `2026-12-07` | `IN_PROGRESS` | 已登记发布任务，固定 release worktree、版本范围和验收条件 | 完成版本准备、发布级验证和公开 Release |
