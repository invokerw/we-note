# WeNote v1.6.0 发布

> 打一个新的release吧

2026-12-06 从 `main@5666ef4` 登记并开始发布。任务分支为 `codex/chore-release-v160-20261206`，工作区为 `C:/Users/78485/.codex/worktrees/release-v160-20261206/we-note`。上一正式版为 `v1.5.0`（`55efcc4`），远端主线基线为 `281df9d`。

## 范围与验收

收录已合入主线的两项功能。[Markdown 主题与快捷工具栏](FEAT-20261206-markdown-toolbar.md) · [思维导图外观与布局](FEAT-20261205-mind-appearance.md)

- 对齐 Web、Tauri、Rust、Apple 工程、API 和镜像元数据。用同一提交构建五平台客户端和双架构服务镜像。
- 从旧版数据库、笔记和会话实际升级，验证支持的客户端能读写，低于门槛的请求收到 HTTP 426。运行相关前端与发布回归。
- 通过附注标签触发现有发布流程，核对公开 Release、安装包、签名更新清单与镜像。

## 兼容性与升级

Markdown 主题保存在用户的 Markdown 偏好中，思维导图外观随导图文件保存。数据库、Blob、配置密钥及同步协议沿用 v1.5.0。默认最低客户端版本为 `1.1.0`。自托管站点先暂停写入、备份数据卷、外部对象存储和部署配置，换用新版镜像后检查健康端点、旧笔记和附件。回滚前另存升级后的数据，用旧镜像和升级前备份在单独的数据副本上恢复。各平台安装入口和部署步骤见[公开发布说明](../releases/v1.6.0.md)。

## 验证记录

| 分支验证 | 结果 |
| --- | --- |
| 校对 12 处静态版本声明，`cargo metadata --offline --locked --no-deps` | 修改前 12 处均为 1.5.0，修改后均为 1.6.0，两个 workspace 包版本一致。 |
| `npm ci`（Web 和客户端）、`npm run build` 与 `npm run build:desktop`（Web） | 按锁文件安装成功，两份前端生产构建均通过。 |
| `node --test --test-concurrency=2 tests/*.test.mjs`（apps/web） | 59 项通过。 |
| `go test -mod=readonly -ldflags="-s -w" ./...`（services/api） | 全部包通过。为既有恢复脚本测试在临时目录补齐本机 Python 的 `python3` 入口后重跑。 |
| `python tests/release/client-upgrade.py <旧服务> <新服务>` | 从正式提交 `55efcc4` 和当前工作区分别构建 Windows 服务。相同 SQLite 和 Blob 数据上的旧会话和笔记可读取，低版本请求返回 426，支持版本的修改在重启后仍可读。 |
| `node --test tests/release/desktop-updater.mjs` | 使用 Minisign 验证 Windows 和两种 Mac 架构的更新清单、标签地址与损坏包拒绝行为，通过。 |
| `python tests/release/check-web.py` | 本机 7 项通过，1 项需 Apple 工具链的检查由 macOS 发布作业执行。 |
| `git diff --exit-code 55efcc4 -- services/api/internal crates/sync-core/src`、`git diff --check` | 存储和同步核心与上一正式版一致，发布变更通过空白检查。 |

已自审版本元数据和公开说明。用户已确认两项功能验收并要求发布，候选版本交由标签工作流构建。

## 正式发布与下载核验

2026-12-06 13:36（北京时间），GitHub 将 `v1.6.0` 公开为最新正式版。附注标签解析为 `4186a4c8379ea534996213657259984d2dce5d2d`。五个平台的客户端、服务镜像和发布作业全部成功，独立桌面与 Web 验收在 Windows、macOS、Ubuntu 上均通过。[正式版](https://github.com/invokerw/we-note/releases/tag/v1.6.0) · [七项发布作业](https://github.com/invokerw/we-note/actions/runs/47613040029) · [三平台验收](https://github.com/invokerw/we-note/actions/runs/47613039903)

- 从公开 Release 下载全部 9 个附件，逐项核对 GitHub 提供的大小和 SHA-256。Windows 安装包、macOS 双架构应用和 DMG、Linux amd64 DEB、Android ARM64 APK 与 iPhone IPA 均完成包结构检查。iPhone 安装需自行签名。文件保存在主工作区的 `dist/v1.6.0/`。
- 公开稳定更新地址返回下载版 `latest.json` 的相同字节，SHA-256 为 `e0fd1ab0b0fa2d6329a89f55d0298499af7da8849d96ac40faf3bc4237ee6825`。发布说明、两种 Mac 架构和 Windows 更新地址均相符。用仓库的正式公钥验证了两份桌面更新包的 Minisign 签名及受信版本。Android 签名证书与 v1.5.0 一致。
- 匿名读取 GHCR 得到索引摘要 `sha256:afb058c1c641cc0fc04fb26d303c99ea980e12d6c280bf85277866dcdce3b5ec`。两种 Linux 镜像架构均指向 `4186a4c`，服务版本为 `1.6.0`，最低客户端版本为 `1.1.0`，升级入口指向本版发布页。
- 在本机发布构建上运行 `node apps/web/tests/markdown-toolbar.mjs` 和 `node apps/web/tests/native-editors.mjs`，均返回 0，覆盖主题、选区格式、手机控件、偏好同步和导图保存重开。
- 交付时本地 `main` 为 `5666ef4`，远端 `main` 为 `281df9d`。自动审批依据仓库验收约定拒绝提前快进本地主线，发布分支和 worktree 保留，等用户确认发布提交与核验记录后合入。

## 主线合并

2026-12-06 用户确认「合并」后，`main` 从 `5666ef4` 快进至核验记录 `ec97c49`，包含正式标签 `v1.6.0` 对应的发布提交 `4186a4c`。发布任务已归档为 `MERGED`，本地任务分支和临时工作区已移除。9 个正式附件保存在主工作区的 `dist/v1.6.0/`。
