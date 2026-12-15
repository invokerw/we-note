# Vditor Markdown 文件插件

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `FEAT-20261215-vditor-markdown` / `feature` / 2026-12-15 |
| 状态 / 验收 | `DELIVERED` / 任务分支验收 |
| 基线 | `main` 的 `2c7ebda6620b8dd133e521ee59da7a1e029690ba` |
| 分支 | `codex/feature-vditor-markdown-20261215` |
| worktree | `/Users/weifei/.codex/worktrees/vditor-markdown-20261215/we-note` |
| 影响端 | Web、桌面、Android 和 iOS 共用编辑区。无服务端改动，启动隔离实例供验收。 |

## 用户原始需求

> 我希望新写一个插件关于解析markdown的，使用开源编辑器 **Vditor**，插件名字叫 **Vditor** Markdown。你看着设计一下

## 范围与验收条件

- [x] 「个人设置 → 编辑与插件」新增独立的 **Vditor Markdown**，随应用提供，默认关闭。开启时优先于内置 Markdown 处理 `.md`，保留本地 WASM 包最高优先级。关闭后恢复原匹配，普通文本、导图不受影响。
- [x] 新编辑器使用 Vditor 和 Lute 解析原笔记，默认使用「所见即所得」（Vditor 的 `ir` 模式）。分屏编辑和预览沿用 WeNote 的源码、双链、公式、图表和附件展示。白板走原画布。模式偏好与原插件分开。
- [x] 支持中文、标题、加粗、任务、表格、代码等常用 Markdown，保留宿主保存、快捷键、草稿保护、笔记切换和 MCP 文本操作。只打开或切换模式不重写文件，验证 BOM、换行、即时输入、保存后重开与禁用回退。
- [x] 资源随客户端按需加载，禁用 Vditor 自有草稿缓存，不向外部渲染服务发送文档。保留内容安全策略，验证宽窄屏、明暗外观和客户端打包。

插件 SDK v1 的 WASM 包只能做文本转换。将新编辑器作为内置插件注册，沿用 `WorkspaceShell` 的 `ConfigProvider`、设置中的插件卡片、标题栏和 Mantine `AppShell` 布局。编辑区使用 Vditor 原生画布及工具按钮，接入宿主主题。无需改变插件 SDK、存储格式、分享页或默认编辑器。

## 兼容性与升级计划

以 `v1.9.1`（`468b672`）为上一正式版。仍保存 UTF-8 Markdown，沿用原文件 ID、附件引用、版本历史、同步和插件配置。无数据迁移。发布时保留前版静态资源和客户端包，更新 Web 资源及原生客户端，用旧插件配置和旧格式文档检查启用、编辑、保存、重开与回退。最低客户端版本和低版本升级提示维持现状。异常时禁用该插件，或恢复前版资源与安装包，已保存的笔记可从历史版本恢复。release 记录新插件和启用入口。

## 计划与状态

- 2026-12-15 `PLANNED` 从本地 main 建立分支，登记新插件，独立验收。
- 2026-12-15 `IN_PROGRESS` 先在 apps/web 下运行 `node --test tests/default-editor.test.mjs` 和 `node tests/vditor.mjs`，再接入、复测并自审。计划执行 Web 单测、插件与编辑器回归、`npm run build`、`npm run build:desktop` 和 macOS 测试包构建。用 `./scripts/local.py start --port 18965` 在任务工作区交付。
- 2026-12-15 `DELIVERED` 在 `codex/feature-vditor-markdown-20261215` 提交并交付 `f72163c`。提交后执行 `node --test --test-concurrency=1 tests/default-editor.test.mjs tests/vditor-source.test.mjs tests/native-editors.test.mjs`（8 项通过）及 `node tests/vditor.mjs`、macOS 包签名检查、`git diff --check 2c7ebda..f72163c`，均退出 0。保留验收实例、任务分支和工作区，等待用户验收。

## TDD 与回归

下表的命令默认在 `apps/web` 执行。浏览器使用 `WENOTE_TEST_ORIGIN=http://localhost:18965`。

