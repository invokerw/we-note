# WeNote v1.16.0 正式发布

> 推送并发布新的release吧

| 项目 | 内容 |
| --- | --- |
| 任务、类型与日期 | `CHORE-20261228-release-v1160` / `chore` / 2026-12-28 |
| 状态与验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@8aef4976c046a8bcbad33963563c7167f49c6a9a` |
| 分支 | `codex/chore-release-v1160-20261228` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261228-release-v1160` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立服务 | 本机端口 `19060`，工作区内 `services/api/data/` 和 `dist/local/server.log` |

## 范围与验收条件

按[发布与升级规范](../发布与升级.md)发布已验收的[笔记库重命名](FEAT-20261228-rename-vault.md)（`d8b1373`）。沿用稳定版发布流程。排除主工作区未提交的设计文档，不修改用户部署。发布分支保留至用户验收通过后再合入本地 `main`。

- [x] 核对远端、已验收提交和上一个正式版本，快进推送已验收主线。
- [x] 更新各端版本、使用说明和发布说明。完成旧数据升级与回滚演练，验证版本提示、跨端改名与本机移动包。
- [x] 复查全部差异，推送发布分支与附注标签，跟踪 GitHub Actions 和各端验收。
- [x] 核验公开正式版、五平台下载、自动更新清单与签名、双架构镜像，复测升级和本机验收入口，记录结果及限制。

## 兼容性、升级与回滚

相对 `v1.15.0@463921c`，新增所有者改名权限和 PATCH 接口。服务启动时自动创建恢复清单触发器。库名保存在原字段，库 ID、修订、笔记、附件、成员、分享链接及本机目录映射保留，无需手动迁移。旧服务未返回权限时客户端隐藏入口。同步协议、插件、导入格式、深链及最低版本不变。镜像最低客户端 `1.1.0`，缺失或低于门槛时应收到 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级链接。

1. 暂停写入，备份数据库、笔记、附件、`settings.key` 和部署配置到卷外，同时保存客户端本机数据。记录旧库、笔记版本及内容样本。
2. 先升级服务端和网页，检查 `/healthz`、登录、原库、读写和改名，再更新安装版，核对刷新、同步、重启及恢复清单。
3. 如需撤销改名，先由所有者在新版改回。回滚时停写并另存增量，用 `v1.15.0` 和原配置在隔离副本核验当前数据及升级前备份，核对增量后再切换。若需撤回桌面更新，将最新正式版指向上一份可用清单。

## 状态与验证记录

- 2026-12-28 `PLANNED`。`gh release list`、`git ls-remote origin`、`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main` 和 `git diff --exit-code d8b1373 main -- . ':(exclude)docs/**'` 退出 0。远端 `main@ee0365e`，本地领先 4 个提交，上一正式版 `v1.15.0`。新分支和标签可用。建立并关联任务工作区，未带入两份未提交文档。
- 2026-12-28 `IN_PROGRESS`。macOS ARM64，已安装 Android Studio 和 Xcode 27.3。计划先检查版本，再更新版本与发布文档。运行 Go、Rust、网页、Chrome、APK 和 IPA 构建测试，用 `./scripts/local.py start --port 19060` 交付独立服务。发布后复验公开文件与升级入口。

### 推送与版本检查

