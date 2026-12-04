# 非全屏窗口的笔记库侧栏横向滚动条

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261204-sidebar-overflow` · `bugfix` · 2026-12-04 |
| 状态 | `MERGED`，已合入本地 `main` |
| 影响端 | 桌面客户端与 Web 工作区 |
| 基线 | 本地 `main`，`79d72a7` |
| 任务分支 | `codex/bugfix-sidebar-overflow-20261204` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261204-sidebar-overflow` |

## 用户原始需求

> 左边ui下面出现了滑动条在没有全屏方式下，是不是没有做自适应

截图中，三栏工作区的左侧目录在底部布局按钮下出现横向滚动条。复现时从笔记库切入三栏，把桌面窗口缩到默认的 1040 × 780，再拉宽。需要定位实际溢出并验证网页和本地笔记库共用布局。

## 范围与验收条件

- [x] 默认及紧凑三栏窗口中目录的 `scrollWidth` 等于 `clientWidth`，侧栏控件完整可用。
- [x] 从宽屏缩窄再放大后，目录选择、布局按钮和文件夹树仍可操作。目录内容较多时可纵向滚动。
- [x] 复核较窄窗口的目录抽屉、宽屏与浅色、深色外观。

入口是 `LibraryPanes` 中的 Mantine `AppShell.Navbar`，网页和本地客户端共用。选库控件为 Ant Design `Select`，新建笔记为 `Button`，主题由 `WorkspaceShell` 的 `ConfigProvider` 提供。本轮范围限于侧栏布局，组件迁移随工作区后续规划进行。

## 兼容性与交付计划

正式基线为 `v1.4.0`，服务器发布配置最低客户端为 `1.1.0`。本轮只调整客户端显示，旧库、文件夹、同步及升级提示沿用当前格式与协议。使用现有接口建立并读取样例库验证。发布时替换 Web 静态资源及桌面客户端，回滚可恢复原版 Web 资源或桌面包，均无需迁移数据库。

计划从任务 worktree 构建 Web 与本机桌面产物。使用任务专用本地实例运行真实页面回归，验证桌面客户端入口并交付可登录的验收环境。

## 进度与验证

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-12-04 | `PLANNED` | 从本地 main 建立任务分支，登记截图中的实际行为及验收条件。 |
| 2026-12-04 | `IN_PROGRESS` | 在 macOS 以浏览器测量侧栏及子元素，先运行失败回归，再修改共享样式。 |
| 2026-12-04 | `DELIVERED` | 受测修复提交 `0478eeb`。已复查全部差异并运行 `git diff --check`、`git diff --cached --check`，均退出 0。任务分支、验收实例和 macOS 客户端保留，等待用户验收。 |
| 2026-12-04 11:41（上海） | `ACCEPTED` | 用户确认「验收完毕」。确认受测修复 `0478eeb` 及交付提交 `b6912a8`，两者在 `apps` 下的内容一致。 |
| 2026-12-04 11:45（上海） | `MERGED` | 本地 `main` 快进至 `da0ae55`。已核实修复提交和交付提交均在主分支，客户端代码与验收版一致。已停止本次实例并删除任务工作树和任务分支。 |

### 复现与定位

