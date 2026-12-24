# WeNote v1.14.0 正式发布

> 推送并打个新的release吧

| 项目 | 内容 |
| --- | --- |
| 任务、类型与日期 | `CHORE-20261224-release-v1140` / `chore` / 2026-12-24 |
| 状态与验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@e00055b1c2cea461ad94a4d1f5ae2bae684f62e6` |
| 分支 | `codex/chore-release-v1140-20261224` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261224-release-v1140` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立服务 | 仅本机，工作区内使用独立数据目录 `services/api/data/` 和日志 `dist/local/server.log` |

## 范围和验收条件

按照[发布与升级规范](../发布与升级.md)，从 GitHub 正式版 `v1.13.0@1dbea0e` 升次版本。发布已验收的[笔记快捷搜索及手机下拉入口](FEAT-20261223-quick-search.md)和[分享页全屏阅读](FEAT-20261223-share-viewport.md)。排除主工作区两份未提交的设计文档、其他任务和生产部署。发布分支在用户确认后再合入主线。

- [x] 快进推送主线已提交的 14 个提交，核对远端引用。
- [x] 同步版本和说明，复测网页、API、安装版与升级兼容性，按本机工具链构建并校验移动包。
- [x] 自审后推送发布分支和附注标签。确认 Release 公开、五端包、桌面更新签名、清单和双架构镜像。
- [x] 复核公开产物、升级和恢复路径，交付下载入口和独立验收服务，记录测试边界。

## 兼容性和升级计划

- 复用 v1.13.0 的数据库、笔记、图片引用、分享链接、配置和权限。首次快捷搜索会按需补充索引的文本标记和脑图字段，不修改原文。快捷查询使用可选的 `view=quick`，旧查询和同步协议保持兼容。全屏阅读只影响网页展示。无需手工迁移。最低客户端仍为 `1.1.0`。
- 暂停写入，将数据库、笔记库与附件、`settings.key` 和部署配置备份至数据卷外。先替换 API 和配套网页，刷新浏览器，再更新安装版。核对 `/healthz`、旧会话、笔记读写、快捷与普通搜索、附件与原分享链接，检查重启和数据库完整性。缺失或过低版本检查 426、`CLIENT_UPGRADE_REQUIRED` 和升级地址，受支持旧版检查推荐提示。
- 回退前暂停写入并另存增量，在副本上用 `v1.13.0` 镜像、原配置和备份核对恢复，确认增量后再切换。如需撤回桌面更新，将最新版本指回上个正常版本，以更高版本发布修复。

## 状态与验证记录

- 2026-12-24 `PLANNED`。`gh release list`、`git ls-remote origin`、`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main` 退出 0。远端主线 `3f430f3`，本地产品文件与已验收的 `0838aa5` 一致。确认新分支与标签未被使用，创建并关联独立工作区。
- 2026-12-24 `IN_PROGRESS`。在 macOS ARM64 先执行版本断言，再更新发布配置及说明。计划执行 Web、Go、Rust、浏览器和本机 Android、iOS 打包检查，使用 `./scripts/local.py start --port 19040` 验证独立实例，与上版数据做升级及回滚演练。通过后推送附注标签并跟进 GitHub Actions。

### 主线与本机回归

- `git push origin e00055b1c2cea461ad94a4d1f5ae2bae684f62e6:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端为 `e00055b`。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 和 `cmp` 退出 0，桌面更新公钥与 v1.13.0 一致。
- 版本断言 `python3 dist/release-check/versions.py` 首次退出 1，12 项仍为 1.13.0。仅对项目版本字段升版，复跑退出 0，最低版本 1.1.0。`cargo metadata --locked --offline --no-deps --format-version=1`、客户端和网页目录的 `npm ci --prefer-offline --no-audit --no-fund` 退出 0。
- `source dist/release-check/env.sh` 后执行 `./scripts/local.py start --port 19040`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19040/healthz`，均退出 0。独立服务 `http://localhost:19040/`，PID `13107`，程序 `dist/local/wenote-api`，网页 `apps/web/dist/`，数据 `services/api/data/`，日志 `dist/local/server.log`。停止命令 `./scripts/local.py stop`。保留 Vite 既有模块指令与分包大小提示。
- 在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*.test.mjs`，118 项通过。在 `services/api` 执行 `go test -count=1 ./...` 全部通过。`python3 tests/release/check-web.py` 8 项、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 7 项均通过。上述命令退出 0。
- `cargo test --locked --offline --workspace --lib` 首次在安装版资源生成前运行，因缺少 `apps/client/dist` 退出 101。执行 `npm run build:desktop --prefix apps/web` 后重跑，两者退出 0，Rust 29 项通过，按原配置忽略 1 项联网测试。`node apps/web/tests/desktop-updater.mjs` 退出 0。
- `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。覆盖双设备与离线同步、导入导出、Android 和 iOS 入口、标签、快捷搜索排序、正文定位、跨库隔离、手机两处下拉、触屏选择、分享与全屏阅读。按原配置跳过系统 WebView 专属日记用例。

