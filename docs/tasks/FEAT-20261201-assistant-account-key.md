# 个人助手账号密钥与搜索模型设置

2026-12-01，`feature`，影响 Web、桌面、Android、iOS 的共用模型设置。基线 `main` 的 `13e91bd`，任务分支 `codex/feature-assistant-account-key-20261201`，worktree `/Users/weifei/code/we-note-assistant-account-key`。

> 去掉吧，我们是以账号为体系的

## 范围与验收条件

- 从「笔记助手 → 模型设置」的 Ant Design 弹窗移除「在本机记住密钥」。使用原有 ConfigProvider 和表单布局。
- API Key 由账号保存，客户端仅在当前会话中按账号和模型服务地址使用。新设备能恢复和聊天，清空并保存后可跨设备删除。纯本地入口的密钥只在会话内有效。
- 读取旧账号的本机模型配置时清除旧密文，保留模型元数据。已同步的账号以服务器配置为准，仅在旧设备保存过的密钥需要重新填写。保留原生客户端用于保护登录会话的设备密钥。

- 在模型设置启用网络搜索时，使用弹窗草稿中的地址和 Key 请求该凭据可访问的模型目录，使用 Ant Design `Select` 选择搜索模型并保留「使用当前聊天模型」默认项。
- 区分服务声明支持、不支持和仅提供模型 ID 的情况。后者由用户选择后单次验证 Responses 的 `web_search`，通过才应用选择。切换地址或 Key、关闭弹窗、请求失败及过期响应均不能串用旧列表或密钥。验证进行中要有反馈，错误可重试。
- 验收覆盖旧版已配置的搜索模型、保存与重新打开、请求中实际使用选中的模型、密钥跟随账号恢复，以及宽窄屏的选择和返回。

## 兼容与交付计划

正式版本基线 `v1.0.0`。沿用既有服务器账号设置接口、数据库和最低客户端版本。升级 Web 或原生前端后打开笔记库，检查账号恢复与旧缓存清理。回滚可换回旧客户端，已同步的密钥可从账号恢复。发布清单列入模型设置简化和仅本机存储用户的重新录入说明。

## 开发记录

2026-12-01 `PLANNED` → `IN_PROGRESS`。先用旧缓存验证清理行为，再运行助手单测、真实浏览器跨设备回归及 Web、原生共用前端构建，在独立本地服务交付验收。

## 测试与自审

- 红阶段运行 `node --test apps/web/tests/assistant-credentials.test.mjs`，退出 1。用旧版格式加载账号配置后，本机仍然留有 `savedKey`。
- 移除勾选项及助手的加解密路径，保留地址与账号隔离。自审检查了设置弹窗、模型列表、发送和测试连接四处调用。账号设置恢复现为同步更新内存，网络响应仍由面板的存活检查拦截。原生登录加密另有调用方，保留共用设备密钥。
- `node --test apps/web/tests/assistant*.test.mjs` 退出 0，21 项通过，含旧缓存清理、账号与地址隔离、密钥轮换和清空。
- `WENOTE_TEST_ORIGIN=http://localhost:19545 node apps/web/tests/assistant-credentials.mjs` 和同一地址的 `assistant-browser.mjs` 均退出 0。Chrome 完成保存、重启、换账号、新设备恢复并聊天、跨设备清除、侧栏与窄屏回归。测试使用独立账号和模拟模型服务。
- `./scripts/local.py start --port 19545` 与 `npm run build:desktop --prefix apps/web` 退出 0。Web 产物在 `apps/web/dist`，桌面及手机共用前端在 `apps/client/dist`。`node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` 退出 0，验证浏览器模拟的移动端入口，未在手机真机上运行。
- 完整差异已自审，`git diff --check` 通过。

## 验收

在 `http://localhost:19545` 注册账号、创建笔记库，展开笔记助手并打开「模型设置」。填写模型服务地址和 API Key 后保存，在无痕窗口用同一账号重新打开，检查密钥已恢复。清空并保存后，在第一个窗口重新展开助手核对结果。

