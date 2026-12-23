# FEAT-20261222-note-tags · 笔记标签

| 字段 | 内容 |
| --- | --- |
| 类型与日期 | feature · 2026-12-22 |
| 影响端 | server / web / desktop / Android / iOS |
| 状态 | `MERGED` |
| 验收方式 | 任务分支验收通过，独立服务已停止 |
| 基线 | main · `23ec5c5be3267331a2899dd620d7b02e8a236829` |
| 任务分支 | `codex/feature-note-tags-20261222` |
| worktree | `.worktrees/FEAT-20261222-note-tags` |

## 用户原始需求

> 设计一下标签相关的功能，参考 obsidian。 可以使用 #tag 在文章中使用标签。可以搜索标签查看标签。你看看只能实现合适。细化一下设计文档。只写文档不改代码
>
> review一下看看哪里有问题
>
> 多标签搜索存在兼容性风险 不用考虑旧的服务端
>
> 开始做吧
>
> 标签不需要支持这种二级的 `#项目/官网`。还有就是可视化编辑中的标签没有高亮
>
> 现在这个tag的高亮有点丑。能否优化下美观一点。
>
> 注意标签需要适配Markdown的各个主题吧。
>
> 验收完毕 先合并吧
>
> 主题适配还是在这个分支是吗。那就继续干吧。干完等我验收

## 范围、变更与验收条件

2026-12-22 从设计讨论转入实现。初版基于原工作区《笔记标签设计》草案（`f41ba5aba1c9c9856c9dc786c8b8c528e1a34ce6`）。第二轮按验收反馈同步修订该草案（`ca9068b5ef76d6f3c7a564c76c85bf3d4c3b4311`），仍单独待验收。Web 直接使用新版接口，安装版在窗口内按可读文件建立索引。仅覆盖普通库 Markdown，排除跨库搜索、批量改名与合并、别名、配色、独立属性编辑器和分享页来源库导航。

- [x] 前后端共用样例，支持单层标签、中文标点、YAML、NFC 和大小写归并，排除代码、公式、转义、链接、HTML、纯数字及非法路径。保存格式化保护原文。
- [x] Markdown 和 Vditor 编辑、分屏、预览及笔记信息支持相应的补全与点击。普通编辑和撤销不受影响，草稿和已保存数据分开。
- [x] 加星下进入平铺标签列表，支持排序、过滤、返回和按不同笔记计数。四篇样例中 `#项目` 得 A/B/C，`#官网 #待办` 正反顺序均仅 C，`#项目 #待办 预算` 仅 A。目录、加星、转义和未完成条件正确。
- [x] 服务端生命周期与阅读权限过滤、安装版变更增量读取、查询历史过滤、失败重试和移动返回均已测试。
- [ ] 在原生安装环境进一步验证跨端同步、弱网下切库和重新上锁时的迟到响应。
- [x] 验证旧索引重建、现有精确搜索与双链回归，提供独立服务和客户端验收入口。

### 2026-12-22 验收反馈

首轮把 `#项目/官网` 识别为层级标签，用户要求取消。打开已有标签的笔记切换到可视化编辑，当前标签显示为普通文本。新要求覆盖首轮的层级设计，下文首轮记录仅作历史依据。

- [x] 正文与 YAML 只接受单层标签，含斜杠的整个词保留为文字，不计入任何标签。搜索含斜杠的文字走普通搜索，补全、列表、阅读和笔记信息均遵循同一规则。
- [x] 服务端重建旧规则索引，安装版和服务端均精确匹配，不派生父标签。保留多标签交集、文字条件和笔记去重。
- [x] Markdown 与 Vditor 的可视化编辑能高亮已有和新输入的有效标签，切换模式、撤销、保存及重开后正确。代码、转义、链接、非法词不得染色，保存内容不混入显示标记。

### 第三轮验收反馈 · 正文标签外观

打开「工作/周会.md」，几个标签紧挨着，原本的蓝色矩形贴住字形，容易看成连续选中的文字。本次只改标签呈现，单层语法、索引、搜索和保存格式不变。

- [x] 两款可视化编辑器使用浅色圆角底，弱化井号，以柔和的主题色突出名称。相邻标签边界清楚，不遮挡文字、光标或查找结果。
- [x] 阅读模式与笔记信息中的标签有圆角、合适的内边距和可感知的悬停与键盘焦点。保持原有点击、补全、逐字编辑、撤销和复制行为。
- [x] 在浅色、深色及手机宽度检查中英文混排、连续标签与换行。复测编辑与模式切换，重建 Web 及安装版共享界面，保留原验收入口。

### 第四轮验收反馈 · Markdown 主题

2026-12-23 用户确认在原分支继续主题适配，完成后重新验收，暂不合并。打开包含标签的 Markdown，试用「书刊」或「开发者」，对照正文和笔记信息里的同一标签。检查主题切换时独立渲染的标签与可视化编辑的高亮是否同步。本轮只调整显示，保留标签语法、搜索、编辑与保存规则。

