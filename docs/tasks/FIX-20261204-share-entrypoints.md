# FIX-20261204-share-entrypoints · 找回笔记分享入口

## 任务登记

2026-12-04，`bugfix`，Web、桌面及共用安装版工作区的 Android / iOS。任务分支 `codex/bugfix-share-entrypoints-20261204`，从本地 `main` 的 `79d72a7` 创建。验收在原 worktree `/Users/weifei/code/we-note/.worktrees/FIX-20261204-share-entrypoints` 完成。

> 我发现分享功能找不到了。右键文件也没有。分享管理也没有了。你看下问题

网页普通账号的笔记标题栏和头像设置已经接入分享 API。共用文件菜单缺少分享项。安装版账号库的标题栏仅在 Android 文本编辑器提供系统分享，个人设置未传入「我的分享」。原需求见[笔记分享链接](../笔记分享链接需求.md)与[个人设置与侧栏入口](../个人设置与侧栏入口需求.md)。

## 验收条件

- [x] 网页和安装版账号库均可从文件右键、行尾操作和笔记标题栏分享单篇笔记。只选了一篇时也可分享，目录、背景、多项操作沿用原范围。
- [x] 右键命中哪篇就分享哪篇，原笔记的未保存草稿继续可编辑。分享当前草稿时可明确选择已保存版本，支持的编辑器可先保存再分享。
- [x] 安装版生成浏览器可打开的服务器链接，处理离线、尚未同步和阅读保护；Android 文本笔记保留系统分享。纯本地模式不发布在线链接。
- [x] 在头像 → 个人设置 → 我的分享查看已有链接、按笔记库分组并停止分享。在独立实例验证访客打开和撤销后的结果。

## 验证和交付计划

先在两个工作区入口补失败回归，再复用分享弹窗、服务端接口和阅读授权。运行 Web 和安装版前端构建、菜单/设置/访客回归、原生相关测试，从本 worktree 构建 macOS 客户端，启动独立 Web 验收服务。复用 WorkspaceShell 的 ConfigProvider、现有 Mantine AppShell、有效期 Choice、手机 PhoneSheet 和现有菜单键盘操作。

以正式版 `v1.4.0`（`d4e17ff`）的账号、笔记、快照和撤销数据为兼容基线。计划仅交付客户端，沿用已有服务端、数据库和版本策略（发布配置默认最低 `1.1.0`）。升级时保存草稿、更新客户端；回滚可换回上一版客户端，原分享记录仍通过同一接口读取。

## 状态与验证记录

- `PLANNED`，在独立 worktree 登记报告、复现路径与验收条件。
- `IN_PROGRESS`，以 `entry-menu.mjs` 和 `desktop-storage.mjs` 为两个正常入口的红灯；Web 使用独立端口 `19846`。
- 红灯：基线 Web、安装版前端构建均退出 0。`WENOTE_TEST_ORIGIN=http://localhost:19846 node apps/web/tests/entry-menu.mjs` 和 `node apps/web/tests/desktop-storage.mjs` 均退出 1。真实文件行右键后的「分享」菜单项分别等待 6 秒、8 秒超时，包括安装版只选中一个文件的情况。
- `cargo test --locked --offline -p wenote-sync --test two_devices --no-run` 先以 101 退出，缺少安装版创建、列出、停止接口。接入后在独立服务运行 `cargo test --locked --offline -p wenote-sync --test two_devices -- --ignored`，两项通过。客户端同步本机保存版本并核对哈希，管理操作访问当前账号，分享令牌明文只出现在 URL 片段。
- 首轮两个入口回归、`phase1.mjs` 和 50 项 Web 单测通过。自审补测了“旧版本已创建，回包丢失，再改选先保存再分享”。旧实现复用了旧版本的请求键，访客读不到新草稿，`entry-menu.mjs` 退出 1。按版本和有效期复用请求，改选新版本时生成独立快照。
- 安装版补测：Android 解锁缓存笔记后，正文先于文件索引加载，原先点「更多 → 分享」不会弹窗。共用入口可使用当前编辑器已读取的版本。旧登录缓存缺少邮箱和会话代号时，「我的分享」也曾超时；现在按账号库绑定的同步能力提供入口。纯本地库继续使用原有本地能力。

## 自审与回归结果

