# 笔记库日历与日记目录

| 项目 | 内容 |
| --- | --- |
| 任务 | `FEAT-20261208-journal-calendar`，`feature`，2026-12-08 |
| 状态与验收方式 | `MERGED`，任务分支验收通过，已合入本地 `main` |
| 受测代码提交 | `38be85c`，前两轮为 `240e656`、`d421054` |
| 基线 | `main@f43a516e8e64610d4c64682291f5541ddc5f2c11`，上一正式版本 `v1.7.1` |
| 原任务分支 | `codex/feature-journal-calendar-20261208`，已删除 |
| 原 worktree | `/Users/weifei/.codex/worktrees/journal-calendar/we-note`，已移除 |
| 影响端 | Web、macOS 桌面及移动端共享的目录和个人设置 |

## 用户原始需求

> 我想做一个日历在笔记左下，参考我发的截图。这个日历可以显示隐藏。点击日期月份与年可以生成对应的md文件。然后需要再个人设置指定日记所在目录。我希望日历可以有农历和节假日等信息

> 我选择左下角弹出月历。今日日记这个我希望可以有 今月 今年，你看是并排放还是怎么设置

> 点击日历或者按钮的时候，如果没有日记要询问是否创建。还有就是在个人设置的时候，可以设置日记格式。参考图片

## 范围与验收条件

- [x] 目录树下方只占一行，依次并排显示「今日」「今月」「今年」与独立的日历图标。三个文字入口始终打开设备当前日、月、年的笔记，即使月历正在浏览其他年份。
- [x] 日历图标在左下角打开约 320px 宽的月历浮层，保留目录树高度。选好日、月、年后自动收起，点击外部或按 Esc 也可收起。窄侧栏文字保持完整，浮层在手机与平板可见区域内。
- [x] 月历默认收起，快捷栏默认显示。「个人设置 → 日历与日记」可隐藏或恢复整行，并记住选择。升级时，旧版收起月历的用户同样可以使用三个快捷入口。
- [x] 月历周一开头，标出今天、周末和相邻月份日期，可翻月或回到今天。
- [x] 快捷栏和弹出月历按相同格式解析目标路径。已有日、月、年笔记直接打开。缺少文件时显示包含完整库内路径的创建确认，确认后创建并打开，取消保留当前笔记和草稿。翻页和「今天」只浏览。
- [x] 「个人设置 → 日历与日记」可分别配置日、月、年的命名预设或自定义格式。以设备本地日期实时预览完整路径，支持截图中的 `YYYY/MM/YYYY-MM-DD` 和自定义存放目录。默认命名继续使用 `YYYY-MM-DD.md`、`YYYY-MM.md`、`YYYY.md`。
- [x] 设置按账号和笔记库保存，升级时沿用已有日记目录。校验日期字段和库内相对路径，失败时保留原设置。Web 与安装版离线入口都能按配置在多级目录中打开或创建文件。
- [x] 「个人设置 → 日历与日记」可为当前笔记库指定相对目录，可选已有目录或指定新目录，默认 `日记`。改目录后旧文件保留在原处。
- [x] 每日展示农历，节日、节气优先展示，已收录的中国大陆放假及调休上班日期有区别。使用客户端随包数据，可离线查看。
- [x] 遵循笔记库原有文件冲突、未保存编辑及阅读保护机制。验证桌面宽度和手机目录页、浅深色、切库与重开。

仅涉及笔记工作区与设置。工作区和手机目录沿用现有 Mantine `AppShell`，新增操作使用共享 `WorkspaceTheme` 中 Ant Design `ConfigProvider` 的按钮、图标和表单。沿用现有三栏布局，无需迁移主体布局。

## 兼容性与交付计划

使用 v1.7.1 既有的相对路径、普通 Markdown、目录推导与本地/在线文件接口。升级部署本分支 Web 资源或安装同一分支构建的客户端，打开已有笔记及新日记验证。旧版仍能读写这些 Markdown。回滚恢复原前端或客户端，新文件继续作为普通笔记使用。服务端数据无需迁移，最低客户端版本及升级提示沿用部署策略。发布清单列出日历、日记文件命名、目录切换和节假日数据覆盖。

先运行针对日期与文件交互的失败测试，再接入 Web 和本地写入、目录设置及共享侧栏。用 Node 单测、真实 Chrome 页面、Web 构建和隔离的 macOS 测试包验收。保留工作区内独立的 Web 验收服务与普通账号。

