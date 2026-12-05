# FEAT-20261201-client-upgrade-required · 低版本客户端升级提示

| 项目 | 记录 |
| --- | --- |
| 登记与交付 | 2026-12-01，`feature`，`MERGED`，任务分支验收通过 |
| 影响端 | 服务端、Web、桌面、Android、iOS |
| 基线 | `main` 的 `8fe98f696769ac24352ecd5476cb6fdb863a26a4` |
| 分支 | `codex/feature-client-upgrade-required-20261201` |
| 受测实现提交 | `a388cea` |
| 独立 worktree | `/Users/weifei/.codex/worktrees/feature-client-upgrade-required-20261201/we-note` |

## 需求与验收

用户要求“可以不兼容旧版本的客户端，重要的是服务器数据的兼容，低版本客户端连接的时候做一个升级提示吧”，并要求实现 `CLIENT_UPGRADE_REQUIRED`。

- [x] 服务器设置版本门槛后，在登录、刷新、同步和其他 `/api/v1/` 业务处理之前检查 `X-WeNote-Client-Version`。缺失、格式错误或低于门槛时返回 426。错误体 `error` 包含 `code`、`message`、`client_version`、`min_client_version`、`server_version` 和可选 `upgrade_url`。通用错误展示也能显示最低版本和下载路径。
- [x] 达到门槛时进入原鉴权流程。`/healthz`、主页和静态资源仍可访问。
- [x] 网页通过 Ant Design Modal 告知用户最低版本，提供刷新和下载入口。原生客户端经共享 Rust 层发送版本并在登录、同步状态中显示升级文字。
- [x] 给新服务端传入上一正式标签 `v0.1.8` 写出的数据库和笔记。原会话可用，遭拒的写入没有改变原文，新客户端修改后重启读回成功。

## 发布与回滚

1. 开发时检查受影响的数据格式和最低协议要求，在任务中记录演练步骤。本次改动只调整 HTTP 请求处理，SQLite 和 Blob 可以原样升级。
2. 发版时汇总各任务的迁移计划和最低支持版本。先发布能够发送版本头、展示升级提示的客户端，候选镜像使用上版数据运行下方演练。带 `vX.Y.Z` 标签的镜像和客户端使用标签中的版本；正式镜像的升级入口指向该标签的 Release。
3. 部署端在可下载新版后设置 `WENOTE_MIN_CLIENT_VERSION=X.Y.Z`（或传 `-min-client-version`）并重启，网页与登录、同步接口分别验证。门槛独立于发布标签，初次上线留空可以继续接纳旧客户端。Compose 示例支持在 `.env` 设置该值。
4. 若仅需恢复旧客户端连接，清空门槛并重启。若要回退程序，先保存当前数据，换回原镜像，保留已有数据卷及设置密钥。本次版本检查无需恢复备份覆盖上线后的用户编辑。

## 测试与自审

- 红阶段 `go test ./internal/httpapi` 退出 1，缺少版本策略。Rust 聚焦测试退出 101，旧客户端缺少版本头和结构化升级错误。Chrome 测试在弹窗实现前退出 1，页面找不到升级对话框。
- `go test ./...`（`services/api`）、`cargo test --locked -p wenote-sync`、`WENOTE_API=./dist/local/wenote-api node tests/e2e/desktop.mjs` 均退出 0。最后一项包含实际服务端的双设备同步和离线库恢复。
- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`cargo build --locked -p wenote-desktop` 均退出 0。
- `WENOTE_TEST_ORIGIN=http://localhost:18181 node apps/web/tests/client-upgrade.mjs` 退出 0。Chrome 真实登录页先以当前版本连接，然后模拟低版本，核对弹窗、下载地址及刷新恢复。
- `python3 tests/release/client-upgrade.py dist/upgrade-baseline-api dist/local/wenote-api` 退出 0。旧二进制从 `git archive v0.1.8 services/api` 提取的源码构建，演练在临时目录中运行。
- `python3 tests/release/check-web.py` 退出 0，两份标签发布工作流通过 YAML 解析。本机只验证共享原生协议和 macOS 可执行程序，Docker 镜像与 Android、iOS 安装包还需在相应构建环境验收。
- 自审调整了版本门槛随每个标签自动上调的问题，保留按部署决策启用的过渡期。回归覆盖拒绝写入、旧格式数据、后台刷新沿用同一错误处理、网页的下载和刷新入口。`git diff --cached --check` 通过。

## 独立验收环境

以下为验收时的配置和复现命令。该实例已于 2026-12-01 停止。

| 项目 | 入口 |
| --- | --- |
| 实例 | `http://localhost:18181`，PID `17417`，测试服务器版本 `0.2.0`，最低客户端版本 `0.1.0` |
| 验收 | 浏览器打开首页可进入登录；直接打开 `/api/v1/config` 可查看缺少版本头的 426。`curl -H 'X-WeNote-Client-Version: 0.1.0' http://localhost:18181/api/v1/config` 返回 200。上述操作均可匿名进行。 |
| 启动 | `WENOTE_SERVER_VERSION=0.2.0 WENOTE_MIN_CLIENT_VERSION=0.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases ./scripts/local.py start --port 18181` |
| 数据与日志 | `services/api/data/`、`dist/local/server.log`。首次建管理员可用 `services/api/data/setup.token`。 |
| macOS 客户端 | 运行 `./target/debug/wenote-desktop`，选择自定义服务地址 `http://localhost:18181` |
| 停止 | `./scripts/local.py stop` |

2026-12-01 已登记 `PLANNED`，收到实施要求后转为 `IN_PROGRESS`，测试和自审后在任务分支交付 `DELIVERED`。用户于当日确认“验收完毕”，受测实现 `a388cea` 验收通过，记为 `ACCEPTED`。

本地 `main` 已快进至 `744442a`，包含受测实现 `a388cea`。已核对合并后的实现与受测提交一致。2026-12-01 14:52（上海时间），验收服务已停止并释放端口 `18181`，验收数据和日志已留存在主工作区的 `dist/acceptance/FEAT-20261201-client-upgrade-required/`。本地任务分支已删除。Codex 保护当前聊天的主工作目录，任务 worktree 保留在 `744442a`（分离 HEAD），待解除占用后归档。
