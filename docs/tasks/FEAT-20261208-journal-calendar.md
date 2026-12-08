# 笔记库日历与日记目录

| 项目 | 内容 |
| --- | --- |
| 任务 | `FEAT-20261208-journal-calendar`，`feature`，2026-12-08 |
| 状态与验收方式 | `DELIVERED`，任务分支验收 |
| 受测代码提交 | `d421054` |
| 基线 | `main@f43a516e8e64610d4c64682291f5541ddc5f2c11`，上一正式版本 `v1.7.1` |
| 分支 | `codex/feature-journal-calendar-20261208` |
| worktree | `/Users/weifei/.codex/worktrees/journal-calendar/we-note` |
| 影响端 | Web、macOS 桌面及移动端共享的目录和个人设置 |

## 用户原始需求

> 我想做一个日历在笔记左下，参考我发的截图。这个日历可以显示隐藏。点击日期月份与年可以生成对应的md文件。然后需要再个人设置指定日记所在目录。我希望日历可以有农历和节假日等信息

## 范围与验收条件

- [x] 目录树下方提供紧凑月历。周一开头，标出今天、周末和相邻月份日期，可翻月、回到今天，也可收起和恢复。刷新后记住显示状态。
- [x] 分别点日、月、年，在指定目录打开 `YYYY-MM-DD.md`、`YYYY-MM.md`、`YYYY.md`。首次点击创建，重复点击保留已有内容。翻页和「今天」只浏览。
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

## TDD 证据

- 基线执行 `node --test apps/web/tests/journal-calendar.test.mjs`，退出 1，日期模型尚不存在。
- 基线执行 `WENOTE_TEST_ORIGIN=http://localhost:18969 node apps/web/tests/journal-calendar.mjs`，退出 1，真实 Chrome 登录并打开测试库后，找不到「日记日历」区域。
- 加入外部移动用例后，Web 日历回归退出 1，旧列表里的文件 ID 指向了归档文件。修复后同一测试退出 0，保留归档笔记并在配置路径新建年记。
- 安装版增加「移走正在打开的日记后再次点击当天」后，`node apps/web/tests/macos-local-test.mjs` 退出 1，原路径等待超时。现核对磁盘路径和内容哈希，同一测试退出 0。

## 实现与自审

日历位于共享侧栏的目录树下方。桌面宽屏保留三栏宽度，目录抽屉和手机目录页沿用同一组件。日历图标收起面板，收起后保留「日历」按钮。年和月各有独立按钮，翻月及「今天」只更新视图。在节日或节气日期优先显示名称，悬停可读完整公历、农历和休班说明。日期取设备当地的日历日，载入的农历模块按民用日期逐日计算。

节日数据来自锁定的 `lunar-typescript@1.8.7`，随客户端打包。中国大陆的放假与调休安排收录至 2027 年，节日与节气可继续独立显示。后续调休表通过依赖升级更新。2026 年国庆假期与 10 月 10 日补班已对照国务院办公厅通知，库的 2027 年春节数据也有样例断言。[国务院办公厅 2026 年放假通知](https://www.beijing.gov.cn/zhengce/zhengcefagui/qtwj/202511/t20251104_4257286.html) · [依赖的版本记录](https://github.com/6tail/lunar-typescript/blob/master/CHANGELOG.md)

目录按本机的服务端、账号和笔记库分别保存，显隐按当前浏览器或安装版保存。同一浏览器窗口间通过存储事件更新。选目录使用 Ant Design `Form`、`AutoComplete` 和 `Button`，支持输入新路径及留空选择根目录。日记以空 Markdown 创建，可直接编辑。修改目录后原文件留在旧目录。

自审核对了重复点击、竞态、错误返回、已有正文版本、草稿确认、跨库导航与阅读保护。Web 与本地共用只创建新文件的写入约定。其他窗口先写入目标时重新读取并打开已有文件。文件管理器移走本机日记后，再点原日期能在原路径创建。桌面保留仍与磁盘版本一致的打开文档及草稿。对受保护路径沿用笔记库的解锁弹窗，验证成功后按实际路径创建或打开。检查浅深色截图后调整今天在已选状态时的底色优先级。

## 回归与交付环境

以下浏览器测试在任务 worktree 的构建产物上执行。`WENOTE_TEST_ORIGIN` 为 `http://localhost:18969`。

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

### 人工验收

1. 登录「日历验收」，点左下日历中的 2026 年 12 月 8 日，查看已有示例正文。点月份和年份生成月记与年记，再点同一项检查内容。
2. 点日历图标收起，刷新并点「日历」恢复。用箭头翻月或用「今天」返回，查看 2026 年 12 月 22 日的冬至、2026 年 10 月 10 日的「班」。
3. 进入头像中的「个人设置 → 日历与日记」，选「工作/复盘」或输入新目录并保存。点另一天，查看文件列表和文档标题里的实际路径。

视觉核对覆盖 1360px 桌面、1040px 紧凑窗口和 390px 手机目录、浅深色。移动端验收范围为共享前端的手机布局与导航。本轮未制作 Android/iOS 安装包，未做手机真机验收。任务 worktree 的 `dist/local/journal-workspace.png`、`journal-calendar.png`、`journal-settings.png` 为实际登录后的页面截图。
