# Mermaid 图表升级与编辑、查看工具

| 项目 | 内容 |
| --- | --- |
| ID / 类型 / 登记 | `FEAT-20261214-mermaid-tools` / `feature` / 2026-12-14 |
| 状态 / 验收 | `MERGED` / 任务分支验收通过，已合入本地 `main` |
| 受测提交 | `f60e676` |
| 基线 | `main` 的 `8750531724d09b27fd5c6ebf0fe9af623beaaf2d` |
| 任务分支 | `codex/feature-mermaid-tools-20261214` |
| worktree | `/Users/weifei/.codex/worktrees/feature-mermaid-tools-20261214/we-note` |
| 影响端 | Web、桌面、Android、iOS 共享 Markdown 编辑器。无服务端改动，独立本地服务用于验收。 |

## 用户原始需求

> 升级吧。再支持多种图标模版选择，点击图表全屏查看，图表缩放、拖动画布，导出 SVG、PNG，Mermaid 专用语法高亮，图表主题选择 这些功能吧

## 范围与验收条件

- [x] 将笔记直接使用的 `mermaid` 从 11.17.2 升到 npm 稳定版 12.4.1，保留客户端按需加载、严格安全配置、无效源码提示和旧笔记源码。
- [x] 「更多 → Mermaid 图表」提供流程图、思维导图、时序图、甘特图、饼图、时间线、状态图、ER 图、类图和 Git 分支图。可视化及分屏都能插入可编辑模板，取消不修改文档。
- [x] 可视化、分屏预览和阅读中可点图进入铺满窗口的查看器。支持键盘进出、返回、放大、缩小、滚轮、拖动画布、触摸及一键适应，窄屏可用。
- [x] 可在查看器导出完整 SVG 和 PNG，验证内容和尺寸，缩放拖动不裁切图表。沿用网页下载与原生文件导出通道。
- [x] CodeMirror 可视化代码块和分屏源码高亮 Mermaid 关键字、连线、字符串、数字和注释。
- [x] 可切换 Mermaid 主题并用于预览和导出，默认跟随笔记应用外观。保存设备偏好，不改动笔记。保留图内自定义主题优先权。
- [x] 验证旧笔记、错误恢复、相邻图、切换模式、深浅色及宽窄屏，确认 Markdown 编辑与存储不回归。

沿用 `WorkspaceShell` 中的 Ant Design `ConfigProvider`、Button、Dropdown、Modal 和图标，画布维护指针交互。Mantine AppShell 布局保持现状。排除拖动单个节点反写源码和独立图表文件格式。

## 兼容性与升级

以正式发布 `v1.9.1`（`0fb0059`）为基线。沿用 Markdown 代码围栏、笔记库、附件、历史与同步协议，无需服务器数据迁移。发布时替换 Web 静态资源和原生客户端，复核旧文档加载、保存、导出和模式切换。服务器的最低客户端版本和低版本提示不变。保留前版资源和包，异常时恢复即可，笔记无需还原。release 记录新图表工具及 Mermaid 版本兼容性。

## 计划与状态

- 2026-12-14 `PLANNED` 从 main 建立任务，确定分支验收。
- 2026-12-14 `IN_PROGRESS` 用户要求实现。先在基线运行 `node --test tests/code-highlight.test.mjs` 和浏览器验收，补实现后执行 Web 单测、`phase2.mjs`、工具栏回归、构建及 macOS 本地测试包。使用 `./scripts/local.py start --port 18964` 交付独立实例。
- 2026-12-14 `DELIVERED` 受测提交 `f60e676` 已通过自审及复测。保留独立实例、验收笔记、macOS 调试包和任务工作区，等待用户验收。

## TDD 与回归

