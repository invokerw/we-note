# FIX-20261230-remove-library-shortcut

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FIX-20261230-remove-library-shortcut` |
| 类型 | `bugfix` |
| 登记日期 | `2026-12-30` |
| 影响端 | `web` / `desktop` / `Android` / `iOS` |
| 状态 | `MERGED` |
| 验收方式 | 任务分支验收 |
| 基线分支 | `main` |
| 基线提交 | `92f4d16` |
| 任务分支 | `codex/bugfix-remove-library-shortcut-20261230` |
| worktree | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-remove-library-shortcut` |
| 需要独立服务端 | 否（仅为浏览器验收启动本地 API 实例） |

## 用户原始需求

> 这个新建库的快捷方式先去掉吧

附件截图显示文件树库名右侧的加号按钮。

## 目标与范围

### 目标

- 移除网页和安装版文件树库名旁的“新建笔记库”加号快捷方式。
- 保留个人设置中的“新建笔记库”按钮和现有建库流程。

### 范围

- 删除 `NewVaultShortcut` 在网页和安装版 `LibraryPanes` 库名行中的渲染。
- 更新侧栏 UI 回归测试，确认文件树不再暴露该按钮，并确认个人设置仍可打开建库表单。

### 明确排除

- 不删除 `VaultManager` 内个人设置的建库入口。
- 不改动服务端 API、笔记库数据结构、同步协议或已有库切换行为。

## 验收条件

- [x] 文件树库名旁不再显示“新建笔记库”快捷按钮，网页和安装版代码路径一致移除。
- [x] 个人设置仍可使用“新建笔记库”完成打开表单并取消。
- [x] 受影响的 UI 测试和构建通过，`git diff --check` 无问题。

## 兼容性与升级计划

| 项目 | 内容 |
| --- | --- |
| 上一个正式发布版本 | WeNote `v1.17.1`（标签 `v1.17.1`） |
| 服务器数据兼容性范围 | 仅移除客户端侧栏按钮，不改服务器数据、API 或同步协议。沿用 v1.17.1 的库列表和笔记内容。 |
| 兼容性结论 | 无需数据迁移，上一版服务器数据和客户端设置继续可读写。 |
| 最低支持客户端版本 | 保持现有最低版本不变。 |
| 低版本客户端升级提示 | 不需要新增提示。旧客户端仍可通过原有快捷方式访问，升级后仅入口收敛到个人设置。 |
| 升级方案 | 无需数据迁移 |
| 升级步骤和执行入口 | 发布客户端更新后直接加载新网页或安装包。个人设置中的“新建笔记库”仍是可用入口。 |
| 完成标志和验证命令 | `npm run test:library-ui --prefix apps/web`（若脚本存在则执行），并执行 `npm run build --prefix apps/web`、`git diff --check`。 |
| 备份、失败处理和回滚路径 | 无数据写入和迁移。若 UI 验收失败，回滚任务分支提交即可恢复快捷按钮。 |
| release 说明 | 作为客户端 UI 入口调整记录，不改变服务器发布内容。 |

## 需求变更记录

- 2026-12-30 登记用户提出的侧栏新建库快捷方式移除需求。

## 实现计划

