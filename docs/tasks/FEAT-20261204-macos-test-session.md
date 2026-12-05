# macOS 本地测试包使用独立环境

| 项目 | 内容 |
| --- | --- |
| 任务 / 影响端 | `FEAT-20261204-macos-test-session` · feature · desktop |
| 状态 | `MERGED` · 已合入本地 `main` |
| 受测实现提交 | `60fa064f6148cece1259480fd378658ed2a9cacd` |
| 基线 | `main` / `b0dd3a6d` · 上一个正式版 `v1.4.0` |
| 验收分支（已清理） | `codex/feature-macos-test-session-20261204` |
| 验收工作树（已清理） | `/Users/weifei/code/we-note/.worktrees/FEAT-20261204-macos-test-session` |

## 需求与验收条件

用户原话：「那还是做成本地测试包可以完全避开 `WeNote WebCrypto Master Key` 吧」。12 月 4 日补充：「然后也不要和我当前的安装的正式版的笔记环境重叠。我希望测试的时候有独立的环境」。

- [x] 从此 worktree 构建的 macOS 测试应用有独立名称、bundle ID、WebKit 存储与本机同步目录，能与已安装的 WeNote 并存。
- [x] 测试端首次登录、刷新令牌、重启及旧缓存均不读写 WebCrypto 设备密钥，登录令牌仅存在进程内存。同一测试账号的已同步笔记可在重启后离线读取，恢复联网同步需要重新登录。
- [x] 测试服务绑定本机回环地址，数据库和附件使用任务 worktree。启动与恢复时通过本机测试服务检查版本及同步笔记。笔记使用自动分配的测试账号专属目录，无法误选正式笔记目录。阅读密码的离线验证记录同样隔离。
- [x] 正式发布入口沿用 v1.4.0 的应用身份、登录凭据和笔记库。Windows、iOS、Android 继续使用其现有配置。

## 兼容性与交付计划

服务器 API、数据库、附件引用和最低客户端版本沿用 v1.4.0。升级方式为并排启动测试应用并使用独立测试账号，测试数据从空环境开始；回滚只需退出测试应用，重新打开原有正式版。发布时核对正式应用标识及对应配置。计划在任务分支运行浏览器启动/登录/刷新/离线回归、原生目录隔离测试，构建并检查 macOS app 签名和标识，使用本地实例验收。保留验收包、服务、分支至用户验收。

## 状态和验证记录

- 2026-12-04 `PLANNED` → `IN_PROGRESS`。沿用原 worktree，将新增的正式版笔记隔离要求纳入当前验收条件。
- 红阶段：`node apps/web/tests/macos-local-test.mjs` 退出 1，首屏实际选择了 v1.4.0 正式服务器；`cargo test --offline --locked -p wenote-desktop --lib local_test_roots` 退出 101，原生端尚无受限测试笔记目录入口。

- 自审中补充两组回归。编辑器携带令牌的请求曾读取旧 `origin`，新增浏览器断言先以退出 1 复现，再改用当前账号绑定的服务地址。原生目录回归先以退出 101 复现测试目录移走后被当成新目录、同步目录为链接时可能写入别处，随后加入已登记位置与目录类型检查。

## 实现与验收入口

macOS 自动合并本地配置。普通 debug、优化构建均选择测试应用身份。正式发布命令显式叠加基础配置和发布配置。测试包在初始化版本检查之前固定回环服务，令牌只在当前 WebView 内存中使用。带密钥的旧账号记录不能触发恢复。已同步的测试库可重开，进入个人设置后用「重新登录」恢复同步，该操作沿用现有未保存编辑确认。阅读密码使用测试包标识派生的独立钥匙串服务名。

| 项目 | 本轮记录 |
| --- | --- |
| macOS 应用 | `npm run macos:test --prefix apps/client`，Apple Silicon 产物 `target/debug/bundle/macos/WeNote Local.app`；从 worktree 运行 `open 'target/debug/bundle/macos/WeNote Local.app'` |
| 本机服务 | `WENOTE_PUBLIC_URL=http://127.0.0.1:18947 ./scripts/local.py start --port 18947`，`http://127.0.0.1:18947`，PID `64585`，日志 `dist/local/server.log`，数据 `services/api/data/`，停止命令 `./scripts/local.py stop` |
| 普通账号 | `mac-test@local.invalid` 通过 v1.4.0 登录并读取「本地测试库」。预置笔记为 `测试环境.md`。密码随交付消息提供 |
| 应用数据 | `~/Library/Application Support/com.wenote.desktop.localtest/` 下的 `notebooks/` 和 `sync/` 分别保存笔记和同步状态，WebKit 在自己的应用身份下保存页面数据 |
| UI | 原账号登录表单展示固定测试服务器。个人设置沿用 `WorkspaceTheme`、既有账户页和草稿确认，复用现有登录操作按钮 |

