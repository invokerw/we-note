# 笔记库管理与目录快捷建库

`FEAT-20261209-client-create-vault`，`feature`，2026-12-09。影响服务端、网页、桌面、Android 和 iOS。状态 `DELIVERED`。任务分支验收，基线 `main@90aa56b66dacebe9c8dd08c11a211c6ab3f3cb87`，分支 `codex/feature-client-create-vault-20261209`，worktree `/Users/weifei/.codex/worktrees/client-create-vault-20261209/we-note`。

## 用户需求

> 现在创建笔记库的按钮在哪里呢？当我创建一个笔记库之后再想创建一个就找不到了
>
> 桌面端和移动端也要有这个功能吧。你看看如何做

> 我其实还需要一个库管理的功能，可以放到个人设置里面。可以增加删除库。删除库做二次确认，直接删除即可、上面的快捷新建笔记库也做

## 范围和验收条件

- [x] 已登录的桌面和手机用户，无论已有一个还是多个库，都可以从目录顶部当前库名旁的「新建笔记库」输入名称并创建。移动端从笔记列表右上角文件夹进入目录。
- [x] 新库属于同一账号，桌面和手机应用完成同步后进入新库，可以切回原库，重开应用可恢复所选库。首次建库沿用现有引导。
- [x] 空名称、取消、创建失败和重复提交得到处理。创建后同步失败可以重试，同一个库只创建一次。切换前保护未保存的笔记。
- [x] 在任务 worktree 构建客户端，验证桌面、Android 和 iOS 的入口，记录原生包、已实测范围和验收步骤。

- [x] 网页、桌面和手机的个人设置中均可打开「笔记库管理」，列出当前账号可用的库，标明当前库，提供新建与删除。目录快捷新建也要保留。
- [x] 删除时再次明确显示目标库名称与永久删除结果，取消不产生改动。仅库所有者可永久删除，删除后原库从服务端列表消失，不能通过内容或分享入口继续访问。
- [x] 删除非当前库保持原库，删除当前库后转到另一个可用库，删完最后一个可直接创建首库。删除失败保留原状态并显示原因。验证重启、同步及其他库内容。

已有 `account_vaults` 原生命令、账号存储、Android 库列表和切换流程负责建库和同步。目录行使用 Ant Design Button、现有 Choice 和 LibraryNameDialog，沿用客户端 ConfigProvider 主题及 Mantine AppShell 布局。补充范围包括网页个人设置、服务端永久删除与各端选库/刷新。现有同步协议继续使用。

## 兼容性与交付计划

最近正式版本 `v1.8.0`（`f904ad6`）。普通账号库使用既有的建库、列库和同步 API，在库响应新增按当前用户计算的 `can_delete`，增加所有者专用的 `DELETE /api/v1/vaults/{vault_id}`，成功返回 204。成员可以继续使用分配给自己的库。

部署时先备份数据库与对象存储，再升级服务端。启动迁移增加存储清理队列表和 ID 保留触发器。网页随服务更新，安装版更新后可使用个人设置管理。新客户端连旧服务时仍可建库，只有收到服务返回的删除权限才展示删除按钮。镜像最低客户端要求沿用 `1.1.0`，更低版本继续按原策略收到 426 和升级地址。下次发布说明应列出两个入口及删除的影响。

回滚前等对象清理任务完成，可换回旧服务和旧客户端继续访问其余库；已确认永久删除的库只能从独立备份恢复。使用正式版本对应的服务端程序在临时 SQLite 和文件存储创建账号、旧库与 `旧笔记.md`，用本次构建接管同一份数据，校验旧库权限，创建并删除另一个库，换回旧程序后再次登录并确认旧笔记存在。三步均退出 0。

## 开发记录

- 2026-12-09 `PLANNED`，从干净的本地 `main` 登记任务。
- 2026-12-09 `IN_PROGRESS`，先在工作区构建基线并用客户端入口测试复现，再实施建库、同步和切换，复测后交付任务分支与本机验收环境。

- 2026-12-09 用户补充个人设置中的库管理与永久删除、二次确认，并确认保留快捷新建。实施前已在原 worktree 修订验收条件。需使用本任务独立服务与专用测试账号。

### 实现和自审

- 网页、macOS / Windows 桌面、iOS 与 Android 的目录均显示带加号和「新建库」文字的按钮，辅助功能名称为「新建笔记库」。网页和安装版复用同一个命名表单和管理界面。快捷入口保护未保存的草稿，已建库后同步失败可重试打开。
- 确认弹窗写出要删除的库名、服务端笔记与附件及分享链接的影响，取消为默认焦点。服务器在同一事务中校验所有者并删除库和关联数据。列表、内容和分享会话立即失效，已有设备上的本地文件保留。服务端进程按分钟处理对象目录与暂存的导入文件，失败后重试，清理结束前保留库 ID。
- 自审发现删除后立即抢占维护锁会让紧接的请求偶发 503，改为由现有清理定时任务处理。第二个跨设备用例复现了本机目录过期时误进首库引导，已改为从管理页读取的服务端列表选取下一个库，Android 在需要时先同步它。
- 两个 Xcode 自动写入的构建字段已从提交差异移除。`git diff --check`、两个改动 Rust 文件的 `rustfmt --edition 2021 --check` 通过。额外的 `cargo fmt --all -- --check` 指出基线另有 5 个未修改的 Rust 文件存在格式差异。

