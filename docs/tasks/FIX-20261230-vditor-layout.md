# FIX-20261230-vditor-layout · Vditor 所见即所得与预览的内容位置

| 项目 | 内容 |
| --- | --- |
| 类型、登记日期 | `bugfix` · 2026-12-30 |
| 状态与验收 | `MERGED` · 任务分支验收通过，已合入本地 `main` |
| 基线 | `main@92f4d167e847218c0c3370aabfdd33b7916e4b89` |
| 分支 | `codex/bugfix-vditor-layout-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-vditor-layout` |
| 影响端 | web / desktop / Android / iOS 的共用 Vditor 编辑区 |
| 服务端 | 无服务端改动，独立验收实例已停止，样例数据已在本机归档 |

## 用户原始需求

> vditor的所见即所得内容太左了，我觉的和预览一样就好，你看着调整下

## 范围和验收条件

在个人设置 → 编辑与插件选择 Vditor Markdown，打开同一篇笔记，切换所见即所得和预览。用户反馈编辑时内容偏左，层级标记保留原预览的页边距，标题和正文在所见即所得与独立预览中左对齐。此前的[正文左边缘修复](FIX-20261230-vditor-inset.md)已合并并清理，已覆盖标题和段落外框。本轮对比实际文字、边栏标记和常见内容块。沿用 WorkspaceTheme 的 Ant Design ConfigProvider、Mantine AppShell 和原生编辑画布，保留现有模式按钮及布局，框架迁移另行处理。

- [x] 所见即所得保留 H1 到 H6 层级提示。标记独立成列，左侧保留与原预览页边距相当的空白，和标题之间也有清晰间隔。标记不参与行内排版，不把标题单独向右推。每个标题首字与对应预览标题首字对齐，换行不受标记影响。书刊样式保留标题的装饰线及内边距。预览本身不添加标记。
- [x] Vditor 的所见即所得与独立预览共用文字起点，正文、列表、任务和引用的相对缩进一致。窄屏同样显示标题标记，长标题可换行，编辑标题和保存 Markdown 原文不受影响。
- [x] 验证宽屏和窄屏、浅色和深色，无横向溢出或遮挡。保持分屏、其他编辑器、工具栏和笔记原文的行为。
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

## 客户端与验收环境（已关闭）

macOS 27.0 ARM64，Xcode 27.3，Android Studio JBR。以下命令和地址记录验收时的环境，归档位置见文末。任务包沿用主线版本字段 1.17.0，不作正式发布。Vite 的大分包、Xcode 的方向配置、Gradle 和 Java 的兼容性提示不影响本次构建。

| 平台 | 构建及校验 | 可用入口 |
| --- | --- | --- |
| Web | `npm run build --prefix apps/web` | `apps/web/dist`，下方独立服务 |
| macOS | `bash dist/check/native.sh mac` 执行 `npm exec -- tauri build --ci --debug --bundles app`，`--locked`，标识 `com.wenote.desktop.localtest.layout`，端口 19193，`codesign --verify --deep --strict` 和 `plutil` 通过 | `open 'target/debug/bundle/macos/WeNote Layout Preview.app'`，本地签名，未公证 |
| Android | `bash dist/check/native.sh android` 执行 `npm run android --prefix apps/client -- --debug`，加独立后缀 `.layout`。`apksigner verify --verbose`、`aapt dump badging`、ZIP 和原生库校验通过，签名 v2、`com.wenote.desktop.layout`、`arm64-v8a` | `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，`adb reverse tcp:19193 tcp:19193` 后选择本机地址 |
| iOS | `bash dist/check/native.sh ios` 执行 `npm run ios --prefix apps/client`，ZIP、plist 和 `lipo -verify_arch arm64` 通过，`com.wenote.ios`、`iPhoneOS`、ARM64 | `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 未签名，安装前需要签名及设备可达的服务地址 |

