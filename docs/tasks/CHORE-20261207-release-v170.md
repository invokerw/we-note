# WeNote v1.7.0 发布

> push 并打一个新的release吧

2026-12-07 从本地 `main@4fee009` 登记 `PLANNED`，按发布请求进入 `IN_PROGRESS`。类型为 `chore`，影响 Web、桌面、Android、iOS 和服务镜像。在 `codex/chore-release-v170-20261207` 分支验收，工作树为 `/Users/weifei/.codex/worktrees/chore-release-v170-20261207/we-note`。

## 发布范围和验收条件

上一正式版为 `v1.6.0`（`4186a4c`）。本地主线和远端 `main@3ab0d88` 从 `281df9d` 分叉。发布提交须包含两边的历史和功能，使用新标签 `v1.7.0`。

- 收录 Markdown 输入 `[[` 选择文件、可视化编辑器的「笔记链接」菜单、Mermaid 预览和五种新增代码块语言。[双链提示](FEAT-20261206-markdown-wikilink-picker.md) · [菜单入口](FEAT-20261207-visual-slash-wikilink-picker.md) · [图表和代码块](FEAT-20261207-markdown-mermaid-visual-editor.md)
- 保留 v1.6.0 的 Markdown 主题、工具栏、图片插入与思维导图外观。通过两边的编辑器回归和 Web、桌面前端构建。
- 对齐 Web、Rust、Tauri、iOS、API 和服务镜像的版本。从 v1.6.0 实际构建服务，使用旧账号、会话和笔记测试升级、低版本门槛、写入与重启。
- 推送受测分支和附注标签，用仓库 Release 工作流构建五平台安装包、两种架构的镜像和桌面更新清单。核对公开发布状态、下载附件、更新签名和镜像。

## 兼容性、升级和回滚

沿用 v1.6.0 的 SQLite、Blob、配置密钥、Markdown 文件和同步协议。双链写作功能使用已有 `[[路径]]`，图表使用标准 Mermaid 代码围栏。服务镜像默认最低客户端为 `1.1.0`，低于门槛或缺少版本时返回 HTTP 426 并提供发布页入口。

自托管站点停写后备份完整数据卷、外部对象存储和部署配置，再替换镜像并检查 `/healthz`、登录、旧笔记读写与重启。回滚时保全升级后写入，以 `v1.6.0` 镜像、原配置和升级前备份副本启动。演练只使用临时独立实例、回环端口和测试数据。

## 候选版本验证

合并提交 `d543279` 的父提交为 `4fee009`、`3ab0d88`。自审处理了四个编辑器源码文件和开发账本的冲突，组合了主题高亮、附件插入书签、查找、双链键盘操作和 Mermaid 预览。相对 v1.6.0，服务存储和同步核心的实现差异为空。

| 命令或操作 | 退出码 | 结果 |
| --- | --- | --- |
| Python 校对两个 Cargo 包及锁文件、Web、Tauri、iOS、API、Docker 和 README 的版本 | 1 → 0 | 12 处从 `1.6.0` 更新到 `1.7.0`。`cargo metadata --offline --locked --no-deps --format-version 1` 返回两个 `1.7.0`。 |
| `go test -mod=readonly ./...`（`services/api`） | 0 | 全部服务端包通过。 |
| `python3 tests/release/client-upgrade.py dist/release-check/wenote-api-v160 dist/local/wenote-api` | 0 | 从 `git archive v1.6.0 services/api` 编译旧服务，旧会话、原笔记和跨重启写入均验证通过，低版本写入被拒绝。 |
| `python3 tests/release/check-login.py <临时实例> 1.7.0` | 0 | 缺少版本号和 1.0.0 请求收到 426、最低版本 1.1.0 和 v1.7.0 发布页。 |
| `python3 tests/release/check-web.py`、`node --test tests/release/desktop-updater.mjs` | 0 | 8 项镜像和平台配置检查、桌面清单和签名测试通过。 |
| `./scripts/local.py start --port 18770`、`bash scripts/check-release-web.sh http://localhost:18770`、`npm run build:desktop --prefix apps/web` | 0 | Web、桌面前端生产构建和网页探针通过。 |
| `node --test --test-concurrency=2 tests/*.test.mjs`（`apps/web`） | 0 | 66 项通过。 |
| `node apps/web/tests/native-editors.mjs`、`node apps/web/tests/desktop-close.mjs` | 0 | 网页与本地库双链选择、斜杠菜单、保存以及思维导图回归通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18770 node apps/web/tests/phase2.mjs` | 0 | Mermaid 编辑、预览、源码切换、语言选择和旧笔记字节回归通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18770 node apps/web/tests/markdown-toolbar.mjs` | 1 → 0 | 原测试在 macOS 使用了错误的重做快捷键，并在选区、预览或响应式布局更新前断言。在正确的交互完成后检查，保留原预期。最终脚本连续两次通过。 |
| `python3 apps/web/tests/android-assistant-header.test.py`、`git diff --cached --check` | 0 | 模拟器辅助脚本和暂存差异检查通过。 |