### 验证记录

| 验证 | 命令与结果 |
| --- | --- |
| 需求复现 | 基线运行 `node apps/web/tests/desktop-storage.mjs`、`android-entry.mjs`、`ios-entry.mjs` 找不到下一次建库入口。服务端聚焦测试在 DELETE 得到 405。网页管理测试在设置中找不到「笔记库管理」。跨设备用例最初无法打开另一设备创建的笔记，文字入口断言最初读到「＋」。这些用例在修复前均退出 1。 |
| 服务端与同步 | `cd services/api && go test ./...`、`cargo test --locked --workspace` 退出 0。所有者、编辑成员、未登录、重复删除、另一个库的笔记、既有分享会话和新访客、暂存导入与物理对象清理均有检查。 |
| 网页和安装版入口 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、在 `apps/web` 运行 `node --test --test-concurrency=1 tests/*.test.mjs`（78 项）退出 0。`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 和 `node apps/web/tests/ios-entry.mjs` 退出 0。覆盖宽窄屏、浅深色、取消、创建失败、已创建后打开重试、未保存草稿、删除失败、当前与非当前库、最后一个库、重启恢复。 |
| macOS | 任务分支 Tauri 构建的 macOS `.app` 通过 `codesign --verify --deep --strict`。原生窗口用临时账号从设置新建第二个库，取消后再次确认永久删除，回到原库。最终包启动后通过交付账号登录、从目录打开设置并核对「工作笔记」。[管理界面](../../dist/local/macos-vault-manager.png) |
| Android | Tauri `android build --ci --apk --debug --target aarch64`，独立安装 ID `com.wenote.desktop.vaultqa`。`apksigner verify` 通过，BlueStacks `127.0.0.1:6610` 实装最终 APK，通过原生 WebView 点击目录快捷新建、检查当前库、取消、确认删除并重新打开原库的 `保留.md`，服务端再次列库仅剩原库。[管理界面](../../dist/local/android-vault-manager.png) |
| iPhone | Tauri `ios build --ci --target aarch64-sim --debug`，签名校验通过。专用 iPhone 17 模拟器 `WeNote-Vault-18983`，已安装最终构建并用新账号执行 XCTest，确认目录快捷创建、设置取消和永久删除、原库仍在。`dist/local/iphone-tests/Final.xcresult` 中 1 项通过，0 失败。[管理界面](../../dist/local/iphone-vault-manager.png) |

Windows、Linux 安装包和实体手机未在本轮实机运行。手机实测使用 Android 模拟器与 iPhone 模拟器。

## 任务分支验收

2026-12-09 `DELIVERED`。受测功能提交 `122374a`，分支 `codex/feature-client-create-vault-20261209`。本任务工作树、独立服务和本地构建产物保留供验收。

1. 打开[本机网页验收入口](http://127.0.0.1:18983/?vault=p5rk8fgw)，使用 `vault-review@example.invalid` 登录。交付前已验证账号可登录并看到「工作笔记」和 `验收说明.md`。密码随交付消息提供。
2. 目录顶部库名旁点击「＋ 新建库」。手机先点笔记列表右上角的文件夹图标。输入新名称，确认后进入新库。
3. 从头像进入「个人设置」→「笔记库管理」。在新库旁点「删除」，核对名称后先取消，再执行一次并点「永久删除」。当前库应切回「工作笔记」，`验收说明.md` 仍可打开。
4. [macOS 应用](<../../target/debug/bundle/macos/WeNote Vault Manager.app>)已启动并通过交付账号打开管理页，双击也可启动。此测试包锁定专用服务，重开后可在个人设置里重新登录以同步。
5. [Android ARM64 APK](../../dist/local/WeNote-vault-manager-arm64.apk) 是可与普通版本并排安装的调试包，已装入 BlueStacks。模拟器的 `adb reverse tcp:18983 tcp:18983` 已就绪，服务地址用 `http://127.0.0.1:18983`。APK SHA-256 为 `3501f3eaf85d6906b1f648667dbaebe9dad42e0e231656cc0fa950e0d7916a42`，已核对设备内 APK 摘要。
6. [iPhone 模拟器应用](<../../apps/client/src-tauri/gen/apple/build/arm64-sim/WeNote.app>)已装入 `WeNote-Vault-18983`。可用 `xcrun simctl launch 2B4F9530-49CF-4A9D-82F4-92A7108CBE0F com.wenote.ios` 启动，同样连接上述服务。已校验模拟器内可执行文件和交付包一致。

专用服务由 `./scripts/local.py start --port 18983` 启动，`./scripts/local.py status` 显示 PID `25830`，`/healthz` 正常。数据位于 `services/api/data/`，日志位于 `dist/local/server.log`。验收通过后从此 worktree 运行 `./scripts/local.py stop`，解除测试设备端口映射。
