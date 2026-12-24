# FEAT-20261224-empty-trash · 一键清空回收站

| 字段 | 内容 |
| --- | --- |
| 类型与登记日期 | `feature` · 2026-12-24 |
| 影响端 | web / desktop / Android / iOS |
| 状态与验收方式 | `MERGED` · 任务分支验收 |
| 基线 | `main` · `4b0622fd2268e2dd8829dc6acc1d0e176b0e7891` |
| 分支 | `codex/feature-empty-trash-20261224` |
| worktree | `/Users/weifei/code/we-note/.worktrees/empty-trash` |
| 独立服务 | 无服务端代码改动，使用本工作区的隔离实例验收网页和账号库 |

## 用户原始需求

> 回收站没有一键清空的功能现在好像是

## 目标与范围

网页版当前库所有者已有清空操作，安装版仅支持逐项永久删除。给桌面、Android、iOS 共用的本机回收站加上清空入口，与网页共用列表底部的危险按钮。保持现有预览、单项恢复、永久删除以及浏览器端所有者授权、受保护内容及引用保留规则。沿用各端现有回收站范围，安装版清理本机当前库列出的内容，不追加云端请求，不调整回收站保留策略、同步协议或 GM 功能。

入口为笔记库目录 → 回收站 → 列表底部。采用 `WorkspaceTheme` 的 Ant Design `ConfigProvider`、`Button` 和已有 `askAction` 确认。Mantine `AppShell` 保留分栏和手机逐屏布局。本轮不迁移布局，后续随工作区统一迁移。

## 验收条件

- [x] 安装版在非空时显示「清空回收站」，空列表没有可执行的清空动作。网页保留所有者权限检查。宽屏和手机、明暗外观均可操作。
- [x] 安装版的一次危险确认说明当前库、本机范围、项目数与不可恢复后果。取消保留列表、选中及预览，执行期间防止重复操作。
- [x] 安装版仅处理所确认的项目，含笔记和文件夹。跳过未展示及确认后新增的项目，活动笔记和其他库保持原状。成功后更新计数、预览和空态。
- [x] 失败时提示并重新读取实际剩余项，可重试。保护状态或同步锁阻止删除时不得绕开。单项操作与网页原有清空流程回归通过。
- [x] 构建并检验任务分支 Web、桌面及本机具备条件的移动包，提供隔离登录和验收步骤。

## 兼容性与升级计划

- 对照正式版 `v1.14.0`，沿用既有笔记库数据、回收站两处本机存储、附件引用和服务器接口。无数据库或文件格式迁移。最低客户端 `1.1.0` 不变，低于门槛仍提示升级，受支持旧版可继续逐项处理。
- 发布前备份数据目录、配置和客户端笔记目录。在旧格式数据上验证列举、预览、恢复与清空，核对正常笔记。部署同版网页，更新安装包。验证 `/healthz`、登录与回收站操作后登记 release 清单。
- 若需回滚，停写并保留增量，换回 `v1.14.0` 网页及客户端，验证原库读取。回滚程序无法撤销永久删除，需要恢复内容时在独立目录核对操作前备份。

## 状态与验证记录

