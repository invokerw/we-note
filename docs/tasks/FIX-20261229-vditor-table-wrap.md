# FIX-20261229-vditor-table-wrap · Vditor 所见即所得表格换行

| 字段 | 内容 |
| --- | --- |
| 类型和登记日期 | `bugfix` · 2026-12-29 |
| 状态和验收 | `MERGED` · 任务分支验收通过，已合入本地 `main` |
| 影响端 | web / desktop / Android / iOS 共用的编辑区 |
| 基线 | `main` · `b7cc2f9aaeae0353129a7413f5ee2165dcac4d48` |
| 分支 | `codex/bugfix-vditor-table-wrap-20261229` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261229-vditor-table-wrap` |
| 服务 | 无服务端改动。独立验收实例已停止，原验收链接已失效 |

## 用户原始需求

> vditor markdown的所见即所得 table显示的时候我不希望有横着的滚动条

## 范围和验收条件

在个人设置 → 编辑与插件选中 Vditor Markdown，打开含序号、项目、长说明的 Markdown 表格，切到所见即所得。截图中表格底部出现横向滚动条，右侧内容超出正文。期望编辑区变窄时单元格内自动换行，各列仍可阅读和编辑。限定于 Vditor 的所见即所得模式，保持分屏、预览、其他编辑器及笔记原文不变。沿用 WorkspaceTheme 的 Ant Design ConfigProvider、Mantine AppShell 和 Vditor 原生编辑画布，不新增控件或调整工作区布局，布局迁移另行处理。

- [x] 宽屏和窄屏中，含中文长句、连续英文和行内代码的表格适应正文，表格与编辑区均不需横向滚动，不裁掉右侧文字。
- [x] 复核明暗主题、表头和正文、短表格与 Tab 导航，切换模式或重新打开后原文保持一致。
- [x] 浏览器回归、Web 与安装版构建验证，记录可直接验收的笔记和各平台验证范围。

## 兼容性与升级计划

上一正式版本为 `v1.16.1`（`b3a6da9`）。仅调整客户端排版，服务器的笔记读取、附件引用、权限、备份恢复、协议及数据结构均保持原样，无需迁移。最低版本沿用 `WENOTE_MIN_CLIENT_VERSION` 配置，低版本提示不变。发布前保留旧网页和安装包及例行备份，更新网页静态资源和安装版，用已有表格笔记核对换行与原文。异常时恢复旧资源和客户端，保留服务器数据。发布说明列入所见即所得表格换行修复。

## 进展和验证

- 2026-12-29 `PLANNED`。从本地 main 建立独立任务，主工作区原有两份设计文档未带入。
- 2026-12-29 `IN_PROGRESS`。先用 `./scripts/local.py start --port 19072` 构建基线，为 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19072 node apps/web/tests/vditor.mjs` 增加真实浏览器回归。复现后调整样式，执行 `npm run build --prefix apps/web`、相关单元与浏览器测试，并构建 macOS、Android 和 iOS 客户端。已检查 macOS 上安装有 Android Studio 和 Xcode 27.3。
- 基线。`git diff --exit-code v1.16.1 main -- apps/web services/api` 对应的源码无差异。`./scripts/local.py start --port 19072`、`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 和 `node --check apps/web/tests/vditor.mjs` 均退出 0。Vditor 的 `.vditor-reset table td, .vditor-reset table th` 通过 `white-space: nowrap` 禁止换行。
- 失败测试。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19072 node apps/web/tests/vditor.mjs` 退出 1。在 1560 × 894 的 Chrome 页面上，表格内容比可见区域宽 630 px。测试还测量正文、单元格和表格右边界，覆盖 390 px 窄屏。
- 第一轮。给表头及单元格设置 `white-space: pre-wrap`，沿用编辑区的 `overflow-wrap: anywhere`。`npm run build --prefix apps/web`、同一地址的 `node apps/web/tests/vditor.mjs` 均退出 0。`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，118 项通过，沙箱阻止测试用 Vite 监听热更新端口，后续在允许监听的环境重测。
- 自审。`node dist/check/preview.mjs first` 退出 0。Chrome 登录、重开、切换模式和原文核对通过。1400、1040、390 和 320 px 下三列表格均无水平溢出。额外测量 320 px 时的八列表格，左右各 13 px 内边距导致表格仍超出 43 px。补充多列回归和窄屏内边距适配。
- 多列失败测试。`node --check apps/web/tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19072 node apps/web/tests/vditor.mjs` 退出 1，320 px 的第 2 张表格超出 43 px。`CANDIDATE=… node dist/check/preview.mjs <sample|compact|readable|fit>` 四次退出 0。复核短表头在长说明旁被压成单字的问题。根据表格可用宽度调整水平内边距，在支持 `sibling-count()` 的浏览器中为短表头预留空间，并随列数降低下限。其他浏览器按原生列宽换行。
- 打包准备。`bash dist/check/mobile/rust.sh`、`source dist/check/mobile.sh && rustup target list --installed` 退出 0，Rust 1.100.0 及 macOS、iOS、Android ARM64 目标均在任务目录。Android SDK 和 NDK 下载超时后停止 `python3 dist/check/mobile/android.py` 和 `python3 dist/check/mobile/ranges.py`（退出 143），改为对已保存文件分段续传及校验。

## 复测与自审

以下命令在任务 worktree 运行，常规浏览器测试设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19072`。

