# FEAT-20261229-workspace-tree · 笔记工作区导航与文件树

| 字段 | 内容 |
| --- | --- |
| 类型和登记 | `feature` · 2026-12-29 |
| 影响端 | web / desktop / Android / iOS |
| 状态 | `DELIVERED` · 任务分支待用户验收 |
| 受测提交 | `bd802bb0ab7be87422baea144b682b66541bb13b` |
| 基线和需求来源 | `main` · `978a9ea` · [用户确认的第二版设计及配图](../笔记工作区导航与顶栏设计.md) |
| 分支 | `codex/feature-workspace-tree-20261229` |
| worktree | `/Users/weifei/code/we-note/.worktrees/workspace-tree-20261229` |
| 服务 | 不改服务端，启动隔离实例供客户端验收 |

## 用户原始需求

> 参考红色圈标注的区域，我想优化界面ui为这样。你参考下这个图片，重新设计一下网页端，桌面端，移动端的ui。可以先讨论与设计文档，不进行代码修改
>
> 我觉得只保留文件树就好，但是文件树上要可以批量处理移动删除等操作。然后文件树只要显示是否加星即可。列表显示的信息可以不多，可以不要。手机底栏看你设计，你推荐哪个用哪个。
>
> 可以，开始做吧按照设计文档

## 范围与验收条件

- [x] 网页和桌面采用窄导航、紧凑文件树、路径顶栏和正文。1512 px 下正文从 352 px 开始，顶栏 44 px。去掉独立列表和三栏切换，保留专注与旧偏好恢复。
- [x] 树内浏览、展开、创建目标、排序、定位、最近、搜索、标签、加星和权限。仅已加星文件显示星标。浏览位置与多选独立。
- [x] 文件和文件夹可跨层选择、折叠保持、父子去重、核对选项。筛选只操作命中项。移动、复制、整批回收、取消、撤销移动与失败重试，保护当前草稿。
- [x] 手机浏览底栏为笔记、新建、加星，多选原位切换移动、删除、更多。正文隐藏底栏，返回逐层退出。验证浅深色、窄宽、不同客户端入口。

限工作区。保留编辑器画布、原生容器、登录、GM 和公开分享。沿用 WorkspaceTheme 下 Ant Design ConfigProvider、按钮、菜单、图标与对话框。Mantine AppShell 负责外层布局，复用共享布局与令牌，整体容器迁移另行处理。

## 兼容性与升级计划

对照 `v1.16.1`。继续使用原有读取、星标、移动、回收和恢复接口，服务端数据、引用、备份、权限和协议不变，无需迁移。最低版本继续遵循 `WENOTE_MIN_CLIENT_VERSION`，升级提示不变。发布前保留原网页和安装包及例行数据备份，替换前端和安装包，用旧布局偏好打开已有库，检查打开、移动及恢复。异常时回滚旧资源和客户端，不重建库。后续 release 记录导航变化及快捷操作。

## 状态与验证

