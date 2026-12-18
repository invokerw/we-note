# FIX-20261217-desktop-icons 桌面端退出后保留选定图标

| 字段 | 内容 |
| --- | --- |
| 类型、影响面 | `bugfix`，desktop（macOS、Windows） |
| 日期、状态 | 2026-12-17，`MERGED` |
| 基线 | `main@5931aad` |
| 分支、验收方式 | `codex/bugfix-desktop-icons-20261217`，任务分支验收 |
| worktree | `/Users/weifei/.codex/worktrees/desktop-icons-20261217/we-note` |
| 服务 | 无服务端变更，使用独立本地验收环境 |

## 用户原始需求

> mac 在图标设置成小黄书之后，启动会从小彩书变成小黄书关闭又变回去了。这是为啥
>
> 可以实现吗？
>
> 好，windows好像也有快捷方式固定栏不变化的问题。你看俺能解决吗

## 范围和验收条件

v1.12.0 在「头像 → 个人设置 → 外观 → 应用图标」选小黄书，将程序固定，完全退出再启动。旧版只在运行中改 Dock 或窗口，磁盘仍是小彩书。Windows 现象来自用户反馈，需区分快捷方式内容和系统图标缓存。

- [x] macOS 对可写的本应用包持久设置所选图标，退出后系统仍能读到，切换和恢复默认有效。保留运行时切换。核对应用内容、普通和严格签名校验差别。
- [x] Windows 更新当前用户桌面、开始菜单与任务栏现有的本应用快捷方式，保留目标、参数、固定状态和其他应用。选择不同颜色有独立图标路径，恢复默认使用程序原图，通知系统刷新，记录缓存和权限边界。用户已整体验收，本机仅完成交叉编译与安装包检查，未在 Windows 桌面实测。
- [x] 兼容旧版 `app-icon.json`，启动时修复升级替换的资源。未选择时不主动覆盖自定义图标。持久化失败不阻止启动或窗口图标切换，向用户说明限制。
- [x] 验证八款资源、重启、恢复和异常。明确本机已验证和待 Windows 实机核对的范围。排除改写签名资源、系统全局缓存、强制重启 Dock 或 Explorer、重新固定、移动端及 Linux 行为改动。

### 界面入口

外观页 `AppIconSettings` 沿用现有 Ant Design Button、图标、主题 ConfigProvider 和外层 Mantine AppShell，调整平台提示，不改布局和其他入口。

## 兼容性和升级计划

上一正式版 `v1.12.0@1927ee8`。不改服务器、库文件、引用、协议或旧客户端升级逻辑，最低版本保持 1.1.0。安装新桌面版后沿用本机原有配置，检查小黄书、重开和恢复默认。发行时随客户端打包资源并注明系统权限和缓存限制，无数据迁移。回滚前恢复默认，再换回 v1.12.0，服务及数据无需恢复。

## 记录

- 2026-12-17 `PLANNED`。已在独立 worktree 登记，待写回归测试。
- 2026-12-17 `IN_PROGRESS`。先用 Rust 平台测试和 Chrome 外观页回归复现，再执行 `cargo test --locked -p wenote-desktop --lib`、`node --test apps/web/tests/app-icons.test.mjs`、`node apps/web/tests/desktop-updater.mjs`。在本机 macOS arm64 打包独立应用并用临时目录测试，MinGW 交叉构建 Windows x64，检查快捷方式测试可编译。独立服务计划使用端口 18986。

## 失败测试

- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、`npm ci --prefix apps/web --prefer-offline --no-audit --no-fund`、`npm run build:desktop --prefix apps/web` 均退出 0。`node apps/web/tests/desktop-updater.mjs` 退出 1，旧版 Windows 外观页只说明应用窗口。
- `bash dist/icon-check/mac-build.sh` 退出 0。`python3 dist/icon-check/finder.py` 退出 1，向独立标识预置 v1.12.0 的 `"yellow"`，实际启动并退出后副本缺少 Finder 图标。
- `cargo test --locked --offline -p wenote-desktop --lib app_icon` 和 `bash dist/icon-check/windows.sh check --tests` 均退出 101，缺少应用包和快捷方式同步函数、ICO 资源和 Windows `GetPath` 绑定。Windows 用例在临时目录创建真实 Shell Link，本机仅可交叉编译。
- 自审时复核只读位置恢复默认的情况。`cargo test --offline --locked -p wenote-desktop --lib app_icon` 退出 101，旧实现没有失败重试记录。`python3 dist/icon-check/check-pe.py` 首次退出 1，安装器设了快捷方式 AppUserModelID，程序缺少对应初始化调用。

