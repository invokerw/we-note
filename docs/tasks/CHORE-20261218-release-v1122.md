# WeNote v1.12.2 正式发布

> 推送并发布吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261218-release-v1122` / `chore` / 2026-12-18 |
| 状态 / 验收方式 | `DELIVERED` / 任务分支验收 |
| 基线 | `main@23ec5c5be3267331a2899dd620d7b02e8a236829` |
| 分支 / worktree | `codex/chore-release-v1122-20261218` / `/Users/weifei/.codex/worktrees/release-v1122/we-note` |
| 影响端 | macOS，随版本重建 Windows、Linux、Android、iOS、网页和服务镜像 |
| 独立验收服务 | 端口 `18989`，数据在 `services/api/data/`，日志在 `dist/local/` |

## 范围与验收条件

从上一正式版 `v1.12.1@59bec31` 到本轮主线，产品变动仅包含[已验收的程序坞图标尺寸修复](FIX-20261218-macos-dock-size.md)。依照[发布与升级规范](../发布与升级.md)递增修订号。推送至 GitHub，发布到 GitHub Releases 和 GHCR。生产站点和用户数据保持原状。

- [x] 推送已验收的主线，复核远端分支和正式标签。
- [x] 检查各端版本与说明，验证 Mac 图标、核心测试、旧版数据升级与恢复、最低版本提示。
- [x] 从受测提交发布，核对五平台安装包、签名、更新清单、双架构镜像和托管测试。
- [x] 提供下载地址及独立验收入口，保留可登录的验收环境。

## 兼容性与回滚

沿用原有应用图标偏好。Mac 启动时自动修正能识别的旧版满幅图标，保留用户自行设置的其他访达图标。服务端仅更新声明版本，无存储、协议、插件、导入导出、配置或笔记格式变化。无需迁移。最低版本仍为 `1.1.0`，缺少版本或过旧时检查 426、`CLIENT_UPGRADE_REQUIRED` 及升级入口。先保存并同步，再覆盖安装 Mac 客户端，检查启动、切换、退出与恢复默认。回退前先恢复默认图标、保全增量，再安装 v1.12.1。若需撤回更新，恢复上版更新入口，修订另发新版本。

自托管站点按需升级。暂停写入并备份数据库、附件、`settings.key` 和部署配置，用隔离副本演练旧会话、原有笔记和图片访问、保存与重启。需回滚时先备份新增数据，在副本用上版镜像和升级前备份演练恢复并核对增量。

## 执行记录

- 2026-12-18 `PLANNED`。`gh release list`、`git ls-remote origin`、`git diff --check origin/main..main`、`git worktree add` 均退出 0。远端 `main@608f3f1`，最新正式版 `v1.12.1`，本次标签和分支未占用，端口 18989 空闲。已从干净主线创建并关联任务工作区。
- 2026-12-18 `IN_PROGRESS`。在 Apple 芯片 Mac 上先用 `python3 dist/release-check/versions.py` 检查旧版本，再执行 Rust、Go、网页回归及 `./scripts/local.py start --port 18989`。在升级和回滚演练、自审通过后推送发布分支及附注标签，跟进 GitHub Actions 并下载验证正式产物。
- `git push origin 23ec5c5be3267331a2899dd620d7b02e8a236829:refs/heads/main` 和 `git ls-remote --heads origin refs/heads/main` 退出 0，远端主线快进 4 个提交。`gh variable get TAURI_SIGNING_PUBLIC_KEY` 取得的公开密钥与 v1.12.1 的 `cmp` 一致。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 和同参数的 `apps/web` 安装均退出 0。

### 版本与本机回归

- `python3 dist/release-check/versions.py` 首次退出 1，12 处仍为 `1.12.1`。统一版本后退出 0，均为 `1.12.2`，最低版本不变。`cargo metadata --offline --locked --no-deps --format-version=1` 退出 0。
- `source dist/release-check/env.sh` 后 `./scripts/local.py start --port 18989`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18989/healthz`、`npm run build:desktop --prefix apps/web` 均退出 0。前端构建保留原有分包大小提示。服务只监听本机，PID `74182`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop`。最低版本为 `1.1.0`，升级地址指向本次正式版。
- `cargo test --offline --locked -p wenote-desktop --lib` 首轮在桌面前端输出前启动，Tauri 找不到 `apps/client/dist`，外层脚本退出 1。构建后重跑原命令退出 0，14 项通过，原有公网测试按配置忽略。八款图标的尺寸、旧版迁移、保护用户图标、重启和恢复默认通过。`cargo test --offline --locked -p wenote-sync` 退出 0，29 项通过，依赖独立服务的用例另计。
- `go test ./...`（`services/api`）、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`，96 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）均退出 0。用 `node` 运行 `apps/web/tests/` 下 `desktop-updater.mjs`、`macos-local-test.mjs`、`android-entry.mjs` 和 `ios-entry.mjs` 均退出 0，验证更新、Mac 本地隔离、应用图标及移动端入口。
- `bash scripts/check-release-web.sh http://127.0.0.1:18989`、`python3 tests/release/check-login.py http://127.0.0.1:18989 1.12.2`、`WENOTE_TEST_ORIGIN=http://localhost:18989 node apps/web/tests/client-upgrade.mjs` 退出 0。`dist/release-check/` 下以 Python 运行 `seed.py`、`policy.py`、`additional.py`，以 Node 运行 `browser.mjs` 均退出 0。覆盖网页设置、登录、样例笔记和外观。未传版本与 `1.0.9` 收到 426，`1.1.0` 和 `1.12.1` 收到更新推荐，当前版及更高版本无推荐。验收库 SQLite 完整性检查为 `ok`，未发现外键问题。
- 清除验收实例的环境变量后，`python3 tests/release/client-upgrade.py "$PREV/local/wenote-api" "$ROOT/dist/local/wenote-api"` 和 `python3 dist/release-check/upgrade-resources.py` 退出 0。以 v1.12.1 归档程序在临时目录创建旧会话、笔记、图片和备份。升级保留内容，低版本写入被拒绝，正常修改和日记设置跨重启保留，旧版直接读取与从快照恢复均通过。MCP 浏览器和跨库同步验证通过。
- `npm exec -- tauri icon src-tauri/icons/icon.png --output "$QA/release-icons"`（`apps/client`）、`python3 dist/release-check/package-icons.py --reference`、`git diff --check` 退出 0。自审全部版本差异和[发布说明](../releases/v1.12.2.md)，锁文件仅调整两个本地包，服务只升级默认版本，未改依赖、协议、数据格式、原生实现或测试。开发及发布验证脚本和数据保留在忽略目录 `dist/`，未写入交付包。

