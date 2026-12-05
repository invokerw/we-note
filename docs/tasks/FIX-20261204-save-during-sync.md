# 同步期间保存本地笔记

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261204-save-during-sync` · `bugfix` · 2026-12-04 |
| 状态 | `MERGED` · 第二轮受测提交 `0a98d7b` 已通过验收并合入本地 `main` |
| 影响端 | Windows 桌面客户端。macOS、Android、iOS 共用本地笔记保存实现 |
| 基线 | `main@360ce6012f7fd3da571ad89429edeb71c8081671`，正式版 `v1.4.0` |
| 任务分支 | `codex/bugfix-save-during-sync-20261204` |
| 工作树 | `/Users/weifei/code/we-note/.worktrees/FIX-20261204-save-during-sync` |
| 验收方式 | 任务分支验收，交付 Windows x64 客户端 |

## 反馈与复现

> 左下角弹出正在同步，请稍后保存:另一个程序一锁定文件的一部分，进程无法访问(os error 33)

打开已绑定的本地笔记库，编辑一篇笔记，在该库仍在后台同步时保存。同步过程持有库级文件锁。旧版 `Notebook::save_bytes` 只尝试获取一次锁，冲突就返回错误，桌面命令会把整条系统错误链显示在编辑器里。文本和插件字节保存共用此入口。

## 验收条件

- [x] 短暂占锁时，一次保存即可在锁释放后写入并返回新内容哈希。写入前继续使用同一把库锁。
- [x] 锁持续被占用时，保存会在有限时间内结束，给出可操作的中文反馈，编辑器保留未保存状态，可以再次保存。
- [x] 持锁方更新原文件或阅读保护后，等待中的保存须按最新保护状态和原始内容哈希校验，保留磁盘上的版本。其他文件系统错误应保留诊断信息。
- [x] 在任务工作树运行核心回归、真实服务同步验收，构建 Windows x64 客户端，登记实测平台与真机验收步骤。

## 第二轮需求与验收条件

2026-12-04 用户要求同时完成慢网络下即时本地保存、保存后主动后台同步。以 Windows 桌面客户端为验收入口。

- [x] 暂停清单、上传或下载响应时，本地文本和插件仍能保存。同一时刻只运行一轮库同步。同步落盘前重新核对本地内容，保留并发编辑，下轮继续收敛。
- [x] 开启自动同步时本地写入成功即安排后台同步，短时间连续保存合并。同步进行中再次保存会追加一轮，失败的保存不触发上传。关闭自动同步时尊重设置，断网时可保存，联网后继续同步。
- [x] 编辑器未保存时仍可按原周期拉取其他设备的改动。检查账号切换和退出期间的任务归属，使用独立测试服务、受控并发回归及构建的客户端验证。

## 兼容性、升级与交付计划

以 `v1.4.0` 的本地笔记、同步状态及服务端的文件、历史和引用为兼容基线。改动限于本地保存协调，无需迁移服务器或本地数据。用原有笔记和同步状态验证覆盖保存、冲突保护、再次同步。发布时替换客户端，回滚时换回 v1.4.0 客户端并使用同一目录。沿用部署的最低客户端版本与升级提示。计划在任务工作树运行 `cargo test --locked -p wenote-sync`、使用独立测试服务运行 `two_devices_and_web_converge`，构建桌面前端和 Windows 验收包。

## 状态记录

- 2026-12-04 `PLANNED`。登记独立修复，在任务分支验收。
- 2026-12-04 `IN_PROGRESS`。使用独立文件句柄制造与后台同步相同的排他锁竞争，从本地文本与字节保存入口复现。
- 2026-12-04 `DELIVERED`。任务分支受测提交 `41d2d0795c816c587c2fde20626d095f1941695a`，已检查暂存差异及 Windows 包完整性。保留工作树、客户端、示例数据和本机服务，等待 Windows 用户验收。

- 2026-12-04 `CHANGES_REQUESTED` → `IN_PROGRESS`。用户确认两项优化，补充上述并发与同步调度验收条件。

## 测试记录

| 命令 | 退出 | 结果 |
| --- | --- | --- |
| 基线 `cargo test --offline --locked -p wenote-sync --lib notebook::save_tests` | 101 | 4 项回归均失败。macOS 上真实锁冲突返回 `os error 35`，文本、插件字节与权限更新用例均在持锁期间立即返回。持续占锁用例显示原始系统错误。锁库在 Windows 上将同一条件映射到 `ERROR_LOCK_VIOLATION`（33）。 |
| 修复后同一命令 | 0 | 短时等待只写一次，原文变化和阅读保护变化均按取锁后的状态拒绝写入，超时后可重试。4 项通过。 |
| `cargo test --offline --locked -p wenote-sync` | 0 | 自审补测丢失锁文件的真实 I/O 错误后，15 项核心单测、4 项账号存储和 1 项本地阅读保护回归通过。 |
| `WENOTE_API=dist/local/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs` | 0 | 独立临时 API 上的双设备及网页收敛、冲突、账号迁移、安卓账号和离线重开等 8 项测试通过。 |
| `node --test apps/web/tests/desktop-close.mjs apps/web/tests/desktop-storage.mjs` | 0 | Chrome 使用生产桌面前端和原生接口夹具跑通保存失败后保留编辑、关闭保护、重试保存、账号登录和切换笔记库。 |
| `npm run build:desktop --prefix apps/web` | 0 | 桌面前端 TypeScript 检查和生产构建通过。 |
| Windows `cargo build`（命令见下方），同一目标 `cargo test --release -p wenote-sync --lib --no-run` | 0 | 交叉构建 Windows x64 客户端及含 5 项保存回归的 Windows 单测程序。此处未在 Windows 真机执行。 |
| `unzip -t dist/acceptance/WeNote-Save-Sync-Windows-x64.zip`、`file` 及 `x86_64-w64-mingw32-objdump -p` | 0 | GUI 主程序、WebView2 加载器及示例 API 都是 Windows x64 PE 文件。核对主程序内嵌的独立应用标识和新超时文案，归档程序与构建产物字节一致。 |
| `cargo test --offline --locked --workspace --lib` | 0 | 8 项桌面、15 项同步核心单测通过。 |
| `python3 dist/local/check-native-save.py` | 0 | 在独立 macOS WKWebView 里实际登录、编辑、点击保存。对回环测试服务的真实同步请求延迟回包，验证锁仍由同步持有、保存待处理及磁盘仍是原文。放开同步后一次点击即保存。第二次持续持锁，5,024 毫秒时回报尚未保存，正文可继续编辑，之前的落盘版本完整。释放后点击重试，再同步并用服务端 API 核对最终正文。 |

### 第二轮红阶段

`cargo test --offline --locked -p wenote-sync --test save_during_sync` 退出 101。暂停拉取清单和下载正文时，两个真实同步核心用例均在 5 秒后收到「修改尚未保存」。构建桌面前端后运行 `node apps/web/tests/desktop-storage.mjs` 退出 1。通过界面保存两次，停用周期计时器，预期工作库收到一次同步，实际为零。

## 实现与自审

Tauri 的 `notebook` 命令已在阻塞工作线程执行。保存直接尝试获取同一把库锁，只有文件锁库报告本平台的锁竞争错误时才每隔最多 50 毫秒重新尝试，等待上限为 5 秒。锁持续被占用时返回可重试且明确标为未保存的提示。阅读权限、目标路径和原始内容哈希在获得锁后检查，写入继续使用原有的原子文件替换。文本和插件共用同一入口。

复查了前台与后台的锁文件、Tauri 错误链、编辑器清除未保存状态的时间以及 MCP 对「正在同步」的既有重试判断。缺少锁文件时保留底层 `NotFound`。服务器源码与 `v1.4.0` 一致，发布配置默认最低版本为 `1.1.0`，原有 426 升级提示继续由部署控制。双设备测试验证已有笔记、历史和冲突副本，账号存储回归验证已有绑定和离线修改。

原生验收使用从 ZIP 提取的示例数据副本及独立应用标识。驱动前两次分别按按钮文本、外层容器判断时中止。改用笔记的无障碍名称及正文所属的可编辑区域后，完整复测通过。自审后重跑了核心和桌面回归，`rustfmt --check`（新增测试文件）与 `git diff --check` 均退出 0。

## 第一轮验收环境

Windows x64 验收包位于 `dist/acceptance/WeNote-Save-Sync-Windows-x64.zip`，SHA-256 为 `33d6c4c34f31eff60c79aac7384e907b898394cd1fbf5381574c84c96f9849ec`。从任务工作树构建桌面前端后，再运行以下命令生成 Windows 客户端。

```sh
RUSTC_BOOTSTRAP=1 CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc \
  TAURI_CONFIG='{"productName":"WeNote Save Test","identifier":"com.wenote.desktop.savesynctest"}' \
  cargo build --offline --locked --release --target x86_64-pc-windows-gnu \
  -Zbuild-std=std,panic_abort -p wenote-desktop --bin wenote-desktop
