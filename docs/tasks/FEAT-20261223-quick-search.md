# FEAT-20261223-quick-search · 笔记快捷搜索

| 字段 | 内容 |
| --- | --- |
| 类型与日期 | feature · 2026-12-23 |
| 影响端 | server / web / desktop / Android / iOS |
| 状态 | `MERGED` · 已验收并合入本地 `main`，验收环境已清理 |
| 受测提交 | `0838aa53a677f9c2e7a037502a59860c26534b79` |
| 验收 | 任务分支验收，需独立服务端 |
| 基线与已验收需求 | main · `00c09399233db90b08c80e637bd91680a74dc312` · [笔记快捷搜索设计](../笔记快捷搜索设计.md) |
| 分支 | `codex/feature-quick-search-20261223` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FEAT-20261223-quick-search` |

## 用户原始需求

> 我想添加一个中间的快捷搜索输入 类似于obsidian的ctrl p可以搜索笔记名，tag，文件内容等等，你设计一下，看看搜索优先级啥的，看看如何做。先写文档吧
>
> 验收完成，开始实现吧

## 范围与验收条件

按设计末尾场景验收。勾选表示已完成下述开发验证，用户验收和未实测的设备项目另列。入口为 Web 与安装版的笔记列表、正文更多菜单、手机下拉手势和工作区快捷键。复用 WorkspaceTheme 的 ConfigProvider、Ant Design Modal、Input、Button 和图标，Mantine AppShell 继续管理分栏，不改布局或迁移范围。排除命令、新建、跨库、拼音、正则和容错查询。

- [x] 七篇样例排序、同名与路径、只搜内容、组合标签精确匹配和补全、按文件去重、分批展示。
- [x] 空输入最近和加星、键盘和输入法、原列表及草稿保护、章节与正文定位、打印边界。
- [x] 权限过滤、更新与过期请求、失败重试、离线、文本及脑图。保留旧查询和已有阅读保护。
- [x] 浅深色、360 px、返回和触控、万条路径响应，区分模拟和实机结果。

### 2026-12-24 补充需求与验收条件

> 做成下拉搜索怎么样
>
> 好，开始做吧

- [x] 手机 Web、Android 和 iOS 在笔记列表或文件夹列表顶部单指下拉，逐渐显示搜索图标和「下拉搜索」。达到 60 CSS px 时改为「松开搜索」，支持触觉反馈的设备轻振一次。松手只打开一次现有快捷搜索并聚焦输入框，软键盘可用。
- [x] 正文仅从顶部标题栏下拉生效。列表未到顶、普通滚动、横滑、短拉、拉回、系统取消、多指、批量选择、弹窗、回收站、编辑区及脑图画布不触发。保留 iOS 双指多选、原有菜单和电脑快捷键。
- [x] 关闭后原位置、目录、筛选和草稿不变。文件夹内搜索整个当前库。浅深色、窄屏、触屏和键盘回归通过，区分模拟器与真机验证。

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

- 供发布说明使用。本版在当前库按 `Ctrl+P` 或 `⌘P` 打开快捷搜索，支持笔记名、标签、章节、正文和路径。手机可下拉列表顶部或正文标题栏，松手即可输入。安装版支持离线查询，按当前窗口阅读权限过滤内容，打开正文结果可继续逐处查找。
- 兼容 `v1.13.0` 保存的服务器数据，无须迁移。`note_index` 只追加可重建的元数据，旧条目首次执行快捷查询时按当前可读版本补全。文件内容、版本历史、图片引用和同步协议未变。实测沿用了上一版七篇、文件 ID、旧搜索索引及三个标签，未用生产数据演练整库备份恢复。
- 客户端版本仍为 `1.13.0`。最低版本沿用服务的 `WENOTE_MIN_CLIENT_VERSION` 或 `-min-client-version` 设置，默认留空不强制。本功能未提高门槛。启用门槛的接口测试验证了缺失、无效或过低版本返回 HTTP 426 和 `CLIENT_UPGRADE_REQUIRED`，支持的版本和健康检查可用。未安装历史客户端检查弹窗。
- 发布前做一致性备份，覆盖 API 数据目录、数据库和文件对象。先更新 API 和同版 Web，验证 `/healthz`、旧搜索、快捷搜索、阅读保护和文件 ID，再更新安装版。失败时回退 API 与 Web 到原程序，保留用户文件。如另有数据损坏，停写后从同一时间点的备份恢复并复核文件版本与引用。

## 独立服务与登录

以下为验收期间的记录，相对路径以原任务 worktree 为准。服务已停止，原登录链接和任务目录已失效。留存产物见文末的[合并与归档](#合并与归档)。

| 项目 | 记录 |
| --- | --- |
| 登录 | [打开「工作」库列表](http://127.0.0.1:19026/?vault=prkngf9n) · [打开「工作」库的周会](http://127.0.0.1:19026/?vault=prkngf9n&note=file_8143cc7ca7f00076e51169385bc3a904) · 仅本机验收账号 `search@example.com`，密码随交付消息提供。Web、Android、iOS 均已登录。 |
| 服务 | `./scripts/local.py start --port 19026` · `http://127.0.0.1:19026` · PID `5028` |
| 检查 | `./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19026/healthz` 退出 0，状态为 `ok` |
| 数据和进程 | `services/api/data` · `dist/local/wenote-api` · `dist/local/server.log` · `dist/local/server.pid` |
| 停止 | 验收后已在原任务 worktree 执行 `./scripts/local.py stop` |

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

