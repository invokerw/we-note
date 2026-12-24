# FEAT-20261223-share-viewport 分享页全屏阅读

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 类型 / 登记日期 | feature / 2026-12-23 |
| 影响端 / 状态 | web / `MERGED` |
| 基线 | `main` 的 `3f430f3` |
| 验收方式 / 分支 | 任务分支验收，`codex/feature-share-viewport-20261223` |
| worktree | `/Users/weifei/code/we-note/.worktrees/share-viewport-20261223` |
| 独立服务 | 无 API 变更，用独立实例与合成分享链接验收 |

## 用户原始需求

> 优化分享页。现在分享页可以做成标题与操作栏。然后下面全是内容。现在脑图没有全屏很别扭。markdown 全屏也设计下，可以全屏，但是居中你懂吧。

截图中大标题和操作占两行，脑图四周留白，画布未覆盖剩余视口。

## 目标与范围

- 从网页 `/#share=…` 或已有会话的 `/?share=…` 访问 `PublicShare`。顶栏集中显示文件名和获准的操作，内容用完剩余视口。提供全屏查看和退出入口。
- 脑图保留只读、拖动、缩放和初始适配，Markdown 用居中的有限行宽阅读列，正文自然左对齐。兼顾窄屏、深浅色、密码、授权、旧格式及附件。
- 使用 `WorkspaceTheme` 的 Ant Design `ConfigProvider`、`Button`、`@ant-design/icons` 和既有 `Choice`。沿用 `MindCanvas` 和 `MarkdownView`，只改网页公开分享入口。安装版从同一模块引用的是设置中的 `Sharing`，其余画布入口均未传入 `shared`。不调整 Mantine `AppShell`、编辑器、原生包、接口、数据和分享规则，不部署。

## 验收条件

- [x] 宽屏和窄屏均为紧凑单行顶栏，长标题可识别，操作不被挤出，正文滚动时顶栏可用。
- [x] 脑图首次打开铺满顶栏以下的可用宽高，节点完整可见且可缩放、拖动，能进入和退出全屏。
- [x] Markdown 普通和全屏均为居中的阅读列，手机宽度自适应，长文可滚动，切换后可继续阅读。
- [x] 复验明暗外观、保存、下载、密码、附件、失效链接及其他文件类型，完成任务分支构建、自审并交付可打开的示例链接。

## 兼容性与升级计划

- 正式版基线 v1.13.0（`1dbea0e`）。与本次基线的差异只有文档和测试。服务器数据库、Blob、文件版本和附件引用、分享快照、URL、会话及授权协议不变，无需迁移。使用旧构建创建合成分享，换上新 Web 后复验原链接。
- 沿用 `WENOTE_MIN_CLIENT_VERSION`（Compose 默认 1.1.0）和 HTTP 426 `CLIENT_UPGRADE_REQUIRED` 提示，不提高版本门槛。
- 发布时保留旧镜像和配置，更新带 Web 产物的镜像，检查 `/healthz` 以及旧分享的预览、缩放、附件和下载。异常时还原 v1.13.0 镜像和原配置，沿用数据卷。release 可说明分享页布局与全屏阅读调整。

## 状态变更记录

- 2026-12-23 `PLANNED`，从 main 创建独立 worktree，主工作区的文档改动未带入。
- 2026-12-23 `IN_PROGRESS`，按用户要求实施。使用 macOS、Node、Chrome、Go，在端口 19324 构建旧版样例，先为 `apps/web/tests/phase5.mjs` 加入真实页面尺寸和交互断言，再调整公开阅读入口并复验。
- 2026-12-23 `DELIVERED`，任务分支 `codex/feature-share-viewport-20261223` 的受测提交为 `adb2553`。`git diff --cached --check` 退出 0。交付记录仅补充账本和本文，保留验收环境，等待用户确认后再合入。
- 2026-12-24 10:11（北京时间）`ACCEPTED`，用户回复「验收完毕」。受测提交为 `adb2553`，交付记录为 `58556c6`。
- 2026-12-24 10:12:56（北京时间）`MERGED`，本地 `main` 从 `00c0939` 快进到 `e4c8b01`，10:13:47 完成清理。

## 实现与验证计划

