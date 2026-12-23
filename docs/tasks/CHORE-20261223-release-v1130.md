# WeNote v1.13.0 正式发布

> push 并打一个新的 release吧

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `CHORE-20261223-release-v1130` / `chore` / 2026-12-23 |
| 状态 / 验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@1472d796ba73e01ab7c0deba340944da3f321901` |
| 分支 / worktree | `codex/chore-release-v1130-20261223` / `/Users/weifei/code/we-note/.worktrees/CHORE-20261223-release-v1130` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立验收服务 | 127.0.0.1:18993，任务工作区内的 `services/api/data/` 与 `dist/local/` |

## 范围和验收条件

按[发布与升级规范](../发布与升级.md)，从 GitHub 最新正式版 `v1.12.2@1006a50` 升次版本，包含已验收的[笔记标签](FEAT-20261222-note-tags.md)和[脑图分享修复](FIX-20261223-share-mind.md)。上一版标签相对当时主线 `23ec5c5` 只增加版本和发布文档，沿用已验收主线的产品代码。排除主工作区两份未提交设计文档、其他任务的合并清理和生产部署。

- [x] 将已提交的主线快进推送至 GitHub，确认远端提交。
- [x] 统一五端版本与说明，复测标签、分享、旧数据和升级提示，按本机工具链验证两端移动包。
- [ ] 自审后推送发布分支和附注标签，确认 GitHub Release、五平台包、桌面更新签名、清单和双架构镜像。
- [ ] 复查发布后升级和回退，交付独立登录入口及下载地址，保留分支和环境。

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
- [ ] 校验三端文末定位、标签补全、撤销和点击导航，复查发布提交与复测提交的产品文件一致性。保留原始 CI 结果，单列修订脚本后的验证结论。
- `python3 dist/release-check/job-log.py 158410471734` 退出 0，取得失败断言。只改浏览器平台标识时本机原生撤销依然成功，`EDITOR_KEY_EVENT=1 python3 dist/release-check/tag-platform.py 'Linux x86_64'` 直接验证编辑器的键盘事件，退出 1，复现 Linux 的实际值和期望值。分屏编辑器未消费 Meta+Z。
- 仅在 `apps/web/tests/note-tags.mjs` 将文末、撤销和点击标签的修饰键改用项目既有的 Playwright `ControlOrMeta`。第一次模拟 Linux 时，两个撤销事件通过，Mac 把 Control 点击当作右键，测试退出 1。临时验证脚本对非 Mac 使用模拟的鼠标与键盘事件，未修改仓库断言。`EDITOR_KEY_EVENT=1 python3 dist/release-check/tag-platform.py 'Linux x86_64' Win32 Mac` 退出 0，前两轮模拟和第三轮本机原生浏览器均完成全部标签验证。模拟结果与 GitHub 实际三平台作业分开记录。
- `node --test apps/web/tests/note-tags.test.mjs` 通过 16 项。`git diff --check` 与对比 `v1.13.0` 的产品文件检查退出 0。自审本轮只改测试用的 6 行按键和本记录，无产品代码、移动资源或构建配置变化，不需要重新打包。复跑发布分支三平台验收。