- [x] 「简洁」「书刊」「开发者」的浅色与深色模式都使用对应主题色。标签名、井号和浅底在两种编辑器、预览和笔记信息中协调可辨。
- [x] 试用主题即时更新，取消恢复原样，应用后切换模式仍保持。保留悬停、键盘焦点、查找和窄屏显示。手机试用时「应用」按钮应清晰可读。
- [x] 在「正文样式」卡片展示标签示例，核对和正文一致。提高浅色标签井号的对比度，同时检查缺少原生高亮能力时的后备色。
- [x] 复测共享前端并更新原 Web 与 macOS 调试包。标签列表和搜索界面继续使用应用配色。

## 兼容性与升级计划

| 项目 | 方案 |
| --- | --- |
| 上一个正式发布版本 | v1.12.2，当前 main 含 v1.12.1 |
| 数据与客户端 | 保留现有文件、历史、同步协议和最低客户端策略及升级提示。保留原有单标签接口。Web 组合查询只支持配套新版服务端。 |
| 升级 | 先部署服务端再更新 Web。标签规则升级至 3。通过 note_index.metadata 中的解析版本按需重建可读 Markdown 的派生索引，无需改写笔记。 |
| 完成标志 | 服务端测试覆盖旧元数据同版本重建，查询及跨端样例一致。 |
| 回滚 | 升级前备份数据目录，停服回退匹配的程序和网页。可清空 note_index 后重建，必要时恢复备份。 |
| release 说明 | 支持笔记标签、可视化编辑高亮和交集查询。数字和含斜杠的旧标签保留原文，可用文字搜索。 |

## 实现计划

1. 先用共享样例、接口及前端测试复现缺失行为。
2. 实现解析、索引和查询，再接入共享列表、编辑器及离线数据源。
3. 自审完整差异、复测、构建，交付任务分支并等待用户验收。

## 状态变更记录

| 时间 | 状态 | 依据 |
| --- | --- | --- |
| 2026-12-22 | `PLANNED` | 在独立 worktree 登记需求和验收条件 |
| 2026-12-22 | `IN_PROGRESS` | 用户确认开始，进入失败测试 |
| 2026-12-22 | `DELIVERED` | 受测提交 `a9d8cbc`，独立服务与 macOS 包就绪，等待用户验收 |
| 2026-12-22 | `CHANGES_REQUESTED` | 按用户反馈取消层级并修复可视化编辑高亮，沿用任务分支与 18982 实例 |
| 2026-12-22 | `DELIVERED` | 受测提交 `15655e7`，原分支更新 Web 和 macOS 验收包，待复验 |
| 2026-12-22 | `CHANGES_REQUESTED` | 调整标签显示，沿用原分支、样例和服务 |
| 2026-12-22 | `DELIVERED` | 受测提交 `ae3a8db`，Web、macOS 调试包及手机浏览器复验完成，等待验收 |
| 2026-12-23 | `CHANGES_REQUESTED` | 按最新指示保留原任务分支，主题适配后等待验收，尚未合并 |
| 2026-12-23 | `DELIVERED` | 受测提交 `cbc3521`，三套 Markdown 主题明暗适配及手机复验完成，保留原服务等待验收 |
| 2026-12-23 | `ACCEPTED` | 用户确认“验收完毕”，第四次交付的单层标签和 Markdown 主题适配通过验收 |
| 2026-12-23 | `MERGED` | 本地 main 快进到 `fa88649`，合并后复测通过，归档并清理任务环境 |

## 第四轮 TDD 证据