| 检查 | 结果 |
| --- | --- |
| `node apps/web/tests/macos-local-test.mjs` | 退出 0。首次启动、旧 v1.4 记录、内存令牌轮换、离线/在线重开和重新登录均通过。AES 加密/解密和凭据数据库打开次数均为 0。携带登录凭据的编辑器请求只使用测试地址 |
| `cargo test --locked --workspace --lib`、`cargo test --locked -p wenote-sync --test account_storage` | 桌面和同步核心单测通过。覆盖同账号的正式/测试目录、不同测试账号、目录移动、链接和目录选择限制 |
| `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` | 全套复跑退出 0。首次运行中网页分享用例读取回收站预览发生时序失败；复跑包含该用例并通过。正式模式的加密凭据恢复、端到端同步、Android 和网页回归通过 |
| `node apps/web/tests/desktop-updater.mjs`、`python3 tests/release/check-web.py` | 两项均退出 0，发布配置回归共 8 项。实际用正式配置顺序叠加构建并核对 Info.plist，正式身份与已安装 v1.4.0 均为 `com.wenote.desktop` |
| 原生 WKWebView | `dist/local-profile-check/native_check.py` 用同一前端和原生代码、独立探针标识启动两个进程。完成真实登录、同步、重开后从磁盘读取笔记正文、重新登录和同步。核对真实笔记路径位于探针专属目录。按探针名称和标识查询 WebCrypto 钥匙串条目均返回 44（未找到） |
| 签名与服务 | `codesign --verify --deep --strict` 通过，测试包标识为 `com.wenote.desktop.localtest`。`curl -fsS http://127.0.0.1:18947/healthz` 返回 `ok` |

2026-12-04 `IN_PROGRESS` → `DELIVERED`。原 worktree 保留用于验收。用户可打开测试包、登录「本地测试库」、读取或编辑测试笔记，退出重开后继续使用。涉及正式版的运行回归使用模拟配置与既有测试，发布对照只检查构建产物。

最后一轮在桌面前端构建完成后单独运行全套端到端验收，退出 0。交付的 `.app` 已正常启动，其 WebKit 数据实际落在 `~/Library/WebKit/com.wenote.desktop.localtest/WebsiteData`。只查询测试包同名钥匙串条目的元数据，结果为未找到。`git diff --check` 和 `git diff --cached --check` 均通过。测试服务已以固定公开地址重新启动，健康检查、普通账号登录与取库成功。验收用探针的数据归档在任务目录的 `dist/local-profile-check/`，交付包目录中只有 `WeNote Local.app`。

2026-12-04 `DELIVERED` → `ACCEPTED`。用户确认「验收完毕」。通过验收的实现为 `60fa064f6148cece1259480fd378658ed2a9cacd`，交付记录为 `e98ec13`。

## 合并与归档

2026-12-04 15:29（上海） `ACCEPTED` → `MERGED`。在任务分支集成本地 `main` 的列表排版修复 `da16fd6`，开发账本保留两条任务记录。Web 和桌面前端构建、macOS 登录隔离回归、Chrome 编辑器回归及原生目录隔离测试通过。账号存储的五项测试全部通过，其中多笔记库同步和离线重开使用独立临时服务实测。

本地 `main` 快进至 `02abf87`。已用 `git merge-base --is-ancestor` 核实受测实现 `60fa064`、交付记录 `e98ec13` 和验收记录 `7c46129` 已合入。已停止任务服务，核实 `127.0.0.1:18947` 已释放，任务工作树与分支已清理。

- 保留的 [WeNote Local.app](<../../dist/macos-local-test/WeNote Local.app>) 是用户验收的 Apple Silicon 产物。签名验证通过，可执行文件 SHA-256 为 `0bc48be2e2afee725879a8d9f58ed50f2eff5c60d581631b9833b27f72b4f5e2`。
- 双击 [启动测试服务.command](../../dist/macos-local-test/启动测试服务.command) 后打开测试客户端，即可继续使用同一账号与笔记库。服务从 `dist/macos-local-test/server/data/` 读取数据库、设置密钥与附件，在 `127.0.0.1:18947` 提供 API 与 Web 页面。已从固定目录启动并验证健康检查和首页。
- 停服后的 7 个数据文件逐一核对一致。SQLite 完整性及外键检查通过。在临时数据副本上用原测试账号登录，并通过 API 读取「本地测试库」中的 `测试环境.md`，正文哈希与笔记元数据一致。完成启动验证后再次比对，归档数据与停服原件一致。
