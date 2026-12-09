# 笔记库管理与目录快捷建库

`FEAT-20261209-client-create-vault`，`feature`，2026-12-09。影响服务端、网页、桌面、Android 和 iOS。状态 `MERGED`。用户已在任务分支验收，本次功能已合入本地 `main`。基线 `main@90aa56b66dacebe9c8dd08c11a211c6ab3f3cb87`，原验收分支 `codex/feature-client-create-vault-20261209`，原工作树 `/Users/weifei/.codex/worktrees/client-create-vault-20261209/we-note`。

## 用户需求

> 现在创建笔记库的按钮在哪里呢？当我创建一个笔记库之后再想创建一个就找不到了
>
> 桌面端和移动端也要有这个功能吧。你看看如何做

> 我其实还需要一个库管理的功能，可以放到个人设置里面。可以增加删除库。删除库做二次确认，直接删除即可、上面的快捷新建笔记库也做

> 那我希望有一个清理的接口可以清理无用的库。你觉得如何做呢？我希望卸载的时候也提示是否删除所有个人数据

## 范围和验收条件

- [x] 已登录的桌面和手机用户，无论已有一个还是多个库，都可以从目录顶部当前库名旁的「新建笔记库」输入名称并创建。移动端从笔记列表右上角文件夹进入目录。
- [x] 新库属于同一账号，桌面和手机应用完成同步后进入新库，可以切回原库，重开应用可恢复所选库。首次建库沿用现有引导。
- [x] 空名称、取消、创建失败和重复提交得到处理。创建后同步失败可以重试，同一个库只创建一次。切换前保护未保存的笔记。
- [x] 在任务 worktree 构建客户端，验证桌面、Android 和 iOS 的入口，记录原生包、已实测范围和验收步骤。

- [x] 网页、桌面和手机的个人设置中均可打开「笔记库管理」，列出当前账号可用的库，标明当前库，提供新建与删除。目录快捷新建也要保留。
- [x] 删除时再次明确显示目标库名称与永久删除结果，取消不产生改动。仅库所有者可永久删除，删除后原库从服务端列表消失，不能通过内容或分享入口继续访问。
- [x] 删除非当前库保持原库，删除当前库后转到另一个可用库，删完最后一个可直接创建首库。删除失败保留原状态并显示原因。验证重启、同步及其他库内容。

已有 `account_vaults` 原生命令、账号存储、Android 库列表和切换流程负责建库和同步。目录行使用 Ant Design Button、现有 Choice 和 LibraryNameDialog，沿用客户端 ConfigProvider 主题及 Mantine AppShell 布局。补充范围包括网页个人设置、服务端永久删除与各端选库/刷新。现有同步协议继续使用。

### 本机清理与卸载

- [x] 桌面和手机从「个人设置 → 笔记库管理 → 清理本机副本」查看当前账号在这台设备上保存的库。每项显示库名、占用空间和本地修改状态。只将有服务端删除记录的库列为「云端已删除」。服务端保留可按原账号查询的库删除记录，使另一台设备离线数周后仍可核对。旧库缺少记录、离线或访问权限变化时显示「状态待确认」。
- [x] 在本机完成云端删库且本机还有副本时，结果提示提供「清理本机副本」快捷入口，点开即可预览该库。关闭提示后仍可从个人设置进入。
- [x] 用户勾选库后核对名称与大小，再点「删除本机副本」。有未同步修改、冲突副本或只在本机的文件时，显示明细，默认不勾选并提供本地导出。云端仍可用的库也可手动移除本机副本。移除后这台设备暂停同步该库，直到用户点「重新下载」。
- [x] 设置和桌面卸载器共用本机清理接口。预览返回本机登记的库、文件范围及风险，执行时只接受预览内勾选的项目。写入前停止相关同步，重新核对目录归属及文件变化。本机清理不会生成发往服务端的文件删除事件。取消、目录已移动及部分清理失败都有明确结果，失败项可重试。
- [x] 在「个人设置」和未登录时也能找到的本机设置入口提供「清除本机所有个人数据」。确认页列出当前系统用户在 WeNote 登录过的账号、应用内笔记与附件、草稿、登录凭据、设置和缓存。自选同步目录逐库展示路径、单独勾选，只处理 WeNote 可识别的文件。手动导出的文件、目录中的其他文件以及云端库均保留。
- [x] Windows 交互式卸载复用清理预览，默认保留数据。macOS 提供「卸载 WeNote」入口并在移除应用前询问，直接拖进废纸篓时可先用应用内清理。Linux 的 `.deb` 通过包管理器卸载时支持无人值守，用户可先从应用内清理。升级、覆盖安装和普通静默卸载均保留个人数据。
- [x] Android 10 及以上在系统支持的卸载界面启用「保留应用数据」选项。iPhone 在系统储存空间中沿用「卸载 App」保留文稿与数据、「删除 App」移除应用及其相关数据。两端均可在应用内预览并单独清理本机副本。
- [x] 用独立账号和临时文件夹验证跨设备删除、未上传笔记、同名库、混合目录、取消、失败重试和重启。Android 已验证交互式卸载、保留和清空后重装，以及覆盖安装保留本机数据。
- [ ] 待相应设备实机验收 macOS 与 Windows 交互式卸载、Linux 包管理器卸载及 iOS 系统储存空间中的卸载和删除。