| 命令（apps/web 目录，浏览器使用 `WENOTE_TEST_ORIGIN=http://localhost:18964`） | 退出状态 | 观察 |
| --- | --- | --- |
| `node --test tests/code-highlight.test.mjs`（基线） | 1 | `missing Mermaid language`，围栏未注册对应语言。 |
| `node tests/phase2.mjs`（基线） | 1 | 原图表用例通过，点击 Mermaid 后未出现模板选择器。 |
| `node --test tests/mermaid-viewport.test.mjs` | 1 → 0 | 初次缺少画布计算模块，补上后通过光标锚点、双指缩放、平移和边界测试。 |
| `node --test tests/code-highlight.test.mjs` | 1 → 0 | 加入 ER 用例后发现实体关系连线被拆分。优先识别基数，用专属标记给连线上色。 |
| `npm install --save-exact mermaid@12.4.1 --no-audit --no-fund --prefer-offline`、`npm ci --prefer-offline --no-audit --no-fund`、`npm ls mermaid` | 0 | 笔记直接依赖锁定 12.4.1。`@ant-design/x` 自有的间接依赖保留 11.17.2，客户端笔记渲染包已核对版本。 |
| `npm run build`、`npm run build:desktop` | 0 | Web 和客户端生产资源构建通过，有大文件分块提示。 |
| `node --test --test-concurrency=1 tests/*.test.mjs` | 0 | 85 项全部通过。 |
| `node tests/phase2.mjs` | 1 → 0 | 修复弹窗过渡期 Esc 处理和按钮可访问名称。在阅读中切换窄屏，改为读取真实下载文件，保留 CSP。最终通过模板、双编辑器、高亮、三种模式、缩放拖动、导出、主题、错图恢复、混合换行和 ZIP 回归。 |
| `node tests/markdown-toolbar.mjs`、`node tests/native-editors.mjs`、`node tests/note-find.mjs` | 0 | 工具栏、原生图类文件、模式切换与查找通过。 |
| `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/macos-local-test.mjs` | 0 | 浏览器模拟客户端入口。Android 离线笔记中验证查看器、两种原生导出请求的文件名与字节、返回键。iOS、macOS 入口及会话回归通过。 |
| `node tests/client-upgrade.mjs` | 1 → 0 | 首次未传地址，默认实例也未强制版本。另启临时数据实例，设置 `-min-client-version 1.1.0` 和 `WENOTE_TEST_ORIGIN=http://127.0.0.1:54663` 后通过。0.0.0 请求返回 426，旧页面提示刷新，刷新后恢复。该临时实例已关闭。 |
| `git diff --check`（任务根目录） | 0 | 无空白错误。 |

## 构建与自审

- 在 `apps/client/src-tauri` 运行 `cargo build --locked --lib` 首次退出 101，缺少前端产物。先在任务根目录运行 `npm run build:desktop --prefix apps/web`，再执行原命令，均退出 0。
- 在 `apps/client` 运行 `npm ci --prefer-offline --no-audit --no-fund` 和 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Mermaid Tools","identifier":"com.wenote.desktop.localtest.mermaidtools","plugins":{"wenote-local-test":{"port":18964}}}' -- --locked`，均退出 0。在任务根目录执行 `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Mermaid Tools.app'` 退出 0。本地调试包使用独立应用标识，完成构建及签名校验，未实测原生保存对话框。
- 复查完整差异、主题并发、浏览器与原生输出、URL 回收、分屏与可视化源码往返。图表按需加载，串行执行全局配置与渲染，保留严格渲染策略。屏幕与文件复用同一份 SVG。PNG 通常按两倍尺寸输出，长边最多 8192 像素、总量最多 1600 万像素，控制移动端内存占用。
- 复查后修复 ER 连线和键盘交互，取消阅读模式中对 Mermaid 源码的重复高亮解析，重新执行单测、构建、编辑器及客户端入口回归，均通过。使用 v1.9.1 原有的带 BOM、混合换行、表格、公式和 Mermaid 的 Markdown 样例，检查模式切换、保存与导出。未接触生产数据。
- 通过本地 Chrome 自动化登录验收账号，逐一解码 10 种示例，在深色模式放大后逐一下载并验证 10 个 SVG 与 10 个 PNG。SVG 有完整 viewBox，PNG 尺寸为原图的两倍且像素非空。逐一切换 7 个主题选项，导出所得 6 套固定配色互异，跟随外观在浅色下与默认一致。两次检查均退出 0。

