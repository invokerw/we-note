# 思维导图画布背景跟随应用外观

| 项目 | 内容 |
| --- | --- |
| 任务 / 日期 / 类型 | `FIX-20261215-mind-canvas` / 2026-12-15 / `bugfix` |
| 状态 / 验收 | `MERGED` / 任务分支验收通过，已合入本地 `main` |
| 基线 | `main` 的 `2c7ebda6620b8dd133e521ee59da7a1e029690ba` |
| 任务分支 | `codex/bugfix-mind-canvas-20261215` |
| worktree | `/Users/weifei/.codex/worktrees/mind-canvas-20261215/we-note` |
| 影响端 | Web、桌面、Android、iOS 共用的思维导图。无服务端改动，使用任务工作区的独立实例验收。 |

## 原始需求与范围

> 思维导图的主题也是这样。底色问题修复下
>
> 继续修复
>
> 测试安卓与ios，注意使用ci打包apk然后对包进行测试

打开一篇 `.mind.json`，进入「主题」，试用莓果或青绿。原有六套内置主题会同步改变整张图和缩略图的底色，使画布与工具栏、笔记工作区脱节。用户希望延续 Markdown 正文样式的背景规则。默认画布跟随 WeNote 外观，主题改变节点和分支。保留导图已有的手选纯色能力及节点、连线等自定义属性。不调整其他编辑器、导图布局或服务器数据结构。

沿用 `WorkspaceShell` 的 Ant Design `ConfigProvider`、`Segmented`、`ColorPicker`、`Button`，以及现有 Mantine `AppShell`。控件与画布使用工作区外观变量，继续沿用现有布局迁移计划。[导图设计](../思维导图主题设置设计.md)

## 验收条件

- [x] 明暗外观下，六款内置主题的默认画布和主题卡片均使用应用底色。试用、取消、应用、保存和重开时保持一致。主题仍区分节点和连线配色。
- [x] 编辑与只读预览即时跟随应用切色，旧文件能正常显示。预览或切色不写入文件，不丢失选区、草稿和自定义节点样式。
- [x] 在「主题 → 背景」明确默认行为，手选纯色跨主题和明暗切换保留。重置后恢复应用底色。检查窄屏和客户端入口。
- [x] 从受测客户端源码运行仓库测试包工作流的打包与校验步骤，核对工件、包名、签名及架构，安装 Android APK 和 iOS 模拟器应用。本轮使用本地 Actions 兼容运行器，未在 GitHub 托管环境执行。
- [x] 在两端的已安装应用登录隔离实例，实测内置主题和明暗切换、手选纯色、重置及保存重开，记录设备、证据和未覆盖范围。
- [x] 验收中发现 iPhone 上重置后控件已更新，画布仍留在旧背景。覆盖手选色、正文对比度、重置即时生效以及撤销和重开。区分应用切色与系统切色，按实际观察分别记录。
- [x] iPhone 触摸导图工具栏时，首次点按撤销应直接恢复重置前的底色及保存状态，桌面鼠标悬停仍显示提示。

## 兼容与发布

以 `v1.9.1`（`468b672`）为上一个正式版本。保持服务端数据、文件 ID、附件及历史引用和 `.mind.json` 协议，既有 `meta.wenoteAppearance.background` 手选值保留。最低客户端版本与低版本提示维持原状。无需迁移。发布前保留原静态资源和安装包，更新 Web 和客户端后用旧文件检查背景切换与重开。失败时恢复原前端和客户端包，文件仍可从历史恢复。发布说明记录思维导图主题不再改动默认画布底色。

## 开发与验证记录

