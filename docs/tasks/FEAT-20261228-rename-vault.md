# FEAT-20261228-rename-vault · 重命名笔记库

| 字段 | 内容 |
| --- | --- |
| 类型与登记日期 | `feature` · 2026-12-28 |
| 影响端 | server / web / desktop / Android / iOS |
| 状态与验收方式 | `MERGED` · 任务分支验收 |
| 基线 | `main` · `ee0365e503880aa621d7438354dd2e59b75f1ffa` |
| 分支 | `codex/feature-rename-vault-20261228`（已合入本地 `main` 并删除） |
| worktree | `/Users/weifei/code/we-note/.worktrees/rename-vault`（已清理） |
| 受测提交 | `d8b137314e495e991a8378fd740f02485358d215` |
| 独立服务 | `http://127.0.0.1:19058`（已停止，验收数据已在本机归档） |

## 用户原始需求

> 个人设置中的笔记库管理没有重命名笔记库名称的功能。你看好加吗
>
> 开始做吧

## 范围与验收条件

在个人设置 → 笔记库管理的每一行「删除」前增加「重命名」。复用 `WorkspaceTheme` 的 `ConfigProvider`、Ant Design `Button` 和 `LibraryNameDialog` 的 `Modal`、`Form`、`Input`。保留现有 Mantine `AppShell`，布局迁移随工作区统一安排。只修改账号库显示名，不调整本地文件夹路径、笔记、附件、分享、同步协议、MCP 工具或 GM。

- [x] 仅所有者能看见并执行重命名。服务端检查身份和目标库所有权。新客户端连接不支持改名的旧服务时不展示入口。
- [x] 可改当前库和其他库，预填原名，沿用建库时的首尾去空白及允许同名规则。空名不可提交，重复点击只提交一次，取消无改动。失败保留输入并能重试。
- [x] 保存后立即更新管理列表、侧栏、切换列表及相关设置名称。保持原库、打开的笔记和未保存编辑。其他设备重新读取库列表后显示新名，安装版更新缓存，重启保留。
- [x] 库 ID、笔记及版本、附件、分享、成员、同步位置和本地路径不变。验证跨账号及同名库隔离，回归建库、删除和切库。
- [x] 验证网页、安装版的宽窄屏、明暗主题和弹窗返回。构建网页、macOS、Android 和 iOS 验收产物并记录验证范围。

## 兼容性与升级计划

对照 `v1.15.0`（`463921c`）。原地更新 `vaults.name`，增加可选权限字段、PATCH 路由和恢复清单的更新触发器。保留库 ID、外键和本地目录映射，无需迁移库数据。最低支持版本维持 `1.1.0`，低于门槛沿用现有升级提示。旧客户端仍可列库和同步。

发布前备份服务器数据库、对象、配置和本机笔记目录。先部署服务与网页，再升级安装版。在旧版创建的库上改名，校验 `/healthz`、列库、内容、共享与同步，纳入 release 清单。回滚时暂停写入、保留增量，换回 `v1.15.0` 程序和客户端后核验原库与新名。若需恢复名称可由所有者在新版改回，数据异常时先在隔离目录验证备份。

## 状态与验证记录

