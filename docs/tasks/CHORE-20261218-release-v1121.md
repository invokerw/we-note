# WeNote v1.12.1 正式发布

> 推送并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261218-release-v1121` / `chore` / 2026-12-18 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@5660eefaedd0407ad50e28b2f7e14a7645a435d8` |
| 分支 / worktree | `codex/chore-release-v1121-20261218` / `/Users/weifei/.codex/worktrees/release-v1121/we-note` |
| 影响端 | macOS、Windows，随版本重建 Linux、Android、iOS、网页和服务镜像 |
| 独立验收服务 | 端口 `18987`，日志在 `dist/local/`，数据在 `services/api/data/` |

## 范围与验收条件

从上一正式版 `v1.12.0@1927ee8` 至主线只有[已验收的桌面图标修复](FIX-20261217-desktop-icons.md)及文档。按[发布规范](../发布与升级.md)递增修订号。发布到 GitHub Releases 和 GHCR，不操作生产站点或用户数据。

- [ ] 推送已验收主线，核对远端分支和正式标签指向。
- [x] 统一版本，说明 Mac 应用权限与固定项缓存、Windows 快捷方式范围、重试和恢复默认。验证客户端、服务及上版升级回滚。
- [ ] 从受测提交发布正式版，核对五平台安装包、桌面更新签名和清单、双架构镜像及托管测试。
- [ ] 交付下载地址、本机产物、独立服务与可登录的验收入口，保留环境待确认。

## 兼容性和回滚

沿用原有图标偏好，系统同步失败会在本机保留重试标记。没有服务器存储、协议、导入导出或插件接口变更，无需数据迁移。默认最低版本仍为 `1.1.0`，验证未传版本或低于门槛时的 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和下载入口。客户端先保存草稿并同步，再覆盖安装，检查原库、退出后图标和恢复默认。回滚前先恢复默认，保存本地增量，按需重装 v1.12.0。自托管站点升级前暂停写入，备份数据库、附件、`settings.key` 和配置，使用副本演练旧会话、原笔记和图片、修改与重启。回滚时用上版镜像和升级前备份验证恢复并核对新增数据。撤回桌面更新时恢复上一版更新入口，后续修复使用更高版本号。

## 执行记录

- 2026-12-18 `PLANNED`。`gh release list`、`git ls-remote origin` 与 `git diff --check origin/main..main` 均退出 0。远端主线为 `5931aad`，上一正式版为 `v1.12.0`，本次标签未占用。已从干净的本地主线创建工作区，18987 端口空闲。
- 2026-12-18 `IN_PROGRESS`。先验证目标版本与当前版本存在差异，运行 Go、Rust、网页与桌面图标回归，在独立目录演练升级与恢复，再推送发布分支和附注标签，检查 GitHub Actions、安装包与服务镜像。
- `git push origin 5660eefaedd0407ad50e28b2f7e14a7645a435d8:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端主线快进 4 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 与上一版公钥 `cmp` 一致。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm ci --prefix apps/web --prefer-offline --no-audit --no-fund` 均退出 0。

### 版本回归与自审

- `python3 dist/release-check/versions.py` 首次退出 1，12 处为 `1.12.0`。更新项目版本后退出 0，12 处均为 `1.12.1`，最低版本 `1.1.0`。`cargo metadata --offline --locked --no-deps --format-version=1` 通过。复查[发布说明](../releases/v1.12.1.md)和全部版本差异，锁文件仅改两项本地包，保留同版本号的第三方依赖。服务端只改默认版本。
- `source dist/release-check/env.sh` 后 `./scripts/local.py start --port 18987`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18987/healthz` 及 `npm run build:desktop --prefix apps/web` 均退出 0。两个前端均有既有分包大小提示。验收实例启用最低版本 `1.1.0` 及本次发布入口，PID `49165`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。
- `go test ./...`（`services/api`）、`cargo test --offline --locked -p wenote-desktop --lib`（13 项）、`cargo test --offline --locked -p wenote-sync`（29 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）和 `node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）退出 0。Rust 中依赖网络或独立服务的用例按原配置另计。覆盖 Mac 应用图标、颜色资源、重置与重试。
- `node apps/web/tests/desktop-updater.mjs` 首次提前于安装版前端构建完成，缺少 `apps/client/dist/index.html` 退出 1。构建完成后原命令与 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` 均退出 0，覆盖模拟原生接口的图标切换、重试、重置、客户端更新和移动入口。
- `bash scripts/check-release-web.sh http://127.0.0.1:18987`、`python3 tests/release/check-login.py http://127.0.0.1:18987 1.12.1`、`WENOTE_TEST_ORIGIN=http://localhost:18987 node apps/web/tests/client-upgrade.mjs`、`python3 dist/release-check/seed.py` 和 `node dist/release-check/browser.mjs` 均退出 0，覆盖 426 提示、刷新恢复和两种宽度的账号登录、笔记直达、外观设置。
- 加载上面的环境后 `unset WENOTE_MIN_CLIENT_VERSION WENOTE_UPGRADE_URL WENOTE_TEST_ORIGIN`，再运行 `python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py`，均退出 0。使用临时数据库从 v1.12.0 升级，旧会话、Markdown 引用、图片字节和日记设置通过读写与重启检查。低版本写入被拒绝，支持版本保存生效。浏览器与 Rust MCP 测试通过，使用上版和升级前快照验证恢复成功。
