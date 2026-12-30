# WeNote v1.17.0 正式发布

> 推动并发布新版本吧

| 项目 | 内容 |
| --- | --- |
| 任务与日期 | `CHORE-20261230-release-v1170` · `chore` · 2026-12-30 |
| 状态与验收方式 | `MERGED` · 任务分支验收已通过并合入本地 `main` |
| 影响端 | server / web / desktop / Android / iOS |
| 主线基线 | `main@11cdca382691d663d6ad9f71f3e242fffcdd6661` |
| 正式版基线 | `v1.16.1@b3a6da9565ff1f0da529706cdd79cc6f5dc9a8c7` |
| 分支 | `codex/chore-release-v1170-20261230` |
| 工作区 | `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1170` |
| 独立服务 | 需要。任务工作区内使用 `127.0.0.1:19084`、`services/api/data/` 和 `dist/local/server.log`。 |

## 范围及验收条件

本次发布已验收的[笔记库文件树、批量整理与日记快捷入口](FEAT-20261229-workspace-tree.md)和 [Vditor 表格换行修复](FIX-20261229-vditor-table-wrap.md)。根据[发布与升级规范](../发布与升级.md)为向后兼容的新功能与可选设置递增次版本号。范围包括已验收主线推送、发布分支和标签、正式安装包、桌面更新和镜像。排除主工作区未提交的设计文档和生产部署。用户验收通过后已合入本地 `main`。

- [x] 核实远程主线与上一版状态，确认代码来自已验收提交，更新各端版本与发布说明。
- [x] 用 v1.16.1 数据演练升级、日记偏好读写、重启、回滚、恢复和版本提示。验证文件树与表格交互，运行自动化测试和本机打包。
- [x] 验证手机分屏保存失败后重试，慢响应时等保存完成再切换笔记，重新打开核对原文。保留未保存提醒与现有产品行为。
- [x] 复查完整差异，提交受测版本并推送附注标签，跟进跨平台工作流。
- [x] 验证正式版、五平台安装文件、桌面更新清单及签名、双架构镜像和本机验收入口，记录结果并交付。

## 兼容性与升级计划

日记设置在原 JSON 中添加可选的 `shortcut`，可取 `day`、`month` 或 `year`，缺省时显示「今日」。旧客户端可继续更新其他设置。文件树沿用已有文件、权限和回收接口，表格换行只影响显示。数据库结构、正文、附件引用、同步协议、插件、导入包和深链格式均不变，无需迁移。镜像最低客户端 `1.1.0`。缺失版本或低于门槛应返回 HTTP 426、`CLIENT_UPGRADE_REQUIRED` 和升级链接。

1. 先保存草稿、完成同步，停写后将数据库、笔记、附件、`settings.key`、部署配置备份到数据卷之外，另存本机笔记。
2. 先将服务端和网页升级到 `ghcr.io/invokerw/we-note:v1.17.0`，检查 `/healthz`、旧库、登录、搜索、附件、日记设置与同步，再升级安装版。旧服务会拒绝对 `shortcut` 的写入。
3. 如需回退，先停写并单独保存增量，先还原客户端再还原服务端与配套网页。在隔离副本上用 `v1.16.1` 和原配置验证当前数据与升级前备份、核对增量后再切换。必要时将桌面更新指回上一份正常清单。

## 进度与验证

- 2026-12-30 `PLANNED`。`gh release list` 与 `git ls-remote origin` 在沙箱中无法联网，授权联网后退出 0。公开最新版 `v1.16.1`，远端主线 `b7cc2f9`，无同名新标签或分支。`git merge-base --is-ancestor origin/main main`、`git diff --check origin/main..main`、`git diff --exit-code 3e3c5ca main -- . ':(exclude)docs/**'` 退出 0。11 个主线提交属于已验收任务。`git worktree add` 退出 0，主工作区两份未提交文档单独记录哈希。
- 2026-12-30 `IN_PROGRESS`。macOS ARM64 已安装 Android Studio 与 Xcode 27.3。计划从任务目录执行 `./scripts/local.py start --port 19084`、Go、Rust、前端与浏览器回归、旧数据演练和三端本机打包，使用 GitHub Actions 发布并逐项核查远端成品。

