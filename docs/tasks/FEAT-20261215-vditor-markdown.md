# Vditor Markdown 文件插件

| 项目 | 内容 |
| --- | --- |
| 任务 / 类型 / 日期 | `FEAT-20261215-vditor-markdown` / `feature` / 2026-12-15 |
| 状态 / 验收 | `MERGED` / 2026-12-16 任务分支验收通过，已合入本地 `main` |
| 基线 | `main` 的 `2c7ebda6620b8dd133e521ee59da7a1e029690ba` |
| 分支 | `codex/feature-vditor-markdown-20261215` |
| worktree | `/Users/weifei/.codex/worktrees/vditor-markdown-20261215/we-note` |
| 影响端 | Web、桌面、Android 和 iOS 共用编辑区。无服务端改动，启动隔离实例供验收。 |

## 用户原始需求

> 我希望新写一个插件关于解析markdown的，使用开源编辑器 **Vditor**，插件名字叫 **Vditor** Markdown。你看着设计一下

## 范围与验收条件

- [x] 「Markdown 设置」将「Markdown 主题」改为「正文样式」，简洁、书刊（原纸张）、开发者使用统一底色，预览以真实标题、正文、引用、链接和代码呈现差异。保留已保存的选择，不增加背景开关。
- [x] 两款 Markdown 编辑器在可视化编辑或所见即所得、分屏编辑、预览中跟随应用外观。切换样式只改变排版及内容配色，工具栏、整页背景与应用协调。代码、引用可有局部底色，公式和内嵌 Mermaid 画布透明。检查亮暗外观、窄屏、切换后偏好与草稿。

- [x] 「个人设置 → 编辑与插件」将两款内置 Markdown 编辑器放在同一单选区。启用其中一款会同时禁用另一款，另可选「纯文本」同时关闭两款。默认使用 Markdown，兼容旧配置，保留本地 WASM 包优先级和其他插件开关，切换不丢失草稿。
- [x] 提供一个「Markdown 设置」入口。两款编辑器共用正文样式、字号、默认模式、逐篇记忆、分屏比例、同步滚动和保存格式化规则。可视化编辑与所见即所得互相对应。切换后重开或刷新能恢复选择，既有设置可继续使用，手机和桌面均可操作。
- [x] 新编辑器使用 Vditor 和 Lute 解析原笔记，默认使用「所见即所得」（Vditor 的 `ir` 模式）。分屏源码使用 Vditor 的 `sv` 模式，右侧和独立预览共用 Vditor 渲染，保留 WeNote 的布局、双链、公式、图表和附件展示。白板走原画布。两款编辑器使用同一份模式偏好。
- [x] 「所见即所得」在打开和输入时识别 `[[笔记]]` 与 `[[笔记|别名]]`，显示可打开的笔记名或别名，保存和切换模式保留原写法。
- [x] 「所见即所得」在正文输入 `[[` 时就近显示当前笔记库的文档候选。可键入名称筛选、键盘或点击选择并补全双链，取消后保留已输入文字。
- [x] 在「所见即所得」和「分屏编辑」的正文按 Tab 都能输入缩进、保持焦点并继续输入，不写入 `undefined`。在所见即所得的空笔记和普通段首按 Tab 后输入内容仍为正文。切换模式和保存时保留缩进。双链候选、表格和列表保留各自的 Tab 操作，工具栏仍可使用键盘导航。
- [x] 「所见即所得」工具栏的按钮提示可以完整显示名称与已有快捷键，鼠标悬停和键盘聚焦时不被顶部或两侧裁切，悬停其他按钮时只显示一份提示，展开菜单时不挡住选项。
- [x] 「预览」及「分屏编辑」右栏中，独立公式与 Mermaid 图表相对各自的正文列居中，宽窄屏和调整分栏后仍然对齐。保留行内公式、普通代码块、图表缩放及原始 Markdown。
- [x] 「所见即所得」打开和编辑时本地显示代码高亮、Mermaid 图表、行内及块级公式。点击可编辑源码，语法错误可继续修正，保存重开与切换模式保留 Markdown，暗色与窄屏可用。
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
3. 在分屏的左栏输入 `==高亮==`，右栏和单独预览应显示相同的高亮字。拖动分隔线并切换同步滚动，窄屏下两栏上下排列。「公式与图表」切到分屏或预览后可查看公式和 Mermaid，点击「旅行清单」进入对应笔记。在同一单选区切回 Markdown，重新打开 `.md`，原编辑器接手。上述示例、快捷键、预览和跳转均已在 Chrome 核验。
4. 任务目录 `dist/local/` 中的 `vditor-split.png`、`vditor-read.png`、`vditor-mobile.png`、`vditor-diagram.png` 为最新分屏、预览、移动布局及深色公式图表截图，`builtin-split.png` 用于对照原编辑器布局。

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
- [x] 已记录的旧模式打开为 `ir`，原先的独立模式偏好已在后续「互斥启用 Markdown 编辑器及共用设置」中合并。切换模式不改动原文，编辑保存后能够重开。

2026-12-15 `IN_PROGRESS`。在 `apps/web` 对旧实现与原构建执行 `node --test tests/vditor-source.test.mjs` 退出 1，模式列表仍有四项且旧偏好仍选中 `wysiwyg`。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，设置说明仍有「即时渲染」。`node tests/android-entry.mjs` 退出 1，手机编辑菜单仍有四项。接下来重建 Web 和 macOS 测试包，在原实例验证三种模式、保存和旧偏好兼容。

### 本轮验证与自审

- `apps/web` 执行 `node --test tests/vditor-source.test.mjs`（4 项）、`node --test --test-concurrency=1 tests/*.test.mjs`（90 项）及 `npm run build` 都退出 0。此次 Web 和桌面构建仍有依赖模块指令及分包大小提示。
- 在 `apps/client` 沿用上文的 `npm exec -- tauri build` 完整命令重新构建。前端 `build:desktop`、macOS 包构建和 `codesign --verify --deep --strict` 都退出 0，产物与本地签名方式同上。本轮 Android 和 iOS 验证使用浏览器模拟入口，未重新安装原生应用。
- 在 `apps/web` 使用 `WENOTE_TEST_ORIGIN=http://localhost:18965`，逐项执行 `node tests/<名称>.mjs`，`vditor`、`android-entry`、`ios-entry`、`markdown-toolbar`、`native-editors`、`note-find`、`recovery`、`macos-local-test`、`phase4` 和 `phase2` 都退出 0。Android 编辑模式菜单只有三项，点选新名称可正常录入，点「完成」后预览和本地保存的内容一致。Web 验证旧偏好、快捷键、插图、草稿恢复、禁用回退与内容一致性。
- 复查全部差异，去掉旧编辑器的模式参数、图标、样式和渲染钩子。保留快捷键拦截以阻止 Vditor 内部切换模式，保留宿主分屏快捷键。旧偏好由现有 `noteMode` 的默认值兼容，未更改本地存储格式。自审后将设置断言限定在插件卡片中，增加纯切换模式前后的原始字节比对，重跑 `node tests/vditor.mjs` 退出 0。`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts` 退出 0。升级和回退沿用上文方案，最低版本不变，发布说明使用最新的三项名称。
- 原验收实例继续提供本次更新的静态资源。`./scripts/local.py status` 与 `curl -fsS http://localhost:18965/healthz` 退出 0，PID 仍为 `94165`。`node --input-type=module` 在隔离的 Chrome 会话中通过原账号登录，打开「海边漫步」，确认菜单名称与顺序，检查宽窄屏和深色模式，退出 0。登录页仅浏览器默认请求的 `/favicon.ico` 返回 404，笔记入口返回 200。

