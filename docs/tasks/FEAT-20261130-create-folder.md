# FEAT-20261130-create-folder

## 基本信息

| 字段 | 内容 |
| --- | --- |
| 任务 ID | `FEAT-20261130-create-folder` |
| 类型 | `feature` |
| 登记日期 | `2026-11-30` |
| 影响端 | `web / desktop / android / iOS` |
| 状态 | `MERGED` |
| 开工前确认的验收方式 | `2`（任务分支验收） |
| 基线分支 | `main` |
| 基线提交 | `d14ba35da95cd665814575e0bcf349a16edec354` |
| 任务分支 | `codex/feature-create-folder-20261130` |
| worktree | `/Users/weifei/code/we-note/.worktrees/feature-create-folder-20261130` |
| 需要独立服务端 | 否。功能复用现有文件创建接口，Web 验收复用任务 worktree 构建的本地服务 |

## 用户原始需求

> 我发现新建忘记添加 新建文件夹了，只有上传文件夹，你看看都哪里需要添加这个功能

## 目标与范围

### 目标

在现有“新建”流程中增加“新建文件夹”，使用户可以在笔记库根目录或当前目录直接创建空文件夹，并让文件夹在网页、桌面端、Android 和 iOS 的目录列表中正常显示和继续执行已有操作。

### 范围

- 新建笔记窗口增加“新建文件夹”入口。
- 目录右键菜单和移动端长按菜单的“新建”子菜单增加“新建文件夹”。
- 复用现有名称输入、路径冲突校验、文件创建、目录刷新和错误提示流程。
- 使用现有 `.wenote-folder.json` 标记文件创建空文件夹，保持已有目录识别、同步、移动、复制、删除和搜索过滤规则。
- 补充新建窗口、上下文菜单、移动端入口和实际创建结果的自动化验收。
- 合入最新 `main` 中的 Android、iOS 测试入口和构建工作流，使用合并后的任务分支重新验收。
- 按仓库文档触发 Android 和 iOS 测试包 CI，下载产物后分别使用 MuMu 模拟器和 Xcode 模拟器完成原生启动、登录和新建文件夹验收。

### 明确排除

- 不新增服务端 API。
- 不调整已有上传文件夹的导入规则。
- 不改变已有文件夹移动、复制、重命名、删除和同步协议。

## 验收条件

- [x] 桌面宽屏“新建笔记”窗口和目录右键“新建”菜单均显示“新建文件夹”。
- [x] 移动端“新建”窗口和目录长按“新建”菜单均显示“新建文件夹”。MuMu 实例 5 已实测根目录新建窗口与现有目录长按菜单。
- [x] 在根目录和已有子目录创建文件夹时，可以输入名称并成功创建，创建后的目录可见且可进入。右键菜单验收覆盖了子目录创建和 marker 文件写入。
- [x] 空名称、非法名称、同名文件或同名目录会阻止创建并显示错误，已存在内容不会被覆盖。新增验收覆盖同名目录提示，空名称和非法名称复用原有 `checkName` 校验。
- [x] 创建出的目录仍可执行已有目录操作，服务端文件列表中只保留内部标记文件，不将标记文件作为普通笔记展示。复用了现有 marker 识别、隐藏和目录操作逻辑。
- [x] 受影响的 Web 自动化测试、客户端构建和相关回归测试通过。
- [x] 合入最新 `main` 后，按仓库现有 Android、iOS 测试入口重新完成可运行范围内的验收。合并时的本地 `main` 为 `6f6f6c7`，Android 和 iOS bundled entry 均通过。
- [x] Android 测试包 CI 成功产出与 MuMu ABI 匹配的 debug APK，安装到 MuMu 后完成原生启动、登录和新建文件夹验收。
- [x] iOS 模拟器测试包 CI 成功产出 ARM64 `.app`，安装到 Xcode iPhone 模拟器后完成原生启动、登录和新建文件夹验收。