### 推送与集成验证

- `git diff --cached --check`、`python3 dist/release-check/versions.py` 和 `cargo test --offline --locked -p wenote-desktop --lib app_icon` 退出 0，6 项图标测试通过。提交 `1006a50b30498f46ea28788babe85d42cfed924a` 后 `git diff --check main..HEAD`、`git push -u origin codex/chore-release-v1122-20261218`、`git tag -a v1.12.2 1006a50b30498f46ea28788babe85d42cfed924a -m 'WeNote v1.12.2 修复 macOS 切换图标后程序坞与访达图标偏大'`、`git push origin refs/tags/v1.12.2` 和 `git ls-remote --tags origin 'refs/tags/v1.12.2*'` 均退出 0。远端附注标签 `db5ce68` 指向受测提交，触发[正式发布](https://github.com/invokerw/we-note/actions/runs/50255256626)。
- `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。8 项 Rust 集成测试和浏览器场景通过，覆盖多端同步、离线编辑、标题与日记、目录、图片、设置、分享、插件及导入导出。依赖系统 WebView 的日记子项按浏览器配置跳过。上一主线 `608f3f1` 的 Mac 作业曾在 `entry-menu.mjs:182` 等候嵌套笔记超时，本次本机同一场景通过。`git diff --exit-code v1.12.1 HEAD -- apps/web/tests/entry-menu.mjs` 退出 0。
- [主线](https://github.com/invokerw/we-note/actions/runs/50254533332)和[发布分支](https://github.com/invokerw/we-note/actions/runs/50255186845)的更新安装演练在 Windows、Apple 芯片及 Intel Mac 上均通过。
- `python3 dist/release-check/job-log.py` 读取[发布分支 Linux](https://github.com/invokerw/we-note/actions/runs/50255186944/job/154999871791)及 [Windows](https://github.com/invokerw/we-note/actions/runs/50255186944/job/154999872199) 首轮日志，均在 `note-heading.mjs:135` 等候长标题超过 6 秒。`git diff --exit-code v1.12.1 HEAD -- apps/web ':!apps/web/src/clientVersion.ts'` 和 `python3 dist/release-check/heading-recheck.py` 退出 0，保留原超时和断言，临时实例连续三轮通过。Windows 原生快捷方式用例通过。
- [主线 Mac 首轮](https://github.com/invokerw/we-note/actions/runs/50254533302/job/154997718234)的两项原生图标回归均通过，`assistant-browser.mjs:238` 等候模型设置弹窗关闭超过 10 秒。`git diff --exit-code v1.12.1 main -- apps/web`、`python3 dist/release-check/assistant-recheck.py` 和 `gh run rerun 50254533302 --failed` 均退出 0。本机通过模拟模型接口连续复测三轮，远端单独重跑 Mac 作业。
- `gh run download 50255256626 --name client-windows-x64` 和 `python3 dist/release-check/windows-asset.py` 退出 0。Windows x64 安装包内的主程序包含 `1.12.2` 版本、六种 ICO 尺寸、七款备选 PNG、应用标识及 Shell 接口。
- `python3 dist/release-check/registry.py` 退出 0。`ghcr.io/invokerw/we-note:v1.12.2` 的索引摘要为 `sha256:d1fec2d96bda7c82b9e825c47cbc6d4e890325bbf4ab879f153d072e1085d8b4`。两个架构 `linux/amd64` 和 `linux/arm64` 均指向 `1006a50`，清单、配置摘要、版本、最低版本和升级入口通过验证。[镜像作业](https://github.com/invokerw/we-note/actions/runs/50255256626/job/155000102464)在两种架构上启动服务、检查网页与登录，均成功。未部署生产站点。
- [正式标签三端验收](https://github.com/invokerw/we-note/actions/runs/50255256555)首轮全部成功。`python3 dist/release-check/job-log.py 155000101279 155000101774 155000101761` 退出 0。Mac 两项图标回归和 Windows 真实快捷方式测试通过，三端均通过长标题、助手、嵌套笔记、撤销移动和 Vditor 分屏场景。
- [发布分支 Mac 首轮](https://github.com/invokerw/we-note/actions/runs/50255186944/job/154999872159)在 `vditor.mjs:159` 等待分屏编辑按钮稳定时超过 7 秒，按钮在点击前被移除。原先限定两个长标题作业的复跑检查发现多一项失败，退出 1，没有触发重跑。核实此项后 `git diff --exit-code v1.12.1 HEAD -- apps/web/tests/vditor.mjs apps/web/src/plugins`、`python3 dist/release-check/vditor-recheck.py` 和 `gh run rerun 50255186944 --failed` 退出 0。原场景本机连续三轮通过，保留原测试配置。
- [主线 Mac 第二轮](https://github.com/invokerw/we-note/actions/runs/50254533302/job/155006042066)原生图标和模型设置通过，`batch-library.mjs:326` 等待撤销移动状态提示超过 5.5 秒。`git diff --exit-code v1.12.1 main -- apps/web/tests/batch-library.mjs apps/web/src`、`python3 dist/release-check/batch-recheck.py` 和 `gh run rerun 50254533302 --failed` 退出 0。原脚本临时账号连续三轮通过，只重跑远端失败作业。
- [发布分支第二轮](https://github.com/invokerw/we-note/actions/runs/50255186944/attempts/2) Linux 通过，[Windows](https://github.com/invokerw/we-note/actions/runs/50255186944/job/155014639826) 通过长标题，随后 `journal-templates.mjs:68` 等候模拟保存失败提示超过 6 秒。`git diff --exit-code v1.12.1 HEAD -- apps/web/tests/journal-templates.mjs apps/web/src/journal apps/web/src/LibraryUI.tsx` 及 `python3 dist/release-check/templates-recheck.py` 退出 0，连续三轮通过。`gh api repos/invokerw/we-note/check-runs/155014639882/annotations` 确认 Mac 排队 15 分钟后因托管机器容量不足被取消，未执行测试。`gh run rerun 50255186944 --failed` 退出 0，仅重跑 Mac 和 Windows。
- [主线 Mac 第三轮](https://github.com/invokerw/we-note/actions/runs/50254533302/job/155016516419)图标、助手和撤销移动均通过，`vditor.mjs:159` 选择分屏编辑时超时，按钮在点击前被移除。[发布分支第三轮](https://github.com/invokerw/we-note/actions/runs/50255186944/attempts/3) Windows、Linux 成功，[Mac](https://github.com/invokerw/we-note/actions/runs/50255186944/job/155022885794) 图标、长标题与日记通过，在 `assistant-browser.mjs:302` 等待模型设置关闭时超过 10 秒。`python3 dist/release-check/job-log.py` 取得两份日志，退出 0。上述两组工作流最终为失败。相同测试脚本在正式标签三端和本机复测通过，无法确认远端间歇性超时的根因。未调整超时、跳过断言、修改发布代码或移动标签。

### 正式发布和产物验证

- 2026-12-18 16:36:58（北京时间）公开 [WeNote v1.12.2](https://github.com/invokerw/we-note/releases/tag/v1.12.2)。`gh api repos/invokerw/we-note/releases/latest` 退出 0，最新正式版为 `v1.12.2`，非草稿、非预发布。正式发布的 7 个作业均成功。
- `gh run download 50255256626 --name client-macos-universal`、调用 `scripts/desktop-release.mjs` 的 `buildManifest`、`python3 dist/release-check/mac-prepublish.py v1.12.2` 和 `hdiutil verify` 退出 0。下载构建产物后使用上一版公钥验证 macOS 和 Windows 更新包的签名及受签名版本。
- `bash dist/release-check/verify-public.sh` 退出 0。`download.py` 下载了全部 9 个公开附件到 `/Users/weifei/code/we-note/dist/v1.12.2/`，合计 101,370,003 字节。`assets.py` 校验了每个附件的名称、字节数、SHA-256、固定标签链接和说明。`verify-updater.mjs` 再次核对官方更新签名与版本，线上 `releases/latest/download/latest.json` 与发布附件逐字节一致。Mac 与 Windows 的 5 份公开文件与流水线原始产物 `cmp` 全部一致。
- `publisher.py`、`package-icons.py`、`compare-mac.py 1.12.2` 和 `mac-release.py v1.12.1 v1.12.2` 均退出 0。Mac 通用包的 Apple 芯片与 Intel 切片均包含沿用的公钥、八款 PNG、运行与持久化图标接口，以及本次新增的六个绘图和旧图识别接口。安装映像与更新包中的应用内容逐文件相同，原包通过严格签名校验。Mac 使用 ad hoc 签名，未公证。Windows 安装器无 Authenticode 发行者签名，两端的自动更新文件均有独立的 Minisign 签名。
- Android ARM64 版本码从 `1012001` 增至 `1012002`，APK v2/v3 签名、证书延续、16 KB 对齐通过。Android 和 iPhone 均含八款图标，iPhone 为 ARM64 未签名包。Linux amd64 版本与启动图正确。检查期间没有覆盖本机正式应用、修改用户偏好或在移动真机安装。图标切换和重启实测见[图标尺寸修复记录](FIX-20261218-macos-dock-size.md)。
- `bash dist/release-check/post-check.sh`、`python3 dist/release-check/policy.py` 和 `git diff --exit-code v1.12.2 -- . ':!docs'` 退出 0。发布后复验服务、网页、最低版本与更新提示、旧数据升级、恢复、登录及数据库检查。此后仅更新开发账本和任务记录。

### 验收入口

- 受测提交 `1006a50`，正式标签 `v1.12.2`。打开[发布页](https://github.com/invokerw/we-note/releases/tag/v1.12.2)或主工作区 `dist/v1.12.2/`。Mac 选择 `WeNote-v1.12.2-macos-universal.dmg` 并将应用复制到可写的「应用程序」文件夹，已安装正式版也可以在「个人设置 → 客户端更新」升级。Windows 使用 x64 `.exe`，Linux 使用 x64 `.deb`，Android 可运行 `adb install -r WeNote-v1.12.2-android-arm64.apk`，iPhone 需为 `.ipa` 自行签名。
- Mac 客户端在笔记库点头像，进入「个人设置 → 外观 → 应用图标」，切换小黄书和小紫书。完全退出后重开，检查程序坞和访达图标大小与默认小彩书一致，恢复默认后重新显示小彩书。升级前使用旧版小黄书的用户还可验证保留选择并自动修正大小。
- 本机 `http://localhost:18989/`，用户 `release-v1122@example.invalid`，密码仅在交付时提供。在 1440 和 390 像素宽度下均验证了登录、进入「应用图标验收」和读取《小黄书.md》。网页用于核对笔记和登录，切换图标须在安装版进行。本次无 GM 验收项。

## 首轮交付

2026-12-18 17:20（北京时间）`DELIVERED`。远端主线 `23ec5c5` 含已验收图标修复，正式版与受测提交 `v1.12.2@1006a50` 一致。`python3 dist/release-check/final.py`、`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`cargo test --offline --locked -p wenote-desktop --lib app_icon`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18989/healthz`、`node dist/release-check/browser.mjs`、`git diff --exit-code v1.12.2 -- . ':!docs'` 和 `git diff --check` 退出 0。最终检查确认 9 个附件摘要、自动更新清单与签名，6 项图标用例和两种宽度的验收登录均通过。

自审已核对正式发布、三端测试和两个分支复测的不同结果。正式标签两组工作流和两个分支的更新安装工作流均成功。主线及发布分支各一项 Mac 浏览器超时仍保留失败记录。发布后的提交仅包含本记录和账本。保留任务分支、工作区与验收服务，待用户确认本次发布后再合入本地 `main`。