### 升级演练与验收入口

- `git archive v1.13.0 services/api` 后在导出目录 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api`，`python3 tests/release/client-upgrade.py dist/release-check/v1.13.0/wenote-api dist/local/wenote-api` 均退出 0。旧会话、读取旧文档、低版本拒写、最低版本保存与重启后读回均通过。
- `python3 dist/release-check/upgrade-resources.py` 首次退出 1，临时演练将指定单个 `preview` 的查询当作全量结果。对照接口分开检查全量匹配和限定文件的原文片段后退出 0。用旧版创建 Markdown、图片、脑图和分享，演练新版快捷查询、组合标签、原链接下载、设置写入、重启、旧程序回读及独立副本恢复，均成功。
- `bash scripts/check-release-web.sh http://127.0.0.1:19040`、`python3 tests/release/check-login.py http://127.0.0.1:19040 1.14.0`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19040 node apps/web/tests/client-upgrade.mjs` 退出 0。无版本和 1.0.9 均返回 426 及升级信息，1.1.0 与 1.13.0 获得新版推荐，1.14.0 与更高版本无推荐，过期网页提示刷新。
- `python3 dist/release-check/seed.py` 退出 0。普通用户 `release-v1140@example.invalid`，密码随交付消息提供。`node dist/release-check/browser.mjs` 首次在桌面弹窗完成聚焦前断言，退出 1。改为等待编辑器与桌面输入框聚焦，手机仍检查松手立即聚焦，复跑退出 0。1440 和 390 像素宽度均从登录页进入《周会.md》，通过键盘或标题栏下拉查 `#项目 #待办 预算`，唯一结果定位到正文。独立访客打开脑图和 Markdown 链接，全屏切换和画布复位成功。验收库完整性和外键检查通过。无 GM 验收项。

### 移动打包与独立工作流

