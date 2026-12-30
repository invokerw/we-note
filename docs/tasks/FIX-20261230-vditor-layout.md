# FIX-20261230-vditor-layout · Vditor 所见即所得与预览的内容位置

| 项目 | 内容 |
| --- | --- |
| 类型、登记日期 | `bugfix` · 2026-12-30 |
| 状态与验收 | `DELIVERED` · 任务分支验收 |
| 基线 | `main@92f4d167e847218c0c3370aabfdd33b7916e4b89` |
| 分支 | `codex/bugfix-vditor-layout-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-vditor-layout` |
| 影响端 | web / desktop / Android / iOS 的共用 Vditor 编辑区 |
| 服务端 | 无服务端改动，使用独立本地服务和样例笔记验收 |

## 用户原始需求

> vditor的所见即所得内容太左了，我觉的和预览一样就好，你看着调整下

## 范围和验收条件

在个人设置 → 编辑与插件选择 Vditor Markdown，打开同一篇笔记，切换所见即所得和预览。用户反馈编辑时内容偏左，预期以当前预览为准。此前的[正文左边缘修复](FIX-20261230-vditor-inset.md)已合并并清理，已覆盖标题和段落外框。本轮对比实际文字、边栏标记和常见内容块。沿用 WorkspaceTheme 的 Ant Design ConfigProvider、Mantine AppShell 和原生编辑画布，保留现有模式按钮及布局，框架迁移另行处理。

- [x] 在同一窗口和正文样式下，切换模式时标题和正文的文字起点与预览一致，检查容易显得偏左的标记及缩进。
- [x] 验证宽屏和窄屏、浅色和深色，无横向溢出或遮挡。保持预览、分屏、其他编辑器、工具栏和笔记原文的行为。
- [x] 用实际页面复现并加入浏览器回归，交付可登录的样例笔记和客户端构建结果。

## 兼容性与升级计划

以上一正式版本 `v1.17.1`（`f346fdd`）为兼容基线。仅调整客户端排版，无数据迁移。笔记、附件及引用、同步接口、权限和备份恢复沿用原逻辑，最低版本配置 `WENOTE_MIN_CLIENT_VERSION` 与低版本升级提示不变。保留例行备份和上版静态资源、安装包，更新客户端后在旧格式笔记上检查切换与保存。若异常则恢复上版网页及安装包，保留服务端数据。下次发布说明列为编辑排版修复。

## 进展与验证

