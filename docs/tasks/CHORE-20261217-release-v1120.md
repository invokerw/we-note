# WeNote v1.12.0 正式发布

> 推送并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261217-release-v1120` / `chore` / 2026-12-17 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@013738064dfb39ffc19f98e8b0141f2cae470112` |
| 分支 / worktree | `codex/chore-release-v1120-20261217` / `/Users/weifei/.codex/worktrees/release-v1120/we-note` |
| 影响端 | Web、服务镜像、macOS、Windows、Linux、Android、iOS |
| 独立实例 | 任务目录 `dist/local/`，本机端口 `18985`，独立数据目录 `services/api/data/` |

## 发布范围和验收条件

从 GitHub 最新正式版 `v1.11.0@90d3c18` 到当前主线新增[八款可选图标](CHORE-20261217-app-icon.md)，已验收。按[版本规范](../发布与升级.md)递增次版本，默认小彩书，应用名 WeNote。发布到 GitHub 和 GHCR，站点管理员自行安排生产升级。

- [ ] 推送已验收的主线，确认远端提交与发布标签。
- [ ] 统一版本、编写发布说明，验证服务、网页、图标选择、更新及升级回滚。
- [ ] 从受测提交创建附注标签，核对正式 Release、五平台安装包、更新清单和签名、双架构服务镜像及工作流。
- [ ] 交付发布地址、产物和本地验收入口，保留任务分支及独立环境。

## 兼容性与回滚

本机图标选择独立于账号、同步协议、备份格式与服务器数据，不需要数据迁移。默认最低版本 `1.1.0` 不变，缺少版本和低于门槛的请求应返回 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。覆盖安装前保存草稿并完成同步，确认旧笔记库可访问。若 iOS 提示重新定位，先确认原库位置。自托管升级前暂停写入，备份数据库、附件、`settings.key` 和配置，在副本演练从上一版升级、重启、旧会话与笔记读写。回滚时先保存增量数据，使用上版镜像与升级前备份副本恢复并比对，客户端可先恢复默认图标再安装上版。若需撤回更新，恢复上一版更新入口并发布更高版本号修复。

## 执行记录

- 2026-12-17 `PLANNED`，确认远端 `main@f76fb3a`、最新正式版本 `v1.11.0` 与空闲端口。从干净的本地 `main` 创建任务工作区，`git diff --check origin/main..main` 通过。
- 2026-12-17 `IN_PROGRESS`，计划运行 12 处版本校验、独立服务与前端构建、Go、Rust 和浏览器测试、前一版升级回滚，以及标签发布后的产物校验。
- `python3 dist/release-check/versions.py` 首轮退出 1，12 处均为 `1.11.0`。`git push origin 013738064dfb39ffc19f98e8b0141f2cae470112:refs/heads/main` 与 `git ls-remote --heads origin refs/heads/main` 退出 0，主线快进 13 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 与上一版更新公钥 `cmp` 通过。Web 和客户端的 `npm ci --prefer-offline --no-audit --no-fund` 均退出 0。

### 发布前自审与验证

以下命令均在任务分支执行，退出 0。

- 复核完整版本差异及[发布说明](../releases/v1.12.0.md)。`python3 dist/release-check/versions.py` 复测 12 处均为 `1.12.0`。`git diff --exit-code v1.11.0 -- services/api ':!services/api/cmd/wenote-api/main.go'` 确认服务端除版本入口外无变化，入口只改版本默认值。`git diff --check` 通过。
- `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.12.0 ./scripts/local.py start --port 18985`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18985/healthz` 和 `npm run build:desktop --prefix apps/web`。Web 和安装版前端分别位于 `apps/web/dist/` 与 `apps/client/dist/`，构建仍有分包大小提示。
- `go test ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync`（29 项）、`cargo test --offline --locked -p wenote-desktop --lib`（10 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）和 `node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）。依赖外部服务的 Rust 用例另行演练。
- `bash scripts/check-release-web.sh http://127.0.0.1:18985`、`python3 tests/release/check-login.py http://127.0.0.1:18985 1.12.0`、`WENOTE_TEST_ORIGIN=http://localhost:18985 node apps/web/tests/client-upgrade.mjs`，以及 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-updater.mjs`。覆盖模拟原生接口的八款图标选择、失败恢复、恢复默认、登录、旧页面提示、升级下载与 426 处理。
- `source dist/release-check/env.sh` 后将版本环境变量留给验收实例，使用临时数据分别运行 `python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py`。从 `v1.11.0` 升级后继续使用原会话，验证拒绝低版写入、支持版本修改、重启持久化、MCP、原笔记 Markdown、图片字节、日记设置及旧版恢复备份。`python3 dist/release-check/seed.py` 已验证专用账号登录和示例笔记读取，凭据仅保存在本机。