- `npm run build --prefix apps/web`、在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*.test.mjs` 退出 0。118 项全部通过，重测无端口错误。`node apps/web/tests/<名称>.mjs` 的 `vditor`、`markdown-toolbar`、`note-find`、`native-editors`、`theme` 均退出 0。表格回归随 `vditor.mjs` 接入 `node tests/e2e/desktop.mjs --browser`。本轮单独运行受影响的用例。
- `node dist/check/preview.mjs final`、`xcrun swiftc -parse-as-library dist/check/webkit.swift -o dist/check/webkit && dist/check/webkit` 均退出 0。在 Chrome 和 macOS 系统 WKWebView 中打开同一验收笔记，1400、1040、390、320 px 四档下，三列长文本、两列短表、连续英文和八列表格的横向溢出均为 0 px。Chrome 核对明暗外观、切换模式、重新打开和源码一致，截图在 `dist/check/final-*.png`。
- `node dist/check/vditor-v1161.mjs` 退出 0。此脚本使用 `git show v1.16.1:apps/web/tests/vditor.mjs`，只修正本地模块引用路径。旧版两列表格、带 BOM 和 CRLF 的原文、图片引用、草稿恢复、Tab 导航及保存重开通过。未接触正式库或生产备份。
- `cd services/api && go test ./internal/httpapi -run 'ClientVersion' -count=1` 退出 0。`node apps/web/tests/native-upgrade.mjs` 退出 0，覆盖可选和强制提示。首次 `node apps/web/tests/client-upgrade.mjs` 在未设置最低版本的验收服务退出 1，旧请求返回 200。用独立临时数据启动 `dist/local/wenote-api -addr 127.0.0.1:54991 -min-client-version 1.1.0` 并指定本轮网页与本机升级地址，`WENOTE_TEST_ORIGIN=http://127.0.0.1:54991 node apps/web/tests/client-upgrade.mjs` 退出 0，过期请求返回 426、提示刷新且刷新后恢复。已停止该临时进程，保留 19072 默认配置。
- 自审覆盖账本、任务文档、样式及新增浏览器用例。所见即所得复用 `.vditor-document .vditor-reset` 和正文的长单词换行规则。表格继续自动分配各列宽度，保留空白、显式换行、表格边框和主题底色。未隐藏溢出或修改 Markdown 序列化。分屏和预览使用单独的 `.vditor-reading`。对无法再压缩的超多列或固定尺寸内容保留 Vditor 的滚动能力，避免裁掉内容。多列优化后的复测见上文。

## 客户端与验收环境

环境为 macOS 27.0、Node 26.13.0、Android Studio JBR、Xcode 27.3。`source dist/check/mobile.sh && python3 dist/check/mobile/resume.py` 退出 0，按本机留存的 Google 软件包清单校验 Android NDK 27.2.12479018、Build Tools 37 和命令行工具。各平台均从本 worktree 构建，以下路径相对本目录。