- 网页与安装版共用单篇分享弹窗。右键直接向弹窗传入文件路径，编辑器保留原草稿。Android 的「系统分享」继续走系统面板，账号库的「分享」创建可在浏览器打开的快照。
- 安装版调用现有同步与阅读授权逻辑，核对保存版本后发布。复查覆盖了右键已选中的单个文件、旧登录缓存、文件索引延迟、保护目录内笔记、离线、失败重试和撤销。阅读密码解锁后分享仍会确认快照对访客可见。
- `npm run build --prefix apps/web`、`npm run build:desktop --prefix apps/web`、在 `apps/web` 下运行 `node --test tests/*.test.mjs` 均退出 0，Web 单测 50 项通过。
- `cargo test --locked --offline --workspace` 和 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 均退出 0。端到端套件在临时服务验证原生同步、分享重放与撤销，也跑了桌面、Android、网页右键、访客阅读和撤销回归。
- `WENOTE_TEST_ORIGIN=http://localhost:19846 node apps/web/tests/ios-entry.mjs` 通过。`node apps/web/tests/reading-password.mjs` 和 `cargo test --locked --offline -p wenote-sync --test reading -- --ignored` 在另一个配置了阅读密码的临时服务运行，均退出 0。
- macOS、Android ARM64 和 iOS ARM64 模拟器客户端均从任务 worktree 构建。两个 `.app` 通过 `codesign --verify --deep --strict`，APK 通过 `apksigner verify` 的 v2 校验；三个原生二进制均含本轮安装版前端入口 `index-GHxRTGd0.js`。移动端界面交互通过打包前端在浏览器回归；真机及 Windows 未做交互验收。
- 与 `v1.4.0` 比较，`services/api` 无差异。现有笔记、快照和撤销状态沿用原数据库及协议。升级只需保存正在编辑的草稿并更新客户端；需要回滚时恢复前一版客户端即可。

## 任务分支验收

`ACCEPTED`，2026-12-04。用户完成验收，经询问后明确回复「合并吧」，同意将分享修复合入本地 `main`。受测代码提交 `e2034db`，交付记录 `560403a`，任务分支 `codex/bugfix-share-entrypoints-20261204`。

同日，任务分支集成了本地 `main` 已有的窄窗口侧栏修复、同步冲突弹窗和更新设置。分享实现与 `e2034db` 一致。集成提交 `7496e4d` 上，Web 和安装版前端构建、`WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser`、`node apps/web/tests/desktop-updater.mjs` 均退出 0。覆盖了文件右键、草稿、访客打开和撤销、窄窗口侧栏及安装版设置。该轮完成复测后继续保留验收环境，等待用户确认合并。

### 验收时的操作步骤

1. 使用交付消息中的验收账号和密码，登录当时的网页验收库 `http://localhost:19846/?vault=xzcspm13`。
2. 在文件列表右键 `资料/会议记录.md`（手机使用行尾「…」），选择「分享」→「生成链接」。复制到一个独立访客窗口，应能读到「周五已确认的会议记录。」；当前编辑的另一篇笔记可保留未保存修改。
3. 打开头像 → 个人设置 → 我的分享。库中已经留有一条「会议记录」样例。找到刚生成的链接并点「停止分享」，确认后重新打开该链接，应显示不可访问。
4. 打开独立 macOS 验收版，在登录页「切换服务器」填当时的服务地址 `http://localhost:19846`。登录同一账号，按提示选择验收用同步文件夹，再从文件菜单与个人设置验收。

| 客户端或现场截图 | 已归档的验收产物 |
| --- | --- |
| macOS 验收版（独立应用标识） | [WeNote.app](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/macos/WeNote.app) |
| Android ARM64 调试包 | [WeNote-share-arm64.apk](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/WeNote-share-arm64.apk) |
| iOS ARM64 模拟器包 | [WeNote.app](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/ios/WeNote.app) |
| 网页实测界面 | [文件右键菜单](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/文件右键菜单.png) · [我的分享](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/我的分享.png) |

## 合并与清理

2026-12-04 14:08（上海时间），`MERGED`。本地 `main` 从 `6f086e5` 快进至 `f2f3756`。`git merge-base --is-ancestor` 已验证受测提交 `e2034db`、用户同意合并的记录 `9581f28` 和集成提交 `f2f3756` 均位于 `main`。

- 集成时保留了关闭未保存文件的提醒，以及两项任务在账本中的记录。与各自基线逐文件对比，分享修复的 15 个源码和测试文件的增删内容与受测提交一致。
- 两个前端构建、`cargo test --locked --offline --workspace` 和 `WENOTE_API=dist/local/wenote-api node tests/e2e/desktop.mjs --browser` 均退出 0。浏览器覆盖文件右键、我的分享、访客阅读与撤销、未保存草稿和关闭提醒。[浏览器回归日志](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/logs/merge-e2e.log)
- 已从原 worktree 停止独立服务（原 PID `16737`），核实 `19846` 端口释放、PID 文件移除。已删除该任务 worktree 和本地分支，并用 `git worktree list` 和 `git show-ref` 复核。
- 上表归档的是用户验收时的客户端和截图，16 份文件均已核对 SHA-256，两个 `.app` 的签名验证通过。停服后归档了 316 份验收数据，逐文件核对，SQLite `PRAGMA quick_check` 返回 `ok`。[网页产物及验收材料](../../dist/acceptance/FIX-20261204-share-entrypoints-e2034db/)
