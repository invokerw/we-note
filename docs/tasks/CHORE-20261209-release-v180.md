# WeNote v1.8.0 发布

> push 并打个新包吧

`CHORE-20261209-release-v180`，`chore`，2026-12-09。影响 Web、桌面、Android、iOS 和内置网页的服务镜像。状态 `IN_PROGRESS`。在 `codex/chore-release-v180-20261209` 验收，worktree 为 `/Users/weifei/.codex/worktrees/release-v180/we-note`。基线 `main@56d16a8`，登记时远端 `main` 为 `f43a516`，上一正式版 `v1.7.1` 为 `dd4eacd`。

## 范围与验收条件

- [x] 按兼容功能发布次版本，统一 Web、Rust、Tauri、Apple 工程、API 和 Docker 的版本号 `1.8.0`。
- [x] 汇总 [日历与日记](FEAT-20261208-journal-calendar.md)、[Markdown 模板](FEAT-20261208-journal-templates.md)和[可视化双链](FIX-20261208-visual-wikilinks.md)的升级计划，在候选构建回归三个入口。
- [x] 用 `v1.7.1` 二进制写入笔记，用候选版打开同一 SQLite 和 Blob，验证旧会话、旧笔记、最低版本门槛以及重启后读写。
- [ ] 向 `origin` 推送已验收的 `main` 和指向发布分支受测提交的附注标签 `v1.8.0`。
- [ ] 验证公开 Release 的五平台客户端、更新清单与签名，以及 `linux/amd64` 和 `linux/arm64` 服务镜像。

## 数据、升级和回滚

日历目录、命名和默认模板按本机账号和笔记库保存。新增模板和日记是普通 Markdown，服务端读取原 SQLite、Blob、附件引用和 `settings.key`。默认最低客户端为 `1.1.0`。升级前暂停写入，备份数据卷、外部对象存储和部署配置，再更新镜像并检查 `/healthz`、旧笔记及附件。回滚时另存升级后的数据，用 `v1.7.1` 镜像、原配置和升级前备份副本启动。用户步骤见[发布说明](../releases/v1.8.0.md)。

## 候选构建与自审

下列命令从发布 worktree 运行。

| 命令 | 退出状态与结果 |
| --- | --- |
| `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.8.0 ./scripts/local.py start --port 18880` | 0。按锁文件安装依赖，构建 Web 和 Go API。独立实例使用 `services/api/data/`，日志 `dist/local/server.log`，PID `38699`。 |
| `npm run build:desktop --prefix apps/web` | 0。类型检查与安装版前端生产构建通过，产物 `apps/client/dist/`。 |
| `go test -mod=readonly ./...`（`services/api`）、`cargo test --locked --offline -p wenote-sync --lib` | 均为 0。Go 完整回归通过，Rust 同步核心 15 项通过。 |
| `cargo metadata --offline --locked --no-deps --format-version 1` | 0。两个工作区包的版本均为 `1.8.0`。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 0。78 项通过。 |
| `node apps/web/tests/journal-calendar.mjs`、`node apps/web/tests/journal-templates.mjs`、`node apps/web/tests/native-editors.mjs` | 均为 0。前两项设置 `WENOTE_TEST_ORIGIN` 指向临时实例。Chrome 实测日月年建档、草稿、模板预览与字段、补写、手机布局、双链候选与正文保存重开。 |
| `node --test tests/release/desktop-updater.mjs`、`python3 tests/release/check-web.py` | 均为 0。覆盖签名、清单和发布探针。首次运行探针时沙箱拒绝本地端口，使用回环端口权限后 8 项通过。 |
| `bash scripts/check-release-web.sh http://localhost:18880`、`python3 tests/release/check-login.py http://localhost:18880 1.8.0` | 均为 0。网页和健康检查通过。缺少版本或版本为 `1.0.0` 的登录请求返回 426、门槛 `1.1.0` 和本版升级地址。 |
| `git archive v1.7.1 services/api`，从解包目录构建旧 API，随后 `python3 tests/release/client-upgrade.py dist/upgrade/wenote-api-v171 dist/local/wenote-api` | 0。新旧二进制使用同一份测试数据。旧会话和正文可读，低版本写入被拒，支持版本写入的正文重启后可读。 |

自审核对了版本默认值、两条 Cargo 锁文件记录、iOS 应用短版本、镜像标签和升级说明。与 `v1.7.1` 比较，服务端内部实现、同步核心源码与发布流水线一致。

## 验收入口

普通账号 `release-v180@example.invalid` 已在[本机发布验收库](http://localhost:18880/?vault=bxbnm4js)登录并读回两篇 Markdown。打开 `欢迎.md` 可点击双链，也可点「今日」选 `模板/复盘.md` 填写日记。密码随交付消息提供。验收后在任务 worktree 执行 `./scripts/local.py stop`。

## 状态记录

- 2026-12-09 `PLANNED`，从本地 `main` 创建独立 worktree，登记范围与验收条件。
- 2026-12-09 `IN_PROGRESS`，按用户要求准备正式包，完成版本更新、升级演练和浏览器回归。发布标签取自任务分支，发布分支在用户验收后合入本地 `main`。
