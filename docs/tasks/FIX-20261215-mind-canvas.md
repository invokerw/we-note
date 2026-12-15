# 思维导图画布背景跟随应用外观

| 项目 | 内容 |
| --- | --- |
| 任务 / 日期 / 类型 | `FIX-20261215-mind-canvas` / 2026-12-15 / `bugfix` |
| 状态 / 验收 | `DELIVERED` / 任务分支验收 |
| 基线 | `main` 的 `2c7ebda6620b8dd133e521ee59da7a1e029690ba` |
| 任务分支 | `codex/bugfix-mind-canvas-20261215` |
| worktree | `/Users/weifei/.codex/worktrees/mind-canvas-20261215/we-note` |
| 影响端 | Web、桌面、Android、iOS 共用的思维导图。无服务端改动，使用任务工作区的独立实例验收。 |

## 原始需求与范围

> 思维导图的主题也是这样。底色问题修复下
>
> 继续修复

打开一篇 `.mind.json`，进入「主题」，试用莓果或青绿。原有六套内置主题会同步改变整张图和缩略图的底色，使画布与工具栏、笔记工作区脱节。用户希望延续 Markdown 正文样式的背景规则。默认画布跟随 WeNote 外观，主题改变节点和分支。保留导图已有的手选纯色能力及节点、连线等自定义属性。不调整其他编辑器、导图布局或服务器数据结构。

沿用 `WorkspaceShell` 的 Ant Design `ConfigProvider`、`Segmented`、`ColorPicker`、`Button`，以及现有 Mantine `AppShell`。控件与画布使用工作区外观变量，继续沿用现有布局迁移计划。[导图设计](../思维导图主题设置设计.md)

## 验收条件

- [x] 明暗外观下，六款内置主题的默认画布和主题卡片均使用应用底色。试用、取消、应用、保存和重开时保持一致。主题仍区分节点和连线配色。
- [x] 编辑与只读预览即时跟随应用切色，旧文件能正常显示。预览或切色不写入文件，不丢失选区、草稿和自定义节点样式。
- [x] 在「主题 → 背景」明确默认行为，手选纯色跨主题和明暗切换保留。重置后恢复应用底色。检查窄屏和客户端入口。

## 兼容与发布

以 `v1.9.1`（`468b672`）为上一个正式版本。保持服务端数据、文件 ID、附件及历史引用和 `.mind.json` 协议，既有 `meta.wenoteAppearance.background` 手选值保留。最低客户端版本与低版本提示维持原状。无需迁移。发布前保留原静态资源和安装包，更新 Web 和客户端后用旧文件检查背景切换与重开。失败时恢复原前端和客户端包，文件仍可从历史恢复。发布说明记录思维导图主题不再改动默认画布底色。

## 开发与验证记录

