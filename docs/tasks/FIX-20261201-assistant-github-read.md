# 助手读取公开 GitHub 仓库与发布说明

## 反馈与复现

用户在本机安装的 WeNote 中让助手总结 invokerw/we-note 的功能并写 Markdown。聊天显示已读取网页、已搜索网络，又报告客户端无法访问和 HTTP 415，所贴对话没有正文。模型设置使用 Responses 协议与 gpt-6.2-sol 搜索。基线 main 13e91bd，任务分支 codex/bugfix-assistant-github-read-20261201，worktree 位于 /Users/weifei/code/we-note-assistant-github-read。

2026-12-01 登记 PLANNED，复现后进入 IN_PROGRESS。使用旧版请求头实测 GitHub 网站页面没有跨域允许头，GitHub README 与 release API 返回 415，raw README 为 200。使用相同服务、协议和搜索模型向提供方发出一次 web_search，收到 HTTP 200、web_search_call 和文本。

## 范围与验收

- 客户端网页读取工具从公开仓库首页读取默认分支 README，支持反馈中的文件页、raw URL、发布列表及相应公开 API 地址。返回可追溯的来源 URL，保留超时、取消和读取大小上限。模型凭据仅用于模型服务。
- 聚焦测试先复现端点与响应类型问题，运行 Web 单测、Web 和桌面构建，用真实仓库核对读取内容与 Markdown 生成。在任务 worktree 提供 macOS 验收产物。
- 本次交付覆盖共享客户端读取逻辑。验收以本机 macOS 和 Web 入口为主。

## 升级与回滚

对照 v1.0.0，本次只修改客户端请求公开网页的逻辑，沿用已有模型设置、账号、笔记数据及服务端协议。升级时替换客户端，复用现有服务与配置。回滚时打开旧版客户端。服务端最低支持版本、客户端门禁及数据恢复方式均沿用现有发布设置。

## 测试与自审

- 红阶段运行 `node --test apps/web/tests/assistant-web-search.test.mjs`，既有 10 项通过，新增仓库读取用例因原始 GitHub 页面跨域失败。修复后同一用例通过。
- 自审核对默认分支与指定 ref、raw 文件、README API、发布列表分页和 tag、原始引用链接，以及公开内容请求不会携带模型凭据。补测普通站点同形路径和二进制响应。统一按实际媒体类型选择解析方法。`git diff --check` 通过。
- 在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`，退出 0，40 项全过。从仓库根目录尝试运行同套件时，依赖 Web 工作目录的测试未能加载模块，按 Web 目录的标准入口复测通过。
- 在 `apps/web` 运行 `npm run build`，退出 0。在 `apps/client` 设置 `WENOTE_CLIENT_VERSION=1.0.0` 和 `VITE_WENOTE_CLIENT_VERSION=1.0.0`，运行 `npm exec -- tauri build --debug --bundles app` 并使用本地 bundle 配置启用 ad hoc 签名与 1.0.0 版本。桌面前端与 arm64 App 构建退出 0，`codesign --verify --deep --strict target/debug/bundle/macos/WeNote.app` 通过。
- 在隔离的 Chromium 会话调用产品的 `runTurn`，只开放网页工具，使用反馈中的服务和搜索模型作为聊天模型。读取真实 GitHub 仓库，五次网页读取成功，生成 2796 字符的 Markdown。文章位于 `dist/acceptance/WeNote-功能概览.md`。不使用用户笔记数据。
- 用 macOS 原生 WKWebView 和同一客户端实现分别读取仓库与发布列表，正文分别为 7180 和 77452 个字符。未在用户已登录的正式 App 中操作或替换其安装。

## 分支验收

状态为 DELIVERED。修复使用 GitHub 的公开内容地址与媒体类型，支持公开仓库首页、文件页以及发布列表、最新发布和标签页。其他站点的读取仍受站点自己的跨域策略约束。

在本 worktree 打开 `target/debug/bundle/macos/WeNote.app`（Apple Silicon 本机验收版），进入个人助手，用相同设置发送原提问，预期得到带来源的 Markdown 正文或建笔记预览。Web 和桌面共用此读取实现，本次未在移动设备上验收。服务端无需部署。等待用户在任务分支确认。