- `git push origin 8aef4976c046a8bcbad33963563c7167f49c6a9a:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 均退出 0。远端由 `ee0365e` 快进至 `8aef497`。触发[主线验收](https://github.com/invokerw/we-note/actions/runs/52238795686)和[桌面安装更新](https://github.com/invokerw/we-note/actions/runs/52238795706)。`gh api repos/invokerw/we-note/releases/latest` 确认上版为 `v1.15.0`。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 和 `cmp` 退出 0，公钥未变。`curl -I` 确认目标 GHCR 标签为 404。
- `python3 dist/release-check/versions.py` 初次退出 1，12 处均为 `1.15.0`。只更新 WeNote 自有版本字段，保留 Cargo.lock 中版本恰为 `1.15.0` 的 `portable-atomic` 依赖。补充 README 的「编辑和整理」及[升级说明](../releases/v1.16.0.md)。复测版本脚本、`cargo metadata --locked --offline --no-deps --format-version=1` 和 `git diff --check` 均退出 0。

### 本机测试与旧版升级

- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 退出 0。`source dist/release-check/env.sh` 后，`./scripts/local.py start --port 19060`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19060/healthz`、`npm run build:desktop --prefix apps/web` 都退出 0。网页 `apps/web/dist/`，安装版前端 `apps/client/dist/`，API `dist/local/wenote-api`。`http://localhost:19060/`，PID `34504`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。保留已有 Vite 指令与大分包警告。
- `services/api` 下 `go test -count=1 ./...`、`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs`（118 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）均退出 0。`cargo test --locked --offline --workspace --lib` 首次在桌面前端就绪前退出 101，缺少 `apps/client/dist`。前端构建完成后原命令退出 0，30 项通过，1 项按原设置忽略。`node apps/web/tests/desktop-updater.mjs` 和在 `apps/client` 下生成对照图标的 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 退出 0。
- `git archive v1.15.0 services/api` 导出旧版，导出目录内 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api` 退出 0。`bash dist/release-check/compat.sh` 退出 0。`python3 tests/release/client-upgrade.py dist/release-check/v1.15.0/wenote-api dist/local/wenote-api` 验证旧会话、最低版本读写、低版本拒写和重启。`upgrade-rename.py` 在旧版创建两库，升级后改成同名，验证原 ID、权限、笔记版本、修订、原文和恢复清单。重启与回退程序保留新名称，恢复升级前备份得到原名。`upgrade-resources.py` 验证 Markdown、图片字节、标签、搜索、分享会话、下载及日记设置。各阶段 SQLite 完整性和外键通过。
- `bash scripts/check-release-web.sh http://127.0.0.1:19060`、`python3 tests/release/check-login.py http://127.0.0.1:19060 1.16.0`、`python3 dist/release-check/policy.py`、`WENOTE_TEST_ORIGIN=http://localhost:19060 node apps/web/tests/client-upgrade.mjs` 均退出 0。未传版本、1.0.9 返回 426 和升级入口，1.1.0、1.15.0 推荐升级，1.16.0、1.16.1 无提示。旧网页收到刷新提示，刷新后恢复。
- `node dist/release-check/accept.mjs --create` 退出 0。普通用户 `release-v1160@example.invalid` 在 1440 和 390 像素宽度登录[验收笔记](http://localhost:19060/?vault=p5q4tf9h&note=file_6512e4755889d3ca3aa41c8394456dfe)，取消、改名、刷新、核对原文件及改回原名均通过。复查两张截图，名称和按钮均可读。此发布的人工验收无需 GM，密码随交付消息提供。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 首轮在 `vault-switch.mjs:70` 等待第二次切库错误提示超时，退出 1。之前的 22 项库管理用例全部通过。`git diff --exit-code v1.15.0 main -- apps/web/tests/vault-switch.mjs` 和 `python3 dist/release-check/recheck.py vault-switch` 均退出 0，原用例在临时实例连续 3 次通过。保留原始断言与时限，复测整套验收。
- 复跑上述 `node tests/e2e/desktop.mjs --browser` 退出 0。覆盖双设备同步、账号存储、宽窄屏改名、切库、Android 和 iOS 入口、离线编辑、日记、插件、分享、搜索和导入。按原配置跳过系统 WebView 专用日记用例。`python3 dist/release-check/mixed.py` 退出 0。对照 v1.15.0 归档网页与服务，新网页连旧服务隐藏改名按钮，旧网页连新服务可读新库名，新网页连新服务显示改名按钮。三种组合均打开旧笔记，客户端请求头版本正确。
- [主线 Linux](https://github.com/invokerw/we-note/actions/runs/52238795686/job/161543255845) 通过全部 22 项库管理测试，随后在 `journal-templates.mjs:68` 等待「无法保存设置」提示超时。`python3 dist/release-check/job-log.py 161543255845` 与 `git diff --exit-code v1.15.0 main -- apps/web/src/journal apps/web/tests/journal-templates.mjs apps/web/tests/choices.mjs apps/web/src/Choice.tsx` 均退出 0。`python3 dist/release-check/recheck.py journal-templates` 首次同处超时退出 1。临时诊断 `python3 dist/release-check/probe-journal.py` 退出 0，观察到 8 次模拟存储失败的提示，完整原用例再连续跑 3 次退出 0。未更改日记逻辑、测试或超时。主线两种 Mac 架构和 Windows 更新安装均已通过。

### 本机客户端打包

- Mac 上有完整 Xcode 27.3 和 Android Studio。`bash dist/release-check/mobile/rust.sh` 在工作区校验安装 Rust 1.100.0 和 iOS、Android ARM64 目标，退出 0。未改动系统默认工具链。
- 加载 `dist/release-check/mobile.sh` 后 `CARGO_NET_OFFLINE=true npm run ios --prefix apps/client`、`python3 dist/release-check/mobile/verify.py ios` 和 `python3 dist/release-check/mobile/normalize.py` 退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 压缩结构、`com.wenote.ios`、`1.16.0`、iPhoneOS、ARM64、未签名状态均通过。已复核并还原 Xcode 临时生成的引号和构建号。真机安装需自行签名，本轮未上机。
- 在 `apps/client` 执行 `CARGO_NET_OFFLINE=true npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote v1.16.0 Test","identifier":"com.wenote.desktop.localtest.v1160","plugins":{"wenote-local-test":{"port":19060}},"build":{"beforeBuildCommand":""}}' -- --locked`，复用当前任务已构建的桌面前端。构建、`codesign --verify --deep --strict` 和 `plutil` 退出 0。Mac 与 iPhone 均含本轮前端 `index-BoISCpR3.js`。在工作区根目录用 `open 'target/debug/bundle/macos/WeNote v1.16.0 Test.app'` 连接 `http://127.0.0.1:19060`。该包使用独立标识和临时签名，未公证。本轮未直接操作 macOS 原生窗口。
- `source dist/release-check/mobile.sh` 后运行 `python3 dist/release-check/mobile/android.py`、`python3 dist/release-check/mobile/ranges.py` 和 `bash dist/release-check/android-build.sh`，均退出 0。任务目录独立安装校验 NDK 27.2.12479018、Android 命令行工具和 Build Tools 37。脚本调用 `CARGO_NET_OFFLINE=true npm run android --prefix apps/client -- --debug`、`python3 dist/release-check/mobile/verify.py android` 及 `android-restore.py`。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 通过压缩结构、v2 调试签名、`com.wenote.desktop`、`1.16.0`、版本码 `1016000` 和唯一架构 `arm64-v8a` 校验。本轮未上机。此调试包仅供隔离测试设备使用，可用 `adb install apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 安装，再执行 `adb reverse tcp:19060 tcp:19060` 并选择 `http://127.0.0.1:19060`。正式用户请使用发布页签名包。
- `python3 dist/release-check/local-assets.py`、`shasum -a 256 -c dist/release-check/local-sha256`、`git diff --exit-code -- apps/client/src-tauri/gen/android` 均退出 0。三个本机包与任务桌面前端入口一致，验收库原名、SQLite 完整性及外键正常，Gradle 临时配置和调试后缀已按原文件复原。

### 候选版本自审

对照 `main@8aef497` 逐一复核 9 个版本文件、README、发布说明、开发账本与本记录。只修改 WeNote 版本和说明，未引入依赖更新、业务变更、构建产物、登录密码、签名配置或工作流改动。将用法放在 README「编辑和整理」表格，核对所有者权限、其他设备刷新、保留原路径、备份与回滚说明。主工作区两份设计文档保持原样。独立 CI 的超时按原用例跟踪，正式安装包由标签工作流构建。

## 正式发布与远端验收

- `git diff --cached --check`、`python3 dist/release-check/preflight.py`、`python3 dist/release-check/versions.py` 和 `git diff --check main..HEAD` 均退出 0。13 个提交文件与白名单一致，源码与配置逐字节比对只含预期版本替换，公钥与设计文档未变。`git commit`、`git tag -a v1.16.0`、`git push --atomic --set-upstream origin` 和 `git ls-remote origin` 都退出 0。标签对象 `18caa18da8ca45ee1b3568afd575048515cb2004`，受测发布提交 `d34fd1569d338fdd35756e750702de5f7f29d36e`。
- 2026-12-28 14:38:37（北京时间），[Release 第 34 次运行](https://github.com/invokerw/we-note/actions/runs/52241070636)已触发。`gh api` 核对标签、提交和待审批环境，退出 0，无待审批。另有[标签验收](https://github.com/invokerw/we-note/actions/runs/52241070542)、[发布分支验收](https://github.com/invokerw/we-note/actions/runs/52241069888)和[分支更新安装测试](https://github.com/invokerw/we-note/actions/runs/52241070004)，全部指向同一提交。
- `python3 dist/release-check/job-log.py 161543255956` 退出 0。[主线 Windows](https://github.com/invokerw/we-note/actions/runs/52238795686/job/161543255956) 已通过改名，之后在 `assistant-search-settings.mjs:104` 的窄屏菜单边界断言失败。`git diff --exit-code v1.15.0 main -- apps/web/tests/assistant-search-settings.mjs apps/web/tests/assistant-credentials.mjs apps/web/src/assistant` 和 `python3 dist/release-check/recheck.py assistant-credentials` 均退出 0，本机原脚本连续三轮通过。主线 macOS 因执行器不足取消，`gh run rerun 52238795686 --failed` 退出 0，重跑主线独立验收。
- [标签 Linux](https://github.com/invokerw/we-note/actions/runs/52241070542/job/161550434324) 通过库管理 22 项后在 `note-heading.mjs:135` 等待长文件名超时。`python3 dist/release-check/job-log.py 161550434324`、`git diff --exit-code v1.15.0 v1.16.0 -- apps/web/tests/note-heading.mjs` 和 `python3 dist/release-check/recheck.py note-heading` 退出 0，未改用例，连续三轮通过。主线第二轮 Windows 与分支首轮 Windows 的日记模板分别在第 180 行等待手机创建按钮启用、第 94 行等待模板选中时超时。发布分支的三项原生桌面升级安装均完成并通过。
- 先检查 Linux、Windows、Android、iPhone 四份正式归档。`python3 dist/release-check/check-origin.py --in-progress` 首次退出 1，Build Tools 37 的签名证书字段为 `V3.0 Signer:`。对照新旧两份 `apksigner verify --verbose --print-certs` 输出，校正本地校验脚本后复跑退出 0。四份归档的工作流、提交、GitHub SHA-256 通过，Windows Minisign 更新签名和签名版本通过，iPhone 包标识 `com.wenote.ios`、版本 `1.16.0.34`、iPhoneOS 正确，Android v2/v3、单一签名证书与 v1.15.0 一致，16 KB 对齐通过。
- [服务端镜像构建](https://github.com/invokerw/we-note/actions/runs/52241070636/job/161550434211)成功，工作流对两个平台的启动、网页和登录门槛检查通过。`python3 dist/release-check/registry.py` 退出 0。`ghcr.io/invokerw/we-note:v1.16.0` 的清单摘要为 `sha256:1688397cc4ae8075e3de4b854c795a4e9a4d2d38a8a37c89e92c613533dd55fa`。`linux/amd64`、`linux/arm64` 的配置摘要、提交号、服务版本、最低客户端和发布地址均已核实。
- [标签 macOS](https://github.com/invokerw/we-note/actions/runs/52241070542/job/161550434609) 在 `batch-library.mjs:326` 等待撤销提示时超时。`git diff --exit-code v1.15.0 v1.16.0 -- apps/web/tests/batch-library.mjs apps/web/tests/journal-templates.mjs` 和 `python3 dist/release-check/recheck.py batch-library journal-templates` 退出 0，原样交叉运行共 6 轮通过。相同发布提交上，标签 Windows、分支 Linux 和 macOS 的整套验收首轮通过，主线第二轮 Linux 也已通过。`gh run rerun 52241069888 --failed` 退出 0，重跑分支 Windows。
- [首轮 macOS 通用包](https://github.com/invokerw/we-note/actions/runs/52241070636/job/161550434685) 排队后被取消，发布步骤跳过。`gh api` 核对作业注解，GitHub 提示 macOS ARM64 执行器容量不足，未分配到主机。`gh run rerun 52241070636 --job 161550434685` 退出 0，仅重跑 Mac 和依赖该任务的发布步骤。`gh api` 确认[第二轮 Mac 构建](https://github.com/invokerw/we-note/actions/runs/52241070636/job/161560630910)已获取执行器，无待审批项。镜像和其余四个平台成功结果保留，标签不变。
- `gh run rerun 52241070542 --failed` 与 `gh run rerun 52238795686 --failed` 均退出 0，分别复跑标签和主线的独立验收。2026-12-28 15:20（北京时间）核对 `python3 dist/release-check/monitor.py 0`。发布分支的桌面与网页验收 3/3、桌面更新安装 3/3 均通过。相同提交的独立标签验收中，Windows 通过，[Linux 第二轮](https://github.com/invokerw/we-note/actions/runs/52241070542/job/161561097050)在库管理和改名全部通过后于 `batch-library.mjs:326` 等待撤销提示超时，macOS 仍在执行。主线第三轮 Linux 通过，Windows 执行中，[macOS](https://github.com/invokerw/we-note/actions/runs/52238795686/job/161561114603) 因 GitHub 多次未能分配执行器而取消。按上述独立用例和发布分支结果记录差异，未调整产品和测试断言，未改动正式标签。

### 公开版本与产物核验

- 2026-12-28 15:13:24（北京时间），GitHub Actions 的 [Release](https://github.com/invokerw/we-note/actions/runs/52241070636) 成功发布 [WeNote v1.16.0](https://github.com/invokerw/we-note/releases/tag/v1.16.0)。第二轮 7 项全部通过。`gh release view v1.16.0`、`gh api repos/invokerw/we-note/releases/latest`、`git ls-remote origin` 均退出 0。正式版 ID `500486425`，非草稿、非预发布，已标为 Latest。9 份附件共 102,187,108 字节。
- `bash dist/release-check/post.sh`、`python3 dist/release-check/check-origin.py --in-progress` 和 `python3 dist/release-check/check-origin.py` 退出 0。在主工作区 `dist/v1.16.0/` 重新下载全部公开文件。匿名访问 9 个下载地址均返回 200，SHA-256、大小、发布说明与固定版本链接通过。8 个安装、更新或签名文件与 5 份来自 `d34fd15` 的 Actions 归档逐字节一致。`latest.json` 与[稳定更新入口](https://github.com/invokerw/we-note/releases/latest/download/latest.json)相同。通过仓库原脚本复核两份更新包的 Minisign 签名与签名版本。GHCR 双架构摘要不变。
- macOS 通用 DMG 内的应用与更新包逐文件相同，arm64、x86_64 使用 ad hoc 签名，未公证。Windows x64 EXE 无 Authenticode 发行者签名。Linux 为 amd64 DEB。Android 正式包升级证书保持不变，版本码从 `1015000` 升至 `1016000`。iPhone ARM64 为未签名包。五平台图标均通过检查，移动设备真机安装未测。
- `bash dist/release-check/local-post.sh` 退出 0。发布后复验本机服务、客户端三个包、登录与深链、两种屏宽改名、SQLite、升级和回退、低版本拒写、旧网页刷新及新旧版本交叉访问。`python3 dist/release-check/delivery.py` 和 `git diff --check v1.16.0` 退出 0。复核交付差异仅为本记录和开发账本，主工作区两份未提交设计文档的 SHA-256 未变。

## 交付与验收

2026-12-28 `DELIVERED`。已推送原主线 `8aef497` 和发布提交 `d34fd1569d338fdd35756e750702de5f7f29d36e`，保留发布分支、任务工作区和本机服务，待用户验收后合并。未升级或修改生产部署。

1. 用 `release-v1160@example.invalid` 登录[本机验收笔记](http://localhost:19060/?vault=p5q4tf9h&note=file_6512e4755889d3ca3aa41c8394456dfe)。打开「个人设置 → 笔记库管理」，把「工作笔记」重命名为「项目资料」。刷新页面后，检查当前库和「验收说明.md」原文。
2. 也可改名「旅行手记」，核对没有切换当前库。用本机 Mac 验收包登录同一账号后同步，核对库名与原目录。按需改回初始名称。
3. 正式用户从[下载页](https://github.com/invokerw/we-note/releases/tag/v1.16.0)获取安装包，macOS 和 Windows 支持应用内更新。自托管升级与回滚见[发布说明](../releases/v1.16.0.md)。

## 验收与合并

2026-12-29 10:09:30（北京时间）`ACCEPTED`。用户确认合并发布分支。`v1.16.0` 的正式提交为 `d34fd1569d338fdd35756e750702de5f7f29d36e`，交付提交为 `dd4f9b76a42366042c2ba1074e539115162651f8`。`git ls-remote origin` 核对分支和标签一致。`git merge-base --is-ancestor` 确认 `v1.16.1` 交付分支已包含 `v1.16.0` 交付提交及本地 `main` 的 `ee68652`，因此在 `v1.16.1` 分支一并记录两次发布的验收。`git diff --check main..ac8ce7a` 通过，各交付提交与对应正式标签在 `docs/` 之外没有差异。

在本任务工作区执行 `python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`shasum -a 256 -c dist/release-check/local-sha256` 和 macOS 验收包的 `codesign --verify --deep --strict`，均退出 0。12 项版本检查、桌面更新清单、APK、IPA 和 macOS 验收包校验通过。用 Python 按 `dist/release-check/published.json` 核对主工作区 `dist/v1.16.0/` 的 9 份正式附件，大小与 SHA-256 全部一致。

2026-12-29 10:09:52（北京时间）执行 `git merge --ff-only codex/chore-release-v1161-20261228`，本地 `main` 从 `ee68652` 快进至 `922b22baef02a1ac0a6628455b1c8dc77172b3e8`，无冲突。`git merge-base --is-ancestor` 确认本次交付 `dd4f9b7`、两个正式标签和两条发布分支均已合入。`git diff --check ee68652..main` 退出 0。与 `v1.16.1` 正式标签相比，仅开发账本及两份发布任务记录有差异。

合并后在 `v1.16.1` 任务工作区复测合并结果。`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`apps/web` 下的 `node --test --test-concurrency=1 tests/*.test.mjs`（118 项）和 `python3 dist/release-check/recheck.py account-mcp`（宽窄屏各 3 轮）均退出 0。复测日志保存在 `dist/accepted/CHORE-20261228-release-v1161/release-check/merge-*.log`。

本任务验收服务在合并前检查时已停止。10:10:19 执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0，确认端口 19060 可重新绑定。网页、客户端、服务程序、验收数据与验证记录归档到 `dist/accepted/CHORE-20261228-release-v1160/`。660 个文件逐一与来源核对一致，`shasum -a 256 --quiet -c SHA256SUMS` 和 macOS 验收包的 `codesign --verify --deep --strict` 均退出 0。源库与归档库的 SQLite 完整性及外键检查均通过。

10:12:18（北京时间）`MERGED`。任务工作区清理前没有待提交改动。`git worktree remove`、`git branch --unset-upstream`、`git branch -d` 均退出 0，已核对工作区与本地分支移除。主工作区两份未提交设计文档的 SHA-256 未变。本次仅在本地合并和归档，保留远端发布分支与标签，未操作生产部署。
