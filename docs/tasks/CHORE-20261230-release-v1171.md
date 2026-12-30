# WeNote v1.17.1 正式发布

> 推送并发布新的版本吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1171` · `chore` · 2026-12-30 |
| 状态与验收方式 | `IN_PROGRESS` · 任务分支验收 |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@92f4d167e847218c0c3370aabfdd33b7916e4b89` |
| 正式版基线 | `v1.17.0@77a43451a23f9ab6b8ee5ec313890f6be2e45d19` |
| 分支 | `codex/chore-release-v1171-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1171` |
| 独立服务 | 在本任务工作区使用 `127.0.0.1:19171`、`services/api/data/` 和 `dist/local/server.log`。 |

## 范围与验收条件

按[版本规则](../发布与升级.md)发布补丁版。汇总[标签与回收站侧栏](FIX-20261230-sidebar-headers.md)、[Vditor 正文左边缘](FIX-20261230-vditor-inset.md)和 [GitHub 发布加速](CHORE-20261230-release-speed.md)。仅推送已经合入的主线、发布分支及附注标签。排除主工作区未提交的两份设计文档，不接触生产数据、不执行生产部署。本次版本提交按流程在任务分支交付验收。

- [x] 核对上版标签、远端主线、更新公钥与版本占用，推送已验收主线。
- [ ] 版本与发布说明一致，完成升级、回滚、低版本提示、侧栏与编辑器回归验证及本机打包。
- [ ] 复核差异，推送受测提交和标签，核对 GitHub 构建、两种架构镜像和发布总耗时。
- [ ] 复核 Latest、五平台包、签名和更新清单，交付本机与线上入口。

## 兼容性与升级

搜索状态与样式变化不修改持久化设置、草稿、缓存格式、客户端数据、服务端数据库、附件引用、同步协议、插件、导入或深链。构建调度只调整执行器及镜像生成方式。无迁移。最低客户端仍为 `1.1.0`。缺少版本或低于门槛时检查 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 与升级地址。

1. 保存草稿和本机笔记，完成同步。自托管实例停写，将数据库、笔记、附件、`settings.key` 和配置备份到数据卷以外。
2. 升级至 `ghcr.io/invokerw/we-note:v1.17.1` 和配套网页，确认 `/healthz`、原账号、旧笔记、标签、搜索、附件及同步正常，再升级安装版。
3. 如需回滚，停写并另存升级后的增量，在隔离副本上用 `v1.17.0` 和原配置检查数据与备份，核对增量后还原配套版本。必要时将桌面更新指向上一份正常清单。

## 进度与验证

- 2026-12-30 `PLANNED`。`gh release list`、`gh api repos/invokerw/we-note/releases/latest` 和 `git ls-remote origin` 均退出 0。正式最新版 v1.17.0，远端 `main@11cdca3`，无同名分支或标签。`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main` 和 `git diff --exit-code 12bce69 main -- . ':(exclude)docs/**'` 均通过。`git worktree add` 退出 0。主工作区两份未提交文档已单独核对哈希。
- 2026-12-30 `IN_PROGRESS`。本机 Apple 芯片 Mac，已安装 Android Studio 和 Xcode 27.3。将在任务工作区执行版本检查、`./scripts/local.py start --port 19171`、前端和 API 测试、兼容性演练、客户端打包及 GitHub 发布验证。

### 主线与版本准备

- `git push origin 92f4d167e847218c0c3370aabfdd33b7916e4b89:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 退出 0。远端主线从 `11cdca3` 快进到 `92f4d16`。[主线桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52697014593)在两种 Mac 和 Windows 上均通过。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 和 `cmp` 退出 0，更新公钥与 v1.17.0 一致。GHCR 只读预检确认上版镜像返回 200，新标签返回 404。
- `python3 dist/release-check/versions.py` 在修改前退出 1，12 项均为 1.17.0。统一各端版本、锁文件中两项本仓库包、README 和[发布说明](../releases/v1.17.1.md)后复跑退出 0。`cargo metadata --locked --offline --no-deps --format-version=1` 和 `git diff --check` 退出 0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 和同参数的 `apps/web` 安装、在客户端执行 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 均退出 0。加载 `dist/release-check/env.sh` 后，`./scripts/local.py start --port 19171`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19171/healthz` 与 `npm run build:desktop --prefix apps/web` 退出 0。服务 PID `63947`，网页 `apps/web/dist`，API `dist/local/wenote-api`。验收通过后使用 `./scripts/local.py stop`。