| 命令 | 退出状态 | 观察 |
| --- | --- | --- |
| `node --test tests/default-editor.test.mjs`（基线） | 1 | 插件清单没有 Vditor Markdown，旧配置没有该项。 |
| `node tests/vditor.mjs`（基线） | 1 | Chrome 能打开原 Markdown 笔记，设置里找不到「启用 Vditor Markdown」。 |
| `node --test tests/vditor-source.test.mjs`（实现前） | 1 | 缺少 Vditor 转换差异保护和独立模式选择。 |
| `node --test tests/default-editor.test.mjs tests/vditor-source.test.mjs tests/native-editors.test.mjs` | 0 | 插件优先级、旧配置、关闭回退、原文、撤销、两套模式记忆、MCP 分类通过。新增清空带空行的文档时，`node --test tests/vditor-source.test.mjs` 先有 1 项失败，修正后 3 项全通过。 |
| `npm ci --prefer-offline --no-audit --no-fund`、`npm ls vditor diff-match-patch` | 0 | 按锁文件重装，Vditor 4.0.1 与宿主共用 diff-match-patch 1.0.5。 |
| `npm run build`、`npm run build:desktop` | 0 | Web 和客户端的 Vditor 及 Lute 均为本地资源。两个 `dist/static/third-party-licenses.txt` 均含 Vditor 和 diff-match-patch 许可。Vite 提示忽略依赖的模块指令且部分分包超过 500 kB。 |
| `node tests/vditor.mjs` | 1 → 0 | 初始没有插件。接入后复现了深色表格明底、图片未授权、Esc 无法关菜单等问题。最终通过解析器首次加载失败后重试、四种模式、中文、首篇空白写入与加粗、任务勾选、查找、主题、即时保存、字节对照、图片、禁用与草稿恢复。 |
| `node tests/android-entry.mjs` | 1 → 0 | 客户端离线缓存笔记中，Android 返回原先未收起格式菜单。现在收起菜单后仍留在正文，完成编辑后写入本地模拟桥的 Markdown 与期望一致。 |
| `node --test --test-concurrency=1 tests/*.test.mjs` | 0 | 最终 89 项全部通过，无跳过。 |
| `node tests/<名称>.mjs`，逐一运行 `phase2`、`phase4`、`markdown-toolbar`、`native-editors`、`note-find`、`recovery`、`ios-entry`、`macos-local-test`、`client-mcp` | 0 | 原编辑器、导图、WASM、默认文本、主题、附件、查找、草稿、桌面登录与离线、iOS 入口、MCP 读写回归通过。 |
| `WENOTE_TEST_ORIGIN=http://127.0.0.1:18967 node tests/client-upgrade.mjs` | 0 | 用独立临时数据及 `-min-client-version 1.1.0` 验证旧页面收到 426 后提示刷新，新页面重试返回 200。已停止此临时进程。该测试版本不改变部署策略。 |
| 根目录 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` | 0 | 8 项同步和账号存储测试、浏览器综合验收和新增插件用例通过。日记设置套件中限定系统 WebView 的 1 项用例按环境跳过。 |
| 根目录 `git diff --check`、`git diff --cached --check` | 0 | 逐项检查源码、依赖、测试、插件说明与任务记录，工作区未纳入构建产物或登录密码。 |

## 实现与自审

- 原有插件设置没有 Vditor 字段时保持关闭。启用状态仅保存在当前设备，`wenote-vditor-modes-v1` 单独记住每篇笔记的选择。桌面和 Web 共用匹配逻辑。白板保留画布，未保存草稿继续由原编辑器持有。关闭插件后重新打开笔记使用之前的处理器。
- Vditor 原本会重排任务标记、表格分隔符和尾换行。打开时记录原文与解析结果间的差异，编辑时保留未被触及的差异，清空时清除保留项，整篇撤销后恢复原文。保存前等待中文输入完成，复用 `TextFile`、附件、历史及宿主草稿。已修改的结构仍可能按 Markdown 规范化写回，精确编辑可用分屏源码。
- 检查实际网络记录后，隔离了宿主独立的助手版本查询。中文资源、图标和 Lute 本地加载，没有放宽 CSP。Vditor 的 `img` 在浏览器启动请求后才触发 DOM 观察器。现在仅对当前解析器生成的附件图片先放入临时显示源，再使用宿主授权地址显示，保留 `src` 原地址。两种模式下插图与再次编辑均未捕获 401，服务器存储不含 blob 或 data 地址。原 Markdown 编辑器单独重开含图笔记时仍可能发出一次未授权的图片请求，本次没有改变其加载逻辑。
- 工具栏使用 Vditor 原生控件，编辑区、表格与代码块接入宿主主题变量。模式选择复用现有标题栏，加载错误按钮使用 Ant Design。保留现有 Mantine `AppShell`，后续布局迁移随工作区统一处理。窄屏最初占四行，改成两行六列并保留触摸高度。修正 Esc 和 Android 返回顺序后重新跑了客户端入口和浏览器验证。
- 自审复核 `git diff --exit-code v1.9.1..2c7ebda -- services/api apps/web/src/plugins/registry.ts apps/web/src/markdown/textFile.ts` 在基线与正式版间无差异。本次未改服务端、持久化协议或最低版本。回归使用了前版插件配置、带 BOM 的 CRLF 原文、混合换行和原附件路径。发布可按现有方式更新静态资源和客户端，故障时先禁用 Vditor 并重新打开笔记，必要时恢复前版构建与安装包。

## 验收入口

- 在任务根目录执行 `./scripts/local.py start --port 18965`、`./scripts/local.py status` 及 `curl -fsS http://localhost:18965/healthz`，退出 0。首次启动 PID `79249`（已停止，当前进程见文末），数据位于 `services/api/data/`，日志为 `dist/local/server.log`，服务读取本工作区的 `apps/web/dist/`。验收通过后按文末步骤停止服务。
- [登录](http://localhost:18965/)或[打开「海边漫步」](http://localhost:18965/?vault=rqvtgths&note=file_fde388706a9d0889fcda17c496d86b0a)。普通用户 `vditor@example.invalid` 已用真实登录表单核验，密码随交付消息提供。示例库还提供「旅行清单」和「公式与图表」。
- 在 `apps/client/src-tauri` 执行 `cargo build --locked --lib` 退出 0。在 `apps/client` 执行 `npm ci --prefer-offline --no-audit --no-fund` 和 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Vditor Markdown","identifier":"com.wenote.desktop.localtest.vditormarkdown","plugins":{"wenote-local-test":{"port":18965}}}' -- --locked` 退出 0。根目录 `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Vditor Markdown.app'` 退出 0。通过 `open 'target/debug/bundle/macos/WeNote Vditor Markdown.app'` 启动，连接 `http://127.0.0.1:18965`。这是本机临时签名调试包，未公证，未在原生 macOS 窗口中手动验收。
- BlueStacks Android 16 的 Chrome 通过 `adb -s 127.0.0.1:6610 reverse tcp:18965 tcp:18965` 访问 `http://127.0.0.1:18965/`。实测登录、触摸启用、切换两种编辑模式、插入中文、点「完成」、刷新重开并恢复示例原文。360 像素宽下工具栏约 102 像素高，两行。已移除调试转发，验收后再用 `adb -s 127.0.0.1:6610 reverse --remove tcp:18965` 清理访问映射。Android、iOS 原生入口另有浏览器模拟桥测试，未打包 APK 或 iOS 安装包，未进行真机验收。

### 试用步骤

1. 点击头像进入「个人设置 → 编辑与插件」，启用 **Vditor Markdown** 并关闭设置。在「海边漫步」中试勾选任务，插入一行中文并保存，重新打开后内容保留。手机先点「编辑」。
2. 从标题栏的编辑模式选择「所见即所得」「分屏编辑」「预览」。在 Vditor 内使用 `Ctrl/⌘ + Alt/⌥ + 9` 打开分屏，按同组合键的 `7` 或 `8` 保持当前编辑模式。检查只切换模式时保持已保存。
3. 「公式与图表」切到预览后可查看公式和 Mermaid，点击「旅行清单」进入对应笔记。禁用插件，重新打开 `.md`，原编辑器接手。上述示例、快捷键、预览和跳转均已在 Chrome 核验。
4. 任务目录 `dist/local/` 中的 `three-modes.png`、`settings.png`、`ir.png`、`visual-dark.png`、`phone.png` 为本轮菜单、设置、明暗外观和窄屏截图。`preview.png` 和 `blue-*.png` 为上轮记录。

## 验收反馈与环境恢复

2026-12-15 `CHANGES_REQUESTED`。用户反馈「网页打不开」。在原工作区运行 `./scripts/local.py status` 显示已停止，`lsof -nP -iTCP:18965 -sTCP:LISTEN` 没有监听进程。`curl` 访问 localhost 和 127.0.0.1 的健康接口与原验收入口均退出 7，连接被拒绝。原数据库和构建产物仍在，日志未记录退出原因。

- [x] 保留 `f72163c`、原端口、原验收库和账号，恢复仅本机可访问的服务。启动命令结束后，原笔记地址、健康接口和网页资源仍能访问，浏览器能显示登录界面并在隔离测试中打开 Vditor 示例。

2026-12-15 `DELIVERED`。本轮恢复原环境，受测代码仍为 `f72163c`。复用原 `dist/local/wenote-api`、`services/api/data/` 和 `apps/web/dist/`，未改应用逻辑。用 `launchctl submit -l com.wenote.localtest.vditormarkdown.18965` 在当前 macOS 用户会话启动临时服务，命令退出 0。服务工作目录为 `services/api`，设置 `WENOTE_PUBLIC_URL=http://localhost:18965`，监听 `127.0.0.1:18965`，日志在 `dist/local/recovery.log`。本次 PID `94165`，父进程为 `launchd`，未添加开机启动项。验收通过后先执行 `launchctl remove com.wenote.localtest.vditormarkdown.18965`，再用 `./scripts/local.py status` 和 `lsof -nP -iTCP:18965 -sTCP:LISTEN` 确认停止。

- 启动命令结束后，`./scripts/local.py status`、`launchctl list com.wenote.localtest.vditormarkdown.18965`、`curl -fsS http://localhost:18965/healthz` 退出 0。两个回环地址上的原笔记入口以及首页 CSS、JS 都返回 200。Codex 内置浏览器实测显示登录页，原验收账号的本地登录请求和「海边漫步」内容请求均返回 200。
- `apps/web` 中执行 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 0。隔离浏览器创建测试笔记、启用插件、切换模式、编辑、保存及恢复草稿全部通过。此次故障为运行环境中断，沿用既有端到端测试。复查仅有交付记录变动，`git diff --check` 通过。

## 验收反馈与模式调整

2026-12-15 `CHANGES_REQUESTED`。用户反馈「删掉所见即所得，将即时渲染改名为所见即所得」。在原任务分支修改，保留原验收入口与示例笔记。

- [x] 桌面和手机只显示「所见即所得」「分屏编辑」「预览」。设置与标题栏的名称一致。
- [x] 默认「所见即所得」沿用原即时渲染 `ir` 的输入行为。移除旧 `wysiwyg` 入口，快捷键也不能切入旧模式。
- [x] 已记录的旧模式打开为 `ir`，既有分屏、预览、内置编辑器偏好保持独立。切换模式不改动原文，编辑保存后能够重开。

2026-12-15 `IN_PROGRESS`。在 `apps/web` 对旧实现与原构建执行 `node --test tests/vditor-source.test.mjs` 退出 1，模式列表仍有四项且旧偏好仍选中 `wysiwyg`。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，设置说明仍有「即时渲染」。`node tests/android-entry.mjs` 退出 1，手机编辑菜单仍有四项。接下来重建 Web 和 macOS 测试包，在原实例验证三种模式、保存和旧偏好兼容。

### 本轮验证与自审

- `apps/web` 执行 `node --test tests/vditor-source.test.mjs`（4 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（90 项）及 `npm run build` 都退出 0。此次 Web 和桌面构建仍有依赖模块指令及分包大小提示。
- 在 `apps/client` 沿用上文的 `npm exec -- tauri build` 完整命令重新构建。前端 `build:desktop`、macOS 包构建和 `codesign --verify --deep --strict` 都退出 0，产物与本地签名方式同上。本轮 Android 和 iOS 验证使用浏览器模拟入口，未重新安装原生应用。
- 在 `apps/web` 使用 `WENOTE_TEST_ORIGIN=http://localhost:18965`，逐项执行 `node tests/<名称>.mjs`，`vditor`、`android-entry`、`ios-entry`、`markdown-toolbar`、`native-editors`、`note-find`、`recovery`、`macos-local-test`、`phase4` 和 `phase2` 都退出 0。Android 编辑模式菜单只有三项，点选新名称可正常录入，点「完成」后预览和本地保存的内容一致。Web 验证旧偏好、快捷键、插图、草稿恢复、禁用回退与内容一致性。
- 复查全部差异，去掉旧编辑器的模式参数、图标、样式和渲染钩子。保留快捷键拦截以阻止 Vditor 内部切换模式，保留宿主分屏快捷键。旧偏好由现有 `noteMode` 的默认值兼容，未更改本地存储格式。自审后将设置断言限定在插件卡片中，增加纯切换模式前后的原始字节比对，重跑 `node tests/vditor.mjs` 退出 0。`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts` 退出 0。升级和回退沿用上文方案，最低版本不变，发布说明使用最新的三项名称。
- 原验收实例继续提供本次更新的静态资源。`./scripts/local.py status` 与 `curl -fsS http://localhost:18965/healthz` 退出 0，PID 仍为 `94165`。`node --input-type=module` 在隔离的 Chrome 会话中通过原账号登录，打开「海边漫步」，确认菜单名称与顺序，检查宽窄屏和深色模式，退出 0。登录页仅浏览器默认请求的 `/favicon.ico` 返回 404，笔记入口返回 200。

2026-12-15 `DELIVERED`。原分支 `codex/feature-vditor-markdown-20261215` 受测提交为 `a96621c`。提交后 `git diff --check 6efe31f..a96621c`、macOS 签名复核、`apps/web` 下的 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/default-editor.test.mjs tests/native-editors.test.mjs`（9 项）、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 和 `node tests/android-entry.mjs` 都退出 0。继续使用上文的本地验收服务、工作区和客户端产物，保存后刷新[海边漫步](http://localhost:18965/?vault=rqvtgths&note=file_fde388706a9d0889fcda17c496d86b0a)，启用插件后在标题栏检查三种模式。保留任务分支待验收。
