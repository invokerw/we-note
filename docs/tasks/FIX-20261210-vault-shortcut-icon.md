# 侧栏快捷建库只显示加号

> 这个变成一个+就好。现在有点挡笔记库的名字了

2026-12-10 登记 `FIX-20261210-vault-shortcut-icon`，类型 `bugfix`，状态 `MERGED`。基线为 `main@02775fd`。原验收分支为 `codex/bugfix-vault-shortcut-icon-20261210`，原工作树为 `/Users/weifei/.codex/worktrees/vault-shortcut-icon/we-note`。

## 范围与验收条件

打开已有笔记库的目录，库名右侧的「＋ 新建库」与库选择框争用侧栏宽度。截图圈出的区域对应 `NewVaultShortcut`，供网页和安装版工作区共用。手机从笔记列表打开目录。设置中的库管理和侧栏下方的「新建笔记」属于其他入口。

- [x] 目录快捷按钮只显示加号。桌面上按钮为紧凑的方形，普通四字库名能在同一行完整显示，手机上保留触控空间。
- [x] 悬停提示和辅助功能名称均为「新建笔记库」。鼠标与键盘均可打开原有命名弹窗，取消后仍在原库，正常创建可进入新库。
- [x] 从任务工作树验证网页宽窄屏、浅深色及安装版前端的工作区入口。提供可登录的网页验收环境。

工作区使用 `WorkspaceTheme` 的 Ant Design `ConfigProvider`、`Button`、`PlusOutlined` 和 `Choice`。Mantine `AppShell` 负责目录布局，本次沿用现有布局和主题。

## 兼容与交付计划

`main` 包含 `v1.9.0`，已发布的 `v1.9.1` 同样使用这组建库接口。调整范围为客户端按钮及其布局，沿用两版的账号、笔记库、笔记数据格式与 API。先用基线前端和验收账号建立笔记库，再更新网页资源并打开原库验证。安装版随下一次客户端构建更新。回滚可重新部署前一版网页或安装包，数据库无需迁移或恢复。发布镜像的最低客户端版本沿用 `1.1.0` 和原升级提示。

## 开发记录

- 2026-12-10 `PLANNED`，已在独立任务工作树登记截图中的侧栏入口。
- 2026-12-10 `IN_PROGRESS`。`./scripts/local.py start --port 19034` 退出 0。在基线页面用普通账号登录后，1040 × 800 窗口的侧栏宽 176 px，建库按钮宽 96.84 px，「工作笔记」显示区域宽 12.16 px。使用 `library-ui.mjs` 和 `desktop-storage.mjs` 添加回归，再构建 Web 与安装版前端，验证移动入口。[基线截图](../../dist/accepted/FIX-20261210-vault-shortcut-icon/evidence/shortcut-before.png)
- 红阶段，`WENOTE_TEST_ORIGIN=http://127.0.0.1:19034 node --test --test-name-pattern=侧栏建库加号 apps/web/tests/library-ui.mjs` 退出 1。紧凑桌面的四字库名被截断，手机上的按钮仍显示「新建库」。
- 同一基线上 `npm run build:desktop --prefix apps/web` 退出 0，`node apps/web/tests/desktop-storage.mjs` 因读到旧按钮文案「新建库」退出 1。

## 实现与验证

`NewVaultShortcut` 使用 Ant Design 的纯图标按钮。手机目录里这一个按钮的最小宽度与原有的 48 px 高度匹配。桌面实测按钮由 96.84 px 缩至 32 px，「工作笔记」的实际文字区域由 12.16 px 增至 57.13 px，四个字完整显示。[修改后截图](../../dist/accepted/FIX-20261210-vault-shortcut-icon/evidence/shortcut-after.png)

