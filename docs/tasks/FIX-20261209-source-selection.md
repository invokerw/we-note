# Markdown 分屏当前行选区和查找定位

| 字段 | 内容 |
| --- | --- |
| 任务 ID / 类型 | `FIX-20261209-source-selection` / `bugfix` |
| 登记时间 / 状态 | 2026-12-09 / `MERGED` |
| 基线 | `main@977b36fe21f61620036cb1e7ac88498b177ddc0a` |
| 验收分支（已删除） | `codex/bugfix-source-selection-20261209` |
| 验收 worktree（已清理） | `/Users/weifei/.codex/worktrees/source-selection-20261209/we-note` |
| 影响端 / 验收 | Web、桌面、Android、iOS 共用的源码编辑器，在任务分支验收 |

## 用户需求与复现

> 现在有一个问题，在所在行编辑的时候。选中所在行没有显示，搜索的时候也不会显示当前行。在黑夜模式下尤为严重。你确定下问题
>
> 修复一下问题吧

在 Markdown 分屏源码里输入三行，依次为 `# 测试`、`- [x] ij` 和 `- [x] aa`。选中第三行的 `[x]`。基线里选区和行底色完全相同。此时用 ⌘/Ctrl+F 查找，首个标记跳到第二行的 `1/2`。按 Enter 切到第三行再按 Esc，文字仍被选中，但选区又消失。

## 范围与验收条件

- [x] 浅色、深色及 Markdown 三种主题下，当前行提示、选中的文字及相邻未选文字可以辨认。切换外观、跨行选择或把焦点交给查找栏时保持选区可见。
- [x] 在分屏源码中选中第三行的 `[x]` 再打开查找，初始序号为 `2/2`，第三行命中带描边。Enter 与 Shift+Enter 可以循环，查找全部能在源码中同时标出两处。
- [x] Esc 回到编辑器后，最后一处命中成为可见、可直接替换的选区。手输新查询词从全文第一处开始，切换文件或编辑模式沿用原有查找行为。
- [x] 在真实页面回归，构建 Web 与桌面客户端并提供独立验收入口，验证已有 Markdown 笔记的读取与保存。

源码使用 CodeMirror。查找栏沿用工作区 `ConfigProvider` 中的 Ant Design Input、Button、Typography 和现有 Mantine AppShell 布局。修复范围为源码显示及选中内容打开查找时的初始位置。

## 兼容性与交付计划

上一正式版本为 `v1.8.0`（`f904ad6`）。前端渲染和查找使用内存中的源码偏移，服务器数据、笔记格式和同步协议沿用现有格式。升级时替换 Web 静态资源或安装新版客户端，打开旧格式的待办笔记、查找、保存并核对字节。回滚时重新部署上一版前端或客户端。容器和 Compose 默认最低客户端版本为 `1.1.0`，旧客户端低于站点门槛时继续收到 HTTP 426 与部署配置的升级地址。发布说明记录当前行选区和从选区开始查找两项修复。

从本 worktree 使用 `./scripts/local.py start --port 19049` 创建独立 Web 验收环境。浏览器回归接入笔记内查找测试，运行相关单测、`npm run build --prefix apps/web` 与桌面构建。普通验收账号和带两条待办的笔记随任务分支交付。

## 状态记录

- 2026-12-09 `PLANNED`，从本地 main 登记已复现的问题、基线与验收条件。
- 2026-12-09 `IN_PROGRESS`，用户要求修复，进入失败测试阶段。
- 2026-12-09 `DELIVERED`，受测修复提交 `e6740c6`。本机验收实例与 macOS 验收包已就绪，保留原分支和 worktree，等待用户验收。
- 2026-12-09 `ACCEPTED`，用户确认「验收完毕」。受测修复为 `e6740c6`，交付记录为 `9acc758`。合并前在任务实例重新运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19049 node apps/web/tests/note-find.mjs`，退出状态为 0。

## TDD、完整差异自审与复测

浏览器测试使用任务实例 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19049`。复现从用户截图中的同一处选区开始。像素测试采集高亮区域的主色和相邻行底色，并核对前景文字对比度。