- 2026-12-15 `PLANNED`。从 `main` 创建并关联独立工作区，`git status -sb` 确认初始工作区干净。保留 Vditor 的独立验收环境。
- 2026-12-15 `IN_PROGRESS`。计划在本机 `18966` 端口运行隔离站点。先运行导图单测与 `apps/web/tests/theme.mjs` 检查旧行为，再实现修复，复跑编辑器和客户端相关回归，检查构建、截图和完整差异。在本分支交付独立验收网页及 macOS 验收包。
- `./scripts/local.py start --port 18966`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18966/healthz` 退出 0。基线由独立工作区构建，服务 PID `33593`。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 退出 0。首次在 `apps/client/src-tauri` 单独执行 `cargo build --locked --lib` 退出 101，原因为新工作区尚未生成 `apps/client/dist`，改为先构建桌面资源再复核。
- 红阶段。在 `apps/web` 执行 `node --check tests/theme.mjs` 退出 0。`node --test tests/mind-appearance.test.mjs` 退出 1，主题的文件基础色含 `#f6f6f6`。`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs` 退出 1，经典导图实际画布为 `rgb(246, 246, 246)`，同一界面的工具栏为 `rgb(255, 255, 255)`。测试还覆盖有旧底色的青绿导图、手选白底的旧夜色、主题试用和重置后重开。
- 绿阶段。删除六组主题中写死的画布底色，在运行时用 `var(--paper)` 统一画布与缩略图。用户应用主题时，文件保存通用浅色基础值 `#ffffff` 供外部阅读器使用。界面从 `meta.wenoteAppearance.background` 读取用户指定的纯色，背景页以「随应用外观」提示默认值。在 `apps/web` 执行 `node --test tests/mind-appearance.test.mjs`、`npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs` 均退出 0，导图单测 6 项通过。
- 自审时检查了编辑器、回收站、打印弹窗的挂载位置及主题预览、历史栈和文件保存路径。打印弹窗挂在工作区之外，因此单独让包含导图的预览纸张继承相同的底色。旧文件在渲染期间叠加配色，无需改动原始数据、主题识别、选区恢复或历史栈。额外补测一键搭配、切换系统外观后保留手选背景及打印纸张底色。首次加测一键搭配时 `node tests/theme.mjs` 退出 1，按钮的辅助名称中含图标。用按钮角色及名称文本匹配后复跑退出 0。
- 在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`，86 项通过，退出 0。设 `WENOTE_TEST_ORIGIN=http://localhost:18966`，以 `node tests/<名称>.mjs` 分别运行 `note-find`、`phase4`、`phase2`、`personal-settings`、`trash`，均退出 0。
- `node tests/reading-password.mjs` 未提供测试账号、使用未验证邮箱时各退出 1。参考服务端测试，仅在本工作区的测试数据库为新建的临时账号设置 `email_verified_at=created_at`，传入 `WENOTE_TEST_EMAIL`、`WENOTE_TEST_PASSWORD` 后重跑退出 0，覆盖手机上锁后关闭导图设置。演示账号与该账号分开。
- 在 `apps/client` 运行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Mind Canvas","identifier":"com.wenote.desktop.localtest.mindcanvas","plugins":{"wenote-local-test":{"port":18966}}}' -- --locked`，再运行 `codesign --verify --deep --strict '../../target/debug/bundle/macos/WeNote Mind Canvas.app'`，到 `src-tauri` 复跑 `cargo build --locked --lib`，均退出 0。前端构建有现存的大文件提示。macOS 为本机临时签名调试包，未公证。
- 在 `apps/web` 执行 `node tests/<名称>.mjs`，`android-entry`、`ios-entry`、`native-editors`、`macos-local-test`、`client-mcp`、`desktop-close`、`desktop-storage` 均退出 0。使用 Chrome 驱动已构建的客户端资源，覆盖移动入口、导图离线修改与重开、同步及桌面本地账号隔离。未进行手机真机测试。
- 在 `apps/web` 两次执行 `node --input-type=module < /private/tmp/we-mind-20261215/demo.mjs`，退出 0。Chrome 从登录页进入带旧青绿底色的示例。检查桌面及 390 × 844 视口，画布、工具栏与六张卡片的实测背景在浅色下均为 `#ffffff`，深色下均为 `#111720`。切色及取消试用后服务端内容与原字节相同。人工复核了 `dist/local/mind-light.png`、`mind-dark.png`、`mind-background.png` 和 `mind-phone.png`。
- 复查实现、测试、设计说明、账本与本记录。`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/plugins/mindFile.ts` 及 `git diff --exit-code 2c7ebda -- apps/web/src/plugins/mindAppearanceView.ts apps/web/src/plugins/MindCanvas.tsx apps/web/package.json` 均退出 0。未引入新依赖，保留外部导入的自定义主题原有行为。`./scripts/local.py status` 及 `curl --noproxy '*' -fsS` 分别访问 `localhost:18966/healthz` 和 `127.0.0.1:18966/healthz` 均退出 0。

## 首轮交付记录

