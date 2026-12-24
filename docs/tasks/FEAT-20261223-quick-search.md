# FEAT-20261223-quick-search · 笔记快捷搜索

| 字段 | 内容 |
| --- | --- |
| 类型与日期 | feature · 2026-12-23 |
| 影响端 | server / web / desktop / Android / iOS |
| 状态 | `DELIVERED` · 待用户验收 |
| 受测提交 | `938bfcb8568a08faddf3ed1ef801a831bdff6e17` |
| 验收 | 任务分支验收，需独立服务端 |
| 基线与已验收需求 | main · `00c09399233db90b08c80e637bd91680a74dc312` · [笔记快捷搜索设计](../笔记快捷搜索设计.md) |
| 分支 | `codex/feature-quick-search-20261223` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FEAT-20261223-quick-search` |

## 用户原始需求

> 我想添加一个中间的快捷搜索输入 类似于obsidian的ctrl p可以搜索笔记名，tag，文件内容等等，你设计一下，看看搜索优先级啥的，看看如何做。先写文档吧
>
> 验收完成，开始实现吧

## 范围与验收条件

按设计末尾八组场景验收。勾选表示已完成下述开发验证，用户验收和未实测的设备项目另列。入口为 Web 与安装版的笔记列表、正文更多菜单和工作区快捷键。复用 WorkspaceTheme 的 ConfigProvider、Ant Design Modal、Input、Button 和图标，Mantine AppShell 继续管理分栏，不改布局或迁移范围。排除命令、新建、跨库、拼音、正则和容错查询。

- [x] 七篇样例排序、同名与路径、只搜内容、组合标签精确匹配和补全、按文件去重、分批展示。
- [x] 空输入最近和加星、键盘和输入法、原列表及草稿保护、章节与正文定位、打印边界。
- [x] 权限过滤、更新与过期请求、失败重试、离线、文本及脑图。保留旧查询和已有阅读保护。
- [x] 浅深色、360 px、返回和触控、万条路径响应，区分模拟和实机结果。

## 兼容性与升级计划

以 `v1.13.0@1dbea0e` 为基线。保留服务器笔记、版本、图片引用、同步、阅读授权和原搜索协议。新增查询使用配套的服务端和网页，保留最低客户端版本及现有升级提示。先备份数据目录，先部署 API 和配套 Web，再更新安装版。复用上一版文件和索引，验证普通搜索、标签、保护与快捷查询。失败时回退程序及网页，必要时从备份恢复。发布说明列出快捷键、排序、离线和保护范围。

## 实现与交付计划

先执行 `node --test apps/web/tests/quick-search.test.mjs`、Go 聚焦测试和浏览器失败用例，再按搜索数据、交互、定位与离线接入推进。运行受影响单测和浏览器回归、`npm run build --prefix apps/web`、安装版构建、macOS 独立包及 Android 和 iOS 打包。任务目录执行 `./scripts/local.py start --port 19026`，保留独立环境与账号供验收。

## 状态与验证记录

- 2026-12-23 `PLANNED`。用户已验收独立需求文档，按基线登记。
- 2026-12-23 `IN_PROGRESS`。按用户要求启动实现，已确认 macOS ARM64 有 Android Studio 与 Xcode 27.3。
- 2026-12-24 红阶段。`node --test apps/web/tests/quick-search.test.mjs` 退出 1，缺少排序模块。`cd services/api && GOCACHE=/private/tmp/wenote-quick-search-go go test ./internal/httpapi -run '^TestQuickSearch$'` 退出 1，旧接口缺标题、版本和来源。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19026 node apps/web/tests/quick-search.mjs` 退出 1，工作区快捷键后找不到浮层。日志保存在 `dist/check/red-*.log`。
- 2026-12-24 离线红阶段。`cargo test --locked --offline --manifest-path crates/sync-core/Cargo.toml search_saved_text_without_a_server` 退出 101，带 NUL 的文件被当作文本。`npm run build:desktop --prefix apps/web && node apps/web/tests/android-entry.mjs` 退出 1，离线列表菜单缺少入口。修改后 Rust 测试和 Android 入口模拟均通过。
- 2026-12-24 首轮联调。`GOCACHE=/private/tmp/wenote-quick-search-go go test ./...`（services/api）、`node --test apps/web/tests/{quick-search,note-tags,note-find}.test.mjs`（22 项）、`cargo test --locked --offline --manifest-path crates/sync-core/Cargo.toml`、`npm run build --prefix apps/web` 均退出 0。Playwright `library-search`、`note-tags`、`note-find`、`reading-password`、`android-entry` 退出 0。Web 用例改为从周会深链启动，保证自动打开的首篇也符合样例初始条件。未保存草稿、取消切换、查找高亮、组合输入事件、延迟与离线模拟通过。首轮独立 macOS 应用、Android 和 iOS 本地打包、签名或架构校验退出 0。
- 2026-12-24 升级验证。先用改动前的任务实例建立七篇及旧索引。原服务停机后用同一 `services/api/data` 启动新版，普通搜索仍返回 7 项，快捷接口新增的内容信息返回 5 项，文件 ID 均一致，标签篇数仍为 2、1、1。首次快捷查询约 4.6 ms。已从浏览器登录该独立账号并确认搜索结果。
- 2026-12-24 浏览器回归先复现三处缺陷。用上述 `quick-search.mjs` 分别得到退出 1，正文片段到达后第二页滚回首项、Vditor 分屏未定位第二处标题、跨目录的 `财务/预算` 缺少高亮。修复后相同用例退出 0，见 `dist/check/before-scroll.log`、`red-vditor.log`、`red-path.log` 和 `ios-fix-quick.log`。
- 2026-12-24 iOS 实际键盘截图显示输入聚焦后关闭按钮移出右边界。`node apps/web/tests/ios-entry.mjs` 退出 1，组件库的样式使输入框实际字号只有 14 px。收窄选择器到输入元素，保证 16 px，保留系统缩放。重建后同一断言和模拟器 XCUITest 均退出 0，复查截图和控件边界通过。

