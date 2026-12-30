# FIX-20261230-sidebar-headers · 标签和回收站的侧栏顶部

## 登记

| 字段 | 内容 |
| --- | --- |
| 类型、状态 | `bugfix` · `MERGED` |
| 日期、影响端 | 2026-12-30 · Web、桌面与安装版平板布局（Android、iOS 共用前端） |
| 基线 | `main` · `20191f111263605843f741d2bdf52f8d2e6c886f` |
| 分支、验收方式 | `codex/bugfix-sidebar-headers-20261230` · 任务分支验收 |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-sidebar-headers` |
| 服务 | 无服务端改动。验收实例 `127.0.0.1:19136` 已停止，以下入口与命令留作验收记录。 |

## 需求与复现

> 标签与回收站的新建太靠上了。标签是不是也应该有搜索笔记这个框。回收站应该没有上面的我的分享向上的数东西吧。你看看问题，先不改代码

> 好，开始修改吧

宽屏从「笔记」切换到「标签」或「回收站」。两处都缺少顶部搜索行，导致「新建」上移到窗口顶边。回收站还保留了撰写和分享入口。

## 范围与验收条件

- [x] 网页和安装版非手机布局中，标签、笔记、最近、加星的「搜索笔记」和「新建」位置一致，标签保留原有日记、分享和库名行。
- [x] 上方输入按当前库搜索笔记，结果可见。下方「筛选标签」单独过滤标签，点选标签和返回仍保留筛选与滚动位置。清空从标签列表发起的搜索可回到该列表。
- [x] 回收站从有顶部间距的库名行开始，仅保留库名和切换能力。隐藏普通搜索、新建、上传或导入、日记、日历、我的分享、分隔线及无关的建库和文件树菜单。标题、列表、预览、恢复、清空和退出回收站照常工作。
- [x] 复查宽屏、窄屏、浅色、深色。手机保留原有顶部标题、更多菜单和底栏，不改变手机导航。保留搜索快捷键和笔记数据。

复用 `LibraryPanes` 中的 `SearchField`、Ant Design `Button`、标签 `Input`、库选择 `Choice` 和 `WorkspaceTheme` 下的 `ConfigProvider`。沿用 Mantine `AppShell` 与工作区布局，不新增组件库或迁移布局。排除编辑器、服务端、索引及协议改动。

## 兼容性与升级计划

以已发布的 `v1.17.0`（`77a4345`）为基线。只改共用前端显示和搜索交互，保持服务器、存储、同步、文件引用、阅读权限和恢复路径，最低客户端版本与低版本升级提示不变。先在原版创建样例库、带标签的笔记和回收站记录，再重建并替换前端，复查同一批数据的搜索与预览。无需迁移，发布前按原流程备份，失败时回退 Web 静态文件和安装版到 v1.17.0，沿用数据目录。release 说明列出标签搜索和回收站侧栏调整。

## 计划与状态记录

- 2026-12-30 `PLANNED`。根据截图及已确认的布局登记，从 main 单独建分支。主工作区原有文档改动未带入。
- 在原有标签与回收站浏览器用例中添加布局、交互断言，先在基线上运行，再调整共享界面。以 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19136 node apps/web/tests/<脚本>.mjs` 检查真实页面，复测搜索、工作区和本地客户端。构建 Web、macOS 测试应用、Android APK 和 iOS IPA，记录验证与自审结果。
- 2026-12-30 `IN_PROGRESS`。用户确认开始修改。准备独立实例与失败测试。

## 测试记录

本节命令在任务工作区执行，联网浏览器用例使用 `export WENOTE_TEST_ORIGIN=http://127.0.0.1:19136`。

- 基线 `npm ci --prefix apps/client --offline --no-audit --no-fund`、`./scripts/local.py start --port 19136`、`node dist/check/preview.mjs --seed` 均退出 0。用浏览器登录验收账号，样例库 Main 有 4 篇可读、2 篇已删除笔记，截图 `dist/check/before-{tags,trash}.png`。
- 红阶段 `node --test --test-name-pattern='标签页的搜索|回收站从库名' apps/web/tests/library-ui.mjs` 退出 1。初次「加星」同时匹配文档与导航按钮，限定到导航后复跑退出 1。标签新建按钮实测 y=0，笔记页为 57。回收站库名行 y=125，预期 13。`node apps/web/tests/note-tags.mjs` 退出 1，筛选「#官网」后上方无可见搜索框。
- 绿阶段 `npm run build --prefix apps/web`、上述两组用例、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项单测通过。`node dist/check/preview.mjs` 退出 0，使用原版样例库重新登录，新建按钮在标签与笔记页均为 y=57，回收站库名行 y=13。原有笔记、标签及已删除内容预览可读。`git diff --exit-code v1.17.0 -- services/api crates` 退出 0。
- 在任务服务逐组执行 `node apps/web/tests/<名称>.mjs`，以下 14 组均退出 0。`library-ui`（24 项）、`note-tags`、`library-search`、`trash`、`workspace-tree`、`local-trash`、`personal-settings`、`quick-search`、`journal-calendar`、`desktop-storage`、`android-entry`、`ios-entry`、`macos-local-test`、`batch-library`。覆盖组合标签、查询、切库、草稿、预览、取消、恢复、清空与权限、手机导航和文件多选。日志在 `dist/check/`。
- `node dist/check/layouts.mjs` 退出 0。在 1440×900、1040×560、820×800、721×670、390×844、320×650 窗口检查两种外观。60 个同前缀标签滚动后，顶部搜索正文或输入完整标签，返回后筛选词和滚动位置均恢复。手机宽度保留原有标签标题、筛选和底栏。`node dist/check/native-sidebar.mjs` 退出 0，临时 macOS 测试应用使用系统 WebView、独立标识和本地测试账户，实测同步、正文搜索、返回标签、回收站和恢复普通侧栏，位置 57 / 13。测试脚本只注入临时应用，交付包使用原始构建资产。