## 状态记录

- 2026-12-08 `PLANNED`，从本地 `main` 登记独立需求。
- 2026-12-08 `IN_PROGRESS`，按上述条件开始实现。
- 2026-12-08 `DELIVERED`，受测代码 `d421054` 已在本分支提交，独立网页、普通验收账号与 macOS 包已就绪，保留至用户验收。
- 2026-12-08 `CHANGES_REQUESTED`，用户反馈第一栏拥挤，选择左下弹出月历，并要求日、月、年均有快捷入口。本轮在原任务分支实现并排入口和浮层，重建 Web 与 macOS 验收端。
- 2026-12-08 `DELIVERED`，分支受测提交 `240e656`。Web、macOS 安装版前端和签名应用均已重建，在 18969 验收服务验证了普通用户登录和打开示例日记。
- 2026-12-08 `CHANGES_REQUESTED`，用户追加缺少日记时询问创建，并参照截图在个人设置中配置命名格式和分层路径。本轮复查确认取消、并发创建、草稿和阅读保护。
- 2026-12-08 `DELIVERED`，受测代码 `38be85c` 已在原任务分支提交。Web 18969 和独立 macOS 包已更新，普通验收账号已登录验证日记路径预览和取消操作。
- 2026-12-08 `ACCEPTED`，用户确认「验收完毕」，通过受测代码 `38be85c`。交付记录 `686494b` 与受测提交之间只有任务文档和开发账本变更。
- 2026-12-08 19:19（北京时间）`MERGED`。本地 `main` 快进至验收记录 `a19cfde`，已核对受测代码 `38be85c` 在历史中，主分支应用代码与受测版本一致。日历专用服务已停止，端口 `18969` 已释放，原任务 worktree 和本地任务分支已清理。

## TDD 证据

- 基线执行 `node --test apps/web/tests/journal-calendar.test.mjs`，退出 1，日期模型尚不存在。
- 基线执行 `WENOTE_TEST_ORIGIN=http://localhost:18969 node apps/web/tests/journal-calendar.mjs`，退出 1，真实 Chrome 登录并打开测试库后，找不到「日记日历」区域。
- 加入外部移动用例后，Web 日历回归退出 1，旧列表里的文件 ID 指向了归档文件。修复后同一测试退出 0，保留归档笔记并在配置路径新建年记。
- 安装版增加「移走正在打开的日记后再次点击当天」后，`node apps/web/tests/macos-local-test.mjs` 退出 1，原路径等待超时。现核对磁盘路径和内容哈希，同一测试退出 0。
- 本轮先更新 `apps/web/tests/journal-calendar.mjs`，用上述独立服务运行，退出 1，旧页面找不到「今日」按钮。加入跨年、显隐持久化、单行布局及浮层交互后在新页面通过。
- 模拟没有 HTML Popover API 的 WebView 后，同一回归退出 1，选中 `2027-01-02` 后无法打开日记。浮层改用共享开关和关闭事件，在支持的环境中另用浏览器顶层展示。复测退出 0。
- 加入正文边界断言后，1024px 宽窗口出现「浮层不应盖住正文」。定位时使用笔记列表右沿作为上限，复测通过。实测浮层右沿为 424px，正文左沿为 432px。

## 首轮实现与自审

日历位于共享侧栏的目录树下方。桌面宽屏保留三栏宽度，目录抽屉和手机目录页沿用同一组件。日历图标收起面板，收起后保留「日历」按钮。年和月各有独立按钮，翻月及「今天」只更新视图。在节日或节气日期优先显示名称，悬停可读完整公历、农历和休班说明。日期取设备当地的日历日，载入的农历模块按民用日期逐日计算。