## 实现与自审

- 工作区共享一套浮层，样式限定在 `quick-*` 内。浏览和打开分离，最近记录按窗口、账号和库隔离。列表与正文菜单沿用原有按钮，控件与焦点管理沿用主题和 Ant Design。弹窗、回收站及输入法组词期间让出快捷键。
- 无标签限制时先从可见路径找名称，停顿 150 ms 后合并符合授权和版本的标签、标题与正文。每篇取最强命中，同档依次按最近、星标、完整路径自然序。每页 20 篇，仅正文项追加同版本片段。打开前复核身份和权限，沿用草稿、解锁和查找流程。
- Web 给原库搜索增加可选的 `view=quick`。安装版在 Worker 中复用标签解析，同步缓存标题和脑图文字。本机原生扫描每批最多 64 个路径，改词或关闭时取消后续批次。读取索引跳过二进制数据，常规编辑读取保留错误提示。
- 自审覆盖新增文件、Web 与安装版调用、权限、索引、测试和生成物。修正选择项随异步结果偏移、翻页回顶、分屏标题定位、路径高亮和 iOS 聚焦裁切。复查只在选中项变化时滚动，正文片段按文件身份与版本匹配，标题定位只消费一次。保留旧搜索协议，未引入依赖。构建器临时写入的 Android 后缀、Xcode 名称引号和版本号经逐项核对后还原。`git diff --check` 和 `git diff --cached --check` 均退出 0。

## 验证结果

