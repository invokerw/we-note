# WeNote v1.3.1 发布

> 基于当前main打一个新的release吧

2026-12-02 从本地 `main@54396082830306c9071e52b73f0a2a32e31ca598` 登记为 `PLANNED`，按发布请求转为 `IN_PROGRESS`。本任务为 `chore`，涉及 server、web、desktop、android、iOS。验收分支 `codex/chore-release-v130-20261202`，worktree `/Users/weifei/.codex/worktrees/release-v130/we-note`。

## 发布范围与验收条件

上一正式版 `v1.2.1` 发布于独立的标签提交 `607d7ec`。本次包含兼容功能更新，初始候选为 `v1.3.0`，最终发布目标为 `v1.3.1`，包含[桌面自动更新与 Windows 长路径附件](FEAT-20261202-desktop-updater.md)、[助手密钥与搜索模型](FEAT-20261201-assistant-account-key.md)和[手机同步设置面板](BUGFIX-20261202-android-device-sync-settings.md)。

- 在候选分支验证网页、客户端、镜像和服务端版本。用 v1.2.1 写入的 SQLite、Blob 和账号会话核对原笔记、读写和重启恢复。默认最低版本 `1.1.0` 可登录，缺少版本或 `1.0.0` 收到 426 和下载地址。
- 发布五个平台手动包、Mac 和 Windows 的更新包及其签名、稳定入口 `latest.json`，核对附件摘要和真实签名。验证 Linux amd64 和 arm64 服务镜像。
- GitHub Release 公开说明、独立 Web 服务、客户端访问方式和回滚路径可供验收。标签触发的构建和发布结果记在本页。

服务端相对于 v1.2.1 只有报告版本的默认值变化。升级复用 SQLite、Blob 和原有 `settings.key`。先备份数据卷、配置和外部对象，替换镜像，读写旧笔记并重启验证。回滚先另存新写入，再用旧镜像和升级前的备份副本启动。旧桌面客户端先手动覆盖安装首个带更新公钥的版本。最终版本的操作见[发布说明](../releases/v1.3.1.md)。

## 验证记录

- 首轮候选误将上版版本号当作最低客户端版本。运行 `python3 tests/release/check-web.py ReleaseWebTest.test_release_login_floor_and_iphone_package` 时，v1.2.1 标签的既有断言退出 1。按上一版默认值恢复镜像、Compose 和登录检查，验收覆盖门槛边界。
- `git archive v1.2.1 services/api` 编译旧服务后，`python3 tests/release/client-upgrade.py dist/previous/wenote-v1.2.1 dist/local/wenote-api` 退出 0。门槛版本登录、旧会话读取、拒绝低版本写入与同步、编辑后重启读回均通过。
- `go test -mod=readonly ./...`（`services/api`）、`python3 tests/release/check-web.py`（6 项）、`node --test tests/release/desktop-updater.mjs`、`cargo metadata --offline --locked --no-deps --format-version 1` 均退出 0。YAML 的工作流依赖、Bash 语法及 `plutil -lint` 通过。
- `./scripts/local.py start --port 18730` 构建 Web 和 API 成功。使用 `WENOTE_MIN_CLIENT_VERSION=1.1.0` 和此版本的发布页，在 `http://localhost:18730/` 运行 `tests/release/check-login.py`、`scripts/check-release-web.sh` 和 `apps/web/tests/client-upgrade.mjs` 均退出 0。服务日志 `dist/local/server.log`，数据 `services/api/data/`，停止命令为本 worktree 的 `./scripts/local.py stop`。
- `npm run build:desktop --prefix apps/web`、29 项助手单测及 Chrome 的 `desktop-updater.mjs`、`android-entry.mjs`、`ios-entry.mjs` 各自退出 0。桌面正式签名环境已配置，标签 `v*.*.*` 可以部署。
- `cargo test --locked --workspace --lib` 在本机通过 14 项，1 项依赖公网的用例按原配置跳过。额外演练用 v1.2.1 写入真实 PNG、引用图片的 Markdown、历史版本和加密助手设置。在 v1.3.0 使用旧会话读回原图和历史正文，再次重启后读回新编辑、原密钥和搜索模型。
- Chrome 使用普通账号 `release-130@example.invalid` 登录 `http://localhost:18730/?vault=9w1krpfv` 并找到 `发布验收.md`。实例 PID `61667`，验收密码随本地交付提供。
- 标签 `v1.3.0` 的提交 `d869902b29f7913a9e0aa82f3063a0ec7ba8f6e6` 包含本地主线基线和 v1.2.1 标签。在受测候选 `b0dd5d2` 接入上版历史后，`git diff --cached --quiet -- . ':(exclude)docs'` 退出 0，集成差异仅含上一版发布文档和任务索引。

## 修正 macOS 通用包检查

