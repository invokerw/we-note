# WeNote v1.10.0 正式发布

> push 并打一个新的 release

| 项目 | 内容 |
| --- | --- |
| 任务 / 登记日期 | `CHORE-20261216-release-v1100` / `chore` / 2026-12-16 |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@f7a187a7c12f35f850e123f3f6dc9a29401c1a30` |
| 分支 / worktree | `codex/chore-release-v1100-20261216` / `/Users/weifei/.codex/worktrees/release-v1100/we-note` |
| 范围 | Web、Windows、macOS、Linux、Android、iPhone、服务镜像、桌面更新清单及发布说明。用独立本机实例验证，不部署生产站点。 |

## 发布清单与兼容性

上一个正式版为 `v1.9.1@468b672`。新增向后兼容的图表功能，按[发布规范](../发布与升级.md)选择次版本 `v1.10.0`。只纳入主线已验收的改动，未合并的编辑器开发分支留在原工作区。

| 距上一版的变更 | 升级后需核对的内容 |
| --- | --- |
| [Mermaid 图表工具](FEAT-20261214-mermaid-tools.md) | 原 Markdown 围栏仍可读写。验证模板、全屏缩放和图片导出。图表主题偏好留在本机。 |
| [思维导图画布](FIX-20261215-mind-canvas.md) | 沿用 `.mind.json` 结构和手选背景，核对默认底色、重置及撤销。 |
| [窄屏笔记标题栏](FIX-20261216-editor-header.md) | 核对标题与菜单、切换宽度时的草稿、保存和重试。 |
| [侧栏快捷建库](FIX-20261210-vault-shortcut-icon.md) | 加号仍调用原建库接口。 |
| [上次发版后的验收脚本](CHORE-20261210-release-v191.md) | 复验临时 API 慢启动和三平台浏览器流程。 |

服务器数据库、对象存储、同步协议、插件、备份及导入格式沿用 v1.9.1，无需数据迁移。升级前保存草稿，停写后把数据库、附件、`settings.key` 和部署配置备份到数据卷外。确认可恢复后按[发布说明](../releases/v1.10.0.md)替换镜像并刷新网页或更新客户端。核对 `/healthz`、原会话、笔记、图片和重启后的读写。默认最低版本保持 `1.1.0`，缺失版本或更低版本应收到 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和下载入口。回滚时先暂停写入并另存新数据，在副本上用 v1.9.1 镜像及原备份验证恢复，再恢复服务并核对增量。必要时将桌面更新入口指回上一正式版。

## 验收条件

- [x] 确认远端主线包含已验收提交，发布分支和标签可追溯。
- [x] 核对版本字段、Web 与安装版构建、发布探针、单测及浏览器回归。
- [x] 用 v1.9.1 创建隔离数据，验证升级、低版本提示、保存重启和快照恢复。
- [x] 自审差异，在受测提交上推送附注标签，核对 GitHub 正式发布和三平台验收。
- [x] 核对五个平台的安装包、签名、更新清单、双架构镜像以及本机验收入口。

## 执行记录

2026-12-16 `PLANNED`。从干净的 `main` 建立任务工作树。GitHub 上一正式版为 `v1.9.1`。`git diff --check origin/main..main` 退出 0，`git push origin f7a187a:refs/heads/main` 退出 0，主线从 `0537c81` 快进 18 个提交到 `f7a187a`。

2026-12-16 `IN_PROGRESS`。在本工作树核对版本，运行 `./scripts/local.py start --port 18980`、前端构建、Go、Rust、Web 及升级测试，再从受测提交发布并下载复核。

### 本机初验与补充范围

- `python3 dist/release-check/versions.py` 更新前退出 1，列出 12 项 `1.9.1`。同步 Web、Go、Rust、Tauri、Apple 工程、锁文件、Docker 两阶段和 README 后退出 0，默认最低客户端版本仍为 `1.1.0`。
- `go test -mod=readonly ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync`、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，86 项）、`python3 tests/release/check-web.py`（8 项）和 `node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）均退出 0。
- `python3 tests/release/client-upgrade.py /Users/weifei/code/we-note/dist/accepted/CHORE-20261210-release-v191/local/wenote-api dist/local/wenote-api` 退出 0。上一版账号与会话仍可用，缺失版本和 1.0.0 的写入及同步均收到 426，1.1.0 可保存，重启可读。
- `python3 dist/release-check/upgrade-resources.py` 退出 0。旧版创建的 Mermaid Markdown、图片引用和图片字节在新服务及重启后均可读取，跨库 MCP 与日记设置验证通过。旧服务能读新版写入的数据，另用升级前快照副本验证了旧笔记、图片和原日记配置。全部为临时数据。
- `bash scripts/check-release-web.sh http://127.0.0.1:18980`、`python3 tests/release/check-login.py http://127.0.0.1:18980 1.10.0`、`WENOTE_TEST_ORIGIN=http://localhost:18980 node apps/web/tests/client-upgrade.mjs`、`python3 dist/release-check/additional.py` 均退出 0。覆盖旧页面 426 及刷新恢复、旧导图主题与重置、iOS 入口和桌面更新控制。
- `python3 dist/release-check/seed.py` 退出 0。`node dist/release-check/browser.mjs` 首次限定阅读容器时超时，改为检查当前模式下的图表后退出 0。普通账号在 1440px、390px 两种宽度均能登录、从直达链接打开笔记并放大和复位图表。

