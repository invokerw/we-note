# WeNote v1.1.0 发布

用户要求「打一个新的release版本吧」。2026-12-01 在 `main@078d913` 创建任务 `CHORE-20261201-release-v110`，分支 `codex/chore-release-v110-20261201`，worktree `/Users/weifei/code/we-note-CHORE-20261201-release-v110`。登记 PLANNED，按发布请求转为 IN_PROGRESS。

## 范围与验收

发布主线已合入的邀请邮件验证、GM 站点公开地址、Windows 路径显示、助手读取公开网页四项变更。沿用 v1.0.0 正式版发布配置和最低登录版本，准备 v1.1.0 的五平台安装包及双架构服务端镜像。在任务分支验收，检查升级演练、Go 测试、发布门槛、Actions 构建和 GitHub Release 附件。

## 升级及回滚

停写备份 v1.0.0 数据卷、部署配置及外置对象，升级镜像复用原数据，检查原会话、既有笔记读写和重启恢复，检查旧版升级提示。退回 v1.0.0 前保存新写入，以旧镜像及升级前备份副本恢复。版本说明见 `docs/releases/v1.1.0.md`。

## 候选版验证与自审

- 将上版 `tests/release/check-web.py` 的最低版本和 iPhone 断言用于主线，首次单测退出 1，镜像缺少默认门槛。整合上次发布分支后 `python3 tests/release/check-web.py` 六项全过，`cargo metadata --locked --no-deps --format-version 1` 和 `git diff --check` 均退出 0。
- `go test ./...`（`services/api`）全部通过。由 `git archive v1.0.0 services/api` 编译旧服务，运行 `python3 tests/release/client-upgrade.py dist/v100-api dist/local/wenote-api` 退出 0，旧账号和会话可用，原笔记可读，不支持的写入被拦截，支持的编辑在重启后完整保留。
- `VITE_WENOTE_CLIENT_VERSION=1.1.0 WENOTE_MIN_CLIENT_VERSION=1.0.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.1.0 ./scripts/local.py start --port 18210` 构建并启动，验收入口 http://localhost:18210，PID 69859，数据 `services/api/data/`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。
- `python3 tests/release/check-login.py http://localhost:18210 1.1.0` 和 `WENOTE_TEST_ORIGIN=http://localhost:18210 node apps/web/tests/client-upgrade.mjs` 退出 0，覆盖新旧版本、升级链接和网页刷新。自审核对两个 Rust 包、Web、原生及 iOS 版本，最低版本保留为 1.0.0。