`v1.3.0` 的桌面/Web 验收三平台通过（Windows 导航的 5 秒超时在同一提交重试后通过）。发布运行 `46873460410` 的 Mac 首次排队因托管 runner 容量取消，重试成功生成 DMG、更新归档与签名。在 job `143443174500` 中，Apple `lipo` 将位于 `-verify_arch` 后的可执行文件路径当作架构参数，退出 1。GitHub Release 发布步骤跳过。

原任务继续在此 worktree 验收。上一次公开版本为 `v1.2.1`。已推送的 `v1.3.0` 标签与服务镜像保留作构建记录。发布目标改为 `v1.3.1`，新增验收条件为实际运行工作流中的架构校验，双架构文件通过、单架构文件被拒绝。最终标签须以同一提交重新生成五平台包、镜像和桌面清单，并核对公开下载。

- 新回归先在旧工作流失败。修正后，`tests/release/check-web.py` 的 7 项检查通过。Xcode 实际编译了通用、Intel 单架构和 Apple Silicon 单架构的 Mach-O，正式打包脚本仅放行同时包含两个架构的文件。工作流 YAML、Bash、iOS plist、Cargo 锁文件和桌面签名清单单测通过。
- 用 v1.3.1 重建本地验收服务（端口 `18730`，PID `65523`）。重新执行从 v1.2.1 数据和旧会话升级的演练，登录门槛、保存和重启均通过。Chrome 用原验收账号打开了 `发布验收.md`。

## 正式发布与交付

2026-12-02 20:49（北京时间），GitHub 将 `v1.3.1` 公开并标记为 Latest。远端标签指向 `3edc53c7e62bc74563437d89d708b09342b2d03b`，包含本地 `main@5439608`。任务状态为 `DELIVERED`。[正式版与五平台下载](https://github.com/invokerw/we-note/releases/tag/v1.3.1)

- 两条工作流均在该提交通过。GitHub 首轮未分配 macOS 托管机器，在原标签上重试相应作业后通过。镜像在两个架构上分别启动，通过健康、Web、版本门槛和登录检查。[发布构建](https://github.com/invokerw/we-note/actions/runs/46879788881) · [三平台桌面与 Web 验收](https://github.com/invokerw/we-note/actions/runs/46879788924)
- 从公开 Release 下载全部 9 个附件，逐一核对文件大小与 GitHub 的 SHA-256。DMG 通过 `hdiutil verify`，Mac 更新包内的可执行文件包含 `x86_64` 与 `arm64`。DEB 的控制文件记录 `amd64` 和 `1.3.1`。Android 包通过构建时签名校验，下载件包含 ARM64 原生库。iPhone IPA 内为 `com.wenote.ios`、iPhoneOS、ARM64、版本 `1.3.1`。
- 使用正式更新公钥和 `minisign` 验证下载的 Windows EXE 和 Mac 更新归档，校验签名中的受信版本。重新生成的三平台清单与匿名访问的稳定入口一致，`latest.json` 的 SHA-256 为 `15822bab16fec5d08dcf52debdc78c5f5da0c2ee7b68855f40a6273c7237111a`。[桌面更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json)
- 独立读取公开镜像 `ghcr.io/invokerw/we-note:v1.3.1`，OCI 索引摘要为 `sha256:5251df9e14b632172d5383dfb8cd3df6bfb898616b853130fc5bdbe909d07283`。两份架构配置均指向标签提交，服务版本为 `1.3.1`，最低客户端版本为 `1.1.0`，升级提示指向正式发布页。
- 在最终二进制上从 v1.2.1 重做带附件的升级演练。用旧会话读回原 PNG、引用它的 Markdown 和历史版本，保存编辑，再次重启读回正文及账号加密保存的助手 Key 和搜索模型。

本机验收时，用交付消息中的普通账号 `release-130@example.invalid` 登录并打开 `发布验收.md`。独立实例 PID 为 `65523`，服务日志 `dist/local/server.log`，需要停止时在本任务 worktree 执行 `./scripts/local.py stop`。[本机验收入口](http://localhost:18730/?vault=9w1krpfv)

已核验的正式附件保存在本 worktree 的 `dist/v1.3.1/`。Mac 可执行 `open dist/v1.3.1/WeNote-v1.3.1-macos-universal.dmg`，Windows 运行 x64 EXE，Linux 安装 amd64 DEB，Android 安装 ARM64 APK，iPhone IPA 自行签名后安装。macOS 和 Windows 从 v1.2.1 或更早版本升级时先覆盖安装一次，后续可从「个人设置 → 客户端更新」进入。

2026-12-03 按用户要求移除本机 worktree。交付提交 `abb0426` 已在本地 `main`。9 个发布附件与 GitHub Release 的 SHA-256 一致，验收数据库、日志和校验脚本已备份在 `release-v130/`。[本机验收备份](../../dist/acceptance-backups/worktrees-20261203.tar.gz)
