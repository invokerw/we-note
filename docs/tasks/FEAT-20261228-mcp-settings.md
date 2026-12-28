# FEAT-20261228-mcp-settings · MCP 连接与本机授权分组

| 字段 | 内容 |
| --- | --- |
| 登记日期与类型 | 2026-12-28 · `feature` |
| 状态与验收 | `MERGED` · 任务分支验收 |
| 影响端 | web / desktop / Android / iOS |
| 基线 | `main` · `8aef4976c046a8bcbad33963563c7167f49c6a9a` |
| 分支 | `codex/feature-mcp-settings-20261228` |
| worktree | `/Users/weifei/code/we-note/.worktrees/mcp-settings` |
| 独立服务 | 任务内网页验收实例 `127.0.0.1:19068` 已停止 |

## 原始需求与确认

> mcp连接这块的ui有点奇怪，主次不分，你重新设计一下。让我确定之后再实际修改
>
> 还有这个授权了的笔记助手界面
>
> 可以就这么做

2026-12-28 用户确认了同一设计的两类授权并存、仅笔记助手和仅账号连接三种状态。入口为个人设置 → MCP 连接。保留 WorkspaceTheme 的 Ant Design ConfigProvider 和 Mantine AppShell。使用 Button、Dropdown、Modal、Form、Input、Checkbox、Tag、Alert 和 Ant Design 图标。沿用工作区布局，布局迁移另行处理。仅调整 MCP 设置、相关测试和交付记录。保持服务器、协议、权限模型、同步和其他设置页行为。

## 验收条件

- [x] 账号连接与本机授权分开，名称优先展示。账号外显逐库只读或可编辑权限和允许建库，说明放在信息按钮里。新建连接是唯一主入口。没有账号连接时有空态，无本机授权时隐藏该组。
- [x] 新建及编辑用弹窗，保留默认只读、仅建库、多库、只读库限制、一次性配置复制、取消、错误恢复和防重复提交。编辑不更换令牌。
- [x] 笔记助手直接显示当前笔记库、权限与仅此客户端的范围。本机仍可查看同步冲突，保留离线授权、地址和令牌、缓存和处理冲突的能力。
- [x] 每行「更多」收纳撤销，确认文案说明对象与后果。取消和返回保留授权。确认只撤销选中条目。验证键盘、内层关闭、手机返回。
- [x] 覆盖宽窄屏、触控、明暗主题、长名称和已存在的授权。构建网页、macOS 调试包、APK 与 IPA，验证产物并注明实测范围。

## 兼容性、升级与回滚

对照最近的发布标签 `v1.16.0`（`d34fd15`）和本轮 main 基线（版本文件仍为 `v1.15.0`）。两者 MCP 实现相同。无迁移，保留服务器数据、笔记及对象引用、本机授权、旧配置和最低客户端门槛。低版本沿用现有升级提示。发布时保留上版网页和安装包及例行数据备份，先更新网页，再升级安装版。用已有连接、笔记助手、原令牌和同步回执核验。若显示异常，替换回原网页或客户端，保留数据和现有令牌。发布说明记录设置分组及撤销确认。

## 进展与验证

- 2026-12-28 `PLANNED`。已检查 main 及工作区。主工作区两份设计文档均未带入任务。
- 2026-12-28 `IN_PROGRESS`。用户确认开始实现。在 macOS 先构建基线，使用 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19068` 运行 `node apps/web/tests/account-mcp.mjs`、`node apps/web/tests/client-mcp.mjs` 写出失败用例。调整界面后复测上述入口和同步、笔记助手。使用 `npm run build --prefix apps/web`、Tauri 构建及 `./scripts/local.py start --port 19068` 交付任务环境。已检查 Android Studio 和完整 Xcode 均已安装。
- 2026-12-28 基线。`./scripts/local.py start --port 19068`、`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm run build:desktop --prefix apps/web`、`node dist/check/seed.mjs` 各退出 0。基线程序建立专用账号、两个库、两条连接和一篇说明笔记，已验证原令牌。复用本机缓存的 Rust 1.100.0、Android SDK 37、NDK 27.2.12479018 的独立副本，`rustup target list --installed` 退出 0。
- 2026-12-28 红阶段。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19068 WENOTE_UI_PREVIEW_DIR="$PWD/dist/check/red" node apps/web/tests/account-mcp.mjs` 退出 1，真实授权笔记助手后没有账号分组和空态。相同环境运行 `node apps/web/tests/client-mcp.mjs` 退出 1，离线授权后找不到本机授权的更多操作。`node apps/web/tests/android-entry.mjs` 退出 1，账号连接行没有更多菜单。旧界面截图及失败日志保存在 `dist/check/red/`。

