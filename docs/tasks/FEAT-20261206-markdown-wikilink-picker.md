# Markdown 双链文件选择提示

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FEAT-20261206-markdown-wikilink-picker` |
| 类型 | `feature` |
| 登记日期 | `2026-12-06` |
| 影响端 | `web` / `desktop` / `android` / `iOS` |
| 状态 | `MERGED`，已验收并合入本地 `main` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `281df9d3c9d267c30c0c692ae4ea994fe104b345` |
| 任务分支 | `codex/feature-markdown-wikilink-picker-20261206` |
| worktree | `/Users/weifei/code/we-note/.worktrees/markdown-wikilink-picker` |
| 需要独立服务端 | 否，浏览器验收如需真实页面使用任务 worktree 的本地实例 |

## 用户原始需求

> 更新代码，看一下markdown笔记是否可以我按下[[的时候选择文件，可以参考obsidian的双链笔记提示。

## 目标与范围

### 目标

- 在 Markdown 源码编辑器和可视化编辑器输入 `[[` 后打开文件提示列表。
- 根据 `[[` 后的查询文字过滤当前笔记库文件，并支持键盘和鼠标选择。
- 选择后写入可被现有解析、跳转和反向链接索引识别的 Wiki Link。

### 范围

- 复用当前 CodeMirror 6 源码编辑器、Milkdown/Crepe 可视化编辑器和当前笔记库已经加载的文件路径。
- 在分屏源码栏、源码编辑以及可视化编辑入口提供相同提示能力。
- 支持文件路径查询、文件名查询和中文文本，保留当前笔记相对路径解析规则。
- 补充自动化测试、Web 与桌面前端构建和真实页面验收记录。

### 明确排除

- 不改服务端文件列表、引用索引、Wiki Link 解析协议或已有保存格式。
- 不新增独立的链接数据库或设置项。
- 阅读模式继续保持只读。

## 验收条件

- [x] Markdown 源码编辑器和可视化编辑器输入 `[[` 后展示当前笔记库可用文件，列表可按路径或文件名过滤。
- [x] 上下键、Enter、Tab、Esc 和鼠标选择行为符合编辑器提示交互，选择后光标位于 Wiki Link 末尾。
- [x] 选择 Markdown、思维导图和普通文件后分别写入正确的 `[[路径]]`，现有预览、跳转和本文链接继续识别。
- [x] 未完成双链、代码块、行内代码或普通文本输入不会误改正文，空文件列表和无匹配查询可以继续输入。
- [x] 现有 Markdown 单元测试、受影响浏览器验收和 Web/桌面前端构建通过。
- [x] 按仓库构建说明使用 GitHub Actions 完成桌面端矩阵和 Android 模拟器验收，验证 x86_64 APK 安装和启动。
- [x] 桌面客户端从本地笔记库提供候选。Android 模拟器在已安装 APK 的分屏和可视化编辑器分别输入 `[[`、触摸选中文件，保存后重新打开并跳转。

## 兼容性与升级计划

| 项目 | 内容 |
| --- | --- |
| 上一个正式发布版本 | `v1.5.0`，基线提交 `281df9d` |
| 服务器数据兼容性范围 | 继续读取和保存既有 Markdown、Wiki Link、文件路径及反向链接索引数据 |
| 兼容性结论 | 无服务端接口、数据格式和持久化结构变化，既有正文可直接继续编辑 |
| 最低支持客户端版本 | `1.5.0` |
| 低版本客户端升级提示 | 不需要协议升级。旧客户端继续按原文本编辑行为工作，新客户端仅增加提示能力 |
| 升级方案 | 无需数据迁移 |
| 升级步骤和执行入口 | 发布网页和客户端前端构建产物，打开已有 Markdown 笔记后直接输入 `[[` 验证 |
| 完成标志和验证命令 | `npm run build --prefix apps/web`、相关 `node --test`、浏览器双链提示验收通过 |
| 备份、失败处理和回滚路径 | 保留原 Markdown 内容和版本历史。若提示异常，回滚本任务提交即可，正文格式无需恢复 |
| release 说明 | 记录 Markdown Wiki Link 文件提示入口和支持的客户端范围 |

## 需求变更记录

- `2026-12-06` 登记用户提出的 Markdown 双链文件选择提示需求。
- `2026-12-06` 根据默认编辑入口补充 Milkdown/Crepe 可视化编辑器的同等提示和键盘选择能力。
- `2026-12-07` 用户要求确认移动端和桌面端，改按仓库构建说明使用 GitHub Actions 和 Android 模拟器验收。
- `2026-12-07` Android 模拟器已通过登录、标题检查、笔记库切换、文件隔离、冷启动和同步检查，长按操作菜单在 GitHub 模拟器中等待「复制」超时，补充完整触摸时序后重跑。
- `2026-12-07` 重跑确认 Android 长按进入批量选择模式，旧测试错误地等待长按后的复制菜单，改用当前行操作入口验收复制流程。
- `2026-12-07` 桌面矩阵 `47729287354` 通过。检查用例发现原生客户端入口缺少补全文件列表，既有矩阵和 Android 模拟器流程都没有直接在该入口选择双链。Android 运行 `47729371956` 的图片保存断言也在后台同步产生冲突后超时。

## 实现计划

1. 提取 Wiki Link 补全的查询、过滤和插入规则，先补失败单元测试。
2. 在 CodeMirror Markdown 源码编辑器和 Milkdown/Crepe 可视化编辑器接入补全交互，将笔记库文件路径从页面入口传入。
3. 补充浏览器验收覆盖源码栏和可视化编辑器的键盘、鼠标及多种文件类型，运行回归测试与前端构建。
4. 按仓库 GitHub Actions 入口完成桌面端矩阵、Android APK 构建和 Android 模拟器验收。
5. 自审完整差异，在任务分支提交并交付验收。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| `2026-12-06` | `node --test apps/web/tests/wikilink-completion.test.mjs` | 1 | 补全模块尚未创建，测试按 TDD 预期失败。 |
| `2026-12-06` | `node apps/web/tests/native-editors.mjs` | 1 | 可视化编辑器回归断言先于 Milkdown 菜单实现，等待文件候选超时。 |
| `2026-12-07` | `node apps/web/tests/desktop-close.mjs` | 1 | 已有桌面前端打开本地 Markdown 后输入 `[[`，等待 `map.mind.json` 候选超时。 |
| `2026-12-07` | `node --test apps/web/tests/wikilink-completion.test.mjs` | 1 | 客户端目录标记 `资料/` 出现在文件候选中。 |
| `2026-12-07` | GitHub Actions `47732376906`，`desktop-close.mjs` | 1 | Ubuntu 客户端显示候选后快速输入 `map` 并点选，实际仍是 `[[map`。改为在同一编辑事务更新过滤结果及替换范围。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| `2026-12-06` | 在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*test.mjs` | 0 | 56 项通过，包含 Wiki Link 单元测试、原有 Web 测试和真实页面验收。 |
| `2026-12-06` | `node apps/web/tests/native-editors.mjs` | 0 | 源码栏和可视化编辑器均能按查询选择文件、插入完整 Wiki Link 并保存。 |
| `2026-12-06` | `npm run build --prefix apps/web` | 0 | TypeScript 检查和 Web 生产构建通过。 |
| `2026-12-06` | `npm run build:desktop --prefix apps/web` | 0 | TypeScript 检查和桌面模式前端构建通过。 |
| `2026-12-07` | `python3 apps/web/tests/android-assistant-header.test.py` | 0 | Android UIAutomator 读取重试逻辑回归测试通过。 |

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 完成端到端和 Web/桌面构建验收
- [x] 完成 GitHub Actions 的 Android 模拟器端到端验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 复核 CodeMirror 与 Milkdown 两个编辑入口的候选过滤、插入范围、代码区域抑制和暗色菜单样式。发现可视化入口默认使用 Crepe，已补充 ProseMirror 菜单和浏览器回归。 | 上述完整 Web 测试 56 项通过，Web 与桌面构建通过，`git diff --check` 通过。 | `d72f599` | 任务 worktree 的 Web 构建和 `node apps/web/tests/native-editors.mjs` |
| 客户端交互验收 | 客户端接入当前笔记库的文件列表并排除文件夹。CodeMirror 在输入时同步更新候选和替换范围，快速点选可立即插入完整链接。 | 双链单元测试 5 项通过。三平台桌面构建和浏览器回归通过。Android API 35 x86_64 模拟器安装 APK 后，在分屏与可视化编辑器触屏选文件，保存、重开及跳转均通过。 | `2989fa8` | 下方 GitHub Actions 验收记录和安装包 |

### 验收环境账号

本任务不要求登录账号随代码交付。若启动真实服务进行浏览器验收，交付消息提供本轮临时验收账号。

| 角色 | 完整登录地址 | 验收账号（邮箱） | 验证结果 |
| --- | --- | --- | --- |
| 普通用户 | 待填写 | 待填写 | 待填写 |

## 独立服务端

| 项目 | 内容 |
| --- | --- |
| 启动命令 | 不适用，任务不改服务端 |
| 地址和端口 | 不适用 |
| PID | 不适用 |
| 日志 | 不适用 |
| 数据目录 | 不适用 |
| 停止命令 | 不适用 |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | `npm run build --prefix apps/web`；`npm run build:desktop --prefix apps/web`；GitHub Actions `Desktop and web acceptance`、`Android 测试包`、`Android acceptance` |
| 启动或安装命令 | `node apps/web/tests/native-editors.mjs` 会启动任务 worktree 的本地 API 和 Chrome 验收页面 |
| 测试包 | `WeNote-android-arm64-v8a-debug` 和 `WeNote-android-x86_64-debug`，下载后解压 APK 并安装。[Android 测试包](https://github.com/invokerw/we-note/actions/runs/47733679955) |
| iOS 模拟器 | ARM64 模拟器包构建、架构和签名校验通过。此次 iOS 验证范围为构建及打包。[iOS 模拟器测试包](https://github.com/invokerw/we-note/actions/runs/47733679781) |
| 使用的服务端地址 | 浏览器测试动态分配 `127.0.0.1` 端口，数据目录为测试临时目录 |
| 已验证功能 | 源码栏和可视化编辑器的 Wiki Link 文件提示、过滤、键盘选择、鼠标选择、插入、保存和原有 Markdown 编辑流程 |
| CI 验收记录 | 受测提交 `2989fa8`。Windows、macOS 和 Ubuntu 的客户端构建及浏览器回归通过。安卓已安装 APK 的完整端到端验收通过。[桌面矩阵](https://github.com/invokerw/we-note/actions/runs/47733564847) · [Android 模拟器](https://github.com/invokerw/we-note/actions/runs/47733680298) |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| `2026-12-06` | `PLANNED` | 已在任务 worktree 登记用户需求、基线和验收条件 | 开始实现 |
| `2026-12-06` | `IN_PROGRESS` | 用户已要求更新代码，开始按 TDD 实现 | 完成测试、自审并交付任务分支 |
| `2026-12-06` | `DELIVERED` | 源码栏和可视化编辑器均已实现，完整测试和构建通过，等待用户验收 | 保留任务分支和 worktree，按反馈继续修改 |
| `2026-12-07` | `IN_PROGRESS` | GitHub Actions 桌面端矩阵和 Android APK 构建通过，Android 模拟器验收在 `android-assistant-header.py` 的 UIAutomator 读取阶段失败 | 修复 UI 检查等待逻辑并重新触发 Android acceptance |
| `2026-12-07` | `IN_PROGRESS` | Android UIAutomator 检查已通过，长按操作菜单在 `android.mjs` 等待「复制」时超时 | 修复模拟器长按触摸时序并重新触发 Android acceptance |
| `2026-12-07` | `IN_PROGRESS` | Android 长按按当前交互进入批量选择模式，旧测试无法打开复制菜单 | 更新 Android 验收入口并重新触发 Android acceptance |
| `2026-12-07` | `DELIVERED` | `2989fa8` 的 GitHub 桌面三平台矩阵及 Android 模拟器验收通过，Android 和 iOS 模拟器测试包已上传 | 保留原任务分支与 worktree，等待用户验收 |
| `2026-12-07` | `ACCEPTED` | 用户确认「验收完毕」，交付提交为 `0ee5c2e` | 合入本地 `main` 并核对受测代码 |
| `2026-12-07` | `MERGED` | 本地 `main` 已快进至 `597e5b2`，已核对受测代码并清理任务工作树和本地分支 | 已归档 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| `2026-12-07` | 通过 | 验收完毕 | 接受任务分支交付提交 `0ee5c2e`，其功能代码已在 `2989fa8` 通过 GitHub Actions 验证 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `0ee5c2e`，对应受测提交 `2989fa8` |
| 合并后验证 | `git merge-base --is-ancestor 0ee5c2e main` 通过。对比 `2989fa8` 与 `main`，差异仅涉及任务记录和开发账本。`git diff --check 281df9d..main` 通过。 |
| worktree 清理时间 | `2026-12-07`，已移除 `.worktrees/markdown-wikilink-picker` |
| 分支清理时间 | `2026-12-07`，已删除本地分支 `codex/feature-markdown-wikilink-picker-20261206` |