2026-12-15 `DELIVERED`。原分支 `codex/feature-vditor-markdown-20261215` 受测提交为 `a96621c`。提交后 `git diff --check 6efe31f..a96621c`、macOS 签名复核、`apps/web` 下的 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/default-editor.test.mjs tests/native-editors.test.mjs`（9 项）、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 和 `node tests/android-entry.mjs` 都退出 0。继续使用上文的本地验收服务、工作区和客户端产物，保存后刷新[海边漫步](http://localhost:18965/?vault=rqvtgths&note=file_fde388706a9d0889fcda17c496d86b0a)，启用插件后在标题栏检查三种模式。保留任务分支待验收。

## 验收反馈与分屏、预览调整

2026-12-15 `CHANGES_REQUESTED`。用户反馈「我希望分屏编辑和预览都使用vditor。界面与原有类似」。在原任务工作区更新插件，保留原有三个模式名称与验收地址。

- [x] 所见即所得继续使用 `ir`。分屏左栏使用 Vditor 源码编辑，右栏与独立预览由 Vditor 解析并显示相同的 Markdown，启用插件时不走原 Markdown 的通用源码和预览实现。
- [x] 保持相近的标题栏、工具栏、分栏与阅读样式，验证桌面、窄屏和明暗主题，保留查找、链接、任务、附件、数学公式与 Mermaid 的常用操作。
- [x] 验证边写边预览、切换、保存重开、草稿、首载失败恢复和本地资源加载。模式切换不改原文字节，白板和原 Markdown 插件不变。

2026-12-15 `IN_PROGRESS`。在 `apps/web` 对 `a96621c` 构建运行 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs`、`node tests/android-entry.mjs`，均退出 1。旧分屏在桌面和手机上都没有 Vditor 源码编辑区。新增用例检查两种预览中的 Vditor 高亮语法、工具栏、输入、同步滚动、附件、公式、双链和保存。重建 Web、桌面包后沿用原实例进行回归和验收。

### 分屏与预览实现及自审

- 源码栏使用 Vditor 的 `sv`，保留原有格式工具栏、行号、可拖动的分隔线、分屏比例和滚动开关。源码读取原生输入框的值，保留终止换行和不换行空格。所见即所得沿用原 `ir`。两处预览共用 `Vditor.md2html` 和本地 Lute 脚本。只把支持的标签与属性送到页面，按现有笔记权限显示图片，双链交给宿主跳转，公式和图表使用本地 KaTeX 与 Mermaid。
- 目录元数据和勾选任务时的文本定位沿用宿主逻辑，任务数不一致时跳过修改。源码按相对滚动进度与预览同步。遇到大图或图表，两侧同一段落可能有偏差。保留代码编辑区的源码行号，未提供 CodeMirror 的折叠控件。原 Markdown、白板与分享页的渲染路径保留。
- `apps/web` 中第一次 `npm exec -- tsc --noEmit` 退出 2，补充预览接口所需的明暗模式后退出 0。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 首次接入后退出 1，长文粘贴时左侧先滚到底，右侧稍后才有内容。加入尺寸监听，在内容高度发生变化后同步。重开验证改为使用保存笔记的明确地址。随后行号断言先发现 0 行，增加按实际折行高度排列的行号后通过。
- 自审发现对多行再次点有序列表会重复编号。`node --test tests/vditor-source.test.mjs` 中该项失败，提取宿主已有的列表切换规则与块插入模板，调整后 6 项通过。复核源码、样式、测试和文档，`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code c11e1ae -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。存储协议和最低版本不动，沿用既有升级与回退方案，发布说明更新三个模式的渲染方式。

### 分屏与预览验证

- `apps/web` 下 `npm run build`、`npm run build:desktop` 和 `node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，92 项单测全部通过。`apps/client` 沿用前文的 `npm exec -- tauri build` 命令重新生成 `target/debug/bundle/macos/WeNote Vditor Markdown.app`，构建及 `codesign --verify --deep --strict` 均退出 0。Vite 仍有依赖模块指令和分包大小提示，桌面为本机临时签名包，未公证。
- 在 `apps/web` 设置 `WENOTE_TEST_ORIGIN=http://localhost:18965`，执行 `node tests/<名称>.mjs`，`vditor`、`markdown-toolbar`、`note-find`、`recovery`、`phase2`、`phase4`、`android-entry`、`ios-entry`、`macos-local-test`、`native-editors`、`client-mcp` 均退出 0。验证两种预览的高亮、公式、附件、勾选任务、查找、分隔线、长文同步开关、草稿、保存重开及禁用回退。手机测试使用浏览器的模拟桥和窄屏，未在真机安装。
- 在隔离 Chrome 中执行 `node --input-type=module`，原账号登录后分别截图对照原分屏和新分屏，测试「海边漫步」预览查找及「公式与图表」切换明暗主题、跳转「旅行清单」，退出 0。未更改示例正文。网页沿用本机的 `18965` 端口、原数据及 `dist/local/recovery.log`，服务停止方式见上文。