## 兼容性与交付计划

最近正式版本 `v1.8.0`（`f904ad6`）。普通账号库使用既有的建库、列库和同步 API，在库响应新增按当前用户计算的 `can_delete`，增加所有者专用的 `DELETE /api/v1/vaults/{vault_id}`，成功返回 204。成员可以继续使用分配给自己的库。

部署时先备份数据库与对象存储，再升级服务端。启动迁移增加存储清理队列表和 ID 保留触发器。网页随服务更新，安装版更新后可使用个人设置管理。新客户端连旧服务时仍可建库，只有收到服务返回的删除权限才展示删除按钮。镜像最低客户端要求沿用 `1.1.0`，更低版本继续按原策略收到 426 和升级地址。下次发布说明应列出两个入口及删除的影响。

回滚前等对象清理任务完成，可换回旧服务和旧客户端继续访问其余库；已确认永久删除的库只能从独立备份恢复。使用正式版本对应的服务端程序在临时 SQLite 和文件存储创建账号、旧库与 `旧笔记.md`，用本次构建接管同一份数据，校验旧库权限，创建并删除另一个库，换回旧程序后再次登录并确认旧笔记存在。三步均退出 0。

## 开发记录

- 2026-12-09 `PLANNED`，从干净的本地 `main` 登记任务。
- 2026-12-09 `IN_PROGRESS`，先在工作区构建基线并用客户端入口测试复现，再实施建库、同步和切换，复测后交付任务分支与本机验收环境。

- 2026-12-09 用户补充个人设置中的库管理与永久删除、二次确认，并确认保留快捷新建。实施前已在原 worktree 修订验收条件。需使用本任务独立服务与专用测试账号。

- 2026-12-09 用户补充本机残留库清理和卸载时选择是否清除个人数据，已在本任务登记设计草案及待验收条件。此前交付包对应的功能和验证见下文。

- 2026-12-09 `IN_PROGRESS`。用户确认本轮设计。沿用端口 18983 与任务工作树，先在临时文件和独立账号上运行 Go 删除记录、Rust 本机清理与客户端交互失败测试，再构建各端安装包。

- 红阶段：`go test ./internal/httpapi -run TestOwnerPermanentlyDeletesOneVault -count=1` 退出 1，清理后没有持久删除记录。`cargo test --locked -p wenote-sync --test local_cleanup` 退出 101，缺少本机清理接口。`node --test apps/web/tests/local-cleanup.test.mjs` 退出 1，缺少清理选择逻辑。

### 实现和自审

- 网页、macOS / Windows 桌面、iOS 与 Android 的目录均显示带加号和「新建库」文字的按钮，辅助功能名称为「新建笔记库」。网页和安装版复用同一个命名表单和管理界面。快捷入口保护未保存的草稿，已建库后同步失败可重试打开。
- 确认弹窗写出要删除的库名、服务端笔记与附件及分享链接的影响，取消为默认焦点。服务器在同一事务中校验所有者并删除库和关联数据。列表、内容和分享会话立即失效，已有设备上的本地文件保留。服务端进程按分钟处理对象目录与暂存的导入文件，失败后重试，清理结束前保留库 ID。
- 自审发现删除后立即抢占维护锁会让紧接的请求偶发 503，改为由现有清理定时任务处理。第二个跨设备用例复现了本机目录过期时误进首库引导，已改为从管理页读取的服务端列表选取下一个库，Android 在需要时先同步它。
- 两个 Xcode 自动写入的构建字段已从提交差异移除。`git diff --check`、两个改动 Rust 文件的 `rustfmt --edition 2021 --check` 通过。额外的 `cargo fmt --all -- --check` 指出基线另有 5 个未修改的 Rust 文件存在格式差异。