1. 先更新 UI 回归测试，使其验证文件树中没有快捷按钮并保留设置内入口。
2. 移除网页和安装版库名行的 `NewVaultShortcut` 渲染及无用导入。
3. 运行聚焦测试、Web 构建和差异检查，完成自审后提交任务分支。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| 2026-12-30 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:19155 node --test --test-concurrency=1 --test-name-pattern='侧栏库名行移除|回收站从库名' apps/web/tests/library-ui.mjs` | 1 | 基线页面的三个视图仍找到 1 个“新建笔记库”按钮，回归断言要求数量为 0。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| 2026-12-30 | `npm run build --prefix apps/web` | 0 | Web TypeScript 检查和生产构建通过。 |
| 2026-12-30 | `npm run build:desktop --prefix apps/web` | 0 | 安装版前端生产构建通过。 |
| 2026-12-30 | `cd apps/web && node --test --test-concurrency=1 tests/*.test.mjs` | 0 | 121 项 Web 单元测试通过。 |
| 2026-12-30 | `WENOTE_TEST_ORIGIN=http://127.0.0.1:19155 node --test --test-concurrency=1 apps/web/tests/library-ui.mjs apps/web/tests/vault-switch.mjs` | 0 | 25 项网页侧栏和切库回归通过。 |
| 2026-12-30 | `node --test --test-concurrency=1 apps/web/tests/desktop-storage.mjs apps/web/tests/android-entry.mjs apps/web/tests/ios-entry.mjs` | 0 | 桌面、Android、iOS 安装版入口回归各 1 项通过。 |
| 2026-12-30 | `git diff --check` | 0 | 差异无空白错误。 |

外层构建记录曾误用 zsh 只读变量 `status` 导致包装命令返回 1，构建本身已完成。随后改用 `exit_code` 重新执行，确认构建退出 0。

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 需要时完成协议、端到端或构建验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 自审确认网页和安装版仅移除文件树快捷按钮，保留个人设置建库入口，并删除三条仅服务于该按钮的 CSS 规则。无服务端、协议和数据迁移改动。 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、121 项 Web 单测、25 项网页侧栏回归、桌面/Android/iOS 各 1 项入口回归和 `git diff --check` 均退出 0。 | `codex/bugfix-remove-library-shortcut-20261230` · `16108f1` | `http://127.0.0.1:19155/`（任务服务保持运行） |

### 验收环境账号

本任务不启动独立服务端，无需账号。

## 独立服务端

| 项目 | 内容 |
| --- | --- |
| 启动命令 | `./scripts/local.py start --port 19155` |
| 地址和端口 | `http://127.0.0.1:19155` |
| PID | `88114` |
| 日志 | `dist/local/server.log` |
| 数据目录 | `services/api/data/` |
| 停止命令 | `./scripts/local.py stop`（用户确认验收通过后执行） |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` |
| 启动或安装命令 | 浏览器打开 `http://127.0.0.1:19155/`。安装版入口由 `apps/client/dist` 产物驱动的浏览器模拟用例验证。 |
| 产物路径 | `/Users/weifei/code/we-note/.worktrees/FIX-20261230-remove-library-shortcut/apps/web/dist`、`/Users/weifei/code/we-note/.worktrees/FIX-20261230-remove-library-shortcut/apps/client/dist` |
| 使用的服务端地址 | `http://127.0.0.1:19155` |
| 已验证功能 | 网页、桌面模拟、Android 和 iOS 的文件树不显示快捷建库按钮，个人设置仍可打开新建库表单并完成取消、创建或重试流程。 |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| 2026-12-30 | `PLANNED` | 已在任务 worktree 登记需求 | 用户已要求实现，进入开发 |
| 2026-12-30 | `IN_PROGRESS` | 开始按 TDD 调整 UI 回归测试和实现 | 完成测试、构建、自审并交付 |
| 2026-12-30 | `DELIVERED` | 受测提交已完成，测试和自审通过，任务服务保留供验收 | 等待用户验收 |
| 2026-12-30 | `ACCEPTED` | 用户回复「验收完毕」，确认本轮交付符合预期 | 合入 `main`，复跑回归并完成清理 |
| 2026-12-30 | `MERGED` | 合并提交 `9a8a970` 已进入 `main`，回归复测通过，任务服务、worktree 和分支已清理 | 作为历史记录保留 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| 2026-12-30 | `ACCEPTED` | 用户回复「验收完毕」 | 已记录验收通过，进入合入和清理流程 |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `9d710b0`（任务分支验收提交），代码提交 `16108f1` |
| 合并后验证 | 合并提交 `9a8a970` 后，网页侧栏和切库回归 25 项通过。安装版桌面、Android、iOS 入口在原验收 worktree 使用已构建产物复测 3 项通过。主 worktree 缺少独立的安装版构建产物，直接运行该三项曾出现入口等待超时，未作为代码失败计入。 |
| worktree 清理时间 | 2026-12-30 16:58 +0800 |
| 分支清理时间 | 2026-12-30 16:58 +0800 |
