# FIX-20261130-ui-controls · UI 控件排查

用户反馈「再检测一下所有的ui，看看哪里还有问题」，特别指出 GM 端口输入框像两个输入框重合，并要求评估 UI 开发流程需要的补充。

2026-11-30 从 `main` 的 `39a5e22` 登记为 `PLANNED`，在 `.worktrees/bugfix-ui-controls-20261130` 的 `codex/bugfix-ui-controls-20261130` 分支验收。

## 验收条件

- 在真实 GM 设置页验证端口和回收站保留天数，检查内外边框、聚焦、数字编辑和调整。
- 盘点 Web、共享客户端和静态启动页控件与样式，检查有代表性的真实入口，列出遗漏、可复现问题和验证边界。
- 针对已确认的样式缺陷留下失败到通过的浏览器回归，在开发流程中补上导致本次漏检的验收步骤。
- 构建任务前端，交付可复核的测试证据与验收入口。服务端业务逻辑不在本轮改动范围。

### 个人设置返回导航 · 补充验收条件

- 用户补充「还有用户设置的返回上一级也很不好看」。2026-11-30 在原分支记为 `CHANGES_REQUESTED`。
- 手机分类详情的返回入口放在标题栏左端，中间显示当前分类，右端关闭整个设置。两个图标按钮各有 48 × 48 CSS 像素的触控区域和读屏名称，正文滚动时仍能返回。
- 分类首页显示「个人设置」，返回后焦点回到刚才的分类。验证点击、键盘、嵌套弹窗逐级关闭、宽屏双栏及深浅主题。

### 第三轮范围与验收

用户要求「先把所有问题都处理完」，随后用打包流程构建 APK、IPA 测试。范围为本次复核表中的全部遗留项。验证 11 个共享前端选择器及 2 个启动页选择器、模态弹窗中的键盘与返回、危险动作的取消与确认、手机冲突选择态、信息入口命名和注册成功/失败提示。在最终提交运行 Android 双架构、iPhone IPA 与本机可测的模拟器流程。`CHANGES_REQUESTED`。

## 进度

- `IN_PROGRESS` 开始浏览器复现、组件和测试盘点。

## 首轮排查时的发现

| 入口 | 证据与用户影响 | 处理 |
| --- | --- | --- |
| GM → 系统设置 → 邮件服务端口、个人回收站保留天数 | Chrome 在 390 和 1280 像素宽均测得 Ant Design 外框 1px，内部输入框又有 1px 边框和白底。端口的旧局部 CSS 优先级不足，保留天数又位于另一种表单布局。 | 本轮修复。全局明暗表单样式避开 `InputNumber` 内层，去掉 GM 数字框冗余的局部补丁，让组件负责边框和内边距。 |
| 手机客户端 → 同步冲突 | 实际打开冲突并切换到「原笔记」。两个按钮都无 `aria-pressed`，背景都透明、文字颜色与字重相同。比较内容已切换，用户无法从按钮辨认当前版本。 | 优先处理。对应旧清单 13，截图 `dist/ui-after/conflict-mobile.png`。 |
| 共享 React 界面原生下拉 | `main.tsx` 和 `desktop.tsx` 选库各 1，`Editor.tsx` 分享有效期 1，`Sharing.tsx` 分享文件 1，`Resources.tsx` 导出范围和图片链接 2，`markdown/Settings.tsx` 默认模式和字号 2，`HeadingEditor.tsx` 目标标题 1，`MindMenu.tsx` 目标节点 1，`NoteSender.tsx` 引用笔记 1。共 11 个 JSX 调用点。 | 待迁移。选库使用频率高。嵌套在原生模态对话框中的选择器需验证弹出列表能点选、Escape 只关闭一层。 |
| 客户端启动与同步页 | `apps/client/ui/index.html` 的已保存服务器和笔记库各 1 处原生下拉，合计上述 11 处共有 13 处。这是静态 HTML 入口。 | 单独核对系统选择器与启动页主题的一致性。 |
| 危险操作和离开确认 | 分享停用、恢复默认头像、永久删除或清空回收站、放弃编辑、丢弃 MCP 待同步修改、清除助手会话、移除设备仍调用系统 `confirm()`。其他文件动作已经使用应用内对话框。 | 待按动作迁移，保留现有取消、草稿和返回行为。 |
| 正文标题栏 | `NoteInfo.tsx` 的触发按钮名称是「反向链接」，打开的整个面板名称是「笔记信息」。现有编辑器端到端测试按这两个不同名称定位。 | 待统一标题和入口命名。 |
| 登录注册 | `main.tsx` 把「请查收验证邮件后登录」和 SMTP 投递失败放入同一 `role="alert"` 反馈区。 | 待区分成功通知与失败反馈。 |