- [x] iOS 首次登录应能绑定独立于应用数据的笔记目录，并进入笔记库完成创建。

## 需求变更记录

- `2026-11-30` 登记用户关于缺少“新建文件夹”的需求，初步确认影响新建窗口、目录菜单、移动端菜单和共享 EntryIO 创建流程。
- `2026-11-30` 按验收方式 2 保留任务分支和 worktree，完成实现后交付用户验收，暂不合并 `main`。
- `2026-12-01` 用户要求将最新 `main` 合入任务分支，以使用其中新增的 Android、iOS 测试方式重新验收。
- `2026-12-01` 用户补充要求按仓库文档使用 CI 构建 iOS 与 Android 测试包，并在 MuMu 模拟器和 Xcode 模拟器中完成原生验收。

## 实现计划

1. 补充目录标记内容和文件夹创建格式，复用现有 EntryDialog 的命名与冲突校验。
2. 在新建窗口、桌面菜单和移动端菜单中加入“新建文件夹”入口，并处理创建后的目录定位。
3. 先补失败测试，再实现功能，运行 Web 自动化、构建和受影响回归测试。
4. 复查完整差异、记录交付证据并提交任务分支。

## 实现结果

- `CreateNoteWindow` 的“更多方式”加入“新建文件夹”，使用现有新建弹窗。
- `EntryMenu` 的“新建”子菜单加入“新建文件夹”，覆盖右键和移动端长按菜单。
- `formats` 和 `newContent` 支持现有 `.wenote-folder.json` marker 内容 `{"wenote":"directory","version":1}`。
- `EntryDialog` 对文件夹使用目录名称输入，按当前容器目录写入 marker 文件，创建后刷新列表并保留已有冲突和非法名称校验。
- `android.mjs`、`entry-menu.mjs` 和 `phase1.mjs` 增加入口与创建验收。
- 合入最新 `main`，保留其 Android、iOS bundled entry、原生测试脚本和移动测试包工作流。

## TDD 证据

### 失败测试