本机 Web 验收实例为 `http://localhost:18770/`，PID `13588`，数据位于任务工作树 `services/api/data/`，日志位于 `dist/local/server.log`。普通账号 `release-170@example.invalid` 已实际登录，库中有「示例.md」「目标.md」。可在本工作树运行 `./scripts/local.py status` 或 `./scripts/local.py stop`。Web 产物在 `apps/web/dist/`，桌面前端在 `apps/client/dist/`。正式下载和部署步骤见[发布说明](../releases/v1.7.0.md)。

## 正式发布和验收交付

2026-12-07 15:31（北京时间）GitHub 将 `v1.7.0` 公开并列为 Latest，状态转为 `DELIVERED`。发布分支和附注标签通过同一次 `git push --atomic` 推送，远端标签解析到 `e46469c2f68f2aeb751900ddd85bbd410d7893f7`。Windows、macOS Universal、Linux、Android、iPhone、服务镜像和发布作业共七项全部成功。[下载和升级说明](https://github.com/invokerw/we-note/releases/tag/v1.7.0) · [发布构建](https://github.com/invokerw/we-note/actions/runs/47771001725)

- 下载全部 9 个附件，逐个核对大小和 GitHub 提供的 SHA-256，并检查五平台包结构、macOS 双架构可执行文件、DMG 完整性、iPhone 包内版本和 Linux DEB 版本。Android 发布作业验证 APK 签名，下载件中的签名证书与 v1.6.0 匹配。本机正式包位于主工作区的 `dist/v1.7.0/`。
- 使用发布公钥独立核实 macOS 和 Windows 更新包的 Minisign 签名、受信版本和三个更新目标。匿名稳定入口返回的 `latest.json` 与公开附件逐字节相同，SHA-256 为 `6bc93a5d17e508d2e9b537871ec0dd9bfc95bc60cd579e027797e812a85abb02`。Windows、Intel Mac 和 Apple 芯片 Mac 的更新安装验收全部成功。[桌面更新安装](https://github.com/invokerw/we-note/actions/runs/47771001506)
- 匿名读取 GHCR 的 OCI 索引和架构配置，`ghcr.io/invokerw/we-note:v1.7.0` 的索引摘要为 `sha256:d44092d33c5c5540482fc1bc90f23b7af7449d9f46e3a23732534cbed36270c4`。`linux/amd64` 和 `linux/arm64` 的源码均为 `e46469c`，两端的服务版本、最低客户端和升级入口正确，CI 已分别启动并验证登录门槛。
- 从普通验收账号登录后，在同一篇「工具栏与双链.md」中选择双链目标，使用 v1.6.0 工具栏的「更多 → Mermaid 图表」，再保存和重开。服务端返回的 Markdown 同时保有双链和代码围栏，重开后图表显示正常。
- 发布分支同一提交的 Windows、macOS、Ubuntu 桌面与 Web 验收全部通过。[分支验收](https://github.com/invokerw/we-note/actions/runs/47771001351)
- 标签验收首轮 Ubuntu 在助手搜索设置的窄屏布局断言失败。同一提交的分支验收和本地复测通过。重跑标签作业后，Ubuntu、macOS 和 Windows 三项验收全部通过。[标签验收复测](https://github.com/invokerw/we-note/actions/runs/47771001662/attempts/2)

## 用户验收

2026-12-07 用户确认「验收通过，合并并推送 main」。本轮验收的标签为 `v1.7.0`，提交为 `e46469c`，任务记为 `ACCEPTED`。

## 主线合并

2026-12-07 本地 `main` 从 `4fee009` 快进至验收记录 `58dbb90`，包含原远端主线 `3ab0d88` 和发布标签 `v1.7.0` 对应的提交 `e46469c`。标签之后仅更新验收记录和开发账本。任务记为 `MERGED`。

本次验收服务已停止，已确认端口 `18770` 关闭，任务工作树和本地任务分支已移除。9 个已校验的正式附件保存在主工作区的 `dist/v1.7.0/`。
