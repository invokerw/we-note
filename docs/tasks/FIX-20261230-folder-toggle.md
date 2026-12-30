# FIX-20261230-folder-toggle · 单击文件夹切换展开状态

## 登记与复现

| 字段 | 内容 |
| --- | --- |
| 日期、类型、状态 | 2026-12-30 · `bugfix` · `MERGED` |
| 影响端 | Web / desktop / Android / iOS 共用文件树 |
| 基线 | `main` · `92f4d167e847218c0c3370aabfdd33b7916e4b89` |
| 分支、验收方式 | `codex/bugfix-folder-toggle-20261230` · 任务分支验收 |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-folder-toggle` |
| 服务 | 无服务端改动。独立本机验收实例已停止，产物和数据已归档。 |

> 我发现单击展开的文件夹没有反应，这时候应该是缩回去吧

在「笔记」文件树展开 `8888-归档/03-记录/2026/`，单击已展开的文件夹名称。当前子项仍可见，预期一次点击就收起，再点重新展开。

## 范围与验收条件

- [x] 正常浏览笔记时，点击已展开文件夹的名称或图标一次收起，已是当前目录和其他目录都适用。再点打开，保留子目录各自的展开状态。
- [x] 名称仍用于选定新建目录，箭头只展开或收起。收起不关闭正在阅读的笔记。空文件夹、权限检查、定位、搜索和批量选择保留原有能力。
- [x] 真实页面验证宽屏和手机，复核浅色、深色及共用前端构建。排除数据、协议、布局、皮肤和原生控件调整。

入口为 `LibraryPanes` 的文件树。沿用原生树按钮、`@ant-design/icons` 文件夹及箭头、`WorkspaceTheme` 的 Ant Design `ConfigProvider` 和 Mantine `AppShell` 布局。本轮不迁移布局。

## 兼容性与升级计划

基线为已发布的 `v1.17.1`（`f346fdd`），与本地 main 的文件树和数据格式相同。只调整客户端点击行为，不改服务端、存储、文件引用、同步和恢复路径。沿用部署的最低客户端设置（镜像默认 `1.1.0`）与原有 426 提示。按原流程保留备份，替换 Web 静态文件或更新安装版，在旧版样例库复查目录收放、笔记打开及内容，无需迁移。失败时换回 v1.17.1 客户端与网页，沿用原数据。下次发布说明列出单击文件夹收起修复。

## 计划与状态记录

- 2026-12-30 `PLANNED`。按截图登记，主工作区的无关文档和其他任务未带入。
- 2026-12-30 `IN_PROGRESS`。在 macOS 27、Node 26 和 Chrome 中用 `./scripts/local.py start --port 19182` 搭建样例库。先运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19182 node apps/web/tests/workspace-tree.mjs` 复现，修复后运行文件树、选择、阅读保护和新建相关回归，构建 Web、macOS、Android、iOS，保留登录入口。

## 实现与测试记录

命令在任务工作区执行，浏览器测试使用 `export WENOTE_TEST_ORIGIN=http://127.0.0.1:19182`。

- 基线 `npm ci --prefix apps/client --offline --no-audit --no-fund`、`./scripts/local.py start --port 19182` 退出 0，包含 Web 依赖安装与构建。`node dist/check/preview.mjs --seed` 退出 0，已从登录表单验证普通账号，按截图建立 7 条示例记录。点击 `2026` 后子文件仍可见。截图见 `dist/check/baseline-1440-{opened,clicked}.png`。
- 红阶段 `node apps/web/tests/workspace-tree.mjs` 退出 1。单击当前展开的 `技术/Android/` 后 5.5 秒，`源码.md` 仍在树中。原来点击名称仅做定位，重新定位也会强制展开。
- 绿阶段 `npm run build --prefix apps/web`、`node apps/web/tests/workspace-tree.mjs` 和 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项单测通过。`node dist/check/preview.mjs` 退出 0。对同一库登录，核对 7 项的路径、文件 ID 和内容哈希，实测 1440×900 浅色、1280×800 深色和 390×844 两种外观，覆盖空目录、名称、图标、父目录、箭头与正文。截图在 `dist/check/*-opened.png`、`dist/check/*-folded.png`。
- 首轮逐项执行 `node apps/web/tests/<名称>.mjs`。`batch-library`、`journal-templates`、`journal-settings-sync`、`entry-menu`、`quick-search` 和 `phase2` 退出 1。它们在访问子文件之前点击默认展开的父目录，导致子项按新预期被收起。移除不必要的父目录点击，需要切换新建目标时再点箭头展开。保留原有业务断言，在三种触控模拟中增加收起和再次点开。`bash dist/check/browser.sh batch-library entry-menu quick-search phase2` 与 `bash dist/check/browser.sh journal-templates journal-settings-sync library-search workspace-tree` 退出 0。
- `node apps/web/tests/<名称>.mjs` 中的 `library-ui`（24 项）、`note-tags`、`android-entry`、`ios-entry`、`desktop-storage`、`macos-local-test` 均退出 0。`reading-password` 在未验证邮箱的普通测试账号上退出 1，首设确认按钮禁用。`node dist/check/reading.mjs` 在 19183 临时实例用已验证测试账号重跑，退出 0。文件夹解锁、错密、取消、手机直达和模板保护通过。临时服务已停止。
- 从 `git archive v1.17.1 services/api` 提取上版，`go build -mod=readonly -o ../../api-v1.17.1 ./cmd/wenote-api`、`node dist/check/compat.mjs` 均退出 0。19184 临时实例用上版创建 `归档/年度/旧数据.md`，切换到任务版，点开并收起目录，再换回上版，同一数据目录的路径、ID 与正文逐字节一致。已停止临时实例。`cd services/api && go test -mod=readonly ./internal/httpapi -run 'Test(ClientVersion|NewClientVersion|ConfigRecommends)' -count=1` 退出 0，原有 426 和可选升级策略保持不变。

