# 右下角保存成功提示自动关闭

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261204-save-notice-timeout` · `bugfix` · 2026-12-04 |
| 状态 | `MERGED` · 受测提交 `caaedf9` 已在集成提交 `0302ff1` 合入本地 `main` |
| 影响端 | Web 与桌面、Android、iOS 共用的本地工作区 |
| 基线 | 本地 `main@02abf870019edeb15cdb9f61a1a7107469698541` |
| 原任务分支 | `codex/bugfix-save-notice-timeout-20261204`（已删除） |
| 原工作树 | `/Users/weifei/code/we-note/.worktrees/FIX-20261204-save-notice-timeout`（已清理） |

## 用户反馈与复现

> 右下角 已保存到 文件地址，这个提示好像不会自动关闭。你检查一下

在桌面笔记库打开文件，点「更多操作 → 下载原文件」。旧客户端持续显示「已保存到」和完整路径，直到另一条消息将它替换或切换笔记。网页编辑器的「已保存新版本」也一直停留，需手动关闭。两个入口都用字符串保存当前消息，只有显示和清空操作。

## 验收条件

- [x] 安装版下载原文件、网页保存笔记后均显示原有回执，约 3 秒后自动关闭。连续收到相同文案时，从最近一次成功开始计时。
- [x] 保存后收到写入失败回执时，错误持续可读。手动关闭、切换笔记和卸载工作区会清理上一条成功回执的计时器。
- [x] 提示消退时编辑器保持原位置和输入焦点。网页的「关闭提示」按钮可以提前关闭消息。

计时仅作用于工作区右下角已标为成功的保存回执。`WorkspaceShell` 的 Ant Design `ConfigProvider` 与 Mantine `AppShell.Main` 提供现有主题及布局，消息继续在 `role="status"` 播报区呈现。默认时长取已有普通操作完成提示的 3 秒。

## 兼容性、升级与回滚

以 `v1.4.0` 的笔记、附件引用、同步协议和账号配置为基线，变更位于前端内存中的提示状态。升级时部署新 Web 静态资源或安装含此工作区的客户端。回滚时换回上一版静态资源或客户端即可继续使用原数据。发布配置的默认最低客户端版本为 `1.1.0`，沿用现有升级提示策略。桌面回归还覆盖了读取 v1.4 账号配置以及已有笔记的编辑、原文件下载和同步。

## 开发与验证

2026-12-04 从本地 `main` 建立任务分支，登记 `PLANNED`，确认复现入口后转为 `IN_PROGRESS`。先构建基线 Web 与桌面前端，再从正常的保存与下载入口运行回归。

| 命令 | 退出 | 观察结果 |
| --- | --- | --- |
| 基线 `node apps/web/tests/desktop-storage.mjs` | 1 | Chrome 使用原生接口夹具连续下载「草稿.txt」，第二次回执显示超过 3 秒后，等待完整 Windows 路径提示消失超时。 |
| 基线 `WENOTE_TEST_ORIGIN=http://127.0.0.1:18958 node apps/web/tests/phase1.mjs` | 1 | 保存 Markdown 新版本后，提示在 6 秒内始终可见。 |
| 修复后重跑上述两项 | 0 | 相同路径再次导出后重新计时。模拟磁盘空间不足后，推进 4 秒错误仍可读。网页回执到期消失，后续下载、分享、版本历史与还原通过。 |
| `npm run build --prefix apps/web` 和 macOS 打包中执行的 `npm run build:desktop` | 0 | Web 与安装版生产前端通过 TypeScript 检查和 Vite 构建。 |
| `node --test --test-concurrency=2 tests/*.test.mjs`（`apps/web`） | 0 | 50 项前端单测通过。 |
| `WENOTE_API=dist/local/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs --browser` | 0 | 桌面、Android 入口及网页端到端流程通过，含两项新增断言、旧账号恢复、保存失败、同步、文件操作和插件。 |
| `node --test --test-concurrency=2 apps/web/tests/ios-entry.mjs apps/web/tests/desktop-updater.mjs` | 0 | iOS 窄屏入口和桌面更新前保存流程通过。移动端使用浏览器原生接口夹具。 |
| `python3 dist/local/check-native.py` | 0 | 在独立 macOS WKWebView 测试进程中加载同一前端产物，加测试驱动后登录任务服务器。通过「下载原文件」实际写出 42 字节的示例，核对完整路径及正文后清理测试副本。从观察到提示到提示移除实测 2,996 毫秒。 |

