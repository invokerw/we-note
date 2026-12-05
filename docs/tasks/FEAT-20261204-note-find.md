# 笔记内查找

| 字段 | 内容 |
| --- | --- |
| 任务 ID / 类型 | `FEAT-20261204-note-find` / `feature` |
| 登记日期 / 影响端 | 2026-12-04 / Web、桌面、Android、iOS |
| 状态 / 验收方式 | `MERGED` / 用户已在任务分支验收，已合入本地 `main` |
| 基线 | 本地 `main`，`0302ff19fed084a8f7418d3151bf5422c05c1bed` |
| 原任务分支 | `codex/feature-note-find-20261204`，已删除 |
| 原 worktree | `/Users/weifei/code/we-note/.worktrees/FEAT-20261204-note-find`，已删除 |
| 验收服务端 | 原实例 `http://localhost:18865`（PID `92154`）已停止，数据与日志见文末归档。 |
| 本轮交付 | 受测功能提交 `1cb7c45`（主体实现 `20d0823`）；[已验收设计](../笔记内查找设计.md)与[用户参考图](../assets/note-find/find-bar-reference.png)。 |

## 用户原始需求

> 参考图片，给所有笔记类型(md, 脑图，等等)添加搜索功能。先开分支写一个设计文档吧

## 范围与验收条件

已验收设计提交 `f4c3972`。本轮实现并在原任务分支交付。查找覆盖当前打开的整篇笔记，包括只读内容和未保存的编辑。虚线框按钮「查找全部」在笔记原位同时标出每一处命中。查找栏直接组合 Ant Design 组件。列表全文检索、历史/回收站/公开分享的独立快照、正文替换和图片 OCR 在此范围之外。

- [x] **本轮设计验收**　核对参考图中「查找全部」的原位高亮、逐项定位、分屏计数、脑图折叠路径和无文字状态，以及 Ant Design 控件组合。
- [x] **实现验收 · 交互**　从标题菜单和快捷键查找。点「查找全部」后所有匹配同时高亮，滚动可见屏幕外的命中，上下项只切换当前项。再次点击回到逐项，换词、清空、关闭后清理旧标记。验证零命中、输入法、触屏返回和笔记列表搜索共存。
- [x] **实现验收 · 类型**　在 Markdown 三种模式、默认文本和只读/可编辑插件中核对每处高亮与总数。脑图同时揭示不同折叠分支和备注里的所有匹配，笔迹白板给出无文字提示。
- [x] **实现验收 · 编辑与权限**　查到未保存的词，在本机离线定位，查找前后比对草稿、撤销、保存字节与导图折叠状态。快速换文档和重新上锁后清除旧命中。

## 需求变更记录

2026-12-04，用户明确虚线框为「查找全部」，要在笔记中显示所有查到的位置，并要求 UI 直接使用 Ant Design 组件组合。验收条件和设计正文按这两项要求修订。

## 实现与交付计划

