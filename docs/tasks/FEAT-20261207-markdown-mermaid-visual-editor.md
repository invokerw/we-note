# 可视化编辑器中的 Mermaid 图表

| 项目 | 记录 |
| --- | --- |
| 任务 | `FEAT-20261207-markdown-mermaid-visual-editor`，`feature`，2026-12-07 |
| 状态 | `MERGED`，已合入本地 `main` |
| 受测提交 | `eeae78c` |
| 影响端 | Web、桌面、Android 和 iOS 共用的 Markdown 编辑器 |
| 基线 | `main` 的 `1cff376` |
| 任务分支 | `codex/feature-markdown-mermaid-visual-20261207` |
| worktree | `/Users/weifei/.codex/worktrees/feature-markdown-mermaid-visual-20261207/we-note` |

## 本轮补充需求

用户复查可视化编辑器的代码语言列表后，确认只补充 GraphQL、Makefile、SVG、Patch 和纯文本。补充范围限定为语言搜索、代码编辑支持和 Markdown 预览高亮，沿用现有代码块保存格式。GraphQL、Makefile 和纯文本使用可编辑的纯文本解析器，SVG 复用 XML 高亮，Patch 复用 Diff 高亮。

## 需求和验收条件

> 可视化编辑代码块搜索语言找不到 mermaid。然后可视化编辑是否可以像其他的数学公式一样进行显示

- [x] 在可视化编辑器的普通代码块搜索 `mermaid` 能选择 **Mermaid**。新选项保存为小写 `mermaid` 围栏。
- [x] 已有 Java、Kotlin、C、C++、C#、Go、Rust、Python、Shell、SQL、YAML、JSON、HTML、CSS、JavaScript、TypeScript、Bash、PowerShell、XML、TOML、INI、Dockerfile、Diff 等语言继续可搜索并使用。
- [x] 本轮补充 GraphQL、Makefile、SVG、Patch 和 Text。别名 `gql`、`make`、`svg`、`patch`、`text`、`plaintext`、`txt` 可被代码围栏高亮识别，选择项保存为 `GraphQL`、`Makefile`、`SVG`、`Patch` 和 `Text`。
- [x] 流程图、时序图和块级公式可以同页显示。点「隐藏源码」可只看图表，点「编辑源码」可继续改图。
- [x] 编辑后图表自动重绘。非法输入在所在块显示错误，改正后恢复。相邻图表独立显示。
- [x] 已有大小写混合的围栏在可视化、分屏和阅读视图均可渲染。图表支持浅色、深色及窄屏。
- [x] 切换编辑模式保留 Mermaid 源码。编辑其他段落并保存后，带 BOM、混合换行的旧笔记中的图表逐字节保留。

## 实现和自审

Crepe 使用自己的代码块语言列表。扩展列表后，Mermaid 使用块级公式已有的源码开关和预览面板。阅读、分屏和可视化编辑复用按需加载的 Mermaid 渲染组件。新增五项语言和代码围栏高亮共用一组语言描述。GraphQL、Makefile 和 Text 采用纯文本解析器，SVG 复用 XML，Patch 复用 Diff。渲染输入经过原有的严格模式处理，生成的 SVG 通过图片显示。

自审检查了相邻块、语法报错、快速输入、切换语言、切换主题、编辑器卸载及对象 URL 的释放。Crepe 会净化和复制面板内容，并在滚动时装卸代码块。每个可见预览独立管理渲染，短时间内连续编辑只提交最后一次等待中的请求。含 `<br/>` 标签的既有 Mermaid 源码也可直接编辑。

## 兼容性、升级和回滚

上一正式版本为 `v1.5.0`（`55efcc4`）。本次读取和保存标准 Markdown 围栏，沿用原有文件、版本、导出与同步格式。端到端测试沿用该版本的「路线图」夹具，验证编辑后的原始文件字节和导出。用户升级时更新 Web 静态资源或客户端包，服务器可继续使用原有数据库与文件。最低支持客户端版本沿用既有设置。如需回滚，可恢复上一版 Web 静态资源或客户端包，保留验收期间保存的 Markdown 笔记。

## TDD 和验证

以下命令均从任务 worktree 运行，退出码记录于 2026-12-07。

