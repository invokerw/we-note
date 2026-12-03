# 文件与文件夹阅读密码

2026-12-03 登记为 `PLANNED`，用户已验收需求并要求开始实现，转为 `IN_PROGRESS`。任务分支验收。基线为 `main` 的 `12e70dc`，同时是[已验收设计](../文件与文件夹阅读密码设计.md)的来源提交。分支为 `codex/feature-reading-password-20261203`，worktree 为 `/Users/weifei/code/we-note/.worktrees/feature-reading-password-20261203`。

## 用户需求与验收

用户要求参考有道云笔记，用统一阅读密码从文件或文件夹右键设置保护。首次设置创建密码，取消时核对密码。忘记密码给账号发送重置邮件，打开邮件链接设置新密码。图 1 至图 4 及详细验收步骤见已验收设计。

- 首设原子生效、跨库复用，文件夹继承，单独保护的子项再次验证。
- 中栏文件夹和右栏文件各自解锁，取消保护需核对当前阅读密码，离开范围重新上锁。
- 已验证邮箱找回，单次、限时、专用令牌，重置废止既有解锁授权。
- 搜索、历史、图片、导出、分享与同步执行一致的保护判断。跨端验证本地和离线行为。
- 用共享主题和 Ant Design 输入框、按钮、弹窗接入 Web 和安装版的三栏或手机逐页界面。

## 兼容与交付计划

本地发布标签 `v1.3.1` 为数据基线。SQLite 增量添加密码、授权和保护记录，旧账号、库和文件初始无保护。备份服务器数据卷后启动新服务，验证普通库读写与保护接口，再更新客户端。旧端对受保护数据应收到锁定或升级提示。若需回滚，关闭新服务并恢复升级前匹配版本的数据卷，避免旧程序提供受保护内容。

先运行 Go 权限和邮件回归，再接入共享工作区、安装版、同步及回归测试。从本 worktree 构建并启动独立服务，保留测试账号、端口、数据目录和日志供任务分支验收。

## 实现与验证记录

- 红阶段 `go test ./internal/httpapi -run TestReadingPasswordProtectsFolderAndNestedFile -count=1` 退出 1。首设请求返回 404，基线没有阅读密码接口。
- 同一用例在实现后通过。服务端在 SQLite 事务中设置账号密码和首个保护项。文件跟随稳定 ID，目录按路径段继承。每次读取都校验库权限与阅读授权。账号重置密码后，跨库的旧授权一并失效。
- 安装版红阶段运行 `cargo test --offline -p wenote-sync --test reading`，锁定目录下的本地草稿仍可被读取，测试失败。补上本地文件和助手目录的授权判断后测试通过。锁住目录时，磁盘上的草稿保留，普通笔记可以继续同步。
- Web 和安装版共用 `ReadingPassword.tsx`。左栏和中栏的条目菜单、手机行尾更多、锁页和取消弹窗都可进入对应流程。密码输入、确认弹窗、主按钮和分享选项使用 Ant Design 的 `Input.Password`、`Modal`、`Button` 和 `Radio.Group`，沿用 `WorkspaceShell` 的 `ConfigProvider`。现有 Mantine `AppShell` 负责三栏与窄屏导航，后续迁移布局时可直接复用锁页组件。邮件链接走独立的账号操作页。
- 自审复查了锁定期间的本地修改、移动和复制时的继承关系、旧客户端同步、邮件二次提交和后台助手读取入口。修正手机直达链接在解锁父目录后回到目标文件的行为，并根据实机浏览器截图调正了锁图标的位置。

### 回归结果

以下命令均在任务 worktree 执行，退出状态为 0。