GM 八个导航页面（总览、用户、邀请、附件与存储、备份、存储配置、操作记录、系统设置）分别在 390 和 1280 像素宽截图。16 次测量均无整页横向溢出，已渲染的数字框、带前后缀输入框、下拉框内部输入元素均无额外边框。表格自身允许横向滚动。

普通用户的登录注册、笔记库、编辑器、搜索、菜单、历史、回收站、设置、主题、导入导出、分享、插件、助手和 MCP 按已有真实浏览器场景抽查。桌面与移动客户端启动、同步和冲突路径使用打包前端及测试原生桥。它们能验证显示和前端行为；物理设备系统选择器、软键盘、Safari / WebKit 和全部错误状态仍待设备验收。旧清单各行只对已实际核验的子项负责。

## 测试与自审

- 红阶段，`npm ci --offline --no-audit --no-fund --prefix apps/web`、`npm run build --prefix apps/web`、在 `services/api` 的 `go build -mod=readonly -o ../../dist/local/wenote-api ./cmd/wenote-api` 均通过。`WENOTE_GM_PREVIEW_DIR=dist/ui-before node apps/web/tests/gm.mjs` 退出 1，在两个宽度、两个字段都出现内外双边框，截图留在任务 worktree。
- 绿阶段，`./scripts/local.py start --port 18273` 和 `npm run build:desktop --prefix apps/web` 退出 0。`WENOTE_API=./dist/local/wenote-api WENOTE_GM_PREVIEW_DIR=dist/ui-after node apps/web/tests/gm.mjs` 退出 0。数字框的聚焦、透明内层、单外框、键盘双向步进以及端口填写、保存、邮件投递通过。宽屏和手机截图与修复前同位对照。
- 流程差距：风格规范已写明要检查计算样式，但常规浏览器入口没有执行 GM 和笔记库 UI 验收，GM 原测试也只填写端口。新增了两套脚本的常规入口，GM 可读取 CI 已构建的 API 路径。运行时还发现旧 GM 夹具上传 TXT/PDF 被当前图片接口拒绝（415），换成笔记内图片，在待上传阶段验证库存操作，完成后仍验证备份恢复字节。
- 在仓库根目录，设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18273`，分别运行下列命令，均退出 0。日志保存在 `dist/ui-after/`。

```sh
node --test --test-concurrency=2 apps/web/tests/{library-ui,theme,personal-settings,native-editors,assistant-browser,phase5}.mjs
node --test --test-concurrency=2 apps/web/tests/{phase1,phase2,phase4,client-mcp,entry-menu,library-search,recovery,sync-conflicts,trash,starred-notes,host-recovery}.mjs
node --test --test-concurrency=2 apps/web/tests/{desktop-storage,android-entry,ios-entry,server-picker}.mjs
```

- 三组分别通过 13、11 和 4 项，GM 单独通过。复核完整差异及两张端口对照截图，通过 `git diff --check`。已在本机单跑新增的综合入口子脚本，跨操作系统 CI 和整套 Rust 集成任务本轮未运行。

## 分支验收

- `DELIVERED`，2026-11-30。任务分支 `codex/bugfix-ui-controls-20261130`，从该 worktree 交付。网页构建在 `apps/web/dist`，客户端前端在 `apps/client/dist`。
- 打开 `http://localhost:18273/gm`，使用 `dist/ui-after/preview-login.json` 内的本地测试账户。进入「系统设置」，依次查看端口和保留天数，点击输入、使用上下方向键，再把窗口缩窄复核。
- 专用 API PID 6613，日志 `dist/local/server.log`，数据 `services/api/data`，验收通过后运行 `./scripts/local.py stop`。等待用户在任务分支验收。

## 第二轮交付 · 个人设置返回导航

- 基于上一轮 `e3ff4fd`。原手机详情同时显示总标题、正文返回按钮和分类标题。现在标题栏两端分别是 Ant Design 返回、关闭图标按钮，中间显示当前分类。返回保留设置弹窗并将焦点恢复至原分类。宽屏保留左右双栏。
- 红阶段运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18273 WENOTE_UI_PREVIEW_DIR=dist/ui-before node --test --test-name-pattern='手机设置详情的返回导航' apps/web/tests/library-ui.mjs`。浅色和深色两例均因分类名位于正文而失败，退出 1。截图在 `dist/ui-before/settings-{light,dark}.png`。
- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 和 `cargo build --locked --offline -p wenote-desktop` 均退出 0。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:18273 WENOTE_UI_PREVIEW_DIR=dist/ui-after node --test --test-concurrency=2 apps/web/tests/{library-ui,personal-settings,theme}.mjs` 通过 12 项。`node --test --test-concurrency=2 apps/web/tests/{desktop-storage,android-entry,ios-entry,sync-conflicts}.mjs` 通过 4 项。
- 自审查看两种主题和键盘聚焦截图后放大图标，复测 48 像素触控区、标题居中、短屏正文滚动、点击和 Escape 返回、焦点恢复、关闭整个设置与嵌套弹窗。`git diff --check` 通过。客户端浏览器测试用模拟原生桥，本轮未在 Android 和 iOS 真机实测。
- `DELIVERED`。刷新 `http://localhost:18273/`，将浏览器调为手机宽度，点头像 → 外观。截图见 `dist/ui-after/settings-{light,dark}.png`。本机桌面构建为 `target/debug/wenote-desktop`；验收账户、运行目录和停止命令沿用首轮。