- 2026-12-29 `PLANNED`。已登记，主工作区原有未提交的产品与标签文档未带入。
- 2026-12-29 `IN_PROGRESS`。先跑新增文件树交互和选择规则失败测试，再修改共享工作区、Web 和本地入口。计划在 macOS 上执行 `./scripts/local.py start --port 19082`、`npm run build --prefix apps/web`、`node --test apps/web/tests/*.test.mjs`、Chrome 实页回归与各安装版打包。验收保留本地服务、样例库和产物。
- 基线 `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`./scripts/local.py start --port 19082` 均退出 0，PID 42013。检测到 Android Studio 与 Xcode 27.3，任务目录准备缺少的 Android NDK 和 Rust 交叉编译工具。
- 红阶段 `node --test apps/web/tests/workspace-tree.test.mjs` 退出 1，缺少树投影与导航模型。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19082 node apps/web/tests/workspace-tree.mjs` 退出 1，Chrome 实测 1512 px、旧双栏配置下正文起点仍为 313 px，期望 352 px。
- 绿阶段 `node --test apps/web/tests/workspace-tree.test.mjs` 退出 0，覆盖空目录、筛选后的可选范围、同层连选和历史清理。首轮编译退出 2，修正 iOS 滑选使用的范围函数后，`npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 均退出 0。修正图标的读屏名称和回收确认文案后，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19082 node apps/web/tests/workspace-tree.mjs` 退出 0，实测跨层选择、折叠、父子消重、移动及撤销、手机加星筛选删除和服务端剩余条数。
- `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项通过。`node dist/check/demo.mjs` 退出 0，通过邮箱登录隔离服务检查 1512、1280、1024、820、390 和 320 px 下的阅读、选择、手机删除确认及深色模式。测试账号和数据只用于任务实例。
- `bash dist/check/mobile/rust.sh` 与 Android 工具准备脚本退出 0。NDK 首次分片下载超时退出 1，续传后退出 0，按 SDK 仓库清单核对长度和 SHA-1。`bash dist/check/build-mac.sh`、`bash dist/check/build-android.sh`、`bash dist/check/build-ios.sh` 首轮均退出 0。辅助脚本、工具链、截图和日志均位于本工作树忽略目录 `dist/check/`。
- `bash dist/check/suite.sh` 逐项执行 Chrome 脚本。首轮有多项退出 1，包含旧列表定位、日历入口、手机菜单、重复文件名、焦点和拖放。修正过期入口并补测实际交互。`node dist/check/batch-probe.mjs` 退出 1，浏览器事件证实拖动提示挤占 27 px，导致放到相邻文件。提示改为不参与布局，继续回归。阅读保护专用账号在任务库模拟已验证邮箱，产品鉴权逻辑未更改。

## 自审与回归

- 按设计检查目录聚合、父子状态、筛选、授权切换、草稿、菜单、触屏、助手布局及历史。保留原来的移动与撤销协议，完成后的选择同时按来源和已移动到的路径清理，避免保留同一文件 ID 的已成功项目。树有焦点时才接管整理快捷键，移除当前焦点行后优先定位相邻行。重新上锁或切库时移除不可访问的历史。点击面包屑和目录共用授权离开检查。
- `bash dist/check/build-both.sh` 退出 0。移出拖动提示、修正搜索建议占位并预留懒加载日历高度，解决放错行、建议挡住第一项和首次右键落在库名等问题。移动端选择日记后关闭底部菜单，避免模板创建取消后仍有两层弹窗。保留「今月」「今年」、同步冲突与单项菜单。移除旧导航状态，旧双栏和三栏显示统一文件树，只有单栏继续专注。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:19082 node apps/web/tests/workspace-tree.mjs` 先后退出 1，发现 1024 px 窗口打开助手后按钮仍标为收起，以及未勾选的当前笔记被 Ctrl 或 ⌘ 额外选入。按正文最小可用宽度临时收起树，用户展开时收起助手，不修改旧偏好。快捷多选只加入明确点击的条目。补测折叠文件夹后选择直接子项，核对完整路径。`batch-library.mjs` 旧快捷键预期退出 1，更新为验证阅读和勾选相互独立，再明确选入第二项。
- Android 模拟器无障碍检查首次退出 1，「选择」与「文件树更多」的原生边界重叠 3 个物理像素。网页实测手机栏高 48 px，新增断言退出 1。修正为 52 px，保留至少 48 px 触控目标和 2 px 间距。`bash dist/check/round8.sh` 退出 0，重新构建网页和三个安装版、检查签名及架构。安卓再次安装后无障碍检查退出 0。
- 最终 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项全通过。`bash dist/check/final-suite.sh` 退出 0，34 组 Chrome 用例全部通过。逐项入口为 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19082 node apps/web/tests/<名称>.mjs`。`reading-password` 另设 `WENOTE_TEST_EMAIL`、`WENOTE_TEST_PASSWORD` 指向隔离测试用户，未启用外部邮件。`python3 -B apps/web/tests/android-assistant-header.test.py`、`node --check apps/web/tests/android.mjs`、`node --check apps/web/tests/native-android.mjs` 退出 0。

| 验证入口 | 已通过脚本 |
| --- | --- |
| 文件树与内容 | workspace-tree、batch-library、entry-menu、note-tags、quick-search、library-search、reading-password、phase2、vault-switch、personal-settings、starred-notes |
| 客户端、日历与设置 | android-entry、desktop-storage、local-trash、ios-entry、sync-conflicts、macos-local-test、journal-templates、journal-settings-sync、desktop-close、server-picker、client-mcp、account-mcp |
| 顶栏、编辑、分享与助手 | note-heading、library-ui、journal-calendar、vditor、trash、note-find、phase1、phase4、phase5、assistant-browser、assistant-credentials |

- `node dist/check/demo.mjs` 再次退出 0，确认真实邮箱登录与目标笔记，320、390、820、1024、1280、1512 px 页面及文件树无横向溢出。实际宽屏正文起点 352 px，顶栏 44 px。截图 `dist/check/web.png`、`select.png`、`dark.png`、`w320.png`、`mobile-select.png`、`mobile-doc.png`、`mobile-delete.png`。加星状态沿用本机记录，新浏览器可在正文先加星。
- `git diff --exit-code v1.16.1 HEAD -- services/api crates` 和 `git diff --check` 退出 0。核对打包工具生成的 Android 调试包后缀、Xcode 产品名引号与构建号，仅移除这些构建副作用。`git diff --exit-code -- apps/client` 退出 0。运行时目录、设备样例和打包产物不提交。

- 追加 `bash dist/check/versions.sh`，独立临时端口 19083、单独目录 `dist/check/policy`、最低版本 1.0.0。在桌面 690 px 切换分类时，旧脚本未返回设置分类页，首次退出 1。按窄屏实际入口更新测试后复跑，`client-upgrade.mjs`、`native-upgrade.mjs`、`desktop-updater.mjs` 全部退出 0。覆盖网页版 426 刷新恢复、原生可选及强制升级、切回本地、保存失败和等待同步等，不调整正式最低版本。已停止临时实例。共计 37 组浏览器回归通过。
- 入口自审覆盖 `main.tsx` 网页及 `desktop.tsx` 共用的 macOS、Android、iOS 工作区，`WorkspaceTheme` 提供 `ConfigProvider` 与主色，`AppShell` 继续负责布局。库切换使用已有 Ant Design 选择器，新建按钮、路径弹层与图标使用 Button、Popover、Ant Design Icons。文件树行和原生复选框用于方向键、混合勾选和拖放，手机沿用 PhoneSheet 与系统返回分层。仅调整工作区样式，登录页、GM 和公开页没有改动。

## 验收环境

全部路径相对本任务 worktree，均为本地开发验收产物。验收期间保留分支、worktree、服务及样例库。

- 网页地址 `http://127.0.0.1:19082/?vault=2wv9jrz3&note=file_76a72696d31b3b89d8ac5c55f026c836`。验收邮箱 `tree-preview@example.invalid`，密码通过本轮验收消息提供。`./scripts/local.py status` 与 `curl --noproxy '*' -fsS http://127.0.0.1:19082/healthz` 退出 0，PID `42013`，日志 `dist/local/server.log`，数据 `services/api/data/`。通过验收后才执行 `./scripts/local.py stop`。
- macOS ARM64。任务目录运行 `bash dist/check/build-mac.sh` 退出 0，`open "target/debug/bundle/macos/WeNote Tree Preview.app"` 启动。独立应用标识 `com.wenote.desktop.localtest.tree`，本地验收端口 `19082`。`codesign --verify --deep --strict` 通过，调试版未公证。桌面本地库、离线写盘、关闭时草稿、冲突和切库通过 Chrome 客户端桥接测试。
- Android Studio、SDK 37、NDK 27.2。`source dist/check/mobile.sh` 后执行 `npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".tree"}}}'` 退出 0。`apksigner verify --verbose`、`aapt dump badging` 通过，签名 v2，`com.wenote.desktop.tree`，ARM64。使用 `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 与 `adb reverse tcp:19082 tcp:19082`，登录页切换至 `http://127.0.0.1:19082`。
- Android Emulator 17，`WeNoteTree` 独立设备，`emulator-5560`。`bash dist/check/install-test.sh` 退出 0。实测登录、文件树、打开与返回、加星筛选、跨目录勾选、折叠和文件夹计数、系统返回取消删除、移动两项、撤销。无障碍边界已分开。手势与 APK 全流程以此实测范围为准，未跑全量真机用例。
- Xcode 27.3。`source dist/check/mobile.sh && npm run ios --prefix apps/client` 退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 为未签名设备包，须签名后才能安装。`bash dist/check/verify.sh` 退出 0，ZIP 完整、标识 `com.wenote.ios`、`iPhoneOS` 和 ARM64 可执行文件均通过。
- iOS 模拟器使用独立 `WeNoteTree-QA`，iPhone 16 Pro、iOS 27.2。`npm exec -- tauri ios build --ci --target aarch64-sim` 退出 1，Tauri 需要与本机 SDK 27.3 相同版本的运行时。直接调用原 Xcode 项目退出 1，依赖 Tauri 的构建进程。保留原生项目不变，在 `dist/check/` 通过 `cargo build --locked --lib --release --target aarch64-apple-ios-sim` 和项目原有的 XcodeGen 配置连接本次静态库，再用 `xcodebuild -sdk iphonesimulator -destination 'generic/platform=iOS Simulator'` 构建。`bash dist/check/sim-static.sh`、`bash dist/check/run-sim.sh` 退出 0，验证 `iPhoneSimulator`、ARM64、应用标识、签名与模拟器授权段。模拟器专用包为 `dist/check/WeNote-ios-simulator-arm64.zip`，解压后用 `xcrun simctl install <设备ID> WeNote.app`、`xcrun simctl launch <设备ID> com.wenote.ios`。它与未签名的设备 IPA 分开。
- iOS 真机未测。直接按设备跑 XCTest 时 SDK 与运行时不匹配，退出 1。改为构建通用模拟器测试包后 `test-without-building` 执行，修正 WebKit 弹窗控件类型、等待文档加载，避免在两次安装间复用过期的沙盒路径。`bash dist/check/ios-runner.sh` 最终退出 0，1 项原生界面用例通过。在本机 19082 测试账号登录，冷启动，打开笔记，验证隐藏底栏，返回后在树中选择文件和目录，折叠后保留 2 项，取消整批删除，退出选择并恢复浏览底栏。