2026-12-15 `DELIVERED`。原任务分支 `codex/feature-vditor-markdown-20261215` 受测提交 `abf7715`。提交后 `git diff --check c11e1ae..abf7715`、`./scripts/local.py status`、`curl -fsS http://localhost:18965/healthz` 和 macOS 签名检查均退出 0。`apps/web` 执行 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/native-editors.test.mjs tests/default-editor.test.mjs`（11 项）、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs`、`node tests/android-entry.mjs` 均退出 0。实例 PID 仍为 `94165`，在[海边漫步](http://localhost:18965/?vault=rqvtgths&note=file_fde388706a9d0889fcda17c496d86b0a)启用插件后按试用步骤验收，保留当前工作区和运行实例。

### 所见即所得双链反馈

2026-12-15 `CHANGES_REQUESTED`。用户反馈「所见即所得好像没有解析 [[旅行清单]]」。在原验收实例启用 Vditor Markdown，打开「公式与图表.md」并切换到「所见即所得」，检查末段的双链。预期显示「旅行清单」，点击打开对应笔记。补充验收覆盖带别名的双链、输入后继续编辑、切换模式、保存及重开，行内代码与代码块保留字面值，既有 Markdown 链接保持原行为。

2026-12-15 `IN_PROGRESS`。在原 worktree 的 `apps/web` 执行 `node --check tests/vditor.mjs`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 均退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1。「所见即所得」找到 0 个名为「旅行清单」的链接，预期 1 个。用本地 Lute 确认 `Md2VditorIRDOM` 保留双括号为文本。计划接入 WeNote 现有双链语法和跳转，重建 Web 和桌面验收包，复测原站点与移动端入口。

- 首次接入后 `npm run build` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1。点「旅行清单」跳转成功，但 `display: none` 隐藏右括号时，浏览器把后续输入写入了别名。在隔离 Chrome 对照光标位置后改用 Vditor 原生折叠样式，重建和回归测试均退出 0。自审时增加在别名中间输入的测试，运行同一浏览器用例退出 1，发现 Vditor 用 `<wbr>` 标记光标导致文本分段，离开该段后链接失效。
- 跨越 `<wbr>` 匹配双链并按原偏移恢复光标后，`npm run build` 和 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 0。进一步复用图片与双链的实例渲染入口，补充刷新后聚焦别名并按回车的测试。构建退出 0，浏览器用例退出 1。隔离 Chrome 中检查 `focusin` 与 `keydown`，发现正文编辑区在首次按键前取回了焦点。实测仅在链接自身有焦点期间暂停其内容编辑可正常打开笔记。

- 补充 Tab 切换链接时，`npm run build` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1。确认 Vditor 的 `keyup` 会把焦点从下一个链接切回正文。只在双链获得焦点时隔离其键盘事件，重建和两轮插件回归均退出 0。

### 所见即所得双链自审和验证

- 复核原任务分支本轮源码、测试和文档。沿用 `wikiLinksIn` 和宿主跳转，利用 Vditor 自身标记显示或收起双括号。双链内容以文本节点加入编辑区，不向 Markdown 注入链接地址。仅在实例处理正文、输入或粘贴时转换渲染结果，跳过原有链接、图片、代码和预览节点。新用例校验键盘和点击跳转、编辑别名、连续输入、切换模式、保存后服务端原文及重开。复查图片加载隔离与模式偏好，`git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code 9281676 -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。本轮沿用现有静态资源与客户端升级、禁用插件及恢复前版的回退方案，服务协议、数据和最低客户端版本不变。发布说明补充「所见即所得」可直接打开双链和编辑别名。
- `apps/web` 执行 `npm run build`、`node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，92 项全通过。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965`，执行 `node tests/<名称>.mjs`，`vditor`、`markdown-toolbar`、`note-find`、`recovery`、`phase2`、`phase4` 均退出 0。`apps/client` 使用前述 `npm exec -- tauri build` 命令重建桌面包（含 `build:desktop`），构建与 `codesign --verify --deep --strict` 退出 0。`apps/web` 下 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 均退出 0。Vite 仍有依赖指令和分包大小提示，macOS 包为本地临时签名，未公证。
- 在 `apps/web` 通过 `node --input-type=module` 运行隔离 Chrome，直接登录示例库，验证鼠标打开「旅行清单」并回车打开「海边漫步」。首次窄屏验证按桌面模式等待编辑器超时，退出 1。查看截图确认窄屏会按阅读保护打开目标笔记。改为检查阅读区标题和编辑按钮后，390 像素深色触摸、桌面点击及键盘跳转均通过，退出 0。浏览器请求站点图标 `favicon.ico` 返回 404，编辑与跳转正常。测试未修改示例正文，移动端未在真机安装。

2026-12-15 `DELIVERED`。在原分支 `codex/feature-vditor-markdown-20261215` 交付受测提交 `f54382f`。提交后 `git diff --check 9281676..f54382f`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz`、macOS 签名检查均退出 0。`apps/web` 下 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/native-editors.test.mjs tests/default-editor.test.mjs`（11 项）与 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 0。

使用前述示例账号[打开「公式与图表」](http://localhost:18965/?vault=rqvtgths&note=file_c62558333a09c399f61009a01f1a4abf)，启用 Vditor Markdown，选「所见即所得」。末段应显示带下划线的「旅行清单」，点击打开同名笔记。也可先用方向键移入链接查看双括号，再切换至分屏检查源码。保留原 worktree、桌面验收包和本机实例（PID `94165`，日志与停止方式同上），等待验收。

### 双链文档选择反馈

2026-12-15 `CHANGES_REQUESTED`。用户反馈「那这个 wiki 双链是否可以在所见即所得做出提示 比如说敲击 [[ 显示菜单提示选择文档」。沿用 WeNote 的文档列表和双链匹配方式，支持中文筛选、上下方向键选择、回车确认、点击或触摸选择、Esc 关闭。光标在代码中或输入法组词时不抢按键。验证补全后可继续输入，切换模式、保存和重开仍为可用双链，保留相邻正文和现有右括号。

2026-12-15 `IN_PROGRESS`。在原工作区 `apps/web` 执行 `node --check tests/vditor.mjs` 退出 0。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，输入 `[[` 后等待「选择笔记」列表超时。计划复用现有编辑器候选规则和列表，用 Vditor 编辑选区补全原文。在可解析为所选文档时省略 `.md`，保留文件夹路径。重建原网页和桌面包后进行浏览器与客户端回归。
- 首版 `npm run build` 和 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 均退出 0，覆盖打开、筛选、点击、键盘、关闭、保留后文与已有右括号、保存重开和跳转。隔离 Chrome 中用 `node --input-type=module` 检查窄屏触摸，第一次未等待登录完成就跳转，退出 1。等待登录后退出 0，能触摸补全，但滚动时菜单位置未更新。追加滚出编辑区测试，`node tests/vditor.mjs` 退出 1，等待列表消失超时。

- 增加滚动定位和触摸行高后 `npm run build` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 首次退出 1。观察发现长文使用 End 后仍在滚动，选项随光标滚出视窗而关闭。将测试光标直接放到行尾，新增小幅滚动跟随、大幅滚动收起断言，插件测试和窄屏触控模拟均退出 0。

### 双链文档选择自审及验证

- 复核本轮全部代码、文档及测试，将原编辑器的笔记选择列表与样式提取为共享组件。Vditor 使用 WeNote 的候选筛选与排序，插入前核对所选路径，优先省略 `.md`，相对路径有歧义时使用从库根目录开始的路径。补全使用纯文本输入，保留后续文字和已有右括号。中文输入法组词、代码和已完成的双链不触发选择。文档失焦或退出时关闭菜单，释放选区、滚动与窗口监听。
- `apps/web` 执行 `npm run build`、`node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，92 项单测通过。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后运行 `node tests/<名称>.mjs`，`vditor`、`markdown-toolbar`、`note-find`、`recovery`、`phase2`、`phase4` 全部退出 0。用 `node --input-type=module` 运行隔离 Chrome 检查空白笔记、中文输入法组词及上屏、Tab 补全、后续输入、390 像素深色触摸选择与示例账号登录跳转，均退出 0。验收截图在 `dist/local/vditor-menu.png` 和 `dist/local/vditor-menu-mobile.png`，未改动示例账号的笔记。
- `apps/client` 运行前文同配置的 `npm exec -- tauri build` 及 macOS `codesign --verify --deep --strict` 退出 0。`apps/web` 的 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs` 与 `node tests/macos-local-test.mjs` 均退出 0。桌面包为临时签名，未公证。移动端验证使用模拟环境。原有 Vite 分包和依赖指令提示仍在。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code b188ba7 -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。服务数据、存储格式和最低客户端版本保持原样，继续使用前述客户端更新和禁用插件回退方案。发布说明补充输入 `[[` 打开选择笔记列表。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `671fc6f`。提交后 `git diff --check b188ba7..671fc6f`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz`、macOS 签名检查均退出 0。在 `apps/web` 执行 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/wikilink-completion.test.mjs tests/native-editors.test.mjs`（16 项）和 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs`，均退出 0。

[打开「公式与图表」](http://localhost:18965/?vault=rqvtgths&note=file_c62558333a09c399f61009a01f1a4abf)，启用 Vditor Markdown 并切换到「所见即所得」。新起一行输入 `[[`，继续输入「旅行」，选中「旅行清单.md」并回车，应补成 `[[旅行清单]]` 并显示可打开的链接。保留本轮工作区、客户端验收包和本机 `18965` 实例（PID `94165`，日志和停止方式见上文）。

## 2026-12-15 所见即所得的代码、图表和公式渲染反馈

- `CHANGES_REQUESTED`。用户反馈「所见即所得的代码图表和公式没有渲染唉，这是问题吗」。在启用插件后用「所见即所得」打开「公式与图表.md」，公式和 Mermaid 区域未显示预期结果。需补齐与分屏和预览一致的本地渲染，保留编辑、保存与重开能力。
- `IN_PROGRESS`。在 `apps/web` 先增加包含行内和块级公式、Mermaid 与 JavaScript 的浏览器回归案例。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，等待所见即所得的行内公式 `.katex` 超时。现有配置关闭了代码块和公式预览。计划保留 Vditor 的原文节点和点击展开行为，在预览节点复用已有本地渲染组件，回归源码保真、异常输入与窄屏显示。
- 首轮 `npm run build` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，Tab 在两条双链之间跳转时停在折叠的代码节点。隔离 Chrome 的 `node --input-type=module` 样式对照检查首次因空样式退出 1，改用有效对照样式后退出 0，定位到折叠源码的横向滚动。修复后两条构建和插件测试命令均退出 0。用相同浏览器入口验证演示账号和深浅色截图，退出 0。
- 自审发现编辑时普通代码重复显示，查找一个变量返回两个结果。额外浏览器检查首次点击公式外层超时退出 1，改为点击实际字符后退出 0，行内公式、代码、语法错误与修正过程均能编辑。将这些检查加入 `tests/vditor.mjs`，运行后退出 1，等待查找仅命中一次超时。计划在展开代码时隐藏重复副本，查找只匹配一份文本。
- 修正查找与编辑显示后 `npm run build` 退出 0，`node tests/vditor.mjs` 退出 1。查找和代码编辑通过，但一次输入两行图表代码时源文只保留第一行。用 `node --input-type=module` 分别检查多行输入、按回车、粘贴和逐字输入，命令退出 0。确认浏览器会把多行输入拆成多个代码节点，粘贴还触发 Vditor 请求未打包的 `dist/js/mermaid/mermaid.min.js`。补充粘贴回归，目标是保留所有行且只使用本地渲染。
- 保留单个源码节点处理代码块的多行插入和粘贴后，`npm run build` 和 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 0。通过 `node --input-type=module` 重跑上述四种输入途径，源文和资源请求断言通过，退出 0。从新段落键入公式和 Mermaid 围栏的隔离 Chrome 检查同样退出 0。自审后将预览扫描缩小到新增节点和变动块，新增修改无关段落不重绘图表、修改图表后重新绘制的断言。

### 所见即所得渲染自审与验证

- 复核完整差异，包括新增文件、测试和文档。沿用 Vditor 生成的源文和预览位置，复用本地代码高亮、KaTeX 与 Mermaid。编辑器点击图表进入源码，分屏和预览保留全屏查看。代码折叠时不增加键盘焦点，编辑时只显示一份代码，笔记内查找不重复计数。渲染仅处理变化的内容，卸载时移除监听器并释放图表地址。无新增依赖。
- `apps/web` 执行 `npm run build`、`node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，共 92 项单测通过。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后运行 `node tests/<名称>.mjs`，`vditor`、`markdown-toolbar`、`note-find`、`recovery`、`phase2`、`phase4` 全部退出 0。覆盖打开、增量编辑、粘贴、语法错误后修正、查找、切换模式、保存原始字节及重新打开。无额外渲染资源缺失或外部渲染请求。
- `node --input-type=module` 在隔离 Chrome 检查撤销与重做。首次用 ⇧⌘Z 尝试重做，等待超时退出 1。使用 Vditor 绑定的 ⌘Y 后退出 0，重做后公式、图表和 Markdown 均正确。新输入公式和 Mermaid、示例账号登录、亮色桌面和 390 像素深色窄屏的检查均退出 0，截图保存在 `dist/local/vditor-ir-rendered.png` 和 `dist/local/vditor-ir-mobile.png`。示例笔记内容保持不变。浏览器仍会请求原站点缺少的 `favicon.ico`。
- `apps/client` 运行前文相同配置的 `npm exec -- tauri build --ci --debug --bundles app`、`codesign --verify --deep --strict` 均退出 0。产物 `target/debug/bundle/macos/WeNote Vditor Markdown.app` 使用临时签名，未公证。在 `apps/web` 执行 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 全部退出 0。移动端使用模拟环境。保留原有分包大小及依赖模块指令提示。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code e3361c6 -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts`、`./scripts/local.py status` 和 `curl -fsS --noproxy '*' http://localhost:18965/healthz` 全部退出 0。服务数据、存储格式与最低客户端版本不变。更新 Web 资源或客户端即可使用，回滚可关闭插件并重新打开笔记。发布说明补充所见即所得的本地代码高亮、Mermaid 图表及行内和块级公式。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `7972086`。提交后 `git diff --check e3361c6..7972086`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 和 macOS 验收包签名检查均退出 0。在 `apps/web` 运行 `node --test --test-concurrency=1 tests/vditor-source.test.mjs tests/wikilink-completion.test.mjs tests/native-editors.test.mjs`（16 项）以及 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 0。

刷新并[打开「公式与图表」](http://localhost:18965/?vault=rqvtgths&note=file_c62558333a09c399f61009a01f1a4abf)。启用 Vditor Markdown，选「所见即所得」后可直接看到里程公式和路线图。点击公式或路线图应展开源码，点击其他段落可收起。在新笔记中输入行内公式和带有 `js` 语言标记的代码块，检查公式排版、代码高亮及保存重开。保留本轮工作区、客户端验收包和本机 `18965` 实例（PID `94165`，日志和停止方式见上文）。

## 2026-12-15 预览中公式与图表的水平对齐

- `CHANGES_REQUESTED`。用户提供「公式与图表」的预览截图并反馈「这是预览的。公式的居中和图表的居中对不上，我觉得公式的居中是不是有问题」。在 Vditor Markdown 打开该笔记并切换到预览，检查里程公式、路线图和正文列的实际中心。预期两者共用正文的水平中线，同时验证分屏和窄屏。
- `IN_PROGRESS`。`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 和 `apps/web` 中运行的 `node --input-type=module` 隔离浏览器测量均退出 0。1500 像素窗口中演示笔记公式中心偏差不到 0.02 像素，图表偏左 172.5 像素。2100 像素窗口分屏时图表偏左 84 像素。Vditor 渲染出的 Mermaid 按钮直接放在正文中，未使用原预览代码块的居中样式。
- 先在 `apps/web` 新增预览和分屏的浏览器断言。`node --check tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，测试笔记的公式居中检查通过，Mermaid 图表偏左 298.5 像素。计划单独调整 Vditor 预览中图表按钮的布局。

### 预览对齐自审与验证

- 复核本轮样式、测试、任务记录和账本。只为 `.vditor-reading` 中的图表按钮设置块级布局和水平自动外边距，保留原有图片尺寸限制和全屏按钮。公式、普通代码、原始文件和其他编辑器不变。回归测试直接测量公式内容和图像，避免误把占满整行的公式容器作为公式宽度。
- 在 `apps/web` 运行 `npm run build`、`node --test --test-concurrency=1 tests/*.test.mjs`（92 项）均退出 0。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后执行 `node tests/<名称>.mjs`，`vditor`、`mermaid-tools`、`crepe-mermaid`、`markdown-toolbar` 均退出 0。确认全屏查看器可打开和关闭，调整分栏和切换窄屏后仍能居中。
- `node --input-type=module` 登录原验收账号复测「公式与图表」，退出 0。在 390、1500、2100 像素窗口分别测量预览和分屏，公式和图表相对正文中心偏差均不超过 0.02 像素。演示笔记未修改。对照截图在 `dist/local/vditor-align-old-read-1500.png` 与 `dist/local/vditor-align-new-read-1500.png`。
- `apps/client` 执行与上轮同配置的 `npm exec -- tauri build --ci --debug --bundles app`，以及 `codesign --verify --deep --strict`，均退出 0。`target/debug/bundle/macos/WeNote Vditor Markdown.app` 为临时签名验收包，未公证。`apps/web` 中的 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 均退出 0。移动端使用模拟环境。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code cb6476f -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。服务数据、最低客户端版本和存储格式保持原样。刷新网页或更新客户端即可使用，回滚可恢复上轮资源。发布说明补充 Vditor 预览中 Mermaid 图表与块级公式共用正文中线。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `aff4056`。提交后运行 `git diff --check cb6476f..HEAD`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 及 `apps/web` 的 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 均退出 0。

[打开「公式与图表」](http://localhost:18965/?vault=rqvtgths&note=file_c62558333a09c399f61009a01f1a4abf)，启用 Vditor Markdown 后切换到「预览」，比较里程公式和路线图的中线。切换到「分屏编辑」并移动分隔条，应始终相对预览正文居中。保留原工作区、验收包及本机 `18965` 实例（PID `94165`）。

## 2026-12-15 所见即所得工具栏提示被裁切

- `CHANGES_REQUESTED`。用户反馈「这个不显示的问题你看看」，截图标出有序列表图标上方只露出提示框下沿和箭头。在「所见即所得」悬停有序列表按钮，检查提示文字、快捷键、工具栏两端和展开的菜单。预期提示完整可见且不干扰原有操作。
- `IN_PROGRESS`。在 `apps/web` 使用 `node --input-type=module` 登录验收账号复现，退出 0。提示高 26 像素，顶部坐标 50，编辑区上界为 75，实际只能看到下沿 1 像素和箭头。修复前截图在 `dist/local/vditor-tool-old.png`。
- 先为桌面悬停、Tab 聚焦、菜单展开和两行布局补充浏览器断言。`node --check tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，浏览器测得有序列表提示顶部超出编辑区 25 像素。计划使用 Vditor 原生提示方向，将提示放到按钮下方并让边缘提示向内展开，保留编辑区的滚动边界。
- `npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs`、`node --input-type=module` 复测均退出 0。初次修复后有序列表提示已完整显示。自审时用键盘聚焦无序列表再悬停有序列表，发现相邻的两个提示重叠，补充仅显示当前悬停按钮提示的验收条件。
- `node --check tests/vditor.mjs` 退出 0。新增重叠断言后，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，聚焦按钮仍在显示提示。现在优先显示鼠标指向的按钮，移出后恢复焦点提示。

### 工具栏提示自审与验证

- 复核完整差异。用 Vditor 的 `tipPosition` 调整原生提示，沿用中文名称、快捷键和按钮行为。左右边缘及两行布局向内对齐，菜单打开时收起提示。窄窗口在支持悬停的设备上显示提示，触屏沿用原生行为。未更改编辑区滚动、正文解析、分屏工具栏或笔记数据。
- 在 `apps/web` 运行 `npm run build`、`node --test --test-concurrency=1 tests/*.test.mjs`（92 项）均退出 0。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后运行 `node tests/vditor.mjs` 和 `node tests/markdown-toolbar.mjs` 均退出 0。浏览器直接测量提示框含快捷键和内边距的边界，覆盖悬停、Tab 聚焦、移出恢复、菜单和 390 像素窗口两侧。
- `node --input-type=module` 登录验收账号复查「公式与图表」退出 0。修复后截图在 `dist/local/vditor-tool-new.png`，另复查了同时聚焦及悬停、点击「更多格式」、按 Esc 关闭以及窄屏的显示。保留原站点缺少 `favicon.ico` 的提示和已有构建大小警告。
- `apps/client` 按前文配置执行 `npm exec -- tauri build --ci --debug --bundles app`、`codesign --verify --deep --strict` 均退出 0。验收包 `target/debug/bundle/macos/WeNote Vditor Markdown.app` 为临时签名，未公证。`apps/web` 中的 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 均退出 0。移动端使用模拟环境。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code 6fe1495 -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。存储格式、服务端和最低客户端版本保持原样。发布说明补充所见即所得工具栏提示不再被裁切或重叠。刷新网页或更新客户端即可使用，回滚可恢复上轮资源和验收包。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `1e850d0`。提交后 `git diff --check 6fe1495..HEAD`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 和 `apps/web` 的 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 均退出 0。

刷新并[打开「公式与图表」](http://localhost:18965/?vault=rqvtgths&note=file_c62558333a09c399f61009a01f1a4abf)。启用 Vditor Markdown，在「所见即所得」用鼠标指向有序列表或用 Tab 聚焦该按钮，按钮下方应显示完整名称和快捷键。展开「更多格式」检查菜单选项。保留原工作区、客户端验收包和本机 `18965` 实例（PID `94165`）。

## 2026-12-15 两种编辑模式的 Tab 缩进

- `CHANGES_REQUESTED`。用户反馈「在所见即所得里面按tab会切出去，并不能缩进这是正常的吗？在分屏编辑时候tab键会出undefined」。分别在所见即所得的普通段落和分屏左侧源码按 Tab，当前会移出正文或写入 `undefined`。预期两种模式均可继续输入，检查保存、代码块、列表、表格及双链候选时的按键行为。沿用原工作区、账号和本机 `18965` 验收环境。
- `IN_PROGRESS`。`./scripts/local.py status` 和 `curl -fsS --noproxy '*' http://localhost:18965/healthz` 均退出 0。先在 `apps/web` 添加浏览器回归。`node --check tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，所见即所得焦点离开正文且文字未变，分屏出现 `undefined接着写下一段`。
- 两种模式共用的初始化选项缺少 `tab`。本地 Vditor 的 IR 只在该选项有值时接管段落 Tab，SV 会把该值直接传给 `setRangeText`。计划用 Vditor 原生选项统一在光标处插入四个空格，沿用已有可视化编辑器的缩进宽度，保留按上下文处理 Tab 的逻辑。
- `apps/web` 首次 `npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 均退出 0。自审用同一地址运行 `node --input-type=module` 隔离 Chrome 检查段首、段尾、空笔记、代码、表格、列表和双链，退出 0。列表项首 Tab 形成子项，表格移到下个单元格，双链确认候选，代码块正常缩进。普通段首输入四个空格后续写会转成代码块，空笔记首行可能丢失缩进。
- 用 `node --input-type=module` 检查本地 Lute 往返解析及独立笔记输入，均退出 0。普通行首两个空格会被清理，四个空格或一个制表符会触发缩进代码块，两个全角空格可以保留为正文。在所见即所得的普通段首补充这一情况，分屏源码、代码块和段内仍使用普通空格。
- 段首补充用例 `node --check tests/vditor.mjs` 退出 0，`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1。实测只剩未缩进的「开头」段落，第二段已不在普通段落里。
- 处理普通段首后 `npm run build` 退出 0。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 和 `node --input-type=module` 的重开探查各退出 1。首行缩进已保留，原测试假定一次回车对应两个换行、重开后有两个段落节点。实测 Vditor 将这两行保存为单次换行并保留文件末尾换行，重开后同一段落包含两行。修订为直接核对保存的 Markdown 和重新打开的每一行，不改动原换行规则。复测退出 0。

### Tab 缩进自审与验证

- 复查本轮代码、回归测试、任务记录和账本。Vditor 原生 `tab` 负责源码、段内和代码块的四个普通空格。仅对所见即所得里折叠光标所在的空文档、顶层正文行首使用两个全角空格，允许重复缩进。通过编辑宿主输入，双链菜单和链接优先处理按键。所见即所得的列表、表格仍由 Vditor 处理。没有批量替换任何笔记中已存在的 `undefined` 字样。
- 在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`（92 项）、`node --check tests/vditor.mjs` 均退出 0。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后执行 `node tests/<名称>.mjs`，`vditor`、`markdown-toolbar`、`note-find`、`recovery`、`phase2`、`phase4` 全部退出 0。整理测试后复跑 `vditor` 退出 0，覆盖焦点、段首和段内、分屏 Tab 及 Shift+Tab 后接着输入、表格导航、保存内容和重新打开。
- 同一地址用 `node --input-type=module` 复查临时笔记中的回车后立即缩进、连续 Tab、列表嵌套、表格切换、双链确认、代码及模式切换，均退出 0。隔离浏览器登录验收账号打开「公式与图表」退出 0，演示笔记保持原样。仍有原站点缺少 `favicon.ico` 的提示和构建分包大小警告。
- 在 `apps/client` 执行前文配置的 `npm exec -- tauri build --ci --debug --bundles app`、`codesign --verify --deep --strict` 均退出 0。验收包 `target/debug/bundle/macos/WeNote Vditor Markdown.app` 使用临时签名，未公证。`apps/web` 中的 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 均退出 0，移动端为模拟环境。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code 1a5800f -- apps/web/src/preferences.ts apps/web/src/plugins/registry.ts` 均退出 0。服务器数据、文件格式和最低客户端版本不变。刷新网页或更新客户端即可使用，回滚可恢复上一轮静态资源与客户端。发布说明补充修复 Tab 跳出所见即所得和分屏源码写入 `undefined`。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `aed5a96`。提交后 `git diff --check 1a5800f..HEAD`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 和 `apps/web` 中的 `WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 均退出 0。

刷新[验收网页](http://localhost:18965/)，启用 Vditor Markdown，在新笔记的「所见即所得」段首和段中按 Tab 并输入文字。切到「分屏编辑」检查源码，在新行按 Tab、Shift+Tab 后继续输入，确认焦点未离开且无 `undefined`，保存后重开。保留任务工作区、客户端验收包和独立实例 `18965`（PID `94165`，日志及停止方式见前文）。

## 2026-12-15 互斥启用 Markdown 编辑器及共用设置

- `CHANGES_REQUESTED`。用户反馈「关于插件的启用禁用以及设置。现在这两个 md 插件明显是冲突的。我希望开启一个则禁用另一个。还有md的设置你看看能不能共用。你可以设计一下这块的ui以及数据保存」。现有页面独立显示两款内置插件，可能同时显示为启用。Vditor 缺少设置入口，独立记忆笔记模式且未读取默认打开模式。
- 设计在「编辑与插件」上方单选 Markdown、Vditor Markdown 或纯文本，下方保留其他插件和安装操作。选择按设备保存。沿用账号的 `com.wenote.md` 设置和现有 Web 同步机制，逐篇模式保存在本机。检查旧版同时启用、均关闭、切回和刷新、默认和记忆模式、未保存草稿、外部插件覆盖及移动端入口。
- `IN_PROGRESS`。`./scripts/local.py status` 和 `curl -fsS --noproxy '*' http://localhost:18965/healthz` 退出 0。先在 `apps/web` 调整单元测试和实际浏览器用例。`node --test --test-concurrency=1 tests/default-editor.test.mjs tests/vditor-source.test.mjs` 退出 1，8 项中 2 项失败，验证旧实现同时启用两个编辑器、Vditor 忽略默认分屏。`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 退出 1，原页面没有编辑器单选组。
- 完成单选和共用偏好后，同组 8 项测试及 `npm run build` 退出 0。原浏览器回归和 `node --input-type=module < /private/tmp/we-vditor-20261215/choice-ui.mjs` 首次均退出 1，装饰图标影响「Markdown 设置」的可访问名称。隐藏装饰图标的读屏文本并修复选项布局后，重建和浏览器回归通过。手机验收脚本随后退出 1，因需先从笔记返回列表，按实际导航补齐步骤后通过。

### Markdown 编辑器选择与设置自审及验证

- 复查本轮完整差异。两款内置编辑器的启用状态由同一选择决定，一次写入本机 `wenote-plugins-v1`。新设备默认 Markdown。旧版双开时沿用实际生效的 Vditor，两款均关闭时保留纯文本。优先匹配的本地 `.md` 插件会在单选区提示。切换时保护未保存的内容，保存后重开笔记即可使用新选择。
- 两款编辑器都读取 `com.wenote.md`，沿用网页账号同步和客户端本地保存。笔记模式统一写入本机 `wenote-note-modes-v1`，没有对应条目时读取旧 Vditor 记录。可视化编辑与所见即所得对应，分屏和预览直接沿用。复查后调整窄屏主题布局和单选项的读屏描述，更新插件开发规范。
- 在 `apps/web` 运行 `npm run build`、`node --check tests/vditor.mjs`、`node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0，92 项单元测试通过。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965` 后执行 `node tests/<名称>.mjs`，`vditor`、`phase4`、`personal-settings`、`markdown-toolbar`、`phase2` 均退出 0。验证互斥切换、刷新、未保存草稿、默认模式、逐篇模式和字号，检查服务端仅保存一份 Markdown 设置。
- 同一地址运行 `node --input-type=module < /private/tmp/we-vditor-20261215/choice-ui.mjs` 退出 0。使用验收账号检查桌面及 390 像素暗色手机布局，截图位于 `dist/local/vditor-choice-{desktop,shared,phone,phone-shared}.png`。原有构建分包大小和缺少 `favicon.ico` 的提示仍在。
- `apps/client` 按前文配置执行 `npm exec -- tauri build --ci --debug --bundles app` 和 `codesign --verify --deep --strict` 均退出 0。`target/debug/bundle/macos/WeNote Vditor Markdown.app` 使用临时签名，未公证。`apps/web` 运行 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs`、`node tests/client-mcp.mjs` 全部退出 0。移动端使用模拟环境。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code c3243cd -- apps/web/src/markdown/format.ts apps/web/src/main.tsx apps/web/package.json` 均退出 0。服务端、文件格式和最低客户端版本不变。刷新网页或更新客户端即可使用，回滚可恢复上轮资源和验收包。发布说明补充两款内置 Markdown 编辑器可互斥选择、共用设置和逐篇模式。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `63d32ee`。提交后 `git diff --check c3243cd..HEAD`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 以及 `apps/web` 目录下的 `node --test --test-concurrency=1 tests/default-editor.test.mjs tests/vditor-source.test.mjs`（8 项）、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/vditor.mjs` 全部退出 0。

刷新[验收网页](http://localhost:18965/)，打开「个人设置 → 编辑与插件」，选择 Vditor Markdown 并在「Markdown 设置」更改字号和默认模式。切回 Markdown 并刷新，检查单选状态、字号和默认模式。切换到「纯文本」后重开已保存笔记可直接编辑原文。保留原任务工作区、客户端验收包和隔离实例 `18965`（PID `94165`，日志及停止方式见前文）。

## 2026-12-15 Markdown 正文样式与全局外观

- `CHANGES_REQUESTED`。用户反馈「关于Markdown主题，我觉得修改了底色会让笔记软件整体很不协调。你觉得应该如何解决呢」，确认「可以，修改一下吧」。采用上文验收条件。简洁保持常规间距和蓝色链接，书刊用衬线字体、宽松间距和棕色，开发者用紧凑排版、标题下划线和紫色。沿用设置页原有预览控件、Ant Design `ConfigProvider` 和 Mantine `AppShell`，不改工作区布局。
- `IN_PROGRESS`。沿用原验收工作区和本机 `18965` 服务。先补浏览器回归，再构建 Web、验证两款编辑器与客户端入口，交付桌面验收包。沿用现有偏好字段和上一版兼容方案，刷新页面或更新客户端即可使用，回滚可恢复旧资源及客户端。
- `./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 及 `apps/web` 的 `node --check tests/vditor.mjs`、`node --check tests/markdown-toolbar.mjs` 退出 0。以 `WENOTE_TEST_ORIGIN=http://localhost:18965` 运行 `node tests/markdown-toolbar.mjs` 退出 1，旧卡片分别显示白、米、浅蓝三色。`node tests/vditor.mjs` 首次退出 1，浏览器无法直接 fetch 本地图表 Blob。改用画布检查实际像素再运行，退出 1，旧版图表左上角透明度通道为 255，期望为 0。
- `apps/web` 的 `npm run build`、`node tests/markdown-toolbar.mjs`、`node tests/vditor.mjs` 退出 0。`node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，92 项通过。以同一地址运行 `node tests/<名称>.mjs`，`phase2`、`phase4`、`theme`、`personal-settings` 退出 0。`note-find` 退出 1，更新测试时误把独立思维导图的「主题」入口也改成「正文样式」，还原该处定位后复测退出 0。
- `node --input-type=module < /private/tmp/we-vditor-20261215/style-ui.mjs` 退出 0。登录验收账号，检查桌面及 390 像素暗色窄屏布局，看到原 Markdown 可视化编辑器的公式和 Mermaid 外层仍带有代码背景。增加回归后 `node tests/phase2.mjs` 退出 1，实测外层底色为 `rgb(32, 43, 58)`。将外层改为透明，同时保留源码区底色并去掉阅读区图表外层的代码块阴影。

### 正文样式自审与验证

- 复查实现、测试、设计与账本。`apps/web` 重新 `npm run build`、`WENOTE_TEST_ORIGIN=http://localhost:18965 node tests/phase2.mjs` 均退出 0。原 Markdown 可视化编辑中的公式和图表预览外层已透明，代码编辑器仍有独立底色。检查 Vditor 内嵌 SVG 左上角实际像素和公式预览底色，图表全屏查看与 SVG、PNG 导出沿用图表自己的背景。整理 SVG 解析和序列化，避免为每张内嵌图表常驻第二份导出文件。分屏分隔条、行号栏跟随应用，宽屏工具栏显示「正文样式」，窄栏简写「样式」。
- 最终在 `apps/web` 执行 `npm run build` 和 `node --test --test-concurrency=1 tests/*.test.mjs`，均退出 0，92 项单元测试通过。设置 `WENOTE_TEST_ORIGIN=http://localhost:18965`，逐项执行 `node tests/<名称>.mjs`，`markdown-toolbar`、`vditor`、`phase2`、`phase4`、`note-find`、`theme`、`personal-settings` 全部退出 0。覆盖三款样式、预览和实际编辑区的计算样式、试用取消、撤销、格式化、图表导出、设置同步与重试、切换外观、旧偏好和窄屏布局。
- `node --input-type=module < /private/tmp/we-vditor-20261215/style-ui.mjs` 和 `node --input-type=module < /private/tmp/we-vditor-20261215/style-sample.mjs` 均退出 0。前者登录验收账号，核查桌面及 390 像素暗色窄屏，后者使用隔离测试账号检查同一笔记的三款样式并比对原始内容。截图位于 `dist/local/markdown-style-*.png`。原有 `favicon.ico` 缺失和打包体积提示仍在。
- 在 `apps/client` 按前文配置运行 `npm exec -- tauri build --ci --debug --bundles app` 及 `codesign --verify --deep --strict`，均退出 0。`target/debug/bundle/macos/WeNote Vditor Markdown.app` 为临时签名调试包，未公证。`apps/web` 的 `node tests/android-entry.mjs`、`node tests/ios-entry.mjs`、`node tests/native-editors.mjs`、`node tests/macos-local-test.mjs` 和 `node tests/client-mcp.mjs` 均退出 0，移动端用浏览器模拟，未在真机验收。
- `git diff --check`、`git diff --exit-code v1.9.1 -- services/api apps/web/src/markdown/textFile.ts`、`git diff --exit-code ecabf69 -- apps/web/src/preferences.ts apps/web/src/markdown/format.ts apps/web/src/plugins/registry.ts apps/web/package.json` 及 Python 本地设计文档链接检查均退出 0。发布说明补充背景跟随应用和「纸张」改名「书刊」。保留 `clean`、`paper`、`developer` 标识和现有偏好，不迁移服务端数据，不更改笔记或最低客户端版本。升级和回滚沿用前文静态资源及客户端替换方案。

2026-12-15 `DELIVERED`。在 `codex/feature-vditor-markdown-20261215` 交付受测提交 `1968b7b`。提交后 `git diff --check ecabf69..HEAD`、`./scripts/local.py status`、`curl -fsS --noproxy '*' http://localhost:18965/healthz` 和 `apps/web` 中以 `WENOTE_TEST_ORIGIN=http://localhost:18965` 运行的 `node tests/markdown-toolbar.mjs`、`node tests/vditor.mjs` 全部退出 0。

刷新[验收网页](http://localhost:18965/)，在「个人设置 → 编辑与插件 → Markdown 设置 → 正文样式」或正文工具栏试用简洁、书刊、开发者。在「公式与图表」切换明暗外观、两款编辑器和三种模式，确认整页底色与应用一致，标题、段落、引用、链接和代码排版可辨。验收实例仍运行在 `18965`（PID `94165`，日志 `dist/local/recovery.log`，停止命令见前文），保留测试包与原工作区等候验收。

## 2026-12-16 用户验收与合并

- `ACCEPTED`。用户确认验收完成，要求合回本地 `main`。验收范围包括 Vditor Markdown 插件及历次修改，最终受测代码为 `1968b7b`，交付记录为 `cb2b403`。
- 任务分支与本地 `main` 自 `2c7ebda` 分叉。先在原任务工作区集成 `main` 的 `d804755`，核对编辑器、窄屏标题栏、构建与测试入口，并复测后快进合并。

### 集成主线与复测

- `git merge --no-commit main` 退出 1。`Editor.tsx`、`desktop.tsx`、`LibraryUI.tsx` 和开发账本有冲突。保留主线按宽度收纳的标题栏、保存状态、失败重试及各任务记录，沿用 Vditor 的模式选择、图标和逐篇偏好。对照两边差异复核 Web 和客户端的编辑、保存入口，Vditor 与 Markdown 核心代码及偏好与 `cb2b403` 一致。
- 原验收服务已停止。先归档验收时的数据和产物，再运行 `./scripts/local.py start --port 18965`，按锁文件构建 Web 和 API，启动独立服务（PID `47721`）。启动和 `curl --noproxy '*' -fsS http://localhost:18965/healthz` 均退出 0。`apps/web` 的 `npm run build:desktop` 和 `node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，93 项全部通过。两端都含本地 Lute 文件和 Vditor 许可，保留已有的分包大小提示。
- `node tests/android-entry.mjs` 初次退出 1，旧脚本在窄屏顶栏直接查找「编辑」。按主线入口改为在「更多操作」中进入编辑，从标题栏直接切换编辑模式。增加进入所见即所得的检查，保留三种模式、工具栏返回及离线保存原文的断言。`node --check apps/web/tests/android-entry.mjs` 和 `node apps/web/tests/android-entry.mjs` 从仓库根目录复跑均退出 0。
- 两批回归首次因 zsh 的只读变量 `status` 中断。改用 `test_result` 记录各项结果后，在 `apps/web` 设置 `WENOTE_TEST_ORIGIN=http://localhost:18965`，逐项执行 `node tests/<名称>.mjs`。`vditor`、`note-heading`、`markdown-toolbar`、`phase4`、`phase2`、`personal-settings`、`theme`、`ios-entry`、`native-editors`、`note-find` 均退出 0。覆盖编辑器切换、双链、草稿、渲染及保存、窄屏标题栏和保存重试。移动端为浏览器模拟。
- `git diff --cached --check main`、`git diff --cached --exit-code cb2b403 -- apps/web/src/plugins/vditor apps/web/src/markdown apps/web/src/preferences.ts apps/web/tests/vditor.mjs apps/web/tests/vditor-source.test.mjs` 和 `git diff --cached --exit-code v1.10.0 -- services/api apps/web/src/clientVersion.ts apps/web/src/markdown/textFile.ts` 退出 0。以现行正式版 `v1.10.0` 复核，服务端数据、文件格式及最低版本策略不变。更新前端即可使用，回滚可切换编辑器或恢复 `v1.10.0` 的资源和客户端。

### 合并与清理

- 2026-12-16 `MERGED`。本地 `main` 通过 `git merge --ff-only codex/feature-vditor-markdown-20261215` 从 `d804755` 快进到 `0bb8a30`。对受测代码 `1968b7b`、交付提交 `cb2b403` 和集成提交 `0bb8a30` 分别运行 `git merge-base --is-ancestor <提交> main`，均退出 0。`git diff --exit-code 0bb8a30 main` 和 `git diff --check d804755..main` 退出 0。未推送远端。
- 在主工作区 `apps/web` 按锁文件离线补齐本机依赖。`npm install --offline --ignore-scripts --no-fund --no-audit --no-save`、`npm ls vditor diff-match-patch` 和 `node --test --test-concurrency=1 tests/*.test.mjs` 退出 0，93 项通过，无跳过。
- 19:29（北京时间）从原工作区运行 `./scripts/local.py stop`，`./scripts/local.py status` 确认 18965 验收实例已停止。主工作区 `dist/accepted/FEAT-20261215-vditor-markdown/` 留存原验收的 Web、客户端、macOS 调试包、截图、日志和数据，`integration/` 留存集成后的构建、验证日志及停服数据。两份归档分别核对 5165、5439 个文件的 SHA-256，SQLite `quick_check` 均通过，原 macOS 调试包 `codesign --verify --deep --strict` 退出 0。
- 19:30（北京时间）确认任务工作区干净、分支已合入，`git worktree remove` 和 `git branch -d` 均退出 0。原工作区和本地任务分支已移除。此前记录的验收地址已停用。
