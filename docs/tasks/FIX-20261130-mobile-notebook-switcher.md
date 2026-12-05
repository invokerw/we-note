# WeNote 任务记录

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FIX-20261130-mobile-notebook-switcher` |
| 类型 | `bugfix` |
| 登记日期 | `2026-11-30` |
| 影响端 | `android` / `iOS` |
| 状态 | `MERGED` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `95d0d1cefa67a35680490f3780b12b86b68aff50` |
| 任务分支 | `codex/bugfix-mobile-notebook-switcher-20261130` |
| worktree | `/Users/weifei/.codex/worktrees/bugfix-mobile-notebook-switcher/we-note` |
| 需要独立服务端 | 否 |

## 用户原始需求

> 手机端好像不支持切换笔记本

## 复现与验收条件

Android 多库账号登录后打开一个库，进入笔记列表右上角的「笔记库目录」。旧版只显示「本地笔记库」。iOS 已经从账号存储传入就绪库列表，Android 的编辑器绑定缺少库列表与切换回调。

- [x] 在手机目录显示可选笔记库，单库显示当前名称，多库可以选择。沿用工作区的未保存编辑离开确认。
- [x] Android 切换时同步所选库，成功后才持久化。失败时可以重试，重新打开会恢复上次成功选择的库。
- [x] Android 进入目录时在线刷新当前账号的库列表，支持只记住一个库的旧会话。iOS 使用已有的就绪库列表。
- [x] 通过移动客户端共用前端构建和 Android、iOS 浏览器入口回归。

本轮涉及客户端目录、Android 打开流程和回归测试。服务端、同步协议和原生调度器在范围之外。

## 开发和验证记录

2026-11-30 在任务 worktree 登记 `PLANNED`，转为 `IN_PROGRESS`。计划先复现 Android 多库登录后缺少入口，再实现切换并构建客户端作任务分支验收。

| 命令 | 退出状态与结果 |
| --- | --- |
| `node apps/web/tests/android-entry.mjs` | 基线退出 1，进入目录后 6 秒内找不到「切换笔记库」。自审时用只有单库缓存的旧会话再次复现同类失败，退出 1。补齐在线刷新后通过，最终复跑退出 0。覆盖新旧会话、目标库内容、断网错误模拟、重试、上次选择与后台同步设置。 |
| `npm run build:desktop --prefix apps/web` | 退出 0，从任务 worktree 构建 Android 和 iOS 使用的原生客户端前端。依赖从基线工作区按文件复制。 |
| `node apps/web/tests/ios-entry.mjs` | 退出 0，390 像素手机窗口从目录选择第二个已同步库，并确认编辑器的新绑定。 |
| `node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/server-picker.mjs` | 分别退出 0，核验桌面切库、登录、恢复与服务器选择。 |
| `git diff --check`、`git diff --cached --check` | 退出 0。 |

自审核对了切库重试时的自动同步、后台绑定的下次同步目标和账号退出。选择页等待用户操作期间暂停前台定时同步。原生持久化和系统调度在浏览器回归中使用模拟接口。

## 第一轮客户端交付记录

- 前端产物在本 worktree 的 `apps/client/dist/`。独立的本机验收预览在 `dist/acceptance/mobile-notebook-switcher/`，使用模拟原生响应与示例数据。
- 打开 `http://127.0.0.1:18543/`，点右上角文件夹图标，再在目录顶部从「工作笔记」切到「读书笔记」。Playwright 已核验列表从「周会记录.md」变为「读书摘录.md」。
- 预览可从任务根目录用 `python3 -m http.server 18543 --bind 127.0.0.1 --directory dist/acceptance/mobile-notebook-switcher` 重启。
- 本机缺少 Android SDK 构建工具和 NDK，以及两端的 Rust 交叉编译目标。本轮交付共用客户端前端与交互预览。APK、iOS 安装包与真机验收待完成。

2026-11-30 受测提交 `a264dd2`。转为 `DELIVERED`，保留任务分支、worktree 和本机预览，等待用户验收。

## 第二轮验收要求

用户反馈「修复，还有，测试安卓不能使用网页，使用打包流程打出apk然后使用adb进行测试」。工作区手机目录使用 Ant Design Select，保留当前笔记库、单库展示及未保存编辑确认。在任务代码上运行 Android 打包工作流，用 adb 将得到的 APK 安装并启动，在安装包中验证多库切换、笔记内容和重启恢复，交付 APK 及实测记录。

## 第二轮交付与 Android APK 实测