1. `WENOTE_PUBLIC_URL=http://127.0.0.1:19324 ./scripts/local.py start --port 19324` 安装依赖并构建独立环境。在原布局运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node apps/web/tests/phase5.mjs` 记录失败。
2. 将标题和操作放在同一栏，拆分画布和阅读列的尺寸与滚动规则，统一全屏入口。执行 `npm run build --prefix apps/web`、分享回归和 Web 单测。
3. 浏览器复查宽窄屏与主题，检查完整差异并在任务分支提交，交付本地预览链接、产物和验收账号。

## TDD 证据

### 失败测试（2026-12-23）

- `WENOTE_PUBLIC_URL=http://127.0.0.1:19324 ./scripts/local.py start --port 19324` 退出 0，内含 `npm ci --prefer-offline --no-audit --no-fund`、`npm run build` 和 Go 构建。`git diff --stat v1.13.0 HEAD -- services/api apps/web/src` 退出 0，基线应用源码与 v1.13.0 一致。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node apps/web/tests/phase5.mjs` 退出 1。390 × 844 下长文件名占据多行，画布左上角约为 (15.59, 196.20)，实际尺寸 358.81 × 548.59，未填满顶栏下方的空间。旧共享样式限制了宽度和内边距，画布使用了通用预览的 65dvh 高度。
- `node dist/share-fixtures.mjs` 退出 0，生成普通验收账号和两条旧版示例链接。`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19324/healthz` 退出 0。临时 Playwright 脚本 `node dist/share-visual.mjs --before` 首次退出 1，精确文本定位未匹配文件按钮，改用按钮的可访问名称后退出 0。1586 × 934 窗口内原脑图为 1365 × 607，深色 Markdown 正文仍为浅色模式的深灰文字。临时验收脚本、截图和本地样例均在忽略的 dist 目录。

### 首轮通过与自审（2026-12-23）

- `npm run build --prefix apps/web`、`git diff --check` 均退出 0。`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，113 项通过。
- 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324` 后 `node apps/web/tests/phase5.mjs`、`node apps/web/tests/phase1.mjs` 均退出 0。覆盖长标题、全屏与页内降级、阅读位置、密码、附件、登录、保存、下载、撤销和其他格式。
- `node dist/share-visual.mjs` 退出 0，验证旧链接、下载字节一致、登录账号打开原笔记。Chrome 在 1586 × 934、390 × 844、1280 × 800 和 320 × 568 四档窗口正常进入及退出原生全屏，冷启动脑图 43 个节点均可见。Markdown 正文字色随主题变化，宽屏正文列 760px。
- 自审追加窗口变化和窄屏滚动检查。`node dist/share-rotation.mjs` 探针退出 0，发现直接从 1586px 缩到 390px 时 43 个节点中 42 个出界，原画布仅平移。窄屏长文滚动会经过浮动退出按钮，右端文字被遮挡。补充回归，未手动操作的分享脑图要随空间重新适配，已拖动或缩放的视角保持，窄屏退出按钮避让阅读区。
- `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node apps/web/tests/phase5.mjs` 增加同页调整宽度的用例后退出 1，390px 下节点超出画布。分享页缩放区改用可键盘操作的 Ant Design 按钮，提供「适应画布」以便从手动缩放回到自动适配。仅 `PublicShare` 传入 `shared`，安装版和非分享的预览保留原生控件与布局。
- 重新 `npm run build --prefix apps/web`，重跑 `phase5.mjs`、`node dist/share-visual.mjs`、`node dist/share-rotation.mjs` 和 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node apps/web/tests/native-editors.mjs` 均退出 0。1586 × 934、390 × 844、844 × 390 切换后 43 个节点都在框内。手动拖动后进入全屏保留相对中心的偏移。窄屏退出按钮与正文滚动区分离。`services/api` 下 `go test ./internal/httpapi -run 'Test(ClientVersionGate|SharedSourceDownload|LinkLifetimeScopeAndDownloadLimit)' -count=1` 退出 0。
- `node dist/share-inputs.mjs` 触控和键盘检查退出 0，触控缩放、复位、全屏和保存弹窗可用。观察到 Chrome 无头环境下发送 Escape 后仍为原生全屏，PageDown 也没有滚动到下文。分享页的独立滚动区需要能接收翻页按键，且应处理浏览器传递到页面的退出键。
- `phase5.mjs` 加入键盘用例后退出 1，PageDown 后 2.5 秒仍未滚动。调整正文焦点和 Escape 处理，将重复的图标按钮和预览渲染提取为独立组件。`npm run build --prefix apps/web`、`node dist/share-inputs.mjs`、`node dist/share-visual.mjs` 和同环境的 `theme.mjs` 退出 0，键盘翻页、退出均生效。
- 重跑 `phase5.mjs` 退出 1，位置断言受正在进行的 PageDown 动画干扰。`WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node dist/share-keycheck.mjs` 退出 1，记录到动画和 `scrollIntoView` 同时写入滚动位置，切换前已从 708 变到 800。将翻页断言移到阅读位置核对之后。用滚动区实际可用宽度验证居中，取消窄屏多出的滚动条占位和程序化聚焦时的外圈。

### 最终复查和验证（2026-12-23）

- `npm run build --prefix apps/web` 退出 0。TypeScript 和 Vite 构建通过，仍有现有依赖的模块指令和大分包提示。`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，113/113 通过。
- 在任务根目录执行 `export WENOTE_TEST_ORIGIN=http://127.0.0.1:19324`，`node apps/web/tests/phase5.mjs` 连跑两次均退出 0。`node apps/web/tests/phase1.mjs`、`node apps/web/tests/theme.mjs`、`node apps/web/tests/native-editors.mjs`、`node apps/web/tests/entry-menu.mjs` 均退出 0。分享回归沿用 `tests/e2e/desktop.mjs --browser` 的既有 phase5 入口。
- `node dist/share-visual.mjs`、`node dist/share-inputs.mjs`、`node dist/share-rotation.mjs` 均退出 0。两份旧版样例的 URL、文件名和下载字节无变化。Chrome 复验原生全屏、浏览器退出、页内全屏、Esc、键盘翻页、触控和保存弹窗。手机使用 Chrome 窄屏和触控模拟，未在真机或 Safari 实测。浏览器拒绝或缺少全屏 API 时，页内模式隐藏分享顶栏，保留浏览器自己的界面。
- 自审逐项核对分享授权、密码、失效提示、加载和错误状态、保存后的跳转和附件查找。单独的 `SharePreview` 持有附件引用，`ShareCommand` 共用按钮名称。公开预览通过 `WorkspaceTheme` 使用通用主题，分享样式限定到阅读页。其他画布保留原工具栏，未变更编辑数据、工作区或安装版的用户行为。此次只验收网页分享，不涉及 APK / IPA 交付。
- `git diff --exit-code v1.13.0 3f430f3 -- services/api apps/web/src apps/web/package.json apps/web/package-lock.json`、`git diff --check`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19324/healthz` 均退出 0。未部署或操作线上数据。

## 交付与人工验收（已结束）

| 项目 | 内容 |
| --- | --- |
| 入口 / PID | `http://127.0.0.1:19324/`，46335，仅本机监听 |
| 账号 | 普通用户 `share-reader@example.invalid` 已通过网页登录，打开「分享页验收」库及示例导图。密码随验收消息提供。 |
| 构建 / 产物 | `npm run build --prefix apps/web`，`apps/web/dist/`，本地配套 API 在 `dist/local/wenote-api` |
| 启动 / 停止 | 本 worktree 的 `WENOTE_PUBLIC_URL=http://127.0.0.1:19324 ./scripts/local.py start --port 19324` 和 `./scripts/local.py stop` |
| 日志 / 数据 | `dist/local/server.log` 和 `services/api/data/` |
| 对照截图 | 本 worktree 的 `dist/before-map-wide.png`、`dist/map-wide.png`、`dist/markdown-wide-full.png`、`dist/map-phone.png`、`dist/markdown-dark-full.png` |

