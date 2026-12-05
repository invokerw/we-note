# 手机系统栏跟随页面外观

用户反馈「黑夜主题在我的小米17上面上下有白色缝隙」，确认「修复一下吧」。Android 共享 Activity 固定使用白底浅色栏，iPhone 17 模拟器在系统浅色、登录页黑夜时也复现上下白带。修复前截图见 `/private/tmp/wenote-ios-850F-light-night.png`。

2026-12-01 从 `main` 的 `6f6f6c7` 登记为 `PLANNED`，根据修复要求转为 `IN_PROGRESS`。任务分支 `codex/bugfix-mobile-theme-bars-20261201`，worktree `.worktrees/mobile-theme-bars-20261201`。只涉及移动客户端，无独立服务端改动。

## 验收条件

- Android 与 iOS 登录页白昼、黑夜切换时，上下安全区颜色和系统图标对比度随之切换。
- 笔记库使用实际生效的外观，覆盖手动、跟随系统、定时模式、退出或返回同步页和重开。
- 保留现有系统栏、键盘和刘海避让。在任务 worktree 构建，运行移动端入口回归并交付可验收的客户端。

## 实现和测试

- 登录或同步页读取其独立的白昼、黑夜预览。打开笔记库后读取实际生效的深浅色和外观模式。主题改变时沿用页面的颜色变量，并串行更新原生系统栏。
- Android 使用原有 Insets 占位，更新占位背景及系统图标亮度。iOS 更新承载 WebView 的背景及窗口外观，选择跟随系统时释放窗口的强制外观。
- `npm run build:desktop --prefix apps/web` 退出 0。修复前 `node apps/web/tests/android-entry.mjs` 在黑夜预览首次断言等待原生调用超时，退出 1。修复后该测试及 `node apps/web/tests/ios-entry.mjs` 均退出 0；覆盖窄屏与横屏登录布局、登录预览、打开笔记库、返回同步，以及手动、跟随系统和定时外观。
- `npm exec -- tauri ios build --ci --target aarch64-sim --no-sign` 在 `apps/client` 退出 0。模拟器 `EC222161-6AB4-42D2-943B-21E32B03056C` 安装该构建，以系统浅色分别启动白昼、黑夜偏好的登录页。修复后黑夜页面上下均为深色且状态栏图标为亮色，截图在 `dist/theme-bars/ios-light.png` 与 `dist/theme-bars/ios-night.png`，安装包在 `apps/client/src-tauri/gen/apple/build/arm64-sim/WeNote.app`。
- `cargo check --locked -p wenote-desktop` 退出 0。`WENOTE_TEST_ORIGIN=http://localhost:18421 node apps/web/tests/theme.mjs` 退出 0，覆盖定时切换、持久化、编辑器及响应式布局。
- `npm exec -- tauri android build --ci --apk --debug --target aarch64` 退出 0；本地安装 SDK 时补齐 Google 官方平台元数据，并为临时 Gradle 仓库配置可达的 Google Maven 地址。`apksigner verify` 通过，APK 原生库 ABI 为 `arm64-v8a`。安装命令 `adb install -r dist/theme-bars/WeNote-android-arm64-debug.apk`。
- MuMu 独立实例 4 的 ADB 端口为 16512。使用系统浅色，实际登录笔记库，在个人设置的外观页分别选择深色、浅色，再返回列表；同一位置截图的顶部与底部颜色在深色为 `#111720`、浅色为 `#ffffff`。竖屏冷启动后保持选择。MuMu 隐藏系统手势横条，小米 17 的实际手势区由用户验收。截图在 `dist/theme-bars/android-portrait.png`。iPhone 17 模拟器系统浅色下，登录黑夜图上下像素均为 `#121b2b`。可安装的模拟器包 `dist/theme-bars/WeNote-ios-simulator.zip` 已经本机签名校验。
- 验收服务 `./scripts/local.py start --port 18421`，`http://127.0.0.1:18421/healthz` 返回 `ok`，PID 76248。日志为 `dist/local/server.log`，数据在 `services/api/data`，停止命令 `./scripts/local.py stop`。专用测试帐号 `bars@example.invalid`，密码 `MobileBars-18421`，MuMu 已通过 ADB reverse 连接本机端口。

## 分支交付

2026-12-01 `DELIVERED`。自审检查两套独立主题偏好、原生颜色和图标更新、页面转换次序与平台编译条件；两端包均已安装运行。`git diff --check` 通过。任务分支保留供验收。

## 验收与合并

2026-12-01 08:52 +0800 `ACCEPTED`。用户确认「验收完毕」。

2026-12-01 08:52 +0800 `MERGED`。本地 `main` 从 `6f6f6c7` 快进至修复提交 `1137873`，已核对提交包含关系。Android APK、iOS 模拟器安装包和截图已归档至主工作区 `dist/theme-bars/`，与任务工作区的文件逐项比对一致。已停止 18421 端口的验收服务并关闭两台验收模拟器，已移除任务 worktree 和分支。
