# WeNote v1.15.0 正式发布

> 发布吧

| 项目 | 内容 |
| --- | --- |
| 任务编号、类型与日期 | `CHORE-20261224-release-v1150` / `chore` / 2026-12-24 |
| 状态与验收方式 | `MERGED` / 任务分支验收 |
| 基线 | `main@666767fa9edd1b51d0e26803be0e87631a675db7` |
| 分支 | `codex/chore-release-v1150-20261224` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261224-release-v1150` |
| 影响端 | server / web / desktop / Android / iOS |
| 独立服务 | 本机端口 `19050`，任务工作区内的 `services/api/data/` 和 `dist/local/server.log` |

## 范围和验收条件

按[发布与升级规范](../发布与升级.md)发布已验收的[一键清空回收站](FEAT-20261224-empty-trash.md)（`da189ae`）。上版发布后的快捷搜索验收脚本调整仅影响测试。主工作区两份未提交的设计文档不在此次发布中。通过正式标签发布 GitHub Release、桌面更新清单与容器镜像，不操作任何用户部署。发布分支等待验收后再合入本地 `main`。

- [x] 核对上一正式版、任务范围及远端引用，快进推送已验收主线。
- [x] 各端版本与发布说明一致，完成回收站回归、升级和回滚演练、本地构建与移动包校验。
- [x] 自审候选版本，推送任务分支和附注标签。跟踪正式发布与桌面、网页验收工作流。
- [x] 核对 GitHub 正式版、下载附件、更新签名、最新版本入口和双架构镜像。复测升级和普通用户验收入口，记录未验证项。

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
- `git diff --cached --check`、`python3 dist/release-check/preflight.py` 均退出 0。13 个文件中 9 个源码和配置文件只含版本号变更，README 仅增加清空说明和更新镜像版本。核对升级、备份、回滚文字，更新公钥一致。`npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 在 `apps/client` 执行成功，用于比对正式包图标。

### 标签和正式构建

