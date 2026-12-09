# 修复 Windows 笔记助手凭据验收的启动超时

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FIX-20261209-windows-acceptance` |
| 类型和影响端 | `bugfix`，Web 与桌面浏览器验收 |
| 登记日期和状态 | 2026-12-09，`MERGED` |
| 基线 | `main`，`56d16a8819c8f7bbdd9ceaf0ae1df40284be2701` |
| 验收分支 | `codex/bugfix-windows-acceptance-20261209` |
| 任务工作区 | 已随验收归档清理 |

## 问题

修复 `main` 提交触发的独立 Windows 桌面和网页验收在笔记助手凭据用例中的启动超时。

两次 Windows 作业都在 `assistant-credentials.mjs` 重启 Chrome 后打开笔记库时，等待 `load` 超过 5 秒。第一次出现在首个账号启动时，第二次出现在同一账号换新设备配置目录时。[首次失败](https://github.com/invokerw/we-note/actions/runs/48211692237/job/147989254025) · [再次失败](https://github.com/invokerw/we-note/actions/runs/48211692237/job/147997345883)

## 目标与验收条件

- [x] 用可控的资源加载顺序复现旧验收超时，保留自动回归覆盖。
- [x] 每次启动都等待笔记库中的“展开笔记助手”入口可见，为冷启动提供有界等待。普通操作保留原有超时。
- [x] 原有账号隔离、新设备恢复、模型调用及跨设备清除凭据断言全部通过。
- [x] 在任务分支通过 GitHub Actions 的 Windows 完整桌面和网页验收，核对 macOS 和 Ubuntu 同一矩阵的结果。

## 兼容性和回滚

改动范围为浏览器验收脚本。最近的正式版为 `v1.8.0`。服务协议、客户端版本门槛和数据格式沿用基线。回滚入口为撤回本次验收脚本改动。

## TDD 与交付记录

| 日期 | 状态 | 证据 |
| --- | --- | --- |
| 2026-12-09 | `PLANNED` | 以 `main` 失败提交创建任务 worktree，登记需求与验收条件。 |
| 2026-12-09 | `IN_PROGRESS` | 核对两份 Windows 作业日志，定位到同一个 `page.goto` 调用。 |
| 2026-12-09 | 红 | `node apps/web/tests/assistant-credentials.mjs`（`WENOTE_TEST_ORIGIN` 指向本地测试服务）退出 1。在新配置目录中延迟一张图片响应，原导航报 `page.goto: Timeout 5000ms exceeded`，等待 `load`，与两次 CI 报错相同。 |
| 2026-12-09 | 绿 | 同一命令连续 3 次退出 0。启动时给 `DOMContentLoaded` 和助手入口可见各 30 秒，常规交互沿用 5 秒。 |
| 2026-12-09 | 自审与复测 | 把新设备的服务地址和 API Key 断言移到释放图片之前，确认设置弹窗可操作且 `document.readyState` 仍为 `interactive`。最终脚本再连续运行 3 次，均退出 0。路由在 `finally` 中放行。 |
| 2026-12-09 | 配套检查 | `python3 scripts/local.py start --port "$test_port"` 和 `npm run build:desktop --prefix apps/web` 均退出 0。`node --test apps/web/tests/mcp-tools.test.mjs apps/web/tests/assistant.test.mjs` 通过 8 项，`node --check apps/web/tests/assistant-credentials.mjs` 和 `git diff --check` 均退出 0。 |
| 2026-12-09 | 本机完整验收 | `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 退出 0，通过 Rust 集成测试和全部浏览器脚本，含凭据和搜索模型设置。 |

## 任务分支验收

受测修复提交为 `05238222a83d8c0ec1fd648f7a9024212dce3dd0`。Windows 首次运行在 11 分 32 秒内完成，`node tests/e2e/desktop.mjs --browser` 通过凭据、新设备恢复、聊天与其后全部浏览器用例。Ubuntu 首轮通过。[Windows 作业](https://github.com/invokerw/we-note/actions/runs/48217889888/job/148010313369) · [Ubuntu 作业](https://github.com/invokerw/we-note/actions/runs/48217889888/job/148010313661)

同一矩阵的 macOS 首轮在 `gm.mjs` 等待 GM 邀请列表行时超时。该脚本在笔记助手凭据用例之前执行，该作业在同一提交上复验通过。[首轮日志](https://github.com/invokerw/we-note/actions/runs/48217889888/job/148010313738) · [macOS 复验](https://github.com/invokerw/we-note/actions/runs/48217889888/job/148015570804)

| 日期 | 状态 | 验收入口 |
| --- | --- | --- |
| 2026-12-09 | `DELIVERED` | 任务分支已推送，可在上述 Windows 作业展开 `Run node tests/e2e/desktop.mjs --browser` 核对输出。等待用户验收后合入 `main`。 |
| 2026-12-09 | `ACCEPTED` | 用户确认交付提交 `cdb12c4` 验收通过。该提交的 Windows、macOS 和 Ubuntu 均在首轮通过完整验收。[三平台作业](https://github.com/invokerw/we-note/actions/runs/48219737118) |
| 2026-12-09 11:45（上海时间） | `MERGED` | `main` 已快进至 `3db3c86`。交付提交 `cdb12c4` 的祖先检查通过，客户端、测试和 CI 配置的差异为空。 |

验收服务已停止，本地任务分支与 worktree 已清理。回归失败与通过日志、完整验收输出已归档在主工作区 `dist/acceptance/FIX-20261209-windows-acceptance-cdb12c4/`。

## 本地复验

在包含本修复的工作区运行下面的命令。聚焦脚本自行创建两个测试账号和临时 Chrome 配置目录。完整验收使用单独的临时服务、随机端口和临时数据库。

```sh
test_port=18881
python3 scripts/local.py start --port "$test_port"
WENOTE_TEST_ORIGIN="http://127.0.0.1:$test_port" node apps/web/tests/assistant-credentials.mjs
npm run build:desktop --prefix apps/web
WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser
```

示例端口可按需调整。用 `python3 scripts/local.py status` 查看服务，日志在 `dist/local/server.log`，数据在 `services/api/data/`。复验结束后可在同一工作区运行 `python3 scripts/local.py stop`。
