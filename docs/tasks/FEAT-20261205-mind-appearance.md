# 思维导图悬浮工具栏与主题设置

| 项目 | 内容 |
| --- | --- |
| 任务 | `FEAT-20261205-mind-appearance` · feature · 2026-12-05 |
| 状态 | `MERGED` · Windows 和 MuMu 日夜配色复验通过，已合入本地 `main` |
| 影响端 | Web、桌面、Android 和 iOS 共用的编辑画布 |
| 开发基线 | 本地 `main` 的 `1c8cf9f`，包含远端 v1.5.0 发布归档 `281df9d` |
| 设计来源 | `00dc1d4` 中用户确认的[主题设置设计](../思维导图主题设置设计.md)，悬浮工具栏补充记录在本工作区 |
| 原任务分支 | `codex/feature-mind-appearance-20261205`（已合入本地 `main`） |
| 原 Worktree | `C:/Users/78485/Desktop/weifei/we-note/.worktrees/mind-appearance`（验收后已移除） |
| 验收方式 | 用户已选「2. 任务分支验收」。在原任务分支试用，通过后合入本地 `main`。 |
| 验收环境 | 客户端改动。Web 从本任务工作区构建并启动独立验收实例，桌面和移动布局使用同一套前端。 |

## 用户需求

> 参考gitmind的主题设置如图。你看看如何给当前的思维导图添加这些功能。先设设计一下，写以下文档

初版设计确认后，用户要求开始实现，并补充了第五张参考图及以下要求。

> gitmind在画板上方有一个悬浮ui。你看看是不是可以做到这里面主题，点击之后打开右侧一个窗口设置这些信息、这个ui还可以补充一些快捷按钮。你参考gitmind设置一下吧

## 范围及验收条件

按设计稿的三期顺序推进。首轮用原生 `.mind.json` 验收工具栏和日常编辑，后两期的范围见[设计稿](../思维导图主题设置设计.md)。

- [ ] 顶部工具栏相对可见画布居中。标题下的笔记内查找栏可以单独占一行或在手机上换行。两栏同时打开、输入法弹出或右栏收起时，输入框、快捷按钮和当前命中都在可操作区域。
- [x] 点工具栏「主题」直接打开右侧面板的「主题」页，点「布局」打开同一面板的「布局」页。点「关闭」或再点当前入口收起面板，保留当前节点、缩放和文件草稿。
- [x] 撤销、重做、子主题、同级主题和关系箭头复用已有编辑操作，结合当前选区、根节点、历史栈显示可用状态。更多菜单可到备注、摘要、图标及适应画布。只读预览提供浏览操作。
- [x] 在窄画布和 390 px 手机上能直接点「主题」与「更多」，其余快捷项收进菜单。设置从右侧滑入，选择器和面板可按顺序返回。触屏、键盘和深浅色外观可用。
- [x] 面板提供样式、主题、布局、图标四页。单节点和同级批改可调整形状、填色、圆角与边框。六种内置主题支持预览、取消、应用和一键搭配，整图可设背景、彩虹色带、线型与间距。
- [x] 可选择双侧、向右或向左的逻辑结构、向下组织结构，可为双侧布局中的一级分支选边。九类节点图标遵循设计的同组替换和多选规则。
- [x] 预览或开合面板维持原保存状态，应用一组设置产生一步撤销。旧图、关系箭头、摘要、备注、节点 ID 和未识别元数据可随保存、重开及导出往返。本地端断网保存后可恢复并同步。
- [x] 在 v1.5.0 的折叠导图样例中查「预算」并选择「查找全部」，预览、取消或应用主题后仍为四处命中。查找自动展开的分支和备注摘录属于视图，导出保留文件原有的折叠值。手动改动折叠状态时以用户操作为准。
- [x] 已应用的外观修改进入现有插件草稿。对未保存的修改，取消离开后能继续编辑。安装版正在慢网同步时可以先保存到本地，启用自动同步的账号库随后上传，手动同步的库在用户发起同步时上传。阅读保护重新上锁后，撤下本篇的工具栏、设置和查找结果。

## 开发和验证安排

1. 从「新建笔记 → 思维导图」、已有导图及节点菜单进入。控件共用 `WorkspaceTheme` 的 Ant Design `ConfigProvider`，工具栏用图标按钮和提示，设置页用标签页、选色器与现有 `Choice` 选择框。Mantine `AppShell` 负责笔记库布局，面板放在导图正文内。[工作区入口](../../apps/web/src/WorkspaceShell.tsx) · [选择框](../../apps/web/src/Choice.tsx)
2. 为外观合并、标记替换和文件往返先写失败用例，回归 `node --test apps/web/tests/native-editors.test.mjs apps/web/tests/mcp-tools.test.mjs`。浏览器从 `node apps/web/tests/native-editors.mjs` 验证设置入口。查找与新面板的组合场景扩入 `node apps/web/tests/note-find.mjs`，将 `WENOTE_TEST_ORIGIN` 指向已构建本任务网页的独立验收服务。[现有导图查找用例](../../apps/web/tests/note-find.mjs)
3. 在宽屏和 390 px 窄屏检查浅深色、弹层顺序和键盘可见区域。在本地客户端检查慢网保存、离线重开和回网上传。在任务工作区构建，记录各端实际验证结果与验收入口。