- 2026-12-28 `PLANNED`。已检查主工作区和现有 worktree。两份未提交的设计文档保留在主工作区。
- 2026-12-28 `IN_PROGRESS`。用户已要求实现。先写 `go test ./internal/httpapi -run RenameVault` 和 `node apps/web/tests/library-ui.mjs`、`desktop-storage.mjs`、`android-entry.mjs` 等入口的失败测试，再实现服务与多端改名、缓存更新，复测 Go、Rust 和前端。macOS，本机有 Android Studio 和完整 Xcode。计划 `./scripts/local.py start --port 19058`，在此 worktree 生成 Web、macOS 测试包、APK、IPA。
- 基线 `npm ci --prefer-offline --no-audit --no-fund --prefix apps/client`、同参数的 `apps/web` 安装、`npm run build:desktop --prefix apps/web`、`npm run build --prefix apps/web` 均退出 0。`git diff --stat v1.15.0..HEAD -- services/api` 无差异。`GOCACHE="$PWD/dist/check/go-cache" ./scripts/local.py start --port 19058`、`node dist/check/seed.mjs --create` 退出 0，用改动前的程序创建专属验收账号、两个库和两篇笔记，已存基线程序用于回滚演练。
- 红阶段。`cd services/api && go test ./internal/httpapi -run RenameVault -count=1` 退出 1，PATCH 返回 405。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19058 node --test --test-name-pattern='重命名笔记库' apps/web/tests/library-ui.mjs`、`node apps/web/tests/desktop-storage.mjs` 和 `node apps/web/tests/android-entry.mjs` 全部退出 1，设置页找不到目标库的重命名按钮。
- 自查发现恢复用 `manifest.json` 也包含库名。增加库名变化后重新发布清单的验收项，复用现有持久队列，保持笔记修订号不变。升级时 SQLite 启动脚本幂等创建触发器，旧服务可继续使用同一数据结构。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:19058 cargo test --offline --locked -p wenote-sync --test android_account -- --ignored` 退出 101，缺少 `Api::rename_vault`。`node apps/web/tests/ios-entry.mjs` 退出 1，远端改名同步后，导出页没有显示新名称。改名、建库和删除的 Go 聚焦测试 `go test ./internal/httpapi -run 'RenameVault|OwnerPermanentlyDeletesOneVault|AccountVaultAndDeviceFlow' -count=1` 退出 0，包含原分享会话和恢复清单。`go test ./...` 在沙箱内因 WebDAV 测试不能监听端口退出 1。
- 服务端全量 `go test ./...` 在允许本机监听后退出 0。`cargo test --offline --locked --workspace`、`rustfmt --edition 2021 --check apps/client/src-tauri/src/storage.rs crates/sync-core/{src/api,tests/android_account}.rs` 均退出 0。停服后在 `dist/check/pre-upgrade-data` 备份原实例。重新执行 `./scripts/local.py start --port 19058`、`node dist/check/seed.mjs` 均退出 0，两个库都能读取原文并返回改名权限。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19058 cargo test --offline --locked -p wenote-sync --test android_account --test account_storage -- --include-ignored` 退出 0，6 项通过，改名后的同步没有上传或下载原笔记。
- 首次前端复测。`npm run build:desktop --prefix apps/web`、`node apps/web/tests/desktop-storage.mjs` 和 `node apps/web/tests/android-entry.mjs` 退出 0。网页两种宽度的重命名用例退出 1，Escape 同时触发了外层设置的默认取消。`node apps/web/tests/ios-entry.mjs` 退出 1，已读到同步后的新名，但新增的导出页测试需要模拟导出列表。补齐 `/exports` 空数组响应。
- `npm run build --prefix apps/web` 和上述网页聚焦用例复跑退出 0。补齐夹具后 `node apps/web/tests/ios-entry.mjs` 退出 0。`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，118 项通过。扩大回归后 `node apps/web/tests/android-entry.mjs` 退出 1，发现迟到的同步响应会把「每日记录」覆盖成「日记」。网页聚焦测试增补保存中按 Escape 和另一台设备改名的场景，首次 `node --test --test-name-pattern='重命名笔记库|重新读取库列表' apps/web/tests/library-ui.mjs` 退出 1，保存期间外层设置被取消、侧栏未跟随列表刷新。
- 补上同步期间的名称合并，支持库目录刷新，保存时仅让提交按钮显示加载，Escape 交由内层窗口处理。`npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 均退出 0。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19058 node apps/web/tests/library-ui.mjs` 21 项、`node apps/web/tests/{android-entry,ios-entry,desktop-storage}.mjs`（逐个运行）均退出 0。Vite 测试服务受沙箱端口限制时单测也曾通过，在沙箱外串行重跑 118 项均通过。
- `bash dist/check/mobile/rust.sh`、`source dist/check/mobile.sh` 后 `python3 dist/check/mobile/android.py`、`python3 dist/check/mobile/ranges.py` 均退出 0。校验 Rust 1.100.0、Android SDK 37 和 NDK 27.2.12479018，均在任务目录。初次 `bash dist/check/build-android.sh` 和 `bash dist/check/build-ios.sh` 均退出 0，通过签名或未签名状态、压缩结构、包标识和架构检查。`python3 dist/check/normalize.py` 退出 0，恢复打包器自动写入的 3 个工程文件。
- `node dist/check/accept.mjs` 退出 0，独立账号在 1280、1120、390、320 像素下登录、取消、改名和刷新后恢复原名均通过。检查截图发现 320 像素下「当前库」拆行。保留 `dist/check/before-current-label.png`，添加断行断言后 `node --test --test-name-pattern='重命名笔记库.*320' apps/web/tests/library-ui.mjs` 退出 1，实测两行。`node apps/web/tests/server-picker.mjs` 退出 1，先修正隐藏的诊断区等待，复现 Linux 单库同步仍使用旧名。补充同步后的名称刷新，不让列库失败影响已完成的文件同步。
- 重新执行 `npm run build --prefix apps/web`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19058 node apps/web/tests/library-ui.mjs`（22 项）、`node dist/check/accept.mjs`、`node apps/web/tests/server-picker.mjs`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`（118 项）、`cd services/api && go test -count=1 ./...` 全部退出 0。复查 `dist/check/manage-320.png`，标签保持在同一行，长库名不遮挡操作。
- `bash dist/check/build-all.sh` 依次构建并校验 Android、iOS、macOS，退出 0。`source dist/check/avd-env.sh` 后用 Android Studio 的 `avdmanager create avd` 创建任务专用的 WeNoteRenameVault。补齐任务 SDK 的系统映像、模拟器目录后创建成功。`emulator -avd WeNoteRenameVault -port 5596 -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader_indirect` 启动 Android 17，`adb -s emulator-5596 reverse tcp:19058 tcp:19058`、`adb -s emulator-5596 install -r` 和 `am start -W` 均成功。启动后第一次立即查询 WebView 套接字退出 1，就绪后重查并映射本机 19067 成功。`node dist/check/emu.mjs --login`、`node dist/check/emu.mjs --rename` 均退出 0。实际 APK 经本地登录后预填旧名、返回取消、改名、核对原文、重开管理页和改回均成功。截图留在 `dist/check/android-*.png`。
- `node dist/check/compat.mjs` 退出 0，使用 `dist/check/pre-upgrade-data` 的独立副本，19059 上依次启动 v1.15.0、当前版、v1.15.0、当前版。旧版添加图片，升级后改名。每次启动核对 `/healthz`、登录、权限字段、两个库的 ID 和名称、修订号、笔记版本 ID、摘要及原文、附件原 URL 及内容。每次停服后 SQLite `quick_check` 和 `foreign_key_check` 均通过。显式配置最低版本 1.1.0 时，1.1.0 可以列库，1.0.0 收到 426 `CLIENT_UPGRADE_REQUIRED`、最低版本及下载地址。没有改变版本门槛。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0，覆盖双端同步、账号存储、个人设置、移动和桌面入口、分享、附件、回收站、日记、搜索等。浏览器模式按脚本跳过系统 WebView 专用的日记设置用例。继续检查 Android 远端改名与主动切库同时发生时的持久化顺序。
- 自审复现 Android 远端改名和切库竞争。扩充本机保存延迟的模拟后 `node apps/web/tests/android-entry.mjs` 退出 1，刚选中 `one` 却恢复为 `two`。改为由同步只更新库列表，打开编辑器后的选择由用户导航控制，恢复会话时沿用 `session.vaults` 中的新名。延迟同步测试改用带超时的完成条件。`npm run build:desktop --prefix apps/web`、`node apps/web/tests/android-entry.mjs` 退出 0。再次运行 `bash dist/check/build-all.sh` 及 `node apps/web/tests/` 下的 `android-entry.mjs`、`ios-entry.mjs`、`desktop-storage.mjs`、`server-picker.mjs`，逐项退出 0。检查三端二进制均内嵌本轮 `index-BoISCpR3.js`。
- 重装后 `bash dist/check/android-check.sh` 最初三次退出 1，依次修正脚本读取 WebView 进程过早、会话自动恢复时误点登录表单和从目录返回列表后才可进入设置的问题。`node dist/check/emu.mjs --restore` 和完整的 `bash dist/check/android-check.sh` 均退出 0。最终 APK 改名为「安卓资料」后断开模拟器到服务的端口映射，冷启动仍显示新名，恢复连接后从设置改回「工作笔记」，原文不变。已移除临时调试转发并关闭专用模拟器，保留模拟器数据和任务服务。`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19058/healthz`、`node dist/check/seed.mjs` 退出 0。