### 前一轮库管理验证记录

| 验证 | 命令与结果 |
| --- | --- |
| 需求复现 | 基线运行 `node apps/web/tests/desktop-storage.mjs`、`android-entry.mjs`、`ios-entry.mjs` 找不到下一次建库入口。服务端聚焦测试在 DELETE 得到 405。网页管理测试在设置中找不到「笔记库管理」。跨设备用例最初无法打开另一设备创建的笔记，文字入口断言最初读到「＋」。这些用例在修复前均退出 1。 |
| 服务端与同步 | `cd services/api && go test ./...`、`cargo test --locked --workspace` 退出 0。所有者、编辑成员、未登录、重复删除、另一个库的笔记、既有分享会话和新访客、暂存导入与物理对象清理均有检查。 |
| 网页和安装版入口 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`（78 项）退出 0。`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 和 `node apps/web/tests/ios-entry.mjs` 退出 0。覆盖宽窄屏、浅深色、取消、创建失败、已创建后打开重试、未保存草稿、删除失败、当前与非当前库、最后一个库、重启恢复。 |
| macOS | 任务分支 Tauri 构建的 macOS `.app` 通过 `codesign --verify --deep --strict`。原生窗口用临时账号从设置新建第二个库，取消后再次确认永久删除，回到原库。最终包启动后通过交付账号登录、从目录打开设置并核对「工作笔记」。[管理界面](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/macos-vault-manager.png) |
| Android | Tauri `android build --ci --apk --debug --target aarch64`，独立安装 ID `com.wenote.desktop.vaultqa`。`apksigner verify` 通过，BlueStacks `127.0.0.1:6610` 实装最终 APK，通过原生 WebView 点击目录快捷新建、检查当前库、取消、确认删除并重新打开原库的 `保留.md`，服务端再次列库仅剩原库。[管理界面](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/android-vault-manager.png) |
| iPhone | Tauri `ios build --ci --target aarch64-sim --debug`，签名校验通过。专用 iPhone 17 模拟器 `WeNote-Vault-18983`，已安装最终构建并用新账号执行 XCTest，确认目录快捷创建、设置取消和永久删除、原库仍在。[XCTest 报告](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/Final.xcresult) 中 1 项通过，0 失败。[管理界面](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/iphone-vault-manager.png) |

Windows、Linux 安装包和实体手机未在本轮实机运行。手机实测使用 Android 模拟器与 iPhone 模拟器。

## 前一轮库管理验收记录

2026-12-09 `DELIVERED`。受测功能提交 `122374a`，分支 `codex/feature-client-create-vault-20261209`。当时使用本任务的独立服务和本地构建产物验收。

1. 验收时打开 `http://127.0.0.1:18983/?vault=p5rk8fgw`，使用 `vault-review@example.invalid` 登录。交付前已验证账号可登录并看到「工作笔记」和 `验收说明.md`。密码随交付消息提供。
2. 目录顶部库名旁点击「＋ 新建库」。手机先点笔记列表右上角的文件夹图标。输入新名称，确认后进入新库。
3. 从头像进入「个人设置」→「笔记库管理」。在新库旁点「删除」，核对名称后先取消，再执行一次并点「永久删除」。当前库应切回「工作笔记」，`验收说明.md` 仍可打开。
4. [macOS 应用](<../../dist/accepted/FEAT-20261209-client-create-vault/previous/WeNote Vault Manager.app>)在验收时已通过交付账号打开管理页。此测试包连接专用服务。
5. [Android ARM64 APK](../../dist/accepted/FEAT-20261209-client-create-vault/previous/WeNote-vault-manager-arm64.apk) 是可与普通版本并排安装的调试包，已装入 BlueStacks。验收时模拟器通过 `adb reverse tcp:18983 tcp:18983` 转发，服务地址用 `http://127.0.0.1:18983`。APK SHA-256 为 `3501f3eaf85d6906b1f648667dbaebe9dad42e0e231656cc0fa950e0d7916a42`，已核对设备内 APK 摘要。
6. [iPhone 模拟器应用](../../dist/accepted/FEAT-20261209-client-create-vault/previous/ios/WeNote.app)已装入 `WeNote-Vault-18983`。可用 `xcrun simctl launch 2B4F9530-49CF-4A9D-82F4-92A7108CBE0F com.wenote.ios` 启动，同样连接上述服务。已校验模拟器内可执行文件和交付包一致。

