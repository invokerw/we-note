# 可视化编辑的双链候选和正文链接

| 字段 | 内容 |
| --- | --- |
| 任务 ID / 类型 / 日期 | `FIX-20261208-visual-wikilinks` / `bugfix` / `2026-12-08` |
| 状态 / 验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@9edba073cacb8e2be1503cac57fcf27eca338ba4` |
| 分支 | `codex/bugfix-visual-wikilinks-20261208` |
| worktree | `/Users/weifei/.codex/worktrees/visual-wikilinks-20261208/we-note` |
| 影响端 | Web、桌面、Android 和 iOS 共享的 Markdown 编辑器 |

## 用户原始需求

> 在可视化编辑的时候，输入 [[ 出现的 ui 使用上下键选取的时候，没有选中的感觉。而且，可视化编辑的时候也没有渲染 [[...]] 这种链接

## 复现与验收条件

在笔记库的 Markdown 笔记中切换到「可视化编辑」，输入 `[[` 后用上下键移动。基线能更新候选项的 `aria-selected`，浅色主题的选中行却缺少可辨认的底色。打开含 `[[笔记|别名]]` 的笔记时，编辑正文直接显示括号和路径。

- [x] 浅色、深色模式均可辨认当前行。连续使用上下键时，长列表内的当前行可见，Enter 或 Tab 插入高亮的文件。
- [x] 既有、手输和补全生成的 `[[路径]]` 显示为正文链接，`[[路径|别名]]` 显示别名，从正文可打开笔记库目标。
- [x] 可以在链接旁继续输入、保存、重开，原始 Wiki Link 仍可在分屏编辑和笔记信息中使用。行内代码、围栏代码以及未闭合输入保持各自的编辑语义。
- [x] Chrome 真实页面、受影响单测、Web 和桌面前端构建通过，交付独立网页验收入口。

## 范围与兼容性

入口为 Web 与安装版共用的 `Document` → `CrepeEditor`。本次修改 Crepe/ProseMirror 编辑画布和专用文件候选列表。工作区继续使用既有 Ant Design `ConfigProvider` 和 Mantine `AppShell` 布局。任务边界为客户端渲染与编辑交互。

上一正式版本为 `v1.7.1`。以该版本的 Markdown 路径、别名、反链和保存后重开作为兼容性样本。部署时替换前端资源或安装新版客户端，打开既有笔记验证。回滚时恢复 `v1.7.1` 的前端或客户端。本次沿用现有正文和服务端数据结构，无需迁移。部署默认最低客户端版本为 `1.1.0`，升级提示沿用当前部署策略。发布说明列出候选高亮与可视化正文双链两项修复。

## 计划与验证

先给真实页面补充选中行计算样式、可见链接和保存结果的断言，在基线上复现后修复。使用 `node apps/web/tests/native-editors.mjs`、`node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`）、`npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 验证。从任务 worktree 启动本机 API 与网页，提供带笔记的普通验收账号。

## 状态记录

- 2026-12-08 `PLANNED`，从本地 `main` 建立任务分支并登记验收条件。
- 2026-12-08 `IN_PROGRESS`，确认两处入口并开始页面回归。
- 2026-12-08 `DELIVERED`，受测代码提交 `6110d48`。任务分支、worktree、本机服务和 macOS 测试包保留供用户验收。
- 2026-12-08 `ACCEPTED`，用户确认“验收完毕”。受测代码为 `6110d48`，交付记录为 `4a18635`。
- 2026-12-08 `MERGED`，本地 `main` 从 `9edba07` 快进至 `5b91674`，已用 `git merge-base --is-ancestor` 确认包含受测修复 `6110d48`。

## 实现与自审

候选列表挂在 `body`，从应用日夜主题读取浮层、正文和选中色。方向键移动时，高亮行带底色、较粗文字和侧边标记，长列表将它滚入视野。列表内已有键盘焦点时，焦点环随选中项移动。新查询优先选中排序最靠前的匹配。

可视化正文与预览共用双链语法和目标地址编码。ProseMirror 的行内装饰显示路径或别名，点击复用 Web 或本地库原有的导航回调。键盘移入链接时可以编辑其 Markdown，保存链路继续使用原始文本。行内代码、围栏代码和普通 Markdown 链接的正文由原编辑器处理。

自审复查了左、右标记的光标位置与点击别名时的布局。浏览器在 `display: none` 的文末标记前停下，继续补全会插进上一条链接。现用零字号保留这些字符的编辑位置，并从辅助技术隐藏折叠标记。指针落下到点击之间保留链接的位置。回归包含文末续写、相邻双链、在已闭合链接内部修改文件名和逐字闭合新链接。

## TDD 与回归

| 命令 | 退出状态 | 证据 |
| --- | --- | --- |
| `node apps/web/tests/native-editors.mjs`（v1.7.1 基线，选中态） | 1 | `ArrowDown` 后当前行背景为 `rgba(0, 0, 0, 0)`。 |
| 同一命令（基线，已有别名） | 1 | 可视化正文中名为「会议记录」的链接数为 0，预期为 1。 |
| 同一命令（修复中） | 1 | 实测捕捉到文末插入落在 `]]` 前、当前行焦点环滞留、键盘移入已闭合链接时重开候选框，分别修复并保留断言。 |
| `node apps/web/tests/native-editors.mjs`（最终实现） | 0 | 普通链接和别名、跳转往返、代码示例、逐字输入、Tab/Enter 插入、保存原文、闭合链接内编辑、浅深色选中与悬停、长列表滚动、390px 窄屏和 Esc 通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18968 node apps/web/tests/phase2.mjs` | 0 | 富 Markdown、原文字节保留、跳转、搜索、剪贴板、附件、ZIP 和分片上传回归通过。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 0 | 67 项通过。 |
| `npm run build --prefix apps/web` | 0 | TypeScript 与 Web 生产构建通过。 |
| `npm ci --prefer-offline --no-audit --no-fund --prefix apps/client`，随后执行下方 macOS 构建命令 | 0 | `beforeBuildCommand` 调用 `npm --prefix ../web run build:desktop`，Tauri 打包成功。 |
| `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Wiki Links.app'` | 0 | 本机测试包签名校验通过。 |
| `node apps/web/tests/macos-local-test.mjs` | 0 | 桌面前端通过隔离环境、登录会话和重启回归。 |
| `go test -mod=readonly ./internal/httpapi -run 'TestClientVersionGate\|TestNewClientVersionPolicy'`（`services/api`） | 0 | 既有服务端版本门槛和低版本客户端响应通过。 |
| `git diff --check`、`git diff --cached --check` | 0 | 完整任务差异通过空白检查。 |

桌面 Chrome 和 390 × 844 的 Chrome 触屏模拟都使用验收账号，从登录页实际打开笔记并通过别名往返。Android 和 iOS 的覆盖范围为共享前端及窄屏触摸交互，本轮未做真机安装验收。

## 交付时的客户端与验收环境

从任务 worktree 执行 `./scripts/local.py start --port 18968`。实际地址为 `http://localhost:18968`，PID `47251`，数据位于 `services/api/data/`，日志位于 `dist/local/server.log`。`./scripts/local.py status` 确认实例运行，`curl -fsS http://127.0.0.1:18968/healthz` 返回 `ok`。

Web 产物为 `apps/web/dist/`。macOS 验收包为 `target/debug/bundle/macos/WeNote Wiki Links.app`，使用独立应用标识，连接本机 18968 端口。桌面前端产物为 `apps/client/dist/`。在 `apps/client` 中构建测试包使用以下命令。

```sh
npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Wiki Links","identifier":"com.wenote.desktop.localtest.wikilinks","plugins":{"wenote-local-test":{"port":18968}}}' -- --locked
```

普通验收账号为 `wikilinks-review@example.invalid`，已验证网页登录，密码随交付消息提供。登录后打开「双链验收」库中的 `双链示例.md`，在可视化编辑中点「本周会议」跳转，在目标页点「示例」返回。另起一行输入 `[[`，按上下键和 Enter，保存后可切换分屏编辑核对原文。

## 合入后复测与清理

本地 `main` 的 67 项 Web 单测通过。在任务 worktree 的受测构建上重跑 Chrome 编辑器回归，候选键盘高亮、正文双链和保存重开通过。`git diff 6110d48 main -- apps/web` 为空。

2026-12-08 11:50（北京时间），已停止验收服务并确认端口 `18968` 释放，随后移除任务 worktree 和分支。macOS 验收包留存在主工作区的 `dist/accepted/FIX-20261208-visual-wikilinks/WeNote Wiki Links.app`，归档后已验证签名。验收数据库和附件保存在同目录的 `server/data/`，与停服后的数据逐文件一致，SQLite 完整性快检通过。
