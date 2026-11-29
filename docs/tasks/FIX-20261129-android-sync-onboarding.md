# Android 登录后引导与屏幕适配修复

## 基本信息

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261129-android-sync-onboarding` · bugfix · Android |
| 登记日期和状态 | 2026-11-29 · `DELIVERED` |
| 验收方式 | 2，先在任务分支验收，通过后再合入本地 main |
| 基线 | `main@117d3a55a790544a8d4538818f8c0fe38763403c` |
| 受测修复提交 | `e042f57d4014499d28a577735daa3ef98ea74a40` |
| 任务分支 | `codex/bugfix-android-sync-onboarding-20261129` |
| worktree | `C:\Users\78485\.codex\worktrees\android-sync-onboarding\we-note` |

## 用户需求与验收条件

> 阅读文档与代码，本项目的安卓包没有修改好。登录之后还是这个同步的界面。之前我们修改过引导。而且屏幕适配也有问题。本机有mumu模拟器，你可以真机测试一下

- 单库账号登录并完成首次同步后进入笔记列表，可以直接阅读已同步的正文。
- 多库账号可以选库。空账号可以创建第一个库。初次同步失败可以原地重试。
- 个人设置提供手动同步、后台同步和诊断。恢复已启用后台同步的绑定时可以离线打开本地库。退出后可以再次登录。
- 窄屏登录、列表和设置可以触达主要控件。软键盘出现时，输入框保持可见，短窗口允许滚动。
- 从任务 worktree 构建可安装的 APK，在本机 MuMu 使用独立测试账号验收，保留验收环境和回归记录。

## 复现与修改

安卓版进入通用同步脚本，登录回调仅展开设置。此前更新的桌面存储引导使用另一入口。手机登录页沿用了最小高度 330px 的封面，风格按钮也没有加载已有的切换脚本。

Android 现在使用应用私有目录完成首次同步，成功后打开笔记工作区。首次登录多库账号时询问此用户要打开的库，后续沿用该服务地址及账号上次成功同步的库。无库时复用客户端已有的创建页。初始同步遇错会保留当前选择并提供重试。已绑定后台同步的会话恢复时直接打开本地内容。

手机的品牌栏使用紧凑布局。小高度下输入登录信息时收起封面和风格控件，为密码框与登录按钮留出空间。系统栏和键盘占位沿用 Android 原生窗口的 Insets 处理。

## TDD 与自审

| 阶段 | 命令或操作 | 结果 |
| --- | --- | --- |
| 入口复现 | 对基线添加首次同步后进入工作区、手机认证布局的断言 | 两项均失败。基线登录回调没有打开工作区 |
| 交互复现 | `node apps/web/tests/android-entry.mjs` | 修复前点击黑夜，按钮的选中状态仍为 false |
| 键盘复现 | Android 15 打开系统键盘，再运行对应的 360 × 484 浏览器断言 | 修复前登录按钮超出视口，断言退出 1 |
| 打包界面回归 | `node apps/web/tests/android-entry.mjs` | 通过。覆盖日夜切换、短屏、首次同步失败重试、空库、多库选择及记忆、手动同步和离线恢复 |
| 共享入口回归 | `node apps/web/tests/desktop-storage.mjs` 和 `node --test apps/web/tests/auth-design.test.mjs` | 通过。桌面选择目录、同步重试和工作区恢复均可用 |
| Android 端到端回归 | `node apps/web/tests/android.mjs`，连接 Android 15 专用设备和独立验收服务 | 全部通过，包括登录键盘、后台同步、离线重开、系统分享、冲突恢复、分片图片上传和 ZIP 下载。记录为 `dist/android-acceptance/android-regression.log` |
| 自审 | 核对启动、选库、重试、退出和原生后台绑定。复查完整差异和 Git 空白检查 | 只在同步成功后记忆账号的库，忽略 Android 以往残留的桌面目录。将源码文本断言替换为生产前端包的交互回归 |

## 客户端与设备验证

| 项目 | 实测结果 |
| --- | --- |
| 构建 | 在 `apps/client` 运行 `npm exec -- tauri android build --ci --debug --apk --target aarch64 x86_64`，构建时设置 `CARGO_PROFILE_DEV_DEBUG=0` |
| APK | `dist/android-acceptance/WeNote-Android-acceptance.apk`，支持 arm64-v8a 和 x86_64，Android 调试签名通过 v2 验证 |
| SHA-256 | `6ea67dd0a7d86203f22d01a57def82e1099cbd06831c84786bb3565b6732ea77` |
| MuMu | Android 12、WebView 110。360 × 776 可用视口无横向溢出。账号登录后直接看到并读到服务端的测试笔记 |
| 同步与账号 | 在设备上验证手动同步、启停后台同步、断开 API 后强制停止并重开、退出重登、空账号首次建库 |
| 系统键盘 | MuMu 的内置输入法报告零高度，已在 360 × 401 短视口验证滚动。独立 Android 15 的系统键盘将视口从 707 压到 484dp，密码和登录按钮均在键盘上方，收起键盘后恢复原高度 |
| 证据 | `dist/android-acceptance/` 下的 `03-notebook.png`、`android15-02-keyboard.png`、`mumu-delivery.log` 和 `api35-delivery.log` |
| 安装 | `adb -s 127.0.0.1:16384 install -r dist/android-acceptance/WeNote-Android-acceptance.apk` |

## 独立验收服务

服务仅绑定本机 `127.0.0.1:18429`。MuMu 通过 `adb reverse tcp:18429 tcp:18429` 访问。服务二进制从任务分支的 `services/api/cmd/wenote-api` 编译，数据、日志和 PID 文件位于 `dist/android-acceptance/server/`。启动参数为 `-addr 127.0.0.1:18429 -public-url http://127.0.0.1:18429`。专用测试账号记录在本机忽略目录的 `accounts.json`，与生产账号独立。

验收时在 MuMu 打开 WeNote，可直接阅读“欢迎使用 WeNote.md”。在个人设置的“设备与同步”中进入同步设置，退出后可用本轮测试账号重新走登录流程。验收通过后按服务 PID 文件核对并停止该进程，再清理任务分支和 worktree。

## 状态与用户验收

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-11-29 | PLANNED | 从 main 建立任务分支并登记需求 |
| 2026-11-29 | IN_PROGRESS | 用户选择方式 2，完成修复、构建、两台模拟器验证与自审 |
| 2026-11-29 | DELIVERED | 已交付上述 APK 与受测提交，MuMu 安装和本地服务保留，等待用户验收 |
