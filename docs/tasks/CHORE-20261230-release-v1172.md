# WeNote v1.17.2 正式发布

> 推送并打新的release吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1172` · `chore` · 2026-12-30 |
| 状态与验收方式 | `MERGED` · 任务分支验收通过，已合入本地 `main` |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@7f0825035b4e3e70d8b5b2610a3667f67a8fa696` |
| 正式版基线 | `v1.17.1@f346fdd0d269f3c3da776d2728484430ad55f3ab` |
| 任务分支 | `codex/chore-release-v1172-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1172` |
| 独立服务 | 本工作区 `127.0.0.1:19172`、`services/api/data` 和 `dist/local/server.log` |

## 范围与验收条件

按[版本规则](../发布与升级.md)推送已验收主线，发布补丁版。汇总[文件树文件夹单击收放](FIX-20261230-folder-toggle.md)、[移除侧栏建库按钮](FIX-20261230-remove-library-shortcut.md)和 [Vditor 标题与正文排版](FIX-20261230-vditor-layout.md)。不提交主工作区两份未提交的设计文档，不合并其他验收分支，不操作实际部署及生产数据。

- [x] 确认 GitHub 最新版、主线、签名公钥和目标版本未占用，推送已验收主线。
- [x] 核对各端版本与升级说明，完成上一版数据升级、回滚、低版本提示和界面回归，打包并检查本机客户端。
- [x] 注册后用空库页的「创建笔记库」完成首库创建，保留原有跨账号和内容校验，完整浏览器验收通过。
- [x] 自审提交，推送发布分支及附注标签，核对 GitHub 正式构建及双架构镜像。
- [x] 复核 GitHub Latest、五个平台的安装文件与桌面更新清单，提供下载及本机验收入口。

## 兼容性与升级

文件夹点击只改变展开状态，移除快捷按钮保留个人设置建库能力，Vditor 只改显示样式。无数据库、附件引用、草稿、缓存、配置、同步协议、插件接口、导入格式或深链变化。无需数据迁移。镜像最低客户端仍为 `1.1.0`，验证低于门槛或缺版本时返回 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级地址。

1. 先保存本机笔记与草稿并同步。自托管实例停写，将数据库、笔记、附件、`settings.key` 和部署配置备份到数据卷以外。
2. 更新到 `ghcr.io/invokerw/we-note:v1.17.2` 及配套网页。检查 `/healthz`、原账号、笔记树、正文、附件和同步，再升级客户端。
3. 异常时暂停写入并另存增量，在隔离副本用 v1.17.1 和原配置核验数据及备份，核对增量后回退服务和客户端。必要时恢复上一版桌面更新清单。

## 进度与验证

- 2026-12-30 `PLANNED`。联网执行 `gh auth status`、`gh release list --limit 6`、`gh api repos/invokerw/we-note/releases/latest` 和 `git ls-remote origin` 均退出 0。Latest 为 v1.17.1，已有 9 份附件，远端主线 `92f4d16`，未占用新分支和标签。`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main`、`git diff --exit-code 3f6f99e main -- . ':(exclude)docs/**'` 与 `git worktree add` 均退出 0。主线有 18 个待推送提交，上版发布分支仍独立保留。
- 2026-12-30 `IN_PROGRESS`。本机为 Apple 芯片 Mac，已安装 Android Studio 和 Xcode 27.3。依次核验版本，构建网页与独立服务，运行 Go、Web、Rust、升级回滚和浏览器测试，打包客户端，检查 GitHub 正式发布与交付文件。

### 主线与版本准备