## 自审与复测

- 普通树的目录名与图标共用 `clickFolder`。切换新建位置仍先经过 `browse` 的阅读授权和离开检查，只自动展开祖先。目录本身复用箭头的 `toggleFolder`，不修改子项状态。空目录、被锁目录和过滤结果保留定位入口。显式定位和打开文件仍展开完整路径，选择态仍由 `selection.click` 处理。
- 补查了收起父目录后新建 Markdown 的实际默认路径、正文保留和从顶栏定位到已收起目录的行为。把这些断言加入 `workspace-tree.mjs` 后重跑 `bash dist/check/browser.sh workspace-tree` 退出 0。已逐项检查实现、测试、设计说明和账本，复原打包生成的调试后缀、Xcode 产品名引号和构建号。`git diff --check`、`git diff --exit-code -- apps/client services/api` 均退出 0。

## 验收环境与客户端

- 在本工作区运行 `./scripts/local.py start --port 19182`，PID `87776`，网页产物 `apps/web/dist`，数据 `services/api/data`，日志 `dist/local/server.log`。`./scripts/local.py status`、`curl --noproxy '*' -fsS http://127.0.0.1:19182/healthz` 和首页与产物的 `cmp` 均退出 0。服务保留至用户验收通过，停止命令为 `./scripts/local.py stop`。
- [验收登录入口](http://127.0.0.1:19182/?vault=b44zfwaz&note=file_1abdf55b8fd6eee51218bbe4606fbb04) 使用本机专用普通账号 `folder-check@example.invalid`，已通过登录表单验证。密码仅随交付消息提供。客户端使用 `http://127.0.0.1:19182`。本地 main 仍标记 1.17.0，验收包保留该版本号，未发版。
- macOS 27 ARM64 的 `bash dist/check/build.sh mac` 退出 0。执行 `npm exec -- tauri build --ci --debug --bundles app`，含 `build:desktop`，独立标识 `com.wenote.desktop.localtest.foldertoggle`，固定本地端口 19182。运行 `open "target/debug/bundle/macos/WeNote Folder Preview.app"`。`codesign --verify --strict --deep`、标识及 ARM64 校验通过，本地签名未公证。`WENOTE_TEST_NATIVE_DESKTOP=1 node --test --test-name-pattern='系统 WebView' dist/check/native-folder.mjs` 退出 0，在临时独立应用中补测名称与图标、当前目录收起后正文、右键目录和日记同步。临时测试脚本未打入交付包。
- 本机已安装 Android Studio、Xcode 27.3。复用本机缓存，在任务目录独立准备 Rust 1.100.0、Android SDK 37、NDK 27.2 和 ARM64 目标。`bash dist/check/build.sh android` 执行 `npm run android --prefix apps/client -- --debug` 并指定隔离后缀 `.foldertoggle`，退出 0。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 经 `apksigner verify --verbose`、`aapt dump badging` 和 `unzip` 校验，v2 签名有效，包名 `com.wenote.desktop.foldertoggle`，仅 `arm64-v8a`。
- `node apps/web/tests/android.mjs` 在未指定设备时退出 1，该综合脚本使用默认包名。本轮单独创建 Android 17 ARM64 模拟器 `WeNoteFolderToggle`（`emulator-5566`）。ADB 显式主机初次启动失败，改用 `adb -P 5058 start-server` 后成功。`adb -P 5058 -s emulator-5566 install -r <上述 APK>`、`adb -P 5058 -s emulator-5566 reverse tcp:19182 tcp:19182` 均退出 0。`node dist/check/apk.mjs` 首次在尚未出现选择工具栏时点按导致超时，增加等待工具栏后退出 0。实测登录同步、阅读与返回、点击三级目录名称及图标、收起父目录并恢复子树、多选只勾选。截图 `dist/check/apk-{before,collapsed,after}.png`。专用无窗口模拟器与 ADB 已退出，保留镜像。未跑默认包名的 Android 综合套件。
- `bash dist/check/build.sh ios` 执行 `npm run ios --prefix apps/client` 退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 的 ZIP 完整性、`com.wenote.ios`、`iPhoneOS`、`lipo -verify_arch arm64` 均通过。未签名，安装前需签名。iOS 未上机，两端均未使用真机。

## 手工验收

1. 登录「文件夹验收」库，打开 `8888-归档/03-记录/2026/202601.md`。点击 `2026`，四篇月份笔记隐藏，宽屏正文保留。点文件夹图标，月份笔记恢复。
2. 单击 `8888-归档`，整个子树收起。打开「新建 → Markdown」，默认路径为 `8888-归档/未命名.md`。取消后再点目录名，子树恢复。点击左侧箭头只切换展开状态。
3. 进入「选择」，点目录名称只切换勾选，点箭头收起时仍保留已选项。

## 交付记录

2026-12-30 `DELIVERED`。验收分支 `codex/bugfix-folder-toggle-20261230`，受测提交 `7beaf3acd4ce28714ea3dd592ced903cb5b58065`。`git diff --cached --check` 和 `git diff --check HEAD^ HEAD` 均退出 0。提交后重跑 `bash dist/check/browser.sh workspace-tree`、`node dist/check/preview.mjs`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://127.0.0.1:19182/healthz` 均退出 0。登录和四种尺寸与外观组合通过。保留验收服务、产物、分支和工作区，等待用户确认。未合入 main，未推送。

## 用户验收

2026-12-30 16:50（北京时间）`ACCEPTED`。用户回复「验收完毕」，确认本轮文件夹单击收放修复通过。受测提交 `7beaf3a`，交付记录 `606aa7f`。核对交付版本时，`git diff --exit-code 7beaf3a HEAD -- . ':(exclude)docs/**'` 和 `git diff --check main...HEAD` 均退出 0，受测代码与交付版本一致。

## 合并与清理

2026-12-30（北京时间）`MERGED`。受测提交 `7beaf3a`，交付记录 `606aa7f`，验收记录及恢复点 `f404563`。

- 16:53 在本地 `main` 执行 `git merge --ff-only codex/bugfix-folder-toggle-20261230`，从 `92f4d16` 快进至 `f404563`。`git merge-base --is-ancestor` 核对受测提交和任务分支末次提交均已合入。`git diff --check 92f4d16..main` 和 `git diff --exit-code 7beaf3a main -- . ':(exclude)docs/**'` 均退出 0。
- 合入后在原工作区执行 `./scripts/local.py status`，核对健康检查和首页与 Web 构建结果一致。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19182 node apps/web/tests/workspace-tree.mjs` 和 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，文件树浏览器回归与 121 项单测通过。
- 主工作区的 `dist/accepted/FIX-20261230-folder-toggle/` 保留 Web 和安装版前端资源、macOS 预览版、Android APK、未签名 iOS IPA、服务程序、截图和测试记录。`codesign --verify --strict --deep`、`unzip -tq` 和 `shasum -a 256 -c SHA256SUMS` 均退出 0，68 份文件通过校验。
- 16:54 在原工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。PID `87776` 退出，端口 `19182` 已无监听。验收数据和服务日志单独保存在本机私有目录 `dist/acceptance-data/FIX-20261230-folder-toggle/`，792 份文件的 SHA-256 与原文件一致，SQLite 完整性和外键检查均通过。
- 16:54:55 确认工作区干净且已合入后，`git worktree remove .worktrees/FIX-20261230-folder-toggle` 和 `git branch -d codex/bugfix-folder-toggle-20261230` 均退出 0。后续检查确认 `main` 仍包含 `f404563`，文件树实现和回归测试与验收版本一致。主工作区原有的两份设计文档校验值未变。仅合入本地，未推送。
