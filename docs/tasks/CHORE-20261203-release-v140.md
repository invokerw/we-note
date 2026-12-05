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
- 用户明确确认公开发布至 `invokerw/we-note` 后，标签推送成功。`git ls-remote` 核对远端标签对象 `6e8bf32` 和目标 `d4e17ff`。[发布构建](https://github.com/invokerw/we-note/actions/runs/47080662800)及[桌面与 Web 验收](https://github.com/invokerw/we-note/actions/runs/47080662636)均运行在该提交上。

## 发布后的浏览器验收

GitHub 已于 2026-12-03 18:08（北京时间）公开 `v1.4.0`。五平台构建、镜像及发布作业全部通过。并行桌面/Web 验收的 Ubuntu、Windows 作业在 `apps/web/tests/sync-conflicts.mjs:64` 的手机「打开个人设置」超时。本机在标签对应前端直接执行 `node apps/web/tests/sync-conflicts.mjs` 以相同位置退出 1。追加验收条件为核对真实原生阅读状态返回值、让原有同步冲突操作在标签前端完整通过，并复跑三平台验收。若原因局限于测试夹具，则在本任务分支修正夹具并核对客户端和服务镜像仍来自受测标签。

- 三个平台首次验收均停在同一行。临时监听 Chrome `pageerror` 复现 `Cannot read properties of undefined (reading 'map')`。同步冲突夹具用通用 `{}` 回答新增的 `reading_state` 调用。实际 SQLite/API 的空规则、本地 Rust 旧服务兼容分支及离线投影都提供 `rules` 数组。补齐夹具的无保护阅读状态，原有桌面、手机设置、合并冲突及正文断言保持完整。在原前端直接运行 `node apps/web/tests/sync-conflicts.mjs` 退出 0。`cargo build --offline --locked --workspace`、`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 及 `cargo test --offline --locked --workspace --lib` 通过（17 项单测通过，1 项依赖公网的用例按既有配置跳过）。
- [发布构建](https://github.com/invokerw/we-note/actions/runs/47080662800) 的 7 个作业均成功。在 GitHub 确认状态为正式版及 Latest，下载 `dist/v1.4.0/` 中全部 9 个附件。`python3 dist/release-check/audit-packages.py dist/v1.4.0 v1.4.0` 验证大小和 SHA-256、Mac 通用包和 DMG 校验、iPhone ARM64 包内版本、Linux amd64 DEB 以及 Windows 安装包。Android 下载件的 `versionCode` 从 `1003001` 升至 `1004000`，签名证书与 v1.3.1 相同，`apksigner verify` 及 `zipalign -c -P 16 4` 通过。
- `node dist/release-check/audit-updates.mjs dist/v1.4.0 v1.4.0` 使用正式公钥独立验证 macOS、Windows 发布字节及签名内的版本。公开 `latest.json` 的 SHA-256 为 `91fada0fbf5ac7d14f445281bd9576eaafaa520038472f097583797534e4e43c`，匿名稳定入口和指定标签内容一致。`python3 dist/release-check/audit-image.py v1.4.0 d4e17ff785344ebff7123baf810686f95a9b2743` 核验公开 GHCR 镜像的 amd64、arm64 配置、版本、最低客户端及源码提交。索引摘要 `sha256:c7247ed339dd31b45b8eb9ac4eb69f00d62965e54d2b9144a3c8e1436e1e2be2`，两份镜像均通过 CI 实际启动与登录检查。[正式版及五平台下载](https://github.com/invokerw/we-note/releases/tag/v1.4.0)
- 首个仅测试修正 `1bb9085` 在三个系统复测。Ubuntu 已通过原同步冲突步骤，随后 `apps/web/tests/batch-library.mjs:481` 的窄屏长文件名样本没有触发预期换行。补充条件为让样本在不同桌面字库模拟的手机视口都足够长，以文字矩形实际纵向位置验证两行，并保留复选、图标、溢出及点击目标断言。
- `python3 dist/release-check/batch-browser.py --baseline` 退出 0，原样本在本机 Android 与 iPhone 模拟视口均分两行，Ubuntu 的同一断言已在托管 runner 上失败。用包含可换行英文词组的较长路径和最后一行中心点重跑 `python3 dist/release-check/batch-browser.py` 退出 0，覆盖三种触屏入口。独立的[桌面自动更新安装验收](https://github.com/invokerw/we-note/actions/runs/47085628556)也全部通过，覆盖 Windows、Intel Mac 和 Apple 芯片 Mac。

## 任务分支验收

- 公开标签 `v1.4.0` 指向 `d4e17ff`。`codex/chore-release-v140-20261203` 的受测提交为 `919d788`。`git diff --exit-code v1.4.0 156083d` 排除两个已复核的浏览器测试文件后退出 0。两项修正均已在本地任务分支集成。`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 在第二项修正后再次退出 0。Ubuntu 24.04、Windows 和 macOS 的构建、单测及端到端验收均通过。[三平台复测](https://github.com/invokerw/we-note/actions/runs/47088281576)
- 在[本机笔记库](http://localhost:18740/?vault=t338cmff)用 `release-140@example.invalid` 登录，打开「受保护/计划.md」并输入验收阅读密码，再进入选择模式混选文件与文件夹，移动后点撤销，可核对原路径和内容。登录及阅读密码见本次交付消息或本机 `dist/local/release-acceptance.json`。已校验的安装包保存在任务 worktree 的 `dist/v1.4.0/`。[GitHub 下载与升级说明](https://github.com/invokerw/we-note/releases/tag/v1.4.0)
- 2026-12-03 完成自审，状态记为 `DELIVERED`。核对正式标签、已公开的 9 个附件、双架构服务镜像、三个桌面更新安装作业和三平台浏览器回归。交付前通过本机服务再次登录并确认笔记库已有一条阅读保护规则。任务分支、工作目录和验收实例保留至用户验收。

## 用户验收与合并

2026-12-03，用户确认「验收完毕」。已验收的交付提交为 `85a591c`，公开发布标签 `v1.4.0` 对应 `d4e17ff`。任务状态转为 `ACCEPTED`。合并前，本地 `main@b10fb07` 为交付提交的祖先，两个工作区均干净，可直接快进合并。

- 本地 `main` 从 `b10fb07` 快进至 `220a371`。`git merge-base --is-ancestor` 核实交付提交 `85a591c`、复测提交 `156083d` 及正式标签提交 `d4e17ff` 均已合入。产品文件与交付提交完全相同，主工作区的桌面更新和批量整理测试 4 项通过。已再次核对远端附注标签对象 `6e8bf32` 及其目标 `d4e17ff`。
- 已对照 GitHub 发布记录逐一核验 9 个附件的大小与 SHA-256。停服后的验收数据库、日志、验收脚本和二进制共 33 份，已逐文件核对本机副本，SQLite `quick_check` 返回 `ok`。[本机发布归档](../../dist/acceptance/CHORE-20261203-release-v140-85a591c/) · [附件校验清单](../../dist/acceptance/CHORE-20261203-release-v140-85a591c/SHA256SUMS)
- 2026-12-03 19:04（上海时间）核对清理结果。验收服务 PID `66032` 已停止，端口 `18740` 已释放。两个已合入的本地分支 `codex/chore-release-v140-20261203` 和 `codex/test-release-v140-20261203` 均已删除。原 worktree 干净，处于 `220a371` 的 detached HEAD。Codex 将其作为本聊天的主工作目录，归档操作返回 `The task's primary checkout cannot be removed.`。待聊天移回主检出后可移除该 worktree，再将账本登记为 `MERGED`。
- 2026-12-03 19:18（上海时间）复核，交付提交 `85a591c` 及复测提交 `156083d` 已在本地 `main`。核对发布附件及验收归档后，已移除停在 `220a371` 的 worktree，状态更新为 `MERGED`。