验收账号在 Chrome 1040 × 780 深色窗口实测，通过登录表单打开示例，快捷键保存后等待编辑器重新获得输入焦点。消息消退前后正文框坐标和焦点一致，第二次保存后可用「关闭提示」提前收起，已还原示例正文。首次检查在保存临时锁定编辑器时取样过早，调整为等待已有的输入恢复流程后复测通过。

## 自审

已逐一核对正文与插件保存、下载原文件、正文附件和受保护导出的成功回执。成功类型由写入完成的调用方指定，每次回执都有单独的消息对象。新消息会清理旧计时器，定时回调也会核对当前消息，防止旧回调清掉新消息。错误、上传进度、对话框内的状态和批量操作保留各自的既有反馈方式。自审覆盖新增文件、完整工作树差异和两条已接入桌面端到端入口的回归。

重新打包后，验收包与原生测试进程加载的生产静态资源逐文件哈希一致。`codesign --verify --deep --strict` 和 `git diff --check` 均退出 0。

## 交付时的验收环境

- 从任务树运行 `WENOTE_PUBLIC_URL=http://127.0.0.1:18958 ./scripts/local.py start --port 18958` 启动独立验收实例。地址 `http://127.0.0.1:18958`，PID `71598`。日志 `dist/local/server.log`，数据 `services/api/data/`。停止命令为 `./scripts/local.py stop`。
- 普通账号 `save-notice@example.invalid` 已通过网页登录并打开「保存提示验收 → 保存提示.txt」。网页入口 `http://127.0.0.1:18958/?vault=wrbp49pf&note=file_c5e2480aee112f9e58e908b1524398f7`，密码随本轮交付提供。
- Apple 芯片 macOS 验收包位于 `target/debug/bundle/macos/WeNote Save Notice.app`，可双击启动或从任务树运行 `open 'target/debug/bundle/macos/WeNote Save Notice.app'`。包标识 `com.wenote.desktop.localtest.savenotice`，默认连接本任务实例。在 `apps/client` 下使用以下命令构建。

```sh
./node_modules/.bin/tauri build --ci --debug --bundles app \
  --config '{"productName":"WeNote Save Notice","identifier":"com.wenote.desktop.localtest.savenotice","plugins":{"wenote-local-test":{"port":18958}}}' \
  -- --offline --locked
```

打开样例后点「更多操作 → 下载原文件」，观察完整保存地址及自动关闭。网页可在同一篇笔记中编辑并保存，观察右下角的「已保存新版本」。

## 本轮交付

2026-12-04 `IN_PROGRESS` → `DELIVERED`。已在任务分支提交受测代码 `caaedf9`。`git diff --cached --check` 通过，验收服务的 `/healthz` 返回 `ok`。当时保留任务工作树、应用和示例笔记供用户验收。

## 用户验收

2026-12-04 用户确认「验收完毕」，任务由 `DELIVERED` 转为 `ACCEPTED`。受测代码为 `caaedf9`，任务分支的交付记录为 `9e7c663`。

## 合并与清理

2026-12-04 16:08（上海），任务由 `ACCEPTED` 转为 `MERGED`。在原任务分支集成 `main@360ce60` 时，保留了开发账本中的两项验收记录。集成提交 `0302ff1` 的代码和测试与受测提交 `caaedf9` 一致。重新运行桌面下载回归 `desktop-storage.mjs`、网页保存回归 `phase1.mjs` 和 50 项前端单测，全部通过。本地 `main` 已快进至 `0302ff1`，并用 `git merge-base --is-ancestor` 核实受测提交和验收记录均已合入。

归档文件已与任务工作树逐文件核对 SHA-256，macOS 应用通过 `codesign --verify --deep --strict`。客户端、服务端程序和验证记录保存在[本机验收归档](../../dist/acceptance/FIX-20261204-save-notice-timeout-caaedf9/)中。

验收服务已停止，已核实 `127.0.0.1:18958` 的监听和 PID 记录均已清除。归档的 80 个数据文件与停服后的原件一致，SQLite 完整性与外键检查通过。已核实原任务工作树和本地任务分支均已删除。