现有原生编辑器用例通过「切换布局」「切换导图主题」轮换状态。修改入口时改为打开对应设置页、选择具体选项，并继续比对保存和导出的文件。测试画布上边界时，查找收起用标题栏底边，查找展开用查找栏底边。查找快捷键在窗口捕获阶段处理，设置抽屉和选色器需要接入当前弹层判断与 Android 返回顺序。[原生编辑器用例](../../apps/web/tests/native-editors.mjs) · [查找快捷键](../../apps/web/src/find/NoteFind.tsx)

## 兼容性与升级计划

以 v1.5.0 服务端和该版本保存的 `.mind.json` 为基线。升级前导出含折叠节点、备注、箭头和摘要的原文件，保留原件，在副本上验证新客户端。先确认只读打开和导出逐字节相同，再应用外观、保存，并从另一端重开核对节点 ID、内容和外观。扩展字段随既有文件正文传输，服务端按原存储和同步协议处理。

回滚时用 v1.5.0 客户端重开副本，核对原生树、配色和方向。需恢复升级前的精确内容时使用已保留的原件。发布说明应列出新外观所需的客户端版本。服务端准入沿用部署的 `WENOTE_MIN_CLIENT_VERSION`，v1.5.0 发布镜像默认下限为 `1.1.0`，低于部署下限时沿用现有升级提示。[v1.5.0 发布记录](CHORE-20261204-release-v150.md) · [发布与升级规范](../发布与升级.md)

## 需求变更记录

2026-12-05，用户把主题主入口从文档标题栏调整为画布顶端的悬浮工具栏，点击后打开右侧设置。范围和验收条件已纳入快捷编辑、窄屏收纳以及右侧面板开合。

2026-12-05，对照 `1c8cf9f` 复核设计，补充查找与主题同时打开、插件草稿与保存、阅读保护和移动端返回的验收条件。

本轮基线验证中，`node --test apps/web/tests/native-editors.test.mjs apps/web/tests/mcp-tools.test.mjs` 退出 0，7 项通过。`git diff --check` 退出 0。设计示例经 `readMindMap` 读取、`changeMap` 改名后保留主题、边框和标记。新增的界面场景列为实现后的验收项。

## 首期交付

受测实现为 `51c24fb`。本轮在原任务分支交付，供用户选择方式 2 试用。项目基线为 v1.5.0，服务端沿用该版本。阶段二的精细排版和阶段三的进阶布局见设计稿。

初次验收使用本机示例《发布计划》，在画布上方点「主题」。试选「青绿」，切换「取消」和「应用」观察导图与保存按钮。选中「方案评审」，在「图标」页点优先级与进度，或在「样式」页点「选中同级」批改边框。再试工具栏撤销、保存和重新打开。

| 验收环境 | 位置 |
| --- | --- |
| 原验收服务 | `http://127.0.0.1:1639`，原 PID `5744`。验收期间已验证账号 `mind-preview@example.invalid` 能登录并直达示例。 |
| Web 与安装端前端构建 | 工作区内 `apps/web/dist/`、`apps/client/dist/`。Windows 本地 Chrome 验证真实 Web 服务，安装端前端用浏览器和模拟的原生存储桥验证。 |
| 原运行目录与日志 | `dist/local/appearance-instance/`。验收结束后已备份独立 SQLite、文件存储和[服务日志](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/logs/server.log)。 |
| 截图 | [桌面主题页](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/desktop.png) · [390 px 手机抽屉](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/mobile.png)。 |

### 测试与自审

