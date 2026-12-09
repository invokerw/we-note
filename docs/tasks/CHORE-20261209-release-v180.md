# WeNote v1.8.0 发布

> push 并打个新包吧

`CHORE-20261209-release-v180`，`chore`，2026-12-09。影响 Web、桌面、Android、iOS 和内置网页的服务镜像。状态 `DELIVERED`。在 `codex/chore-release-v180-20261209` 验收，worktree 为 `/Users/weifei/.codex/worktrees/release-v180/we-note`。基线 `main@56d16a8`，登记时远端 `main` 为 `f43a516`，上一正式版 `v1.7.1` 为 `dd4eacd`。

## 范围与验收条件

- [x] 按兼容功能发布次版本，统一 Web、Rust、Tauri、Apple 工程、API 和 Docker 的版本号 `1.8.0`。
- [x] 汇总 [日历与日记](FEAT-20261208-journal-calendar.md)、[Markdown 模板](FEAT-20261208-journal-templates.md)和[可视化双链](FIX-20261208-visual-wikilinks.md)的升级计划，在候选构建回归三个入口。
- [x] 用 `v1.7.1` 二进制写入笔记，用候选版打开同一 SQLite 和 Blob，验证旧会话、旧笔记、最低版本门槛以及重启后读写。
- [x] 向 `origin` 推送已验收的 `main` 和指向发布分支受测提交的附注标签 `v1.8.0`。
- [x] 验证公开 Release 的五平台客户端、更新清单与签名，以及 `linux/amd64` 和 `linux/arm64` 服务镜像。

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

`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。本机完整桌面与浏览器验收覆盖双设备同步、文件操作、移动端入口、附件、分享、草稿和日记模板。Chrome 从 18880 登录页输入普通账号后，实际打开了「今日」的模板选择并取消创建。

自审核对了版本默认值、两条 Cargo 锁文件记录、iOS 应用短版本、镜像标签和升级说明。与 `v1.7.1` 比较，服务端内部实现、同步核心源码与发布流水线一致。

## 验收入口

普通账号 `release-v180@example.invalid` 已在[本机发布验收库](http://localhost:18880/?vault=bxbnm4js)登录并读回两篇 Markdown。打开 `欢迎.md` 可点击双链，也可点「今日」选 `模板/复盘.md` 填写日记。密码随交付消息提供。验收后在任务 worktree 执行 `./scripts/local.py stop`。

## 状态记录

- 2026-12-09 `PLANNED`，从本地 `main` 创建独立 worktree，登记范围与验收条件。
- 2026-12-09 `IN_PROGRESS`，按用户要求准备正式包，完成版本更新、升级演练和浏览器回归。发布标签取自任务分支，发布分支在用户验收后合入本地 `main`。

## 公开发布与下载校验

北京时间 2026-12-09 10:28:58，GitHub 将本次正式版设为 Latest。`git push --atomic origin refs/heads/main:refs/heads/main refs/tags/v1.8.0:refs/tags/v1.8.0` 将已验收主线推至 `56d16a8`，附注标签对象 `8082fc7` 解析到受测发布提交 `f904ad6`。五个平台的安装包、服务镜像和公开发布共 7 项作业均通过。[正式版](https://github.com/invokerw/we-note/releases/tag/v1.8.0) · [发布作业](https://github.com/invokerw/we-note/actions/runs/48211692207)

| 命令或对象 | 验证结果 |
| --- | --- |
| `gh release download v1.8.0`、GitHub Release API | 9 项附件已下载到主工作区 `dist/v1.8.0/`，名称、字节数和逐文件 SHA-256 全部与公开清单相符。 |
| `buildManifest`（`scripts/desktop-release.mjs`）、`minisign -V` | 使用仓库公开更新密钥验证 Windows 和 macOS 的正式包。重建的清单与 `latest.json` 一致，更新链接指向本版标签，清单说明与发布页及仓库 Markdown 一致。 |
| `hdiutil verify`、`lipo -archs`、Linux DEB control、iOS IPA 的 Info.plist | macOS DMG 校验通过，更新归档内含 `arm64` 和 `x86_64`。Linux 包为 `we-note` `1.8.0` `amd64`，iPhone 包为 `com.wenote.ios` `1.8.0`，使用时需自行签名。 |
| `apksigner verify --verbose`、`zipalign -c -P 16 4`、`aapt dump badging` | Android APK 通过 v2/v3 签名与对齐校验。应用 ID 为 `com.wenote.desktop`，版本 `1.8.0`，ABI 为 `arm64-v8a`。 |
| GHCR OCI Registry API | 镜像 `ghcr.io/invokerw/we-note:v1.8.0` 的索引为 `sha256:c1d4fc7116d14ff77af3c850058c6be5a7810637aba555a94b3417f0fe5fa9ec`。`amd64` 和 `arm64` 两个镜像的版本及提交标签均与 `v1.8.0@f904ad6` 一致。发布作业在两种架构逐一启动容器并通过网页、健康和登录门槛检查。 |

## 跨平台验收与交付

- 发布标签 `v1.8.0` 在 Windows、macOS 和 Linux 的桌面与网页验收全部通过。Windows 首次在 `desktop-close.mjs` 点击导图「主题」时触及 5 秒超时，同一提交复跑退出 0。[标签验收](https://github.com/invokerw/we-note/actions/runs/48211692196)
- 同次推送的 `main@56d16a8` 在 macOS 和 Linux 通过。Windows 的两次作业均在 `assistant-credentials.mjs:75` 的 `restart` 等待页面 `load` 超过 5 秒，两次调用分别来自第 84 和 120 行。该主线作业结论为失败。[主线验收](https://github.com/invokerw/we-note/actions/runs/48211692237)
- 2026-12-09 `DELIVERED`。受测提交 `f904ad6085b7e3e7e533ea71db9782a91d547e05`。正式包及服务镜像已公开，任务分支、worktree 和本机 18880 验收服务保留至用户验收。