1. 访客打开交付消息中的「海边书店开业计划」链接。在 1586 × 934 的窗口中核对 60px 顶栏和 1586 × 874 的画布。缩小窗口，分支保持在画布内。拖动、放大后切换全屏，视角保留。点右下角「适应画布」恢复全图。
2. 打开「海边书店周末手记」，向下阅读后点右上角全屏。宽屏正文上限为 760px，列居中，文字左对齐。按 PageDown 翻页，按 Esc 或点右上角退出。窄屏左右各留 18px，滚动时右上角按钮不压住正文。
3. 检查两条链接的下载，在访客页点「保存到我的笔记」打开登录弹窗。也可登录上面的普通账号，从笔记库查看样例或另建分享。

## 合并与清理

- 在任务分支提交验收记录 `70c3c99`，执行 `git merge main` 同步 `00c0939`，退出 0。仅新增快捷搜索设计文档。复查 `git diff --stat main..HEAD` 和 `git diff --check main..HEAD`，均退出 0，本次差异限于分享页、画布、样式、浏览器回归和两份任务文档。
- 原验收实例已停止，`curl -fsS --max-time 3 http://127.0.0.1:19324/healthz` 退出 7。用 `WENOTE_PUBLIC_URL=http://127.0.0.1:19324 ./scripts/local.py start --port 19324` 在任务工作区重新构建并启动复测实例（PID 93681），启动命令、`./scripts/local.py status` 和 `curl -fsS http://127.0.0.1:19324/healthz` 均退出 0。
- 在 `apps/web` 下运行 `node --test --test-concurrency=1 tests/*.test.mjs`，退出 0，113 项全部通过。在任务根目录运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:19324 node apps/web/tests/phase5.mjs`，退出 0，分享与全屏阅读回归通过。
- 主工作区执行 `git merge --ff-only codex/feature-share-viewport-20261223`，退出 0。`git merge-base --is-ancestor adb2553 main`、`git merge-base --is-ancestor e4c8b01 main`、`git diff --exit-code adb2553 main -- . ':(exclude)docs/**'` 和 `git diff --check 00c0939..main` 均退出 0，受测代码与合入版本一致。
- 25 张合成样例截图归档在主工作区 `dist/accepted/FEAT-20261223-share-viewport/`，逐张 `cmp` 均退出 0。任务工作区执行 `./scripts/local.py stop`、`./scripts/local.py status` 均退出 0，复测实例已停止，端口 19324 无监听。
- 2026-12-24 10:13:47（北京时间），`git worktree remove .worktrees/share-viewport-20261223` 和 `git branch -d codex/feature-share-viewport-20261223` 均退出 0。已核对任务目录和本地分支均已移除，保留恢复提交 `e4c8b01`。未推送或部署。