前一轮交付时通过 `./scripts/local.py start --port 18983` 启动专用服务，`./scripts/local.py status` 显示 PID `25830`，`/healthz` 正常。


## 本机清理与卸载实现及自审

- 客户端提供 `cleanup_preview`、`cleanup_remove`、`cleanup_resume`、`cleanup_export` 和 `cleanup_reset`。库操作使用登录账号、服务地址和本机绑定记录定位文件。全设备预览包含本系统用户登录过的各个 WeNote 账号。每个自选同步目录须单独勾选，清理前会核对目录归属和文件内容。导出为 `.tar`，检查阅读保护并交给系统保存。
- 编辑器、前台同步和 Android 后台任务共用文件维护锁。删除前写入暂停标记，中断时保留重试依据。保留个人文件的同步目录在重新下载时使用空的新目录。首次下载中断的目录也会登记。本机保存着尚未提交的编辑时，界面提示先保存。
- 预览明确标出未同步笔记、冲突和只在本机的文件。应用私有目录的空文件夹或链接也能清理，链接所指的外部文件得到保留。用户自选目录只删除已确认由 WeNote 跟踪的文件，其他文件留在原位。
- 共享 React 界面使用现有 `WorkspaceTheme`、Ant Design 按钮与复选框，以及浏览器模态对话框。入口位于安装版的个人设置、首库引导和登录页。普通网页沿用云端库管理。
- `GET /api/v1/vaults?include_deleted=1` 按登录者返回仍可访问的库与已确认删除的库 ID。SQLite 在删库事务中保存删除当时所有者和成员的可见性。存储回收完毕后仍可核对，其他账号无权取得记录。旧版本已回收且无法核对的库显示「状态待确认」。
- Windows 交互式卸载勾选清除后启动客户端确认窗口。升级、被动和静默路径跳过清理，安装器也跳过默认的整目录删除。macOS 应用内卸载默认保留个人数据，确认后通过系统废纸篓接口移除当前应用包。Linux 可在包管理器卸载前从登录页或个人设置清理。iOS 沿用系统卸载与删除行为。

### 本轮验证

| 检查 | 实际操作与结果 |
| --- | --- |
| 服务端与兼容 | `go test ./...` 通过。临时 SQLite 从正式 `v1.8.0` 升级到任务服务，创建并删除同名的第二个库，回退旧版再升级。四次启动都能读取原库的 `旧笔记.md`，再次升级仍能查到正确的删除记录。 |
| 本机文件与账号 | `cargo test --locked --workspace` 通过。六个临时文件回归覆盖自选目录与跨账号隔离、hash 变化、符号链接、移动目录、同步中的拒绝与重试、应用私有草稿、目录、导出内容和首次同步中断。开发时观察到私有草稿、外部混合目录的重新下载以及首次下载中断的失败测试，修复后均通过。 |
| 两台设备 | `cargo test --locked -p wenote-sync --test android_account -- --ignored` 在独立测试账号、两个真实同步目录和任务服务上通过。清理其中一台后同步任务持续跳过该库，另一台能读取同一文件。重新下载得到原字节，云端删库后只清除第一台副本，第二台文件仍在。 |
| 前端 | 在 `apps/web` 执行 `node --test --test-concurrency=1 tests/*.test.mjs`，80 项通过。桌面交互测试覆盖只选已删除且无风险的副本、导出、返回检查、逐库确认、卸载默认保留和取消。曾复现 640 × 320 登录页滚动，已修复并通过横屏回归。既有日记模板测试在并发构建时偶发第二次点击超时，串行复核结果记录在交付节。 |
| Android | 在 BlueStacks API 36 安装独立包 `com.wenote.desktop.cleanupqa`，完成快捷建库、取消云端删库、确认后从提示清理、手动移除在线库、重新下载、全设备清理与登录页返回。服务上仍能读取 `保留.md`。系统卸载对话框实显「保留应用数据」，勾选和未勾选各卸载重装一次，标记分别读回 2,097,216 个字符和 0 个字符。使用 `adb install -r` 覆盖安装后标记完整保留，从登录页执行清理后标记为 0。[清理界面](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/android-local-cleanup.png) · [系统卸载页](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/android-system-uninstall.png) |
| iPhone | 在独立 iPhone 17 模拟器 `WeNote-Cleanup-18983` 安装任务包。XCTest 从设置查看云端可用库，清空前返回检查，再确认全设备清理。重开回到登录页，API 校验云端 `keep.md` 仍在。[XCTest 报告](../../dist/accepted/FEAT-20261209-client-create-vault/evidence/CleanupDelivery.xcresult) 中 1 项通过，0 失败。 |
| macOS、Windows、Linux | Mac 验收包通过 `codesign --verify --deep --strict`。Mac 锁屏阻止原生窗口点验「确认卸载」和实际移入废纸篓。Windows x64 完成 Rust 交叉检查、Tauri 发布构建和 NSIS 真实安装包编译，未在 Windows 主机实际卸载。Linux 已通过共用核心用例，本机没有 Linux 桌面环境。实体手机及 iOS 系统设置中的卸载与保留重装未实测。 |