节日数据来自锁定的 `lunar-typescript@1.8.7`，随客户端打包。中国大陆的放假与调休安排收录至 2027 年，节日与节气可继续独立显示。后续调休表通过依赖升级更新。2026 年国庆假期与 10 月 10 日补班已对照国务院办公厅通知，库的 2027 年春节数据也有样例断言。[国务院办公厅 2026 年放假通知](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/202511/t20251104_4257286.html) · [依赖的版本记录](https://github.com/6tail/lunar-typescript/blob/master/CHANGELOG.md)

目录按本机的服务端、账号和笔记库分别保存，显隐按当前浏览器或安装版保存。同一浏览器窗口间通过存储事件更新。选目录使用 Ant Design `Form`、`AutoComplete` 和 `Button`，支持输入新路径及留空选择根目录。日记以空 Markdown 创建，可直接编辑。修改目录后原文件留在旧目录。

自审核对了重复点击、竞态、错误返回、已有正文版本、草稿确认、跨库导航与阅读保护。Web 与本地共用只创建新文件的写入约定。其他窗口先写入目标时重新读取并打开已有文件。文件管理器移走本机日记后，再点原日期能在原路径创建。桌面保留仍与磁盘版本一致的打开文档及草稿。对受保护路径沿用笔记库的解锁弹窗，验证成功后按实际路径创建或打开。检查浅深色截图后调整今天在已选状态时的底色优先级。

## 回归与交付环境

首轮浏览器测试在任务 worktree 的构建产物上执行。两轮的 `WENOTE_TEST_ORIGIN` 均为 `http://localhost:18969`。

| 命令 | 退出状态与结果 |
| --- | --- |
| `node --test apps/web/tests/journal-calendar.test.mjs` | 0，4 项通过。含闰日、闰月、四至六行月历、跨年、节气、放假与补班、根目录、路径冲突及并发打开。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 0，71 项 Web 单测通过。 |
| `node apps/web/tests/journal-calendar.mjs` | 0，Chrome 实际调用服务端，验证日月年建档、已有正文版本、同时创建、外部移动、草稿取消/放弃、浅深色、选择目录、切库及 390×844 手机目录。已接入 `tests/e2e/desktop.mjs --browser`。 |
| `node apps/web/tests/library-ui.mjs`、`node apps/web/tests/personal-settings.mjs`、`node apps/web/tests/theme.mjs` | 均为 0。侧栏紧凑窗口、两种主题、设置、键盘返回以及原有布局断言通过。笔记库界面回归共 14 项。 |
| `node apps/web/tests/reading-password.mjs` | 0。先在独立数据库准备已验证邮箱夹具，修正验证时间格式后登录成功。取消解锁时写入次数为 0，在保护目录中创建为 1，刷新、再次解锁并重开后仍为 1。 |
| `node apps/web/tests/client-mcp.mjs` | 0，复用路径校验后的笔记操作与重试回归通过。 |
| `npm run build --prefix apps/web` | 0，类型检查与 Web 生产构建通过。日历随工作区按需加载。 |
| `npm ci --prefer-offline --no-audit --no-fund --prefix apps/client` 与下方 Tauri 构建 | 0，任务工作区完成安装版前端和 macOS 应用构建。 |
| `codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Journal Calendar.app'`、`node apps/web/tests/macos-local-test.mjs` | 均为 0。桌面包签名、安装版前端离线重启、自定义新目录、日月年文件、仅首次写入和外部移动重开通过。安装版交互测试使用模拟原生文件命令。 |
| `git diff --exit-code v1.7.1 -- services/api crates/sync-core`、`go test -mod=readonly ./internal/httpapi -run 'TestClientVersionGate\|TestNewClientVersionPolicy\|TestPluginSettings'`（Go 命令位于 `services/api`） | 均为 0。服务端与同步核心和上一正式版一致，兼容已有文件记录、正文版本及目录推导。最低客户端配置和触发升级提示的版本门槛沿用部署策略。 |
| `git diff --check`、`git diff --cached --check` | 0，完整差异和新增文件通过空白检查。 |

独立服务执行 `./scripts/local.py start --port 18969`，PID 为 `84900`，数据在 `services/api/data/`，日志在 `dist/local/server.log`。`./scripts/local.py status` 与 `curl -fsS http://localhost:18969/healthz` 均通过。确认验收后从任务 worktree 运行 `./scripts/local.py stop`。

网页登录入口为 `http://localhost:18969/?vault=7vy03ykk`，普通验收账号为 `journal-review@example.invalid`，已实际输入账号密码登录并打开「日历验收」的 `日记/2026-12-08.md`。密码随交付消息提供。桌面包使用独立应用标识和相同服务器。Web 产物为 `apps/web/dist/`，安装版前端为 `apps/client/dist/`，macOS 验收包为 `target/debug/bundle/macos/WeNote Journal Calendar.app`。在 `apps/client/` 执行以下命令重建。

```sh
npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote Journal Calendar","identifier":"com.wenote.desktop.localtest.journalcalendar","plugins":{"wenote-local-test":{"port":18969}}}' -- --locked
```

### 左下弹出月历与快捷栏复验

三个 Ant Design 文本按钮和日历图标共用一行。现有日、月、年文件按照原目录和命名规则打开。月历日期按设备本地时间更新，快捷按钮跟随当前日期，月份与年份标题跟随浏览月份。日历单次展开，选择目标、按 Esc、在手机上返回或点击外部均可收起。Ant Design `Switch` 将整行显隐单独记录为本机设置，日记目录继续沿用已有的账号及笔记库键。

本轮自审检查独立设置存储、快捷栏尺寸、跨年、浮层与目录抽屉叠放、焦点返回和日记读写。将浮层宽度限制在可用视口内，三栏时为正文保留完整空间。退出浮层后再进入日记读写和阅读保护流程。旧的展开状态键保留给上一版使用。升级与回滚使用原 Web 部署或同标识桌面包，服务器数据和同步接口均沿用 v1.7.1。

| 命令或验收入口 | 本轮结果 |
| --- | --- |
| `npm run build --prefix apps/web` | 退出 0，类型检查及 Web 构建通过，日志为 `dist/local/journal-popup-web.log`。 |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 允许 Vite 测试端口后退出 0，71 项通过。 |
| `node apps/web/tests/journal-calendar.mjs` | 退出 0。覆盖旧设置升级、当前日月年与翻月、上海时区跨年、首次创建与已有文件、草稿取消、外部移动、竞争写入、切库、个人设置与持久化。验证 1024px 和 1360px 桌面、860px 平板目录抽屉和 390px 手机，以及缺少原生浮层接口的环境。 |
| `node apps/web/tests/library-ui.mjs`、`node apps/web/tests/personal-settings.mjs`、`node apps/web/tests/theme.mjs` | 均退出 0。笔记库界面 14 项、个人设置、主题切换与原有导航通过。 |
| `node apps/web/tests/reading-password.mjs` | 使用任务数据库中单独验证的测试邮箱，退出 0。选择浮层日期后取消解锁无写入，快捷入口解锁创建一次，刷新后重开保留版本。 |
| 上述 Tauri 构建命令、`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Journal Calendar.app'`、`node apps/web/tests/macos-local-test.mjs` | 均退出 0。构建和签名日志为 `dist/local/journal-popup-macos.log`。离线打开日、月、年，三份文件首次共写入三次，外部移动后可重建。安装版交互回归使用模拟原生文件命令。 |
| `git diff --exit-code v1.7.1 -- services/api crates/sync-core` 及上述 Go 兼容性命令 | 均退出 0。 |
| 浏览器输入验收账号密码登录并点击「今日」 | 打开「日历验收」已有的 `日记/2026-12-08.md`。桌面按钮行高 32px，浮层宽 320px。浅色、深色和手机界面截图分别为 `dist/local/journal-popup.png`、`journal-popup-dark.png`、`journal-popup-phone.png`。手机端使用浏览器视口验收。 |

### 弹出月历人工验收

1. 登录「日历验收」，点左下「今日」「今月」「今年」分别打开日、月、年文件。再点一次已有笔记可继续编辑原文。
2. 点右侧日历图标，查看 2026 年 12 月 22 日的冬至，翻到 2026 年 10 月看 10 日的「班」。点日期、月份或年份打开相应文件并收起月历。也可点外部或按 Esc 收起，按 Esc 后可用键盘再次展开。
3. 在「个人设置 → 日历与日记」中隐藏快捷栏，刷新后在同处恢复。选「工作/复盘」或输入新目录并保存，再点快捷入口，检查文件路径。

移动端交付覆盖共享前端与手机目录导航，安装包交付平台为 macOS。

### 创建确认与命名格式

「今日」「今月」「今年」及月历的日期、月份和年份均按个人设置生成库内相对路径。Web 检查当前服务器的文件列表，安装版检查本机笔记库。找到文件直接打开，缺少文件时先显示拟建路径。取消可以继续编辑当前草稿，确认后沿用已有的草稿离开提示和仅新建写入。受保护目录先解锁。其他客户端抢先写入时打开对方的文件并保留正文。

「个人设置 → 日历与日记」把日记、月记、年记的格式分别保存，并共用一个库内目录。日期格式预设用本地日期举例，自定义输入和实际打开文件共用同一套格式化。支持 `YYYY`、`YY`、`MM`、`M`、`DD`、`D`、中文、方括号内的固定文字及 `/` 分层。文件使用 `.md` 后缀。日记需包含年、月、日，月记需含年、月，年记需含年。完整路径在设置页实时预览，三个格式及目录一次保存到本机当前账号和笔记库，已有 Markdown 可在原路径访问。

#### TDD 与自审

- 先扩展 `node --test apps/web/tests/journal-calendar.test.mjs`，原实现退出 1，2 项新断言失败。原路径为扁平文件名且缺少模板校验。增加分层、自定义格式与校验后，6 项全部通过。
- 在 18969 独立实例先运行 `node apps/web/tests/journal-calendar.mjs`，旧版本直接创建月记，等待「创建笔记」超时，退出 1。随后覆盖确认、取消、草稿、跨库、并发、外部同步和设置持久化；跨库刷新用例通过显式库链接固定目标库。
- 自审分别复现了 `YYYY/MM/[COM]D` 在个位日期生成系统保留名，以及损坏的命名设置覆盖之前的显隐偏好。单测和浏览器回归均先退出 1。现在按长短日期验证路径，读取异常时保留独立显隐并恢复旧目录。
- 对照 390px 宽的设置截图补充开关比例断言，修复前回归退出 1。复用已有个人设置的开关行后，回归退出 0，轨道实测 44×22px。桌面设置使用左右两列，手机将控件置于对应标签下方。

#### 本轮复验与交付

| 命令或入口 | 结果 |
| --- | --- |
| `node --test --test-concurrency=1 tests/*.test.mjs`（`apps/web`） | 退出 0，73 项通过，记录在 `dist/local/journal-format-unit.log`。 |
| `npm run build --prefix apps/web`、`WENOTE_TEST_ORIGIN=http://localhost:18969 node apps/web/tests/journal-calendar.mjs` | 均退出 0。测试覆盖日期格式、目录升级、丢失或损坏的设置、跨年、取消、已有笔记版本和 390px 手机布局。构建日志为 `dist/local/journal-format-web.log`。 |
| `node apps/web/tests/reading-password.mjs` | 退出 0。受保护目录在解锁且确认后写入一次，取消解锁及重开已有日记均保留原版本。使用任务数据库中的已验证测试邮箱。 |
| `node apps/web/tests/personal-settings.mjs`、`node apps/web/tests/library-ui.mjs`、`node apps/web/tests/theme.mjs` | 均退出 0，个人设置、笔记库布局（14 项）、主题回归通过。 |
| 上述 Tauri 构建、`codesign --verify --deep --strict 'target/debug/bundle/macos/WeNote Journal Calendar.app'`、`node apps/web/tests/macos-local-test.mjs` | 均退出 0。安装版前端的离线回归用模拟原生文件命令验证。按格式创建三份日月年文件共写入三次。取消写入零次，文件移走后再次确认可重建。构建日志为 `dist/local/journal-format-macos.log`。 |
| `git diff --exit-code v1.7.1 -- services/api crates/sync-core`、上述 Go 兼容性测试 | 均退出 0。沿用 v1.7.1 服务端及同步接口。升级和回滚分别部署相应 Web 或桌面构建，已有文件按普通 Markdown 读取。 |

1. 在 `http://localhost:18969/?vault=7vy03ykk` 输入普通账号 `journal-review@example.invalid` 和交付密码。点「今日」打开已有 `日记/2026-12-08.md`。打开月历，选择库中没有笔记的日期，先点「取消」，再点同一日期并选择「创建笔记」。
2. 打开「个人设置 → 日历与日记」，选择「日记」，把「日记目录」设为 `随记`，日期格式选 `YYYY/MM/YYYY-MM-DD` 对应的日期示例。预览显示 `随记/2026/12/2026-12-08.md`。保存后点「今日」，弹窗显示相同路径。可用「月记」「年记」分别配置相应格式。
3. 已在普通验收账号验证示例路径与取消返回原笔记。桌面设置、确认弹窗、手机设置截图位于 `dist/local/journal-format-settings.png`、`dist/local/journal-format-confirm.png`、`dist/local/journal-format-settings-phone.png`。手机使用浏览器视口验收。独立服务和 macOS 包沿用前述入口，验收期间保持运行。

## 验收归档

主工作区的 `dist/accepted/FEAT-20261208-journal-calendar/` 保留 `WeNote Journal Calendar.app`、`web/`、`client/` 及 `evidence/` 中的验收截图和日志。已核对构建产物并验证归档应用的签名。`server/data/` 与停服后的验收数据逐文件一致，SQLite 完整性快检通过。
