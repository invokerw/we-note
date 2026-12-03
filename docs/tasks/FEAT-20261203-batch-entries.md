# 文件与文件夹批量选择和移动

- 类型为 feature，影响 server、Web、桌面、Android 和 iOS。用户要求设计并实现符合各平台文件管理器习惯的混选和快捷移动。
- 2026-12-03 `PLANNED`。已确认的[需求设计](../文件夹与文件的批量选择和移动设计.md)随基线 `79ba34d` 登记。任务分支 `codex/feature-batch-entries-20261203`，worktree 为 `.worktrees/feature-batch-entries-20261203`。
- 2026-12-03 `IN_PROGRESS`。用户确认开始开发，在任务分支验收。验收范围为设计末尾的十一组场景，包括平台手势与焦点、部分失败重试、撤销、空目录、草稿以及两台设备的文件身份。
- 计划用 Node 测试选择和路径规划，用 Go 和 Rust 测试存储、离线同步，用浏览器验收共享列表。Web 和安装版均从本 worktree 构建，独立实例使用 `19763` 和任务内的数据目录。
- 兼容基线为正式版本 `v1.3.1`。沿用文件、版本、回收站及幂等存储；先备份数据库和对象目录再升级服务。回滚可切回上一版二进制，必要时恢复配套快照。原单项接口继续可用，客户端最低版本沿用现有配置。

## 测试记录

首轮红灯。`node --test apps/web/tests/batch-entries.test.mjs` 缺少批量选择与规划模块（1），`go test ./internal/httpapi -run TestBatchEntriesReplayAndEmptyParent` 返回 404（1），`cargo test --offline -p wenote-sync --test two_devices --no-run` 缺少本地批量入口（101）。

2026-12-03 绿灯与自审。在 `LibraryPanes` 中将打开的正文、焦点起点和已选条目分开。各入口共用目录规划、草稿检查和逐项结果。服务端 `/entries` 按根条目提交事务，成功回执固定在该项 ID 上。本地笔记库在同一把同步锁内记录意图、写盘结果和已有文件的路径映射。

| 检查 | 结果 |
| --- | --- |
| Web 包 `node --test tests/*.test.mjs`，`npm run build` 与 `npm run build:desktop` | 50 项单测、类型检查与两种客户端构建通过。 |
| 服务端 `go test ./...`，同步库 `cargo test --offline -p wenote-sync` | 通过。Go 用真实数据库验证混合成功与冲突、同 ID 重发、空目录标记、逆向移动和文件身份。 |
| `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` | 通过既有与新增浏览器回归。两台独立设备同步验证完全相同内容的文件在离线移动、编辑和重启后分别保留原 ID。 |
| `WENOTE_TEST_ORIGIN=http://localhost:19763 node apps/web/tests/batch-library.mjs` | 通过桌面混选、排序范围、框选、搜索父子折叠、两种系统的剪贴板、拖放、草稿、移动和撤销、建组、同名、回收站与三种移动端布局。模拟响应丢失后仅重放原请求，逆向移动保留已有占用者。 |
| 旧版数据库升级与回滚 | 使用 `v1.3.1` 服务创建库和正文，任务服务打开同一目录并移动，随后老版本服务成功登录、按原 ID 读取原文和新路径并列出空目录标记。 |

自审发现已移动的本地文件在首次同步前无法按新路径取得原 ID。补充的双端测试先得到 `None`，修正离线目录查询后通过。针对进程在移动与回执之间退出、同内容文件替换原路径，新增本地恢复与撤销身份测试并通过。复查拖入正文、已选项与范围起点的独立性、撤销时占用的原路径和新建文件夹内后来加入的文件，修正事件作用域、无覆盖发布和新文件夹所有权判断。服务端 schema 与客户端最低版本配置沿用 `v1.3.1`。本任务在任务分支验收，正式 release 随后按仓库发布流程处理。

界面自审补充。在验收账号上实际查看三栏工作区时，已读行和已选行使用了相近的底色。为正在打开的行补上「阅读中」文字。`batch-library.mjs` 新断言先因缺少标识而失败，修正后全套批量浏览器用例通过。保留 `dist/local/混选验收.png` 供比对。