- 2026-12-30 `PLANNED`。从本地 `main` 建立任务分支，未带入主工作区未提交的设计文档。
- 2026-12-30 `IN_PROGRESS`。macOS、Node 26.13.0，已安装 Xcode 及 Android Studio。计划用 `./scripts/local.py start --port 19193` 从本工作区构建 Web 和独立验收实例。先用 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19193 node apps/web/tests/vditor.mjs` 验证并复现，修复后复跑相关页面、前端单测和各端构建，保留服务和样例账号验收。
- 基线准备。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`WENOTE_MIN_CLIENT_VERSION=1.1.0 ./scripts/local.py start --port 19193` 和 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19193 node apps/web/tests/client-upgrade.mjs` 均退出 0，过期请求收到 HTTP 426 和刷新提示，刷新后可用。`./scripts/local.py stop`、`./scripts/local.py start --port 19193`、`./scripts/local.py status` 和健康检查退出 0，已恢复浏览器测试使用的默认版本配置。`git diff v1.17.1 HEAD -- apps/web services` 确认除版本号外与正式版相同。
- 基线截图。`node dist/check/page.mjs baseline` 退出 0，Chrome 登录任务账号创建「山谷徒步.md」。1480 和 1040 px 窗口的标题、段落起点已是 44 和 24 px，但 H1/H2 额外伸到 15 和 2 px。窄屏、宽屏的列表每级缩进相差约 5.6 px，引用段落多缩进 4 px。以预览为准，保留正文现有边距，去掉左侧重复标题标记，检查标题文字、嵌套列表、任务和引用的位置及原文。
- 失败测试。`node --check apps/web/tests/vditor.mjs` 退出 0。`bash dist/check/web-test.sh vditor`（为 `node apps/web/tests/vditor.mjs` 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19193`）两轮均退出 1，新增的首字位置、标题标记和字号对照符合基线截图。1040 px 窗口的两级列表文字起点为 52 和 80 px，预览为 46.39 和 68.78 px，引用起点 45 与 41 px。`node dist/check/page.mjs paper-before 书刊` 退出 0，390 px 的一级标题字号为 25.9 与 19 px，书刊标题的首字起点为 33.23 和 28.44 px。
- 首次对齐。`npm run build --prefix apps/web` 退出 0，`bash dist/check/web-test.sh vditor` 退出 1。标题、标记、普通列表、复选框和引用均已一致，任务文字仍偏左 0.91 px。Vditor 为复选框固定了 12 px 字号，影响以 em 计算的右边距，改为跟随正文字号。
- 通过测试。`npm run build --prefix apps/web`、`bash dist/check/web-test.sh vditor`、`bash dist/check/web-test.sh markdown-toolbar native-editors note-find note-tags` 和 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0。前端单测 121 项通过，浏览器覆盖了表格换行、编辑、任务勾选、保存和重开，带 BOM 和 CRLF 的原文、图片及草稿保持正常。
- 页面比对。`node dist/check/page.mjs paper 书刊` 首次退出 1，已选控件的名称带「当前」，修正临时检查脚本后，`node dist/check/page.mjs` 分别带 `paper 书刊`、`developer 开发者`、`after 简洁` 退出 0。320、390、820、1040 和 1480 px 下对照 15 组真实页面，覆盖日夜外观。三种样式的标题、段落、列表、任务框、任务文字和引用起点与预览相同，横向溢出均为 0。表格保留窄屏自动换行及按可用空间计算的单元格内边距，未强制列宽跟随预览。
- 系统引擎。`xcrun swiftc -parse-as-library -module-cache-path "$PWD/dist/check/swift-cache" dist/check/webkit.swift -o dist/check/webkit` 和 `dist/check/webkit` 退出 0。macOS 27.0 WKWebView 在上述五档宽度下重新打开样例笔记，两种模式的所有受测文字与任务框起点相同。
- 本机首次构建。任务内复用已校验的 Rust 1.100.0、Android SDK 37 和 NDK 27.2.12479018 副本，`rustup target list --installed` 和 `xcodebuild -version` 退出 0。`bash dist/check/native.sh mac`、`bash dist/check/native.sh ios` 和 `bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 均退出 0，含安装版的可选和强制升级提示。
- 首轮 Android 构建及自审。`bash dist/check/native.sh android` 退出 0。核对打包差异后，`python3 dist/check/normalize.py` 和 `git diff --exit-code -- apps/client` 退出 0。复查编辑面和预览样式发现备用字体表不一致，可能引起跨系统字宽差异。`bash dist/check/web-test.sh vditor` 加入字体和普通段落首字检查后退出 1，编辑区缺少 Microsoft YaHei。改为两种模式共用工作区的字体规则，横向内边距也单独声明，避免依赖顶部间距的容器宽度计算。

## 自审与复测

- 只对编辑画布复用预览的正文字体、前三档标题字号、列表和任务缩进。水平留白继续读取工作区 `--reading-inset`，保留既有上下间距和编辑区底部滚动空间。移除向左浮动的标题、链接定义和脚注装饰标签，编辑中的实际 Markdown 标记和原文仍保留。引用段落减去 Vditor 额外的水平内边距。检查了通用选择器，预览规则、源码行号和其他编辑器的适用范围不变。
- `node --check apps/web/tests/vditor.mjs`、`npm run build --prefix apps/web`、`bash dist/check/web-test.sh vditor markdown-toolbar native-editors note-find note-tags` 和 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项单测全过。测试已由 `node tests/e2e/desktop.mjs --browser` 引用，可以用 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19193 node apps/web/tests/vditor.mjs` 单跑。
- 重跑三组 `node dist/check/page.mjs`、`node dist/check/compare.mjs` 与 `dist/check/webkit`，均退出 0。原先用基线创建的笔记重新登录、切换模式后内容逐字节一致，15 组 Chrome 对比及 5 组 WKWebView 对比通过。截图位于 `dist/check/compare.png`，展示 1040 px 窗口中相同位置的左侧区域。
- 依次执行下方三端构建及校验命令均退出 0。增量 APK 留有约 200 MB 空隙，仅移走本任务的临时 `app/build` 目录后重新打包并校验，退出 0，体积回落至 218,103,254 字节。`python3 dist/check/normalize.py` 按基线核对并还原调试包名、Xcode 的产品名引号和生成的构建号。`git diff --exit-code -- apps/client`、`git diff --check` 和 `python3 dist/check/artifacts.py` 均退出 0。三个客户端均含相同的编辑区和工作区样式文件，网页与安装版编辑器 CSS 逐字节相同，验收 SQLite 完整性和外键检查通过。
- `bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 退出 0，Chrome 使用安装版前端和模拟原生接口，覆盖登录、升级提示、手机主题、切换和编辑。未操作原生窗口、手机模拟器或真机。未访问生产数据。