## 人工验收步骤

1. 登录网页，或在安装版选择相同服务器和验收账号。打开「技术笔记 / Android / 源码下载.md」，点顶栏星标。从加星视图打开，再点顶栏 Android 定位，核对文件名、星标和目录。树内没有单独列表或日期摘要。
2. 保持这篇笔记打开，点「选择」，勾选「环境搭建.md」「编译常见问题.md」和「Linux」。折叠 Android，再点「已选 3 项」，核对三条路径，正在阅读的笔记应未勾选。点击删除核对文件和目录数量后取消。
3. 选择「移动到…」和「归档」，确认后在文件树更多菜单撤销。搜索结果和加星视图中仅能勾选命中的文件。尝试缩窄窗口并打开助手，再展开树，检查正文和文档路径。
4. 手机确认浏览底栏为「笔记 / 新建 / 加星」。多选后原位变为「移动 / 删除 / 更多」。从确认框返回保留勾选，打开正文隐藏底栏，返回恢复浏览位置。

## 交付记录

2026-12-29 已在任务分支提交 `bd802bb` 并自审完整差异。提交后复跑 `node --test apps/web/tests/workspace-tree.test.mjs` 与 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19082 node apps/web/tests/workspace-tree.mjs`，均退出 0。`git diff --check HEAD^ HEAD` 通过。未合并、未推送，原主工作区的产品与标签文档未改动。

服务与样例库保持在线。模拟器测试完毕后仅关停本次创建的设备以释放资源，保留其数据。需要复现时，Android 使用 `bash dist/check/emulator.sh` 启动后执行 `adb -s emulator-5560 reverse tcp:19082 tcp:19082`。iOS 使用 `xcrun simctl boot WeNoteTree-QA` 启动。独立运行的验收安装包和实际截图在上述路径。未在实体手机、Windows 或 Linux 桌面设备上运行。