```

双击 `Check-Save.cmd` 可直接运行随包的 Windows 原生锁测试。5 项测试各自使用临时笔记目录，包含短时等待、内容与权限变化、超时重试和真实 I/O 错误。

1. 在装有 WebView2 的 Windows x64 系统解压 ZIP，打开 `Start-Test-Server.cmd`，保持该窗口运行。随包服务只监听本机 `127.0.0.1:18961`，数据在解压目录的 `server/data/` 中，按 Ctrl+C 可以停止。
2. 打开 `WeNote.exe`，在「切换服务器」添加 `http://127.0.0.1:18961`，使用普通账号 `save-sync@example.invalid` 登录。密码随交付消息提供。首次打开时选择空的测试笔记目录。
3. 打开「同步保存验收 → 同步中保存.txt」，在同步期间编辑并按一次 Ctrl+S。短时占锁释放后显示「已保存到本地目录」。重新打开应能看到所保存的文字。持续占锁时仍显示未保存，可以在同步结束后重试。

测试服务用 `GOOS=windows GOARCH=amd64 CGO_ENABLED=1 CC=x86_64-w64-mingw32-gcc go build -mod=readonly -o ../../dist/local/wenote-test-api.exe ./cmd/wenote-api` 从任务树 `services/api` 构建。归档的示例库仅含一个测试账号和一篇示例笔记。打包前移除快照中的访问与刷新会话，通过 SQLite 完整性与外键检查。在空目录解压该快照，以同源码的本机服务实际登录并核对了示例全文。

