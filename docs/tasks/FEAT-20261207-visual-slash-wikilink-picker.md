# 可视化编辑器 `/` 菜单插入 Wiki Link

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FEAT-20261207-visual-slash-wikilink-picker` |
| 类型 | `feature` |
| 登记日期 | `2026-12-07` |
| 影响端 | `web` / `desktop` / `android` / `iOS` |
| 状态 | `MERGED`，已合入本地 `main` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `1cff3766d2e5e74ad389ef47624f11f46c30822d` |
| 任务分支 | `codex/feature-visual-slash-wikilink-20261207` |
| worktree | `/Users/weifei/.codex/worktrees/feature-visual-slash-wikilink-20261207/we-note` |
| 需要独立服务端 | 否，浏览器验收使用任务 worktree 的本地 API 实例 |

## 用户原始需求

> Markdown 输入 `[[` 选择文件的功能,是否可以在可视化编辑的 / 菜单中添加这个功能

## 目标与范围

### 目标

- 在 Markdown 可视化编辑器的 `/` 菜单中提供“笔记链接”入口。
- 从当前笔记库文件中选择目标文件，并在编辑器中插入 `[[路径]]`。
- 复用已经实现的 Wiki Link 文件过滤、候选排序、键盘和鼠标选择以及插入规则。

### 范围

- 使用现有 Milkdown/Crepe 可视化编辑器和当前笔记库文件路径。
- 普通文本段落输入 `/` 后，在 Crepe 的 `/` 菜单中显示“笔记链接”。
- 选择菜单项后打开既有 Wiki Link 文件候选列表，支持路径或文件名过滤。
- 保留当前 Wiki Link 的保存格式、预览、跳转和反向链接索引行为。
- 补充单元测试、真实浏览器验收和 Web/桌面前端构建验证。

### 明确排除

- 不修改服务端文件列表、引用索引、Wiki Link 协议或既有 Markdown 保存格式。
- 不改变源码编辑器输入 `[[` 的现有补全行为。
- 不在阅读模式、代码块或行内代码中插入 Wiki Link。

## 验收条件

- [x] 可视化编辑器普通文本段落输入 `/` 后显示现有 `/` 菜单，并包含“笔记链接”入口。
- [x] 选择入口后打开现有文件候选列表，可按路径或文件名过滤，选择文件后写入完整 `[[路径]]`，编辑焦点回到链接末尾。
- [x] `/` 菜单和文件选择列表复用 Crepe 与既有 Wiki Link 选择交互，支持上下键、Enter、Tab、Esc 及鼠标操作。
- [x] 代码块、行内代码、只读预览、无文件和无匹配查询不会误改正文，已有 `[[` 输入补全继续工作。
- [x] Wiki Link 插入后的预览、跳转、本文链接和保存重开继续识别，Markdown 文件、思维导图文件和普通文件路径保持现有行为。
- [x] 相关单元测试、真实浏览器验收、Web 构建和桌面前端构建通过。

## 兼容性与升级计划

| 项目 | 内容 |
| --- | --- |
| 上一个正式发布版本 | `v1.5.0`，基线提交 `281df9d` |
| 服务器数据兼容性范围 | 继续读取和保存既有 Markdown、Wiki Link、文件路径及反向链接索引数据 |
| 兼容性结论 | 无服务端接口、数据格式和持久化结构变化，既有正文可直接继续编辑 |
| 最低支持客户端版本 | `1.5.0` |
| 低版本客户端升级提示 | 不需要协议升级。旧客户端继续按原文本编辑行为工作，新客户端增加 `/` 菜单入口 |
| 升级方案 | 无需数据迁移 |
| 升级步骤和执行入口 | 发布网页和客户端前端构建产物，打开已有 Markdown 笔记后在可视化编辑器输入 `/` 并插入 Wiki Link |
| 完成标志和验证命令 | 相关 `node --test`、真实浏览器验收、`npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 通过 |
| 备份、失败处理和回滚路径 | 保留原 Markdown 内容和版本历史。若入口异常，回滚本任务提交即可，正文格式无需恢复 |
| release 说明 | 记录可视化编辑器 `/` 菜单的 Wiki Link 文件选择入口和支持的客户端范围 |

## 需求变更记录

- `2026-12-07` 登记用户提出的可视化编辑器 `/` 菜单增加 Wiki Link 文件选择入口需求。
- `2026-12-07` 确认入口命名为“笔记链接”，选择后复用既有 Wiki Link 候选浮层。
- `2026-12-07` 增加无文件或无匹配候选时的保护，避免 `/` 菜单操作误改正文。

## 实现计划

1. 确认当前 Crepe 版本的 `/` 菜单扩展点、菜单生命周期和键盘行为，先补最小失败测试。
2. 复用 Wiki Link 文件候选和插入逻辑，在 Crepe `/` 菜单接入“笔记链接”入口。
3. 补充浏览器验收覆盖 `/` 菜单入口、过滤、选择、保存和已有 `[[` 补全回归。
4. 运行受影响测试、Web/桌面构建和 `git diff --check`，自审完整差异后提交任务分支。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| `2026-12-07` | `node --test apps/web/tests/wikilink-completion.test.mjs` | `1` | 先加入 `/` 查询测试，补全模块尚未导出 `slashWikiLinkContext`，测试按 TDD 预期失败。 |
| `2026-12-07` | `node apps/web/tests/native-editors.mjs` | `1` | 首轮浏览器验收发现选择后生成了 `/[[笔记.md]]`，插入范围仍包含 slash 字符。修正替换起点并重跑。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| `2026-12-07` | `node --test apps/web/tests/wikilink-completion.test.mjs` | `0` | 6 项 Wiki Link 单元测试通过，包含 `/` 查询上下文、路径和文件名过滤。 |
| `2026-12-07` | 在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*test.mjs` | `0` | 58 项 Web 测试通过，包含既有 Markdown 编辑器、Wiki Link 和原生桥接回归。 |
| `2026-12-07` | `node apps/web/tests/native-editors.mjs` | `0` | Chrome 真实页面验收通过，包含可视化编辑器 `/` 菜单、文件过滤、选择和保存。 |
| `2026-12-07` | `npm run build --prefix apps/web` | `0` | TypeScript 检查和 Web 生产构建通过。保留仓库已有依赖指令和大分块提示。 |
| `2026-12-07` | `npm run build:desktop --prefix apps/web` | `0` | TypeScript 检查和桌面模式前端构建通过。 |
| `2026-12-07` | `git diff --check` | `0` | 最终代码和任务文档没有空白错误。 |
| `2026-12-07` | 在 `services/api` 执行 `go build -mod=readonly -o /Users/weifei/.codex/worktrees/feature-visual-slash-wikilink-20261207/we-note/dist/local/wenote-api ./cmd/wenote-api` | `0` | 浏览器验收使用的任务 worktree API 二进制构建通过。 |

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 完成浏览器端到端和 Web/桌面构建验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 复核 Crepe `/` 菜单扩展、ProseMirror 插入范围、已有 Wiki Link 候选浮层和当前笔记库路径传递。修正 slash 替换起点，补充无候选保护，调整浏览器断言到新建段落并确认保存结果。 | Wiki Link 单元测试 6 项、Web 全量测试 58 项、Chrome 原生编辑器验收、Web/桌面构建和 `git diff --check` 均通过。 | `codex/feature-visual-slash-wikilink-20261207`，提交 `d8b789d` | `/` → “笔记链接” → 文件候选列表 |

### 验收环境账号

本任务不要求登录账号随代码交付。真实浏览器验收使用测试脚本创建的临时本地数据。

| 角色 | 完整登录地址 | 验收账号（邮箱） | 验证结果 |
| --- | --- | --- | --- |
| 普通用户 | 不适用 | 不适用 | 测试脚本本地初始化 |

## 独立服务端

| 项目 | 内容 |
| --- | --- |
| 启动命令 | 不适用，任务不改服务端。浏览器脚本自行构建并启动本地 API 二进制 |
| 地址和端口 | 浏览器脚本动态分配 `127.0.0.1` 端口 |
| PID | 由 `node apps/web/tests/native-editors.mjs` 管理 |
| 日志 | 由测试脚本输出 |
| 数据目录 | 测试脚本创建的临时目录 |
| 停止命令 | 浏览器脚本结束时清理 |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | `npm run build --prefix apps/web`；`npm run build:desktop --prefix apps/web` |
| 启动或安装命令 | `node apps/web/tests/native-editors.mjs` 会启动任务 worktree 的本地 API 和 Chrome 验收页面 |
| 产物路径 | `apps/web/dist`、`apps/client/dist` |
| 使用的服务端地址 | 浏览器测试动态分配 `127.0.0.1` 端口，数据目录为测试临时目录 |
| 已验证功能 | Web 和桌面前端的可视化编辑器 `/` 菜单入口、Wiki Link 文件过滤、文件选择、保存和既有 `[[` 输入补全 |
| 移动端验证范围 | 本轮实际运行了 Web、桌面前端构建和 Chrome 页面验收，Android/iOS 未单独构建或安装验收 |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| `2026-12-07` | `PLANNED` | 已在任务 worktree 登记用户需求、基线和验收条件 | 确认 Crepe `/` 菜单扩展点并按用户要求开始实现 |
| `2026-12-07` | `IN_PROGRESS` | 已确认 Crepe 7.23 提供 `buildMenu`，开始按 TDD 接入 Wiki Link 入口 | 完成测试、自审并提交任务分支 |
| `2026-12-07` | `DELIVERED` | 提交 `d8b789d` 已通过 Wiki Link 单元测试、Web 全量测试、Chrome 页面验收和 Web/桌面构建 | 等待用户验收 |
| `2026-12-07` | `ACCEPTED` | 用户确认“验收完毕” | 合入本地 `main`，完成合并验证后清理任务 worktree 和分支 |
| `2026-12-07` | `MERGED` | 本地 `main` 已快进至 `ff3a868`。合并后 Wiki Link 单元测试 6 项和完整差异检查通过 | 已清理任务 worktree 和分支 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| `2026-12-07` | 通过 | 用户确认“验收完毕” | 合入本地 `main` 并完成清理 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `c49eefe`，验收记录提交 `ff3a868` |
| 合并后验证 | `main` 快进至 `ff3a868`。`node --test apps/web/tests/wikilink-completion.test.mjs` 6 项通过，`git diff --check 1cff3766d2e5e74ad389ef47624f11f46c30822d..HEAD` 通过 |
| worktree 清理时间 | `2026-12-07`，已移除 `/Users/weifei/.codex/worktrees/feature-visual-slash-wikilink-20261207/we-note` |
| 分支清理时间 | `2026-12-07`，已删除 `codex/feature-visual-slash-wikilink-20261207` |