| 验证 | 实际操作与结果 |
| --- | --- |
| 服务端 | 在 `services/api` 执行 `go test ./...`。覆盖跨库共用密码、目录与文件嵌套、授权撤销、受保护内容读取、已有分享取舍，以及重置邮件发送失败、链接过期、替换与重复使用。 |
| 本地与同步 | `cargo test --offline --workspace` 通过。另在独立服务上执行 `cargo test --offline -p wenote-sync --test reading sync_defers_locked_edits_then_uploads_after_unlock -- --ignored`。上锁时远端保留原版，本机保留修改，普通笔记上传成功。解锁后私有笔记上传成功。 |
| 网页与重置邮件 | `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web` 通过。为临时已验证账号设置 `WENOTE_TEST_ORIGIN`、`WENOTE_TEST_EMAIL`、`WENOTE_TEST_PASSWORD` 和 `WENOTE_TEST_MAILBOX` 后执行 `node apps/web/tests/reading-password.mjs`。宽屏验证右键首设、中栏及右栏锁页、错密重试和撤销。手机视口验证直达链接及刷新重新上锁。独立未登录浏览器从本机 SMTP 邮件重置成功，重复提交被拒，原登录密码仍可用。 |
| 安装版入口 | 分别运行 `node apps/web/tests/android-entry.mjs`、`ios-entry.mjs`、`desktop-storage.mjs`、`desktop-updater.mjs`（后面三项同目录），四项通过。安装版桥接回归使用模拟平台接口，Rust 测试另行覆盖离线校验与版本变更。 |
| 升级已有库 | 从 `v1.3.1` 源码构建旧服务，在旧数据库创建账号、笔记库和笔记，停服后对同一数据目录启动本版本。`python3 dist/upgrade-baseline/check.py` 验证原账号登录、文件 ID、版本和正文，升级后初始保护项为零。同一实例的 `node apps/web/tests/entry-menu.mjs`、`node apps/web/tests/trash.mjs` 均通过。旧协议客户端同步含保护项的库收到 HTTP 426。 |

### 任务分支验收环境

以下路径均相对于本任务 worktree。网页、服务和安装版来自同一份源码。