- 2026-12-28 每次修改后运行 `npm run build --prefix apps/web`，退出 0。首轮 `bash dist/check/test-mcp.sh first` 退出 1，装饰图标影响「新建连接」的可访问名称。标为装饰后 `bash dist/check/test-mcp.sh second` 退出 1，本机授权通过，窄屏快速按 Esc 时确认框连同设置退出。追加保存中按 Esc 用例，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19068 node apps/web/tests/account-mcp.mjs` 退出 1。`bash dist/check/test-mcp.sh third` 退出 1，等待请求时通过，快速关闭仍失败。`bash dist/check/test-mcp.sh fourth` 退出 0。上述包装脚本并行运行同一端口的账号和本机授权用例。
- 2026-12-28 视觉复查。`node dist/check/preview.mjs` 首轮退出 1，紧凑顶栏把助手入口放在更多操作中，验收脚本在宽屏展开助手后退出 0。切换明暗色和连续调整窗口后再次执行退出 1，捕获到 Chrome 发送无法取消的原生关闭事件。改为内层弹窗先处理 Esc，补上连续切换回归。320 像素下收紧标签内边距和间隙。`bash dist/check/test-mcp.sh fifth`、`node dist/check/preview.mjs` 退出 0。检查 1280 像素浅色和深色、390 像素浅色、320 像素深色，列表无横向溢出，最窄宽度下笔记助手的权限与作用范围仍在同一行。截图见任务目录 `dist/check/mcp-panel.png`、`dist/check/mcp-320-dark.png`。
- 2026-12-28 复核凭据与失败恢复。`bash dist/check/test-mcp.sh refresh-red` 退出 1，点击遮罩会丢失一次性配置。禁用该弹窗的遮罩关闭，并独立保存列表错误。`bash dist/check/test-mcp.sh sixth`、`bash dist/check/test-mcp.sh final` 均退出 0。测试模拟刷新 503 和保存 500，验证继续复制、列表重试、保留权限重交、原令牌继续调用、跨库移动、80 字符名称、仅建库、确认撤销返回 401 和其他连接保留。另测笔记助手取消与撤销、本机授权、离线读写、缓存、冲突与重放。
- 2026-12-28 `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，118 项通过。`cd services/api && go test ./internal/httpapi -run 'ClientVersion|MCP' -count=1` 退出 0。`source dist/check/mobile.sh` 后 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0，覆盖 Rust 双设备、账号存储、设置、MCP、笔记助手和同步冲突等。套件按默认配置跳过独立的系统 WebView 日记测试。最终打包后分别执行 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/macos-local-test.mjs` 均退出 0，Android 返回键按菜单、确认和编辑分层处理，勾选只读库后仍不可开启编辑。
- 2026-12-28 在运行的任务实例再次执行 `node dist/check/seed.mjs`、`node dist/check/preview.mjs` 均退出 0。使用改版前的两条连接和原令牌验证权限，使用专用账号实测网页登录及当前库授权。服务最低客户端版本沿用 `WENOTE_MIN_CLIENT_VERSION` 配置，默认留空，不提高门槛。低版本拒绝和允许版本放行的服务测试均通过。本任务不发布新版本。

## 自审与打包

- 复查新增文件和全部差异。账号、本机连接和笔记助手共用权限标记、列表行和确认框。删除了重复的行类型判断。保留离线授权、缓存与同步冲突入口，未改动令牌存储、MCP 后端和同步逻辑。处理图标名称、Esc、320 像素换行和一次性配置误关，以上用例已复测。`git diff --check`、`git diff --exit-code -- apps/client` 均退出 0，Tauri 临时写入的包名与版本已还原。脚本、测试数据、凭据、截图和产物留在忽略目录。
- 使用 macOS 27.0 arm64、Node 26.13.0、本机 Android Studio 的 JBR 和 Xcode 27.3。以下路径均相对于该任务 worktree。每端首轮构建和最终构建均退出 0，完整命令及环境分别留在 `dist/check/mobile.sh`、`build-mac.sh`、`build-android.sh` 和 `build-ios.sh` 中。
- 网页由 `npm run build --prefix apps/web` 生成至 `apps/web/dist`。macOS 在 `apps/client` 下执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote MCP Preview","identifier":"com.wenote.desktop.localtest.mcpsettings","plugins":{"wenote-local-test":{"port":19068}}}' -- --locked`。`codesign --verify --deep --strict` 和 `PlistBuddy` 检查独立标识通过。运行 `open 'target/debug/bundle/macos/WeNote MCP Preview.app'`。调试包使用本地签名，未公证，固定访问任务服务。
- Android 使用 `npm run android --prefix apps/client -- --debug --config '{"bundle":{"android":{"debugApplicationIdSuffix":".mcpsettings"}}}'`。本次临时关闭 Gradle 配置缓存与常驻进程。`apksigner verify --verbose`、`aapt dump badging`、`unzip -tq` 均退出 0，包名 `com.wenote.desktop.mcpsettings`，APK v2 签名，原生库 `arm64-v8a`。在独立模拟器上可运行 `adb install -r apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 和 `adb reverse tcp:19068 tcp:19068`，服务器选 `http://127.0.0.1:19068`。
- iOS 使用 `npm run ios --prefix apps/client`。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 解压与 plist 检查退出 0，`com.wenote.ios`、`iPhoneOS`，`lipo -verify_arch arm64` 退出 0。此包未签名，仅用于构建验证，真机安装需签名和可达的服务地址。
- 实测范围为真实 Chrome 网页、模拟原生桥的安装版前端和安装包校验。本轮未在 macOS 原生窗口、Android 或 iOS 设备及模拟器内操作。构建日志中的前端分块、Java 旧编译目标和 Xcode 设备方向警告不影响产物生成。