1. 从真实文档入口，用分散在不同段落和折叠分支的重复词写出「查找全部」的失败测试。接入各编辑器的原位高亮后，回归字面匹配、文档切换、文本偏移和折叠状态恢复。详细操作与预期见[设计稿的验收样例](../笔记内查找设计.md#验收样例)。
2. Web 的 `Editor` 和安装版的 `desktop.tsx` 共用 `NoteHeading` 入口与查找状态逻辑。查找栏由 Ant Design `Flex`、`Input`、`Typography.Text`、`Button` 和 `Tooltip` 直接组合，虚线框采用虚线 `Button` 配 `@ant-design/icons` 图标。控件样式与交互使用组件库及 `WorkspaceTheme` 的 `ConfigProvider`，正文定位和高亮复用各编辑器能力。查找栏挂在现有 Mantine `AppShell` 的正文面板内。
3. 实现阶段从任务 worktree 构建 Web 和客户端前端，分别运行 `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`。用 `WENOTE_TEST_ORIGIN` 指向任务独立验收实例，运行 `node apps/web/tests/library-search.mjs`、`node apps/web/tests/phase4.mjs` 和 `node apps/web/tests/reading-password.mjs` 回归已有入口。另从桌面本地库及 Android、iOS 正文页验收离线、软键盘和焦点返回。
4. 本轮验收入口是上表的设计稿。实现阶段的服务地址、客户端入口、实际测试命令和结果随任务分支交付登记。

## 兼容性与升级

以仓库正式版 [v1.4.0](../releases/v1.4.0.md) 为数据基线。拟从当前编辑器的内存内容计算结果。文件字节、服务端表、同步协议、插件 API v1 都可沿用。升级时部署新网页或更新安装包，用同一旧库打开含 BOM/CRLF 的文本、含折叠分支的脑图及受保护笔记，验证查找前后的文件与版本。v1.4.0 发行默认最低客户端为 `1.1.0`，实际取站点配置。低于门槛时由既有 HTTP 426 流程提示升级。笔记内查找随新版网页和安装包提供。回滚时换回上一版网页或安装包，原库可直接重开。

## 本轮设计核对

- 2026-12-04，核对注册表、两端正文入口、插件解析、笔迹白板以及列表搜索快捷键。首稿核对了匹配计数与正文焦点，并将脑图查找引起的临时展开纳入保存和导出验收。
- `node --input-type=module` 用仓库 Markdown 解析器检查设计稿、任务记录和新增账本行，退出 0。21 个链接及图片目标可达，5 个表格列数一致。用稿中原文核算，Markdown 可读正文有 3 处「预算」，源码有 2 处，纯文本例中 `a.b` 字面匹配 2 处。
- `cmp` 比对参考图与用户原图，退出 0。`git diff --check` 退出 0。本轮验证对象是文档和样例，功能用例留待实现阶段运行。
- 2026-12-04，按「查找全部」反馈复核新版。`node --input-type=module` 退出 0。脑图样例按根主题、甲分支备注、乙分支主题分别得 1、2、1 处，共 4 处。与锁定依赖核对了稿中使用的 Ant Design 控件、虚线按钮样式和图标，并复查了链接和表格。

## 状态记录

- 2026-12-04，从本地 `main` 创建任务分支和独立 worktree，登记为 `PLANNED`。本轮按用户要求先验收设计，设计确认后提交本轮通过的文档。实现阶段由用户发起。

- 2026-12-04，用户确认设计验收通过并授权开始功能实现。
- `IN_PROGRESS`，任务 Web 实例 `http://localhost:18865`。`WENOTE_TEST_ORIGIN=http://localhost:18865 node apps/web/tests/note-find.mjs` 红阶段退出 1，真实用户创建笔记并打开标题菜单后，找不到「在笔记内查找」按钮。设计来源 `f4c3972`。
- 第一轮 Web 构建及笔记内查找端到端用例退出 0，覆盖 Markdown 三模式、折叠节点及备注、标签、摘要、箭头、长文本与白板。自审发现 Crepe 的围栏代码使用独立 CodeMirror 节点视图，需要单独验证。

## 实现验证与自审

- `node --test apps/web/tests/note-find.test.mjs` 退出 0。覆盖 16 MiB 文本末尾、跨扫描块的不重叠匹配、emoji、10,000 个独立字段、取消高密度查询以及编辑后的当前位置。
- `WENOTE_TEST_ORIGIN=http://localhost:18865 node apps/web/tests/note-find.mjs` 退出 0。实际打开笔记，在 Markdown 三种模式、Crepe 内嵌代码块、普通文本和脑图中定位，核对屏幕外高亮、分支展开及还原、子树聚焦、保存状态、原样导出及撤销。还覆盖选区带入、中文组词事件、360 像素宽度、白板与缺少 CSS Highlight API 的阅读环境。
- `npm run build --prefix apps/web` 和 `npm run build:desktop --prefix apps/web` 均退出 0。`apps/web/tests/` 下的 `library-search.mjs`、`phase4.mjs`、`native-editors.mjs`、`reading-password.mjs`、`desktop-close.mjs`、`android-entry.mjs`、`ios-entry.mjs` 最终构建各退出 0。浏览器回归使用任务实例或脚本自建的临时实例；阅读锁使用已验证邮箱的专用回归账号。覆盖只读与可编辑 WASM 插件的解码文本、草稿、锁页、跨笔记搜索和本地离线入口。
- 自审补充了 Crepe 内部 CodeMirror 的失败用例（原实现只有计数），复用了源码编辑器的可视区域装饰。插件沿用原生 textarea 的选区、输入法和撤销，用同步文本层显示高亮。脑图仅在布局调用中投影折叠状态，备注片段由 Ant Design Typography 显示；已验证保持查找时导出，临时展开不进入文件。iPhone 查找输入使用 16px，触屏工具提示不拦截第一次点击。`git diff --check` 退出 0。

## 分支交付时的验收入口

2026-12-04，提交 `1cb7c45` 在原任务 worktree 交付功能验收。以下入口、命令及路径记录交付时的环境。

| 入口 | 打开方式 |
| --- | --- |
| Web | 打开 `http://localhost:18865`，登录 `find-review@example.invalid`，进入「笔记内查找验收」。已从网页登录核验，密码随交付消息提供。`./scripts/local.py status` 返回 PID `92154`，`/healthz` 返回 `ok`。 |
| macOS Apple 芯片 | 在任务 worktree 运行 `open 'target/debug/bundle/macos/WeNote Find.app'`。独立应用标识 `com.wenote.desktop.localtest.find`，直接连接本机 18865；`codesign --verify --deep --strict` 退出 0。 |
| Android ARM64 | `dist/acceptance/WeNote-Find-android-arm64.apk`，`adb install -r dist/acceptance/WeNote-Find-android-arm64.apk`。任务构建与 `apksigner verify` 退出 0。已验证安装版前端的离线查找、48px 按钮和系统返回回调。本机 `adb devices` 为空。连接真机时可通过 USB 用 `adb reverse tcp:18865 tcp:18865` 访问本机实例。 |
| iOS Apple 芯片模拟器 | `dist/acceptance/WeNote-Find-iOS-simulator.zip`，解压后用 `xcrun simctl install <设备ID> WeNote.app` 安装，选择 `http://localhost:18865`。Xcode 模拟器构建、临时签名验证、压缩包完整性检查均退出 0。已在任务 iPhone 17e 模拟器内从本地库打开文件并完成查找。 |

1. 打开「预算说明.md」查「预算」。预览与可视化显示 3 处，分屏源码显示 2 处。用上下箭头或回车跳转，点虚线按钮同时查看所有位置。
2. 打开「项目.mind.json」查同一个词并点「查找全部」。应能看到根主题、甲分支备注两处及乙子主题同时高亮，丙保持折叠。关闭后原来的折叠状态恢复，保存按钮仍为「已保存」。实际画布截图在任务 worktree 的 `dist/acceptance/脑图查找全部.png`。
3. 「源码.txt」中查 `a.b`，检查 `a.b` 和 `A.B` 都命中，滚动到最后一行仍有高亮。「白板.md」画布显示无文字提示，分屏源码中可查围栏。

- iOS 实测中，打开软键盘时最后一行曾被挡住。为 `note-find.mjs` 补入 420px 可视高度用例，修订前退出 1（第三处的正文坐标超出可视范围），修订后退出 0。`1cb7c45` 按 Visual Viewport 调整正文高度，并在键盘尺寸变化后保持当前命中可见。最终构建和上述九组测试全部重跑通过。
- 在 iPhone 17e 模拟器的实际 WKWebView 中保持键盘打开，输入 `a.b` 得到 `1/3`，点虚线按钮后 `a.b` 与 `A.B` 同时高亮。单次点击下一处依次显示 `2/3`、`3/3`，末行 `a.b` 位于键盘上方。截图保存在 `dist/acceptance/iPhone查找全部.png` 与 `dist/acceptance/iPhone末行定位.png`。

## 用户验收

2026-12-04，用户确认「验收完毕」。受测功能提交为 `1cb7c45`，交付记录为 `17d1cba`，任务由 `DELIVERED` 转为 `ACCEPTED`。

## 合并与清理

2026-12-04 17:54（上海），任务由 `ACCEPTED` 转为 `MERGED`。在原工作树集成本地主线，手动合并了开发账本中的任务行。通过 `git patch-id --stable` 比对，查找功能和测试的源码补丁与受测提交一致，主线的桌面保存回调也完整保留。本地 `main` 从 `b6d4fef` 快进到 `b539004`。`git merge-base --is-ancestor` 确认受测提交 `1cb7c45`、验收记录 `169940c` 和集成提交均已合入。

- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 和 `node --test apps/web/tests/note-find.test.mjs` 均退出 0。
- 从集成后的工作树运行 `node apps/web/tests/<用例>.mjs`。`note-find`、`native-editors`、`desktop-close`、`reading-password`、`library-search`、`phase4`、`ios-entry`、`android-entry`、`desktop-storage` 九组浏览器回归均退出 0。使用账号数据的回归在验收库的临时副本上运行。
- `cargo test --offline --locked -p wenote-sync --test save_during_sync` 的 3 项并发保存用例全部通过。`git diff --cached --check` 退出 0。

[本地验收归档](../../dist/acceptance/FEAT-20261204-note-find-1cb7c45/) 保存了受测版本的 macOS 应用、Android APK、iOS 模拟器包和三张截图。已逐文件核对副本，通过 macOS 签名、APK v2 签名和 iOS 压缩包 CRC 检查。Android 验证覆盖浏览器中的安装版入口和 APK 验签，真机操作未验证。

`./scripts/local.py stop` 与 `status` 均确认服务已停止。已核对端口 `18865` 释放、PID 记录移除。停服后将验收数据和日志存入归档 `server/`，442 个数据文件逐一校验一致，SQLite 完整性和外键检查通过。已保全任务 iPhone 模拟器的 13 个本地应用数据文件，并移除该模拟器。原任务工作树和本地任务分支均已删除。