| 入口 | 验收操作 |
| --- | --- |
| [阅读密码体验库](http://localhost:18973/?vault=kca32t1c) | 使用 `reader@example.test` 登录。选中「客户资料」在中栏解锁，选中「方案.mind.json」在右栏解锁后可见「方案讨论」画布。两个对象共用一个阅读密码。 |
| [首次设置体验库](http://localhost:18973/?vault=0xpsbtcz) | 使用 `first@example.test` 登录。这个账号尚未设置阅读密码，可选择一个文件或文件夹完成首设，再给另一项设置并确认密码复用。两组账号的凭据随交付消息提供。 |
| [本机验收收件箱](http://localhost:18975) | 从锁页或右键菜单请求重置，在收件箱打开对应账号最新一封邮件。SMTP 监听本机 18974，收件箱只处理验收域名 `example.test`。 |
| 服务与日志 | 在 worktree 使用 `./scripts/local.py start --port 18973` 启动，交付时 PID 为 `32646`。健康检查 `curl -fsS http://localhost:18973/healthz`，数据在 `services/api/data/`，日志在 `dist/local/server.log`。任务服务通过 `./scripts/local.py stop` 停止。本机收件箱由 `python3 dist/local/mailbox.py` 运行。 |

### 客户端产物与验证范围

| 平台 | 产物与使用方式 |
| --- | --- |
| macOS（Apple 芯片） | 解压 `dist/acceptance/WeNote-macOS.zip`，打开 `WeNote.app`，服务端填写 `http://localhost:18973`。本机 ad hoc 签名通过 `codesign --verify --deep --strict`。 |
| Android（ARM64） | `adb install -r dist/acceptance/WeNote-Android-arm64.apk` 安装调试包。用 USB 连接时运行 `adb reverse tcp:18973 tcp:18973`，应用内填 `http://localhost:18973`。APK 通过 `apksigner verify`。 |
| iOS（Apple 芯片 Mac 上的模拟器） | 解压 `dist/acceptance/WeNote-iOS-Simulator.zip`，对已启动的模拟器执行 `xcrun simctl install booted /解压目录/WeNote.app`，在模拟器内连接 `http://localhost:18973`。模拟器应用通过本机代码签名校验。 |

验收库实测截图在 `dist/acceptance/folder-lock.png` 和 `dist/acceptance/file-lock.png`。本轮验证包含浏览器、手机视口、同步核心及三种安装包的构建和签名。手机真机上的系统密钥存储、外部邮箱投递及 Windows/Linux 安装包仍待对应环境验证。

## 验收交付

2026-12-03 转为 `DELIVERED`。受测功能提交为 `fc63e01`，基线设计提交为 `12e70dc`。已核对暂存差异并通过 `git diff --cached --check`，验收数据和安装包留在本 worktree 的独立运行目录。下一步由用户在 `codex/feature-reading-password-20261203` 验收本次实现。

## 2026-12-03 补充需求与本机 Android 验收

用户将阅读密码下限调整为 3 个字符，并指定使用本机 BlueStacks 验收 Android。任务从 `DELIVERED` 转为 `CHANGES_REQUESTED`，沿用当前功能分支和独立服务。

- 首次设置和邮件重置接受恰好 3 个字符，拒绝 1 至 2 个字符。短密码提交失败后可以在原处重试。按 Unicode 码点计数，覆盖数字、汉字和补充平面字符。
- 使用已有阅读密码继续解锁，账号登录密码沿用现有规则。
- 在本机 BlueStacks 中安装任务分支 APK，从条目操作进入首设，验证 2 个字符的错误提示、3 个字符加锁，文件夹与单篇笔记的解锁、离开重新上锁、取消保护及邮件重置后的新密码。记录模拟器和 APK、实际操作及可复验的入口。

BlueStacks 补充复现：用正确密码进入「出差资料」，按 Android 系统返回键离开，再点该目录，错误地直接看到「行程.md」。验收增加系统返回再次进目录要求验证，并在保留草稿的情况下处理离开保护范围的导航。

另在模拟器保持网络连接，断开本任务的服务端口，用三个字符解锁已缓存笔记。正确密码通过本机校验，正文却因继续尝试同步而未打开。增加该网络状态下直接打开本地内容的验收。

在笔记锁页打开「取消阅读密码」，按系统返回键，旧界面退到了弹窗下方的列表。验收要求系统返回只关闭当前密码弹窗，并保留原锁页。

### 三字符规则与 Android 复验

- 在旧服务上执行 `go test ./internal/httpapi -run TestReadingResetKeepsLoginAndInvalidatesEveryVaultGrant -count=1`，三字符首设返回 `INVALID_READING_PASSWORD`，退出 1。旧网页回归退出 1，旧 APK 在本机 BlueStacks 输入三个字符也显示「阅读密码至少需要 8 个字符」。更新后 `go test ./...` 退出 0。两个库可用同一个三字符密码，重置时两个 Unicode 码点被拒，包含汉字和表情的三个码点可成功重置。
- 网页回归在独立站点和临时已验证账号运行 `node apps/web/tests/reading-password.mjs` 并退出 0，覆盖首设、错密、文件和文件夹、手机直达链接和从邮件页面重置。网页首设和重置共用校验，按 Unicode 码点计数。本次调整没有数据库迁移，原有长阅读密码仍可用，账号密码继续使用原规则。
- 使用本机 BlueStacks Desktop 16.0.3 的 ARM64 实例，Android 16（API 36），540 × 960，240 dpi，ADB 为 `127.0.0.1:6610`。通过 `adb reverse tcp:18973 tcp:18973` 和 `adb reverse tcp:18975 tcp:18975` 连接本任务服务和收件箱。APK 以 `adb install -r` 覆盖安装，从启动器入口登录并同步专用验收库。
- 在 Android 应用内从「文件夹 → 出差资料 → 行尾操作」首次设置，2 位留在原弹窗，3 位设置成功。验证错误密码、正确密码、目录内笔记，以及给「清单.md」单独加锁时复用同一个密码。给文件取消保护时先输错再输对，正文随后可以直接阅读，最终已给样例恢复保护。
- Android 从文件菜单请求重置邮件，在模拟器内用保持未登录的 Chrome 打开本机收件箱中的链接。2 位、两次不一致均可就地更正，3 位提交成功，刷新后再次使用原链接被拒。回到 WeNote，原阅读密码被拒，新密码可解锁。
- 在安装版回归中复现系统返回离开目录仍可读取、服务不可达时打开本地笔记仍尝试同步两个问题。修复后在同一 BlueStacks 实测系统返回再进目录需要验证。撤掉本任务的 18973 端口转发后，输错被拒，输入新的 3 位密码从 Android 安全存储验证并读到「带齐验收资料。」。随后恢复转发。直接保护和离线场景均由 `apps/web/tests/android-entry.mjs` 回归覆盖。
- 取消弹窗的系统返回回归先在原实现停在「取消阅读密码」弹窗。修复后，从 APK 的文件锁页打开取消弹窗，系统返回只收起弹窗，留在原文件锁页。本轮完整 `node apps/web/tests/android-entry.mjs`、`node apps/web/tests/ios-entry.mjs` 及 `node apps/web/tests/desktop-storage.mjs` 均退出 0。
- 最终已在本机 BlueStacks 上覆盖安装 `dist/acceptance/WeNote-Android-arm64.apk`，SHA-256 为 `93b48d0c9d121655757a073a996bc49af3c37459d92e6bb3c36e7c8fe538a298`。使用 `pm path` 定位实际安装包并比对摘要，结果一致。`apksigner verify` 与 `zipalign -c -P 16 4` 均通过。在此包上使用全新已验证账号再次从首次设密走到邮件重置、取消、离线阅读，最后回到「清单.md」锁页。
- [本轮验收库](http://localhost:18973/?vault=hb1ksces) 的账号为 `android@example.test`，已在模拟器登录验证，阅读密码与账号密码随交付消息提供。「出差资料」和「清单.md」均已设置保护。独立服务在 18973 运行，当前 PID 为 `41513`，数据、日志、停止命令及 18975 的本机收件箱沿用上轮配置。现有 macOS 和 iOS 模拟器交付包也已从本次 worktree 更新。
- 模拟器截图在 `dist/acceptance/android-two-rejected.png`、`android-folder-lock.png`、`android-file-lock.png`、`android-email-reset.png`、`android-remove-wrong.png` 和 `android-offline-note.png`（均位于同一目录）。本轮模拟器验收包含 Android 系统密钥存储的实际读写和本机 SMTP 完整投递。手机真机和外部邮箱仍待相应环境验证。

2026-12-03 本轮转为 `DELIVERED`，受测提交为 `761a7c8`。提交前 `go test ./... -count=1` 与 `git diff --cached --check` 均退出 0。任务分支 `codex/feature-reading-password-20261203` 与 BlueStacks 验收环境继续保留。

## 用户验收与合并

2026-12-03 用户确认「验收完毕」，任务转为 `ACCEPTED`。验收对应实现提交 `761a7c8` 和交付记录 `6841b2f`，包含阅读密码至少 3 个字符、本机 BlueStacks 的首次设置、解锁、取消保护、邮件重置及离线阅读。

2026-12-03 15:34（北京时间），本地 `main` 从 `12e70dc` 快进到验收确认提交 `292dab7`，状态为 `MERGED`。已核对 `main` 包含受测提交 `761a7c8`，两者之间的文件差异仅涉及账本和任务记录。

- 在主工作区 `dist/acceptance/FEAT-20261203-reading-password-761a7c8/` 留存 Android APK、macOS 和 iOS 模拟器验收包及 9 张截图。已逐一核对 SHA-256，可在该目录运行 `shasum -a 256 -c SHA256SUMS` 复核。
- 同一归档的 `runtime/` 保存停服后的验收库、日志、本机收件箱与验收脚本，仅当前用户可读。已逐文件比对并验证 SQLite `quick_check` 返回 `ok`。
- 验收笔记服务和测试收件箱已停止，已确认本机端口 `18973`、`18974`、`18975` 释放。已撤销 BlueStacks 的两条任务端口转发，并清理原任务 worktree 和本地任务分支。
