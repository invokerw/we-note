# WeNote v1.15.0 正式发布

> 发布吧

| 项目 | 内容 |
| --- | --- |
| 任务编号、类型与日期 | `CHORE-20261224-release-v1150` / `chore` / 2026-12-24 |
| 状态与验收方式 | `IN_PROGRESS` / 任务分支验收 |
| 基线 | `main@666767fa9edd1b51d0e26803be0e87631a675db7` |
| 分支 | `codex/chore-release-v1150-20261224` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261224-release-v1150` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立服务 | 本机端口 `19050`，任务工作区内的 `services/api/data/` 和 `dist/local/server.log` |

## 范围和验收条件

按[发布与升级规范](../发布与升级.md)发布已验收的[一键清空回收站](FEAT-20261224-empty-trash.md)（`da189ae`）。上版发布后的快捷搜索验收脚本调整仅影响测试。主工作区两份未提交的设计文档不在此次发布中。通过正式标签发布 GitHub Release、桌面更新清单与容器镜像，不操作任何用户部署。发布分支等待验收后再合入本地 `main`。

- [x] 核对上一正式版、任务范围及远端引用，快进推送已验收主线。
- [x] 各端版本与发布说明一致，完成回收站回归、升级和回滚演练、本地构建与移动包校验。
- [ ] 自审候选版本，推送任务分支和附注标签。跟踪正式发布与桌面、网页验收工作流。
- [ ] 核对 GitHub 正式版、下载附件、更新签名、最新版本入口和双架构镜像。复测升级和普通用户验收入口，记录未验证项。

## 兼容性与升级计划

从 `v1.14.0@3c3776d` 升级，读取现有库、回收站、附件和登录信息。保持数据库、阅读保护、插件接口、同步协议、导入包格式、链接及本地设置不变。安装版只清理本机确认的项目。网页继续按权限和引用保护清理云端。最低版本仍为 `1.1.0`，不满足门槛时须在写入前收到 HTTP 426、升级说明和入口。

1. 暂停写入。将数据库、文件、附件、`settings.key` 与部署配置备份到卷外，备份客户端笔记目录，记录旧版访问样本。
2. 使用 `v1.15.0` 镜像及对应网页，检查 `/healthz`、登录、原库读写、回收站取消和清空，更新安装版并检查重启后的数据。不需要迁移。
3. 若需回滚，停写并另存增量，在隔离副本使用 `v1.14.0` 和原配置恢复、核对备份后再切换。若桌面更新需要撤回，将最新发行版指回上一可用清单。回滚应用不能恢复已永久删除的内容。

## 状态与验证记录

- 2026-12-24 `PLANNED`。`git ls-remote origin`、`gh api repos/invokerw/we-note/releases/latest`、`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main` 与排除文档后的 `git diff --exit-code da189ae main` 均退出 0。远端 `main@e00055b`，上一正式版 `v1.14.0`，新标签和分支可用。创建并关联独立工作区。
- 2026-12-24 `IN_PROGRESS`。macOS ARM64 本机已安装 Xcode 和 Android Studio。先检查版本，再更新各端版本和升级说明。计划执行 Web、Go、Rust、Chrome、APK、IPA、旧数据演练和发布后下载验证，运行 `./scripts/local.py start --port 19050` 供隔离验收。

### 主线与发布版本

- `gh variable get TAURI_SIGNING_PUBLIC_KEY` 与 `cmp` 退出 0，更新公钥与 v1.14.0 一致。`git push origin 666767fa9edd1b51d0e26803be0e87631a675db7:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 均退出 0，远端从 `e00055b` 快进至 `666767f`，未修改历史。`gh api` 查询到主线 [桌面与网页验收](https://github.com/invokerw/we-note/actions/runs/51542796675) 和 [更新安装验证](https://github.com/invokerw/we-note/actions/runs/51542796728)。`curl -I` 查询 `ghcr.io/invokerw/we-note:v1.15.0` 返回 404，未占用目标标签。
- `python3 dist/release-check/versions.py` 初次退出 1，12 处均为 1.14.0。只更新各端版本、README 使用说明和[发布说明](../releases/v1.15.0.md)。复跑版本检查、`cargo metadata --locked --offline --no-deps --format-version=1`、`git diff --check` 均退出 0。最低版本仍为 `1.1.0`。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund` 退出 0。加载 `dist/release-check/env.sh` 后，`./scripts/local.py start --port 19050` 安装网页依赖并构建网页和 API。启动、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19050/healthz` 均退出 0。独立实例 `http://localhost:19050/`，PID `66197`，程序 `dist/local/wenote-api`，网页 `apps/web/dist/`，停止命令 `./scripts/local.py stop`。Vite 保留原有模块指令和大分包提示。
- `services/api` 下执行 `go test -count=1 ./...` 通过。`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs` 通过 118 项。`python3 tests/release/check-web.py` 通过 8 项，`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs` 通过 7 项。`npm run build:desktop --prefix apps/web`、`cargo test --locked --offline --workspace --lib`（30 项通过，1 项原有忽略）、`node apps/web/tests/desktop-updater.mjs` 和以上测试均退出 0。

### 版本兼容与回收站验证

- 对 `git archive v1.14.0 services/api` 导出目录执行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api`，退出 0。`bash dist/release-check/compat.sh` 退出 0。`python3 tests/release/client-upgrade.py dist/release-check/v1.14.0/wenote-api dist/local/wenote-api` 验证旧会话、低版本拒写、支持版本读写和重启持久化。
- `python3 dist/release-check/upgrade-trash.py` 退出 0。上版建立两个库，在第一个库删除一篇笔记和一个文件夹并新建同名笔记。升级后拒绝缺失版本及低版本的清空请求，1.15.0 清空后同名正常笔记和另一库回收站均保留。重启及回退程序后保持清空状态，独立恢复备份后原两项可读。`python3 dist/release-check/upgrade-resources.py` 退出 0，五次验证数据库完整性、外键、旧附件原始字节、标签、搜索、脑图分享、设置、重启、回退与恢复。
- `bash scripts/check-release-web.sh http://127.0.0.1:19050`、`python3 tests/release/check-login.py http://127.0.0.1:19050 1.15.0`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19050 node apps/web/tests/client-upgrade.mjs` 退出 0。缺失版本和 1.0.9 返回 426 与升级入口，1.1.0 和 1.14.0 推荐升级，1.15.0 与 1.15.1 无提示，旧网页提示刷新并能恢复。
- `node dist/release-check/accept.mjs --create` 退出 0。普通用户 `release-v1150@example.invalid` 使用 1440 与 390 像素宽度登录[回收站验收](http://localhost:19050/?vault=4ev1j4qs&note=file_dcff7b22344633cdd586e102ec41ed08)，打开保留笔记，取消清空后仍有两项回收站数据和三篇正常笔记。SQLite 完整性与外键检查通过。仅测试普通用户。密码随交付消息提供。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。包含桌面和手机回收站取消、确认、重复操作拦截、部分失败、重试及空态，网页清空权限、目录恢复、永久删除、手机错误重试，双设备离线同步、导入、插件、快捷搜索、下拉和全屏分享。按原配置跳过系统 WebView 日记测试。

### 移动端打包

- macOS ARM64，Android Studio、Xcode 27.3 均已安装。`source dist/release-check/mobile.sh` 后执行 `bash dist/release-check/mobile/rust.sh`、`python3 dist/release-check/mobile/android.py` 和 `python3 dist/release-check/mobile/ranges.py` 均退出 0。在工作区内获取并校验 Rust 1.100.0 的 iOS 和 Android ARM64 目标、Android 命令行工具、NDK 27.2.12479018 与 Build Tools 37，保留系统默认工具链。
- `CARGO_NET_OFFLINE=true npm run ios --prefix apps/client`、`python3 dist/release-check/mobile/verify.py ios`、`python3 dist/release-check/mobile/normalize.py` 退出 0。`apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa` 为未签名 `com.wenote.ios` 1.15.0，iPhoneOS、ARM64、压缩结构通过。仅还原 Xcode 自动生成的构建号和工程引号。iOS 本轮未上机，真机安装需要签名。
- `python3 dist/release-check/mobile/android-rebuild.py` 运行 `CARGO_NET_OFFLINE=true npm run android --prefix apps/client -- --debug`，`python3 dist/release-check/mobile/verify.py android` 和 `python3 dist/release-check/mobile/android-restore.py` 均退出 0。`apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` 的 v2 调试签名、压缩结构、`com.wenote.desktop`、`1.15.0`、版本码 `1015000` 及唯一架构 `arm64-v8a` 均通过。已还原 Gradle 本地选项和构建时变更的调试后缀。本轮未上机，原功能已在 Android 17 模拟器断网验证。

### 候选版自审

- 核对从 `main@666767f` 开始的完整差异。除 README 用法、发布说明、账本和本记录外，逐文件比对仅变更版本字段。没有改动工作流、数据目录、客户端最低版本、签名配置或业务代码。`python3 dist/release-check/versions.py`、`git diff --check` 和 `git diff --exit-code -- apps/client/src-tauri/gen/android` 均退出 0。两份未提交设计文档仍留在主工作区。
