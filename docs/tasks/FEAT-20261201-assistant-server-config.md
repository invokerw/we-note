# 个人助手配置和 API Key 随账号保存

| 项目 | 内容 |
| --- | --- |
| 任务 | `FEAT-20261201-assistant-server-config` · feature · 2026-12-01 |
| 影响端 | server / web / desktop / Android / iOS |
| 基线 | `main` · `9d1e947febb4cf9ef4f99e2b730bdfe8844f4437` |
| 验收分支 | `codex/feature-assistant-server-config-20261201` |
| worktree | `/Users/weifei/code/we-note/.worktrees/assistant-server-config` |

## 用户需求与验收条件

> 我现在觉得，个人助手的配置可以保存到服务器的用户数据中，但是界面不需要变。你看着修改下吧
>
> API key 也保存到服务器吧

- 登录后通过已有「笔记助手 → 模型设置」保存服务地址、接口协议、网络搜索设置和可选 API Key。在输入框旁选择模型时，服务器更新该账号的模型 ID。
- 同一账号在新设备展开助手时可以直接使用保存的配置和密钥。不同账号各自保存，切换服务地址会清空表单里的旧密钥。
- 服务器用部署的设置密钥以 AES-GCM 加密保存 API Key。清空字段后保存即可删除。「在本机记住密钥」控制该设备上的额外加密副本。
- 旧设备原有配置在账号首次保存之前仍可使用。打开设置确认并保存一次即可同步。纯本地模式继续使用设备设置。

## 实现与自审

2026-12-01 登记需求后，用户补充 API Key 也要随账号保存。通用插件设置会进入客户端缓存，因此使用独立的当前用户接口 `GET/PUT/PATCH /api/v1/me/assistant-settings`。读取响应带 `Cache-Control: no-store`。Web 和原生客户端均通过已登录的账号会话访问。

完整配置和密钥一起写入。切换模型的请求仅改变模型 ID，并检查服务地址及协议，避免旧设备切换模型时覆盖另一设备已更新的密钥。多次切换按选择顺序提交。恢复同一密钥时复用已有本机密文，避免重复展开助手触发其他标签页的配置变更事件。

异机恢复备份时，原部署的设置密钥不在备份包里。恢复过程保留模型配置及需密钥的标记，清除无法解密的密文，用户可在新部署重新填写 API Key。

## 测试证据

| 阶段 | 命令与结果 |
| --- | --- |
| 红 | `node --test apps/web/tests/assistant-credentials.test.mjs` 退出 1，客户端尚无账号设置恢复方法。`go test ./internal/httpapi -run '^TestAssistantSettings$'` 退出 1，新接口返回 404。 |
| 自审回归 | 浏览器密钥测试新增重复开关面板的断言，首次退出 1，两次读取的本机密文不同。复用密文后通过。 |
| 服务端 | 在 `services/api` 运行 `go test ./...`，覆盖鉴权、账号隔离、密文落库、读取缓存策略、设置读写、异机恢复及模型切换冲突。 |
| 客户端单测 | `node --test apps/web/tests/assistant*.test.mjs`，20 项通过，包括密钥轮换、清空和过期异步响应。 |
| 浏览器 | `WENOTE_TEST_ORIGIN=http://localhost:19534 node apps/web/tests/assistant-credentials.mjs` 与同入口的 `assistant-browser.mjs` 均退出 0。全新浏览器配置可携带恢复的密钥完成聊天。另覆盖跨设备删除、账号隔离、加密副本和模型交互。模型网关使用测试替身。 |
| 构建 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`cargo build --locked --offline -p wenote-desktop` 均退出 0。 |
| 手机入口 | `node apps/web/tests/android-entry.mjs` 和 `node apps/web/tests/ios-entry.mjs` 均退出 0。使用浏览器模拟原生入口，本轮未做手机真机测试。 |

## 验收环境

在上述 worktree 中，`./scripts/local.py start --port 19534` 启动独立服务。地址为 `http://localhost:19534`，PID 为 `99987`，`/healthz` 返回 `ok`。日志位于 `dist/local/server.log`，数据位于 `services/api/data/`。Web 构建产物为 `apps/web/dist/`。macOS 可从 worktree 运行 `./target/debug/wenote-desktop`，登录时选择独立服务器地址。停止命令为 `./scripts/local.py stop`。

1. 在验收服务注册账号并创建笔记库，展开助手，在模型设置中填写服务地址、可选 API Key 并保存，选择模型。
2. 用同一账号在无痕窗口登录，进入笔记库并展开助手，确认模型与设置已恢复，可以向可用的模型服务发送消息。
3. 在无痕窗口清空 API Key 后保存，回到原窗口收起并重新展开助手，确认密钥已清空。

## 状态与交付

- 2026-12-01 `PLANNED` → `IN_PROGRESS`。建立独立 worktree 和任务分支，记录原始需求与 API Key 补充要求，执行 TDD。
- 2026-12-01 `DELIVERED`。受测实现提交 `dd4a7f8`。服务端、客户端构建和浏览器回归均通过，`git diff --check` 通过。在任务分支和上述独立环境等待用户验收。
- 2026-12-01 `ACCEPTED`。用户确认验收完成。iPhone 17 模拟器的原生客户端恢复账号设置后，使用 `gpt-6.2-sol` 收到真实模型回复。Android 12 模拟器的 WebView 95 缺少 `URL.canParse`，助手界面恢复配置失败。单独验证 Android 原生网络层时，成功读取账号配置并收到模型回复。临时测试账号的 API Key 已清空。
- 2026-12-01 `MERGED`。本地 `main` 快进至 `f3ba6d7`，合入后 Go 全量测试及 20 项助手单测通过。端口 19534 的验收服务已停止，任务分支和工作树已清理。Android 和 iOS 模拟器验收包保存在主工作区 `dist/assistant-server-config/`。