同一工作树的本机验收实例使用 `WENOTE_PUBLIC_URL=http://127.0.0.1:18961 ./scripts/local.py start --port 18961`，PID `83117`，日志 `dist/local/server.log`，数据目录 `services/api/data/`，停止命令 `./scripts/local.py stop`。本机网页登录地址为 `http://127.0.0.1:18961`。上述账号已通过该实例的登录 API 读取指定笔记。

## 第二轮实现与验收

桌面客户端本地文本、Markdown 和插件字节成功写盘后，通过当前账号的保存回调安排同步。连续写入采用 350 毫秒合并窗口，Windows、macOS 和 iOS 的账号库只同步本次保存涉及的库。已有同步时等待其完成，期间新保存的内容触发下一轮。周期或手动全库检查遇到单库上传时，会接续检查其余库。自动同步开关控制保存触发，离线改动留在磁盘上，恢复联网后参与同步。Android 使用已有账号级同步入口。

同步进程继续独占同步工作锁。保存与同步共享原有库锁，与旧版独占库锁、迁移和结构变更保持互斥。本地文件比较与替换使用短期正文锁。枚举目录时分批取锁。目录扫描中的正文读取与哈希计算、同步中的 HTTP 请求均在正文锁外完成。下载、冲突处理和进入回收站前重新核对本地版本。如果编辑器在途保存，当前轮保留已确认的版本及游标，下轮重新合并。批量操作的完成计数只在完整扫描结束时更新。

| 验证入口 | 退出 | 观察结果 |
| --- | --- | --- |
| `cargo test --offline --locked -p wenote-sync`、`cargo test --offline --locked --workspace --lib` | 0 | 暂停拉取期间保存文本、暂停上传期间保存字节、拒绝第二个并行同步、下载期间修改同篇并在下轮合并、远端删除期间再次编辑均通过。原有锁等待、权限和文件变更保护回归通过。桌面 8 项单测通过，原有 1 项公网用例跳过。 |
| `WENOTE_API=dist/local/wenote-api CARGO_NET_OFFLINE=true node tests/e2e/desktop.mjs` | 0 | 临时 API 的双设备和网页收敛、账号存储和 Android 同步共 8 项通过。 |
| `cargo test --offline --locked -p wenote-sync --test reading -- --ignored` | 0 | 在示例库的独立临时副本上验证受保护的编辑暂缓上传、解锁后上传、文件移动和撤销。首次夹具用了整数邮箱验证时间导致登录 401，改用仓库测试的 `email_verified_at=created_at` 后通过。 |
| `npm run build:desktop --prefix apps/web`，`node --test apps/web/tests/desktop-storage.mjs apps/web/tests/desktop-close.mjs apps/web/tests/android-entry.mjs apps/web/tests/ios-entry.mjs` | 0 | 桌面实际点击保存，关闭定时器后两次保存只启动一次目标库同步。在途保存、失败保存、关闭开关、断网重连、周期补拉另一库及账号切换后的迟到通知均通过。4 组浏览器用例通过。 |
| `python3 dist/local/check-native-save.py` | 0 | macOS WKWebView 使用真实客户端、延迟代理和独立 API。拉取请求暂停超过 5 秒，界面保存和磁盘确认用时 36 毫秒。单独开启自动同步，376 毫秒后观察到同步请求。该请求暂停时再次保存，服务器 API 最终读回最后一次编辑。 |
| `CARGO_NET_OFFLINE=true python3 tests/performance/sync.py 1000 10000` | 0 | macOS 回环夹具每篇 4 KiB，空闲同步三轮中位数为 27 毫秒、193 毫秒；扫描读取正文字节均为 0。 |
| Windows x64 `cargo build` 及同一交叉目标的 `cargo test --lib --test save_during_sync --no-run` | 0 | 构建参数沿用第一轮。核对 PE32+ x64 标识、专用客户端标识、归档校验和与归档中程序逐字节一致。Windows 真机运行待验收。 |