设备本地清理无法回滚，清理前可用「先导出」保存仅在本机的副本。服务器更新保留原同步 API 和最低客户端策略，升级前备份数据库及对象存储。下次发布说明应列出本机副本清理、暂停与重新下载、各平台卸载入口。

## 本轮任务分支验收记录

2026-12-09 交付受测功能提交 `3834130`。分支 `codex/feature-client-create-vault-20261209`，客户端与服务均来自本任务工作树。完整端到端命令 `WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 最终串行退出 0。

1. 在验收服务 `http://127.0.0.1:18983/?vault=p5rk8fgw` 使用 `vault-review@example.invalid` 登录。已验证可读取「工作笔记」中的 `验收说明.md`。密码随交付消息提供。客户端出现可选版本更新时可点「稍后再说」。
2. 打开[Mac 验收应用](<../../dist/accepted/FEAT-20261209-client-create-vault/WeNote Cleanup.app>)、[Android ARM64 APK](../../dist/accepted/FEAT-20261209-client-create-vault/WeNote-local-cleanup-arm64.apk)、[Windows x64 安装程序](../../dist/accepted/FEAT-20261209-client-create-vault/WeNote-local-cleanup-windows-x64.exe)或 [iPhone 模拟器应用](../../dist/accepted/FEAT-20261209-client-create-vault/ios/WeNote.app)。Mac 测试包锁定端口 18983。验收时 Android 独立包通过端口转发连接服务。Windows 安装程序未签名。iPhone 模拟器可运行 `xcrun simctl launch 55D1977E-9610-40C6-B80B-D982E45FCBB4 com.wenote.ios`，在归档目录可用 `adb -s 127.0.0.1:6610 install -r WeNote-local-cleanup-arm64.apk` 安装 Android 包。
3. 建一个临时库并完成同步，在个人设置的「笔记库管理」删除它。点结果提示里的「清理本机副本」，核对库名后先取消，再确认清理。对一个仍在线的库手动移除后，点「重新下载」应取回云端笔记。
4. 从安装版个人设置或登录页点「清除本机所有个人数据」。确认前可以退回检查，只有另行勾选的自选目录会处理其中的已跟踪文件。Mac 的「卸载 WeNote」默认保留本机数据。Windows 的交互式卸载先在安装器勾选清除，再进入相同的本机预览。

本轮交付时专用服务运行在 `http://127.0.0.1:18983`，PID 为 `55532`。Android 验收包 SHA-256 为 `f69d7d7a3bda167d0b340a123cd62d78662883662b20c3bbf562920e97dccd6d`，Windows 为 `4efaa7e9445235e469e4eea8187a6fb39fb0c28198000900edad7b95b281950c`。

## 验收与合入

2026-12-09，用户确认「验收完毕」。本轮受测功能提交为 `3834130`，对应交付记录为 `658ae14`。各平台的实测范围见上方验证记录。

2026-12-09 19:09（北京时间）完成合入归档。验收确认记录为 `0cc4b12`，本地 `main` 从 `df3b96e` 快进到 `9d7bdfc`。集成时保留了开发账本里两项任务各自的状态。已核对文档以外的仓库文件与受测提交 `3834130` 完全一致，并复跑服务端永久删库、Rust 本机清理和前端清理与卸载回归，全部通过。

网页与安装版前端、macOS 应用、Android 与 Windows 安装包、iPhone 模拟器应用、截图、XCTest 报告及专用服务均已归档。各项文件与原件一致，已复核 macOS 与 iPhone 模拟器应用签名，以及 Android 与 Windows 安装包摘要。验收数据库和附件保存在归档的 `server/data/`，停服后复制，SQLite `quick_check` 通过。[本地验收归档](../../dist/accepted/FEAT-20261209-client-create-vault/)

已停止端口 `18983` 的验收服务，解除 Android 验收端口映射并关停两台任务专用 iPhone 模拟器。原任务工作树及本地任务分支已清理。