- 红阶段运行 `node --test apps/web/tests/mind-appearance.test.mjs apps/web/tests/native-editors.test.mjs apps/web/tests/mcp-tools.test.mjs`，退出 1。9 项中 1 项失败，MCP 删除分支后残留该节点及后代的标记记录。修复后加测同组替换、混合选区、复制独立性和原有边框还原。
- 绿阶段运行 `node --test apps/web/tests/mind-appearance.test.mjs apps/web/tests/native-editors.test.mjs apps/web/tests/mcp-tools.test.mjs apps/web/tests/note-find.test.mjs`，12 项全部通过。`npm.cmd run build --prefix apps/web` 和 `npm.cmd run build:desktop --prefix apps/web` 均退出 0。
- `node apps/web/tests/native-editors.mjs` 和 `node apps/web/tests/note-find.mjs` 均退出 0。验证真实文件保存、重开、原始字节导出、旧图标及扩展字段、布局、同级属性、复制与撤销。查找样例在主题预览和应用后均为四处命中，保存时保留原折叠值。
- `node apps/web/tests/desktop-close.mjs`、`node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/reading-password.mjs` 均退出 0。分别验证断网保存外观并重开、保存时有慢网同步和回网上传、手机上的文件夹重新上锁时撤下查找和外观界面。阅读保护测试使用独立库中的已验证夹具账号。
- 自审和浏览器复测修复了复制后标记延迟显示、回车未提交间距、直线停在子节点留白处的问题。子连线端点按节点实测边缘验证，误差限为 1 CSS 像素。右栏开合随剩余画布调整中心，窄屏弹层恢复焦点。另验证只读 PDF 预览、固定主题在深色外观中的颜色、手选背景与恢复继承，以及选色器和手机抽屉依次返回。`git diff --cached --check` 通过。
- 手机交互已在 390 px 宽屏幕和 530 px 高的缩短视口验证。Android、iOS 真机的系统输入法和硬件返回键留待设备试用。安装端同步验证使用共用前端与模拟原生回执。

## Windows 和 MuMu 安装端验收

2026-12-05，用户要求「验收一下windows与安卓(使用mumu模拟器)」。沿用方式 2，在本任务工作区构建 Windows 与 Android 客户端。按原生窗口打开笔记库和导图，分别核对悬浮工具栏、右侧设置、取消预览、应用、撤销、保存和重启后重开。安卓增加系统键盘和返回键检查。记录实际应用版本、设备、截图和落盘结果。

MuMu 竖屏 390 CSS 像素时，聚焦水平间距后输入区只剩 9.46 像素，数值 42 的个位被裁切。补充验收条件：间距输入框在常态与聚焦时都要完整显示支持的三位数值（最大 160）和 px 单位，保持同一行的滑杆和重置操作可用。

### 安装版结果

受测代码为 `a4c4228`，Windows 和 Android 均从本任务工作区构建，版本为 1.5.0。两个客户端都从原生窗口登录同一个验收库，各自编辑一张导图，再打开另一端保存的文件。

| 项目 | Windows 11 26H2 / WebView2 158 | MuMu 5.24.3 / Android 12 / WebView 110 |
| --- | --- | --- |
| 工具栏和右侧设置 | 默认窗口和最大化窗口均可打开四个页签，添加子主题后撤销可回到原图 | 390 × 820 竖屏可从「主题」打开抽屉，通过「更多」重做，子主题与撤销可用 |
| 预览和编辑 | 预览、取消均保留「已保存」。应用「青绿」后可撤销、重做 | 同样验证「莓果」。系统返回键第一次关连线选择器，第二次关抽屉，仍停在当前导图 |
| 文件往返 | 关闭程序再启动，主题、组织结构图、42 px 水平间距、胶囊形状和两枚图标均保留。本地文件解析结果与服务端相同 | 断开测试服务转发，将垂直间距改成 39 px 并保存。强制停止后离线重开，值仍为 39，服务端此时还是旧值。恢复转发并同步后，Windows 打开同一文件读到 39 |
| 查找和原始内容 | 「评审」在主题预览和取消后始终为 1/1，工具栏与查找栏相距 10 px | 390 × 820 和 390 × 456 均复核 1/1 与 10 px 间隔。两端同步后均保留节点 ID、备注和样例里的未知字段 `otherApp.keep` |

MuMu 内置搜狗输入法收到真实触摸后，Android 报告输入法已显示。按系统返回键先收起输入法，再按一次才关闭设置。该输入法在此设备占用的应用视口高度为 0。另将模拟器实际视口缩短到 390 × 456，验证聚焦的间距框仍完整可见。会占据屏幕高度的实体手机键盘仍待设备验证。

修复把数字框宽度从 74 px 调为 100 px，在步进按钮和 px 单位旁给数值留出空间。浏览器回归先在 390 px、输入值 160、指针悬停且聚焦时复现裁切，随后验证聚焦和失焦都能显示完整数值。MuMu 重新安装修复版后，触摸聚焦时实测输入区为 35.46 px，三位数字需要 23.58 px。外观、原生编辑器、MCP 与查找的 12 项单测，以及 `native-editors.mjs` 和 `note-find.mjs` 两组端到端回归全部通过。自审核对了变更范围、滑杆、数值单位、原文件结构和跨端同步结果。

### 安装端验收产物

