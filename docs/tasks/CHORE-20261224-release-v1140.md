# WeNote v1.14.0 正式发布

> 推送并打个新的release吧

| 项目 | 内容 |
| --- | --- |
| 任务、类型与日期 | `CHORE-20261224-release-v1140` / `chore` / 2026-12-24 |
| 状态与验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@e00055b1c2cea461ad94a4d1f5ae2bae684f62e6` |
| 分支 | `codex/chore-release-v1140-20261224` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261224-release-v1140` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立服务 | 仅本机，工作区内使用独立数据目录 `services/api/data/` 和日志 `dist/local/server.log` |

## 范围和验收条件

按照[发布与升级规范](../发布与升级.md)，从 GitHub 正式版 `v1.13.0@1dbea0e` 升次版本。发布已验收的[笔记快捷搜索及手机下拉入口](FEAT-20261223-quick-search.md)和[分享页全屏阅读](FEAT-20261223-share-viewport.md)。排除主工作区两份未提交的设计文档、其他任务和生产部署。发布分支在用户确认后再合入主线。

- [x] 快进推送主线已提交的 14 个提交，核对远端引用。
- [x] 同步版本和说明，复测网页、API、安装版与升级兼容性，按本机工具链构建并校验移动包。
- [ ] 自审后推送发布分支和附注标签。确认 Release 公开、五端包、桌面更新签名、清单和双架构镜像。
- [ ] 复核公开产物、升级和恢复路径，交付下载入口和独立验收服务，记录测试边界。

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
