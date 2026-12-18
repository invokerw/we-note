# WeNote v1.12.2 正式发布

> 推送并发布吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261218-release-v1122` / `chore` / 2026-12-18 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@23ec5c5be3267331a2899dd620d7b02e8a236829` |
| 分支 / worktree | `codex/chore-release-v1122-20261218` / `/Users/weifei/.codex/worktrees/release-v1122/we-note` |
| 影响端 | macOS，随版本重建 Windows、Linux、Android、iOS、网页和服务镜像 |
| 独立验收服务 | 端口 `18989`，数据在 `services/api/data/`，日志在 `dist/local/` |

## 范围与验收条件

从上一正式版 `v1.12.1@59bec31` 到本轮主线，产品变动仅包含[已验收的程序坞图标尺寸修复](FIX-20261218-macos-dock-size.md)。依照[发布与升级规范](../发布与升级.md)递增修订号。推送至 GitHub，发布到 GitHub Releases 和 GHCR。生产站点和用户数据保持原状。

- [ ] 推送已验收的主线，复核远端分支和正式标签。
- [x] 检查各端版本与说明，验证 Mac 图标、核心测试、旧版数据升级与恢复、最低版本提示。
- [ ] 从受测提交发布，核对五平台安装包、签名、更新清单、双架构镜像和托管测试。
- [ ] 提供下载地址及独立验收入口，保留可登录的验收环境。

## 兼容性与回滚

沿用原有应用图标偏好。Mac 启动时自动修正能识别的旧版满幅图标，保留用户自行设置的其他访达图标。服务端仅更新声明版本，无存储、协议、插件、导入导出、配置或笔记格式变化。无需迁移。最低版本仍为 `1.1.0`，缺少版本或过旧时检查 426、`CLIENT_UPGRADE_REQUIRED` 及升级入口。先保存并同步，再覆盖安装 Mac 客户端，检查启动、切换、退出与恢复默认。回退前先恢复默认图标、保全增量，再安装 v1.12.1。若需撤回更新，恢复上版更新入口，修订另发新版本。

自托管站点按需升级。暂停写入并备份数据库、附件、`settings.key` 和部署配置，用隔离副本演练旧会话、原有笔记和图片访问、保存与重启。需回滚时先备份新增数据，在副本用上版镜像和升级前备份演练恢复并核对增量。

## 执行记录

- 2026-12-18 `PLANNED`。`gh release list`、`git ls-remote origin`、`git diff --check origin/main..main`、`git worktree add` 均退出 0。远端 `main@608f3f1`，最新正式版 `v1.12.1`，本次标签和分支未占用，端口 18989 空闲。已从干净主线创建并关联任务工作区。
- 2026-12-18 `IN_PROGRESS`。在 Apple 芯片 Mac 上先用 `python3 dist/release-check/versions.py` 检查旧版本，再执行 Rust、Go、网页回归及 `./scripts/local.py start --port 18989`。在升级和回滚演练、自审通过后推送发布分支及附注标签，跟进 GitHub Actions 并下载验证正式产物。
- `git push origin 23ec5c5be3267331a2899dd620d7b02e8a236829:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端主线快进 4 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 取得的公开密钥与 v1.12.1 的 `cmp` 一致。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 和同参数的 `apps/web` 安装均退出 0。

### 版本与本机回归

- `python3 dist/release-check/versions.py` 首次退出 1，12 处仍为 `1.12.1`。统一版本后退出 0，均为 `1.12.2`，最低版本不变。`cargo metadata --offline --locked --no-deps --format-version=1` 退出 0。
- `source dist/release-check/env.sh` 后 `./scripts/local.py start --port 18989`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18989/healthz`、`npm run build:desktop --prefix apps/web` 均退出 0。前端构建保留原有分包大小提示。服务只监听本机，PID `74182`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。最低版本为 `1.1.0`，升级地址指向本次正式版。
- `cargo test --offline --locked -p wenote-desktop --lib` 首轮在桌面前端输出前启动，Tauri 找不到 `apps/client/dist`，外层脚本退出 1。构建后重跑原命令退出 0，14 项通过，原有公网测试按配置忽略。八款图标的尺寸、旧版迁移、保护用户图标、重启和恢复默认通过。`cargo test --offline --locked -p wenote-sync` 退出 0，29 项通过，依赖独立服务的用例另计。
- `go test ./...`（`services/api`）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）均退出 0。用 `node` 运行 `apps/web/tests/` 下 `desktop-updater.mjs`、`macos-local-test.mjs`、`android-entry.mjs` 和 `ios-entry.mjs` 均退出 0，验证更新、Mac 本地隔离、应用图标及移动端入口。
- `bash scripts/check-release-web.sh http://127.0.0.1:18989`、`python3 tests/release/check-login.py http://127.0.0.1:18989 1.12.2`、`WENOTE_TEST_ORIGIN=http://localhost:18989 node apps/web/tests/client-upgrade.mjs` 退出 0。`dist/release-check/` 下以 Python 运行 `seed.py`、`policy.py`、`additional.py`，以 Node 运行 `browser.mjs` 均退出 0。覆盖网页设置、登录、样例笔记和外观。未传版本与 `1.0.9` 收到 426，`1.1.0` 和 `1.12.1` 收到更新推荐，当前版及更高版本无推荐。验收库 SQLite 完整性检查为 `ok`，未发现外键问题。
- 清除验收实例的环境变量后，`python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py` 退出 0。以 v1.12.1 归档程序在临时目录创建旧会话、笔记、图片和备份。升级保留内容，低版本写入被拒绝，正常修改和日记设置跨重启保留，旧版直接读取与从快照恢复均通过。MCP 浏览器和跨库同步验证通过。
- `npm exec -- tauri icon src-tauri/icons/icon.png --output "$QA/release-icons"`（`apps/client`）、`python3 dist/release-check/package-icons.py --reference`、`git diff --check` 退出 0。自审全部版本差异和[发布说明](../releases/v1.12.2.md)，锁文件仅调整两个本地包，服务只升级默认版本，未改依赖、协议、数据格式、原生实现或测试。开发及发布验证脚本和数据保留在忽略目录 `dist/`，未写入交付包。
