# 同步冲突弹窗与客户端更新设置

## 需求与范围

> 点击同步冲突的按钮弹出来的框是不是不太符合ui风格
>
> 还有客户端更新的ui也和其他不一样
>
> 修复这两个问题吧‘

2026-12-04 登记 `PLANNED`。基线为本地 `main@79d72a7`，任务分支 `codex/bugfix-conflict-update-ui-20261204`，worktree `/Users/weifei/code/we-note/.worktrees/FIX-20261204-conflict-update-ui`。在此分支验收。

从本地笔记库打开「同步冲突」，空状态会缩成带浏览器默认粗边框的小框。从头像打开「个人设置 → 客户端更新」，开关紧挨文字且形状与「设备与同步」不同。范围为安装版共享的冲突视图和桌面更新面板，包含登录页的更新入口。沿用现有同步及更新协议和 Mantine AppShell 布局，主题沿用工作区 ConfigProvider 和个人明暗色设置。

## 验收条件

- 从笔记库的「同步冲突」打开居中、圆角的 Ant Design Modal。空状态与操作区有稳定的宽度和间距。可查看已有冲突，比较副本、编辑合并文本、处理后看到空状态。窄屏可切换比较内容。关闭、Escape 与 Android 返回正常，进行中的提交防重复操作。
- 从个人设置打开「客户端更新」。当前版本、检查动作与检查结果同组展示，自动下载设置复用「设备与同步」的标签和开关行。宽窄窗口与明暗主题下控件和状态均可读。设置标签、开关及键盘操作有效，旧版保存的选项可恢复。
- 登录页入口、设置页下载更新、准备重启、失败提示和未保存笔记保护继续走原生更新流程。

## 兼容性与交付计划

以正式标签 `v1.4.0` 为基线。服务端笔记、附件、阅读保护、同步冲突副本和设备绑定的数据结构均沿用既有实现。发布时替换客户端，用已有笔记库和 `wenote-desktop-auto-download` 偏好复验。回滚时重装 v1.4.0 并打开原有库，无需数据迁移。最低客户端门禁沿用发布配置 `1.1.0` 与原升级提示。本轮交付任务 worktree 构建的 macOS 客户端、专用本地登录环境及浏览器回归结果。

## 执行记录

- 2026-12-04 转 `IN_PROGRESS`。在任务 worktree 运行 `npm run build:desktop --prefix apps/web`，从打包入口运行 `node apps/web/tests/sync-conflicts.mjs` 和 `node apps/web/tests/desktop-updater.mjs` 先复现，再修复并复测。另核对相邻设备设置、升级提示和桌面构建。
- 红阶段基线桌面前端构建退出 0。上述两个 Chrome 回归分别退出 1。宽屏空冲突框宽 148.25px、圆角 0、边框 3px。更新开关高 22px、圆角 4px，开关贴在行首。截图保存在 `dist/acceptance/before/`。

## 修复与自审

- `SyncConflicts` 使用工作区主题的 `Modal`、`Empty`、`Button`、`Input.TextArea` 和 `Alert`。空态桌面宽 440px，进入对比时扩至 760px。对比内容独立滚动，窄屏保留可切换的两份内容。关闭动画完成后焦点回到列表入口。进行中的处理会拦住关闭按钮、Escape 与 Android 返回。
- 客户端更新和设备同步共用状态卡样式与 `SettingsSwitchRow`。更新页将版本、状态和检查按钮放入同一卡片，开关位于说明右侧。通过唯一标签关联支持点击文字和键盘操作。登录页更新弹窗复用 `WorkspaceTheme` 的字体、圆角、主色与明暗算法。工作区布局继续使用原 Mantine AppShell。
- 自审批对个人设置、登录页及 GM 的开关调用方，通用按钮规则已排除 Ant Design Switch。手机触控用例曾因弹窗移至 portal 后按钮小于 48px 而退出 1，补回比较按钮、操作按钮和关闭入口的触控区后通过。核对了「检查更新」图标的辅助名称、同步状态卡原有下边距及两份一致的行对齐。视觉回归等待弹窗完成入场后再验证和截图。