## 验收环境与步骤（已停服）

- 在任务根目录执行 `./scripts/local.py start --port 18964`、`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:18964/healthz` 均退出 0。独立服务 [http://localhost:18964/](http://localhost:18964/) 的 PID 为 `32497`，日志在 `dist/local/server.log`，数据在 `services/api/data/`，静态资源在 `apps/web/dist/`。
- 已验证 `mermaid-tools@example.invalid` 可登录并打开[验收笔记](http://localhost:18964/?vault=qrbpajr9&note=file_7bab47c548646d94f3b8ef145b2d8a9e)和[十种图表示例](http://localhost:18964/?vault=qrbpajr9&note=file_199f026d63ca4c7fd90b70f30d64b577)。密码随交付消息提供。
- 在任务根目录运行 `open 'target/debug/bundle/macos/WeNote Mermaid Tools.app'` 可启动 macOS 本地验收包，目标服务为 `http://127.0.0.1:18964`。
- BlueStacks Android 16（API 36）通过 `adb -s 127.0.0.1:6610 reverse tcp:18964 tcp:18964` 访问本机服务，在 Chrome 打开 `http://127.0.0.1:18964/`。实际触摸登录、打开图表、放大至 156%、拖动、适应画布恢复 100%、选深色并关闭，回到笔记图表仍为深色。截图在 `dist/local/android-*.png`。本机缺少移动端交叉编译工具链，未生成 APK 或 iOS 安装包，未验证移动端系统文件保存面板。

1. 在可视化或分屏中点「更多 → Mermaid 图表」，取消时原文保留，选择模板后出现可编辑、带语法高亮的代码及图表。
2. 点击图表，在铺满窗口的查看器中用滚轮或双指缩放，拖动平移，点「适应画布」复位。按 Esc 或点关闭回到原文。
3. 更换主题，导出 SVG 和 PNG，打开文件确认配色与整张图一致。切换编辑模式，主题保留，笔记源码保持不变。源码显式指定主题的图优先使用该主题。
4. 验收期间保留服务和任务分支。通过后在任务目录执行 `./scripts/local.py stop`，用 `$HOME/Library/Android/sdk/platform-tools/adb -s 127.0.0.1:6610 reverse --remove tcp:18964` 移除本次端口映射。

## 验收与合入

2026-12-15 `ACCEPTED`。用户确认「验收完毕」。本次验收对应功能提交 `f60e676` 和交付记录 `37a0565`。核对交付记录仅涉及任务文档与开发账本，受测代码没有变化。主分支仍为任务基线 `8750531`，可直接快进合并。

2026-12-15 09:58（北京时间）`MERGED`。本地 `main` 从 `8750531` 快进至 `9ab994e`。受测提交 `f60e676` 与任务分支均通过 `git merge-base --is-ancestor` 检查。`git diff --exit-code f60e676 main -- . ':(exclude)docs'` 和 `git diff --check 8750531..main` 退出 0。合入后在原任务目录 `apps/web` 执行 `node --test --test-concurrency=1 tests/code-highlight.test.mjs tests/mermaid-viewport.test.mjs` 退出 0，5 项通过。

已停止任务服务并确认 18964 端口释放。BlueStacks 已离线，6610 端口无监听，ADB 设备列表为空，未能在设备端单独核对反向映射。原任务工作区和本地任务分支已移除。

[本地验收归档](../../dist/accepted/FEAT-20261214-mermaid-tools/) 保留了网页及客户端资源、macOS 调试包、服务程序、截图和停服后的验收库。文件比对、应用签名校验和 SQLite `quick_check` 均通过。另存了[图表工作台](../../dist/accepted/FEAT-20261214-mermaid-tools/notes/图表工作台.md)和[十种图表示例](../../dist/accepted/FEAT-20261214-mermaid-tools/notes/十种图表示例.md)供直接查看。归档仅存于本机，未提交到 Git。
