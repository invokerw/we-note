# 可视化编辑的有序编号与正文首行对齐

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261204-crepe-list-baseline` · `bugfix` · 2026-12-04 |
| 状态 | `MERGED`，已合入本地 `main` |
| 影响端 | Web 和安装版共用的 Markdown 可视化编辑器 |
| 基线 | 本地 `main`，`b0dd3a6d7813745ab4b49dedf8d371a9f2c7bcc6` |
| 验收分支（已清理） | `codex/bugfix-crepe-list-baseline-20261204` |
| 任务工作树（已清理） | `/Users/weifei/code/we-note/.worktrees/FIX-20261204-crepe-list-baseline` |

## 用户原始需求

> 可视化编辑中的1. 2. 所对应的文字没有和1.2.对齐是为啥
>
> 修复一下吧

打开 Markdown 笔记，切换到「可视化编辑」，输入两项有序列表。截图中 `1.`、`2.` 分别比「主题」「快捷键编辑」低约 3 像素。预期编号与正文第一行共用文字基线，长段落换行也保持这种对齐。

## 范围与验收条件

此次修改位于共享的 Crepe 编辑区。工作区 `ConfigProvider`、Ant Design 控件和 Mantine 布局沿用已有入口。

- [x] 在真实编辑页测量，编号与首行相同数字的垂直坐标最多相差 1 CSS 像素。
- [x] 复核宽屏、窄屏和小、中、大字号，多行条目的编号对齐第一行。
- [x] 验证项目符号、任务复选框以及 Markdown 编辑、保存、重开流程。

## 兼容性与交付计划

以正式版 `v1.4.0` 的 Markdown 和账号库为基线，沿用原文存储、服务器接口和发布配置中的最低客户端版本 `1.1.0`。升级时部署新 Web 静态资源或更新使用同一编辑器的客户端。回滚时恢复上一个客户端构建，服务器数据无需迁移。复测已有格式的笔记及版本门槛。

在任务 worktree 构建 Web，使用独立本机实例提供可登录的示例笔记。回归接入 `node apps/web/tests/native-editors.mjs`，在 macOS 的 Chrome 测量实际排版。交付时记录验收入口、构建及回滚信息。

## 进度与验证

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-12-04 | `PLANNED` | 从本地 main 创建独立工作树，登记截图与验收条件。 |
| 2026-12-04 | `IN_PROGRESS` | 用户要求修复。先从工作树运行 `./scripts/local.py start --port 18964` 构建真实页面，再加入失败的浏览器断言。 |
| 2026-12-04 | `DELIVERED` | 受测修复提交 `0794298`。完整差异自审、`git diff --check` 和 `git diff --cached --check` 均通过，验收实例与 macOS 包保留在任务工作树。 |
| 2026-12-04 15:08（上海） | `ACCEPTED` | 用户确认「验收完毕」。受测修复 `0794298` 与交付提交 `8087c9e` 的应用代码一致。 |
| 2026-12-04 15:14（上海） | `MERGED` | 本地 `main` 快进至 `f231652`。合入后 Chrome 编辑器回归通过，已停止验收服务，清理任务工作树和任务分支。 |

### 失败测试

- `./scripts/local.py start --port 18964` 退出 0，从任务树安装 Web 锁定依赖，构建前端与 API 并启动独立实例。
- `node apps/web/tests/native-editors.mjs` 退出 1。在 1440 像素宽的真实可视化编辑页，用 DOM Range 比较编号与正文开头的同一数字，`1.` 低 3 CSS 像素。

### 修复与复测

Crepe 用 flex 布局分开呈现编号标签和正文。编号在 32 像素高的框内居中，WeNote 的段落使用 `line-height: 1.8` 和零内边距。原来的顶边对齐使两列文字落在不同高度。现在有序列表行使用 `align-items: baseline`，浏览器从正文第一行取得基线。选择器检查当前行的直接编号标签，项目符号和复选框仍使用各自的图标布局。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `npm run build --prefix apps/web` | 0 | TypeScript 与 Web 生产构建通过。 |
| `node apps/web/tests/native-editors.mjs` | 0 | 同一断言在 1440 像素宽的页面和 390 像素宽的三档字号通过。长条目确实换行，编号对齐第一行。编辑、保存、重开、模式切换均通过。 |
| `WENOTE_TEST_ORIGIN=http://127.0.0.1:18964 node apps/web/tests/phase2.mjs` | 0 | 日常浏览器套件用回车创建第二项，检验在编辑中的两条基线和生成的 Markdown。原有任务复选框、撤销与字节级保存回归通过。 |
| 在 `apps/web` 执行 `node --test tests/*.test.mjs` | 0 | 50 项通过。最初从仓库根目录运行时，两项 Vite 插件测试无法定位 `/src`，切换到 Web 根目录后全部通过。 |
| `node dist/local/verify-list.cjs before` 和 `after`（环境变量提供普通验收密码） | 0 | 在旧样式下创建账号和笔记，之后从相同登录表单打开原笔记。1280 / 390 像素宽，小、标准、大字号的偏差分别从 4.5、3、0.5 像素降至 0。覆盖 `9.`、`10.`、带数字的嵌套子项，窄屏长条目占 3 至 4 行。圆点、待办及完成图标相对各自列表项的位置和高度逐项吻合。截图为 `dist/local/before.png` 和 `dist/local/after.png`。 |
| `xcrun swift -module-cache-path dist/local/swift-cache dist/local/check-list-webkit.swift`（同一普通账号） | 0 | macOS 原生 WKWebView 加载实际验收笔记，1280 / 390 像素宽、浅 / 深色、三档字号共 12 组，每组的一位数、两位数及嵌套编号偏差均为 0 像素。移动布局在浏览器窄视口验证。 |
| `git diff --exit-code v1.4.0 -- services/api Dockerfile docs/examples/compose.yaml` | 0 | 本任务的服务器端与上一个正式版 `v1.4.0` 的实现和部署版本策略一致，旧格式 Markdown 通过同一账号接口读取。 |
| 在 `services/api` 执行 `go test -mod=readonly ./internal/httpapi -run TestClientVersionGate -count=1` | 0 | 通过最低客户端门槛、旧客户端 426 升级响应与受支持版本的测试。 |

