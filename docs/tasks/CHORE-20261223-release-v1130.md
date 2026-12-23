# WeNote v1.13.0 正式发布

> push 并打一个新的 release吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261223-release-v1130` / `chore` / 2026-12-23 |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@1472d796ba73e01ab7c0deba340944da3f321901` |
| 分支 / worktree | `codex/chore-release-v1130-20261223` / `/Users/weifei/code/we-note/.worktrees/CHORE-20261223-release-v1130` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立验收服务 | 已停止，127.0.0.1:18993，任务工作区内的 `services/api/data/` 与 `dist/local/` |

## 范围和验收条件

按[发布与升级规范](../发布与升级.md)，从 GitHub 最新正式版 `v1.12.2@1006a50` 升次版本，包含已验收的[笔记标签](FEAT-20261222-note-tags.md)和[脑图分享修复](FIX-20261223-share-mind.md)。上一版标签相对当时主线 `23ec5c5` 只增加版本和发布文档，沿用已验收主线的产品代码。排除主工作区两份未提交设计文档、其他任务的合并清理和生产部署。

- [x] 将已提交的主线快进推送至 GitHub，确认远端提交。
- [x] 统一五端版本与说明，复测标签、分享、旧数据和升级提示，按本机工具链验证两端移动包。
- [x] 自审后推送发布分支和附注标签，确认 GitHub Release、五平台包、桌面更新签名、清单和双架构镜像。
- [x] 复查发布后升级和回退，交付独立登录入口及下载地址，保留分支和环境。

## 兼容性和升级清单

- 上版数据、历史、分享清单、附件、同步、备份与插件接口沿用。标签解析规则升至 3，读取旧 Markdown 索引时按需重建派生数据，不改写正文。单标签接口保留。纯数字和斜杠词可用全文搜索。新版网页组合查询需要配套 API。
- 升级前暂停写入，将数据库、笔记库和附件、`settings.key` 及部署配置复制到数据卷外的独立备份目录。先更新含 API 与网页的镜像，再刷新网页、更新客户端。代理保留 Host 和端口、Origin 与 Sec-Fetch-Site。原分享无需重发。
- 检查 `/healthz`、旧笔记和附件、标签交集与分享预览、保存重开和数据库完整性。默认最低版本维持 `1.1.0`，缺失或过低时检查 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。支持旧版时核对更新推荐。
- 回滚前暂停写入并另存增量，在隔离副本用上版镜像、配置和升级前备份核对读写和恢复结果，对账增量后再切换。若撤回客户端更新，将最新指向上版，修复另发更高版本。

## 执行记录

- 2026-12-23 `PLANNED`。核对 `gh release list`、`git ls-remote origin`、`git diff --check origin/main..main` 和 `git merge-base --is-ancestor origin/main HEAD`，均退出 0。远端主线为 `23ec5c5`，本地领先 17 个提交。目标分支和标签未占用。已创建并关联任务工作区。
- 2026-12-23 `IN_PROGRESS`。在 macOS ARM64 上先用 `python3 dist/release-check/versions.py` 校验，再调整版本、准备说明。执行 Web、Go、Rust 回归和本机打包，用 `./scripts/local.py start --port 18993` 建立验收入口。演练旧数据升级和回退后由标签触发正式发布，跟进 Actions 并核验公开产物。

### 发布前验证

