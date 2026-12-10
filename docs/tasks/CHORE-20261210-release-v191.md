# WeNote v1.9.1 补丁发布

> 发布

2026-12-10 登记 `CHORE-20261210-release-v191`，类型 `chore`，状态 `MERGED`。用户确认将已验收的 `main` 推送到 `origin/main` 并发布 v1.9.1。候选从 `main@02775fd` 创建，工作树为 `.worktrees/release-v191`，分支为 `codex/chore-release-v191-20261210`。上一正式版为 `v1.9.0@448b047`，修复为 `122ba10`。[修复验收记录](CHORE-20261210-release-v190.md)

## 验收条件

- [x] 远端主线包含已验收的建库重试修复。`git push origin main:refs/heads/main` 退出 0，`47976d3` 快进至 `02775fd`。
- [x] 对齐五端、锁文件和镜像的版本，验证从 v1.9.0 升级后的旧数据、会话、最低客户端门槛及重试路径。
- [x] 「写入默认模板」在加载图标退出动画被禁用时也能连续操作。再次写入保留已有模板和版本。
- [x] 确认切换到笔记库根目录后能选择子目录中的模板。
- [x] 从受测提交创建附注标签，核对正式发布、五端安装包、桌面签名、更新清单和双架构服务镜像。
- [x] 桌面端从新库切回原库时，待目标库就绪后核对已保存的库 ID 与实际选中项。
- [x] 在正式标签上完整执行 Windows 端到端断言，核对发布后复验与标签的产品代码一致，并记录慢启动回归的结果。
- [x] 记录三平台端到端验收结果、发布下载入口和本工作树验收服务。
- [x] 桌面端到端入口在临时 API 延迟 8 秒启动后仍能完成验收，持续无响应的健康检查有截止时间，子进程启动失败或退出时给出具体原因。
- [x] 将慢启动回归纳入常规验收，在 GitHub Windows runner 上验证回归和真实 API 的启动。

## 兼容性和验证计划

本轮发布已验收的建库重试修复，并处理发布回归发现的日记模板按钮无障碍名称问题。数据格式与协议兼容 v1.9.0，最低客户端版本为 `1.1.0`。升级前备份 SQLite、对象、密钥及部署配置，再替换镜像和客户端。核对笔记、附件、原会话、重启后的写入以及低版本的 HTTP 426。回滚时停写并保存升级后快照，使用 v1.9.0 镜像与升级前备份副本验证恢复。

2026-12-10 `PLANNED` → `IN_PROGRESS`。使用工作树的独立端口 18891、数据和日志验证候选。运行版本断言、升级和回滚演练、构建、单测及端到端验收，在同一提交验证 GitHub 发布流水线与各平台成品。

## 本地验证

- `python3.12 dist/release-check/versions.py` 在升级前列出 11 项仍为 `1.9.0` 并退出 1。更新 Rust 包、锁文件、Tauri、iOS、Web、Go 和镜像后，11 项均为 `1.9.1`。
- 工作树构建了 Web、安装版前端和 Go 服务。`go test -mod=readonly ./...`、`cargo test --offline --locked -p wenote-sync`、81 项 Web 单测、桌面更新签名回归和 8 项发布探针均通过。
- 使用 v1.9.0 服务和候选二进制在同一临时数据目录运行 `tests/release/client-upgrade.py`。原会话可打开旧笔记，低版本写入被 HTTP 426 拒绝。支持的客户端能保存修改，重启后可以读回。另用 `dist/release-check/upgrade-resources.py` 验证 Markdown 中的图片与附件原始字节、日记设置和跨库操作，并从升级前快照在 v1.9.0 恢复原笔记与附件。
- 在 18891 实例以普通账号登录 Web 并打开「工作笔记」的 `欢迎.md`。Chrome 中禁用按钮退出动画并令首次建库返回 HTTP 503，确认输入的库名保留、「创建」恢复可用、再次点击后服务端创建成功。发布探针核对版本 `1.9.1`、最低客户端 `1.1.0` 和下载入口。