- `node apps/web/tests/desktop-storage.mjs` 在桌面生产前端的 1280 像素窗口通过宽度检查，缩到默认 1040 × 780 时退出 1，`scrollWidth = 178`、`clientWidth = 175`。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:18794 node --test --test-name-pattern=紧凑窗口 apps/web/tests/library-ui.mjs` 在 1040 × 300 的深色网页窗口退出 1，同样多出 3 像素。
- `node dist/local/probe-sidebar.cjs before` 退出 0。在普通账号目录逐项测量，1024 与 1040 像素窗口的侧栏内容区均为 155 像素。「新建笔记」宽 144 像素，两侧各有 8 像素外边距，居中所需的 160 像素超出内容区。临时去掉其水平外边距，滚动宽度从 178 降至 175 像素。头像、选库、文件夹和底部按钮单独移除都未消除溢出。修复前截图位于 `dist/local/sidebar-before.png`。

### 修复与回归

`.sidebar .create-button` 只保留下边距。现有的居中对齐、最大宽度及侧栏内边距负责水平方向的布局。复测时按钮宽度均为 144 像素，1040 像素窗口下按钮左边界仍为 15.5 像素。

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `npm run build --prefix apps/web` | 0 | TypeScript 检查与 Web 生产构建通过。 |
| `WENOTE_TEST_ORIGIN=http://127.0.0.1:18794 node --test apps/web/tests/library-ui.mjs` | 0 | 14 项通过。深色矮窗口下文件树可滚至回收站、打开旧笔记列表，并可切换双栏和三栏。 |
| `node apps/web/tests/desktop-storage.mjs` | 0 | 桌面生产前端在 1040、1024 像素及恢复原尺寸时侧栏宽度吻合。切库、恢复及离线流程通过。使用真实前端与既有原生接口夹具。 |
| `node dist/local/probe-sidebar.cjs after` | 0 | 普通账号实际登录，宽度 1040 / 1024 时滚动宽度与可视宽度均为 175，1280 时均为 201。900 像素时可从抽屉选文件夹，恢复至 1440 像素后可新建。复测截图为 `dist/local/sidebar-after.png`。 |
| `xcrun swift -module-cache-path dist/local/swift-cache dist/local/check-sidebar-webkit.swift` | 0 | 在 macOS 原生 `WKWebView` 加载该账号的网页目录，1280、1040、1024、1440 像素窗口依次测得 201/201、175/175、175/175、201/201，按钮均为 144 像素宽。 |
| `git diff --exit-code v1.4.0 -- services/api apps/client/src-tauri/tauri.conf.json` | 0 | 验收实例的 API 和桌面窗口配置与正式版一致，修复前建立的 Main 库、测试与测试2目录在修复后可读。 |
| `go test -mod=readonly ./internal/httpapi -run TestClientVersionGate -count=1`（`services/api`） | 0 | 最低版本门槛的 426 升级响应及受支持版本分支通过。 |

自审覆盖共享样式的网页与桌面调用方、内容滚动和两个回归入口。桌面缩放用例结束时恢复测试原有视口，随后重跑桌面与网页回归均通过。两个新增检查分别随既有 `tests/e2e/desktop.mjs --browser` 入口执行。

## 交付时的客户端与验收环境

- 网页登录入口 `http://127.0.0.1:18794/`。普通账号 `sidebar-review@wenote.test` 已从登录表单验证，可访问 Main 库及其两个样例文件夹。密码随交付消息提供。
- `./scripts/local.py start --port 18794` 已启动本地实例，PID `14054`。Web 产物 `apps/web/dist`，日志 `dist/local/server.log`，独立数据在 `services/api/data/`。`curl -fsS http://127.0.0.1:18794/healthz` 返回 `{"status":"ok"}`。从本 worktree 运行 `./scripts/local.py stop` 可停止。
- macOS ARM64 产物位于 `target/debug/bundle/macos/WeNote.app`。在 `apps/client` 运行 `node_modules/.bin/tauri build --debug --bundles app --config '{"bundle":{"active":true,"macOS":{"signingIdentity":"-"}}}' --ci -- --locked --offline` 退出 0，已从本 worktree 构建桌面前端并打包。`codesign --verify --deep --strict target/debug/bundle/macos/WeNote.app` 退出 0。
- 从本 worktree 运行 `open target/debug/bundle/macos/WeNote.app`，在登录页「切换服务器」中添加 `http://127.0.0.1:18794`，使用上述账号。进入 Main 后选三栏布局，将窗口缩至约 1040 像素宽，观察底部三个布局按钮下方，再打开「测试」和「测试2」。

## 验收归档

- 本机[macOS 验收包](../../dist/acceptance/FIX-20261204-sidebar-overflow-0478eeb/WeNote.app)、[Web 产物](../../dist/acceptance/FIX-20261204-sidebar-overflow-0478eeb/web/)和[前后截图及复核脚本](../../dist/acceptance/FIX-20261204-sidebar-overflow-0478eeb/evidence/)已保存。逐文件核对归档内容，macOS 包的 `codesign --verify --deep --strict` 检查通过。
- 已从原 worktree 执行 `./scripts/local.py stop`，核实 PID 记录已移除，端口 `18794` 可重新绑定。停服后的 32 份验收数据已在同一归档目录下逐文件核对，SQLite `PRAGMA quick_check` 返回 `ok`。
- `git merge-base --is-ancestor 0478eeb main`、`git merge-base --is-ancestor b6912a8 main` 和 `git diff --exit-code b6912a8 da0ae55 -- apps` 均退出 0。`git worktree list` 与 `git show-ref` 已核实本任务工作树和本地分支均已清理。