- macOS ARM64 已安装 Android Studio 和 Xcode 27.3。用 `bash dist/release-check/mobile/rust.sh` 在任务目录准备 Rust 1.100.0 及两端目标库。`python3 dist/release-check/mobile/ranges.py` 下载并校验 NDK 27.2.12479018。Android 组件首轮下载改为断点续传，原 `android.py` 进程退出 1，执行 `resume.py` 和 `android.py` 均退出 0，命令行工具和 Build Tools 37.0.0 与 Google 清单摘要匹配。未改动系统默认工具链。
- `source dist/release-check/mobile.sh` 后运行 `CARGO_NET_OFFLINE=true npm run ios --prefix apps/client` 和 `python3 dist/release-check/mobile/verify.py ios`，均退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 为未签名 iPhoneOS ARM64 包，`com.wenote.ios`，1.14.0。`normalize.py` 仅还原 Xcode 临时改写的构建号与工程引号，退出 0。未上真机。
- [主线 Linux 首轮](https://github.com/invokerw/we-note/actions/runs/51499383341/job/159153999690)在 `note-heading.mjs:135` 触摸打开长文件名后等待标题超过 6 秒。`python3 dist/release-check/job-log.py 159153999690`、`git diff --exit-code v1.13.0..main -- apps/web/tests/note-heading.mjs` 和 `python3 dist/release-check/heading-recheck.py` 退出 0。脚本与上版一致，本机相同断言连续三轮通过，未调整等待时间。
- 本机 Android 首次 `CARGO_NET_OFFLINE=true npm run android --prefix apps/client -- --debug` 退出 1，Gradle 引用已清理的快捷搜索工作区 SDK。通过 `python3 dist/release-check/mobile/android-rebuild.py` 指定本工作区 SDK、停用本次 Gradle 配置缓存和常驻进程并执行原命令，退出 0。`python3 dist/release-check/mobile/verify.py android` 和 `android-restore.py` 退出 0。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 仅包含 ARM64，v2 调试签名通过，`com.wenote.desktop`、1.14.0、版本码 1014000。未上真机。已核对并还原临时构建选项和 Tauri 自动移除的调试后缀，不提交本机 SDK 路径。
- 复跑 `python3 dist/release-check/upgrade-resources.py`、`node dist/release-check/browser.mjs` 和 `./scripts/local.py status` 均退出 0。升级前、快捷查询后、重启后、旧程序回退后与备份恢复后五次检查 SQLite 完整性、外键、文本及脑图索引字段，只有进行过快捷查询的数据副本新增派生字段。回退后旧程序的搜索和标签仍可用。

### 提交前自审

- 核对相对 `main` 的全部版本字段、README、[本次发布说明](../releases/v1.14.0.md)、账本和本记录。说明补充了首次快捷搜索的按需索引行为，并按实际按钮修订「只搜内容」操作。原工作流、依赖和最低版本不变。两个本地移动包只用于验证。正式附件由标签工作流生成。
- `git diff --cached --check`、`python3 dist/release-check/preflight.py` 和 `git diff --exit-code` 均退出 0。逐字节核对 9 个仅升版本的文件，校验 4 份文档、链接和 13 个暂存文件范围。`python3 dist/release-check/versions.py` 复跑通过。

### 发布与跨平台验收补充

- 2026-12-24 11:33（北京时间）`git commit`、`git tag -a v1.14.0`、`git push --atomic --set-upstream origin` 和 `git ls-remote origin` 均退出 0。远端附注标签对象 `20be4bf` 指向发布分支受测提交 `3c3776db489f71720aeaa5df465bc0dfa20c549f`。[Release 工作流](https://github.com/invokerw/we-note/actions/runs/51501395689)已启动。主线 [桌面安装升级](https://github.com/invokerw/we-note/actions/runs/51499383287)三项均成功。
- [主线 Windows 作业](https://github.com/invokerw/we-note/actions/runs/51499383341/job/159153999982)在 `quick-search.mjs:219` 等待「保存」按钮超时。`python3 dist/release-check/job-log.py 159153999982` 退出 0，前一步撤销通过，随后脚本发出 Ctrl+Shift+Z。在已锁定的 CodeMirror `historyKeymap` 中，Windows 默认重做键为 Ctrl+Y。
- 补充范围与验收条件。复现 Windows 上取消切换、撤销后无法通过测试脚本重做的问题。仅校正测试中重做的按键，保持所有应用逻辑、断言、超时时限、正式标签和工作流不变。用同一套正式版产品文件核对三平台快捷键、保存和正文定位并复跑线上验收。
- `python3 dist/release-check/quick-platform.py win32` 退出 1。模拟 Win32 平台的 CodeMirror 事件，撤销后 Ctrl+Shift+Z 没有恢复「草稿独有」，等待保存按钮 6 秒后超时，复现主线失败。沿用 `phase4.mjs` 与 `markdown-toolbar.mjs` 的平台选择，macOS 使用 ⌘⇧Z，Windows 与 Linux 使用 Ctrl+Y。
- `python3 dist/release-check/quick-platform.py win32 linux darwin` 退出 0。前两轮在 Chrome 模拟平台与编辑器事件，最后一轮在本机直接执行仓库脚本。重做恢复草稿，保存后从快捷搜索打开并定位到正文，完整快捷搜索和手机下拉场景均通过。`node --test apps/web/tests/quick-search.test.mjs` 退出 0，5 项全过。
- 复审 `git diff v1.14.0`，仅更改这条浏览器按键和任务记录。`git diff --check` 及排除这两个文件后的 `git diff --exit-code v1.14.0` 退出 0。无产品文件或移动构建输入变化，无需重新打包。修订提交在原分支复跑三平台验收。正式标签固定为 `3c3776d`。
- 2026-12-24 11:42 推送测试修订提交 `80535f7` 后，[三平台验收](https://github.com/invokerw/we-note/actions/runs/51502677309)已启动。`git ls-remote origin` 确认正式标签与主线均未变化。发布提交的[桌面更新安装](https://github.com/invokerw/we-note/actions/runs/51501394965)在 Windows、Intel Mac 和 Apple 芯片 Mac 均成功。
- `python3 dist/release-check/job-log.py 159160584002 159160584598 159160581599 159160582236` 退出 0。[标签](https://github.com/invokerw/we-note/actions/runs/51501395742)与[最初发布分支](https://github.com/invokerw/we-note/actions/runs/51501395008)的 Windows 均在 `note-heading.mjs:135` 等待长标题超时，Linux 均在 `quick-search-pull.mjs:124` 拖动画布并返回后等待目录按钮超时。补充验收范围，复核拖动画布后返回、保存重试后打开长标题的触摸操作。若需调整时序，只改验收脚本，保留触屏输入、原断言、原超时与正式标签。
- `80535f7` 在本机复跑 `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。临时诊断脚本 `python3 dist/release-check/touch-repro.py pull 4 5` 和 `python3 dist/release-check/touch-repro.py heading 4 5` 均退出 0。在隔离实例将 Chrome CPU 降速 4 倍，分别记录触摸事件并重复 5 轮。脑图返回目录和保存重试后打开长标题均通过。`gh run rerun 51499383341 --job 159153999690` 退出 0，单独复跑主线 Linux 作业。

### 公开构建与镜像

- `python3 dist/release-check/auto-verify.py registry` 退出 0。工作流已启动并检查两种架构的 API 及内置网页。回读 `ghcr.io/invokerw/we-note:v1.14.0`，索引摘要 `sha256:85f813d76646d6f24260c99c0ff6e508c15711cab8567c6d09985a870ccf62c0`。`linux/amd64` 和 `linux/arm64` 清单及配置摘要、提交 `3c3776d`、版本 1.14.0、最低版本 1.1.0 与升级地址均正确。
- 11:51（北京时间）[iPhone 首次构建](https://github.com/invokerw/we-note/actions/runs/51501395689/job/159160584803)未分配到 GitHub 托管执行器，排队后取消。`gh api` 查询作业注解及待批准环境均退出 0，提示 macOS ARM64 执行器容量不足，无待审批项。在同轮 macOS 任务尚在排队时执行 `gh run rerun 51501395689 --job 159160584803` 退出 1，GitHub 此时不接受重跑。
- 11:54 [macOS 首次构建](https://github.com/invokerw/we-note/actions/runs/51501395689/job/159160584569)同样未分配到执行器。首轮发布跳过，下载验证脚本按预期退出 1，没有取用旧版本。`gh run rerun 51501395689 --failed` 退出 0，复用了已完成的四项任务。11:55 第二轮两个苹果任务均开始构建。

### 触摸验收复测

- `python3 dist/release-check/job-log.py 159164839515` 退出 0。[Linux 修订分支复测](https://github.com/invokerw/we-note/actions/runs/51502677309/job/159164839515)再次在 `quick-search-pull.mjs:124` 超时，三轮均停在脑图拖动后立即点返回、再打开目录的步骤。测试对列表和正文已有等待浏览器处理松手的逻辑，脑图未复用。按此前补充的范围，在脑图上复用同一段等待，保留画布拖动、快捷搜索不出现、触屏返回、目录与回收站断言。用本机降速复测和线上浏览器验收验证效果。
- `python3 dist/release-check/job-log.py 159164838852` 退出 0。`80535f7` 的 [Windows 作业](https://github.com/invokerw/we-note/actions/runs/51502677309/job/159164838852)已通过长标题，随后在 `assistant-search-settings.mjs:104` 的 390 像素选项边界断言失败，尚未执行快捷搜索。`git diff --exit-code v1.13.0..v1.14.0 -- apps/web/tests/assistant-search-settings.mjs` 退出 0。本次不改助手功能或放宽断言。
- `python3 dist/release-check/touch-repro.py pull 4 5`、`python3 dist/release-check/quick-platform.py win32 linux darwin` 和 `node --test apps/web/tests/quick-search.test.mjs` 均退出 0。放慢执行后连续 5 轮触屏用例、三组按键和 5 项单元测试通过。自审对照 `git diff main`，将既有松手步骤提取为 `finishDrag`，保留不触发搜索的断言与 4 秒超时。`git diff --check main` 及排除两份快捷搜索测试与任务记录后的 `git diff --exit-code v1.14.0` 退出 0，本轮仅涉及自动验收和记录。
- `git commit`、`git push origin HEAD:refs/heads/codex/chore-release-v1140-20261224` 和 `git ls-remote origin` 退出 0。[本轮浏览器验收](https://github.com/invokerw/we-note/actions/runs/51504971321)基于 `fddda8e`，产品文件与正式标签完全相同。前一轮 `80535f7` 的 macOS 作业没有取得执行器，`gh api` 查到容量不足。首个发布分支的 macOS 已通过。
- `python3 dist/release-check/job-log.py 159167632293` 退出 0。主线 Linux 重跑已通过长标题和快捷键，停在原脚本的 `quick-search-pull.mjs:124`。主线与发布标签没有包含上述两次验收脚本修订。
- `python3 dist/release-check/job-log.py 159160584443` 退出 0。[正式标签的独立 macOS 验收](https://github.com/invokerw/we-note/actions/runs/51501395742/job/159160584443)在 `vditor.mjs:159` 点击「分屏编辑」时按钮被移出页面，等待超时。`git diff --exit-code v1.13.0..v1.14.0 -- apps/web/tests/vditor.mjs` 退出 0。相同提交的发布分支 macOS 作业已通过。
- 在 `fddda8e` 复跑 `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。本机三次完整浏览器回归均通过，包含窄屏助手设置和触控用例。
- `python3 dist/release-check/job-log.py 159172368296 159172369751` 分别读取 [Linux](https://github.com/invokerw/we-note/actions/runs/51504971321/job/159172368296) 和 [Windows](https://github.com/invokerw/we-note/actions/runs/51504971321/job/159172369751) 日志，均退出 0。两者已通过长标题、助手窄屏与草稿重做，在脑图返回后等待目录按钮仍超时。两帧等待未解决问题。
- `python3 dist/release-check/touch-trace.py pull 1 1` 退出 0。记录到本机 360 × 640 视口中脚本 26 毫秒完成 100 像素拖动，松手后 84 毫秒点返回。本机产生了点击事件并出现目录按钮。线上日志只显示目录按钮没有出现，尚不能断言原因。补充验证拖到终点、手指停稳、松开后单次轻触返回的操作。保留拖动距离、原有目录和回收站断言、4 秒超时与点击次数，不改产品和标签。
- 在 `touchEnd` 之前让触点停留 150 毫秒，模拟拖动后停住再抬手。`python3 dist/release-check/touch-trace.py pull 1 2`、`python3 dist/release-check/touch-trace.py pull 4 3`、`python3 dist/release-check/quick-platform.py win32 linux darwin` 以及 `node --test apps/web/tests/quick-search.test.mjs` 退出 0。5 轮事件轨迹均看到单次轻触触发返回并显示目录，三组快捷键和 5 项单元测试通过。复查 `git diff --check main` 以及 `git diff --exit-code v1.14.0` 排除两份快捷搜索验收和本记录后均退出 0。除记录外本次只改变手指抬起时机。
- [上一轮 macOS 验收](https://github.com/invokerw/we-note/actions/runs/51504971321/job/159172368714)成功。`git commit`、`git push origin HEAD:refs/heads/codex/chore-release-v1140-20261224`、`git ls-remote origin` 退出 0，最后一轮触摸脚本修订为 `c948dd11f332a2aac054b1d9ff51df9a6b748521`。[三平台复测](https://github.com/invokerw/we-note/actions/runs/51507522177)使用这份脚本和正式标签的产品代码。
- 在 `c948dd1` 复跑 `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。最终验收脚本在本机完整通过，覆盖下拉、脑图、目录、回收站、正文结果定位和访客全屏阅读。主工作区的 `docs/产品与技术设计.md` 和 `docs/笔记标签设计.md` 用 `shasum -a 256` 复核，与开始前的摘要完全一致。
- `python3 dist/release-check/job-log.py 159180719663 159180719696` 退出 0。`c948dd1` 首轮 [Windows](https://github.com/invokerw/we-note/actions/runs/51507522177/job/159180719663) 在 `note-heading.mjs:135` 打开长标题超时，[Linux](https://github.com/invokerw/we-note/actions/runs/51507522177/job/159180719696) 在 `batch-library.mjs:326` 等待「已撤销移动 1 项」超时，均未执行到脑图用例。`git diff --exit-code v1.13.0..v1.14.0 -- apps/web/tests/note-heading.mjs apps/web/tests/batch-library.mjs` 退出 0。两个脚本与上版相同，保持原断言并在同一提交复跑失败作业。
- `python3 dist/release-check/heading-batch-recheck.py` 退出 0，独立数据目录和端口下交替重跑原始标题与批量脚本各 3 次，6 次全通过。[macOS 作业](https://github.com/invokerw/we-note/actions/runs/51507522177/job/159180719301)整套通过，包含脑图拖动后返回和快捷搜索。
- `gh run rerun 51507522177 --failed` 退出 0，第二次运行保留 macOS 通过结果。`python3 dist/release-check/job-log.py 159190945062 159180719301` 退出 0。[Linux 复测](https://github.com/invokerw/we-note/actions/runs/51507522177/job/159190945062)和 macOS 的日志均确认实际执行并通过长标题、批量撤销、脑图触摸、目录切换、快捷搜索与分享全屏用例。
- 12:54:03（北京时间）[Windows 复测](https://github.com/invokerw/we-note/actions/runs/51507522177/job/159190945409)通过，[本轮独立验收](https://github.com/invokerw/we-note/actions/runs/51507522177/attempts/2)在 Windows、Linux、macOS 三个平台均成功。原主线、标签及早期独立验收的失败保留在运行历史中。修订只涉及测试和交付记录，未重新打包或移动标签。

### 正式发布与下载核验

- 2026-12-24 12:03:37（北京时间）公开 [WeNote v1.14.0](https://github.com/invokerw/we-note/releases/tag/v1.14.0)。[原工作流第二次运行](https://github.com/invokerw/we-note/actions/runs/51501395689/attempts/2) 7 个作业全部成功，提交 `3c3776d`。`gh api repos/invokerw/we-note/releases/latest` 退出 0，最新正式版为 v1.14.0，非草稿、非预发布。`curl -fsSL` 访问 `/releases/latest` 返回 200，跳转至正式标签页。
- `python3 dist/release-check/auto-verify.py public` 退出 0。主工作区 `dist/v1.14.0/` 已下载全部 9 份附件，共 102,158,794 字节，与 GitHub 提供的大小、SHA-256、发布说明和固定版本链接逐项一致。用既有公钥校验 macOS 和 Windows 两个更新包的 Minisign 签名和版本，线上 [latest.json](https://github.com/invokerw/we-note/releases/latest/download/latest.json) 与发布清单逐字节一致。
- `publisher.py`、`compare-mac.py 1.14.0` 和 `package-icons.py` 退出 0。macOS 通用 DMG 与更新包内应用文件完全一致，Intel 和 Apple 芯片切片的 ad hoc 签名验证通过，未使用开发者发行签名。Windows x64 EXE 没有 Authenticode 发行者签名。Android ARM64 使用上版证书，v2、v3 签名和 16 KB 对齐通过，版本码 1013000 → 1014000。iPhone 为 ARM64 未签名包，Linux 为 amd64。五平台应用图标检查通过。未在移动真机安装验证。
- 发布后 `bash dist/release-check/post-check.sh` 退出 0。重测服务、网页、登录和六组版本策略，复跑从 v1.13.0 升级、拒绝低版本写入、新版保存、重启、回退和备份恢复。SQLite 完整性和外键检查通过。1440 与 390 像素宽度的登录、笔记深链、快捷搜索、组合标签、正文定位和两种访客全屏分享均通过。

## 人工验收

1. 在本机打开[验收笔记](http://localhost:19040/?vault=6cp4s75e&note=file_e18a7dd473de8f04adfabe9656614386)，用 `release-v1140@example.invalid` 登录。密码仅随交付消息提供。Mac 按 ⌘P，Windows 或 Linux 按 Ctrl+P。窄屏可下拉列表或笔记标题栏。搜索 `#项目 #待办 预算` 应只显示《周会.md》，打开正文结果应定位到「预算」。
2. 从验收库分享 Markdown 或脑图，用独立访客窗口打开链接，进入全屏后退出。脑图应只读，可拖动后点「适应画布」查看全图。
3. 从[正式发布页](https://github.com/invokerw/we-note/releases/tag/v1.14.0)或主工作区 `dist/v1.14.0/` 取得安装包。macOS 打开通用 DMG 并将应用拖到「应用程序」，Windows 运行 x64 EXE，Linux x64 在下载目录执行 `sudo apt install ./WeNote-v1.14.0-linux-x64.deb`。Android ARM64 打开正式 APK，iPhone 需先自行签名。桌面更新入口为「个人设置 → 客户端更新」。同机桌面版可连接 `http://localhost:19040`，此实例仅监听本机。

## 交付记录

2026-12-24 `DELIVERED`。已推送主线 `e00055b`，正式版本 `v1.14.0@3c3776d`。在 `codex/chore-release-v1140-20261224` 的 `c948dd1` 完成三平台验收。发布后只修改两份快捷搜索验收脚本、开发账本和本记录。独立服务、工作区、任务分支和正式附件保留供验收。未合并发布分支，未部署生产环境。

交付自审覆盖主线以来全部 15 个文件。`python3 dist/release-check/delivery-check.py`、`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`git diff --check main` 及排除上述四份文件后的 `git diff --exit-code v1.14.0` 均退出 0。复核版本、链接、账本范围、签名、9 个附件摘要与线上清单。无需再修改应用或发布配置。

`gh run view 51501395689`、`gh run view 51507522177` 和 `python3 dist/release-check/job-log.py 159190945409` 退出 0，确认发布和最终三平台验收成功，Windows 日志覆盖相同的触屏与分享流程。再次执行 `./scripts/local.py status`、`curl -fsS http://127.0.0.1:19040/healthz`、`node dist/release-check/browser.mjs` 和 `python3 dist/release-check/registry.py`，均退出 0。独立实例仍为 PID `13107`，验收账号与访客链接可用，镜像摘要未变。

## 验收与合并

2026-12-24 14:12（北京时间）`ACCEPTED`。用户确认“验收完成，合并吧”。验收对应交付提交 `32c0892`，三平台受测提交 `c948dd1`，正式标签 `v1.14.0@3c3776d`。任务工作区干净。`git rev-list --left-right --count main...HEAD` 返回 `0 5`，`git merge-base --is-ancestor main HEAD` 与 `git diff --check main..HEAD` 均退出 0。本地 `main@e00055b` 可直接快进。交付提交与受测提交仅相差任务记录和账本，正式标签之后的两份快捷搜索测试未改变应用代码。

验收时执行 `python3 dist/release-check/delivery-check.py`、`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`python3 dist/release-check/assets.py`、`python3 dist/release-check/policy.py` 以及验收库 `PRAGMA integrity_check` 和 `PRAGMA foreign_key_check`，均退出 0。12 处版本、两份桌面更新签名、五平台安装包、6 组升级响应和 SQLite 完整性通过。`git ls-remote origin`、`gh api repos/invokerw/we-note/releases/tags/v1.14.0` 退出 0。远端标签和交付分支未变，9 份附件的大小、SHA-256、下载地址和发布说明与交付记录一致。

2026-12-24 14:12:44（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/chore-release-v1140-20261224`，本地 `main` 从 `e00055b` 快进至 `07b4490`。对交付提交 `32c0892`、正式标签 `v1.14.0` 和任务分支分别执行 `git merge-base --is-ancestor`，以及 `git diff --check e00055b..main`，均退出 0。与三平台受测提交 `c948dd1` 相比，仅任务记录和开发账本有变化。

合并后在同一提交的任务工作区复跑 `python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs` 和 `apps/web` 下的 `node --test --test-concurrency=1 tests/*.test.mjs`，均退出 0，118 项网页测试全部通过。`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 首次因沙箱禁止监听本机端口报 `EPERM`，允许绑定回环端口后重跑，7 项测试全部通过。

14:15:26（北京时间）在任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。确认 PID 13107 退出，端口 19040 可重新绑定。9 份正式附件保留在主工作区 `dist/v1.14.0/`，大小和 SHA-256 与正式发布清单一致。本地构建包、网页、服务程序、停服后的验收数据和校验记录保存在 `dist/accepted/CHORE-20261224-release-v1140/`。857 个文件逐一与来源比对一致，归档目录内执行 `shasum -a 256 --quiet -c SHA256SUMS` 退出 0。源库和归档库均通过 SQLite 完整性与外键检查。

14:16:44（北京时间）完成本地清理。`git worktree remove`、`git branch --unset-upstream` 和 `git branch -d` 均退出 0，已复核任务工作区和本地分支移除。原有两份未提交设计文档的 SHA-256 未变。远端发布分支和正式标签保留，本次合并与归档只在本地完成。