### 发布前验证

- `git push origin 11cdca382691d663d6ad9f71f3e242fffcdd6661:refs/heads/main` 和 `git ls-remote origin refs/heads/main` 均退出 0。已验收主线从 `b7cc2f9` 快进到 `11cdca3`，触发[主线验收](https://github.com/invokerw/we-note/actions/runs/52656912632)。`gh variable get TAURI_SIGNING_PUBLIC_KEY`、`cmp` 退出 0，桌面更新公钥与 v1.16.1 相同。`gh api repos/invokerw/we-note/releases/latest` 首次因筛选表达式错误退出 1，改用命名字段后退出 0。GHCR 匿名读取旧清单成功，新的镜像标签返回 404。
- `python3 dist/release-check/versions.py` 首次退出 1，12 处均为 1.16.1。统一版本、更新 README 及[发布说明](../releases/v1.17.0.md)后，复跑脚本、`cargo metadata --locked --offline --no-deps --format-version=1`、`git diff --check` 均退出 0，最低版本仍为 1.1.0。
- `npm ci --prefix apps/client --prefer-offline --no-audit --no-fund`、加载 `dist/release-check/env.sh` 后执行 `./scripts/local.py start --port 19084`、`./scripts/local.py status`、`curl -fsS http://127.0.0.1:19084/healthz`、`npm run build:desktop --prefix apps/web` 均退出 0。API `dist/local/wenote-api`，网页 `apps/web/dist`，客户端前端 `apps/client/dist`。服务 PID `91961`，验收后使用 `./scripts/local.py stop`。客户端目录内 `npm exec -- tauri icon src-tauri/icons/icon.png --output ../../dist/release-check/release-icons` 退出 0，供核对正式成品图标。
- `bash dist/release-check/tests.sh` 退出 0。`services/api` 下 `go test -count=1 ./...`、`apps/web` 下 `node --test --test-concurrency=1 tests/*.test.mjs`（121 项）、`python3 tests/release/check-web.py`（8 项）、`node --test tests/release/desktop-updater.mjs tests/e2e/api-ready.test.mjs`（7 项）、`node apps/web/tests/desktop-updater.mjs`、`cargo test --locked --offline --workspace --lib`（30 项通过、1 项按原配置忽略）均退出 0。
- `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser` 退出 0。验证双设备同步、离线重开、账号库、加星、日记同步、跨目录批量整理与撤销、筛选后删除、手机导航、Vditor 表格及编辑保存、分享、搜索、标签和导入等。Chrome 套件按原配置跳过系统 WebView 专用日记测试。

### 升级与回滚演练

- `git archive v1.16.1 services/api` 后在隔离副本执行 `go build -mod=readonly -o ../../wenote-api ./cmd/wenote-api`，均退出 0。`bash dist/release-check/compat.sh` 退出 0。`python3 tests/release/client-upgrade.py dist/release-check/v1.16.1/wenote-api dist/local/wenote-api`、`python3 dist/release-check/upgrade-mcp.py` 与 `python3 dist/release-check/upgrade-resources.py` 均退出 0。在上一版创建数据并备份，升级、写入、重启、回滚与恢复后核验原会话、正文、图片字节、标签、原索引、搜索、分享与下载、MCP 权限及新旧笔记。各阶段 SQLite 完整性及外键正常。
- `bash scripts/check-release-web.sh http://127.0.0.1:19084`、`python3 tests/release/check-login.py http://127.0.0.1:19084 1.17.0`、`python3 dist/release-check/policy.py` 和 `WENOTE_TEST_ORIGIN=http://localhost:19084 node apps/web/tests/client-upgrade.mjs` 均退出 0。缺少版本或 1.0.9 收到 426 和升级地址，1.1.0、1.16.1 可用且推荐 1.17.0，1.17.0 与 1.17.1 无提示。旧网页提示刷新并可恢复。
- `python3 dist/release-check/upgrade-journal.py` 退出 0。原日记目录、命名与模板保留，三个合法周期可选，错误值被拒绝。旧客户端局部更新保留新字段，第二个库独立。验证重启、回滚、再升级及原备份，各阶段表结构相同，无外键与完整性错误。
- `python3 dist/release-check/mixed.py` 首轮退出 1，旧版双栏初始隐藏日记入口。按旧界面点击「展开目录」后复测退出 0。核对上版归档网页的 258 个文件，用真实浏览器交替加载新旧网页和服务端。旧版显示三个周期，新版默认「今日」，设置「今月」后在旧网页开关快捷栏，再回滚并重新升级，「今月」保留。新网页连接旧服务修改周期时收到 400 并显示暂未同步，原文件字节与设置保持不变。
- `node dist/release-check/accept.mjs --create` 退出 0，Chrome 普通用户 `release-v1170@example.invalid` 登录并打开[本机示例笔记](http://127.0.0.1:19084/?vault=3mevbjsx&note=file_0c3e3339e1a0739609773cb35cdea5af)。核对跨文件夹选择及折叠、快捷入口保存与刷新、Vditor 长文本和手机底栏。复查 1512、1280、390、320 px 下明暗外观及截图，表格无横向溢出。密码单独交付，无需 GM。未对实际部署或用户数据执行升级。

### 本机打包与主线验收

- 本机 Android Studio、Xcode 27.3。`bash dist/release-check/mobile/rust.sh` 退出 0，工作区内校验并安装 Rust 1.100.0 与 Android、iOS ARM64 目标。大文件分片超时，停止当前任务的 `android.py` 与 `ranges.py`（143）。辅助脚本编译首次受缓存目录权限限制，指定 `PYTHONPYCACHEPREFIX` 后成功。`python3 dist/release-check/mobile/resume.py` 首次解析进程表标题失败，跳过标题后重跑退出 0，保留原下载进度，按 Google SDK 清单核对归档长度与 SHA-1，完成 Build Tools 37、命令行工具与 NDK 27.2 准备。
- `bash dist/release-check/platforms.sh ios` 退出 0，`npm run ios --prefix apps/client` 产物 `apps/client/src-tauri/gen/apple/build/arm64/WeNote.ipa`。`python3 dist/release-check/mobile/verify.py ios` 校验包名 `com.wenote.ios`、1.17.0、iPhoneOS、ARM64 及未签名状态通过。需自行签名，未在设备上安装。已核对并恢复构建生成的临时构建号与 Xcode 项目引号。
- `bash dist/release-check/platforms.sh mac` 退出 0，`apps/client` 下使用 `npm exec -- tauri build --ci --debug --bundles app` 并指定独立应用标识 `com.wenote.desktop.localtest.v1170`、端口 19084 和 `--locked`。`codesign --verify --deep --strict` 与 `PlistBuddy` 退出 0。工作区内可用 `open 'target/debug/bundle/macos/WeNote 1.17.0 Preview.app'` 启动。
- `bash dist/release-check/platforms.sh android` 退出 0。`npm run android --prefix apps/client -- --debug` 产物 `apps/client/src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。`python3 dist/release-check/mobile/verify.py android` 退出 0，包名 `com.wenote.desktop`、1.17.0、版本码 `1017000`、调试签名与 ARM64 均通过。只供独立测试设备，未上机。核对并还原本机 Gradle 临时配置与调试后缀。`python3 dist/release-check/local-assets.py` 退出 0，APK、IPA 和 Mac 验收包均含相同的 `index-BSrJkXsm.js`，验收库完整性和外键正常。

### 发布验收补充 · 手机保存重试

- 主线 [Windows 验收](https://github.com/invokerw/we-note/actions/runs/52656912632/job/162955470580) 在 `note-heading.mjs:134` 切到长文件名笔记时超时。`python3 dist/release-check/job-log.py 162955470580` 退出 0，`python3 dist/release-check/recheck.py note-heading` 退出 0，本机原用例连续 3 轮通过。Linux 主线通过。
- 将慢响应下的保存重试纳入本次发布验收。`python3 dist/release-check/probe-heading.py` 退出 1，6 组 Chrome 限速和 API 延时组合中 4 组复现相同超时。事件记录确认长文件名按钮收到点击，页面询问是否放弃尚未保存的编辑。分屏预览已含草稿，测试在保存完成前就返回文件树。只调整测试，必须等保存回执及切回阅读模式，再重新打开确认保存的正文。不得关闭提醒、放宽超时或改动产品代码。
- `python3 dist/release-check/make-heading.py` 生成只延迟重试请求 600 毫秒的临时用例。`python3 dist/release-check/delayed-heading.py` 修改前退出 1，离开时仍显示「完成」和分屏预览，稳定复现标题等待超时。调整 `apps/web/tests/note-heading.mjs`，先等重试 PUT 成功、顶栏切回「编辑」，再验证阅读正文与切换后重新打开的内容。未改产品逻辑、超时或原断言。重新生成临时用例后同一命令退出 0，返回前显示「编辑」且分屏已关闭。`node --check apps/web/tests/note-heading.mjs`、`python3 dist/release-check/probe-heading.py`（6 组）、`python3 dist/release-check/recheck.py note-heading`（3 轮）均退出 0。

### 发布前自审

- 对照 `11cdca3`、`3e3c5ca` 和 `v1.16.1`，复查候选版本、最低客户端、更新公钥、README 入口和日记偏好升级顺序。仅调整版本、说明、账本和保存重试验收。锁文件只更新两个 WeNote 包，无依赖、运行行为或签名配置改动。核对本机调试配置已恢复，凭据和构建文件保留在忽略目录。

### 推送与独立复测

- `git diff --cached --check`、`git diff --check v1.16.1`、`python3 dist/release-check/preflight.py` 均退出 0。自审覆盖 14 个文件，核对两份未提交设计文档的哈希、更新公钥以及未纳入 Git 的验收凭据。`git commit` 和 `git tag -a v1.17.0` 成功，正式受测提交为 [`77a43451a23f9ab6b8ee5ec313890f6be2e45d19`](https://github.com/invokerw/we-note/commit/77a43451a23f9ab6b8ee5ec313890f6be2e45d19)。`git push --atomic -u origin refs/heads/codex/chore-release-v1170-20261230:refs/heads/codex/chore-release-v1170-20261230 refs/tags/v1.17.0:refs/tags/v1.17.0` 和 `git ls-remote origin` 退出 0，远端分支与附注标签解引用后指向受测提交。`git diff --exit-code v1.17.0` 在开始补写交付记录前退出 0。
- 在正式提交重跑 `CARGO_NET_OFFLINE=true WENOTE_API="$PWD/dist/local/wenote-api" node tests/e2e/desktop.mjs --browser`，前两轮分别在 `desktop-storage.mjs:325` 切库确认和 `journal-templates.mjs:121` 月记预览超时，均退出 1。分别执行 `python3 dist/release-check/recheck.py desktop-storage` 与 `python3 dist/release-check/recheck.py journal-templates`，各 3 轮通过。停止并行复测后，完整浏览器套件串行重跑退出 0。记录见 `dist/release-check/e2e-tag-serial.log`。保留原有超时与断言。
- [主线 macOS 首轮](https://github.com/invokerw/we-note/actions/runs/52656912632/job/162955470628)在 `account-mcp.mjs:288` 点击「允许创建笔记库」后未观测到勾选。对照 `v1.16.1`，MCP 连接组件及用例未变化。`python3 dist/release-check/recheck.py account-mcp` 本机 3 轮通过。`gh run rerun 52656912632 --failed` 退出 0，重跑主线原提交上的 Windows 与 macOS 作业。
- [标签 Windows 首轮](https://github.com/invokerw/we-note/actions/runs/52659407693/job/162963673244)在 `assistant-search-settings.mjs:104` 检查 390 px 深色模式下拉菜单边界失败。`assistant-search-settings.mjs` 仅导出函数，改从实际调用入口运行 `python3 dist/release-check/recheck.py assistant-credentials`，3 轮通过。`python3 dist/release-check/measure-choice.py` 退出 0，在 Mac Chrome 上模拟 Win32 平台，按 1 至 4 倍 CPU 降速采样，4 轮初始读数和后续 10 帧均在屏幕范围内。相同提交的[分支 Windows 全套](https://github.com/invokerw/we-note/actions/runs/52659407462/job/162963671966)通过。
- [标签 macOS 首轮](https://github.com/invokerw/we-note/actions/runs/52659407693/job/162963672939)的 `vditor.mjs:186` 在取消正文样式后点击「分屏编辑」时按钮离开 DOM。表格宽度断言已通过。`python3 dist/release-check/recheck.py vditor` 退出 0，原用例在本机连续 3 轮通过。`gh run rerun 52659407693 --failed` 退出 0，仅重跑标签上的两项失败验收。
- [桌面更新安装](https://github.com/invokerw/we-note/actions/runs/52659407509)在 Apple 芯片 Mac、Intel Mac 和 Windows 上全部通过，覆盖升级、重启与离线编辑同步。
- [服务镜像](https://github.com/invokerw/we-note/actions/runs/52659407684/job/162963673842)在 `linux/amd64` 和 `linux/arm64` 上均通过启动、配套网页及登录检查。`python3 dist/release-check/registry.py` 退出 0，匿名下载并核对清单及配置。`ghcr.io/invokerw/we-note:v1.17.0` 的摘要为 `sha256:6593bdef8e8f4f16608ab2bc241df72747fa0145d201397d4e33cd105bafafde`，两种架构的版本、提交、最低客户端及升级链接一致。
- [主线第二轮](https://github.com/invokerw/we-note/actions/runs/52656912632/attempts/2)的 Windows 通过，macOS 在 `journal-calendar.mjs:213` 等待「今月」超时。`git diff --exit-code 11cdca3 v1.17.0 -- apps/web/tests/journal-calendar.mjs apps/web/src/journal` 及 `python3 dist/release-check/recheck.py journal-calendar` 退出 0，原用例在本机连续 3 轮通过。`gh run rerun 52656912632 --job 162968724842` 退出 0。额外运行 `python3 dist/release-check/delay-calendar.py`，第一次因刷新请求尚未完成就撤下临时拦截器退出 1。等待刷新读取并核对响应后重跑退出 0。分别延迟读取 700 毫秒、写入 800 毫秒和同时延迟，9 次切换均通过即时显示、保存、刷新、第二个库隔离检查。
- [分支 macOS 首轮](https://github.com/invokerw/we-note/actions/runs/52659407462/job/162963672653)同样在 `vditor.mjs:186` 超时。`gh run rerun 52659407462 --job 162963672653` 退出 0。临时探针 `python3 dist/release-check/probe-vditor.py` 退出 0，在本机 Chrome 原速至 6 倍降速下记录焦点和点击，8 轮均成功从取消「书刊」预览切换到分屏编辑并保留原文。
- [标签 Windows 第二轮](https://github.com/invokerw/we-note/actions/runs/52659407693/job/162973215830)在 `assistant-browser.mjs:238` 保存后等待模型设置弹窗消失超时。本机 `python3 dist/release-check/recheck.py assistant-browser` 原用例连续 3 轮通过。与上一版相比，此文件仅改动后续手机文件树入口两处，保存模型设置步骤未改。
- [标签 macOS 第二轮](https://github.com/invokerw/we-note/actions/runs/52659407693/job/162973216215)在 `phase1.mjs:61` 新建文件夹后等待「验收目录」超时，`python3 dist/release-check/recheck.py phase1` 退出 0，原用例连续 3 轮通过。与 `11cdca3` 对比，`phase1.mjs` 无变化，`apps/web/src` 仅变更版本常量。工作流尚在运行时 `gh run rerun 52659407693 --job 162973215830` 退出 1，整轮结束后 `gh run rerun 52659407693 --failed` 退出 0，保留 Linux 结果，复测 Windows 和 macOS。
- [主线第三轮 macOS](https://github.com/invokerw/we-note/actions/runs/52656912632/job/162976609769)因 GitHub 执行器容量不足，未分配机器即取消。`gh run rerun 52656912632 --job 162976609769` 退出 0，单独重试此作业。

- [标签网页第四轮](https://github.com/invokerw/we-note/actions/runs/52659407693)的 Linux 通过，Windows 在 `batch-library.mjs:195` 断言撤销移动按钮应可用时得到 false，macOS 在 `vditor.mjs:186` 分屏编辑按钮切换时超时。`python3 dist/release-check/recheck.py batch-library` 和 `python3 dist/release-check/recheck.py vditor` 均退出 0，各 3 轮通过。已停止同类 CI 重试，保留日志供后续 runner 和浏览器环境排查。

### 正式发布与成品核验

- [首轮 iPhone 构建](https://github.com/invokerw/we-note/actions/runs/52659407684/job/162963673887)由于 GitHub macOS ARM64 运行器容量不足，在获得执行器前取消，发布步骤跳过。`gh run rerun 52659407684 --job 162963673887` 退出 0，保留原标签、镜像及其余四个平台安装包。[第二轮 iPhone 构建](https://github.com/invokerw/we-note/actions/runs/52659407684/job/162976207942)和[正式发布](https://github.com/invokerw/we-note/actions/runs/52659407684/job/162979377595)成功，发布流程 7/7 通过。
- 2026-12-30 10:36:56（北京时间）[WeNote v1.17.0](https://github.com/invokerw/we-note/releases/tag/v1.17.0) 公开上线。`gh api repos/invokerw/we-note/releases/latest` 退出 0，Latest 编号为 `503331368`，含 9 份附件，非草稿、非预发布。`python3 dist/release-check/check-origin.py --in-progress` 退出 0，5 个安装包归档的工作流、提交和摘要均匹配，iPhone 构建号为 `1.17.0.36`。
- `./scripts/local.py status` 在沙箱中因 `ps` 权限退出 1，授权执行后退出 0。`bash dist/release-check/local-post.sh` 退出 0，复验健康检查、旧数据升级和回滚、6 组新旧网页与服务端组合、普通账号登录、示例笔记、跨目录多选、日记设置、Vditor 表格、移动布局、SQLite 完整性、三端本机包哈希及 Mac 验收包签名。未变更实际部署。
- `bash dist/release-check/post.sh` 与 `python3 dist/release-check/check-origin.py` 均退出 0。用 `gh release download v1.17.0` 下载到 `/Users/weifei/code/we-note/dist/v1.17.0/`。9 份附件共 102,261,852 字节，匿名访问均返回 HTTP 200，文件大小、SHA-256 及固定标签地址匹配。8 个安装、更新和签名文件与对应 Actions 归档逐字节相同。公开说明、[更新清单](https://github.com/invokerw/we-note/releases/latest/download/latest.json)和[版本说明](../releases/v1.17.0.md)一致。
- `node dist/release-check/verify-updater.mjs` 通过沿用的更新公钥验证了 macOS 通用包、Windows x64 安装包的 Minisign 签名和可信版本。`python3 dist/release-check/compare-mac.py 1.17.0` 只读挂载 DMG，4 个应用文件与更新归档完全相同，验证后已卸载。`python3 dist/release-check/publisher.py` 确认两个 Mac 架构的 ad hoc 签名有效，未配置开发团队，Windows EXE 无 Authenticode 发行者签名，系统可能提示未知开发者。更新签名与操作系统的发行者认证分别核验。
- `python3 dist/release-check/assets.py` 和 `python3 dist/release-check/package-icons.py` 通过。确认 Linux amd64 的 `.deb`、Windows x64 主程序、Mac 双架构、iPhone ARM64 未签名 IPA、Android ARM64 APK 及各端图标。Android 版本码从 `1016001` 升至 `1017000`，APK 的 v2、v3 签名和 16 KB 对齐通过，签名证书与 v1.16.1 一致。移动端完成打包与静态核验，未在真机上安装。

## 分支验收

1. 在 `codex/chore-release-v1170-20261230` 工作区打开[本机验收笔记](http://127.0.0.1:19084/?vault=3mevbjsx&note=file_0c3e3339e1a0739609773cb35cdea5af)，使用交付消息里的普通账号登录，进入「工作笔记」的「从这里开始.md」。网页和本机 Mac 预览版使用独立服务 `http://127.0.0.1:19084`。日志为工作区内 `dist/local/server.log`，验收期间保留该服务、工作区及任务分支。
2. 点「选择」，勾选「项目/每周例会.md」和「参考/读书笔记.md」，折叠「项目」再点「已选 2 项」，两条完整路径都应保留。取消选择后，可用顶栏前进、后退和面包屑定位笔记。
3. 在「个人设置 → 日历与日记」将快捷入口切到「今月」，刷新后应保留。切回「今日」。在「编辑与插件」里选「Vditor Markdown」，查看示例笔记的所见即所得模式，窄屏长单元格应换行。手机宽度下回到文件树，检查底栏和「文件树更多」中的日记入口。
4. 从[正式版页面](https://github.com/invokerw/we-note/releases/tag/v1.17.0)或主工作区 `dist/v1.17.0/` 选择对应的安装包。自托管环境按[升级步骤](../releases/v1.17.0.md)备份并先升级服务端和配套网页。验收前不合入本地 `main`，不停止服务。


### 交付结论

2026-12-30 11:30（北京时间）`DELIVERED`。正式版、五平台安装文件、桌面更新清单、双架构镜像和本机验收入口均已交付。发布提交为 [`77a43451a23f9ab6b8ee5ec313890f6be2e45d19`](https://github.com/invokerw/we-note/commit/77a43451a23f9ab6b8ee5ec313890f6be2e45d19)，公开标签为 [`v1.17.0`](https://github.com/invokerw/we-note/releases/tag/v1.17.0)，任务分支为 `codex/chore-release-v1170-20261230`。正式版工作流第二轮 7/7 通过，镜像摘要为 `sha256:6593bdef8e8f4f16608ab2bc241df72747fa0145d201397d4e33cd105bafafde`。

发布分支、标签网页和主线的附加浏览器复测出现多次跨平台等待和运行器容量波动。对应场景在任务工作区独立服务上连续三轮通过，正式构建和公开成品不受影响。发布分支 macOS 与主线 macOS 因 hosted runner 容量取消，标签网页最后一轮的 macOS 在 `vditor.mjs:186` 超时，Windows 在 `batch-library.mjs:195` 的撤销按钮可用性断言失败，Linux 通过。两个场景均由本机对应复测连续三轮通过。未修改产品代码来放宽断言或掩盖环境问题，保留失败日志和重跑记录供后续 CI 排查。

交付后保留任务分支、工作区、`127.0.0.1:19084` 验收服务和本机安装包。用户明确验收通过前不合入 `main`、不停止服务、不删除 worktree 或分支。未执行生产部署。


## 合并与清理记录

2026-12-30 11:45（北京时间）`MERGED`。用户明确验收通过后，使用 `git merge --ff-only codex/chore-release-v1170-20261230` 将本任务快进合入本地 `main`。`main` 从 `11cdca382691d663d6ad9f71f3e242fffcdd6661` 前进到 `87ab3b96b69ae10474d905bf5fdacedf831013d8`，`v1.17.0` 标签和公开发布内容保持不变。

合并前暂存并恢复了主工作区的两份用户文档，`docs/产品与技术设计.md` 和 `docs/笔记标签设计.md` 的 SHA-256 与合并前一致。用户文档继续保持未提交状态，没有纳入发布提交。

合并后复跑 `git diff --check`、Rust workspace 16 项测试、Go API 测试、Web 121 项单元测试和 Web 生产构建，均通过。构建输出包含依赖包的既有提示，没有构建失败。发布验收脚本、日志、清单和本地验收记录归档在 `dist/accepted/CHORE-20261230-release-v1170/`，移动端 SDK、缓存和大型中间包未复制。

验收服务已停止，`127.0.0.1:19084` 不再提供服务。任务 worktree `/Users/weifei/code/we-note/.worktrees/CHORE-20261230-release-v1170` 和本地分支 `codex/chore-release-v1170-20261230` 已删除。远端发布分支和 `v1.17.0` 标签保留。此次只合并到本地 `main`，没有推送 `origin/main`。
