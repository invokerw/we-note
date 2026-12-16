# WeNote v1.11.0 正式发布

> 推送并打一个新的release

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 登记日期 | `CHORE-20261216-release-v1110` / `chore` / 2026-12-16 |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@96203b525b239c6cbc67891ed0b32bd12783b4e8` |
| 分支 / worktree | `codex/chore-release-v1110-20261216` / `/Users/weifei/code/we-note/.worktrees/release-v1110` |
| 影响端 | 服务镜像、Web、Windows、macOS、Linux、Android 和 iPhone。发布到 GitHub 和 GHCR，生产站点由站点管理员自行升级。 |

## 发布范围及升级计划

GitHub 上一正式版为 `v1.10.0@887e22e`。根据[版本规范](../发布与升级.md)，新增向后兼容的编辑器，递增次版本到 `v1.11.0`。

- [Vditor Markdown](FEAT-20261215-vditor-markdown.md) 已验收，主线集成提交 `0bb8a30`。沿用现有 Markdown 笔记、双链、附件和草稿。新插件默认关闭，可切换回 Markdown 或纯文本。复核选择、三种模式、双链补全、本地渲染、样式与模式偏好及原文保存。
- [上一轮发布](CHORE-20261216-release-v1100.md) 后的搜索脚本调整只影响验收。服务端数据结构、同步和插件协议、备份格式、导入导出、既有部署配置及最低客户端版本 `1.1.0` 保持不变，服务端无需迁移。缺失版本和低于门槛的请求应收到 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。
- 升级前保存草稿，暂停写入，将 SQLite、附件、`settings.key` 及部署配置备份到数据卷外。先验证可恢复，再替换镜像和静态资源，安装新客户端或刷新网页，验证 `/healthz`、旧会话、笔记与附件以及重启后的读写。回滚前停写并保全新增数据，用 `v1.10.0` 及原备份副本验证恢复，核对增量后再开放写入。必要时将更新入口指回上版。

## 验收条件

- [x] 推送已验收的 `main`，核对分支、正式标签与发布内容。
- [x] 验证版本、独立构建、测试、上一版升级回滚、旧版提示和受影响浏览器流程。
- [x] 自审后从受测提交发布，核实 GitHub Release、五平台安装包、桌面签名和更新清单、双架构镜像和三平台验收结果。
- [x] 保留任务分支、独立实例和本地验收入口，记录安装包与服务位置。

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

### 标签、镜像与托管验收

- `git diff --cached --check` 和 `git push --set-upstream origin codex/chore-release-v1110-20261216` 退出 0。候选提交 `90d3c188ef17872be5cb33df348d5427d66ba540`。`WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0，8 个 Rust 集成用例和 25 个浏览器脚本运行完成。日记同步的系统 WebView 检查在 GitHub 托管环境运行，本机跳过该子项。
- `git diff --check 96203b5..HEAD`、`git tag -a v1.11.0 90d3c18`（带发布说明）、`git push origin refs/tags/v1.11.0` 与 `git ls-remote --tags origin 'refs/tags/v1.11.0*'` 退出 0。附注标签对象 `27a22e1` 指向 `90d3c18`，已启动[正式发布](https://github.com/invokerw/we-note/actions/runs/49797165518)和[正式标签验收](https://github.com/invokerw/we-note/actions/runs/49797165509)。
- [更新安装演练](https://github.com/invokerw/we-note/actions/runs/49796784503)与[主线更新演练](https://github.com/invokerw/we-note/actions/runs/49795943253)均通过 Windows、Intel Mac 和 Apple 芯片 Mac 三项测试。`python3 dist/release-check/registry.py` 退出 0，`ghcr.io/invokerw/we-note:v1.11.0` 索引摘要为 `sha256:1682e3bc9eeff3e856bd003bc3c9ff9db51fa737d817dbbfa0542032431ff93d`。`linux/amd64` 和 `linux/arm64` 都指向 `90d3c18`，默认版本 `1.11.0`、最低版本 `1.1.0`、升级地址均正确。正式作业在两种架构上均启动镜像并通过网页和旧版登录检查。
- [主线首轮](https://github.com/invokerw/we-note/actions/runs/49795943187/attempts/1) Windows 在 `vault-switch.mjs:70` 等待第二次切库失败提示超时。[标签首轮](https://github.com/invokerw/we-note/actions/runs/49797165509/attempts/1) macOS 在 `entry-menu.mjs:182` 等待嵌套笔记出现超时。两处脚本与上一正式版一致。`python3 dist/release-check/vault-recheck.py` 和 `python3 dist/release-check/menu-recheck.py` 各用独立测试账号连续复跑原始用例三次，全部退出 0。保留原断言和超时设置。
- [候选分支首轮](https://github.com/invokerw/we-note/actions/runs/49796784515/attempts/1) Windows 和 Ubuntu 通过，macOS 在 `gm.mjs:422` 等待切换备份位置超时。同一提交的标签作业已通过 GM。`git diff --exit-code v1.10.0 -- apps/web/tests/gm.mjs`、`WENOTE_API="$PWD/dist/local/wenote-api" node apps/web/tests/gm.mjs` 均退出 0。分别对主线、正式标签和候选分支运行 `gh run rerun <运行编号> --failed`，只复验各自的失败平台，保留正式标签和安装包。

### 正式发布与下载核验

- 2026-12-16 20:53:26（北京时间）[WeNote v1.11.0](https://github.com/invokerw/we-note/releases/tag/v1.11.0) 正式公开。GitHub 最新正式版接口返回同一个发布记录。`python3 dist/release-check/download.py` 退出 0，在主工作区 `dist/v1.11.0/` 下载 9 个附件，共 99,817,157 字节。逐项核对文件名、大小、SHA-256、版本固定链接和发布说明。
- `node dist/release-check/verify-updater.mjs` 和 `python3 dist/release-check/assets.py` 均退出 0。Windows x64 和 macOS 通用更新包的签名及版本校验通过，稳定入口的 `latest.json` 和标签下载文件逐字节一致。校验了 DMG 完整性、Mac 双架构、Windows 可执行文件头、Linux DEB 的版本与架构、iPhone IPA 的版本与 ARM64。iPhone 安装前需自行签名。Android ARM64 签名证书与上版一致，版本码从 `1010000` 升至 `1011000`，APK 对齐检查通过。
- 发布后在隔离实例复跑 `./scripts/local.py status`、`curl -fsS --noproxy '*' http://127.0.0.1:18981/healthz`、`tests/release/check-login.py`、`tests/release/client-upgrade.py`、`dist/release-check/upgrade-resources.py` 及 `node dist/release-check/browser.mjs` 均退出 0。SQLite `quick_check` 为 `ok`。未更换任何生产站点的镜像或数据。

### 复验与交付

- [正式标签第二轮](https://github.com/invokerw/we-note/actions/runs/49797165509/attempts/2)和[候选分支第二轮](https://github.com/invokerw/we-note/actions/runs/49796784515/attempts/2)的 `gh run watch --exit-status` 均退出 0。两者的发布提交均为 `90d3c18`，Windows、Ubuntu 与 macOS 三平台全部通过。正式标签及附件保持原样。
- 先行推送的 `main@96203b5` 在 Windows 第二次和第三次运行中，分别在 `gm.mjs:462` 等待恢复备份后的登录按钮、`note-heading.mjs:135` 等待长标题时超时。两处均在正式标签和发布分支 Windows 验收通过。`git diff --exit-code v1.10.0..90d3c18 -- apps/web/tests/note-heading.mjs apps/web/tests/gm.mjs apps/web/tests/vault-switch.mjs`、`WENOTE_API="$PWD/dist/local/wenote-api" python3 dist/release-check/main-recheck.py` 均退出 0。独立实例中的备份流程和连续三轮窄屏标题栏检查均通过。
- [主线第四轮](https://github.com/invokerw/we-note/actions/runs/49795943187/attempts/4) Windows 通过，`gh run watch 49795943187 --exit-status` 退出 0。主线、候选分支和正式标签的三平台验收最终均通过。没有放宽断言、修改产品代码或移动标签。

2026-12-16 `DELIVERED`。受测提交和正式标签均为 `90d3c18`，账号与验收环境保留在 `codex/chore-release-v1110-20261216` 的原工作区。`git diff --exit-code v1.11.0 -- . ':!docs'`、`git merge-base --is-ancestor 96203b5 v1.11.0`、`python3 dist/release-check/versions.py` 和 `git diff --check` 退出 0。验收记录以外的文件与正式标签一致。发布分支待用户验收后合回 `main`。

- [本机登录](http://localhost:18981/)使用 `release-v1110@example.invalid`，密码随交付消息提供。选择「个人设置 → 编辑与插件 → Vditor Markdown」后重新打开[示例笔记](http://localhost:18981/?vault=y643ts8h&note=file_f8f43c10ae31de371cd465c9d547ba40)，检查三种模式、笔记链接、公式和图表。编辑器选择保存在当前设备。
- 任务服务使用 `127.0.0.1:18981`，PID `52067`，日志 `dist/local/server.log`，数据目录 `services/api/data/`。验收完成后从本任务工作区运行 `./scripts/local.py stop`。全平台正式包和更新文件保留在主工作区 `dist/v1.11.0/`。

## 验收与合并

2026-12-16 21:54（北京时间）`ACCEPTED`。用户确认“验收完毕”。交付提交为 `7ce66b1`，正式标签 `v1.11.0` 指向 `90d3c18`。两个提交之间仅更新了开发账本和任务记录。本地 `main@96203b5` 可快进合并。

2026-12-16 21:57（北京时间）`MERGED`。本地 `main` 从 `96203b5` 快进到 `40d3fd1`，包含交付提交 `7ce66b1`。除文档外，所有文件均与 `v1.11.0` 一致。合并后 12 项版本检查和 93 项 Web 测试全部通过。主工作区 `dist/v1.11.0/` 的 9 个附件大小及 SHA-256 均与 GitHub 发布清单一致，Windows 和 macOS 更新包签名复核通过。

已停止验收服务并确认 18981 端口释放。构建产物、验证记录、服务程序和停服后的数据已归档至 `dist/accepted/CHORE-20261216-release-v1110/`。569 个文件的 SHA-256 均与原件一致，SQLite `quick_check` 通过。已移除本次任务的工作树和本地分支，保留远端发布分支。