## 首轮自审

- 对照完整改动和新增文件复核了鉴权、名称校验、同名库按 ID 隔离、修改范围、客户端缓存、错误提示和布局。以带所有者条件的单条 UPDATE 更新名称，保留库的 ID、修订号与同步位置。通过旧版数据副本检查恢复和回滚，不要求客户端同时升级。
- 网页复用现有命名表单。补齐了保存中按 Escape、重复提交、移动端窄屏、延迟同步回写旧名和切库竞争的测试。在有未保存编辑的桌面端验证弹窗后仍保留草稿。复查 `git diff --check`、`gofmt -l` 和 `rustfmt --edition 2021 --check` 均退出 0，格式检查无差异。打包临时生成的工程配置、验收数据库、调试工具和密码均留在提交之外。
- 下次 release 说明应标明所有者可以在个人设置中重命名笔记库，其他设备在刷新库列表或同步后更新名称，原目录保留。先更新服务器和网页，再更新客户端。保留原最低版本和备份恢复流程。本次没有发布版本或改线上数据。

## 任务分支验收

以下路径均相对本任务 worktree。测试入口使用同一个本机实例。密码只随交付消息提供。

| 项目 | 内容 |
| --- | --- |
| 网页与账号 | `http://127.0.0.1:19058/?vault=saak81vy`，`rename-review@example.invalid`，浏览器和 Android 模拟器均已登录核验。无需 GM。 |
| 服务 | `GOCACHE="$PWD/dist/check/go-cache" ./scripts/local.py start --port 19058`，PID `8349`，数据 `services/api/data`，日志 `dist/local/server.log`，验收后用 `./scripts/local.py stop` 停止。 |
| 网页 | `npm run build --prefix apps/web` 退出 0，产物 `apps/web/dist`，由任务服务提供。 |
| macOS | 在 `apps/client` 运行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Rename Vault","identifier":"com.wenote.desktop.localtest.renamevault","plugins":{"wenote-local-test":{"port":19058}}}' -- --locked` 退出 0。在任务根目录运行 `open 'target/debug/bundle/macos/WeNote Rename Vault.app'`。独立应用标识，指向 `http://127.0.0.1:19058`，`codesign --verify --deep --strict` 通过。已测安装版浏览器入口，未直接操作 macOS 原生窗口，调试包未公证。 |
| Android | macOS 已有 Android Studio。`npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".renamevault"}}}'` 退出 0。`adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，`adb reverse tcp:19058 tcp:19058`，切换服务器至 `http://127.0.0.1:19058`。校验 ZIP、v2 签名、`com.wenote.desktop.renamevault`、`arm64-v8a` 通过。Android Studio Emulator，Pixel 7、Android 17、API 37，完成上述实测。未用实体机。 |
| iOS | macOS 已有完整 Xcode。`npm run ios --prefix apps/client` 退出 0，`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 的 ZIP、`com.wenote.ios`、iPhoneOS、ARM64 和未签名状态均验证通过。浏览器模拟入口验证远端名称与导出页。IPA 需另行签名后才能在真机安装，本轮未在 iOS 原生设备上运行。 |

### 验收操作

1. 从网页入口登录，打开「工作笔记」中的「验收说明.md」，进入个人设置 → 笔记库管理。
2. 点当前库的「重命名」，检查预填原名、空白禁用和取消。输入「项目资料」保存，检查列表与侧栏显示新名，原笔记仍在。刷新后名称保留。
3. 试着重命名「旅行手记」，确认没有切换当前库。通过同一账号的另一端刷新或同步，检查两个名字和原文。可将两个库恢复为初始名称。

## 交付记录

2026-12-28 `DELIVERED`。受测提交 `d8b137314e495e991a8378fd740f02485358d215`。`git diff --cached --check` 和 `git diff --check ee0365e..HEAD` 均退出 0。提交后在任务根目录设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19058`，运行 `bash dist/check/review-check.sh` 退出 0，复核下列项目。

