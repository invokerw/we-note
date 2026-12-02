# 个人助手密钥随账号保存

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
