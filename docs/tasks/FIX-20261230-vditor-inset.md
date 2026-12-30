# FIX-20261230-vditor-inset · Vditor 所见即所得与预览左对齐

| 字段 | 内容 |
| --- | --- |
| 类型和登记日期 | `bugfix` · 2026-12-30 |
| 状态和验收 | `MERGED` · 任务分支验收通过，已合入本地 `main` |
| 影响端 | web / desktop / Android / iOS 共用的 Markdown 画布 |
| 基线 | `main` · `20191f111263605843f741d2bdf52f8d2e6c886f` |
| 分支 | `codex/bugfix-vditor-inset-20261230` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-vditor-inset` |
| 服务端 | 无服务端修改，独立验收服务已停止，原验收链接已失效 |

## 用户原始需求

> 我希望 vditor的所见即所得内容更靠左一点，和预览一样就好，你看着调整下

## 范围和验收条件

在个人设置 → 编辑与插件选择 Vditor Markdown，打开有标题和普通段落的笔记，在所见即所得与预览之间切换。原版编辑时正文比预览靠右，期望以预览现有的左边距为准。限制在编辑画布排版，保留分屏、预览、其他编辑器、工具栏和原文。沿用 WorkspaceTheme 的 Ant Design ConfigProvider、工作区 Mantine AppShell 和 Vditor 编辑面，不新增控件或改动布局框架，布局迁移另行处理。

- [x] 在同一篇笔记中，宽屏和窄屏的所见即所得标题与普通段落起点分别和预览一致，误差不超过 1 CSS 像素。
- [x] 检查浅色和深色外观，标题标记不遮挡正文，保留表格换行及编辑、切换模式和原文保存行为。
- [x] 浏览器回归接入日常测试，交付可登录的示例笔记和各端构建验证结果。

## 兼容性与升级计划

上一正式版本 `v1.17.0`（`77a4345`）。仅修改客户端样式，沿用服务端笔记读写、附件引用、权限、备份恢复及协议，无需迁移。最低版本沿用 `WENOTE_MIN_CLIENT_VERSION`，低版本提示不变。保留现有静态资源、客户端包和例行备份，更新网页和安装包后用旧版笔记切换模式检查对齐及原文。若异常，恢复旧静态资源和客户端包，保留服务器数据。发布说明列为 Vditor 编辑与预览对齐修复。

## 进展和验证

- 2026-12-30 `PLANNED`。从本地 `main` 创建独立任务，未带入主工作区两份未提交的文档。
- 2026-12-30 `IN_PROGRESS`。macOS 已安装 Android Studio、Xcode 27.3、Chrome 和 Node 26.13.0。计划用 `./scripts/local.py start --port 19081` 启动基线，在 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19081 node apps/web/tests/vditor.mjs` 中先复现偏移，再调整样式。重建 Web 后验证浏览器、相关模块和三端安装包，保留分支和服务供验收。
- 基线。`git diff --exit-code v1.17.0 main -- apps services`、`./scripts/local.py start --port 19081`、`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`node --check apps/web/tests/vditor.mjs` 均退出 0。Web 和服务端与上一正式版本源码相同。
- 失败测试。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19081 node apps/web/tests/vditor.mjs` 退出 1。390、1040、1560 px 的 Chrome 窗口里，标题和段落距编辑面左侧为 19.5、130、214 px，预览为 16、24、44 px。编辑面按 52rem 居中，预览用工作区的 `--reading-inset`。用例已在日常入口 `node tests/e2e/desktop.mjs --browser` 内。
- 首轮。`node dist/check/preview.mjs before` 退出 0，用原版网页创建「看山手记.md」并留存截图。将编辑区水平内边距改用预览的 `--reading-inset` 后，`npm run build --prefix apps/web`、上述 `vditor.mjs` 和 `node dist/check/preview.mjs first` 均退出 0。自审对比九档窗宽截图及测量结果，发现 Vditor 的 H1、H2 等标记固定向左伸出 29 px，边距为 16 和 24 px 时分别裁去 13 和 5 px。补测标记位置。
- 标记回归。`node --check apps/web/tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19081 node apps/web/tests/vditor.mjs` 退出 1。640 px 窗口的标题标记超出左边缘 13 px，和首轮截图一致。
- 调整标记。中等宽度缩短标记的负边距，手机布局隐藏标记，保留宽屏位置。`npm run build --prefix apps/web`、`node dist/check/preview.mjs final`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，121 项全过。设置上述 `WENOTE_TEST_ORIGIN` 的 `node apps/web/tests/<名称>.mjs` 中，`vditor`、`markdown-toolbar`、`note-find`、`native-editors` 退出 0。独立的 `theme` 退出 1，在尚未载入 Vditor 时断言旧版侧栏宽度为 202 px，实际为 64 px，另用原版复查。
- 去重时 `npm run build --prefix apps/web` 退出 0，但构建器略去了直接嵌套在伪元素内的手机选择器。给 `vditor.mjs` 增加手机应收起标记的断言，按上述命令复跑退出 1，640 px 下标记仍存在。改为对区块元素复用选择器，分别设置其标记。

