# FEAT-20261206-markdown-toolbar

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FEAT-20261206-markdown-toolbar` |
| 类型 | `feature` |
| 登记日期 | `2026-12-06` |
| 影响端 | `web / desktop / android / iOS` |
| 状态 | `MERGED` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `dbc0d09733d22de2bcfc10fb6bca5c038caaf82b` |
| 任务分支 | `codex/feature-markdown-toolbar-20261206` |
| worktree | `C:/Users/78485/Desktop/weifei/we-note/.worktrees/FEAT-20261206-markdown-toolbar` |
| 验收实例 | 本机独立 API 与测试笔记库，供 Web 客户端验收 |

## 用户原始需求

> 你看看如何给当前的markdown添加主题。ui参考思维导图。同一个主题支持白天与黑夜模式。你先设计一下写一下文档
>
> ui除了主题可以加一些markdown相关的快捷按钮
>
> 可以开始做吧

设计稿见 [Markdown 主题设计](../Markdown主题设计.md)。用户确认后开始实现主题选择和 Markdown 快捷按钮。

## 目标与范围

### 目标

- 在 Markdown 笔记中提供沿用思维导图风格的主题入口和主题选择器。
- 让简洁、纸张、开发者三款主题各自跟随 WeNote 当前生效的浅色或深色外观。
- 在分屏源码与可视化编辑入口提供统一的 Markdown 快捷工具栏，保留当前格式操作并补齐常用标题、列表、插入操作。
- 保留草稿、光标、选区、撤销历史、查找位置、分屏比例和已有插件偏好行为。

### 范围

- 共享 Markdown 偏好中的主题选择、默认值、旧值归一化和账号偏好同步。
- 正文容器、阅读预览、Crepe 和 CodeMirror、设置样稿、回收站预览的主题属性传递。
- Markdown 编辑工具栏及更多菜单，接入已有 `formatSelection`、附件插入和可视化编辑写入回调。
- 桌面和手机布局，键盘焦点、Escape、触摸尺寸、主题抽屉或面板。
- 现有浅深色主题变量、代码高亮和 Mermaid 的回归测试，以及浏览器入口验收。

### 明确排除

- 不修改 Markdown 文件格式、front matter、服务端版本协议或正文保存接口。
- 不把主题写入单篇 Markdown 文件，不改变分享访客的主题协议。
- 暂不加入下划线、荧光笔、主题自定义编辑器。
- 不重写 Milkdown/CodeMirror 编辑器，优先复用现有编辑命令和插入回调。

## 验收条件

- [x] Markdown 偏好默认为 `clean`，能选择三款主题，已保存的合法标识直接生效，缺失或未知值回到默认主题。
- [x] 正文预览、分屏两侧、源码栏、可视化编辑和设置样稿都使用当前主题，主题选择不会固定为 `clean`。
- [x] 每款主题在浅色和深色外观下都切换到对应配色，切换系统外观或定时外观时已打开正文、卡片、代码块和 Mermaid 同步更新。
- [x] 编辑工具栏在分屏源码和可视化编辑可到达。加粗、斜体、删除线、标题、引用、无序列表、有序列表、任务列表、链接、图片、行内代码、代码块和表格的入口有清晰名称或菜单项。
- [x] 选区操作保留选区语义并支持撤销。图片、链接等异步操作写回打开时的原笔记和原选区，取消不改变正文。
- [x] 390 px 窄屏保留常用按钮，其他按钮进入「更多」，按钮触控区至少 48 × 48 CSS 像素，主题和更多菜单可以依次用 Escape 或系统返回关闭。
- [x] 主题试用作用于当前视图，取消或关闭回到已应用主题，应用后保存偏好且不产生正文版本或 dirty 状态。
- [x] Web 和安装版构建通过，既有 Markdown 格式、可视化编辑、查找、昼夜外观和插件偏好回归通过。

## 兼容性与升级计划

| 项目 | 内容 |
| --- | --- |
| 上一个正式发布版本 | v1.5.0，对应当前 `main` 基线 |
| 服务器数据兼容性范围 | 不改变服务器数据、版本内容或同步协议。仅复用现有 Markdown 插件偏好接口。 |
| 兼容性结论 | 旧客户端可继续读取旧偏好和 Markdown 原文。旧偏好缺少 `theme` 时使用 `clean`。 |
| 最低支持客户端版本 | 沿用 v1.5.0 的客户端下限 |
| 低版本客户端升级提示 | 无需新增提示。新客户端只在已有插件设置中读取可选 `theme`。 |
| 升级方案 | 无需数据迁移 |
| 升级步骤和执行入口 | 先发布兼容旧插件设置的客户端，再由用户选择主题并写入已有插件设置。 |
| 完成标志和验证命令 | `npm.cmd run build --prefix apps/web` 退出 0，偏好归一化、主题显示和格式往返测试通过。 |
| 备份、失败处理和回滚路径 | 主题偏好写入失败保留本地选择并提示重试。回滚客户端即可继续使用旧的 `clean` 固定样式，原 Markdown 文件不变。 |
| release 说明 | 发布说明列出 Markdown 主题和快捷工具栏，说明主题属于个人偏好。 |

## 需求变更记录

2026-12-06，用户确认开始实现，并补充 Markdown 快捷按钮需求。设计稿中的三款昼夜主题、主题选择器和统一工具栏进入本任务范围。

2026-12-07，用户补充三种 Markdown 模式的 UI 说明。设计稿新增标题栏与工具栏的共用边界，并分别描述分屏编辑的双栏源码与预览、可视化编辑的单栏正文画布、整篇预览的阅读正文，以及代码块内部「预览」和标题栏「预览」的层级关系。该补充只完善需求文档，具体实现沿用现有模式入口和组件边界。

## 实现计划

1. 先补偏好归一化和工具栏/主题入口的失败测试。
2. 实现主题属性传递和三款主题选择，接入当前外观及设置样稿。
3. 实现共享 Markdown 快捷工具栏、更多菜单、链接/图片/代码块/表格插入和窄屏布局。
4. 构建 Web 与桌面前端，运行聚焦和回归测试，完成浏览器自审和任务分支交付。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| 12-06 | `node --test apps/web/tests/markdown-toolbar.test.mjs` | 1 | 主题定义模块尚未实现。 |
| 12-06 | 同上，新增跨行标题用例 | 1 | H3 被追加到原 H2 和 H5 的前面。 |
| 12-06 | `node apps/web/tests/markdown-toolbar.mjs` | 1 | 可视化选中两段插入代码块生成了两个围栏。 |
| 12-06 | `node apps/web/tests/phase4.mjs`、`phase2.mjs` | 1 | 工具栏遮住了模式菜单，文件选择器直接选文件时缺少插入书签。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| 12-06 | `node --test apps/web/tests/markdown-toolbar.test.mjs apps/web/tests/native-editors.test.mjs apps/web/tests/appearance.test.mjs apps/web/tests/note-find.test.mjs` | 0 | 9 项通过，覆盖主题标识、所有工具分组、标题转换、旧模式、跟随系统和定时外观。 |
| 12-06 | `npm.cmd run build --prefix apps/web`、`npm.cmd run build:desktop --prefix apps/web` | 0 | 两种入口完成 TypeScript 检查和 Vite 生产构建。 |
| 12-06 | `node apps/web/tests/markdown-toolbar.mjs` | 0 | 在本机 Chrome 核对六组卡片配色、编辑中试用和取消、多段任务与代码块、链接、表格、一步撤销、原文字节、账号偏好与同步失败重试、390 px 抽屉和 48 px 操作区。 |
| 12-06 | 以 `WENOTE_TEST_ORIGIN=http://127.0.0.1:17406` 运行 `apps/web/tests/` 下的 `theme.mjs`、`phase2.mjs`、`phase4.mjs`、`native-editors.mjs`、`note-find.mjs` | 0 | 覆盖外观、上传恢复、插件偏好、受保护正文和查找。 |
| 12-06 | `node apps/web/tests/desktop-close.mjs`、`node apps/web/tests/desktop-storage.mjs` | 0 | 安装端构建在模拟原生桥中验证保存、离线、重开和库切换。 |

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 需要时完成协议、端到端或构建验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 修复模式菜单层级、异步图片书签、可视化多段代码块和深浅色代码区。更新旧用例，使可视化编辑也能插图。 | 见上方单测、构建和浏览器记录 | `codex/feature-markdown-toolbar-20261206` · `f748ad1` | 登录本机示例库，打开《阅读索引.md》。 |

