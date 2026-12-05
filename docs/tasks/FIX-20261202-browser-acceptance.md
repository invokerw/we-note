# 三平台浏览器验收失败

用户要求「看下验收失败原因，进行修复」。基线 `main` 的 `ef6826e`，影响 Web 和桌面客户端验收。分支 `codex/bugfix-browser-acceptance-20261202`。

Actions 46796622093 中 Windows 的跨标签写入未返回 `EDITOR_DIRTY`，macOS 取消重命名后编辑器显示 `originalunsaved edits`，Linux 在重载后找不到模型设置按钮。验收覆盖正确替换正文、活跃编辑保护、冲突后草稿恢复、重载后打开模型设置，以及完整三平台 CI。以 v1.2.0 为兼容基线，本轮沿用现有文件及数据格式，升级和回滚均可使用原数据。

在资料 `/api/v1/me` 延迟时仍允许打开和编辑文件，但原 Web 草稿锁依赖资料中的邮箱。修复前使用已进入未保存状态的编辑页执行 `node apps/web/tests/client-mcp.mjs`，实际返回 `undefined`，预期为 `EDITOR_DIRTY`。新实现从库 ID 登记并检查草稿锁，同时保留账号作用域的锁。回归断言工具请求被拒绝且服务端仍保留原文。

延迟笔记库列表后，旧助手用例在 `assistant-ui.mjs` 处等待模型设置超过 10 秒。沿用 v1.2.0 标签中等待助手开关可见的修正。macOS 日志中的旧正文仍位于新输入前，本机原断言未稳定失败。恢复用例改为等待原文、聚焦并使用 CodeMirror 的全选命令替换，随即检查正文，再走取消重命名、冲突恢复和保存流程。

`npm run build --prefix apps/web` 和 `git diff --check` 退出 0。在隔离验收服务用 Chrome 运行 `client-mcp.mjs`、`recovery.mjs` 和 `assistant-browser.mjs`，包含延迟请求的三项回归均退出 0。

macOS 本地执行 `npm run build:desktop --prefix apps/web` 和 `WENOTE_API=./dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 均退出 0，完整浏览器验收覆盖真实 API、双设备同步、编辑器、MCP、助手及插件。

用户确认合并并发布。`3b2d813` 的 [Windows、macOS 和 Linux 验收](https://github.com/invokerw/we-note/actions/runs/46802164855) 全部通过，已快进合入 `main`。
