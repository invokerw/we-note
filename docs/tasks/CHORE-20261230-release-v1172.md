# WeNote v1.17.2 正式发布

> 推送并打新的release吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1172` · `chore` · 2026-12-30 |
| 状态与验收方式 | `IN_PROGRESS` · 任务分支验收 |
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
- [ ] 自审提交，推送发布分支及附注标签，核对 GitHub 正式构建及双架构镜像。
- [ ] 复核 GitHub Latest、五个平台的安装文件与桌面更新清单，提供下载及本机验收入口。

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