自审发现远端删除与连续保存重叠时会先产生多余的冲突副本，迁移也可能复制新增的进程锁文件。两个用例先在 `--test account_storage --test save_during_sync` 失败，再通过。在回收前先核对扫描哈希，同时保留用户笔记目录中的同名文件。修正单库上传期间的全库检查、失败重试及退出时的状态清理后，重跑桌面、同步核心和双设备回归。

现有服务器、数据库、协议及笔记格式兼容 `v1.4.0`。升级时替换客户端，已有离线笔记随下轮同步读取。回退时正常退出客户端，换回 v1.4.0 并使用同一目录。新增的运行锁文件可以保留，服务端的最低版本配置与 426 升级提示沿用第一轮记录。

### 第二轮 Windows 入口

`dist/acceptance/WeNote-Save-Sync-R2-Windows-x64.zip` 的 SHA-256 为 `82ade6f022de810fc685fcb24d3dd118f5372b99814ad39538fa54a173bdc70c`。解压后先打开 `Start-Test-Server.cmd`，再运行 `WeNote.exe`。连接 `http://127.0.0.1:18961`，使用 `save-sync@example.invalid` 登录，密码随交付消息提供。独立服务状态已复核，本机登录和读取示例笔记的 HTTP 状态均为 200。

1. 在「设备与同步」开启前台自动同步，编辑并保存「同步中保存.txt」。在本机浏览器登录同一服务并打开笔记，检查最新正文。断网保存新内容，恢复联网后再检查一次。
2. 运行 `Check-Save.cmd`。程序用临时目录检查 5 项本地保存保护，再暂停本机 HTTP 请求验证 3 项保存与同步竞态。运行期间可看到每个用例的结果。

- 2026-12-04 `DELIVERED`。第二轮受测提交 `0a98d7b223ebce7c7fceae685c1b4d6b18bde34d`，工作树、Windows 客户端、示例账号和 18961 端口的独立验收服务保留供验收。

## 用户验收

2026-12-04 用户确认「验收完毕」，任务由 `DELIVERED` 转为 `ACCEPTED`。本轮验收包含同步期间保存及本地保存后自动同步，受测提交为 `0a98d7b`，交付记录为 `40d8c04`。

## 合并与清理

2026-12-04 17:34（上海），任务由 `ACCEPTED` 转为 `MERGED`。本地 `main` 从 `52f62f7` 快进至验收记录 `106f698`。已用 `git merge-base --is-ancestor` 核实受测提交 `0a98d7b` 和验收记录均已合入。受测提交至合入时仅更新了任务记录和账本。

收尾复测 `cargo test --offline --locked -p wenote-sync --test save_during_sync`，3 个并发用例通过。桌面回归 `node --test apps/web/tests/desktop-storage.mjs` 通过，两条命令均退出 0。

两轮 Windows 包和验证记录均已归档。两个 ZIP 的 SHA-256 与交付记录一致，归档内所有条目通过 CRC 检查。[第二轮 Windows x64 验收包](../../dist/acceptance/FIX-20261204-save-during-sync-0a98d7b/WeNote-Save-Sync-R2-Windows-x64.zip)

已停止任务服务，确认端口 `18961` 停止监听且 PID 记录已移除。停服后的 7 个验收数据文件与归档逐一校验一致，SQLite 完整性与外键检查通过。原任务工作树与本地任务分支均已删除。
