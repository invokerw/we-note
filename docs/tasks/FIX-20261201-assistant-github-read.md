# 助手跨端读取公开网页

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

## 返工范围与验收条件 · 2026-12-01

状态 CHANGES_REQUESTED → IN_PROGRESS。用户要求提供适用于各种网页的通用读取方案，覆盖 WeNote 全部客户端。上一轮的域名适配只覆盖 GitHub。

- 网页端通过已登录的 WeNote 同源 API 请求公开 HTTP(S) 页面。Windows、macOS、Linux、Android 与 iOS 通过共享 Tauri 命令在设备侧读取，本地笔记库也可使用。
- 共享正文解析、HTML、Markdown、纯文本、JSON 和 XML 支持，保留来源、大小与超时限制、取消、来源核验。以没有开放 CORS 的普通内容站点和原反馈的 GitHub URL 为验收样例。
- 两种传输均逐跳检查目的地址，限制解析结果为公网地址，读取请求独立于 WeNote 会话和模型密钥。测试登录约束、重定向、媒体类型、失败提示和读取界限。
- 对照 v1.0.0，仅新增只读 HTTP 接口和客户端读取命令，先升级 Web/API，再更新原生客户端。回滚到原构建即可，无数据库迁移或最低版本调整。独立测试服务、各端共用代码的测试以及可在本机构建的客户端产物在本任务交付。

## 通用版本交付 · DELIVERED

网页端登录后调用同源 `POST /api/v1/me/webpage`。所有桌面和移动客户端通过 Tauri `read_webpage` 在本机下载。两条路径均直接请求用户指定的 URL，GitHub 仓库和发布页也直接读取。GitHub REST API 保留其响应格式协商。每次跳转检查协议、主机及实际连接的 IP，使用同一份非公网地址表，出站不附带账号和模型凭据。每次读取限时 25 秒，最多五次跳转、150 万字节，超长正文最多交给模型 12 万字符并标明截断。正文解析使用 parse5，支持字符集、HTML 实体、段落、标题，以及文本、Markdown、JSON、CSV、XML。页面要求登录、验证码或只在执行脚本后生成的正文超出此次静态读取能力。

### 验证

- 红阶段 `go test ./internal/httpapi -run TestPublicPage` 退出 1，公网判定与接口缺失。`node --test --test-name-pattern='arbitrary cross-origin' apps/web/tests/assistant-web-search.test.mjs` 退出 1，同时暴露普通 fd 开头域名被误判为内网。自审补测重定向、上限、字符编码和脚本空页，去掉 GitHub 网页 URL 改写并实测仓库首页。
- `apps/web` 下运行 `node --test --test-concurrency=1 tests/*.test.mjs` 全部 42 项通过。Web 和桌面两种 Vite 入口构建成功。`services/api` 下 `go test ./...`、`go vet ./internal/httpapi` 通过。`cargo test --locked --offline -p wenote-desktop --lib` 通过，另行执行的联网测试 `cargo test --locked --offline -p wenote-desktop read_real_public_document -- --ignored` 通过，原生 Rust 传输读取到 RFC 9110 正文。
- Chromium 登录测试服务并请求 GitHub 仓库、Example Domain、RFC 9110、W3C PNG 规范，核对标题、正文和截断。另用可重复的模拟模型响应从实际聊天界面发送问题，确认工具调用已登录接口、真实站点的正文返回模型、界面继续显示回答。测试脚本在 worktree 的 `dist/acceptance/general-web.mjs` 与 `dist/acceptance/general-chat.mjs`，不依赖用户密钥。
- macOS arm64 `tauri build --debug --bundles app`、Android ARM64 `tauri android build --ci --apk --debug --target aarch64`、iOS ARM64 模拟器 `tauri ios build --ci --debug --target aarch64-sim --no-sign` 均成功。iOS 首次归档选用了命令行工具目录，通过任务环境的 Xcode 路径重试成功。Windows x64 通过 `cargo check --offline --locked --target x86_64-pc-windows-gnu -Zbuild-std=std,panic_abort -p wenote-desktop`，Linux 复用同一命令入口，未在 Linux 或移动真机运行聊天。

### 在原 worktree 验收

- 浏览器打开 `http://localhost:24864`，注册普通测试账号并建库，在助手里授权只读、启用网络搜索，发送原问题或公开文章 URL。服务 PID 66125，日志 `dist/local/server.log`，数据库/附件 `services/api/data/`，健康检查 `/healthz` 为 ok。停止命令 `./scripts/local.py stop`。
- macOS 验收包 `target/debug/bundle/macos/WeNote.app`，Android 验收包 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`，iOS 模拟器包 `apps/client/src-tauri/gen/apple/build/arm64-sim/WeNote.app`。可沿用现有模型设置，移动及桌面读取网页在设备上完成。分支保留，等待验收。

## 用户验收

2026-12-01，用户确认“验收完毕”，通用网页读取版本 `183fb94` 进入 `ACCEPTED`。

## 合并与清理

2026-12-01 18:40（上海时间）完成清理，状态 `MERGED`。本地 `main` 快进到 `c10652d`，已确认验收提交 `183fb94` 在其历史中。集成前后应用与服务端代码一致，网页读取的 14 项前端用例与服务端聚焦测试通过。任务服务与 Vite 均已停止，原 worktree 和任务分支已移除。验收包、功能概览、验证脚本、测试数据和日志归档在 `dist/acceptance/FIX-20261201-assistant-github-read-183fb94/`。