2026-12-15 `DELIVERED`。受测提交 `737c28d9cab4467aea169e7a4d0673062d7cf0cc`。`git diff --cached --check`、`git diff --check 2c7ebda..HEAD`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18966/healthz` 退出 0。该提交在 `apps/web` 复跑 `node --test tests/mind-appearance.test.mjs` 和 `WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs`，均退出 0。任务分支保留供验收，未合入 `main`。

## 验收环境和步骤

- [海岛骑行.mind.json](http://localhost:18966/?vault=pvmmekqg&note=file_76c25b9aeaf4f061714d2b28ca2619b2) 可用本地演示账号 `mind@example.invalid` 登录，密码单独随交付提供。示例内保留旧版青绿底色，直接打开即可观察修复效果。
- 独立实例 `http://localhost:18966`，PID `33593`，数据在 `services/api/data/`，日志在 `dist/local/server.log`。通过验收后在本任务工作区运行 `./scripts/local.py stop`。验收期间保持运行。
- macOS 从本工作区运行 `open 'target/debug/bundle/macos/WeNote Mind Canvas.app'`。本地测试包连接 `http://127.0.0.1:18966`，使用独立的应用标识和目录。

1. 点击导图工具栏的「主题」，依次试用莓果、暖阳和一键搭配。观察节点和连线变化，画布、主题卡片与工作区底色保持一致。取消后维持已保存状态。
2. 在「个人设置 → 外观」切换浅色与深色，检查导图和预览卡。右键文件选择「导出为PDF」，检查预览纸张与画布的底色。
3. 在「主题 → 背景」设置纯色。换主题应保留该色。点击「画布背景」旁的重置按钮，确认显示「随应用外观」，保存并重新打开后仍跟随应用。

## 移动端补充验收

2026-12-15 `CHANGES_REQUESTED`。用户要求在 Android 和 iOS 上测试，并指定用 CI 打包 APK 后对安装包进行测试。在原工作区以 `737c28d` 的客户端为准，沿用端口 `18966`。计划用仓库的 `android-test-packages.yml` 和 `ios-test-packages.yml`，通过 ADB 与 Xcode Simulator 安装并实际操作。单独保留服务数据、设备截图和构建产物。此前浏览器的窄屏检查按原范围记录。

### 首次装包和问题复现

- 2026-12-15 `IN_PROGRESS`。`gh workflow list`、`gh repo view`、`git ls-remote` 退出 0。上游为公开仓库，远端 `main` 比本地缺少已合并的 Mermaid 变更。自动审批因未取得公开未发布内容的许可，拒绝了向新测试分支推送 26 个构建所需文件。未推送。改用本机的 GitHub Actions 兼容运行器 `act 0.2.99`，不上传源码或产物。对 `git archive 737c28d` 执行仓库 Android 和 iOS 测试包工作流中的原打包、签名和架构检查命令。作业在本机运行，只取 ARM64，使用本机工具和本地工件目录代替云端检出、工具准备及上传。端口 `18966`，模拟器各有独立测试库。
- 任务目录 `dist/local/mobile` 内用 `adb install`、`xcrun simctl install` 各安装归档的 1.7.1 CI 对照包。`node android.mjs before` 退出 0，`bash ios-ui/run.sh Before1` 未匹配 WebKit 的服务器控件，改按辅助标签后 `Before2` 退出 0。取样旧版浅色青绿画布底色，两平台均为 `#f2faf8`。`shasum` 校验本地运行器、Rust 安装器及 SDK 文件通过。运行 `bash run-package.sh ios` 初次相对目录未映射、第二次 Xcode 找不到临时 rustup 的默认工具链，均退出 1。改用受测源码绝对路径并将实际编译器放在 PATH 首位后退出 0。`bash android-build.sh` 退出 0。`codesign --verify --strict`、`apksigner verify` 和设备内外 SHA-256 检查通过。首轮 APK 摘要 `91121ffd…68bea63`，iOS 可执行文件 `843a4c47…807a99b`。
- `ANDROID_SERIAL=emulator-5576 node android.mjs installed` 首轮测试环境没有触控选项，第二轮 WebView 调试连接下的媒体查询未切换，均退出 1。改用应用内「外观」后退出 0。六款主题、重置、撤销、保存及强制结束后重启通过。`node verify-data.mjs android verify` 退出 0。在关闭调试连接后通过 `adb shell cmd uimode night yes` 和 `adb exec-out screencap -p` 确认前台与冷启动都正确进入 `#111720`。
- iOS 使用 iPhone 17 模拟器和 XCUITest 驱动已装包。`bash ios-ui/run.sh Test1 testCanvas` 退出 1，旧版升级后需按界面提示重新选择测试库目录。`Test2` 执行到背景页时测试框架匹配了无法点击的无障碍父层，退出 1。点击屏幕所见位置后，`bash ios-ui/run.sh Test3 testManual`、`node verify-data.mjs ios verify` 退出 0。核对原始截图发现「随应用外观」已经出现，画布仍为 `#ffecb3`，重开才变为 `#111720`。应用内手动切色正确，模拟器系统切色也需单独检查。追加原生像素回归后修复并重新构建。