### 兼容性和本机验证

- `git archive v1.17.0 services/api` 和在隔离目录运行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api` 退出 0。`bash dist/release-check/compat.sh` 退出 0，包含 `tests/release/client-upgrade.py`、`upgrade-mcp.py`、`upgrade-resources.py`。用上版临时数据核对旧会话、正文、附件字节、标签、搜索索引、分享与下载、MCP 读写权限和日记设置，完成升级、写入、重启、回滚和原备份恢复，SQLite 完整性及外键正常。
- `bash scripts/check-release-web.sh http://127.0.0.1:19171`、`python3 tests/release/check-login.py http://127.0.0.1:19171 1.17.1`、`python3 dist/release-check/policy.py`、`WENOTE_TEST_ORIGIN=http://localhost:19171 node apps/web/tests/client-upgrade.mjs` 均退出 0。缺版本或 1.0.9 得到 426 及升级入口，1.1.0、1.17.0 可用且推荐 1.17.1，1.17.1 和 1.17.2 无升级提示。旧网页可刷新恢复。
- `bash dist/release-check/tests.sh` 退出 0。`go test -count=1 ./...`、121 项前端单测、`python3 tests/release/check-web.py` 8 项、`node --test tests/release/workflows.mjs tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 11 项、`node apps/web/tests/desktop-updater.mjs` 均通过。`cargo test --locked --offline --workspace --lib` 30 项通过、1 项按原配置忽略。
- `node dist/release-check/accept.mjs --create` 退出 0。Chrome 使用普通账号 `release-v1171@example.invalid` 登录并打开[验收笔记](http://127.0.0.1:19171/?vault=p729mr6m&note=file_5e8396dc66195951482410553aac53c5)，核对标签筛选、笔记搜索与清空返回、回收站顶部、编辑和预览的标题及正文左边距（1512 px 窗口下均为 44 px），以及 390 px 深色手机布局。密码单独交付。无需 GM。
- 在 `apps/client` 执行 `npm exec -- tauri build --ci --debug --bundles app`，配置独立标识 `com.wenote.desktop.localtest.v1171`、端口 19171 和 `--locked`，`codesign --verify --deep --strict` 及 `PlistBuddy` 退出 0。启动命令为 `open 'target/debug/bundle/macos/WeNote 1.17.1 Preview.app'`。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 首次退出 1，在 `journal-templates.mjs:150` 插入农历变量后立即检查源码未读到变量。`git diff --exit-code v1.17.0 -- apps/web/tests/journal-templates.mjs apps/web/src/journal` 退出 0。`python3 dist/release-check/recheck.py journal-templates` 原用例连续三轮通过，退出 0，未调整产品代码、断言或超时。
- 完整 `node tests/e2e/desktop.mjs --browser` 套件以相同环境串行复跑退出 0，日志 `dist/release-check/browser-serial.log`。覆盖双设备离线同步、标签搜索及筛选、网页和安装版回收站、Vditor 对齐、日记模板、分享和导入导出。系统 WebView 专项按原配置跳过。

### 发布前自审

- 对比 `main@92f4d16`，仅 9 个程序、配置和锁文件更新版本号，另 4 个文件为 README、发布说明、任务记录和账本。无依赖、产品逻辑、签名配置或版本门槛变化。`git diff --cached --check`、`git diff --check v1.17.0` 通过。`python3 dist/release-check/preflight.py` 首次退出 1，辅助脚本将任务记录要求的本地示例账号标识也判为密码。改为检查标识只在任务记录中、密码在所有暂存文件中均不存在后，复跑退出 0。已核对旧版签名公钥与主工作区两份未提交文档的校验值。
- 本机已验收的两项界面修复均有 APK 与 IPA 打包记录。此次版本打包与 GitHub 构建并行，独立检查新版本标识和正式成品。Android 工具首次分片下载超时，停止本次下载进程（143）后按进度续传。
