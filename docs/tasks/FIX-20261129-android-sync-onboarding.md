# Android 登录后引导与屏幕适配修复

## 基本信息

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261129-android-sync-onboarding` · bugfix · Android |
| 登记日期和状态 | 2026-11-29 · `MERGED` |
| 验收方式 | 2，先在任务分支验收，通过后再合入本地 main |
| 基线 | `main@117d3a55a790544a8d4538818f8c0fe38763403c` |
| 首轮受测修复提交 | `e042f57d4014499d28a577735daa3ef98ea74a40` |
| 第二轮受测修复提交 | `ed11edb187e4de7574c76164c565a6e48d9df5f3` |
| 第三轮受测修复提交 | `0f3cb802cc7ddd43701acd51906b0fd4a712a627` |
| 任务分支 | `codex/bugfix-android-sync-onboarding-20261129` |
| worktree | `C:\Users\78485\.codex\worktrees\android-sync-onboarding\we-note` |

## 用户需求与验收条件

> 阅读文档与代码，本项目的安卓包没有修改好。登录之后还是这个同步的界面。之前我们修改过引导。而且屏幕适配也有问题。本机有mumu模拟器，你可以真机测试一下

- 单库账号登录并完成首次同步后进入笔记列表，可以直接阅读已同步的正文。
- 多库账号可以选库。空账号可以创建第一个库。初次同步失败可以原地重试。
- 个人设置提供手动同步、后台同步和诊断。恢复已启用后台同步的绑定时可以离线打开本地库。退出后可以再次登录。
- 窄屏登录、列表和设置可以触达主要控件。软键盘出现时，输入框保持可见，短窗口允许滚动。
- 从任务 worktree 构建可安装的 APK，在本机 MuMu 使用独立测试账号验收，保留验收环境和回归记录。

### 第二轮验收反馈

用户反馈“和桌面端一样吗登录流程，为啥没有登录就有打开笔记”。沿用方式 2。上一版在启动和退出时根据本机最近笔记库显示「打开笔记」，可以从登录页进入前一个账号的本地工作区。

- 首次启动、仅有旧版最近笔记缓存、明确退出后以及退出后断网重启，都只显示登录入口。只有当前账号的活动会话可以进入该账号的笔记工作区。
- 正常关闭和重新启动应用时保留已登录账号。关闭后台同步仍可恢复当前账号已就绪的本地库。开启后台同步的旧版绑定可以继续恢复。
- 在 MuMu 验证覆盖安装、登录、后台开关、离线重开、退出后重启、重新登录和账号切换，交付更新 APK。

### 第三轮验收反馈

用户反馈“现在安装的apk进入首页还是有滚动，而且白昼与黑夜也有拉伸”。沿用任务分支验收。检查同时包含白昼和黑夜控件的 Android 登录首页。

- 在 MuMu 测量当前安装包的实际可见高度、整页可滚动距离和两个主题控件的边界。分别覆盖自然横屏、手机竖屏和主题切换。
- 常见横竖屏在键盘收起时完整显示登录表单，无多余页面滚动。主题控件各自等宽且比例自然，切换风格后位置与尺寸稳定。
- 开启系统键盘或放大字体且空间不足时，仍能触达输入框、登录按钮和错误信息。在安装的新版 APK 复核。
- 在运行中的 MuMu 修改显示密度后，登录页仍可调用原生会话恢复。旧 APK 更改密度后曾将原生执行器已关闭的异常显示在表单下方，进一步增加页面高度。

## 复现与修改

安卓版进入通用同步脚本，登录回调仅展开设置。此前更新的桌面存储引导使用另一入口。手机登录页沿用了最小高度 330px 的封面，风格按钮也没有加载已有的切换脚本。

Android 现在使用应用私有目录完成首次同步，成功后打开笔记工作区。首次登录多库账号时询问此用户要打开的库，后续沿用该服务地址及账号上次成功同步的库。无库时复用客户端已有的创建页。初始同步遇错会保留当前选择并提供重试。已绑定后台同步的会话恢复时直接打开本地内容。

第二轮将安卓的工作区入口改为只接受已登录账号及其已就绪的库。登录时用 Android Keystore 加密保存当前会话和该账号的笔记库列表。后台任务是否调度独立保存。正常重启时恢复当前账号，显式退出时取消任务并删除活动会话，支持断网退出。早期 APK 写入的后台绑定仍可恢复；单独的最近笔记库记录不能恢复登录。

手机的品牌栏使用紧凑布局。小高度下输入登录信息时收起封面和风格控件，为密码框与登录按钮留出空间。系统栏和键盘占位沿用 Android 原生窗口的 Insets 处理。

第三轮在 MuMu 默认横屏复现了首页滚动。设备的可见区域为 1098 × 594 CSS px，超出了原来针对窄屏的断点。登录卡片和封面继承了桌面端的 670px 最小高度，叠加上下外边距与边框后整页高达 754px。「白昼」与「黑夜」继承了安卓通用按钮的 48px 最小高度，每个选项实际只有约 42px 宽。之前的回归只核对窄屏登录按钮的位置，漏掉了整页高度和主题选项的比例。

Android 登录页现在按可用视口铺满。矮横屏将品牌栏放在左边，邮箱、密码并排。两个主题选项等宽，按钮外观和 48px 触控高度分别设置。字体放大、错误换行和系统键盘缩小窗口时仍可自然滚动。Activity 也会原地处理显示密度和系统字号变更，保留输入和原生会话恢复能力。

### 发布补充

首次推送合并后的 `v0.1.6` 标签时，GitHub Actions 的客户端构建全部通过，Server image 因 Docker 构建上下文忽略 `skills/wenote-notes/SKILL.md` 而失败，Release job 因此跳过。补充 Docker 上下文白名单、镜像复制步骤和多架构标签检查，并加入 `tests/release/check-web.py` 回归断言。主工作区没有 Docker 守护进程，结构检查退出 0，实际多架构镜像由 GitHub Actions 验证。保留失败的 `v0.1.6` 标签，修复后的正式发布标签采用 `v0.1.7`。

`v0.1.7` 发布工作流 `46222807930` 已全部成功。Windows、macOS、Linux 和 Android arm64 安装包、服务端双架构镜像检查及 GitHub Release 均完成。发布页为 [WeNote v0.1.7](https://github.com/invokerw/we-note/releases/tag/v0.1.7)。

## TDD 与自审

| 阶段 | 命令或操作 | 结果 |
| --- | --- | --- |
| 入口复现 | 对基线添加首次同步后进入工作区、手机认证布局的断言 | 两项均失败。基线登录回调没有打开工作区 |
| 交互复现 | `node apps/web/tests/android-entry.mjs` | 修复前点击黑夜，按钮的选中状态仍为 false |
| 键盘复现 | Android 15 打开系统键盘，再运行对应的 360 × 484 浏览器断言 | 修复前登录按钮超出视口，断言退出 1 |
| 打包界面回归 | `node apps/web/tests/android-entry.mjs` | 通过。覆盖日夜切换、短屏、首次同步失败重试、空库、多库选择及记忆、手动同步和离线恢复 |
| 共享入口回归 | `node apps/web/tests/desktop-storage.mjs` 和 `node --test apps/web/tests/auth-design.test.mjs` | 通过。桌面选择目录、同步重试和工作区恢复均可用 |
| Android 端到端回归 | `node apps/web/tests/android.mjs`，连接 Android 15 专用设备和独立验收服务 | 全部通过，包括登录键盘、后台同步、离线重开、系统分享、冲突恢复、分片图片上传和 ZIP 下载。记录为 `dist/acceptance/FIX-20261129-android-sync-onboarding/android-regression.log` |
| 自审 | 核对启动、选库、重试、退出和原生后台绑定。复查完整差异和 Git 空白检查 | 只在同步成功后记忆账号的库，忽略 Android 以往残留的桌面目录。将源码文本断言替换为生产前端包的交互回归 |
| 第二轮失败复现 | 用第一轮的前端产物运行新增的登录态回归，另从 MuMu 强制停止并重启旧 APK | 浏览器断言退出 1。旧包上仅本地库记录就能显示「打开笔记」 |
| 第二轮界面验证 | `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/sync-conflicts.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node --test apps/web/tests/auth-design.test.mjs` | 全部退出 0。覆盖登录页隐藏和打开动作校验、退出后重启、保留前台会话、旧后台绑定和桌面路径 |
| 第二轮 APK 验证 | MuMu 保留旧库数据覆盖安装，Android 15 保留旧版有效后台会话覆盖安装，再运行 `node apps/web/tests/android.mjs` | 均通过。验证离线恢复与退出、换账号只看到该账号的库、重新登录后读到原笔记、后台调度、同步冲突与附件。记录在 `mumu-account-upgrade.log`、`api35-account-upgrade.log`、`account-android-regression.log` |
| 第二轮自审 | 检查未登录可触达的入口、首次建库重试、关闭后台同步、退出时的异步凭据刷新及旧包升级 | 前后台使用同一份原生加密凭据；旧任务回报按代次和后台状态检查。复查最终差异并运行 `git diff --check` |
| 第三轮失败复现 | `node apps/web/tests/android-entry.mjs`，并实测 MuMu 已安装的第二轮 APK | 新断言在旧界面退出 1。MuMu 白昼和黑夜下都能向下滚 160px，登录按钮的下边缘超过视口。旧 APK 更改显示密度后，原生会话恢复调用也会失效 |
| 第三轮界面回归 | `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node --test apps/web/tests/auth-design.test.mjs` | 全部通过。七种视口检查整页范围、按钮可见性、两个主题选项的比例和实际触控区域。额外检查大字及长错误提示在矮视口可以滚动到达 |
| 第三轮 APK 回归 | MuMu 安装新版实测三种视口及 150% 系统字号。独立 Android 15 运行 `node apps/web/tests/android.mjs` | 两台设备均通过。调整显示密度可保留正在输入的邮箱并调用原生会话恢复。Android 15 同时验证系统键盘、登录进入工作区、离线重开、后台同步、冲突与附件 |
| 第三轮自审 | 复查两套主题的实际命中区域、矮横屏排列、键盘和字体放大时的溢出。检查完整差异并运行 `git diff --check` | 横竖屏保留纵向滚动能力以容纳额外内容。MuMu 已恢复原来的显示设置并停在登录页 |

## 客户端与设备验证

| 项目 | 实测结果 |
| --- | --- |
| 构建 | 在 `apps/client` 运行 `npm exec -- tauri android build --ci --debug --apk --target aarch64 x86_64`，构建时设置 `CARGO_PROFILE_DEV_DEBUG=0` |
| 本轮 APK | `dist/acceptance/FIX-20261129-android-sync-onboarding/WeNote-Android-login-layout.apk`，支持 arm64-v8a 和 x86_64，Android 调试签名通过 v2 验证 |
| 本轮 SHA-256 | `cf66c54120d2a2425e803b559a57ae49f5ee3db23a72e590f8cb8324cc99cc62` |
| MuMu | Android 12、WebView 110。360 × 776 可用视口无横向溢出。账号登录后直接看到并读到服务端的测试笔记 |
| 同步与账号 | 在设备上验证手动同步、启停后台同步、断开 API 后强制停止并重开、退出重登、空账号首次建库 |
| 系统键盘 | MuMu 的内置输入法报告零高度，已在 360 × 401 短视口验证滚动。独立 Android 15 的系统键盘将视口从 707 压到 484dp，密码和登录按钮均在键盘上方，收起键盘后恢复原高度 |
| 证据 | `dist/acceptance/FIX-20261129-android-sync-onboarding/` 下的 `03-notebook.png`、`android15-02-keyboard.png`、`mumu-delivery.log` 和 `api35-delivery.log` |
| 第二轮退出后截图 | `dist/acceptance/FIX-20261129-android-sync-onboarding/06-signed-out.png`，MuMu 360dp 竖屏 |
| 第三轮三种视口 | MuMu 默认横屏 1098 × 594、手机竖屏 360 × 776、矮横屏 800 × 336。键盘收起时，白昼和黑夜的实测滚动距离均为 0px。每个主题选项约 57 × 29px，两侧等宽，触控高度 48px。150% 系统字号下可以看到密码框、登录按钮及长错误提示 |
| 第三轮证据 | `dist/acceptance/FIX-20261129-android-sync-onboarding/layout-before-measurements.json`、`layout-after-measurements.json`、同目录的 `layout-after-*.png`、`layout-system-font.log` 和 `layout-android-regression.log` |
| 安装 | `adb -s 127.0.0.1:16384 install -r dist/acceptance/FIX-20261129-android-sync-onboarding/WeNote-Android-login-layout.apk` |

## 独立验收服务

服务仅绑定本机 `127.0.0.1:18429`。MuMu 通过 `adb reverse tcp:18429 tcp:18429` 访问。服务二进制从任务分支的 `services/api/cmd/wenote-api` 编译，数据、日志和 PID 文件位于 `dist/android-acceptance/server/`。启动参数为 `-addr 127.0.0.1:18429 -public-url http://127.0.0.1:18429`。专用测试账号记录在本机忽略目录的 `accounts.json`，与生产账号独立。