- `git push origin 7f0825035b4e3e70d8b5b2610a3667f67a8fa696:refs/heads/main`、`git ls-remote origin refs/heads/main` 退出 0。远端主线从 `92f4d16` 快进到 `7f08250`，触发[主线验收](https://github.com/invokerw/we-note/actions/runs/52734534157)。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 与 `cmp` 退出 0，更新公钥与上版一致。匿名读取 GHCR 清单，v1.17.1 返回 200，v1.17.2 返回 404。
- `python3 dist/release-check/versions.py` 变更前退出 1，主线 12 项仍是 1.17.0。以上一正式标签 v1.17.1 为升级基线。在任务分支将各端、Dockerfile、Cargo.lock 中两个本仓库包及 README 统一到 1.17.2，补充[升级与回滚说明](../releases/v1.17.2.md)。复跑退出 0。`cargo metadata --locked --offline --no-deps --format-version=1`、`git diff --check` 均退出 0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、在客户端执行 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 退出 0。加载 `dist/release-check/env.sh`，运行 `./scripts/local.py start --port 19172`（包含 Web 依赖安装和构建）、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://127.0.0.1:19172/healthz` 和 `npm run build:desktop --prefix apps/web`，均退出 0。服务 PID `32308`，网页 `apps/web/dist`，API `dist/local/wenote-api`。验收通过后用 `./scripts/local.py stop` 停止服务。

### 上版数据与回归

- `git archive v1.17.1 services/api`、在临时目录执行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api` 与 `bash dist/release-check/compat.sh` 均退出 0。`tests/release/client-upgrade.py`、`upgrade-mcp.py` 和 `upgrade-resources.py` 使用上版生成的隔离数据，检查旧会话、原笔记、图片字节、搜索、标签、分享、导图、MCP 权限与日记设置。升级、写入、重启、回滚和备份还原均通过，SQLite 完整性和外键检查正常。
- `bash scripts/check-release-web.sh http://127.0.0.1:19172`、`python3 tests/release/check-login.py http://127.0.0.1:19172 1.17.2`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19172 node apps/web/tests/client-upgrade.mjs` 均退出 0。无版本号与 1.0.9 收到 426、最低版本和升级入口，1.1.0 和 1.17.1 收到可选升级，1.17.2 和模拟的更高版本无提示，旧网页刷新恢复。
- `bash dist/release-check/tests.sh` 退出 0。`go test -count=1 ./...`、Web 单测 121 项、`python3 tests/release/check-web.py` 8 项、`node --test tests/release/workflows.mjs tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 11 项和 `node apps/web/tests/desktop-updater.mjs` 通过。`cargo test --locked --offline --workspace --lib` 30 项通过、1 项按原配置忽略。
- `node dist/release-check/accept.mjs --create` 退出 0。Chrome 用普通账号 `release-v1172@example.invalid` 登录[本机验收笔记](http://127.0.0.1:19172/?vault=5gf665e3&note=file_03b8f1a47ddfdf2b96c835affba331d8)，验证文件夹名称收起和图标展开、侧栏移除建库按钮、个人设置可打开并取消建库。1512 px 窗口中 H1 标记左距 44 px，编辑与预览中的标题和正文左距均为 68 px。复查 390 px 深色手机布局。凭据单独交付，无需 GM。
- 在 `apps/client` 运行 `npm exec -- tauri build --ci --debug --bundles app`，复用上述前端，独立标识 `com.wenote.desktop.localtest.v1172`、端口 19172，Cargo 使用 `--locked`。`codesign --verify --deep --strict` 和 `PlistBuddy` 退出 0。启动命令为 `open 'target/debug/bundle/macos/WeNote 1.17.2 Preview.app'`。

### 移动端打包

- `cp -cR` 在本任务目录复用已校验的 Rust 1.100.0、Android SDK 37 和 NDK 27.2.12479018 副本。`rustup target list --installed` 核实两个 ARM64 移动目标。`bash dist/release-check/mobile/run.sh ios` 调用 `npm run ios --prefix apps/client`，退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 的 ZIP、`com.wenote.ios`、1.17.2、iPhoneOS、ARM64 和未签名状态核验通过。
- `bash dist/release-check/mobile/isolated.sh` 指定本次 SDK，调用 `npm run android --prefix apps/client -- --debug`，退出 0。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 的 v2 调试签名、`com.wenote.desktop.v1172`、1.17.2、版本码 `1017002` 和 ARM64 核验通过。本轮两端均未上机安装。校验并还原 Xcode 构建号和引号、Gradle 本机路径和调试后缀。`python3 dist/release-check/local-assets.py` 退出 0，三端使用相同 `index-B21LwGPs.js`，验收库完整性与外键正常。

### 发布验收补充 · 首次建库

- 2026-12-30 在发布验收范围内修复过时的浏览器用例。`CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 1。`phase1.mjs:25` 在新账号注册后等待已移除的「新建笔记库」按钮超时。空库页保留「创建笔记库」，命名对话框仍为「新建笔记库」。调整该用例的首次建库入口，保留真实注册、两账号建库、正文读写与分享等断言。无需修改产品代码和超时。
- `python3 dist/release-check/recheck.py phase1` 在改动前退出 1，复现同一超时。[主线 Linux 日志](https://github.com/invokerw/we-note/actions/runs/52734534157/job/163212166948)也在相同位置失败。只替换 `register()` 点击的按钮名。`node --check apps/web/tests/phase1.mjs` 与同一复测命令退出 0，连续 3 轮通过首库创建、编辑、附件、版本历史、分享、撤销及回收站恢复。
- `python3 dist/release-check/web-matrix.py` 首次退出 1，临时检查把新建响应的 `version_id` 用在了文件列表，按 `file_id` 找到 `current_version_id` 后复跑退出 0。临时数据由 v1.17.1 创建，依次用旧网页与旧 API、旧网页与新 API、新网页与新 API、新网页与旧 API、回退后的旧网页与旧 API 打开原笔记。5 次检查均保留会话、路径、文件 ID、版本 ID 和原始 Markdown。新网页在两版服务端上均验证了文件夹、建库入口和 Vditor 显示。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 完整复跑退出 0，日志 `dist/release-check/browser-retest.log`。覆盖两端同步、空库创建、笔记树、批量整理、个人设置、Vditor 排版、标签与快捷搜索、导入导出、分享和手机入口。系统 WebView 日记专项按原配置跳过。

### 发布前自审

- `git diff --cached --check`、`git diff --check v1.17.1`、`python3 dist/release-check/preflight.py` 及 `shasum -a 256 -c dist/release-check/design.sha256` 均退出 0。逐项检查 14 个文件。9 个应用、构建与锁文件仅变更版本，`phase1.mjs` 只修正首次建库入口，其他为说明和任务记录。保留上版 README 的标签搜索说明，修正建库指引和升级基线。检查了上版公钥、默认门槛和升级入口，没有变更依赖、签名配置、产品逻辑和工作流。确认主工作区两份未提交的设计文档未改动，密码、构建文件与本地数据不进入提交。

## 正式提交与构建

- `git commit`、`git tag -a v1.17.2`、`git diff --exit-code v1.17.2` 和 `git push --atomic -u origin refs/heads/codex/chore-release-v1172-20261230:refs/heads/codex/chore-release-v1172-20261230 refs/tags/v1.17.2:refs/tags/v1.17.2` 退出 0。`git ls-remote origin` 确认发布分支和标签解引用后均指向受测提交 [`d169bc7f38f1ee5f6d5a9d789822b10ba80e1681`](https://github.com/invokerw/we-note/commit/d169bc7f38f1ee5f6d5a9d789822b10ba80e1681)。[正式发布](https://github.com/invokerw/we-note/actions/runs/52736952657) 于 2026-12-30 11:06:05 UTC 创建。
- `python3 dist/release-check/status.py v1.17.2 7f08250` 退出 0。[重复的分支验收](https://github.com/invokerw/we-note/actions/runs/52736952394)按工作流设置取消，保留同一提交的[标签验收](https://github.com/invokerw/we-note/actions/runs/52736952573)。[桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52736952367)单独运行。`python3 dist/release-check/job-log.py 163212167458` 核对主线 Windows 也在 `phase1.mjs:25` 等待旧入口时失败。保留主线原提交和日志，发布分支已修正这一行。
- Linux AMD64 与 ARM64 原生构建分别用时 2 分 23 秒、1 分 51 秒。[镜像组装与启动检查](https://github.com/invokerw/we-note/actions/runs/52736952657/job/163221679879) 在 11:09:04 UTC 完成。两种架构均通过启动、网页及登录检查。`python3 dist/release-check/registry.py` 退出 0，核实 `ghcr.io/invokerw/we-note:v1.17.2` 对应 `sha256:97212372ad86aed8efdaae9931327faa65b31359aab3501c32bc514498a2b5ad`。`linux/amd64` 和 `linux/arm64` 的提交、版本、最低客户端与升级地址一致。
- `python3 dist/release-check/job-log.py 163212167466` 退出 0。主线 macOS 同样在注册后等待侧栏旧按钮，主线三平台均为 `phase1.mjs:25`。标签 Linux 完整通过，Windows 已通过此步骤和 Vditor 专项。
- `python3 dist/release-check/check-origin.py --in-progress` 分批运行退出 0。核实前四个平台的 Actions 归档属于发布提交且 SHA-256 匹配。Windows 安装包的更新签名和可信版本通过，Android APK 的 v2 与 v3 签名、证书连续性及 16 KB 对齐通过。`ar` 与 `bsdtar` 读取 Linux 包确认 `we-note`、`amd64`、1.17.2。iPhone 包为 `com.wenote.ios`、`iPhoneOS`、构建号 `1.17.2.38`。
- [桌面更新安装首轮](https://github.com/invokerw/we-note/actions/runs/52736952367/attempts/1)的 Intel Mac 和 Windows 通过。Apple 芯片 Mac 等待 15 分钟，未执行任何步骤，`gh api repos/invokerw/we-note/check-runs/163220335827/annotations` 确认运行器容量不足。`gh run rerun 52736952367 --job 163220335827` 退出 0，仅重试该平台。
- [标签 Windows 首轮](https://github.com/invokerw/we-note/actions/runs/52736952573/job/163220346643)在 `note-tags.mjs:317` 切换「预览」时按钮脱离 DOM，4.5 秒后超时。`python3 dist/release-check/job-log.py 163220346643`、`git diff --exit-code v1.17.1 v1.17.2 -- apps/web/tests/note-tags.mjs`、`python3 dist/release-check/recheck.py note-tags` 均退出 0。原用例在本机连续 3 轮通过，覆盖两款编辑器的三种正文样式与明暗主题。未改断言或超时。
- [正式构建首轮](https://github.com/invokerw/we-note/actions/runs/52736952657/attempts/1)已通过两种原生镜像构建、镜像合并和 4 项安装包构建。Mac 通用包未获机器，23 分钟后被取消，未运行任何步骤，发布步骤跳过。`gh api repos/invokerw/we-note/check-runs/163220337186/annotations` 确认 GitHub 的 macOS ARM64 容量不足。`gh run rerun 52736952657 --failed` 退出 0，保留原标签和已通过的 7 项结果。[第二轮 macOS 通用包](https://github.com/invokerw/we-note/actions/runs/52736952657/job/163233199539)于 11:30:15 UTC 在 `macos-26-intel` 开始执行。
- [标签 macOS 首轮](https://github.com/invokerw/we-note/actions/runs/52736952573/job/163220346588)在 `entry-menu.mjs:166` 等待「嵌套目录」时超时。`python3 dist/release-check/job-log.py 163220346588`、`python3 dist/release-check/recheck.py entry-menu` 均退出 0，原用例连续 3 轮通过。`python3 dist/release-check/slow-ui.py` 退出 0，临时在 Chrome 将 CPU 降速 2 倍、3 倍，`entry-menu` 和 `note-tags` 四轮均通过，两次建目录请求均返回 201。`gh run rerun 52736952573 --failed` 退出 0，复测相同提交的 Windows 和 macOS，保留 Linux 结果。
- `gh api repos/invokerw/we-note/check-runs/163229312292/annotations` 确认第二轮 Apple 芯片更新安装再次因容量不足取消，`gh run rerun 52736952367 --job 163229312292` 退出 0。第三轮 [Apple 芯片 Mac](https://github.com/invokerw/we-note/actions/runs/52736952367/job/163237673265)通过。[桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52736952367)的三平台升级、重启和离线编辑同步全部通过。
- [标签 Windows 第二轮](https://github.com/invokerw/we-note/actions/runs/52736952573/job/163234024621)通过。`gh api repos/invokerw/we-note/check-runs/163234025185/annotations` 确认 macOS 首次重试因没有分到运行器而取消，未执行任何步骤。`gh run rerun 52736952573 --job 163234025185` 退出 0，仅复测 macOS。

## 正式发布与成品复核

- [WeNote v1.17.2](https://github.com/invokerw/we-note/releases/tag/v1.17.2) 于 2026-12-30 12:06:04 UTC 公开，GitHub 编号 `503871622`，为 Latest 正式版。`gh run view 52736952657` 和 `gh api repos/invokerw/we-note/releases/latest` 退出 0。发布工作流 9 项全部成功，从创建到完成用时 1 小时 2 秒，含首轮排队和重试。Intel Mac 构建通用安装包用时 35 分 1 秒。未改动上一正式版。
- `bash dist/release-check/final-public.sh`、`python3 dist/release-check/check-origin.py` 和 `shasum -a 256 -c` 均退出 0。`gh release download v1.17.2` 下载的 9 份附件位于主工作区 `dist/v1.17.2/`，合计 102,251,763 字节。每个公开地址匿名访问 HTTP 200，文件名、长度、SHA-256 和固定版本链接均匹配。五平台 Actions 归档哈希及来源提交正确，8 份安装包、更新包和签名与归档逐字节一致。公开说明与[桌面更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json)的版本说明相同。镜像摘要复核一致。
- `node dist/release-check/verify-updater.mjs` 通过上版更新公钥验证 macOS 和 Windows 更新文件的 Minisign 签名、可信版本和清单。`python3 dist/release-check/compare-mac.py 1.17.2` 验证通用 DMG 与更新归档中的 4 个应用文件完全相同，只读挂载已卸载。`python3 dist/release-check/publisher.py` 验证 Mac 两种架构的 ad hoc 签名有效，无开发团队标识，Windows 安装程序无 Authenticode 发行者签名。系统安装时可能提示未知开发者。
- `python3 dist/release-check/assets.py` 和 `python3 dist/release-check/package-icons.py` 退出 0。确认 Linux amd64、Windows x64、Mac ARM64 和 x86_64、iPhone ARM64 未签名 IPA、Android ARM64 APK 与五端图标。Android 版本码 `1017001` → `1017002`，与旧版证书一致，v2、v3 签名和 16 KB 对齐均通过。移动端为本地打包、浏览器入口与成品静态核验，没有做真机安装。
- `bash dist/release-check/local-post.sh` 退出 0，复查 `127.0.0.1:19172` 健康、原账号登录与示例笔记、5 组网页与服务端组合、低版本提示、旧数据读写、重启与恢复、SQLite 完整性、三端本机包校验值和 Mac 签名。11 项发布、启动与更新测试及 8 项网页镜像探针测试再次通过。

## 已知问题与附加验收

- [标签 macOS 第三轮](https://github.com/invokerw/we-note/actions/runs/52736952573/job/163244264033)实际完成了首次建库、嵌套目录创建和同名校验，随后在 `entry-menu.mjs:181` 等待「嵌套.md」显示时超时。`python3 dist/release-check/job-log.py 163244264033` 退出 0。标签的附加桌面与网页验收结果为 Linux 和 Windows 通过，macOS 失败。正式发布与桌面更新安装工作流均已成功。
- `python3 dist/release-check/check-tree-refresh.py` 的对照检查退出 0，在 v1.17.1 和 v1.17.2 均复现显示问题。操作为编辑一篇笔记并留着未保存的草稿，在另一目录的右键菜单创建子目录或 Markdown 笔记。让创建后的首次权限读取响应迟于下一次定时检查返回。4 组观察均为创建请求返回 HTTP 201，服务端同路径仅有 1 项，草稿保留，但原页面未再获取文件列表，6 秒后仍未看到新项。使用同一会话打开新页面，均能看到创建结果。详细日志在本工作区 `dist/release-check/check-tree-refresh.log`。
- `git diff --exit-code v1.17.1 v1.17.2 -- apps/web/src/ReadingPassword.tsx apps/web/src/EntryDialog.tsx apps/web/src/EntryMenu.tsx` 退出 0。定时检查可能使在途的强制刷新提前返回，解释了本机观察到的现象。远程日志只显示等待超时，没有请求时序，无法单凭日志确认触发条件。遇到时先在新标签页查看，或保存草稿后刷新，避免重复创建。本次保留原始验收结果与已公开的版本，不更改标签。

## 分支验收（已结束，本机服务已停止）

1. 通过[验收笔记](http://127.0.0.1:19172/?vault=5gf665e3&note=file_03b8f1a47ddfdf2b96c835affba331d8)登录工作笔记，凭据随交付消息提供。单击「项目」收起目录，再点图标展开。确认库名旁没有建库加号，「个人设置 → 笔记库管理 → 新建笔记库」仍能打开表单。
2. 在「个人设置 → 编辑与插件」中选择「Vditor Markdown」。查看「从这里开始.md」，在所见即所得与预览之间切换，检查编辑时标题标记有独立留白，标题、正文、列表与引用在两种模式下对齐。
3. 安装文件可在[正式版页面](https://github.com/invokerw/we-note/releases/tag/v1.17.2)或主工作区 `dist/v1.17.2/` 获取。自托管站点按[升级与回滚说明](../releases/v1.17.2.md)操作。本次未执行生产部署。

## 交付时状态

2026-12-30 `DELIVERED`。正式版为 `v1.17.2@d169bc7`。已推送主线 `7f08250` 和任务分支 `codex/chore-release-v1172-20261230`。`git diff --check` 与排除账本、任务记录后的 `git diff --exit-code v1.17.2` 通过。保留任务分支、独立工作区与本机服务等待用户验收，尚未合入本地 `main`。本次的版本字段、发布说明与首次建库测试修正只在发布分支。主工作区原有的两份设计文档保留未提交状态。

## 用户验收

2026-12-31 09:06（北京时间）`ACCEPTED`。用户回复「验收完毕」，确认本轮交付 `2c492eb2bcd31d524d399d77dcb4e9fa9bc7655d` 通过验收。该提交与正式版 `v1.17.2@d169bc7f38f1ee5f6d5a9d789822b10ba80e1681` 之间仅有账本和本任务记录的差异。主工作区保存的 9 个正式版附件均已通过 SHA-256 复核。保留上文记录的 macOS 附加验收结果和文件树刷新问题。

## 合并与清理记录

2026-12-31 09:09（北京时间）`MERGED`。通过 `git merge --ff-only codex/chore-release-v1172-20261230` 将本地 `main` 从 `7f0825035b4e3e70d8b5b2610a3667f67a8fa696` 快进到验收记录提交 `ffbf472b614c0fb8f25365fe754bb302b6f4c01e`。用 `git merge-base --is-ancestor` 确认发布、交付和验收提交均已合入。`git diff --check` 通过，除账本和本任务记录外，合并结果与 `v1.17.2` 完全一致。主工作区两份设计文档的 SHA-256 与合并前一致，仍未提交。

在与 `main` 同一提交的原工作区复测，12 项版本核对、Go API 测试、121 项 Web 单元测试、8 项 Web 发布检查、11 项发布及 API 就绪测试、桌面更新浏览器测试和 Web 生产构建均通过。Rust 库测试 30 项通过，默认跳过 1 项依赖公网的测试。本机 Chrome 复核登录、文件夹收放、建库入口、Vditor 对齐与手机布局通过。此前 macOS 附加验收发现的文件树刷新问题仍保留，未在本轮修改产品代码。

主工作区 `dist/v1.17.2/` 的 9 个正式版附件均通过 SHA-256 复核。`dist/accepted/CHORE-20261230-release-v1172/` 留存验收脚本、日志、截图、校验清单和 3 份本机预览产物。预览产物校验及 macOS 签名检查通过。未归档临时登录凭据、服务数据、SDK 或构建缓存。

09:09:01 使用 `./scripts/local.py stop` 停止本任务服务，确认 PID 32308 退出、`127.0.0.1:19172` 端口释放。09:09:22 完成工作区与本地任务分支清理，保留可从验收提交恢复的归档引用。本次验收仅合入本地 `main`，没有再次推送、变更远端发布分支或标签，也未执行生产部署。