## 最终复测与自审

以下命令在本任务 worktree 执行。常规浏览器回归指定 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19081`。

- `node --check apps/web/tests/vditor.mjs`、`npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项通过。`node apps/web/tests/<名称>.mjs` 的 `vditor`、`workspace-tree`、`markdown-toolbar`、`native-editors`、`note-find`、`note-tags` 均退出 0，含表格换行与 Tab、三种模式、带 BOM 和 CRLF 的笔记保存重开、图片引用、草稿恢复及主题切换。
- `node dist/check/preview.mjs final` 退出 0。Chrome 在 320、390、640、720、820、1040、1279、1280、1560 px 的浅色和深色页面上，标题、段落、表格起点均与预览一致，左右留白相同，横向溢出为 0。1560 px 窗口的左边距由 214 降至 44 px。`node dist/check/focus.mjs` 初次查找已选的「简洁」按钮超时，改为直接测量当前样式后退出 0，专注模式下简洁、书刊、开发者的正文起点均为 44 px。截图在 `dist/check/before-*.png` 和 `dist/check/final-*.png`。
- `xcrun swiftc -parse-as-library -module-cache-path "$PWD/dist/check/swift-cache" dist/check/webkit.swift -o dist/check/webkit` 和 `dist/check/webkit` 退出 0。macOS 系统 WKWebView 读取同一篇笔记，1560、1040、640、390、320 px 下，编辑及预览的左边距依次为 44、24、16、16、16 px，未出现裁切和横向溢出。
- 旧测试对照。`git archive v1.17.0 apps/web` 导出后，`npm run build --prefix dist/check/v1170/apps/web` 首次因缺少随包引用的笔记助手技能退出 1，补齐该标签的 `skills` 后退出 0。`python3 dist/check/compat.py` 退出 0，原版与本轮的 `theme.mjs:83` 均退出 1，实际三栏宽度均为 64、288、1548 px，测试仍期望 202、313、1385 px。该独立脚本未纳入日常浏览器入口，本轮未修改文件树或放宽旧断言。当前布局的 `workspace-tree.mjs` 通过。
- 上述对照脚本另开临时服务，指定 `-min-client-version 1.1.0`，运行 `node apps/web/tests/client-upgrade.mjs` 退出 0，过期页面请求返回 426 并提示刷新，刷新恢复。两个临时服务均已停止。用原版创建的「看山手记.md」核对新页面切换模式、重新打开和原文字节。未接触生产库和生产备份。
- 自审。编辑画布复用预览横向留白，保留上下间距、工具栏和分屏源码的行号区域。标题、链接定义和脚注的边栏标记共享适配规则。中等窗口内标记完整，手机或编辑区不超过 600 px 时收起，正文不随标记移动。窗口测试等待布局切换后再测量。复查 `git diff --check`、`git diff --exit-code -- apps/client` 退出 0，打包时临时生成的 Xcode 和 Gradle 配置已按基线逐项核对还原。

## 客户端与验收环境

macOS 27.0 ARM64，Android Studio JBR、Xcode 27.3。`bash dist/check/mobile/rust.sh`、`source dist/check/env.sh && python3 dist/check/mobile/android.py` 退出 0。任务目录内准备 Rust 1.100.0 和三端目标。Android 工具下载部分超时后分段续传，按本机 Google 清单校验 Build Tools 37、命令行工具和 NDK 27.2.12479018，已清理下载分片及压缩包。打包保留原有分块体积、iOS 屏幕方向及 Android 构建插件与 Java 目标版本警告。

| 平台 | 命令和校验 | 客户端入口 |
| --- | --- | --- |
| Web | `npm run build --prefix apps/web` 退出 0 | `apps/web/dist`，从下方验收链接打开 |
| macOS | `bash dist/check/build-client.sh mac` 退出 0，执行 `npm exec -- tauri build --ci --debug --bundles app`，独立标识 `com.wenote.desktop.localtest.inset`、端口 19081。`codesign --verify --deep --strict` 及 `plutil` 通过 | `open 'target/debug/bundle/macos/WeNote Inset Preview.app'`，本地签名，未公证 |
| Android | `bash dist/check/build-client.sh android` 退出 0，执行 `npm run android --prefix apps/client -- --debug` 并追加独立调试后缀 `.inset`。`apksigner verify --verbose`、`aapt dump badging` 和包内原生库校验通过，v2 签名、`com.wenote.desktop.inset`、`arm64-v8a` | `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，`adb reverse tcp:19081 tcp:19081` 后选本机服务 |
| iOS | `bash dist/check/build-client.sh ios` 退出 0，执行 `npm run ios --prefix apps/client`。压缩包、plist、`lipo -verify_arch arm64` 验证通过，`com.wenote.ios`、`iPhoneOS`、ARM64 | `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 未签名，真机安装需签名及可达的服务地址 |