独立服务 PID `47141`，健康检查 `curl -fsS http://localhost:19545/healthz` 返回 `ok`。日志 `dist/local/server.log`，数据目录 `services/api/data`，可在任务 worktree 运行 `./scripts/local.py stop` 停止服务。

2026-12-01 `DELIVERED`。受测提交 `8e447c6`，任务分支和独立服务保留，等待用户验收。

## 2026-12-02 验收反馈与需求变更

> 关于个人助手的设置界面。之前说的在本机记住秘钥单选框没有删除，现在删除一下。然后搜索模型是否可以做成下拉菜单，让自己可选支持当前地址与key支持搜索的模型。而不是自己填

`CHANGES_REQUESTED` → `IN_PROGRESS`。主工作区 `805bb7b` 仍显示本机记忆勾选项，原任务交付分支 `3ca44d5` 已移除该项，但搜索模型还是文本框。本轮沿用原 worktree，同步本地主线，再补助手目录和真实页面回归。通过后在此分支构建 Web、安装版共用前端和本机验收入口。

现有服务器账号设置以 `webSearchModel` 字符串存放选择，空值表示跟随聊天模型。本轮沿用该格式，用上一版设置验收加载与回存，前端可独立升级或回滚。最低客户端版本沿用服务现有配置。

- 同步 `main` 到任务分支 `7d200ba`，开发账本冲突保留了两侧的任务条目。
- 红阶段 `node --test apps/web/tests/assistant-catalog.test.mjs apps/web/tests/assistant-web-search.test.mjs` 退出 1。目录解析丢弃搜索能力，且缺少对工具调用的验证。`WENOTE_TEST_ORIGIN=http://localhost:19545 node apps/web/tests/assistant-credentials.mjs` 退出 1。Chrome 在旧界面找不到“搜索模型”下拉框。

### 第二轮实现与自审

- 在「笔记助手 → 模型设置」勾选网络搜索后自动采用 Responses 协议。`Choice` 复用工作区 Ant Design `Select`、`ConfigProvider` 和现有 Mantine 布局。搜索模型默认跟随聊天模型，选择器聚焦后才读取当前草稿连接的 `/models`。明确声明支持的模型可直接选择，其他候选在选中时发送一次固定的公开查询。验证必须取得已完成的 `web_search_call`。页面在待验证分组提示调用次数和可能计费。
- 换地址会清空草稿 Key。换地址或 Key 都会清空旧搜索模型并取消旧目录和验证请求。已存的旧模型在原连接继续回显，打开设置和读取目录均不会自动发送搜索请求。保存前取消弹窗会丢弃本轮编辑。
- 自审发现安装版的目录走原生 IPC，而旧搜索实现从 WebView 直接请求。`node --test --test-name-pattern='native model verification' apps/web/tests/assistant-web-search.test.mjs` 先退出 1，随后接入同一个 `modelFetch`。原生传输以可选参数协商 JSON 搜索响应，聊天继续请求流式响应。浏览器和原生都禁用模型请求重定向。
- 自审还发现选择默认项会清除鉴权错误的重试按钮，以及无效目录 JSON 会在错误消息中带出服务返回的部分原文。真实浏览器及目录单测分别复现后修复。目录与验证结果分别保留错误，格式错误只显示本地提示。

### 第二轮验证与交付