MuMu 当前停在已退出的登录页，设备保留测试笔记。登录本轮测试账号后可阅读“欢迎使用 WeNote.md”。直接关闭应用并重开可恢复自己的笔记；在个人设置退出账号后重开会看到登录页。验收通过后按服务 PID 文件核对并停止该进程，再清理任务分支和 worktree。

## 状态与用户验收

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-11-29 | PLANNED | 从 main 建立任务分支并登记需求 |
| 2026-11-29 | IN_PROGRESS | 用户选择方式 2，完成修复、构建、两台模拟器验证与自审 |
| 2026-11-29 | DELIVERED | 已交付上述 APK 与受测提交，MuMu 安装和本地服务保留，等待用户验收 |
| 2026-11-29 | CHANGES_REQUESTED | 按桌面端的活动账号规则修正未登录入口，原分支继续验收 |
| 2026-11-29 | DELIVERED | 已将第二轮 APK 覆盖安装到 MuMu，停在已退出的登录页，等待用户验收 |
| 2026-11-29 | CHANGES_REQUESTED | 检查登录首页滚动和日夜切换控件拉伸 |
| 2026-11-29 | DELIVERED | 第三轮 APK 已覆盖安装到 MuMu，可直接在登录页切换白昼、黑夜及横竖屏验收。安装包与设备包的 SHA-256 一致，独立验收服务可用 |
| 2026-11-29 | ACCEPTED | 用户确认第三轮任务分支版本验收通过，授权合并到本地 `main` 并创建新的 release |
| 2026-11-29 | MERGED | 验收提交已快进合入本地 `main`，任务提交 `0f3cb802cc7ddd43701acd51906b0fd4a712a627` 在主分支可追溯。`v0.1.7` 发布工作流已完成 |

## 验收通过后的清理

| 项目 | 结果 |
| --- | --- |
| 合并后的主分支 | `main@c17823a2f679ddcc71467f6791f982c4d4140dd8`，远端 `origin/main` 已同步 |
| 发布标签 | `v0.1.7`，GitHub Release 已生成。失败的 `v0.1.6` 标签保留作历史记录 |
| 本地 APK 和证据 | `dist/acceptance/FIX-20261129-android-sync-onboarding/` |
| 验收服务 | `127.0.0.1:18429` 已停止 |
| 任务 worktree 与分支 | 待清理 |