### 移动端重置的回归测试

- 红阶段。`dist/local/mobile` 中 `node check-canvas.cjs ios` 与 `node ../../../apps/web/tests/mind-mobile-canvas.mjs ios-manual-dark.png ios-custom-sun.png ios-manual-reset.png ios-manual-undo.png ios-reopened.png` 都退出 1。首次重置与撤销后的六个空白点均是 `#ffecb3`，预期重置后回到 `#111720`。`PLAYWRIGHT_BROWSERS_PATH="$PWD/tools/browsers" node probe.mjs` 退出 0，桌面 WebKit 触屏仿真没有复现，需用安装包复验。`bash ios-ui/run.sh Settings1 testSystemPage` 退出 0，`Settings2 testSystemActual` 退出 1，`Settings3 testSystemActual` 截图取样退出 0。模拟器 `simctl ui` 返回深色时，系统「设置 → 外观」自身仍勾选浅色。继续在新模拟器上独立检查。

- 第一次修订。在 Mind Elixir 应用主题变量前移除上次手选背景和文字的行内覆盖值。`npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs`（增加文字颜色断言）、`node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，86 项单测通过。与上轮相同的 macOS 构建和验签命令、`ios-entry`、`android-entry`、`native-editors`、`desktop-close`、`note-find` 均退出 0。
- `bash run-package.sh ios`、`bash run-package.sh android`、`bash install-ios.sh`、`bash install-android.sh` 都退出 0。Android API 37 测试设备 `emulator-5578` 上 `ANDROID_SERIAL=emulator-5578 node android.mjs final`、`node verify-data.mjs android verify` 和 `node ../../../apps/web/tests/mind-mobile-canvas.mjs android-final-{dark,custom,reset,undo,relaunch}.png` 退出 0。发现增量打包产生约 185 MiB 空余空间，保留中间产物并从干净的 Gradle 输出目录重跑，退出 0，包内 927 个文件的 CRC 全部一致。后续使用干净输出。
- iPhone 17 新模拟器上 `bash ios-ui/run.sh Test4 testManual`、`node verify-data.mjs ios verify` 退出 0。六款主题、重置、重开均正常，切换系统外观时系统设置和 WeNote 均切色。原始截图回归现在在「撤销」断言退出 1。`Test5 testUndo`、`Test6 testSingleTap`、`Test7 testSingleTap` 三次诊断退出 0。每次从单次重置开始，首次点击撤销仅打开「撤销」提示，按钮仍可用且文档待保存。第二次明确点击按钮后才恢复手选色与已保存状态。采用笔记内查找工具栏现有的悬停能力判定方式，回归覆盖单次触摸及鼠标悬停。
- 红阶段。在 `apps/web` 用 `WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs` 模拟触屏上的兼容鼠标事件，退出 1。点击前已有「撤销」工具提示，符合安装包复现现象。

### 装包复验

- `bash run-package.sh android`、`bash run-package.sh ios` 各退出 0。两个本地 Actions 作业都通过打包、签名、包名及架构校验。`bash install-android.sh`、`bash install-ios.sh ios-tested` 退出 0。`bash test-android.sh` 退出 0。`bash test-ios.sh Test8` 退出 1，恢复上次文档后找不到列表。调整测试脚本，允许从已恢复的文档返回列表。`bash test-ios.sh Test9` 退出 0。两端保存结果和首轮六点截图断言通过。iOS 日志中仅一次「撤销」点按，恢复 `#ffecb3`，重置画布和重开均显示 `#111720`。模拟器系统浅深切换也通过。
- 复查 Android 原图发现软件渲染时工具栏下方有异常色块，追加工具栏下方的空白区取样。`node android-layers.mjs custom` 在任务模拟器上检查 WebView 及 `adb exec-out screencap -p`，前者无色块，后者存在。`-gpu host` 重启同一 AVD 后，设备内 APK SHA-256 不变，同一图的色块消失。保留 SwiftShader 截图作对照，再以宿主机 GPU 全量复测。