| 客户端 | 命令与结果 | 产物及使用说明 |
| --- | --- | --- |
| Web | `npm run build --prefix apps/web` 退出 0 | `apps/web/dist`，在下方网页验收 |
| macOS | `bash dist/check/build-mac.sh` 退出 0，调用 `npm exec -- tauri build --ci --debug --bundles app` 并指定独立标识 `com.wenote.desktop.localtest.tablewrap` 和端口 19072。`codesign --verify --deep --strict`、`plutil` 校验通过 | `open 'target/debug/bundle/macos/WeNote Table Preview.app'`，仅本地签名，未公证，连接本机验收服务 |
| Android | `bash dist/check/build-android.sh` 退出 0，调用 `npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".tablewrap"}}}'`。`apksigner verify --verbose`、`aapt dump badging`、压缩结构和原生库检查通过，v2 签名、`com.wenote.desktop.tablewrap`、`arm64-v8a` | `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，`adb reverse tcp:19072 tcp:19072` 后选 `http://127.0.0.1:19072` |
| iOS | `bash dist/check/build-ios.sh` 退出 0，调用 `npm run ios --prefix apps/client`。压缩结构、plist 及 `lipo -verify_arch arm64` 通过，`com.wenote.ios`、`iPhoneOS`、ARM64 | `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 未签名，仅用于打包验证，真机安装需签名和可达的服务地址 |

- `node apps/web/tests/<名称>.mjs` 的 `android-entry`、`ios-entry`、`macos-local-test` 均退出 0，安装版前端使用模拟原生桥。`cmp` 核对网页和安装版 `static/Editor-C7Aa8Gsb.css` 一致。未在原生应用窗口、手机模拟器或真机内操作。构建保留既有分块体积、Java 旧目标及 Xcode 屏幕方向警告。
- `python3 dist/check/normalize.py` 逐项核对和还原打包工具临时写入的 Android 后缀、Xcode 名称引号和版本号。`git diff --exit-code -- apps/client`、`git diff --check` 均退出 0。测试脚本、日志、示例账号凭据及产物均保留在本机忽略目录。
- 在本目录执行 `./scripts/local.py start --port 19072` 启动服务。`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19072/healthz` 均退出 0，PID `21379`，健康状态 `ok`。日志 `dist/local/server.log`，数据 `services/api/data`，验收通过后运行 `./scripts/local.py stop`。
- 普通用户 `table-wrap@example.invalid` 已通过浏览器登录[验收笔记](http://127.0.0.1:19072/?vault=2n7w66m1&note=file_77b96c75218b6e797a8a401919a915cc)。首次使用此浏览器时，在「个人设置 → 编辑与插件」选中「Vditor Markdown」。打开「表格换行.md」的所见即所得模式，缩窄窗口，检查右侧内容是否完整，按 Tab 切换单元格，再切到分屏核对源码。

## 首轮交付

2026-12-29 `DELIVERED`。任务分支 `codex/bugfix-vditor-table-wrap-20261229`，受测提交 `ea6c4c15458b9d20e5c12647644e86d0cbcaf722`。`git diff --cached --check`、`git diff --check main..HEAD` 退出 0。提交后复跑 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19072 node apps/web/tests/vditor.mjs`、`dist/check/webkit`、`./scripts/local.py status` 和健康检查均退出 0。已清理仅用于下载的 Android 压缩包和分片，保留本机工作区、工具链、客户端和示例服务，等待用户验收。尚未合入 main。

## 用户验收

2026-12-29 16:16:54 `ACCEPTED`。用户回复「验收完毕」，确认受测提交 `ea6c4c15458b9d20e5c12647644e86d0cbcaf722`，交付记录为 `5bf8412`。验收登记前任务工作区干净，`git diff --exit-code ea6c4c1 HEAD -- . ':(exclude)docs/**'`、`git diff --check main...HEAD` 和 `git merge-base --is-ancestor main HEAD` 均退出 0，可以快进合并。

## 合并与清理

以下时间均为 2026-12-29 北京时间。

- 16:17:19 在主工作区执行 `git merge --ff-only codex/bugfix-vditor-table-wrap-20261229`，本地 `main` 从 `b7cc2f9` 快进至验收提交 `0475084c3f8ae43d9896db8c99844c0708edb343`。`git merge-base --is-ancestor` 确认受测提交 `ea6c4c1`、交付记录 `5bf8412` 和任务分支均已合入。`git diff --exit-code ea6c4c1 main -- . ':(exclude)docs/**'` 和 `git diff --check b7cc2f9..main` 均退出 0，代码与验收版本一致。
- 16:17:48 在主工作区 `dist/accepted/FIX-20261229-vditor-table-wrap/` 留存网页、macOS 调试包、Android 调试 APK、未签名 IPA、服务程序、5 张截图和 17 份验证日志。两个 ZIP 通过 `unzip -tq`，移动包、服务程序及截图通过 `cmp`，`shasum -a 256 -c SHA256SUMS` 核对 27 个文件通过。
- 16:18:14 在任务工作区核对 PID `21379` 后执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。`lsof` 确认端口 19072 已无监听，`curl` 退出 7。16:18:28 验收数据与服务日志归档至主工作区私有目录 `dist/acceptance-data/FIX-20261229-vditor-table-wrap/`。`diff -qr`、318 个文件的 SHA-256 校验、SQLite 只读完整性与外键检查均通过。两处归档仅在本机留存，Git 已忽略。
- 16:18:53 确认任务工作区干净且已保存恢复引用 `0475084`，执行 `git worktree remove .worktrees/FIX-20261229-vditor-table-wrap` 和 `git branch -d codex/bugfix-vditor-table-wrap-20261229` 均退出 0。已核对任务目录、工作区登记和本地任务分支均已清理。主工作区原有两份设计文档的 SHA-256 与合并前一致。未推送或发布。