- `./scripts/local.py start --port 19193`、`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19193/healthz` 均退出 0。实例 PID `29039`，日志 `dist/local/server.log`，数据 `services/api/data`。验收通过后已在该工作区执行 `./scripts/local.py stop`。
- 普通账号 `layout@example.invalid` 已登录并打开[山谷徒步.md](http://127.0.0.1:19193/?vault=nm4pcece&note=file_dd037d730c8a086ce4bd2f879deedac4)。首次使用时到「个人设置 → 编辑与插件」选择「Vditor Markdown」。在「编辑模式」中切换「所见即所得」和「预览」，查看 H1、H2 外侧留白及标记到标题的间隔，比较两种模式中标题、段落、列表及引用的文字起点。无需 GM。

## 同步本地基线

- 2026-12-30 首轮修复提交 `8e746fb1bfee04a9c9a285b4f8b482738ebf7fd0`。开发期间本地 `main` 合入了文件夹点击和移除建库快捷入口的已验收改动。任务分支执行 `git merge --no-commit f559baa5fc044cde3d6b2b9c7b9586aedd06c2c2` 退出 1，只有账本同一位置新增行发生冲突。保留三个条目，逐行比对主线账本和本任务新增行。`git diff --cached --check f559baa`、`git ls-files -u` 退出 0，无未合并文件。`git patch-id --stable` 核验同步前后的前端补丁相同，主线对 `workspace.css` 的修改仅涉及库名旁的按钮。
- 同步后 `npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`、`bash dist/check/web-test.sh vditor workspace-tree markdown-toolbar native-editors note-find note-tags` 退出 0，121 项单测和 6 组页面测试全过。重新执行三种样式的 `node dist/check/page.mjs`、`node dist/check/compare.mjs`、`dist/check/webkit`、服务状态及健康检查，均退出 0。所有起点与同步前一致，样例账号已复查。
- `bash dist/check/native.sh mac`、`bash dist/check/native.sh ios`、`bash dist/check/native.sh android`、`python3 dist/check/normalize.py`、`git diff --exit-code -- apps/client`、`python3 dist/check/artifacts.py` 和 `bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 均退出 0。三个安装包均引用 `Editor-DLiSEDH8.css` 和 `index-BP2TlY3j.css`。完成构建后对照 `f559baa` 自审，差异只涉及三份样式、一个回归脚本、任务记录及账本。

## 首轮交付

2026-12-30 `DELIVERED`。受测提交 `6a592acc7ecd9fb424b75ff9648db47e2cfb509c`，分支 `codex/bugfix-vditor-layout-20261230`。`git diff --cached --check`、`git merge-base --is-ancestor main HEAD` 与 `git diff --check main..HEAD` 退出 0。提交后复跑 `bash dist/check/web-test.sh vditor`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`python3 dist/check/artifacts.py`、服务状态及健康检查，均退出 0。清理了本轮被替代的两份 Android 临时构建目录。保留任务工作区、独立环境及各端验收包，等待用户验收，尚未合入 `main`。

## 第二轮验收反馈

> 调整后的 H1 H2 这些咋没了。我需要这些的啊

> 我希望H1H2这些在预览的开始你懂吧

2026-12-30 `CHANGES_REQUESTED`。在首轮版本中切换到所见即所得，标题前的层级标记被样式隐藏，首轮测试还将其视为预期。按反馈修订验收条件，标记左边缘对齐预览标题起点，文字在标记右边。保持普通正文和预览原位，继续在原工作区修改。`git merge-base --is-ancestor main HEAD` 退出 0，已包含本地 `main@f559baa`。`./scripts/local.py status` 和健康检查退出 0，沿用 19193 端口和原样例笔记。

- `IN_PROGRESS`。`node --check apps/web/tests/vditor.mjs` 退出 0。`bash dist/check/web-test.sh vditor` 退出 1，390 px 窗口下 H1 至 H6 的 `::before` 内容均为 `none`。新增断言将比较实际绘制的标记位置与预览标题首字，并检查标记与文字的间隔。`uname -s`、`ls -d /Applications/{Xcode,Android\ Studio}.app` 退出 0，本机可重建两个移动端。

- 试排验证。`npm run build --prefix apps/web`、`bash dist/check/web-test.sh vditor`、`bash dist/check/web-test.sh markdown-toolbar native-editors note-find note-tags`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项单测通过。三套样式的 `node dist/check/page.mjs` 和 `node dist/check/compare.mjs` 退出 0。`xcrun swiftc -parse-as-library -module-cache-path "$PWD/dist/check/swift-cache" dist/check/webkit.swift -o dist/check/webkit` 退出 0。首轮 `dist/check/webkit` 与书刊样式测试并发，样式不同导致退出 4，恢复简洁后单独复跑退出 0。这次试排中标记在行内，标题首字被推右约 24 px，未提交交付。

### 进一步明确标题与标记的位置

> H几不要占用正文的位置呀。单独靠边明白吗

2026-12-30 `CHANGES_REQUESTED`。更新同一轮验收条件。以预览标题文字为对齐基准，单独把 H1 到 H6 放到正文左侧留白，不能推移文字、改变换行或压住主题边线。普通段落、列表、引用和预览维持原位。复现时可在样例笔记切换模式观察「山谷徒步」和「沿途风景」的首字。

- `IN_PROGRESS`。`node --check apps/web/tests/vditor.mjs` 退出 0。新条件下 `bash dist/check/web-test.sh vditor` 退出 1，390 px 窗口中 H1 占据 16 至 32.06 px，正文起点为 16 px。测试改为逐级校验标记边界，独立比较所见即所得和预览的标题首字位置。
- `npm run build --prefix apps/web`、`bash dist/check/web-test.sh vditor`、三套样式的 `node dist/check/page.mjs`、`node dist/check/compare.mjs`、重新编译并运行 `dist/check/webkit` 均退出 0。标记改为相对滚动区单独定位，随标题滚动，15 组截图对比的标题和段落起点均一致。`node dist/check/extra.mjs` 退出 0，长标题换行、滚动 134 px、编辑一级标题后检查分屏源码通过。自审发现继承的字距使 H1 与其他标记宽度不一，640 px 窗口中链接定义提示左侧也超出约 0.43 px。改为等宽层级标记、独立处理链接提示字号，随后重测。

### 第二轮复测与自审

- `./scripts/local.py stop`、`./scripts/local.py start --port 19193`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://127.0.0.1:19193/healthz` 退出 0。工作区重建 Web，启动 PID `25513` 的原端口实例，保留样例数据。`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项通过。`bash dist/check/web-test.sh vditor markdown-toolbar native-editors note-find note-tags` 退出 0，包括模式切换、工具栏、表格、图片、查找、保存与重开、BOM 和 CRLF 原文验证。
- `node dist/check/page.mjs paper 书刊`、`node dist/check/page.mjs developer 开发者`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`dist/check/webkit`、`node dist/check/extra.mjs` 均退出 0。简洁样式下，320 与 390 px 窗口的层级标记占据 1.81 至 13.34 px，正文从 16 px 开始。820 与 1040 px 窗口标记范围为 4.69 至 20 px，正文从 24 px 开始。1480 px 窗口标记范围为 21.36 至 36.67 px，正文从 44 px 开始。所有层级均在留白内，书刊主题的竖线与内缩原位保留。640 px 下的链接定义提示也未越界。登录并实测原样例笔记，切换后内容未改变，对照图见本工作区 `dist/check/gutter.png`。
- `bash dist/check/native.sh mac`、`bash dist/check/native.sh ios`、`bash dist/check/native.sh android`、`python3 dist/check/normalize.py`、`git diff --exit-code -- apps/client`、`python3 dist/check/artifacts.py` 均退出 0。产物和安装入口见上表，三端均包含 `Editor-D_JsxU2B.css` 与 `index-BP2TlY3j.css`。macOS 本地签名、Android APK v2 签名及 arm64-v8a、未签名 iOS IPA 及 arm64 校验通过。`bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 退出 0。客户端入口为浏览器模拟，系统引擎检查使用 macOS WKWebView，未在手机真机或模拟器上运行。
- 逐项复查本轮样式和测试差异，复用现有工具栏测试的伪元素测量方法。为覆盖多行标题增加首行位置断言，`node --check apps/web/tests/vditor.mjs` 与 `bash dist/check/web-test.sh vditor` 退出 0。`git diff --check main`、`git merge-base --is-ancestor main HEAD` 退出 0。仅对所见即所得的渲染层定位，预览和笔记源码不添加层级标记，未引入原生工程或服务端变更。对照 `v1.17.1` 复核升级和回滚计划无变化，旧格式笔记、附件引用、SQLite 完整性及外键检查通过，已复测客户端升级提示。

## 第二轮交付

2026-12-30 `DELIVERED`。分支 `codex/bugfix-vditor-layout-20261230`，受测提交 `7bef0e7614c26bb44dbf5f7583deb20f7199541d`。`git diff --cached --check`、`git diff --check main..HEAD`、`git merge-base --is-ancestor main HEAD` 退出 0。提交后复跑 `bash dist/check/web-test.sh vditor`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`python3 dist/check/artifacts.py`、服务状态与健康检查，均退出 0。原账号可登录并打开「山谷徒步.md」。已清理旧 APK 临时构建副本。保留原任务工作区、分支、19193 验收实例及新版客户端，等待用户验收，尚未合入 `main`。

## 第三轮验收反馈

> 又太靠边了啊

2026-12-30 `CHANGES_REQUESTED`。复看上一版验收图，1040 px 窗口中 H1 距画布左边仅 4.69 px，手机上仅 1.81 px。上一轮只检查标记不越界，未要求外侧留白。依照「在预览的开始」和「不要占用正文的位置」，以原预览的左边距作为层级标记起点，给层级单独留出位置，标题与段落仍沿同一条线排版。一起核对切换到 Vditor 独立预览时的横向位置，保持分屏与其他编辑器原样。

- `git status --short --branch`、`git worktree list`、`git merge-base --is-ancestor main HEAD` 退出 0。继续在原分支 `a44116b` 上返工，已包含 `main@f559baa`。`./scripts/local.py status`、健康检查、`uname -s` 和检查 Xcode、Android Studio 的 `ls -d` 均退出 0。服务可用，沿用原笔记与端口。
- `IN_PROGRESS`。`node --check apps/web/tests/vditor.mjs` 退出 0。`bash dist/check/web-test.sh vditor` 退出 1，在 390 px 窗口中第一个标记距左边 1.8125 px，小于原页边距 16 px。新增浏览器断言逐级比对工作区原页边距，并检查标记末尾与正文之间的间隔。
- `npm run build --prefix apps/web` 与 `bash dist/check/web-test.sh vditor` 退出 0。原工作区页边距用于定位标记，标记列宽 1.6rem（当前为 24 px），独立预览与所见即所得共用正文起点。标记仍在正文行外。右边距保持原值，因此相对上一轮正文可用宽度减少 24 px，部分长行会提早换行。
- `node dist/check/page.mjs paper 书刊`、`node dist/check/page.mjs developer 开发者`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`node dist/check/extra.mjs`、`xcrun swiftc -parse-as-library -module-cache-path "$PWD/dist/check/swift-cache" dist/check/webkit.swift -o dist/check/webkit`、`dist/check/webkit` 均退出 0。15 组 Chrome 样例和系统 WKWebView 验证通过，包含浅色与深色、标题首行定位、滚动、长标题换行与编辑、保存前的 Markdown 原文。简洁样式的标记和正文离左边的距离见下表，前后对照图在 `dist/check/spacing.png`。

| 窗口宽度 | 上一版标记 | 本轮标记 | 本轮标题和段落 | 本轮独立预览文字 |
| --- | --- | --- | --- | --- |
| 320、390 px | 1.81 px | 16 px | 40 px | 40 px |
| 820、1040 px | 4.69 px | 24 px | 48 px | 48 px |
| 1480 px | 21.36 px | 44 px | 68 px | 68 px |

### 第三轮复测与自审

- `./scripts/local.py stop`、`./scripts/local.py start --port 19193`、`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19193/healthz` 退出 0。本轮实例 PID `29039`，使用原样例笔记。`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项通过。`node dist/check/modes-round3.mjs` 退出 0，9 档窗口涵盖 720/721 与 1279/1280 px 临界值，分别检查所见即所得、分屏、独立预览、刷新后预览与内置 Markdown。右侧留白没有变化，分屏未新增缩进，内置 Markdown 保留原边距，笔记原文保持不变。
- `bash dist/check/web-test.sh vditor markdown-toolbar native-editors note-find note-tags workspace-tree` 退出 0。六组页面回归通过，包括 320 px 窄屏表格、笔记内查找、模式切换、图片、草稿和带 BOM、CRLF 的笔记保存与重开。
- `bash dist/check/native.sh mac`、`bash dist/check/native.sh ios`、`bash dist/check/native.sh android`、`python3 dist/check/normalize.py`、`git diff --exit-code -- apps/client`、`python3 dist/check/artifacts.py` 均退出 0。沿用上表入口，三端安装包引用 `Editor-b213bGLA.css` 和 `index-F_70RZll.css`。本地签名的 macOS 应用、v2 签名的 Android ARM64 APK 和未签名 iOS ARM64 IPA 校验通过。`bash dist/check/web-test.sh macos-local-test native-upgrade android-entry ios-entry` 退出 0，覆盖升级提示和客户端入口。移动端使用浏览器模拟，未在手机真机或模拟器运行。
- 对照本轮与主线完整差异自审，位置由工作区原边距和一份列宽定义，独立预览不依赖编辑器是否已加载。`git diff --check main`、`git merge-base --is-ancestor main HEAD`、`git diff --exit-code main -- services` 退出 0。未改动服务端和原生工程。沿用 `v1.17.1` 兼容评估，旧笔记、附件引用、SQLite 完整性和外键检查通过。升级只需替换静态资源或客户端，异常时恢复上一版，无需迁移数据。

## 第三轮交付

2026-12-30 `DELIVERED`。分支 `codex/bugfix-vditor-layout-20261230`，受测提交 `3f6f99e04e1869458bbe0fc44670694bd372f116`。`git diff --cached --check`、`git diff --check main..HEAD`、`git diff --exit-code HEAD -- apps`、`git merge-base --is-ancestor main HEAD` 退出 0。提交后复跑 `bash dist/check/web-test.sh vditor`、`node dist/check/page.mjs after 简洁`、`node dist/check/compare.mjs`、`python3 dist/check/artifacts.py`、服务状态及健康检查，均退出 0。已用原账号登录「山谷徒步.md」，确认新版边距并清理本轮替换的 Android 临时构建副本。保留原工作区、验收服务和新版安装包，等待用户验收，尚未合入 `main`。

## 用户验收

2026-12-30 18:44:45（北京时间）`ACCEPTED`。用户回复「验收通过」，确认第三轮标题标记与正文间距调整。受测提交 `3f6f99e04e1869458bbe0fc44670694bd372f116`，交付记录 `feeb7fc`。验收登记前工作区干净，`git diff --exit-code 3f6f99e HEAD -- . ':(exclude)docs/**'`、`git diff --check main..HEAD` 和 `git merge-base --is-ancestor main HEAD` 均退出 0。交付后实现保持不变，本地 `main` 可快进合并。

## 合并与清理

2026-12-30（北京时间）`MERGED`。受测提交 `3f6f99e`，交付记录 `feeb7fc`，验收记录及恢复点 `ca5321240ec566d9dbb87f745ae0594da1f12a49`。

- 18:44:59 执行 `git merge --ff-only codex/bugfix-vditor-layout-20261230`，本地 `main` 从 `f559baa` 快进到 `ca53212`。`git merge-base --is-ancestor` 确认受测提交与任务分支均已合入。`git diff --exit-code 3f6f99e main -- . ':(exclude)docs/**'` 和 `git diff --check f559baa..main` 均退出 0，代码与验收版一致。
- 合并后在原任务工作区复跑 `bash dist/check/web-test.sh vditor`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 与 `python3 dist/check/artifacts.py`，均退出 0。页面回归、121 项单测、三端样式资源和 SQLite 检查通过。
- 18:46:10 在原工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。PID `29039` 已退出，端口 `19193` 已无监听，健康检查连接返回 `curl` 退出码 7。
- 18:46:30 主工作区 `dist/accepted/FIX-20261230-vditor-layout/` 留存 Web、安装版前端、macOS 调试包、Android APK、未签名 iOS IPA、服务程序、截图和测试记录。`codesign --verify --deep --strict` 和 `unzip -tq` 通过。首次生成的校验清单少一处分隔空格，修正格式后 `shasum -a 256 --quiet -c SHA256SUMS` 校验 141 个文件通过。服务日志和样例数据在私有目录 `dist/acceptance-data/FIX-20261230-vditor-layout/` 单独留存，与原文件比对、1210 个文件的 SHA-256 校验、SQLite 完整性和外键检查均通过。两处归档仅保存在本机，Git 已忽略。
- 18:46:54 确认任务工作区干净、恢复点已保存后，`git worktree remove .worktrees/FIX-20261230-vditor-layout` 和 `git branch -d codex/bugfix-vditor-layout-20261230` 均退出 0。核对目录、工作区登记和本地分支已移除。主工作区原有两份设计文档的 Git 对象哈希未变。未推送或发布。