2026-11-30 在任务分支交付受测提交 `17c0654`。手机目录切库控件使用 Ant Design `Select`。移入 Android 安装包回归用例的场景覆盖登录后账号新增笔记库、切换、列表隔离和冷启动。共用组件的 iOS 入口测试在旧构建上因找不到组合框而失败，修改后 `npm run build:desktop --prefix apps/web`、`node apps/web/tests/ios-entry.mjs` 和 `node apps/web/tests/desktop-storage.mjs` 均退出 0。自审复查了弹层挂载位置、单库显示和移动端点击区域。

仓库 Android 测试包工作流成功构建 `arm64-v8a` 和 `x86_64` 两个 debug APK，并通过签名与 ABI 检查。设备实测使用本地 `dist/acceptance/android-switch/WeNote-android-arm64-v8a-debug.apk`。下载文件与设备中 `com.wenote.desktop` 的 `base.apk` SHA-256 均为 `a20bc3bc0dd2e7dd4439bb12defb2133c845cf26305036e270e9a506923b880e`。[CI 构建记录](https://github.com/invokerw/we-note/actions/runs/46388429756)

在专用 MuMu 模拟器（Android 12，ARM64）用旧 APK 复现了目录仅有「本地笔记库」。新旧 CI 调试签名不同，卸载该实例中的旧包后用 `adb install` 安装新包，使用 `adb shell input`、UI Automator 和 `adb exec-out screencap -p` 完成以下验收。

| 操作 | APK 中的结果 |
| --- | --- |
| 登录测试账号并打开「工作笔记」，点击右上角「笔记库目录」和顶部库名 | 列表显示「周会记录.md」。展开菜单同时显示「工作笔记」和「读书笔记」。 |
| 在菜单选择「读书笔记」 | 列表显示「读书摘录.md」，原库的「周会记录.md」消失。 |
| 执行 `adb shell am force-stop com.wenote.desktop`，再执行 `adb shell am start -W -n com.wenote.desktop/.MainActivity` | 应用恢复「读书笔记」，仍只显示该库笔记。 |
| 展开菜单，用 `adb reverse --remove` 断开测试服务，选择「工作笔记」 | 界面显示「重试同步」。 |
| 用 `adb reverse` 恢复测试服务，点击「重试同步」 | 列表恢复「周会记录.md」，「读书摘录.md」消失。 |

本地截图与设备日志保存在 `dist/acceptance/android-switch/`，可查看 `old-directory.png`、`notebook-options.png`、`reading-after-restart.png`、`retry-screen.png`、`work-after-retry.png` 和 `adb-verification.log`。验收期间保留已登录的模拟器与当前任务服务。本机服务地址、进程、测试账号及停止命令保存在同一目录的 `environment.txt`。

## 第三轮验收要求

用户截图中，手机笔记列表左上角多出一个侧栏图标，压住个人设置按钮。设备界面树显示它是「展开笔记助手」。按原有设计，列表、目录和笔记的标题行右侧应给助手留出独立触摸区域。展开后助手占据手机工作区，右上角可收起并回到原页。使用复现问题的 Android WebView 和打包流程生成的 APK 通过 adb 验收。

对 `17c0654` 的 APK 执行 `python3 apps/web/tests/android-assistant-header.py`，退出 1。900 像素宽的屏幕上，助手按钮横向范围为 0–39，目录按钮为 796–890。Android 12 自带的 WebView 95 忽略工作区样式中的 `:has()`，按钮的定位变量随之失效。改用工作区上的助手状态属性选择布局，手机和桌面共用同一份开合状态。`npm run build:desktop --prefix apps/web` 与 `node --check apps/web/tests/android.mjs` 均退出 0。

用户补充，旧版 Android 特有的问题可以跳过。收到反馈时修复已进入打包流程，本轮验收集中在已修改的助手按钮位置与开合。

受测提交 `bd40350`。[Android 打包记录](https://github.com/invokerw/we-note/actions/runs/46392178429) 已生成两种 ABI 的 APK 并通过签名检查。通过 adb 在 Android 12、WebView 95 的独立 MuMu 实例安装 ARM64 产物，下载文件与设备 APK 的 SHA-256 一致。APK、设备日志与截图位于 `dist/acceptance/assistant-header/`。

在工作和读书两个笔记库运行 `android-assistant-header.py` 均退出 0。在 900 像素宽的屏幕上，目录按钮的横向范围是 699 至 793，助手是 796 至 890，两者垂直居中。点按头像打开个人设置，点按助手全屏展开，收起后恢复原列表。点按目录能切库，打开笔记后助手显示在更多操作右侧。自审复查了工作区属性的更新和卸载清理，桌面和窄屏共用的 `assistant-browser.mjs` 回归通过。验收实例停留在读书笔记列表。

## 合并记录

用户于 2026-11-30 完成验收。受测提交已合入本地 `main`，任务服务随后停止，任务 worktree 和本地任务分支已清理。
