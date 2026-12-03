# WeNote v1.4.0 发布

> 基于当前main分支，打一个新的release吧

2026-12-03 在 `main@b10fb0701d956a4f10b6ab086683bca4d343bf72` 登记 `PLANNED`。类型 `chore`，影响 server、web、desktop、android 和 iOS。验收分支 `codex/chore-release-v140-20261203`，worktree `/Users/weifei/.codex/worktrees/release-v140/we-note`。

## 发布范围与验收条件

GitHub 上一正式版为 `v1.3.1`（`3edc53c`）。本次纳入主线已验收的[阅读密码](FEAT-20261203-reading-password.md)和[文件批量整理](FEAT-20261203-batch-entries.md)。发布分支从本地主线创建，接续上一版的五平台发布流程、签名更新和安装包校验。新增功能采用次版本 `1.4.0`，安装包、网页、镜像和 API 的版本须一致。

- 从 v1.3.1 编译原版服务并写入样本，升级时沿用 SQLite、Blob 和密钥。候选服务应能使用旧会话读回原笔记、编辑和重启；原有文件初始无保护。验证设置阅读保护、旧协议同步限制以及批量移动和撤销。
- 发行镜像沿用最低客户端 `1.1.0`。校验支持版本可登录，低版本和无版本客户端收到 426 和发布页。发布说明应给出备份、升级顺序及恢复过程。回滚前保存新写入，使用 v1.3.1 镜像和升级前的备份副本，避免旧服务暴露新增的受保护内容。
- 验证 macOS、Windows、Linux、Android 和 iPhone 安装包，以及签名、`latest.json` 和双架构服务镜像。发布后复核公开附件的 SHA-256、更新签名、镜像架构、发布状态和标签提交。
- 本任务 worktree 提供独立 Web/API 验收实例、端口、数据、日志及可登录账号，保留任务分支以供验收。

## 验证与交付记录

2026-12-03 按发布请求转入 `IN_PROGRESS`。先核对主线与上一版的发布配置，随后验证版本元数据、运行 Go 与 Rust 回归、旧数据升级演练和 Web 构建。五平台安装包及镜像由正式标签触发构建。

- 基线版本断言以状态 1 退出，`tauri.conf.json` 的默认值为 `0.1.0`。上一正式标签独有五平台编排、Android Gradle 配置、Mac 双架构检查、版本门槛及已发布的说明。接入 `v1.3.1` 及其纯文档交付提交 `abb0426`，保留账本两边的任务行和主线的 Apple 设备配置。客户端、API、Rust 工作区与镜像的版本元数据统一到 `1.4.0`。[公开发行说明](../releases/v1.4.0.md)
- `go test -mod=readonly ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync`、`cargo metadata --offline --locked --no-deps --format-version 1` 均退出 0。Tauri、Apple plist 和工程、Web、Go、Docker、Cargo 锁文件和最低版本逐项核对通过。
- `python3 tests/release/check-web.py` 7 项、`node --test tests/release/desktop-updater.mjs apps/web/tests/batch-entries.test.mjs` 4 项均通过。`./scripts/local.py start --port 18740` 和 `npm run build:desktop --prefix apps/web` 退出 0，任务实例使用最低客户端 `1.1.0` 与本版下载页，`scripts/check-release-web.sh` 及 `tests/release/check-login.py` 通过。
- 由 `git archive v1.3.1 services/api` 编译原版二进制。`python3 tests/release/client-upgrade.py dist/release-check/previous/wenote-v1.3.1 dist/local/wenote-api` 退出 0。`python3 dist/release-check/upgrade-v140.py` 使用旧版创建带真实 PNG 和历史正文的库。首次试跑发现样本没有目标目录，补入目录后全程通过。旧会话、文件 ID、编辑及重启、逐字节附件和 `settings.key` 均保留。原库初始无保护，移动与撤销成功，开启保护后原协议同步得到 426、锁定的正文得到 423。用 v1.3.1 在升级前的备份副本上读回正文、历史和图片，两份数据库完整性检查通过。
- 在临时站点用 Chrome 运行 `node apps/web/tests/batch-library.mjs`、`node apps/web/tests/reading-password.mjs`，混选、草稿、冲突、撤销、三种触屏入口、文件和目录解锁通过。此次浏览器回归覆盖无收件箱路径，邮件重置由 Go 权限与邮件测试覆盖。单跑 `cargo test --offline --locked -p wenote-sync --test reading sync_defers_locked_edits_then_uploads_after_unlock -- --ignored` 退出 0。

## 发布执行

- 自审逐项比较当前主线、前版发布分支、工作区及 Cargo 锁文件。`git diff --cached --check` 与 `git diff --check b10fb07..d4e17ff` 通过。客户端、服务器、构建和文档均来自已验证的候选，附注标签 `v1.4.0` 指向 `d4e17ff785344ebff7123baf810686f95a9b2743`，该提交包含本地 `main@b10fb07` 和 `v1.3.1`。
- 普通验收账号 `release-140@example.invalid` 已使用 Chrome 从表单登录，打开「发布验收.md」并解锁「受保护/计划.md」。[本机笔记库](http://localhost:18740/?vault=t338cmff) 使用独立端口 18740、PID `66032`、日志 `dist/local/server.log`、数据 `services/api/data/`。可从本 worktree 执行 `./scripts/local.py status` 或 `./scripts/local.py stop`。验收凭据保存在本机受限文件 `dist/local/release-acceptance.json`。
- 首次向 `invokerw/we-note` 推送 `refs/tags/v1.4.0` 时，本机自动审批要求单独确认公开目的地及标签所含本地提交历史。此时仅本地标签已创建，正式构建等待推送。