| 时间 | 命令 | 退出状态 | 失败原因 |
| --- | --- | --- | --- |
| `2026-11-30` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/entry-menu.mjs` | `1` | 右键“新建”菜单实际只有 Markdown、思维导图、上传文件、上传文件夹，缺少“新建文件夹”。首次沙箱运行因 Chrome 进程启动权限退出，使用本机 Chrome 权限重跑后得到此功能断言。 |

### 通过测试

| 时间 | 命令 | 退出状态 | 关键结果 |
| --- | --- | --- | --- |
| `2026-11-30` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/entry-menu.mjs` | `0` | 通过两栏菜单、嵌套目录创建、marker 写入、同名目录阻止、文件操作、导出和触控入口验收。 |
| `2026-11-30` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/phase1.mjs` | `0` | 通过新建笔记窗口中的新建文件夹入口，并通过原有注册、编辑、资源、历史、分享、回收站回归。 |
| `2026-11-30` | `node --test --test-concurrency=1 tests/*.test.mjs`（工作目录 `apps/web`） | `0` | 37 项单元测试全部通过。 |
| `2026-11-30` | `npm run build --prefix apps/web` | `0` | Web 类型检查和生产构建通过。保留仓库已有 chunk 大小和第三方模块 directive 警告。 |
| `2026-11-30` | `npm run build:desktop --prefix apps/web` | `0` | Desktop 模式类型检查和构建通过。 |
| `2026-11-30` | `cargo build --locked --offline -p wenote-desktop` | `0` | Tauri 桌面端构建通过。 |
| `2026-11-30` | `node apps/web/tests/android-entry.mjs` | `0` | Android 模拟入口的布局、登录、主题、同步和恢复回归通过。 |
| `2026-11-30` | `node apps/web/tests/ios-entry.mjs` | `0` | iOS 模拟入口的布局、登录和自动打开笔记库回归通过。 |
| `2026-11-30` | `git diff --check` | `0` | 差异无空白错误。 |
| `2026-12-01` | `curl -fsS http://127.0.0.1:19731/healthz` | `0` | 任务 worktree 独立服务返回 `{"status":"ok"}`。 |
| `2026-12-01` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/entry-menu.mjs` | `0` | 复测通过目录菜单、根目录和嵌套目录创建、同名目录拦截及已有目录操作。 |
| `2026-12-01` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/phase1.mjs` | `0` | 复测通过新建窗口入口及注册、编辑、资源、历史、分享和回收站回归。 |
| `2026-12-01` | `node --test --test-concurrency=1 tests/*.test.mjs`（工作目录 `apps/web`） | `0` | 37 项单元测试全部通过。测试环境输出的 Vite WebSocket `EPERM` 诊断不影响测试结果。 |
| `2026-12-01` | `npm run build --prefix apps/web` | `0` | Web 类型检查和生产构建通过。保留仓库已有第三方模块 directive 和 chunk 大小警告。 |
| `2026-12-01` | `npm run build:desktop --prefix apps/web` | `0` | Desktop 模式类型检查和构建通过。 |
| `2026-12-01` | `cargo build --locked --offline -p wenote-desktop` | `0` | Tauri 桌面端构建通过。 |
| `2026-12-01` | `node apps/web/tests/android-entry.mjs` | `0` | Android 共享入口模拟回归通过。 |
| `2026-12-01` | `node apps/web/tests/ios-entry.mjs` | `0` | iOS 共享入口模拟回归通过。 |
| `2026-12-01` | `git diff --check` | `0` | 任务记录更新后的差异无空白错误。 |
| `2026-12-01` | `git merge main` | `0` | 合入本地 `main`，仅开发账本存在冲突，已保留双方任务条目并提交合并结果。 |
| `2026-12-01` | `./scripts/local.py start --port 19731` | `0` | 使用合并后的 Web 和 API 产物重建并启动独立服务，服务地址为 `http://localhost:19731`。 |
| `2026-12-01` | `npm run build:desktop --prefix apps/web` | `0` | 合并后的桌面和移动共享前端构建通过。 |
| `2026-12-01` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/entry-menu.mjs` | `0` | 合并 main 后复测新建文件夹入口、嵌套目录创建、冲突拦截和触控菜单通过。 |
| `2026-12-01` | `WENOTE_TEST_ORIGIN=http://localhost:19731 node apps/web/tests/phase1.mjs` | `0` | 合并 main 后复测新建窗口入口及 Web 回归通过。 |
| `2026-12-01` | `node --test --test-concurrency=1 tests/*.test.mjs`（工作目录 `apps/web`） | `0` | 合并 main 后 37 项单元测试全部通过。 |
| `2026-12-01` | `node apps/web/tests/android-entry.mjs` | `0` | main 新增的 Android bundled entry 通过登录页、多库、主题、同步、重试和旧会话恢复验收。 |
| `2026-12-01` | `node apps/web/tests/ios-entry.mjs` | `0` | main 新增的 iOS entry 通过登录页、移动布局、登录和切换笔记库验收。 |
| `2026-12-01` | `node --check apps/web/tests/android.mjs && node --check apps/web/tests/native-android.mjs && node --check apps/web/tests/ios-entry.mjs` | `0` | 合并后的 Android、原生 Android 和 iOS 测试脚本语法通过。 |
| `2026-12-01` | `cargo build --locked --offline -p wenote-desktop` | `0` | 合并后的 Tauri 桌面端构建通过。 |
| `2026-12-01` | `git diff --check` | `0` | 合并后的任务差异无空白错误。 |

### 原生验收复现

受测提交 `b4843f1`。MuMu 实例 5 在 Android 12 上登录任务服务，创建并进入了 `MuMuFolder`。Xcode XCTest 在 iPhone 18 Pro 上登录后，界面停在“请选择与应用数据独立的文件夹”。原生 `choose_storage` 返回了 `storage::bind` 明确拒绝的应用数据目录。

#### Android 原生结果

- [Android 测试包 CI](https://github.com/invokerw/we-note/actions/runs/46547368298) 对 `b4843f1` 的 ARM64 和 x86_64 APK 均通过签名与 ABI 检查。实例 5 使用 ARM64 包，Android 12，ADB 为 `127.0.0.1:16544`。x86_64 仅做包级验收。
- 登录任务服务后，从“新建”创建并打开 `MuMuFolder`，在上级长按该行，经“新建”菜单创建 `Nested`。两个目录标记均在应用本地找到。点击“立即同步”后，任务服务返回了两份标记，路径和内容逐一校验通过。

#### iOS 原生结果

- [首轮 iOS CI](https://github.com/invokerw/we-note/actions/runs/46547367595) 生成了可安装的包。iPhone 18 Pro（iOS 27.2）登录后无法绑定笔记库存储位置。修复提交 `32d866d` 在 iOS 使用 Documents 作为默认位置，保留已有的独立目录校验和绑定流程。
- [修复后的 iOS CI](https://github.com/invokerw/we-note/actions/runs/46555616475) 完成模拟器平台、架构和签名校验。覆盖安装后，界面提示重新登录。重新登录任务服务后打开笔记库，通过 Xcode XCTest 从“新建”选择“新建文件夹”，命名、提交并进入目录。检查 Documents 中的文件，`IOSFolder新建文件夹/.wenote-folder.json` 内容正确，也能读到来自 MuMu 的两级目录标记。
- Web 37 项单测、目录菜单端到端验收、iOS 共享入口、受改 Rust 文件格式检查和 `git diff --check` 通过。全仓 `cargo fmt --all -- --check` 另报既有 `mobile.rs`、`notebook.rs` 格式差异。
- 任务 worktree 的 `dist/native-folder/` 包含两个 Android APK、修复后的 `WeNote-ios-simulator-arm64.zip`、`android-folder.png` 和 `ios-folder.png`。iOS XCTest 的成功日志为 `ios-ui/submit.log`。

### 变更检查

- [x] `git diff --check`
- [x] 影响模块回归测试
- [x] 完成共享客户端构建、桌面构建和端到端验收

## 每轮自审与交付

| 轮次 / 对应反馈 | 自审发现及优化处理 | 复测命令和结果 | 验收分支及受测提交号 | 验收入口 |
| --- | --- | --- | --- | --- |
| 首次交付 | 初次实现后发现 `entry-menu.mjs` 另一处菜单项数量仍按旧列表断言，已补齐。随后复查桌面 `createAtPath` 场景，调整新建文件夹使用当前目录容器拼接名称，避免嵌套目录创建到根目录。 | `entry-menu.mjs`、`phase1.mjs`、37 项单测、Web/Desktop 构建、Tauri 构建、Android/iOS 模拟入口均通过。 | `codex/feature-create-folder-20261130`，提交以本次交付的分支 HEAD 为准 | Web 服务 `http://localhost:19731` |
| `2026-12-01` 复测 | 复查入口调用方、目录标记哈希、根目录和嵌套目录路径拼接，未发现需要追加的代码改动。任务分支基于 `d14ba35`，主分支后续提交未纳入本轮，避免把无关改动带入验收。 | `entry-menu.mjs`、`phase1.mjs`、37 项单测、Web/Desktop 构建、Tauri 构建、Android/iOS 模拟入口和服务健康检查均通过。 | `codex/feature-create-folder-20261130`，待本轮文档记录提交 | Web 服务 `http://localhost:19731` |
| `2026-12-01` 合入 main 后 | 解决 `docs/开发账本.md` 冲突，保留 main 的最新任务记录并补回新建文件夹任务条目。复查 Android、iOS bundled entry 和原生测试脚本入口，未发现与新建文件夹实现冲突的调用方。 | Web 重新构建，`entry-menu.mjs`、`phase1.mjs`、37 项单测、Android/iOS bundled entry、脚本语法检查、桌面端构建和 Tauri 构建均通过。 | `codex/feature-create-folder-20261130`，合并提交 `2b18248`，待本轮文档记录提交 | Web 服务 `http://localhost:19731` |

## 独立服务端

| 项目 | 内容 |
| --- | --- |
| 启动命令 | `./scripts/local.py start --port 19731` |
| 地址和端口 | `http://localhost:19731` |
| PID | `77516` |
| 日志 | `/Users/weifei/code/we-note/.worktrees/feature-create-folder-20261130/dist/local/server.log` |
| 数据目录 | `/Users/weifei/code/we-note/.worktrees/feature-create-folder-20261130/services/api/data/` |
| 测试账户或初始化步骤 | 测试脚本自动注册临时账户和笔记库 |
| 停止命令 | `./scripts/local.py stop`。用户验收完成前保持运行 |

## 客户端交付

| 项目 | 内容 |
| --- | --- |
| 构建命令 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、`cargo build --locked --offline -p wenote-desktop` |
| 启动或安装命令 | 浏览器打开 `http://localhost:19731` |
| 产物路径 | `apps/web/dist/`，桌面构建复用客户端 dist 产物 |
| 使用的服务端地址 | `http://localhost:19731` |
| 已验证功能 | 新建窗口、右键/长按新建菜单、根目录和子目录创建、重复目录校验、marker 文件隐藏和已有目录操作 |
| 本轮原生环境验收 | MuMu 实例 5、Xcode iPhone 18 Pro，均已安装 CI 产物。详见上方 Android 和 iOS 原生结果。 |

## 状态变更记录

| 时间 | 状态 | 依据 | 下一步 |
| --- | --- | --- | --- |
| `2026-11-30` | `PLANNED` | 已创建独立任务 worktree、分支和任务记录，基线为 `d14ba35` | 等待用户确认验收方式 |
| `2026-11-30` | `IN_PROGRESS` | 用户选择方式 2，开始在任务分支开发 | 先补失败测试并实现功能 |
| `2026-11-30` | `DELIVERED` | 功能实现、测试和构建完成，任务分支提交供用户验收 | 等待用户验收反馈，暂不合并 main |
| `2026-12-01` | `IN_PROGRESS` | 用户要求使用 CI 产物在 MuMu 和 Xcode 模拟器中完成原生验收 | 触发两个测试包工作流，安装产物并运行原生验收 |
| `2026-12-01` | `DELIVERED` | 两端 CI 产物已完成模拟器验收，iOS 存储阻塞已修复 | 在原任务分支等待用户验收 |
| `2026-12-01` | `ACCEPTED` | 用户确认“验收完毕”，交付提交 `625afe6` | 整合本地 main、复测并归档 |
| `2026-12-01` | `MERGED` | 已验收提交合入本地 `main`（`4770120`） | 已归档并完成任务环境清理 |

## 用户验收

| 时间 | 结果 | 反馈 | 处理 |
| --- | --- | --- | --- |
| `2026-12-01` | 通过 | 用户确认“验收完毕” | 归档 Android 和 iOS 验收产物，合入本地 main |

## 验收通过后的清理

| 项目 | 内容 |
| --- | --- |
| 用户确认通过的交付提交 | `625afe6` |
| 合并后验证 | 本地 `main` 包含 `625afe6`。整合版本 `4770120` 通过 Web 与桌面构建、37 项单测、目录菜单、新建窗口及 Android/iOS 共享入口回归。 |
| 本地验收归档 | `dist/acceptance/FEAT-20261130-create-folder-625afe6/`，含两种架构的 APK、iOS 模拟器包、截图和测试日志。安装包与截图已逐文件校验。 |
| worktree 清理时间 | `2026-12-01`，已停止 19731 端口任务服务，保存测试数据并移除任务 worktree。 |
| 分支清理时间 | `2026-12-01`，已删除本地任务分支。 |