## 自审与复测

- 顶部留白由非手机文件树容器统一提供。检查 `main.tsx` 和 `desktop.tsx` 的库名行，回收站保留当前库或切库下拉框。建库加号与更多菜单按视图渲染，回收站预览、权限和清空操作保持原路径。手机更多入口保持可用。
- 直接输入、点选标签复用已有的返回记录。标签列表打开时，快捷键聚焦上方搜索框，输入内容后才转入结果。核对了清空时的焦点、当前库搜索范围及从正文点击标签时的返回目标。补充了桌面顶部留白、快捷键和安装版本地库的导入入口断言。执行 `bash dist/check/browser-suite.sh note-tags local-trash library-ui` 退出 0，三组均通过。新增用例沿用 `tests/e2e/desktop.mjs` 已调用的脚本。
- 复查本轮完整差异，仅保留共用前端、两端入口、样式、回归测试、任务和账本。逐项核对并撤回打包生成的 Android 调试后缀、Xcode 产品名引号和构建号变化。`git diff --exit-code -- apps/client`、`git diff --check` 均退出 0。未修改主工作区既有产品设计和标签文档。

## 验收环境与构建产物

所有路径相对于本任务 worktree。服务命令 `./scripts/local.py start --port 19136`，PID `21410`。`./scripts/local.py status` 和 `curl --noproxy '*' -fsS http://127.0.0.1:19136/healthz` 均退出 0。日志 `dist/local/server.log`，数据 `services/api/data`，停止命令 `./scripts/local.py stop`。验收期间保持运行。