- 在 `services/api` 执行 `go test -count=1 ./internal/httpapi -run 'RenameVault|OwnerPermanentlyDeletesOneVault|AccountVaultAndDeviceFlow'`，退出 0。
- `cargo test --offline --locked -p wenote-sync --test android_account -- --ignored`、`node --test --test-name-pattern='重命名笔记库|重新读取库列表' apps/web/tests/library-ui.mjs`（4 项）、`node apps/web/tests/android-entry.mjs` 均退出 0。
- `node dist/check/seed.mjs`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19058/healthz`、`node dist/check/accept.mjs` 均退出 0。再次验证四个宽度下的登录与改名，两个样例库已恢复初始名称。

交付时保留了任务分支、worktree、验收服务和客户端产物。下方记录验收后的合并和归档结果。

## 用户验收

- 2026-12-28 11:59:42（北京时间）`ACCEPTED`。用户确认「验收完毕」。受测提交 `d8b137314e495e991a8378fd740f02485358d215`，交付提交 `c839a458cd92613dd76dc474aefb7d310e40424a` 仅更新任务记录和账本。原任务工作区干净，`git rev-list --left-right --count main...HEAD` 返回 `0 2`，与本地 `main` 没有分叉。
- 合并前复核 `./scripts/local.py status`、`curl --max-time 4 -fsS http://127.0.0.1:19058/healthz`、`git diff --check main..HEAD` 和 `git diff --exit-code d8b1373 c839a45 -- . ':(exclude)docs/**'`，均退出 0。以 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19058` 复跑上一节列出的 Go 接口、Rust 账号同步、网页 4 项聚焦用例和 Android 安装版入口测试，均退出 0。

