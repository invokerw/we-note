# 日记和普通文档从模板创建

2026-12-08，`feature`，Web、桌面、Android 和 iOS 共享工作区。状态 `MERGED`，受测代码 `fda8fcf`。在 `codex/feature-journal-templates-20261208` 分支验收，原 worktree 为 `/Users/weifei/code/we-note/.worktrees/journal-templates`，基线及已确认的[设计文档](../日记模板设计.md)来源为 `main@f638175`。

> 设计一下日记的模板功能，我的需求是可以依据模板创建文档。可以提供一些函数或者变量动态创建一些内容？
>
> 你觉得预定义脚本函数有意义吗 在模板中
>
> 好，开始做吧
>
> 手机测试使用bluestack

## 本轮验收条件

- [x] 从日历或今日、今月、今年打开已有文档，缺少时在原创建确认中选择模板、预览、填写字段。按所选周期计算正文，一次写入首版，保留草稿、保护和竞争创建语义。
- [x] 从「新建笔记 → 从模板创建」在当前目录创建普通 Markdown，允许改名和选择日期，重名可重试。
- [x] 设置按本机账号和笔记库保存日、月、年默认模板和模板目录，内置三个样例，可复制到库中编辑。模板编辑时按中文名称插入表达式。
- [x] 日期、星期、农历、节日、节气和文件名来自相应上下文，`format`、`input`、`journalLink` 和 `journalIndex` 可离线展开，保留代码示例并标注表达式错误行列。
- [x] Web 桌面和手机宽度、安装版本地入口验证成功创建、打开已有文件和取消。交付独立网页和客户端入口。
- [x] 在 BlueStacks 的 Android 环境补写指定日期的日记、从自定义模板新建普通文档、重开核对正文，并验证模板编辑器的变量插入入口。记录所测客户端、设备和截图。

首版采用内置函数。上篇未完成待办和用户自定义脚本在后续需求中评估。共享工作区保留 Mantine AppShell，弹窗、输入、选择和按钮使用工作区 ConfigProvider 下的 Ant Design 控件。

## 升级与验证计划

上一正式版本 `v1.7.1`。模板和生成的笔记均为库内普通 Markdown，续用原创建、同步、阅读保护和版本记录。旧设置缺少模板字段时取空白模板和 `模板/`。升级部署新 Web 或安装版，检查旧文件、旧设置和新文件首版。回滚到原客户端后仍可读写这些 Markdown，最低支持版本和升级提示继承原部署配置。release 记录新增两个创建入口及模板目录。

先跑 `node --test apps/web/tests/journal-templates.test.mjs` 和模板浏览器回归，再实现和运行完整 Web 单测、日历及安装版本地回归、Web 和客户端构建。任务 worktree 独立 Web 验收端口 `18973`，数据和日志分别位于任务目录的 `services/api/data` 和 `dist/local`。

## 记录

- 2026-12-08 `PLANNED`，从已确认设计所在提交登记独立任务。
- 2026-12-08 `IN_PROGRESS`，按用户指示开始实现。
- 红阶段 `node --test apps/web/tests/journal-templates.test.mjs` 退出 1，缺少模板引擎。`WENOTE_TEST_ORIGIN=http://localhost:18973 node apps/web/tests/journal-templates.mjs` 退出 1，真实 Chrome 在原设置页找不到「默认正文模板」。
- 初测 Web 模板创建、日历原回归、77 项单测和安装版离线模板通过。增加手机新建后进入正文的断言，`journal-templates.mjs` 退出 1，手机标题已加载但正文页隐藏。调整定位文件夹与打开编辑器的顺序。
- 自审新增字段名含行内代码标点的单测，首次退出 1，表达式中的反引号被错误当作代码区边界。改为按表达式开始位置跳过 Markdown 代码区，五项模板单测全部通过。复核了跨月、闰日、特殊路径字符、输入值保留字面量、读取受保护模板、缺失源文件、迟到的读取响应和同名创建。
- 把默认模板和命名格式一次写入当前库设置，旧设置自动补齐。模板和文件菜单复用同名与上级文件检查。手机定位到新文件所在目录后进入正文。创建窗口显示模板解锁状态，受保护的内容生成到普通目录时可在确认前看到提示。

## 复测和验收环境

下表命令均在任务 worktree 执行。Web 浏览器用例设置 `WENOTE_TEST_ORIGIN=http://localhost:18973`。阅读保护回归使用本次服务中独立的已验证普通账号。