- Windows 使用专用 WebView2 配置，在「安装端验收」库中验证了「Windows 验收.mind.json」。[Windows 验收程序](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/Windows/WeNote.exe) · [Windows 截图](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/Windows-final-theme.png)
- MuMu 使用与原 WeNote 并存的 x86_64 调试包 `com.wenote.desktop.mindqa` 验证「MuMu 验收.mind.json」。验收结束前已恢复原始分辨率和自动旋转。[Android APK](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/Android/WeNote-mind-qa-x86_64-debug.apk) · [竖屏截图](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/MuMu-final-theme.png) · [间距框截图](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/MuMu-spacing.png)
- 两端使用本机任务服务 `http://127.0.0.1:1639`、账号 `native-mind@example.invalid` 和笔记库「安装端验收」。上一轮 `a4c4228` 的 Windows SHA-256 为 `2A4CA770397FFB509E3E273EFE6C24C92D36AE6AE6110C574A1A16B5E545B18B`，APK 为 `12722719C4F325C56F653818E092146DB81A51E35CB95CC03E8B13504B79947F`。归档的最终产物对应下节的日夜配色版本。

## 验收与合并

2026-12-05，用户确认「验收完毕」。Windows 和 MuMu 通过本期验收，任务状态转为 `ACCEPTED`。受测代码为 `a4c4228`，完整安装端验收记录为 `886b015`。

### 复验反馈：同一主题支持白天与黑夜

用户继续验收时发现五款主题固定在浅色或深色。任务转为 `CHANGES_REQUESTED`，沿用本分支和验收库，补充以下条件。

- 六款主题各保留一个选择项。画布、节点、文字、分支线和主题卡片随 WeNote 实际生效的浅色或深色同步更新，覆盖手动、跟随系统和定时切换。
- 打开的导图、只读预览和正在试选的主题都能当场换色。切换应用外观保留选区、撤销历史和保存状态。手选背景、节点填色和边框继续按文件显示。
- 旧文件的主题标识和旧「夜色」配色可以继续使用。跨端打开同一文件时各用本机外观，单纯切换模式后导出的内容与原件一致。

2026-12-05，修复提交 `3cd40bb` 已交付复验。打开同一张图，在「个人设置 → 外观」选择「浅色」和「深色」即可对照。原「夜色」在界面中改名为「靛蓝」，沿用文件标识 `night`。六款主题都使用当前设备生效的外观。

| 环境 | 实际结果 |
| --- | --- |
| Windows 11 / WebView2 158 | 「青绿」画布从 `#f2faf8` 切到 `#122522`，根节点、普通文字、分支线和卡片同步换色，文件始终显示「已保存」。[浅色](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/Windows-paired-light.png) · [深色](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/Windows-paired-dark.png) |
| MuMu Android 12 / WebView 110 | 更新原独立验收包并保留账号及笔记。「莓果」画布从 `#fff3f5` 切到 `#2d1b24`。两端均逐项核对六张卡片、三个彩虹色带，并恢复验收前的应用外观偏好。[浅色](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/MuMu-paired-light.png) · [深色](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/screenshots/MuMu-paired-dark.png) |

回归先复现「青绿」切深色仍为浅绿，以及旧文件 47 px 间距回落到 30 px。修复后 13 项单测全部通过，`theme.mjs`、`native-editors.mjs`、`note-find.mjs` 均退出 0。浏览器还验证了试选中切换外观、深色应用后回浅色一步撤销、原字节导出、只读 PDF 预览跟随、旧「夜色」识别，以及手选白底上的文本可读性。自审核对了显示配色与文件快照、旧文件间距、手选背景和订阅清理。`git diff --check` 通过。

本轮产物的 SHA-256 为 Windows `C8C3A9F809999DA5C62268B8BBE02C8619DBB3131D0A3FA3AD7DFBB0D130AE2D`，Android `F945E54E19499D1DAD2B22DD8C3D43116000238F01808768003E2A1743A997AC`。

2026-12-05，用户在 Windows 与 MuMu 日夜配色修复交付后确认「验收完毕」。本轮受测代码为 `3cd40bb`，对应的复验记录为 `b27a55c`，状态转为 `ACCEPTED`。

同日，本地 `main` 快进到验收提交 `01f2624`，包含受测代码和完整复验记录。主线复跑 13 项单测及 `theme.mjs` 浏览器回归，全部通过。Windows 程序、Android APK、截图、日志和验收笔记已归档，276 个文件完成校验，SQLite `quick_check` 返回 `ok`。任务服务已停止，1639 端口已释放，任务 worktree 和本地分支已清理。最终状态为 `MERGED`。[归档校验清单](../../dist/acceptance/FEAT-20261205-mind-appearance-3cd40bb/SHA256SUMS)