- 网页构建位于 `apps/web/dist`。[打开 Main](http://127.0.0.1:19136/?vault=1rr94smm)，普通账号 `sidebar-check@example.invalid` 已从登录表单验证，密码随交付消息提供。浅色、深色截图为 `dist/check/light-tags.png`、`dist/check/light-trash.png`、`dist/check/dark-tags.png`、`dist/check/dark-trash.png`。
- macOS ARM64 运行 `bash dist/check/build-mac.sh` 和 `bash dist/check/verify.sh mac` 退出 0。使用 `npm exec -- tauri build --ci --debug --bundles app` 及独立标识 `com.wenote.desktop.localtest.sidebar`、端口 19136，包含 `npm run build:desktop`。`codesign --verify --deep --strict`、标识和架构检查通过。运行 `open "target/debug/bundle/macos/WeNote Sidebar Preview.app"`。独立本地调试包，未公证。
- 移动构建在 macOS 检查到 Android Studio 和 Xcode 27.3。使用项目已有的第三方工具链缓存，在任务目录独立准备 Rust 1.100.0 的 ARM64 交叉编译目标、Android SDK 和 NDK，按 SDK 清单校验压缩包。`source dist/check/mobile.sh && python3 dist/check/prepare-tools.py` 初次因系统 Python 3.9 缺少 `file_digest` 退出 1，改为分块校验后退出 0。
- Android 执行 `bash dist/check/build-android.sh`（`npm run android --prefix apps/client -- --debug` 加隔离后缀 `.sidebar`）及 `bash dist/check/verify.sh android` 均退出 0。`apksigner` 验证 v2 签名，`aapt` 确认包名 `com.wenote.desktop.sidebar`，仅 `arm64-v8a`。安装命令 `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。可用 `adb reverse tcp:19136 tcp:19136` 后连接 `http://127.0.0.1:19136`。
- iOS 执行 `source dist/check/mobile.sh && npm run ios --prefix apps/client`、`bash dist/check/verify.sh ios` 均退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` ZIP 完整，标识 `com.wenote.ios`，平台 `iPhoneOS`、架构 ARM64。设备包未签名，需签名后安装。两端均通过打包及浏览器模拟的安装版入口测试，本轮未运行移动模拟器或真机。

## 手工验收

1. 网页或 macOS 验收版登录，进入 Main，在笔记、最近、加星和标签间切换。观察顶部「搜索笔记」「新建」与上传或导入按钮保持原位。
2. 在「筛选标签」输入「项目」，上方搜索「书单」。列表应显示「书单.md」。清空或点「‹ 标签」，仍只显示过滤后的「#项目」。点标签可看到两篇笔记，再返回。
3. 打开回收站。库名行上方有留白，下面直接显示回收站标题和列表。网页可预览「旧草稿.md」，安装版显示本机回收站，首次可能为空。回到笔记页可再次新建、导入和打开日历。

## 交付记录

2026-12-30 `DELIVERED`。验收分支 `codex/bugfix-sidebar-headers-20261230`，受测提交 `40f86b7`。提交后 `git diff --check HEAD^ HEAD`、`git diff --exit-code v1.17.0 -- services/api crates apps/client`、`node --test --test-name-pattern='标签页的搜索|回收站从库名' apps/web/tests/library-ui.mjs`、`node dist/check/preview.mjs`、`./scripts/local.py status` 和健康检查均退出 0。验收账号可登录，上述两种外观复核通过。保留本工作区、分支、客户端与服务，等待用户验收。未合入 main，未推送。

## 用户验收

2026-12-30 12:36（北京时间）`ACCEPTED`。用户回复「验收完毕」，确认本轮标签和回收站侧栏修复通过。受测提交为 `40f86b7`，交付记录为 `f4e0fc5`。`git diff --exit-code 40f86b7 HEAD -- . ':(exclude)docs/**'` 和 `git diff --check main...HEAD` 均退出 0，受测代码与交付版本一致。

## 合并前集成复测

- 本地 `main` 已合入 Vditor 正文对齐修复。首次 `git merge --ff-only codex/bugfix-sidebar-headers-20261230` 退出 128。回到任务工作区运行 `git merge --no-commit --no-ff main`，退出 1，唯一冲突是开发账本首行并行新增两项任务。保留双方记录，代码无冲突。
- 集成 `531343f` 后，`npm run build --prefix apps/web`、`cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，121 项通过。对比验收服务首页与构建文件一致。`bash dist/check/browser-suite.sh library-ui note-tags trash local-trash library-search`、`bash dist/check/browser-suite.sh vditor` 和 `node dist/check/preview.mjs` 均退出 0。浅色和深色的标签与回收站 4 张截图与交付时逐字节相同，笔记与标签的新建按钮均为 y=57，回收站库名行为 y=13。
- 复测期间 `main` 增加编辑器任务归档 `c7e09ef`，仅更新文档。用 `git write-tree` 保留复测快照，`git merge --abort` 退出 0，在干净的任务工作区重新集成最新 `main`。仍只有账本冲突，保留侧栏 `ACCEPTED` 与编辑器 `MERGED` 两条记录。`git diff --exit-code` 对比快照与最终集成内容，除编辑器归档与账本外一致。逐项核对侧栏实现与回归测试均与 `40f86b7` 相同，编辑器代码与测试均与 `main` 相同，`git diff --check` 退出 0。

## 合并与清理

2026-12-30（北京时间）`MERGED`。受测提交 `40f86b7`，验收记录 `d9435d3`，集成提交 `d498364`。

- 12:40 在主工作区执行 `git merge --ff-only codex/bugfix-sidebar-headers-20261230`，从 `c7e09ef` 快进到 `d498364`。`git merge-base --is-ancestor` 分别核对受测提交、任务分支和原 `main` 均已合入。`git diff --check c7e09ef..main` 及与集成复测快照的非文档差异检查均退出 0。
- 合入后在同一任务工作区重跑 `node --test --test-name-pattern='标签页的搜索|回收站从库名' apps/web/tests/library-ui.mjs` 和 `node dist/check/layouts.mjs`，均退出 0。两项侧栏回归和 6 种窗口尺寸通过。
- 主工作区 `dist/accepted/FIX-20261230-sidebar-headers/` 保留验收版 Web、macOS、Android、iOS 包、服务程序、截图和日志，`integration/` 另存集成版网页和复测记录。`unzip -tq` 和 `shasum -a 256 -c SHA256SUMS` 均退出 0，49 份文件通过校验。
- 12:41 在任务工作区执行 `./scripts/local.py stop`、`./scripts/local.py status`，均退出 0。PID `21410` 已停止，端口 `19136` 无监听。验收数据和服务日志单独保存在本机私有目录 `dist/acceptance-data/FIX-20261230-sidebar-headers/`，逐文件比对一致，547 份文件通过 SHA-256 校验，SQLite 完整性及外键检查通过。
- 12:41:48 确认工作区干净后，`git worktree remove .worktrees/FIX-20261230-sidebar-headers` 和 `git branch -d codex/bugfix-sidebar-headers-20261230` 均退出 0。工作区和本地分支已移除，保留 `d498364` 作为恢复点。主工作区两份原有设计文档校验值未变。仅合入本地，未推送。