## 首轮交付

2026-12-28 任务已交付，等待用户验收。受测提交为 `66b5e6f19f194bafd300a6eedf3838ca44435387`，分支 `codex/feature-mcp-settings-20261228`。`git diff --cached --check` 退出 0。未合入 main，保留原任务 worktree 和服务。

- 在 `/Users/weifei/code/we-note/.worktrees/mcp-settings` 运行 `./scripts/local.py start --port 19068`，服务监听 `http://127.0.0.1:19068`，PID `47121`。数据目录为 `services/api/data`，日志为 `dist/local/server.log`。`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19068/healthz` 均退出 0，返回 `ok`。验收通过后在此目录执行 `./scripts/local.py stop`。
- 浏览器入口为 `http://127.0.0.1:19068/?vault=kxc2yw0r`，测试账号 `mcp-preview@example.invalid`。独立 Chrome 的登录及授权验收已通过，密码仅在交付消息中提供。自动审批未允许代用户在 Codex 内置浏览器登录，已关掉未提交的表单。
- 进入 Main → 个人设置 → MCP 连接，检查 Codex2 和 Codex 的逐库权限、唯一主按钮和展开说明。新建后复制配置并完成。编辑权限时检查未选库和只读库的写权限限制，取消后不保存。
- 在测试客户端展开笔记助手，紧凑顶栏可从更多操作进入。授权编辑后回到 MCP 连接，检查本机授权、仅此客户端和查看同步冲突。点击任意行的更多操作，确认撤销的对象和影响。取消保留原权限。实际撤销可使用新建的测试连接，核对其他条目不受影响。撤销笔记助手后如无其他本机授权，该组消失。

## 验收通过

2026-12-28 15:42:15（北京时间）用户回复「验收完毕」。记录为 `ACCEPTED`。受测提交 `66b5e6f19f194bafd300a6eedf3838ca44435387`，交付记录 `5854393`。任务工作区干净，`git diff --exit-code 66b5e6f HEAD -- . ':(exclude)docs/**'` 与 `git merge-base --is-ancestor main HEAD` 均退出 0，可直接快进合并。

## 合并与清理

以下时间均为 2026-12-28 北京时间。

- 15:42:35 在主工作区运行 `git merge --ff-only codex/feature-mcp-settings-20261228`，本地 `main` 从 `8aef497` 快进至 `9e4f569f9a62a10fc7368f1959854e580aff22ff`。`git merge-base --is-ancestor` 确认受测提交 `66b5e6f`、交付记录 `5854393`、验收提交 `9e4f569` 和任务分支均已合入。`git diff --exit-code 66b5e6f main -- . ':(exclude)docs/**'`、`git diff --check 8aef497..main` 均退出 0，验收后无代码变化。
- 主工作区 `dist/accepted/FEAT-20261228-mcp-settings/` 留存网页、macOS 调试包、Android 调试 APK、未签名 IPA、服务程序、20 张截图和验证日志。两个 ZIP 通过 `unzip -tq`，原始程序、移动包和截图通过 `cmp`，`shasum -a 256 -c SHA256SUMS` 核对 31 个文件通过。
- 15:43:33 在任务工作区核对 PID `47121` 后执行 `./scripts/local.py stop`、`./scripts/local.py status`，均退出 0。`lsof` 确认 19068 已无监听，`curl` 退出 7。停止后的验收数据保存在主工作区私有目录 `dist/acceptance-data/FEAT-20261228-mcp-settings/`。`diff -qr`、321 个文件的 SHA-256 及 SQLite 只读完整性与外键检查通过。上述归档均仅在本地留存，Git 已忽略。
- 15:44:18 核实任务工作区无未提交改动，保存恢复引用 `9e4f569`，运行 `git worktree remove .worktrees/mcp-settings` 和 `git branch -d codex/feature-mcp-settings-20261228` 均退出 0。任务目录、Git 工作区登记及本地任务分支已清理。合并前后主工作区两份原有设计文档的 SHA-256 一致。未推送或发布。