| 命令或入口 | 退出状态和观察结果 |
| --- | --- |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 0，78 项通过，含模板表达式、农历、索引、日期和路径。日志 `dist/local/templates-web-unit.log`。 |
| `npm run build --prefix apps/web` | 0，类型检查与 Web 生产构建通过，日志 `dist/local/templates-web-build.log`。 |
| `node apps/web/tests/journal-templates.mjs` | 0，真实 Chrome 验证日月年独立默认模板、补写、只创建一篇文档、字段、重名可重试、错误和缺失模板、复制样例、编辑器插入、390px 深色手机创建后显示正文。 |
| `node apps/web/tests/journal-calendar.mjs`、`node apps/web/tests/entry-menu.mjs`、`node apps/web/tests/phase1.mjs` | 均为 0。既有日历单次和并发创建、取消、未保存草稿、切库、便携路径、文件菜单、原有 Markdown 创建编辑和分享回归通过。 |
| `node apps/web/tests/reading-password.mjs` | 0。锁定源模板时正文读取次数为零，成功解锁后才显示其字段。保护目录中创建、取消和重开原文通过。 |
| `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Journal Templates","identifier":"com.wenote.desktop.localtest.journaltemplates","plugins":{"wenote-local-test":{"port":18973}}}' -- --locked`（`apps/client`） | 0。构建任务分支的安装版前端与独立 macOS 应用。`codesign --verify --deep --strict` 校验应用通过，日志 `dist/local/templates-macos-build.log`。 |
| `node apps/web/tests/macos-local-test.mjs` | 0。Chrome 加载安装版前端，以模拟原生文件接口验证离线重启、读取本地自定义模板、未写入时取消、各周期首次写入、重开已有文件和外部移动。12 月 8 日使用浏览器视口检查手机布局，当日交付 Web 和 macOS。 |
| `git diff --exit-code v1.7.1 -- services/api crates/sync-core`、`go test -mod=readonly ./internal/httpapi -run 'TestClientVersionGate\|TestNewClientVersionPolicy'`（Go 命令位于 `services/api`） | 均为 0。服务器和同步核心沿用上一版，既有 Markdown、版本记录和客户端版本门槛回归通过。 |
| `./scripts/local.py status`、`curl -fsS http://localhost:18973/healthz` | 任务服务 PID `10618`，健康检查为 `ok`。运行数据 `services/api/data/`，日志 `dist/local/server.log`。验收结束后在任务目录执行 `./scripts/local.py stop`。 |

## 人工验收

1. 在 `http://localhost:18973/?vault=5djfr8f2` 登录普通验收账号 `journal-templates-review@example.invalid`。已用真实浏览器输入账号密码登录，在桌面浅色和手机深色预览「晚间复盘」。操作截图在 `dist/local/templates-preview.png` 和 `dist/local/templates-preview-phone.png`。
2. 点「今日」或从日历选一个尚无日记的日期。在「正文模板」选 `模板/晚间复盘.md`，填写「一件小事」，展开预览并创建。重开可继续编辑原笔记。在「个人设置 → 日历与日记」中为各周期选择默认模板。
3. 在「会议」目录点「新建笔记 → 从模板创建」，选择 `模板/会议纪要.md`，填主持人并创建。要编写模板，可选内置样例，点「复制为我的模板」并保存，在编辑模式点「插入变量或函数」。
4. 桌面产物为 `target/debug/bundle/macos/WeNote Journal Templates.app`，对应独立服务 `127.0.0.1:18973`。Web 与安装版前端产物分别在 `apps/web/dist/` 和 `apps/client/dist/`。

- 2026-12-08 `DELIVERED`。受测提交 `fda8fcf`，自审后完整差异及 `git diff --cached --check` 通过。独立服务、验收账号和 macOS 产物保留在任务 worktree，等待用户验收。

- 2026-12-09 `CHANGES_REQUESTED`。用户指定手机测试使用 BlueStacks。保留浏览器窄屏回归记录，并在本机模拟器上补验两条创建路径。

### BlueStacks 手机复测（2026-12-09）

BlueStacks Desktop 16.0.3 的 `Baklava64` 实例使用 Android 16（API 36），设备型号 `SM-S928B`，540 × 960，240 dpi。通过 `adb connect 127.0.0.1:6610` 选中设备，`adb -s 127.0.0.1:6610 reverse tcp:18973 tcp:18973` 将模拟器内的 `127.0.0.1:18973` 接到任务服务。Android Chrome 版本为 `155.0.8059.39`。以下操作均通过前台界面和 Android 触控输入完成。