- 2026-12-15 `PLANNED`。从 `main` 创建并关联独立工作区，`git status -sb` 确认初始工作区干净。保留 Vditor 的独立验收环境。
- 2026-12-15 `IN_PROGRESS`。计划在本机 `18966` 端口运行隔离站点。先运行导图单测与 `apps/web/tests/theme.mjs` 检查旧行为，再实现修复，复跑编辑器和客户端相关回归，检查构建、截图和完整差异。在本分支交付独立验收网页及 macOS 验收包。
- `./scripts/local.py start --port 18966`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18966/healthz` 退出 0。基线由独立工作区构建，服务 PID `33593`。`npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 退出 0。首次在 `apps/client/src-tauri` 单独执行 `cargo build --locked --lib` 退出 101，原因为新工作区尚未生成 `apps/client/dist`，改为先构建桌面资源再复核。
- 红阶段。在 `apps/web` 执行 `node --check tests/theme.mjs` 退出 0。`node --test tests/mind-appearance.test.mjs` 退出 1，主题的文件基础色含 `#f6f6f6`。`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs` 退出 1，经典导图实际画布为 `rgb(246, 246, 246)`，同一界面的工具栏为 `rgb(255, 255, 255)`。测试还覆盖有旧底色的青绿导图、手选白底的旧夜色、主题试用和重置后重开。
- 绿阶段。删除六组主题中写死的画布底色，在运行时用 `var(--paper)` 统一画布与缩略图。用户应用主题时，文件保存通用浅色基础值 `#ffffff` 供外部阅读器使用。界面从 `meta.wenoteAppearance.background` 读取用户指定的纯色，背景页以「随应用外观」提示默认值。在 `apps/web` 执行 `node --test tests/mind-appearance.test.mjs`、`npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs` 均退出 0，导图单测 6 项通过。
- 自审时检查了编辑器、回收站、打印弹窗的挂载位置及主题预览、历史栈和文件保存路径。打印弹窗挂在工作区之外，因此单独让包含导图的预览纸张继承相同的底色。旧文件在渲染期间叠加配色，无需改动原始数据、主题识别、选区恢复或历史栈。额外补测一键搭配、切换系统外观后保留手选背景及打印纸张底色。首次加测一键搭配时 `node tests/theme.mjs` 退出 1，按钮的辅助名称中含图标。用按钮角色及名称文本匹配后复跑退出 0。
- 在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`，86 项通过，退出 0。设 `WENOTE_TEST_ORIGIN=http://localhost:18966`，以 `node tests/<名称>.mjs` 分别运行 `note-find`、`phase4`、`phase2`、`personal-settings`、`trash`，均退出 0。
- `node tests/reading-password.mjs` 未提供测试账号、使用未验证邮箱时各退出 1。参考服务端测试，仅在本工作区的测试数据库为新建的临时账号设置 `email_verified_at=created_at`，传入 `WENOTE_TEST_EMAIL`、`WENOTE_TEST_PASSWORD` 后重跑退出 0，覆盖手机上锁后关闭导图设置。演示账号与该账号分开。
- 在 `apps/client` 运行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Mind Canvas","identifier":"com.wenote.desktop.localtest.mindcanvas","plugins":{"wenote-local-test":{"port":18966}}}' -- --locked`，再运行 `codesign --verify --deep --strict '../../target/debug/bundle/macos/WeNote Mind Canvas.app'`，到 `src-tauri` 复跑 `cargo build --locked --lib`，均退出 0。前端构建有现存的大文件提示。macOS 为本机临时签名调试包，未公证。
- 在 `apps/web` 执行 `node tests/<名称>.mjs`，`android-entry`、`ios-entry`、`native-editors`、`macos-local-test`、`client-mcp`、`desktop-close`、`desktop-storage` 均退出 0。使用 Chrome 驱动已构建的客户端资源，覆盖移动入口、导图离线修改与重开、同步及桌面本地账号隔离。未进行手机真机测试。
- 在 `apps/web` 两次执行 `node --input-type=module < /private/tmp/we-mind-20261215/demo.mjs`，退出 0。Chrome 从登录页进入带旧青绿底色的示例。检查桌面及 390 × 844 视口，画布、工具栏与六张卡片的实测背景在浅色下均为 `#ffffff`，深色下均为 `#111720`。切色及取消试用后服务端内容与原字节相同。人工复核了 `dist/local/mind-light.png`、`mind-dark.png`、`mind-background.png` 和 `mind-phone.png`。
- 复查实现、测试、设计说明、账本与本记录。`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/plugins/mindFile.ts` 及 `git diff --exit-code 2c7ebda -- apps/web/src/plugins/mindAppearanceView.ts apps/web/src/plugins/MindCanvas.tsx apps/web/package.json` 均退出 0。未引入新依赖，保留外部导入的自定义主题原有行为。`./scripts/local.py status` 及 `curl --noproxy '*' -fsS` 分别访问 `localhost:18966/healthz` 和 `127.0.0.1:18966/healthz` 均退出 0。

## 交付记录

2026-12-15 `DELIVERED`。受测提交 `737c28d9cab4467aea169e7a4d0673062d7cf0cc`。`git diff --cached --check`、`git diff --check 2c7ebda..HEAD`、`./scripts/local.py status`、`curl --noproxy '*' -fsS http://localhost:18966/healthz` 退出 0。该提交在 `apps/web` 复跑 `node --test tests/mind-appearance.test.mjs` 和 `WENOTE_TEST_ORIGIN=http://localhost:18966 node tests/theme.mjs`，均退出 0。任务分支保留供验收，未合入 `main`。

## 验收环境和步骤

- [海岛骑行.mind.json](http://localhost:18966/?vault=pvmmekqg&note=file_76c25b9aeaf4f061714d2b28ca2619b2) 可用本地演示账号 `mind@example.invalid` 登录，密码单独随交付提供。示例内保留旧版青绿底色，直接打开即可观察修复效果。
- 独立实例 `http://localhost:18966`，PID `33593`，数据在 `services/api/data/`，日志在 `dist/local/server.log`。通过验收后在本任务工作区运行 `./scripts/local.py stop`。验收期间保持运行。
- macOS 从本工作区运行 `open 'target/debug/bundle/macos/WeNote Mind Canvas.app'`。本地测试包连接 `http://127.0.0.1:18966`，使用独立的应用标识和目录。

1. 点击导图工具栏的「主题」，依次试用莓果、暖阳和一键搭配。观察节点和连线变化，画布、主题卡片与工作区底色保持一致。取消后维持已保存状态。
2. 在「个人设置 → 外观」切换浅色与深色，检查导图和预览卡。右键文件选择「导出为PDF」，检查预览纸张与画布的底色。
3. 在「主题 → 背景」设置纯色。换主题应保留该色。点击「画布背景」旁的重置按钮，确认显示「随应用外观」，保存并重新打开后仍跟随应用。