2026-12-16 发布前扩大构建验证范围。[已推送主线的 macOS 作业](https://github.com/invokerw/we-note/actions/runs/49762317787/job/153300026710) 在 `vite build` 垃圾回收后仍占用约 2005 MB，报 `JavaScript heap out of memory`，退出 134。本地默认堆上限较高，初次 Web 和安装版构建均正常。需要在发布分支为生产打包提供足够的堆空间，保持类型检查、运行时和生产数据不变。

- [x] 用 `NODE_OPTIONS=--max-old-space-size=2048` 复现并复验，检查两种打包入口和 GitHub 托管 macOS 构建。保留常规验收的两条实际生产构建作为回归。

- `NODE_OPTIONS=--max-old-space-size=2048 npm run build --prefix apps/web -- --outDir ../../dist/release-check/web-2g` 复现主线 macOS 的 Vite 堆耗尽故障，退出 134，回收后占用约 2010 MB。拟只为生产构建的 Vite 进程设置 4096 MB 上限。
- `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 本地首轮退出 0，包含 8 个 Rust 集成用例与 24 个浏览器验收脚本。系统 WebView 日记子项默认在 GitHub 验收中执行。
- [主线 Ubuntu 作业](https://github.com/invokerw/we-note/actions/runs/49762317787/job/153300027035) 在 `note-heading.mjs:135` 打开长文件名时超时。补查窄屏点按和标题显示，保留对完整文件名、扩展名和菜单的断言。
- [x] 在本机和托管运行环境复核窄屏打开长文件名的流程。

### 自审与复验

同一 `NODE_OPTIONS=--max-old-space-size=2048` 环境下重新运行上述 Web 构建和 `cd apps/client && npm --prefix ../web run build:desktop`，两项均退出 0。`diff -qr apps/web/dist dist/release-check/web-2g` 无输出，Web 产物逐文件一致。保留 `tsc --noEmit`，仅对本项目生产构建的 Vite 进程指定 4096 MB 的堆上限。客户端沿用同一个构建入口，传入 `--mode desktop`。日常 `.github/workflows/phase1.yml` 在三个平台实际构建两种产物，已能自动复现和检查此问题。

`python3 dist/release-check/probe.py` 在独立实例运行包含点按记录的 `note-heading.mjs`，其中三倍和两倍 CPU 限速各一次，原速三次，5 次均退出 0。原有完整文件名、扩展名和触控断言全部保留，继续在 GitHub 复验。

复查从基线起的全部差异。发布只变更版本、Vite 构建命令和文档。验证了应用数据层、依赖锁定版本和版本门槛均未改变。临时脚本、测试数据、凭据及构建结果留在 Git 忽略目录，未纳入提交。

### Windows 离线授权验收

2026-12-16 候选 `a549f1b` 已推送至任务分支。[主线 Windows 作业](https://github.com/invokerw/we-note/actions/runs/49762317787/job/153300027019) 通过了长标题与系统 WebView，随后在 `client-mcp.mjs:53` 等待「授权当前笔记库」超时。验收条件增加一项。

- [x] 让账号资料和测试库在模拟断网前就绪，保留断网授权、撤销及重放断言，分别在正常和延迟响应时验证。只调整测试准备步骤。

`python3 dist/release-check/mcp-probe.py` 在隔离实例将 `/api/v1/me` 延迟 1500 ms。断网令该请求失败，重现 Windows 的同一按钮等待 10 秒超时，子进程退出 1。此时本机授权缺少依赖的账号标识。对照组通过了授权，随后临时脚本在读取相对路径的插件样本时失败，需把样本路径改为原始测试目录再跑完整流程。

修订 `apps/web/tests/client-mcp.mjs`，从界面确认目标库名称及设置中的当前邮箱已显示，再切断网络。`python3 dist/release-check/mcp-probe.py` 和 `python3 dist/release-check/final-focused.py` 退出 0。正常响应和资料延迟 1500 ms 时，授权、撤销、文件与节点增删改查、冲突、重放、离线同步均通过。另直接运行了仓库的窄屏标题与离线授权脚本，两项均通过。此次自审确认没有修改应用权限或延长超时。

`a549f1b` 在 2048 MB 默认堆限制下再次按 CI 入口运行 `npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web`，退出 0。复跑 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。本轮补充只涉及离线验收脚本和记录。`git diff --check` 和 `git diff --cached --check` 通过。

## 正式发布和下载复核

2026-12-16 17:54:43（北京时间）GitHub 公开了 [WeNote v1.10.0](https://github.com/invokerw/we-note/releases/tag/v1.10.0)，设为最新正式版。附注标签 `402bf27` 指向 `887e22e6ff36a22c38f622a5aeac462ea1acc719`。`git push origin refs/tags/v1.10.0:refs/tags/v1.10.0` 和 `git ls-remote` 退出 0。[发布作业](https://github.com/invokerw/we-note/actions/runs/49765669303) 首次运行成功。

- `python3 dist/release-check/download.py` 退出 0。GitHub API 返回的固定标签和最新正式版对应同一条记录。下载全部 9 个文件到主工作区 `dist/v1.10.0/`，共 95,154,774 字节，逐项核对大小、SHA-256、平台及下载地址。发布正文、桌面更新说明和[发布文档](../releases/v1.10.0.md)一致。
- `node dist/release-check/verify-updater.mjs` 使用与 v1.9.1 一致的更新公钥验证了 Windows x64 和 macOS 通用更新包及签名版本。稳定入口的 `latest.json` 和固定标签下载的文件逐字节一致。`python3 dist/release-check/assets.py` 通过 macOS DMG 完整性和应用双架构、Windows 可执行文件头、Linux DEB 的 amd64 和版本、iPhone IPA 的 ARM64 和版本检查。iPhone 包须自行签名。
- Android ARM64 的签名、16 KB 对齐和版本均通过验证。APK 签名证书与 v1.9.1 相同，`versionCode` 从 `1009001` 升为 `1010000`。
- `python3 dist/release-check/registry.py` 退出 0。`ghcr.io/invokerw/we-note:v1.10.0` 的索引摘要为 `sha256:a27ff5fd7418223f3a8ec7a1001eb65568731ae53d2ccb004054fc7ae52aece7`。`linux/amd64` 与 `linux/arm64` 配置均指向 `887e22e`，服务版本为 `1.10.0`，最低客户端为 `1.1.0`，升级入口指向本次正式版。发布作业分别启动两个镜像并检测 API、网页与旧版登录响应。
- 发布后再次运行 `tests/release/check-login.py`、`tests/release/client-upgrade.py`、`dist/release-check/upgrade-resources.py` 与 `node dist/release-check/browser.mjs`，均退出 0。隔离数据的 SQLite `quick_check` 返回 `ok`，服务日志未见异常。没有替换任何已部署站点的镜像或数据。

## 验收环境与持续集成

- [候选分支验收](https://github.com/invokerw/we-note/actions/runs/49764420778) 中，`a549f1b` 的 macOS 和 Ubuntu 全部通过，Windows 在修正前的离线授权场景超时。`git diff --exit-code a549f1b v1.10.0 -- . ':(exclude)docs' ':(exclude)apps/web/tests'` 退出 0。两次提交的产品与构建输入一致。[桌面安装更新演练](https://github.com/invokerw/we-note/actions/runs/49764420792) 已通过 Intel Mac、Apple 芯片 Mac 和 Windows。
- 正式标签在本机运行 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0，覆盖窄屏标题、Mermaid 模板与图片导出、离线授权及同步等回归。Web 资源在 `apps/web/dist/`，安装版前端在 `apps/client/dist/`，五端正式安装包从上面的发布页下载。
- 本工作树执行 `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.10.0 ./scripts/local.py start --port 18980`，`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:18980/healthz` 均退出 0。PID `35863`，日志 `dist/local/server.log`，数据 `services/api/data/`。验收通过后从本工作树执行 `./scripts/local.py stop`。
- [普通用户登录](http://localhost:18980/)使用 `release-v1100@example.invalid`，密码随交付消息提供。已验证桌面及手机宽度下均可登录并打开[图表演示](http://localhost:18980/?vault=tgbcvf25&note=file_75df579b32258b1a3dc59af136a2674c)。点击图表可放大、复位和导出，返回列表后打开 `周末出行.mind.json` 可检查画布与主题。

### 正式标签的 macOS 搜索验收

[首次运行](https://github.com/invokerw/we-note/actions/runs/49765669520/attempts/1) 中 Windows、Ubuntu 均通过。macOS 的构建、同步、窄屏标题、日记 WebView、离线授权均通过，`phase2.mjs:112` 在检索「路线」时仍看到 1 条「目标.md」。`gh run rerun 49765669520 --failed` 退出 0，仅复跑正式标签的 macOS 验收。

- [x] 用延迟笔记库初始化的本地夹具检查搜索输入和结果，复核正常加载及慢加载下的文件名筛选和全文搜索。若为验收准备问题，仅调整发布分支的验收脚本，已公开的标签及文件保持原样。

`python3 dist/release-check/search-probe.py 1200 short` 将登录后的笔记库列表延迟 1.2 秒，原脚本退出 1，复现 `1 !== 0`。断言时输入框内容为空。初始选择笔记库会调用 `browse` 清空搜索，测试可能在首次选择前就输入「路线」。调整脚本先等待原列表出现「目标.md」，搜索后等请求完成，核对输入词仍为「路线」、匹配的笔记存在，非匹配笔记数量为 0。保留原断言及后续正文检索。没有修改客户端搜索交互。

`node --check apps/web/tests/phase2.mjs`、`python3 dist/release-check/search-probe.py 1200 short`、`python3 dist/release-check/search-probe.py 1200` 和 `python3 dist/release-check/search-probe.py 0` 均退出 0。正常和慢加载两组都保留查询词，非匹配计数均为 0。完整流程通过正文搜索、Markdown、图表、附件和导入导出检查。

自审确认新增等待对应首次载库和检索结束两个可见状态，未放宽断言或延长时限。`python3 dist/release-check/confirm-search.py` 直接运行工作树的 `node apps/web/tests/phase2.mjs`，退出 0。`git diff --check` 和 `git diff --exit-code v1.10.0 -- . ':(exclude)docs' ':(exclude)apps/web/tests'` 均退出 0。

### 正式标签验收结论

[第二轮 macOS](https://github.com/invokerw/we-note/actions/runs/49765669520/attempts/2) 在 `journal-templates.mjs:106` 等待动态模板的「主持人」字段超时 6 秒，此步骤首轮通过。再用 `gh run rerun 49765669520 --failed` 复跑该平台，[第三轮](https://github.com/invokerw/we-note/actions/runs/49765669520/attempts/3) 通过整套流程。`gh run view 49765669520` 与 `gh run view 49765669303` 均返回 `completed` 和 `success`，提交均为 `887e22e6ff36a22c38f622a5aeac462ea1acc719`。Windows、Ubuntu 和 macOS 全部通过。没有重新打标签或替换发布资产。

[搜索验收修订 `877f74a` 首轮](https://github.com/invokerw/we-note/actions/runs/49771177249/attempts/1) 三个平台均经过搜索和完整 Markdown 流程，Windows 作业成功。macOS 和 Ubuntu 随后分别等待撤销移动两项和一项的提示超时。`git diff --exit-code v1.9.1 -- apps/web/tests/journal-templates.mjs apps/web/tests/batch-library.mjs apps/web/src/journal` 退出 0。`python3 dist/release-check/check-unchanged.py` 使用相同的发布构建连续两次运行 `journal-templates.mjs` 和 `batch-library.mjs`，4 次均退出 0。仅复验失败的托管作业，保留所有断言和原有时间限制。

`gh run rerun 49771177249 --failed` 和 `gh run watch 49771177249 --exit-status` 退出 0。[验收分支第二轮](https://github.com/invokerw/we-note/actions/runs/49771177249/attempts/2) 三平台全部成功。批量撤销在原断言下通过。

## 交付

2026-12-16 `DELIVERED`。正式发布提交 `887e22e`，验收分支 `codex/chore-release-v1100-20261216` 的受测提交 `877f74a`。上述两版之间只有搜索脚本及发布记录变化。正式包、镜像、更新清单、升级及回滚检查均通过。交付时主线仍为 `f7a187a`，该提交的原始验收运行失败，Vite 堆上限调整和验收脚本修订在发布分支。等待用户验收，保留工作树、分支和本机服务。

## 验收与合并

2026-12-16 19:14（北京时间）`ACCEPTED`。用户确认“验收完毕”。验收交付提交为 `fed6c90`，包含正式发布提交 `887e22e` 和通过三平台验收的 `877f74a`。从 `877f74a` 到交付提交仅更新了任务记录和开发账本。已确认本地 `main@f7a187a` 可快进合并。

2026-12-16 19:16（北京时间）`MERGED`。本地 `main` 从 `f7a187a` 快进到 `70f544b`，已确认包含交付提交 `fed6c90`，代码与受测提交 `877f74a` 一致。合并后 12 项版本检查和 86 项 Web 测试全部通过。主工作区 `dist/v1.10.0/` 中的 9 个发布附件已逐一核对大小及 SHA-256，均与 GitHub 发布清单一致。

已停止监听 18980 端口的验收服务，移除任务工作树和本地任务分支，保留远端发布分支。构建产物、验证记录、服务程序和停服后的数据存放在 `dist/accepted/CHORE-20261216-release-v1100/`。818 个归档文件的 SHA-256 均与原件一致，SQLite `quick_check` 通过。