| 测试入口 | 设备操作与结果 | 截图（位于 `dist/local/bluestacks/`） |
| --- | --- | --- |
| Chrome → 笔记库目录 → 日历 | 选择 12 月 7 日和「晚间复盘」，填 `BlueStacks evening walk`。预览包含 `2026-12-07 星期一`，前一天链接指向 12 月 6 日。创建后直接进入正文，再点同一天重开同一篇日记。 | `diary-preview.png`、`diary-saved.png` |
| Chrome → 会议 → 新建 → 从模板创建 | 选择「会议纪要」，改名为 `BlueStacks-Web.md`，填写主持人 `BlueStacks Host`。创建后返回列表重开，正文保留该主持人。服务端读回的 Markdown 路径为 `会议/BlueStacks-Web.md`。 | `meeting-preview.png`、`meeting-saved.png` |
| Chrome → 复制为我的模板 → 编辑 | 在独立副本 `模板/BlueStacks-Web-Template.md` 点「插入变量或函数 → 节日」并保存。从验收服务读回 `{{ festival }}`，其余模板字段保留。 | `variables-menu.png`、`template-saved.png` |
| Chrome → 今月、今年 | 分别预览「月度复盘」和「年度回顾」。索引覆盖 12 月 1 日至 31 日、1 月至 12 月。分别点取消后，服务端仍没有 `日记/2026-12.md` 和 `日记/2026.md`。 | `month-index.png`、`year-index.png` |

服务端版本接口核对上述日记和会议文档各一版，模板副本有复制和插入变量两版。

**Android 安装版**。在任务 worktree 的 `apps/client/` 执行 `npm exec -- tauri android build --ci --apk --debug --target aarch64`，退出 0。首次构建在 Gradle 重复获取 Build Tools 36 时中止，复用本机相同版本后重建完成。运行 `apksigner verify --verbose` 和 `zipalign -c -P 16 4` 均通过，再执行 `adb -s 127.0.0.1:6610 install dist/local/bluestacks/WeNote-templates-arm64.apk`，得到 `Success`。设备上 `com.wenote.desktop` 的 `base.apk` 和交付包 SHA-256 均为 `902a61a2a61e900152186ad7c4027883162903f1cbb77432456dfff648f21f88`。构建日志 `dist/local/bluestacks/apk-build.log`。

1. 冷启动 WeNote，切换服务器到 `http://127.0.0.1:18973`，使用普通验收账号 `journal-templates-review@example.invalid` 登录，等待模板同步到「日记模板验收」。
2. 执行 `adb -s 127.0.0.1:6610 reverse --remove tcp:18973`，确认任务端口转发为空。冷启动安装版，从「会议」目录选择「会议纪要」，预览、创建 `会议/BlueStacks-Android.md`，主持人为 `Android Offline Host`。
3. 同样在离线状态下，用「晚间复盘」补写 12 月 8 日，核对星期二和 12 月 7 日的链接。再次强制停止并冷启动安装版，从日历及文件夹分别重开两篇。设备显示已填内容。此时服务端查询两条路径均不存在，见 `apk-before-sync.txt`。
4. 恢复 `adb reverse tcp:18973 tcp:18973`，在「个人设置 → 设备与同步」同步。服务端读回两份正确的 Markdown，各有一个版本，见 `apk-after-sync.txt`。在安装版复制独立模板，点「插入变量或函数 → 节日」并保存，`apk-template-content.txt` 记录了同步后的 `{{ festival }}`。

2026-12-09 `DELIVERED`。本轮按 BlueStacks 上的安装版和移动网页实测结果更新验收记录与开发工作流。`node --test --test-concurrency=1 tests/*.test.mjs` 在 `apps/web` 退出 0，78 项通过。受测功能提交 `fda8fcf`。交付时模拟器已登录，并已恢复任务端口映射。

2026-12-09 `ACCEPTED`。用户在 BlueStacks 手机复测交付后确认「验收完毕」。验收分支提交为 `2c2caef`，包含功能提交 `fda8fcf`。

## 验收归档

2026-12-09 `MERGED`。本地 `main` 从 `f638175` 快进到 `8fb0762`，包含验收提交 `2c2caef`。收尾复跑 78 项 Web 单测全部通过。任务服务已停止，端口 `18973` 已释放。已移除 BlueStacks 的对应端口转发、任务 worktree 和本地任务分支。

主工作区的 `dist/accepted/FEAT-20261208-journal-templates/` 保留 Android、macOS、Web 和安装版前端产物。归档 APK 的 SHA-256 与 BlueStacks 实测安装包一致，macOS 应用签名校验通过。`evidence/` 保留测试日志和截图，`server/data/` 与停服后的验收数据逐文件一致，SQLite 完整性快检通过。

[Android 验收包](../../dist/accepted/FEAT-20261208-journal-templates/WeNote-templates-arm64.apk) · [macOS 验收应用](<../../dist/accepted/FEAT-20261208-journal-templates/WeNote Journal Templates.app>) · [离线重开日记截图](../../dist/accepted/FEAT-20261208-journal-templates/evidence/bluestacks/apk-diary-reopened.png) · [重开会议文档截图](../../dist/accepted/FEAT-20261208-journal-templates/evidence/bluestacks/apk-meeting-reopened.png) · [变量菜单截图](../../dist/accepted/FEAT-20261208-journal-templates/evidence/bluestacks/apk-variables.png) · [恢复联网后的同步结果](../../dist/accepted/FEAT-20261208-journal-templates/evidence/bluestacks/apk-after-sync.txt)