2026-12-24，在任务 worktree 执行。除单独说明外，表内命令退出状态均为 0。浏览器使用 Chrome 159，Web 用例指定 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19026`。测试自行创建临时账号，阅读保护另用已验证的专用账号。

| 范围 | 命令 | 观察结果 |
| --- | --- | --- |
| Web 单测 | `cd apps/web && node --test tests/*.test.mjs` | 118 项通过。初次从仓库根目录跑全套时 4 项既有测试的相对路径解析失败，改在包目录执行通过。 |
| API | `cd services/api && GOCACHE=/private/tmp/wenote-quick-search-go go test -count=1 ./...` | 全部通过。`go test -v ./internal/httpapi -run 'TestQuickSearch\|TestClientVersionGate'` 另验标签、脑图、原文片段、锁定与版本门槛。 |
| 本机 | `cargo test --locked --offline --manifest-path crates/sync-core/Cargo.toml` | 29 项通过，默认忽略 7 项需专用运行环境的测试。涵盖无服务端时的 UTF-8 文本与含 NUL 或非法 UTF-8 的文件。 |
| 工作区 | `node apps/web/tests/quick-search.mjs` | 七篇顺序、标签交集、只搜内容、回跳、键盘与输入法事件、延迟和失败重试、草稿保护、两款编辑器标题定位、折叠脑图、25 篇分批和删除过期项通过。拦住「报价」请求，关闭后切到独立库再查同一词，旧请求返回后仍为零篇，最近记录未串库。 |
| 相邻功能 | 分别执行 `node apps/web/tests/<名称>.mjs`，名称为 `library-search`、`note-tags`、`note-find`、`vditor`、`reading-password` | 中栏、标签、笔记内查找、另一款 Markdown 编辑器和阅读保护通过。 |
| 客户端入口 | `npm run build:desktop --prefix apps/web` 后分别执行 `node apps/web/tests/<名称>.mjs`，名称为 `android-entry`、`ios-entry`、`macos-local-test` | 浏览器模拟的离线列表、菜单打开、系统返回、iOS 聚焦字号及 macOS 独立服务配置通过。 |
| 布局 | `node dist/check/accept.mjs`、`node dist/check/smoke.mjs` | 1440 × 900 浅色、深色和单栏，360 × 640 深色、360 × 310 缩小视口通过。保留加星范围与原搜索词，原文与预览不同时给出提示。中栏快捷键可用，回收站不拦截打印快捷键。 |

新用例已接入日常浏览器验收。`WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0，临时实例跑通快捷搜索、跨库隔离、Android 和 iOS 入口及已有浏览器用例。既有日记系统 WebView 专用项按运行环境跳过。此命令还运行了双设备、Android 多库、账号离线恢复等 4 项默认忽略的 Rust 测试。另在一次性已验证账号执行 `cargo test --locked --offline -p wenote-sync --test reading --test mcp_cross_vault -- --ignored`，再用 `python3 tests/performance/sync.py 10000` 运行本机同步基准，均退出 0。至此 Rust 默认忽略的 7 项也已分别执行。

临时测量脚本、日志和截图仅保留在任务 worktree 的 `dist/check/`。主机为 Apple M6、macOS 27.0。

- `node dist/check/perf.mjs` 退出 0。Chrome 159.0.8154.113 在 1440 × 900 窗口，用测试路由将已加载的清单补至 1 万条路径，连续 30 次唤起和输入。末轮 P95 从按键到聚焦 52.2 ms，从输入到显示前 20 个名称 6.2 ms。前一轮分别为 84.3 和 13.6 ms。这里没有模拟一万篇全文的建索引成本。
- `node dist/check/large.mjs` 退出 0。本机 API 单次测量，1 MiB 加 118 字节文末关键词的首次查询约 5.24 ms，复查 1.20 ms，读取片段 3.77 ms。保留原文 `WeNote` 大小写与前 24 个表情字符。
- Android 模拟器离线打开已同步的七篇，首次输入到片段显示约 678 ms，含 150 ms 等待和自动化开销。结果不代表真机性能。

## 兼容性结论与发布说明

- 供发布说明使用。本版在当前库按 `Ctrl+P` 或 `⌘P` 打开快捷搜索，支持笔记名、标签、章节、正文和路径。安装版支持离线查询，按当前窗口阅读权限过滤内容，打开正文结果可继续逐处查找。
- 兼容 `v1.13.0` 保存的服务器数据，无须迁移。`note_index` 只追加可重建的元数据，旧条目首次执行快捷查询时按当前可读版本补全。文件内容、版本历史、图片引用和同步协议未变。实测沿用了上一版七篇、文件 ID、旧搜索索引及三个标签，未用生产数据演练整库备份恢复。
- 客户端版本仍为 `1.13.0`。最低版本沿用服务的 `WENOTE_MIN_CLIENT_VERSION` 或 `-min-client-version` 设置，默认留空不强制。本功能未提高门槛。启用门槛的接口测试验证了缺失、无效或过低版本返回 HTTP 426 和 `CLIENT_UPGRADE_REQUIRED`，支持的版本和健康检查可用。未安装历史客户端检查弹窗。
- 发布前做一致性备份，覆盖 API 数据目录、数据库和文件对象。先更新 API 和同版 Web，验证 `/healthz`、旧搜索、快捷搜索、阅读保护和文件 ID，再更新安装版。失败时回退 API 与 Web 到原程序，保留用户文件。如另有数据损坏，停写后从同一时间点的备份恢复并复核文件版本与引用。

## 独立服务与登录

以下命令均从任务 worktree 执行，所有相对路径以其根目录为准。验收期间保持服务可用。

| 项目 | 记录 |
| --- | --- |
| 登录 | [打开「工作」库的周会](http://127.0.0.1:19026/?vault=prkngf9n&note=file_8143cc7ca7f00076e51169385bc3a904) · 仅本机验收账号 `search@example.com`，密码随交付消息提供。Web、Android、iOS 均已登录。 |
| 服务 | `./scripts/local.py start --port 19026` · `http://127.0.0.1:19026` · PID `68409` |
| 检查 | `./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19026/healthz` 退出 0，状态为 `ok` |
| 数据和进程 | `services/api/data` · `dist/local/wenote-api` · `dist/local/server.log` · `dist/local/server.pid` |
| 停止 | 用户验收后在本 worktree 执行 `./scripts/local.py stop` |

## 客户端交付

均连接上表服务。Android 和 iOS 打包分别检查了本机已安装的 Android Studio 和 Xcode 27.3。移动端使用任务目录中的 Rust 1.100.0 和独立构建缓存，Android NDK 27.2.12479018。打包、产物校验和以下模拟器验证退出状态均为 0，未使用手机真机。

| 平台 | 从任务目录构建及校验 | 产物与入口 |
| --- | --- | --- |
| Web | `npm run build --prefix apps/web` | `apps/web/dist`，由上表实例提供，浏览器登录后可直接验收。 |
| macOS | `bash dist/check/mac.sh`，执行下述 Tauri 命令并以 `codesign --verify --deep --strict` 校验 | `open 'target/debug/bundle/macos/WeNote Quick Search.app'`。隔离数据的本地调试包，未公证。已验证构建、签名及浏览器模拟的本地入口，未操作原生桌面窗口。 |
| Android | `npm run android --prefix apps/client -- --debug`，`python3 dist/check/mobile/verify.py android` 校验 ZIP、包名、调试签名和 ARM64 | `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` · `com.wenote.desktop`。在独立测试模拟器按下方命令安装。 |
| iOS | `npm run ios --prefix apps/client`，`python3 dist/check/mobile/verify.py ios` 校验 ZIP、标识、iPhoneOS 和 ARM64 | `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` · `com.wenote.ios`。未签名，真机安装前需签名。另有可直接在 Apple Silicon 模拟器上安装的 `dist/check/WeNote-ios-simulator-arm64.zip`。 |

macOS 独立构建命令如下。

```sh
(cd apps/client && npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Quick Search","identifier":"com.wenote.desktop.localtest.quicksearch","plugins":{"wenote-local-test":{"port":19026}}}' -- --locked)
```

Android Studio 模拟器使用任务专用的 Pixel 7、Android 17、API 37 和 ARM64。在模拟器登录页切换至 `http://127.0.0.1:19026`，同步七篇后移除转发、关闭无线网络和移动数据。覆盖安装最终 APK 后，在断网状态下再次运行 `node dist/check/emuretest.mjs`。七项排序、补全、组合标签、定位到「报价」和输入时布局通过。第一次系统返回收键盘，第二次关闭面板。验后恢复网络并关闭任务模拟器。

```sh
source dist/check/avd.env
emulator -avd QuickSearch -port 5592 -no-snapshot &
adb -s emulator-5592 wait-for-device
adb -s emulator-5592 reverse tcp:19026 tcp:19026
adb -s emulator-5592 install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
adb -s emulator-5592 shell am start -W -n com.wenote.desktop/.MainActivity
```

iOS 另测 iPhone 18 Pro 模拟器、iOS 27.2。`tauri ios build --ci --target aarch64-sim` 未识别本机 SDK，退出 1。原工程直接运行 `xcodebuild` 因缺 Tauri 构建上下文退出 65。改用 `cargo build --offline --locked --manifest-path apps/client/src-tauri/Cargo.toml --lib --release --target aarch64-apple-ios-sim`，在 `dist/check/ios-project` 的工程副本中链接已编译的模拟器库，再由 `xcodebuild` 构建，原工程保持不变。XCUITest 首轮遇到控件类型和覆盖安装后的存储位置选择，补齐操作后 `bash dist/check/ios-ui/run.sh` 退出 0。已从列表打开搜索，输入 `txt` 命中 `联系人.txt` 并关闭。中文软键盘显示时两个按钮均在 402 pt 宽度内，截图为 `dist/check/ios-quick.png`。模拟器已关闭并保留，原有任务机可用下列命令启动。

```sh
sim=$(cat dist/check/ios-device)
xcrun simctl boot "$sim"
open -a Simulator --args -CurrentDeviceUDID "$sim"
# 新模拟器需要先安装，原任务模拟器可跳过安装
# xcrun simctl install "$sim" dist/check/ios-build/Build/Products/release-iphonesimulator/WeNote.app
xcrun simctl launch "$sim" com.wenote.ios
```

## 用户验收步骤

1. 使用上方链接进入「周会」，再打开「周五」。按 `⌘P` 或 `Ctrl+P`，也可从「列表更多」或正文「更多操作」进入。空输入时第一项应为「周会」。
2. 输入 `预算`，依次看到「预算、预算评审、年度预算、周会、立项、周五、联系人」。切换「只搜内容」后「立项」排首位。关闭重开，输入 `财务/预算` 可核对路径高亮。
3. 输入 `#预`，按回车补全为 `#预算 `。继续输入 `#待办 报价` 后只有「周会」，回车打开并定位「报价」。再次唤起，空输入按回车返回「周五」。
4. 在有草稿时选另一篇，取消切换应回到原选中项，按 Esc 后可继续编辑。另可按[设计中的八组场景](../笔记快捷搜索设计.md#实现后的验收)检查权限、并发、离线及分栏状态。
5. 真机中文输入法与读屏播报尚未实测。可在手机上开启 VoiceOver 或 TalkBack，检查焦点是否保留在输入框、选项是否读出名称、目录、来源和位置。中文组词时按回车应只确认组词。延迟请求恰逢切库或重新上锁的组合场景未在真机复现。

## 本轮交付

2026-12-24 `DELIVERED`。已在 `codex/feature-quick-search-20261223` 对受测提交 `938bfcb8568a08faddf3ed1ef801a831bdff6e17` 再次执行快捷搜索单测、API 快捷搜索及客户端版本门槛测试、`quick-search.mjs` 浏览器验收，均退出 0。已检查整轮差异和 `/healthz`。本记录与账本的状态更新单独提交，不改受测代码。任务分支、worktree、客户端产物和 19026 服务保留，等待用户验收实现。