- 九点复核。`node ../../../apps/web/tests/mind-mobile-canvas.mjs android-tested-{dark,custom,reset,undo,relaunch}.png` 对软件渲染原图退出 1，检测到顶部异常。`node host-fixture.mjs` 为同一隔离账号创建新样本，`bash test-android.sh` 在同一个模拟器的宿主机 GPU 上退出 0。关闭 WebView 调试连接，`adb shell cmd uimode night yes` 切色、强制结束后冷启动并打开文件，原生截图均为深色。复查 `android-tested-custom.png`、`android-tested-undo.png` 和 `android-tested-cold-open.png`，未见遮挡。iOS 在相同九点检查下也退出 0。软件渲染对照保留在 `dist/local/mobile/second/software`。未修改产品的 GPU 选择或系统外观设置。
- 本轮最终 Web 构建、`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs`、`node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，86 项单测全部通过。触屏撤销不再弹出提示，桌面鼠标悬停仍有提示。沿用首轮 macOS 构建、验签命令和 `ios-entry`、`android-entry`、`native-editors`、`desktop-close`、`note-find` 验收命令，均退出 0。`node --input-type=module < /private/tmp/we-mind-20261215/demo.mjs` 验证演示账号可登录，链接可直达，桌面和手机布局的卡片、工具栏和画布颜色一致，取消试用后原文件字节不变，退出 0。
- 自审。逐项检查开发账本、任务文档、导图主题、历史恢复、工具栏和测试差异。在 `apps/web` 以 `node --check` 验证两份测试脚本，`git diff --check 2c7ebda`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/plugins/mindFile.ts`、`git diff --exit-code 2c7ebda -- apps/web/package.json apps/web/package-lock.json apps/client .github/workflows` 全部退出 0。通过 `git ls-files` 分别对照两个打包目录中的 216 个构建输入，客户端和 Web 源码、配置、锁文件及对应工作流无偏差。未更改服务端、最低版本、同步协议或发布流程。保留前述升级和回滚路径。

### 安装包及复核入口

下面的路径相对任务工作区 `dist/local/mobile/`。产物、模拟器与测试脚本仅供本轮本地验收，未提交模拟器、个人环境配置、登录信息或构建包。实际受测的是 1.9.1 ARM64 客户端。Android 为独立包名的 debug APK，iOS 为 iPhone 模拟器应用。未覆盖 x86_64、实体手机、生产签名及商店分发。

| 平台 | 本地工件与安装方式 | 核验结果 |
| --- | --- | --- |
| Android 17 API 37 | `job-android/WeNote-android-arm64-v8a-debug.apk`，`adb -s emulator-5578 install -r job-android/WeNote-android-arm64-v8a-debug.apk` | `com.wenote.desktop.acceptance`，APK 和已安装的 `base.apk` 的 SHA-256 同为 `8dabaa55fad4f644d24745275d61b741a318a366ef57983dc85de38f4f839fa2` |
| iPhone 17，iOS 27.2 | `job-ios/WeNote-ios-simulator-arm64.zip`，`ditto -x -k job-ios/WeNote-ios-simulator-arm64.zip ios-tested` 后 `xcrun simctl install "$(cat ios-device)" ios-tested/WeNote.app` | `com.wenote.ios`，ZIP 的 SHA-256 为 `604148bbf6b9cade7735d2bf612a20be78f636e0e135d703564d6022e0618882`，已安装的可执行文件与解压结果均为 `321393ba1c87188b231f7b7e5776b01d22cc86a88a4cb465875bbb6affabd07e` |

- 连接隔离服务 `http://127.0.0.1:18966`。Android 已执行 `adb -s emulator-5578 reverse tcp:18966 tcp:18966`。Android 打开「海岛散步」和「手选纯色」，iOS 打开「海岛漫游」和「自选底色」。两端均检查六款主题、试用取消、应用、深浅切换、手选色、重置、一次撤销、再次重置、保存和重开。通过独立测试库读回莓果与暖阳预设、两个子节点、基础色和已清除的手选背景。
- 在相同深色外观下关闭导图设置，使用仅含一排节点的测试导图，依次截取默认、手选纯色、重置、撤销和再次重置保存重开后的原始 PNG。在 `dist/local/mobile` 执行 `node ../../../apps/web/tests/mind-mobile-canvas.mjs android-tested-{dark,custom,reset,undo,relaunch}.png` 或 `node ../../../apps/web/tests/mind-mobile-canvas.mjs ios-manual-dark.png ios-custom-sun.png ios-manual-reset.png ios-manual-undo.png ios-reopened.png`。脚本用浏览器离线解码原始手机截图，对照每张图上方、中部及下方共九处空白点，测试不访问外部网站。