- 2026-12-24 16:23:08（北京时间），`git commit`、`git tag -a v1.15.0`、`git push --atomic --set-upstream origin` 和 `git ls-remote origin` 均退出 0。远端发布分支和正式标签 `v1.15.0` 均指向 `463921c6c6b7065b1e7cb7207edec4153d779556`，附注标签对象 `957d60fc9eda10082a904fb120b2f1bf21d7a425`。已触发 [Release](https://github.com/invokerw/we-note/actions/runs/51544818246)、[发布分支跨平台验收](https://github.com/invokerw/we-note/actions/runs/51544818145)、[标签跨平台验收](https://github.com/invokerw/we-note/actions/runs/51544818168) 和 [桌面更新安装](https://github.com/invokerw/we-note/actions/runs/51544818161)。
- 在 `apps/client` 运行 `CARGO_NET_OFFLINE=true npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote v1.15.0 Test","identifier":"com.wenote.desktop.localtest.v1150","plugins":{"wenote-local-test":{"port":19050}}}' -- --locked`，退出 0。`codesign --verify --deep --strict`、`plutil`、`shasum -a 256 -c dist/release-check/local-sha256`、`node apps/web/tests/local-trash.mjs`、`cargo test --locked --offline -p wenote-sync --lib empty_trash` 和排除文档的 `git diff --exit-code v1.15.0` 均退出 0。此调试包与正式包使用不同标识，可在任务目录执行 `open 'target/debug/bundle/macos/WeNote v1.15.0 Test.app'` 连接本机 `19050`。未在本机操作 macOS 原生窗口。
- 主线更新安装三平台通过。正式标签的[Linux 独立网页验收](https://github.com/invokerw/we-note/actions/runs/51544818168/job/159302244725)在 `note-heading.mjs:135` 点长文件名后等待标题超过 6 秒。`python3 dist/release-check/job-log.py 159302244725` 退出 0。`git diff --exit-code v1.14.0 v1.15.0 -- apps/web/tests/note-heading.mjs` 和 `python3 dist/release-check/heading-recheck.py` 退出 0，原始脚本在临时服务连续三次通过。保留原断言和时限，在同一提交复跑失败作业。Linux 正式安装包构建成功。
- `python3 dist/release-check/job-log.py 159302245311` 读取[标签 macOS 日志](https://github.com/invokerw/we-note/actions/runs/51544818168/job/159302245311)，`gm.mjs:395` 等待存储位置状态超时。`git diff --exit-code v1.14.0 v1.15.0 -- apps/web/tests/gm.mjs apps/web/src/gm services/api/internal` 退出 0，`WENOTE_API="$PWD/dist/local/wenote-api" node apps/web/tests/gm.mjs` 三次使用独立临时实例均退出 0。
- `python3 dist/release-check/job-log.py 159295550155` 读取[主线 macOS 日志](https://github.com/invokerw/we-note/actions/runs/51542796675/job/159295550155)。两组清空回收站检查已通过，`entry-menu.mjs:182` 等待「嵌套.md」超时。`git diff --exit-code v1.14.0 v1.15.0 -- apps/web/tests/entry-menu.mjs`、`python3 dist/release-check/entry-recheck.py`（三轮）和 `gh run rerun 51542796675 --failed` 均退出 0，保留主线 Windows、Linux 通过结果。
- `python3 dist/release-check/job-log.py 159302243448 159302243925 159302245202` 退出 0。[分支 Windows](https://github.com/invokerw/we-note/actions/runs/51544818145/job/159302243448) 等待日记模板目录可选超时，[分支 Linux](https://github.com/invokerw/we-note/actions/runs/51544818145/job/159302243925) 通过回收站后等待批量撤销提示超时，[标签 Windows](https://github.com/invokerw/we-note/actions/runs/51544818168/job/159302245202) 点击笔记库选择器超时。三份脚本和选择器助手均与上一正式版一致。`gh run rerun 51544818168 --failed` 退出 0，只重跑标签的独立验收，未移动标签或重新发布。
- `python3 dist/release-check/registry.py` 退出 0，`ghcr.io/invokerw/we-note:v1.15.0` 清单摘要 `sha256:46f8258e70440098cd2d2bb9fa1422c008d926dc962fdf201270eb2947f8e5e8`。验证 `linux/amd64`、`linux/arm64` 的清单摘要、配置、版本、提交、升级地址和门槛。工作流中两种架构均已通过容器启动、网页和登录探测。
- `python3 dist/release-check/menus-recheck.py` 退出 0，在独立实例中依次执行原样的 `journal-templates.mjs`、`vault-switch.mjs` 和 `batch-library.mjs` 各三次，九次均通过。未修改产品、用例、超时或工作流。
- 发布分支的 [Apple 芯片 Mac 安装更新验证](https://github.com/invokerw/we-note/actions/runs/51544818161/job/159302244253) 首轮未分配到执行器，排队取消。`gh api` 查询作业注解和正式发布的待批准环境均退出 0。GitHub 提示 macOS ARM64 执行器容量不足，正式发布没有待审批项。Windows、Intel Mac 的更新安装验证均通过。
- [iPhone 首轮](https://github.com/invokerw/we-note/actions/runs/51544818246/job/159302245088)和[分支 macOS 独立验收](https://github.com/invokerw/we-note/actions/runs/51544818145/job/159302243823)未获执行器，队列取消。`gh api` 核对两份作业注解，均提示 macOS ARM64 容量不足。`gh run rerun 51544818246 --job 159302245088` 退出 0，重试原标签 iPhone 及其后续发布步骤，保留已有五项成功结果。`gh run rerun 51544818145 --failed`、`gh run rerun 51544818161 --failed` 均退出 0，重试独立验收与安装验证。
- `gh run download 51544818246 --pattern 'client-*'` 取回已构建的 7 个文件，使用相同正式标签、仓库、公钥和发布说明执行 `node scripts/desktop-release.mjs dist/release-check/ready/flat docs/releases/v1.15.0.md`，退出 0。两份桌面更新签名与签名版本均通过。对新旧 APK 运行 `apksigner verify --verbose --print-certs`、`zipalign -c -P 16 4` 和 `aapt dump badging` 均退出 0。Android 签名证书不变，v2、v3 签名及 16 KB 对齐通过，版本码 `1014000` 升至 `1015000`。
- 主线 macOS 第二轮与标签 macOS 第二轮因无执行器被取消。标签 Linux 第二轮通过。`python3 dist/release-check/job-log.py 159309039283` 退出 0，标签 Windows 第二轮已通过两个回收站用例，随后 `assistant-search-settings.mjs:104` 暗色窄屏边界断言失败。`git diff --exit-code v1.14.0 v1.15.0 -- apps/web/tests/assistant-search-settings.mjs apps/web/tests/assistant-credentials.mjs`、`python3 dist/release-check/assistant-recheck.py`（3 轮）和 `gh run rerun 51544818168 --failed` 退出 0。未调整断言。
- iPhone 排队期间，在已核实的标签代码上设置 `WENOTE_CLIENT_VERSION=1.15.0`、`VITE_WENOTE_CLIENT_VERSION=1.15.0`，从 `apps/client` 执行 `npm run ios -- --build-number 33 --config '{"version":"1.15.0"}'`，本机备用构建及 `verify.py ios` 均退出 0。附加校验初次将 `CFBundleVersion` 按裸数字 33 断言，退出 1。核对上版正式包为 `1.14.0.32`，本版按相同格式为 `1.15.0.33`，`python3 dist/release-check/ios-tag/check.py` 退出 0。仅还原生成字段和原调试包，`shasum -a 256 -c dist/release-check/local-sha256`、`python3 dist/release-check/versions.py` 及排除文档的 `git diff --exit-code v1.15.0` 均退出 0。
- [第二轮 iPhone](https://github.com/invokerw/we-note/actions/runs/51544818246/job/159313870741)仍未获分配，排队后取消。`gh api` 核实本轮只有 iPhone 未获执行器、发布步骤被跳过，其余五项成功，无待审批环境。未重建或移动标签。`bash dist/release-check/ios-tag/rebuild.sh` 退出 0，按同一正式标签、构建号和 Xcode 27.3 重建 iPhone 未签名包。使用 Rust `--remap-path-prefix` 将编译器记录的本机依赖目录映射至通用构建路径。复核 ARM64、`com.wenote.ios`、`iPhoneOS`、`1.15.0.33`、压缩结构、无发行签名。逐项解包确认不含本机用户目录、验收账号、密码或本地服务地址。没有将本机调试包用作正式附件。

### 正式发布与公开下载核验

- 改用 GitHub CLI 按原流程组装草稿。`python3 dist/release-check/origin.py` 退出 0，四份工作流归档均来自 `463921c`。用 GitHub 提供的 SHA-256 验证归档，并比对 Windows、macOS、Linux、Android 的七份文件。加上按正式参数构建的本机未签名 IPA，使用仓库原脚本生成 `latest.json`。
- `node --test tests/release/desktop-updater.mjs`、`python3 dist/release-check/candidate.py`、`node dist/release-check/ready/verify-updater.mjs`、`python3 dist/release-check/ready/check-formats.py`、`publisher.py`、`compare-mac.py 1.15.0` 和 `package-icons.py` 均退出 0。`python3 dist/release-check/draft.py create` 退出 0，按现有标签创建 GitHub 草稿 `495863507`。按草稿说明重建清单并验证桌面签名，再用 `gh release upload v1.15.0` 上传九份附件，未覆盖既有文件。上传后首条复核命令因相对路径多一层 `dist` 退出 2。从任务目录重跑 `python3 dist/release-check/draft.py check` 退出 0。附件名称、大小、SHA-256、更新签名、版本和说明均匹配。
- 2026-12-24 17:08:01（北京时间）`python3 dist/release-check/draft.py publish 495863507` 退出 0。复核版本与草稿后按原发布流程将 `draft` 设置为 `false`、`make_latest` 设置为 `legacy`，公开 [WeNote v1.15.0](https://github.com/invokerw/we-note/releases/tag/v1.15.0)。`gh api repos/invokerw/we-note/releases/latest` 确认最新正式版为 `v1.15.0`，共 9 份附件、102,193,024 字节。自动发布工作流仍显示失败，实际发布由 GitHub CLI 完成。
- `bash dist/release-check/post-manual.sh` 和 `python3 dist/release-check/anonymous.py` 退出 0。主工作区 `dist/v1.15.0/` 中的 9 份文件均从公开页面重新下载，与审核通过的草稿逐字节相同。未登录的最新版本 API、全部九个下载地址返回 200，[自动更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json)和发布附件一致。公开说明、更新包 Minisign 签名、固定版本链接、镜像双架构与摘要均通过。
- 正式 macOS 包的 arm64、x86_64 两个切片为 ad hoc 签名，DMG 内的应用和更新包中文件逐字节一致，未使用 Apple 发行证书。Windows x64 EXE 无 Authenticode 发行签名。Android ARM64 正式签名与上一版一致。Linux 为 amd64。iPhone 未签名。五平台图标复核通过。移动真机安装未测。
- 发布后重复执行 `bash dist/release-check/compat.sh` 与 `node dist/release-check/accept.mjs` 均退出 0，升级前后、清空范围、重启、回滚与备份恢复、版本门槛和过期网页提示均通过。宽窄屏登录、深链和取消验收、独立服务健康、本地移动及 Mac 调试包校验、SQLite 完整性与外键均通过。

### 远端独立验收的限制

- `python3 dist/release-check/job-log.py 159314765880`、`159314765976`、`159318619902` 分别退出 0。发布分支第二轮 Windows 等待 GM 备份恢复后的重新登录按钮超时，Linux 等待菜单中的嵌套文件超时。标签第三轮 Windows 在 `journal-calendar.mjs:219` 快捷栏状态断言失败，`git diff --exit-code v1.14.0 v1.15.0 -- apps/web/tests/journal-calendar.mjs` 和 `python3 dist/release-check/calendar-recheck.py` 退出 0，原脚本本机三轮通过。分支和标签另有 Mac 作业两次排队均未分配到执行器。未改断言或等待时限。保留原始 CI 结果，本轮远端独立整套验收未全部通过。
- `python3 dist/release-check/job-log.py 159318623929 159308212586` 与回收站日志检查退出 0。两组回收站用例在[标签 Linux](https://github.com/invokerw/we-note/actions/runs/51544818168/job/159318623929)、[标签 Windows](https://github.com/invokerw/we-note/actions/runs/51544818168/job/159309039283)、[主线 Windows](https://github.com/invokerw/we-note/actions/runs/51542796675/job/159308212586) 和[主线 macOS](https://github.com/invokerw/we-note/actions/runs/51542796675/job/159295550155) 均已实际通过。主线与标签的业务逻辑一致。标签 Linux、主线 Windows 和主线 Linux 整套通过。主线三项桌面更新安装通过，发布分支 Intel Mac 和 Windows 通过，Apple 芯片 Mac 未获执行器。

## 交付与验收

交付自审确认从正式标签到交付仅变更本任务文档和开发账本。`git diff --check`、`git diff --exit-code v1.15.0` 排除两份记录后的检查，以及 `python3 dist/release-check/versions.py` 均退出 0。远端标签未变，主工作区原有两份设计文档的 SHA-256 未变。

2026-12-24 `DELIVERED`。受测发布提交 `463921c6c6b7065b1e7cb7207edec4153d779556`。本轮发布分支仅追加账本和此任务记录。保留原工作区、验收服务与产物，待用户确认后合并。已推送主线 `666767f`，未操作用户的生产部署。

1. 打开[本机验收笔记](http://localhost:19050/?vault=4ev1j4qs&note=file_dcff7b22344633cdd586e102ec41ed08)，用 `release-v1150@example.invalid` 登录。打开回收站，先取消，确认仍有两项，再用测试数据清空。实际删除不可恢复。
2. 在 macOS 本机验收包中登录同一账号。同步后删除「示例一.md」和「示例二.md」，核对清空确认中的库名、本机范围和数量。确认后应保留「保留笔记.md」。
3. [正式下载页](https://github.com/invokerw/we-note/releases/tag/v1.15.0)提供各端安装包，macOS 和 Windows 也可在「个人设置 → 客户端更新」检查版本。自托管升级、最低版本及回滚步骤见[发布说明](../releases/v1.15.0.md)。

## 验收与合并

2026-12-24 18:13:18（北京时间）`ACCEPTED`。用户确认「验收完毕」，验收通过的交付提交为 `db79b63935ead116e78c771dbe0c37d70efad619`。`git diff --check main..HEAD` 通过。与正式标签 `v1.15.0` 对比，除本任务记录和开发账本外，所有文件与受测发布提交 `463921c` 一致。

验收时执行 `git ls-remote origin`、`python3 dist/release-check/anonymous.py` 和 `python3 dist/release-check/registry.py`，均退出 0。远端标签和交付分支未变。GitHub 最新正式版的 9 份附件均可匿名访问，SHA-256、发布说明和更新清单与本地一致。GHCR 的 `linux/amd64` 和 `linux/arm64` 均指向本次受测提交，镜像摘要与交付时一致。

`versions.py`、`assets.py`、`verify-updater.mjs`、`shasum -a 256 -c dist/release-check/local-sha256` 和 `policy.py` 均退出 0。12 处版本、五平台安装包、两份桌面更新签名、三份本机验收包和 6 组升级响应复核通过。19050 端口的 `/healthz` 返回正常，验收库通过 SQLite 完整性和外键检查。

2026-12-24 18:13:48（北京时间）`MERGED`。执行 `git merge --ff-only codex/chore-release-v1150-20261224`，本地 `main` 从 `666767f` 快进至验收记录提交 `e32b5d55c0e33749cfb265d848f6e6fb1b4dc6c3`。用 `git merge-base --is-ancestor` 确认正式标签、交付提交与验收分支均已合入。`git diff --check 666767f..main` 通过，除任务记录和账本外，合入内容与正式标签一致。

合并后在同一提交的任务工作区复跑 `versions.py`、`verify-updater.mjs`、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`apps/web` 下的 `node --test --test-concurrency=1 tests/*.test.mjs`（118 项）、`node apps/web/tests/local-trash.mjs` 和 `cargo test --locked --offline -p wenote-sync --lib empty_trash`（1 项），均退出 0。桌面和手机视口通过清空取消、确认、禁止重复提交、部分失败、重试及空态检查。此前远端独立验收的失败和取消记录保留在上文。

18:14:59（北京时间）从任务工作区执行 `./scripts/local.py stop`、`./scripts/local.py status`，均退出 0。PID 66197 已退出，端口 19050 可以重新绑定。9 份正式附件保留在主工作区 `dist/v1.15.0/`，SHA-256 与发布清单一致。本机验收包、网页、服务程序、停服后的验收数据和校验记录保存在 `dist/accepted/CHORE-20261224-release-v1150/`。734 个文件逐一与来源比对一致，归档内 `shasum -a 256 --quiet -c SHA256SUMS` 和 macOS 验收包的 `codesign --verify --deep --strict` 均退出 0。源库与归档库均通过 SQLite 完整性和外键检查。

18:15:44（北京时间）完成本地清理。任务工作区无待提交修改，`git worktree remove`、`git branch --unset-upstream` 和 `git branch -d` 均退出 0，已核对工作区和对应本地分支移除。主工作区两份未提交设计文档的 SHA-256 未变。本轮合并和归档只在本地完成，远端发布分支与标签保留，未操作生产部署。