| 验证 | 命令与结果 |
| --- | --- |
| 网页与安装版构建 | `npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 均退出 0，含 TypeScript 检查。 |
| 浏览器界面 | 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19034` 后运行 `node --test --test-concurrency=1 apps/web/tests/library-ui.mjs apps/web/tests/vault-switch.mjs`，19 项通过。两个新回归覆盖 1040 px 的浅色窗口及 390 px 的深色手机目录、图标、名称、提示和按钮尺寸。 |
| 安装版入口 | `node --test --test-concurrency=1 apps/web/tests/desktop-storage.mjs apps/web/tests/android-entry.mjs apps/web/tests/ios-entry.mjs`，三套均退出 0。Chrome 运行安装版产物，模拟原生调用，覆盖键盘打开、草稿保护、手机建库和切库。 |
| 前端单测 | 从仓库根目录运行时，两个 Vite 用例找不到 `/src/plugins/registry.ts`。改从 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`，81 项通过。 |
| 既有数据与设置 | 新前端用原验收账号登录，Enter 打开并取消，鼠标创建「生活笔记」并进入，切回「工作笔记」后可重新打开原有 `欢迎.md` 并读取正文。个人设置中的管理按钮仍显示「新建笔记库」。`git diff --exit-code v1.9.1 HEAD -- services/api/internal apps/web/src/api.ts` 退出 0。 |
| 版本兼容 | 从 `services/api` 运行 `go test -mod=readonly ./internal/httpapi -run 'Test(ClientVersionGate\|NewClientVersionPolicy)' -count=1` 退出 0，覆盖不满足已配置最低版本时返回 426 和升级信息。 |

自审核对两个生产入口与设置面板。快捷按钮复用了原有事件、禁用条件、悬停提示和辅助名称。尺寸规则仅作用于手机的库名行。回归断言要求库名文字区域具有实际宽度，以免隐藏元素误通过。收紧断言后再运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19034 node --test apps/web/tests/library-ui.mjs`，18 项通过。`git diff --check` 退出 0。

## 任务分支验收环境

2026-12-10 `DELIVERED`。受测修复提交为 `bc5cc66`。`git diff --cached --check` 通过，当轮使用以下验收环境。

- 验收期间在 `http://127.0.0.1:19034/?vault=d42wfkxx` 以 `sidebar-review@example.invalid` 登录。在窄窗口查看「工作笔记」右侧的加号，点击或按 Enter 可新建笔记库。密码随交付消息提供。
- 验收期间的任务实例 PID 为 `64723`，日志 `dist/local/server.log`，数据 `services/api/data/`。`./scripts/local.py status` 报告运行中，`curl -fsS http://127.0.0.1:19034/healthz` 返回 `ok`。停止命令为 `./scripts/local.py stop`。
- 在 `apps/client` 运行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Vault Plus","identifier":"com.wenote.desktop.localtest.vaultplus","plugins":{"wenote-local-test":{"port":19034}}}' -- --locked` 退出 0。[Mac 验收应用](<../../dist/accepted/FIX-20261210-vault-shortcut-icon/WeNote Vault Plus.app>) 连接同一服务，`codesign --verify --deep --strict` 通过。桌面及移动安装版交互在上述浏览器入口验证。

## 验收与合入

2026-12-10 `ACCEPTED`。用户确认「验收完毕」，对应修复 `bc5cc66`、交付记录 `dc561a1`。集成前已保全本轮受测的网页、安装版前端、Mac 应用、服务程序、截图与构建日志。

2026-12-10 12:38（北京时间）`MERGED`。原任务工作树集成 `main@26c0cb1` 时保留了侧栏修复和 v1.9.1 各自的账本记录。`git patch-id --stable` 核对集成后相对主线的代码和测试补丁与受测提交一致。本地 `main` 快进到 `77bf61a`，`git merge-base --is-ancestor bc5cc66 main` 和任务分支的祖先检查均退出 0。

集成后 `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 均通过。在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`，81 项通过。使用任务服务串行运行 `library-ui.mjs`、`vault-switch.mjs`、`desktop-storage.mjs`、`android-entry.mjs` 和 `ios-entry.mjs`，22 项通过，覆盖加号、完整库名、建库和切库。[集成复测日志](../../dist/accepted/FIX-20261210-vault-shortcut-icon/evidence/integrate-ui.log)

受测产物已逐文件比对，归档 Mac 应用的签名验证通过。任务服务已停止，端口 19034 已释放，停服后的 SQLite 归档通过 `quick_check`。已删除原任务工作树和本地分支。[本地验收归档](../../dist/accepted/FIX-20261210-vault-shortcut-icon/)