## 第三轮修复和回归

- 11 个共享前端入口和两个静态启动页选择器使用 Ant Design Select。选择列表挂到所在模态框，长列表保留滚动。修复了键盘 Escape 和 Android 系统返回同时关闭外层设置的问题。
- 危险动作使用应用确认框，支持取消和确认。手机同步冲突显示当前版本，正文工具名称与「笔记信息」面板一致，注册验证邮件按实际投递结果分别显示状态或错误。UI 流程新增嵌套选择器分层返回检查。
- `npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 退出 0。22 个浏览器测试脚本共 34 项通过，含 GM、窄屏设置、Android 返回回调、分享、同步冲突、注册、导入导出及两个启动页选择器。日志 `dist/ui-after/final-regression.log`。自审核对各确认动作的异步调用、静态客户端切换服务器状态和选择器内部样式，`git diff --check` 通过。

### 设备复测补充

在 402 点宽的 iPhone 18 Pro 模拟器聚焦服务器下拉框，关闭按钮右端从 365 放大至 416.83 点，超出可见区域。补充验收为选择器和弹窗完整留在视口，实际展开、选中后能关闭弹窗。修复后重新构建手机端产物。

修复后长地址在服务器选择区内截断，iOS 输入元素使用至少 16 CSS 像素。XCTest 在 402 点宽的设备上测得关闭按钮右缘在聚焦前后均为 365 点，用例通过。服务器选择器浏览器回归修复前失败，修复后通过；重跑 22 个脚本共 34 项通过。设备截图与最终日志在 `dist/ui-mobile/ios-final-evidence` 和 `dist/ui-mobile/regression-final.log`。

## 最终移动包交付

- `DELIVERED`。受测代码 `51c4088`，任务分支 `codex/bugfix-ui-controls-20261130`。公开 CI 的推送审批因包含本机未公开的客户端代码被拒绝，改按仓库三个移动工作流的 Tauri 命令在任务 worktree 本地构建。
- `dist/ui-mobile/WeNote-android-arm64-v8a-debug.apk` 和 `WeNote-android-x86_64-debug.apk` 各通过 `apksigner verify` 和单一 ABI 检查。新建的 MuMu ARM64 实例 3 成功安装启动前者，实际触控选择服务器、登录任务服务、进入笔记库、打开外观设置并返回分类通过。截图 `android-server.png`、`android-settings.png` 和日志 `android-device.log`。x86_64 本轮只做包级验证。
- `dist/ui-mobile/WeNote-iphone-unsigned.ipa` 解包核验 `com.wenote.ios`、`iPhoneOS` 和 ARM64。真机安装需要设备签名。`WeNote-ios-simulator-arm64.zip` 是同版模拟器应用，已在 iPhone 18 Pro（iOS 27.2）安装启动，XCTest 实测服务器选择器聚焦后仍可关闭，日志 `ios-final.log`。四个交付文件的校验值在 `dist/ui-mobile/SHA256SUMS`。
- 网页验收地址 `http://127.0.0.1:18273/`，GM 入口 `/gm`。保留任务服务、worktree 和受测模拟器供验收。

## 验收与合入

2026-11-30 用户确认验收完毕，状态更新为 `ACCEPTED`。已将验收版本的移动包、校验清单、设备测试证据和网页对比截图保存至主工作区的 `dist/ui-mobile`、`dist/ui-before` 和 `dist/ui-after`。

集成本地主线 `c0387ab` 时，Android 启动页与客户端工作区的切库代码发生冲突。工作区沿用共用 Ant Design 选择器、手机目录弹层以及主线的笔记库刷新逻辑。切库会等待用户确认是否放弃草稿。新增 Android 双向切库回归先在旧验收构建上因目录缺少组合框失败，集成后通过。桌面测试分别验证取消保留草稿和确认后切库。

`npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 均成功。合入回归运行 22 个浏览器脚本，34 项全部通过，另单跑补充后的 `desktop-storage.mjs` 通过。合入测试日志与先前设备验收包一同保存在主工作区 `dist/ui-mobile/`。四个移动包按验收代码 `51c4088` 原样留存，均通过 `shasum -a 256 -c dist/ui-mobile/SHA256SUMS`。

`MERGED`，2026-11-30。合入本地 `main` 的提交为 `197967b`。独立验收服务与模拟器已停止，任务 worktree 和本地任务分支已清理。先前交付的桌面可执行文件归档在主工作区 `dist/ui-after/wenote-desktop`。