| 运行命令 | 结果 |
| --- | --- |
| `node --test apps/web/tests/assistant*.test.mjs` | 退出 0，29 项通过，含模型能力、验证返回值、账号恢复、旧本机密文清理与原生 IPC。 |
| `WENOTE_TEST_ORIGIN=http://localhost:19545 node apps/web/tests/assistant-credentials.mjs` | 退出 0。Chrome 验证旧版模型回显、凭据轮换、鉴权失败后重试、单次验证、取消过期验证、空目录、默认项、保存和重开。真实聊天入口调用模拟模型网关，聊天请求使用 `chat`，搜索请求使用选择的 `private-alias` 和同一把 Key。宽屏及 390px 深色布局、Escape 和移动端返回事件均通过。 |
| `WENOTE_TEST_ORIGIN=http://localhost:19545 node apps/web/tests/assistant-browser.mjs` | 退出 0，复测聊天模型、流式对话、工具调用、草稿与窄屏。 |
| `cargo test --offline --locked -p wenote-desktop --lib model::tests --quiet` | 退出 0，3 项真实 HTTP 回环测试核对目录、JSON 搜索、流式聊天的认证和响应格式。 |
| `go test -count=1 -run Assistant ./internal/httpapi`（`services/api`） | 退出 0，账号助手设置接口回归通过。 |
| `VITE_WENOTE_CLIENT_VERSION=1.2.1 npm run build --prefix apps/web` | 退出 0，网页产物 `apps/web/dist`。 |
| `npm exec -- tauri build --ci --debug --bundles app`（`apps/client`，设置客户端版本 `1.2.1` 和本机签名配置） | 安装版共用前端 `apps/client/dist` 和 Apple Silicon 应用 `target/debug/bundle/macos/WeNote.app` 构建通过。首次打包缺 ICNS，按仓库发布流程从现有图标生成后重建。`codesign --verify --deep --strict target/debug/bundle/macos/WeNote.app` 退出 0。 |
| `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` | 均退出 0。使用生产前端与模拟原生接口，本轮移动端验收范围为浏览器模拟入口。 |

本轮兼容基线为 `v1.2.1`。与该标签对照，服务端助手存储及接口文件一致。浏览器用上一版可手填的 `webSearchModel` 配置验证读取、原值回存及改选。升级时替换 Web 静态文件或客户端包即可，服务器沿用现有数据库与客户端版本门槛。回滚可恢复 `v1.2.1` 客户端，账号内继续保有模型 ID 和加密 Key。发布清单列入搜索选择器、按需验证、安装版模型直连和旧本机凭据重新录入说明。

在本 worktree 运行 `./scripts/local.py start --port 19545` 的独立实例，PID `9479`，数据目录 `services/api/data`，日志 `dist/local/server.log`。停止命令为 `./scripts/local.py stop`。验收登录入口 `http://localhost:19545/?vault=paxs62jn`，普通账号 `assistant-review-1202@example.invalid` 已通过网页登录并打开模型设置，密码随交付消息提供。打开「笔记助手 → 模型设置」，填入模型地址和 Key 后启用网络搜索，展开选择器，选择模型并保存，重新打开确认选择。

2026-12-02 `DELIVERED`。受测提交 `2e2eab3`，分支 `codex/feature-assistant-account-key-20261201`。第二轮 `git diff --check` 与 `git diff --cached --check` 均退出 0，保留原 worktree 和上述验收环境，等待用户确认。

## 用户验收与合并

2026-12-02 `ACCEPTED`。用户确认“验收完毕”。本轮受测提交 `2e2eab3` 包含移除「在本机记住密钥」以及按当前服务地址和 API Key 选择搜索模型两项改动。

2026-12-02 16:01（北京时间）`MERGED`。本地 `main` 从 `e4cb4a6` 快进到验收记录提交 `ccb3fc7`。已核对受测提交 `2e2eab3` 和 `ccb3fc7` 均在 `main` 历史中。在 `main` 重跑 `node --test apps/web/tests/assistant*.test.mjs`，29 项全部通过。

- macOS 验收版归档到主工作区 `dist/acceptance/FEAT-20261201-assistant-account-key-2e2eab3/WeNote.app`。归档签名验证通过，主可执行文件的 SHA-256 与受测版本一致。
- 验收账号已保存助手配置。停止服务后将验收数据保存在主工作区 `dist/acceptance-data/FEAT-20261201-assistant-account-key-2e2eab3/`，仅当前系统用户可访问。已核对文件内容和 SQLite 完整性。
- 已停止本任务的服务并确认端口 `19545` 已释放，原任务 worktree 和本地任务分支均已删除。
