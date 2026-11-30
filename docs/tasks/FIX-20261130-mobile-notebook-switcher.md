# WeNote 任务记录

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FIX-20261130-mobile-notebook-switcher` |
| 类型 | `bugfix` |
| 登记日期 | `2026-11-30` |
| 影响端 | `android` / `iOS` |
| 状态 | `CHANGES_REQUESTED` |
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

## 客户端交付与用户验收

- 前端产物在本 worktree 的 `apps/client/dist/`。独立的本机验收预览在 `dist/acceptance/mobile-notebook-switcher/`，使用模拟原生响应与示例数据。
- 打开 `http://127.0.0.1:18543/`，点右上角文件夹图标，再在目录顶部从「工作笔记」切到「读书笔记」。Playwright 已核验列表从「周会记录.md」变为「读书摘录.md」。
- 预览可从任务根目录用 `python3 -m http.server 18543 --bind 127.0.0.1 --directory dist/acceptance/mobile-notebook-switcher` 重启。
- 本机缺少 Android SDK 构建工具和 NDK，以及两端的 Rust 交叉编译目标。本轮交付共用客户端前端与交互预览。APK、iOS 安装包与真机验收待完成。

2026-11-30 受测提交 `a264dd2`。转为 `DELIVERED`，保留任务分支、worktree 和本机预览，等待用户验收。

## 第二轮验收要求

用户反馈「修复，还有，测试安卓不能使用网页，使用打包流程打出apk然后使用adb进行测试」。工作区手机目录使用 Ant Design Select，保留当前笔记库、单库展示及未保存编辑确认。在任务代码上运行 Android 打包工作流，用 adb 将得到的 APK 安装并启动，在安装包中验证多库切换、笔记内容和重启恢复，交付 APK 及实测记录。
