# WeNote v1.12.1 正式发布

> 推送并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261218-release-v1121` / `chore` / 2026-12-18 |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@5660eefaedd0407ad50e28b2f7e14a7645a435d8` |
| 分支 / worktree | `codex/chore-release-v1121-20261218` / `/Users/weifei/.codex/worktrees/release-v1121/we-note` |
| 影响端 | macOS、Windows，随版本重建 Linux、Android、iOS、网页和服务镜像 |
| 独立验收服务 | 端口 `18987`，日志在 `dist/local/`，数据在 `services/api/data/` |

## 范围与验收条件

从上一正式版 `v1.12.0@1927ee8` 至主线只有[已验收的桌面图标修复](FIX-20261217-desktop-icons.md)及文档。按[发布规范](../发布与升级.md)递增修订号。发布到 GitHub Releases 和 GHCR，不操作生产站点或用户数据。

- [x] 推送已验收主线，核对远端分支和正式标签指向。
- [x] 统一版本，说明 Mac 应用权限与固定项缓存、Windows 快捷方式范围、重试和恢复默认。验证客户端、服务及上版升级回滚。
- [x] 从受测提交发布正式版，核对五平台安装包、桌面更新签名和清单、双架构镜像及托管测试。
- [x] 交付下载地址、本机产物、独立服务与可登录的验收入口，保留环境待确认。

## 兼容性和回滚

沿用原有图标偏好，系统同步失败会在本机保留重试标记。没有服务器存储、协议、导入导出或插件接口变更，无需数据迁移。默认最低版本仍为 `1.1.0`，验证未传版本或低于门槛时的 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和下载入口。客户端先保存草稿并同步，再覆盖安装，检查原库、退出后图标和恢复默认。回滚前先恢复默认，保存本地增量，按需重装 v1.12.0。自托管站点升级前暂停写入，备份数据库、附件、`settings.key` 和配置，使用副本演练旧会话、原笔记和图片、修改与重启。回滚时用上版镜像和升级前备份验证恢复并核对新增数据。撤回桌面更新时恢复上一版更新入口，后续修复使用更高版本号。

## 执行记录

- 2026-12-18 `PLANNED`。`gh release list`、`git ls-remote origin` 与 `git diff --check origin/main..main` 均退出 0。远端主线为 `5931aad`，上一正式版为 `v1.12.0`，本次标签未占用。已从干净的本地主线创建工作区，18987 端口空闲。
- 2026-12-18 `IN_PROGRESS`。先验证目标版本与当前版本存在差异，运行 Go、Rust、网页与桌面图标回归，在独立目录演练升级与恢复，再推送发布分支和附注标签，检查 GitHub Actions、安装包与服务镜像。
- `git push origin 5660eefaedd0407ad50e28b2f7e14a7645a435d8:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端主线快进 4 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 与上一版公钥 `cmp` 一致。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm ci --prefix apps/web --prefer-offline --no-audit --no-fund` 均退出 0。

### 版本回归与自审

- `python3 dist/release-check/versions.py` 首次退出 1，12 处为 `1.12.0`。更新项目版本后退出 0，12 处均为 `1.12.1`，最低版本 `1.1.0`。`cargo metadata --offline --locked --no-deps --format-version=1` 通过。复查[发布说明](../releases/v1.12.1.md)和全部版本差异，锁文件仅改两项本地包，保留同版本号的第三方依赖。服务端只改默认版本。
- `source dist/release-check/env.sh` 后 `./scripts/local.py start --port 18987`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18987/healthz` 及 `npm run build:desktop --prefix apps/web` 均退出 0。两个前端均有既有分包大小提示。验收实例启用最低版本 `1.1.0` 及本次发布入口，PID `49165`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。
- `go test ./...`（`services/api`）、`cargo test --offline --locked -p wenote-desktop --lib`（13 项）、`cargo test --offline --locked -p wenote-sync`（29 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）和 `node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）退出 0。Rust 中依赖网络或独立服务的用例按原配置另计。覆盖 Mac 应用图标、颜色资源、重置与重试。
- `node apps/web/tests/desktop-updater.mjs` 首次提前于安装版前端构建完成，缺少 `apps/client/dist/index.html` 退出 1。构建完成后原命令与 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` 均退出 0，覆盖模拟原生接口的图标切换、重试、重置、客户端更新和移动入口。
- `bash scripts/check-release-web.sh http://127.0.0.1:18987`、`python3 tests/release/check-login.py http://127.0.0.1:18987 1.12.1`、`WENOTE_TEST_ORIGIN=http://localhost:18987 node apps/web/tests/client-upgrade.mjs`、`python3 dist/release-check/seed.py` 和 `node dist/release-check/browser.mjs` 均退出 0，覆盖 426 提示、刷新恢复和两种宽度的账号登录、笔记直达、外观设置。
- 加载上面的环境后 `unset WENOTE_MIN_CLIENT_VERSION WENOTE_UPGRADE_URL WENOTE_TEST_ORIGIN`，再运行 `python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py`，均退出 0。使用临时数据库从 v1.12.0 升级，旧会话、Markdown 引用、图片字节和日记设置通过读写与重启检查。低版本写入被拒绝，支持版本保存生效。浏览器与 Rust MCP 测试通过，使用上版和升级前快照验证恢复成功。

