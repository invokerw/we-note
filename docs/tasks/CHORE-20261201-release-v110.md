# WeNote v1.1.0 发布

用户要求「打一个新的release版本吧」。2026-12-01 在 `main@078d913` 创建任务 `CHORE-20261201-release-v110`，分支 `codex/chore-release-v110-20261201`，worktree `/Users/weifei/code/we-note-CHORE-20261201-release-v110`。登记 PLANNED，按发布请求转为 IN_PROGRESS。

## 范围与验收

发布主线已合入的邀请邮件验证、GM 站点公开地址、Windows 路径显示、助手读取公开网页四项变更。沿用五平台发布配置，按用户补充将最低登录及同步客户端版本设为 1.1.0，准备 v1.1.0 的五平台安装包及双架构服务端镜像。在任务分支验收，检查升级演练、Go 测试、发布门槛、Actions 构建和 GitHub Release 附件。

## 升级及回滚

停写备份 v1.0.0 数据卷、部署配置及外置对象，升级镜像复用原数据，检查原会话、既有笔记读写和重启恢复，检查旧版升级提示。退回 v1.0.0 前保存新写入，以旧镜像及升级前备份副本恢复。版本说明见 `docs/releases/v1.1.0.md`。

## 候选版验证与自审

- 将上版 `tests/release/check-web.py` 的最低版本和 iPhone 断言用于主线，首次单测退出 1，镜像缺少默认门槛。整合上次发布分支后 `python3 tests/release/check-web.py` 六项全过，`cargo metadata --locked --no-deps --format-version 1` 和 `git diff --check` 均退出 0。
- `go test ./...`（`services/api`）全部通过。由 `git archive v1.0.0 services/api` 编译旧服务，运行 `python3 tests/release/client-upgrade.py dist/v100-api dist/local/wenote-api` 退出 0，旧账号和会话可用，原笔记可读，不支持的写入被拦截，支持的编辑在重启后完整保留。
- `VITE_WENOTE_CLIENT_VERSION=1.1.0 WENOTE_MIN_CLIENT_VERSION=1.0.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.1.0 ./scripts/local.py start --port 18210` 构建并启动，验收入口 http://localhost:18210，PID 69859，数据 `services/api/data/`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。
- `python3 tests/release/check-login.py http://localhost:18210 1.1.0` 和 `WENOTE_TEST_ORIGIN=http://localhost:18210 node apps/web/tests/client-upgrade.mjs` 退出 0，覆盖新旧版本、升级链接和网页刷新。自审核对两个 Rust 包、Web、原生及 iOS 版本，最低版本保留为 1.0.0。

## 需求变更

用户补充「最低客户端使用1.1.0」。验收条件更新为正式镜像和部署示例默认要求 1.1.0，1.0.0 和未报告版本的登录、笔记写入和同步请求获得 426，并返回 v1.1.0 升级链接。1.1.0 可登录和读写上一正式版数据。发布号沿用本次准备中的 v1.1.0。

原候选构建 46630183053 在 Release 创建前取消。调整前 `check-web.py` 和 `check-login.py` 均按预期退出 1（仍报告 1.0.0）。更新镜像、Compose 和文档后，`python3 tests/release/check-web.py` 六项通过，`python3 tests/release/client-upgrade.py dist/v100-api dist/local/wenote-api` 通过。`./scripts/local.py start --port 18210` 使用 1.1.0 门槛重建后 PID 71170，`check-login.py` 和 `client-upgrade.mjs` 全部通过。`node --test apps/web/tests/assistant-web-search.test.mjs` 14 项通过。自审确认 1.0.0 和缺版本的读写及同步门槛与正式镜像说明一致。

## 正式构建修复

构建 46630471737 的 Android `buildSrc` 插件从 Gradle Plugin Portal 解析 Kotlin 2.3.21 失败，同一依赖可从 Maven Central 获取。验收 46630471792 在页面重载后还未渲染助手开关就判断面板状态，随后等待「模型设置」超时。验收要求补充为 Android 插件依赖从正式仓库解析，浏览器测试等待实际开关就绪再打开面板。

2026-12-03 按用户要求移除本机 worktree。提交 `5efe3d9` 保存在本地任务分支。5 个安装包与 GitHub Release 的 SHA-256 一致，验收数据库、日志和校验脚本已备份在 `release-v110/`。[本机验收备份](../../dist/acceptance-backups/worktrees-20261203.tar.gz)
