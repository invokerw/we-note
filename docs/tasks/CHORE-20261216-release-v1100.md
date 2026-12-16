# WeNote v1.10.0 正式发布

> push 并打一个新的 release

| 项目 | 内容 |
| --- | --- |
| 任务 / 登记日期 | `CHORE-20261216-release-v1100` / `chore` / 2026-12-16 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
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

- [ ] 确认远端主线包含已验收提交，发布分支和标签可追溯。
- [x] 核对版本字段、Web 与安装版构建、发布探针、单测及浏览器回归。
- [x] 用 v1.9.1 创建隔离数据，验证升级、低版本提示、保存重启和快照恢复。
- [ ] 自审差异，在受测提交上推送附注标签，核对 GitHub 正式发布和三平台验收。
- [ ] 核对五个平台的安装包、签名、更新清单、双架构镜像以及本机验收入口。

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

- [ ] 用 `NODE_OPTIONS=--max-old-space-size=2048` 复现并复验，检查两种打包入口和 GitHub 托管 macOS 构建。保留常规验收的两条实际生产构建作为回归。

- `NODE_OPTIONS=--max-old-space-size=2048 npm run build --prefix apps/web -- --outDir ../../dist/release-check/web-2g` 复现主线 macOS 的 Vite 堆耗尽故障，退出 134，回收后占用约 2010 MB。拟只为生产构建的 Vite 进程设置 4096 MB 上限。
- `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 本地首轮退出 0，包含 8 个 Rust 集成用例与 24 个浏览器验收脚本。系统 WebView 日记子项默认在 GitHub 验收中执行。
- [主线 Ubuntu 作业](https://github.com/invokerw/we-note/actions/runs/49762317787/job/153300027035) 在 `note-heading.mjs:135` 打开长文件名时超时。补查窄屏点按和标题显示，保留对完整文件名、扩展名和菜单的断言。
- [ ] 在本机和托管运行环境复核窄屏打开长文件名的流程。

### 自审与复验

同一 `NODE_OPTIONS=--max-old-space-size=2048` 环境下重新运行上述 Web 构建和 `cd apps/client && npm --prefix ../web run build:desktop`，两项均退出 0。`diff -qr apps/web/dist dist/release-check/web-2g` 无输出，Web 产物逐文件一致。保留 `tsc --noEmit`，仅对本项目生产构建的 Vite 进程指定 4096 MB 的堆上限。客户端沿用同一个构建入口，传入 `--mode desktop`。日常 `.github/workflows/phase1.yml` 在三个平台实际构建两种产物，已能自动复现和检查此问题。

`python3 dist/release-check/probe.py` 在独立实例运行包含点按记录的 `note-heading.mjs`，其中三倍和两倍 CPU 限速各一次，原速三次，5 次均退出 0。原有完整文件名、扩展名和触控断言全部保留，继续在 GitHub 复验。

复查从基线起的全部差异。发布只变更版本、Vite 构建命令和文档。验证了应用数据层、依赖锁定版本和版本门槛均未改变。临时脚本、测试数据、凭据及构建结果留在 Git 忽略目录，未纳入提交。

### Windows 离线授权验收

2026-12-16 候选 `a549f1b` 已推送至任务分支。[主线 Windows 作业](https://github.com/invokerw/we-note/actions/runs/49762317787/job/153300027019) 通过了长标题与系统 WebView，随后在 `client-mcp.mjs:53` 等待「授权当前笔记库」超时。验收条件增加一项。

- [ ] 让账号资料和测试库在模拟断网前就绪，保留断网授权、撤销及重放断言，分别在正常和延迟响应时验证。只调整测试准备步骤。

`python3 dist/release-check/mcp-probe.py` 在隔离实例将 `/api/v1/me` 延迟 1500 ms。断网令该请求失败，重现 Windows 的同一按钮等待 10 秒超时，子进程退出 1。此时本机授权缺少依赖的账号标识。对照组通过了授权，随后临时脚本在读取相对路径的插件样本时失败，需把样本路径改为原始测试目录再跑完整流程。

修订 `apps/web/tests/client-mcp.mjs`，从界面确认目标库名称及设置中的当前邮箱已显示，再切断网络。`python3 dist/release-check/mcp-probe.py` 和 `python3 dist/release-check/final-focused.py` 退出 0。正常响应和资料延迟 1500 ms 时，授权、撤销、文件与节点增删改查、冲突、重放、离线同步均通过。另直接运行了仓库的窄屏标题与离线授权脚本，两项均通过。此次自审确认没有修改应用权限或延长超时。

`a549f1b` 在 2048 MB 默认堆限制下再次按 CI 入口运行 `npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web`，退出 0。复跑 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。本轮补充只涉及离线验收脚本和记录。`git diff --check` 和 `git diff --cached --check` 通过。