自审检查了嵌套列表的选择器范围及多行条目的首行对齐。回归统一测量相同数字的文字矩形，避免把不同字体的字形大小误判为基线偏差。换行检查使用实测段高与单行高度，在最终修改后重跑了两个浏览器入口。

## 交付时的验收环境

- Web 入口 `http://127.0.0.1:18964/`，普通账号 `list-review@wenote.test` 已在实际登录表单验证。进入「列表验收 → 列表对齐.md → 可视化编辑」。第一组是截图里的「主题」「快捷键编辑」，其后是两位数、长条目、嵌套项和复选框。
- 工作树内的 `./scripts/local.py start --port 18964` 已启动验收服务，PID `55654`，数据在 `services/api/data/`，日志在 `dist/local/server.log`，网页产物在 `apps/web/dist/`。`curl -fsS http://127.0.0.1:18964/healthz` 返回 `{"status":"ok"}`。停止命令为 `./scripts/local.py stop`。
- macOS ARM64 客户端位于 `target/debug/bundle/macos/WeNote.app`。从本工作树的 `apps/client` 执行 `node_modules/.bin/tauri build --debug --bundles app --config '{"bundle":{"active":true,"macOS":{"signingIdentity":"-"}}}' --ci -- --locked --offline` 退出 0，已构建桌面前端并打包。`codesign --verify --deep --strict target/debug/bundle/macos/WeNote.app` 退出 0。打开该 App，在「切换服务器」中选择或添加 `http://127.0.0.1:18964` 后可使用同一普通账号登录。

## 验收归档

- `git merge-base --is-ancestor` 已确认受测修复 `0794298`、交付记录 `8087c9e` 和用户验收记录 `f231652` 都在本地 `main`。`git diff --exit-code 0794298 f231652 -- apps` 退出 0。快进合入后，从任务工作树重跑 `node apps/web/tests/native-editors.mjs`，列表基线、编辑、保存和重开回归通过。
- 本机留存了 [macOS ARM64 客户端](../../dist/acceptance/FIX-20261204-crepe-list-baseline-0794298/WeNote.app)、[Web 构建](../../dist/acceptance/FIX-20261204-crepe-list-baseline-0794298/web/)、[修复前截图](../../dist/acceptance/FIX-20261204-crepe-list-baseline-0794298/evidence/before.png)和[修复后截图](../../dist/acceptance/FIX-20261204-crepe-list-baseline-0794298/evidence/after.png)。已对照原产物核对归档内容，macOS 包通过 `codesign --verify --deep --strict`。
- `./scripts/local.py stop` 已停止本次验收实例。PID 记录已移除，`127.0.0.1:18964` 已停止监听。停服后归档的 37 份验收数据与源目录一致，数据库 `PRAGMA quick_check` 返回 `ok`。已核实原任务工作树路径和本地分支均已清理。