- `git push origin 1472d796ba73e01ab7c0deba340944da3f321901:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端快进到 `1472d79`。通过 `gh variable get TAURI_SIGNING_PUBLIC_KEY` 和 `cmp` 核对，与 v1.12.2 更新公钥一致。主工作区未提交内容保持原样。
- `python3 dist/release-check/versions.py` 首次退出 1，主线 12 处仍为 1.12.1。统一至 1.13.0 后退出 0，最低版本 1.1.0 不变。`cargo metadata --locked --offline --no-deps --format-version=1` 及在 `apps/client` 和 `apps/web` 分别执行的 `npm ci --prefer-offline --no-audit --no-fund` 退出 0。
- 执行 `source dist/release-check/env.sh` 后，`./scripts/local.py start --port 18993`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18993/healthz` 均退出 0。仅监听本机，PID `21217`，数据 `services/api/data/`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。保留原有 Vite 分包大小提示。
- `go test -count=1 ./...`（`services/api`）、`cargo test --offline --locked --workspace --lib`（29 项通过，1 项按原配置忽略）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，113 项）、`python3 tests/release/check-web.py`（8 项）退出 0。`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 首次因沙箱禁止回环监听退出 1，允许监听后 7 项全过。
- `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，覆盖同步、登录、双链、插件、导入导出、两款编辑器的标签高亮和三套主题、组合搜索、分享密码、撤销及只读脑图。分别执行 `node apps/web/tests/<名称>.mjs` 的 desktop-updater、ios-entry、android-entry、macos-local-test 均退出 0，包括模拟原生入口。
- `git archive v1.12.2 services/api` 导出至任务目录，在导出目录编译旧 API。`python3 tests/release/client-upgrade.py dist/release-check/v1.12.2/wenote-api dist/local/wenote-api` 退出 0。原会话、旧笔记、低版本拒写、最低版本保存与重启验证成功。
- `python3 dist/release-check/upgrade-resources.py` 首轮在旧版含脑图的库查标签时收到 HTTP 500，退出 1。用旧版搜索生成索引，保留相同混合样本并对照两版标签接口，复测退出 0。新版可用旧会话读原笔记和图片，索引从无规则版本变为 3，组合查询正确，单标签接口正常。代理后的旧分享链接可建立会话、读取和下载原脑图，跨源提交被拒绝。重启后配置仍可读，回退旧程序与从独立备份恢复均通过。四次 SQLite 完整性和外键检查通过。
- `bash scripts/check-release-web.sh http://127.0.0.1:18993`、`python3 tests/release/check-login.py http://127.0.0.1:18993 1.13.0`、`WENOTE_TEST_ORIGIN=http://localhost:18993 node apps/web/tests/client-upgrade.mjs` 与 `python3 dist/release-check/policy.py` 退出 0。缺失版本或 1.0.9 得到 426，1.1.0 和 1.12.2 得到 1.13.0 推荐，当前和更高版本无推荐。旧网页提示刷新。
- `python3 dist/release-check/seed.py` 与 `node dist/release-check/browser.mjs` 退出 0。普通用户 `release-v1130@example.invalid` 在 1440 和 390 像素宽度登录成功，深链打开「工作/周会.md」。访客在两种宽度均可打开「工作/计划.mind.json」的只读脑图。验收库 SQLite 完整性与外键检查正常。无 GM 验收项。

### 移动端本机打包