### 推送与跨平台回归

- `git diff --cached --check`、`git diff --check main..HEAD`、`git push -u origin codex/chore-release-v1121-20261218`、`git tag -a v1.12.1 59bec31`（附发布主题）、`git push origin refs/tags/v1.12.1` 与 `git ls-remote --tags origin 'refs/tags/v1.12.1*'` 均退出 0。发布分支及附注标签 `bbbdae5` 指向 `59bec311b083858417e3aa88e9c0b5a7414bc692`。比对主线，文档目录外的 10 个文件仅有 12 处项目版本替换。标签启动[正式发布](https://github.com/invokerw/we-note/actions/runs/50210017075)及[跨平台验收](https://github.com/invokerw/we-note/actions/runs/50210017063)。
- `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。8 项 Rust 集成测试与浏览器脚本覆盖同步、编辑、插件、图片、导入导出和分享。单独依赖系统 WebView 的日记子项按原有配置跳过。`python3 dist/release-check/additional.py`、`python3 dist/release-check/policy.py` 与 `python3 dist/release-check/package-icons.py --reference` 均退出 0，核对设置、主题、图标基准和升级策略。`1.1.0` 和 `1.12.0` 收到本版推荐，当前版及更高版本无推荐，缺少版本和 `1.0.9` 收到 426。验收库 `PRAGMA quick_check` 为 `ok`，`PRAGMA foreign_key_check` 无异常。
- [主线更新安装演练](https://github.com/invokerw/we-note/actions/runs/50209182674) 在 Windows 和两种架构的 Mac 通过。[主线 Windows 首轮](https://github.com/invokerw/we-note/actions/runs/50209182684/job/154849158414) 的 Rust 原生用例 `real_shell_links_keep_arguments_and_only_the_current_installation_changes` 通过，实际修改临时目录里的 `.lnk`，验证保留参数、避免改动同名程序和两次换色后重置。浏览器用例在 `note-heading.mjs:135` 等待长标题超过 6 秒。`git diff --exit-code v1.12.0 HEAD` 限定标题相关实现、样式与用例后退出 0。`python3 dist/release-check/heading-recheck.py` 用独立账号复跑三轮原用例均通过，保留原始断言与超时。
- [发布分支更新安装演练](https://github.com/invokerw/we-note/actions/runs/50209710587) 在 Windows、Apple 芯片及 Intel Mac 上均通过。[标签 Windows 首轮](https://github.com/invokerw/we-note/actions/runs/50210017063/job/154851925896) 同一标题场景超时，原生图标测试通过。[发布分支 Windows](https://github.com/invokerw/we-note/actions/runs/50209710404/job/154850917115) 在同一提交上通过完整测试。日志确认包含真实快捷方式和长标题验证。
- [发布分支 Mac 首轮](https://github.com/invokerw/we-note/actions/runs/50209710404/job/154850917191) 在 `assistant-browser.mjs:113` 第二次保存模型设置时，等待弹窗关闭超过 10 秒。`git diff --exit-code v1.12.0 HEAD -- apps/web/tests/assistant-browser.mjs apps/web/tests/assistant-ui.mjs apps/web/src/assistant` 与 `python3 dist/release-check/assistant-recheck.py` 退出 0。原脚本用本地模拟模型接口连续跑三轮通过。主线和正式标签的 Mac 作业均首轮通过。分别用 `gh run rerun 50209182684 --failed`、`gh run rerun 50209710404 --failed` 和 `gh run rerun 50210017063 --failed` 复跑失败项，命令均退出 0。

- [主线第二轮](https://github.com/invokerw/we-note/actions/runs/50209182684/attempts/2) 和[发布分支第二轮](https://github.com/invokerw/we-note/actions/runs/50209710404/attempts/2) 均通过。[标签 Windows 第二轮](https://github.com/invokerw/we-note/actions/runs/50210017063/job/154861484576) 标题场景通过，随后在 `journal-templates.mjs:100` 等待写入 3 个模板的提示超时。`git diff --exit-code v1.12.0 HEAD -- apps/web/tests/journal-templates.mjs apps/web/src/journal apps/web/src/LibraryUI.tsx`、`python3 dist/release-check/templates-recheck.py` 和 `gh run rerun 50210017063 --failed` 均退出 0，本机连续三轮通过。仅重跑失败项后，[标签第三轮](https://github.com/invokerw/we-note/actions/runs/50210017063/attempts/3) 全部成功，Windows 日志确认真实快捷方式、标题及日记模板均通过。`gh run list` 最终核对 6 组工作流全部成功。复验期间未改动代码、测试、超时、发布标签或正式附件。

### 正式发布与成品验证

- 2026-12-18 10:50:41（北京时间）公开 [WeNote v1.12.1](https://github.com/invokerw/we-note/releases/tag/v1.12.1)。`gh run view 50210017075` 和 `gh api repos/invokerw/we-note/releases/latest` 退出 0，7 个发布作业全部成功，已是最新正式版，非草稿、非预发布。服务镜像不涉及生产站点部署。
- `python3 dist/release-check/registry.py` 退出 0，`ghcr.io/invokerw/we-note:v1.12.1` 索引摘要 `sha256:a8c06bf5cad6bf43e4c80f58f0176edfee49978b5ba8ee2e3959b9094b3ca6a5`。`linux/amd64` 与 `linux/arm64` 配置和摘要均通过，版本、提交、最低版本及升级地址正确。发布作业分别启动两种架构并检查 Web 和登录。
- `bash dist/release-check/verify-public.sh` 退出 0，包含以下成品验证。`python3 dist/release-check/download.py` 下载所有 9 个公开附件至 `/Users/weifei/code/we-note/dist/v1.12.1/`，合计 101,268,060 字节。逐项核对文件名、SHA-256、大小和版本固定链接，说明与仓库一致。`node dist/release-check/verify-updater.mjs` 使用上一版公钥验证 Mac 通用包及 Windows 安装包签名与受签名版本，`releases/latest/download/latest.json` 与标签清单逐字节相同。
- `python3 dist/release-check/assets.py`、`python3 dist/release-check/publisher.py`、`python3 dist/release-check/compare-mac.py 1.12.1` 通过。Mac 包含两种架构，原始应用通过严格签名校验，DMG 和自动更新包的应用内容逐文件一致。Mac 使用 ad hoc 签名，Windows 安装器无 Authenticode 发行者签名。APK 验证了 v2/v3 签名、证书延续和 16 KB 对齐，版本码从 `1012000` 升为 `1012001`。Linux 为 amd64，iPhone 为 ARM64，IPA 需自行签名。
- `python3 dist/release-check/package-icons.py` 通过。Android 和 iPhone 含八款图标，Linux 启动图与基准一致。Mac 两种架构均含八款 PNG、访达与运行时图标调用。Windows x64 程序含 6 个 ICO 尺寸、7 个备选 PNG、应用标识及 Shell 接口。安装器及其签名与 `gh run download 50210017075 --name client-windows-x64` 取得的构建产物相同。没有操作用户的固定栏。本轮未实测桌面系统缓存刷新时间或移动设备上的安装。Mac 修改自定义图标后严格签名检查的限制见[修复记录](FIX-20261217-desktop-icons.md)。
- 发布后 `bash dist/release-check/post-check.sh` 以及 `python3 dist/release-check/policy.py` 退出 0，核对版本、服务健康、升级推荐与低版本提示、上一版用户数据升级、重启、恢复、浏览器登录和数据库完整性。`git diff --exit-code v1.12.1 -- . ':!docs'` 通过。

### 验收入口

- 受测提交 `59bec31`，标签 `v1.12.1`。在[正式下载页](https://github.com/invokerw/we-note/releases/tag/v1.12.1) 或本地主工作区 `dist/v1.12.1/` 选取对应产物。Mac 打开 `WeNote-v1.12.1-macos-universal.dmg`，Windows 运行 `WeNote-v1.12.1-windows-x64.exe`。已安装的正式版也可从「个人设置 → 客户端更新」更新。Linux x64 安装 `.deb`，Android ARM64 使用 `adb install -r WeNote-v1.12.1-android-arm64.apk`，iPhone 请先为 `.ipa` 签名。
- 安装版打开笔记库，在「头像 → 个人设置 → 外观 → 应用图标」选小黄书，完全退出后检查 Mac 访达、程序坞或 Windows 当前用户的桌面、开始菜单和任务栏快捷方式。再打开，换为小紫书，恢复默认后检查小彩书。Mac 应用需要写权限，固定项刷新受系统缓存和快捷方式形式影响。
- 独立入口 `http://localhost:18987/` 使用 `release-v1121@example.invalid`，在 1440 和 390 像素宽度下均已验证登录并读取「应用图标验收」中的《小黄书.md》。密码仅在交付消息中提供。本任务不涉及 GM。网页端用于验证登录和笔记，应用图标设置在安装版。

## 首轮交付

2026-12-18 11:24（北京时间）`DELIVERED`。已推送验收主线 `5660eef` 并从发布分支提交 `59bec31` 发布 `v1.12.1`。最终自审确认正式标签、更新签名、附件摘要、升级回滚、最低版本和验收入口。再次执行 `./scripts/local.py status`、`node dist/release-check/browser.mjs`、`python3 dist/release-check/policy.py`、`node dist/release-check/verify-updater.mjs`、线上清单 `cmp`、`git diff --check` 和 `git diff --exit-code v1.12.1 -- . ':!docs'` 均退出 0。发布后只更新账本和任务记录。保留发布工作区、任务分支及验收服务，待用户确认后再合入本地 `main`。

## 验收与合并

2026-12-18 11:53（北京时间）`ACCEPTED`。用户确认“验收完毕”。交付提交 `610b19d` 与正式标签 `v1.12.1@59bec31` 之间仅调整了开发账本和本任务记录。`git diff --exit-code v1.12.1 HEAD -- . ':!docs'`、`git merge-base --is-ancestor main HEAD` 与 `git diff --check main..HEAD` 均退出 0，本地 `main@5660eef` 可以快进。

复跑 `python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs` 及 `dist/release-check/` 下的 `assets.py`、`package-icons.py`、`publisher.py`、`policy.py`，均退出 0。12 项版本检查、两份桌面更新包签名、五平台图标和 6 种客户端升级场景均通过。`git ls-remote` 与 `gh api` 复核远端标签、正式版说明及 9 个附件的大小和 SHA-256，均与交付时一致。`cmp` 确认交付时的线上更新清单与正式附件相同。

2026-12-18 11:55（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/chore-release-v1121-20261218`，本地 `main` 从 `5660eef` 快进至验收提交 `0a06de1`。`git merge-base --is-ancestor codex/chore-release-v1121-20261218 main`、`git merge-base --is-ancestor 610b19d main`、`git merge-base --is-ancestor 0a06de1 main` 与 `git diff --exit-code v1.12.1 main -- . ':!docs'` 均退出 0。合并后在同一提交上复跑 `python3 dist/release-check/versions.py` 和 `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`），12 项版本检查和 96 项网页测试均通过。

`./scripts/local.py stop` 退出 0，已确认本任务的 18987 端口释放。主工作区 `dist/v1.12.1/` 保留 9 个正式附件，大小和 SHA-256 均与发布清单一致。构建产物、验证记录、服务程序和停服后的数据已归档至 `dist/accepted/CHORE-20261218-release-v1121/`，与来源逐项比对一致。659 个文件通过 `shasum -a 256 --quiet -c SHA256SUMS` 校验。原库和归档库的 `PRAGMA quick_check` 均为 `ok`，`PRAGMA foreign_key_check` 均无异常。

2026-12-18 11:55:33（北京时间）完成清理。`git worktree remove` 和 `git branch -d` 均退出 0，已核对本地任务工作区及分支移除。此次合并和归档仅在本地完成，远端发布分支、正式标签和线上附件保持不变。