首轮完整端到端验收在 `journal-settings-sync.mjs` 重复写入默认模板时超时 6500 毫秒。设置窗口已显示首次写入的结果，无法按按钮名再次点击。在本发布工作树补充无动画回归并验证共享日记设置按钮。

主线 macOS 验收在 `journal-templates.mjs:94` 检查根目录中是否列出 `模板/会议.md` 时失败。本机同一用例通过。该断言在下拉列表打开后立即抓取全部选项。复验也遇到连续两次选目录时第二次未更新的问题。候选让验收工具在关闭列表后等待退出动画完成，然后才开始下一次操作，并在同一列表内检查原选择与会议模板。[主线作业](https://github.com/invokerw/we-note/actions/runs/48454006909/job/148837152879)

无动画回归在修复前退出 1。Chrome 的无障碍树在已经写入 2 个、保留 1 个时仍报告 `loading 写入默认模板`。设置明确的按钮名称和 `aria-busy`，写入期间禁用按钮。重建两个前端后同一用例通过，第二次写入保留原来的 3 个模板及其版本。根目录选择用例在隔离实例中连续两轮通过。

`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 在最终候选退出 0。完整流程覆盖桌面与 Android 入口、Web 登录、建库重试、模板写入、切库、编辑、同步、附件、分享和恢复。自审确认客户端变更集中于日记模板按钮和对应验收脚本。已复查发布配置、发布说明和完整暂存差异，`git diff --cached --check` 通过。

## 正式发布

2026-12-10 10:38（北京时间），GitHub 将 `v1.9.1` 公开并设为最新正式版。附注标签指向 `468b67209c6f7116f6228e227303d6ef872af30a`。发布流水线的五端安装包、双架构镜像和发布作业首轮均通过。[正式下载](https://github.com/invokerw/we-note/releases/tag/v1.9.1) · [构建与发布](https://github.com/invokerw/we-note/actions/runs/48456577710)

- 实际下载 9 个发布附件共 90,172,004 字节到主工作区 `dist/v1.9.1/`。逐项核对 GitHub 的文件大小、SHA-256 与下载标签，发布页、桌面更新清单和 `docs/releases/v1.9.1.md` 的说明一致。
- 使用仓库更新公钥和 Minisign 验证 Windows x64 及 macOS 通用更新包的签名。稳定更新入口返回 `1.9.1`，内容与从固定标签下载的 `latest.json` 逐字节一致。macOS DMG 完整性、通用应用的两种架构、Linux amd64 DEB 的版本及未签名 iPhone ARM64 IPA 的版本和架构核验通过。
- Android ARM64 APK 通过 v2/v3 签名和 16 KB 对齐校验，签名证书与 v1.9.0 一致，`versionCode` 从 `1009000` 增至 `1009001`。
- 已从 GHCR 核对 `ghcr.io/invokerw/we-note:v1.9.1` 索引摘要 `sha256:d0856f8159c5e521e222bf199e006903d60d408def2d0119d52af9d8fead684b`。`linux/amd64` 和 `linux/arm64` 两个平台的镜像配置都指向发布提交，流水线分别启动两个镜像并测试了 API、网页和最低客户端版本。

## 三平台验收

已推送的 `main@02775fd` 通过 Windows、macOS、Ubuntu 验收，macOS 在同一提交复跑后通过。[主线复验](https://github.com/invokerw/we-note/actions/runs/48454006909/attempts/2)

标签的 macOS 与 Ubuntu 首轮通过。Windows 首轮在 `server-picker.mjs:35` 点击「切换服务器」时超时 5 秒。日志显示按钮可见、启用且稳定，超时发生在执行点击期间。该用例在同一提交的本机完整验收中通过，随后独立连续运行两次也通过。[首次运行](https://github.com/invokerw/we-note/actions/runs/48456577898/attempts/1)

Windows 第二轮在另一条用例等待首次写入 3 个模板的完成提示时超时 6500 毫秒。该断言和系统 WebView 的模板测试在首轮均通过。相同标签在本机四倍 CPU 限速、文件请求逐次增加 180 毫秒延迟的情况下，写入 3 个模板并显示状态用时 1372 毫秒，随后验证手动修改与创建日记均通过。[第二次运行](https://github.com/invokerw/we-note/actions/runs/48456577898/attempts/2)

Windows 第三轮的 GM 测试服务在约 5 秒内未就绪，100 次探针耗尽。该测试和上两轮超时的浏览器操作分别有 5 秒或 6.5 秒的测试时限。发布分支补充慢启动复现，沿用 Playwright 的正常操作时限并给临时服务的就绪探针留足启动时间，在相同产品代码上复验。[第三次运行](https://github.com/invokerw/we-note/actions/runs/48456577898/attempts/3)

在同一二进制启动前插入 8 秒延迟，原 GM 用例在 `gm.mjs:87` 重现了相同错误。健康检查改为最多等待 30 秒，单次探针超时 1 秒。相同延迟下完整用例通过。服务器选择和日记设置脚本采用仓库所用 Playwright 默认的 30 秒上限，原有功能和数据断言全部保留。`git diff v1.9.1` 的差异仅包括三份验收脚本与任务记录。

发布分支 `179e760` 的 Windows 验收通过了之前三处等待，随后在 `desktop-storage.mjs:458` 发现，点击「我的笔记」后读取的选中项仍是「桌面新库」。此处切库需要异步准备目标目录和阅读权限。用延迟目标库读取的夹具验证该时序，并在就绪后核对保存的库 ID 和可见选择。[Windows 作业](https://github.com/invokerw/we-note/actions/runs/48461450814/job/148862561855)

夹具将目标库目录读取延迟 1.2 秒时，原断言会在切库对话框仍在显示期间操作下拉框。现在按角色定位选库控件，等待保存的目标库 ID，再检查「我的笔记」选项确实已选中。普通与延迟两种情况下，完整桌面存储验收均通过。此项变更仅涉及桌面存储验收脚本。

## 发布验收结论

正式标签 `v1.9.1` 的第四次运行在 Windows 上完整通过。汇总结果为 Windows、macOS、Ubuntu 全部成功，对应提交为 `468b672`。[正式标签三平台验收](https://github.com/invokerw/we-note/actions/runs/48456577898/attempts/4)

发布后的测试提交 `db20a28` 与标签逐项比较，所有产品代码和构建输入一致。该提交的 macOS 和 Ubuntu 验收通过。Windows 首轮在年记操作等待期间超时，复跑在 `tests/e2e/desktop.mjs:49` 等待临时 API 健康检查时超时，作业结束时为失败。该入口和 GM 专项测试各自启动独立的临时 API。本地完整验收及单独复验的年记和文件菜单用例已通过。[测试分支复验](https://github.com/invokerw/we-note/actions/runs/48463530251/attempts/2)

2026-12-10 `DELIVERED`。已核对远端主线含上一轮验收的建库修复，正式标签、公开安装包、桌面更新源及服务镜像均指向 v1.9.1。本轮发布分支及独立验收环境保留供验收。

## 功能验收入口

在客户端登录后，打开已有笔记库，从侧栏选择「新建笔记库」。连通服务后重试，可以继续使用已填写的库名。在「个人设置 → 日历与日记」重复写入模板可以核对已有内容。独立验收服务的入口和运行信息随本地交付提供。

## 发布后跟踪的临时 API 启动超时

2026-12-10 `CHANGES_REQUESTED` → `IN_PROGRESS`。用户要求“修复跟踪的问题”。Windows 作业运行 `node tests/e2e/desktop.mjs --browser` 时在首次健康检查循环末尾报 `API did not start`。以本分支 `700d144` 为基线，用同一服务二进制延迟 8 秒启动复现，修正桌面与 GM 验收入口的等待逻辑，增加跨平台回归并复验 Windows 作业。[原始 Windows 日志](https://github.com/invokerw/we-note/actions/runs/48463530251/job/148875588200)

本轮只涉及测试运行器和 CI。使用已发布的 v1.9.1 服务、现有账号及数据验证。回退测试改动可恢复先前的验收流程，服务和客户端可以继续使用 v1.9.1。

`WENOTE_API=dist/release-check/slow-api.py node tests/e2e/desktop.mjs --browser` 在旧入口退出 1。延迟 8 秒的真实 API 尚未启动，桌面运行器已在第 49 行抛出与 Windows 相同的 `API did not start`。将原循环原样提取后运行 `node --test --test-name-pattern 'eight seconds|exit code' tests/e2e/api-ready.test.mjs`，两项均失败。服务在前 8 秒持续返回 503 时，旧循环在 5.22 秒耗尽 100 次探测。服务以 23 退出时只报告 `API exited`。

桌面与 GM 入口现在共用 `/healthz` 就绪检查，以单调时钟计时，最多等待 30 秒。每次请求最多等待 1 秒，服务启动失败或提前退出时报告系统错误、退出码或终止信号。`node --test tests/e2e/api-ready.test.mjs` 退出 0，六项覆盖 8 秒后恢复健康、首个请求无响应后重试、整体截止时间、非零退出、外部终止和可执行文件缺失。常规验收工作流在每个平台运行这六项回归。

自审后为慢启动用例补上必须收到 HTTP 200 的断言，并覆盖子进程被终止的情况。使用不存在的可执行文件从实际桌面入口启动，确认它报告 `ENOENT`、退出 1 并清理临时数据目录。普通用户登录原 v1.9.1 验收服务后可以读取已有笔记。

相同的 8 秒延迟下，`WENOTE_API=dist/release-check/slow-api.py node tests/e2e/desktop.mjs` 退出 0，经过真实服务初始化和全部同步测试。加入 `--browser` 后也启动了 GM 服务并通过其浏览器验收。首轮完整运行随后在桌面存储测试选择服务器时退出 1，日志显示下拉列表遮挡“使用此服务器”按钮，同一版本继续复跑。

本地保留 8 秒启动延迟，原样复跑 `WENOTE_API=dist/release-check/slow-api.py node tests/e2e/desktop.mjs --browser` 退出 0。服务器选择、桌面存储和其后的浏览器测试全部走完。

GitHub Windows 在提交 `b125af3` 首轮运行通过全部六项回归。8 秒慢启动用例耗时 8.13 秒，无响应请求的重试用例耗时 1.06 秒。真实 Windows API 通过初始化和同步，GM 及桌面浏览器用例一直运行到最后的分享验收，作业成功结束。[Windows 作业](https://github.com/invokerw/we-note/actions/runs/48468502960/job/148886528500)

2026-12-10 `DELIVERED`。受测分支为 `codex/chore-release-v191-20261210`，提交 `b125af3`。Windows、macOS 和 Ubuntu 的启动回归与完整桌面及浏览器验收均首轮通过。在该任务工作树运行 `node --test tests/e2e/api-ready.test.mjs` 可单独复验。正式安装包和服务镜像继续使用 v1.9.1。[三平台验收](https://github.com/invokerw/we-note/actions/runs/48468502960/attempts/1)

## 验收与合并

2026-12-10 `ACCEPTED`。用户确认“验收完毕，合并吧”。验收交付提交为 `d6426d5`，包含通过 Windows、macOS、Ubuntu 完整验收的慢启动修复 `b125af3`。两提交之间只更新了任务记录和开发账本。已确认 `main@02775fd` 是交付提交的祖先，可以快进合并。

2026-12-10 12:27（北京时间）`MERGED`。本地 `main` 从 `02775fd` 快进到验收记录 `57f6fdc`，已核对主线包含交付提交 `d6426d5`。合并后执行 `node --test tests/e2e/api-ready.test.mjs`，六项回归全部通过。

已停止该任务的验收服务，移除工作树和本地任务分支。前端构建、服务程序、停服后的数据和验证日志归档于 `dist/accepted/CHORE-20261210-release-v191/`，659 个文件逐一核对 SHA-256，SQLite `quick_check` 通过。主工作区 `dist/v1.9.1/` 的 9 个正式发布附件已按 GitHub 发布清单核对大小与 SHA-256。