## 验证结果

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` | 0 | 任务 worktree 的 TypeScript 检查、网页与安装版前端生产构建通过 |
| `WENOTE_UI_PREVIEW_DIR=dist/acceptance/after node apps/web/tests/sync-conflicts.mjs` | 0 | 1280 × 800、390 × 800，亮暗主题。验证居中、边框、空状态、手机分栏切换、合并提交参数与忙碌时拦截返回，关闭后入口恢复焦点 |
| `WENOTE_UI_PREVIEW_DIR=dist/acceptance/after node apps/web/tests/desktop-updater.mjs` | 0 | 在 1100 × 800 浅色和 690 × 800 深色设置页核对版本卡、可访问状态、开关尺寸与「设备与同步」右边缘。验证点击说明、空格切换、跨重载保持、手动下载、重启前检查与草稿保护 |
| `node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/native-upgrade.mjs` | 0 | 桌面同步、手机设置分类和系统返回、旧会话、强制或可选升级入口通过 |
| `WENOTE_API=dist/local/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs --browser` | 0 | 独立临时服务器上的真实双设备同步与冲突、跨账号存储、Web 设置及打包客户端浏览器综合回归通过。日志 `dist/acceptance/e2e.log` |
| `node --test tests/release/desktop-updater.mjs`、`python3 tests/release/check-login.py http://127.0.0.1:18847 1.4.0` | 0 | 更新清单测试通过，低于 `1.1.0` 或缺少版本号的登录收到 426 及升级地址 |
| `git diff --exit-code v1.4.0 -- services/api crates/sync-core apps/client/src-tauri/src/updater.rs apps/web/src/desktopUpdate.ts` | 0 | 服务端数据及恢复链路、冲突处理、更新状态与缓存读写和 v1.4.0 相同。上述回归读回已有的下载偏好并打开笔记 |

界面截图来自实际打包页面，在 Chrome 配合受控原生接口操作。手机返回走 Android 回调。本轮的原生构建为 Apple Silicon macOS，Windows、Android 和 iOS 的系统安装流程留给对应平台验收。

## 交付时的客户端与登录环境

- 在 `apps/client/` 执行 `CARGO_NET_OFFLINE=true ./node_modules/.bin/tauri build --debug --bundles app --config ../../dist/acceptance/macos-build.json`，退出 0。验收包使用独立应用标识 `com.wenote.acceptance.conflict-update` 和 v1.4.0 的正式更新公钥。用同一公钥运行 `buildManifest` 验证本地留存的 Mac、Windows 正式更新包及清单通过。
- 从任务 worktree 运行 `open dist/acceptance/WeNote.app`。交付包通过 `codesign --verify --deep --strict dist/acceptance/WeNote.app`。在登录页选「切换服务器」，添加 `http://127.0.0.1:18847` 后登录，首次使用时选择本地笔记目录。
- `./scripts/local.py start --port 18847` 已启动本机验收服务，采用 `WENOTE_MIN_CLIENT_VERSION=1.1.0` 和 v1.4.0 发布页。在该实例验证普通账号 `ui-review@example.invalid` 可通过登录表单打开「界面验收」库和「验收笔记.md」。PID `21837`，数据 `services/api/data/`，日志 `dist/local/server.log`。运行 `./scripts/local.py status` 可查询，验收完成后的停止命令为 `./scripts/local.py stop`。
- 在笔记库点击「同步冲突」查看空状态，点击「关闭」返回。点击头像 → 个人设置 → 客户端更新，操作自动下载开关及检查更新按钮。效果截图见 [桌面同步冲突](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/after/conflicts-desktop-light.png)、[手机深色弹窗](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/after/conflicts-phone-dark.png) 和 [客户端更新](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/after/update-light.png)。

## 分支验收

2026-12-04 `DELIVERED`。受测功能提交 `3821ba9`，`git diff --check` 和 `git diff --cached --check` 均退出 0。任务分支、worktree、客户端及 18847 服务保留供用户验收。

2026-12-04 `ACCEPTED`。用户确认「验收完毕」。受测修复为 `3821ba9`，交付提交为 `e44bbce`。已通过 `git diff --exit-code 3821ba9 e44bbce -- apps` 核对两者的客户端代码一致。

## 合并与归档

2026-12-04 13:51（上海）`MERGED`。本地 `main` 从 `1b442d4` 快进至 `59c9871`。已用 `git merge-base --is-ancestor` 核实受测修复 `3821ba9`、交付提交 `e44bbce` 和集成提交均已合入。

- 在原任务分支集成了同期的紧凑窗口侧栏修复。开发账本保留两条任务记录。用 `git patch-id --stable` 双向比对 `apps/` 的差异，集成前后两项改动的补丁分别一致。
- 从集成后的任务 worktree 重新执行 `npm run build:desktop --prefix apps/web` 和 `npm run build --prefix apps/web`，均退出 0。`node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/ios-entry.mjs`、`node apps/web/tests/native-upgrade.mjs` 及 `WENOTE_API=dist/local/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs --browser` 均退出 0，覆盖更新开关和下载、同步冲突处理及紧凑窗口侧栏。[复测日志](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/evidence/)
- 已逐文件核对交付时的客户端、网页和 8 张前后截图。归档 macOS 包通过 `codesign --verify --deep --strict`。[macOS 验收包](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/WeNote.app) · [网页产物](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/web/) · [修复前截图](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/before/) · [修复后截图](../../dist/acceptance/FIX-20261204-conflict-update-ui-3821ba9/after/)
- 从原 worktree 执行 `./scripts/local.py stop` 后，`status` 显示服务已停止，PID 文件已移除，端口 `18847` 可重新绑定。逐文件核对 7 份停服后数据，归档数据库的 `PRAGMA quick_check` 返回 `ok`。已用 `git worktree list` 和 `git show-ref` 核实本次任务工作树和本地分支均已清理。
