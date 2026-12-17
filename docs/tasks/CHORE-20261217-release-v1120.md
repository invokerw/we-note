# WeNote v1.12.0 正式发布

> 推送并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261217-release-v1120` / `chore` / 2026-12-17 |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@013738064dfb39ffc19f98e8b0141f2cae470112` |
| 分支 / worktree | `codex/chore-release-v1120-20261217` / `/Users/weifei/.codex/worktrees/release-v1120/we-note` |
| 影响端 | Web、服务镜像、macOS、Windows、Linux、Android、iOS |
| 独立实例 | 任务目录 `dist/local/`，本机端口 `18985`，独立数据目录 `services/api/data/` |

## 发布范围和验收条件

从 GitHub 最新正式版 `v1.11.0@90d3c18` 到当前主线新增[八款可选图标](CHORE-20261217-app-icon.md)，已验收。按[版本规范](../发布与升级.md)递增次版本，默认小彩书，应用名 WeNote。发布到 GitHub 和 GHCR，站点管理员自行安排生产升级。

- [x] 推送已验收的主线，确认远端提交与发布标签。
- [x] 统一版本、编写发布说明，验证服务、网页、图标选择、更新及升级回滚。
- [x] 从受测提交创建附注标签，核对正式 Release、五平台安装包、更新清单和签名、双架构服务镜像及工作流。
- [x] 交付发布地址、产物和本地验收入口，保留任务分支及独立环境。

## 兼容性与回滚

本机图标选择独立于账号、同步协议、备份格式与服务器数据，不需要数据迁移。默认最低版本 `1.1.0` 不变，缺少版本和低于门槛的请求应返回 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级入口。覆盖安装前保存草稿并完成同步，确认旧笔记库可访问。若 iOS 提示重新定位，先确认原库位置。自托管升级前暂停写入，备份数据库、附件、`settings.key` 和配置，在副本演练从上一版升级、重启、旧会话与笔记读写。回滚时先保存增量数据，使用上版镜像与升级前备份副本恢复并比对，客户端可先恢复默认图标再安装上版。若需撤回更新，恢复上一版更新入口并发布更高版本号修复。

## 执行记录

- 2026-12-17 `PLANNED`，确认远端 `main@f76fb3a`、最新正式版本 `v1.11.0` 与空闲端口。从干净的本地 `main` 创建任务工作区，`git diff --check origin/main..main` 通过。
- 2026-12-17 `IN_PROGRESS`，计划运行 12 处版本校验、独立服务与前端构建、Go、Rust 和浏览器测试、前一版升级回滚，以及标签发布后的产物校验。
- `python3 dist/release-check/versions.py` 首轮退出 1，12 处均为 `1.11.0`。`git push origin 013738064dfb39ffc19f98e8b0141f2cae470112:refs/heads/main` 与 `git ls-remote --heads origin refs/heads/main` 退出 0，主线快进 13 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 与上一版更新公钥 `cmp` 通过。Web 和客户端的 `npm ci --prefer-offline --no-audit --no-fund` 均退出 0。

### 发布前自审与验证

以下命令均在任务分支执行，退出 0。