- 2026-12-24 `PLANNED`。核对主工作区、任务分支和已有入口。未带入主工作区两份未提交的设计文档。
- 2026-12-24 `IN_PROGRESS`。计划从实际安装版入口用 Chrome 和模拟原生桥复现缺失，再验证 Rust 实际文件操作、权限及锁。以 `node apps/web/tests/trash.mjs` 和 `node apps/web/tests/gm.mjs` 回归网页，运行 Web 单测、Rust 测试及跨端构建。macOS ARM64，已安装 Android Studio、Xcode 27.3。验收服务计划使用 `./scripts/local.py start --port 19047`，安装版在任务目录用独立标识打包。
- 红阶段。两端依赖 `npm ci --prefer-offline --no-audit --no-fund --prefix apps/client`、`npm ci --prefer-offline --no-audit --no-fund --prefix apps/web` 和基线 `npm run build:desktop --prefix apps/web` 均退出 0。`node apps/web/tests/local-trash.mjs` 退出 1，已显示目录与笔记预览，等待「清空回收站」按钮 5 秒超时。`cargo test --offline --locked -p wenote-sync --lib empty_trash` 退出 101，当前版本没有 `Notebook::empty_trash`。
- 基线独立服务 `GOCACHE="$PWD/dist/check/go-cache" ./scripts/local.py start --port 19047` 退出 0，`/healthz` 返回 `ok`。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs` 退出 1，已有网页清空确认未表明「无法恢复」。
- Rust 聚焦测试复跑退出 0。对既有本地和外置回收站格式写入测试数据，覆盖相同路径不同批次、目录、同步占用、阅读锁变化和保留正常笔记。安装版通过单次 `empty_trash` 调用传递确认的项目，在同一同步锁内复核后沿用单项删除实现。
- 首轮实现。`npm run build:desktop --prefix apps/web`、`npm run build --prefix apps/web` 和上述网页 `trash.mjs` 复跑均退出 0。`cargo test --offline --locked --workspace --lib` 在沙箱内退出 101（本机端口与 Finder 图标访问），同一命令在沙箱外退出 0，30 项通过、1 项按原配置忽略。
- 补充红阶段。`node apps/web/tests/local-trash.mjs` 退出 1，执行过程中按钮被读为「loading 清空回收站」。`node dist/check/probe.mjs` 退出 0，核实选择器和实际禁用状态，宽屏及手机截图中确认按钮高度为 38 px。追加颜色断言复跑退出 1，浅色按钮 `rgb(255, 77, 79)` 在白底上对比度不足 4.5。为锁定文件夹内的受保护笔记补充测试，`cargo test --offline --locked -p wenote-sync --lib empty_trash` 退出 101，复现仅检查文件夹自身时会误清受保护的子项。
- 复测。新增锁定子项过滤后，`cargo test --offline --locked -p wenote-sync --lib empty_trash`、`npm run build:desktop --prefix apps/web` 和 `node apps/web/tests/local-trash.mjs` 均退出 0。手机确认触控区改为 48 px，危险文字使用现有明暗色，按钮显式标注名称和忙碌状态。列表可见错误消息，清空期间若有部分成功则从磁盘重新列举，读取失败时收起过期条目，提示重新打开。
- `npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`（118 项）、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs`、`node apps/web/tests/gm.mjs` 及 `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 均退出 0。综合入口已纳入两个回收站脚本，覆盖双设备、离线、恢复、目录、多选、标签、阅读保护与分享，按既有设置跳过系统 WebView 日记同步。`git diff --exit-code v1.14.0 -- services/api` 退出 0。`services/api` 下 `go test -count=1 ./internal/httpapi ./internal/store -run 'Test.*Trash|TestReadingPassword|TestClientVersion|TestNoteHistoryRetention|TestAdminAssetBatchAtomic'` 退出 0，含旧版 426、最低支持版本、历史引用保留和非所有者拒绝。
- 网页补充失败测试。宽度缩至 390 px 后模拟一次清空 POST 返回 503，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs` 退出 1。原工作区消息位于手机隐藏的正文栏，笔记列表未显示错误。
- 网页复测。将错误和保留项目数放进回收站列表，在更新成功后移除过期条目。`npm run build --prefix apps/web`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs`、`node apps/web/tests/gm.mjs`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node --test apps/web/tests/library-ui.mjs`（18 项）均退出 0。手机模拟 503 后项目仍在，重试后空态正确，错误提示消失。
- 升级演练。用 `git archive v1.14.0 services/api` 导出的旧版构建服务，`python3 tests/release/client-upgrade.py dist/check/v1.14.0/wenote-api dist/local/wenote-api` 退出 0。旧会话、旧笔记与升级后编辑均可跨重启读取。门槛为 `1.1.0` 时，无版本请求及 `1.0.0` 写入被拒绝，旧数据未变。对临时门槛服务运行 `WENOTE_TEST_ORIGIN=<临时服务地址> node apps/web/tests/client-upgrade.mjs` 退出 0，旧网页收到 426 提示刷新，当前版可进入。没有修改 release 版本或发布配置。
- 最终回归。`cargo test --offline --locked --workspace --lib` 退出 0（30 项通过、1 项原有忽略）。`cargo test --offline --locked -p wenote-sync --lib empty_trash`、`node apps/web/tests/local-trash.mjs`、上述网页 `trash.mjs`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`（118 项）和 `node dist/check/probe.mjs` 均退出 0。桌面浅色、手机深色按钮对比度分别为 6.76 和 10.01，手机清空及确认按钮均至少 48 px。截图和辅助脚本保存在本工作区的 `dist/check/`，不随源码提交。

## 首轮自审

- 检查完整变更、测试与账本，`git diff --check`、`git diff --exit-code -- apps/client/src-tauri/gen` 均退出 0。共用 `TrashList` 供网页版和安装版调用。危险文字沿用工作区配色，按钮颜色限定到列表页脚。手机 `askAction` 沿用现有原生对话框及返回键处理，统一手机工作区确认按钮触控高度，未改全局表单或 GM 布局。
- 复查中发现读锁可能只落在文件夹内部、手机失败反馈不可见，以及忙碌状态读屏名称不稳定。已复用目录保护检查、为列表添加错误提示，并在明暗配色下复查按钮。单次原生调用在持有同步锁时校验所有项目的存储位置、批次和路径，复用逐项删除流程。磁盘错误可能导致部分完成，界面重新读取剩余项并可重试。重新读取也失败时提示重开回收站。

## 隔离环境和客户端产物

以下命令从任务 worktree 运行。`dist/local/wenote-api` 服务提供 `apps/web/dist/`，登录地址为 `http://127.0.0.1:19047/`，PID `45248`。数据位于 `services/api/data/`，日志为 `dist/local/server.log`。`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19047/healthz` 退出 0。验收期间保留，确认通过并合并后用 `./scripts/local.py stop` 停止。

