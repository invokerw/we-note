# 同步期间保存本地笔记

| 项目 | 内容 |
| --- | --- |
| 任务 | `FIX-20261204-save-during-sync` · `bugfix` · 2026-12-04 |
| 状态 | `IN_PROGRESS` · 第二轮从首轮交付 `bbb244c` 继续 |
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

- [ ] 暂停清单、上传或下载响应时，本地文本和插件仍能保存。同一时刻只运行一轮库同步。同步落盘前重新核对本地内容，保留并发编辑，下轮继续收敛。
- [ ] 开启自动同步时本地写入成功即安排后台同步，短时间连续保存合并。同步进行中再次保存会追加一轮，失败的保存不触发上传。关闭自动同步时尊重设置，断网时可保存，联网后继续同步。
- [ ] 编辑器未保存时仍可按原周期拉取其他设备的改动。检查账号切换和退出期间的任务归属，使用独立测试服务、受控并发回归及构建的客户端验证。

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

## 实现与自审

Tauri 的 `notebook` 命令已在阻塞工作线程执行。保存直接尝试获取同一把库锁，只有文件锁库报告本平台的锁竞争错误时才每隔最多 50 毫秒重新尝试，等待上限为 5 秒。锁持续被占用时返回可重试且明确标为未保存的提示。阅读权限、目标路径和原始内容哈希在获得锁后检查，写入继续使用原有的原子文件替换。文本和插件共用同一入口。

复查了前台与后台的锁文件、Tauri 错误链、编辑器清除未保存状态的时间以及 MCP 对「正在同步」的既有重试判断。缺少锁文件时保留底层 `NotFound`。服务器源码与 `v1.4.0` 一致，发布配置默认最低版本为 `1.1.0`，原有 426 升级提示继续由部署控制。双设备测试验证已有笔记、历史和冲突副本，账号存储回归验证已有绑定和离线修改。

原生验收使用从 ZIP 提取的示例数据副本及独立应用标识。驱动前两次分别按按钮文本、外层容器判断时中止。改用笔记的无障碍名称及正文所属的可编辑区域后，完整复测通过。自审后重跑了核心和桌面回归，`rustfmt --check`（新增测试文件）与 `git diff --check` 均退出 0。

## 验收环境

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