### 移动端交付记录

2026-12-15 `DELIVERED`。受测提交 `9f8aba1c877136f75f223c3cc325c40f861036b8`，保留原任务分支 `codex/bugfix-mind-canvas-20261215`、工作区、两端模拟器与独立服务供验收，未合入 `main`。本地兼容运行器复用了仓库的构建和验证命令，未向公开仓库传送未发布的源码。与托管作业的差异包括 macOS 本地主机、预装的 Node 26 与 JDK 25、源码归档和本地工件目录，仅执行 ARM64。

- 在该提交复跑 `git diff --check 2c7ebda..HEAD`、`node --test tests/mind-appearance.test.mjs`、`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs`、上面的两端九点截图检查、`node verify-data.mjs android-tested verify` 和 `node verify-data.mjs ios-tested verify`，均退出 0。最终 Android 样本为「海岛散步」及「手选纯色」，iOS 样本为「海岛漫游」及「自选底色」。两端普通画布浅色为 `#ffffff`，深色为 `#111720`，自选色与单次撤销后均为 `#ffecb3`。
- `adb shell sha256sum` 与本地 `shasum -a 256` 结果一致。`codesign --verify --strict`、`cmp` 核对安装后的 iOS 可执行文件退出 0。`dist/local/mobile/WeNote-mobile-screenshots.zip` 已校验，含两端 25 张原始截图，保留 `android-package.log`、`ios-package.log`、`android-tested.log` 和 `ios-ui/Test9.xcresult` 供复核。
- `./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18966/healthz`、`git status -sb` 退出 0。验收入口、账号和独立服务信息见上文。手机测试覆盖本次思维导图底色及相关操作，未做全应用真机验收。

## 验收与合入

2026-12-15 22:01（北京时间）`ACCEPTED`。用户确认「验收完成」。本轮验收对应思维导图画布底色与移动端修复，受测提交为 `9f8aba1`，交付记录为 `b878e3f`。`git status -sb` 确认任务工作区干净。`git merge-base --is-ancestor main HEAD`、`git diff --exit-code 9f8aba1..HEAD -- . ':(exclude)docs'` 和 `git diff --check 2c7ebda..HEAD` 均退出 0。交付后仅更新了文档。在 `apps/web` 复跑 `node --test tests/mind-appearance.test.mjs` 退出 0，6 项全部通过。

2026-12-15 22:04（北京时间）`MERGED`。在主工作区执行 `git merge --ff-only codex/bugfix-mind-canvas-20261215` 退出 0，本地 `main` 从 `2c7ebda` 快进至 `111149f`。`git merge-base --is-ancestor` 确认受测提交 `9f8aba1`、交付记录 `b878e3f` 和任务分支均已合入。`git diff --exit-code 9f8aba1 main -- . ':(exclude)docs'` 与 `git diff --check 2c7ebda..main` 均退出 0。未推送远端。

[本机验收归档](../../dist/accepted/FIX-20261215-mind-canvas/) 保留了 [Android ARM64 调试包](../../dist/accepted/FIX-20261215-mind-canvas/WeNote-android-arm64-v8a-debug.apk)、[iOS ARM64 模拟器包](../../dist/accepted/FIX-20261215-mind-canvas/WeNote-ios-simulator-arm64.zip)、[25 张移动端原始截图](../../dist/accepted/FIX-20261215-mind-canvas/WeNote-mobile-screenshots.zip)和校验清单。文件比对、压缩包完整性检查和 `shasum -a 256 -c SHA256SUMS` 均通过，安装包与受测版本的哈希一致。归档中另存网页与客户端资源、macOS 调试包、测试证据、服务程序和停服后的隔离验收数据。`codesign --verify --deep --strict` 与 SQLite `PRAGMA quick_check` 均通过。归档仅存于本机受限目录，未纳入 Git。

在原工作区执行 `./scripts/local.py stop` 退出 0，核实 `18966` 端口已释放。按名称、工作区路径和设备 ID 核对后，关闭了 3 个 Android 模拟器，移除了 2 个专用 iOS 模拟器。确认原工作区干净后，`git worktree remove` 和 `git branch -d` 均退出 0，复查任务目录与分支均已移除。Vditor 的独立验收工作区保持原状。