iOS 另测 iPhone 18 Pro 模拟器、iOS 27.2。`tauri ios build --ci --target aarch64-sim` 未识别本机 SDK，退出 1。原工程直接运行 `xcodebuild` 因缺 Tauri 构建上下文退出 65。改用 `cargo build --offline --locked --manifest-path apps/client/src-tauri/Cargo.toml --lib --release --target aarch64-apple-ios-sim`，在 `dist/check/ios-project` 的工程副本中链接已编译的模拟器库，再由 `xcodebuild` 构建，原工程保持不变。XCUITest 首轮遇到控件类型和覆盖安装后的存储位置选择，补齐操作后 `bash dist/check/ios-ui/run.sh` 退出 0。已从列表打开搜索，输入 `txt` 命中 `联系人.txt` 并关闭。中文软键盘显示时两个按钮均在 402 pt 宽度内，截图为 `dist/check/ios-quick.png`。本轮下拉截图见下方记录。模拟器已关闭并保留，原有任务机可用下列命令启动。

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
4. 在有草稿时选另一篇，取消切换应回到原选中项，按 Esc 后可继续编辑。另可按[设计中的验收场景](../笔记快捷搜索设计.md#实现后的验收)检查权限、并发、离线及分栏状态。
5. 在手机或浏览器触摸模式中返回笔记列表。列表停在顶部时短拉应收起，拉到「松开搜索」再松手应直接输入。进入「会议」文件夹，筛选「周会」后下拉搜索「预算」，仍能找到「财务」下的笔记。关闭后目录和筛选应保持。
6. 在正文页下拉标题文字打开搜索。关闭时检查草稿与光标。拖动正文或脑图、从列表中段滑回顶部、长按选择、双指拖选、打开弹窗或进入回收站时均不应唤起搜索。点按标题仍可查看完整文件名。
7. 真机振感、中文输入法组词与读屏播报尚未实测。可在手机上开启 VoiceOver 或 TalkBack，检查焦点是否保留在输入框、选项是否读出名称、目录、来源和位置。中文组词时按回车应只确认组词。延迟请求恰逢切库或重新上锁的组合场景未在真机复现。

## 首轮交付

2026-12-24 `DELIVERED`。已在 `codex/feature-quick-search-20261223` 对受测提交 `938bfcb8568a08faddf3ed1ef801a831bdff6e17` 再次执行快捷搜索单测、API 快捷搜索及客户端版本门槛测试、`quick-search.mjs` 浏览器验收，均退出 0。已检查整轮差异和 `/healthz`。本记录与账本的状态更新单独提交，不改受测代码。任务分支、worktree、客户端产物和 19026 服务保留，等待用户验收实现。

## 第二轮 · 移动端下拉搜索

- 2026-12-24 `CHANGES_REQUESTED`。用户确认增加单指下拉入口，保留原有菜单，不新增常驻按钮。沿用 `QuickSearch`、Ant Design 搜索图标及 `WorkspaceTheme`，原 Mantine 分栏保持不变。快捷搜索范围、API、索引、最低客户端版本和原有升级回滚方案均不变。
- 2026-12-24 `IN_PROGRESS`。开始返工时原分支已包含当时 `main` 的全部提交。计划先用 Playwright 触摸事件复现入口缺失，再实现手势和触觉反馈，重测 Web 与安装版、重建验收环境。已确认 macOS、Android Studio、Xcode 27.3 以及独立服务 `19026` 可用。
- 红阶段。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19026 node apps/web/tests/quick-search.mjs` 退出 1。桌面流程完成后，Chrome 触屏模式从列表顶部向下拖 32 px，等候「下拉搜索」4 秒超时。旧版没有手势入口。
- 原生入口红阶段。`node apps/web/tests/ios-entry.mjs` 对首版安装包的 Web 资源退出 1，单次下拉跨过阈值两次，原生轻触调用实际 0、期望 1。测试用桥接替身计数，设备是否实际振动须由真机确认。
- 聚焦和打断回归。`npm run build --prefix apps/web` 退出 0。初版触屏用例退出 1，定位到同屏保留的两个提示节点及弹窗首帧聚焦关闭按钮。限定可见节点，并在 `touchend` 内同步挂载弹窗、聚焦输入框后，`node dist/check/pull-only.mjs` 退出 0。追加外接键盘打断用例后该命令再次退出 1，按快捷键时「松开搜索」一直留在遮罩下。手势绑定随搜索状态更新时一并清空进度。
- Android 冷启动回归。`node dist/check/pull-android.mjs` 退出 1。首次打开应用后不点击就下拉，输入框已获得网页焦点，但系统 `mServedView` 仍指向 `DecorView`、`mInputShown=false`。单独以 ADB 滑动复现。新增 `ANDROID_SERIAL=emulator-5592 python3 tests/e2e/android-pull-search.py`，对首次打包的 APK 退出 1，精确失败于首次下拉未显示软键盘。使用已登录且停在列表的专用测试模拟器，脚本会重启该应用。

### 第二轮实现与自审

- 仅在手机布局的笔记列表、文件夹列表和笔记标题栏挂载触摸监听。进度更新限于提示组件，首个有效方向向下才接管滑动。移出阈值或系统取消即收回，第二指落在标题栏或列表之外也会取消。进入多选时移除该入口，沿用原有 iOS 双指选择。快捷键和下拉共用弹窗保护条件、搜索范围及关闭恢复逻辑。没有新增配置、数据迁移或网络请求类型。
- 复核了短拉、回拉、系统中断、键盘抢先打开、跨目录查询、回收站、脑图拖拽、弹窗、双指选中两项、正文和编辑中的草稿与焦点。最初连续合成两次手势只相隔约 5 ms，Chrome 还在执行前一次滚动，第二次移动不可取消。回归脚本等待两个渲染帧，保留产品对浏览器滚动的避让。`node dist/check/pull-only.mjs` 连续 5 次退出 0。追加草稿、目录筛选、回收站和脑图用例后，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19026 node apps/web/tests/quick-search.mjs` 退出 0。
- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`cd apps/web && node --test tests/*.test.mjs`（118 项）、`cd services/api && GOCACHE=/private/tmp/wenote-quick-search-go go test -count=1 ./...` 和 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。浏览器综合入口按既有配置跳过系统 WebView 日记同步用例。`node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` 和 `node apps/web/tests/macos-local-test.mjs` 退出 0。安装版替身验证一次手势反复越过阈值，只调用一次轻触反馈。
- `bash dist/check/final-packages.sh` 依次执行上方 macOS、APK、IPA 打包和校验，退出 0。Android 仅在启动时没有其他控件拥有原生焦点时让 WebView 接受焦点。`bash dist/check/packages.sh android` 重新打包及验签退出 0，`adb install -r` 覆盖安装后 `python3 tests/e2e/android-pull-search.py` 连续 3 次退出 0。`node dist/check/pull-android.mjs` 在断网模拟器中以 ADB 滑动列表和标题栏，未点击输入框，两次均验证输入焦点与 `mInputShown=true`，七项排序、补全、组合标签、正文定位、系统返回及轻触原生桥调用退出 0。
- iOS 采用上方同一独立工程方案。`bash dist/check/sim-repeat.sh` 退出 0。`bash dist/check/ios-ui/run.sh` 首次退出 0，重新覆盖安装后恢复到上篇笔记，脚本过早查找列表导致退出 65。等待恢复并按需返回列表后重跑退出 0。XCUITest 从列表和标题栏下拉，均在未点输入框时看到软键盘，输入 `txt` 找到「联系人.txt」。构建、启动、触摸验证和物理振感分别记录。两端模拟器无法确认真机振感。
- `git diff --check` 和 `rustfmt --edition 2021 --check apps/client/src-tauri/src/haptics.rs` 退出 0。已自审本轮变更，修正首帧焦点、打断残留和冷启动系统焦点。打包改写的版本号和调试后缀逐字节核对后还原。Android 使用系统触觉开关，iOS 使用轻触反馈，手机网页仅在浏览器提供振动接口时调用。旧版服务器数据、备份、升级、版本门槛与回滚沿用上方方案。
- 2026-12-24 分支集成。实现提交 `c190f9f` 后，本地 `main` 已有分享页与脑图更新。仅在任务分支同步 `9b0c5c6`，两条账本记录都保留，其他集成文件与来源逐一比对一致。`node apps/web/tests/quick-search.mjs`、`node apps/web/tests/phase5.mjs`、各端打包与 iOS 模拟器复测均退出 0，集成提交 `bb2b45a`。未修改主工作区。并行重跑综合浏览器用例时恰逢安装版构建清空 `apps/client/dist`，读 `index.html` 失败退出 1，后续避开重建窗口再跑完整入口。
- 深色外观红阶段。`node dist/check/phone-preview.mjs` 在 360 × 640 触摸窗口抓取验收账号截图，发现「松开搜索」蓝字与深底过近。复用已有列表 UI 测试的对比度算法，`node dist/check/pull-only.mjs` 退出 1，确认 `rgb(48,90,178)` 与 `rgb(31,31,31)` 对比度低于 4.5。

### 本轮交付复查

- 将「松开搜索」改为工作区随主题切换的文字和底色，保留提示出现时的透明度变化及减弱动画设置。`node dist/check/phone-light.mjs` 和 `node dist/check/phone-preview.mjs` 分别用验收账号登录，均退出 0。浅色提示对比度为 10.59，深色从 2.54 提升至 7.40。截图为 `dist/check/pull-light-preview-ready.png` 和 `dist/check/merged-preview-ready.png`。原列表测试与快捷搜索共用 `apps/web/tests/contrast.mjs`，两种主题均检查对比度不低于 4.5。
- 在本 worktree 执行 `./scripts/local.py stop` 及 `GOCACHE=/private/tmp/wenote-quick-search-go ./scripts/local.py start --port 19026` 重建 Web 和独立 API，`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19026/healthz` 以及 `node dist/check/accept.mjs` 退出 0。复用旧数据和文件 ID，核对标签、浅深色和键盘缩小视口。`node --test apps/web/tests/library-ui.mjs` 18 项、`node apps/web/tests/quick-search.mjs`、Web 单测 118 项和 API 全量测试均退出 0。独立网页用例使用 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19026`。
- `bash dist/check/pull-delivery-packages.sh` 从任务分支重建上表 macOS、Android、iOS 和模拟器产物并校验，退出 0。`bash dist/check/check-android-again.sh` 断网覆盖安装后验证列表与标题栏，`bash dist/check/ios-ui/run.sh` 验证两处下拉和键盘，均退出 0。Android 的最后一次 APK 冷启动测试累计 3 次通过。安卓与 iOS 截图为 `dist/check/pull-android.png` 和 `dist/check/pull-ios.png`。iOS 模拟器的 Rust 构建日志有 `rust-objcopy` 无法加载 `libLLVM.dylib` 的调试符号剥离警告，链接、模拟器运行及单独打包的 iPhoneOS 产物校验通过。APK 为调试签名，IPA 未签名，macOS 调试包未公证。压缩文件完整性检查通过，校验值见 `dist/check/pull-verified.sha256`。
- 已移除本轮 ADB 调试转发，恢复测试机网络，关闭并保留两台任务模拟器。任务服务继续运行。未使用手机真机，物理振感、读屏播报和中文组词沿用上方人工验收步骤。
- 安装版资源全部就绪后执行 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser`，完整入口退出 0。快捷搜索、手机拖动、原有多选、编辑器、分享脑图与全屏阅读均通过，原配置跳过系统 WebView 日记同步一项。用 `git diff main -- apps/web/src/Sharing.tsx apps/web/src/plugins/MindCanvas.tsx apps/web/src/style.css apps/web/tests/phase5.mjs` 确认上述分享页文件与 `main` 完全相同。已自审深浅色截图和新增测试，Prettier、`git diff --cached --check`、`shasum -a 256 -c dist/check/pull-verified.sha256` 均退出 0。

### 第二轮交付

2026-12-24 `DELIVERED`。受测提交 `0838aa53a677f9c2e7a037502a59860c26534b79`，验收分支 `codex/feature-quick-search-20261223`。提交后重跑 `node --test apps/web/tests/quick-search.test.mjs`（5 项）、`WENOTE_TEST_ORIGIN=http://127.0.0.1:19026 node apps/web/tests/quick-search.mjs`、`node dist/check/phone-preview.mjs` 和 `node dist/check/pull-direct.mjs`，均退出 0。已从上方列表链接实际登录，下拉后直接输入「预算」得到七项，关闭回到原列表。`./scripts/local.py status`、`/healthz`、`shasum -a 256 -c dist/check/pull-verified.sha256` 均通过。此后仅提交账本和交付记录，任务 worktree、独立服务和产物保留，等待用户确认。

### 用户验收通过

2026-12-24 `ACCEPTED`。用户确认「验收完毕」，通过居中快捷搜索与手机下拉入口。受测提交 `0838aa53a677f9c2e7a037502a59860c26534b79` 至交付提交 `c1a5a46` 仅更新账本和任务记录。任务工作区干净，`git rev-list --left-right --count main...HEAD` 返回 `0 6`，本地 `main` 位于 `9b0c5c6`，可以快进合并。

合并前在原任务工作区复跑 `node --test apps/web/tests/quick-search.test.mjs`，5 项全部通过。在 `services/api` 下执行 `GOCACHE=/private/tmp/wenote-quick-search-go go test -count=1 ./internal/httpapi -run 'TestQuickSearch|TestClientVersionGate'` 通过。独立服务的 `/healthz` 返回 `ok`，`shasum -a 256 -c dist/check/pull-verified.sha256` 确认四份客户端产物均与交付时一致。

### 合并与归档

- 2026-12-24 `MERGED`。主工作区执行 `git merge --ff-only codex/feature-quick-search-20261223`，本地 `main` 从 `9b0c5c6` 快进至验收记录 `a6f0b16`。对受测提交 `0838aa5`、交付记录 `c1a5a46` 和验收记录 `a6f0b16` 逐一运行 `git merge-base --is-ancestor`，确认均已合入。`git diff --exit-code 0838aa5 main -- . ':!docs'` 与 `git diff --check 9b0c5c6..main` 均退出 0，合入代码与验收版本一致。
- 主工作区 `dist/accepted/FEAT-20261223-quick-search/` 留存 macOS 调试包、Android 调试 APK、未签名 IPA、iOS 模拟器包、`WeNote-web.zip`、`wenote-api` 和 11 张截图。四份客户端产物已比对交付时的校验值。在归档目录执行 `shasum -a 256 -c SHA256SUMS`，17 个文件全部通过。
- 在任务 worktree 执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，确认独立服务已停止。`lsof` 未发现端口 19026 监听，访问 `/healthz` 的 `curl` 退出 7。停服后将验收实例数据单独备份至主工作区 `dist/acceptance-data/FEAT-20261223-quick-search/`，目录权限 `0700`，逐文件比对通过。产物与数据仅保存在本机，均由 Git 忽略。
- 2026-12-24 11:15:38（北京时间），确认原工作区无待提交改动。已清理任务专用模拟器，`git worktree remove .worktrees/FEAT-20261223-quick-search` 与 `git branch -d codex/feature-quick-search-20261223` 均退出 0，复核工作区和本地任务分支已移除。未推送或部署。
