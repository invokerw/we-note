# WeNote v1.11.0 正式发布

> 推送并打一个新的release

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 登记日期 | `CHORE-20261216-release-v1110` / `chore` / 2026-12-16 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@96203b525b239c6cbc67891ed0b32bd12783b4e8` |
| 分支 / worktree | `codex/chore-release-v1110-20261216` / `/Users/weifei/code/we-note/.worktrees/release-v1110` |
| 影响端 | 服务镜像、Web、Windows、macOS、Linux、Android 和 iPhone。发布到 GitHub 和 GHCR，生产站点由站点管理员自行升级。 |

## 发布范围及升级计划

GitHub 上一正式版为 `v1.10.0@887e22e`。根据[版本规范](../发布与升级.md)，新增向后兼容的编辑器，递增次版本到 `v1.11.0`。

- [Vditor Markdown](FEAT-20261215-vditor-markdown.md) 已验收，主线集成提交 `0bb8a30`。沿用现有 Markdown 笔记、双链、附件和草稿。新插件默认关闭，可切换回 Markdown 或纯文本。复核选择、三种模式、双链补全、本地渲染、样式与模式偏好及原文保存。
- [上一轮发布](CHORE-20261216-release-v1100.md) 后的搜索脚本调整只影响验收。服务端数据结构、同步和插件协议、备份格式、导入导出、既有部署配置及最低客户端版本 `1.1.0` 保持不变，服务端无需迁移。缺失版本和低于门槛的请求应收到 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。
- 升级前保存草稿，暂停写入，将 SQLite、附件、`settings.key` 及部署配置备份到数据卷外。先验证可恢复，再替换镜像和静态资源，安装新客户端或刷新网页，验证 `/healthz`、旧会话、笔记与附件以及重启后的读写。回滚前停写并保全新增数据，用 `v1.10.0` 及原备份副本验证恢复，核对增量后再开放写入。必要时将更新入口指回上版。

## 验收条件

- [ ] 推送已验收的 `main`，核对分支、正式标签与发布内容。
- [ ] 验证版本、独立构建、测试、上一版升级回滚、旧版提示和受影响浏览器流程。
- [ ] 自审后从受测提交发布，核实 GitHub Release、五平台安装包、桌面签名和更新清单、双架构镜像和三平台验收结果。
- [ ] 保留任务分支、独立实例和本地验收入口，记录安装包与服务位置。

## 执行记录

2026-12-16 `PLANNED`。已从干净的本地 `main` 创建独立发布工作区。核对远端 `main@f7a187a`、最新正式标签及 `git diff --check origin/main..main`，均退出 0。

2026-12-16 `IN_PROGRESS`。`git push origin 96203b525b239c6cbc67891ed0b32bd12783b4e8:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 均退出 0，远端主线已快进 32 个提交到 `96203b5`。在发布工作区运行版本检查、Web 和客户端构建、Go、Rust、Web 测试、升级演练、浏览器回归及正式包验证。独立服务使用 `18981`，产物在 `dist` 和各端构建目录。`python3 dist/release-check/versions.py` 首次退出 1，12 处仍为 `1.10.0`。

### 本地发布检查

- 同步 Rust 包及锁文件、Tauri、Apple 工程、Web、Go、镜像两阶段和 README 的版本。`python3 dist/release-check/versions.py` 再次运行退出 0，12 处均为 `1.11.0`。`git diff --exit-code v1.10.0 -- services/api ':!services/api/cmd/wenote-api/main.go'` 退出 0，入口只调整版本默认值。
- `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.11.0 ./scripts/local.py start --port 18981`、`./scripts/local.py status` 和 `npm run build:desktop --prefix apps/web` 退出 0。Web 和安装版前端分别位于 `apps/web/dist/` 与 `apps/client/dist/`。保留上版已有的大分包警告。
- `go test -mod=readonly ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync`、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，93 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）均退出 0。Rust 的独立测试通过 29 项，需服务的用例另行演练。
- `bash scripts/check-release-web.sh http://127.0.0.1:18981`、`python3 tests/release/check-login.py http://127.0.0.1:18981 1.11.0` 和 `WENOTE_TEST_ORIGIN=http://localhost:18981 node apps/web/tests/client-upgrade.mjs` 均退出 0。验证登录页、旧客户端 426 错误码和下载入口，以及旧页面刷新恢复。
- `python3 tests/release/client-upgrade.py ../../dist/accepted/CHORE-20261216-release-v1100/local/wenote-api dist/local/wenote-api` 和 `python3 dist/release-check/upgrade-resources.py` 退出 0。上一版的账号、会话、笔记、Mermaid 源码、图片引用及字节在升级与重启后可读。缺失版本与 `1.0.0` 的写入及同步请求被拒，`1.1.0` 仍可读写。跨库 MCP 与日记设置通过，旧版可读新版写入，并从升级前的隔离快照恢复原始内容。
- `python3 dist/release-check/seed.py`、`node dist/release-check/browser.mjs` 退出 0。用 `release-v1110@example.invalid` 在 1440 和 390 像素下登录独立服务，验证示例笔记直达链接、Vditor 预览和图表缩放，桌面另验所见即所得与公式。验收用的密码只留在受限的本机目录。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 后与 `v1.10.0` 的更新公钥执行 `cmp`，退出 0。
- `python3 dist/release-check/additional.py` 退出 0。独立临时实例的 `vditor`、`markdown-toolbar`、`personal-settings`、`theme`、`ios-entry` 和 `desktop-updater` 均通过，覆盖双链补全、图表、原文、设置互斥、草稿、旧偏好及自动和手动更新。

### 发布前自审

从基线对照全部改动，逐文件校验除 `docs` 外的内容仅将指定的 `1.10.0` 更新为 `1.11.0`，未变更运行逻辑和依赖。脚本校验任务文档相对链接、`git diff --check` 和 12 项版本复核均退出 0。发布说明见 [v1.11.0](../releases/v1.11.0.md)。隔离账号、密码、日志与构建产物均在 Git 忽略目录。