- macOS ARM64。`bash dist/check/build-mac.sh` 退出 0，执行 `(cd apps/client && CARGO_NET_OFFLINE=true npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Empty Trash","identifier":"com.wenote.desktop.localtest.emptytrash","plugins":{"wenote-local-test":{"port":19047}}}' -- --locked)`。`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Empty Trash.app'` 退出 0。使用 `open 'target/debug/bundle/macos/WeNote Empty Trash.app'` 启动本地调试包，独立标识与端口。已验证安装版构建页面和模拟原生桥，未操作 macOS 原生窗口。
- 移动环境。此机已装 Android Studio、Xcode 27.3。隔离工具链下载初次受网络限制，`python3 dist/check/toolchain/fetch.py` 在允许联网后退出 0，使用 Rust 1.100.0、NDK 27.2.12479018 和 Build Tools 37。两端共用 `source dist/check/mobile-env.sh`。打包后 `python3 dist/check/normalize.py` 恢复构建器自动改写的三个工程字段，未把生成配置带入任务。
- Android。`bash dist/check/build-android.sh` 运行 `npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".acceptance"}}}'`，退出 0。`bash dist/check/verify.sh android` 退出 0，APK 压缩结构、v2 调试签名、包名 `com.wenote.desktop.acceptance` 和 `arm64-v8a` 通过。产物为 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。
- iOS。`npm run ios --prefix apps/client`、`bash dist/check/verify.sh ios` 退出 0，`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 压缩结构、`com.wenote.ios`、`iPhoneOS` 和 ARM64 可执行文件通过。未签名，装机前须签名。未做 iOS 模拟器或真机交互测试。
- `shasum -a 256 -c dist/check/SHA256SUMS` 退出 0，核对了 macOS 可执行文件、APK 和 IPA。

### Android 模拟器实测

1. `source dist/check/avd-env.sh` 后用 `emulator -avd WeNoteEmptyTrash -port 5594 -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader_indirect` 启动独立 Pixel 7 模拟器，Android 17、API 37、ARM64。`adb -s emulator-5594 reverse tcp:19047 tcp:19047`、`adb -s emulator-5594 install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`、`adb -s emulator-5594 shell am start -W -n com.wenote.desktop.acceptance/com.wenote.desktop.MainActivity` 均退出 0。
2. `node dist/check/emu.mjs` 首次退出 1，在全部笔记里查找目录时超时。改走「文件夹」，`bash dist/check/emu-run.sh` 首次因设备名换行校验退出 1，改用 `getprop` 核对专用设备后重跑退出 0。
3. 用独立测试账号在 `http://127.0.0.1:19047` 登录同步。断开 Wi-Fi、移动数据和端口转发后，删除 `草稿.md` 和含 `清单.md` 的 `资料/`。回收站显示两项。系统返回键取消后两项仍在，确认清空并重开后为空。`保留.md` 和云端回收站原有的一项均保留。已恢复模拟器网络、取消转发并关闭模拟器。未测 Android 真机。

## 用户验收步骤