### 验收环境账号

| 角色 | 完整登录地址 | 验收账号（邮箱） | 验证结果 |
| --- | --- | --- | --- |
| 普通用户 | <http://127.0.0.1:17406/> | `markdown-preview@example.invalid` | Chrome 登录成功，能打开示例笔记。 |

## 独立服务端

| 项目 | 内容 |
| --- | --- |
| 启动命令 | 从 `dist/local/markdown-qa/` 运行 `../wenote-api.exe -addr 127.0.0.1:17406 -public-url http://127.0.0.1:17406 -web-dir ../../../apps/web/dist`。服务从此任务树的 `services/api` 构建。 |
| 原地址和端口 | `http://127.0.0.1:17406`，验收期间健康检查返回 200，归档时已确认端口释放。 |
| 原 PID | `9520`，已核对可执行文件路径并停止该实例。 |
| 归档日志 | `dist/acceptance/FEAT-20261206-markdown-toolbar-f748ad1/markdown-qa/server.log`、`stdout.log` |
| 归档数据 | `dist/acceptance/FEAT-20261206-markdown-toolbar-f748ad1/markdown-qa/data/`，SQLite 完整性快速检查返回 `ok`。 |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | `npm.cmd run build --prefix apps/web`，`npm.cmd run build:desktop --prefix apps/web` |
| 验收时的打开方式 | 使用上表账号登录本机实例并打开《阅读索引.md》。 |
| 归档产物 | 在 `dist/acceptance/FEAT-20261206-markdown-toolbar-f748ad1/` 下，`web/` 保存 Web 构建，`client/` 保存安装版共用前端。[桌面浅色](../../dist/acceptance/FEAT-20261206-markdown-toolbar-f748ad1/markdown-qa/desktop-light.png) · [手机深色](../../dist/acceptance/FEAT-20261206-markdown-toolbar-f748ad1/markdown-qa/mobile-dark.png) |
| 使用的服务端地址 | <http://127.0.0.1:17406/> |
| 已验证功能 | 在桌面正文点「主题 → 纸张」，加粗选区并取消试色，切换浅深外观。手机从「更多」查看插入类命令。试用、应用和撤销可独立操作。手机验证环境为 Chrome 的 390 px 视口，Android、iOS 真机输入法与系统返回待设备试用。 |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| 2026-12-06 | `PLANNED` | 已从 `dbc0d09` 创建任务 worktree 并登记需求 | 按 TDD 补失败测试 |
| 2026-12-06 | `IN_PROGRESS` | 完成目录及主题元数据的红绿测试 | 接入两个编辑器并在浏览器验证 |
| 2026-12-06 | `DELIVERED` | 受测实现 `f748ad1` 已提交，独立实例和示例库可访问 | 用户在任务分支验收 |
| 2026-12-06 | `ACCEPTED` | 用户确认 Markdown 主题和快捷工具栏验收通过 | 快进合入本地 `main` |
| 2026-12-06 | `MERGED` | 本地 `main` 已快进至验收提交 `bd05c44`，合并后回归通过，验收环境已清理。 | 归档完成 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| 2026-12-06 | 通过 | 用户确认「好，验收完毕。提交吧」 | 已验收实现 `f748ad1`，交付记录 `f91373d`。 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `f91373d`，包含受测实现 `f748ad1` |
| 合并后验证 | 在 `main` 确认 `f748ad1` 为祖先提交。9 项聚焦单测、TypeScript 类型检查和 `apps/web/tests/markdown-toolbar.mjs` 浏览器回归均通过。 |
| 产物保全 | 逐文件核对两端构建与本机验收实例的 SHA-256。原设计草稿和示意图保存在归档的 `draft/` 目录。 |
| worktree 清理时间 | 2026-12-06 12:14（北京时间） |
| 分支清理时间 | 2026-12-06 12:14（北京时间） |