| 命令或场景 | 退出码 | 观察结果 |
| --- | --- | --- |
| 基线产物执行 `WENOTE_TEST_ORIGIN=http://localhost:18083 node apps/web/tests/phase2.mjs` | 1 | 普通代码块搜索 `mermaid` 后候选未出现，12 秒超时。 |
| 增补错误恢复用例后执行同一命令 | 1 | 已确认错误状态缺少中文提示。补充错误说明后通过。 |
| 在 `apps/web` 运行 `node --test tests/code-highlight.test.mjs` | 0 | GraphQL、Makefile、SVG、Patch、Text 及选定别名均可解析。 |
| `npm run build --prefix apps/web` | 0 | TypeScript 检查、Web 生产构建通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18083 node apps/web/tests/phase2.mjs` | 0 | 阶段二浏览器验收通过，新增五项候选均可搜索、选择并保存。 |
| 在 `apps/web` 运行 `node --test tests/*.test.mjs` | 0 | 全部 57 项通过。 |
| `node apps/web/tests/native-editors.mjs` | 0 | Markdown 模式、Wiki Link、原生图表保存重开和 JSON 调度通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:18083 node apps/web/tests/note-find.mjs` | 0 | 笔记内查找、模式切换、源码和文件切换通过。 |
| macOS `tauri build` 及 `codesign --verify --deep --strict` | 0 | 桌面前端和 Apple Silicon 应用包构建通过，本地签名校验通过。 |
| `git diff --check` | 0 | 差异检查通过。 |

## 验收环境和步骤

| 项目 | 记录 |
| --- | --- |
| 独立服务 | `./scripts/local.py start --port 18083`，进程 `86949`，仅监听回环接口 |
| 日志和数据 | `dist/local/server.log`、`services/api/data/` 均在本任务 worktree 内 |
| 停止命令 | 此 worktree 中的 `./scripts/local.py stop` |
| Web 产物 | `apps/web/dist`，由上述实例提供 |
| 已验证普通账号 | `mermaid-review@example.invalid`，临时密码随本轮交付提供 |
| 登录和示例 | [打开本机示例笔记](http://localhost:18083/?vault=d9whhetm&note=file_af89e3d085b06fc6a209dfc4e3a3c390) |

1. 登录示例笔记，桌面可直接进入可视化编辑，手机布局先点「编辑」。
2. 把流程图中的「草稿」改为「初稿」，观察图表更新。点「隐藏源码」收起代码，点「编辑源码」展开。
3. 在笔记末尾的普通代码块点语言按钮，搜索并选择 **Mermaid**，观察时序图出现。中间的数学公式也可独立预览。

macOS 本地验收包位于 `target/debug/bundle/macos/WeNote Mermaid.app`，连接 `http://127.0.0.1:18083`。从 worktree 根目录启动 `open 'target/debug/bundle/macos/WeNote Mermaid.app'`。构建命令在 `apps/client` 目录执行，Tauri 构建前会自动构建 `apps/client/dist`。此次交互实测在浏览器完成，原生包验证范围为 macOS 构建和签名。

```sh
npm ci
npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Mermaid","identifier":"com.wenote.desktop.localtest.mermaid","plugins":{"wenote-local-test":{"port":18083}}}' -- --locked
```

## 状态和交付

| 日期 | 状态 | 记录 |
| --- | --- | --- |
| 2026-12-07 | `PLANNED` | 独立登记语言搜索与可视化显示需求。 |
| 2026-12-07 | `IN_PROGRESS` | 复现候选缺失，实现图表预览并完成自审和复测。 |
| 2026-12-07 | `DELIVERED` | 受测提交 `443a4a8`，Web 试用笔记和 macOS 验收包就绪。保留任务分支、worktree 和本地实例，等待用户验收。 |
| 2026-12-07 | `CHANGES_REQUESTED` | 用户要求补查常见代码语言，后确认只补充 GraphQL、Makefile、SVG、Patch 和纯文本。 |
| 2026-12-07 | `IN_PROGRESS` | 完成五项语言的列表接入、围栏高亮别名和浏览器回归测试。 |
| 2026-12-07 | `DELIVERED` | 受测提交 `eeae78c`。57 项 Web 单元测试、阶段二浏览器验收、原生编辑器回归、笔记查找回归和 macOS 签名构建通过。保留任务分支、worktree 和本地实例，等待用户验收。 |
| 2026-12-07 | `ACCEPTED` | 用户确认验收完毕，准备合入本地 `main`。 |
| 2026-12-07 | `MERGED` | 合并提交 `3af8f76` 已进入本地 `main`，合并后 Web 构建和新增语言回归测试通过。验收服务已停止，任务 worktree 和分支已清理。 |
