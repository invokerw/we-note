# WeNote v1.16.1 正式发布

> 发布吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261228-release-v1161` · `chore` · 2026-12-28 |
| 状态与验收方式 | `MERGED` · 任务分支验收 |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@ee68652c649e49020d0964e90f68f5c086e3df53` |
| 正式版基线 | `v1.16.0@d34fd1569d338fdd35756e750702de5f7f29d36e`，发布记录 `dd4f9b7` |
| 受测提交 | `b3a6da9565ff1f0da529706cdd79cc6f5dc9a8c7` · [v1.16.1 正式版](https://github.com/invokerw/we-note/releases/tag/v1.16.1) |
| 分支 | `codex/chore-release-v1161-20261228` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261228-release-v1161` |
| 本机服务 | 任务工作区 `127.0.0.1:19069`，`services/api/data` 与 `dist/local/server.log` |

## 范围与验收条件

按[发布规范](../发布与升级.md)发布已验收的 [MCP 连接和本机授权改版](FEAT-20261228-mcp-settings.md)。界面调整采用修订号，保留已发布的笔记库重命名、数据格式、协议及最低版本。范围为 GitHub Release、五平台安装包、桌面更新和 GHCR 双架构镜像。保留上次发布分支与验收服务，排除主工作区未提交内容，不操作生产部署。

- [x] 核对公开版本、上版交付记录及已验收代码，推送已验收主线，统一版本号、README 与发布说明。
- [x] 本机测试旧版数据升级与回滚、最低版本提示、权限及令牌、客户端入口和移动端构建。复查差异及密钥边界。
- [x] 验证权限保存失败后的重试，覆盖加载图标动画未结束的情况，保持已验收的产品代码和权限校验不变。
- [x] 推送发布分支与附注标签，跟踪构建。验证稳定版、安装包、更新签名、镜像及升级流程，提供验收入口。

## 兼容性与执行顺序

唯一产品变更来自 `66b5e6f`。保留服务器数据库、笔记内容、对象存储、授权令牌、账号和本机授权格式、插件 API、导入格式、缓存及深链。无需迁移。镜像仍要求客户端至少 `1.1.0`。缺失或过低时核验 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级地址。可用旧客户端继续使用。

1. 升级前停写，将数据库、附件、笔记、`settings.key` 与部署配置保存到数据卷之外，另存本机草稿与笔记。核对原库、笔记、连接权限、版本和搜索结果。
2. 自托管站点切换 `WENOTE_VERSION=v1.16.1`，拉取并重建服务，核验 `/healthz`、版本、登录、旧令牌读写、原文件、附件及同步后，再更新安装版。发布不改动实际站点。
3. 回滚先停写，另存升级后新增内容，以 `v1.16.0` 及原配置在隔离副本中核验当前数据和备份，核对增量后切换。需要撤回桌面更新时恢复上次正常的 Latest 清单。撤销的连接不自动恢复。

## 进度和验证

- 2026-12-28 `PLANNED`。`gh release list`、`git ls-remote`、`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main`、`git diff --exit-code 66b5e6f main -- . ':(exclude)docs/**'` 均退出 0。公开最新版 `v1.16.0`，远端主线 `8aef497`，本地仅领先四个已验收的任务提交。新标签及分支可用。
- 2026-12-28 `IN_PROGRESS`。新工作区从 `ee68652` 建立，`git merge --no-ff --no-commit dd4f9b7` 退出 1，仅开发账本首行冲突。逐行保留已验收 MCP 任务和 v1.16.0 的原状态，未改动上一任务工作区。macOS ARM64 已安装 Android Studio、Xcode。计划运行版本断言、Go、Rust、前端单测、实际浏览器、旧数据升级、安装包和发布验证，`./scripts/local.py start --port 19069` 用于验收。

### 发布前验证

- `git push origin ee68652c649e49020d0964e90f68f5c086e3df53:refs/heads/main`、`git ls-remote origin refs/heads/main` 退出 0，已验收的主线快进至 `ee68652`，触发[主线验收](https://github.com/invokerw/we-note/actions/runs/52252476141)。`gh release list`、`gh variable get TAURI_SIGNING_PUBLIC_KEY`、`cmp` 退出 0，更新公钥延续旧版，GHCR 待发布标签查询返回 404。
- `python3 dist/release-check/versions.py` 首次退出 1，12 处仍为 1.16.0。只调整应用版本，保留 `Cargo.lock` 的 `rustls-pki-types` 原版本。更新 README 及[发布说明](../releases/v1.16.1.md)。复测脚本、`cargo metadata --locked --offline --no-deps --format-version=1` 和 `git diff --check v1.16.0` 均退出 0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、加载 `dist/release-check/env.sh` 后的 `./scripts/local.py start --port 19069`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19069/healthz`、`npm run build:desktop --prefix apps/web` 均退出 0。服务器 `dist/local/wenote-api`，网页 `apps/web/dist`，安装版前端 `apps/client/dist`。服务 PID `68509`，验收后用 `./scripts/local.py stop` 停止。
- `bash dist/release-check/tests.sh` 退出 0。`services/api` 内 `go test -count=1 ./...`、`apps/web` 内 `node --test --test-concurrency=1 tests/*.test.mjs`（118 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`node apps/web/tests/desktop-updater.mjs`、`cargo test --locked --offline --workspace --lib`（30 项通过，1 项按原配置忽略）分别退出 0。`apps/client` 下 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 退出 0，生成正式包图标对照样本。
- `git archive v1.16.0 services/api` 导出旧服务并用 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api` 编译。`bash dist/release-check/compat.sh` 退出 0。`python3 tests/release/client-upgrade.py dist/release-check/v1.16.0/wenote-api dist/local/wenote-api`、`python3 dist/release-check/upgrade-mcp.py`、`python3 dist/release-check/upgrade-resources.py` 均退出 0。在旧版创建笔记及令牌，升级后用原令牌读取，验证只读拒写、编辑授权后写入、重启、回滚和备份恢复。核对原文、图片、标签、旧索引搜索、分享、下载和日记设置。各阶段 SQLite 完整性、外键通过。
- `bash scripts/check-release-web.sh http://127.0.0.1:19069`、`python3 tests/release/check-login.py http://127.0.0.1:19069 1.16.1`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19069 node apps/web/tests/client-upgrade.mjs` 退出 0。未提供版本、1.0.9 返回 426 与升级链接。1.1.0、1.16.0 可用且推荐升级，1.16.1、1.16.2 无提示。旧页面收到刷新提示后恢复。
- `node dist/release-check/accept.mjs --create` 退出 0。普通用户在 Chrome 登录[验收笔记](http://127.0.0.1:19069/?vault=dkpqb8m1&note=file_f756066c47369e3bb2d036371a060e54)，授权本机笔记助手，在个人设置查看两个账号连接和本机授权。编辑权限、取消撤销和 1280、390、320 像素浅深色布局验证通过。截图复查无溢出。凭据单独交付，无需 GM。

### 本机安装版构建

macOS ARM64，Android Studio、Android SDK 37、NDK 27.2、Xcode 27.3、任务内 Rust 1.100.0 工具链。分别运行 `bash dist/release-check/platforms.sh android`、`bash dist/release-check/platforms.sh ios`、`bash dist/release-check/platforms.sh mac`，均退出 0。

- `npm run android --prefix apps/client -- --debug` 生成 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。`python3 dist/release-check/mobile/verify.py android` 退出 0，包名 `com.wenote.desktop`，`1.16.1` / `1016001`，ARM64 和调试签名通过。仅供独立测试设备安装，避免覆盖正式包。
- `npm run ios --prefix apps/client` 生成 `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa`。`python3 dist/release-check/mobile/verify.py ios` 退出 0，`com.wenote.ios`、1.16.1、iPhoneOS ARM64 及未签名状态通过。真机需自行签名。已复核并恢复打包工具生成的临时配置。两端均未在真机或模拟器安装。
- `apps/client` 内 `npm exec -- tauri build --ci --debug --bundles app --config '{"productName":"WeNote 1.16.1 Preview","identifier":"com.wenote.desktop.localtest.v1161","plugins":{"wenote-local-test":{"port":19069}}}' -- --locked`、`codesign --verify --deep --strict` 和 `PlistBuddy` 均退出 0。可用 `open 'target/debug/bundle/macos/WeNote 1.16.1 Preview.app'` 启动独立 Mac 验收包，端口 19069。

### 端到端验收与发布前自审

- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 首次退出 1，客户端打包期间读取 `apps/client/dist/index.html` 返回 ENOENT。打包完成后同一命令退出 0。覆盖账号存储、双设备同步、笔记库、日记、手机入口、回收站、MCP、笔记助手、冲突、搜索、导入和分享，按原配置跳过 WebView 专用日记测试。
- `python3 dist/release-check/local-assets.py`、`python3 dist/release-check/mixed.py` 退出 0。核验 APK、IPA、Mac 包嵌入的同一前端入口、验收数据库完整性与外键。复用 v1.16.0 验收网页的只读副本，在旧服务上用新网页、在新服务上用旧网页和新网页分别打开同一篇旧笔记并切换原连接的读写权限。各次请求版本、连接 ID 与写入状态正确。
- `git diff --cached --check ee68652`、`git diff --cached --check v1.16.0`、`git diff --exit-code`、`python3 dist/release-check/preflight.py` 退出 0。自审 15 个发布文件，既有发布文档与 `dd4f9b7` 一致，更新密钥未更换。两份主工作区设计文档哈希不变。核对发布说明与设置界面，确认未带入测试凭据和本机构建文件。
- [主线 macOS 验收](https://github.com/invokerw/we-note/actions/runs/52252476141/job/161586772737) 在 `account-mcp.mjs:162` 模拟保存失败后，精确匹配「保存权限」超时。`python3 dist/release-check/job-log.py 161586772737`、`python3 dist/release-check/recheck.py account-mcp`、`python3 dist/release-check/probe.py` 均退出 0。原脚本本机连续 3 次通过。27 种 CPU 速率与请求延迟组合下，错误提示出现时，加载图标暂时给按钮名称加上 `loading`。`python3 dist/release-check/probe-animation.py` 在临时页面禁用图标过渡，退出 1，复现 6500 毫秒超时。图标宽度与不透明度已为零，按钮仍有 `loading` 前缀，按实际文字重试可以保存。将该项加入发布检查，仅修正测试定位，保留初次精确名称、失败处理、勾选状态、成功提示及原令牌实际写入断言。
- `python3 dist/release-check/make-no-motion.py` 后 `python3 dist/release-check/run-no-motion.py` 修正前退出 1，只有重试点击因加载图标名称失配。将测试中的第二次点击限定到编辑对话框内文字恰为「保存权限」的按钮，未调整超时或生产实现。重新生成临时副本后同一脚本退出 0，`python3 dist/release-check/recheck.py account-mcp` 退出 0，常规环境连续三次通过。复查新增的测试差异，产品代码与已验收版本仅有发布版本字段差异。

### 正式标签与构建

- `git diff --cached --check ee68652`、`git diff --cached --check v1.16.0`、`git diff --exit-code`、`python3 dist/release-check/versions.py` 和 `python3 dist/release-check/preflight.py` 均退出 0。与主线比较 16 个文件，核对版本、文档、验收用例及无关文件，确认界面和功能源码与 `66b5e6f` 一致。`git commit` 退出 0，受测发布提交 [b3a6da9](https://github.com/invokerw/we-note/commit/b3a6da9565ff1f0da529706cdd79cc6f5dc9a8c7) 包含 `ee68652` 和 `dd4f9b7` 两条历史。
- `git ls-remote --refs`、`gh api repos/invokerw/we-note/releases/latest`、`gh variable get TAURI_SIGNING_PUBLIC_KEY`、`cmp`、`git tag -a v1.16.1 -m 'WeNote v1.16.1' b3a6da9` 均退出 0。第一次推送时 zsh 将分支变量后的 `:r` 当成路径修饰，未找到本地引用，退出 1。使用完整引用 `git push --atomic -u origin refs/heads/codex/chore-release-v1161-20261228:refs/heads/codex/chore-release-v1161-20261228 refs/tags/v1.16.1:refs/tags/v1.16.1` 退出 0。`git ls-remote` 确认附注标签 `30dee00` 和分支指向同一发布提交。核实[发布](https://github.com/invokerw/we-note/actions/runs/52255340635)、[桌面安装更新](https://github.com/invokerw/we-note/actions/runs/52255340337)、[分支验收](https://github.com/invokerw/we-note/actions/runs/52255340369)、[标签验收](https://github.com/invokerw/we-note/actions/runs/52255340577) 均由该提交触发。
- 正式提交复跑 `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。`python3 dist/release-check/check-origin.py --in-progress` 按构建进度分次校验，已完成的 4 份安装包归档与 GitHub SHA-256 一致。Windows 更新签名与签名内版本通过。Android v2/v3、与 `v1.16.0` 相同的证书和 16 KB 对齐验证通过。iPhone 构建号 `1.16.1.35`。
- `python3 dist/release-check/registry.py` 退出 0。双架构镜像 `ghcr.io/invokerw/we-note:v1.16.1` 的摘要为 `sha256:d47c5be3a0071d8c9469f004361a0afe4398ccf20aeacac3b595569e159ce998`，可匿名获取。`linux/amd64`、`linux/arm64` 都通过 GitHub 的服务启动、网页和登录探测。清单、配置、提交、镜像版本、最低客户端和升级地址均正确。
- [主线 Linux](https://github.com/invokerw/we-note/actions/runs/52252476141/job/161586772799) 及[标签 Windows](https://github.com/invokerw/we-note/actions/runs/52255340577/job/161595989911) 首轮已通过 MCP，后续 `note-tags.mjs:304` 在切换预览时超时。`git diff --exit-code v1.16.0 v1.16.1 -- apps/web/tests/note-tags.mjs apps/web/src/tags` 和 `python3 dist/release-check/recheck.py note-tags` 均退出 0，本机原用例连续 3 次通过。相同发布提交下，分支 Windows、Linux 和标签 Linux 全套通过。`gh run rerun 52252476141 --failed` 退出 0，重跑原主线两个超时任务。
- GitHub 首轮未能为分支、标签的 macOS 验收和 Apple 芯片 Mac 更新安装任务分配运行器。`gh run rerun 52255340337 --job 161595988792`、`gh run rerun 52255340369 --failed`、`gh run rerun 52255340577 --failed` 均退出 0，保留已通过结果，仅重跑中断与失败的验收。
- 正式 Mac 构建[第一次排队](https://github.com/invokerw/we-note/actions/runs/52255340635/job/161595990294)因 GitHub macOS ARM64 执行器容量不足被取消，发布步骤跳过。`gh run rerun 52255340635 --job 161595990294` 退出 0，[第二次构建](https://github.com/invokerw/we-note/actions/runs/52255340635/job/161607899484)通过。保留原标签、其余安装包和镜像。发布 7/7、正式标签的桌面和网页验收 3/3、桌面安装更新 3/3、主线验收 3/3 全部通过。
- 发布分支第二轮 [macOS](https://github.com/invokerw/we-note/actions/runs/52255340369/job/161605943027) 在 `journal-templates.mjs:150` 等待「一件小事」超时。`git diff --exit-code v1.16.0 v1.16.1 -- apps/web/tests/journal-templates.mjs apps/web/src/journal` 和 `python3 dist/release-check/recheck.py journal-templates` 退出 0。未改日记功能和断言，本机连续 3 次通过，正式标签同一套件也已通过。`gh run rerun 52255340369 --job 161605943027` 退出 0，仅重跑这一项。

### 发布后验证与交付

- 2026-12-28 16:58:58（北京时间）[WeNote v1.16.1](https://github.com/invokerw/we-note/releases/tag/v1.16.1) 已公开，GitHub Release ID `500591758`，标为 Latest。`gh run view 52255340635`、`gh api repos/invokerw/we-note/releases/latest`、`git ls-remote origin` 均退出 0。提交、标签、发布说明和版本一致。
- `bash dist/release-check/post.sh` 和 `python3 dist/release-check/check-origin.py` 退出 0。正式文件在 `/Users/weifei/code/we-note/dist/v1.16.1/`。匿名访问 9 个文件均返回 200，总计 102116547 字节，大小及 SHA-256 与 GitHub 记录一致。8 个二进制和签名文件逐字节匹配该提交的 5 份 Actions 归档。[稳定更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json) 与正式版一致，更新公钥验证 macOS 和 Windows 两份更新包及签名版本通过。再次读取镜像的架构、提交和摘要均一致。
- macOS 通用 DMG 内的文件与自动更新包逐个一致。arm64、x86_64 为 ad hoc 签名，无开发者 ID 公证。Windows x64 安装程序无 Authenticode 发行者签名。Linux 为 amd64 DEB。Android ARM64 正式包版本码 `1016000` 升至 `1016001`，签名证书延续旧版。iPhone ARM64 为未签名包，需自行签名。五个平台图标校验通过，未在移动设备上实装。
- `bash dist/release-check/local-post.sh` 退出 0。发布后重验本机服务、登录、深链、各尺寸的账号及本机授权、旧连接令牌、权限、原笔记与附件、升级、重启、回滚、备份恢复、SQLite 完整性和外键、版本拦截与旧网页刷新。复核三份本机客户端产物和网页入口，哈希未变。所有演练均在隔离数据上执行，未改动任何实际部署。
- 2026-12-28 17:26（北京时间）`python3 dist/release-check/monitor.py 1650` 在最后一轮查询中遇到 GitHub API 连接中断，退出 1。重查 `python3 dist/release-check/monitor.py 0`、`gh api repos/invokerw/we-note/releases/latest` 及 `curl` 查询作业与正式发布页均退出 0。[发布分支 Mac 复跑](https://github.com/invokerw/we-note/actions/runs/52255340369/job/161615948099)通过。主线、分支、标签、桌面更新安装、正式发布共 19 项全部通过。公开最新版 `v1.16.1`，非草稿、非预发布。
- `python3 dist/release-check/delivery.py`、`git diff --check v1.16.1` 与 `git diff --exit-code v1.16.1 -- . ':(exclude)docs/**'` 退出 0。交付差异只包含本任务记录和开发账本。复核所有公开文件、工作流提交号、更新源和本机凭据边界，主工作区两份设计文档的 SHA-256 不变。

## 分支验收

1. 打开[本机验收笔记](http://127.0.0.1:19069/?vault=dkpqb8m1&note=file_f756066c47369e3bb2d036371a060e54)，使用交付消息中的普通账号登录。先展开笔记助手，选择「授权编辑」。本机授权仅保存在当前客户端，首次打开需要单独授权。
2. 进入「个人设置 → MCP 连接」，核对「只读助手」和「Codex」的库权限及建库权限，打开「编辑权限」后取消。检查「本机授权」下笔记助手显示「仅此客户端」，进入「⋯ → 撤销授权」取消操作，原授权应保留。
3. 在正式发布页确认安装包和更新说明，按[升级步骤](../releases/v1.16.1.md)核对镜像与升级入口。验收期间保留任务分支、工作区和本机服务。

## 验收与合并

2026-12-29 10:09:30（北京时间）`ACCEPTED`。用户确认合并发布分支。`v1.16.1` 的正式提交为 `b3a6da9565ff1f0da529706cdd79cc6f5dc9a8c7`，交付提交为 `ac8ce7a652bb5c69e3f6e9c0ea1f5f5475d32672`。`git ls-remote origin` 核对分支和标签一致。`git merge-base --is-ancestor` 确认 `v1.16.1` 交付分支已包含 `v1.16.0` 交付提交及本地 `main` 的 `ee68652`，因此在 `v1.16.1` 分支一并记录两次发布的验收。`git diff --check main..ac8ce7a` 通过，各交付提交与对应正式标签在 `docs/` 之外没有差异。

在本任务工作区执行 `python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`shasum -a 256 -c dist/release-check/local-sha256` 和 macOS 验收包的 `codesign --verify --deep --strict`，均退出 0。12 项版本检查、桌面更新清单、APK、IPA 和 macOS 验收包校验通过。用 Python 按 `dist/release-check/published.json` 核对主工作区 `dist/v1.16.1/` 的 9 份正式附件，大小与 SHA-256 全部一致。

2026-12-29 10:09:52（北京时间）执行 `git merge --ff-only codex/chore-release-v1161-20261228`，本地 `main` 从 `ee68652` 快进至 `922b22baef02a1ac0a6628455b1c8dc77172b3e8`，无冲突。`git merge-base --is-ancestor` 确认本次交付 `ac8ce7a`、两个正式标签和两条发布分支均已合入。`git diff --check ee68652..main` 退出 0。与 `v1.16.1` 正式标签相比，仅开发账本及两份发布任务记录有差异。

合并后在 `v1.16.1` 任务工作区复测合并结果。`python3 dist/release-check/versions.py`、`node dist/release-check/verify-updater.mjs`、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`apps/web` 下的 `node --test --test-concurrency=1 tests/*.test.mjs`（118 项）和 `python3 dist/release-check/recheck.py account-mcp`（宽窄屏各 3 轮）均退出 0。复测日志保存在 `dist/accepted/CHORE-20261228-release-v1161/release-check/merge-*.log`。

本任务验收服务在合并前检查时已停止。10:10:19 执行 `./scripts/local.py stop` 和 `./scripts/local.py status`，均退出 0，确认端口 19069 可重新绑定。网页、客户端、服务程序、验收数据与验证记录归档到 `dist/accepted/CHORE-20261228-release-v1161/`。671 个文件逐一与来源核对一致，`shasum -a 256 --quiet -c SHA256SUMS` 和 macOS 验收包的 `codesign --verify --deep --strict` 均退出 0。源库与归档库的 SQLite 完整性及外键检查均通过。

10:12:24（北京时间）`MERGED`。任务工作区清理前没有待提交改动。`git worktree remove`、`git branch --unset-upstream`、`git branch -d` 均退出 0，已核对工作区与本地分支移除。主工作区两份未提交设计文档的 SHA-256 未变。本次仅在本地合并和归档，保留远端发布分支与标签，未操作生产部署。