## 实现与自审

- 保留现有设置格式和运行时图标。先落盘本机偏好，成功后才同步系统。同步失败时保留本次选择、显示「重试」，以 `app-icon.pending` 标识待重试的颜色。自审时加入此项，避免恢复默认失败后误当成新安装而跳过。启动时重新应用非默认项或重试失败操作。
- macOS 只对主应用包调用 `NSWorkspace`。查到自定义图标文件时，常规启动不反复重写。升级替换应用后若该文件消失，则恢复此前选择。恢复默认由系统移除自定义图标。没有替换 `Contents` 内部资源或重新签名。
- Windows 按当前用户的 Desktop、Programs、产品菜单组和 User Pinned 下的 TaskBar 查找已有 `.lnk`。只更改实际目标匹配当前可执行文件的快捷方式，保留参数并逐项请求刷新。不同颜色使用各自的 ICO，原子写入，损坏时重建。后台串行处理，读取最新设置。自审后统一了进程与安装器的应用标识。没有写注册表、清空系统缓存、取消固定或重启 Explorer。
- 复查新文件、完整差异、原生调用、设置失败和恢复路径。只增加既有原生依赖的功能开关，未引入新包。`git diff --exit-code v1.12.0 -- services crates` 退出 0。升级无需修改服务数据，回滚先恢复默认。没有在真实服务器执行迁移。

## 通过测试

| 命令 | 退出状态 | 结果 |
| --- | --- | --- |
| `cargo test --locked --offline -p wenote-desktop --lib app_icon` | 0 | 首轮四项通过。追加失败重试后由完整库测试覆盖五项 |
| `cargo test --locked --offline --workspace --lib` | 0 | 客户端 13 项、同步库 15 项通过，既有依赖公网的测试按原配置忽略一项 |
| `cargo clippy --locked --offline -p wenote-desktop --lib --tests --no-deps` | 0 | 既有 `updater.rs:259` 有多余单元表达式提示，本次涉及文件无警告 |
| `npm run build:desktop --prefix apps/web`、`node --test apps/web/tests/app-icons.test.mjs` | 0 | TypeScript、桌面前端、默认和备选资源通过 |
| `node apps/web/tests/desktop-updater.mjs`、`node apps/web/tests/macos-local-test.mjs`、`node apps/web/tests/android-entry.mjs` | 0 | Chrome 操作真实设置组件，原生返回值用测试数据。1100 像素浅色 Windows、690 像素深色 Mac 的提示、选中、部分失败、重试和重置，以及隔离登录、手机布局回归通过 |
| `bash dist/icon-check/mac-build.sh`、`python3 dist/icon-check/finder.py` | 0 | 用真实客户端副本和旧版 yellow 配置重新执行失败场景，退出后保留系统文件，普通签名通过，Contents 与原包逐文件一致 |
| `bash dist/icon-check/mac-cycle.sh`、`python3 dist/icon-check/mac-cycle.py` | 初次 1，修正比较方式后 0 | 独立 WebView 调用真实 `app_icon`，每次退出后从另一个进程读图标。初次逐字节比较恢复默认的 PNG 未通过。改用 `go run dist/icon-check/pixels.go`，八款均最接近对应原图，默认与初始图像每通道平均差 0.00279/255 |
| `codesign --verify --deep --strict --verbose=2 'dist/桌面图标验收/WeNote Dock Test.app'` | 0 | 原始交付包及已安装的正式版均通过。副本改图标后普通校验通过，严格校验因 FinderInfo 和资源分支退出 1，恢复默认后重新通过 |
| `bash dist/icon-check/windows.sh check --tests`、`bash dist/icon-check/windows.sh test --release --no-run --lib` | 0 | 在 Mac 通过 `x86_64-pc-windows-gnu` 和 `-Zbuild-std=std,panic_abort` 交叉编译应用与真实 Shell Link 测试。该 Windows 测试在临时目录验证改名链接、同名不同程序、参数、换色与重置，尚未在 Windows 执行 |
| `bash dist/icon-check/build-nsis.sh`、`python3 dist/icon-check/check-pe.py` | 0 | 交叉打包独立标识的 NSIS 安装程序，检查 x64 主程序、七款备选图、任务栏应用标识和 Shell 导入 |
| `python3 dist/icon-check/package-windows.py`、`unzip -t 'dist/桌面图标验收/WeNote-Icons-Windows-x64.zip'` | 0 | Windows x64 本机服务与示例库已打包。SQLite 完整性与外键通过，只含测试用户，移除了会话。在 Mac 上用同源程序打开快照并验证登录和笔记。`cmp` 确认归档前的安装包与构建输出一致 |

