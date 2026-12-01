# Windows 笔记库存储位置显示

2026-12-01 登记 `PLANNED`。用户反馈 Windows 首次建库时看到 `\\?\D:\dir`，要求「好。修复下显示吧」。基线为 `main@2fbcc70`，任务分支为 `codex/bugfix-storage-path-display-20261201`，在 `/Users/weifei/code/we-note-FIX-20261201-storage-path-display` 验收。

## 范围与验收条件

- Windows 空账号登录并选择目录，建库页显示 `D:\dir`。网络共享位置显示 `\\server\share\dir`。普通路径和其他设备命名空间按原文展示。
- 重新选目录时的上次位置、正在同步及同步结果使用同一种路径表示。格式化仅用于展示，保留账号配置中的原始路径，创建并同步第一个库成功。
- 使用现有建库表单、同步页面文本和 WorkspaceShell 布局，沿用当前主题和控件。本次只涉及桌面端字符显示。

## 验证与交付计划

在任务 worktree 用 `npm run build:desktop --prefix apps/web` 构建，使用 `node apps/web/tests/desktop-storage.mjs` 在 Chrome 复现并回归，交叉构建 Windows x64 验收包，连接验收者已有的 WeNote 服务。Windows 原生运行由用户验收。

## 兼容与升级

上一正式发布基线 `v1.0.0`。客户端升级可直接替换桌面程序并沿用原账号存储配置。回归时检查已保存的规范路径。服务器数据、引用、恢复、通信协议和最低客户端版本沿用现行实现，无需迁移或新增低版本提示。回滚时换回原客户端。发布清单仅需列出 Windows 路径显示修正。

## 状态与证据

- 2026-12-01 `IN_PROGRESS`，用户已要求实施，先验证修复前的建库页面。
- 红阶段 `npm ci --offline --prefix apps/web` 和桌面前端构建均退出 0。`node apps/web/tests/desktop-storage.mjs` 退出 1，建库页面原样显示带 `\\?\` 的目录，实际值与预期值仅相差此前缀。
- 绿阶段同一构建及页面测试均退出 0。Chrome 使用生产前端和模拟的原生目录返回值，覆盖本地盘符、网络共享、卷命名空间、普通目录、中文名称、已有配置的读取和首次建库后的自动同步。
- `node apps/web/tests/sync-conflicts.mjs`、`node apps/web/tests/ios-entry.mjs` 和 `node apps/web/tests/android-entry.mjs` 均退出 0。
- 自审检查了目录绑定、持久化、建库和同步调用。只有文本描述和建库页显示参数使用格式化结果。测试核对了客户端保存的原路径和同步结果页文字。`git diff --check` 通过。
- `RUSTC_BOOTSTRAP=1 CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-gcc cargo build --offline --locked --release --target x86_64-pc-windows-gnu -Zbuild-std=std,panic_abort -p wenote-desktop --bin wenote-desktop` 退出 0。`file` 确认 EXE 和 WebView2Loader.dll 均为 Windows x64，`unzip -t` 退出 0。
- 验收时解压 `dist/acceptance/WeNote-Windows-x64.zip` 并运行 `WeNote.exe`，连接原有 WeNote 服务，以空账号选择本地目录或网络共享，核对页面上的目录后创建第一个笔记库。包 SHA-256 为 `3d0e2e25f09775f93bad86224c6a6f9ca3439111c692348fdc491dec24778bc0`。原生 Windows 文件选择器和 WebView2 仍待真机验收。
- 2026-12-01 `DELIVERED`。受测提交 `066df1a`。分支、worktree 和 Windows 验收包已保留，等待用户验收。
- 2026-12-01 `ACCEPTED` → `MERGED`。用户确认验收完毕，本地 `main` 快进至 `0b3399f`，已核实受测提交 `066df1a` 在其历史中。验收包归档至主工作区 `dist/acceptance/FIX-20261201-storage-path-display/WeNote-Windows-x64.zip`，逐字节比对与 ZIP 完整性检查均通过。同日清理了任务 worktree 和本地任务分支。