- `node apps/web/tests/<名称>.mjs` 的 `native-upgrade`、`macos-local-test`、`android-entry`、`ios-entry` 均退出 0，覆盖可选及强制升级提示、安装版入口和手机编辑切换。使用项目的模拟原生接口，未在原生应用窗口、模拟器或真机上操作。`python3 dist/check/artifacts.py` 首次因 IPA 包内有多个无扩展名文件退出 1，改按 `CFBundleExecutable` 定位后退出 0。三端二进制均含网页同版的 `Editor-BzLitnBn.css`，`cmp` 核对网页与安装版样式通过，SQLite 完整性、外键检查通过。
- `./scripts/local.py start --port 19081` 启动，`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19081/healthz` 退出 0。PID `21199`，日志 `dist/local/server.log`，数据 `services/api/data`。验收期间保持运行，确认通过后在本 worktree 执行 `./scripts/local.py stop`。
- 普通用户 `inset@example.invalid` 已验证可登录[验收笔记](http://127.0.0.1:19081/?vault=a3jbhgf9&note=file_0acdfbd91bb79ba43d7b4b6d967f7f01)。首次在此浏览器使用时，在「个人设置 → 编辑与插件」选择「Vditor Markdown」。打开「看山手记.md」，切换「所见即所得」与「预览」并调整窗口宽度，比较标题、段落和表格的左边缘。无需 GM。

## 首轮交付

2026-12-30 `DELIVERED`。在 `codex/bugfix-vditor-inset-20261230` 交付受测提交 `eb481c1544790d517e2cb83eb4d2e8e543afd13e`。已逐项自审四个文件。`git diff --cached --check`、`git diff --check main..HEAD` 退出 0。提交后复跑 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19081 node apps/web/tests/vditor.mjs`、`node dist/check/preview.mjs final`、`python3 dist/check/artifacts.py`、服务状态与健康检查，均退出 0。保留任务分支、worktree、验收实例与客户端包，等待用户确认，尚未合入 `main`。

## 用户验收

2026-12-30 12:36:02 `ACCEPTED`。用户回复「验收完毕」，确认受测提交 `eb481c1544790d517e2cb83eb4d2e8e543afd13e`，交付记录为 `f526789`。验收登记前任务工作区干净，`git diff --exit-code eb481c1 HEAD -- . ':(exclude)docs/**'`、`git diff --check main...HEAD` 和 `git merge-base --is-ancestor main HEAD` 均退出 0，可以快进合并。

## 合并与清理

以下时间均为 2026-12-30 北京时间。

- 12:36:18 在主工作区执行 `git merge --ff-only codex/bugfix-vditor-inset-20261230`，本地 `main` 从 `20191f1` 快进到验收记录 `531343f6a25c974e203c9562b7c2b0c13f7c9c47`。`git merge-base --is-ancestor` 确认受测提交 `eb481c1`、交付记录 `f526789` 和任务分支均已合入。`git diff --exit-code eb481c1 main -- . ':(exclude)docs/**'` 和 `git diff --check 20191f1..main` 均退出 0，代码与验收版本一致。
- 12:36:50 `python3 dist/check/artifacts.py` 复核通过。主工作区 `dist/accepted/FIX-20261230-vditor-inset/` 留存网页、macOS 调试包、Android 调试 APK、未签名 IPA、服务程序、24 张对比截图及 42 份日志。两个 ZIP 通过 `unzip -tq`，移动包、服务程序、截图和日志通过 `cmp`，`shasum -a 256 -c SHA256SUMS` 校验 71 个文件通过。
- 12:37:05 核实任务实例 PID `21199` 和健康状态后，在任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。`lsof` 确认端口 19081 已无监听，`curl` 退出 7。12:37:18 将验收数据与服务日志保存在主工作区私有目录 `dist/acceptance-data/FIX-20261230-vditor-inset/`。`diff -qr`、日志比对、383 个文件的 SHA-256 校验、SQLite 只读完整性与外键检查均通过。两处归档仅在本机留存，Git 已忽略。
- 12:37:44 确认任务工作区干净，已保存恢复引用 `531343f`。`git worktree remove .worktrees/FIX-20261230-vditor-inset` 和 `git branch -d codex/bugfix-vditor-inset-20261230` 均退出 0。已核对任务目录、工作区登记和本地任务分支均已清理，主工作区原有两份设计文档的 SHA-256 与合并前一致。未推送或发布。