`dist/icon-check` 下的脚本与日志保留在本轮验收工作区。持续回归入口为 Rust 库测试和 `apps/web/tests/desktop-updater.mjs`。本轮没有改动用户的固定栏，macOS 实测范围为运行时接口、应用退出后访达图标和重开。固定的 Dock 项是否立即刷新及 Windows Explorer 的实际显示仍需人工验收，特别是系统未暴露为 `.lnk` 的固定项。未测试所有用户的公共目录、只读安装和第三方启动器。

## 验收环境和步骤

- `./scripts/local.py start --port 18986`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:18986/healthz`、`python3 dist/icon-check/login.py`、`node dist/icon-check/login-ui.mjs` 均退出 0。普通账号 `desktop-icons@example.invalid` 在 `http://127.0.0.1:18986/` 登录并读取「桌面图标验收」下的《小黄书.md》。密码见交付消息。此任务不涉及 GM。服务 PID `28659`，日志 `dist/local/server.log`，数据 `services/api/data`。验收完成后在任务树用 `./scripts/local.py stop` 停止。
- Apple 芯片 Mac 执行 `open 'dist/桌面图标验收/WeNote Dock Test.app'`。独立标识 `com.wenote.desktop.localtest.dock20261217`，已设置上述服务地址，使用 ad hoc 签名。将测试程序保留在程序坞。
- Windows x64 解压 `dist/桌面图标验收/WeNote-Icons-Windows-x64.zip`。双击 `Start-Test-Server.cmd` 启动同地址的本机服务，安装 `WeNote-Icons-Setup.exe`，选择创建桌面快捷方式并将测试版固定到任务栏。安装包未签发行者证书。独立应用标识 `com.wenote.desktop.localtest.icons20261217`。客户端手动选择测试服务器，首次使用新空目录作为笔记库位置。关闭脚本窗口即可停止 Windows 测试服务。
- 客户端登录后在「头像 → 个人设置 → 外观 → 应用图标」选小黄书，核对访达、快捷方式及固定项。完全退出再启动，检查所选图标。切到小紫书后恢复默认，确认小彩书及原有快捷方式可用。写入失败时确认选择仍保留并可重试。网页端只用于验收账号，图标切换需要客户端。

## 首轮交付

2026-12-17 `DELIVERED`。在原工作区交付 `codex/bugfix-desktop-icons-20261217@2be9592`，待验收，未合入 `main`。自审及 `git diff --cached --check` 通过。测试包和独立服务保留，待核对两个系统的实际固定项。Windows ZIP 的 SHA-256 为 `249f59f15245759e373e5d2d8d0e7a7537dd6956df16bbcc5cc1f3fc17c8d3ab`。

## 验收与合并

2026-12-18 10:18（北京时间）`ACCEPTED`。用户确认“验收完毕”。受测提交 `2be9592` 至交付提交 `4317d8a` 只更新了文档。`git diff --exit-code 2be9592 HEAD -- . ':!docs'`、`git diff --check main..HEAD` 均退出 0。`cargo test --locked --offline -p wenote-desktop --lib app_icon` 通过 5 项，`node --test apps/web/tests/app-icons.test.mjs` 通过 3 项。`python3 dist/icon-check/check-pe.py`、`codesign --verify --deep --verbose=2` 和 `unzip -tq` 均退出 0，Mac 主程序与 Windows ZIP 的 SHA-256 与交付时一致。

2026-12-18 10:19（北京时间）`MERGED`。主工作区执行 `git merge --ff-only codex/bugfix-desktop-icons-20261217`，本地 `main` 从 `5931aad` 快进至 `b57e458`。`git merge-base --is-ancestor 2be9592 main`、`git merge-base --is-ancestor b57e458 main` 与 `git diff --exit-code 2be9592 main -- . ':!docs'` 均退出 0。合并后 `node --test apps/web/tests/app-icons.test.mjs` 的 3 项测试全部通过。

`./scripts/local.py stop` 退出 0，已确认端口 18986 释放。两端验收包、前端构建产物、测试脚本和日志、Windows 测试程序、验收服务及停服后的数据已在主工作区 `dist/accepted/FIX-20261217-desktop-icons/` 本地归档。原件与归档逐项比对一致，589 个文件通过 `shasum -a 256 --quiet -c SHA256SUMS`，两份数据库的 `PRAGMA quick_check` 均为 `ok`。归档的原始 Mac 验收包严格签名校验及 Windows ZIP 完整性检查通过。`git worktree remove`、`git branch -d` 均退出 0，已确认任务工作区和本地任务分支移除。本轮未推送或发布。