## 合并与清理

- 2026-12-28 11:59:43（北京时间）`MERGED`。在主工作区执行 `git merge --ff-only codex/feature-rename-vault-20261228`，本地 `main` 从 `ee0365e` 快进至验收提交 `64be561fdb9c8f2e27013412ef28c559ad0d9fda`。`git merge-base --is-ancestor` 确认 `d8b1373`、`c839a45` 及验收提交全部进入 `main`。`git diff --exit-code d8b1373 main -- . ':(exclude)docs/**'`、`git diff --check ee0365e..main` 均退出 0，代码与验收版本一致。
- 主工作区 `dist/accepted/FEAT-20261228-rename-vault/` 留存 macOS 调试包、网页 ZIP、Android 调试 APK、未签名 IPA、服务程序和 13 张截图。`unzip -tq` 校验两个 ZIP，`cmp` 比对原程序、移动包和截图，`shasum -a 256 -c SHA256SUMS` 核对 18 份归档文件，均退出 0。
- 12:00:13 在原任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。`lsof` 确认端口 19058 无监听，访问 `/healthz` 的 `curl` 退出 7。停服后在主工作区私有目录 `dist/acceptance-data/FEAT-20261228-rename-vault/` 留存数据。`diff -qr` 和 102 份文件的 SHA-256 校验通过，SQLite 只读 `PRAGMA quick_check` 返回 `ok`，外键检查无异常。归档仅在本机保留，Git 已忽略。
- 12:00:57 确认任务工作区干净且保留恢复提交 `64be561` 后，`git worktree remove .worktrees/rename-vault` 和 `git branch -d codex/feature-rename-vault-20261228` 均退出 0。已确认任务目录、工作区登记和本地任务分支清理完毕。主工作区两份原有设计文档的 SHA-256 与合并前一致。未推送或发布。
