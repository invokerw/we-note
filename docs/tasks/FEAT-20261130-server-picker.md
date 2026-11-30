# 客户端默认服务器与测试地址

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FEAT-20261130-server-picker` |
| 类型与影响端 | `feature` · desktop / android / iOS |
| 登记日期与状态 | 2026-11-30 · `DELIVERED` |
| 验收方式 | 2 · 任务分支验收 |
| 基线 | `main` · `ae4c6e9b0bd38e49a71e29867d8912de3e18e438` |
| 分支 | `codex/feature-server-picker-20261130` |
| worktree | `/Users/weifei/code/we-note/.worktrees/feature-server-picker-20261130` |

## 用户需求

> 现在服务器的选择在桌面端和移动端都是要主动输入，能否优化一下，默认有一个地址，然后也可以自己添加地址(测试用)。

2026-11-30 用户确认默认服务器为 `https://note.home.ergou.vip:2333/`。

## 范围与验收条件

- [x] 桌面、Android 和 iOS 共用登录页。首次打开预选上述 HTTPS 服务，保留端口 2333，填写邮箱和密码即可登录。
- [x] 登录页可切换回默认服，也可添加、选择、删除保存在本机的测试服。名称选填，登录前可核对当前主机和端口。
- [x] 再次启动时预选上次成功登录的服务器。旧版已保存的地址迁入列表，继续作为预选项。同一地址带或不带末尾斜杠均只显示一项。
- [x] 恢复已有会话时继续使用原服务器；退出后可选择另一服务器重新登录，凭据和同步操作始终使用对应会话的地址。

## 实现与交付计划

先编写覆盖首次登录、地址迁移、切换和登录恢复的失败测试，再实现共用选择器并接入现有客户端登录流程。从任务 worktree 运行受影响的客户端测试、构建并记录验收入口。

## 状态记录

2026-11-30 从本地 `main` 创建任务分支并登记需求，等待确认验收方式。

2026-11-30 用户选择方式 2，开始测试驱动开发。

## 测试与自审

| 命令（任务根目录执行，构建包时进入 `apps/client`） | 退出状态与结果 |
| --- | --- |
| `npm run build:desktop --prefix apps/web` | 0，共用原生客户端前端构建成功 |
| `node apps/web/tests/server-picker.mjs` | 红阶段退出 1，首次启动得到 `http://localhost:8080`；实现后退出 0。覆盖桌面账号存储、Linux 同步入口、Android、iOS 的默认值、自定义地址、迁移、切换与删除 |
| `node apps/web/tests/android-entry.mjs` | 自审补测退出 1，发现旧绑定保存的末尾斜杠在恢复会话时丢失。列表按标准化地址去重，同时保留实际绑定的原始地址。修复后退出 0，覆盖恢复和重新登录后的同步地址 |
| `node apps/web/tests/desktop-storage.mjs`、`node apps/web/tests/ios-entry.mjs` | 分别退出 0，账号登录、恢复、笔记库和移动布局回归通过 |
| `npm exec -- tauri build --debug --bundles app` | 0，生成 macOS arm64 验收包 |
| `curl --fail --silent --show-error --max-time 8 --output /dev/null --write-out 'HTTP %{http_code}' https://note.home.ergou.vip:2333/healthz` | 0，HTTP 200 |
| `git diff --check` | 0 |

自审核对登录、恢复、同步、退出和原生笔记库绑定，切换目的地时清空密码。移动端用构建后的客户端页面和模拟原生响应验证，未在手机上安装或使用正式账号登录。

## 客户端验收

1. 从本 worktree 执行 `open target/debug/bundle/macos/WeNote.app`。首次安装显示 `note.home.ergou.vip:2333`，已有配置的客户端显示原服务器。
2. 打开「切换服务器」，填写测试地址和可选名称，点击「添加并使用」。核对登录页显示的主机和端口。
3. 成功登录后退出并重启，核对上次成功登录的地址。也可在列表选择默认服或删除测试服。

2026-11-30 已按方式 2 交付受测提交 `e6252c9`，任务分支和 worktree 保留，等待用户验收。