- 复核完整版本差异及[发布说明](../releases/v1.12.0.md)。`python3 dist/release-check/versions.py` 复测 12 处均为 `1.12.0`。`git diff --exit-code v1.11.0 -- services/api ':!services/api/cmd/wenote-api/main.go'` 确认服务端除版本入口外无变化，入口只改版本默认值。`git diff --check` 通过。
- `WENOTE_MIN_CLIENT_VERSION=1.1.0 WENOTE_UPGRADE_URL=https://github.com/invokerw/we-note/releases/tag/v1.12.0 ./scripts/local.py start --port 18985`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18985/healthz` 和 `npm run build:desktop --prefix apps/web`。Web 和安装版前端分别位于 `apps/web/dist/` 与 `apps/client/dist/`，构建仍有分包大小提示。
- `go test ./...`（`services/api`）、`cargo test --offline --locked -p wenote-sync`（29 项）、`cargo test --offline --locked -p wenote-desktop --lib`（10 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）和 `node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）。依赖外部服务的 Rust 用例另行演练。
- `bash scripts/check-release-web.sh http://127.0.0.1:18985`、`python3 tests/release/check-login.py http://127.0.0.1:18985 1.12.0`、`WENOTE_TEST_ORIGIN=http://localhost:18985 node apps/web/tests/client-upgrade.mjs`，以及 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-updater.mjs`。覆盖模拟原生接口的八款图标选择、失败恢复、恢复默认、登录、旧页面提示、升级下载与 426 处理。
- `source dist/release-check/env.sh` 后执行 `unset WENOTE_MIN_CLIENT_VERSION WENOTE_UPGRADE_URL WENOTE_TEST_ORIGIN`，使用临时数据分别运行 `python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py`。从 `v1.11.0` 升级后继续使用原会话，验证拒绝低版写入、支持版本修改、重启持久化、MCP、原笔记 Markdown、图片字节、日记设置及旧版恢复备份。`python3 dist/release-check/seed.py` 已验证专用账号登录和示例笔记读取，凭据仅保存在本机。

### 标签与托管验收

- `git diff --cached --check`、`git diff --check main..HEAD`、`git push -u origin codex/chore-release-v1120-20261217` 退出 0。核对 `0137380..1927ee8` 的 10 个文档目录外文件，逐字节确认只替换版本。`git tag -a v1.12.0 1927ee8`（含发布主题）、`git push origin refs/tags/v1.12.0`、`git ls-remote --tags origin 'refs/tags/v1.12.0*'` 均退出 0。远端附注标签 `78b651c` 指向 `1927ee809d2300fcd08b08af25985fd24fd8d188`。已触发[正式发布](https://github.com/invokerw/we-note/actions/runs/49992414244)和[标签验收](https://github.com/invokerw/we-note/actions/runs/49992414286)。
- `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。8 个 Rust 集成用例及 26 个 Node 脚本覆盖同步、编辑、图片、备份、导入导出、插件、分享和原生图标资源。本机跳过单独的系统 WebView 日记同步子项。`python3 dist/release-check/additional.py` 退出 0，复查个人设置、主题与 Markdown 工具栏。
- `node dist/release-check/browser.mjs` 前两次尝试从手机笔记或目录面板打开设置，均因入口位置有误退出 1。将本机验证步骤修正为从直达笔记返回列表、点头像进入外观，复测退出 0。在 1440 和 390 像素宽度登录、打开指定笔记，确认网页隐藏安装版专用控件。`sqlite3 -readonly services/api/data/wenote.db 'PRAGMA quick_check;'` 返回 `ok`。
- [主线更新安装演练](https://github.com/invokerw/we-note/actions/runs/49991393287) 已通过 Windows、Apple 芯片及 Intel Mac。[主线首轮 Windows](https://github.com/invokerw/we-note/actions/runs/49991393267/job/154095648463) 在 `journal-calendar.mjs:219` 重载后读到快捷栏开关为 `true`，预期 `false`。`git diff --exit-code v1.11.0..HEAD -- apps/web/tests/journal-calendar.mjs apps/web/src/journal` 与 `python3 dist/release-check/calendar-recheck.py` 均退出 0。独立账号连续三轮通过，保留原断言、用例和超时。
- [主线首轮 Mac](https://github.com/invokerw/we-note/actions/runs/49991393267/job/154095648500) 在 `vditor.mjs:159` 等待「分屏编辑」按钮稳定时超时。[发布分支首轮 Ubuntu](https://github.com/invokerw/we-note/actions/runs/49992348468/job/154098799809) 在 `assistant-search-settings.mjs:104` 读取窄屏选项位置时超出预期。相应测试与上一版一致。`python3 dist/release-check/editor-recheck.py` 和 `python3 dist/release-check/search-recheck.py` 各复跑原测试三轮，均退出 0。正式标签的 Windows 和 Ubuntu 首轮均通过。
- [更新安装演练](https://github.com/invokerw/we-note/actions/runs/49992348493) 在 Windows、Apple 芯片 Mac 和 Intel Mac 均成功。`python3 dist/release-check/registry.py` 退出 0，镜像 `ghcr.io/invokerw/we-note:v1.12.0` 索引摘要为 `sha256:561dd681a49a0fb3e0e562ecc50bb00362d58235f97006a1b07f3d812750b43d`。核对 `linux/amd64`、`linux/arm64` 的镜像配置和摘要，两者均指向 `1927ee8`，默认服务版本 `1.12.0`、最低版本 `1.1.0`、正式升级入口均正确。发布作业已在两种架构上分别启动服务并完成网页和登录检查。
- `gh run rerun 49992348468 --failed` 仅重跑 Ubuntu，[发布分支第二轮](https://github.com/invokerw/we-note/actions/runs/49992348468/attempts/2) 三个平台均通过。`gh run rerun 49991393267 --failed` 复验首轮两项，[主线第二轮](https://github.com/invokerw/we-note/actions/runs/49991393267/attempts/2) Windows 通过。Mac 在另一处 `batch-library.mjs:326` 等待「已撤销移动 1 项」超时。`git diff --exit-code v1.11.0..HEAD -- apps/web/tests/batch-library.mjs` 和 `python3 dist/release-check/batch-recheck.py` 退出 0，原断言连续复验三轮均通过。
- 再次执行 `gh run rerun 49991393267 --failed`，只重跑 Mac。[主线第三轮](https://github.com/invokerw/we-note/actions/runs/49991393267/attempts/3) 全部通过。`gh run list` 最终核对 6 组工作流均为 `success`，复验期间未修改测试、超时限制、代码、标签或正式附件。

### 正式版与下载核验

- 2026-12-17 14:52:04（北京时间）[WeNote v1.12.0](https://github.com/invokerw/we-note/releases/tag/v1.12.0) 正式公开。`gh release view v1.12.0` 和 `gh api repos/invokerw/we-note/releases/latest` 退出 0，确认当前最新正式版，非草稿、非预发布。发布工作流的 5 个客户端、镜像和发布作业全部成功。
- `python3 dist/release-check/download.py` 退出 0。从 GitHub 下载 9 个附件至 `/Users/weifei/code/we-note/dist/v1.12.0/`，共 101,265,702 字节。每项名称、大小、SHA-256、版本固定链接、说明均匹配。`node dist/release-check/verify-updater.mjs` 用延续自上一版的公钥验证 Mac 通用包和 Windows x64 安装包的更新签名。`releases/latest/download/latest.json` 与版本固定清单逐字节相同。
- `python3 dist/release-check/assets.py` 校验 DMG、Mac 两种架构、Linux amd64 包、iPhone ARM64 和 Android ARM64。APK 已通过签名、证书延续与 16 KB 对齐检查，版本码从 `1011000` 升至 `1012000`。`python3 dist/release-check/publisher.py` 首轮将 `/var` 与其真实目录作比较时中止，统一解析后退出 0。Mac 两种架构均通过 `codesign --verify --strict --all-architectures`，为临时签名。Windows 安装程序没有 Authenticode 发行者签名。iPhone IPA 未签名，需自行签名后安装。
- 用 `npm exec -- tauri icon src-tauri/icons/icon.png` 重现工作流图标尺寸。`python3 dist/release-check/package-icons.py --reference`、`python3 dist/release-check/package-icons.py` 退出 0。验证 APK 含 8 个启动入口且只默认启用小彩书。IPA 的 Info.plist 与 Assets.car 都含默认图标和 7 个备选。Mac 默认图标 12 个数据块与打包基准匹配，两种架构各含 8 份运行时图标。Linux 包内启动图标匹配。Windows 先检查到外层 NSIS 文件压缩了应用资源，解包后核对 x64 主程序版本及全部 6 种尺寸的图标。上述检查基于实际下载文件，移动端真机安装未在本轮复测。
- `bash dist/release-check/post-check.sh` 退出 0，发布后复跑健康检查、网页与低版本登录、`v1.11.0` 会话及内容升级、重启、备份恢复、两种浏览器宽度登录、数据库 `quick_check`、版本与差异校验。未变更生产站点的部署或数据。

### 验收入口

- 受测提交 `1927ee8`，正式标签 `v1.12.0`。[标签的跨平台验收](https://github.com/invokerw/we-note/actions/runs/49992414286) 在 macOS、Windows 和 Ubuntu 首轮全部通过。分支及工作区见本页首表，保留至确认。
- [正式版下载](https://github.com/invokerw/we-note/releases/tag/v1.12.0) 或使用主工作区下的 `dist/v1.12.0/`。Mac 打开 `WeNote-v1.12.0-macos-universal.dmg`，Windows 运行 `WeNote-v1.12.0-windows-x64.exe`，Linux 使用 `sudo apt install ./WeNote-v1.12.0-linux-x64.deb`。Android 使用 `adb install -r WeNote-v1.12.0-android-arm64.apk`，iPhone 要先为 `WeNote-v1.12.0-ios-iphone-unsigned.ipa` 自行签名。
- 在安装版打开笔记库，进入「头像 → 个人设置 → 外观 → 应用图标」。首次为小彩书，选另一颜色后重开查看，再点「恢复默认」。观察手机主屏幕、macOS 运行时程序坞、Windows 和 Linux 窗口的变化。Web 仅用于登录和笔记回归。
- 任务 worktree 的 `http://localhost:18985/` 使用 `release-v1120@example.invalid` 登录，已验证「应用图标验收」库和《小彩书》示例笔记。安卓模拟器访问开发机可通过 `adb reverse tcp:18985 tcp:18985` 转发到同一地址。服务 PID `95612`，日志 `dist/local/server.log`，数据 `services/api/data/`。验收完成后在任务工作区执行 `./scripts/local.py stop`。

2026-12-17 `DELIVERED`。最终自审覆盖版本号、变更范围、兼容性、升级与回滚、安装包内容及验收记录。`git diff --check`、`git diff --cached --check`、`git diff --exit-code v1.12.0 -- . ":!docs"` 和任务链接检查通过。发布后仅补充任务记录和账本，无需改动发布内容。已推送验收通过的功能至 `main@0137380`。本轮发布分支与独立服务保留至用户确认。

## 验收与合并

2026-12-17 15:21（北京时间）`ACCEPTED`。用户确认“验收完毕”。交付提交 `57a7913` 与正式标签 `v1.12.0@1927ee8` 之间仅调整了验收文档。`git diff --exit-code v1.12.0 HEAD -- . ":!docs"`、`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`python3 dist/release-check/assets.py` 及 `python3 dist/release-check/package-icons.py` 均退出 0。复核 9 个附件、更新签名、版本与五平台图标通过，本地 `main@0137380` 可以快进。

2026-12-17 15:23（北京时间）`MERGED`。在主工作区执行 `git merge --ff-only codex/chore-release-v1120-20261217`，本地 `main` 从 `0137380` 快进到 `aae155e`。`git merge-base --is-ancestor 57a7913 main`、`git merge-base --is-ancestor aae155e main` 与 `git diff --exit-code v1.12.0 main -- . ':!docs'` 均退出 0。合并后 12 项版本检查与 `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）全部通过。

`./scripts/local.py stop` 退出 0，确认本任务的 18985 端口已释放。主工作区 `dist/v1.12.0/` 的 9 个正式附件均与发布清单的大小和 SHA-256 匹配。构建产物、验证记录、验收服务和停服后的数据已保存到 `dist/accepted/CHORE-20261217-release-v1120/`。650 个归档文件逐项比对通过，`shasum -a 256 --quiet -c SHA256SUMS` 退出 0，原库与归档 SQLite 的 `quick_check` 均为 `ok`。`git worktree remove` 和 `git branch -d` 均退出 0，已核对本地工作树与任务分支移除，保留远端发布分支和正式标签。
