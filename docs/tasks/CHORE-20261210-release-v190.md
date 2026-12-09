# WeNote v1.9.0 发布

> push并打个新的release吧

任务 `CHORE-20261210-release-v190` 于 2026-12-10 登记，类型 `chore`，状态 `IN_PROGRESS`。从 `main@47976d3` 创建 `codex/chore-release-v190-20261210`，在本仓库 `.worktrees/release-v190` 独立构建和验收。登记时 `origin/main` 为 `56d16a8`，公开正式版 `v1.8.0` 为 `f904ad6`。

## 验收条件

- [ ] 推送已验收的 `main`，从发布分支的受测提交创建附注标签 `v1.9.0`。
- [x] 统一服务器、Web、Rust、Tauri、iOS 和镜像的默认版本，并完成升级清单。
- [x] 从 `v1.8.0` 创建测试数据，在候选版复查旧会话、正文、客户端门槛、写入和重启。运行服务端、同步核心、前端及发布回归。
- [ ] 验证 GitHub 正式版、五个平台的安装包、桌面更新签名和双架构服务镜像。保留任务分支和独立验收服务。

## 升级计划

用户变更见[笔记库与本机副本](FEAT-20261209-client-create-vault.md)、[切库加载](FEAT-20261209-vault-switch-loading.md)、[多库 MCP](FEAT-20261209-mcp-cross-vault.md)、[模板目录与同步](FEAT-20261209-template-directory-picker.md)和[源码选区](FIX-20261209-source-selection.md)。[Windows 冷启动回归](FIX-20261209-windows-acceptance.md)随主线推送。

以 `v1.8.0` 的 SQLite、对象和原配置为基线。停写并备份数据卷、外部对象存储和部署配置，先替换服务镜像。启动时补建日记设置、库清理和 MCP 授权及操作记录。确认旧账号、笔记和附件可读，再更新客户端。镜像默认最低版本为 `1.1.0`。回滚前停写并留存升级后快照，记录未完成的跨库任务与待清理对象，用 `v1.8.0` 和升级前备份副本恢复。针对仅在本机的笔记先导出后再清理。

## 状态记录

- 2026-12-10 `PLANNED`。登记 `main` 的 45 个待推送提交及正式发布范围。候选服务使用发布 worktree 的独立端口、数据和日志。先运行版本断言，再更新版本并使用 `scripts/local.py`、`tests/release/` 和项目回归命令验证。
- 2026-12-10 `IN_PROGRESS`。`git push origin 47976d32edf83bb0f6d30bb25714ff3272f5899f:refs/heads/main` 退出 0，远端主线从 `56d16a8` 快进到 `47976d3`。版本断言 `python3.12 dist/release-check/versions.py` 在改动前退出 1，11 处版本均为 `1.7.1`。

## 候选验证

| 命令 | 结果 |
| --- | --- |
| `python3.12 dist/release-check/versions.py`、`cargo metadata --offline --locked --no-deps --format-version 1` | 退出 0。11 处运行时、工程与锁文件版本均为 `1.9.0`，两个 Rust 包版本一致。 |
| `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.9.0 ./scripts/local.py start --port 18890`、`npm run build:desktop --prefix apps/web` | 退出 0。网页与安装版前端均从本工作树通过类型检查和生产构建。 |
| `go test -mod=readonly ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync` | 退出 0。Go 全套与 Rust 同步核心通过。跨库实际联网用例另见下方演练。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`）、`node --test tests/release/desktop-updater.mjs`、`python3 tests/release/check-web.py` | 退出 0。81 项 Web 单测、桌面更新清单签名回归与 8 项启动探针通过。 |
| `bash scripts/check-release-web.sh http://127.0.0.1:18890`、`python3 tests/release/check-login.py http://127.0.0.1:18890 1.9.0` | 退出 0。网页、健康探针、支持版本和 HTTP 426 的升级地址均正确。 |
| `python3 tests/release/client-upgrade.py dist/release-check/wenote-api-v180 dist/local/wenote-api` | 退出 0。旧二进制从 `git archive v1.8.0 services/api` 编译。使用相同临时数据库及 Blob 时，旧会话和正文可读，低版本写入被拒，支持版本的修改在重启后保留。 |
| `python3.12 dist/release-check/upgrade-resources.py` | 退出 0。v1.8.0 保存 Markdown 和 PNG，候选版读取原引用和图片字节、写入日记设置，重启后内容一致。v1.8.0 从停机备份恢复并读回原件。在同一升级实例运行 `node apps/web/tests/account-mcp.mjs` 和 `cargo test --offline --locked -p wenote-sync --test mcp_cross_vault -- --ignored` 均通过。 |

## 本机验收入口

服务在 `http://localhost:18890` 运行，PID `31168`，数据在 `services/api/data/`，日志在 `dist/local/server.log`。普通账号 `release-v190@example.invalid` 已从 Chrome 登录[工作笔记](http://localhost:18890/?vault=3j05m08n)，在「笔记库管理」看到工作和旅行两个库，并打开「MCP 连接」的新建入口。密码随交付消息提供。验收后可在本工作树运行 `./scripts/local.py stop`。

## 自审与端到端回归

`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，覆盖双设备同步、切库失败恢复、日记设置与模板、笔记内查找、附件读写、分享、回收站和恢复。自审核对 11 处版本、默认客户端门槛、三个平台桌面安装格式、手机签名方式和前一版数据恢复步骤。`git diff --check` 退出 0。