| 命令 | 退出状态 | 观察结果 |
| --- | --- | --- |
| `node apps/web/tests/note-find.mjs`（基线，查找起点） | 1 | 在第三行选中 `[x]`，预期 `2/2`，实际 `1/2`。 |
| `node apps/web/tests/note-find.mjs`（基线，选区像素） | 1 | 简洁深色主题的选区和行背景同为 `#283449`。 |
| `node apps/web/tests/note-find.mjs`（首次自审后补测循环查找） | 1 | 跳回第二行时，编辑器的同词标记把深色命中底色混成了 `#93a642`，白字对比度低于 4.5。 |
| `node apps/web/tests/note-find.mjs`（最终版本） | 0 | 三种主题、亮暗外观、聚焦及失焦的选区可见。12 组像素检查均通过，所选正文对比度至少 4.5。逐项、全部、改词、循环、Esc 后替换与撤销通过。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（在 `apps/web` 执行） | 0 | 78 项通过，覆盖分块边界、重叠字面选区和不存在的字段。 |
| `node apps/web/tests/markdown-toolbar.mjs`、`node apps/web/tests/phase4.mjs` | 均为 0 | 工具栏、三款主题、源码和可视化编辑切换、保存字节、旧格式与插件回归通过。 |
| `npm run build --prefix apps/web`、下方 macOS 构建命令 | 均为 0 | Web 生产构建、桌面前端生产构建及 Tauri 本机包均成功。 |
| `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Selection.app'`、`node apps/web/tests/macos-local-test.mjs` | 均为 0 | 本机包签名校验以及桌面前端隔离登录、会话和笔记库回归通过。 |
| `go test -mod=readonly ./internal/httpapi -run 'TestClientVersionGate\|TestNewClientVersionPolicy' -count=1`（`services/api`） | 0 | 低版本和缺失版本的门槛、支持版本及健康检查通过。 |
| `node /private/tmp/wenote-active-line.IKgeQBIc/upgrade-check.cjs` | 0 | v1.8.0 写入带 BOM、CRLF 的待办笔记，本次版本从同一 SQLite 库登录、查找、只替换第三行并保存。旧版重开同一文件 ID，逐字节核对 BOM、换行和正文通过。 |
| `node /private/tmp/wenote-active-line.IKgeQBIc/acceptance.cjs` | 0 | 普通验收账号从登录页进入分屏笔记，核对跨行选择、失焦、查找返回、390px 宽度下的命中位置，并留存截图。 |
| `git diff --check`、`git diff --cached --check` | 均为 0 | 已自审实现、测试、查找设计与任务记录。 |

将源码当前行的底色改为半透明主题强调色，让 CodeMirror 下方的选区透出。选区色随 Markdown 配色以及焦点调整。打开查找时捕获选区的字段和 UTF-16 偏移，复用现有分块匹配索引定位第一次命中。自审中发现同词标记会覆盖查找配色，在查找栏打开期间让查找标记负责着色，深色循环前后实测命中均为 `#8d4c0d`，描边为 `#ffd28a`。首次扫描完成或查询改变后清除起始位置，避免将旧编辑器或选区带入后续查找。

## 验收时的入口与操作

- 从本 worktree 执行 `./scripts/local.py start --port 19049`，验收入口为 `http://127.0.0.1:19049`。PID `35595`，数据目录为 `services/api/data/`，日志为 `dist/local/server.log`。`./scripts/local.py status` 和 `/healthz` 已确认实例健康。验收结束后的停止命令为 `./scripts/local.py stop`。
- 普通账号 `selection-review@example.invalid` 已在实际网页登录。密码随交付消息提供。打开「编辑器验收」库中的 `当前行选区.md`，已预设分屏模式。
- 选中第三行的 `[x]`，按 ⌘/Ctrl+F 得到 `2/2`。点「查找全部」，两行都有底色，第三行有描边。按 Enter 后描边移到第二行，按 Esc 后可以直接替换第二行的选区。
- Web 产物为 `apps/web/dist/`，桌面前端为 `apps/client/dist/`。在 `apps/client` 执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Selection","identifier":"com.wenote.desktop.localtest.selection","plugins":{"wenote-local-test":{"port":19049}}}' -- --locked`。本机验收包 `target/debug/bundle/macos/WeNote Selection.app` 使用独立标识并连接同一实例。
- 页面实测使用桌面 Chrome 和 390 × 844 窄屏。安装版的验证覆盖 macOS 构建、签名和桌面前端回归。Android 与 iOS 的覆盖范围为共享前端，未做真机操作。实测截图位于 `dist/acceptance/深色选区.png`、`dist/acceptance/深色查找当前行.png` 和 `dist/acceptance/窄屏查找.png`。

## 合入与归档

2026-12-09 17:57（北京时间）`MERGED`。本地 `main` 从 `977b36f` 快进至 `a278b5d`。`git merge-base --is-ancestor` 已确认受测修复 `e6740c6` 和验收记录 `a278b5d` 均在主线历史中。除账本与任务记录外，主线文件与受测提交逐文件一致。

Web 与桌面前端、macOS 验收包、截图及独立服务已归档。前端、应用、服务可执行文件和截图均与原件一致，macOS 应用通过 `codesign --verify --deep --strict`。[本地验收归档](../../dist/accepted/FIX-20261209-source-selection/)

已停止任务服务并确认端口 `19049` 释放。归档的数据库与附件和停服后的原件逐文件一致，SQLite `PRAGMA quick_check` 返回 `ok`。已移除验收 worktree 和对应的本地分支。