- macOS ARM64 已安装 Android Studio 和 Xcode 27.3。`npm run android --prefix apps/client -- --debug` 首次退出 1，缺少 Android 命令行工具和 NDK。`npm run ios --prefix apps/client` 首次退出 1，缺少 rustup 和目标库。用任务的 `dist/release-check/mobile/` 放置临时工具，校验官方来源和下载摘要，未切换主机默认工具链。
- iOS 第二次因 Xcode 子进程未继承临时工具链设置退出 1。`source dist/release-check/mobile.sh` 后以任务专用 `XCODE_XCCONFIG_FILE` 指定 Rust 1.100.0 环境，重跑 `npm run ios --prefix apps/client` 退出 0。`python3 dist/release-check/mobile/verify.py ios` 退出 0，`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 包名 `com.wenote.ios`、1.13.0、iPhoneOS、ARM64、未签名。未安装到设备。
- 自审发现 Xcode 自动改写了本地构建号和工程引号，`python3 dist/release-check/mobile/normalize.py` 对照基线仅清除这两项临时变动。版本断言和 `git diff --check` 复跑通过。发布提交只升版本，补充 README、[发布说明](../releases/v1.13.0.md)、账本及任务记录。保留之前的最低版本和工作流，正式包由标签生成。
- Android 官方命令行工具、Build Tools 37.0.0 和 NDK 27.2.12479018 下载并验证摘要。NDK 单连接下载改为按段续传后，主动停止重复的旧下载。`source dist/release-check/mobile.sh` 后重跑 `npm run android --prefix apps/client -- --debug` 和 `python3 dist/release-check/mobile/verify.py android` 均退出 0。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 通过 v2 调试签名校验，包名 `com.wenote.desktop`、1.13.0、版本码 1013000，仅包含 ARM64。未安装到设备。Tauri 按默认调试配置临时移除 `.appicon` 后缀，已逐字节对照还原该生成差异。

### 提交前自审

- `git diff --cached --check` 和 `python3 dist/release-check/preflight.py` 对照 13 个文件。临时预检首次对旧锁文件中的第三方 `bytes 1.12.2` 也做了版本替换，断言退出 1。改为反向还原项目版本后逐字节比较，复检退出 0，第三方依赖保持不变。完整复核新增文档链接、升级顺序、标签范围、工作流及正式包名称。
- 主线 [Windows 首轮](https://github.com/invokerw/we-note/actions/runs/51281621028/job/158410472500) 在 `note-heading.mjs:135` 打开长标题时超过 6 秒。上一正式版也曾在此处超时。`git diff --exit-code v1.12.2 HEAD -- apps/web/tests/note-heading.mjs` 和 `python3 dist/release-check/heading-recheck.py` 退出 0，本机不改断言和超时连续通过三轮。单独跟进线上复测。

### 发布与跨平台验证补充

- 2026-12-23 16:14（北京时间），`git commit`、`git tag -a v1.13.0`、`git push --atomic --set-upstream origin`（限定任务分支和标签）与 `git ls-remote origin` 退出 0。核对远端标签对象 `2496c11`，解析到受测提交 `1dbea0e0729adf62e047ea9003699b6211978adc`。[发布工作流](https://github.com/invokerw/we-note/actions/runs/51284189793)已触发。
- [主线 Linux 作业](https://github.com/invokerw/we-note/actions/runs/51281621028/job/158410471734) 在 `apps/web/tests/note-tags.mjs:191` 报错。分屏补全后脚本在 Linux 发送 Meta+Z，仍显示 `#WeNote`，期望撤销回 `#we`。CodeMirror 和 ProseMirror 在非 Mac 平台使用 Control。将复验范围补充为三平台快捷键，先复现，再只校正同一任务分支中的验收脚本。保留原有断言、应用代码、版本、标签与发布流程。
- [x] 校验三端文末定位、标签补全、撤销和点击导航，复查发布提交与复测提交的产品文件一致性。保留原始 CI 结果，单列修订脚本后的验证结论。Windows 键鼠事件使用模拟验证，见下文的真机覆盖限制。
- `python3 dist/release-check/job-log.py 158410471734` 退出 0，取得失败断言。只改浏览器平台标识时本机原生撤销依然成功，`EDITOR_KEY_EVENT=1 python3 dist/release-check/tag-platform.py 'Linux x86_64'` 直接验证编辑器的键盘事件，退出 1，复现 Linux 的实际值和期望值。分屏编辑器未消费 Meta+Z。
- 仅在 `apps/web/tests/note-tags.mjs` 将文末、撤销和点击标签的修饰键改用项目既有的 Playwright `ControlOrMeta`。第一次模拟 Linux 时，两个撤销事件通过，Mac 把 Control 点击当作右键，测试退出 1。临时验证脚本对非 Mac 使用模拟的鼠标与键盘事件，未修改仓库断言。`EDITOR_KEY_EVENT=1 python3 dist/release-check/tag-platform.py 'Linux x86_64' Win32 Mac` 退出 0，前两轮模拟和第三轮本机原生浏览器均完成全部标签验证。模拟结果与 GitHub 实际三平台作业分开记录。
- `node --test apps/web/tests/note-tags.test.mjs` 通过 16 项。`git diff --check` 与对比 `v1.13.0` 的产品文件检查退出 0。自审本轮只改测试用的 6 行按键和本记录，无产品代码、移动资源或构建配置变化，不需要重新打包。复跑发布分支三平台验收。