1. 用交付消息中的普通账号 `trash-check@example.invalid` 登录 `http://127.0.0.1:19047/`，进入「清空验收」。`node dist/check/seed.mjs --create` 建立样例，随后用同一账号运行 `node dist/check/seed.mjs`，均通过环境变量传入密码，退出 0。已用 Chrome 在 1280 px 和 390 px 下登录、取消清空并确认两项仍在。
2. 在安装版登录同一账号并打开该库，待同步后将「示例一.md」和「示例二.md」移入回收站。打开笔记库目录 → 回收站，点列表底部「清空回收站」，核对本机范围、库名和两项数量。先取消，确认仍可预览，再确认清空。重开后本机回收站为空，「保留笔记.md」仍在。
3. 在网页版以库所有者身份打开回收站，可直接用预置的「过期草稿.md」「网页旧版.txt」试验取消和清空。网页清空作用于云端，仍在引用中或未解锁的内容按原规则保留。清空不可撤销，请仅使用测试数据。

## 首次交付与用户验收

- 2026-12-24 `DELIVERED`。分支 `codex/feature-empty-trash-20261224`，受测提交 `da189ae0a064e242d30b5d5ea252f7d4912c7743`。`git diff --cached --check` 和 `git diff --check main..HEAD` 退出 0。提交后复跑 `cargo test --offline --locked -p wenote-sync --lib empty_trash`、`node apps/web/tests/local-trash.mjs`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs`、`node dist/check/seed.mjs`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19047/healthz`、`shasum -a 256 -c dist/check/SHA256SUMS`，全部退出 0。宽屏和手机网页验收账号登录成功，取消后两项样例保留。交付记录提交仅更新账本和本文。
- 2026-12-24 15:25:25（北京时间）`ACCEPTED`。用户确认「验收完毕」。验收版本为 `da189ae0a064e242d30b5d5ea252f7d4912c7743`，交付提交 `0f4aea4a9ed6bc8599f709c6c6dd8750fa5b89a3` 仅更新账本和任务记录。原任务工作区干净，`git rev-list --left-right --count main...HEAD` 返回 `0 2`，可以快进合并。
- 合并前在原工作区执行 `./scripts/local.py status`、`curl --max-time 4 -fsS http://127.0.0.1:19047/healthz`、`shasum -a 256 -c dist/check/SHA256SUMS`、`cargo test --offline --locked -p wenote-sync --lib empty_trash`、`node apps/web/tests/local-trash.mjs` 和 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19047 node apps/web/tests/trash.mjs` 均退出 0。回收站锁定保护、取消、重试、空态和网页权限回归通过，三个验收包的校验值与交付时一致。

## 合并与清理

- 2026-12-24 15:25:59（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/feature-empty-trash-20261224`，本地 `main` 从 `4b0622f` 快进至验收记录 `76741dc591e5fde739d73e918464acba74bf7364`。`git merge-base --is-ancestor` 确认受测提交 `da189ae`、交付提交 `0f4aea4` 和验收提交 `76741dc` 全部合入。`git diff --exit-code da189ae main -- . ':(exclude)docs/**'` 和 `git diff --check 4b0622f..main` 均退出 0，代码与验收版本一致。
- 主工作区 `dist/accepted/FEAT-20261224-empty-trash/` 留存 macOS 调试包、Android 调试 APK、未签名 IPA、网页包、服务程序和 9 张验收截图。`unzip -tq` 校验两个 ZIP，`cmp` 比对原程序及移动包，`shasum -a 256 -c SHA256SUMS` 核对 14 份归档文件，均退出 0。
- 15:26:43 在原任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。`lsof` 确认端口 19047 无监听，访问 `/healthz` 的 `curl` 退出 7。停服后把验收数据备份到主工作区 `dist/acceptance-data/FEAT-20261224-empty-trash/`，目录仅当前用户可访问。`diff -qr` 与 158 份文件的 SHA-256 校验通过，SQLite 只读 `PRAGMA quick_check` 返回 `ok`。产物与数据仅在本机保留，Git 忽略这两个目录。
- 15:27:23 确认任务工作区干净并保留恢复提交 `76741dc`。`git worktree remove .worktrees/empty-trash` 和 `git branch -d codex/feature-empty-trash-20261224` 均退出 0，已核对目录、工作区登记和本地分支均已清理。未推送或发布。