| 阶段 | 命令与结果 |
| --- | --- |
| 红 · 试用 | 原实例已停止，初次探针连接被拒，`GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982` 退出 0。使用临时笔记核对三套样式后，在 apps/web 下运行 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs`，退出 1。试用书刊时正文使用 `#9a5b38`，「本文标签」仍使用应用蓝色 `#5b89fe`，名称、井号与底色均不匹配 |
| 绿 · 主题切换 | `npm run build --prefix apps/web` 和同一标签浏览器脚本均退出 0。两款编辑器分别试用书刊、取消并应用三套样式，在明暗两种外观下比较编辑、预览和本文标签的名称、井号与底色。六种配色均匹配，后续正文变更及保存断言通过 |
| 红 · 可读性与降级 | 同一脚本增加实际底色合成检查后退出 1，浅色简洁的井号在信息面板上对比度仅 2.72。Chrome `node --input-type=module` 临时用例停用 Highlight，模拟 Vditor 未能包裹的文字，试用书刊后仍为蓝色，断言退出 1。样式面板原卡片仅展示标题、正文、引用、链接与代码 |
| 红 · 样式卡片 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 退出 1。选中的主题卡片中标签数为 0，预期 1 |
| 绿 · 可读性与降级 | `npm run build --prefix apps/web`、`WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 和 `node --test --test-concurrency=1 tests/*.test.mjs` 均退出 0。卡片和实际标签同色，六种信息面板配色下井号与名称的对比度均至少 4.5∶1。模拟缺少 Highlight 的浏览器，试用书刊时未包裹的高亮也更新 |
| 红 · 自审引用块 | 自审对照《Markdown 主题设计》的对比度要求。在书刊引用中测得井号对比度 4.34∶1，悬停后 4.07∶1。`node --input-type=module` 临时探针和 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 均退出 1，复现引用底色透过标签后对比度不足 |
| 绿 · 引用与分屏 | 标签底色改用正文纸色与主题强调色混合。`npm run build --prefix apps/web` 和原标签脚本均退出 0，书刊引用悬停达到 4.70∶1，分屏预览也与编辑和本文标签同色 |
| 红 · 手机试用 | Android Chrome 实看试用操作时发现按钮灰字压在蓝底上。添加 360 像素宽度下「书刊」试用、取消和明暗切换检查，`WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 退出 1，深色下「应用」文字对比度为 2.69∶1 |
| 绿 · 手机试用 | 限定工具栏次要文字配色的作用范围，主按钮使用 Ant Design 自带前景色。`npm run build --prefix apps/web` 和同一标签脚本均退出 0，按钮在浅色及深色下分别达到 5.33∶1 和 6.50∶1。取消试用恢复原色 |

## 第四轮实现与自审

- 在 `codex/feature-note-tags-20261222` 复查本轮全部差异。正文与「本文标签」共用试用或已应用的主题。信息面板只复用配色变量，保持原有排版。样式卡片增加静态的 `#论语` 样例，整张卡片仍是一个按钮。标签列表、搜索和其他应用控件沿用应用配色。
- 可视化编辑、高亮、预览与信息面板从正文强调色、文字色和纸色计算标签配色。后备高亮层位于正文之外，仅在缺少原生 Highlight 时跟踪主题属性变化。自审修复了引用块悬停时的低对比度及手机试用按钮的文字颜色。原生编辑器渲染流程、选区、查找优先级与保存逻辑不变。标签回归加入 `tests/e2e/desktop.mjs --browser`。
- 本轮在原工作区同步需求草案 `576db90098caaa3aa16364946b34c789bceb3789`，仍单独待验收。对照 v1.12.2 复查，本轮只改共享前端和测试，不新增迁移、接口或最低客户端版本要求。整体功能仍按上表升级、回滚和发布，未发布新版本。

## 第四轮验证与验收环境

2026-12-23 从任务 worktree `.worktrees/FEAT-20261222-note-tags` 重建。下列验证的最终退出码均为 0。自动化使用独立测试账号，验收账号仅试用主题并取消，保留「周会」原文和设置。

| 范围 | 命令与结果 |
| --- | --- |
| Web | `npm run build --prefix apps/web` 完成类型检查并生成 `apps/web/dist`。apps/web 下 `node --test --test-concurrency=1 tests/*.test.mjs` 通过 112 项。`node --check apps/web/tests/note-tags.mjs`、`node --check tests/e2e/desktop.mjs`、`git diff --check` 通过。Vite 有上游模块指令和大分包警告 |
| 浏览器 | 中断后恢复服务，最终版本的 13 组回归全部通过。apps/web 下 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/<名称>.mjs`，覆盖 note-tags、android-entry、ios-entry、macos-local-test、starred-notes、library-search、phase2、phase4、theme、vditor、markdown-toolbar、note-find、native-editors。原生入口使用模拟接口 |
| Chrome | `node --input-type=module` 核对三套主题明暗六种组合，井号与标签名在常态下最低 5.06∶1，书刊引用悬停 4.70∶1。用验收账号登录，核对周会五处标签、卡片配色和取消恢复。键盘聚焦「本文标签」后有 2px 主题色轮廓。截图保存在 `dist/local/tag-themes-light.png` 和 `dist/local/tag-themes-dark.png` |
| Android | BlueStacks Android 16 启动前 ADB 首次连接退出 20，启动后重连成功。临时 Chrome 脚本初次等到了隐藏的页头，退出 1，改用可见元素后复验通过。视口 360 × 560，五处标签完整显示，书刊、开发者试用与取消正确，明暗两种外观下「应用」均为白字。已关闭临时页面并移除调试转发，保留 `adb -s 127.0.0.1:6610 reverse tcp:18982 tcp:18982` |
| 安装版 | 在 apps/client 按首轮完整的 `npm exec -- tauri build` 命令重建 `apps/client/dist` 和 `target/debug/bundle/macos/WeNote Tags.app`。`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 通过。可用 `open 'target/debug/bundle/macos/WeNote Tags.app'` 连接 `http://127.0.0.1:18982`。本机临时签名，未公证，未手测原生 macOS 窗口。本机未安装 Android NDK，未生成 APK 或 IPA |
| 服务 | `./scripts/local.py stop` 后执行 `GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982`。`./scripts/local.py status` 显示 PID `11386`，`curl -fsS http://127.0.0.1:18982/healthz` 返回 ok。实例数据 `services/api/data`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop` |
| 登录 | [本地登录页](http://localhost:18982/) 已验证普通账号 `tags-preview@example.invalid`，密码仅随交付消息提供。可直接打开[周会](http://localhost:18982/?vault=t03f5vvg&note=file_764c36bd9d991c853547057ddcb8158f) |

1. 刷新周会，在「正文样式」试用书刊、开发者，核对卡片与正文中的标签。取消后应恢复原色，应用后切换编辑或预览仍应保持。
2. 切换应用深浅外观，在「可视化编辑」「所见即所得」、预览、分屏右侧与「笔记信息」核对井号和名称，简洁偏蓝、书刊偏棕、开发者偏紫。预览中点击 `#项目` 应进入三篇结果。
3. 手机上试用一种主题，检查短标签完整换行和「应用」按钮的可读性。取消后回到原配色。

## 第三轮 TDD 证据

| 阶段 | 命令与结果 |
| --- | --- |
| 红 · 外观 | 原实例 apps/web 下 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 退出 1。预览标签只有 4px 圆角、0.16em 横向留白，未通过外观断言。原可视化编辑截图中四个标签均是贴字的矩形色块 |
| 红 · 编辑交互 | 同一命令退出 1。直接修改 ProseMirror 的装饰节点会被编辑器重绘。改用原生装饰后，旧范围在重绘结束前失效，`#we` 末尾输入 `n` 后补全消失。独立 Chrome 用例复现并确认光标跨过装饰边缘 |
| 绿 · 编辑交互 | 同一命令退出 0。修复旧选区通知关掉新补全菜单的问题，识别 Vditor 在行内标签后的光标位置。两种模式的高亮、补全、撤销、保存与再次打开通过 |
| 红 · 窄屏与查找 | 360 × 700 浏览器检查发现短标签断成两截，预览触控区整块着色。补充用例后同一命令退出 1，`#版本v2` 横跨两行。另用 Chrome 查找完整标签，实际底色为 10% 标签色，未显示查找橙色 |
| 绿 · 窄屏与查找 | 同一命令退出 0。整行标签保持完整，触摸目标保持 48px，查找当前项使用原有查找颜色。`node_modules/.bin/tsc --noEmit` 和 112 项前端单元测试退出 0 |
| 红 · 键盘 | 选字检查发现 inline-block 改变行首定位，补充断言后浏览器脚本退出 1。在 `#Dev_Tag` 中按 Home 后，光标前仍有两个标签 |
| 绿 · 键盘 | 改为普通行内文本，短标签整体换行，长标签允许折行。两款编辑器的 Home、跨标签选字、输入与撤销均通过，同一脚本退出 0 |
| 红 · 手机悬停 | Chrome 360 × 700 下悬停预览标签时，工作区的通用按钮样式覆盖标签色并填满触控区。加入检查后同一脚本退出 1 |
| 绿 · 手机悬停 | 调整标签悬停和焦点背景的裁剪。同一命令退出 0，检查触控区、主题颜色和两种编辑模式切回源码后的完整正文 |
| 红 · 混排边界 | 临时笔记 `#工作 **二**#工作 [活动](https://example.com)#工作` 在空闲的 260 ms 内发生 16 次子节点变化。把同名的粗体及链接相邻样例加入脚本后，等待高亮超时，命令退出 1 |
| 绿 · 混排边界 | 包装前后使用同一处上下文判定。相同 Chrome 探针在 260 ms 内观察到 0 次变化，只有独立的 `#工作` 着色。标签脚本、类型检查、单元测试及重建后的完整回归全部退出 0 |

## 第三轮实现和自审

- 2026-12-22 自审本轮完整差异，包含新增的 `crepeTags.ts`、两种渲染路径、CSS 和浏览器用例。需求草案同步至 `c6b461419cf6e363ebb7028ff806a85c4fc4cba7`，仍在主工作区单独待验收。本轮未变更服务端、存储、索引版本、升级与回滚路径。
- 两款可视化编辑器、预览和笔记信息共用圆角、留白和主题色。Crepe 使用不进入撤销历史的行内装饰，Vditor 在生成编辑片段时保留光标标记。使用浏览器高亮区分井号和标签名，无该 API 时保留圆角浅底。短标签整体换行，超过 12 个 UTF-16 代码单元的名称可折行。预览和信息面板复用同一按钮。
- 修复边界反复重绘、旧选区关闭补全、行首定位受阻、查找底色被覆盖和手机悬停色铺满触控区。回归同时检查同名的无效标签、跨标签选择、逐字编辑、撤销和两款编辑器的完整源码。查找、标签点击、组合检索和单层规则仍通过。

## 第三轮验证与验收环境

在原工作区执行以下检查，最终退出码均为 0。临时探针用的账号与交付账号分开，未修改验收笔记。

| 范围 | 命令与结果 |
| --- | --- |
| Web | `npm run build --prefix apps/web` 生成 `apps/web/dist`。在 apps/web 运行 `node_modules/.bin/tsc --noEmit` 和 `node --test --test-concurrency=1 tests/*.test.mjs`，112 项单测全部通过。`git diff --check` 通过 |
| 浏览器回归 | apps/web 下 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/<名称>.mjs`，note-tags、android-entry、ios-entry、macos-local-test、starred-notes、library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 共 11 组通过。原生入口脚本使用模拟接口 |
| 实看 | Chrome 1380 × 810 核对两款编辑器浅色、深色和预览，关闭 Highlight 后 Vditor 保留标签浅底。360 × 700 验证长标签换行、连续标签、笔记信息和触控区。当前周会样例已新增 `#aa`，初次探针沿用四处断言超时，调整探针后核对五处原文和样式。截图保存在 `dist/local/tag-light.png` 与 `dist/local/tag-dark.png` |
| Android | 在 BlueStacks Android 16 的 Chrome 临时标签页查看周会，视口 360 × 560。确认五处短标签各自完整、预览点击区至少 48 × 48。首次探针误等返回按钮，按实际自动跳转复测，点击 `#项目` 直接进入三篇结果。临时页面及调试转发已关闭 |
| 安装版 | apps/client 下按首轮同一命令 `npm exec -- tauri build` 构建 `apps/client/dist` 及 `target/debug/bundle/macos/WeNote Tags.app`。`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 通过。可用 `open 'target/debug/bundle/macos/WeNote Tags.app'` 访问 `http://127.0.0.1:18982`。本机调试包未公证，未手测 macOS 原生窗口，未构建 APK 或 IPA |
| 服务 | `./scripts/local.py stop` 后执行 `GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982`。`./scripts/local.py status` 显示 PID `36218`，`curl -fsS http://127.0.0.1:18982/healthz` 返回 ok。独立数据 `services/api/data`，日志 `dist/local/server.log`，停止命令 `./scripts/local.py stop` |
| 登录 | 已在 [本地登录页](http://localhost:18982/) 验证普通账号 `tags-preview@example.invalid`，密码仅随交付消息提供。登录后打开[单层标签体验 · 周会](http://localhost:18982/?vault=t03f5vvg&note=file_764c36bd9d991c853547057ddcb8158f) |

1. 打开周会，切换「可视化编辑」或 Vditor「所见即所得」，核对标签间距、圆角与较浅的井号。切换深色和预览，核对配色与点击反馈。
2. 在标签中按 Home，按住 Shift 选过相邻标签，输入新标签后补全并撤销。查找完整标签时应能看清当前命中。
3. 手机预览点击 `#项目`，应直接看到三篇笔记。返回笔记，在「更多操作」中打开「笔记信息」核对本文标签。

## 第二轮 TDD 证据

| 阶段 | 命令与结果 |
| --- | --- |
| 红 · 可视化编辑 | 在原 18982 实例用 apps/web 的 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` 退出 1，打开写作笔记后等待两个有效标签的高亮超时。检查两种编辑 DOM，原文存在但没有对应高亮 |
| 红 · 单层规则 | `node --test tests/note-tags.test.mjs` 退出 1，16 项中 7 项失败，正文、YAML 和预览仍接收含斜杠的标签。`GOCACHE=/private/tmp/wenote-tags-go-build go test -count=1 ./internal/store ./internal/httpapi -run 'TestNoteTags\|TestTagSearch'` 退出 1，5 组提取错误，平铺列表接口未支持 |
| 绿 · 基础功能 | 复跑以上三条命令均为 0，前端 16 项。`node_modules/.bin/tsc --noEmit`、全量 Go 测试和前端 112 项单测通过。重建服务后实看两种编辑器，主题文字色和浅底可见，保存后读取原文未夹带显示标记 |
| 红 · 自审 | 用同名标签和 HTML 内文字、`#_one_` 和 `#__name__` 补充浏览器用例后 `node tests/note-tags.mjs` 退出 1。确认两种编辑器都把成对的下划线解析成强调，导致漏标。同篇 HTML 内同名文字被误标 |
| 自审复测 | `node tests/note-tags.mjs` 先退出 1，发现 ⌘ 点击让 ProseMirror 选择整段。改用高亮区域定位，按候选显示上限修正测试后退出 0。全部 11 组浏览器回归通过 |
| 红 · 长笔记 | 在 Node 测量约 6 万字和 15 万字的解析耗时分别约 18 ms、35 ms。增加长笔记连续输入用例，`node tests/note-tags.mjs` 退出 1，等待后台解析超时 |
| 绿 · 长笔记 | 重用标签 Worker 处理长文。`npm run build --prefix apps/web`、`node_modules/.bin/tsc --noEmit`、`node tests/note-tags.mjs` 均退出 0，约 6 万字连续输入后仅高亮首行和最后的有效标签 |
| 绿 · 索引升级 | 增补无版本号和规则 2 的旧索引重建测试。服务端聚焦命令及 `go test -count=1 ./...` 退出 0 |

## 第二轮实现和自审

- Web 直接使用 `GET /tags?view=list` 和 `GET /search?tag_mode=exact&tag=项目&tag=待办&q=预算`。列表只返回 `key`、`name` 和 `count`。服务端和安装版复用每篇已去重的标签，移除父级推导、分段补全和展开状态。正文与 YAML 拒绝整段含斜杠的词，文件内容和版本保持不变。
- 编辑高亮在正文 DOM 上绘制，沿用笔记内查找的范围映射和旧浏览器绘制方式。切换模式时清除。可视化编辑按住 Ctrl 或 ⌘ 点击按高亮位置查找。源码编辑、网页预览和搜索保留各自的处理方式。
- 自审本轮完整差异，修复下划线导致的强调拆分、同名 HTML 误亮及 ⌘ 点击选择整段。正文 2 万字符起使用后台线程，最多处理一个快照，待处理草稿取最新版本。没有后台线程时回退到本地解析。复测撤销、补全、保存、同名排除、长文输入、断网索引和查找。
- 原有测试库「标签体验」保留不动。在同一账号新建「单层标签体验」放置四篇样例。新版标签列表有 5 项，项目 3 篇，官网、待办、WeNote 各 2 篇，项目组 1 篇。

## 第二轮验证与验收环境

2026-12-22 从任务 worktree 验证。下表中的测试及构建均退出 0，保留首轮原生移动端构建限制。

| 范围 | 命令与结果 |
| --- | --- |
| Go 与前端 | services/api 下 `GOCACHE=/private/tmp/wenote-tags-go-build go test -count=1 ./...`。apps/web 下 `node --test --test-concurrency=1 tests/*.test.mjs` 全部 112 项通过，`node_modules/.bin/tsc --noEmit` 通过 |
| 浏览器回归 | apps/web 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982`，逐一执行 `node tests/<名称>.mjs`。note-tags、android-entry、ios-entry、macos-local-test、starred-notes、library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 共 11 个脚本在最终构建上通过。安装版入口采用模拟原生接口 |
| Web | `npm run build --prefix apps/web`，产物 `apps/web/dist`。1380 × 810 浅色和深色核对两款编辑器，模拟缺失 Highlight 时 4 处仍有底色，切至预览后清除 |
| Android 浏览器 | BlueStacks Android 16，Chrome 360 × 560，`127.0.0.1:6610` 反向映射 18982。实际打开周会可视化编辑，核对四处标签、列表、交集、查看上线和逐屏返回。已移除临时调试转发 |
| 本机包 | apps/client 下按首轮命令 `npm exec -- tauri build` 重建独立调试包，`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 通过。打开用 `open 'target/debug/bundle/macos/WeNote Tags.app'`，使用 `http://127.0.0.1:18982`。未公证，未做原生 macOS 窗口手测。没有 Android NDK，未生成 APK 或 IPA |
| 服务 | `./scripts/local.py stop` 后用 `GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982` 重建启动。`./scripts/local.py status` 报 PID `27167`，`curl -fsS http://127.0.0.1:18982/healthz` 返回 ok。独立数据 `services/api/data`，日志 `dist/local/server.log` |
| 登录 | 在 [本地登录页](http://localhost:18982/) 复验普通账号 `tags-preview@example.invalid`。密码仅随交付消息提供。登录后打开[单层标签体验 · 周会](http://localhost:18982/?vault=t03f5vvg&note=file_764c36bd9d991c853547057ddcb8158f) |

1. 在周会切换到「可视化编辑」，核对四处正文标签。输入 ` #灵感` 后追加 `/记录`，整词恢复普通文字。撤销斜杠和后续文字时高亮恢复。可切到 Vditor「所见即所得」核对同一笔记。
2. 打开「标签」，确认平铺五项。`#官网 #待办` 只返回「工作/上线」，`#项目 #待办 预算` 只返回「工作/周会」。
3. 按文字搜索 `#项目/官网` 可以打开「资料/#项目」，在这篇笔记中只有 `#项目组` 高亮。

## 首轮 TDD 证据

测试在任务 worktree 运行，Go 从 services/api，前端从 apps/web 执行。使用项目锁文件安装依赖（两端 `npm ci --prefer-offline --no-audit --no-fund` 均退出 0）。计划构建独立 Web 和安装版，使用 18982 端口验收。

| 阶段 | 命令 | 退出状态与观察 |
| --- | --- | --- |
| 红 | `node --test tests/note-tags.test.mjs` | 1，10 项中 9 项失败。遗漏句号后的标签、混入链接和公式、未保护格式及缺少组合查询 |
| 红 | `go test ./internal/store ./internal/httpapi -run 'TestNoteTags\|TestTagSearch'` | 1，允许读取编译缓存后，7 组提取不符合预期，混有 txt 的库访问 /tags 返回 500 |
| 绿 | 同一组 Go 测试（`GOCACHE=/private/tmp/wenote-tags-go-build`），`node --test tests/note-tags.test.mjs` | 均为 0。修正 Goldmark 拆分下划线后两个包通过，前端 10 项通过 |
| 红 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` | 1，基线页面没有「标签」按钮 |
| 构建准备 | `cd apps/client/src-tauri && cargo build --locked --lib --offline` | 101，缺少客户端 dist。改由 Tauri 依次构建前端和本机包 |
| 交互 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982 node tests/note-tags.mjs` | 初次 1，1280 宽度将笔记信息收纳到更多操作。改用宽屏后定位到补全缺失。接入后退出 0 |
| 红绿 | 扩充 `node tests/note-tags.mjs`，按接口读回保存原文 | 先退出 1，同段编辑把转义变成了真标签。修复 Crepe 转义，两个编辑器的编辑、分屏和预览复跑退出 0 |
| 回归 | `go test ./...`，`node --test --test-concurrency=1 tests/*.test.mjs` | Go 沙箱禁用临时监听后重跑为 0，前端 106 项通过。library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 浏览器脚本均为 0 |
| 离线 | `npm run build:desktop`，`node tests/android-entry.mjs` | 构建 0，Android 模拟最初 1，Worker 的字符实体依赖误用 document。修正打包入口后 Android、ios-entry、macos-local-test 均为 0 |
| 自审红绿 | `go test -count=1 ./internal/store ./internal/httpapi -run 'TestNoteTags\|TestTagSearch'`，`node --test tests/note-tags.test.mjs` | 新增嵌套 HTML、代码内公式分隔符、下划线、同篇不同拼写后均先为 1，修复后均为 0，前端 15 项通过。覆盖移动、删除、还原和版本恢复 |

## 首轮实现与自审

- 正文按 Markdown 语法和原文位置识别，保存格式化共用解析器。笔记信息按首次出现显示，树按可读范围内的最小拼写显示。保留现有双链和笔记内查找。
- `GET /api/v1/vaults/{vault_id}/tags?view=tree` 返回 `key、name、count、directCount` 的数组。`GET /api/v1/vaults/{vault_id}/search?tag_mode=tree&tag=项目&tag=待办&q=预算` 返回含 `file_id、path、tags` 的命中数组。只读取可读、当前、未删除的 Markdown。索引规则版本为 2，文件和历史无需迁移。
- 左栏沿用库导航按钮和图标，中栏用 Ant Design 的 Input、Tree 和 Button，复用列表选择、目录和加星范围。预览标记只在渲染时生成。Crepe 使用独立撤销事务，源码使用 CodeMirror 或 Vditor 的输入操作。安装版按路径和哈希分批读取，在 Worker 里提取，只在当前窗口和可读范围内缓存。
- 已自审完整变更。修复非 Markdown 的空标签导致旧接口报错、下划线被语法拆开、转义丢失、嵌套 HTML 和公式误判、同篇大小写选取及后台线程误用 DOM。去掉保存格式化中重复的解析器。列表按数据源身份和查询条件丢弃旧响应，权限变动重置标签导航，连接检查失败隐藏结果，保留查询供重试。只对已保存版本更新索引。

## 首轮最终验证

全部命令在本任务工作区运行，2026-12-22。除单列的 APK 构建外，以下检查退出状态均为 0。

| 范围 | 命令与结果 |
| --- | --- |
| 服务端 | `cd services/api && GOCACHE=/private/tmp/wenote-tags-go-build go test -count=1 ./...` 全通过。覆盖旧索引重建、读锁过滤、父级去重、交集顺序、路径限制、生命周期和原精确接口 |
| 单元测试 | `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs`，111 项通过。Go 和 TS 使用同一份 `testdata/note-tags.json` |
| 浏览器回归 | 在 apps/web 设置 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18982`，依次运行 `node tests/<名称>.mjs`。note-tags、android-entry、ios-entry、macos-local-test、starred-notes、library-search、phase2、vditor、markdown-toolbar、note-find、native-editors 共 11 个脚本通过 |
| Web 验收 | 1380 × 810 浅色下实看树、预览、命中路径和笔记信息。1560 × 920 检验筛选返回、组合检索、范围、网络错误重试、本文标签、草稿与保存、补全撤销、Vditor 和 Markdown。编辑器回归另含深色和窄屏 |
| Android 16 | BlueStacks Desktop，540 × 960，Chrome 视口 360 × 560。实际 ADB 地址 `127.0.0.1:6610`，`adb -s 127.0.0.1:6610 reverse tcp:18982 tcp:18982`。Chrome 打开 `http://127.0.0.1:18982/`，登录后从目录进入标签，项目 3 篇、官网与待办交集 1 篇，打开「上线」读到周五发布，返回保留查询，再返回标签树。临时 Chrome 调试转发已移除 |
| 安装版前端 | android-entry 通过实际打包的共享界面和 Worker，模拟原生文件接口、权限和 Android 返回，断网读四篇，交集后只对两条路径搜预算，更新一篇只补读一次。ios-entry 验证模拟入口。未做原生手机安装、实机输入法、跨设备同步及深色标签树专项验收 |
| 构建限制 | apps/client 执行 `npm exec -- tauri android build --ci --apk --debug --target aarch64 --config '{"bundle":{"android":{"debugApplicationIdSuffix":".notetags"}}}'` 退出 1。本机没有 Android NDK，未生成 APK。未构建 IPA |
| 交付检查 | `git diff --check`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18982/healthz` 和 `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 均通过。Vite 构建保留上游模块指令和大分包提示 |

## 首轮独立服务和客户端交付

| 项目 | 内容 |
| --- | --- |
| 启动与停止 | `GOCACHE=/private/tmp/wenote-tags-go-build ./scripts/local.py start --port 18982`，停止用 `./scripts/local.py stop` |
| 实例 | `http://localhost:18982/`，PID `17570`，状态 healthy，数据 `services/api/data`，日志 `dist/local/server.log` |
| 普通账号 | `tags-preview@example.invalid` 已在本机 Chrome 和 BlueStacks Chrome 登录，密码仅随交付消息提供。验收库「标签体验」内保留四篇样例，无 GM 操作 |
| Web | `npm run build --prefix apps/web`，产物 `apps/web/dist`，由上述服务提供。登录后可直接打开[工作中的周会](http://localhost:18982/?vault=5gmyacsq&note=file_716948f5db80f92122db04ccaf90aa77) |
| 本机包 | 在 apps/client 执行 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Tags","identifier":"com.wenote.desktop.localtest.tags","plugins":{"wenote-local-test":{"port":18982}}}' -- --locked`，包含 `build:desktop`。共享前端产物 `apps/client/dist` |
| 打开 | 根目录 `open 'target/debug/bundle/macos/WeNote Tags.app'`，使用 `http://127.0.0.1:18982`。macOS 临时签名调试包，未公证，未在原生 macOS 窗口逐项手测 |

## 首轮建议验收

1. 登录后打开「标签」，展开「项目」，核对总数 3，官网和 WeNote 各 2，待办 2。筛选官网、点开并返回，确认筛选词还在。
2. 输入 `#项目/官网 #待办`，仅有「工作/上线」。换序结果相同。输入 `#项目 #待办 预算`，仅有「工作/周会」。输入 `\#项目` 可看到文件名和代码命中。
3. 在周会正文输入 ` #we`，方向键后确认或点击补全。输入新标签，从「笔记信息」查看、返回并保存。预览点击标签核对列表更新。可在验收库另建笔记验证，保留四篇样例便于对照。
4. 移动端从笔记列表右上的目录进入标签。系统返回的离线测试见 android-entry，原生 APK 与 iOS 真机仍需设备复验。

## 本轮交付与验收

| 轮次 | 受测分支与提交 | 结果与后续 |
| --- | --- | --- |
| 首次交付 | `codex/feature-note-tags-20261222` · `a9d8cbc84897b27942d24a877fa4150e65f14b03` | 自审后复测通过，工作区和服务保留。原生移动端限制见上表。用户反馈取消层级并补上高亮，进入第二轮 |
| 第二次交付 | `codex/feature-note-tags-20261222` · `15655e7b8c23ec08e360170dc5695f5171fcfa35` | 单层标签与可视化高亮回归通过，验收实例和分支继续保留，尚未合入 main |
| 第三次交付 | `codex/feature-note-tags-20261222` · `ae3a8dbba3fa67b846b24483f00581e17562d229` | 正文标签样式和编辑回归通过。保留当前工作区及 18982 验收服务，尚未合入 main |
| 第四次交付 | `codex/feature-note-tags-20261222` · `cbc352159ab6538ac97c2a84ec49e86aecb26139` | 标签主题适配、样式试用及手机操作回归通过。2026-12-23 用户确认验收完毕 |

## 验收与合并

2026-12-23 用户确认“验收完毕”。核对受测提交 `cbc3521` 与交付提交 `595c8ed`，`git diff --exit-code cbc3521 HEAD -- . ':!docs'` 和 `git diff --check main..HEAD` 均退出 0。`node --test apps/web/tests/note-tags.test.mjs` 通过 16 项。services/api 下 `GOCACHE=/private/tmp/wenote-tags-go-build go test -count=1 ./internal/store ./internal/httpapi -run 'TestNoteTags|TestTagSearch'` 两个包均通过。`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Tags.app'` 退出 0。

2026-12-23 执行 `git merge --ff-only codex/feature-note-tags-20261222`，本地 `main` 从 `23ec5c5` 快进至 `fa88649`。`git merge-base --is-ancestor fa88649 main`、`git merge-base --is-ancestor cbc3521 main`、`git diff --exit-code cbc3521 main -- . ':!docs'`、`git diff --check 23ec5c5..main` 均退出 0。合并后重跑上述前端 16 项及 Go 两个包的标签测试，均通过。主工作区的两份独立设计文档改动仍保留，未纳入合并。

任务工作区执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0。`lsof` 复核 18982 无监听。执行 `adb reverse --remove tcp:18982` 时模拟器离线，重连被拒，随后 `adb devices -l` 确认已无设备连接，未能在设备端复核转发状态。

Web、桌面前端、macOS 调试包、截图、服务程序、日志和停服后的数据均已保存至主工作区 `dist/accepted/FEAT-20261222-note-tags/`，该目录由 Git 忽略。`diff -qr`、`shasum -a 256 --quiet -c SHA256SUMS` 和归档包 `codesign --verify --deep --strict` 均退出 0。归档共 3260 个文件，原数据库和归档数据库均通过 SQLite 完整性与外键检查。

2026-12-23 15:23:46（北京时间）执行 `git worktree remove .worktrees/FEAT-20261222-note-tags` 和 `git branch -d codex/feature-note-tags-20261222`，均退出 0。已确认此工作区和分支均已移除。未推送或发布。