### 发布结果

- 2026-12-23 16:30:16（北京时间）公开 [WeNote v1.13.0](https://github.com/invokerw/we-note/releases/tag/v1.13.0)。[Release 工作流](https://github.com/invokerw/we-note/actions/runs/51284189793)七个作业全部成功。`gh api repos/invokerw/we-note/releases/latest` 退出 0，已是最新正式版，非草稿，非预发布。
- `python3 dist/release-check/registry.py` 退出 0，核对 `ghcr.io/invokerw/we-note:v1.13.0` 清单摘要 `sha256:781aeb0e88c25e6345cb25cf732bcaf4512dcb1375974575f1abe784bc1614b4`。linux/amd64 与 linux/arm64 的镜像配置都指向 `1dbea0e`，服务端版本 1.13.0，最低客户端 1.1.0，升级地址为本次发布页。工作流已在每个架构运行网页、健康检查和登录策略测试。未更新生产站点或用户数据。
- `python3 dist/release-check/auto-verify.py public` 退出 0。下载至主工作区 `dist/v1.13.0/`，9 份公开附件共 102,066,248 字节。逐个比对 GitHub 的 SHA-256、长度、标签地址、发布说明。使用上版更新公钥验证两份 Minisign 包和签名中的版本，线上 `releases/latest/download/latest.json` 与下载的发布清单逐字节相同。
- macOS 手动安装映像与更新包的应用文件逐一相同，ARM64 与 Intel 两个切片签名检查通过。Mac 使用 ad hoc 签名，未公证。Windows x64 安装器没有 Authenticode 发行者签名。Android ARM64 正式包使用上版证书，v2、v3 签名与 16 KB 对齐通过，版本码从 1012002 升至 1013000。iPhone 为 ARM64 未签名包，Linux 为 amd64。五平台包内容和应用图标复核通过，未安装到真机。
- `bash dist/release-check/post-check.sh` 及 `python3 dist/release-check/policy.py` 退出 0。发布后复验历史会话、笔记、图片、分享、派生索引、设置、低版本拒写、升级提示、重启、回滚和副本恢复。独立服务的宽窄屏用户登录、访客脑图与数据库检查仍正常。

### 独立验收工作流

- 初始标签 [Linux 作业](https://github.com/invokerw/we-note/actions/runs/51284189759/job/158418964846) 在 `batch-library.mjs:326` 等待撤销移动提示超时，[Windows](https://github.com/invokerw/we-note/actions/runs/51284189759/job/158418964684) 在标签撤销处发送了错误的快捷键。原发布分支 [Linux](https://github.com/invokerw/we-note/actions/runs/51284189709/job/158418964884) 同样遇到按键问题，[Windows](https://github.com/invokerw/we-note/actions/runs/51284189709/job/158418964747) 在 `batch-library.mjs:195` 检查撤销按钮时未启用。
- 各作业日志由 `python3 dist/release-check/job-log.py <job-id>` 取得。`git diff --exit-code v1.12.2 v1.13.0 -- apps/web/tests/batch-library.mjs apps/web/src/useBatchCommands.tsx apps/web/src/BatchFeedback.tsx` 和 `python3 dist/release-check/batch-recheck.py` 退出 0。未改测试条件，本机完整批量操作场景连续三轮通过。
- 发布分支的跨平台测试修订提交为 [`8fea607`](https://github.com/invokerw/we-note/commit/8fea607965ebf75cb9911d87d9f6b23ebdd75d3f)，[复测工作流](https://github.com/invokerw/we-note/actions/runs/51285359193)使用同一份产品源码。未移动已公开的标签，也未将发布分支合入主线。
- 标签的 [macOS 作业](https://github.com/invokerw/we-note/actions/runs/51284189759/job/158418964435) 在 `vditor.mjs:548` 上传图片后切换分屏时，按钮在点击过程中从 DOM 移除，7 秒内未完成操作。主线 macOS 已通过该场景。复测分支的 [Linux 全套验收](https://github.com/invokerw/we-note/actions/runs/51285359193/job/158422834751) 通过。[Windows 首轮](https://github.com/invokerw/we-note/actions/runs/51285359193/job/158422835354) 在标签测试之前的 `phase2.mjs:367` 未读到两条任务列表项。`git diff --exit-code v1.12.2 v1.13.0 -- apps/web/tests/vditor.mjs apps/web/tests/phase2.mjs` 与 `python3 dist/release-check/phase2-recheck.py` 退出 0，本机按原条件连续三轮通过列表编辑场景。
- [桌面自动更新安装](https://github.com/invokerw/we-note/actions/runs/51284189829) 的 Windows x64 和 Intel Mac 通过。GitHub 因执行器容量不足取消了 Apple 芯片 Mac 安装作业和原发布分支 macOS 验收。用本机 ARM64 Mac 执行 `python3 tests/release/desktop-update-install.py --output dist/updater-native` 退出 0。独立测试应用按脚本从 1.2.1 升至 1.3.0 和 1.3.1，验证更新签名、撤回、替换、重启、离线更新和账号、笔记、附件与同步保留。正式发布包的签名与版本另行核对。
- 修订后的 macOS 首轮同样没有分配到执行器。`gh api repos/invokerw/we-note/check-runs/158422835266/annotations` 退出 0，确认 macOS ARM64 容量不足。用 `gh run rerun 51285359193 --failed` 复跑未完成验收的平台，退出 0。仅重跑 Desktop and web acceptance。
- 在 `8fea607` 上重跑 `CARGO_NET_OFFLINE=true WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0。ARM64 Mac 完整流程通过，包含长标题、任务列表、批量移动撤销、Vditor 保存图片后切换分屏、原生标签操作和访客只读脑图。
- `gh run rerun 51281621028 --job 158410472500` 退出 0。[主线 Windows 重跑](https://github.com/invokerw/we-note/actions/runs/51281621028/job/158428784637) 通过了首次超时的长标题及后续场景，最终在原测试 `note-tags.mjs:191` 复现了 Linux 相同的 Meta+Z 断言失败。
- 发布分支 [Windows 第二轮](https://github.com/invokerw/we-note/actions/runs/51285359193/job/158437809952) 在 `journal-calendar.mjs:255` 等待跨年日记标题超时。该步骤在主线重跑及发布分支首轮 Windows 作业都已通过。`git diff --exit-code v1.12.2 v1.13.0 -- apps/web/tests/journal-calendar.mjs` 和 `python3 dist/release-check/journal-recheck.py` 均退出 0，本机原样连续三轮通过。两个 Windows 复测作业均在标签用例之前退出，未能在真实 Windows 上验证修订后的快捷键。未更改断言或延长超时。
- [macOS 第二轮](https://github.com/invokerw/we-note/actions/runs/51285359193/job/158437810443) 再次因 GitHub 执行器容量不足取消。`gh api repos/invokerw/we-note/check-runs/158437810443/annotations` 退出 0，确认未分配到执行器。独立验收工作流仍有失败记录，已区分 GitHub 作业与本机验证结果。

### 验收入口（本机验收已结束）

- [发布页](https://github.com/invokerw/we-note/releases/tag/v1.13.0)与主工作区 `dist/v1.13.0/` 提供正式安装包。Mac 打开 `WeNote-v1.13.0-macos-universal.dmg` 并复制到「应用程序」，Windows 运行 x64 安装器，Linux x64 用 `sudo apt install ./WeNote-v1.13.0-linux-x64.deb`。Android ARM64 选择正式 APK，iPhone 先自行签名再安装。桌面自动更新入口在「个人设置 → 客户端更新」。
- 在运行任务服务的电脑打开 [本机验收站点](http://localhost:18993/)，使用 `release-v1130@example.invalid` 登录，密码仅在交付消息提供。服务仅绑定本机，桌面版可填写 `http://localhost:18993`。打开《周会.md》，查看正文中高亮的「项目」和「待办」标签。在笔记列表搜索 `#项目 #待办 预算` 应只显示《周会.md》。
- 在「工作」中打开《计划》脑图，使用分享功能复制访客链接，在隐私窗口打开应能缩放查看，不能编辑。`node dist/release-check/search-login.mjs` 退出 0，已在 1440 和 390 像素宽度验证登录、组合搜索唯一结果和访客只读脑图。

## 交付记录

2026-12-23 `DELIVERED`。远端主线为 `1472d79`，正式标签为 `v1.13.0@1dbea0e`。任务分支在 `8fea607` 上完成脚本复测。最终执行 `gh run view 51284189793`、`python3 dist/release-check/download.py`、`python3 dist/release-check/versions.py`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18993/healthz`、`node dist/release-check/search-login.mjs` 和 `git diff --check main` 均退出 0。

自审覆盖主线以来全部 14 个文件。再次以 `git diff --exit-code v1.13.0` 排除任务记录、账本和 `apps/web/tests/note-tags.mjs` 后退出 0。发布后仅更新该验收脚本和两份任务文档。保留工作区、验收实例与任务分支，待用户验收。本次未部署生产环境。

## 验收与合并

2026-12-23 17:04（北京时间）`ACCEPTED`。用户确认“验收完毕”。本次验收对应交付提交 `8512fe1`，正式标签 `v1.13.0@1dbea0e`，测试脚本修订提交 `8fea607`。`git merge-base --is-ancestor main HEAD`、`git diff --check main..HEAD` 和 `git diff --exit-code v1.13.0 HEAD`（仅排除本记录、账本和 `apps/web/tests/note-tags.mjs`）均退出 0。本地 `main@1472d79` 可以直接快进。前述独立验收工作流的结果和覆盖限制保持原记录。

验收后复跑 `python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`python3 dist/release-check/assets.py` 和 `python3 dist/release-check/policy.py`，均退出 0。通过 12 处版本、两份更新包签名、五平台产物及 6 种升级响应检查。`git ls-remote origin` 与 `gh api repos/invokerw/we-note/releases/tags/v1.13.0` 退出 0，远端标签未变化，9 份附件的 SHA-256 和发布说明与本机一致。

2026-12-23 17:06（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/chore-release-v1130-20261223`，本地 `main` 从 `1472d79` 快进至 `0b1bbd5`。对交付提交 `8512fe1` 和任务分支分别执行 `git merge-base --is-ancestor`，以及 `git diff --check 1472d79..main`，均退出 0。合入版本与交付提交之间仅更新任务记录和账本。合并后在相同提交的任务工作区复跑版本、更新签名校验及 `apps/web` 的 `node --test --test-concurrency=1 tests/*.test.mjs`，均退出 0，113 项网页测试全部通过。

17:05（北京时间）在任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status` 均退出 0，确认 PID 21217 退出，端口 18993 可重新绑定。9 份正式附件保留在主工作区 `dist/v1.13.0/`。本地构建包、网页、服务程序、停服后的验收数据与校验记录保存在 `dist/accepted/CHORE-20261223-release-v1130/`。831 个文件逐一与来源比对一致，归档目录内执行 `shasum -a 256 --quiet -c SHA256SUMS` 退出 0。源库与归档库的 SQLite 完整性及外键检查通过。

17:06:39（北京时间）完成本地清理。`git worktree remove`、`git branch --unset-upstream` 和 `git branch -d` 均退出 0，已复核任务目录和本地分支移除。原有两份未提交设计文档的 SHA-256 未变。保留远端发布分支与正式标签，本轮合并和归档只在本地完成。