## 客户端与验收环境

macOS 27.0 ARM64，Xcode 27.3，Android Studio JBR。构建脚本、测量脚本和样例数据仅保留在工作区忽略目录中。任务包沿用主线版本字段 1.17.0，不作正式发布。Vite 的大分包、Xcode 的方向配置、Gradle 和 Java 的兼容性提示不影响本次构建。

| 平台 | 构建及校验 | 可用入口 |
| --- | --- | --- |
| Web | `npm run build --prefix apps/web` | `apps/web/dist`，下方独立服务 |
| macOS | `bash dist/check/native.sh mac` 执行 `npm exec -- tauri build --ci --debug --bundles app`，`--locked`，标识 `com.wenote.desktop.localtest.layout`，端口 19193，`codesign --verify --deep --strict` 和 `plutil` 通过 | `open 'target/debug/bundle/macos/WeNote Layout Preview.app'`，本地签名，未公证 |
| Android | `bash dist/check/native.sh android` 执行 `npm run android --prefix apps/client -- --debug`，加独立后缀 `.layout`。`apksigner verify --verbose`、`aapt dump badging`、ZIP 和原生库校验通过，签名 v2、`com.wenote.desktop.layout`、`arm64-v8a` | `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，`adb reverse tcp:19193 tcp:19193` 后选择本机地址 |
| iOS | `bash dist/check/native.sh ios` 执行 `npm run ios --prefix apps/client`，ZIP、plist 和 `lipo -verify_arch arm64` 通过，`com.wenote.ios`、`iPhoneOS`、ARM64 | `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 未签名，安装前需要签名及设备可达的服务地址 |

- `./scripts/local.py start --port 19193`、`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19193/healthz` 均退出 0。实例 PID `2049`，日志 `dist/local/server.log`，数据 `services/api/data`。保留验收实例，用户通过后在该工作区执行 `./scripts/local.py stop`。
- 普通账号 `layout@example.invalid` 已登录并打开[山谷徒步.md](http://127.0.0.1:19193/?vault=nm4pcece&note=file_dd037d730c8a086ce4bd2f879deedac4)。首次使用时到「个人设置 → 编辑与插件」选择「Vditor Markdown」。在「编辑模式」中切换「所见即所得」和「预览」，比较标题、正文、列表及引用左边缘。无需 GM。

## 同步本地基线

- 2026-12-30 首轮修复提交 `8e746fb1bfee04a9c9a285b4f8b482738ebf7fd0`。开发期间本地 `main` 合入了文件夹点击和移除建库快捷入口的已验收改动。任务分支执行 `git merge --no-commit f559baa5fc044cde3d6b2b9c7b9586aedd06c2c2` 退出 1，只有账本同一位置新增行发生冲突。保留三个条目，逐行比对主线账本和本任务新增行。`git diff --cached --check f559baa`、`git ls-files -u` 退出 0，无未合并文件。`git patch-id --stable` 核验同步前后的前端补丁相同，主线对 `workspace.css` 的修改仅涉及库名旁的按钮。
- 同步后 `npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`、`bash dist/check/web-test.sh vditor workspace-tree markdown-toolbar native-editors note-find note-tags` 退出 0，121 项单测和 6 组页面测试全过。重新执行三种样式的 `node dist/check/page.mjs`、`node dist/check/compare.mjs`、`dist/check/webkit`、服务状态及健康检查，均退出 0。所有起点与同步前一致，样例账号已复查。
- `bash dist/check/native.sh mac`、`bash dist/check/native.sh ios`、`bash dist/check/native.sh android`、`python3 dist/check/normalize.py`、`git diff --exit-code -- apps/client`、`python3 dist/check/artifacts.py` 和 `bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 均退出 0。三个安装包均引用 `Editor-DLiSEDH8.css` 和 `index-BP2TlY3j.css`。完成构建后对照 `f559baa` 自审，差异只涉及三份样式、一个回归脚本、任务记录及账本。

## 首轮交付

2026-12-30 `DELIVERED`。受测提交 `6a592acc7ecd9fb424b75ff9648db47e2cfb509c`，分支 `codex/bugfix-vditor-layout-20261230`。`git diff --cached --check`、`git merge-base --is-ancestor main HEAD` 与 `git diff --check main..HEAD` 退出 0。提交后复跑 `bash dist/check/web-test.sh vditor`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`python3 dist/check/artifacts.py`、服务状态及健康检查，均退出 0。清理了本轮被替代的两份 Android 临时构建目录。保留任务工作区、独立环境及各端验收包，等待用户验收，尚未合入 `main`。
